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

// Emirates NBD rows that paid Tabby: matched to the statement they paid by exact amount and date window.
function matchRepayments() {
  const T = S(), used = new Set(), out = {};
  const rows = C.tx.filter(t => t.amount < 0 && /TABBY/i.test(t.desc || ''));
  for (const m of Object.keys(T.stmts).sort()) {
    const r = T.stmts[m]; if (!r.amt) continue;
    const from = pd(nextM(m) + '-01'), to = pd(r.due || nextM(m) + '-07'); to.setDate(to.getDate() + 10);
    const hit = rows.find(t => !used.has(t.id) && pd(t.date) >= from && pd(t.date) <= to && [r.amt, r.min].some(v => v && cents(-t.amount) === cents(v)));
    if (!hit) continue;
    used.add(hit.id); out[m] = { amt: -hit.amount, date: hit.date, via: C.srcName(hit.src), auto: true }; // the account it was paid from, in the shared name
    if (!hit.note) hit.note = `Tabby Card – ${mName(m, true)} statement`;
    // a repayment, not a purchase: never counted as spending on the ENBD side
    hit.cat = 'ccpay'; hit.link = 'tabby'; // the Tabby Card's own repayment: a move, named by the name book
  }
  return out;
}
// worked out once per data version (every Tabby figure on Home, Accounts, Cards and Notifications asks for it)
let stMemo = { v: -1, r: null };
function statements() { if (stMemo.v !== C.dataVer || !stMemo.r) stMemo = { v: C.dataVer, r: statements0() }; return stMemo.r; }
function statements0() {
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
    return { m, r, amt, list, entered, has: list.length > 0, gap: r.amt != null && m < cm && list.length ? +(r.amt - (r.fees || 0) - entered).toFixed(2) : 0, paid, left, due, d, st };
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
const tabbyDue = days => {
  const end = new Date(today()); end.setDate(end.getDate() + days);
  return statements().filter(s => (s.st === 'due' || s.st === 'late') && pd(s.due) <= end)
    .map(s => ({ date: s.due, what: `Tabby Card – ${mName(s.m)} statement${s.r.min ? ` (minimum ${C.fmtH(s.r.min)})` : ''}`, amt: s.left, late: s.d < 0 }));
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
let showAllSt = false;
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
function renderTabby() {
  pendingImport();
  const box = $('tbTop'); if (!box) return;
  const W = C.dom.wallet || {}, N = tabbyNow(), L = N.L, T = S();
  const cur = L.find(s => s.st === 'due' || s.st === 'late' || s.st === 'minpaid');
  // Transactions: purchases you typed in + repayments, the latest 5; See all opens Activity
  const rows = T.tx.map(t => ({ date: t.date, t }))
    .concat(L.filter(s => s.paid && s.paid.date).map(s => ({ date: s.paid.date, pay: s })))
    .sort((a, b) => b.date.localeCompare(a.date) || (a.pay ? 1 : -1));
  let lastD = '';
  const txHTML = rows.slice(0, 5).map(x => {
    const head = x.date !== lastD ? `<div class="tbx-d">${nice(x.date)}</div>` : ''; lastD = x.date;
    if (x.pay) return head + C.ui.tx({ tag: 'div', cat: 'ccpay', title: 'Card repayment', sub: `${esc(x.pay.paid.via || 'Tabby')} · ${mName(x.pay.m)} statement`, v: x.pay.paid.amt });
    const t = x.t, c = CAT[t.cat] || CAT.other;
    return head + C.ui.tx({ attr: `data-tbedit="${esc(t.id)}"`, cat: t.cat, color: c.color, title: t.mer, sub: `${esc(c.name)}${t.partner ? ' · split in 4' : ''}${t.refund ? ' · refund' : ''}`, v: t.refund ? t.amt : -t.amt }); // the one payment row
  }).join('');
  // Statements: newest first, each with its status
  const stat = s => ({ paid: 'Paid', upcoming: 'Upcoming', minpaid: '<span class="neg">Minimum paid</span>', late: '<span class="neg">Overdue</span>', due: s.d === 0 ? 'Due today' : `Due in ${s.d} day${s.d === 1 ? '' : 's'}` })[s.st] || '';
  const stRows = (showAllSt ? L : L.slice(0, 4)).map(s => ({ attr: `data-tbst="${s.m}"`, title: C.monLabel(s.m), sub: `${stat(s)} · due ${nice(s.due)}`, amt: C.MH(s.amt, 'AED') }));
  const stMore = L.length > 4 ? `<button type="button" class="bu-more" data-tbmorest>${showAllSt ? 'Show fewer' : `Show all ${L.length}`}</button>` : '';
  const seg = `<div class="seg ov-seg" data-on="${tbMode}" role="tablist" aria-label="Show"><span class="tg-knob" aria-hidden="true"></span><button type="button" role="tab" data-tbmode="card" aria-selected="${tbMode === 'card'}">Tabby Card</button><button type="button" role="tab" data-tbmode="cash" aria-selected="${tbMode === 'cash'}">Tabby Cash</button></div>`;
  // the Tabby Cash tab only when you use Tabby Cash
  const hasCash = W.tbCash != null; if (!hasCash) tbMode = 'card';
  const cash = tbMode === 'cash', upd = [cash ? W.tbCashAsOf : W.tbAsOf && W.tbAsOf.slice(0, 10), cash ? '' : C.lastUpdDate('bnpl:AE:Tabby')].filter(Boolean).sort().pop();
  const acts = [{ attr: cash ? 'data-wallet="cash"' : 'data-tbadd' }, { attr: 'data-tbnewst' }, { attr: 'data-actopen="uae|bnpl:AE:Tabby"' }, { attr: 'data-insopen="tabby"' }];
  // a tip about a date that has passed is no tip
  const payTip = cur && cur.r.fee && cur.r.min && cur.left > 0 && cur.due >= iso(new Date()) ? `Pay ${C.MH(cur.left, 'AED')} by ${nice(cur.due)} to skip the ${C.MH(cur.r.fee, 'AED')} fee` : '';
  const hero = cash ? { label: 'Balance', icon: 'wallet', updated: upd ? 'Updated ' + nice(upd) : '', l1: 'Tabby Cash', l2: 'Not a debt', big: hasCash ? C.moneyH(W.tbCash) : '–' }
    : { label: 'Owed', icon: 'card', updated: upd ? 'Updated ' + nice(upd) : '', frac: N.limit ? (N.limit - (N.avail ?? N.limit)) / N.limit : null,
      l1: N.limit ? `Available ${C.MH(N.avail, 'AED')}` : 'Add your limit', l2: N.limit ? `Limit ${C.MH(N.limit, 'AED', 0)}` : 'Tabby', big: C.moneyH(-(N.owed || 0)), check: payTip,
      // the same three figures on every card
      tiles: [['Due', cur ? (cur.left > 0 ? nice(cur.due) : 'Paid') : '–'], ['Minimum', cur && cur.r.min ? C.MH(cur.r.min, 'AED') : '–'], ['Charges', cur && cur.st === 'minpaid' && cur.r.fee ? C.MH(cur.r.fee, 'AED') : '–']] };
  box.innerHTML = C.acctPage({ page: 'tabby', seg: hasCash ? seg : '', face: C.cardFace({ id: cash ? 'tk' : 'tc' }), hero, acts,
    tx: cash ? { empty: 'Tabby Cash has no transactions in Pocket' } : { see: rows.length ? 'data-actopen="uae|bnpl:AE:Tabby"' : '', html: txHTML, empty: 'No purchases yet' },
    st: cash ? { rows: [], empty: 'Tabby Cash has no statements' } : { rows: stRows, more: stMore, empty: 'Copy from Tabby › Statements' },
    menuTitle: cash ? 'Tabby Cash' : 'Tabby Card', menu: [cash ? { icon: 'pen', label: 'Update balance', attr: 'data-wallet="cash"' } : { icon: 'pen', label: 'Update limit', sub: N.limit ? C.MH(N.limit, 'AED', 0) : 'Not set', attr: 'data-wallet="card"' }] });
}
C.renderTabby = renderTabby;

/* ---------- purchase: a money in/out form (big amount, then who, category, when) ---------- */
const num = v => { const t = String(v ?? '').replace(/[^\d.]/g, ''); return t === '' ? null : +parseFloat(t).toFixed(2); };
async function openTx(t, preset = {}) {
  const T = S(), names = [...new Set(T.tx.map(x => x.mer).concat(['Keeta', 'Apple.com/bill', 'Amazon Prime', 'Talabat', 'Noon', 'Amazon.ae', 'Careem', 'Carrefour']))];
  const cats = SPEND.map(id => [id, CAT[id].name]);
  const v = await C.sheet({ title: t ? 'Edit purchase' : 'Tabby Card purchase', text: 'Tabby Card · AED', ok: t ? 'Save' : 'Add',
    fields: [{ id: 'amt', label: 'Amount · AED', big: 1, step: 10, value: preset.amt ?? (t ? t.amt : '') },
      { id: 'kind', label: 'Type', value: t && t.refund ? 'refund' : 'buy', options: [['buy', 'Purchase'], ['refund', 'Refund']] },
      { id: 'mer', label: 'Paid to', value: t ? t.mer : '', placeholder: 'Amazon.ae', suggest: names },
      { id: 'cat', label: 'Category', value: t ? t.cat : 'food', options: cats },
      { id: 'date', label: 'When', type: 'date', value: preset.date || (t ? t.date : iso(new Date())) },
      { id: 'partner', label: 'Paid in 4', value: t && t.partner ? ['p'] : [], checks: [['p', 'Tabby partner store', 'Split into 4 payments']] }],
    say: v => { const a = num(v.amt); if (!(a > 0)) return ''; const four = v.partner.length && v.kind !== 'refund';
      return v.kind === 'refund' ? `${C.MH(a, 'AED')} back on your Tabby Card.` : four ? `4 payments of ${C.MH(Math.round(a / 4 * 100) / 100, 'AED')}, the first on that day.` : `${C.MH(a, 'AED')} on your Tabby Card bill.`; },
    check: v => !(num(v.amt) > 0) ? 'Type the amount.' : !v.mer.trim() ? 'Who did you pay?' : !v.date ? 'Pick the date.' : '',
    foot: t ? '<button type="button" class="pk-link" id="tbTxDel">Delete this purchase</button>' : '' });
  if (!v) return;
  const amt = num(v.amt), old = t && T.tx.find(x => x.id === t.id);
  // the category follows the name until you pick one yourself
  const cat = !t && v.cat === 'food' ? guessCat(v.mer) || v.cat : v.cat;
  const n = { id: t ? t.id : 'tb' + Date.now().toString(36), at: old ? old.at : Date.now(), date: v.date, mer: v.mer.trim(), amt, cat, refund: v.kind === 'refund', partner: !!v.partner.length };
  if (t) T.tx = T.tx.map(x => x.id === t.id ? n : x); else T.tx.push(n);
  save();
  $('toastT').textContent = `${t ? 'Saved' : 'Added'} ${C.MH(amt, 'AED')}`; $('toastB').textContent = `${n.mer} · ${(CAT[n.cat] || CAT.other).name} · Tabby Card`; $('toast').dataset.go = 'tabby';
  $('toast').classList.add('on'); setTimeout(() => { $('toast').classList.remove('on'); $('toast').dataset.go = 'reminders'; }, 3500);
}
let editTx = null;
document.addEventListener('click', e => {
  if (e.target.id !== 'tbTxDel' || !editTx) return; const id = editTx; $('pkSheet').close('cancel');
  C.ask('Delete this purchase?', 'Delete', true).then(ok => { if (!ok) return; const T = S(), g = T.tx.find(x => x.id === id); if (g) g.gone = 'You deleted it'; T.tx = T.tx.filter(x => x.id !== id); save(); });
});

/* ---------- statement: a bill form (its figures on top, then the statement's amounts) ---------- */
let editSt = null;
async function openSt(m) {
  editSt = m || null; const r = (m && S().stmts[m]) || {}, s = m && statements().find(x => x.m === m);
  const pm = m || (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return mOf(iso(d)); })();
  const P = r.paid && typeof r.paid === 'object' ? r.paid : null;
  const auto = s && s.paid && s.paid.auto ? `Found the payment: ${C.MH(s.paid.amt, 'AED')} on ${nice(s.paid.date)} from your ${s.paid.via}. Leave Paid empty to keep using it.` : s && s.has ? `You entered ${C.MH(s.entered, 'AED')} of purchases for this month.` : '';
  // a statement bigger than its purchases in Pocket: show what is in, and add the rest in one tap
  const gap = s && s.gap > 0.5 ? `<div class="pk-g ts-gap"><p class="pk-gh"><b>${C.MH(s.gap, 'AED')} is missing.</b> In Pocket for ${esc(mName(m))}:</p>${s.list.slice().sort((a, b) => a.date.localeCompare(b.date)).map(t => `<div class="pk-r"><span>${esc(nice(t.date))} · ${esc(t.mer)}</span><b>${t.refund ? '+' : ''}${C.MH(t.amt, 'AED')}</b></div>`).join('')}<button type="button" class="pk-link quiet" data-tbgap="${s.gap}" data-tbgapm="${m}">Add the missing ${C.MH(s.gap, 'AED')}</button></div>` : '';
  const v = await C.sheet({ title: m ? `${mName(m, true)} statement` : 'Add a statement', text: 'Tabby Card', ok: 'Save',
    top: C.formTop.plan([['To clear', r.amt != null ? C.MH(r.amt, 'AED') : '—'], ['Minimum', r.min != null ? C.MH(r.min, 'AED') : '—'], ['Due', r.due ? nice(r.due) : '—']]),
    html: (auto ? `<p class="pk-say">${esc(auto)}</p>` : '') + gap,
    fields: [...(m ? [] : [{ id: 'month', label: 'Month', type: 'month', value: pm }]),
      { id: 'amt', label: 'Statement amount · AED', mode: 'amount', value: r.amt ?? (s && s.has ? s.entered.toFixed(2) : '') },
      { id: 'min', label: 'Minimum · AED', mode: 'amount', value: r.min ?? '' },
      { id: 'due', label: 'Due on', type: 'date', quick: false, value: r.due || nextM(pm) + '-07' },
      { id: 'paid', label: 'Paid · AED', mode: 'amount', value: P ? P.amt : r.paid === true ? (r.amt ?? '') : '' },
      { id: 'paidOn', label: 'Paid on', type: 'date', value: P ? P.date || '' : '' },
      { id: 'fee', label: 'Fee if you pay only the minimum', mode: 'amount', value: r.fee ?? '' }],
    foot: m && S().stmts[m] ? '<button type="button" class="pk-link" id="tsDel">Remove this statement</button>' : '' });
  if (!v) return;
  const T = S(), mm = editSt || v.month; if (!mm) return;
  const o = { ...(T.stmts[mm] || {}), amt: num(v.amt), due: v.due || nextM(mm) + '-07', min: num(v.min), fee: num(v.fee) };
  if (mm >= curM()) o.asOf = new Date().toISOString();
  const pa = num(v.paid); o.paid = pa ? { amt: pa, date: v.paidOn || iso(new Date()), via: C.placeName('Emirates NBD', 'card') } : null;
  for (const k of Object.keys(o)) if (o[k] == null) delete o[k];
  T.stmts[mm] = o; save();
}
document.addEventListener('click', e => { if (e.target.id !== 'tsDel' || !editSt) return; const m = editSt; $('pkSheet').close('cancel'); delete S().stmts[m]; save(); });

/* ---------- clicks ---------- */
document.addEventListener('click', e => {
  const t = e.target;
  if (t.closest('[data-tbadd]')) { editTx = null; openTx(null); return; }
  const gp = t.closest('[data-tbgap]'); if (gp) { const e = new Date(+gp.dataset.tbgapm.slice(0, 4), +gp.dataset.tbgapm.slice(5, 7), 0); editTx = null; openTx(null, { amt: gp.dataset.tbgap, date: iso(e) }); return; } // takes the statement's place
  const ed = t.closest('[data-tbedit]'); if (ed) { const x = S().tx.find(y => y.id === ed.dataset.tbedit); if (x) { editTx = x.id; openTx(x); } return; }
  const st = t.closest('[data-tbst]'); if (st) { openSt(st.dataset.tbst); return; }
  if (t.closest('[data-tbnewst]')) { openSt(null); return; }
  if (t.closest('[data-tbmorest]')) { showAllSt = !showAllSt; renderTabby(); return; }
  if (t.id === 'tbPasteGo') { $('tbPasteMsg').textContent = importTabby($('tbPaste').value); return; }
});
C.addReminders('tabby', tabbyDue); // into the one reminder list
C.renderAll();
