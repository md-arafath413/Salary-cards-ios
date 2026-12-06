// India budget planner, subscription tracker, new due dates for Calendar, and the SMS shortcut check.
const C = window.__core;
const { $, esc, fmt, nice, pd, today, iso, hashId } = C;
const hid = () => document.documentElement.classList.contains('hideamt');
const inr = (v, dec = 0) => C.ui.money(Math.abs(v), 'INR', { dec });
const money = (v, cur) => C.ui.money(Math.abs(v), cur);
const DAY = 864e5;

document.head.insertAdjacentHTML('beforeend', `<style>
.xb-top{display:flex;align-items:center;justify-content:space-between;margin:2px 0 14px}
.xb-mon{display:flex;align-items:center;gap:6px}.xb-mon b{font:700 17px var(--font);min-width:120px;text-align:center}
.xb-arr{width:40px;height:40px;min-height:0;border-radius:50%;padding:0;background:var(--fill);color:var(--ink);font-size:20px}
.xb-big{font:800 38px var(--font);letter-spacing:-.02em}.xb-big.neg{color:var(--pink,#e5484d)}
.xb-cap{color:var(--mute);font-size:15px;margin-top:2px}
.xb-bar{height:10px;border-radius:6px;background:var(--fill);overflow:hidden;margin-top:12px}.xb-bar i{display:block;height:100%;border-radius:6px;background:var(--ink)}
.xb-bar.over i{background:var(--pink,#e5484d)}
.xb-stats{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:16px;padding-top:14px;border-top:1px solid var(--line)}
.xb-stats span{display:block;font-size:13px;color:var(--mute)}.xb-stats b{display:block;font:700 17px var(--font);margin-top:2px}
.xb-row{padding:14px 0;border-top:1px solid var(--line)}.xb-row:first-child{border-top:0;padding-top:4px}
.xb-rh{display:flex;justify-content:space-between;gap:10px;align-items:baseline}.xb-rh b{font:600 16px var(--font)}.xb-rh span{font-size:15px;color:var(--mute);white-space:nowrap}
.xb-row .xb-bar{height:7px;margin-top:8px}
.xb-edit{width:100%;margin-top:6px}
.xs-row{display:flex;align-items:center;gap:12px;padding:12px 0;border-top:1px solid var(--line)}.xs-row:first-child{border-top:0}
.xs-row .bi{flex:none}.xs-n{flex:1;min-width:0}.xs-n b{display:block;font:600 16px var(--font);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.xs-n span{font-size:14px;color:var(--mute)}
.xs-a{font:600 16px var(--font);white-space:nowrap}.xs-x{width:34px;height:34px;min-height:0;padding:0;border-radius:50%;background:var(--fill);color:var(--mute);font-size:17px;flex:none}
.xs-row.off{opacity:.55}.xs-st{font-style:normal;font-weight:600}.xs-st.on{color:var(--good)}.xs-st.off{color:var(--mute)}
.xw{display:block;width:100%;text-align:left;font:inherit;color:var(--ink);background:var(--card);border-radius:24px;padding:16px 18px;margin-bottom:12px;min-height:0;box-shadow:inset 0 0 0 2px var(--pink,#e5484d)}
.xw b{display:block;font:700 16px var(--font)}.xw span{display:block;font-size:14px;color:var(--mute);margin-top:3px}
.xc svg{width:22px;height:22px;flex:none}.xc{display:flex;align-items:center;gap:10px;width:100%;margin-top:10px;min-height:44px;border-radius:16px;background:var(--fill);color:var(--ink);font:600 15px var(--font);padding:10px 14px;text-align:left}
.xe-b{display:grid;grid-template-columns:1fr 110px 34px;gap:8px;align-items:center;margin-bottom:8px}.xe-b select{grid-column:1/3}
.xe-b input,.xe-b select{min-width:0}
.xs-sum{display:flex;gap:18px;flex-wrap:wrap}
</style>`);

/* ---------- pages ---------- */
function addView(id, title, home) {
  if (!C.VIEWS.includes(id)) C.VIEWS.push(id);
  C.TITLES[id] = title; if (home) C.HUBX.push(id);
  const s = document.createElement('section'); s.id = 'v-' + id; s.setAttribute('role', 'tabpanel'); s.hidden = true;
  $('v-hub').parentElement.appendChild(s); return s;
}
const vBudget = addView('d-budget', 'Budget', false);
const vSubs = addView('subs', 'Subscriptions', true);
if (location.hash === '#subs' || location.hash === '#d-budget') C.show(location.hash.slice(1));
const bar = (k, over) => `<div class="xb-bar ${over ? 'over' : ''}"><i style="width:${Math.round(Math.min(1, Math.max(0, k)) * 100)}%"></i></div>`;

/* ---------- India budget planner ---------- */
const RULES = [['cash', 'ATM cash'], ['cat:transfer', 'Transfers to people'], ['cat:health', 'Health'], ['cat:groceries', 'Groceries'], ['cat:food', 'Food & dining'], ['cat:bills', 'Bills & phone'], ['cat:education', 'Education'], ['cat:shopping', 'Shopping'], ['cat:loan', 'Loan / EMI'], ['word', 'Words in the name…']];
const B = () => {
  const d = C.dom;
  if (!d.budget) d.budget = { total: 50000, buckets: [{ id: 'b1', name: 'Family daily', plan: 10000, rule: 'cash' }, { id: 'b2', name: 'Dad', plan: 10000, rule: 'cat:transfer' }] };
  return d.budget;
};
let bMonth = iso(new Date()).slice(0, 7);
const ownAcct = t => (C.dom.accounts || []).some(a => a.id === t.acct);
function fits(t, b) {
  const r = b.rule || '';
  if (r === 'cash') return t.cat === 'cash' || /\bATM\b|CASH ?W/i.test(t.desc || '');
  if (r.startsWith('cat:')) return t.cat === r.slice(4);
  if (r === 'word') { const w = String(b.word || '').trim().toLowerCase(); return !!w && `${t.desc || ''} ${t.label || ''}`.toLowerCase().includes(w); }
  return false;
}
function budgetMonth(m) {
  const cfg = B(), rows = (C.dtx || []).filter(t => ownAcct(t) && String(t.date).startsWith(m));
  const spends = rows.filter(t => t.amount < 0), ins = rows.filter(t => t.amount > 0 && t.cat !== 'refund');
  const per = cfg.buckets.map(b => ({ b, spent: 0 })); let rest = 0;
  for (const t of spends) { const x = per.find(p => fits(t, p.b)); if (x) x.spent += -t.amount; else rest += -t.amount; }
  const spent = spends.reduce((a, t) => a - t.amount, 0), planned = cfg.buckets.reduce((a, b) => a + (+b.plan || 0), 0);
  return { cfg, per, rest, spent, inn: ins.reduce((a, t) => a + t.amount, 0), planned, left: (+cfg.total || 0) - spent };
}
const mLabel = m => new Date(m + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
function renderBudget() {
  const R = budgetMonth(bMonth), T = +R.cfg.total || 0, restPlan = Math.max(0, T - R.planned);
  vBudget.innerHTML = `
    <div class="xb-top"><div class="xb-mon"><button class="xb-arr" data-bm="-1" aria-label="Previous month">‹</button><b>${mLabel(bMonth)}</b><button class="xb-arr" data-bm="1" aria-label="Next month">›</button></div></div>
    <div class="hcard">
      <div class="xb-big ${R.left < 0 ? 'neg' : ''}">${R.left < 0 ? '−' : ''}${inr(R.left)}</div>
      <div class="xb-cap">${R.left < 0 ? 'Over budget' : 'Left this month'} · budget ${inr(T)}</div>
      ${bar(T ? R.spent / T : 0, R.left < 0)}
      <div class="xb-stats"><div><span>Money in</span><b>${inr(R.inn)}</b></div><div><span>Spent</span><b>${inr(R.spent)}</b></div></div>
    </div>
    <div class="hcard">
      ${R.per.map(({ b, spent }) => `<div class="xb-row"><div class="xb-rh"><b>${esc(b.name)}</b><span>${inr(spent)} of ${inr(+b.plan || 0)}</span></div>${bar(b.plan ? spent / b.plan : 0, spent > (+b.plan || 0))}</div>`).join('')}
      <div class="xb-row"><div class="xb-rh"><b>Everything else</b><span>${inr(R.rest)}${restPlan ? ` of ${inr(restPlan)}` : ''}</span></div>${bar(restPlan ? R.rest / restPlan : (R.rest ? 1 : 0), R.rest > restPlan)}</div>
    </div>
    <button class="ghost xb-edit" data-bedit>Edit budget</button>`;
}
vBudget.addEventListener('click', e => {
  const a = e.target.closest('[data-bm]');
  if (a) { const d = new Date(bMonth + '-01T00:00:00'); d.setMonth(d.getMonth() + +a.dataset.bm); bMonth = iso(d).slice(0, 7); renderBudget(); return; }
  if (e.target.closest('[data-bedit]')) openBudgetEdit();
});
// small card on the India page
function budgetCard() {
  const home = $('v-d-home'); if (!home) return;
  let box = $('xBudgetCard'); if (!box) { box = document.createElement('button'); box.id = 'xBudgetCard'; box.className = 'ucard'; box.dataset.go = 'd-budget'; ($('dHero') || home.firstChild).after(box); }
  if (!(C.dom.accounts || []).length) { box.hidden = true; return; } box.hidden = false;
  const R = budgetMonth(iso(new Date()).slice(0, 7)), T = +R.cfg.total || 0;
  box.innerHTML = `<div class="u-top"><span class="u-lab">Budget this month</span></div><div class="u-n">${C.ui.hero(R.left, 'INR', { dec: 0 })}</div><div class="u-sub">${R.left < 0 ? 'Over budget' : 'Left to spend'}</div>${bar(T ? R.spent / T : 0, R.left < 0)}`;
}
// edit sheet
document.body.insertAdjacentHTML('beforeend', `<dialog id="xBudDlg" class="sheet-dlg"><form method="dialog" class="sheet-in" id="xBudForm">
  <h2>Budget for India</h2>
  <div class="form"><div><label for="xbTotal">Each month (₹)</label><input id="xbTotal" type="text" inputmode="numeric" autocomplete="off"></div></div>
  <h3 class="gh" style="margin:16px 0 8px">Spending groups</h3><div id="xbList"></div>
  <button type="button" class="ghost" id="xbAdd" style="width:100%">Add a group</button>
  <div class="row" style="margin-top:14px"><button value="save" id="xbSave">Save</button><button value="cancel" class="ghost" formnovalidate>Cancel</button></div>
</form></dialog>`);
let draft = null;
const num = v => +String(v || '').replace(/[^\d.]/g, '') || 0;
function paintDraft() {
  $('xbList').innerHTML = draft.buckets.map((b, i) => `<div class="xe-b" data-i="${i}">
    <input data-f="name" value="${esc(b.name)}" placeholder="Name" aria-label="Group name">
    <input data-f="plan" value="${b.plan ? Math.round(b.plan) : ''}" inputmode="numeric" placeholder="₹" aria-label="Amount">
    <button type="button" class="xs-x" data-del="${i}" aria-label="Remove ${esc(b.name)}">×</button>
    <select data-f="rule" aria-label="What counts">${RULES.map(([v, n]) => `<option value="${v}" ${b.rule === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
    ${b.rule === 'word' ? `<input data-f="word" value="${esc(b.word || '')}" placeholder="e.g. a name in the transfer" style="grid-column:1/3" aria-label="Words">` : ''}
  </div>`).join('');
}
function openBudgetEdit() { const c = B(); draft = JSON.parse(JSON.stringify(c)); $('xbTotal').value = Math.round(c.total || 0); paintDraft(); $('xBudDlg').showModal(); }
$('xbList').addEventListener('input', e => { const row = e.target.closest('[data-i]'), f = e.target.dataset.f; if (!row || !f) return; const b = draft.buckets[+row.dataset.i]; b[f] = f === 'plan' ? num(e.target.value) : e.target.value; if (f === 'rule') paintDraft(); });
$('xbList').addEventListener('change', e => { if (e.target.dataset.f === 'rule') { const row = e.target.closest('[data-i]'); draft.buckets[+row.dataset.i].rule = e.target.value; paintDraft(); } });
$('xbList').addEventListener('click', e => { const d = e.target.closest('[data-del]'); if (d) { draft.buckets.splice(+d.dataset.del, 1); paintDraft(); } });
$('xbAdd').addEventListener('click', () => { draft.buckets.push({ id: 'b' + Date.now().toString(36), name: '', plan: 0, rule: 'cat:health' }); paintDraft(); });
$('xBudForm').addEventListener('submit', e => {
  if (e.submitter && e.submitter.value !== 'save') return;
  draft.total = num($('xbTotal').value); draft.buckets = draft.buckets.filter(b => String(b.name).trim()).map(b => ({ ...b, name: String(b.name).trim() }));
  C.dom.budget = draft; C.dpersist([], true); renderAll();
});

/* ---------- subscriptions ---------- */
const NOT_SUB = new Set(['transfer', 'ccpay', 'bnpl', 'loan', 'remit', 'cash', 'salary', 'received', 'refund', 'rent']);
const keyOf = t => String(t.key || t.label || t.desc || '').toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(w => w.length > 1).slice(0, 2).join(' ');
const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
function findSubs() {
  const hide = new Set((C.settings.subsHide || []));
  const all = [...(C.tx || []).filter(t => t.amount < 0 && !t.pending).map(t => ({ t, cur: 'AED' })), ...(C.dtx || []).filter(t => t.amount < 0 && ownAcct(t)).map(t => ({ t, cur: 'INR' }))];
  const groups = new Map();
  for (const x of all) { if (NOT_SUB.has(x.t.cat)) continue; const k = keyOf(x.t); if (!k) continue; const g = x.cur + '|' + k; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(x); }
  const out = [], now = today();
  for (const [g0, L] of groups) {
    if (hide.has(g0)) continue;
    // one charge per day (an SMS and the statement row for the same charge count once)
    const byDay = new Map(); for (const x of L) { const k = x.t.date + '|' + Math.round(x.t.amount * 100); if (!byDay.has(k)) byDay.set(k, x); }
    const all = [...byDay.values()].sort((a, b) => a.t.date.localeCompare(b.t.date));
    const isSubCat = all.some(x => x.t.cat === 'subs');
    // one subscription = one shop AND one price: ₹99, ₹75 and ₹5 from the same shop are separate lines
    const tiers = [];
    for (const x of all) { const v = -x.t.amount, t = tiers.find(T => Math.abs(T.v - v) <= Math.max(1, T.v * .05)); if (t) t.rows.push(x); else tiers.push({ v, rows: [x] }); }
    const newest = all[all.length - 1];
    for (const T of tiers) {
      const rows = T.rows, g = tiers.length > 1 ? `${g0}|${Math.round(T.v)}` : g0;
      if (hide.has(g)) continue;
      const gaps = []; for (let i = 1; i < rows.length; i++) gaps.push((pd(rows[i].t.date) - pd(rows[i - 1].t.date)) / DAY);
      const gp = gaps.length ? med(gaps) : null;
      const cad = gp == null ? null : gp >= 5 && gp <= 9 ? ['Weekly', 7] : gp >= 24 && gp <= 37 ? ['Monthly', 30.4] : gp >= 80 && gp <= 100 ? ['Every 3 months', 91] : gp >= 340 && gp <= 390 ? ['Yearly', 365] : null;
      // a repeat price needs a repeat rhythm; one charge only counts when it's the shop's newest and it's a subscription
      if (!cad && !(isSubCat && rows.includes(newest) && rows.length === 1)) continue;
      const [label, every] = cad || ['Monthly', 30.4];
      const last = rows[rows.length - 1];
      const nd = pd(last.t.date); nd.setDate(nd.getDate() + Math.round(every)); const next = iso(nd);
      const stopped = (now - pd(last.t.date)) / DAY > every * 1.6;
      out.push({ g, ids: rows.map(x => x.t.id), lastD: last.t.date, tid: last.t.id, name: last.t.label || last.t.desc, cur: last.cur, amt: -last.t.amount, label, next, stopped, monthly: -last.t.amount * 30.4 / every });
    }
  }
  return out.sort((a, b) => (a.stopped - b.stopped) || b.monthly - a.monthly);
}
const ini = n => esc((String(n || '?').trim()[0] || '?').toUpperCase());
function renderSubs() {
  const L = findSubs(), on = L.filter(x => !x.stopped);
  const tot = cur => on.filter(x => x.cur === cur).reduce((a, x) => a + x.monthly, 0);
  const a = tot('AED'), r = tot('INR');
  vSubs.innerHTML = `<div class="hcard">
      <div class="xs-sum">${a || !r ? `<div><div class="xb-big">${money(a, 'AED')}</div><div class="xb-cap">a month in the UAE</div></div>` : ''}${r ? `<div><div class="xb-big">${inr(r)}</div><div class="xb-cap">a month in India</div></div>` : ''}</div>
      <div class="xb-cap" style="margin-top:8px">${on.length} active</div></div>
    <div class="hcard">${L.length ? L.map(x => `<div class="xs-row ${x.stopped ? 'off' : ''}"><span class="bi">${ini(x.name)}</span><span class="xs-n" role="button" tabindex="0" data-subren="${esc(x.tid)}" data-subc="${x.cur === 'INR' ? 'IN' : 'AE'}" aria-label="Rename ${esc(x.name)}"><b>${esc(x.name)}</b><span><em class="xs-st ${x.stopped ? 'off' : 'on'}">${x.stopped ? 'Ended' : 'Active'}</em> · ${x.stopped ? 'last ' + nice(x.lastD) : `${x.label} · next ${nice(x.next)}`}</span></span><span class="xs-a">${money(x.amt, x.cur)}</span><button class="xs-x" data-subhide="${esc(x.g)}" aria-label="Not a subscription">×</button></div>`).join('')
      : '<p class="empty" style="text-align:left;padding:6px 0">No repeat charges found yet. They show up after the second charge.</p>'}</div>`;
}
vSubs.addEventListener('click', e => {
  const rn = e.target.closest('[data-subren]');
  if (rn && C.openRename) { const L = rn.dataset.subc === 'IN' ? C.dtx : C.tx, t = L.find(x => x.id === rn.dataset.subren); if (t) C.openRename(t, rn.dataset.subc); return; }
  const b = e.target.closest('[data-subhide]'); if (!b) return; (C.settings.subsHide ||= []).push(b.dataset.subhide); C.persist([], true); renderAll(); });
function subsCard() {
  const owe = $('hubOwe'); if (!owe) return;
  let box = $('xSubsCard'); if (!box) { box = document.createElement('button'); box.id = 'xSubsCard'; box.className = 'ucard'; box.dataset.go = 'subs'; owe.after(box); }
  const on = findSubs().filter(x => !x.stopped); box.hidden = !on.length; if (!on.length) return;
  const a = on.filter(x => x.cur === 'AED').reduce((s, x) => s + x.monthly, 0), r = on.filter(x => x.cur === 'INR').reduce((s, x) => s + x.monthly, 0);
  box.innerHTML = `<div class="u-top"><span class="u-lab">Subscriptions</span></div><div class="u-n">${a ? C.ui.hero(a, 'AED') : C.ui.hero(r, 'INR')}</div><div class="u-sub">A month · ${on.length} active${a && r ? ` · ${inr(r)} in India` : ''}</div>`;
}

/* ---------- due dates not yet in Calendar ---------- */
function calChip() {
  const due = $('hubDue'); if (!due || !C.notAdded) return;
  let b = $('xCalChip'); if (!b) { b = document.createElement('button'); b.id = 'xCalChip'; b.type = 'button'; b.className = 'xc'; due.after(b); }
  const n = C.notAdded().length; b.hidden = !n;
  b.innerHTML = `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-cal"/></svg><span style="flex:1">${n} new due date${n === 1 ? '' : 's'} – add to Calendar</span>`;
  let r = $('xCalRem'); const list = $('remList');
  if (list) { if (!r) { r = document.createElement('button'); r.id = 'xCalRem'; r.type = 'button'; r.className = 'xc'; list.before(r); } r.hidden = !n; r.innerHTML = b.innerHTML; }
}
document.addEventListener('click', async e => {
  const b = e.target.closest('#xCalChip,#xCalRem'); if (!b) return;
  const items = C.notAdded(); if (!items.length) return;
  if (await C.addToCalendar(items)) { b.innerHTML = `<span style="flex:1">Open the file and tap Add All</span>`; setTimeout(calChip, 6000); }
});

/* ---------- SMS shortcut check ---------- */
function smsProblem() {
  const H = C.settings.smsHealth; if (!H || !H.last) return null;
  const now = Date.now(), days = n => n * DAY;
  const hasUae = (C.settings.cards || []).length || (C.tx || []).some(t => t.src !== 'Manual');
  if (H.inr && hasUae && (!H.aed || H.inr - H.aed > days(10))) return { k: 'aed', t: 'Emirates NBD texts aren’t reaching Pocket', s: 'In Shortcuts › Pocket SMS, the AED trigger is off. Remove its “Sender” filter.' };
  if (H.queue === false) return { k: 'queue', t: 'SMS shortcut has no offline queue', s: 'Texts that arrive while you’re offline are lost. Tap to see the steps.' };
  if (now - H.last > days(7)) return { k: 'quiet', t: `No bank SMS for ${Math.floor((now - H.last) / DAY)} days`, s: 'Check that the Pocket SMS shortcut is still on.' };
  return null;
}
function smsWarn() {
  const head = $('hubSearch') && $('hubSearch').closest('.hsrow'); if (!head) return;
  let w = $('xSmsWarn'); if (!w) { w = document.createElement('button'); w.id = 'xSmsWarn'; w.type = 'button'; w.className = 'xw'; head.after(w); }
  const p = smsProblem(); let snooze = 0; try { snooze = +localStorage.getItem('sc.smswarn.' + (p && p.k)) || 0; } catch (er) {}
  w.hidden = !p || Date.now() < snooze; if (w.hidden) return;
  w.innerHTML = `<b>${esc(p.t)}</b><span>${esc(p.s)}</span>`; w.dataset.k = p.k;
  // the same note inside the Bank SMS sheet
  const log = $('smsLog'); if (log) { let n = $('xSmsNote'); if (!n) { n = document.createElement('div'); n.id = 'xSmsNote'; n.className = 'xw'; log.before(n); } n.innerHTML = w.innerHTML; }
}
document.addEventListener('click', e => {
  const w = e.target.closest('#xSmsWarn'); if (!w) return;
  try { localStorage.setItem('sc.smswarn.' + w.dataset.k, String(Date.now() + 3 * DAY)); } catch (er) {}
  C.show('set-app'); const o = $('openSms'); if (o) o.click();
});

/* ---------- draw with the rest of the app ---------- */
function renderAll() { if (C.renderAll) C.renderAll(); else draw(); }
function draw() {
  try { budgetCard(); if (!vBudget.hidden || !vBudget.innerHTML) renderBudget(); } catch (e) { console.warn('budget', e); }
  try { subsCard(); if (!vSubs.hidden || !vSubs.innerHTML) renderSubs(); } catch (e) { console.warn('subs', e); }
  try { calChip(); } catch (e) { console.warn('calendar', e); }
  try { smsWarn(); } catch (e) { console.warn('sms check', e); }
}
const prev = C.renderWorld; C.renderWorld = () => { if (prev) prev(); draw(); };
// pages render when opened
const prevShow = C.show;
window.addEventListener('hashchange', () => { if (location.hash === '#subs') renderSubs(); if (location.hash === '#d-budget') renderBudget(); });
document.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (!g) return; if (g.dataset.go === 'subs') setTimeout(renderSubs); if (g.dataset.go === 'd-budget') setTimeout(renderBudget); }, true);
draw();
C.budgetMonth = budgetMonth; C.findSubs = findSubs; C.smsProblem = smsProblem;
// every payment of the repeat charge this payment belongs to (used by Rename)
C.subMembers = (t, c) => { const g = findSubs().find(x => (x.cur === 'INR') === (c === 'IN') && x.ids.includes(t.id)); return g ? g.ids : []; };
