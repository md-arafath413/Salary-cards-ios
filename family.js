/* Pocket · Family budget, on the shared transactions (plan: the "Pocket budgets: architecture audit and plan" doc, 25 Dec).
   Real money lives only in the transaction list. This module adds two shared records:
     people   family members: { id, name, relation, archived }
     allocs   a part of one real row given to a member or a budget part: { id, row, amt, cur, ctry, member|part, from: cash|bank, date, note, at, removed }
              The parts of one row never add up to more than the row; several make a split.
   and keeps its own records only for what has no bank row: family expenses, rent received, and the monthly budget
   (versions per month, rent as extra money or part of the budget chosen per month, carry forward).
   Every figure is counted from records each time (famMonth); nothing keeps a running total.
   Decisions (25 Dec): money given to family is "to family" in Personal, not your spending; members hold their unspent
   cash from month to month; rent mode is chosen per month and a new month starts with the last one's choice. */
const C = window.__core;
const { $, esc, iso, today } = C;
const blank = () => ({ budgets: {}, entries: [], audit: [], people: [], allocs: [], v: 3 });
const save = () => C.dpersist([], true);
const mKey = d => String(d).slice(0, 7);
const prevM = m => { const [y, mo] = m.split('-').map(Number); return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`; };
const nextM = m => { const [y, mo] = m.split('-').map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`; };
const amt = v => Math.round((parseFloat(String(v ?? '').replace(/,/g, '')) || 0) * 100) / 100;
const r2 = v => Math.round(v * 100) / 100;
const uid = (p = 'f') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const STARTER = () => ({ total: 25000, cur: curOfC(REG()), cats: [{ id: 'dad', name: 'Dad · personal & medical', alloc: 10000 }, { id: 'gen', name: 'General family', alloc: 15000 }], rentMode: 'extra', carry: 'off' });
const live = a => !a.removed;
const curOfC = c => (C.worldCurOf ? C.worldCurOf(c) : c === 'IN' ? 'INR' : 'AED');
const budCountries = () => { const L = (C.worldCountries ? C.worldCountries() : []).slice(); for (const c of ['AE', 'IN']) if (!L.includes(c)) L.push(c); return L; };

/* ---------- moving the records forward ----------
   v2: people as records (was a fixed list of names). Each entry keeps its id and gets its member's id; the old name
       stays beside it (member0).
   v3: one family budget per country (build 197). A budget is kept under "IN|2026-12"; every entry carries its country
       (ctry) and every allocation the budget it counts in (bud). Nothing is converted: a budget keeps the country of
       its own currency. Each month's sums are counted before and after; any difference puts everything back. */
const curToCtry = cur => (cur === 'AED' ? 'AE' : cur === 'INR' || !cur ? 'IN' : (budCountries().find(c => curOfC(c) === cur) || 'IN'));
const simpleSig = f => JSON.stringify(monthsOf(f).map(m => { const E = (f.entries || []).filter(e => !e.deleted && mKey(e.date) === m);
  return [m, r2(E.filter(e => e.kind === 'expense').reduce((s, e) => s + e.amt, 0)), r2(E.filter(e => e.kind === 'rent').reduce((s, e) => s + e.amt, 0)), r2((f.allocs || []).filter(a => live(a) && mKey(a.date) === m).reduce((s, a) => s + a.amt, 0))]; }));
const monthsOf = f => [...new Set([...Object.keys(f.budgets || {}).map(k => k.split('|').pop()), ...(f.entries || []).map(e => mKey(e.date)), ...(f.allocs || []).map(a => mKey(a.date))])].sort();
export function migrate(f) {
  f.people ||= []; f.allocs ||= []; f.entries ||= []; f.budgets ||= {}; f.audit ||= [];
  if ((f.v || 1) >= 3) return 'current';
  const before = simpleSig(f), copy = JSON.stringify(f);
  if ((f.v || 1) < 2) {
    const names = [...new Set([...(f.members || []), ...f.entries.map(e => e.member).filter(Boolean)])], id = {};
    for (const n of names) { let p = f.people.find(x => x.name === n); if (!p) { p = { id: uid('m'), name: n, relation: '', archived: '' }; f.people.push(p); } id[n] = p.id; }
    for (const e of f.entries) if (e.member && id[e.member]) { e.member0 = e.member; e.member = id[e.member]; }
  }
  // v3: the budgets by country; the budget that applied to a month (its own, else the newest earlier one)
  const old = f.budgets, plain = Object.keys(old).filter(k => !k.includes('|')).sort();
  const oldFor = m => { const k = plain.filter(x => x <= m).pop(); return k ? old[k] : null; };
  const nb = {}; for (const k of Object.keys(old)) nb[k.includes('|') ? k : curToCtry(old[k].cur) + '|' + k] = old[k];
  const home = f.region || (plain.length ? curToCtry(old[plain[plain.length - 1]].cur) : 'IN');
  for (const e of f.entries) if (!e.ctry) { const B = oldFor(mKey(e.date)); e.ctry = B ? curToCtry(B.cur) : home; }
  for (const a of f.allocs) if (!a.bud) { const P = plain.map(k => old[k]).find(B => a.part && B.cats.some(c => c.id === a.part)), B = P || oldFor(mKey(a.date)); a.bud = B ? curToCtry(B.cur) : a.ctry || home; }
  f.budgets = nb; f.region = home;
  if (simpleSig(f) !== before) { const o = JSON.parse(copy); for (const k of Object.keys(f)) delete f[k]; Object.assign(f, o); f.migrateFailed = Date.now(); return 'failed'; }
  f.v = 3; delete f.migrateFailed; return 'moved'; // the old list of names stays in f.members, unused
}

// the budget for a country's month: its own version, else the newest earlier one (a month you didn't change uses the last plan)
export function famBudget(fam, m, ctry) {
  const p = ctry + '|'; if (fam.budgets[p + m]) return fam.budgets[p + m];
  const k = Object.keys(fam.budgets).filter(x => x.startsWith(p) && x.slice(p.length) < m).sort().pop();
  return k ? fam.budgets[k] : null;
}
const budOf = a => a.bud || a.ctry; // the budget an allocation counts in
// what of a real row is already given or split, and what's left of it
export const allocsOf = (fam, rowId) => (fam.allocs || []).filter(a => live(a) && a.row === rowId);
export const rowLeft = (fam, row, skip) => r2(Math.abs(row.a) - allocsOf(fam, row.id).filter(a => a.id !== skip).reduce((s, a) => s + a.amt, 0));
/* what a linked payment is, fixed when it's linked:
     give  money handed to a person: cash, an ATM withdrawal, a transfer to someone, or anything given to a member.
           Their logged spending uses it up; what they haven't logged stays with them.
     bill  a bill paid straight from your bank (broadband, school fees): spent at once. */
const GIVE_CAT = /^(cash|transfer|upi|family|remit)$/;
const kindFor = (row, member) => (member || row.cat === 'cash' || /^cash:/.test(row.acct || '') || GIVE_CAT.test(row.cat || '') ? 'give' : 'bill');
const kindOf = (a, rowOf) => a.kind || (a.member || a.from === 'cash' ? 'give' : kindFor(rowOf(a.row) || { cat: 'transfer' }, ''));
/* Give parts of one row: refused when they add up to more than what's left of it (the rule that stops double counting).
   bud: the country budget it counts in; month: the budget month (a payment made a few days early still counts there) */
export function allocate(fam, row, parts, note = '', bud = '', month = '') {
  const want = r2(parts.reduce((s, p) => s + amt(p.amt), 0)), left = rowLeft(fam, row);
  if (!(want > 0)) return { error: 'Type an amount' };
  if (want > left + 0.005) return { error: `Only ${left} of this payment is left to give`, left };
  const from = row.cat === 'cash' || /^cash:/.test(row.acct || '') ? 'cash' : 'bank', ctry = row.cur === 'INR' ? 'IN' : String(row.k || '').startsWith('w:') ? row.k.slice(2) : 'AE';
  const date = p => p.date || (month && mKey(row.d) !== month ? (row.d < month ? month + '-01' : lastDay(month)) : row.d);
  const made = parts.filter(p => amt(p.amt) > 0).map(p => ({ id: uid('a'), row: row.id, amt: amt(p.amt), cur: row.cur, ctry, bud: bud || ctry, member: p.member || '', part: p.part || '', from, kind: kindFor(row, p.member), atm: row.cat === 'cash' && !/^cash:/.test(row.acct || '') ? 1 : 0, date: date(p), note, at: Date.now() }));
  fam.allocs.push(...made); return { made };
}
const lastDay = m => { const [y, mo] = m.split('-').map(Number); return `${m}-${String(new Date(y, mo, 0).getDate()).padStart(2, '0')}`; };
// a given amount in the budget's currency: the row's own when it matches; money sent home uses the rupees that arrived
function inBudgetCur(a, cur) {
  if (a.cur === cur) return a.amt;
  const l = C.linkOf && C.linkOf(a.row), arr = l && l.to === 'home' && (C.actItems ? C.actItems() : []).find(x => x.id === l.ref);
  if (arr && arr.cur === cur) { const row = (C.actItems ? C.actItems() : []).find(x => x.id === a.row); return row ? r2(arr.a * a.amt / Math.abs(row.a)) : 0; }
  return null; // shown in its own currency, never converted at a guessed rate
}

/* Every figure for a country's month, from the records only.
   Each part:  direct  = bills linked to it + expenses typed as paid by bank (you paid; spent at once)
               handed  = money given to a person for it + rent sent to it (in the family's hands)
               logged  = cash expenses typed for it (what was spent from money handed over)
               used    = direct + the larger of handed and logged; handed but not logged yet is still with them.
   Whatever belongs to no part (budget not planned into parts, rent kept in the pool, a removed part's records) is the
   "Family pool", so the parts always add up to the month. Rent "extra" adds to what can be spent; "included" pays part
   of the budget, so you send less. Carry forward brings the money left of last month, only if last month was used.
   Members' cash runs on from month to month: cash given and rent they hold, minus the cash they spent. */
export function famMonth(fam, m, ctry, depth = 0) {
  const B = famBudget(fam, m, ctry); if (!B) return null;
  const cur = B.cur || curOfC(ctry), end = lastDay(m), mine = e => (e.ctry || ctry) === ctry;
  const rows = (fam.entries || []).filter(e => !e.deleted && e.status !== 'rejected' && mine(e) && mKey(e.date) === m);
  const ex = rows.filter(e => e.kind === 'expense'), rentRows = rows.filter(e => e.kind === 'rent');
  const spent = ex.reduce((s, e) => s + e.amt, 0), rentIn = rentRows.reduce((s, e) => s + e.amt, 0);
  const A = (fam.allocs || []).filter(a => live(a) && budOf(a) === ctry), Am = A.filter(a => mKey(a.date) === m);
  let carryIn = 0;
  const usedIn = pm => (fam.entries || []).some(e => !e.deleted && mine(e) && mKey(e.date) === pm) || A.some(a => mKey(a.date) === pm);
  if (B.carry === 'on' && depth < 36 && usedIn(prevM(m))) { const P = famMonth(fam, prevM(m), ctry, depth + 1); if (P) carryIn = Math.max(0, P.left); }
  const extra = B.rentMode === 'extra', base = B.total + carryIn, avail = extra ? base + rentIn : base, youFund = extra ? B.total : Math.max(0, B.total - rentIn);
  const rentUsed = Math.min(rentIn, extra ? Math.max(0, spent - base) : spent);
  const given = { cur: 0, other: {} }; for (const a of Am) { const v = inBudgetCur(a, cur); if (v != null) given.cur += v; else given.other[a.cur] = r2((given.other[a.cur] || 0) + a.amt); }
  let items = null; const rowOf = id => ((items ||= new Map((C.actItems ? C.actItems() : []).map(x => [x.id, x]))).get(id));
  const V = a => inBudgetCur(a, cur) || 0, sum = (L, f) => L.reduce((t, x) => t + f(x), 0);
  const count = (al, ty, rt) => { // one part's records → its figures
    const bills = sum(al.filter(a => kindOf(a, rowOf) === 'bill'), V), gave = sum(al.filter(a => kindOf(a, rowOf) !== 'bill'), V);
    const typedBank = sum(ty.filter(e => e.method !== 'cash'), e => e.amt), logged = sum(ty.filter(e => e.method === 'cash'), e => e.amt);
    const direct = bills + typedBank, handed = gave + rt, used = direct + Math.max(handed, logged);
    return { direct: r2(direct), handed: r2(handed), logged: r2(logged), withThem: r2(Math.max(0, handed - logged)), used: r2(used), linked: r2(bills + gave), spent: r2(sum(ty, e => e.amt)), rent: r2(rt), given: r2(used) };
  };
  const inParts = new Set(B.cats.map(c => c.id));
  const cats = B.cats.map(c => { const rt = sum(rentRows.filter(e => e.cat === c.id), e => e.amt), k = count(Am.filter(a => a.part === c.id), ex.filter(e => e.cat === c.id), rt), toSpend = c.alloc + (extra ? rt : 0);
    return { ...c, ...k, toSpend: r2(toSpend), left: r2(toSpend - k.used) }; });
  const rentPool = sum(rentRows.filter(e => !inParts.has(e.cat)), e => e.amt), planned = sum(B.cats, c => c.alloc);
  const pk = count(Am.filter(a => !inParts.has(a.part)), ex.filter(e => !inParts.has(e.cat)), 0), poolTo = base - planned + (extra ? rentPool : 0);
  if (Math.abs(poolTo) > 0.005 || pk.used > 0.005) cats.push({ id: '', name: 'Family pool', pool: true, alloc: r2(base - planned), ...pk, toSpend: r2(poolTo), left: r2(poolTo - pk.used) });
  const usedAll = sum(cats, c => c.used), rentAssigned = rentIn - rentPool;
  const fromAcct = sum(Am, V) + sum(ex.filter(e => e.method !== 'cash'), e => e.amt);
  const people = (fam.people || []).map(p => {
    const mineX = ex.filter(e => e.member === p.id), gv = Am.filter(a => a.member === p.id);
    const cashIn = sum(A.filter(a => a.member === p.id && a.from === 'cash' && a.date <= end), V) + sum((fam.entries || []).filter(e => !e.deleted && mine(e) && e.kind === 'rent' && e.member === p.id && e.method === 'cash' && e.date <= end), e => e.amt);
    const cashOut = sum((fam.entries || []).filter(e => !e.deleted && mine(e) && e.kind === 'expense' && e.member === p.id && e.method === 'cash' && e.date <= end), e => e.amt);
    return { ...p, spent: r2(sum(mineX, e => e.amt)), given: r2(sum(gv, V)), cash: r2(cashIn - cashOut), cashIn: r2(cashIn), rows: mineX };
  });
  const byMember = {}; for (const e of ex) { const p = (fam.people || []).find(x => x.id === e.member); const k = p ? p.name : e.member || '—'; byMember[k] = (byMember[k] || 0) + e.amt; }
  const method = k => r2(ex.filter(e => (k === 'cash') === (e.method === 'cash')).reduce((s, e) => s + e.amt, 0));
  const prev = depth ? null : famMonth(fam, prevM(m), ctry, 1);
  return { m, ctry, B, cur, spent: r2(spent), rentIn: r2(rentIn), rentUsed: r2(rentUsed), rentLeft: r2(rentIn - rentUsed), rentPool: r2(rentPool), carryIn: r2(carryIn), avail: r2(avail), youFund: r2(youFund),
    left: r2(avail - usedAll), used: r2(usedAll), givenAll: r2(usedAll), fromAcct: r2(fromAcct), rentAssigned: r2(rentAssigned),
    cats, byMember, people, given: r2(given.cur), givenOther: given.other, allocated: r2(planned),
    cashSpent: method('cash'), bankSpent: method('bank'), prevSpent: prev ? prev.spent : null,
    cash: r2(rows.filter(e => e.method === 'cash').reduce((s, e) => s + (e.kind === 'rent' ? e.amt : -e.amt), 0)), rows: rows.slice().sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0)) };
}
{ // made-up examples (the doc's section F)
  const f = { budgets: { 'IN|2026-12': { total: 25000, cats: [{ id: 'dad', alloc: 10000 }, { id: 'gen', alloc: 15000 }], rentMode: 'extra', carry: 'off' } }, people: [], allocs: [], entries: [
    { kind: 'rent', amt: 4000, date: '2026-12-05' }, { kind: 'expense', amt: 850, cat: 'dad', date: '2026-12-10' }, { kind: 'expense', amt: 26000, cat: 'gen', date: '2026-12-11' }] };
  const a = famMonth(f, '2026-12', 'IN'); console.assert(a.avail === 29000 && a.left === 2150 && a.rentUsed === 1850 && a.cats[0].left === 9150, 'family extra');
  f.budgets['IN|2026-12'].rentMode = 'included'; const b = famMonth(f, '2026-12', 'IN'); console.assert(b.avail === 25000 && b.youFund === 21000 && b.rentUsed === 4000, 'family included');
  // one row of 10,000 split 6,000 + 4,000; a third part of 1 is refused
  const g = { budgets: { 'IN|2026-12': { total: 25000, cur: 'INR', cats: [{ id: 'dad', alloc: 10000 }, { id: 'gen', alloc: 15000 }], rentMode: 'extra' } }, people: [{ id: 'p1', name: 'A' }, { id: 'p2', name: 'B' }], allocs: [], entries: [] };
  const row = { id: 'r1', a: -10000, cur: 'INR', d: '2026-12-02', cat: 'transfer', acct: 'in:x' };
  allocate(g, row, [{ part: 'dad', amt: 6000 }, { part: 'gen', amt: 4000 }]); console.assert(allocate(g, row, [{ part: 'gen', amt: 1 }]).error && famMonth(g, '2026-12', 'IN').given === 10000 && famMonth(g, '2026-12', 'IN').cats[0].given === 6000, 'family split');
  // one ATM withdrawal of 4,000 shared by two people; one of them spends 500 cash: holds 1,500, the other 2,000
  const atm = { id: 'r2', a: -4000, cur: 'INR', d: '2026-12-03', cat: 'cash', acct: 'in:x' };
  allocate(g, atm, [{ member: 'p1', amt: 2000 }, { member: 'p2', amt: 2000 }]); g.entries.push({ kind: 'expense', amt: 500, cat: 'gen', member: 'p1', method: 'cash', date: '2026-12-04' });
  const P = famMonth(g, '2026-12', 'IN').people; console.assert(P[0].cash === 1500 && P[1].cash === 2000 && rowLeft(g, atm) === 0, 'family cash');
  // the cash stays with them next month (decision 3)
  console.assert(famMonth(g, '2027-01', 'IN').people[1].cash === 2000, 'family cash runs on');
  // a month like his December (made-up names): one transfer, two ATM withdrawals (one split), a bill, rent sent to a part
  const h = { budgets: { 'IN|2026-12': { total: 25000, cur: 'INR', cats: [{ id: 'a', alloc: 10000 }, { id: 'b', alloc: 11000 }, { id: 'c', alloc: 2000 }, { id: 'd', alloc: 2000 }], rentMode: 'extra' } }, people: [], allocs: [], entries: [{ kind: 'rent', amt: 4000, cat: 'b', method: 'cash', date: '2026-12-06' }] };
  allocate(h, { id: 'x1', a: -10000, cur: 'INR', d: '2026-12-07', cat: 'transfer' }, [{ part: 'a', amt: 10000 }]); allocate(h, { id: 'x2', a: -10000, cur: 'INR', d: '2026-12-10', cat: 'cash' }, [{ part: 'b', amt: 10000 }]);
  allocate(h, { id: 'x3', a: -4000, cur: 'INR', d: '2026-12-10', cat: 'cash' }, [{ part: 'c', amt: 2000 }, { part: 'd', amt: 2000 }]); allocate(h, { id: 'x4', a: -707, cur: 'INR', d: '2026-12-06', cat: 'bills' }, [{ part: 'b', amt: 707 }]);
  const H = famMonth(h, '2026-12', 'IN'); console.assert(H.avail === 29000 && H.givenAll === 28707 && H.fromAcct === 24707 && H.left === 293 && H.cats.map(c => c.left).join() === '0,293,0,0', 'family like December', H);
  h.budgets['IN|2026-12'].rentMode = 'included'; console.assert(famMonth(h, '2026-12', 'IN').left === -3707, 'family like December, rent part of the budget');
  // moving to version 3 keeps every month's totals: people as records, budgets by country
  const old = { budgets: { '2026-11': { total: 100, cats: [{ id: 'x', alloc: 100 }], rentMode: 'extra' } }, members: ['Dad', 'Mom'], entries: [{ id: 'e1', kind: 'expense', amt: 40, cat: 'x', member: 'Mom', date: '2026-11-02' }] };
  console.assert(migrate(old) === 'moved' && old.people.length === 2 && old.entries[0].member === old.people[1].id && old.entries[0].member0 === 'Mom' && old.v === 3 && old.budgets['IN|2026-11'] && old.entries[0].ctry === 'IN' && famMonth(old, '2026-11', 'IN').spent === 40, 'family migrate');
  // build 197: a bill paid straight from the bank counts at once, even in a part where people log their spending;
  // money handed over and then logged counts once (the larger of the two), and the rest stays with them
  const k = { budgets: { 'IN|2026-12': { total: 20000, cur: 'INR', cats: [{ id: 'g', alloc: 15000 }, { id: 'd', alloc: 3000 }], rentMode: 'extra', carry: 'off' } }, people: [{ id: 'm1', name: 'A' }], allocs: [], entries: [] };
  allocate(k, { id: 'b1', a: -707, cur: 'INR', d: '2026-12-06', cat: 'bills' }, [{ part: 'g', amt: 707 }], '', 'IN');
  allocate(k, { id: 't1', a: -3000, cur: 'INR', d: '2026-11-28', cat: 'transfer' }, [{ part: 'd', amt: 3000 }], '', 'IN', '2026-12');
  k.entries.push({ id: 'k1', kind: 'expense', amt: 1000, cat: 'd', method: 'cash', member: 'm1', date: '2026-12-09', ctry: 'IN' }, { id: 'k2', kind: 'rent', amt: 4000, cat: '', member: 'm1', method: 'cash', date: '2026-12-05', ctry: 'IN' });
  const K = famMonth(k, '2026-12', 'IN'), Kg = K.cats[0], Kd = K.cats[1], Kp = K.cats[2];
  console.assert(Kg.used === 707 && Kg.left === 14293 && Kd.used === 3000 && Kd.withThem === 2000 && k.allocs[1].date === '2026-12-01', 'family bill and given', K);
  console.assert(Kp && Kp.pool && Kp.toSpend === 6000 && r2(K.cats.reduce((t, c) => t + c.left, 0)) === K.left && K.left === 20293, 'family pool: the parts add up to the month', K);
  console.assert(K.people[0].cash === 3000, 'rent held by a member is their cash', K.people);
  // carry forward only from a month that was used; a second country's budget is its own
  k.budgets['IN|2026-12'].carry = 'on'; console.assert(famMonth(k, '2026-12', 'IN').carryIn === 0, 'no carry from an unused month');
  k.budgets['IN|2027-01'] = { ...k.budgets['IN|2026-12'] }; console.assert(famMonth(k, '2027-01', 'IN').carryIn === 20293, 'carry from a used month');
  k.budgets['AE|2026-12'] = { total: 500, cur: 'AED', cats: [], rentMode: 'extra', carry: 'off' }; console.assert(famMonth(k, '2026-12', 'AE').left === 500 && famMonth(k, '2026-12', 'IN').left === 20293, 'one budget per country');
}
const F = () => { const f = (C.dom.family ||= blank()); if ((f.v || 1) < 3) { try { C.autoBackup && C.autoBackup('now'); } catch (e) {} if (migrate(f) === 'moved') save(); } return f; };
// the family budget open on the page is the chosen country's: one budget per country, the picker switches between them
const REG = () => F().region || 'IN', BK = (m = month) => REG() + '|' + m;
const FB = (m = month) => famBudget(F(), m, REG()), FM = (m = month, d = 0) => famMonth(F(), m, REG(), d);
// for the personal budget: how much of a row went to family, and all the family's allocations
C.famAllocated = id => { const f = C.dom.family; return f && f.allocs ? r2(allocsOf(f, id).reduce((s, a) => s + a.amt, 0)) : 0; };
/* a family expense typed as paid by bank, not linked yet, that matches a recorded payment (the Link chip): Personal leaves
   that payment out, so the money counts once, in Family, before the chip is tapped. Worked out again when anything changes. */
let pendKey = '', pendMap = new Map();
C.famPending = id => {
  const f = C.dom.family; if (!f || !(f.entries || []).length) return 0;
  const items = C.actItems ? C.actItems() : [], key = [(f.allocs || []).filter(live).length, items.length, C.dataVer, ...f.entries.map(e => e.id + e.amt + e.method + e.date + (e.deleted ? 'x' : ''))].join();
  if (key !== pendKey) { pendKey = key; pendMap = new Map();
    for (const e of f.entries) if (e.kind === 'expense' && !e.deleted && !e.row && e.method !== 'cash') {
      const B = famBudget(f, mKey(e.date), e.ctry || f.region || 'IN'), x = B && matchFor(f, e, nearRows(f, mKey(e.date), B.cur || 'INR').filter(r => !pendMap.has(r.id)));
      if (x) pendMap.set(x.id, e.amt);
    } }
  return pendMap.get(id) || 0;
};
C.famAllocs = () => { const f = C.dom.family; return f && f.allocs ? f.allocs.filter(live) : []; };
// cash from an ATM withdrawal you counted into your cash (Link › Cash) and then handed to a member leaves your cash in hand
// (india.js cashNow); a withdrawal never linked to your cash went straight to them
C.famCashGiven = (ctry, since) => r2(C.famAllocs().filter(a => a.atm && a.ctry === ctry && (a.at || 0) > since && (C.linkOf && (C.linkOf(a.row) || {}).to) === 'cash').reduce((s, a) => s + a.amt, 0));

/* ---------- Budget area: one switch for Personal, Family and Both ---------- */
C.budgetSeg = on => `<div class="seg bud-seg" role="tablist" aria-label="Budget">${[['d-budget', 'Personal'], ['family', 'Family'], ['budgets', 'Both']].map(([v, l]) => `<button type="button" role="tab" aria-selected="${on === v}" data-budmode="${v}">${l}</button>`).join('')}</div>`;
document.addEventListener('click', e => { const b = e.target.closest('[data-budmode]'); if (b) C.show(b.dataset.budmode); });
// one small country picker for the budget pages (Personal and Family), in place of a row of big buttons
C.budgetRegion = (on, attr) => `<select class="bud-reg" ${attr} aria-label="Country">${budCountries().map(c => `<option value="${c}"${c === on ? ' selected' : ''}>${esc(C.countryLabel ? C.countryLabel(c) : c)}</option>`).join('')}</select>`;

/* ---------- the Family page ---------- */
let month = mKey(iso(today()));
const view = C.addView('family', 'Family budget', true, paint);
const MONEY = (v, cur = 'INR') => C.ui.money(v, cur, { dec: 0 });
const personTile = `<span class="tbx-ic" style="--c:#7c6cf0"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-user"/></svg></span>`;
// a budget part named after two people ("A & B") can become two members: offered once, never done silently
const twoNames = n => { const m = String(n || '').match(/^\s*([A-Za-z][A-Za-z .]+?)\s*(?:&|\band\b)\s*([A-Za-z][A-Za-z .]+?)\s*$/); return m ? [m[1].trim(), m[2].trim()] : null; };
// rows in the transaction list that can feed the family: money out, in the month or a few days around it
// only payments in the budget's own currency: an India (INR) budget never lists UAE (AED) rows, for any country
const nearRows = (fam, m, cur, dayPad = 7) => { const from = C.iso(new Date(new Date(m + '-01T00:00:00').getTime() - dayPad * 864e5)), to = C.iso(new Date(new Date(nextM(m) + '-01T00:00:00').getTime() + (dayPad - 1) * 864e5));
  return (C.actItems ? C.actItems() : []).filter(x => x.a < 0 && (!cur || x.cur === cur) && x.d >= from && x.d <= to && rowLeft(fam, x) > 0.005); };
const days = (a, b) => Math.abs(new Date(a + 'T00:00:00') - new Date(b + 'T00:00:00')) / 864e5;
/* an expense typed by hand that is really a recorded payment: the same amount (bank) or cash with an ATM withdrawal
   that has room for it, within 5 days. Shown as a Link chip; nothing is linked until it's tapped. */
function matchFor(fam, e, rows) {
  if (e.kind !== 'expense' || e.row || e.deleted) return null;
  const ok = rows.filter(x => days(x.d, e.date) <= 5 && (e.method === 'cash' ? x.cat === 'cash' && rowLeft(fam, x) >= e.amt - 0.005 : Math.abs(Math.abs(x.a) - e.amt) < 0.01 && x.cat !== 'cash'));
  // nearest date first; for cash, the withdrawal it fits best (least room left over), so one ATM fills up before the next
  return ok.sort((x, y) => days(x.d, e.date) - days(y.d, e.date) || (e.method === 'cash' ? rowLeft(fam, x) - rowLeft(fam, y) : 0))[0] || null;
}
function linkEntry(fam, e, row) { // the typed expense becomes a link to the real row: counted once, the typed copy kept as removed
  const r = allocate(fam, row, [{ part: e.cat, member: e.member, amt: e.amt, date: e.date }], e.note || '', e.ctry || REG()); if (r.error) return r;
  e.deleted = Date.now(); e.linkedTo = row.id; log('Linked', { ...e, deleted: undefined }, r.made); return r;
}
function paint() {
  const fam = F(), reg = REG(), S = FM(), cur = (S && S.cur) || curOfC(reg), I = v => MONEY(v, cur);
  const base = { page: 'family', seg: 'family', month: { label: C.monthLabel(month), prev: 'data-fm="prev"', next: 'data-fm="next"' }, region: C.budgetRegion(reg, 'data-fmreg') };
  const foot = (fam.entries.length || fam.people.length || fam.allocs.length || S) ? `<div class="bud-btns">${S ? '<button type="button" class="ghost small" data-fm="reset">Reset</button>' : ''}<button type="button" class="ghost small danger" data-fm="delall">Delete all</button></div>` : '';
  if (fam.migrateFailed) { view.innerHTML = (C.budgetSeg ? C.budgetSeg('family') : '') + `<div class="card"><p class="sub">The family records couldn’t move to the new version, so nothing was changed. Your entries are as they were.</p></div>`; return; }
  if (!S) { view.innerHTML = (C.budgetSeg ? C.budgetSeg('family') : '') + `<div class="bu-mon"><b>${esc(C.monthLabel(month))}</b>${base.region}</div><div class="card"><p class="sub">Set the monthly family budget for ${esc(C.countryLabel ? C.countryLabel(reg) : reg)}: the total and its parts.</p><button type="button" data-fm="setup">Set budget</button></div>` + foot; return; }
  const B = S.B, rows = nearRows(fam, month, S.cur), act = S.people.filter(p => !p.archived);
  const offer = B.cats.map(c => [c, twoNames(c.name)]).find(([c, n]) => n && !n.every(x => fam.people.some(p => p.name.toLowerCase() === x.toLowerCase())) && !(fam.declined || []).includes(c.id));
  const items = C.actItems ? C.actItems() : [], itemOf = id => items.find(x => x.id === id), partName = id => (B.cats.find(c => c.id === id) || {}).name, who = id => (fam.people.find(p => p.id === id) || {}).name;
  // payments: each real row given to the family (its parts), then rent and expenses typed by hand
  const Am = (fam.allocs || []).filter(a => live(a) && mKey(a.date) === month), byRow = {};
  for (const a of Am) (byRow[a.row] ||= []).push(a);
  const pays = [...Object.entries(byRow).map(([id, L]) => { const x = itemOf(id) || { t: 'Payment', d: L[0].date, cur: L[0].cur }; return { d: x.d, at: 0, r: { attr: `data-fmrow="${esc(id)}"`, title: x.t, sub: `${C.nice(x.d)} · ${L.map(a => partName(a.part) || who(a.member) || '—').join(' · ')}${x.cat === 'cash' ? ' · cash' : ''}`, amt: L.reduce((t, a) => t + a.amt, 0), cur: L[0].cur } }; }),
    ...S.rows.map(e => { const mt = matchFor(fam, e, rows); return { d: e.date, at: e.at || 0, r: { attr: `data-fment="${e.id}"${mt ? ` data-fmmatch="${esc(mt.id)}"` : ''}`, title: e.kind === 'rent' ? 'Rent' : e.note || partName(e.cat) || 'Expense', sub: `${C.nice(e.date)}${e.kind === 'rent' ? (partName(e.cat) ? ' · to ' + esc(partName(e.cat)) : ' · family pool') + (who(e.member) ? ' · held by ' + esc(who(e.member)) : '') : (partName(e.cat) ? ' · ' + esc(partName(e.cat)) : '')} · ${e.method === 'cash' ? 'cash' : 'bank'}${e.kind === 'expense' ? ' · typed' : ''}`, amt: e.amt, pos: e.kind === 'rent', chip: mt ? 'Link' : '' } }; })]
    .sort((x, y) => y.d.localeCompare(x.d) || y.at - x.at);
  const showAll = view.dataset.more === month, shown = showAll ? pays : pays.slice(0, 5);
  const used = S.avail ? S.used / S.avail : 0, sources = {};
  for (const a of Am) { const k = a.from === 'cash' ? 'ATM cash' : 'Bank'; sources[k] = (sources[k] || 0) + (inBudgetCur(a, cur) || 0); }
  for (const e of S.rows) if (e.kind === 'expense') { const k = e.method === 'cash' ? 'Cash' : 'Bank'; sources[k] = (sources[k] || 0) + e.amt; }
  if (S.rentAssigned) sources['Rent cash'] = S.rentAssigned;
  const P = FM(prevM(month), 1), cashShare = S.givenAll ? Math.round(((sources['ATM cash'] || 0) + (sources.Cash || 0) + (sources['Rent cash'] || 0)) / S.givenAll * 100) : 0;
  const lefts = S.cats.filter(c => c.left > 0.5), overs = S.cats.filter(c => c.left < -0.5), unlinked = S.rows.filter(e => matchFor(fam, e, rows)).length;
  const findings = [
    lefts.length ? `${lefts.map(c => `${I(c.left)} of ${esc(c.name)}`).join(', ')} still to give${S.fromAcct ? ', in your account' : ''}` : overs.length ? '' : 'Everything planned is given',
    ...overs.map(c => `${esc(c.name)} is over by ${I(-c.left)}`),
    S.givenAll ? `Cash is ${cashShare}% of what was given` : '',
    S.rentIn ? `Rent ${I(S.rentIn)}: ${S.rentAssigned ? `${I(S.rentAssigned)} sent to parts` : 'kept in the family pool'}` : '',
    ...Object.entries(S.givenOther).map(([k, v]) => `${MONEY(v, k)} given in ${k} isn't counted: link it to the ${cur} that arrived`),
    unlinked ? `${unlinked} typed expense${unlinked === 1 ? '' : 's'} match${unlinked === 1 ? 'es' : ''} a recorded payment: tap Link to count ${unlinked === 1 ? 'it' : 'them'} once` : '',
    P ? `Against ${C.monthLabel(prevM(month))}: ${S.givenAll >= P.givenAll ? '+' : '−'}${I(Math.abs(S.givenAll - P.givenAll))} given` : 'Last month: nothing to compare yet'].filter(Boolean);
  const [y, mo] = month.split('-').map(Number), last = `${month}-${String(new Date(y, mo, 0).getDate()).padStart(2, '0')}`;
  const cum = C.budCum([...Am.map(a => [a.date, inBudgetCur(a, cur) || 0]), ...S.rows.filter(e => e.kind === 'expense' || inParts(B, e.cat)).map(e => [e.date, e.amt])], month + '-01', last);
  const html = C.budPage({ ...base,
    hero: { cap: 'Left this month', left: S.left, cur, frac: used, over: S.left < 0, sub: `of ${I(S.avail)} · budget ${I(B.total)}${B.rentMode === 'extra' && S.rentIn ? ' + rent ' + I(S.rentIn) : ''}${S.carryIn ? ' + carried ' + I(S.carryIn) : ''}`, stat: `Given ${I(S.givenAll)}` },
    parts: { add: 'data-fm="addpart"', empty: 'Add the parts of the budget: Dad, the household, …', rows: S.cats.map(c => ({ attr: c.pool ? 'data-fm="pool"' : `data-fmpart="${esc(c.id)}"`, name: c.name + (c.person && who(c.person) ? ' · ' + who(c.person) : ''), right: c.left < -0.5 ? 'Over by ' + I(-c.left) : c.left < 0.5 && c.toSpend > 0 ? 'Done' : I(c.left) + ' left', cls: c.left < -0.5 ? 'neg' : c.left < 0.5 ? 'bu-dim' : '', frac: c.toSpend ? c.used / c.toSpend : 0, over: c.left < -0.5 })) },
    payments: { link: 'data-fm="link"', empty: 'Link the payments that went to the family, or add an expense.', rows: shown.map(x => x.r), more: !showAll && pays.length > 5 ? `${pays.length - 5} more` : '' },
    extra: (Object.keys(S.givenOther).length ? `<div class="card"><p class="sub" style="margin:0">${Object.entries(S.givenOther).map(([k, v]) => `${MONEY(v, k)} given in ${k} isn't counted here: link it to the ${cur} that arrived (Activity › the payment › Link › Sent home)`).join('<br>')}</p></div>` : '') + (offer ? `<div class="card fm-offer"><span>Make <b>${esc(offer[1][0])}</b> and <b>${esc(offer[1][1])}</b> two members, each with their own cash?</span><div class="gd-btns"><button type="button" data-fmsplitnames="${esc(offer[0].id)}">Make members</button><button type="button" class="ghost" data-fmkeep="${esc(offer[0].id)}">Keep as one</button></div></div>` : ''),
    foot: `<div class="fm-chips"><button type="button" class="ghost" data-fm="add">Add expense</button><button type="button" class="ghost" data-fm="rent">Rent received</button><button type="button" class="ghost" data-fm="setup">Budget</button></div>
      <div class="bu-h"><span>Members</span><button type="button" class="bu-act" data-fm="member">+ Add member</button></div>
      <div class="card bu-list">${act.map(p => `<button type="button" class="fm-mem" data-fmmem="${esc(p.id)}">${personTile}<span class="fm-mt"><b>${esc(p.name)}</b><span>${p.relation ? esc(p.relation) + ' · ' : ''}spent ${I(p.spent)}</span></span>${p.cashIn ? `<span class="fm-mv"><b>${I(p.cash)}</b><span>cash held</span></span>` : ''}</button>`).join('') || '<p class="sub" style="margin:0">No members yet.</p>'}</div>
      ${fam.people.some(p => p.archived) ? `<details class="card"><summary>Archived members</summary>${fam.people.filter(p => p.archived).map(p => `<button type="button" class="fm-mem" data-fmmem="${esc(p.id)}">${personTile}<span class="fm-mt"><b>${esc(p.name)}</b><span>archived ${C.nice(p.archived)}</span></span></button>`).join('')}</details>` : ''}` + foot,
    insights: { title: `Family · ${C.monthLabel(month)}`, ring: used, stats: [['Given', I(S.givenAll)], ['From your account', I(S.fromAcct)], ['Rent', I(S.rentIn)], ['Left', I(S.left)]],
      byPart: S.cats.map(c => [c.name, c.given]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]), sources: Object.entries(sources).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]),
      cum: { ...cum, total: S.avail }, cumLabel: `Given through the month against ${Math.round(S.avail)} to spend`, findings } });
  view.innerHTML = html;
}
const inParts = (B, id) => !!id && B.cats.some(c => c.id === id);
const log = (what, before, after) => { F().audit.unshift({ at: Date.now(), what, before: before ?? null, after: after ?? null }); F().audit.length = Math.min(F().audit.length, 500); };
const methods = () => [['cash', 'Cash'], ['bank', 'Bank']];
async function entrySheet(e, kind) {
  const fam = F(), B = FB() || STARTER(), isRent = (e ? e.kind : kind) === 'rent', cur = B.cur || 'INR', act = fam.people.filter(p => !p.archived || (e && p.id === e.member));
  const v = await C.sheet({ title: e ? (isRent ? 'Rent' : 'Family expense') : isRent ? 'Rent received' : 'Add family expense', ok: 'Save', danger: false,
    fields: [{ id: 'amt', label: `Amount (${cur})`, type: 'number', value: e ? e.amt : '' },
      ...(isRent ? [] : [{ id: 'cat', label: 'Part of the budget', value: e ? e.cat : B.cats[0] && B.cats[0].id, options: B.cats.map(c => [c.id, c.name]) },
        { id: 'member', label: 'Spent by', value: e ? e.member || '' : '', options: [['', 'Not a member'], ...act.map(p => [p.id, p.name])] },
        { id: 'note', label: 'Note', value: e ? e.note : '' }]),
      ...(isRent ? [{ id: 'cat', label: 'Goes to', value: e ? e.cat || '' : '', options: [['', 'Family pool'], ...B.cats.map(c => [c.id, c.name])] },
        { id: 'member', label: 'Held by', value: e ? e.member || '' : '', options: [['', 'No one · kept aside'], ...act.map(p => [p.id, p.name])] }] : []),
      { id: 'method', label: isRent ? 'Received as' : 'Paid with', value: e ? (e.method === 'cash' ? 'cash' : 'bank') : 'cash', options: methods() },
      { id: 'date', label: 'Date', type: 'date', value: e ? e.date : (mKey(iso(today())) === month ? iso(today()) : month + '-01') }] });
  if (!v) return;
  const a = amt(v.amt); if (!(a > 0)) return;
  const rec = { kind: isRent ? 'rent' : 'expense', ctry: e ? e.ctry || REG() : REG(), amt: a, cat: v.cat || '', member: v.member || '', note: isRent ? '' : (v.note || '').trim(), method: v.method, date: v.date || iso(today()) };
  if (e) { const before = { ...e }; Object.assign(e, rec, { editedAt: Date.now() }); log('Changed', before, { ...e }); }
  else {
    // the same amount for the same part on the same day, entered twice: ask before keeping both
    const twin = fam.entries.find(x => !x.deleted && x.kind === rec.kind && x.amt === rec.amt && x.cat === rec.cat && x.date === rec.date);
    if (twin && !(await C.ask('This looks entered already', 'Add again', false, `${MONEY(rec.amt, cur)} on ${C.nice(rec.date)} is already in the list.`))) return;
    const n = { id: uid(), ...rec, status: 'ok', at: Date.now(), by: 'you' }; fam.entries.push(n); log('Added', null, n);
  }
  month = mKey(rec.date); save(); paint();
}
async function setupSheet() {
  const fam = F(), B = FB() || STARTER();
  const v = await C.sheet({ title: 'Family budget · ' + (C.monthLabel(month)), ok: 'Save', text: `${C.countryLabel ? C.countryLabel(REG()) : REG()}, from this month on. Past months keep their own budget.`,
    fields: [{ id: 'total', label: `Monthly budget (${B.cur || 'INR'})`, type: 'number', value: B.total },
      { id: 'newName', label: 'Add a part (name, optional)', value: '' }, { id: 'newAmt', label: 'Its amount', type: 'number', value: '' },
      { id: 'rentMode', label: 'Rent from the house, this month on', value: B.rentMode, options: [['extra', 'Extra money on top of the budget'], ['included', 'Part of the budget (you send less)']] },
      { id: 'carry', label: 'Money left at month end', value: B.carry, options: [['off', 'Start fresh each month'], ['on', 'Carry forward to next month']] }] });
  if (!v) return;
  const cats = B.cats.map(c => ({ ...c }));
  if ((v.newName || '').trim() && amt(v.newAmt) > 0) cats.push({ id: uid(), name: v.newName.trim(), alloc: amt(v.newAmt) });
  putBudget({ ...B, total: amt(v.total), cur: B.cur || curOfC(REG()), cats, rentMode: v.rentMode, carry: v.carry });
}
// a changed budget is a new version for the open month; months before keep theirs
function putBudget(nb) { const fam = F(), k = BK(); nb = { ...nb, at: Date.now(), v: ((fam.budgets[k] || {}).v || 0) + 1 }; log('Budget', fam.budgets[k] || null, nb); fam.budgets[k] = nb; save(); paint(); }
/* a part: add, edit, delete. Name, monthly plan, the person it's for, how its spending counts, and whether a change
   is for this month on or this month only; the sheet lists what's linked to it this month. */
async function partSheet(id) {
  const fam = F(), B = FB() || STARTER(), c = id ? B.cats.find(x => x.id === id) : { id: '', name: '', alloc: '', person: '' }; if (!c) return;
  const S = FM(), sc = S && S.cats.find(x => x.id === id), items = C.actItems ? C.actItems() : [];
  const linked = id ? [...(fam.allocs || []).filter(a => live(a) && a.part === id && mKey(a.date) === month).map(a => [`${(items.find(x => x.id === a.row) || {}).t || 'Payment'} · ${C.nice(a.date)}`, MONEY(a.amt, a.cur)]),
    ...(fam.entries || []).filter(e => !e.deleted && e.cat === id && mKey(e.date) === month).map(e => [`${e.kind === 'rent' ? 'Rent' : e.note || 'Typed expense'} · ${C.nice(e.date)}`, MONEY(e.amt, B.cur || 'INR')])] : [];
  const v = await C.sheet({ title: id ? c.name : 'Add part', ok: 'Save', text: sc ? `${MONEY(sc.used, B.cur)} used of ${MONEY(sc.toSpend, B.cur)} this month: bills ${MONEY(sc.direct, B.cur)}, handed over ${MONEY(sc.handed, B.cur)}${sc.withThem ? `, ${MONEY(sc.withThem, B.cur)} of it not logged as spent yet` : ''}` : '',
    fields: [{ id: 'name', label: 'Name', value: c.name }, { id: 'alloc', label: `Planned each month (${B.cur || 'INR'})`, type: 'number', value: c.alloc },
      { id: 'person', label: 'For a person (optional)', value: c.person || '', options: [['', 'No one · shared'], ...fam.people.filter(p => !p.archived || p.id === c.person).map(p => [p.id, p.name])] },
      { id: 'scope', label: 'Change', value: 'on', options: [['on', 'From this month on'], ['only', 'This month only']] }],
    lines: linked.length ? [['Linked this month', ''], ...linked] : null,
    html: id ? `<button type="button" class="ghost danger small" id="fmPartDel">Delete part</button>` : '' });
  if (!v || !(v.name || '').trim()) return;
  const n = { id: c.id || uid(), name: v.name.trim(), alloc: amt(v.alloc), person: v.person || '' };
  if (v.scope === 'only' && !fam.budgets[BK(nextM(month))]) fam.budgets[BK(nextM(month))] = { ...B, cats: B.cats.map(x => ({ ...x })) }; // next month keeps the plan as it was
  putBudget({ ...B, cats: id ? B.cats.map(x => x.id === id ? (({ logs, ...y }) => ({ ...y, ...n }))(x) : x) : [...B.cats, n] }); // the old Spending setting goes
}
// Link a payment: any recorded payment out around this month, then the split sheet (whole or parts of it)
async function linkSheet() {
  const fam = F(), S = FM(), rows = nearRows(fam, month, S && S.cur).sort((a, b) => b.d.localeCompare(a.d));
  if (!rows.length) return C.ask('No payments to link', 'OK', false, 'Payments out in and around this month that aren’t fully given yet show here.');
  const v = await C.sheet({ title: 'Link a payment', ok: 'Next', fields: [{ id: 'row', label: 'Recorded payment', value: rows[0].id, rows: rows.slice(0, 200).map(x => ({ v: x.id, cat: x.cat, title: x.t, sub: esc(`${C.nice(x.d)} · ${x.w || ''}${allocsOf(fam, x.id).length ? ` · ${C.ui.money(rowLeft(fam, x), x.cur, { show: true })} left` : ''}`), a: x.a, cur: x.cur })) }] });
  if (v) splitSheet(rows.find(x => x.id === v.row), month);
}
async function memberSheet(id) {
  const fam = F(), p = id && fam.people.find(x => x.id === id), S = FM(), I = v => MONEY(v, (S && S.cur) || curOfC(REG()));
  if (p) { // the person's summary first; Edit opens the form
    const P = (S && S.people.find(x => x.id === id)) || { spent: 0, given: 0, cash: 0, rows: [] };
    const last = fam.entries.filter(e => !e.deleted && e.member === id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
    const act = await C.sheet({ title: p.name, ok: 'Edit', cancel: 'Close', lines: [P.cashIn ? ['Cash they hold', I(P.cash)] : null, ['Given this month', I(P.given)], ['Spent this month', I(P.spent)], ...last.map(e => [`${C.nice(e.date)} · ${e.note || 'Expense'}`, I(e.amt)])].filter(Boolean),
      html: `<button type="button" class="ghost small" id="fmArch" data-id="${esc(id)}">${p.archived ? 'Bring back' : 'Archive'}</button>` });
    if (!act) return;
  }
  const v = await C.sheet({ title: p ? 'Edit ' + p.name : 'Add member', ok: 'Save', fields: [{ id: 'name', label: 'Name', value: p ? p.name : '' }, { id: 'relation', label: 'Relation (optional)', value: p ? p.relation || '' : '' }] });
  if (!v || !(v.name || '').trim()) return;
  if (p) { const before = { ...p }; Object.assign(p, { name: v.name.trim(), relation: (v.relation || '').trim() }); log('Member', before, { ...p }); }
  else { const n = { id: uid('m'), name: v.name.trim(), relation: (v.relation || '').trim(), archived: '' }; fam.people.push(n); log('Member', null, n); }
  save(); paint();
}
view.addEventListener('click', async e => {
  const b = e.target.closest('[data-fm],[data-fment],[data-fmpart],[data-fmmem],[data-fmsplitnames],[data-fmkeep],[data-fmrow],[data-budmore]'); if (!b) return; const d = b.dataset, fam = F();
  if (d.fmmatch && e.target.closest('.bu-chip')) { // Link chip: the typed expense becomes the recorded payment
    const x = fam.entries.find(y => y.id === d.fment), row = (C.actItems ? C.actItems() : []).find(y => y.id === d.fmmatch); if (!x || !row) return;
    const r = linkEntry(fam, x, row); if (r.error) return C.ask(r.error, 'OK', false, '');
    save(); C.renderAll && C.renderAll(); paint();
    C.undoToast && C.undoToast('Linked', `${x.note || 'Expense'} is now ${row.t}`, () => { for (const a of r.made) a.removed = Date.now(); delete x.deleted; delete x.linkedTo; log('Link undone', null, null); save(); C.renderAll && C.renderAll(); paint(); });
    return;
  }
  if (d.budmore) { view.dataset.more = month; return paint(); }
  if (d.fmrow) return splitSheet((C.actItems ? C.actItems() : []).find(y => y.id === d.fmrow));
  if (d.fment) {
    const x = fam.entries.find(y => y.id === d.fment); if (!x) return;
    const p = fam.people.find(y => y.id === x.member);
    const act = await C.sheet({ title: x.kind === 'rent' ? 'Rent' : x.note || 'Family expense', lines: [['Amount', MONEY(x.amt, (FB() || {}).cur)], ['Date', C.nice(x.date)], ['Paid with', x.method === 'cash' ? 'Cash' : 'Bank'], p && ['Spent by', p.name]].filter(Boolean), ok: 'Change', cancel: 'Close',
      html: '<button type="button" class="ghost danger small" id="fmDel">Remove</button>' });
    if (act) return entrySheet(x);
    return;
  }
  if (d.fmpart) return partSheet(d.fmpart);
  if (d.fmmem) return memberSheet(d.fmmem);
  if (d.fmsplitnames) { const c = (FB() || { cats: [] }).cats.find(x => x.id === d.fmsplitnames), n = c && twoNames(c.name); if (n) for (const name of n) if (!fam.people.some(p => p.name.toLowerCase() === name.toLowerCase())) { const m = { id: uid('m'), name, relation: '', archived: '' }; fam.people.push(m); log('Member', null, m); } save(); return paint(); }
  if (d.fmkeep) { (fam.declined ||= []).push(d.fmkeep); save(); return paint(); }
  const k = d.fm;
  if (k === 'prev') { month = prevM(month); paint(); } else if (k === 'next') { month = nextM(month); paint(); }
  else if (k === 'reset') { C.budgetReset('family', '', 'setup'); }
  else if (k === 'delall') { C.budgetReset('family', '', 'all'); }
  else if (k === 'addpart') partSheet(null); else if (k === 'link') linkSheet();
  else if (k === 'add') entrySheet(null, 'expense'); else if (k === 'rent') entrySheet(null, 'rent'); else if (k === 'setup' || k === 'pool') setupSheet(); else if (k === 'member') memberSheet(null);
});
// Remove inside a sheet: kept in the record as removed (nothing is ever lost), and recounted
document.addEventListener('click', e => {
  const id = e.target.id; if (!['fmDel', 'fmArch', 'fmPartDel'].includes(id)) return; const fam = F(); $('pkSheet').close('cancel');
  if (id === 'fmDel') { const x = fam.entries.find(y => y.id === view.dataset.open); if (!x) return; x.deleted = Date.now(); log('Removed', { ...x, deleted: undefined }, null); }
  else if (id === 'fmArch') { const p = fam.people.find(y => y.id === e.target.dataset.id); if (!p) return; const before = { ...p }; p.archived = p.archived ? '' : iso(today()); log('Member', before, { ...p }); }
  else { // Delete part: from this month on; earlier months and its payments stay; Undo puts it back
    const B = FB(), k = BK(), own = fam.budgets[k]; if (!B) return; const gone = B.cats.find(c => c.id === view.dataset.part);
    putBudget({ ...B, cats: B.cats.filter(c => c.id !== view.dataset.part) });
    C.undoToast && C.undoToast('Part deleted', gone ? gone.name : '', () => { const f = F(); if (own) f.budgets[k] = own; else delete f.budgets[k]; save(); paint(); }); return;
  }
  save(); paint();
});
view.addEventListener('change', e => {
  if (!e.target.matches('[data-fmreg]')) return; const fam = F(); fam.region = e.target.value; save(); paint(); // only switches which country's budget shows
});
view.addEventListener('click', e => { const r = e.target.closest('[data-fment]'); if (r) view.dataset.open = r.dataset.fment; const q = e.target.closest('[data-fmpart]'); if (q) view.dataset.part = q.dataset.fmpart; }, true);

/* ---------- Family on any transaction: give it, or parts of it, to members or budget parts ---------- */
async function splitSheet(row, forMonth = '') {
  const fam = F(); if (!row || !row.id || !(row.a < 0)) return C.ask('Only money that went out can go to family', 'OK', false, '');
  const B = FB(forMonth || mKey(row.d)) || FB(), act = fam.people.filter(p => !p.archived), left = rowLeft(fam, row);
  const opts = [...act.map(p => ['m:' + p.id, p.name]), ...((B && B.cats) || []).map(c => ['p:' + c.id, c.name])];
  if (!opts.length) return C.ask('Add a family member or set the family budget first', 'OK', false, '');
  const had = allocsOf(fam, row.id);
  const v = await C.sheet({ title: 'Give to family', text: `${row.t} · ${C.ui.money(Math.abs(row.a), row.cur, { show: true })}${had.length ? ` · ${C.ui.money(left, row.cur, { show: true })} not given yet` : ''}`, ok: 'Save',
    lines: had.map(a => [`${(fam.people.find(p => p.id === a.member) || B.cats.find(c => c.id === a.part) || { name: '—' }).name}`, C.ui.money(a.amt, a.cur, { show: true })]),
    fields: [1, 2, 3].flatMap(i => [{ id: 'to' + i, label: i === 1 ? 'To' : 'And to', value: i === 1 ? opts[0][0] : '', options: i === 1 ? opts : [['', '—'], ...opts] }, { id: 'amt' + i, label: `Amount (${row.cur})`, type: 'number', value: i === 1 ? left : '' }]),
    html: had.length ? '<button type="button" class="ghost danger small" id="fmUnalloc">Take back what was given</button>' : '' });
  if (!v) return;
  const parts = [1, 2, 3].filter(i => v['to' + i] && amt(v['amt' + i]) > 0).map(i => { const [k, id] = v['to' + i].split(':'); return { member: k === 'm' ? id : '', part: k === 'p' ? id : '', amt: v['amt' + i] }; });
  const r = allocate(fam, row, parts, '', REG(), forMonth);
  if (r.error) return C.ask(r.error, 'OK', false, `${C.ui.money(left, row.cur, { show: true })} of this payment can still be given.`);
  log('Given', null, r.made); save(); C.renderAll && C.renderAll(); paint();
}
let splitRow = null;
document.addEventListener('click', e => { if (!e.target.closest('[data-famsplit]')) return; const d = e.target.closest('dialog'); splitRow = C.lastItem ? C.lastItem() : null; if (d) d.close(); splitSheet(splitRow); });
document.addEventListener('click', e => {
  if (e.target.id !== 'fmUnalloc' || !splitRow) return; $('pkSheet').close('cancel');
  const fam = F(), gone = allocsOf(fam, splitRow.id); for (const a of gone) a.removed = Date.now(); log('Taken back', gone.map(a => ({ ...a, removed: undefined })), null); save(); C.renderAll && C.renderAll(); paint();
});

/* ---------- Both: Personal and Family together, every allocation counted once ---------- */
const vBoth = C.addView('budgets', 'Budgets', true, paintBoth);
function paintBoth() {
  const fam = F(), reg = C.region ? C.region() : 'AE', cur = curOfC(reg), M = v => MONEY(v, cur);
  const R = C.budgetOf && (C.settings.budgets || {})[reg] ? C.budgetOf(reg, 0) : null, S = famMonth(fam, month, reg);
  const base = { page: 'budgets', seg: 'budgets', month: { label: C.monthLabel(month), prev: 'data-bothm="-1"', next: 'data-bothm="1"' }, region: C.budgetRegion(reg, 'data-bothreg') };
  if (!R && !S) { vBoth.innerHTML = (C.budgetSeg ? C.budgetSeg('budgets') : '') + `<div class="bu-mon"><b>${esc(C.monthLabel(month))}</b>${base.region}</div><div class="card"><p class="sub">No personal or family budget in ${cur} yet.</p></div>`; return; }
  const own = R ? { left: R.left, plan: R.money, used: R.spent } : { left: 0, plan: 0, used: 0 }, fm = S ? { left: S.left, plan: S.avail, used: S.used } : { left: 0, plan: 0, used: 0 };
  const plan = own.plan + fm.plan, usedAll = own.used + fm.used;
  vBoth.innerHTML = C.budPage({ ...base,
    hero: { cap: 'Left this month, both', left: own.left + fm.left, cur, frac: plan ? usedAll / plan : 0, over: own.left + fm.left < 0, sub: `your own ${R ? M(own.left) : '—'} · family ${S ? M(fm.left) : '—'}`, stat: `${R ? 'Spent ' + M(own.used) : ''}${R && S ? ' · ' : ''}${S ? 'given to family ' + M(S.givenAll) : ''}` },
    parts: { rows: [R && { attr: 'data-budmode="d-budget"', name: 'Your own', right: (own.left < 0 ? 'Over by ' + M(-own.left) : M(own.left) + ' left'), cls: own.left < 0 ? 'neg' : '', frac: own.plan ? own.used / own.plan : 0, over: own.left < 0 },
      S && { attr: 'data-budmode="family"', name: 'Family', right: (fm.left < 0 ? 'Over by ' + M(-fm.left) : M(fm.left) + ' left'), cls: fm.left < 0 ? 'neg' : '', frac: fm.plan ? fm.used / fm.plan : 0, over: fm.left < 0 }].filter(Boolean) },
    foot: `<p class="sub" style="margin:8px 2px">Money given to family counts once: in Family, not as your own spending.</p>`,
    insights: { title: `Both · ${C.monthLabel(month)}`, ring: plan ? usedAll / plan : 0, stats: [['Your own spent', R ? M(own.used) : '—'], ['Given to family', S ? M(S.givenAll) : '—'], ['Left, your own', R ? M(own.left) : '—'], ['Left, family', S ? M(fm.left) : '—']],
      byTitle: 'By part, both', byPart: [...(R ? R.per.map(x => [x.g.name, x.spent]) : []), ...(S ? S.cats.map(c => ['Family · ' + c.name, c.given]) : [])].filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 10),
      sources: [['Your own', own.used], ['Family', S ? S.givenAll : 0]].filter(x => x[1] > 0), cum: { ...C.budCum([], month + '-01', month + '-28'), total: plan }, cumLabel: 'Both budgets',
      findings: [R && S ? `Together: ${M(usedAll)} used of ${M(plan)}` : '', R && R.toFamily ? `${M(R.toFamily)} you gave to family counts in Family only` : '', S && S.rentIn ? `Rent ${M(S.rentIn)} is family money, not your income` : ''].filter(Boolean) } });
}
vBoth.addEventListener('change', e => { if (e.target.matches('[data-bothreg]')) C.setRegion(e.target.value, true); });
vBoth.addEventListener('click', e => { const b = e.target.closest('[data-bothm]'); if (b) { month = +b.dataset.bothm < 0 ? prevM(month) : nextM(month); paintBoth(); } });

document.head.insertAdjacentHTML('beforeend', `<style>
#v-family .card,#v-budgets .card,#v-d-budget .card{margin-bottom:10px}.bud-seg{margin:0 0 12px}
.fm-r{display:flex;justify-content:space-between;align-items:center;gap:10px}.fm-ln{padding:6px 0;font-size:14px}.fm-ln span{color:var(--sub)}
.fm-mem{display:flex;width:100%;align-items:center;gap:12px;padding:10px 0;background:none!important;box-shadow:none!important;border:0;border-bottom:1px solid var(--line);border-radius:0;text-align:left;color:var(--ink);min-height:0}
.fm-mt{flex:1;min-width:0;display:flex;flex-direction:column}.fm-mt span{font-size:13px;color:var(--mute)}.fm-mv{display:flex;flex-direction:column;align-items:flex-end}.fm-mv span{font-size:12px;color:var(--mute)}
.fm-chips{display:flex;gap:8px;margin:12px 0 4px}.fm-chips button{flex:1;white-space:nowrap;font-size:14px;padding:0 8px}
.fm-offer span{display:block;font-size:14px}#v-family .gd-btns{display:flex;gap:8px;margin-top:10px}#v-family .gd-btns button{flex:1}
.bud-reg{width:auto;min-height:36px;height:36px;padding:0 28px 0 12px;font-size:14px;border-radius:18px;flex:none}
.bud-btns{display:flex;justify-content:center;gap:8px;margin:12px 0 14px}.bud-btns .danger{color:var(--neg,#e5484d)}
</style>`);
/* Two buttons on both budget pages (his ask, 25 Dec):
   Reset      clears the open page's budget setup (a country's, or the family's). No question; Undo puts it back.
   Delete all clears everything the budgets hold, including the transactions linked to them: every country's personal
              budget (its lines and the payments linked to them), the family's budget, expenses, rent, members and money
              given, the cash counts, the cash spends typed into Pocket, and the links of ATM withdrawals to your cash.
              Bank and card rows from statements and SMS stay; they can be linked again. One question first, then Undo. */
const typedCash = () => [...C.tx.filter(t => C.isCash && C.isCash(t)).map(t => ['tx', t]), ...C.dtx.filter(t => t.acct === 'cash').map(t => ['dtx', t])];
C.budgetReset = async (page, ctry, what = 'setup') => {
  const fam = F(), St = C.settings, P = (St.budgets ||= {}), cashRows = typedCash();
  const cashLinks = Object.entries(St.links || {}).filter(([, l]) => l.to === 'cash');
  if (what === 'all') {
    const lines = [['Budgets', `${Object.keys(P).length} personal, ${Object.keys(fam.budgets || {}).length ? 'family' : 'no family'}`], ['Family expenses and rent', String((fam.entries || []).filter(e => !e.deleted).length)],
      ['Family members', String((fam.people || []).length)], ['Money given to family', String((fam.allocs || []).filter(live).length)], ['Cash spends typed in', String(cashRows.length)], ['ATM withdrawals linked to cash', String(cashLinks.length)]];
    if (!(await C.sheet({ title: 'Delete all budget data?', text: 'Bank and card transactions from statements and SMS stay, so you can link them again.', lines, ok: 'Delete all', danger: true }))) return;
  }
  // the copy for Undo holds only what this action removes: rows and links come back only after Delete all
  const copy = JSON.stringify({ fam, P, cashStart: St.cashStart || null, cashLogged: St.cashLogged || null, links: what === 'all' ? cashLinks : [], rows: what === 'all' ? cashRows : [] });
  if (what === 'all') {
    for (const k of Object.keys(P)) delete P[k]; if (C.dom.budget) C.dom.budget.moved = 1; // the old India budget never comes back
    const keepMembers = fam.members; for (const k of Object.keys(fam)) delete fam[k]; Object.assign(fam, blank()); if (keepMembers) fam.members = keepMembers;
    delete St.cashStart; delete St.cashLogged; for (const [id] of cashLinks) delete St.links[id];
    const gone = new Set(cashRows.map(([, t]) => t)), mt = new Set(), md = new Set();
    for (let i = C.tx.length - 1; i >= 0; i--) if (gone.has(C.tx[i])) { mt.add(String(C.tx[i].date).slice(0, 7)); C.tx.splice(i, 1); }
    for (let i = C.dtx.length - 1; i >= 0; i--) if (gone.has(C.dtx[i])) { md.add(String(C.dtx[i].date).slice(0, 7)); C.dtx.splice(i, 1); }
    C.persist([...mt], true); C.dpersist([...md], true);
  } else if (page === 'family') { for (const k of Object.keys(fam.budgets || {})) if (k.startsWith(REG() + '|')) delete fam.budgets[k]; save(); }
  else { delete P[ctry]; C.persist([], true); }
  log(what === 'all' ? 'Deleted all budget data' : 'Reset', null, null); save(); C.renderAll && C.renderAll(); paint();
  C.undoToast && C.undoToast(what === 'all' ? 'Budget data deleted' : 'Budget reset', what === 'all' ? 'Bank and card rows kept' : 'Transactions kept', () => {
    const o = JSON.parse(copy), f = F();
    for (const k of Object.keys(P)) delete P[k]; Object.assign(P, o.P); for (const k of Object.keys(f)) delete f[k]; Object.assign(f, o.fam);
    if (o.cashStart) St.cashStart = o.cashStart; if (o.cashLogged) St.cashLogged = o.cashLogged; for (const [id, l] of o.links) (St.links ||= {})[id] = l;
    const mt = new Set(), md = new Set(); for (const [k, t] of o.rows) { (k === 'tx' ? C.tx : C.dtx).push(t); (k === 'tx' ? mt : md).add(String(t.date).slice(0, 7)); }
    C.persist([...mt], true); C.dpersist([...md], true); save(); C.renderAll && C.renderAll(); paint();
  });
};
C.famMonthNow = () => FM(); // the open month's figures (tests and other pages)
C.famSplit = row => splitSheet(row);
