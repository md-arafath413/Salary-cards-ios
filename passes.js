// Other cards: transport cards (nol…), shopping and loyalty cards, and government IDs, on Home.
// Numbers are hidden until you tap the eye. Cards with money on them (e.g. nol) also show under Accounts › Wallet.
const C = window.__core;
const { $, esc, fmt, nice, pd, today, iso } = C;
const flag = c => C.worldFlag ? C.worldFlag(c) : '';
const curOf = c => C.worldCurOf ? C.worldCurOf(c) : 'AED';
const KINDS = { transport: 'Transport card', loyalty: 'Shopping & loyalty', id: 'Government ID', other: 'Other card' };
const IDS = ['Emirates ID', 'Passport', 'Residence visa', 'Driving licence', 'Health insurance card', 'Aadhaar', 'PAN card', 'Labour card'];
const SUGGEST = { transport: ['nol', 'Hafilat', 'Oyster', 'Metro card'], loyalty: ['SHARE', 'Blue Rewards', 'Emirates Skywards', 'Lulu Happiness', 'Noon VIP', 'Amazon'], id: IDS, other: ['Gym', 'Library', 'Work ID'] };
const P = () => (C.settings.passes ||= []);
const daysTo = d => Math.round((pd(d) - today()) / 864e5);
const mask = n => { const s = String(n || ''); return s.length > 4 ? '•••• ' + s.slice(-4) : s; };

/* ---------- Code 128 (set B) barcode, drawn as SVG ---------- */
const C128 = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(' ');
function barcode(text) {
  const vals = [104]; for (const ch of String(text)) { const v = ch.charCodeAt(0) - 32; if (v < 0 || v > 94) return ''; vals.push(v); }
  vals.push(vals.reduce((a, v, i) => a + v * (i || 1), 0) % 103, 106);
  const W = vals.map(v => C128[v]).join(''); let x = 10, bars = '';
  [...W].forEach((w, i) => { if (i % 2 === 0) bars += `<rect x="${x}" y="0" width="${w}" height="60"/>`; x += +w; });
  return `<svg class="pass-bc" viewBox="0 0 ${x + 10} 60" preserveAspectRatio="none" aria-label="Barcode ${esc(text)}" role="img"><rect width="100%" height="60" fill="#fff"/><g fill="#000">${bars}</g></svg>`;
}
C.code128 = barcode;

/* ---------- lists ---------- */
const tile = p => {
  const exp = p.expiry ? daysTo(p.expiry) : null;
  const warn = exp != null && exp <= 60 ? `<span class="pass-warn ${exp < 0 ? 'neg' : ''}">${exp < 0 ? 'Expired' : `Expires in ${exp} day${exp === 1 ? '' : 's'}`}</span>` : '';
  return `<button type="button" class="pass-tile k-${esc(p.kind)}" data-pass="${esc(p.id)}" style="--pc:${esc(p.color || '#2a2f3a')}"><b>${esc(p.name)}</b><span class="pass-n">${esc(mask(p.number))}</span>${p.balance != null ? `<span class="pass-bal">${esc(p.cur || curOf(p.country))} ${C.fmtH(p.balance)}</span>` : warn}</button>`;
};
function renderPasses() {
  // Other cards live on Home, under Your accounts: they aren't bank cards
  const home = $('hubAccts') && $('hubAccts').closest('.hcard'); if (!home) return;
  let box = $('passBlock'); if (!box) { box = document.createElement('div'); box.id = 'passBlock'; box.className = 'hcard'; home.after(box); }
  const L = P();
  const grp = k => { const g = L.filter(p => p.kind === k); return g.length ? `<h3 class="acc-sub">${KINDS[k]}</h3><div class="pass-grid">${g.map(tile).join('')}</div>` : ''; };
  // none yet: one compact row instead of a big empty card
  if (!L.length) { box.innerHTML = C.ui.row('type="button" data-passadd=""', '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-card"/></svg>', 'Other cards', 'Nol, loyalty cards, IDs', ''); return; }
  box.innerHTML = `<h2 class="hc-h">Other cards</h2>${Object.keys(KINDS).map(grp).join('')}
    <button type="button" class="ghost small" data-passadd="" style="margin-top:8px">Add other card</button>`;
}
// Accounts › Wallet: cards that hold money
C.passRows = c => P().filter(p => (p.country || 'AE') === c && p.balance != null).map(p => `<button class="brow" data-pass="${esc(p.id)}"><span class="bi">${C.ui.ic('bills', -1, p.name)}</span><span class="bn"><b>${esc(p.name)}</b><span>${esc(KINDS[p.kind] || 'Card')}${p.balAsOf ? ' · updated ' + nice(p.balAsOf) : ''}</span></span><span class="bv">${C.ui.amount(p.balance, p.cur || curOf(c))}</span><svg class="i go" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-chev"/></svg></button>`).join('');
// Home › Coming up: IDs and cards expiring soon
const passDue = days => P().filter(p => p.expiry && daysTo(p.expiry) <= days).map(p => ({ pass: p.id, date: p.expiry, what: `${p.name} ${daysTo(p.expiry) < 0 ? 'expired' : 'expires'}`, late: daysTo(p.expiry) < 0, cur: 'AED' }));

/* ---------- view a card ---------- */
let cur = null, shown = false;
function openPass(id) {
  cur = P().find(p => p.id === id); if (!cur) return; shown = false; paintPass(); $('passDlg').showModal();
}
function paintPass() {
  const p = cur, exp = p.expiry ? daysTo(p.expiry) : null;
  $('passT').textContent = p.name;
  $('passBody').innerHTML = `<div class="pass-big" style="--pc:${esc(p.color || '#2a2f3a')}"><span class="pass-k">${esc(KINDS[p.kind] || 'Card')}${p.country ? ' · ' + flag(p.country) : ''}</span><b>${esc(p.name)}</b>${p.holder ? `<span>${esc(p.holder)}</span>` : ''}</div>
    ${p.number ? `<div class="pass-num"><span id="passNum">${esc(shown ? p.number : mask(p.number))}</span><button type="button" class="ib" id="passEye" aria-label="${shown ? 'Hide' : 'Show'} number"><svg class="i" viewBox="0 0 24 24"><use href="#i-eye"/></svg></button><button type="button" class="ib" id="passCopy" aria-label="Copy number"><svg class="i" viewBox="0 0 24 24"><use href="#i-copy"/></svg></button></div>` : ''}
    ${p.code === 'code128' && p.number && shown ? barcode(p.number) : p.code === 'code128' && p.number ? '<p class="sub">Tap the eye to show the barcode.</p>' : ''}
    ${p.balance != null ? `<div class="cc2-l">Balance</div><div class="cc2-n">${esc(p.cur || curOf(p.country))} ${C.fmtH(p.balance)}</div><div class="row2"><div><input id="passBalIn" type="text" inputmode="decimal" placeholder="New balance"></div><div><button type="button" id="passBalSet">Update</button></div></div>` : ''}
    ${p.expiry ? `<p class="${exp != null && exp <= 30 ? 'neg' : 'sub'}" style="margin:10px 0 0">${exp < 0 ? 'Expired on' : 'Expires on'} ${nice(p.expiry)}${exp >= 0 ? ` · in ${exp} day${exp === 1 ? '' : 's'}` : ''}</p>` : ''}
    ${p.note ? `<p class="sub">${esc(p.note)}</p>` : ''}
    <div class="row" style="margin-top:14px"><button type="button" class="ghost small" data-passedit="${esc(p.id)}">Edit</button><button type="button" class="ghost small" id="passDel">Delete</button></div>`;
}
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-pass]'); if (t && !e.target.closest('#passDlg')) { openPass(t.dataset.pass); return; }
  if (e.target.closest('#passEye')) { shown = !shown; paintPass(); return; }
  if (e.target.closest('#passCopy') && cur) { navigator.clipboard && navigator.clipboard.writeText(cur.number).then(() => window.liquidCopy ? window.liquidCopy(e.target.closest('#passCopy')) : 0).catch(() => {}); return; }
  if (e.target.id === 'passBalSet' && cur) { const n = parseFloat(String($('passBalIn').value).replace(/[^\d.-]/g, '')); if (!isFinite(n)) return; cur.balance = n; cur.balAsOf = iso(new Date()); C.persist([], true); C.renderAll(); paintPass(); return; }
  if (e.target.id === 'passDel' && cur) { if (!(await C.ask(`Remove ${cur.name}?`, 'Remove', true))) return; C.settings.passes = P().filter(p => p !== cur); C.persist([], true); $('passDlg').close(); C.renderAll(); return; }
  const ed = e.target.closest('[data-passedit]'); if (ed) { $('passDlg').close(); openEdit(P().find(p => p.id === ed.dataset.passedit)); return; }
  const ad = e.target.closest('[data-passadd]'); if (ad) openEdit(null, ad.dataset.passadd);
});
$('passX').addEventListener('click', () => $('passDlg').close());

/* ---------- add / edit: a card form (its card face on top, following what you type) ---------- */
const KIND = [['transport', 'Transport'], ['loyalty', 'Loyalty'], ['id', 'ID'], ['other', 'Other']];
async function openEdit(p, kind) {
  const old = p || null, cs = C.worldCountriesForSheet ? C.worldCountriesForSheet() : ['AE', 'IN'];
  const last = n => String(n || '').replace(/\s/g, '').slice(-4);
  const v = await C.sheet({ title: p ? 'Edit card' : 'Add to wallet', text: 'A card that isn’t money: transport, loyalty or ID', ok: p ? 'Save' : 'Add',
    top: v => C.formTop.card({ bank: v.name || 'Card name', kind: (KIND.find(k => k[0] === v.kind) || KIND[3])[1], last4: last(v.number), line: v.expiry ? 'Expires ' + C.nice(v.expiry) : '' }),
    fields: [{ id: 'kind', label: 'Kind', value: p ? p.kind : kind || 'transport', options: KIND },
      { id: 'name', label: 'Name', value: p ? p.name || '' : '', placeholder: 'nol, SHARE, Emirates ID', suggest: Object.values(SUGGEST).flat() },
      { id: 'number', label: 'Card or ID number', value: p ? p.number || '' : '', attrs: 'autocapitalize="characters"' },
      { id: 'expiry', label: 'Expires', type: 'date', quick: false, value: p ? p.expiry || '' : '' },
      { id: 'balance', label: 'Balance', mode: 'amount', value: p && p.balance != null ? p.balance : '', when: v => v.kind !== 'id', more: 1 },
      { id: 'holder', label: 'Name on it', value: p ? p.holder || '' : '', more: 1 },
      { id: 'country', label: 'Country', value: p ? p.country || 'AE' : 'AE', dflt: 'AE', options: cs.map(c => [c, `${flag(c)} ${C.countryName ? C.countryName(c) : c}`]), more: 1 },
      { id: 'code', label: 'At the till', value: p ? p.code || 'none' : 'none', dflt: 'none', options: [['none', 'Number'], ['code128', 'Barcode']], when: v => v.kind !== 'id', more: 1 },
      { id: 'color', label: 'Colour', type: 'color', value: p ? p.color || '#2a2f3a' : '#2a2f3a', dflt: '#2a2f3a', more: 1 },
      { id: 'note', label: 'Note', value: p ? p.note || '' : '', more: 1 }],
    say: v => v.expiry ? (v.kind === 'id' ? 'Pocket reminds you 30 days before it expires.' : 'Pocket reminds you before it expires.') : '',
    check: v => !v.name.trim() ? 'Give the card a name.' : '' });
  if (!v) return;
  const k = v.kind, bal = parseFloat(String(v.balance).replace(/[^\d.-]/g, ''));
  const n = { ...(old || {}), id: old ? old.id : 'pw' + Date.now().toString(36), kind: k, name: v.name.trim(), number: v.number.trim(), holder: v.holder.trim(), expiry: v.expiry, note: v.note.trim(), country: v.country, cur: curOf(v.country), code: k === 'id' ? 'none' : v.code, color: v.color };
  if (k !== 'id' && isFinite(bal)) { if (!old || old.balance !== bal) n.balAsOf = iso(new Date()); n.balance = bal; } else delete n.balance;
  if (old) C.settings.passes = P().map(x => x === old ? n : x); else P().push(n);
  C.persist([], true); C.renderAll();
}

const prev = C.renderWorld; C.renderWorld = () => { if (prev) prev(); renderPasses(); };
C.addReminders('passes', passDue); // card expiry dates, into the one reminder list
C.renderAll();
