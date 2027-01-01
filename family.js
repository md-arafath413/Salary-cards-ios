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
const mL = m => new Date(m + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }); // the one month label on every budget page
const curOfC = c => (C.worldCurOf ? C.worldCurOf(c) : c === 'IN' ? 'INR' : 'AED');
const budCountries = () => { const L = (C.worldCountries ? C.worldCountries() : []).slice(); for (const c of C.myCountries ? C.myCountries() : ['AE', 'IN']) if (!L.includes(c)) L.push(c); return L; };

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
/* A fixed bill (broadband, electricity, water tax, an EMI) belongs to one part and repeats every 1, 2, 3 or 12 months
   from its first month, until its last month if it has one. Only you add or change them. */
// a fixed bill's months come from the one schedule: every N months from its first month, until its last
export const billDue = (b, m) => !b.deleted && !!b.from && C.sched.inMonth({ first: b.from + '-01', every: +b.every || 1, until: b.until ? b.until + '-31' : '' }, m).length > 0;
const rowText = x => x ? [x.t, x.desc, x.shop, x.label0, x.note].filter(Boolean).join(' ').toLowerCase() : '';
/* What the bank already shows, put in by itself (a real record either way, the same as a link you make):
   a fixed bill paid from the bank → linked to its part as that bill; rent into the bank (the words you gave for it)
   → a rent record that waits for you to say where it goes. Something you removed is never put back. */
export function autoFind(fam, m, ctry) {
  const B = famBudget(fam, m, ctry); if (!B || !C.actItems) return false;
  const cur = B.cur || curOfC(ctry), items = C.actItems().filter(x => x.cur === cur && x.a), near = x => days(x.d, m + '-15') <= 22;
  let changed = false;
  for (const b of (fam.bills || []).filter(b => (b.ctry || ctry) === ctry && b.pay !== 'cash' && billDue(b, m) && B.cats.some(c => c.id === b.part))) {
    const w = String(b.find || b.name || '').toLowerCase().trim(); if (!w) continue;
    if ((fam.allocs || []).some(a => a.bill === b.id && (a.month || mKey(a.date)) === m)) continue; // found already (or removed by you)
    const x = items.find(y => y.a < 0 && near(y) && rowText(y).includes(w) && amtFits(b, y.a, 0.3) && rowLeft(fam, y) > 0.005);
    if (!x) continue;
    const r = allocate(fam, x, [{ amt: Math.min(rowLeft(fam, x), Math.abs(x.a)), part: b.part }], b.name, ctry, m);
    if (r.made) { for (const a of r.made) Object.assign(a, { kind: 'bill', bill: b.id, month: m, auto: 1 }); changed = true; }
  }
  const rw = String(B.rentFind || '').toLowerCase().trim();
  if (rw) for (const x of items.filter(y => y.a > 0 && mKey(y.d) === m && rowText(y).includes(rw)))
    if (!(fam.entries || []).some(e => e.row === x.id)) { fam.entries.push({ id: uid(), kind: 'rent', ctry, amt: r2(x.a), cat: '', member: '', note: '', method: 'bank', date: x.d, row: x.id, ask: 1, status: 'ok', at: Date.now(), by: 'auto' }); changed = true; }
  return changed;
}
const amtFits = (b, a, f) => b.vary || Math.abs(Math.abs(a) - b.amt) <= b.amt * f;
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
  const ex = rows.filter(e => e.kind === 'expense'), rentRows = rows.filter(e => e.kind === 'rent' && !e.ask); // rent waiting for your choice counts once you decide
  const spent = ex.reduce((s, e) => s + e.amt, 0), rentIn = rentRows.reduce((s, e) => s + e.amt, 0);
  const A = (fam.allocs || []).filter(a => live(a) && budOf(a) === ctry), Am = A.filter(a => mKey(a.date) === m);
  let carryIn = 0;
  const usedIn = pm => (fam.entries || []).some(e => !e.deleted && mine(e) && mKey(e.date) === pm) || A.some(a => mKey(a.date) === pm);
  const chose = (fam.monthEnd || {})[ctry + '|' + prevM(m)], carry = chose ? chose === 'carry' : B.carry === 'on';
  const P = depth < 3 ? famMonth(fam, prevM(m), ctry, depth + 1) : null; // last month: carried, given ahead, compared
  if (carry && depth < 36 && usedIn(prevM(m))) { const Q = P || famMonth(fam, prevM(m), ctry, depth + 1); if (Q) carryIn = Math.max(0, Q.left); }
  const extra = B.rentMode === 'extra', base = B.total + carryIn, avail = extra ? base + rentIn : base, youFund = extra ? B.total : Math.max(0, B.total - rentIn);
  const rentUsed = Math.min(rentIn, extra ? Math.max(0, spent - base) : spent);
  const given = { cur: 0, other: {} }; for (const a of Am) { const v = inBudgetCur(a, cur); if (v != null) given.cur += v; else given.other[a.cur] = r2((given.other[a.cur] || 0) + a.amt); }
  let items = null; const rowOf = id => ((items ||= new Map((C.actItems ? C.actItems() : []).map(x => [x.id, x]))).get(id));
  const V = a => inBudgetCur(a, cur) || 0, sum = (L, f) => L.reduce((t, x) => t + f(x), 0);
    const textOf = id => rowText(rowOf(id));
  const count = (al, ty, rt, partId) => { // one part's records → its figures
    const bills = sum(al.filter(a => kindOf(a, rowOf) === 'bill'), V), gave = sum(al.filter(a => kindOf(a, rowOf) !== 'bill'), V);
    const typedBank = sum(ty.filter(e => e.method !== 'cash'), e => e.amt), logged = sum(ty.filter(e => e.method === 'cash'), e => e.amt);
    const direct = bills + typedBank, handed = gave + rt, used = direct + Math.max(handed, logged);
    return { direct: r2(direct), handed: r2(handed), logged: r2(logged), withThem: r2(Math.max(0, handed - logged)), used: r2(used), linked: r2(bills + gave), spent: r2(sum(ty, e => e.amt)), rent: r2(rt), given: r2(used),
      // the records behind these figures, so a part's page lists exactly what was counted
      recs: { gave: al.filter(a => kindOf(a, rowOf) !== 'bill'), bills: al.filter(a => kindOf(a, rowOf) === 'bill'), cash: ty.filter(e => e.method === 'cash'), bank: ty.filter(e => e.method !== 'cash') }, ...billsOf(al, ty, partId) };
  };
  // this month's fixed bills of a part, each with what paid it: a bank payment linked to it (or one whose text has the
  // bill's words) or an expense typed for it. A bank bill not paid yet is kept back from the cash still to give.
  const billsOf = (al, ty, partId) => {
    const D = partId == null ? [] : (fam.bills || []).filter(b => (b.ctry || ctry) === ctry && b.part === partId && billDue(b, m)), used = new Set();
    const lines = D.map(b => { const w = String(b.find || b.name || '').toLowerCase().trim();
      const a = al.find(x => !used.has(x.id) && (x.bill === b.id || (!x.bill && w && kindOf(x, rowOf) === 'bill' && textOf(x.row).includes(w))));
      const e = !a && ty.find(x => !used.has(x.id) && (x.bill === b.id || (!x.bill && w && String(x.note || '').toLowerCase().includes(w))));
      const rec = a || e; if (rec) used.add(rec.id);
      return { bill: b, paid: rec ? r2(a ? V(a) : e.amt) : 0, rec: rec || null, by: a ? 'bank' : e ? (e.method === 'cash' ? 'cash' : 'you') : '' }; });
    return { billLines: lines, reserve: r2(sum(lines.filter(l => !l.rec && l.bill.pay !== 'cash'), l => l.bill.amt)) };
  };
  const inParts = new Set(B.cats.map(c => c.id));
  const cats = B.cats.map(c => { const rt = sum(rentRows.filter(e => e.cat === c.id), e => e.amt), k = count(Am.filter(a => a.part === c.id), ex.filter(e => e.cat === c.id), rt, c.id), toSpend = c.alloc + (extra ? rt : 0);
    k.recs.rent = rentRows.filter(e => e.cat === c.id);
    // Track spending: the part's own choice; a part never set tracks once cash spending is typed for it
    // given ahead: cash given past last month's plan (not spending past it) comes off this month's
    const pc = P && P.cats.find(x => x.id === c.id), ahead = pc && pc.logged <= pc.handed + 0.005 ? r2(Math.max(0, -pc.left)) : 0, left = r2(toSpend - k.used - ahead);
    return { ...c, ...k, track: c.track ?? k.logged > 0, toSpend: r2(toSpend), ahead, left, toGive: r2(Math.max(0, left - k.reserve)) }; });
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
  const prev = depth ? null : P;
  return { m, ctry, B, cur, spent: r2(spent), rentIn: r2(rentIn), rentUsed: r2(rentUsed), rentLeft: r2(rentIn - rentUsed), rentPool: r2(rentPool), carryIn: r2(carryIn), avail: r2(avail), youFund: r2(youFund),
    left: r2(avail - usedAll), used: r2(usedAll), givenAll: r2(usedAll), fromAcct: r2(fromAcct), rentAssigned: r2(rentAssigned),
    cats, byMember, people, given: r2(given.cur), givenOther: given.other, allocated: r2(planned),
    cashSpent: method('cash'), bankSpent: method('bank'), prevSpent: prev ? prev.spent : null,
    cash: r2(rows.filter(e => e.method === 'cash').reduce((s, e) => s + (e.kind === 'rent' ? e.amt : -e.amt), 0)), rows: rows.slice().sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0)) };
}
/* A pasted list of expenses (from Excel, Notes or WhatsApp): one expense a line, a date first, the amount last, what it
   was in between. Lines without both, and Total lines, are skipped. The year is the budget month's; a day-month order
   ("10/12") is read as day first. → [{ date, note, amt }] */
const MON3 = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export function readPaste(text, month) {
  const y0 = +month.slice(0, 4), out = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.replace(/[₹]|\bINR\b|\bRs\.?/gi, ' ').trim(); if (!line || /\btotal\b/i.test(line)) continue;
    let m, d, mo, y = y0, rest;
    if ((m = line.match(/^(\d{4})-(\d{1,2})-(\d{1,2})\b(.*)$/))) [y, mo, d, rest] = [+m[1], +m[2], +m[3], m[4]];
    else if ((m = line.match(/^(\d{1,2})[\s\-\/.]*([A-Za-z]{3})[a-z]*\.?(?:[\s\-\/,]+(\d{4}))?\b(.*)$/)) && MON3.includes(m[2].toLowerCase())) [d, mo, y, rest] = [+m[1], MON3.indexOf(m[2].toLowerCase()) + 1, m[3] ? +m[3] : y0, m[4]];
    else if ((m = line.match(/^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?\b(.*)$/)) && MON3.includes(m[1].toLowerCase())) [mo, d, y, rest] = [MON3.indexOf(m[1].toLowerCase()) + 1, +m[2], m[3] ? +m[3] : y0, m[4]];
    else if ((m = line.match(/^(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-](\d{2,4}))?\b(.*)$/))) [d, mo, y, rest] = [+m[1], +m[2], m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : y0, m[4]];
    else continue;
    const am = (rest || '').match(/^(.*?)[\s\t]*(-?\d[\d,]*(?:\.\d+)?)\s*$/); if (!am || !(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) continue;
    const amt = Math.abs(+am[2].replace(/,/g, '')), note = am[1].replace(/\s+/g, ' ').replace(/^[\s\-–:|,]+|[\s\-–:|,]+$/g, '').replace(/\s+[-–]\s+/g, ' – ');
    if (amt > 0 && note) out.push({ date: `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`, note, amt });
  }
  return out;
}
// what was typed as "Category – detail": the detail is the name, the category goes beside it (Other when there is none)
export const noteName = note => { const [a, ...b] = String(note || '').split(/\s+[–-]\s+/); return b.length ? [b.join(' – '), a] : [a || 'Expense', 'Other']; };
{ // made-up checks for the reader
  const L = readPaste('Date\tItem\tAmount (₹)\n3 Mar\tFood – Bread\t1,234\n5 Mar\tTuition\t250\n2026-03-07 Food - Beans 610\n09/03 Shop – Shoes ₹475\nMar 11 Repairs 1,050.50\n\tTotal\t3,619\nno date 300', '2026-03');
  console.assert(L.length === 5 && L[0].date === '2026-03-03' && L[0].note === 'Food – Bread' && L[0].amt === 1234 && L[2].note === 'Food – Beans' && L[3].date === '2026-03-09' && L[3].amt === 475 && L[4].amt === 1050.5, 'pasted list', L);
  console.assert(noteName('Food – Fruit & Nuts').join() === 'Fruit & Nuts,Food' && noteName('Tuition').join() === 'Tuition,Other', 'note name');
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
  k.monthEnd = { 'IN|2026-12': 'spent' }; console.assert(famMonth(k, '2027-01', 'IN').carryIn === 0, 'Mark as spent stops the carry'); k.monthEnd = { 'IN|2026-12': 'carry' }; k.budgets['IN|2026-12'].carry = 'off'; console.assert(famMonth(k, '2027-01', 'IN').carryIn === 20293, 'Carry forward chosen for the month');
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
const view = C.addView('family', 'Budget', true, paint);
const MONEY = (v, cur = 'INR') => C.ui.money(v, cur, { dec: 0 });
/* One wording for a part, on its row and its own page. A part is "given" when money was handed over for it (a transfer or
   cash linked to it, or rent sent to it) or it doesn't track its spending; then its state is Done, still to give, or over. */
const given = c => c.handed > 0.005 || c.track === false;
const num = (v, I) => I(v).replace(/^[A-Z]{3}\s*/, '');
const partState = (c, I) => { const done = c.toSpend > 0 && Math.abs(c.left) < 0.5;
  return done ? (given(c) ? 'Given · Done' : 'Done') : c.left < -0.5 ? `Over by ${I(-c.left)}` : c.toGive < 0.5 && c.reserve > 0.5 ? `${num(c.reserve, I)} bills due` : given(c) ? `${num(c.toGive ?? c.left, I)} to give` : `${I(c.used)} used`; };
const EVERY = [['1', 'Monthly'], ['2', 'Every 2 months'], ['3', 'Quarterly'], ['12', 'Yearly']];
const everyName = n => (EVERY.find(x => +x[0] === +n) || EVERY[0])[1];
const partLine = (c, I) => !c.track ? (c.toSpend > 0 && Math.abs(c.left) < 0.5 ? 'Completed' : `Given ${num(c.used, I)} of ${num(c.toSpend, I)}`) : c.logged > c.handed + 0.005 ? `Spent ${num(c.logged, I)} of ${num(c.handed, I)} given` : `Spent ${num(c.logged, I)} · ${num(c.withThem, I)} in hand`;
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
// bills and rent found among your payments: after your data changes (this month, last month and the month open here),
// and when you move to another month; drawing the page never finds or saves anything
const findIn = (...ms) => { const f = F(); let ch = false; for (const m of new Set(ms)) if (autoFind(f, m, REG())) ch = true; if (ch) save(); };
C.onChange('family bills', () => { const now = mKey(iso(today())); findIn(now, prevM(now), month); });
function paint() {
  const fam = F(), reg = REG(), S = FM(), cur = (S && S.cur) || curOfC(reg), I = v => MONEY(v, cur);
  const base = { page: 'family', seg: 'family', month: { label: mL(month), prev: 'data-fm="prev"', next: 'data-fm="next"' }, region: C.budgetRegion(reg, 'data-fmreg') };
  const foot = fam.entries.length || fam.people.length || fam.allocs.length || S; // anything to delete
  if (fam.migrateFailed) { view.innerHTML = (C.budgetSeg ? C.budgetSeg('family') : '') + `<div class="card"><p class="sub">The family records couldn’t move to the new version, so nothing was changed. Your entries are as they were.</p></div>`; return; }
  if (!S) { const has = Object.keys(fam.budgets || {}).map(k => k.split('|')[0]).filter((c, i, L) => c !== reg && L.indexOf(c) === i);
    view.innerHTML = C.budPage({ ...base, menu: foot ? [{ icon: 'logout', label: 'Delete all', sub: 'Plan, linked payments and typed expenses', danger: 1, run: () => C.budgetReset('family', reg, 'all') }] : [],
      empty: { title: `No family budget for ${C.countryLabel ? C.countryLabel(reg) : reg} yet`, text: `Set a limit and its parts.${has.length ? ` ${has.map(c => C.countryLabel ? C.countryLabel(c) : c).join(', ')} ${has.length === 1 ? 'has' : 'have'} its own family budget.` : ''}`, btn: '<button type="button" data-fm="setup">Set budget</button>' } }); return; }
  const B = S.B, rows = nearRows(fam, month, S.cur), act = S.people.filter(p => !p.archived);
  const offer = B.cats.map(c => [c, twoNames(c.name)]).find(([c, n]) => n && !n.every(x => fam.people.some(p => p.name.toLowerCase() === x.toLowerCase())) && !(fam.declined || []).includes(c.id));
  const items = C.actItems ? C.actItems() : [], itemOf = id => items.find(x => x.id === id), partName = id => (B.cats.find(c => c.id === id) || {}).name, who = id => (fam.people.find(p => p.id === id) || {}).name;
  // payments: each real row given to the family (its parts), then rent and expenses typed by hand
  const Am = (fam.allocs || []).filter(a => live(a) && mKey(a.date) === month), byRow = {};
  for (const a of Am) (byRow[a.row] ||= []).push(a);
  const part = id => { const i = B.cats.findIndex(c => c.id === id); return i < 0 ? null : { icon: C.budIcon(B.cats[i]), color: C.budColor(B.cats[i], i) }; };
  const look = id => part(id) || { icon: 'pie', color: 'var(--mute)' };
  // a typed bill matched to its bank row shows the ledger's name (one payment, one name); cash from an ATM keeps the name you typed
  const pays = [...Object.entries(byRow).map(([id, L]) => { const x = itemOf(id) || { t: 'Payment', d: L[0].date, cur: L[0].cur }, k = look(L[0].part); return { d: x.d, at: 0, r: { attr: `data-fmrow="${esc(id)}"`, ...k, title: x.t, sub: `${C.nice(x.d)} · ${esc(L.map(a => partName(a.part) || who(a.member) || 'Family pool').join(' · '))}`, amt: L.reduce((t, a) => t + a.amt, 0), cur: L[0].cur } }; }),
    ...S.rows.map(e => { const mt = matchFor(fam, e, rows), k = look(e.cat); return { d: e.date, at: e.at || 0, r: { attr: `data-fment="${e.id}"${mt ? ` data-fmmatch="${esc(mt.id)}"` : ''}`, ...k, title: e.kind === 'rent' ? 'Rent' : (mt && e.method !== 'cash' ? mt.t : '') || e.note || partName(e.cat) || 'Expense', sub: `${C.nice(e.date)} · ${e.kind === 'rent' ? (partName(e.cat) ? 'added to ' + esc(partName(e.cat)) : 'family pool') : (t => t === (e.note || '') ? (e.method === 'cash' ? 'cash' : 'bank') : esc(t))(partName(e.cat) || 'Family pool')}`, amt: e.amt, cur, pos: e.kind === 'rent', chip: mt ? 'Link' : '' } }; })]
    .sort((x, y) => y.d.localeCompare(x.d) || y.at - x.at);
  const showAll = view.dataset.more === month, shown = showAll ? pays : pays.slice(0, 5);
  const overs = S.cats.filter(c => c.left < -0.5), unlinked = S.rows.filter(e => matchFor(fam, e, rows)).length;
  const today = C.iso(new Date()), [y, mo] = month.split('-').map(Number), last = `${month}-${String(new Date(y, mo, 0).getDate()).padStart(2, '0')}`, open = today <= last && today >= month + '-01';
  const daysLeft = open ? Math.round((new Date(last + 'T00:00:00') - new Date(today + 'T00:00:00')) / 864e5) + 1 : 0;
  // month end: last month's money left, carried forward or marked as spent; your choice each month
  const PM = FM(prevM(month), 1), me = fam.monthEnd || {}, key = REG() + '|' + prevM(month);
  const ask = PM && PM.used > 0 && PM.left > 0.5 && !me[key] ? `<div class="card bu-me"><b>${esc(mL(prevM(month)))} ended with ${I(PM.left)} left</b><p class="sub">Carry it into this month, or mark it as spent.</p><div class="row"><button type="button" data-fmme="carry">Carry forward</button><button type="button" class="ghost" data-fmme="spent">Mark as spent</button></div></div>` : '';
  const rentPart = B.cats.find(c => S.rows.some(e => e.kind === 'rent' && e.cat === c.id));
  const html = C.budPage({ ...base, menuTitle: `Family · ${C.countryLabel ? C.countryLabel(reg) : reg}`,
    hero: { label: 'Family spending', icon: 'home', pill: B.rentMode === 'extra' ? 'Rent: extra money' : 'Rent: part of budget', info: ['Family spending', [['Budget', I(B.total)], S.rentIn ? ['Rent received', I(S.rentIn)] : null, S.carryIn ? ['Carried in', I(S.carryIn)] : null, ['To spend', I(S.avail)], ['Used', I(S.used)], ['Left', (S.left < 0 ? '−' : '') + I(Math.abs(S.left))]].filter(Boolean)],
      frac: S.avail ? S.used / S.avail : 0, over: S.left < 0, l1: `<b>${I(S.used)}</b> used`, l2: `<b>${I(S.avail)}</b> to spend`, big: (S.left < 0 ? '−' : '') + I(Math.abs(S.left)), small: open ? `left · ${daysLeft} day${daysLeft === 1 ? '' : 's'} to go` : 'left at the end', neg: S.left < 0 },
    tiles: [{ title: 'Rent', icon: 'home', color: '#a78bfa', frac: S.rentIn ? 1 : 0, p1: S.rentIn ? `<b>${I(S.rentIn)}</b> received` : 'No rent this month', p2: S.rentIn ? (rentPart ? `Added to <b>${esc(rentPart.name)}</b>` : 'In the family pool · tap to give it to a part') : 'Tap Rent when it comes', attr: 'data-fm="rentopen"' }, C.savingsTile ? C.savingsTile() : null].filter(Boolean),
    acts: [{ icon: 'plus', label: 'Expense', attr: 'data-fm="add"' }, { icon: 'home', label: 'Rent', attr: 'data-fm="rent"' }, { icon: 'send', label: 'Link', attr: 'data-fm="link"' }, { icon: 'bars', label: 'Insights', attr: 'data-budins="family"' }, { icon: 'pen', label: 'Edit', attr: 'data-fm="setup"' }],
    extra: S.rows.filter(e => e.kind === 'rent' && e.ask).map(e => `<div class="card bu-me"><b>Rent ${I(e.amt)} ${e.method === 'cash' ? `came in cash${who(e.member) ? ' · with ' + esc(who(e.member)) : ''}` : 'came into your bank'}</b><p class="sub">Say where it goes and how it counts.</p><div class="row"><button type="button" data-fmrentask="${esc(e.id)}">Decide</button></div></div>`).join('') + ask,
    parts: { add: 'data-fm="addpart"', empty: 'Add the parts of the budget: Dad, the household, …', hold: i => { const c = S.cats[i]; if (c && !c.pool) partSheet(c.id); }, reorder: (a, b) => { const L = B.cats.slice(), [c] = L.splice(a, 1); L.splice(b, 0, c); putBudget({ ...B, cats: L }); },
      rows: S.cats.map((c, i) => { const k = c.pool ? { icon: 'pie', color: '#9aa1a8' } : look(c.id), G = given(c), done = c.toSpend > 0 && Math.abs(c.left) < 0.5;
        return { attr: c.pool ? 'data-fm="setup"' : `data-fmpart="${esc(c.id)}"`, name: c.name + (c.person && who(c.person) ? ' · ' + who(c.person) : ''), ...k,
          sub: !c.pool && G ? partLine(c, I) : c.pool ? (c.toSpend < 0 ? 'Parts planned over the budget' : 'Not planned into a part') : c.rent && B.rentMode === 'extra' ? `${I(c.alloc).replace(/^[A-Z]{3}\s*/, '')} + rent ${I(c.rent).replace(/^[A-Z]{3}\s*/, '')}` : `${C.nice(month + '-01')} – ${C.nice(last)}`,
          frac: c.toSpend ? c.used / c.toSpend : 0, over: c.left < -0.5, plan: I(c.toSpend), used: partState(c, I), usedCls: done ? 'ok' : c.left < -0.5 ? 'neg' : '' }; }) },
    payments: { link: 'data-fm="link"', empty: 'Link the payments that went to the family, or add an expense.', rows: shown.map(x => x.r), more: !showAll && pays.length > 5 ? `${pays.length - 5} more` : '' },
    foot: `<div class="bu-h"><span>Members</span><button type="button" class="bu-act" data-fm="member">+ Add member</button></div>
      <div class="card bu-list">${act.map(p => `<button type="button" class="bu-row" data-fmmem="${esc(p.id)}">${personTile}<span class="bu-rt"><b>${esc(p.name)}</b><span>${p.relation ? esc(p.relation) : 'Member'}</span></span><span class="bu-rr"><b>${I(p.spent)}</b><span>spent</span></span></button>`).join('') || '<p class="sub" style="margin:10px 0">No members yet.</p>'}</div>
      ${fam.people.some(p => p.archived) ? `<details class="card"><summary>Archived members</summary>${fam.people.filter(p => p.archived).map(p => `<button type="button" class="bu-row" data-fmmem="${esc(p.id)}">${personTile}<span class="bu-rt"><b>${esc(p.name)}</b><span>archived ${C.nice(p.archived)}</span></span></button>`).join('')}</details>` : ''}`,
    menu: [{ icon: 'pen', label: 'Edit budget', sub: 'Limit, parts and rent option', run: setupSheet }, { icon: 'trend', label: 'Savings goal', sub: 'One goal for all your budgets', color: '#4ade80', run: () => C.savingsGoalSheet() },
      { icon: 'clock', label: 'Month end', sub: 'Carry forward or mark as spent', color: '#a78bfa', run: monthEndSheet }, { icon: 'back', label: 'Reset', sub: 'Start this plan again; payments stay', color: '#fb923c', run: () => C.budgetReset('family', REG(), 'setup') },
      { icon: 'logout', label: 'Delete all', sub: 'Plan, linked payments and typed expenses', danger: 1, run: () => C.budgetReset('family', REG(), 'all') }],
    insights: (period, withRent) => {
      const ms = period === 'year' ? Array.from({ length: +month.slice(5) }, (_, i) => `${month.slice(0, 4)}-${String(i + 1).padStart(2, '0')}`) : [month];
      const Ss = ms.map(m => m === month ? S : FM(m, 1)).filter(Boolean), used = Ss.reduce((t, X) => t + X.used, 0), budget = Ss.reduce((t, X) => t + (withRent ? X.avail : X.avail - (X.B.rentMode === 'extra' ? X.rentIn : 0)), 0), left = budget - used;
      const by = B.cats.map((c, i) => [c.name, C.budColor(c, i), Ss.reduce((t, X) => t + ((X.cats.find(x => x.id === c.id) || {}).used || 0), 0)]); const pool = Ss.reduce((t, X) => t + ((X.cats.find(x => x.pool) || {}).used || 0), 0); if (pool > 0) by.push(['Family pool', '#9aa1a8', pool]);
      const hist = []; for (let k = period === 'year' ? +month.slice(5) - 1 : 5; k >= 0; k--) { let m = month; for (let j = 0; j < k; j++) m = prevM(m); const X = m === month ? S : FM(m, 1); hist.push([new Date(m + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'short' }), X ? X.used : 0, m === month]); }
      return { cur, title: `Family · ${period === 'year' ? month.slice(0, 4) : mL(month)}`, chip: C.countryLabel ? C.countryLabel(reg) : reg, toggle: 'Include rent money', ring: { segs: by.filter(x => x[2] > 0).map(x => [x[1], x[2]]), total: I(used), label: 'Total used' },
        minis: [['#7cc0f2', 1, 'Budget', I(budget)], ['#f472b6', budget > 0 ? used / budget : 1, 'Used', I(used)], ['#4ade80', budget > 0 ? Math.max(0, left) / budget : 0, 'Left', (left < 0 ? '−' : '') + I(Math.abs(left))]],
        bars: { title: period === 'year' ? 'This year by month' : 'Last six months', unit: cur, rows: hist, plan: withRent ? S.avail : S.avail - (B.rentMode === 'extra' ? S.rentIn : 0) }, parts: by.filter(x => x[2] > 0).sort((a, b) => b[2] - a[2]),
        notes: [...overs.map(c => `${esc(c.name)} is over by ${I(-c.left)}`), ...Object.entries(S.givenOther).map(([k, v]) => `${MONEY(v, k)} in ${k} isn't counted: link it to the ${cur} that arrived`),
          unlinked ? `${unlinked} typed expense${unlinked === 1 ? '' : 's'} match${unlinked === 1 ? 'es' : ''} a recorded payment: tap Link to count ${unlinked === 1 ? 'it' : 'them'} once` : '', S.carryIn ? `${I(S.carryIn)} carried in from last month` : ''].filter(Boolean) };
    } });
  view.innerHTML = html;
  if (C.curView === 'fam-part') paintPart(); // a part's own page shows the same records, so it redraws with them
}
// month end for the family budget: last month's money left, carried forward or marked as spent
/* ---------- one part's own page: what was given for it, and, when it tracks its spending, what was spent from it ---------- */
let partId = '';
const vPart = C.addView('fam-part', 'Part', false, paintPart);
function openPart(id) { partId = id; C.show('fam-part'); }
function paintPart() {
  const fam = F(), S = FM(), c = S && S.cats.find(x => x.id === partId); if (!c) { vPart.innerHTML = '<div class="card"><p class="sub">This part is not in this month’s budget.</p></div>'; return; }
  const cur = S.cur, I = v => MONEY(v, cur), items = C.actItems ? C.actItems() : [], itemOf = id => items.find(x => x.id === id) || {}, R = c.recs;
  C.setTitle && C.setTitle('fam-part', c.name);
  C.pageMenu && C.pageMenu('fam-part', c.name, [{ icon: 'pen', label: 'Edit part', sub: 'Amount, name, icon, person', run: () => partSheet(c.id) }]);
  const done = c.toSpend > 0 && Math.abs(c.left) < 0.5, pill = done ? (c.track ? `Given ${num(c.handed, I)} · Done` : 'Done') : partState(c, I);
  const row = (attr, icon, color, t, sub, r, r2) => `<${attr ? 'button type="button"' : 'div'} class="bu-row" ${attr || ''}><span class="bu-ic" style="--c:${color}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${icon}"/></svg></span><span class="bu-rt"><b>${esc(t)}</b><span>${sub}</span></span><span class="bu-rr"><b>${r}</b>${r2 ? `<span>${r2}</span>` : ''}</span></${attr ? 'button' : 'div'}>`;
  // money given: transfers and cash linked to this part, and rent sent to it
  const gave = [...R.gave.map(a => ({ d: a.date, h: row(`data-fmrow="${esc(a.row)}"`, (itemOf(a.row).cat === 'cash' || a.from === 'cash') ? 'wallet' : 'send', '#3ccf72', itemOf(a.row).t || 'Payment', esc(`${C.nice(a.date)}${itemOf(a.row).w ? ' · ' + itemOf(a.row).w : ''}`), I(a.amt)) })),
    ...R.rent.map(e => ({ d: e.date, h: row(`data-fment="${e.id}"`, 'home', '#a78bfa', 'Rent', esc(C.nice(e.date)), I(e.amt)) }))].sort((a, b) => b.d.localeCompare(a.d)).map(x => x.h).join('');
  // paid by you straight to a shop or a bill: counted, but not taken from what was given
  const onBill = new Set(c.billLines.filter(l => l.rec).map(l => l.rec.id)); // shown once: under its fixed bill
  const direct = [...R.bills.filter(a => !onBill.has(a.id)).map(a => ({ d: a.date, h: row(`data-fmrow="${esc(a.row)}"`, 'doc', 'var(--mute)', itemOf(a.row).t || 'Payment', esc(C.nice(a.date)), I(a.amt)) })),
    ...R.bank.filter(e => !onBill.has(e.id)).map(e => ({ d: e.date, h: row(`data-fment="${e.id}"`, 'doc', 'var(--mute)', e.note || 'Expense', esc(`${C.nice(e.date)} · paid by bank`), I(e.amt)) }))].sort((a, b) => b.d.localeCompare(a.d)).map(x => x.h).join('');
  // spent from it, oldest first, each with what was still in hand after it
  let inHand = c.handed; const byDay = [];
  for (const e of R.cash.slice().sort((a, b) => a.date.localeCompare(b.date) || (a.at || 0) - (b.at || 0))) { inHand -= e.amt;
    if (!byDay.length || byDay[byDay.length - 1].d !== e.date) byDay.push({ d: e.date, rows: [] });
    const [nm, cat] = noteName(e.note), by = (fam.people.find(p => p.id === e.member) || {}).name;
    byDay[byDay.length - 1].rows.push(row(`data-fment="${e.id}"`, 'bag', 'var(--mute)', nm, esc(by ? `${cat} · ${by}` : cat), '−' + num(e.amt, I), inHand < -0.005 ? `<span class="neg">over by ${num(-inHand, I)}</span>` : `${num(inHand, I)} left`)); }
  const spent = byDay.map(x => `<div class="tbx-d">${esc(C.nice(x.d))}</div><div class="card bu-list">${x.rows.join('')}</div>`).join('');
  const hero = c.track
    ? `<div class="bu-hero ac-hero tall"><div class="bu-hh"><span class="bu-lab">${c.logged > c.handed + 0.005 ? 'Spent past what was given' : 'In hand'}</span><span class="bu-pill ac-upd">${esc(pill)}</span></div>
      <div class="bu-hb"><span class="bu-hl"><span>of ${esc(num(c.handed, I))} given</span><span>${esc(mL(month))}${c.direct ? ` · ${esc(num(c.direct, I))} paid directly` : ''}</span></span><span class="bu-big${c.logged > c.handed + 0.005 ? ' neg' : ''}">${c.logged > c.handed + 0.005 ? '−' : ''}${I(Math.abs(c.handed - c.logged))}</span></div>
      <div class="ac-tiles"><div class="ac-tile"><span>Given</span><b>${num(c.handed, I)}</b></div><div class="ac-tile"><span>Spent</span><b>${num(c.logged, I)}</b></div><div class="ac-tile"><span>In hand</span><b>${num(c.withThem, I)}</b></div></div></div>`
    : `<div class="bu-hero ac-hero"><div class="bu-hh"><span class="bu-lab">Given</span><span class="bu-pill ac-upd">${esc(pill)}</span></div>
      <div class="bu-hb"><span class="bu-hl"><span>of ${esc(num(c.toSpend, I))} for</span><span>${esc(mL(month))}</span></span><span class="bu-big">${I(c.used)}</span></div></div>`;
  const step = cur === 'INR' ? 500 : 50, take = Math.ceil(c.toGive / step) * step, bills = c.billLines.map(l => { const b = l.bill;
    const sub = `${everyName(b.every)} · ${l.rec ? `${{ bank: 'bank', cash: 'cash given', you: 'you paid' }[l.by]} · ${C.nice(l.rec.date)}` : b.pay === 'cash' ? 'cash · due' : 'bank · due'}`;
    return row(`data-fmbill="${esc(b.id)}"`, b.pay === 'cash' ? 'wallet' : 'doc', '#7cc0f2', b.name, esc(sub), l.rec ? I(l.paid) : (b.vary ? 'about ' : '') + I(b.amt), l.rec ? '<span class="ok">Paid</span>' : b.pay === 'cash' ? 'Mark paid' : 'Due'); }).join('');
  const plan = `<div class="bu-h"><span>Fixed bills</span><button type="button" class="bu-act" data-fm="addbill">+ Add bill</button></div>
    <div class="card bu-list">${bills || '<p class="empty">Bills this part pays each month or every few months: broadband, electricity, water tax, an EMI.</p>'}</div>
    ${c.ahead ? `<p class="note">${esc(num(c.ahead, I))} given ahead in ${esc(mL(prevM(month)))} counts here.</p>` : ''}
    ${c.toGive > 0.5 ? `<div class="card bu-give"><b>${I(c.toGive)} still to give</b><span class="sub">${[c.reserve ? `${num(c.reserve, I)} in bills is kept for the bank` : '', take - c.toGive > 0.5 ? `Taking out ${num(take, I)}? The extra ${num(take - c.toGive, I)} counts as given ahead next month.` : ''].filter(Boolean).map(esc).join(' · ')}</span></div>` : ''}`;
  vPart.innerHTML = `${hero}
    ${plan}
    <div class="card bu-tog"><span id="fpTrL">Track spending<small class="sub" style="display:block">${c.track ? 'See what the money given was spent on' : 'Off: giving the money is the end of it'}</small></span><input type="checkbox" role="switch" class="sw" aria-labelledby="fpTrL" data-fptrack ${c.track ? 'checked' : ''}></div>
    <div class="bu-h"><span>Money given</span><span><button type="button" class="bu-act" data-fm="rentto">+ Rent</button><button type="button" class="bu-act" data-fm="link">Link</button></span></div>
    ${c.rent && S.B.rentMode === 'extra' ? `<p class="note">Rent is extra money this month, so this part can use ${esc(num(c.toSpend, I))} (${esc(num(c.toSpend - c.rent, I))} + ${esc(num(c.rent, I))} rent). If the rent is part of the budget, change it in Edit.</p>` : ''}
    <div class="card bu-list">${gave || '<p class="empty">Link the transfer or cash you gave for this part.</p>'}</div>
    ${direct ? `<div class="bu-h"><span>Paid directly</span></div><div class="card bu-list">${direct}</div>` : ''}
    ${c.track ? `<div class="bu-h"><span>Spent from it</span><span><button type="button" class="bu-act" data-fm="paste">Paste</button><button type="button" class="bu-act" data-fm="add">+ Add expense</button></span></div>
      ${spent || `<div class="card bu-list"><p class="empty">Add what was spent from the money given.</p></div>`}`
      : `<p class="note">No expenses are asked for. Turn on Track spending any time to list what the money was spent on.</p>`}`;
}
/* Paste expenses: a list from Excel, Notes or WhatsApp → checked rows → cash (or bank) expenses of one part.
   A row already in Pocket for that part (the same amount within 3 days) starts unticked, so nothing counts twice. */
async function pasteSheet(part) {
  const fam = F(), B = FB(); if (!B || !B.cats.length) return C.ask('Set the family budget first', 'OK', false, '');
  const cur = B.cur || 'INR', v = await C.sheet({ title: 'Paste expenses', ok: 'Next', text: 'From Excel, Notes or WhatsApp: a date, what it was, and the amount on each line. A Total line is skipped.',
    html: '<textarea id="pk_paste" rows="10" placeholder="3 Mar   Food – Bread   250" style="width:100%;font-size:14px"></textarea>',
    fields: [{ id: 'cat', label: 'Part', value: part || B.cats[0].id, options: B.cats.map(c => [c.id, c.name]) }, { id: 'method', label: 'Paid with', value: 'cash', options: [['cash', 'Cash · from the money given'], ['bank', 'Bank']] }] });
  if (!v) return;
  const L = readPaste(($('pk_paste') || {}).value, month); if (!L.length) return C.ask('No expenses found', 'OK', false, 'Each line needs a date at the start and an amount at the end.');
  const near = (a, b) => days(a, b) <= 3, items = C.actItems ? C.actItems() : [];
  const dupOf = x => { const e = fam.entries.find(y => !y.deleted && y.kind === 'expense' && y.cat === v.cat && y.amt === x.amt && near(y.date, x.date)); if (e) return e.date;
    const a = (fam.allocs || []).find(y => live(y) && y.part === v.cat && Math.abs(y.amt - x.amt) < 0.005 && near(y.date, x.date)); return a ? a.date : ''; };
  const R = L.map(x => ({ ...x, dup: dupOf(x) }));
  const sum = R.filter(x => !x.dup).reduce((t, x) => t + x.amt, 0), n = R.filter(x => !x.dup).length;
  const rowsH = R.map((x, i) => { const [nm, cat] = noteName(x.note);
    return `<label class="bu-row fp-row"><input type="checkbox" data-fpck="${i}" data-amt="${x.amt}" ${x.dup ? '' : 'checked'}><span class="bu-rt"><b>${esc(nm)}</b><span>${esc(C.nice(x.date))} · ${esc(cat)}${x.dup ? ` · <em class="fp-dup">Already in Pocket (${esc(C.nice(x.dup))})</em>` : ''}</span></span><span class="bu-rr"><b>−${esc(num(x.amt, a => MONEY(a, cur)))}</b></span></label>`; }).join('');
  const ok = await C.sheet({ title: `${R.length} row${R.length === 1 ? '' : 's'} found`, ok: addLabel(n, sum, cur), cancel: 'Back',
    html: `<div class="card bu-list fp-list">${rowsH}</div>` });
  if (!ok) return;
  const pick = [...document.querySelectorAll('#pkSheet [data-fpck]')].filter(b => b.checked).map(b => R[+b.dataset.fpck]); if (!pick.length) return;
  const made = pick.map(x => ({ id: uid(), kind: 'expense', ctry: REG(), amt: x.amt, cat: v.cat, member: '', note: x.note, method: v.method, date: x.date, status: 'ok', at: Date.now(), by: 'you', src: 'paste' }));
  fam.entries.push(...made); log('Pasted', null, made); save(); paint();
  C.undoToast && C.undoToast(`${made.length} expense${made.length === 1 ? '' : 's'} added`, MONEY(made.reduce((t, x) => t + x.amt, 0), cur), () => { for (const x of made) x.deleted = Date.now(); log('Paste undone', null, null); save(); paint(); });
}
const addLabel = (n, sum, cur) => n ? `Add ${n} expense${n === 1 ? '' : 's'} · ${MONEY(sum, cur)}` : 'Nothing to add';
// ticking a row changes what the button adds
document.addEventListener('change', e => { if (!e.target.matches('#pkSheet [data-fpck]')) return; const L = [...document.querySelectorAll('#pkSheet [data-fpck]')].filter(b => b.checked);
  const ok = document.querySelector('#pkSheet button[value=ok]'), cur = (FB() || {}).cur || 'INR';
  if (ok) ok.textContent = addLabel(L.length, L.reduce((t, b) => t + +b.dataset.amt, 0), cur); });
// the switch is saved on the part, from this month on
async function setTrack(id, on) { const B = FB(); if (!B) return; putBudget({ ...B, cats: B.cats.map(x => x.id === id ? { ...x, track: !!on } : x) }); }
vPart.addEventListener('change', e => { if (e.target.matches('[data-fptrack]')) setTrack(partId, e.target.checked); });

async function monthEndSheet() {
  const fam = F(), PM = FM(prevM(month), 1), key = REG() + '|' + prevM(month), I = v => MONEY(v, (PM && PM.cur) || curOfC(REG()));
  const v = await C.sheet({ title: `${mL(prevM(month))} ended`, text: PM && PM.left > 0 ? `${I(PM.left)} was left in the family budget.` : 'Nothing was left over.', ok: 'Save',
    fields: [{ id: 'c', label: 'What happens to it', value: (fam.monthEnd || {})[key] || 'spent', options: [['carry', 'Carry forward: add it to this month'], ['spent', 'Mark as spent: close it, nothing moves']] }] });
  if (!v) return; (fam.monthEnd ||= {})[key] = v.c; save(); paint();
}
const inParts = (B, id) => !!id && B.cats.some(c => c.id === id);
const log = (what, before, after) => { F().audit.unshift({ at: Date.now(), what, before: before ?? null, after: after ?? null }); F().audit.length = Math.min(F().audit.length, 500); };
const methods = () => [['cash', 'Cash'], ['bank', 'Bank']];
// this month's rent: one opens as it is, several are listed first
async function pickRent(L, title) {
  if (L.length < 2) return L[0];
  const cur = (FB() || {}).cur || 'INR', v = await C.sheet({ title, ok: 'Next', fields: [{ id: 'r', label: 'Rent', value: L[0].id, options: L.map(e => [e.id, `${C.nice(e.date)} · ${MONEY(e.amt, cur)}`]) }] });
  return v && L.find(e => e.id === v.r);
}
const monthRent = () => ((FM() || {}).rows || []).filter(e => e.kind === 'rent');
// the Rent tile: the rent already received opens to change it (where it goes); no rent yet → Rent received
async function openRent() { const L = monthRent(); if (!L.length) return entrySheet(null, 'rent'); const e = await pickRent(L, 'Rent received'); if (e) entrySheet(e); }
// a part's "+ Rent": rent not yet given to a part is linked to this one; none → Rent received, going to this part
async function rentTo(part) {
  const B = FB(), c = B && B.cats.find(x => x.id === part); if (!c) return;
  const L = monthRent().filter(e => !inParts(B, e.cat)); if (!L.length) return entrySheet(null, 'rent', part);
  const e = await pickRent(L, 'Rent for ' + c.name), cur = B.cur || 'INR'; if (!e) return;
  if (L.length === 1 && !(await C.ask(`Add rent to ${c.name}?`, 'Add', false, `${MONEY(e.amt, cur)} received on ${C.nice(e.date)} counts as money given to ${c.name}.`))) return;
  const before = { ...e }; e.cat = part; e.editedAt = Date.now(); log('Changed', before, { ...e }); save(); paint();
}
async function entrySheet(e, kind, part = '', pre = null) {
  const fam = F(), B = FB() || STARTER(), isRent = (e ? e.kind : kind) === 'rent', cur = B.cur || 'INR', act = fam.people.filter(p => !p.archived || (e && p.id === e.member));
  const partOf = id => (B.cats.find(c => c.id === id) || {}).name || '';
  // what Save will do, in words, kept up to date as the form changes
  const say = v => { const a = amt(v.amt); if (!(a > 0)) return '';
    if (isRent) return `${MONEY(a, cur)} ${v.method === 'cash' ? 'cash' : 'into the bank'} ${partOf(v.cat) ? 'counts as money given to ' + partOf(v.cat) : 'stays in the family pool'}.`;
    return `${MONEY(a, cur)} spent ${v.method === 'cash' ? 'from the cash given to' : 'by bank for'} ${partOf(v.cat) || 'the family'}.`; };
  const v = await C.sheet({ title: e ? (isRent ? 'Rent' : 'Family expense') : isRent ? 'Rent received' : 'Add family expense', text: `${mL(month)} · ${C.countryLabel ? C.countryLabel(REG()) : REG()}`, ok: 'Save', say,
    fields: [{ id: 'amt', label: `Amount · ${cur}`, big: 1, step: 100, value: e ? e.amt : pre ? pre.amt : '' },
      ...(isRent ? [] : [{ id: 'note', label: 'What was it?', value: e ? e.note : pre ? pre.note : '', placeholder: 'Vegetables' },
        { id: 'cat', label: 'Part', value: e ? e.cat : part || (B.cats[0] && B.cats[0].id), options: B.cats.map(c => [c.id, c.name]) }]),
      { id: 'method', label: isRent ? 'Received as' : 'Paid with', value: e ? (e.method === 'cash' ? 'cash' : 'bank') : 'cash', options: methods() },
      ...(isRent ? [{ id: 'cat', label: 'Goes to', value: e ? e.cat || '' : part, options: [['', 'Family pool'], ...B.cats.map(c => [c.id, c.name])] }] : []),
      { id: 'date', label: 'When', type: 'date', value: e ? e.date : (mKey(iso(today())) === month ? iso(today()) : month + '-01') },
      isRent ? { id: 'member', label: 'Held by', value: e ? e.member || '' : '', options: [['', 'No one · kept aside'], ...act.map(p => [p.id, p.name])] }
        : { id: 'member', label: 'Spent by', value: e ? e.member || '' : '', options: [['', 'Not a member'], ...act.map(p => [p.id, p.name])] }] });
  if (!v) return;
  const a = amt(v.amt); if (!(a > 0)) return;
  const rec = { kind: isRent ? 'rent' : 'expense', ctry: e ? e.ctry || REG() : REG(), amt: a, cat: v.cat || '', member: v.member || '', note: isRent ? '' : (v.note || '').trim(), method: v.method, date: v.date || iso(today()), ...(pre && pre.bill ? { bill: pre.bill } : e && e.bill ? { bill: e.bill } : {}) };
  if (e) { const before = { ...e }; Object.assign(e, rec, { editedAt: Date.now() }); log('Changed', before, { ...e }); C.famPush && C.famPush(e); }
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
  const v = await C.sheet({ title: 'Family budget · ' + (mL(month)), ok: 'Save', text: `${C.countryLabel ? C.countryLabel(REG()) : REG()}, from this month on. Past months keep their own budget.`,
    fields: [{ id: 'total', label: `Monthly budget · ${B.cur || 'INR'}`, big: 1, step: 500, value: B.total },
      { id: 'newName', label: 'Add a part (name, optional)', value: '' }, { id: 'newAmt', label: 'Its amount', type: 'number', value: '' },
      { id: 'rentMode', label: 'Rent from the house', value: B.rentMode, options: [['extra', 'Extra money'], ['included', 'Part of budget']] },
      { id: 'rentFind', label: 'Rent in your bank shows as', value: B.rentFind || '', placeholder: 'A word from the bank SMS', more: 1, dflt: '' },
    ] });
  if (!v) return;
  const cats = B.cats.map(c => ({ ...c }));
  if ((v.newName || '').trim() && amt(v.newAmt) > 0) cats.push({ id: uid(), name: v.newName.trim(), alloc: amt(v.newAmt) });
  putBudget({ ...B, total: amt(v.total), cur: B.cur || curOfC(REG()), cats, rentMode: v.rentMode, rentFind: (v.rentFind || '').trim() });
}
/* A fixed bill of a part: only you add or change them (a member's phone can't). Paid from the bank: found by itself from
   its words. Paid in cash: Mark paid asks whose cash paid it. Delete: kept as removed, so past months still show it. */
async function billSheet(id, part) {
  const fam = F(), b = (fam.bills || []).find(x => x.id === id), B = FB(); if (!B) return; const cur = B.cur || 'INR';
  view.dataset.bill = id || '';
  const S = FM(), line = b && S && S.cats.flatMap(c => c.billLines || []).find(l => l.bill.id === b.id); // this month's line, if it's due
  const v = await C.sheet({ title: b ? b.name : 'Add a fixed bill', text: `Family budget · ${C.countryLabel ? C.countryLabel(REG()) : REG()}`, ok: b ? 'Save' : 'Add bill',
    foot: b ? [line && b.pay !== 'cash' ? (line.rec && line.by === 'bank' ? '<button type="button" class="pk-link" id="fmBillOff">Not this payment</button>' : !line.rec ? '<button type="button" class="pk-link" id="fmBillLink">Link payment</button>' : '') : '', '<button type="button" class="pk-link" id="fmBillDel">Delete bill</button>'].join('') : '',
    say: x => amt(x.amt) > 0 && x.name ? `${x.vary === 'on' ? 'About ' : ''}${MONEY(amt(x.amt), cur)} ${everyName(x.every).toLowerCase()} from ${mL(x.from)}${x.pay === 'cash' ? ', paid in cash' : ', found in your bank by itself'}.` : '',
    check: x => !(amt(x.amt) > 0) ? 'Type the amount' : !String(x.name || '').trim() ? 'Give the bill a name' : x.until && x.until < x.from ? 'The last month is before the first' : '',
    fields: [{ id: 'amt', label: `Amount (usual, if it changes) · ${cur}`, big: 1, step: 100, value: b ? b.amt : '' },
      { id: 'vary', label: 'The amount', value: b && b.vary ? 'on' : 'off', options: [['off', 'Same every time'], ['on', 'Changes (electricity, water)']] },
      { id: 'name', label: 'Name', value: b ? b.name : '', placeholder: 'Broadband', suggest: ['Broadband', 'Electricity', 'Gas', 'Water tax', 'Property tax', 'EMI'] },
      { id: 'part', label: 'Part', value: b ? b.part : part || (B.cats[0] && B.cats[0].id), options: B.cats.map(c => [c.id, c.name]) },
      { id: 'every', label: 'Repeats', value: String(b ? b.every : 1), options: EVERY },
      { id: 'from', label: 'First month', type: 'month', value: b ? b.from : month },
      { id: 'pay', label: 'Paid by', value: b ? b.pay : 'bank', options: [['bank', 'Your bank'], ['cash', 'Cash']] },
      { id: 'find', label: 'Bank SMS shows', value: b ? b.find || '' : '', placeholder: 'e.g. ACT Fibernet', when: x => x.pay !== 'cash' },
      { id: 'until', label: 'Last month', type: 'month', value: b ? b.until || '' : '', more: 1, dflt: '' }] });
  if (!v) return;
  const rec = { ctry: REG(), part: v.part, name: v.name.trim(), amt: amt(v.amt), every: +v.every || 1, from: v.from || month, until: v.until || '', vary: v.vary === 'on', pay: v.pay === 'cash' ? 'cash' : 'bank', find: v.pay === 'cash' ? '' : (v.find || '').trim() };
  if (b) { const before = { ...b }; Object.assign(b, rec, { editedAt: Date.now() }); log('Bill', before, { ...b }); }
  else { const n = { id: uid('b'), ...rec, at: Date.now() }; (fam.bills ||= []).push(n); log('Bill', null, n); }
  save(); paint();
}
// Link payment on a fixed bill: the payments of the month near the bill's amount (or all of them), the one you pick
// goes to the bill's part as that bill, all of it, the same record the auto-find makes
async function billLink(b) {
  const fam = F(), S = FM(), rows = nearRows(fam, month, S && S.cur).filter(x => x.a < 0 && rowLeft(fam, x) > 0.005).sort((a, b2) => b2.d.localeCompare(a.d));
  const near = b.vary ? [] : rows.filter(x => amtFits(b, x.a, 0.5)), list = near.length ? near : rows;
  if (!list.length) return C.ask('No payments to link', 'OK', false, 'Payments out in and around this month that aren’t linked yet show here.');
  const v = await C.sheet({ title: `Link ${b.name}`, text: near.length ? `Payments close to ${MONEY(b.amt, S.cur)}` : 'No payment close to the bill’s amount, so all of them', ok: 'Link',
    fields: [{ id: 'row', label: 'Payment', value: list[0].id, rows: list.slice(0, 100).map(x => ({ v: x.id, cat: x.cat, title: x.t, sub: esc(`${C.nice(x.d)} · ${x.w || ''}`), a: x.a, cur: x.cur })) }] });
  if (!v) return; const x = list.find(y => y.id === v.row); if (!x) return;
  const r = allocate(fam, x, [{ amt: rowLeft(fam, x), part: b.part }], b.name, REG(), month);
  if (!r.made) return C.ask('Couldn’t link it', 'OK', false, r.error || '');
  for (const a of r.made) Object.assign(a, { kind: 'bill', bill: b.id, month });
  log('Bill payment linked', null, r.made.map(a => ({ ...a }))); save(); paint();
}
// rent that came in by itself (your bank) or from a member: you say which part it goes to and how it counts
async function rentDecide(e) {
  const B = FB(); if (!B) return; const cur = B.cur || 'INR', who = id => (F().people.find(p => p.id === id) || {}).name;
  const v = await C.sheet({ title: 'Rent came in', text: `${MONEY(e.amt, cur)} · ${C.nice(e.date)} · ${e.method === 'cash' ? 'cash' + (who(e.member) ? ' with ' + who(e.member) : '') : 'into your bank'}`, ok: 'Save',
    fields: [{ id: 'cat', label: 'Goes to', value: e.cat || (B.cats[0] && B.cats[0].id) || '', options: [['', 'Family pool'], ...B.cats.map(c => [c.id, c.name])] },
      { id: 'mode', label: 'Counts as', value: B.rentMode, options: [['included', 'Part of budget'], ['extra', 'Extra money']] }],
    say: x => x.mode === 'included' ? 'It covers part of the plan, so you give that much less.' : 'It comes on top of the plan.' });
  if (!v) return;
  const before = { ...e }; e.cat = v.cat || ''; delete e.ask; log('Rent', before, { ...e });
  if (v.mode !== B.rentMode) putBudget({ ...B, rentMode: v.mode }); else { save(); paint(); }
}
// a changed budget is a new version for the open month; months before keep theirs
function putBudget(nb, m = month) { const fam = F(), k = BK(m); nb = { ...nb, at: Date.now(), v: ((fam.budgets[k] || {}).v || 0) + 1 }; log('Budget', fam.budgets[k] || null, nb); fam.budgets[k] = nb; save(); paint(); }
/* a part: add, edit, delete. Name, monthly plan, the person it's for, how its spending counts, and whether a change
   is for this month on or this month only; the sheet lists what's linked to it this month. */
async function partSheet(id) {
  const fam = F(), B = FB() || STARTER(), c = id ? B.cats.find(x => x.id === id) : { id: '', name: '', alloc: '', person: '' }; if (!c) return;
  const S = FM(), sc = S && S.cats.find(x => x.id === id), items = C.actItems ? C.actItems() : [];
  const linked = id ? [...(fam.allocs || []).filter(a => live(a) && a.part === id && mKey(a.date) === month).map(a => [`${(items.find(x => x.id === a.row) || {}).t || 'Payment'} · ${C.nice(a.date)}`, MONEY(a.amt, a.cur)]),
    ...(fam.entries || []).filter(e => !e.deleted && e.cat === id && mKey(e.date) === month).map(e => [`${e.kind === 'rent' ? 'Rent' : e.note || 'Typed expense'} · ${C.nice(e.date)}`, MONEY(e.amt, B.cur || 'INR')])] : [];
  const v = await C.sheet({ title: id ? c.name : 'Add part', ok: 'Save', text: sc ? `${MONEY(sc.used, B.cur)} used of ${MONEY(sc.toSpend, B.cur)} this month` : '',
    fields: [{ id: 'alloc', label: `Planned each month · ${B.cur || 'INR'}`, big: 1, step: 500, value: c.alloc }, { id: 'name', label: 'Name', value: c.name },
      { id: 'icon', label: 'Icon', value: C.budIcon(c), options: C.BUD_ICONS }, { id: 'color', label: 'Colour', value: (C.BUD_COLORS.find(([, h]) => h === C.budColor(c, B.cats.indexOf(c) < 0 ? B.cats.length : B.cats.indexOf(c))) || [''])[0], options: C.BUD_COLORS.map(([k]) => [k, k[0].toUpperCase() + k.slice(1)]) },
      { id: 'person', label: 'For a person (optional)', value: c.person || '', options: [['', 'No one · shared'], ...fam.people.filter(p => !p.archived || p.id === c.person).map(p => [p.id, p.name])] },
      { id: 'scope', label: 'Change', value: 'on', options: [['on', 'From this month on'], ['only', 'This month only']] }],
    lines: linked.length ? [['Linked this month', ''], ...linked] : null,
    foot: id ? `<button type="button" class="pk-link" id="fmPartDel">Delete part</button>` : '' });
  if (!v || !(v.name || '').trim()) return;
  const n = { id: c.id || uid(), name: v.name.trim(), alloc: amt(v.alloc), person: v.person || '', icon: v.icon, color: v.color };
  if (v.scope === 'only' && !fam.budgets[BK(nextM(month))]) fam.budgets[BK(nextM(month))] = { ...B, cats: B.cats.map(x => ({ ...x })) }; // next month keeps the plan as it was
  putBudget({ ...B, cats: id ? B.cats.map(x => x.id === id ? (({ logs, ...y }) => ({ ...y, ...n }))(x) : x) : [...B.cats, n] }); // the old Spending setting goes
}
// Link a payment: any recorded payment out around this month, then the split sheet (whole or parts of it)
async function linkSheet(part = '') {
  const fam = F(), S = FM(), rows = nearRows(fam, month, S && S.cur).sort((a, b) => b.d.localeCompare(a.d));
  if (!rows.length) return C.ask('No payments to link', 'OK', false, 'Payments out in and around this month that aren’t fully given yet show here.');
  const v = await C.sheet({ title: 'Link a payment', ok: 'Next', fields: [{ id: 'row', label: 'Recorded payment', value: rows[0].id, rows: rows.slice(0, 200).map(x => ({ v: x.id, cat: x.cat, title: x.t, sub: esc(`${C.nice(x.d)} · ${x.w || ''}${allocsOf(fam, x.id).length ? ` · ${C.ui.money(rowLeft(fam, x), x.cur, { show: true })} left` : ''}`), a: x.a, cur: x.cur })) }] });
  if (v) splitSheet(rows.find(x => x.id === v.row), month, part);
}
async function memberSheet(id) {
  const fam = F(), p = id && fam.people.find(x => x.id === id), S = FM(), I = v => MONEY(v, (S && S.cur) || curOfC(REG()));
  if (p) { // the person's summary first; Edit opens the form
    const P = (S && S.people.find(x => x.id === id)) || { spent: 0, given: 0, cash: 0, rows: [] };
    const last = fam.entries.filter(e => !e.deleted && e.member === id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
    const act = await C.sheet({ title: p.name, ok: 'Edit', cancel: 'Close', lines: [p.login ? ['Pocket login', p.login + (p.blocked ? ' · paused' : '')] : null, P.cashIn ? ['Cash they hold', I(P.cash)] : null, ['Given this month', I(P.given)], ['Spent this month', I(P.spent)], ...last.map(e => [`${C.nice(e.date)} · ${e.note || 'Expense'}`, I(e.amt)])].filter(Boolean),
      foot: `<button type="button" class="pk-link quiet" id="fmArch" data-id="${esc(id)}">${p.archived ? 'Bring back' : 'Archive'}</button>` });
    if (!act) return;
  }
  // a Pocket login lets the member add expenses from their own phone, to the parts you switch on for them
  const B = FB(), online = !!(window.__auth && window.__auth.store && window.__auth.store.uid()), link = location.origin + location.pathname.replace(/[^/]*$/, '') + 'member.html';
  const login = online ? [{ id: 'parts', label: 'Can add expenses to', value: p ? p.parts || [] : [], checks: (B ? B.cats : []).map(c => { const k = S && S.cats.find(x => x.id === c.id); return [c.id, c.name, !k ? '' : !(k.handed > 0) ? 'Waiting for the money to be given' : k.track ? 'Money given · tracking on' : 'Money given · Track spending is off']; }) },
    { id: 'lang', label: 'Their language', value: p && p.lang === 'ta' ? 'ta' : 'en', options: [['en', 'English'], ['ta', 'தமிழ் · Tamil']] },
    { id: 'rent', label: 'Rent in cash', value: p && p.rent ? '1' : '', options: [['', 'Can’t enter rent'], ['1', 'Can enter rent they receive']] },
    ...(p && p.uid ? [{ id: 'blocked', label: 'Access', value: p.blocked ? '1' : '', options: [['', 'Can sign in'], ['1', 'Paused · can’t sign in']] }] : []),
    { id: 'login', label: p && p.uid ? 'New login · username (blank keeps the current one)' : 'Login · username (optional)', value: '', type: 'text' },
    { id: 'pw', label: 'Password (8 or more)', value: '', type: 'password' }] : [];
  const v = await C.sheet({ title: p ? 'Edit ' + p.name : 'Add member', ok: 'Save',
    text: online ? `${p && p.login ? `Login: ${p.login}${p.blocked ? ' (paused)' : ''}. ` : ''}Members sign in at ${link}. A part takes their expenses once its money is given and Track spending is on.` : 'Sign in to Pocket to give this member a login.',
    fields: [{ id: 'name', label: 'Name', value: p ? p.name : '' }, { id: 'relation', label: 'Relation (optional)', value: p ? p.relation || '' : '' }, ...login] });
  if (!v || !(v.name || '').trim()) return;
  const sets = { name: v.name.trim(), relation: (v.relation || '').trim(), ...(online ? { parts: v.parts, lang: v.lang, blocked: v.blocked === '1', rent: v.rent === '1' } : {}) };
  let who = p;
  if (p) { const before = { ...p }; Object.assign(p, sets); log('Member', before, { ...p }); }
  else { who = { id: uid('m'), archived: '', ...sets }; fam.people.push(who); log('Member', null, who); }
  save(); paint();
  if (!online) return;
  if ((v.login || '').trim()) {
    try { const u = await C.famLogin(who, v.login, v.pw); save(); paint(); await C.sheet({ title: 'Login made', text: `${who.name} signs in at ${link} as ${u}, with the password you set.`, ok: 'Done', cancel: null }); }
    catch (er) { await C.ask('Login not made', 'OK', false, er.message); }
  } else C.famMemberSync(who);
}
const famClick = async e => {
  const me = e.target.closest('[data-fmme]'); if (me) { const fam = F(); (fam.monthEnd ||= {})[REG() + '|' + prevM(month)] = me.dataset.fmme; save(); paint(); return; }
  const b = e.target.closest('[data-fm],[data-fmbill],[data-fmrentask],[data-fment],[data-fmpart],[data-fmmem],[data-fmsplitnames],[data-fmkeep],[data-fmrow],[data-budmore]'); if (!b) return; const d = b.dataset, fam = F();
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
    const act = await C.sheet({ title: x.kind === 'rent' ? 'Rent' : x.note || 'Family expense', text: C.nice(x.date) + (x.remote ? ' · added on their phone' : ''),
      lines: [['Amount', MONEY(x.amt, (FB() || {}).cur)], [x.kind === 'rent' ? 'Received as' : 'Paid with', x.method === 'cash' ? 'Cash' : 'Bank'],
        [x.kind === 'rent' ? 'Goes to' : 'Part', ((FB() || { cats: [] }).cats.find(c => c.id === x.cat) || {}).name || (x.kind === 'rent' ? 'Family pool' : '—')],
        p && [x.kind === 'rent' ? 'Held by' : 'Spent by', p.name]].filter(Boolean), ok: 'Change',
      foot: `<button type="button" class="pk-link" id="fmDel">Remove this ${x.kind === 'rent' ? 'rent' : 'expense'}</button>` });
    if (act) return entrySheet(x);
    return;
  }
  if (d.fmpart) return openPart(d.fmpart);
  if (d.fmmem) return memberSheet(d.fmmem);
  if (d.fmsplitnames) { const c = (FB() || { cats: [] }).cats.find(x => x.id === d.fmsplitnames), n = c && twoNames(c.name); if (n) for (const name of n) if (!fam.people.some(p => p.name.toLowerCase() === name.toLowerCase())) { const m = { id: uid('m'), name, relation: '', archived: '' }; fam.people.push(m); log('Member', null, m); } save(); return paint(); }
  if (d.fmkeep) { (fam.declined ||= []).push(d.fmkeep); save(); return paint(); }
  if (d.fmrentask) { const x = fam.entries.find(y => y.id === d.fmrentask); return x && rentDecide(x); }
  if (d.fmbill) { const S = FM(), l = S && S.cats.flatMap(c => c.billLines || []).find(x => x.bill.id === d.fmbill);
    // a cash bill not paid yet: Mark paid is an expense of its part, paid from the cash given or by you
    if (l && !l.rec && l.bill.pay === 'cash') return entrySheet(null, 'expense', l.bill.part, { amt: l.bill.amt, note: l.bill.name, bill: l.bill.id });
    return billSheet(d.fmbill); }
  const k = d.fm;
  if (k === 'prev') { month = prevM(month); findIn(month); paint(); } else if (k === 'next') { month = nextM(month); findIn(month); paint(); }
  const here = e.currentTarget === vPart ? partId : '';
  if (k === 'addbill') billSheet(null, here); else if (k === 'addpart') partSheet(null); else if (k === 'link') linkSheet(here);
  else if (k === 'add') entrySheet(null, 'expense', here); else if (k === 'paste') pasteSheet(here); else if (k === 'rent') entrySheet(null, 'rent'); else if (k === 'rentopen') openRent(); else if (k === 'rentto') rentTo(here); else if (k === 'setup' || k === 'pool') setupSheet(); else if (k === 'member') memberSheet(null);
};
view.addEventListener('click', famClick); vPart.addEventListener('click', famClick);
// Remove inside a sheet: kept in the record as removed (nothing is ever lost), and recounted
document.addEventListener('click', e => {
  const id = e.target.id; if (!['fmDel', 'fmArch', 'fmPartDel', 'fmBillDel', 'fmBillLink', 'fmBillOff'].includes(id)) return; const fam = F(); $('pkSheet').close('cancel');
  if (id === 'fmBillLink' || id === 'fmBillOff') { const S = FM(), l = S && S.cats.flatMap(c => c.billLines || []).find(x => x.bill.id === view.dataset.bill); if (!l) return;
    // the bill form's close is still on its way: open the picker once it has landed, or the picker gets its close
    if (id === 'fmBillLink') return $('pkSheet').addEventListener('close', () => billLink(l.bill), { once: true });
    // a wrong match: the link comes off, kept as removed and marked with the bill, so it isn't found again
    const before = { ...l.rec }; Object.assign(l.rec, { bill: l.bill.id, month: month, removed: Date.now() }); log('Bill payment taken off', before, null); save(); return paint(); }
  if (id === 'fmBillDel') { const b = (fam.bills || []).find(y => y.id === view.dataset.bill); if (!b) return; const before = { ...b }; b.deleted = Date.now(); log('Bill', before, null); save(); return paint(); }
  if (id === 'fmDel') { const x = fam.entries.find(y => y.id === view.dataset.open); if (!x) return; x.deleted = Date.now(); log('Removed', { ...x, deleted: undefined }, null); C.famPush && C.famPush(x); }
  else if (id === 'fmArch') { const p = fam.people.find(y => y.id === e.target.dataset.id); if (!p) return; const before = { ...p }; p.archived = p.archived ? '' : iso(today()); log('Member', before, { ...p }); }
  else { // Delete part: from this month on; earlier months and its payments stay; Undo puts it back
    const B = FB(), k = BK(), own = fam.budgets[k]; if (!B) return; const gone = B.cats.find(c => c.id === view.dataset.part);
    putBudget({ ...B, cats: B.cats.filter(c => c.id !== view.dataset.part) });
    if (C.curView === 'fam-part') history.back(); // its page is gone with it
    C.undoToast && C.undoToast('Part deleted', gone ? gone.name : '', () => { const f = F(); if (own) f.budgets[k] = own; else delete f.budgets[k]; save(); paint(); }); return;
  }
  save(); paint();
});
view.addEventListener('change', e => {
  if (!e.target.matches('[data-fmreg]')) return; const fam = F(); fam.region = e.target.value; save(); paint(); // only switches which country's budget shows
});
const famMark = e => { const r = e.target.closest('[data-fment]'); if (r) view.dataset.open = r.dataset.fment; const q = e.target.closest('[data-fmpart]'); if (q) view.dataset.part = q.dataset.fmpart; };
view.addEventListener('click', famMark, true); vPart.addEventListener('click', famMark, true);

/* ---------- Family on any transaction: give it, or parts of it, to members or budget parts ---------- */
async function splitSheet(row, forMonth = '', part = '') {
  const fam = F(); if (!row || !row.id || !(row.a < 0)) return C.ask('Only money that went out can go to family', 'OK', false, '');
  const B = FB(forMonth || mKey(row.d)) || FB(), act = fam.people.filter(p => !p.archived), left = rowLeft(fam, row);
  // a bill you paid (electricity, groceries…) goes to a budget part; money you gave someone (a transfer, cash) goes to a person:
  // what it most likely is comes first
  const toPerson = /^(transfer|remit|cash|family|received)$/.test(row.cat || ''), P = act.map(p => ['m:' + p.id, p.name]), Q = ((B && B.cats) || []).map(c => ['p:' + c.id, c.name]);
  const opts = toPerson ? [...P, ...Q] : [...Q, ...P];
  if (!opts.length) return C.ask('Add a family member or set the family budget first', 'OK', false, '');
  const had = allocsOf(fam, row.id), nameOf = a => (fam.people.find(p => p.id === a.member) || (B && B.cats.find(c => c.id === a.part)) || { name: 'Family pool' }).name;
  // all of it is in the budget already: say where, and offer to move it (no empty "To … 0" rows)
  if (left <= 0.005 && had.length) {
    const cur0 = had.length === 1 ? (had[0].member ? 'm:' + had[0].member : had[0].part ? 'p:' + had[0].part : '') : '';
    const w = await C.sheet({ title: 'In the family budget', text: `${row.t} · ${C.ui.money(Math.abs(row.a), row.cur, { show: true })} · ${had.map(nameOf).join(', ')}`, ok: 'Save',
      fields: [{ id: 'to', label: 'Move to', value: cur0, options: cur0 ? opts : [['', 'Keep as it is'], ...opts] }], foot: '<button type="button" class="pk-link" id="fmUnalloc">Take back what was given</button>' });
    if (!w || !w.to || w.to === cur0) return; // unchanged: nothing moves
    for (const a of had) a.removed = Date.now();
    const [k, id] = w.to.split(':'), r = allocate(fam, row, [{ member: k === 'm' ? id : '', part: k === 'p' ? id : '', amt: Math.abs(row.a) }], '', REG(), forMonth);
    if (r.error) { for (const a of had) delete a.removed; return C.ask(r.error, 'OK', false, ''); }
    log('Moved', had.map(a => ({ ...a, removed: undefined })), r.made); save(); C.renderAll && C.renderAll(); return paint();
  }
  const v = await C.sheet({ title: toPerson ? 'Give to family' : 'Family budget', text: `${row.t} · ${C.ui.money(Math.abs(row.a), row.cur, { show: true })}${had.length ? ` · ${C.ui.money(left, row.cur, { show: true })} not given yet` : ''}`, ok: 'Save',
    lines: had.map(a => [`${(fam.people.find(p => p.id === a.member) || B.cats.find(c => c.id === a.part) || { name: '—' }).name}`, C.ui.money(a.amt, a.cur, { show: true })]),
    fields: [...[1, 2, 3].flatMap(i => [{ id: 'to' + i, label: i === 1 ? 'To' : 'And to', value: i === 1 ? (part && opts.some(o => o[0] === 'p:' + part) ? 'p:' + part : opts[0][0]) : '', options: i === 1 ? opts : [['', '—'], ...opts], ...(i > 1 ? { more: 1 } : {}) }, { id: 'amt' + i, label: `Amount (${row.cur})`, type: 'number', value: i === 1 ? left : '', ...(i > 1 ? { more: 1 } : {}) }]), // the extra rows: under More
      // what happens after: saved on each budget part this goes to (a member has no such choice)
      ...(B && B.cats.length ? [{ id: 'track', label: 'For a budget part', value: (() => { const c = B.cats.find(x => x.id === part) || B.cats.find(x => 'p:' + x.id === opts[0][0]); return c && c.track === false ? 'off' : 'on'; })(), options: [['on', 'Track what it’s spent on'], ['off', 'Just mark it given']] }] : [])],
    foot: had.length ? '<button type="button" class="pk-link" id="fmUnalloc">Take back what was given</button>' : '' });
  if (!v) return;
  const parts = [1, 2, 3].filter(i => v['to' + i] && amt(v['amt' + i]) > 0).map(i => { const [k, id] = v['to' + i].split(':'); return { member: k === 'm' ? id : '', part: k === 'p' ? id : '', amt: v['amt' + i] }; });
  const r = allocate(fam, row, parts, '', REG(), forMonth);
  if (r.error) return C.ask(r.error, 'OK', false, `${C.ui.money(left, row.cur, { show: true })} of this payment can still be given.`);
  log('Given', null, r.made);
  const parts2 = parts.map(x => x.part).filter(Boolean), Bm = FB(forMonth || mKey(row.d));
  if (v.track && parts2.length && Bm && Bm.cats.some(c => parts2.includes(c.id) && c.track !== (v.track === 'on'))) putBudget({ ...Bm, cats: Bm.cats.map(c => parts2.includes(c.id) ? { ...c, track: v.track === 'on' } : c) }, forMonth || mKey(row.d));
  save(); C.renderAll && C.renderAll(); paint();
}
let splitRow = null;
document.addEventListener('click', e => { if (!e.target.closest('[data-famsplit]')) return; const d = e.target.closest('dialog'); splitRow = C.lastItem ? C.lastItem() : null; if (d) d.close(); splitSheet(splitRow); });
document.addEventListener('click', e => {
  if (e.target.id !== 'fmUnalloc' || !splitRow) return; $('pkSheet').close('cancel');
  const fam = F(), gone = allocsOf(fam, splitRow.id); for (const a of gone) a.removed = Date.now(); log('Taken back', gone.map(a => ({ ...a, removed: undefined })), null); save(); C.renderAll && C.renderAll(); paint();
});

/* ---------- Both: Personal and Family together, every allocation counted once ---------- */
/* ---------- the savings plan: one goal over every budget ----------
   Saved in a month = salary that came in − what you spent (every Personal budget) − what the family used (every Family budget),
   in your salary's currency at the planning rate. Money sent home is neither: it only moves your money. */
const homeC = () => (C.settings.savings || {}).home || (['AE', 'IN', ...budCountries()].find(c => (C.actItems ? C.actItems() : []).some(x => x.cat === 'salary' && x.a > 0 && (x.cur === curOfC(c)))) || 'AE');
// in the salary's money; null when no rate is known (never 0: the page lists what it left out)
const toHome = (v, cur, hc, date) => { if (cur === hc) return v; const a = C.planRate ? C.planRate(cur, date) : null, b = C.planRate ? C.planRate(hc, date) : 1; return a && b ? v / a * b : null; }; // a month at that month's rate
const rateAt = (cur, hc, date) => cur === hc ? 1 : (C.planRate(cur, date) || 0) / (C.planRate(hc, date) || 1);
C.savingsOf = (m = month, withFixed = true) => {
  const hc = curOfC(homeC()), last = lastDay(m), from = m + '-01', fam = F(), items = C.actItems ? C.actItems() : [];
  const salary = items.filter(x => x.cat === 'salary' && x.a > 0 && x.cur === hc && x.d >= from && x.d <= last).reduce((t, x) => t + x.a, 0);
  // your own spending in the salary's country always counts, budget or not (a month without a Personal budget still has spending);
  // money sent home is not spent here (the family's use of it is counted on its side)
  const own = [...new Set([homeC(), ...Object.keys((C.settings.budgets) || {})])].map(c => { const cur = curOfC(c), v = C.spentIn ? C.spentIn(c, from, last, withFixed, true) : 0; return { kind: 'you', c, cur, v, home: toHome(v, cur, hc, last), rate: rateAt(cur, hc, last) }; });
  const fams = [...new Set(Object.keys(fam.budgets || {}).map(k => k.split('|')[0]))].map(c => { const S = famMonth(fam, m, c); return S ? { kind: 'family', c, cur: S.cur, v: S.used, plan: S.avail, home: toHome(S.used, S.cur, hc, last), rate: rateAt(S.cur, hc, last) } : null; }).filter(Boolean);
  const rows = [...own, ...fams].filter(r => r.v > 0 || r.plan), spent = rows.reduce((t, r) => t + (r.home ?? 0), 0), goal = +(C.settings.savings || {}).goal || 0;
  return { hc, salary: r2(salary), spent: r2(spent), saved: r2(salary - spent), goal, rows, missing: rows.filter(r => r.home == null && r.v > 0) };
};
C.savingsTile = () => { const v = C.savingsOf(C.iso(new Date()).slice(0, 7)), M = x => MONEY(Math.abs(x), v.hc);
  return { title: 'Savings', icon: 'trend', color: '#4ade80', frac: v.goal ? v.saved / v.goal : 0, p1: `<b>${v.saved < 0 ? '−' : ''}${M(v.saved)}</b> saved so far`, p2: v.missing.length ? `Leaves out ${v.missing.map(r => MONEY(r.v, r.cur)).join(', ')}: no rate` : v.goal ? `Goal <b>${M(v.goal)}</b> a month` : 'Set a savings goal', attr: 'data-budmode="budgets"' }; };
C.savingsGoalSheet = async () => {
  const s = (C.settings.savings ||= {}), hc = curOfC(homeC()), others = [...new Set([...Object.keys(C.settings.budgets || {}), ...Object.keys(F().budgets || {}).map(k => k.split('|')[0])].map(curOfC))].filter(c => c !== hc);
  const v = await C.sheet({ title: 'Savings goal', ok: 'Save', text: 'Saved = salary − your spending − what the family used. Money sent home only moves your money.',
    fields: [{ id: 'goal', label: `Save each month · ${hc}`, big: 1, step: 500, value: s.goal || '' }, ...others.map(c => ({ id: 'r_' + c, label: `Rate: ${c} for 1 ${hc} (empty: your latest transfer)`, type: 'number', value: (s.rates || {})[c] || '' }))] });
  if (!v) return; s.goal = amt(v.goal); s.rates = {}; for (const c of others) if (amt(v['r_' + c]) > 0) s.rates[c] = amt(v['r_' + c]); C.persist([], true); C.renderAll();
};

/* ---------- Both: the savings plan over every budget ---------- */
const vBoth = C.addView('budgets', 'Budget', true, paintBoth);
function paintBoth() {
  const v = C.savingsOf(month), hc = v.hc, M = x => MONEY(Math.abs(x), hc), S = x => (x < 0 ? '−' : '') + M(x), lbl = c => (C.countryLabel ? C.countryLabel(c) : c).replace(/^[\u{1F1E6}-\u{1F1FF}]{2}\s*/u, '');
  const base = { page: 'budgets', seg: 'budgets', month: { label: mL(month), prev: 'data-bothm="-1"', next: 'data-bothm="1"', nextOff: month >= C.iso(new Date()).slice(0, 7) }, region: `<span class="bu-chipr">${esc(hc)}</span>`, menuTitle: 'Both budgets',
    menu: [{ icon: 'trend', label: 'Savings goal', sub: v.goal ? `${M(v.goal)} a month` : 'Not set yet', color: '#4ade80', run: () => C.savingsGoalSheet() }, { icon: 'globe', label: 'Exchange rate', sub: 'For the savings plan only', run: () => C.savingsGoalSheet() }] };
  if (!v.rows.length) { vBoth.innerHTML = C.budPage({ ...base, empty: { title: 'No budgets yet', text: 'Set a Personal or a Family budget first; this page adds them up into your savings.', btn: '<button type="button" data-budmode="d-budget">Personal budget</button>' } }); return; }
  const total = v.rows.reduce((t, r) => t + (r.home ?? 0), 0) || 1, rateTxt = r => r.cur === hc ? '' : r.home == null ? ' · no rate yet, not counted' : ` at ${(r.rate || 0).toFixed(2)}`;
  const you = v.rows.find(r => r.kind === 'you' && r.cur === hc) || v.rows.find(r => r.kind === 'you'), fm = v.rows.find(r => r.kind === 'family');
  const R = you && C.budgetOf ? C.budgetOf(you.c, 0) : null, lim = R ? R.money + R.fixedPaid - R.sentHome : 0, I = (x, c) => MONEY(Math.abs(x), c);
  const tile = (r, title) => r ? (r.kind === 'you'
    ? { title, icon: 'wallet', color: '#7cc0f2', frac: lim ? r.v / lim : 0, p1: `<b>${I(r.v, r.cur)}</b> spent`, p2: lim ? `<b>${Math.round(r.v / lim * 100)}%</b> of the limit` : 'No limit set', attr: 'data-budmode="d-budget"' }
    : { title, icon: 'home', color: '#fb923c', frac: r.plan ? r.v / r.plan : 0, p1: `<b>${I(r.v, r.cur)}</b> of ${I(r.plan, r.cur).replace(/^[A-Z]{3}\s*/, '')}`, p2: `<b>${r.plan ? Math.round(r.v / r.plan * 100) : 0}%</b> used${rateTxt(r) ? ' ·' + rateTxt(r) : ''}`, attr: 'data-budmode="family"' }) : null;
  const rowsOf = list => list.map((r, i) => ({ attr: `data-budmode="${r.kind === 'you' ? 'd-budget' : 'family'}"`, name: `${r.kind === 'you' ? 'You' : 'Family'} · ${lbl(r.c)}`, icon: r.kind === 'you' ? 'wallet' : 'home', color: ['#7cc0f2', '#f472b6', '#fb923c', '#a78bfa'][i % 4],
    sub: r.cur === hc ? (r.kind === 'you' ? 'Parts and fixed bills' : 'Family budget') : `${I(r.v, r.cur)}${rateTxt(r)}`, frac: (r.home ?? 0) / total, plan: r.home == null ? '—' : M(r.home), used: r.home == null ? 'Not counted' : `${Math.round(r.home / total * 100)}% of all` }));
  vBoth.innerHTML = C.budPage({ ...base,
    hero: { label: 'Saved this month', icon: 'trend', color: '#4ade80', barColor: '#4ade80', pill: v.goal ? `Goal ${M(v.goal)}` : 'Set a goal', info: ['Saved this month', [['Salary in', M(v.salary)], ...v.rows.map(r => [`${r.kind === 'you' ? 'You' : 'Family'} · ${lbl(r.c)}`, r.home == null ? `${I(r.v, r.cur)} · no rate, not counted` : `${M(r.home)}${r.cur !== hc ? ' (' + I(r.v, r.cur) + ')' : ''}`]), ['Saved', S(v.saved)], v.goal ? ['Goal', M(v.goal)] : null].filter(Boolean)],
      frac: v.goal ? v.saved / v.goal : (v.salary ? v.saved / v.salary : 0), over: v.saved < 0, l1: v.salary ? `<b>${M(v.salary)}</b> salary` : 'No salary this month yet', l2: `<b>${M(v.spent)}</b> spent${v.missing.length ? ` · leaves out ${v.missing.map(r => I(r.v, r.cur)).join(', ')} (no rate)` : ''}`, big: S(v.saved), small: v.goal ? `saved · ${Math.max(0, Math.round(v.saved / v.goal * 100))}% of goal` : 'saved this month', neg: v.saved < 0 },
    tiles: [tile(you, `You · ${you ? lbl(you.c) : ''}`), tile(fm, `Family · ${fm ? lbl(fm.c) : ''}`)].filter(Boolean),
    acts: [{ icon: 'bars', label: 'Insights', attr: 'data-budins="budgets"' }, { icon: 'trend', label: 'Goal', attr: 'data-bothgoal' }, { icon: 'globe', label: 'Rate', attr: 'data-bothgoal' }, { icon: 'wallet', label: 'Personal', attr: 'data-budmode="d-budget"' }, { icon: 'home', label: 'Family', attr: 'data-budmode="family"' }],
    parts: { title: 'Where the money went', rows: rowsOf(v.rows) },
    insights: (period, withFixed) => {
      const ms = period === 'year' ? Array.from({ length: +month.slice(5) }, (_, i) => `${month.slice(0, 4)}-${String(i + 1).padStart(2, '0')}`) : [month], V = ms.map(m => C.savingsOf(m, withFixed));
      const salary = V.reduce((t, x) => t + x.salary, 0), spent = V.reduce((t, x) => t + x.spent, 0), saved = salary - spent, by = {};
      V.forEach(x => x.rows.forEach(r => { const k = `${r.kind === 'you' ? 'You' : 'Family'} · ${lbl(r.c)}`; by[k] = (by[k] || 0) + r.home; }));
      const cols = ['#7cc0f2', '#f472b6', '#fb923c', '#a78bfa', '#2dd4bf'], parts = Object.entries(by).map(([k, x], i) => [k, cols[i % cols.length], x]);
      const hist = []; for (let k = period === 'year' ? +month.slice(5) - 1 : 5; k >= 0; k--) { let m = month; for (let j = 0; j < k; j++) m = prevM(m); hist.push([new Date(m + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'short' }), Math.max(0, C.savingsOf(m, withFixed).saved), m === month]); }
      return { cur: hc, title: `Both · ${period === 'year' ? month.slice(0, 4) : mL(month)}`, chip: hc, toggle: 'Include fixed bills', ring: { segs: parts.filter(x => x[2] > 0).map(x => [x[1], x[2]]), total: M(spent), label: 'Spent, both sides' },
        minis: [['#7cc0f2', 1, 'Salary', M(salary)], ['#f472b6', salary ? spent / salary : 1, 'Spent', M(spent)], ['#4ade80', salary ? Math.max(0, saved) / salary : 0, 'Saved', S(saved)]],
        bars: { title: period === 'year' ? 'Saved each month' : 'Saved, last six months', unit: hc, rows: hist, plan: v.goal }, parts: parts.filter(x => x[2] > 0).sort((a, b) => b[2] - a[2]),
        notes: [v.goal && saved < v.goal * ms.length ? `${M(v.goal * ms.length - saved)} short of the goal` : v.goal ? 'Goal reached' : 'Set a savings goal in the ⋯ menu', ...v.rows.filter(r => r.cur !== hc).map(r => `${r.cur} counted ${rateTxt(r).trim()} for 1 ${hc}`)].filter(Boolean) };
    } });
}
vBoth.addEventListener('click', e => { if (e.target.closest('[data-bothgoal]')) { C.savingsGoalSheet(); return; } const b = e.target.closest('[data-bothm]'); if (b) { month = +b.dataset.bothm < 0 ? prevM(month) : nextM(month); findIn(month); paintBoth(); } });

document.head.insertAdjacentHTML('beforeend', `<style>
.fp-list{padding:2px 12px!important;margin:0}.fp-row{height:auto;min-height:64px;padding:8px 0;cursor:pointer}.fp-row input{flex:none;width:22px;height:22px;margin:0;accent-color:#3a8ee0}.fp-dup{font-style:normal;color:#f0a53a}.fp-row .bu-rt>span{white-space:normal}
#pkSheet #pk_paste{min-height:200px;font:400 14px/1.6 var(--font);border-radius:14px}
#v-family .card,#v-budgets .card,#v-d-budget .card{margin-bottom:10px}.bud-seg{margin:0 0 12px}
.fm-r{display:flex;justify-content:space-between;align-items:center;gap:10px}.fm-ln{padding:6px 0;font-size:14px}.fm-ln span{color:var(--sub)}
.fm-offer span{display:block;font-size:14px}#v-family .gd-btns{display:flex;gap:8px;margin-top:10px}#v-family .gd-btns button{flex:1}
.bud-reg{width:auto;min-height:36px;height:36px;padding:0 28px 0 12px;font-size:14px;border-radius:18px;flex:none}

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
