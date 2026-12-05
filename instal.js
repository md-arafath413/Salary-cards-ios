// Instalments: every plan, from any lender in any country — a card or bank you added (Bank EMI), a pay-later app,
// or a lender you type in. Tabby Card and Tabby Cash live in Accounts and Cards, not here.
const C = window.__core;
const { $, esc, fmt, fmt0, nice, pd, today, iso } = C;
const flag = c => C.worldFlag ? C.worldFlag(c) : '';
const cname = c => C.worldName ? C.worldName(c) : c;
const curOf = c => C.worldCurOf ? C.worldCurOf(c) : 'AED';
const TYPES = [['card', 'Card instalment'], ['split', 'Pay-later split'], ['loan', 'Loan'], ['other', 'Other']];
const typeName = t => (TYPES.find(x => x[0] === t) || TYPES[3])[1];
const money = (v, cur) => `${cur === 'INR' ? '₹' : cur + ' '}${fmt(v)}`;
let instC = (() => { try { return localStorage.getItem('sc.instc') || 'all'; } catch (e) { return 'all'; } })();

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
function planCard(p, L) {
  const nx = C.planNext(p), left = C.planLeft(p), late = nx && pd(nx) < today(), cur = L.cur, dates = C.planDates(p);
  return `<div class="card ip-card"><div class="cardhead"><div><span class="pill ip-chip">${esc(typeName(C.planType(p)))}</span><h3 style="margin-top:6px">${esc(p.name)}</h3></div><span class="big" style="font-size:20px">${fmt(p.amt)}</span></div>
    <div class="prog"><b style="width:${(p.paid / p.n * 100).toFixed(1)}%"></b></div>
    <p class="sub">${p.paid} of ${p.n} ${p.viaCard ? 'billed' : 'paid'} · ${money(left * p.amt, cur)} still to pay${p.remaining ? ` (principal left ${money(p.remaining, cur)})` : ''}${p.fee ? ` · includes ${money(p.fee, cur)} fee each` : ''}${p.viaCard ? ' · added to your card bill each month' : ''}</p>
    <p>${left ? `Next: <b class="${late ? 'neg' : ''}">${late ? 'overdue since ' : ''}${nice(nx)}</b> · ends ${nice(dates[p.n - 1])}` : '<b class="pos">Fully paid</b>'}</p>
    ${left && !p.viaCard ? `<div class="sl2p" data-sl2p role="slider" aria-label="Slide to mark the next instalment paid" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" tabindex="0"><span class="sl2p-fill"></span><span class="sl2p-lab">Slide to mark paid · ${money(p.amt, cur)}</span><span class="sl2p-knob"><svg class="i" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span><button type="button" hidden data-ipay="${esc(p.id)}"></button></div>` : ''}
    <div class="row"><button type="button" class="ghost small" data-iunpay="${esc(p.id)}"${p.paid ? '' : ' disabled'}>Undo</button><button type="button" class="ghost small" data-iedit="${esc(p.id)}">Edit</button><button type="button" class="ghost small" data-idel="${esc(p.id)}">Delete</button></div></div>`;
}
C.renderInstalments = box => {
  if (!box) return;
  const G = groups(), running = G.filter(g => g.ps.some(p => C.planLeft(p)) || (g.loans || []).length);
  const cs = [...new Set(running.map(g => g.L.country))];
  if (instC !== 'all' && !cs.includes(instC)) instC = 'all';
  const show = running.filter(g => instC === 'all' || g.L.country === instC);
  // totals per currency
  const tot = {}, per = {};
  let nPlans = 0, next = null;
  for (const g of show) for (const p of g.ps) { if (!C.planLeft(p)) continue; nPlans++; const c = g.L.cur; tot[c] = (tot[c] || 0) + (p.remaining ?? C.planLeft(p) * p.amt); per[c] = (per[c] || 0) + C.planMonthly(p); const d = C.planNext(p); if (d && (!next || d < next.d)) next = { d, t: g.L.name, a: money(p.amt, c) }; }
  for (const g of show) for (const l of g.loans || []) nPlans++;
  const curs = Object.keys(tot).sort((a, b) => (a === 'AED' ? -1 : b === 'AED' ? 1 : a.localeCompare(b)));
  const list = o => curs.length ? curs.map(c => `<b>${fmt0(o[c] || 0)}</b> <small>${c}</small>`).join('<br>') : '<b>0</b>';
  const sw = cs.length > 1 && C.gsw ? C.gsw([{ v: 'all', label: 'All' }].concat(cs.map(c => ({ v: c, label: `${flag(c)} ${esc(c === 'AE' ? 'UAE' : c === 'IN' ? 'India' : c)}` }))), instC, 'data-instc') : '';
  const body = show.map(g => {
    const L = g.L, act = g.ps.filter(p => C.planLeft(p)), done = g.ps.filter(p => !C.planLeft(p));
    const loans = (g.loans || []).map(l => `<button type="button" class="brow" data-go="d-loans"><span class="bn"><b>${esc(l.kind || 'Loan')}</b><span>Open the loan for EMI, interest and what's left</span></span><svg class="i go" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-chev"/></svg></button>`).join('');
    return `<div class="ip-group"><div class="ip-lh"><span class="bi">${esc((L.name || '?')[0])}</span><span class="bn"><b>${esc(L.name)}</b><span>${flag(L.country)} ${esc(cname(L.country))} · ${L.cat === 'emi' ? 'Bank EMI' : 'Pay later'} · ${act.length + (g.loans || []).length} running</span></span><button type="button" class="ghost small" data-iadd="${esc(L.id)}">Add</button></div>
      ${act.map(p => planCard(p, L)).join('')}${loans}
      ${done.length ? `<details class="acc-closed"><summary>Finished (${done.length})</summary>${done.map(p => planCard(p, L)).join('')}</details>` : ''}</div>`;
  }).join('');
  box.className = 'ip-page';
  box.innerHTML = `${sw ? `<div class="ip-sw">${sw}</div>` : ''}
    <div class="hcard ip-sum">
      <div><span class="l">Active plans</span><b>${nPlans}</b></div>
      <div><span class="l">Still to pay</span>${list(tot)}</div>
      <div><span class="l">About per month</span>${list(per)}</div>
      <div><span class="l">Next due</span><b>${next ? nice(next.d) : '–'}</b><span class="s">${next ? esc(next.t) + ' · ' + next.a : 'Nothing running'}</span></div>
    </div>
    ${body || '<div class="card"><p class="empty">No instalment plans yet. Add a card instalment, a loan or a pay-later plan from any bank or app you’ve added.</p></div>'}
    <button type="button" class="st-go" data-iadd="">+ Add an instalment plan</button>`;
};
document.addEventListener('click', e => {
  const s = e.target.closest('[data-instc]'); if (s) { instC = s.dataset.instc; try { localStorage.setItem('sc.instc', instC); } catch (er) {} C.renderAll(); return; }
  const b = e.target.closest('[data-ipay],[data-iunpay],[data-iedit],[data-idel]'); if (b) {
    const id = b.dataset.ipay || b.dataset.iunpay || b.dataset.iedit || b.dataset.idel, p = C.settings.plans.find(x => x.id === id); if (!p) return;
    if (b.dataset.ipay) p.paid = Math.min(p.n, p.paid + 1);
    else if (b.dataset.iunpay) p.paid = Math.max(0, p.paid - 1);
    else if (b.dataset.idel) { if (!confirm(`Delete “${p.name}”?`)) return; C.settings.plans = C.settings.plans.filter(x => x !== p); }
    else { openDlg(p); return; }
    C.persist([], true); C.renderAll(); return;
  }
  const a = e.target.closest('[data-iadd]'); if (a) openDlg(null, a.dataset.iadd);
});

/* ---------- add / edit ---------- */
let editId = null;
function lenderOptions() {
  const its = C.worldItems().filter(x => x.active && (x.cat === 'banks' || x.cat === 'cards' || x.cat === 'bnpl' || x.cat === 'emi'));
  const cs = [...new Set(its.map(x => x.country))];
  return cs.map(c => `<optgroup label="${flag(c)} ${esc(cname(c))}">${its.filter(x => x.country === c).map(x => `<option value="${esc(x.id)}">${esc(x.name + (x.id === 'bnpl:AE:Tabby' ? '' : x.ref && x.ref.last4 ? ' ••' + x.ref.last4 : '') + (x.cat === 'cards' && x.id !== 'bnpl:AE:Tabby' ? ' credit card' : ''))}</option>`).join('')}</optgroup>`).join('') + '<option value="__other">Another lender…</option>';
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
  if (old) C.settings.plans = C.settings.plans.map(x => x === old ? p : x); else C.settings.plans.push(p);
  C.persist([], true); $('ipDlg').close(); C.renderAll();
});
C.renderAll();
