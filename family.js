/* Pocket · Family budget (backlog task 03; plan: claude/pocket-family-budget-plan.md). His side first: the monthly
   family budget (a total and its parts, e.g. Dad's personal and medical, General), rent from the house in India (extra
   money, or part of the budget, chosen per month), carry forward, and every family expense with who it was for and
   whether it was cash or from the Indian Bank account. Every figure is counted from the entries in one function
   (famMonth), nothing keeps a running total; editing or removing an entry recounts; changing the budget makes a new
   version for that month and never touches past months. This is a separate record of the money he already sent home:
   it never adds to his own spending. His parents' own logins come once Firebase's access rules can be deployed. */
const C = window.__core;
const { $, esc, fmt0, iso, today } = C;
const F = () => (C.dom.family ||= { budgets: {}, entries: [], audit: [], members: ['Dad', 'Mom', 'Me'] });
const save = () => C.dpersist([], true);
const mKey = d => String(d).slice(0, 7);
const prevM = m => { const [y, mo] = m.split('-').map(Number); return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`; };
const nextM = m => { const [y, mo] = m.split('-').map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`; };
const amt = v => Math.round((parseFloat(String(v ?? '').replace(/,/g, '')) || 0) * 100) / 100;
const uid = () => 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const STARTER = () => ({ total: 25000, cats: [{ id: 'dad', name: 'Dad · personal & medical', alloc: 10000 }, { id: 'gen', name: 'General family', alloc: 15000 }], rentMode: 'extra', carry: 'off' });

// the budget for a month: its own version, else the newest earlier one (a month you didn't change uses the last plan)
export function famBudget(fam, m) {
  if (fam.budgets[m]) return fam.budgets[m];
  const k = Object.keys(fam.budgets).filter(x => x < m).sort().pop();
  return k ? fam.budgets[k] : null;
}
/* Every figure for a month, from the entries only. Rent "extra" adds to what can be spent; "included" pays part of the
   budget, so you send less. Carry forward brings last month's money left (never a shortfall). */
export function famMonth(fam, m, depth = 0) {
  const B = famBudget(fam, m); if (!B) return null;
  const live = fam.entries.filter(e => !e.deleted && e.status !== 'rejected' && mKey(e.date) === m);
  const ex = live.filter(e => e.kind === 'expense'), rentRows = live.filter(e => e.kind === 'rent');
  const spent = ex.reduce((s, e) => s + e.amt, 0), rentIn = rentRows.reduce((s, e) => s + e.amt, 0);
  let carryIn = 0;
  if (B.carry === 'on' && depth < 36) { const P = famMonth(fam, prevM(m), depth + 1); if (P) carryIn = Math.max(0, P.left); }
  const base = B.total + carryIn, avail = B.rentMode === 'extra' ? base + rentIn : base, youFund = B.rentMode === 'extra' ? B.total : Math.max(0, B.total - rentIn);
  const rentUsed = Math.min(rentIn, B.rentMode === 'extra' ? Math.max(0, spent - base) : spent);
  const cats = B.cats.map(c => { const s = ex.filter(e => e.cat === c.id).reduce((t, e) => t + e.amt, 0); return { ...c, spent: s, left: c.alloc - s }; });
  const other = ex.filter(e => !B.cats.some(c => c.id === e.cat)).reduce((t, e) => t + e.amt, 0); // a removed part's entries still count
  const byMember = {}; for (const e of ex) byMember[e.member || '—'] = (byMember[e.member || '—'] || 0) + e.amt;
  const r = v => Math.round(v * 100) / 100;
  return { m, B, spent: r(spent), rentIn: r(rentIn), rentUsed: r(rentUsed), rentLeft: r(rentIn - rentUsed), carryIn: r(carryIn), avail: r(avail), youFund: r(youFund), left: r(avail - spent),
    cats, other: r(other), byMember, cash: r(live.filter(e => e.method === 'cash').reduce((s, e) => s + (e.kind === 'rent' ? e.amt : -e.amt), 0)), rows: live.slice().sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0)) };
}
{ // the plan's own example: 25,000 budget (Dad 10,000 + General 15,000), 4,000 rent
  const f = { budgets: { '2026-12': { total: 25000, cats: [{ id: 'dad', alloc: 10000 }, { id: 'gen', alloc: 15000 }], rentMode: 'extra', carry: 'off' } }, entries: [
    { kind: 'rent', amt: 4000, date: '2026-12-05' }, { kind: 'expense', amt: 850, cat: 'dad', date: '2026-12-10' }, { kind: 'expense', amt: 26000, cat: 'gen', date: '2026-12-11' }] };
  const a = famMonth(f, '2026-12'); console.assert(a.avail === 29000 && a.left === 2150 && a.rentUsed === 1850 && a.cats[0].left === 9150, 'family extra');
  f.budgets['2026-12'].rentMode = 'included'; const b = famMonth(f, '2026-12'); console.assert(b.avail === 25000 && b.youFund === 21000 && b.rentUsed === 4000, 'family included');
}

/* ---------- the page ---------- */
let month = mKey(iso(today()));
const view = C.addView('family', 'Family budget', true, paint);
const INR = v => C.ui.money(v, 'INR', { dec: 0 }); // the shared format: whole rupees, Indian grouping, hidden with the eye button
const bar = (k, over) => `<div class="fm-bar${over ? ' over' : ''}"><i style="width:${Math.round(Math.min(1, Math.max(0, k)) * 100)}%"></i></div>`;
function paint() {
  const fam = F(), S = famMonth(fam, month);
  const head = `<div class="fm-mon"><button type="button" class="ghost small" data-fm="prev" aria-label="Previous month">‹</button><b>${esc(C.monthLabel(month))}</b><button type="button" class="ghost small" data-fm="next" aria-label="Next month">›</button></div>`;
  if (!S) { view.innerHTML = head + `<div class="card"><p class="sub">Set the monthly family budget: the total and its parts.</p><button type="button" data-fm="setup">Set budget</button></div>`; return; }
  const B = S.B, used = S.avail ? S.spent / S.avail : 0;
  view.innerHTML = head + `
    <div class="card fm-hero"><div class="fm-r"><span>Left this month</span><span class="fm-tag">Rent: ${B.rentMode === 'extra' ? 'extra money' : 'part of budget'}</span></div>
      <div class="fm-big">${INR(S.left)}</div>${bar(used, S.left < 0)}
      <div class="fm-r sub"><span>Spent ${INR(S.spent)}</span><span>of ${INR(S.avail)}</span></div>
      <p class="sub">${[`Budget ${INR(B.total)}`, B.rentMode === 'extra' && S.rentIn ? `rent ${INR(S.rentIn)}` : '', S.carryIn ? `carried ${INR(S.carryIn)}` : '', B.rentMode === 'included' ? `you send ${INR(S.youFund)}` : ''].filter(Boolean).join(' + ').replace('+ you send', '· you send')}</p></div>
    <div class="fm-tiles">${S.cats.map(c => `<div class="card fm-tile"><b>${esc(c.name)}</b>${bar(c.alloc ? c.spent / c.alloc : 0, c.left < 0)}<span class="sub">${c.left < 0 ? 'Over by ' + INR(-c.left) : INR(c.left) + ' left'}</span></div>`).join('')}</div>
    ${S.other ? `<p class="sub">${INR(S.other)} spent in parts removed from this month’s budget</p>` : ''}
    <div class="card"><div class="fm-r"><b>Rent</b><span class="sub">${S.rentIn ? INR(S.rentIn) + ' received' : 'Not received yet'}</span></div>${S.rentIn ? `<div class="fm-r sub"><span>Used ${INR(S.rentUsed)}</span><span>Left ${INR(S.rentLeft)}</span></div>` : ''}</div>
    <div class="fm-chips"><button type="button" data-fm="add">Add expense</button><button type="button" class="ghost" data-fm="rent">Rent received</button><button type="button" class="ghost" data-fm="setup">Budget</button></div>
    <h3 class="gh">This month</h3>
    <div class="card fm-list">${S.rows.length ? S.rows.map(e => `<button type="button" class="fm-row" data-fment="${e.id}"><span><b>${esc(e.kind === 'rent' ? 'Rent' : e.note || (B.cats.find(c => c.id === e.cat) || {}).name || 'Expense')}</b><span class="sub">${esc([e.kind === 'rent' ? '' : e.member, e.method === 'bank' ? 'Indian Bank' : 'Cash', C.nice(e.date)].filter(Boolean).join(' · '))}</span></span><b class="${e.kind === 'rent' ? 'fm-in' : ''}">${e.kind === 'rent' ? '+' : '−'}${INR(e.amt)}</b></button>`).join('') : '<p class="sub">Nothing yet this month.</p>'}</div>
    ${Object.keys(S.byMember).length ? `<p class="sub">${Object.entries(S.byMember).map(([k, v]) => `${esc(k)} ${INR(v)}`).join(' · ')}</p>` : ''}`;
}
const log = (what, before, after) => { F().audit.unshift({ at: Date.now(), what, before: before ?? null, after: after ?? null }); F().audit.length = Math.min(F().audit.length, 500); };
async function entrySheet(e, kind) {
  const fam = F(), B = famBudget(fam, month) || STARTER(), isRent = (e ? e.kind : kind) === 'rent';
  const v = await C.sheet({ title: e ? (isRent ? 'Rent' : 'Family expense') : isRent ? 'Rent received' : 'Add family expense', ok: 'Save', danger: false,
    fields: [{ id: 'amt', label: 'Amount (INR)', type: 'number', value: e ? e.amt : '' },
      ...(isRent ? [] : [{ id: 'cat', label: 'Part of the budget', value: e ? e.cat : B.cats[0] && B.cats[0].id, options: B.cats.map(c => [c.id, c.name]) },
        { id: 'member', label: 'For', value: e ? e.member : fam.members[0], options: fam.members.map(x => [x, x]) },
        { id: 'note', label: 'Note', value: e ? e.note : '' }]),
      { id: 'method', label: isRent ? 'Received as' : 'Paid with', value: e ? e.method : 'cash', options: [['cash', 'Cash'], ['bank', 'Indian Bank']] },
      { id: 'date', label: 'Date', type: 'date', value: e ? e.date : (mKey(iso(today())) === month ? iso(today()) : month + '-01') }] });
  if (!v) return;
  const a = amt(v.amt); if (!(a > 0)) return;
  const rec = { kind: isRent ? 'rent' : 'expense', amt: a, cat: isRent ? '' : v.cat, member: isRent ? '' : v.member, note: isRent ? '' : (v.note || '').trim(), method: v.method, date: v.date || iso(today()) };
  if (e) { const before = { ...e }; Object.assign(e, rec, { editedAt: Date.now() }); log('Changed', before, { ...e }); }
  else {
    // the same amount for the same part on the same day, entered twice: ask before keeping both
    const twin = fam.entries.find(x => !x.deleted && x.kind === rec.kind && x.amt === rec.amt && x.cat === rec.cat && x.date === rec.date);
    if (twin && !(await C.ask('This looks entered already', 'Add again', false, `${INR(rec.amt)} on ${C.nice(rec.date)} is already in the list.`))) return;
    const n = { id: uid(), ...rec, status: 'ok', at: Date.now(), by: 'you' }; fam.entries.push(n); log('Added', null, n);
  }
  month = mKey(rec.date); save(); paint();
}
async function setupSheet() {
  const fam = F(), B = famBudget(fam, month) || STARTER();
  const v = await C.sheet({ title: 'Family budget · ' + (C.monthLabel(month)), ok: 'Save', text: 'From this month on. Past months keep their own budget.',
    fields: [{ id: 'total', label: 'Monthly budget (INR)', type: 'number', value: B.total },
      ...B.cats.map((c, i) => ({ id: 'c' + i, label: c.name + ' (INR)', type: 'number', value: c.alloc })),
      { id: 'newName', label: 'Add a part (name, optional)', value: '' }, { id: 'newAmt', label: 'Its amount (INR)', type: 'number', value: '' },
      { id: 'rentMode', label: 'Rent from the house', value: B.rentMode, options: [['extra', 'Extra money on top of the budget'], ['included', 'Part of the budget (you send less)']] },
      { id: 'carry', label: 'Money left at month end', value: B.carry, options: [['off', 'Start fresh each month'], ['on', 'Carry forward to next month']] }] });
  if (!v) return;
  const cats = B.cats.map((c, i) => ({ ...c, alloc: amt(v['c' + i]) })).filter(c => c.alloc > 0 || !fam.entries.some(e => e.cat === c.id) ? c.alloc > 0 : true);
  if ((v.newName || '').trim() && amt(v.newAmt) > 0) cats.push({ id: uid(), name: v.newName.trim(), alloc: amt(v.newAmt) });
  const nb = { total: amt(v.total), cats, rentMode: v.rentMode, carry: v.carry, at: Date.now(), v: ((fam.budgets[month] || {}).v || 0) + 1 };
  log('Budget', fam.budgets[month] || null, nb); fam.budgets[month] = nb; save(); paint();
}
view.addEventListener('click', async e => {
  const b = e.target.closest('[data-fm],[data-fment]'); if (!b) return;
  if (b.dataset.fment) {
    const x = F().entries.find(y => y.id === b.dataset.fment); if (!x) return;
    const act = await C.sheet({ title: x.kind === 'rent' ? 'Rent' : x.note || 'Family expense', lines: [['Amount', INR(x.amt)], ['Date', C.nice(x.date)], ['Paid with', x.method === 'bank' ? 'Indian Bank' : 'Cash']], ok: 'Change', cancel: 'Close',
      html: '<button type="button" class="ghost danger small" id="fmDel">Remove</button>' });
    if (act) return entrySheet(x);
    return;
  }
  const k = b.dataset.fm;
  if (k === 'prev') { month = prevM(month); paint(); } else if (k === 'next') { month = nextM(month); paint(); }
  else if (k === 'add') entrySheet(null, 'expense'); else if (k === 'rent') entrySheet(null, 'rent'); else if (k === 'setup') setupSheet();
});
// Remove inside the entry sheet: kept in the record as removed (nothing is ever lost), and recounted
document.addEventListener('click', e => {
  if (e.target.id !== 'fmDel') return; const d = $('pkSheet'), id = view.dataset.open; d.close('cancel');
  const x = F().entries.find(y => y.id === id); if (!x) return; x.deleted = Date.now(); log('Removed', { ...x, deleted: undefined }, null); save(); paint();
});
view.addEventListener('click', e => { const r = e.target.closest('[data-fment]'); if (r) view.dataset.open = r.dataset.fment; }, true);

document.head.insertAdjacentHTML('beforeend', `<style>
#v-family .card{margin-bottom:10px}
.fm-mon{display:flex;align-items:center;justify-content:space-between;margin:0 0 10px}.fm-mon b{font:600 17px var(--font)}
.fm-r{display:flex;justify-content:space-between;align-items:center;gap:10px}
.fm-tag{font-size:12px;padding:3px 8px;border-radius:999px;background:var(--fill);color:var(--sub)}
.fm-big{font:700 30px var(--font);margin:6px 0}
.fm-bar{height:8px;border-radius:4px;background:var(--fill);overflow:hidden;margin:8px 0}.fm-bar i{display:block;height:100%;background:#a9dcff;border-radius:4px}.fm-bar.over i{background:var(--neg,#e5484d)}
.fm-tiles{display:grid;grid-template-columns:1fr 1fr;gap:10px}.fm-tile b{font-size:14px;display:block;min-height:36px}
.fm-chips{display:flex;gap:8px;margin:4px 0 12px}.fm-chips button{flex:1;white-space:nowrap;font-size:14px;padding:0 8px}
.fm-row{display:flex;justify-content:space-between;align-items:center;gap:10px;width:100%;padding:10px 0;background:none;border:0;border-bottom:1px solid var(--line);text-align:left;color:var(--ink)}
.fm-row:last-child{border-bottom:0}.fm-row span{display:flex;flex-direction:column;min-width:0}.fm-row .sub{font-size:13px}.fm-in{color:var(--pos,#1a7f37)}
</style>`);
C.famMonthNow = () => famMonth(F(), month); // the open month's figures (tests and other pages)
