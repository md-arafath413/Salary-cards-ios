/* Pocket · Mobile plans (his idea, 21 Dec): each SIM's plan end date, a reminder to recharge before it ends, and a
   second one before incoming SMS stops (bank OTPs stop with it). How long incoming SMS keeps working after a plan
   ends differs by operator, so it's a number of days he sets per SIM and always shown as "about".
   A payment to the operator for the plan's price, near the end date, from any place in Pocket (the shared paidBy
   matcher), counts as the recharge: the end date moves on by itself. Done on the reminder does the same by hand.
   Any user, any operator, any country. Data: settings.sims = [{ id, name, country, price, days, ends, sms, before, auto }] */
const C = window.__core;
const { esc } = C;
const n = v => { const x = parseFloat(String(v ?? '').replace(/,/g, '')); return Number.isFinite(x) ? x : 0; };
// local dates only (the shared iso): toISOString would give the day before for anyone east of UTC (Dubai, India)
const ymd = C.iso;
const addDays = (d, k) => { const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + k); return ymd(x); };
const todayIso = () => ymd(new Date());
const curOf = c => (C.worldCurOf ? C.worldCurOf(c) : c === 'IN' ? 'INR' : 'AED');
const S = () => (C.settings.sims ||= []);
const save = () => C.persist([], true);

/* Where a plan stands now: each recharge payment found near the end date moves it on by the plan's days. A recharge
   before the end is added on top; one after it starts from the day it was paid. */
export function planNow(sim, find) {
  let ends = sim.ends; const used = [];
  for (let k = 0; k < 24 && ends && !sim.auto; k++) {
    const hit = (find({ name: sim.name, amt: n(sim.price), cur: curOf(sim.country), date: ends, days: 10 }) || []).find(x => !used.includes(x.t.id));
    if (!hit || !n(sim.price) || !n(sim.days)) break;
    used.push(hit.t.id); ends = addDays(hit.t.date > ends ? hit.t.date : ends, n(sim.days));
  }
  return { ends, smsEnds: ends && sim.sms !== '' && sim.sms != null ? addDays(ends, n(sim.sms)) : '', paid: used.length };
}
{ // made-up plan: 28 days for 299, ends 1 Mar; a 299 payment to the operator on 27 Feb moves it to 29 Mar; SMS 7 days after
  const P = planNow({ name: 'Jio', price: 299, days: 28, ends: '2026-03-01', sms: 7, country: 'IN' }, o => o.date === '2026-03-01' ? [{ t: { id: 'r1', date: '2026-02-27' } }] : []);
  console.assert(P.ends === '2026-03-29' && P.smsEnds === '2026-04-05' && P.paid === 1, 'sim plan');
}
const now = s => planNow(s, o => C.paidBy ? C.paidBy(o) : []);
const daysLeft = d => Math.round((new Date(d + 'T00:00:00') - new Date(todayIso() + 'T00:00:00')) / 864e5);

// into the one reminder list: recharge before the plan ends, and before incoming SMS stops; Done = recharged
C.addReminders('sims', days => S().filter(s => !s.auto && s.ends).flatMap(s => {
  const P = now(s), out = [], done = () => { const x = S().find(y => y.id === s.id); if (x) { x.ends = addDays(P.ends, n(x.days) || 30); } };
  const due = daysLeft(P.ends), before = n(s.before ?? 3);
  if (due <= Math.max(before, 0) && due <= days) out.push({ date: P.ends, what: `Recharge ${s.name}`, amt: n(s.price) || null, cur: curOf(s.country), late: due < 0, cat: 'mobile', onDone: done });
  if (P.smsEnds && due < 0 && daysLeft(P.smsEnds) <= days) out.push({ date: P.smsEnds, what: `${s.name}: incoming SMS stops`, cur: curOf(s.country), late: daysLeft(P.smsEnds) < 0, cat: 'mobile', onDone: done });
  return out;
}));

/* ---------- the page ---------- */
const view = C.addView('sims', 'Mobile plans', true, paint);
let editing = null; // the SIM being added or changed
const COUNTRIES = () => { const L = (C.worldCountries ? C.worldCountries() : []).slice(); for (const c of ['IN', 'AE']) if (!L.includes(c)) L.push(c); return L; };
function paint() {
  const L = S(), nice = C.nice;
  const card = s => {
    const P = now(s), left = P.ends ? daysLeft(P.ends) : null, cur = curOf(s.country);
    const state = s.auto ? 'Renews by itself' : left == null ? 'Add the end date' : left < 0 ? `Ended ${nice(P.ends)}` : left === 0 ? 'Ends today' : `${left} day${left === 1 ? '' : 's'} left`;
    return `<div class="card sim-c"><div class="sim-h"><span class="sim-ic">${C.ui.ic('mobile', -1, s.name)}</span><span class="sim-t"><b>${esc(s.name)}</b><span>${esc(C.countryLabel ? C.countryLabel(s.country) : s.country)}${n(s.price) ? ' · ' + C.ui.money(n(s.price), cur, { show: true }) + (n(s.days) ? ` for ${n(s.days)} days` : '') : ''}</span></span>
        <b class="sim-n${left != null && left < 0 && !s.auto ? ' neg' : ''}">${state}</b></div>
      ${!s.auto && P.ends ? `<div class="gd-l"><span>Plan ends</span><b>${nice(P.ends)}</b></div>${P.smsEnds ? `<div class="gd-l"><span>Incoming SMS stops</span><b>about ${nice(P.smsEnds)}</b></div>` : ''}` : ''}
      ${P.paid ? `<p class="sub" style="margin:4px 0 0">${P.paid === 1 ? 'A recharge payment' : P.paid + ' recharge payments'} found in your payments</p>` : ''}
      <div class="gd-btns">${s.auto ? '' : `<button type="button" class="primary" data-simdone="${esc(s.id)}">Recharged</button>`}<button type="button" class="ghost" data-simed="${esc(s.id)}">Edit</button></div></div>`;
  };
  const E = editing, f = (k, label, v, attrs = '') => `<label class="gd-in"><span>${label}</span><span class="gd-f"><input data-simf="${k}" value="${esc(v ?? '')}" ${attrs}></span></label>`;
  const form = E ? `<div class="card"><h3 class="gd-h">${E.isNew ? 'Add a SIM' : 'Edit ' + esc(E.name)}</h3>
      ${f('name', 'Operator or name', E.name, 'type="text" placeholder="Jio, du, Etisalat" autocomplete="off"')}
      <label class="gd-in"><span>Country</span><select data-simf="country">${COUNTRIES().map(c => `<option value="${c}"${c === E.country ? ' selected' : ''}>${C.countryLabel ? C.countryLabel(c) : c}</option>`).join('')}</select></label>
      <label class="gd-in gd-rd"><input type="checkbox" data-simf="auto"${E.auto ? ' checked' : ''}> Renews by itself (postpaid or auto-pay)</label>
      ${E.auto ? '' : `${f('price', `Plan price (${curOf(E.country)})`, E.price, 'type="text" inputmode="decimal"')}${f('days', 'Plan days', E.days, 'type="text" inputmode="numeric" placeholder="28"')}
      ${f('ends', 'Plan ends', E.ends, 'type="date"')}${f('before', 'Remind me, days before', E.before ?? 3, 'type="text" inputmode="numeric"')}
      ${f('sms', 'Incoming SMS stops, days after', E.sms ?? 7, 'type="text" inputmode="numeric"')}
      <p class="sub" style="margin:2px 0 0">Operators differ: set the days yours gives. Pocket shows it as “about”.</p>`}
      <div class="gd-btns"><button type="button" class="primary" data-simok="1">Save</button><button type="button" class="ghost" data-simno="1">Cancel</button>${E.isNew ? '' : `<button type="button" class="ghost" data-simdel="${esc(E.id)}" aria-label="Remove ${esc(E.name)}">Remove</button>`}</div></div>` : '';
  view.innerHTML = (L.length ? L.map(card).join('') : E ? '' : `<div class="card"><p class="sub">Add your SIMs to be reminded before a plan ends and before incoming SMS stops.</p></div>`)
    + form + (E ? '' : `<div class="gd-btns"><button type="button" class="ghost" data-simadd="1">Add a SIM</button></div>`);
}
view.addEventListener('input', e => { const k = e.target.dataset.simf; if (k && editing && k !== 'auto') editing[k] = e.target.value; });
view.addEventListener('change', e => { const k = e.target.dataset.simf; if (!k || !editing) return; editing[k] = k === 'auto' ? e.target.checked : e.target.value; if (k === 'auto' || k === 'country') paint(); });
view.addEventListener('click', e => {
  const b = e.target.closest('[data-simadd],[data-simed],[data-simok],[data-simno],[data-simdel],[data-simdone]'); if (!b) return; const d = b.dataset;
  if (d.simadd) editing = { isNew: true, name: '', country: 'IN', price: '', days: '28', ends: '', before: 3, sms: 7, auto: false };
  else if (d.simed) editing = { ...S().find(s => s.id === d.simed) };
  else if (d.simno) editing = null;
  else if (d.simdel) { C.settings.sims = S().filter(s => s.id !== d.simdel); editing = null; save(); }
  else if (d.simdone) { const s = S().find(x => x.id === d.simdone), P = now(s); s.ends = addDays(P.ends || todayIso(), n(s.days) || 30); save(); }
  else if (d.simok) {
    const E = editing; if (!String(E.name).trim()) { const f = view.querySelector('[data-simf=name]'); f.setAttribute('aria-invalid', 'true'); return f.focus(); }
    if (!E.auto && !E.ends) { const f = view.querySelector('[data-simf=ends]'); f.setAttribute('aria-invalid', 'true'); return f.focus(); }
    const x = { id: E.id || 'sim' + Date.now().toString(36), name: String(E.name).trim(), country: E.country, auto: !!E.auto, price: n(E.price), days: n(E.days), ends: E.ends || '', before: n(E.before), sms: E.sms === '' ? '' : n(E.sms) };
    const L = S(), i = L.findIndex(s => s.id === x.id); if (i >= 0) L[i] = x; else L.push(x); editing = null; save();
  }
  paint();
});
document.head.insertAdjacentHTML('beforeend', `<style>
#v-sims .card{margin-bottom:10px}#v-sims>.gd-btns{margin:4px 0 0}
.sim-h{display:flex;align-items:center;gap:12px}.sim-t{flex:1;min-width:0;display:flex;flex-direction:column}.sim-t span{font-size:13px;color:var(--mute)}.sim-n{font-size:15px;white-space:nowrap}
#v-sims .gd-l{display:flex;justify-content:space-between;padding:6px 0;font-size:14px}#v-sims .gd-l span{color:var(--sub)}
#v-sims .gd-in{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 0}#v-sims .gd-in input:not([type=checkbox]){width:150px;text-align:right}#v-sims .gd-rd{justify-content:flex-start}
#v-sims .gd-btns{display:flex;gap:8px;margin-top:12px}#v-sims .gd-btns button{flex:1}#v-sims .gd-h{font:600 16px var(--font);margin:0 0 6px}
</style>`);
