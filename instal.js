// Instalments: every plan, from any lender in any country — a card or bank you added (Bank EMI), a pay-later app,
// or a lender you type in. Tabby Card and Tabby Cash live in Accounts and Cards, not here.
const C = window.__core;
const { $, esc, fmt, fmt0, nice, pd, today, iso } = C;
const flag = c => C.worldFlag ? C.worldFlag(c) : '';
const cname = c => C.worldName ? C.worldName(c) : c;
const curOf = c => C.worldCurOf ? C.worldCurOf(c) : 'AED';
const TYPES = [['card', 'Card instalment'], ['split', 'Pay-later split'], ['loan', 'Loan'], ['other', 'Other']];
const typeName = t => (TYPES.find(x => x[0] === t) || TYPES[3])[1];
const money = (v, cur) => C.ui.money(v, cur);
let instC = 'all', seenRegion = ''; // All, or the app's one country (C.region): a country picked on another page shows here too

/* ---------- page ---------- */
function groups() {
  const by = new Map(), w = (C.settings.world || {}).closed || {};
  for (const p of C.settings.plans || []) {
    const L = C.planLender(p); if (w[L.id] && C.planLeft(p)) continue; // a closed lender's plans are hidden (history kept)
    if (!by.has(L.id)) by.set(L.id, { L, ps: [] }); by.get(L.id).ps.push(p);
  }
  // loans in India (their own detailed page)
  for (const l of (C.dom.loans || []).filter(l => !l.closed)) {
    const id = 'loan:' + (l.lender || l.kind || 'Loan');
    if (!by.has(id)) by.set(id, { L: { id, name: l.lender || 'Loan', country: 'IN', cat: 'emi', cur: 'INR' }, ps: [], loans: [] });
    (by.get(id).loans ||= []).push(l);
  }
  return [...by.values()];
}
// A plan's ring: how much of it is paid, and how many instalments are left in the middle (the list and the details, one look)
const ring = (p, big) => `<span class="iv-ring${big ? '' : ' sm'}" style="--p:${Math.round(p.paid / p.n * 100)}"><span>${big ? p.paid : C.planLeft(p)}<small>${big ? 'of ' + p.n : 'left'}</small></span></span>`;
const owed = p => p.remaining ?? C.planLeft(p) * p.amt;
const fh = v => C.ui.hidden() ? '••••' : fmt(v); // a figure without its currency, hidden like every other
const endOf = p => C.planDates(p)[p.n - 1];
const mon = d => new Date(pd(d)).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
// One row per running plan; tap it for the details
function planRow(p, L) {
  const nx = C.planNext(p), late = nx && pd(nx) < today();
  return `<button type="button" class="ip-row ip-rg" data-iview="${esc(p.id)}">${ring(p)}<span class="ip-rt"><span class="ip-tag">${esc(L.name)}</span><b>${esc(p.name)}</b><span class="${late ? 'neg' : ''}">${late ? 'Overdue ' + nice(nx) + ' · ' : ''}${fh(p.amt)} a month · ends ${mon(endOf(p))}</span></span><span class="ip-ra">${fh(owed(p))}<small>${esc(L.cur)} left</small></span></button>`;
}
// A finished plan: run to the end, or paid off early (a payoff line on the card)
function doneRow(p, L) {
  return `<button type="button" class="ip-row" data-iview="${esc(p.id)}"><span class="ip-rt"><span class="ip-tag">${esc(L.name)}</span><b>${esc(p.name)}</b></span><span class="ip-ra ip-done">${p.closed ? 'Paid off early' : 'Finished'}<small>${p.closed ? nice(p.closed) + ' ' + p.closed.slice(0, 4) : mon(endOf(p))} · ${p.paid} of ${p.n}</small></span></button>`;
}
// The instalments due in one month: paid ones ticked, the last of a plan marked
function monthDue(ps, ym) {
  const out = [];
  for (const { p, L } of ps) C.planDates(p).forEach((d, k) => { if (d.startsWith(ym) && !(p.closed && k >= p.paid)) out.push({ p, L, d, k, paid: k < p.paid }); });
  return out.sort((a, b) => a.d.localeCompare(b.d));
}
let finOpen = false;
C.renderInstalments = box => {
  if (!box) return;
  const G = groups(), running = G.filter(g => g.ps.some(p => C.planLeft(p)) || (g.loans || []).length);
  const cs = [...new Set(G.map(g => g.L.country))];
  if (C.regionReady() && seenRegion !== C.region()) { if (seenRegion) instC = C.region(); seenRegion = C.region(); }
  if (instC !== 'all' && !cs.includes(instC)) instC = 'all';
  const inC = g => instC === 'all' || g.L.country === instC;
  const all = G.filter(inC).flatMap(g => g.ps.map(p => ({ p, L: g.L }))), act = all.filter(x => C.planLeft(x.p)), fin = all.filter(x => !C.planLeft(x.p));
  const tot = {}, per = {}, paid = {}; let next = null, end = '';
  for (const { p, L } of act) { const c = L.cur; tot[c] = (tot[c] || 0) + owed(p); per[c] = (per[c] || 0) + C.planMonthly(p); paid[c] = (paid[c] || 0) + p.paid * p.amt; const d = C.planNext(p); if (d && (!next || d < next)) next = d; if (endOf(p) > end) end = endOf(p); }
  const curs = Object.keys(tot).sort((a, b) => (a === 'AED' ? -1 : b === 'AED' ? 1 : a.localeCompare(b)));
  const main = curs[0] || 'AED', pct = tot[main] ? Math.round(paid[main] / (paid[main] + tot[main]) * 100) : 0;
  const sw = cs.length > 1 && C.gsw ? C.gsw([{ v: 'all', label: 'All' }].concat(cs.map(c => ({ v: c, label: C.countryLabel(c) }))), instC, 'data-instc') : '';
  // this month; once all of it is paid, the next month with something due
  const ym = iso(new Date()).slice(0, 7), nm = (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1); return iso(d).slice(0, 7); })();
  const mname = m => new Date(m + '-01T00:00').toLocaleDateString('en-GB', { month: 'long' });
  const dueRow = x => `<div class="ip-due">${C.tile(x.L.bank, 'card')}<span class="ip-rt"><b>${esc(x.p.name)}${x.k === x.p.n - 1 ? ' <span class="ip-badge">last one</span>' : ''}</b><span>${nice(x.d)} · ${x.k + 1} of ${x.p.n}</span></span><span class="ip-ra">${x.paid ? '<span class="ip-ok">✓ Paid</span>' : money(x.p.amt, x.L.cur)}</span></div>`;
  const now = monthDue(all, ym), nowPaid = now.length && now.every(x => x.paid), later = nowPaid ? monthDue(act, nm) : [];
  const months = !now.length && !later.length ? '' : nowPaid
    ? `<h3 class="ip-lh">${mname(ym)} · all paid <span class="ip-ok">✓ ${now.length} of ${now.length}</span></h3>${later.length ? `<h3 class="ip-lh">${mname(nm)}</h3><div class="hcard ip-list">${later.map(dueRow).join('')}</div>` : ''}`
    : `<h3 class="ip-lh">${mname(ym)}</h3><div class="hcard ip-list">${now.map(dueRow).join('')}</div>`;
  const run = act.sort((a, b) => owed(b.p) - owed(a.p)).map(x => planRow(x.p, x.L)).join('')
    + running.filter(inC).flatMap(g => g.loans || []).map(l => `<button type="button" class="ip-row" data-go="d-loans"><span class="ip-rt"><span class="ip-tag">${esc(l.lender || 'Loan')}</span><b>${esc(l.kind || 'Loan')}</b><span>Open loan</span></span><span class="ip-ra">›</span></button>`).join('');
  const done = fin.sort((a, b) => (b.p.closed || endOf(b.p)).localeCompare(a.p.closed || endOf(a.p)));
  const D = C.settings.planDrafts || [];
  const wait = D.length ? `<div class="ip-group"><h3 class="ip-lh">Waiting for you</h3><div class="hcard ip-list">${D.map(d => `<button type="button" class="ip-row" data-pdraft="${esc(d.id)}"><span class="ip-rt"><b>${esc(d.mer)}</b><span class="ip-meta"><span>${esc(d.lname)}</span><span class="neg">Add the payments</span></span></span><span class="ip-ra">${C.ui.amount(-d.amt, d.cur)}</span></button>`).join('')}</div></div>` : '';
  box.className = 'ip-page';
  box.innerHTML = `${sw ? `<div class="ip-sw">${sw}</div>` : ''}${wait}
    ${!act.length ? '' : `<div class="hcard ip-sum"><div class="ip-big">${C.ui.hero(tot[main] || 0, main)}</div><div class="ip-cap">Left to pay · debt-free by <b>${mon(end)}</b></div>
      <div class="ip-bar"><i style="width:${pct}%"></i></div><div class="ip-paid">${C.ui.money(paid[main] || 0, main)} paid so far · ${pct}%</div>
      <div class="ip-stats"><div><span>Each month</span><b>${per[main] ? C.ui.money(per[main], main) : '–'}</b></div><div><span>Next</span><b>${next ? nice(next) : '–'}</b></div></div>
      ${curs.slice(1).map(c => `<div class="ip-stats"><div><span>Left (${c})</span><b>${C.ui.money(tot[c], c)}</b></div><div><span>Each month</span><b>${C.ui.money(per[c], c)}</b></div></div>`).join('')}</div>`}
    ${months}
    ${run ? `<h3 class="ip-lh">Running</h3><div class="hcard ip-list">${run}</div>` : '<div class="card"><p class="empty">No running plans</p></div>'}
    ${done.length ? `<details class="ip-fin"${finOpen ? ' open' : ''}><summary class="ip-lh">Finished · ${done.length}</summary><div class="hcard ip-list">${done.map(x => doneRow(x.p, x.L)).join('')}</div></details>` : ''}
    <button type="button" class="st-go" data-iadd="">+ Add plan</button>`;
  const fd = box.querySelector('.ip-fin'); if (fd) fd.addEventListener('toggle', () => { finOpen = fd.open; });
};
// Details sheet: the numbers, one per line
let viewId = null;
function openView(id) {
  const p = C.settings.plans.find(x => x.id === id); if (!p) return; viewId = id;
  const L = C.planLender(p), cur = L.cur, left = C.planLeft(p), nx = C.planNext(p), dates = C.planDates(p), late = nx && pd(nx) < today();
  const owe = owed(p), seen = C.planSeen ? C.planSeen(p) : {}, pay = p.closedBy && C.tx.find(t => t.id === p.closedBy);
  $('ivT').textContent = p.name;
  // next first, then what's paid (newest first); the rest to come is one line
  const r = (k, d, cls, note) => `<div class="iv-r${cls}"><i class="iv-d${cls === ' paid' ? ' ok' : ''}"></i><span>${k + 1} · ${nice(d)} ${d.slice(0, 4)}<small>${note}</small></span><b>${money(p.amt, cur)}</b></div>`;
  const more = left > 1 ? `<div class="iv-r"><i class="iv-d"></i><span>${left - 1} more to come<small>last on ${nice(dates[p.n - 1])} ${dates[p.n - 1].slice(0, 4)}</small></span></div>` : '';
  const list = (left ? more + r(p.paid, nx, ' nx', late ? 'overdue' : 'next') : '') + dates.slice(0, p.paid).map((d, k) => r(k, d, ' paid', seen[k] ? 'on your ' + esc(seen[k]) : 'paid')).reverse().join('');
  $('ivBody').innerHTML = `<div class="iv-top">${ring(p, 1)}<div><div class="iv-big">${money(owe, cur)}</div><div class="sub">left · ${esc(L.name)}</div></div></div>
    <div class="iv-facts">
      ${p.of ? `<div><span>Borrowed</span><b>${money(p.of, cur)}</b></div>` : ''}
      <div><span>Each month</span><b>${money(p.amt, cur)}</b></div>
      <div><span>Paid so far</span><b>${money(p.paid * p.amt, cur)}</b></div>
      <div><span>${p.closed ? 'Paid off early' : 'Next'}</span><b class="${late ? 'neg' : ''}">${p.closed ? nice(p.closed) + ' ' + p.closed.slice(0, 4) : left ? nice(nx) : 'Paid off'}</b></div>
      <div><span>Started</span><b>${mon(p.first)}</b></div>
      <div><span>Last payment</span><b>${nice(dates[p.n - 1])} ${dates[p.n - 1].slice(0, 4)}</b></div>
      ${p.remaining != null && left ? `<div><span>Principal left</span><b>${money(p.remaining, cur)}</b></div>` : ''}
      ${p.fee ? `<div><span>Fee each</span><b>${money(p.fee, cur)}</b></div>` : ''}
      ${p.viaCard ? `<div><span>Paid by</span><b>Card bill</b></div>` : ''}
    </div>
    <h3 class="ip-lh">Payments</h3><div class="iv-list">${pay ? `<div class="iv-r"><i class="iv-d ok"></i><span>Paid off early · ${nice(pay.date)} ${pay.date.slice(0, 4)}<small>the rest, on your card</small></span><b>${money(-pay.amount, cur)}</b></div>` : ''}${list}</div>
    ${left && !p.viaCard ? `<div class="sl2p" data-sl2p role="slider" aria-label="Slide to mark the next instalment paid" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" tabindex="0"><span class="sl2p-fill"></span><span class="sl2p-lab">Slide to mark paid · ${money(p.amt, cur)}</span><span class="sl2p-knob"><svg class="i" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span><button type="button" hidden data-ipay="${esc(p.id)}"></button></div>` : ''}
    <div class="row" style="margin-top:12px"><button type="button" class="ghost small" data-iedit="${esc(p.id)}">Edit</button><button type="button" class="ghost small" data-idel="${esc(p.id)}">Delete</button></div>`;
  if (!$('ivDlg').open) $('ivDlg').showModal();
}
$('ivX').addEventListener('click', () => $('ivDlg').close());
document.addEventListener('click', async e => {
  const v = e.target.closest('[data-iview]'); if (v) { openView(v.dataset.iview); return; }
  const s = e.target.closest('[data-instc]'); if (s) { instC = s.dataset.instc; if (instC !== 'all') { seenRegion = instC; C.setRegion(instC, true); } else C.renderAll(); return; }
  const b = e.target.closest('[data-ipay],[data-iedit],[data-idel]'); if (b) {
    const id = b.dataset.ipay || b.dataset.iedit || b.dataset.idel, p = C.settings.plans.find(x => x.id === id); if (!p) return;
    if (b.dataset.ipay) {
      p.paid = Math.min(p.n, p.paid + 1); C.persist([], true); C.renderAll(); if ($('ivDlg').open) $('ivDlg').close();
      C.undoable(`Marked paid: ${p.name}`); // the shared Undo
    } else if (b.dataset.idel) { if (!(await C.ask(`Delete “${p.name}”?`, 'Delete', true))) return; C.settings.plans = C.settings.plans.filter(x => x !== p); C.persist([], true); if ($('ivDlg').open) $('ivDlg').close(); C.renderAll(); }
    else { if ($('ivDlg').open) $('ivDlg').close(); openDlg(p); }
    return;
  }
  const a = e.target.closest('[data-iadd]'); if (a) openDlg(null, a.dataset.iadd);
});

/* ---------- add / edit ---------- */
let editId = null, draftId = null;
const whereOf = c => c === 'AE' ? 'uae' : c === 'IN' ? 'india' : c;
function openDraft(id) {
  const d = (C.settings.planDrafts || []).find(x => x.id === id); if (!d) return;
  openDlg(null, d.lender); draftId = id;
  $('ipT').textContent = `${d.lname} plan · ${C.ui.money(d.amt, d.cur)}`;
  $('ipType').value = 'split'; $('ipName').value = d.mer === 'Purchase' ? '' : d.mer; $('ipN').value = 4; $('ipPaid').value = 1; $('ipFirst').value = d.date;
  $('ipAmt').value = (Math.round(d.amt / 4 * 100) / 100).toFixed(2);
  const opts = C.payOpts(whereOf(d.country)).filter(o => o[0] !== 'tabby');
  const last = (() => { try { return localStorage.getItem('sc.planpay') || ''; } catch (e) { return ''; } })();
  $('ipFpPay').innerHTML = opts.map(o => `<option value="${esc(o[0])}">${esc(o[1])}</option>`).join('') || '<option value="cash">Cash</option>';
  $('ipFpPay').value = opts.some(o => o[0] === last) ? last : opts.some(o => o[0] === 'card') ? 'card' : $('ipFpPay').options[0].value;
  $('ipFpBox').classList.remove('hide'); $('ipNo').classList.remove('hide'); paintFp(); paintLender();
}
function paintFp() { const d = draftId && (C.settings.planDrafts || []).find(x => x.id === draftId); if (!d) return; const a = parseFloat($('ipAmt').value); $('ipFpAmt').value = +$('ipPaid').value >= 1 && a > 0 ? C.ui.money(a, d.cur) : 'Not paid yet'; }
['ipAmt', 'ipPaid'].forEach(i => $(i).addEventListener('input', paintFp));
$('ipDlg').addEventListener('close', () => { draftId = null; $('ipFpBox').classList.add('hide'); $('ipNo').classList.add('hide'); });
$('ipNo').addEventListener('click', () => { C.settings.planDrafts = (C.settings.planDrafts || []).filter(x => x.id !== draftId); C.persist([], true); $('ipDlg').close(); C.renderAll(); });
C.openPlanDraft = openDraft;
document.addEventListener('click', e => {
  const t = e.target.closest('#toast'); if (t && /^plandraft:/.test(t.dataset.go)) { openDraft(t.dataset.go.slice(10)); t.classList.remove('on'); t.dataset.go = 'reminders'; return; }
  const b = e.target.closest('[data-pdraft]'); if (b) openDraft(b.dataset.pdraft);
});
function lenderOptions() {
  const its = C.worldItems().filter(x => x.active && (x.cat === 'banks' || x.cat === 'cards' || x.cat === 'bnpl' || x.cat === 'emi'));
  const cs = [...new Set(its.map(x => x.country))];
  return cs.map(c => `<optgroup label="${flag(c)} ${esc(cname(c))}">${its.filter(x => x.country === c).map(x => `<option value="${esc(x.id)}">${esc(C.look(x).title + (x.ref && x.ref.last4 ? ' ••' + x.ref.last4 : ''))}</option>`).join('')}</optgroup>`).join('') + '<option value="__other">Another lender…</option>';
}
function defaultType(id) { return id.startsWith('card:') || /^bank:/.test(id) && /card/i.test(id) ? 'card' : id.startsWith('bnpl:') ? 'split' : 'loan'; }
function openDlg(p, lender) {
  editId = p ? p.id : null;
  $('ipT').textContent = p ? 'Edit plan' : 'Add an instalment plan';
  $('ipLender').innerHTML = lenderOptions();
  const L = p ? C.planLender(p) : null;
  let lid = L ? L.id : lender || '';
  if (lid && ![...$('ipLender').options].some(o => o.value === lid)) { // a lender typed in earlier
    if (lid.startsWith('other:') || lid.startsWith('bnpl:')) { const [, c, ...n] = lid.split(':'); $('ipLender').insertAdjacentHTML('afterbegin', `<option value="${esc(lid)}">${flag(c)} ${esc(n.join(':'))}</option>`); }
    else lid = '';
  }
  $('ipLender').value = lid || $('ipLender').options[0].value;
  $('ipOwn').value = ''; $('ipOwnC').innerHTML = (C.worldCountriesForSheet ? C.worldCountriesForSheet() : ['AE', 'IN']).map(c => `<option value="${c}">${flag(c)} ${esc(cname(c))}</option>`).join('');
  $('ipType').value = p ? C.planType(p) : defaultType($('ipLender').value);
  $('ipName').value = p ? p.name : ''; $('ipAmt').value = p ? p.amt : ''; $('ipN').value = p ? p.n : 4; $('ipPaid').value = p ? p.paid : 0;
  $('ipFirst').value = p ? p.first : iso(new Date()); $('ipFreq').value = p ? p.freq : '1m'; $('ipFee').value = p ? (p.fee || 0) : 0; $('ipRem').value = p && p.remaining != null ? p.remaining : '';
  $('ipMsg').textContent = ''; paintLender(); $('ipDlg').showModal();
}
function lenderCountry() { const v = $('ipLender').value; if (v === '__other') return $('ipOwnC').value; const it = C.worldItems().find(x => x.id === v); return it ? it.country : (v.split(':')[1] || 'AE'); }
function paintLender() {
  const other = $('ipLender').value === '__other'; $('ipOwnBox').classList.toggle('hide', !other);
  const cur = (C.worldItems().find(x => x.id === $('ipLender').value) || {}).cur || curOf(lenderCountry());
  $('ipAmtL').textContent = `Each instalment (${cur})`; $('ipRemBox').classList.toggle('hide', $('ipType').value !== 'card' && $('ipType').value !== 'loan');
}
$('ipLender').addEventListener('change', () => { if (!editId) $('ipType').value = defaultType($('ipLender').value); paintLender(); });
$('ipType').addEventListener('change', paintLender); $('ipOwnC').addEventListener('change', paintLender);
$('ipX').addEventListener('click', () => $('ipDlg').close());
$('ipSave').addEventListener('click', () => {
  const amt = parseFloat($('ipAmt').value), n = parseInt($('ipN').value, 10), paid = Math.min(n, Math.max(0, parseInt($('ipPaid').value, 10) || 0)), first = $('ipFirst').value;
  if (!(amt > 0) || !(n > 0) || !first) { $('ipMsg').textContent = 'Fill in the amount, how many instalments and the first date.'; return; }
  let lid = $('ipLender').value, lname = '';
  const country = lenderCountry(), type = $('ipType').value;
  if (lid === '__other') { lname = $('ipOwn').value.trim(); if (!lname) { $('ipMsg').textContent = 'Type the lender’s name.'; return; } lid = `${type === 'split' ? 'bnpl' : 'other'}:${country}:${lname}`; }
  const it = C.worldItems().find(x => x.id === lid);
  const short = lname || (it ? it.name : lid.split(':').slice(2).join(':'));
  const old = editId ? C.settings.plans.find(x => x.id === editId) : null;
  const viaCard = type === 'card' && lid.startsWith('card:') ? lid.slice(5) : (type === 'card' && old && old.viaCard) || undefined;
  const p = { ...(old || {}), id: editId || 'p' + Date.now().toString(36), lender: lid, country, cur: (it && it.cur) || curOf(country), type,
    prov: old && old.prov && C.planLender(old).id === lid ? old.prov : type === 'card' ? `Card EMI (${short})` : short,
    name: $('ipName').value.trim() || 'Purchase', amt, n, paid, first, freq: $('ipFreq').value, fee: parseFloat($('ipFee').value) || 0 };
  if (lname) p.lenderName = lname; else delete p.lenderName;
  if (viaCard) p.viaCard = viaCard; else delete p.viaCard;
  const rem = parseFloat($('ipRem').value); if (isFinite(rem) && (type === 'card' || type === 'loan')) p.remaining = rem; else delete p.remaining;
  const d = draftId && (C.settings.planDrafts || []).find(x => x.id === draftId);
  if (d) { p.from = d.id; p.total = d.amt; }
  if (old) C.settings.plans = C.settings.plans.map(x => x === old ? p : x); else C.settings.plans.push(p);
  if (d) {
    C.settings.planDrafts = C.settings.planDrafts.filter(x => x !== d);
    if (paid >= 1) { const pay = $('ipFpPay').value; try { localStorage.setItem('sc.planpay', pay); } catch (e) {}
      C.quickSave(String(amt), `${short} · ${p.name}`, whereOf(country), false, { pay, date: first, payChosen: true, id: 'pf' + p.id }); }
  }
  C.persist([], true); $('ipDlg').close(); C.renderAll();
});
C.renderAll();
