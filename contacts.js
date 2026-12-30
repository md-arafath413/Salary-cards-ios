/* Pocket · Contacts (tasks 07 + 08, look agreed 21 Dec): the numbers that matter for money and help — family, emergency,
   bank, insurance, services. Every number is kept in full international form (+<code><number>), so Call and WhatsApp
   work from any phone. Actions: Call (tel:), WhatsApp (wa.me, digits only), Email (mailto:, only when saved), Copy.
   Data: settings.contacts = [{ id, name, cc, phone, email, type, note }] — kept with your data, never in the app's code. */
const C = window.__core;
const { esc } = C;
const S = () => C.settings.contacts || []; // read only: the list is added to your data with the first contact you save
const save = () => C.persist([], true);
// country dialling codes: the countries people in Pocket use most; any other code can be typed with +
export const DIAL = { IN: '91', AE: '971', SA: '966', QA: '974', OM: '968', KW: '965', BH: '973', US: '1', GB: '44', SG: '65', MY: '60', LK: '94', PK: '92', BD: '880', NP: '977', PH: '63' };
const TYPES = { family: ['Family', 'user', '#7c6cf0'], emergency: ['Emergency', 'plus', '#e05d5d'], bank: ['Bank', 'bank', '#3b82f6'], insurance: ['Insurance', 'key', '#d98b2b'], service: ['Service', 'phone', '#2f9e8f'] };
const FILTERS = [['all', 'All'], ['family', 'Family'], ['emergency', 'Emergency'], ['services', 'Services']];
// one number, one form: "+971 50 123 4567" or "050 1234567" with the UAE picked → "+971501234567"
export function fullNumber(raw, cc) {
  let d = String(raw || '').replace(/[^\d+]/g, '');
  if (d.startsWith('+')) return '+' + d.slice(1).replace(/\D/g, '');
  if (d.startsWith('00')) return '+' + d.slice(2);
  d = d.replace(/^0+/, ''); return d ? `+${DIAL[cc] || ''}${d}` : '';
}
{ // made-up numbers
  console.assert(fullNumber('050 123 4567', 'AE') === '+971501234567' && fullNumber('+91 98765 43210', 'AE') === '+919876543210' && fullNumber('0091 98765 43210', 'IN') === '+919876543210', 'contact numbers');
}
const links = c => ({ call: `tel:${c.phone}`, wa: `https://wa.me/${c.phone.replace(/\D/g, '')}`, mail: c.email ? `mailto:${c.email}` : '' });
const tileOf = t => { const [, ic, col] = TYPES[t] || TYPES.service; return `<span class="tbx-ic" style="--c:${col}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${ic}"/></svg></span>`; };

const view = C.addView('contacts', 'Contacts', true, paint);
let filter = 'all', q = '', editing = null, openId = null;
function paint() {
  const E = editing;
  if (E) {
    const chip = (k, [l]) => `<button type="button" role="radio" aria-checked="${E.type === k}" data-ctype="${k}">${l}</button>`;
    view.innerHTML = `<div class="card ct-form"><h3 class="gd-h">${E.id ? 'Edit contact' : 'Add contact'}</h3>
      <label class="ct-f"><span>Name</span><input data-ctf="name" value="${esc(E.name)}" autocomplete="off" placeholder="Needed"></label>
      <label class="ct-f"><span>Phone</span><span class="ct-ph"><select data-ctf="cc" aria-label="Country code">${Object.entries(DIAL).map(([c, d]) => `<option value="${c}"${c === E.cc ? ' selected' : ''}>${c} +${d}</option>`).join('')}</select><input data-ctf="phone" value="${esc(E.phone)}" type="tel" inputmode="tel" autocomplete="off" placeholder="Number"></span></label>
      <label class="ct-f"><span>Email</span><input data-ctf="email" value="${esc(E.email || '')}" type="email" inputmode="email" autocomplete="off" placeholder="Optional"></label>
      <div class="ct-f"><span>Type</span><div class="seg ct-types" role="radiogroup" aria-label="Type">${Object.entries(TYPES).map(([k, v]) => chip(k, v)).join('')}</div></div>
      <label class="ct-f"><span>Note</span><input data-ctf="note" value="${esc(E.note || '')}" autocomplete="off" placeholder="Optional"></label>
      <div class="gd-btns"><button type="button" class="primary" data-ctok="1">Save</button><button type="button" class="ghost" data-ctno="1">Cancel</button>${E.id ? `<button type="button" class="ghost" data-ctdel="${esc(E.id)}">Remove</button>` : ''}</div></div>`;
    return;
  }
  const L = S().filter(c => (filter === 'all' || (filter === 'services' ? ['bank', 'insurance', 'service'].includes(c.type) : c.type === filter))
    && (!q || `${c.name} ${c.phone} ${c.note || ''}`.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => a.name.localeCompare(b.name));
  const row = c => { const l = links(c), open = openId === c.id;
    return `<div class="ct-row${open ? ' on' : ''}"><button type="button" class="ct-main" data-ctopen="${esc(c.id)}" aria-expanded="${open}">${tileOf(c.type)}<span class="ct-t"><b>${esc(c.name)}</b><span>${esc((TYPES[c.type] || TYPES.service)[0])} · ${esc(c.phone)}</span></span></button>
      ${open ? `<div class="ct-acts"><a class="ct-a" href="${esc(l.call)}">Call</a><a class="ct-a" href="${esc(l.wa)}" target="_blank" rel="noopener">WhatsApp</a>${l.mail ? `<a class="ct-a" href="${esc(l.mail)}">Email</a>` : ''}<button type="button" class="ct-a" data-ctcopy="${esc(c.phone)}">Copy</button><button type="button" class="ct-a" data-cted="${esc(c.id)}">Edit</button></div>${c.note ? `<p class="sub ct-note">${esc(c.note)}</p>` : ''}` : ''}</div>`; };
  view.innerHTML = `<div class="ct-top"><input type="search" id="ctQ" value="${esc(q)}" placeholder="Search contacts" aria-label="Search contacts" autocomplete="off"><button type="button" class="primary" data-ctadd="1">Add</button></div>
    <div class="seg ct-filter" role="radiogroup" aria-label="Show">${FILTERS.map(([k, l]) => `<button type="button" role="radio" aria-checked="${filter === k}" data-ctfil="${k}">${l}</button>`).join('')}</div>
    <div class="card list">${L.length ? L.map(row).join('') : `<p class="sub" style="margin:0">${S().length ? 'No contacts here.' : 'Keep the numbers you need for money and help: family, emergency, your bank, insurance.'}</p>`}</div>`;
}
view.addEventListener('input', e => {
  if (e.target.id === 'ctQ') { q = e.target.value; const at = e.target.selectionStart; paint(); const f = view.querySelector('#ctQ'); f.focus(); f.setSelectionRange(at, at); return; }
  const k = e.target.dataset.ctf; if (k && editing) editing[k] = e.target.value;
});
view.addEventListener('click', async e => {
  const b = e.target.closest('[data-ctadd],[data-ctfil],[data-ctopen],[data-cted],[data-ctok],[data-ctno],[data-ctdel],[data-ctype],[data-ctcopy]'); if (!b) return; const d = b.dataset;
  if (d.ctadd) editing = { name: '', cc: (C.worldCountries && C.worldCountries()[0]) || 'AE', phone: '', email: '', type: 'family', note: '' };
  else if (d.ctfil) filter = d.ctfil; else if (d.ctopen) openId = openId === d.ctopen ? null : d.ctopen;
  else if (d.cted) { const c = S().find(x => x.id === d.cted); editing = { ...c, cc: c.cc || 'AE' }; }
  else if (d.ctno) editing = null; else if (d.ctype) editing.type = d.ctype;
  else if (d.ctdel) { C.settings.contacts = S().filter(c => c.id !== d.ctdel); editing = null; save(); }
  else if (d.ctcopy) { try { await navigator.clipboard.writeText(d.ctcopy); b.textContent = 'Copied'; } catch (er) { b.textContent = 'Copy failed'; } return; }
  else if (d.ctok) {
    const E = editing, phone = fullNumber(E.phone, E.cc);
    if (!E.name.trim()) { const f = view.querySelector('[data-ctf=name]'); f.setAttribute('aria-invalid', 'true'); return f.focus(); }
    if (phone.replace(/\D/g, '').length < 7) { const f = view.querySelector('[data-ctf=phone]'); f.setAttribute('aria-invalid', 'true'); return f.focus(); }
    const x = { id: E.id || 'ct' + Date.now().toString(36), name: E.name.trim(), cc: E.cc, phone, email: String(E.email || '').trim(), type: E.type, note: String(E.note || '').trim() };
    const L = (C.settings.contacts ||= []), i = L.findIndex(c => c.id === x.id); if (i >= 0) L[i] = x; else L.push(x); editing = null; openId = x.id; save();
  }
  paint();
});
view.addEventListener('change', e => { if (e.target.dataset.ctf === 'cc' && editing) editing.cc = e.target.value; });
document.head.insertAdjacentHTML('beforeend', `<style>
.ct-top{display:flex;gap:8px;margin-bottom:10px}.ct-top input{flex:1;min-width:0}.ct-top button{flex:none;padding:0 18px}
.ct-filter{margin-bottom:10px}
.ct-row{border-top:1px solid var(--line)}.ct-row:first-child{border-top:0}
.ct-main{display:flex;align-items:center;gap:12px;width:100%;padding:10px 0;background:none!important;box-shadow:none!important;color:inherit;text-align:left;min-height:56px}
.ct-t{flex:1;min-width:0;display:flex;flex-direction:column}.ct-t b{font-weight:500}.ct-t span{font-size:13px;color:var(--mute)}
.ct-acts{display:flex;flex-wrap:wrap;gap:6px;padding:0 0 10px 52px}.ct-a{display:inline-flex;align-items:center;min-height:36px;padding:0 12px;border-radius:18px;background:var(--fill);color:var(--ink);font-size:14px;font-weight:500;text-decoration:none;border:0}
.ct-note{margin:0 0 10px 52px;font-size:13px}
.ct-form .ct-f{display:flex;flex-direction:column;gap:4px;padding:6px 0}.ct-f>span:first-child{font-size:13px;color:var(--mute)}.ct-ph{display:flex;gap:6px}.ct-ph select{flex:none;width:110px}.ct-ph input{flex:1;min-width:0}
.ct-types{flex-wrap:wrap}
#v-contacts .gd-btns{display:flex;gap:8px;margin-top:12px}#v-contacts .gd-btns button{flex:1}#v-contacts .gd-h{font:500 16px var(--font);margin:0 0 6px}
</style>`);
