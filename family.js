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
const blank = () => ({ budgets: {}, entries: [], audit: [], people: [], allocs: [], v: 2 });
const save = () => C.dpersist([], true);
const mKey = d => String(d).slice(0, 7);
const prevM = m => { const [y, mo] = m.split('-').map(Number); return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`; };
const nextM = m => { const [y, mo] = m.split('-').map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`; };
const amt = v => Math.round((parseFloat(String(v ?? '').replace(/,/g, '')) || 0) * 100) / 100;
const r2 = v => Math.round(v * 100) / 100;
const uid = (p = 'f') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const STARTER = () => ({ total: 25000, cur: 'INR', cats: [{ id: 'dad', name: 'Dad · personal & medical', alloc: 10000 }, { id: 'gen', name: 'General family', alloc: 15000 }], rentMode: 'extra', carry: 'off' });
const live = a => !a.removed;

/* ---------- version 2: people as records (was a fixed list of names) ----------
   Each entry keeps its id and gets its member's id; the old name stays beside it (member0). Every month's totals are
   counted before and after; any difference puts everything back as it was and keeps the old version. */
const sig = S => S && [S.spent, S.rentIn, S.avail, S.left, S.cats.map(c => c.spent)];
const monthsOf = f => [...new Set([...Object.keys(f.budgets || {}), ...(f.entries || []).map(e => mKey(e.date))])].sort();
export function migrate(f) {
  if ((f.v || 1) >= 2) return 'current';
  f.people ||= []; f.allocs ||= []; f.entries ||= []; f.budgets ||= {}; f.audit ||= [];
  const before = JSON.stringify(monthsOf(f).map(m => sig(famMonth(f, m))));
  const names = [...new Set([...(f.members || []), ...f.entries.map(e => e.member).filter(Boolean)])], id = {};
  for (const n of names) { let p = f.people.find(x => x.name === n); if (!p) { p = { id: uid('m'), name: n, relation: '', archived: '' }; f.people.push(p); } id[n] = p.id; }
  for (const e of f.entries) if (e.member && id[e.member]) { e.member0 = e.member; e.member = id[e.member]; }
  if (JSON.stringify(monthsOf(f).map(m => sig(famMonth(f, m)))) !== before) {
    for (const e of f.entries) if (e.member0) { e.member = e.member0; delete e.member0; }
    f.people = []; f.migrateFailed = Date.now(); return 'failed';
  }
  f.v = 2; delete f.migrateFailed; return 'moved'; // the old list of names stays in f.members, unused
}

// the budget for a month: its own version, else the newest earlier one (a month you didn't change uses the last plan)
export function famBudget(fam, m) {
  if (fam.budgets[m]) return fam.budgets[m];
  const k = Object.keys(fam.budgets).filter(x => x < m).sort().pop();
  return k ? fam.budgets[k] : null;
}
// what of a real row is already given or split, and what's left of it
export const allocsOf = (fam, rowId) => (fam.allocs || []).filter(a => live(a) && a.row === rowId);
export const rowLeft = (fam, row, skip) => r2(Math.abs(row.a) - allocsOf(fam, row.id).filter(a => a.id !== skip).reduce((s, a) => s + a.amt, 0));
/* Give parts of one row: refused when they add up to more than what's left of it (the rule that stops double counting) */
export function allocate(fam, row, parts, note = '') {
  const want = r2(parts.reduce((s, p) => s + amt(p.amt), 0)), left = rowLeft(fam, row);
  if (!(want > 0)) return { error: 'Type an amount' };
  if (want > left + 0.005) return { error: `Only ${left} of this payment is left to give`, left };
  const from = row.cat === 'cash' || /^cash:/.test(row.acct || '') ? 'cash' : 'bank', ctry = row.cur === 'INR' ? 'IN' : String(row.k || '').startsWith('w:') ? row.k.slice(2) : 'AE';
  const made = parts.filter(p => amt(p.amt) > 0).map(p => ({ id: uid('a'), row: row.id, amt: amt(p.amt), cur: row.cur, ctry, member: p.member || '', part: p.part || '', from, atm: row.cat === 'cash' && !/^cash:/.test(row.acct || '') ? 1 : 0, date: p.date || row.d, note, at: Date.now() }));
  fam.allocs.push(...made); return { made };
}
// a given amount in the budget's currency: the row's own when it matches; money sent home uses the rupees that arrived
function inBudgetCur(a, cur) {
  if (a.cur === cur) return a.amt;
  const l = C.linkOf && C.linkOf(a.row), arr = l && l.to === 'home' && (C.actItems ? C.actItems() : []).find(x => x.id === l.ref);
  if (arr && arr.cur === cur) { const row = (C.actItems ? C.actItems() : []).find(x => x.id === a.row); return row ? r2(arr.a * a.amt / Math.abs(row.a)) : 0; }
  return null; // shown in its own currency, never converted at a guessed rate
}

/* Every figure for a month, from the records only. Rent "extra" adds to what can be spent; "included" pays part of the
   budget, so you send less. Carry forward brings last month's money left (never a shortfall). Members' cash runs on
   from month to month: cash given minus the cash they spent, up to the end of this month. */
export function famMonth(fam, m, depth = 0) {
  const B = famBudget(fam, m); if (!B) return null;
  const cur = B.cur || 'INR', end = m + '-31';
  const rows = (fam.entries || []).filter(e => !e.deleted && e.status !== 'rejected' && mKey(e.date) === m);
  const ex = rows.filter(e => e.kind === 'expense'), rentRows = rows.filter(e => e.kind === 'rent');
  const spent = ex.reduce((s, e) => s + e.amt, 0), rentIn = rentRows.reduce((s, e) => s + e.amt, 0);
  let carryIn = 0;
  if (B.carry === 'on' && depth < 36) { const P = famMonth(fam, prevM(m), depth + 1); if (P) carryIn = Math.max(0, P.left); }
  const base = B.total + carryIn, avail = B.rentMode === 'extra' ? base + rentIn : base, youFund = B.rentMode === 'extra' ? B.total : Math.max(0, B.total - rentIn);
  const rentUsed = Math.min(rentIn, B.rentMode === 'extra' ? Math.max(0, spent - base) : spent);
  const A = (fam.allocs || []).filter(live), Am = A.filter(a => mKey(a.date) === m);
  const given = { cur: 0, other: {} }; for (const a of Am) { const v = inBudgetCur(a, cur); if (v != null) given.cur += v; else given.other[a.cur] = r2((given.other[a.cur] || 0) + a.amt); }
  const cats = B.cats.map(c => { const s = ex.filter(e => e.cat === c.id).reduce((t, e) => t + e.amt, 0), g = Am.filter(a => a.part === c.id).reduce((t, a) => t + (inBudgetCur(a, cur) || 0), 0); return { ...c, spent: r2(s), given: r2(g), left: r2(c.alloc - s) }; });
  const other = ex.filter(e => !B.cats.some(c => c.id === e.cat)).reduce((t, e) => t + e.amt, 0); // a removed part's entries still count
  const people = (fam.people || []).map(p => {
    const mine = ex.filter(e => e.member === p.id), gv = Am.filter(a => a.member === p.id);
    const cashIn = A.filter(a => a.member === p.id && a.from === 'cash' && a.date <= end).reduce((t, a) => t + (inBudgetCur(a, cur) || 0), 0);
    const cashOut = (fam.entries || []).filter(e => !e.deleted && e.kind === 'expense' && e.member === p.id && e.method === 'cash' && e.date <= end).reduce((t, e) => t + e.amt, 0);
    return { ...p, spent: r2(mine.reduce((t, e) => t + e.amt, 0)), given: r2(gv.reduce((t, a) => t + (inBudgetCur(a, cur) || 0), 0)), cash: r2(cashIn - cashOut), cashIn: r2(cashIn), rows: mine };
  });
  const byMember = {}; for (const e of ex) { const p = (fam.people || []).find(x => x.id === e.member); const k = p ? p.name : e.member || '—'; byMember[k] = (byMember[k] || 0) + e.amt; }
  const method = k => r2(ex.filter(e => (k === 'cash') === (e.method === 'cash')).reduce((s, e) => s + e.amt, 0));
  const prev = depth ? null : famMonth(fam, prevM(m), 1);
  return { m, B, cur, spent: r2(spent), rentIn: r2(rentIn), rentUsed: r2(rentUsed), rentLeft: r2(rentIn - rentUsed), carryIn: r2(carryIn), avail: r2(avail), youFund: r2(youFund), left: r2(avail - spent),
    cats, other: r2(other), byMember, people, given: r2(given.cur), givenOther: given.other, allocated: r2(B.cats.reduce((s, c) => s + c.alloc, 0)),
    cashSpent: method('cash'), bankSpent: method('bank'), prevSpent: prev ? prev.spent : null,
    cash: r2(rows.filter(e => e.method === 'cash').reduce((s, e) => s + (e.kind === 'rent' ? e.amt : -e.amt), 0)), rows: rows.slice().sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0)) };
}
{ // made-up examples (the doc's section F)
  const f = { budgets: { '2026-12': { total: 25000, cats: [{ id: 'dad', alloc: 10000 }, { id: 'gen', alloc: 15000 }], rentMode: 'extra', carry: 'off' } }, people: [], allocs: [], entries: [
    { kind: 'rent', amt: 4000, date: '2026-12-05' }, { kind: 'expense', amt: 850, cat: 'dad', date: '2026-12-10' }, { kind: 'expense', amt: 26000, cat: 'gen', date: '2026-12-11' }] };
  const a = famMonth(f, '2026-12'); console.assert(a.avail === 29000 && a.left === 2150 && a.rentUsed === 1850 && a.cats[0].left === 9150, 'family extra');
  f.budgets['2026-12'].rentMode = 'included'; const b = famMonth(f, '2026-12'); console.assert(b.avail === 25000 && b.youFund === 21000 && b.rentUsed === 4000, 'family included');
  // one row of 10,000 split 6,000 + 4,000; a third part of 1 is refused
  const g = { budgets: { '2026-12': { total: 25000, cur: 'INR', cats: [{ id: 'dad', alloc: 10000 }, { id: 'gen', alloc: 15000 }], rentMode: 'extra' } }, people: [{ id: 'p1', name: 'A' }, { id: 'p2', name: 'B' }], allocs: [], entries: [] };
  const row = { id: 'r1', a: -10000, cur: 'INR', d: '2026-12-02', cat: 'transfer', acct: 'in:x' };
  allocate(g, row, [{ part: 'dad', amt: 6000 }, { part: 'gen', amt: 4000 }]); console.assert(allocate(g, row, [{ part: 'gen', amt: 1 }]).error && famMonth(g, '2026-12').given === 10000 && famMonth(g, '2026-12').cats[0].given === 6000, 'family split');
  // one ATM withdrawal of 4,000 shared by two people; one of them spends 500 cash: holds 1,500, the other 2,000
  const atm = { id: 'r2', a: -4000, cur: 'INR', d: '2026-12-03', cat: 'cash', acct: 'in:x' };
  allocate(g, atm, [{ member: 'p1', amt: 2000 }, { member: 'p2', amt: 2000 }]); g.entries.push({ kind: 'expense', amt: 500, cat: 'gen', member: 'p1', method: 'cash', date: '2026-12-04' });
  const P = famMonth(g, '2026-12').people; console.assert(P[0].cash === 1500 && P[1].cash === 2000 && rowLeft(g, atm) === 0, 'family cash');
  // the cash stays with them next month (decision 3)
  console.assert(famMonth(g, '2027-01').people[1].cash === 2000, 'family cash runs on');
  // moving to version 2 keeps every month's totals
  const old = { budgets: { '2026-11': { total: 100, cats: [{ id: 'x', alloc: 100 }], rentMode: 'extra' } }, members: ['Dad', 'Mom'], entries: [{ id: 'e1', kind: 'expense', amt: 40, cat: 'x', member: 'Mom', date: '2026-11-02' }] };
  console.assert(migrate(old) === 'moved' && old.people.length === 2 && old.entries[0].member === old.people[1].id && old.entries[0].member0 === 'Mom' && famMonth(old, '2026-11').spent === 40, 'family migrate');
}
const F = () => { const f = (C.dom.family ||= blank()); if ((f.v || 1) < 2) { try { C.autoBackup && C.autoBackup('now'); } catch (e) {} if (migrate(f) === 'moved') save(); } return f; };
// for the personal budget: how much of a row went to family, and all the family's allocations
C.famAllocated = id => { const f = C.dom.family; return f && f.allocs ? r2(allocsOf(f, id).reduce((s, a) => s + a.amt, 0)) : 0; };
C.famAllocs = () => { const f = C.dom.family; return f && f.allocs ? f.allocs.filter(live) : []; };
// cash from an ATM withdrawal you counted into your cash (Link › Cash) and then handed to a member leaves your cash in hand
// (india.js cashNow); a withdrawal never linked to your cash went straight to them
C.famCashGiven = (ctry, since) => r2(C.famAllocs().filter(a => a.atm && a.ctry === ctry && (a.at || 0) > since && (C.linkOf && (C.linkOf(a.row) || {}).to) === 'cash').reduce((s, a) => s + a.amt, 0));

/* ---------- Budget area: one switch for Personal, Family and Both ---------- */
C.budgetSeg = on => `<div class="seg bud-seg" role="tablist" aria-label="Budget">${[['d-budget', 'Personal'], ['family', 'Family'], ['budgets', 'Both']].map(([v, l]) => `<button type="button" role="tab" aria-selected="${on === v}" data-budmode="${v}">${l}</button>`).join('')}</div>`;
document.addEventListener('click', e => { const b = e.target.closest('[data-budmode]'); if (b) C.show(b.dataset.budmode); });
// one small country picker for the budget pages (Personal and Family), in place of a row of big buttons
const curOfC = c => (C.worldCurOf ? C.worldCurOf(c) : c === 'IN' ? 'INR' : 'AED');
const budCountries = () => { const L = (C.worldCountries ? C.worldCountries() : []).slice(); for (const c of ['AE', 'IN']) if (!L.includes(c)) L.push(c); return L; };
C.budgetRegion = (on, attr) => `<select class="bud-reg" ${attr} aria-label="Country">${budCountries().map(c => `<option value="${c}"${c === on ? ' selected' : ''}>${esc(C.countryLabel ? C.countryLabel(c) : c)}</option>`).join('')}</select>`;

/* ---------- the Family page ---------- */
let month = mKey(iso(today()));
const view = C.addView('family', 'Family budget', true, paint);
const MONEY = (v, cur = 'INR') => C.ui.money(v, cur, { dec: 0 });
const bar = (k, over) => `<div class="fm-bar${over ? ' over' : ''}"><i style="width:${Math.round(Math.min(1, Math.max(0, k)) * 100)}%"></i></div>`;
const personTile = `<span class="tbx-ic" style="--c:#7c6cf0"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-user"/></svg></span>`;
// a budget part named after two people ("A & B") can become two members: offered once, never done silently
const twoNames = n => { const m = String(n || '').match(/^\s*([A-Za-z][A-Za-z .]+?)\s*(?:&|\band\b)\s*([A-Za-z][A-Za-z .]+?)\s*$/); return m ? [m[1].trim(), m[2].trim()] : null; };
function paint() {
  const fam = F(), S = famMonth(fam, month), I = (v, c) => MONEY(v, c || (S && S.cur) || 'INR');
  const reg = fam.region || ((S && S.cur) === 'AED' ? 'AE' : 'IN');
  const head = C.budgetSeg('family') + `<div class="fm-mon"><button type="button" class="ghost small" data-fm="prev" aria-label="Previous month">‹</button><b>${esc(C.monthLabel(month))}</b><button type="button" class="ghost small" data-fm="next" aria-label="Next month">›</button>${C.budgetRegion(reg, 'data-fmreg')}</div>`;
  if (fam.migrateFailed) { view.innerHTML = head + `<div class="card"><p class="sub">The family records couldn’t move to the new version, so nothing was changed. Your entries are as they were.</p></div>`; return; }
  if (!S) { view.innerHTML = head + `<div class="card"><p class="sub">Set the monthly family budget: the total and its parts.</p><button type="button" data-fm="setup">Set budget</button></div>`
    + (fam.entries.length || fam.people.length || fam.allocs.length || Object.keys(C.settings.budgets || {}).length ? '<div class="bud-btns"><button type="button" class="ghost small danger" data-fm="delall">Delete all</button></div>' : ''); return; }
  const B = S.B, used = S.avail ? S.spent / S.avail : 0, act = S.people.filter(p => !p.archived);
  const offer = B.cats.map(c => [c, twoNames(c.name)]).find(([c, n]) => n && !n.every(x => fam.people.some(p => p.name.toLowerCase() === x.toLowerCase())) && !(fam.declined || []).includes(c.id));
  const diff = S.prevSpent != null ? S.spent - S.prevSpent : null;
  const why = [['Budget', I(B.total)], B.rentMode === 'extra' && S.rentIn && ['Rent, extra money', I(S.rentIn)], S.carryIn && ['Carried from last month', I(S.carryIn)], B.rentMode === 'included' && ['You send (rent pays the rest)', I(S.youFund)],
    ['Parts add up to', I(S.allocated)], ['Given this month', I(S.given) + Object.entries(S.givenOther).map(([c, v]) => ' + ' + MONEY(v, c)).join('')], ['Spent in cash', I(S.cashSpent)], ['Spent from bank', I(S.bankSpent)],
    diff != null && ['Against last month', (diff > 0 ? '+' : diff < 0 ? '−' : '') + I(Math.abs(diff))], S.other && ['In parts removed from this month', I(S.other)]];
  view.innerHTML = head + `
    ${offer ? `<div class="card fm-offer"><span>Make <b>${esc(offer[1][0])}</b> and <b>${esc(offer[1][1])}</b> two members, each with their own cash?</span><div class="gd-btns"><button type="button" data-fmsplitnames="${esc(offer[0].id)}">Make members</button><button type="button" class="ghost" data-fmkeep="${esc(offer[0].id)}">Keep as one</button></div></div>` : ''}
    <div class="card fm-hero"><div class="fm-r"><span>Left this month</span><span class="fm-tag">Rent: ${B.rentMode === 'extra' ? 'extra money' : 'part of budget'}</span></div>
      <div class="fm-big">${I(S.left)}</div>${bar(used, S.left < 0)}
      <div class="fm-st"><span>Given<b>${I(S.given)}</b></span><span>Spent<b>${I(S.spent)}</b></span><span>To spend<b>${I(S.avail)}</b></span></div>
      <div class="fm-ii">${C.infoI ? C.infoI('This month', why, 'How this month is worked out') : ''}</div></div>
    <h3 class="gh">Parts</h3><div class="card fm-list">${S.cats.map(c => `<button type="button" class="fm-part" data-fmpart="${esc(c.id)}"><span class="fm-r"><b>${esc(c.name)}</b><span class="${c.left < 0 ? 'neg' : 'sub'}">${c.left < 0 ? 'Over by ' + I(-c.left) : I(c.left) + ' left'}</span></span>${bar(c.alloc ? c.spent / c.alloc : 0, c.left < 0)}</button>`).join('')}</div>
    <h3 class="gh">Members</h3><div class="card fm-list">${act.map(p => `<button type="button" class="fm-mem" data-fmmem="${esc(p.id)}">${personTile}<span class="fm-mt"><b>${esc(p.name)}</b><span>${p.relation ? esc(p.relation) + ' · ' : ''}spent ${I(p.spent)}</span></span>${p.cashIn ? `<span class="fm-mv"><b>${I(p.cash)}</b><span>cash held</span></span>` : ''}</button>`).join('') || '<p class="sub" style="margin:0">No members yet.</p>'}
      <button type="button" class="ghost small fm-add" data-fm="member">Add member</button></div>
    <div class="card"><div class="fm-r"><b>Rent</b><span class="sub">${S.rentIn ? I(S.rentIn) + ' received' : 'Not received yet'}</span></div>${S.rentIn ? `<div class="fm-r sub"><span>Used ${I(S.rentUsed)}</span><span>Left ${I(S.rentLeft)}</span></div>` : ''}</div>
    <div class="fm-chips"><button type="button" data-fm="add">Add expense</button><button type="button" class="ghost" data-fm="rent">Rent received</button><button type="button" class="ghost" data-fm="setup">Budget</button></div>
    <h3 class="gh">This month</h3>
    <div class="card fm-list">${S.rows.length ? S.rows.map(e => { const p = fam.people.find(x => x.id === e.member); return `<button type="button" class="fm-row" data-fment="${e.id}"><span><b>${esc(e.kind === 'rent' ? 'Rent' : e.note || (B.cats.find(c => c.id === e.cat) || {}).name || 'Expense')}</b><span class="sub">${C.nice(e.date)}${p ? ' · ' + esc(p.name) : ''} · ${e.method === 'cash' ? 'Cash' : 'Bank'}</span></span><b class="${e.kind === 'rent' ? 'fm-in' : ''}">${e.kind === 'rent' ? '+' : '−'}${I(e.amt)}</b></button>`; }).join('') : '<p class="sub" style="margin:0">Nothing yet this month.</p>'}</div>
    <div class="bud-btns"><button type="button" class="ghost small" data-fm="reset">Reset</button><button type="button" class="ghost small danger" data-fm="delall">Delete all</button></div>
    ${fam.people.some(p => p.archived) ? `<details class="card"><summary>Archived members</summary>${fam.people.filter(p => p.archived).map(p => `<button type="button" class="fm-mem" data-fmmem="${esc(p.id)}">${personTile}<span class="fm-mt"><b>${esc(p.name)}</b><span>archived ${C.nice(p.archived)}</span></span></button>`).join('')}</details>` : ''}`;
}
const log = (what, before, after) => { F().audit.unshift({ at: Date.now(), what, before: before ?? null, after: after ?? null }); F().audit.length = Math.min(F().audit.length, 500); };
const methods = () => [['cash', 'Cash'], ['bank', 'Bank']];
async function entrySheet(e, kind) {
  const fam = F(), B = famBudget(fam, month) || STARTER(), isRent = (e ? e.kind : kind) === 'rent', cur = B.cur || 'INR', act = fam.people.filter(p => !p.archived || (e && p.id === e.member));
  const v = await C.sheet({ title: e ? (isRent ? 'Rent' : 'Family expense') : isRent ? 'Rent received' : 'Add family expense', ok: 'Save', danger: false,
    fields: [{ id: 'amt', label: `Amount (${cur})`, type: 'number', value: e ? e.amt : '' },
      ...(isRent ? [] : [{ id: 'cat', label: 'Part of the budget', value: e ? e.cat : B.cats[0] && B.cats[0].id, options: B.cats.map(c => [c.id, c.name]) },
        { id: 'member', label: 'Spent by', value: e ? e.member || '' : '', options: [['', 'Not a member'], ...act.map(p => [p.id, p.name])] },
        { id: 'note', label: 'Note', value: e ? e.note : '' }]),
      { id: 'method', label: isRent ? 'Received as' : 'Paid with', value: e ? (e.method === 'cash' ? 'cash' : 'bank') : 'cash', options: methods() },
      { id: 'date', label: 'Date', type: 'date', value: e ? e.date : (mKey(iso(today())) === month ? iso(today()) : month + '-01') }] });
  if (!v) return;
  const a = amt(v.amt); if (!(a > 0)) return;
  const rec = { kind: isRent ? 'rent' : 'expense', amt: a, cat: isRent ? '' : v.cat, member: isRent ? '' : v.member, note: isRent ? '' : (v.note || '').trim(), method: v.method, date: v.date || iso(today()) };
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
  const fam = F(), B = famBudget(fam, month) || STARTER();
  const v = await C.sheet({ title: 'Family budget · ' + (C.monthLabel(month)), ok: 'Save', text: 'From this month on. Past months keep their own budget.',
    fields: [{ id: 'total', label: `Monthly budget (${B.cur || 'INR'})`, type: 'number', value: B.total },
      { id: 'cur', label: 'Currency', value: B.cur || 'INR', options: [...new Set(['INR', 'AED', ...(C.worldCountries ? C.worldCountries().map(c => C.worldCurOf ? C.worldCurOf(c) : '') : [])])].filter(Boolean).map(c => [c, c]) },
      { id: 'newName', label: 'Add a part (name, optional)', value: '' }, { id: 'newAmt', label: 'Its amount', type: 'number', value: '' },
      { id: 'rentMode', label: 'Rent from the house, this month on', value: B.rentMode, options: [['extra', 'Extra money on top of the budget'], ['included', 'Part of the budget (you send less)']] },
      { id: 'carry', label: 'Money left at month end', value: B.carry, options: [['off', 'Start fresh each month'], ['on', 'Carry forward to next month']] }] });
  if (!v) return;
  const cats = B.cats.map(c => ({ ...c }));
  if ((v.newName || '').trim() && amt(v.newAmt) > 0) cats.push({ id: uid(), name: v.newName.trim(), alloc: amt(v.newAmt) });
  putBudget({ ...B, total: amt(v.total), cur: v.cur, cats, rentMode: v.rentMode, carry: v.carry });
}
// a changed budget is a new version for the open month; months before keep theirs
function putBudget(nb) { const fam = F(); nb = { ...nb, at: Date.now(), v: ((fam.budgets[month] || {}).v || 0) + 1 }; log('Budget', fam.budgets[month] || null, nb); fam.budgets[month] = nb; save(); paint(); }
async function partSheet(id) {
  const fam = F(), B = famBudget(fam, month), c = B && B.cats.find(x => x.id === id); if (!c) return;
  const used = fam.entries.some(e => !e.deleted && e.cat === id) || fam.allocs.some(a => live(a) && a.part === id);
  const v = await C.sheet({ title: c.name, ok: 'Save', text: 'From this month on.', fields: [{ id: 'name', label: 'Name', value: c.name }, { id: 'alloc', label: `Amount (${B.cur || 'INR'})`, type: 'number', value: c.alloc }],
    html: `<button type="button" class="ghost danger small" id="fmPartDel">${used ? 'Remove from this month on' : 'Remove'}</button>` });
  if (!v) return;
  putBudget({ ...B, cats: B.cats.map(x => x.id === id ? { ...x, name: (v.name || '').trim() || x.name, alloc: amt(v.alloc) } : x) });
}
async function memberSheet(id) {
  const fam = F(), p = id && fam.people.find(x => x.id === id), S = famMonth(fam, month), I = v => MONEY(v, (S && S.cur) || 'INR');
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
  const b = e.target.closest('[data-fm],[data-fment],[data-fmpart],[data-fmmem],[data-fmsplitnames],[data-fmkeep]'); if (!b) return; const d = b.dataset, fam = F();
  if (d.fment) {
    const x = fam.entries.find(y => y.id === d.fment); if (!x) return;
    const p = fam.people.find(y => y.id === x.member);
    const act = await C.sheet({ title: x.kind === 'rent' ? 'Rent' : x.note || 'Family expense', lines: [['Amount', MONEY(x.amt, (famBudget(fam, month) || {}).cur)], ['Date', C.nice(x.date)], ['Paid with', x.method === 'cash' ? 'Cash' : 'Bank'], p && ['Spent by', p.name]].filter(Boolean), ok: 'Change', cancel: 'Close',
      html: '<button type="button" class="ghost danger small" id="fmDel">Remove</button>' });
    if (act) return entrySheet(x);
    return;
  }
  if (d.fmpart) return partSheet(d.fmpart);
  if (d.fmmem) return memberSheet(d.fmmem);
  if (d.fmsplitnames) { const c = (famBudget(fam, month) || { cats: [] }).cats.find(x => x.id === d.fmsplitnames), n = c && twoNames(c.name); if (n) for (const name of n) if (!fam.people.some(p => p.name.toLowerCase() === name.toLowerCase())) { const m = { id: uid('m'), name, relation: '', archived: '' }; fam.people.push(m); log('Member', null, m); } save(); return paint(); }
  if (d.fmkeep) { (fam.declined ||= []).push(d.fmkeep); save(); return paint(); }
  const k = d.fm;
  if (k === 'prev') { month = prevM(month); paint(); } else if (k === 'next') { month = nextM(month); paint(); }
  else if (k === 'reset') { C.budgetReset('family', '', 'setup'); }
  else if (k === 'delall') { C.budgetReset('family', '', 'all'); }
  else if (k === 'add') entrySheet(null, 'expense'); else if (k === 'rent') entrySheet(null, 'rent'); else if (k === 'setup') setupSheet(); else if (k === 'member') memberSheet(null);
});
// Remove inside a sheet: kept in the record as removed (nothing is ever lost), and recounted
document.addEventListener('click', e => {
  const id = e.target.id; if (!['fmDel', 'fmArch', 'fmPartDel'].includes(id)) return; const fam = F(); $('pkSheet').close('cancel');
  if (id === 'fmDel') { const x = fam.entries.find(y => y.id === view.dataset.open); if (!x) return; x.deleted = Date.now(); log('Removed', { ...x, deleted: undefined }, null); }
  else if (id === 'fmArch') { const p = fam.people.find(y => y.id === e.target.dataset.id); if (!p) return; const before = { ...p }; p.archived = p.archived ? '' : iso(today()); log('Member', before, { ...p }); }
  else { const B = famBudget(fam, month); if (!B) return; putBudget({ ...B, cats: B.cats.filter(c => c.id !== view.dataset.part) }); return; }
  save(); paint();
});
view.addEventListener('change', e => {
  if (!e.target.matches('[data-fmreg]')) return; const fam = F(), c = e.target.value, B = famBudget(fam, month), before = fam.region;
  fam.region = c; if (B && (B.cur || 'INR') !== curOfC(c)) putBudget({ ...B, cur: curOfC(c) }); else { save(); paint(); }
  C.undoToast && C.undoToast(`Family budget in ${curOfC(c)}`, 'From this month on; amounts kept as typed', () => { const f = F(); f.region = before; if (B) f.budgets[month] = B; save(); paint(); });
});
view.addEventListener('click', e => { const r = e.target.closest('[data-fment]'); if (r) view.dataset.open = r.dataset.fment; const q = e.target.closest('[data-fmpart]'); if (q) view.dataset.part = q.dataset.fmpart; }, true);

/* ---------- Family on any transaction: give it, or parts of it, to members or budget parts ---------- */
async function splitSheet(row) {
  const fam = F(); if (!row || !row.id || !(row.a < 0)) return C.ask('Only money that went out can go to family', 'OK', false, '');
  const B = famBudget(fam, mKey(row.d)) || famBudget(fam, month), act = fam.people.filter(p => !p.archived), left = rowLeft(fam, row);
  const opts = [...act.map(p => ['m:' + p.id, p.name]), ...((B && B.cats) || []).map(c => ['p:' + c.id, c.name])];
  if (!opts.length) return C.ask('Add a family member or set the family budget first', 'OK', false, '');
  const had = allocsOf(fam, row.id);
  const v = await C.sheet({ title: 'Give to family', text: `${row.t} · ${C.ui.money(Math.abs(row.a), row.cur, { show: true })}${had.length ? ` · ${C.ui.money(left, row.cur, { show: true })} not given yet` : ''}`, ok: 'Save',
    lines: had.map(a => [`${(fam.people.find(p => p.id === a.member) || B.cats.find(c => c.id === a.part) || { name: '—' }).name}`, C.ui.money(a.amt, a.cur, { show: true })]),
    fields: [1, 2, 3].flatMap(i => [{ id: 'to' + i, label: i === 1 ? 'To' : 'And to', value: i === 1 ? opts[0][0] : '', options: i === 1 ? opts : [['', '—'], ...opts] }, { id: 'amt' + i, label: `Amount (${row.cur})`, type: 'number', value: i === 1 ? left : '' }]),
    html: had.length ? '<button type="button" class="ghost danger small" id="fmUnalloc">Take back what was given</button>' : '' });
  if (!v) return;
  const parts = [1, 2, 3].filter(i => v['to' + i] && amt(v['amt' + i]) > 0).map(i => { const [k, id] = v['to' + i].split(':'); return { member: k === 'm' ? id : '', part: k === 'p' ? id : '', amt: v['amt' + i] }; });
  const r = allocate(fam, row, parts);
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
  const fam = F(), S = famMonth(fam, month), L = (C.worldCountries ? C.worldCountries() : ['AE']).filter(c => C.budgetOf);
  const P = L.map(c => ({ c, R: C.budgetOf(c, 0) })).filter(x => x.R && (x.R.money || x.R.spent));
  const ln = (k, v, cls = '') => `<div class="fm-r fm-ln ${cls}"><span>${k}</span><b>${v}</b></div>`;
  vBoth.innerHTML = C.budgetSeg('budgets') + `<div class="card">${P.length ? P.map(({ c, R }) => `<h3 class="gd-h">${esc(C.countryLabel ? C.countryLabel(c) : c)} · your own</h3>${ln('Spent', MONEY(R.spent, R.cur))}${R.toFamily ? ln('Given to family', MONEY(R.toFamily, R.cur)) : ''}${ln('Left', MONEY(R.left, R.cur), R.left < 0 ? 'neg' : '')}`).join('') : '<p class="sub">No personal budget yet.</p>'}</div>
    <div class="card">${S ? `<h3 class="gd-h">Family · ${esc(C.monthLabel(month))}</h3>${ln('Given', MONEY(S.given, S.cur))}${ln('Spent', MONEY(S.spent, S.cur))}${ln('Left', MONEY(S.left, S.cur), S.left < 0 ? 'neg' : '')}${S.people.filter(p => !p.archived && p.cashIn).map(p => ln(`${esc(p.name)} holds`, MONEY(p.cash, S.cur))).join('')}` : '<p class="sub">No family budget yet.</p>'}</div>
    <p class="sub">Money given to family counts once: as given in your own budget, and as spent only when the family spends it.</p>`;
}

document.head.insertAdjacentHTML('beforeend', `<style>
#v-family .card,#v-budgets .card{margin-bottom:10px}.bud-seg{margin:0 0 12px}
.fm-mon{display:flex;align-items:center;gap:8px;margin:0 0 10px}.fm-mon b{flex:1;text-align:center}
.bud-reg{width:auto;min-height:36px;height:36px;padding:0 28px 0 12px;font-size:14px;border-radius:18px;flex:none}.bud-btns{display:flex;justify-content:center;gap:8px;margin:4px 0 14px}.bud-btns .danger{color:var(--neg,#e5484d)}.fm-mon b{font:600 17px var(--font)}
.fm-r{display:flex;justify-content:space-between;align-items:center;gap:10px}.fm-ln{padding:6px 0;font-size:14px}.fm-ln span{color:var(--sub)}
.fm-tag{font-size:12px;padding:3px 8px;border-radius:999px;background:var(--fill);color:var(--sub)}
.fm-big{font:700 30px var(--font);margin:6px 0}
.fm-bar{height:8px;border-radius:4px;background:var(--fill);overflow:hidden;margin:8px 0}.fm-bar i{display:block;height:100%;background:#a9dcff;border-radius:4px}.fm-bar.over i{background:var(--neg,#e5484d)}
.fm-st{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:6px}.fm-st span{display:flex;flex-direction:column;font-size:12px;color:var(--mute)}.fm-st b{font:600 15px var(--font);color:var(--ink);margin-top:2px}
.fm-ii{display:flex;justify-content:flex-end;margin-top:-4px}
.fm-part,.fm-mem,.fm-row{display:flex;width:100%;padding:10px 0;background:none!important;box-shadow:none!important;border:0;border-bottom:1px solid var(--line);border-radius:0;text-align:left;color:var(--ink);min-height:0}
.fm-part{flex-direction:column;align-items:stretch}.fm-part .fm-bar{margin:6px 0 0;height:6px}
.fm-mem{align-items:center;gap:12px}.fm-mt{flex:1;min-width:0;display:flex;flex-direction:column}.fm-mt span{font-size:13px;color:var(--mute)}.fm-mv{display:flex;flex-direction:column;align-items:flex-end}.fm-mv span{font-size:12px;color:var(--mute)}
.fm-list>button:last-of-type{border-bottom:0}.fm-add{margin-top:6px}
.fm-chips{display:flex;gap:8px;margin:4px 0 12px}.fm-chips button{flex:1;white-space:nowrap;font-size:14px;padding:0 8px}
.fm-row{justify-content:space-between;align-items:center;gap:10px}.fm-row span{display:flex;flex-direction:column;min-width:0}.fm-row .sub{font-size:13px}.fm-in{color:var(--pos,#1a7f37)}
.fm-offer span{display:block;font-size:14px}#v-family .gd-btns{display:flex;gap:8px;margin-top:10px}#v-family .gd-btns button{flex:1}
#v-budgets .gd-h{font:600 15px var(--font);margin:4px 0}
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
  } else if (page === 'family') { fam.budgets = {}; save(); }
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
C.famMonthNow = () => famMonth(F(), month); // the open month's figures (tests and other pages)
C.famSplit = row => splitSheet(row);
