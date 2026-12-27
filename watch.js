// Watch: Pocket keeps an eye on your money for you. One place for salary, low balance ahead, the rate you get
// when sending home, missing statements, the year in review, and money lent to or borrowed from people.
// Everything reads the same list Activity shows, so it works for any bank, card and country.
const C = window.__core, $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const pd = s => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const items = () => (C.actItems ? C.actItems() : []);
const ctry = x => String(x.k || '').startsWith('w:') ? x.k.slice(2) : x.cur === 'INR' ? 'IN' : 'AE';
const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const money = (v, cur) => C.ui.money(v, cur, { dec: 0 });

/* ---------- 1. Salary: learns the usual day; tells you when it's late ---------- */
C.salaries = () => salaries(); // the budget's salary plan reads the same salary days
function salaries() {
  const by = {}; for (const x of items()) if (x.cat === 'salary' && x.a > 0) (by[ctry(x)] ||= []).push(x);
  const out = [];
  for (const [c, L] of Object.entries(by)) {
    if (L.length < 2) continue; L.sort((a, b) => a.d.localeCompare(b.d));
    // a salary on the 29th–31st is the next month's pay, paid early
    const off = x => { const d = pd(x.d), dim = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); return d.getDate() >= 25 ? d.getDate() - dim : d.getDate(); };
    const last = L[L.length - 1], ld = pd(last.d), lm = ld.getDate() >= 25 ? ld.getMonth() + 1 : ld.getMonth();
    const day = med(L.slice(-4).map(off)), next = new Date(ld.getFullYear(), lm + 1, Math.max(1, day) + (day < 1 ? day - 1 : 0));
    out.push({ c, cur: last.cur, amt: med(L.slice(-3).map(x => x.a)), next: iso(next), late: Date.now() > +next + 3 * 864e5 });
  }
  return out;
}

/* ---------- 2. Low balance ahead: what's left after what's due before your next salary ---------- */
function lowAhead() {
  const S = salaries(), t0 = iso(new Date()), out = [];
  const due = C.toPay ? C.toPay() : [];
  for (const b of (C.bankNow ? C.bankNow() : [])) {
    const s = S.find(x => x.c === b.country && x.cur === b.cur);
    const until = s && !s.late ? s.next : iso(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1));
    const bills = due.filter(x => !x.income && (x.cur || 'AED') === b.cur && x.date >= t0 && x.date <= until).reduce((a, x) => a + (+x.amt || 0), 0);
    // what this account pays every month (rent, bills) and hasn't paid yet this month
    const mine = items().filter(x => x.acct === b.acct && x.a < 0 && !/^(ccpay|cc|bnpl|loan|emi|remit)$/.test(x.cat));
    const rep = {}; for (const x of mine) if (x.d >= iso(new Date(Date.now() - 183 * 864e5))) { const e = (rep[x.t] ||= { m: new Set(), v: [], d: [] }); e.m.add(x.d.slice(0, 7)); e.v.push(-x.a); e.d.push(+x.d.slice(8, 10)); }
    const thisM = t0.slice(0, 7), dayNow = +t0.slice(8, 10), dayEnd = until.slice(0, 7) === thisM ? +until.slice(8, 10) : 31;
    let regular = 0; for (const [t, e] of Object.entries(rep)) if (e.m.size >= 3 && !e.m.has(thisM) && med(e.d) >= dayNow && med(e.d) <= dayEnd) regular += med(e.v);
    const left = b.v - bills - regular, floor = s ? s.amt * 0.1 : 0;
    if (b.v > 0 && left < floor) out.push({ ...b, left, until });
  }
  return out;
}
C.lowMsg = acct => { const x = lowAhead().find(y => y.acct === acct); return x ? `May run low: about ${money(x.left, x.cur)} left by ${C.nice(x.until)}` : ''; };

/* ---------- 3. The rate you got each time you sent money home ---------- */
function sendRates() {
  const L = []; for (const x of items()) if (x.cat === 'remit' && x.a < 0) { const m = String(x.note || '').match(/(\w{3})\s*[\d,.]+\s*at about\s*([\d.]+)\s*per\s*(\w{3})/i) || String(x.note || '').match(/()at about\s*([\d.]+)\s*per\s*(\w{3})/i); if (m) L.push({ id: x.id, d: x.d, r: +m[2], from: (m[3] || 'AED').toUpperCase(), to: (m[1] || 'INR').toUpperCase() }); }
  return L;
}
C.sendRates = () => { const L = sendRates(); if (!L.length) return null; const avg = L.reduce((a, x) => a + x.r, 0) / L.length; return { avg, best: Math.max(...L.map(x => x.r)), by: Object.fromEntries(L.map(x => [x.id, x.r])), from: L[0].from, to: L[0].to }; };

/* ---------- 6. Missing statements: a month with nothing in it, between an account's first and last ---------- */
const missing = () => (C.missingMonths ? C.missingMonths() : []); // the Statements page's own rule (world.js)
// notifications only nag about the last year or so; Statement health lists every gap
const missingRecent = () => { const since = iso(new Date(Date.now() - 400 * 864e5)).slice(0, 7); return missing().map(m => ({ ...m, g: m.g.filter(x => x >= since) })).filter(m => m.g.length); };

/* ---------- 8. Lent and borrowed ---------- */
const loans = () => (C.settings.loans ||= []);
const owed = l => Math.max(0, l.amt - (l.back || []).reduce((a, p) => a + p.amt, 0));
const first = s => String(s || '').trim().split(/\s+/)[0].toLowerCase();
// money coming in from someone you lent to (or going out to someone you borrowed from) asks once
function paybacks() {
  const out = []; const all = items();
  for (const l of loans()) {
    if (!owed(l)) continue; const nm = first(l.who); if (nm.length < 3) continue;
    const ini = (String(l.who).trim().split(/\s+/)[1] || '')[0]; // first name and the next initial, so two people called Mohamed aren't mixed
    const want = l.dir === 'lent' ? 1 : -1, seen = new Set([...(l.back || []).map(p => p.id), ...(l.skip || []), l.tx]);
    for (const x of all) if (Math.sign(x.a) === want && x.d >= l.date && x.cur === l.cur && !seen.has(x.id) && String(x.t).toLowerCase().split(/[^a-z]+/).includes(nm) && (!ini || new RegExp('\\b' + nm + '\\s+' + ini.toLowerCase(), 'i').test(String(x.t) + ' ' + (x.shop || '')))) out.push({ l, x });
  }
  return out;
}
let lastItem = null;
C.lastItem = () => lastItem; // the row whose sheet is open (Link, Family split)
document.addEventListener('click', e => { const r = e.target.closest('[data-txid],[data-dtx],[data-tbedit]'); if (r) { const id = r.dataset.txid || r.dataset.dtx || r.dataset.tbedit; lastItem = items().find(x => x.id === id) || null; } }, true);
async function markLoan(x) {
  const v = await C.sheet({ title: 'Lent or borrowed', fields: [
    { id: 'dir', label: 'This money was', options: x && x.a > 0 ? [['borrowed', 'Borrowed from someone'], ['lent', 'Lent to someone']] : [['lent', 'Lent to someone'], ['borrowed', 'Borrowed from someone']] },
    { id: 'who', label: 'Person', value: x ? String(x.t).replace(/^(To|From)\s+/i, '') : '' },
    ...(x ? [] : [{ id: 'amt', label: 'Amount', type: 'number', value: '' }, { id: 'cur', label: 'Money', options: [...new Set(['AED', 'INR', ...items().map(y => y.cur)])].map(c => [c, c]) }, { id: 'via', label: 'Given in', options: [['cash', C.placeName('', 'cash')], ['other', 'Another way (not in Pocket)']] }]),
    { id: 'due', label: 'Pay back by (optional)', type: 'date', value: '' }], ok: 'Save' });
  if (!v || !v.who.trim()) return;
  const amt = x ? Math.abs(x.a) : parseFloat(String(v.amt).replace(/[^\d.]/g, '')); if (!(amt > 0)) return;
  const due = /^\d{4}-\d{2}-\d{2}$/.test(v.due) ? v.due : (() => { const d = new Date(v.due); return v.due && !isNaN(d) ? iso(d) : ''; })();
  loans().push({ id: 'ln' + Date.now().toString(36), dir: v.dir, who: v.who.trim(), amt, cur: x ? x.cur : v.cur, date: x ? x.d : iso(new Date()), due, tx: x ? x.id : '', back: [], viaCash: !x && v.via === 'cash' });
  C.persist([], true); C.renderAll();
  C.undoToast(v.dir === 'lent' ? 'Marked as lent' : 'Marked as borrowed', `${v.who.trim()} · ${money(amt, x ? x.cur : v.cur)}`, () => { loans().pop(); C.persist([], true); C.renderAll(); });
}
C.markLoan = markLoan;
document.addEventListener('click', e => {
  if (e.target.closest('[data-loanmark]')) { const d = e.target.closest('dialog'); if (d) d.close(); markLoan(lastItem); return; }
  if (e.target.closest('[data-loanadd]')) { markLoan(null); return; }
  const o = e.target.closest('[data-loan]'); if (o) { openLoan(o.dataset.loan); return; }
  const a = e.target.closest('[data-nfact]'); if (a) { const [k, lid, xid] = a.dataset.nfact.split('|'); if (k === 'pb') payback(lid, xid); if (k === 'yr') C.openInsight && C.openInsight('accounts', { per: 'y' }); if (k === 'sort') sortThese(); }
});
async function payback(lid, xid) {
  const l = loans().find(y => y.id === lid), x = items().find(y => y.id === xid); if (!l || !x) return;
  const ok = await C.sheet({ title: `${l.who} ${l.dir === 'lent' ? 'paying back' : 'paid back'}?`, lines: [['Amount', C.ui.money(Math.abs(x.a), x.cur)], ['Still owed before this', C.ui.money(owed(l), l.cur)]], ok: 'Yes', cancel: 'No' });
  if (ok) (l.back ||= []).push({ id: x.id, amt: Math.min(Math.abs(x.a), owed(l)), date: x.d }); else (l.skip ||= []).push(x.id);
  C.persist([], true); C.renderAll();
}
async function openLoan(id) {
  const l = loans().find(y => y.id === id); if (!l) return;
  const v = await C.sheet({ title: l.who, lines: [[l.dir === 'lent' ? 'Lent' : 'Borrowed', C.ui.money(l.amt, l.cur)], ...(l.back || []).map(p => [`Paid back ${C.nice(p.date)}`, C.ui.money(p.amt, l.cur)]), [owed(l) ? 'Still owed' : 'Settled', owed(l) ? C.ui.money(owed(l), l.cur) : '✓']],
    fields: owed(l) ? [{ id: 'cash', label: l.dir === 'lent' ? 'Paid back to you in cash (amount)' : 'You paid back in cash (amount)', type: 'number', value: '' }] : [], ok: owed(l) ? 'Save' : 'Close', cancel: owed(l) ? 'Close' : null });
  const n = v && parseFloat(String(v.cash || '').replace(/[^\d.]/g, ''));
  if (n > 0) { (l.back ||= []).push({ id: 'cash' + Date.now(), cash: true, amt: Math.min(n, owed(l)), date: iso(new Date()) }); C.persist([], true); C.renderAll(); }
}
// Insight › Friends: everyone who still owes you, or whom you owe, and the settled ones under
C.friendsHtml = cur => {
  const L = loans().filter(l => !cur || l.cur === cur);
  const row = l => `<button class="ins-li ins-friend" data-loan="${esc(l.id)}"><span><b>${esc(C.personName(l.who))}</b><span>${owed(l) ? (l.dir === 'lent' ? 'Owes you' : 'You owe') + (l.due ? ' · by ' + C.nice(l.due) : '') + ` · ${money(owed(l), l.cur)} of ${money(l.amt, l.cur)}` : 'Settled'}</span></span><b class="${owed(l) && l.dir === 'lent' ? 'pos' : ''}">${owed(l) ? money(owed(l), l.cur) : '✓'}</b></button>`;
  const open = L.filter(owed), done = L.filter(l => !owed(l));
  return `<h3 class="gh">Friends</h3><div class="hcard ins-list">${open.map(row).join('') || '<p class="sub" style="margin:4px 0">No money lent or borrowed</p>'}${done.length ? `<details><summary class="sub">Settled (${done.length})</summary>${done.map(row).join('')}</details>` : ''}<button type="button" class="ghost small" data-loanadd style="margin-top:8px">Add lent or borrowed</button></div>`;
};
// spending that was really a loan isn't spending
C.loanTx = () => new Set(loans().map(l => l.tx).concat(loans().flatMap(l => (l.back || []).map(p => p.id))));

/* ---------- Coming up: expected salary and pay-back dates ---------- */
const watchDue = days => {
  const t0 = iso(new Date()), end = iso(new Date(Date.now() + days * 864e5)), out = [];
  for (const s of salaries()) if (!s.late && s.next >= t0 && s.next <= end) out.push({ date: s.next, what: 'Salary', amt: s.amt, cur: s.cur, income: true });
  for (const l of loans()) if (owed(l) && l.due && l.due <= end) out.push({ date: l.due, what: l.dir === 'lent' ? `${C.personName(l.who)} repays` : `Repay ${C.personName(l.who)}`, amt: owed(l), cur: l.cur, income: l.dir === 'lent', late: l.due < t0 });
  return out;
};

/* ---------- Notifications: one list ---------- */
C.watchAlerts = () => {
  const out = [];
  try {
    for (const s of salaries()) if (s.late) out.push({ k: 'sal:' + s.c + s.next, t: 'Salary not in yet', s: `Usually by ${C.nice(s.next)} · ${money(s.amt, s.cur)}`, go: 'activity' });
    for (const b of lowAhead()) out.push({ k: 'low:' + b.acct, t: `${b.name} may run low`, s: `About ${money(b.left, b.cur)} left by ${C.nice(b.until)}, after what’s due`, go: 'accounts' });
    for (const p of paybacks()) out.push({ k: 'pb:' + p.x.id, t: `${C.personName(p.l.who)} ${p.l.dir === 'lent' ? 'paying back' : 'paid back'}?`, s: `${C.ui.money(Math.abs(p.x.a), p.x.cur)} on ${C.nice(p.x.d)}`, act: `pb|${p.l.id}|${p.x.id}` });
    for (const m of missingRecent()) out.push({ k: 'miss:' + m.acct + m.g.join(), t: `${m.w}: statement missing`, s: m.g.slice(0, 3).map(C.monLabel).join(', ') + (m.g.length > 3 ? ` +${m.g.length - 3}` : ''), go: 'statements' });
    const lc = cashToLink(); if (lc.length) out.push({ k: 'lc:' + lc.length, t: 'Link cash', s: `${lc.length} ATM withdrawal${lc.length === 1 ? '' : 's'} or deposit${lc.length === 1 ? '' : 's'}`, act: 'linkcash' });
    const tw = twins(); if (tw.length) out.push({ k: 'tw:' + tw.map(g => g.key).join(), t: 'Possible duplicates', s: tw.slice(0, 2).map(g => `${g.rows[0].t} ${C.ui.money(Math.abs(g.rows[0].a), g.rows[0].cur)} ×${g.rows.length}`).join(', ') + (tw.length > 2 ? ` +${tw.length - 2}` : ''), act: 'twins' });
    const un = unsorted(); if (un.length) out.push({ k: 'sort:' + un.length, t: 'Sort these', s: un.slice(0, 3).join(', ') + (un.length > 3 ? ` +${un.length - 3}` : ''), act: 'sort' });
    const n = new Date(); if (n.getMonth() === 11 && n.getDate() >= 20 || n.getMonth() === 0 && n.getDate() <= 10) out.push({ k: 'yr' + n.getFullYear(), t: `Your ${n.getMonth() === 11 ? n.getFullYear() : n.getFullYear() - 1} in review`, s: 'What came in, went out and what you kept', act: 'yr' });
  } catch (e) { console.warn('watch', e); }
  return out;
};

/* ---------- Last updated, and does the balance add up: one line for any account ---------- */
const ago = at => { const m = Math.round((Date.now() - at) / 6e4); return m < 60 ? `${Math.max(1, m)}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : C.nice(iso(new Date(at))); };
function rowsOf(acct) {
  if (acct === 'enbd-acct') return C.tx.filter(t => !t.onCard && t.paid !== 'card' && t.paid !== 'cash');
  if (acct === 'enbd-card') return C.tx.filter(t => t.onCard || t.paid === 'card');
  if (acct === 'tabby-card') return ((C.settings.tabby || {}).tx || []);
  if (acct.startsWith('in:')) return C.dtx.filter(t => t.acct === acct.slice(3));
  return (C.settings.wtx || []).filter(t => t.item === acct);
}
C.lastUpd = acct => {
  const R = rowsOf(acct); if (!R.length) return '';
  const live = R.filter(t => t.at).sort((a, b) => b.at - a.at)[0], st = R.filter(t => !t.at && t.date).sort((a, b) => b.date.localeCompare(a.date))[0];
  if (live && (!st || iso(new Date(live.at)) >= st.date)) return `${live.sms || live.kind === 'sms' ? 'SMS' : 'Added'} · ${ago(live.at)}`;
  return st ? `Statement · ${C.nice(st.date)}` : '';
};
// the day an account's figures were last brought up to date: the newest SMS, typed row or statement row (build 204: the one "Updated" chip)
C.lastUpdDate = acct => rowsOf(acct).reduce((d, t) => { const x = t.at ? iso(new Date(t.at)) : t.date || ''; return x > d && x <= iso(new Date()) ? x : d; }, '');
C.balCheck = acct => {
  const I = (C.balanceIssues || []).filter(b => acct.startsWith('in:') ? b.india && b.where === acct.slice(3) : !b.india && acct === 'enbd-acct' && !/card/i.test(b.where));
  if (!rowsOf(acct).some(t => t.balance != null || t.bal != null)) return '';
  if (!I.length) return '<span class="bchk ok">Matches the bank ✓</span>';
  // an old break is history, not news: the page shows only one in the last 90 days of this account; the rest stay on Statements
  const last = rowsOf(acct).reduce((m, t) => t.date > m ? t.date : m, ''), since = iso(new Date(pd(last) - 90 * 864e5));
  if (!I.some(b => b.row.date >= since)) return '';
  // the latest break: by how much the balance jumps against the row before it, and when
  const b = I.sort((x, y) => y.row.date.localeCompare(x.row.date))[0], bal = t => t.balance ?? t.bal;
  const prev = rowsOf(acct).filter(t => t !== b.row && bal(t) != null && t.date < b.row.date).sort((x, y) => y.date.localeCompare(x.date))[0];
  const gap = prev && b.before != null ? Math.round((b.before - bal(prev)) * 100) / 100 : null, cur = acct.startsWith('in:') ? 'INR' : 'AED';
  return `<button type="button" class="bchk bad" data-go="statements">${gap ? 'Off by ' + C.ui.money(Math.abs(gap), cur) : 'Balance off'} · ${C.nice(b.row.date)}</button>`;
};

/* ---------- Statement health: everything that stops the totals being right, one tap each ---------- */
function health() {
  const out = [], A = C.autoLinks ? C.autoLinks() : new Map();
  const miss = missing(); if (miss.length) out.push({ k: 'miss', t: 'months missing', s: miss.slice(0, 3).map(m => `${m.w}: ${m.g.slice(0, 3).map(C.monLabel).join(', ')}${m.g.length > 3 ? ` +${m.g.length - 3}` : ''}`).join(' · '), n: miss.reduce((a, m) => a + m.g.length, 0) });
  const br = (C.balanceIssues || []); if (br.length) out.push({ k: 'bal', t: 'balance breaks', s: `Latest ${C.nice(br.map(b => b.row.date).sort().pop())} · a row missing or doubled`, n: br.length });
  const nf = (C.settings.folded || []).length; if (nf) out.push({ k: 'fold', t: 'kept aside', s: 'Copies and removed payments · put any back', n: nf, ok: true });
  const un = unsorted(); if (un.length) out.push({ k: 'sort', t: 'names to sort', s: un.slice(0, 3).join(', ') + (un.length > 3 ? ` +${un.length - 3}` : ''), n: un.length });
  const since = iso(new Date(Date.now() - 400 * 864e5)), lone = {};
  for (const x of items()) if (x.cat === 'bnpl' && x.a < 0 && x.d >= since && !A.get(x.id)) { const p = (String(x.t + ' ' + (x.desc || '')).match(C.PAYLATER) || [, 'Pay later'])[1]; lone[p] = (lone[p] || 0) + 1; }
  const lp = Object.entries(lone); if (lp.length) out.push({ k: 'plan', t: 'pay-later, no plan', s: lp.map(([p, n]) => `${p[0] + p.slice(1).toLowerCase()} ${n}`).join(' · ') + ' · add the plans', n: lp.reduce((a, [, n]) => a + n, 0) });
  return out;
}
C.health = health;
C.renderHealth = () => {
  const sec = $('v-statements'); if (!sec) return;
  let box = $('stHealth'); if (!box) { box = document.createElement('div'); box.id = 'stHealth'; sec.insertBefore(box, $('stWorld')); }
  const H = health(), bad = H.filter(h => !h.ok);
  const IC = { miss: 'doc', bal: 'info', fold: 'copy', sort: 'list', plan: 'bag' };
  box.innerHTML = `<h3 class="gh">Statement health</h3><div class="hcard st-health">${!bad.length ? '<p class="sh-ok">Everything adds up ✓</p>' : ''}${H.map(h => C.ui.row(`type="button" data-health="${h.k}"`, `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${IC[h.k]}"/></svg>`, `${h.n} ${h.t}`, esc(h.s), '')).join('')}</div>`; // counts sit in the title: they aren't money, so hidden amounts never hide them
};
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-health]'); if (!b) return; const k = b.dataset.health;
  if (k === 'miss') { const r = document.querySelector('#stWorld [data-gap]'); if (r) r.closest('.st-src').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  else if (k === 'fold') { const f = $('foldedBox'); if (f) f.scrollIntoView({ behavior: 'smooth' }); }
  else if (k === 'sort') sortThese();
  else if (k === 'plan') C.show('emis');
  else if (k === 'bal') {
    const L = (C.balanceIssues || []).slice().sort((a, b) => b.row.date.localeCompare(a.row.date)).slice(0, 8);
    const acct = b_ => b_.india ? 'in:' + b_.where : 'enbd-acct'; // UAE running balances are checked on the bank account only
    const v = await C.sheet({ title: 'Balance doesn’t add up', text: 'Open the month to see the row before and after', fields: [{ id: 'i', label: 'Where', options: L.map((x, i) => [String(i), `${C.nice(x.row.date)} · ${x.row.label || x.row.desc || ''}`.slice(0, 60)]) }], ok: 'Open' });
    if (v) { const x = L[+v.i]; C.openActivity('all', acct(x), { month: x.row.date.slice(0, 7) }); }
  }
});

/* ---------- Sort these: only the names Pocket couldn't place, one tap each ---------- */
function unsorted() {
  const since = iso(new Date(Date.now() - 2 * 366 * 864e5)), m = new Map();
  for (const t of [...C.tx, ...C.dtx]) if (t.date >= since && t.amount < 0 && (!t.cat || t.cat === 'other') && t.label) m.set(t.label, (m.get(t.label) || 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]).map(([k]) => k);
}
async function sortThese() {
  const names = unsorted().slice(0, 12); if (!names.length) return;
  const opts = [['', 'Leave as Other'], ...Object.entries(C.CATM || {}).filter(([k, v]) => v[1] !== 'in' && !['cc', 'emi', 'other'].includes(k)).map(([k, v]) => [k, v[0]])];
  const v = await C.sheet({ title: 'Sort these', text: 'Each name keeps its category from now on', fields: names.map((n, i) => ({ id: 's' + i, label: n, options: opts })), ok: 'Save' });
  if (!v) return;
  const mu = new Set(), mi = new Set();
  names.forEach((name, i) => { const cat = v['s' + i]; if (!cat) return;
    for (const t of C.tx) if (t.label === name) { t.cat = cat; if (t.key) C.settings.rules[t.key] = cat; mu.add(t.date.slice(0, 7)); }
    for (const t of C.dtx) if (t.label === name) { t.cat = cat; if (t.key) C.settings.rules[t.key] = cat; mi.add(t.date.slice(0, 7)); } });
  if (mu.size || mi.size) { C.persist([...mu], true); if (mi.size && C.dpersist) C.dpersist([...mi], true); C.renderAll(); }
}
C.sortThese = sortThese;

/* ---------- Link: one tool for every move between your own money, and for loans ----------
   A linked row counts once: never as income or spending. Cash in hand follows what you link to it. */
const links = () => (C.settings.links ||= {});
const ctryOf = x => x.k && String(x.k).startsWith('w:') ? x.k.slice(2) : x.cur === 'INR' ? 'IN' : 'AE';
/* Automatic links, found from your rows every time (nothing stored), so a new statement links itself:
   - plan: a pay-later or card EMI instalment → its plan ("Tamara · Shop · 3 of 6")
   - bill: a card bill paid from the bank → the payment the card received
   - home: money sent home → the rupees that arrived (same money, 10–40× the AED, within 6 days)
   Undo one with Link › Unlink: that saves "not linked" for the row, and the automatic link stops. */
let autoVer = -1, auto = new Map();
const near = (a, b) => Math.abs(a - b) <= Math.max(0.05, Math.abs(b) * 0.01);
function autoLinks() {
  if (autoVer === C.dataVer) return auto; // every link edit re-renders, which moves dataVer on
  autoVer = C.dataVer; auto = new Map();
  const L = items(), used = new Set(), put = (x, l) => { used.add(x.id); auto.set(x.id, l); };
  const blocked = x => !x.id || !!links()[x.id]; // a row you linked or unlinked yourself is never found again
  // plans: each due date takes the closest unused instalment of that amount from that lender
  for (const p of C.settings.plans || []) {
    const each = (+p.amt || 0) + (+p.fee || 0); if (!each || !p.first) continue;
    const Ln = C.planLender ? C.planLender(p) : { name: p.prov || '' }, onCard = !!p.viaCard || /^card:/.test(Ln.id || '');
    // a card EMI is found by its plan name on the card; a pay-later plan by the lender's name. Too short a name finds nothing.
    const key = onCard ? String(p.name || '').trim() : String(p.prov || '').replace(/\(.*$/, '').trim(); if (key.length < 3) continue;
    const re = new RegExp('\\b' + key.slice(0, 24).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
    const mine = L.filter(x => x.a < 0 && !used.has(x.id) && !blocked(x) && near(-x.a, each) && (!Ln.cur || !x.cur || x.cur === Ln.cur)
      && (onCard ? /^(loan|emi)$/.test(x.cat) : x.cat === 'bnpl') && re.test(x.t + ' ' + (x.desc || '')));
    (C.planDates ? C.planDates(p) : []).forEach((due, i) => {
      const m = String(due), best = mine.filter(x => !used.has(x.id) && (pd(x.d) - pd(m)) / 864e5 >= -6 && (pd(x.d) - pd(m)) / 864e5 <= 14)
        .sort((a, b) => Math.abs(pd(a.d) - pd(m)) - Math.abs(pd(b.d) - pd(m)))[0];
      if (best) put(best, { to: 'plan', ref: p.id, auto: true, name: `${p.name} · ${i + 1} of ${p.n}` }); // short: the lender is the row's account already
    });
  }
  // card bills: the bank's payment and the card's "payment received" are one payment — paired by the one shared rule (same.js cardPays)
  const legs = L.filter(x => /^(ccpay|cc)$/.test(x.cat) && x.a && !used.has(x.id) && !blocked(x)).map(x => ({ side: x.a > 0 ? 'card' : 'acct', amount: Math.abs(x.a), date: x.d, desc: x.desc, hand: false, x }));
  for (const p of window.__same.cardPays(legs)) {
    const y = p.card && p.card.bank.x, x = p.acct && p.acct.bank.x;
    if (x && y && x.acct !== y.acct) { put(x, { to: 'bill', ref: y.id, acct: y.acct, auto: true, name: `Card bill · ${y.w}` }); put(y, { to: 'bill', ref: x.id, acct: x.acct, auto: true, name: `Paid from ${x.w}` }); }
  }
  // money sent home and the money that arrived
  const arrive = L.filter(x => x.cat === 'fromuae' && x.a > 0);
  for (const x of L) {
    if (x.cat !== 'remit' || x.a >= 0 || used.has(x.id) || blocked(x)) continue;
    const d0 = pd(x.d), y = arrive.find(y => !used.has(y.id) && !blocked(y) && (pd(y.d) - d0) / 864e5 >= -1 && (pd(y.d) - d0) / 864e5 <= 6 && y.a / -x.a > 10 && y.a / -x.a < 40);
    if (y) { put(x, { to: 'home', ref: y.id, acct: y.acct, auto: true, name: `Arrived · ${y.w}` }); put(y, { to: 'home', ref: x.id, acct: x.acct, auto: true, name: `Sent from ${x.w}` }); }
  }
  return auto;
}
// the link a row has: yours first; a found one unless you unlinked it
C.linkNone = id => !!id && (links()[id] || {}).to === 'none';
C.linkOf = id => { if (!id) return null; const m = links()[id]; return m ? (m.to === 'none' ? null : m) : autoLinks().get(id) || null; };
C.autoLinks = () => autoLinks();
C.linkedIds = () => new Set(Object.entries(links()).filter(([, l]) => l.to !== 'none').map(([id]) => id));
const loanLabel = id => { if (!id) return ''; for (const l of loans()) { if (l.tx === id) return `${l.dir === 'lent' ? 'Lent to' : 'Borrowed from'} ${C.personName(l.who)}`; if ((l.back || []).some(p => p.id === id)) return `Pay-back · ${C.personName(l.who)}`; } return ''; };
C.linkLabel = id => { const ln = loanLabel(id); if (ln) return ln; const l = C.linkOf(id); return !l ? '' : l.to === 'cash' ? 'Linked · ' + C.placeName('', 'cash') : l.to === 'acct' ? 'Linked · ' + (l.name || 'your account') : l.auto ? l.name : ''; };
// cash in hand: a deposit takes cash out, a withdrawal brings it in; loans paid or lent in cash too
C.cashLinked = (c, sinceAt) => {
  const since = iso(new Date(sinceAt || 0)); let v = 0;
  for (const [id, l] of Object.entries(links())) if (l.to === 'cash' && l.c === c && l.d >= since) v -= l.amt;
  for (const ln of loans()) { const cc = ln.cur === 'INR' ? 'IN' : ln.cur === 'AED' ? 'AE' : ln.c; if (cc !== c) continue;
    if (ln.viaCash && ln.date >= since) v += ln.dir === 'lent' ? -ln.amt : ln.amt;
    for (const p of ln.back || []) if (p.cash && p.date >= since) v += ln.dir === 'lent' ? p.amt : -p.amt; }
  return Math.round(v * 100) / 100;
};
async function linkRow(x) {
  if (!x) return;
  const cur = C.linkOf(x.id), c = ctryOf(x);
  // the same amount the other way, within 5 days, in another of your accounts
  const twins = items().filter(y => y.acct !== x.acct && Math.abs(y.a + x.a) < 0.01 && Math.abs(pd(y.d) - pd(x.d)) <= 5 * 864e5).slice(0, 5);
  // money back on a loan, from the person or anyone paying for them: every open loan the other way, in this money, from before this date
  const repays = loans().filter(l => owed(l) && l.cur === x.cur && l.tx !== x.id && l.date <= x.d && (l.dir === 'lent' ? x.a > 0 : x.a < 0));
  const paidOn = loans().find(l => (l.back || []).some(p => p.id === x.id));
  const opts = [...(paidOn ? [['unpay', `Not a pay-back to ${C.personName(paidOn.who)}`]] : repays.map(l => ['loan:' + l.id, `${l.dir === 'lent' ? 'Paid back by' : 'Paying back'} ${C.personName(l.who)} · ${C.ui.money(owed(l), l.cur)} owed`])),
    ['cash', C.placeName('', 'cash')], ...twins.map(y => ['acct:' + y.id, `${y.w || 'Account'} · ${C.nice(y.d)}`]), ['person', x.a < 0 ? 'Lent to someone' : 'Borrowed from someone'], ['none', 'Not a move (real income or spending)'], ...(cur ? [['unlink', 'Unlink']] : C.linkNone(x.id) ? [['relink', 'Let Pocket link it again']] : [])];
  const v = await C.sheet({ title: 'Link', lines: [[x.t, C.ui.money(x.a, x.cur)], [C.nice(x.d), x.w || '']], fields: [{ id: 'to', label: x.a > 0 ? 'Where did this money come from?' : 'Where did this money go?', options: opts }], ok: 'Save' });
  if (!v) return;
  if (v.to === 'person') { markLoan(x); return; }
  if (v.to.startsWith('loan:') || v.to === 'unpay') {
    const l = v.to === 'unpay' ? paidOn : loans().find(y => y.id === v.to.slice(5)); if (!l) return;
    const before = JSON.stringify(l);
    if (v.to === 'unpay') l.back = (l.back || []).filter(p => p.id !== x.id);
    else { (l.back ||= []).push({ id: x.id, amt: Math.min(Math.abs(x.a), owed(l)), date: x.d }); if (l.skip) l.skip = l.skip.filter(id => id !== x.id); }
    C.persist([], true); C.renderAll();
    C.undoToast(v.to === 'unpay' ? 'Removed from the loan' : owed(l) ? 'Pay-back saved' : 'Loan settled', `${C.personName(l.who)} · ${owed(l) ? C.ui.money(owed(l), l.cur) + ' still owed' : 'nothing owed'}`, () => { Object.assign(l, JSON.parse(before)); if (!JSON.parse(before).skip) delete l.skip; C.persist([], true); C.renderAll(); });
    return;
  }
  const old = JSON.stringify(links());
  if (v.to === 'unlink') { const o = C.linkOf(x.id); if (o && o.auto) { links()[x.id] = { to: 'none', ref: o.ref }; if (o.ref && o.to !== 'plan') links()[o.ref] = { to: 'none', ref: x.id }; } else { delete links()[x.id]; if (o && o.ref) delete links()[o.ref]; } } // a found link stays undone
  else if (v.to === 'relink') { const o = links()[x.id]; delete links()[x.id]; if (o && o.ref && C.linkNone(o.ref)) delete links()[o.ref]; } // let Pocket find it again
  else if (v.to.startsWith('acct:')) { const y = items().find(z => z.id === v.to.slice(5)); links()[x.id] = { to: 'acct', ref: y.id, name: y.w, amt: Math.abs(x.a), d: x.d, c }; links()[y.id] = { to: 'acct', ref: x.id, name: x.w, amt: Math.abs(y.a), d: y.d, c: ctryOf(y) }; }
  else links()[x.id] = { to: v.to, amt: x.a, d: x.d, c, cur: x.cur };
  C.persist([], true); C.renderAll();
  C.undoToast(v.to === 'unlink' ? 'Unlinked' : 'Linked', '', () => { C.settings.links = JSON.parse(old); C.persist([], true); C.renderAll(); });
}
C.linkRow = linkRow;
document.addEventListener('click', e => { if (e.target.closest('[data-link]')) { const d = e.target.closest('dialog'); if (d) d.close(); linkRow(lastItem); } });
// cash deposits and ATM withdrawals waiting for you to say where the cash came from or went
function cashToLink() { return items().filter(x => x.cat === 'cash' && !links()[x.id] && x.d >= iso(new Date(Date.now() - 400 * 864e5))); }
async function linkCash() {
  const L = cashToLink().slice(0, 10); if (!L.length) return;
  const v = await C.sheet({ title: 'Link cash', text: 'Where did each one come from or go?', fields: L.map((x, i) => ({ id: 'c' + i, label: `${x.t} · ${C.nice(x.d)} · ${C.ui.money(x.a, x.cur)}`, options: [['', 'Later'], ['cash', C.placeName('', 'cash')], ['none', 'Not a move']] })), ok: 'Save' });
  if (!v) return; let n = 0;
  L.forEach((x, i) => { const to = v['c' + i]; if (to) { links()[x.id] = { to, amt: x.a, d: x.d, c: ctryOf(x), cur: x.cur }; n++; } });
  if (n) { C.persist([], true); C.renderAll(); }
}
document.addEventListener('click', e => { const a = e.target.closest('[data-nfact]'); if (a && a.dataset.nfact === 'linkcash') linkCash(); });
/* ---------- Possible duplicates: the same shop, amount and day on one account, when a typed or SMS row is among them
   (two statement rows are two real payments). Shown with the reason; you open a row to remove it, or say they differ. */
const twinKey = x => [x.acct, x.d, Math.round(Math.abs(x.a) * 100), String(x.t || '').toLowerCase()].join('|');
function twins() {
  const ok = C.settings.twinOk || {}, by = new Map();
  for (const x of C.actItems()) { if (!x.id || x.pair) continue; const k = twinKey(x); if (ok[k]) continue; (by.get(k) || by.set(k, []).get(k)).push(x); }
  const typed = x => { const t = C.tx.find(r => r.id === x.id) || C.dtx.find(r => r.id === x.id) || {}; return t.src === 'Manual' || t.sms || t.manual; };
  return [...by].filter(([, L]) => L.length > 1 && L.some(typed)).map(([key, rows]) => ({ key, rows, typed }));
}
async function twinSheet() {
  const L = twins(); if (!L.length) return;
  const g = L[0], how = x => g.typed(x) ? ((C.tx.find(r => r.id === x.id) || {}).sms ? 'from an SMS' : 'typed in') : 'from a statement';
  const v = await C.sheet({ title: 'Same payment twice?', text: `${g.rows[0].t} · ${C.ui.money(Math.abs(g.rows[0].a), g.rows[0].cur)} · ${C.nice(g.rows[0].d)} · ${g.rows[0].w}. Same shop, amount and day.`,
    lines: g.rows.map((x, i) => [`${i + 1}. ${how(x)}`, C.ui.money(Math.abs(x.a), x.cur)]), ok: 'They are different', cancel: 'Open to remove one',
    html: '' });
  if (v) { (C.settings.twinOk ||= {})[g.key] = 1; C.persist([], true); C.renderAll(); return; }
  const r = g.rows.find(g.typed); if (r) { C.show('activity'); setTimeout(() => { const el = document.querySelector(`[data-txid="${r.id}"],[data-dtx="${r.id}"]`); if (el) el.click(); }, 300); }
}
document.addEventListener('click', e => { const a = e.target.closest('[data-nfact]'); if (a && a.dataset.nfact === 'twins') twinSheet(); });
C.addReminders('watch', watchDue); // salary and money people owe you, into the one reminder list
