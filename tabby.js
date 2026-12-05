// Tabby Card + Tabby Cash for Pocket. Tabby has no statement export, so purchases are typed in (or come from
// a pasted import), statements are copied from the Tabby app, and repayments are matched to the Emirates NBD
// transactions that paid them. Shares state with the main page through window.__core.
const C = window.__core;
const { $, esc, fmt, fmt0, iso, pd, nice, MNAME, today, persist, describe, CATS, CAT, show } = C;
const MFULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const I_ = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const cents = v => Math.round((+v || 0) * 100);
const hid = () => document.documentElement.classList.contains('hideamt');

/* ---------- data ---------- */
// settings.tabby = { stmts: { 'YYYY-MM': { amt, due, min, fee, partner, nonPartner, fees, asOf, paid } }, tx: [{ id, date, mer, amt, cat, refund, partner }] }
const S = () => { const s = C.settings; if (!s.tabby) s.tabby = { stmts: {}, tx: [] }; s.tabby.stmts ||= {}; s.tabby.tx ||= []; return s.tabby; };
const save = () => { persist([], true); C.renderAll(); };
const mOf = d => d.slice(0, 7);
const nextM = m => { const [y, mo] = m.split('-').map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`; };
const curM = () => mOf(iso(new Date()));
const mName = (m, withYear) => MFULL[+m.slice(5) - 1] + (withYear || m.slice(0, 4) !== curM().slice(0, 4) ? ' ' + m.slice(0, 4) : '');
const signed = t => t.refund ? -t.amt : t.amt; // what an entry adds to the bill
// Was this entry made after a figure was copied from Tabby? Typed-in entries carry the time they were added.
const after = (t, asOf) => { if (!asOf) return false; const at = Date.parse(asOf.length > 10 ? asOf : asOf + 'T00:00:00'); return t.at ? t.at > at : t.date > asOf.slice(0, 10); };

// Merchants seen so far, with Pocket's category. Typing a new one guesses the category from the name.
const KNOWN = { 'KEETA': 'food', 'APPLE.COM/BILL': 'subs', 'AMAZON PRIME': 'subs', 'TALABAT': 'food', 'DELIVEROO': 'food', 'NOON': 'shopping', 'NOON FOOD': 'food', 'NOON MINUTES': 'groceries', 'AMAZON.AE': 'shopping', 'CAREEM': 'transport', 'CARREFOUR': 'groceries', 'NAMSHI': 'shopping', 'SHEIN': 'shopping', 'IKEA': 'shopping', 'SHARAF DG': 'shopping', 'ENOC': 'fuel', 'ADNOC': 'fuel', 'DU': 'bills', 'ETISALAT': 'bills' };
const guessCat = mer => { const k = String(mer || '').trim().toUpperCase(); if (KNOWN[k]) return KNOWN[k]; const past = S().tx.find(t => t.mer.toUpperCase() === k); if (past) return past.cat; const d = describe(k, -1); return d.cat === 'transfer' ? 'other' : d.cat; };
const SPEND = CATS.filter(c => c[2] === 'spend').map(c => c[0]);
const CI = { food: 'fork', groceries: 'bag', shopping: 'bag', subs: 'media', fun: 'media', bills: 'globe', transport: 'car', fuel: 'car', health: 'plus', education: 'doc', rent: 'home' };

// Emirates NBD rows that paid Tabby: matched to the statement they paid by exact amount and date window.
function matchRepayments() {
  const T = S(), used = new Set(), out = {};
  const rows = C.tx.filter(t => t.amount < 0 && /TABBY/i.test(t.desc || ''));
  for (const m of Object.keys(T.stmts).sort()) {
    const r = T.stmts[m]; if (!r.amt) continue;
    const from = pd(nextM(m) + '-01'), to = pd(r.due || nextM(m) + '-07'); to.setDate(to.getDate() + 10);
    const hit = rows.find(t => !used.has(t.id) && pd(t.date) >= from && pd(t.date) <= to && [r.amt, r.min].some(v => v && cents(-t.amount) === cents(v)));
    if (!hit) continue;
    used.add(hit.id); out[m] = { amt: -hit.amount, date: hit.date, via: hit.onCard ? `Emirates NBD card${hit.card ? ' ••' + hit.card : ''}` : 'Emirates NBD account', auto: true };
    if (!hit.note) hit.note = `Tabby Card – ${mName(m, true)} statement`;
    // a repayment, not a purchase: never counted as spending on the ENBD side
    if (hit.cat !== 'bnpl') hit.cat = 'bnpl'; hit.link = 'tabby';
  }
  return out;
}
function statements() {
  const T = S(), cm = curM(), auto = matchRepayments(), months = new Set(Object.keys(T.stmts));
  for (const t of T.tx) months.add(mOf(t.date));
  return [...months].sort().reverse().map(m => {
    const r = T.stmts[m] || {}, list = T.tx.filter(t => mOf(t.date) === m);
    const entered = list.reduce((a, t) => a + signed(t), 0);
    // Open month: the figure from Tabby (as of the day it was typed) plus anything entered after that day.
    const amt = m >= cm ? (r.amt != null ? r.amt + list.filter(t => after(t, r.asOf)).reduce((a, t) => a + signed(t), 0) : entered) : (r.amt ?? entered);
    const paid = r.paid && typeof r.paid === 'object' ? r.paid : r.paid === true ? { amt, date: '', via: '' } : auto[m] || null;
    const paidAmt = paid ? paid.amt : 0, left = Math.max(0, +(amt - paidAmt).toFixed(2));
    const due = r.due || nextM(m) + '-07', d = Math.round((pd(due) - today()) / 864e5);
    const st = m >= cm ? 'upcoming' : left <= 0.005 ? 'paid' : r.min && paidAmt >= r.min - 0.005 ? 'minpaid' : d < 0 ? 'late' : 'due';
    return { m, r, amt, entered, has: list.length > 0, gap: r.amt != null && m < cm && list.length ? +(r.amt - (r.fees || 0) - entered).toFixed(2) : 0, paid, left, due, d, st };
  });
}
// Balance and what's owed, for the home page and this page
function tabbyNow() {
  const W = C.dom.wallet || {}, L = statements(), T = S();
  const owed = L.filter(s => s.st !== 'paid').reduce((a, s) => a + (s.st === 'upcoming' ? s.amt : s.left), 0);
  // Available moves one-for-one with what you owe: a purchase lowers it, a repayment (even on the same day you
  // matched the app) raises it. The figure you matched is the starting point; without one, it's limit minus owed.
  let avail = null;
  if (W.tbAvail != null && W.tbOwedAt != null) avail = W.tbAvail - (owed - W.tbOwedAt);
  else if (W.tbLimit != null) avail = W.tbLimit - owed;
  else if (W.tbAvail != null) avail = W.tbAvail;
  if (avail != null && W.tbLimit != null) avail = Math.max(0, Math.min(W.tbLimit, avail));
  const n = L.filter(s => s.st === 'due' || s.st === 'late' || s.st === 'minpaid').sort((a, b) => a.due.localeCompare(b.due))[0];
  return { avail: avail == null ? null : +avail.toFixed(2), limit: W.tbLimit ?? null, owed: +owed.toFixed(2), next: n ? { date: n.due, late: n.d < 0, s: n } : null, L };
}
window.__tabbyDue = days => {
  const end = new Date(today()); end.setDate(end.getDate() + days);
  return statements().filter(s => (s.st === 'due' || s.st === 'late') && pd(s.due) <= end)
    .map(s => ({ date: s.due, what: `Tabby Card – ${mName(s.m)} statement${s.r.min ? ` (minimum ${fmt(s.r.min)})` : ''}`, amt: s.left, late: s.d < 0 }));
};
C.tabbyNow = tabbyNow;
C.importTabby = t => importTabby(t);

/* ---------- import (paste, or a link ending in #tabby=…) ---------- */
function importTabby(text) {
  let j; const raw = String(text || '').trim().replace(/^.*#tabby=/, '');
  try { j = JSON.parse(raw); } catch (e) { try { j = JSON.parse(decodeURIComponent(escape(atob(raw.replace(/-/g, '+').replace(/_/g, '/'))))); } catch (er) { return 'That doesn’t look like Tabby data.'; } }
  if (!j || (!j.stmts && !j.tx)) return 'That doesn’t look like Tabby data.';
  const T = S(); let ns = 0, nt = 0;
  for (const [m, r] of Object.entries(j.stmts || {})) { if (!/^\d{4}-\d{2}$/.test(m)) continue; const had = T.stmts[m] || {}; T.stmts[m] = { ...r, ...had, paid: had.paid ?? r.paid }; if (!had.amt) T.stmts[m].amt = r.amt; ns++; }
  for (const t of j.tx || []) { if (!t.id || !t.date || !(t.amt > 0) || T.tx.some(x => x.id === t.id)) continue; T.tx.push({ id: t.id, date: t.date, mer: t.mer, amt: +t.amt, cat: t.cat || guessCat(t.mer), refund: !!t.refund, partner: !!t.partner }); nt++; }
  save();
  return `Added ${ns} statement${ns === 1 ? '' : 's'} and ${nt} purchase${nt === 1 ? '' : 's'}.`;
}
function pendingImport() {
  let p = null; try { p = localStorage.getItem('sc.tabbyImport'); } catch (e) {}
  if (!p || !(C.mode === 'cloud' || (C.mode === 'local' && !(window.__auth && window.__auth.enabled)))) return;
  try { localStorage.removeItem('sc.tabbyImport'); } catch (e) {}
  const msg = importTabby(p);
  $('toastT').textContent = 'Tabby'; $('toastB').textContent = msg; $('toast').dataset.go = 'tabby';
  $('toast').classList.add('on'); setTimeout(() => { $('toast').classList.remove('on'); $('toast').dataset.go = 'reminders'; }, 4000);
}
if (location.hash.startsWith('#tabby=')) {
  try { localStorage.setItem('sc.tabbyImport', location.hash.slice(7)); } catch (e) {}
  try { history.replaceState(null, '', '#tabby'); } catch (e) {}
  show('tabby');
}

/* ---------- page ---------- */
let showAllTx = false, showAllSt = false;
let tbMode = (() => { try { return localStorage.getItem('sc.tbmode') === 'cash' ? 'cash' : 'card'; } catch (e) { return 'card'; } })();
function setTbMode(to) {
  if (to === tbMode) return;
  tbMode = to; try { localStorage.setItem('sc.tbmode', to); } catch (e) {}
  const seg = document.querySelector('#tbTop .ov-seg');
  if (seg) { seg.dataset.on = to; seg.querySelectorAll('[data-tbmode]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tbmode === to))); }
  $('tbTop').classList.add('ov-swap', to === 'cash' ? 'to-l' : 'to-r');
  setTimeout(() => { renderTabby(); $('tbTop').classList.remove('ov-swap', 'to-l', 'to-r'); }, 230);
}
document.addEventListener('click', e => { const b = e.target.closest('[data-tbmode]'); if (b) setTbMode(b.dataset.tbmode); });
{
  let x0 = null, y0 = 0;
  $('tbTop').addEventListener('touchstart', e => { if (e.target.closest('.ov-seg')) return; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  $('tbTop').addEventListener('touchend', e => {
    if (x0 == null) return; const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) setTbMode(dx < 0 ? 'cash' : 'card');
  });
}
function renderTabby() {
  pendingImport();
  const box = $('tbTop'); if (!box) return;
  const W = C.dom.wallet || {}, N = tabbyNow(), L = N.L, T = S(), cm = curM();
  const money = v => hid() ? '<span class="cur">AED</span>••••' : C.moneyH(v);
  const used = N.limit ? Math.min(100, Math.max(0, (N.limit - (N.avail ?? N.limit)) / N.limit * 100)) : 0;
  const cur = L.find(s => s.st === 'due' || s.st === 'late' || s.st === 'minpaid'), open = L.find(s => s.m === cm);
  const lastPaid = L.find(s => s.paid && s.paid.date);
  const f = (l, v, cls = '') => `<div><div class="l">${l}</div><div class="n ${cls}">${v}</div></div>`;
  const dueTxt = s => s.d < 0 ? `Was due ${nice(s.due)}` : s.d === 0 ? 'Due today' : `${nice(s.due)}, in ${s.d} day${s.d === 1 ? '' : 's'}`;
  const facts = [
    cur ? f(`${mName(cur.m)} statement`, 'AED ' + fmt(cur.amt)) : f('Nothing due', 'All statements paid', 'pos'),
    cur ? f('Payment due', dueTxt(cur), cur.d < 0 ? 'neg' : '') : null,
    cur && cur.r.min ? f('Minimum amount', 'AED ' + fmt(cur.r.min) + (cur.r.fee ? ` <small>+ ${fmt(cur.r.fee)} fee next month</small>` : '')) : null,
    cur && cur.paid ? f('Paid so far', 'AED ' + fmt(cur.paid.amt), 'pos') : null,
    open ? f(`${mName(open.m)} so far`, 'AED ' + fmt(open.amt)) : null,
    lastPaid ? f('Last repayment', `AED ${fmt(lastPaid.paid.amt)}, ${nice(lastPaid.paid.date)}`) : null,
  ].filter(Boolean).join('');
  const payTip = cur && cur.r.fee && cur.r.min ? `<p class="tb-tip">Pay the full AED ${fmt(cur.left)} by ${nice(cur.due)} to avoid the AED ${fmt(cur.r.fee)} fee. Your Tabby repayments come from your Emirates NBD credit card, so the card bill then carries it – it isn’t new spending.</p>` : '';
  // Transactions: purchases you typed in + repayments
  const rows = T.tx.map(t => ({ date: t.date, t }))
    .concat(L.filter(s => s.paid && s.paid.date).map(s => ({ date: s.paid.date, pay: s })))
    .sort((a, b) => b.date.localeCompare(a.date) || (a.pay ? 1 : -1));
  const shown = showAllTx ? rows : rows.slice(0, 8);
  let lastD = '';
  const txHTML = shown.map(x => {
    const head = x.date !== lastD ? `<div class="tbx-d">${nice(x.date)}${x.date.slice(0, 4) !== cm.slice(0, 4) ? ' ' + x.date.slice(0, 4) : ''}</div>` : ''; lastD = x.date;
    if (x.pay) return head + `<div class="tbx"><span class="tbx-ic pay">${I_('card')}</span><span class="tbx-t"><b>Card repayment</b><span>${esc(x.pay.paid.via || 'Tabby')} · ${mName(x.pay.m)} statement</span></span><span class="tbx-a pos">+${fmt(x.pay.paid.amt)}</span></div>`;
    const t = x.t, c = CAT[t.cat] || CAT.other;
    return head + `<button class="tbx" data-tbedit="${esc(t.id)}"><span class="tbx-ic" style="--c:${c.color}">${I_(CI[t.cat] || 'card')}</span><span class="tbx-t"><b>${esc(t.mer)}</b><span>${esc(c.name)}${t.partner ? ' · split in 4' : ''}${t.refund ? ' · refund' : ''}</span></span><span class="tbx-a ${t.refund ? 'pos' : ''}">${t.refund ? '+' : '−'}${fmt(t.amt)}</span></button>`;
  }).join('');
  // Statements, Tabby-style
  const pill = s => ({ paid: '<span class="tps ok">Paid</span>', upcoming: '', minpaid: '<span class="tps warn">Minimum paid</span>', late: '<span class="tps bad">Overdue</span>', due: `<span class="tps warn">${s.d === 0 ? 'Due today' : `Due in ${s.d} day${s.d === 1 ? '' : 's'}`}</span>` })[s.st];
  const stRow = s => `<button class="tst" data-tbst="${s.m}"><span class="tst-d"><b>${pd(s.due).getDate()}</b>${MNAME[pd(s.due).getMonth()].toUpperCase()}</span><span class="tst-t"><b>${mName(s.m)}</b><span><span class="tst-a">AED ${fmt(s.amt)}</span>${pill(s)}</span>${s.gap > 0.5 ? `<em>Entered AED ${fmt(s.entered)} – AED ${fmt(s.gap)} not entered yet</em>` : s.st === 'upcoming' && s.r.amt == null && s.has ? '<em>From the purchases you entered</em>' : ''}</span>${I_('chev')}</button>`;
  const grp = (h, arr) => arr.length ? `<h3 class="tst-h">${h}</h3>${arr.map(stRow).join('')}` : '';
  const curL = L.filter(s => ['due', 'late', 'minpaid'].includes(s.st)), upL = L.filter(s => s.st === 'upcoming'), paidL = L.filter(s => s.st === 'paid');
  // This month by category
  const mm = T.tx.filter(t => mOf(t.date) === cm), by = {};
  for (const t of mm) by[t.cat] = (by[t.cat] || 0) + signed(t);
  const cats = Object.entries(by).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]), ctot = cats.reduce((a, [, v]) => a + v, 0);
  const seg = `<div class="seg ov-seg" data-on="${tbMode}" role="tablist" aria-label="Show"><span class="tg-knob" aria-hidden="true"></span><button type="button" role="tab" data-tbmode="card" aria-selected="${tbMode === 'card'}">Tabby Card</button><button type="button" role="tab" data-tbmode="cash" aria-selected="${tbMode === 'cash'}">Tabby Cash</button></div>`;
  const cashTile = `<div class="etile crd tbt">
        <span class="et-h">${I_('wallet')} Tabby Cash</span>
        <img class="et-card" src="cards/tabby-cash.webp" alt="Tabby Cash card" width="880" height="552">
        ${W.tbCash != null ? `<span class="et-row"><span>Balance</span><span>${W.tbCashAsOf ? 'Updated ' + nice(W.tbCashAsOf) : ''}</span></span><span class="et-n">${money(W.tbCash)}</span>
        <p class="sub" style="font-size:13px;margin:0">Cashback and money you add in the Tabby app. Spending from it isn’t a debt, so it doesn’t count towards what you owe.</p>`
        : '<span class="et-row"><span>Add your balance from the Tabby app</span></span>'}
        <div class="row"><button class="ghost small" data-wallet="cash">${I_('gear')}Update balance</button></div>
      </div>`;
  if (tbMode === 'cash') { box.innerHTML = `${seg}<div class="tiles2 one">${cashTile}</div>`; return; }
  box.innerHTML = `${seg}
    <div class="tiles2 one">
      <div class="etile crd tbt">
        <span class="et-h">${I_('card')} Tabby Card</span>
        <img class="et-card" src="cards/tabby-card.webp" alt="Tabby Card" width="880" height="552">
        ${N.avail != null ? `<span class="et-row"><span>Available</span><span>${W.tbAsOf ? 'Updated ' + nice(W.tbAsOf.slice(0, 10)) : ''}</span></span>
        <span class="et-n">${money(N.avail)}</span>
        ${N.limit ? `<span class="et-bar" aria-hidden="true"><b style="width:${used.toFixed(1)}%"></b></span><span class="et-row"><span>Owes AED ${fmt(N.owed)}</span><span>Limit AED ${fmt0(N.limit)}</span></span>` : ''}`
        : `<span class="et-row"><span>Owes</span><span></span></span><span class="et-n">${money(N.owed)}</span><span class="et-row"><span>Add your limit to see what’s available</span></span>`}
        <div class="facts ckf">${facts}</div>${payTip}
        <div class="row"><button class="small" data-tbadd>${I_('plus')}Add purchase</button><button class="ghost small" data-wallet="card">Update limit</button></div>
      </div>
    </div>
    <div class="qa sq" style="margin:4px 0 0">
      <button data-tbadd><span>${I_('plus')}</span>Add purchase</button>
      <button data-tbnewst><span>${I_('doc')}</span>Add statement</button>
      <button data-go="plans"><span>${I_('cal')}</span>Instalments</button>
      <button data-go="reminders"><span>${I_('bell')}</span>Reminders</button>
    </div>
    <div class="card"><div class="sec-h"><span>Transactions</span>${rows.length > 8 ? `<button data-tbmore>${showAllTx ? 'Show less' : 'See all'}</button>` : ''}</div>
      ${rows.length ? txHTML : '<p class="empty">Tap Add purchase each time you pay with your Tabby Card. Pocket sorts it into a category and adds it to this month’s statement.</p>'}</div>
    ${cats.length ? `<div class="card"><div class="sec-h"><span>${MFULL[+cm.slice(5) - 1]} by category</span><span class="sub" style="font-size:13px">AED ${fmt(ctot)}</span></div>
      ${cats.map(([id, v]) => { const c = CAT[id] || CAT.other; return `<div class="tcat"><span>${esc(c.name)}</span><span class="tcat-b"><b style="width:${(v / ctot * 100).toFixed(1)}%;background:${c.color}"></b></span><span>${fmt(v)}</span></div>`; }).join('')}</div>` : ''}
    <div class="card tsts"><div class="sec-h"><span>Statements</span><button data-tbnewst>Add</button></div>
      ${grp('Current', curL)}${grp('Upcoming', upL)}${grp('Paid', showAllSt ? paidL : paidL.slice(0, 6))}
      ${paidL.length > 6 ? `<button class="ghost small" data-tbmorest style="margin-top:8px">${showAllSt ? 'Show fewer' : `Show all ${paidL.length} paid statements`}</button>` : ''}
      ${!L.length ? '<p class="empty">Copy your statements from Tabby › Tabby Card › Statements, or paste the data Pocket gave you below.</p>' : ''}
      <p class="note" style="margin-top:10px">Repayments are matched to the Emirates NBD transaction that paid them, so each one is counted once: on your credit card it shows as a Tabby payment, not as new spending.</p></div>
    <details class="card"><summary>Paste Tabby data</summary>
      <textarea id="tbPaste" placeholder="Paste the Tabby data or link here"></textarea>
      <div class="row" style="margin-top:8px"><button id="tbPasteGo">Add to Pocket</button></div><p class="sub" id="tbPasteMsg" style="margin-top:8px"></p></details>`;
}
C.renderTabby = renderTabby;

/* ---------- purchase sheet ---------- */
let editTx = null, tbKind = 'buy';
const paintKind = () => document.querySelectorAll('#tbKind button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.k === tbKind)));
$('tbKind').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { tbKind = b.dataset.k; paintKind(); } });
$('tbCat').innerHTML = SPEND.map(id => `<option value="${id}">${esc(CAT[id].name)}</option>`).join('');
let catTouched = false;
$('tbCat').addEventListener('change', () => { catTouched = true; });
$('tbMer').addEventListener('input', () => { if (!catTouched) $('tbCat').value = guessCat($('tbMer').value); });
function openTx(t) {
  editTx = t ? t.id : null; tbKind = t && t.refund ? 'refund' : 'buy'; paintKind(); catTouched = !!t;
  const names = [...new Set(S().tx.map(x => x.mer).concat(['Keeta', 'Apple.com/bill', 'Amazon Prime', 'Talabat', 'Noon', 'Amazon.ae', 'Careem', 'Carrefour']))];
  $('tbMers').innerHTML = names.map(n => `<option value="${esc(n)}">`).join('');
  $('tbAmt').value = t ? t.amt : ''; $('tbMer').value = t ? t.mer : ''; $('tbCat').value = t ? t.cat : 'food'; $('tbDate').value = t ? t.date : iso(new Date());
  $('tbPartner').checked = !!(t && t.partner); $('tbMsg').textContent = '';
  $('tbTxT').textContent = t ? 'Edit purchase' : 'Tabby Card purchase'; $('tbTxSave').textContent = t ? 'Save' : 'Add'; $('tbTxDel').classList.toggle('hide', !t);
  $('tbTxDlg').showModal(); setTimeout(() => (t ? $('tbMer') : $('tbAmt')).focus(), 60);
}
$('tbTxForm').addEventListener('submit', e => {
  const v = e.submitter && e.submitter.value;
  if (v === 'cancel') return;
  const T = S();
  if (v === 'del') { if (confirm('Delete this purchase?')) { T.tx = T.tx.filter(x => x.id !== editTx); save(); } else e.preventDefault(); return; }
  const amt = parseFloat($('tbAmt').value), mer = $('tbMer').value.trim(), date = $('tbDate').value;
  const err = !(amt > 0) ? 'Type the amount.' : !mer ? 'Who did you pay?' : !date ? 'Pick the date.' : '';
  if (err) { e.preventDefault(); $('tbMsg').textContent = err; return; }
  const old = editTx && T.tx.find(x => x.id === editTx);
  const t = { id: editTx || 'tb' + Date.now().toString(36), at: old ? old.at : Date.now(), date, mer, amt: +amt.toFixed(2), cat: $('tbCat').value, refund: tbKind === 'refund', partner: $('tbPartner').checked };
  if (editTx) T.tx = T.tx.map(x => x.id === editTx ? t : x); else T.tx.push(t);
  save();
  $('toastT').textContent = `${editTx ? 'Saved' : 'Added'} AED ${fmt(amt)}`; $('toastB').textContent = `${mer} · ${(CAT[t.cat] || CAT.other).name} · Tabby Card`; $('toast').dataset.go = 'tabby';
  $('toast').classList.add('on'); setTimeout(() => { $('toast').classList.remove('on'); $('toast').dataset.go = 'reminders'; }, 3500);
});

/* ---------- statement sheet ---------- */
let editSt = null;
function openSt(m) {
  editSt = m || null; const r = (m && S().stmts[m]) || {}, s = m && statements().find(x => x.m === m);
  const pm = m || (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return mOf(iso(d)); })();
  $('tbStT').textContent = m ? `${mName(m, true)} statement` : 'Add a statement';
  $('tsMonth').value = pm; $('tsMonth').disabled = !!m; $('tsDue').value = r.due || nextM(pm) + '-07';
  $('tsAmt').value = r.amt ?? (s && s.has ? s.entered.toFixed(2) : ''); $('tsMin').value = r.min ?? ''; $('tsFee').value = r.fee ?? '';
  const P = r.paid && typeof r.paid === 'object' ? r.paid : null;
  $('tsPaidAmt').value = P ? P.amt : r.paid === true ? (r.amt ?? '') : ''; $('tsPaidOn').value = P ? P.date || '' : '';
  $('tsAuto').textContent = s && s.paid && s.paid.auto ? `Found the payment: AED ${fmt(s.paid.amt)} on ${nice(s.paid.date)} from your ${s.paid.via}. Leave Paid empty to keep using it.` : s && s.has ? `You entered AED ${fmt(s.entered)} of purchases for this month.` : '';
  $('tsDel').classList.toggle('hide', !m || !S().stmts[m]);
  $('tbStDlg').showModal();
}
$('tbStForm').addEventListener('submit', e => {
  const v = e.submitter && e.submitter.value; if (v === 'cancel') return;
  const T = S(), m = editSt || $('tsMonth').value; if (!m) { e.preventDefault(); return; }
  if (v === 'del') { delete T.stmts[m]; save(); return; }
  const n = id => { const x = $(id).value.trim(); return x === '' ? null : +parseFloat(x).toFixed(2); };
  const r = { ...(T.stmts[m] || {}), amt: n('tsAmt'), due: $('tsDue').value || nextM(m) + '-07', min: n('tsMin'), fee: n('tsFee') };
  if (m >= curM()) r.asOf = new Date().toISOString();
  const pa = n('tsPaidAmt'); r.paid = pa ? { amt: pa, date: $('tsPaidOn').value || iso(new Date()), via: 'Emirates NBD credit card' } : null;
  for (const k of Object.keys(r)) if (r[k] == null) delete r[k];
  T.stmts[m] = r; save();
});

/* ---------- clicks ---------- */
document.addEventListener('click', e => {
  const t = e.target;
  if (t.closest('[data-tbadd]')) { openTx(null); return; }
  const ed = t.closest('[data-tbedit]'); if (ed) { const x = S().tx.find(y => y.id === ed.dataset.tbedit); if (x) openTx(x); return; }
  const st = t.closest('[data-tbst]'); if (st) { openSt(st.dataset.tbst); return; }
  if (t.closest('[data-tbnewst]')) { openSt(null); return; }
  if (t.closest('[data-tbmore]')) { showAllTx = !showAllTx; renderTabby(); return; }
  if (t.closest('[data-tbmorest]')) { showAllSt = !showAllSt; renderTabby(); return; }
  if (t.id === 'tbPasteGo') { $('tbPasteMsg').textContent = importTabby($('tbPaste').value); return; }
});
C.renderAll();
