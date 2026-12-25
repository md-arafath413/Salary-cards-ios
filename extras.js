// Budget (every country), subscription tracker, new due dates for Calendar, and the SMS shortcut check.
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
.xb-bar.warn i{background:#f5b971}
.xb-chk{display:flex;align-items:center;gap:10px;min-height:44px;font-size:15px}.xb-chk input{width:20px;height:20px}
.xb-mini{display:flex;justify-content:space-between;margin-top:12px;font-size:14px;color:var(--mute)}.xb-mini b{color:var(--ink);font-size:17px}
.xb-ln{display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-top:1px solid var(--line);font-size:15px}.xb-ln:first-of-type{border-top:0}.xb-ln b{font-weight:600}
.xb-ln.xb-tot b{font-size:17px}.xb-lnb{width:100%;background:none;color:inherit;text-align:left;align-items:center;border-radius:0;min-height:52px}.xb-lnb small{display:block;font-size:13px;color:var(--mute);margin-top:2px}.xb-dim{color:var(--mute);font-weight:400}
.xb-stats{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:16px;padding-top:14px;border-top:1px solid var(--line)}
.xb-stats span{display:block;font-size:13px;color:var(--mute)}.xb-stats b{display:block;font:700 17px var(--font);margin-top:2px}
.xb-row{padding:14px 0;border-top:1px solid var(--line)}.xb-row:first-child{border-top:0;padding-top:4px}
.xb-rh{display:flex;justify-content:space-between;gap:10px;align-items:baseline}.xb-rh b{flex:1;min-width:0;overflow-wrap:anywhere}.xb-rh span{flex-shrink:0}.xb-rh b{font:600 16px var(--font)}.xb-rh span{font-size:15px;color:var(--mute);white-space:nowrap}
.xb-row .xb-bar{height:7px;margin-top:8px}
.xb-edit{width:100%;margin-top:6px}
.xs-row{display:flex;align-items:center;gap:12px;padding:12px 0;border-top:1px solid var(--line)}.xs-row:first-child{border-top:0}
.xs-row .bi{flex:none}.xs-n{flex:1;min-width:0}.xs-n b{display:block;font:600 16px var(--font);overflow-wrap:anywhere}.xs-n span{font-size:14px;color:var(--mute)}
.xs-a{font:600 16px var(--font);white-space:nowrap}.xs-x{width:34px;height:34px;min-height:0;padding:0;border-radius:50%;background:var(--fill);color:var(--mute);font-size:17px;flex:none}
.xs-row.off{opacity:.55}.xs-st{font-style:normal;font-weight:600}.xs-st.on{color:var(--good)}.xs-st.off{color:var(--mute)}
.xw{display:block;width:100%;text-align:left;font:inherit;color:var(--ink);background:var(--card);border-radius:24px;padding:16px 18px;margin-bottom:12px;min-height:0;box-shadow:inset 0 0 0 2px var(--pink,#e5484d)}
.xw b{display:block;font:700 16px var(--font)}.xw span{display:block;font-size:14px;color:var(--mute);margin-top:3px}
.xc svg{width:22px;height:22px;flex:none}.xc{display:flex;align-items:center;gap:10px;width:100%;margin-top:10px;min-height:44px;border-radius:16px;background:var(--fill);color:var(--ink);font:600 15px var(--font);padding:10px 14px;text-align:left}
.xe-b{display:grid;grid-template-columns:1fr 110px 34px;gap:8px;align-items:center;margin-bottom:8px}.xe-b select{grid-column:1/3}
.xe-b input,.xe-b select{min-width:0}
.xs-sum{display:flex;gap:18px;flex-wrap:wrap}
.xb-sw{margin-bottom:12px}.xb-pen{width:40px;height:40px;min-height:0;border-radius:50%;padding:0;background:var(--fill);color:var(--ink);display:grid;place-items:center}
button.xb-row{display:block;width:100%;text-align:left;background:none;color:var(--ink);font:inherit;min-height:0;border-radius:0}
.xb-rest{border-top:1px solid var(--line);padding:6px 0}.xb-ri{display:flex;align-items:center;gap:10px;padding:8px 0}.xb-ri span{flex:1;min-width:0}.xb-ri b{display:block;font:600 15px var(--font);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.xb-ri small{color:var(--mute);font-size:13px}.xb-ri select{width:auto;max-width:44%;margin:0;min-height:36px}
.xe-g{padding:0 14px;margin-bottom:8px}.xe-g[open]{padding-bottom:12px}
.xe-cats,.xe-names{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.chip{display:inline-flex;align-items:center;gap:4px;padding:6px 12px;border-radius:999px;background:var(--fill);font-size:13px;cursor:pointer}.chip.on{background:var(--ink);color:var(--on,#fff)}.chip input{display:none}.chip button{background:none;color:inherit;min-height:0;padding:0 0 0 4px;font-size:15px}
</style>`);

/* ---------- pages ---------- */
const addView = C.addView; // the one way to add a page (index.html)
const vBudget = addView('d-budget', 'Budget', false);
const vSubs = addView('subs', 'Subscriptions', true);
if (location.hash === '#subs' || location.hash === '#d-budget') C.show(location.hash.slice(1));
const bar = (k, over, warn) => `<div class="xb-bar ${over ? 'over' : warn ? 'warn' : ''}"><i style="width:${Math.round(Math.min(1, Math.max(0, k)) * 100)}%"></i></div>`;

/* ---------- Budget: one planner for every country ---------- */
// A budget per country: a monthly total and groups. A group holds categories and named payments,
// e.g. "Family monthly" = ATM cash + Bills & telecom + "Bharat Connect Broadband". Nothing is preset for a new user.
const curOfC = c => c === 'AE' ? 'AED' : c === 'IN' ? 'INR' : (C.worldCurOf ? C.worldCurOf(c) : 'AED');
const cName = c => c === 'AE' ? 'UAE' : c === 'IN' ? 'India' : (C.worldName ? C.worldName(c) : c);
const BS = () => {
  const s = C.settings; s.budgets ||= {};
  // an India budget from before this version becomes the India budget here, groups kept — once: marked moved, so a
  // Reset or Delete all of the India budget stays done (it used to come back from the old copy every time)
  const old = C.dom && C.dom.budget;
  if (old && !old.moved && s.budgets.IN) { old.moved = 1; C.dpersist([], true); }
  if (old && !old.moved && old.buckets && (old.moved = 1, C.dpersist([], true), true)) s.budgets.IN = { total: +old.total || 0, groups: old.buckets.map(b => ({ id: b.id, name: b.name, plan: +b.plan || 0, cats: b.rule === 'cash' ? ['cash'] : String(b.rule || '').startsWith('cat:') ? [b.rule.slice(4)] : [], names: b.rule === 'word' && b.word ? [b.word] : [] })) };
  return s.budgets;
};
let bC = 'AE', bOff = 0; // the country is the app's one choice (C.region); bOff: 0 = this period, −1 the one before…
const ownAcct = t => (C.dom.accounts || []).some(a => a.id === t.acct);
const nm = t => String(t.label || t.desc || t.mer || '').trim();
const addDays = (d, n) => iso(new Date(pd(d).getTime() + n * 864e5));
// what a budget counts: spending in that country, by the app's one counting rule (count.js)
const ctryOf = x => String(x.k || '').startsWith('w:') ? x.k.slice(2) : x.cur === 'INR' ? 'IN' : 'AE';
const rowOf = x => ({ id: x.id, date: x.d, amount: x.a, cat: x.cat, acct: x.acct, label: x.t, label0: x.label0, shop: x.shop, desc: x.desc, mer: x.t });
function spendsOf(c, from, to) {
  if (!C.tally) return []; // the counting rule loads last (count.js); the very first paint before it shows no spending yet
  const mine = C.actItems().filter(x => ctryOf(x) === c), accts = new Set(mine.map(x => x.acct));
  // a row (or part of one) given to family is "to family", not your spending (decision 25 Dec): only what's left counts
  return C.tally(mine, from, to, a => accts.has(a)).L.filter(x => x.kind === 'spend').map(rowOf).map(t => { const g = C.famAllocated ? C.famAllocated(t.id) : 0; return g ? { ...t, amount: Math.min(0, t.amount + g) } : t; }).filter(t => t.amount < 0);
}
// a name in a budget line matches the clean name, the name it had before, or its shop, so cleaning names never drops a payment
const nmAll = t => [t.label, t.label0, t.shop, t.desc, t.mer].filter(Boolean).map(x => String(x).trim().toLowerCase());
// which line a payment belongs to: the most specific link wins — this payment, then its shop or person, then its category
const whichGroup = (t, G) => G.find(g => (g.ids || []).includes(t.id)) || G.find(g => (g.names || []).some(n => n && nmAll(t).includes(String(n).toLowerCase()))) || G.find(g => (g.cats || []).includes(t.cat));
// Family cash: where cash spends are logged, an ATM withdrawal only moves money into cash (count.js reads this)
C.cashLogged = x => !!(C.settings.cashLogged || {})[typeof x === 'string' ? x : ctryOf(x)];
const salaryRows = c => C.actItems().filter(x => x.cat === 'salary' && x.a > 0 && ctryOf(x) === c).sort((a, b) => a.d.localeCompare(b.d));
// One budget period: a calendar month, or — for a salary plan — from one salary to the day before the next
function periodOf(c, off) {
  const cfg = BS()[c] || {}, t0 = iso(new Date());
  if (cfg.mode === 'salary') {
    const S = salaryRows(c), i = S.length - 1 + off;
    if (S[i]) {
      const s = S[i], w = C.salaries ? C.salaries().find(x => x.c === c) : null, next = S[i + 1] ? S[i + 1].d : (w && w.next > s.d ? w.next : addDays(s.d, 30));
      return { from: s.d, to: addDays(next, -1), next, salary: s.a, label: `${nice(s.d)} – ${nice(addDays(next, -1))}`, last: off === 0, open: t0 <= addDays(next, -1) };
    }
  }
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + off); const m = iso(d).slice(0, 7), end = iso(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  return { from: m + '-01', to: end, next: addDays(end, 1), label: mLabel(m), last: off === 0, open: t0 <= end, noSalary: cfg.mode === 'salary' };
}
function budgetOf(c, off = 0) {
  const cfg = BS()[c] || { total: 0, groups: [] }, P = periodOf(c, off), cur = curOfC(c), t0 = iso(new Date());
  const fixed = cfg.groups.filter(g => g.fixed), env = cfg.groups.filter(g => !g.fixed);
  // fixed lines: every payment out in the period that belongs to them, whatever its kind (a card bill, money sent home)
  const fx = fixed.map(g => ({ g, paid: 0, rows: [] })), taken = new Set();
  for (const x of C.actItems()) if (x.a < 0 && ctryOf(x) === c && x.d >= P.from && x.d <= P.to) { const t = rowOf(x), g = whichGroup(t, fixed); if (g) { const e = fx.find(f => f.g === g); e.paid -= t.amount; e.rows.push(t); taken.add(t.id); } }
  const rows = spendsOf(c, P.from, P.to).filter(t => !taken.has(t.id));
  const per = env.map(g => ({ g, spent: 0, rows: [] })), rest = [];
  for (const t of rows) { const g = whichGroup(t, env); if (g) { const e = per.find(p => p.g === g); e.spent -= t.amount; e.rows.push(t); } else rest.push(t); }
  // Family cash: cash taken out minus the cash spends logged; once the period is over, what nobody logged counts as spent
  let cashOut = 0, cashLogged = 0;
  if (C.cashLogged(c)) for (const x of C.actItems()) if (x.a < 0 && ctryOf(x) === c && x.d >= P.from && x.d <= P.to) { if (x.cat === 'cash' && x.acct !== 'cash') cashOut -= x.a; else if (x.acct === 'cash') cashLogged -= x.a; }
  const unlogged = Math.max(0, cashOut - cashLogged), unacc = P.open ? 0 : unlogged;
  const spent = rows.reduce((a, t) => a - t.amount, 0) + unacc, fixedPaid = fx.reduce((a, f) => a + f.paid, 0);
  // a fixed line takes its plan, or what it really took if that was more
  for (const f of fx) f.out = Math.max(+f.g.plan || 0, f.paid);
  const fixedPlan = fx.reduce((a, f) => a + f.out, 0);
  // salary plan: what's left of the salary after the fixed lines; a monthly amount: the amount, fixed bills included
  const salaryPlan = cfg.mode === 'salary' && P.salary != null;
  const money = salaryPlan ? P.salary - fixedPlan : (+cfg.total || 0) - fixedPaid;
  const left = money - spent, days = P.open ? Math.max(1, Math.round((pd(P.to) - pd(t0)) / 864e5) + 1) : 0;
  const toFamily = (C.famAllocs ? C.famAllocs() : []).filter(a => a.ctry === c && a.date >= P.from && a.date <= P.to).reduce((s, a) => s + a.amt, 0);
  return { toFamily, cfg, P, cur, fx, per, rest, restSum: rest.reduce((a, t) => a - t.amount, 0), spent, money, left, days, safe: days ? Math.max(0, left) / days : 0, salaryPlan, fixedPlan, cashOut, cashLogged, unlogged, unacc };
}
const budgetCountries = () => { const L = C.worldCountries ? C.worldCountries() : ['AE', 'IN']; return L.length ? L : ['AE']; };
const mLabel = m => new Date(m + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
let openRest = false;
// the budget page: the Personal · Family · Both switch on top, and what went to family this period
function renderBudget() {
  renderBudget0();
  const R = budgetOf(bC, bOff);
  // Reset (this country's setup) when it has one; Delete all wherever any budget data exists
  const fam = C.dom.family || {}, any = Object.keys(BS()).length || Object.keys(fam.budgets || {}).length || (fam.entries || []).length || (fam.people || []).length || C.cashLogged(bC);
  if (any) vBudget.insertAdjacentHTML('beforeend', `<div class="bud-btns">${BS()[bC] ? '<button type="button" class="ghost small" data-breset="setup">Reset</button>' : ''}<button type="button" class="ghost small danger" data-breset="all">Delete all</button></div>`);
  vBudget.insertAdjacentHTML('afterbegin', (C.budgetSeg ? C.budgetSeg('d-budget') : '') + (R && R.toFamily ? `<p class="sub xb-fam">${C.ui.money(R.toFamily, R.cur, { dec: 0 })} given to family this period, not counted as your spending</p>` : ''));
}
function renderBudget0() {
  const L = budgetCountries(); bC = L.includes(C.region()) ? C.region() : L[0];
  const reg = C.budgetRegion ? C.budgetRegion(bC, 'data-budreg') : '', cfg = BS()[bC], sw = reg ? `<div class="xb-sw">${reg}</div>` : '';
  if (!cfg || (!+cfg.total && !cfg.groups.length && cfg.mode !== 'salary')) {
    vBudget.innerHTML = sw + `<div class="hcard"><b>No budget for ${esc(cName(bC))} yet</b><p class="sub" style="margin:4px 0 12px">A salary plan takes your fixed payments off the salary first and shows what's left to spend. A monthly amount suits a household budget.</p>
      <div class="row"><button data-bnew="salary">Salary plan</button><button class="ghost" data-bnew="month">Monthly amount</button></div></div>`; return;
  }
  const R = budgetOf(bC, bOff), cur = R.cur, M = v => C.ui.money(Math.abs(v), cur, { dec: 0 }), P = R.P;
  const head = `<div class="xb-top"><div class="xb-mon"><button class="xb-arr" data-bm="-1" aria-label="Earlier">‹</button><b>${esc(P.label)}</b><button class="xb-arr" data-bm="1" aria-label="Later" ${P.last ? 'disabled' : ''}>›</button></div>${reg}<button class="xb-pen" data-bedit aria-label="Edit budget"><svg class="i" viewBox="0 0 24 24"><use href="#i-pen"/></svg></button></div>`;
  const line = (name, v, cls = '') => `<div class="xb-ln ${cls}"><span>${name}</span><b>${v}</b></div>`;
  // one row per fixed line: what it takes, and whether it's paid yet
  const fixRow = ({ g, paid, out }) => `<button type="button" class="xb-ln xb-lnb" data-bgrp="${R.cfg.groups.indexOf(g)}"><span>${esc(g.name)}<small>${!+g.plan && !paid ? 'Set an amount' : paid >= out && paid > 0 ? '<span class="pos">✓ paid</span>' : `${M(paid)} paid of ${M(out)}`}</small></span><b>${R.salaryPlan ? '− ' : ''}${M(out)}</b></button>`;
  const fixedRows = R.fx.map(fixRow).join('');
  const plan = R.salaryPlan ? `<div class="hcard"><div class="xb-cap" style="margin:0 0 6px">Salary plan</div>${line('Salary', M(P.salary))}${fixedRows}${line('Spending money', `<span class="${R.money < 0 ? 'neg' : ''}">${R.money < 0 ? '−' : ''}${M(R.money)}</span>`, 'xb-tot')}</div>`
    : P.noSalary ? `<div class="hcard"><p class="sub" style="margin:0">No salary found yet, so this shows the calendar month. It switches to salary to salary once Pocket sees your salary.</p></div>` : '';
  const env = R.per.length ? `<div class="hcard"><div class="xb-cap" style="margin:0 0 6px">${R.salaryPlan ? 'Spending money' : 'Groups'}</div>${R.per.map(({ g, spent }, i) => `<button type="button" class="xb-row" data-bgrp="${R.cfg.groups.indexOf(g)}"><div class="xb-rh"><b>${esc(g.name)}</b><span>${M(spent)} of ${M(+g.plan || 0)}</span></div>${bar(g.plan ? spent / g.plan : 0, spent > (+g.plan || 0), g.plan && spent / g.plan >= .8)}</button>`).join('')}</div>` : '';
  const cash = C.cashLogged(bC) ? (() => { const v = C.cashNow ? C.cashNow(bC) : null; return `<div class="hcard"><div class="xb-rh"><b>Family cash</b><button type="button" class="ghost small" data-cashset="${bC}">Count the cash</button></div>
    ${line('In hand', v == null ? '<span class="xb-dim">Count it once</span>' : M(v))}${line('Taken out', M(R.cashOut))}${line('Spends logged', M(R.cashLogged))}
    ${R.unacc ? line('Not accounted for', `<span class="neg">${M(R.unacc)}</span>`) : R.unlogged ? `<p class="sub" style="margin:6px 0 0">${M(R.unlogged)} not logged yet. If it isn't by ${nice(P.to)}, it counts as spent.</p>` : ''}</div>`; })() : '';
  vBudget.innerHTML = head + `
    <div class="hcard">
      <div class="xb-cap" style="margin:0">${R.salaryPlan ? (P.open ? 'Left to spend until next salary' : 'Left at the end') : P.open ? 'Left this month' : 'Left at the end'}</div>
      <div class="xb-big ${R.left < 0 ? 'neg' : ''}">${R.left < 0 ? '−' : ''}${M(R.left)}</div>
      <div class="xb-cap">${R.left < 0 ? 'Over · spending money' : 'of'} ${R.money < 0 ? '−' : ''}${M(R.money)}${R.unacc ? ` · includes ${M(R.unacc)} cash not accounted for` : ''}</div>
      ${bar(R.money > 0 ? R.spent / R.money : 1, R.left < 0, R.money > 0 && R.spent / R.money >= .8)}
      ${P.open ? `<div class="xb-mini"><span><b>${M(R.safe)}</b> a day</span><span>${R.days} day${R.days === 1 ? '' : 's'} ${R.salaryPlan ? 'to salary' : 'left'}</span></div>` : ''}
      ${R.salaryPlan ? `<p class="sub" style="margin:8px 0 0">Card spending counts here: it uses this period's money.</p>` : ''}
    </div>
    ${plan}
    ${R.fx.length && !R.salaryPlan ? `<div class="hcard"><div class="xb-cap" style="margin:0 0 6px">Fixed bills</div>${fixedRows}</div>` : ''}
    ${env}
    <div class="hcard">
      <button type="button" class="xb-row" data-brest><div class="xb-rh"><b>Not linked</b><span>${M(R.restSum)}</span></div></button>
      ${openRest ? `<div class="xb-rest">${R.rest.length ? R.rest.sort((a, b) => a.amount - b.amount).map(t => `<div class="xb-ri"><span><b>${esc(nm(t))}</b><small>${nice(t.date)} · ${M(t.amount)}</small></span>${R.cfg.groups.length ? `<select data-bmove="${esc(nm(t))}" aria-label="Link ${esc(nm(t))}"><option value="">Link to…</option>${R.cfg.groups.map((g, i) => `<option value="${i}">${esc(g.name)}</option>`).join('')}</select>` : ''}</div>`).join('') : '<p class="empty">Everything is linked</p>'}</div>` : ''}
    </div>
    ${cash}`;
}
vBudget.addEventListener('change', e => { if (e.target.matches('[data-budreg]')) { bC = e.target.value; bOff = 0; C.setRegion(bC, true); } });
vBudget.addEventListener('click', e => {
  const rs = e.target.closest('[data-breset]'); if (rs) { C.budgetReset && C.budgetReset('personal', bC, rs.dataset.breset); return; } // Reset / Delete all (family.js)
  const a = e.target.closest('[data-bm]'); if (a) { bOff = Math.min(0, bOff + +a.dataset.bm); renderBudget(); return; }
  const c = e.target.closest('[data-budc]'); if (c) { bC = c.dataset.budc; bOff = 0; C.setRegion(bC, true); return; } // every page, this one included, draws with it
  if (e.target.closest('[data-brest]')) { openRest = !openRest; renderBudget(); return; }
  const n = e.target.closest('[data-bnew]'); if (n) { openBudgetEdit(null, n.dataset.bnew); return; }
  const g = e.target.closest('[data-bgrp]'); if (g) { openBudgetEdit(+g.dataset.bgrp); return; }
  if (e.target.closest('[data-bedit]')) openBudgetEdit();
});
// "Link to…" from the list: this shop or person counts in that line from now on
vBudget.addEventListener('change', e => {
  const s = e.target.closest('[data-bmove]'); if (!s || s.value === '') return;
  const B = BS()[bC], g = B.groups[+s.value]; (g.names ||= []).push(s.dataset.bmove); C.persist([], true); renderBudget();
});
// Budgets live on Accounts › Budget (25 Dec): Home shows none
// edit sheet: total, and each group's amount, categories and named payments
document.body.insertAdjacentHTML('beforeend', `<dialog id="xBudDlg" class="sheet-dlg"><form method="dialog" class="sheet-in" id="xBudForm">
  <h2 id="xbT">Budget</h2>
  <div class="form"><div><label for="xbMode">Kind</label><select id="xbMode"><option value="salary">Salary plan: salary to salary</option><option value="month">Monthly amount</option></select></div>
    <div id="xbTotalW"><label for="xbTotal">Each month</label><input id="xbTotal" type="text" inputmode="numeric" autocomplete="off"></div>
    <label class="xb-chk"><input type="checkbox" id="xbCash"> Family cash: we log what the cash is spent on</label></div>
  <h3 class="gh" style="margin:16px 0 8px">Groups</h3><div id="xbList"></div>
  <button type="button" class="ghost" id="xbAdd" style="width:100%">Add a group</button>
  <div class="row" style="margin-top:14px"><button value="save" id="xbSave">Save</button><button value="cancel" class="ghost" formnovalidate>Cancel</button></div>
</form></dialog>`);
let draft = null;
const num = v => +String(v || '').replace(/[^\d.]/g, '') || 0;
const catChoices = () => (bC === 'IN' ? C.CATM && Object.keys(C.CATM) : Object.keys(C.CATM)).filter(k => C.CATM[k][1] === 'spend' || ['emi', 'loan', 'remit', 'bnpl'].includes(k));
function paintDraft(focus) {
  $('xbList').innerHTML = draft.groups.map((g, i) => `<details class="card xe-g" data-i="${i}" ${focus === i ? 'open' : ''}><summary>${esc(g.name || 'New group')}<span class="set-v">${g.plan ? C.ui.money(g.plan, curOfC(bC), { dec: 0 }) : ''}</span></summary>
    <div class="xe-b"><input data-f="name" value="${esc(g.name)}" placeholder="Name" aria-label="Group name"><input data-f="plan" value="${g.plan ? Math.round(g.plan) : ''}" inputmode="numeric" placeholder="Amount" aria-label="Amount"><button type="button" class="xs-x" data-del="${i}" aria-label="Remove ${esc(g.name)}">×</button></div>
    <label class="xb-chk"><input type="checkbox" data-fixed ${g.fixed ? 'checked' : ''}> Fixed: paid out first${draft.mode === 'salary' ? ' from the salary' : ''}</label>
    <div class="xe-cats">${catChoices().map(k => `<label class="chip ${(g.cats || []).includes(k) ? 'on' : ''}"><input type="checkbox" data-cat="${k}" ${(g.cats || []).includes(k) ? 'checked' : ''}>${esc(C.CATM[k][0])}</label>`).join('')}</div>
    ${(g.names || []).length ? `<div class="xe-names">${g.names.map((n, j) => `<span class="chip on">${esc(n)}<button type="button" data-unname="${j}" aria-label="Remove ${esc(n)}">×</button></span>`).join('')}</div>` : ''}
  </details>`).join('');
}
const gid = () => 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
// a new salary plan starts with the usual fixed lines, already matched by category, and amounts Pocket can suggest
function salarySeed() {
  const plans = (C.settings.plans || []).filter(p => !p.closed && (+p.paid || 0) < (+p.n || 0)).reduce((a, p) => a + (+p.amt || 0), 0);
  return [
    { id: gid(), name: 'Send home', plan: 0, cats: ['remit'], names: [], fixed: true },
    { id: gid(), name: 'Card repayment', plan: +C.settings.budget || 0, cats: ['ccpay'], names: [], fixed: true },
    { id: gid(), name: 'Rent', plan: 0, cats: [], names: [], fixed: true },
    { id: gid(), name: 'EMIs and pay later', plan: Math.round(plans), cats: ['bnpl', 'emi', 'loan'], names: [], fixed: true }];
}
function openBudgetEdit(focus, mode) {
  const c = BS()[bC] || { total: 0, groups: [] }; draft = JSON.parse(JSON.stringify(c));
  if (mode) draft.mode = mode;
  if (!draft.groups.length && focus == null) draft.groups = draft.mode === 'salary' ? salarySeed() : [{ id: gid(), name: '', plan: 0, cats: [], names: [] }];
  $('xbT').textContent = `Budget · ${cName(bC)}`; $('xbMode').value = draft.mode === 'salary' ? 'salary' : 'month'; $('xbTotal').value = draft.total ? Math.round(draft.total) : '';
  $('xbTotalW').hidden = draft.mode === 'salary'; $('xbCash').checked = !!(C.settings.cashLogged || {})[bC];
  paintDraft(focus ?? (draft.groups.length === 1 ? 0 : null)); $('xBudDlg').showModal();
}
$('xbMode').addEventListener('change', e => { draft.mode = e.target.value; $('xbTotalW').hidden = draft.mode === 'salary'; });
$('xbList').addEventListener('input', e => { const row = e.target.closest('[data-i]'), f = e.target.dataset.f; if (!row || !f) return; const g = draft.groups[+row.dataset.i]; g[f] = f === 'plan' ? num(e.target.value) : e.target.value; });
$('xbList').addEventListener('change', e => { if (e.target.matches('[data-fixed]')) { draft.groups[+e.target.closest('[data-i]').dataset.i].fixed = e.target.checked; return; } const k = e.target.dataset.cat; if (!k) return; const g = draft.groups[+e.target.closest('[data-i]').dataset.i]; g.cats = e.target.checked ? [...new Set([...(g.cats || []), k])] : (g.cats || []).filter(x => x !== k); e.target.closest('label').classList.toggle('on', e.target.checked); });
$('xbList').addEventListener('click', e => {
  const d = e.target.closest('[data-del]'); if (d) { draft.groups.splice(+d.dataset.del, 1); paintDraft(); return; }
  const u = e.target.closest('[data-unname]'); if (u) { const i = +u.closest('[data-i]').dataset.i; draft.groups[i].names.splice(+u.dataset.unname, 1); paintDraft(i); }
});
$('xbAdd').addEventListener('click', () => { draft.groups.push({ id: gid(), name: '', plan: 0, cats: [], names: [] }); paintDraft(draft.groups.length - 1); });
$('xBudForm').addEventListener('submit', e => {
  if (e.submitter && e.submitter.value !== 'save') return;
  draft.mode = $('xbMode').value; draft.total = num($('xbTotal').value); draft.groups = draft.groups.filter(g => String(g.name).trim()).map(g => ({ ...g, name: String(g.name).trim() }));
  BS()[bC] = draft; const cl = (C.settings.cashLogged ||= {}); if ($('xbCash').checked) cl[bC] = true; else delete cl[bC];
  C.persist([], true); renderAll();
});

/* ---------- subscriptions ---------- */
// A subscription is a fixed charge for a service: apps, phone, internet, insurance, memberships.
// Shopping, food, groceries, fuel, transfers to people and utility bills that change each month are not.
const SUB_CATS = new Set(['subs', 'bills', 'mobile', 'insurance', 'fun', 'education', 'health', 'other']);
const NOT_SUB = { has: c => !SUB_CATS.has(c) };
const keyOf = t => String(t.key || t.label || t.desc || '').toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(w => w.length > 1).slice(0, 2).join(' ');
const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
function findSubs() {
  const hide = new Set((C.settings.subsHide || []));
  const rows = C.payRows().filter(x => x.src !== 'dtx' || ownAcct(x.t)), out = [], now = today(), taken = new Set();
  // ones you added by hand: a payment with the same name and price near one of its dates pays it, and the next date moves on
  for (const m of C.settings.subsManual || []) {
    const step = Math.round(m.every || 30.4), f = pd(m.first), dueK = k => { const d = new Date(f); d.setDate(d.getDate() + k * step); return d; };
    let paidK = -1, last = null;
    for (const x of rows) {
      const k = Math.round((pd(x.t.date) - f) / DAY / step);
      if (k < 0 || C.paidBy({ name: m.name, amt: m.amt, cur: m.cur, date: iso(dueK(k)) }, [x]).length === 0) continue;
      taken.add(x.t.id); if (k > paidK) { paidK = k; last = x; }
    }
    if (m.doneTo) { const k = Math.round((pd(m.doneTo) - f) / DAY / step); if (k > paidK) paidK = k; } // ticked Done by you
    let k = 0; while (dueK(k) < now || k <= paidK) k++;
    out.push({ g: 'm:' + m.id, manual: m.id, ids: [], lastD: last ? last.t.date : m.first, tid: null, name: m.name, cur: m.cur, amt: m.amt, label: (m.every || 30.4) < 10 ? 'Weekly' : (m.every || 30.4) > 300 ? 'Yearly' : 'Monthly', next: iso(dueK(k)), stopped: false, monthly: m.amt * 30.4 / (m.every || 30.4) });
  }
  const groups = new Map();
  for (const x of rows) { if (NOT_SUB.has(x.t.cat) || taken.has(x.t.id)) continue; const k = keyOf(x.t); if (!k) continue; const g = x.cur + '|' + k; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(x); }
  for (const [g0, L] of groups) {
    if (hide.has(g0)) continue;
    // one charge per day (an SMS and the statement row for the same charge count once)
    const byDay = new Map(); for (const x of L) { const k = x.t.date + '|' + Math.round(x.t.amount * 100); if (!byDay.has(k)) byDay.set(k, x); }
    const all = [...byDay.values()].sort((a, b) => a.t.date.localeCompare(b.t.date));
    const isSubCat = all.some(x => x.t.cat === 'subs');
    // one subscription = one shop AND one price: ₹99, ₹75 and ₹5 from the same shop are separate lines
    const tiers = [];
    for (const x of all) { const v = -x.t.amount, t = tiers.find(T => Math.abs(T.v - v) <= Math.max(0.5, T.v * .01)); if (t) t.rows.push(x); else tiers.push({ v, rows: [x] }); } // the same price, to the fil
    const newest = all[all.length - 1];
    for (const T of tiers) {
      const rows = T.rows, g = tiers.length > 1 ? `${g0}|${Math.round(T.v)}` : g0;
      if (hide.has(g)) continue;
      const gaps = []; for (let i = 1; i < rows.length; i++) gaps.push((pd(rows[i].t.date) - pd(rows[i - 1].t.date)) / DAY);
      const gp = gaps.length ? med(gaps) : null;
      // weekly only for what you filed as a subscription: a top-up or ticket bought every few days is spending, not a plan
      const cad = gp == null ? null : gp >= 5 && gp <= 9 ? (isSubCat ? ['Weekly', 7] : null) : gp >= 24 && gp <= 37 ? ['Monthly', 30.4] : gp >= 80 && gp <= 100 ? ['Every 3 months', 91] : gp >= 340 && gp <= 390 ? ['Yearly', 365] : null;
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
// subscriptions' next charge, into the one reminder list (worked out once per data change)
let subMemo = [-1, []];
C.addReminders('subs', days => {
  if (subMemo[0] !== C.dataVer) subMemo = [C.dataVer, findSubs()];
  return subMemo[1].filter(s => !s.stopped && C.daysTo({ date: s.next }) >= 0 && C.daysTo({ date: s.next }) <= days).map(s => ({ date: s.next, what: `${s.name} renews`, amt: s.amt, cur: s.cur,
    // Done on one you added by hand pays that month; one Pocket found moves on by itself when its payment arrives
    onDone: s.manual ? () => { const m = (C.settings.subsManual || []).find(x => x.id === s.manual); if (m) m.doneTo = s.next; } : null }));
});
const ini = n => esc((String(n || '?').trim()[0] || '?').toUpperCase());
// one subscription row: a letter tile, the name (tap to rename), how often and when, the price, and ×
const subRow = x => `<div class="xs-row ${x.stopped ? 'off' : ''}"><span class="bi">${ini(x.name)}</span><span class="xs-n" role="button" tabindex="0" data-subren="${esc(x.tid)}" data-subc="${x.cur === 'INR' ? 'IN' : 'AE'}" aria-label="Rename ${esc(x.name)}"><b>${esc(x.name)}</b><span><em class="xs-st ${x.stopped ? 'off' : 'on'}">${x.stopped ? 'Ended' : 'Active'}</em> · ${x.stopped ? 'last ' + nice(x.lastD) : `${x.label} · next ${nice(x.next)}`}</span></span><span class="xs-a">${money(x.amt, x.cur)}</span><button class="xs-x" data-subhide="${esc(x.g)}" aria-label="Not a subscription">×</button></div>`;
function renderSubs() {
  const L = findSubs(), on = L.filter(x => !x.stopped), off = L.filter(x => x.stopped); // ended ones fold away under Ended
  const tot = cur => on.filter(x => x.cur === cur).reduce((a, x) => a + x.monthly, 0);
  const a = tot('AED'), r = tot('INR');
  vSubs.innerHTML = `<div class="hcard">
      <div class="xs-sum">${a || !r ? `<div><div class="xb-big">${money(a, 'AED')}</div><div class="xb-cap">a month in the UAE</div></div>` : ''}${r ? `<div><div class="xb-big">${inr(r)}</div><div class="xb-cap">a month in India</div></div>` : ''}</div>
      <div class="xb-cap" style="margin-top:8px">${on.length} active</div></div>
    ${on.length ? `<div class="hcard">${on.map(subRow).join('')}</div>` : ''}${off.length ? `<details class="card opt-group xs-ended"><summary>Ended (${off.length})</summary>${off.map(subRow).join('')}</details>` : ''}${L.length ? '' : '<div class="hcard"><p class="empty" style="text-align:left;padding:6px 0">None found yet</p></div>'}
    <button type="button" class="ghost" data-subadd style="width:100%">Add a subscription</button>
    ${(C.settings.subsHide || []).length ? `<details class="card opt-group" style="margin-top:12px"><summary>Hidden (${C.settings.subsHide.length})</summary>${C.settings.subsHide.map((g, i) => `<div class="sw-row"><span><b>${esc(C.shortName(String(g).split('|')[1] || g))}</b></span><button type="button" class="ghost small" data-subshow="${i}">Show</button></div>`).join('')}</details>` : ''}`;
}
vSubs.addEventListener('click', e => {
  const rn = e.target.closest('[data-subren]');
  if (rn && C.openRename) { const L = rn.dataset.subc === 'IN' ? C.dtx : C.tx, t = L.find(x => x.id === rn.dataset.subren); if (t) C.openRename(t, rn.dataset.subc); return; }
  const sh = e.target.closest('[data-subshow]'); if (sh) { C.settings.subsHide.splice(+sh.dataset.subshow, 1); C.persist([], true); renderAll(); return; }
  if (e.target.closest('[data-subadd]')) { addSub(); return; }
  const b = e.target.closest('[data-subhide]'); if (!b) return;
  if (b.dataset.subhide.startsWith('m:')) C.settings.subsManual = (C.settings.subsManual || []).filter(m => 'm:' + m.id !== b.dataset.subhide); else (C.settings.subsHide ||= []).push(b.dataset.subhide);
  C.persist([], true); renderAll(); });
async function addSub() {
  const L = budgetCountries(), v = await C.sheet({ title: 'Add a subscription', fields: [{ id: 'n', label: 'Name' }, { id: 'a', label: 'Amount', type: 'number' }, { id: 'c', label: 'Country', options: L.map(c => [c, cName(c)]), value: L[0] }, { id: 'e', label: 'How often', options: [['30.4', 'Monthly'], ['7', 'Weekly'], ['365', 'Yearly']], value: '30.4' }, { id: 'd', label: 'Next payment', type: 'date', value: iso(new Date()) }], ok: 'Add' });
  if (!v || !v.n.trim() || !(+v.a > 0)) return;
  (C.settings.subsManual ||= []).push({ id: Date.now().toString(36), name: v.n.trim(), amt: +v.a, cur: curOfC(v.c), every: +v.e, first: v.d });
  C.persist([], true); renderAll();
}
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
  const n = C.notAdded().length; b.hidden = true; // the Calendar reminder lives in Notifications only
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
  // the shortcut sends its whole queue each time and empties it once Pocket has it; if it never empties, it keeps growing
  // until Pocket's online inbox refuses it (it allows 200,000 characters) – the cause of the 16–17 Dec 2026 gap
  if (H.size > 60000 || (H.parts >= 15 && H.old / H.parts > 0.8)) return { k: 'grow', t: 'The SMS shortcut’s queue isn’t emptying', s: `Its last delivery repeated ${H.old} of ${H.parts} messages. In Shortcuts › Pocket SMS, check the step that empties “Pocket SMS queue.txt”.` };
  const quiet = Math.floor((now - H.last) / DAY);
  if (quiet >= 2) return { k: 'quiet', t: `No SMS since ${new Date(H.last).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`, s: 'Bank and offer texts usually arrive daily. Check that the Pocket SMS shortcut is still on.' };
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
  try { const old = $('xBudgetCard'); if (old) old.remove(); renderBudget(); } catch (e) { console.warn('budget', e); }
  try { subsCard(); renderSubs(); } catch (e) { console.warn('subs', e); }
  try { calChip(); } catch (e) { console.warn('calendar', e); }
  try { smsWarn(); } catch (e) { console.warn('sms check', e); }
}
const prev = C.renderWorld; C.renderWorld = () => { if (prev) prev(); draw(); };
// pages render when opened
const prevShow = C.show;
window.addEventListener('hashchange', () => { if (location.hash === '#subs') renderSubs(); if (location.hash === '#d-budget') renderBudget(); });
document.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (!g) return; if (g.dataset.go === 'subs') setTimeout(renderSubs); if (g.dataset.go === 'd-budget') setTimeout(renderBudget); }, true);
draw();
C.budgetOf = budgetOf; C.findSubs = findSubs; C.smsProblem = smsProblem;
// every payment of the repeat charge this payment belongs to (used by Rename)
C.subMembers = (t, c) => { const g = findSubs().find(x => (x.cur === 'INR') === (c === 'IN') && x.ids.includes(t.id)); return g ? g.ids : []; };

// "Budget" in any payment sheet: link this payment to a budget line — only this payment, always this shop or person, or the whole category.
// The most specific link wins (whichGroup), and every link is a saved change with Undo in History.
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-budlink]'); if (!b) return;
  const dlg = b.closest('dialog'), id = dlg && dlg.dataset.tid, c = dlg && dlg.dataset.c;
  const t0 = id && (c === 'IN' ? C.dtx : C.tx).find(x => x.id === id); if (!t0) return;
  const cc = c === 'IN' ? 'IN' : 'AE', B = BS()[cc];
  dlg.close('cancel');
  if (!B || !B.groups.length) { bC = cc; C.setRegion(cc, true); C.show('d-budget'); return; }
  const t = { id: t0.id, cat: t0.cat, label: t0.label, label0: t0.label0, shop: t0.shop, desc: t0.desc }, who = nm(t0) || 'this shop', now = whichGroup(t, B.groups);
  const v = await C.sheet({ title: who, fields: [
    { id: 'g', label: 'Budget line', value: now ? String(B.groups.indexOf(now)) : '', options: [['', 'Not linked']].concat(B.groups.map((g, i) => [String(i), g.name])) },
    { id: 's', label: 'Link', value: 'always', options: [['one', 'Only this payment'], ['always', `Always ${who}`], ['cat', `Every ${(C.CATM[t.cat] || [t.cat])[0]} payment`]] }], ok: 'Save' });
  if (!v) return;
  const name = (t0.label || t0.desc || '').trim();
  for (const g of B.groups) { g.ids = (g.ids || []).filter(x => x !== t.id); if (v.s !== 'cat') g.names = (g.names || []).filter(n => String(n).toLowerCase() !== name.toLowerCase()); if (v.s === 'cat') g.cats = (g.cats || []).filter(k => k !== t.cat); }
  if (v.g !== '') { const g = B.groups[+v.g]; if (v.s === 'one') (g.ids ||= []).push(t.id); else if (v.s === 'cat') (g.cats ||= []).push(t.cat); else if (name) (g.names ||= []).push(name); }
  C.persist([], true); C.renderAll();
});
