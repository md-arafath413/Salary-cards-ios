// Cards & documents: IDs, residency and work papers, insurance, vehicles, transport and loyalty cards, memberships —
// one stack (the shared card stack, stack.js), + to add, the edit icon to change the open card (the one shared form, C.sheet).
// Sensitive numbers and card photos are kept in the vault (vault.js: encrypted on the device, your account only); the list
// (settings.passes) keeps only what is safe to sync and back up: type, names, dates, the last 4 digits.
const C = window.__core;
const { $, esc, nice, pd, today, iso } = C;
const flag = c => C.worldFlag ? C.worldFlag(c) : '';
const curOf = c => C.worldCurOf ? C.worldCurOf(c) : 'AED';
const V = () => window.__vault;
const P = () => (C.settings.passes ||= []);
const daysTo = d => Math.round((pd(d) - today()) / 864e5);
const four = s => String(s || '').replace(/[^0-9A-Za-z]/g, '').slice(-4);
const I = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${n}"/></svg>`;

/* ---------- number checks: a warning, never a block (old cards and new formats still save) ---------- */
const luhn = d => { let a = 0; [...d].reverse().forEach((x, i) => { let n = +x; if (i % 2) { n *= 2; if (n > 9) n -= 9; } a += n; }); return a % 10 === 0; };
const VD = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
const VP = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
const verhoeff = d => { let c = 0; [...d].reverse().forEach((x, i) => { c = VD[c][VP[i % 8][+x]]; }); return c === 0; };
const CHECK = {
  eid: s => { const d = s.replace(/\D/g, ''); return !d ? '' : d.length !== 15 ? `An Emirates ID has 15 digits (this has ${d.length}).` : !d.startsWith('784') ? 'An Emirates ID starts with 784.' : luhn(d) ? '' : 'One digit may be wrong: the last digit doesn’t match.'; },
  aadhaar: s => { const d = s.replace(/\D/g, ''); return !d ? '' : d.length !== 12 ? `An Aadhaar number has 12 digits (this has ${d.length}).` : /^[01]/.test(d) ? 'An Aadhaar number never starts with 0 or 1.' : verhoeff(d) ? '' : 'One digit may be wrong: the last digit doesn’t match.'; },
  pan: s => { const p = s.toUpperCase().replace(/\s/g, ''); return !p || /^[A-Z]{5}\d{4}[A-Z]$/.test(p) ? '' : 'A PAN is 5 letters, 4 digits and 1 letter.'; },
  epic: s => { const p = s.toUpperCase().replace(/\s/g, ''); return !p || /^[A-Z]{3}\d{7}$/.test(p) ? '' : 'Most voter IDs are 3 letters and 7 digits; older cards can differ.'; }
};
{ // made-up numbers, checked once
  console.assert(!CHECK.eid('784-1990-1234567-1') && CHECK.eid('784-1990-1234567-2') && !CHECK.aadhaar('2341 2341 2346') && CHECK.aadhaar('2341 2341 2347') && !CHECK.pan('ABCDE1234F') && CHECK.pan('ABCD1234F'), 'card number checks');
}

/* ---------- the one list of card types: group, its own fields, which are secret (kept in the vault) ---------- */
// field: [id, label, kind] kind: '' text, 'd' date, 's' secret text (vault), 'n' number in plain (transport/loyalty), 'a' amount
const GROUPS = { id: ['Identity', 'user', '#2f5fa8'], res: ['Residency & work', 'globe', '#1f6f6a'], ins: ['Insurance', 'shield', '#1f7a5c'], veh: ['Vehicle', 'car', '#5a46a8'],
  tr: ['Transport', 'bus', '#1d6fa0'], loy: ['Loyalty', 'bag', '#a0602a'], mem: ['Membership', 'flag', '#55607a'], oth: ['Other', 'card', '#4a5568'] };
const TYPES = {
  eid: { g: 'id', n: 'Emirates ID', c: 'AE', main: 'eid', chk: 'eid', rem: 60, f: [['eid', 'ID number', 's'], ['nat', 'Nationality', '']] },
  passport: { g: 'id', n: 'Passport', main: 'passno', rem: 180, f: [['passno', 'Passport number', 's'], ['nat', 'Nationality', '']] },
  dl: { g: 'id', n: 'Driving licence', main: 'dlno', rem: 30, f: [['dlno', 'Licence number', 's']] },
  aadhaar: { g: 'id', n: 'Aadhaar', c: 'IN', main: 'aadhaar', chk: 'aadhaar', noexp: 1, f: [['aadhaar', 'Aadhaar number', 's']] },
  pan: { g: 'id', n: 'PAN card', c: 'IN', main: 'pan', chk: 'pan', noexp: 1, f: [['pan', 'PAN', 's']] },
  voter: { g: 'id', n: 'Voter ID', c: 'IN', main: 'epic', chk: 'epic', noexp: 1, f: [['epic', 'EPIC number', 's'], ['seat', 'Constituency', '']] },
  visa: { g: 'res', n: 'Residence visa', c: 'AE', main: 'vfile', rem: 60, f: [['vfile', 'File number', 's'], ['vuid', 'UID number', 's'], ['sponsor', 'Sponsor', '']] },
  labour: { g: 'res', n: 'Labour contract', c: 'AE', main: 'cno', rem: 60, exp: 'Ends', f: [['cno', 'Contract number', 's'], ['employer', 'Employer', ''], ['start', 'Starts', 'd']] },
  medins: { g: 'ins', n: 'Medical insurance', main: 'memno', rem: 30, f: [['insurer', 'Insurer', ''], ['policy', 'Policy number', 's'], ['memno', 'Member number', 's'], ['network', 'Network', '']] },
  vehicle: { g: 'veh', n: 'Vehicle', main: 'chassis', rem: 30, exp: 'Registration expires', f: [['plate', 'Plate', ''], ['chassis', 'Chassis number', 's'], ['insurer', 'Insurer', ''], ['policy', 'Policy number', 's'], ['insexp', 'Insurance expires', 'd']] },
  transport: { g: 'tr', n: 'Transport card', main: 'cardno', noexp: 0, bal: 1, f: [['cardno', 'Card number', 'n']] },
  loyalty: { g: 'loy', n: 'Loyalty card', main: 'cardno', bal: 1, code: 1, f: [['cardno', 'Card number', 'n']] },
  member: { g: 'mem', n: 'Membership', main: 'memno', f: [['org', 'Party, club or group', ''], ['memno', 'Member number', 's'], ['since', 'Member since', '']] },
  other: { g: 'oth', n: 'Other card', main: 'num', f: [['num', 'Number', 's']] }
};
const tOf = p => TYPES[p.type] || TYPES.other;
const titleOf = p => p.name || (p.type === 'member' && p.org) || (p.type === 'vehicle' && p.plate ? `Car · ${p.plate}` : tOf(p).n);
const secretIds = t => (TYPES[t] || TYPES.other).f.filter(f => f[2] === 's').map(f => f[0]);
const FIELD_IDS = [...new Set(Object.values(TYPES).flatMap(t => t.f.map(f => f[0])))];

/* ---------- cards saved by an older Pocket: their kind and number move to the new types, once, nothing dropped ---------- */
const OLD_ID = [[/emirates\s*id/i, 'eid'], [/passport/i, 'passport'], [/visa/i, 'visa'], [/driv/i, 'dl'], [/health|medical|insurance/i, 'medins'], [/aadh?aa?r/i, 'aadhaar'],
  [/\bpan\b/i, 'pan'], [/labou?r/i, 'labour'], [/voter|epic/i, 'voter']];
const plainMain = t => t.f.find(f => f[0] === t.main)[2] === 'n';
function upgrade(p) { // one card in the old shape → the new one (its secret number waits in p.pend for the vault)
  const k = p.kind || 'other';
  p.type = k === 'transport' ? 'transport' : k === 'loyalty' ? 'loyalty' : k === 'id' ? ((OLD_ID.find(([r]) => r.test(p.name || '')) || [, 'other'])[1]) : 'other';
  const t = tOf(p);
  if (plainMain(t)) { if (p.number) p[t.main] = p.number; } // transport, loyalty: the number stays readable
  else if (p.number) { p.last4 = four(p.number); p.pend = { ...(p.pend || {}), [t.main]: p.number }; } // to the vault as soon as it's open
  delete p.number;
  if (p.name && p.name.trim().toLowerCase() === t.n.toLowerCase()) delete p.name; // the type's name, not a custom one
  p.face = p.face || 'design'; delete p.kind;
}
function oldToNew() { let moved = false; for (const p of P()) if (!p.type) { upgrade(p); moved = true; } return moved; }

/* ---------- the vault: open it on this device, move waiting numbers in, never show them where they don't belong ---------- */
async function vaultReady(why) {
  const v = V(); if (!v) return false;
  const st = await v.state();
  if (st === 'ready') return true;
  if (st === 'signin') { window.__auth && window.__auth.ask && window.__auth.ask('Sign in to keep ID numbers and card photos safely in your account.'); return false; }
  if (st === 'new') {
    const r = await C.sheet({ title: 'Set a wallet password', text: why || 'ID numbers and card photos are encrypted with it on your phone, before they reach your account. Each of your devices asks for it once.', ok: 'Set password',
      fields: [{ id: 'p1', label: 'Wallet password', type: 'password' }, { id: 'p2', label: 'Again', type: 'password' }],
      check: x => v.checkPw(x.p1) || (x.p1 !== x.p2 ? 'The two passwords don’t match.' : '') });
    if (!r) return false;
    let code; try { code = await v.setup(r.p1); } catch (e) { C.sheet({ title: 'Couldn’t set the password', text: String(e.message || e), ok: 'OK' }); return false; }
    await showKey(code);
    await sealWaiting(); return true;
  }
  // locked: this device hasn't had the password yet
  for (let byCode = false; ;) {
    const r = await C.sheet({ title: byCode ? 'Enter your recovery key' : 'Enter your wallet password', text: 'Once on this device. Your cards are encrypted with it.', ok: 'Open',
      fields: [{ id: 's', label: byCode ? 'Recovery key' : 'Wallet password', type: byCode ? 'text' : 'password' }], foot: `<button value="code" class="ghost small" formnovalidate>${byCode ? 'Use the password' : 'Use the recovery key'}</button>` });
    if (!r) { if ($('pkSheet').returnValue === 'code') { byCode = !byCode; continue; } return false; }
    if (await v.unlock(r.s, byCode)) { await sealWaiting(); return true; }
    await C.sheet({ title: byCode ? 'That key isn’t right' : 'That password isn’t right', text: 'Try again.', ok: 'OK' });
  }
}
// the recovery key, shown once each time it's made (set-up, a new password): the old one stops working
const showKey = (code, changed) => C.sheet({ title: changed ? 'Your new recovery key' : 'Your recovery key',
  text: `${changed ? 'Your old key no longer works. ' : ''}If you forget the wallet password, only this key opens your cards. Keep it somewhere safe, outside Pocket. It is shown only now.`,
  html: `<div class="vk-code" id="vkCode">${esc(code)}</div><button type="button" class="ghost small" data-vkcopy="${esc(code)}">Copy</button>`, ok: 'I’ve saved it' });
// Settings › Privacy › Cards & documents: a new wallet password, with the current one or the recovery key; then a new key
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-wpw]'); if (!b || !V()) return;
  const st = await V().state();
  if (st === 'signin') return window.__auth && window.__auth.ask && window.__auth.ask('Sign in to manage your wallet password.');
  if (st === 'new') return vaultReady('You haven’t set a wallet password yet. Set one now.');
  const byCode = b.dataset.wpw === 'code';
  for (;;) {
    const r = await C.sheet({ title: byCode ? 'Reset with recovery key' : 'Change wallet password', ok: 'Save',
      text: byCode ? 'Type the recovery key you saved, then a new wallet password. Your cards, numbers and photos stay as they are.' : 'Your cards, numbers and photos stay as they are.',
      fields: [{ id: 'old', label: byCode ? 'Recovery key' : 'Current password', type: byCode ? 'text' : 'password', attrs: byCode ? 'autocapitalize="characters"' : '' },
        { id: 'p1', label: 'New password', type: 'password' }, { id: 'p2', label: 'Again', type: 'password' }],
      check: x => !x.old ? (byCode ? 'Type your recovery key.' : 'Type your current password.') : V().checkPw(x.p1) || (x.p1 !== x.p2 ? 'The two new passwords don’t match.' : '') });
    if (!r) return;
    let code; try { code = await V().change(r.old, byCode, r.p1); } catch (er) { C.fault && C.fault('changing the wallet password', er); return C.sheet({ title: 'Not changed', text: 'Pocket couldn’t reach your account. Nothing was changed; try again.', ok: 'OK' }); }
    if (code) return showKey(code, true);
    await C.sheet({ title: byCode ? 'That key isn’t right' : 'That password isn’t right', text: byCode ? 'Check the key you saved (letters and digits; dashes don’t matter).' : 'Try again, or reset with your recovery key.', ok: 'Try again' });
  }
});
document.addEventListener('click', e => { const b = e.target.closest('[data-vkcopy]'); if (b && navigator.clipboard) navigator.clipboard.writeText(b.dataset.vkcopy).then(() => { b.textContent = 'Copied'; }).catch(() => {}); });
// numbers from an older Pocket (or saved before the vault was open): into the vault, read back, then out of the list and History
const histHasNumbers = () => (C.settings.history || []).some(e => (e.ch || []).some(c => c[1] === 'passes' && typeof c[2] === 'string' && /"(number|pend)":/.test(c[2])));
async function sealWaiting() {
  const L = P().filter(p => p.pend); if (!L.length && !histHasNumbers()) return;
  for (const p of L) {
    const was = (await V().get(p.id).catch(() => null)) || {}, val = { ...was, ...p.pend };
    await V().put(p.id, val);
    const back = await V().get(p.id);
    if (JSON.stringify(back) !== JSON.stringify(val)) throw new Error('vault read-back'); // the plain copy stays until the vault surely has it
    delete p.pend; p.sealed = 1;
  }
  await sealHistory(); C.persist([], true); C.renderAll();
}
// History keeps the "before" of every change: the cards in it take the new shape, and their numbers move to the vault too
// (a card removed since keeps its number there, so an Undo brings it back whole); History keeps only the last 4 digits
async function sealHistory() {
  const have = new Set();
  for (const e of C.settings.history || []) for (const c of e.ch || []) {
    if (c[1] !== 'passes' || typeof c[2] !== 'string') continue;
    let L; try { L = JSON.parse(c[2]); } catch (er) { continue; } if (!Array.isArray(L)) continue;
    let n = 0;
    for (const p of L) {
      if (!p || typeof p !== 'object') continue;
      if (!p.type) { upgrade(p); n++; }
      const t = tOf(p), sec = { ...(p.pend || {}) };
      for (const [k, , kd] of t.f) if (kd === 's' && p[k]) { sec[k] = p[k]; delete p[k]; }
      if (p.pend) { delete p.pend; n++; }
      if (!Object.keys(sec).length) continue;
      if (!have.has(p.id) && !(await V().get(p.id).catch(() => null))) await V().put(p.id, sec); // the card's current numbers win
      have.add(p.id); if (sec[t.main]) p.last4 = four(sec[t.main]); p.sealed = 1; n++;
    }
    if (n) c[2] = JSON.stringify(L);
  }
}

/* ---------- photos: cut to the card (4 corners, straightened), no location or camera data, encrypted ---------- */
const PW = 1000, PH = Math.round(PW / 1.586);
function solve(A, b) { // Gaussian elimination, 8 unknowns
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) { let m = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[m][c])) m = r; [M[c], M[m]] = [M[m], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; } }
  return M.map((r, i) => r[n] / r[i]);
}
// the card's corners in the photo (tl, tr, br, bl) → a straight card PW × PH
function warp(img, q) {
  const dst = [[0, 0], [PW, 0], [PW, PH], [0, PH]], A = [], bb = [];
  for (let i = 0; i < 4; i++) { const [x, y] = dst[i], [u, v] = q[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); bb.push(u); A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); bb.push(v); }
  const [a, b, c, d, e, f, g, h] = solve(A, bb);
  const sw = img.width, sh = img.height, src = document.createElement('canvas'); src.width = sw; src.height = sh;
  const sx = src.getContext('2d'); sx.drawImage(img, 0, 0); const S = sx.getImageData(0, 0, sw, sh).data;
  const out = document.createElement('canvas'); out.width = PW; out.height = PH; const ox = out.getContext('2d'), O = ox.createImageData(PW, PH), D = O.data;
  for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
    const w = g * x + h * y + 1, u = (a * x + b * y + c) / w, v = (d * x + e * y + f) / w;
    const x0 = Math.max(0, Math.min(sw - 2, Math.floor(u))), y0 = Math.max(0, Math.min(sh - 2, Math.floor(v))), fx = Math.min(1, Math.max(0, u - x0)), fy = Math.min(1, Math.max(0, v - y0));
    const i0 = (y0 * sw + x0) * 4, i1 = i0 + 4, i2 = i0 + sw * 4, i3 = i2 + 4, o = (y * PW + x) * 4;
    for (let k = 0; k < 3; k++) D[o + k] = (S[i0 + k] * (1 - fx) + S[i1 + k] * fx) * (1 - fy) + (S[i2 + k] * (1 - fx) + S[i3 + k] * fx) * fy;
    D[o + 3] = 255;
  }
  ox.putImageData(O, 0, 0); return out;
}
// smaller until it fits (about 300 KB a side): a JPEG drawn fresh, so the phone's location and camera data never go with it
async function toJpeg(canvas) {
  for (const q of [0.85, 0.75, 0.65, 0.55]) { const b = await new Promise(r => canvas.toBlob(r, 'image/jpeg', q)); if (b && (b.size <= 300e3 || q === 0.55)) return new Uint8Array(await b.arrayBuffer()); }
}
const urls = new Map(); // id.side → object URL of the opened photo, only while the page is open
const forgetPhotos = () => { for (const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); };
async function photoUrl(id, side) {
  const k = id + '.' + side; if (urls.has(k)) return urls.get(k);
  const bytes = await V().get(k).catch(() => null); if (!bytes) return '';
  const u = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' })); urls.set(k, u); return u;
}

/* ---------- the page: only the stack, + and the edit icon ---------- */
let shown = false, flip = new Set(), secrets = {}; // shown: App Lock passed on this visit (numbers and photos in the clear)
const hide = () => { if (!shown && !flip.size) return; shown = false; flip.clear(); secrets = {}; paint(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && shown) { shown = false; secrets = {}; document.querySelectorAll('#v-docs .doc-ph').forEach(i => i.classList.add('blur')); paint(); } }); // before iPhone's app-switcher picture
const view = C.addView('docs', 'Cards & documents', true, () => paint());
C.onShow(async v => {
  if (v !== 'docs') { if (shown || flip.size) { shown = false; flip.clear(); secrets = {}; } forgetPhotos(); group = null; ST.S.open = false; return; } // next visit starts at the piles
  // numbers saved before the vault (an older Pocket, or another device): move them in now, once
  if ((P().some(p => p.pend) || histHasNumbers()) && (await vaultReady('Pocket now keeps ID numbers encrypted. Set a wallet password to move the numbers you saved into it.'))) await sealWaiting();
});
const order = () => { const L = P(), o = C.settings.passOrder || []; return L.slice().sort((a, b) => ((o.indexOf(a.id) + 1 || 1e6) - (o.indexOf(b.id) + 1 || 1e6)) || L.indexOf(a) - L.indexOf(b)); };
const expLine = p => { const t = tOf(p), d = p.expiry; if (!d || t.noexp) return ''; const n = daysTo(d); return `${n < 0 ? 'Expired' : t.exp || 'Expires'} ${nice(d)}`; };
function face(p, open) {
  const t = tOf(p), G = GROUPS[t.g], hid = document.documentElement.classList.contains('hideamt');
  const secretNo = secrets[p.id] && secrets[p.id][t.main], plainNo = p[t.main];
  // the strip keeps the last 4; a number shown in full (unlocked, or a transport card's on its open card) gets its own line
  const isPlain = plainNo && !t.f.some(f => f[0] === t.main && f[2] === 's'), full = shown && secretNo ? secretNo : isPlain && open ? plainNo : '';
  const no = isPlain ? '•••• ' + four(plainNo) : p.last4 ? '•••• ' + p.last4 : '';
  const bottom = t.bal && p.balance != null ? `<span class="pf-bal"><small>BALANCE</small><b>${hid ? '••••' : C.ui.hero(p.balance, p.cur || curOf(p.country))}</b></span>` : `<span class="doc-ex">${esc(expLine(p))}</span>`;
  const back = flip.has(p.id), ph = p.face === 'photo' && (p.ph || {})[back ? 'b' : 'f'];
  const photo = ph ? `<img class="doc-ph${shown ? '' : ' blur'}" data-ph="${esc(p.id)}.${back ? 'b' : 'f'}" alt="" draggable="false">` + (shown ? '' : `<span class="doc-lk">${I('lock')}</span>`) : '';
  const backRows = back && !ph ? `<span class="doc-back">${t.f.filter(f => f[0] !== t.main).map(([k, l, kd]) => { const v = kd === 's' ? (shown ? (secrets[p.id] || {})[k] : '') : p[k]; return v || kd === 's' ? `<span><small>${esc(l)}</small>${esc(kd === 'd' && v ? nice(v) : v || (kd === 's' ? '••••' : ''))}</span>` : ''; }).join('')}${p.note ? `<span><small>Note</small>${esc(p.note)}</span>` : ''}</span>` : '';
  return `<span class="pface doc${ph ? ' has-ph' : ''}${ph && shown ? ' shown' : ''}" style="--bc:${esc(p.color || G[2])}">${photo}<span class="pf-top"><span class="pf-name">${p.country ? flag(p.country) + ' ' : ''}${esc(titleOf(p))}</span><span class="pf-no">${esc(no)}</span></span>
    <span class="pf-ty">${esc(G[0])}${p.holder ? ' · ' + esc(p.holder) : ''}</span>${full && !back && !ph ? `<span class="doc-num">${esc(full)}</span>` : ''}${backRows || (ph ? '' : `<span class="pf-bot">${bottom}<span class="doc-ic">${I(G[1])}</span></span>`)}</span>`;
}
const ST = C.ui.stack({ look: 'list', box: () => $('cdStack'), det: () => $('cdDet'), key: 'sc.cdsel', details: id => details(P().find(p => p.id === id)),
  saveOrder: ids => { C.settings.passOrder = ids; C.persist([], true); paint(); }, onOpen: () => paint() });
function details(p) {
  if (!p) return '';
  const t = tOf(p), sec = secretIds(p.type).length || p.face === 'photo', bc = t.code && p.code === 'code128' && p.cardno ? barcode(p.cardno) : '';
  const hasBack = p.face === 'photo' ? (p.ph || {}).b : true;
  return `${bc}<div class="cd-acts">${sec ? `<button type="button" class="ghost small" data-cdshow>${I(shown ? 'eyeoff' : 'eye')}${shown ? 'Hide' : 'Show'}</button>` : ''}${hasBack ? `<button type="button" class="ghost small" data-cdflip>${I('flip')}${flip.has(p.id) ? 'Front' : 'Back'}</button>` : ''}</div>`;
}
// the page: one pile per group (two to a row); a pile opens its cards as a list. One group only: its cards straight away
let group = null; // the open pile's group, or null for the piles
const groupsOf = L => Object.keys(GROUPS).filter(g => L.some(p => tOf(p).g === g));
const dueSoon = p => !!p.expiry && !tOf(p).noexp && leadOf(p) !== 0 && daysTo(p.expiry) <= leadOf(p);
function piles(L) {
  return `<div class="cd-piles">${groupsOf(L).map(g => {
    const M = L.filter(p => tOf(p).g === g), top = M.slice(0, 3), n = top.length, soon = M.filter(dueSoon).sort((a, b) => a.expiry.localeCompare(b.expiry))[0];
    const sub = soon ? `${titleOf(soon)} ${daysTo(soon.expiry) < 0 ? 'expired' : 'expires ' + nice(soon.expiry)}` : M.map(titleOf).slice(0, 2).join(', ') + (M.length > 2 ? '…' : '');
    return `<button type="button" class="cd-pile${soon ? ' due' : ''}" data-cdgroup="${g}" aria-label="${esc(GROUPS[g][0])}, ${M.length} card${M.length === 1 ? '' : 's'}">${top.map((p, k) => `<span class="cd-pc" style="--bc:${esc(p.color || GROUPS[g][2])};--k:${k};--d:${n - 1 - k}"></span>`).join('')}
      <span class="cd-pl"><b>${esc(GROUPS[g][0])}</b><small>${esc(sub)}</small></span><span class="cd-pn">${M.length}</span></button>`; }).join('')}</div>`;
}
async function paint() {
  if (!view) return;
  const L = order(), G = groupsOf(L);
  if (group && !G.includes(group)) group = null;
  // the look you chose (the edit icon): piles by group (one group: its cards straight away), one list, or a fan
  const look = C.settings.cardLook || 'piles'; ST.o.look = look === 'fan' ? 'fan' : 'list';
  const one = look !== 'piles' || G.length <= 1, list = one ? L : group ? L.filter(p => tOf(p).g === group) : null;
  // edit and add sit in the top bar, like every page's own buttons (one helper for all pages)
  C.navActs('docs', 'page', `<button type="button" class="ib" data-cdedit aria-label="Edit card">${I('pen')}</button><button type="button" class="ib" data-cdadd aria-label="Add a card">${I('plus')}</button>`);
  if (!$('cdArea')) view.innerHTML = `<div id="cdArea"></div><p class="sub cd-empty" id="cdEmpty" hidden>Add your Emirates ID, visa, insurance, vehicle, Aadhaar, PAN or any card.</p>`;
  $('cdEmpty').hidden = !!L.length;
  const area = $('cdArea');
  if (!list) { const h = piles(L); if (area.dataset.sig !== h) { area.dataset.sig = h; area.innerHTML = h; } return; }
  if (!$('cdStack')) { area.dataset.sig = ''; area.innerHTML = `${one ? '' : `<button type="button" class="cd-back" data-cdgroup="">${I('back')}Groups</button>`}<div class="wstack plain cd-stack" id="cdStack" role="list" aria-label="Cards and documents"></div>`; }
  const back = area.querySelector('.cd-back'); if (back && one) back.remove();
  const box = $('cdStack');
  const html = list.map(p => `<button class="wcard" data-wid="${esc(p.id)}" aria-label="${esc(titleOf(p))}">${face(p, ST.open && ST.sel === p.id)}</button>`).join('');
  if (box.dataset.sig !== html) { box.dataset.sig = html; box.innerHTML = html + '<div class="wdet" id="cdDet" aria-live="polite"></div>'; }
  ST.layout(false);
  // photos: decrypted only on this page, only on a device the vault is open on
  if (V() && (await V().state()) === 'ready') for (const img of box.querySelectorAll('img[data-ph]')) { const [id, s] = img.dataset.ph.split('.'); const u = await photoUrl(id, s); if (u && img.isConnected) img.src = u; }
}
// a card from elsewhere (a reminder, Accounts, a new card just saved): its pile open, the card open on top
function openCard(id) { const p = P().find(x => x.id === id); if (!p) return; group = tOf(p).g; ST.sel = id; ST.S.open = true; }
// is it you? App Lock when it's on; otherwise the wallet password
async function prove() {
  if (!(await vaultReady())) return false;
  if (window.__lock && window.__lock.on()) return window.__lock.confirm();
  const r = await C.sheet({ title: 'Enter your wallet password', text: 'To show numbers and photos. Turn on App Lock to use Face ID instead.', ok: 'Show', fields: [{ id: 's', label: 'Wallet password', type: 'password' }] });
  return !!(r && await V().unlock(r.s));
}
view.addEventListener('click', async e => {
  const gp = e.target.closest('[data-cdgroup]');
  if (gp) { group = gp.dataset.cdgroup || null; ST.close(); flip.clear(); return paint(); }
});
// edit and add live in the top bar (outside the page), so they are heard on the whole document
document.addEventListener('click', async e => {
  if (e.target.closest('#navActs [data-cdadd]')) return edit(null);
  if (e.target.closest('#navActs [data-cdedit]')) {
    if (ST.open) return edit(P().find(p => p.id === ST.sel));
    if (!P().length && !GONE().length) return edit(null);
    const opts = order().map(p => [p.id, titleOf(p) + (p.holder ? ' · ' + p.holder : '')]).concat(GONE().map(g => ['gone:' + g.id, `Removed · ${titleOf(g)}`]));
    const r = await C.sheet({ title: 'Edit which card?', text: 'Or tap a card to open it, then the edit icon.', ok: 'Open',
      fields: [{ id: 'look', label: 'Look', value: C.settings.cardLook || 'piles', options: [['piles', 'Piles'], ['list', 'Wallet list'], ['fan', 'Fan']] }, { id: 'c', label: 'Card', value: opts[0][0], options: opts }] });
    if (!r) return;
    if ((r.look || 'piles') !== (C.settings.cardLook || 'piles')) { C.settings.cardLook = r.look; group = null; ST.close(); C.persist([], true); return paint(); } // a new look: shown now (open a card from it to edit)
    if (r.c.startsWith('gone:')) return removed(GONE().find(g => g.id === r.c.slice(5)));
    return edit(P().find(p => p.id === r.c));
  }
});
view.addEventListener('click', async e => {
  if (e.target.closest('[data-cdflip]')) { const id = ST.sel; flip.has(id) ? flip.delete(id) : flip.add(id); return paint(); }
  if (e.target.closest('[data-cdshow]')) {
    if (shown) return hide();
    if (!(await prove())) return;
    secrets = {}; for (const p of P()) if (p.sealed) secrets[p.id] = await V().get(p.id).catch(() => null) || {};
    shown = true; return paint();
  }
});
// the number on the open card: press and hold to copy (iPhone can't clear the clipboard afterwards)
{ let t = null; view.addEventListener('touchstart', e => { const n = e.target.closest('.wcard.sel .pf-no'); if (!n || !shown) return; t = setTimeout(() => { navigator.clipboard && navigator.clipboard.writeText(n.textContent.trim()).then(() => C.toast && C.toast('Number copied')).catch(() => {}); }, 550); }, { passive: true });
  view.addEventListener('touchend', () => clearTimeout(t)); view.addEventListener('touchmove', () => clearTimeout(t), { passive: true }); }

/* ---------- add / edit: the one shared form, the card on top following what you type ---------- */
let photoDraft = {}; // side → { img, q } while the form is open; bytes made on Save
const typeOpts = () => Object.entries(GROUPS).flatMap(([g, [gl]]) => Object.entries(TYPES).filter(([, t]) => t.g === g).map(([k, t]) => [k, t.n]));
function photoBox(p) {
  const side = (s, l) => { const d = photoDraft[s], had = p && (p.ph || {})[s];
    return `<div class="cd-shot" data-side="${s}">${d ? `<div class="cd-crop" data-crop="${s}"><img src="${d.url}" alt="" draggable="false">${d.q.map((_, i) => `<span class="cd-h" data-h="${i}"></span>`).join('')}</div><small>Drag the 4 corners to the card’s corners</small>`
      : `<label class="cd-pick">${I('camera')}<span>${had ? `${l}: saved · replace` : l}</span><input type="file" accept="image/*" data-shot="${s}" hidden></label>`}</div>`; };
  return `<div class="cd-shots" data-when-photo>${side('f', 'Front')}${side('b', 'Back')}<p class="sub">Kept encrypted in your account. Shown only after App Lock.</p></div>`;
}
function placeHandles(s) {
  const box = document.querySelector(`#pkSheet [data-crop="${s}"]`), d = photoDraft[s]; if (!box || !d) return;
  const img = box.querySelector('img'), k = img.clientWidth / d.img.width;
  box.querySelectorAll('.cd-h').forEach((h, i) => { h.style.left = d.q[i][0] * k + 'px'; h.style.top = d.q[i][1] * k + 'px'; });
}
document.addEventListener('change', async e => {
  const inp = e.target.closest('#pkSheet [data-shot]'); if (!inp || !inp.files[0]) return;
  const s = inp.dataset.shot; let img;
  try { img = await createImageBitmap(inp.files[0], { imageOrientation: 'from-image' }); } catch (er) { C.sheetSay && C.sheetSay('That photo couldn’t be read.'); return; }
  const sc = Math.min(1, 2000 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const W = c.width, H = c.height, m = 0.08;
  photoDraft[s] = { img: c, url: c.toDataURL('image/jpeg', 0.8), q: [[W * m, H * m], [W * (1 - m), H * m], [W * (1 - m), H * (1 - m)], [W * m, H * (1 - m)]] };
  const box = inp.closest('.cd-shot'); box.outerHTML = photoBox(null).match(new RegExp(`<div class="cd-shot" data-side="${s}">[\\s\\S]*?</small></div>`))[0];
  const im = document.querySelector(`#pkSheet [data-crop="${s}"] img`); im.onload = () => placeHandles(s); if (im.complete) placeHandles(s);
  const top = document.querySelector('#pkSheet .pk-top'); top && top.dispatchEvent(new Event('input', { bubbles: true }));
});
{ let drag = null;
  document.addEventListener('pointerdown', e => { const h = e.target.closest('#pkSheet .cd-h'); if (!h) return; e.preventDefault(); const box = h.closest('[data-crop]'); drag = { s: box.dataset.crop, i: +h.dataset.h, box }; h.setPointerCapture && h.setPointerCapture(e.pointerId); });
  document.addEventListener('pointermove', e => { if (!drag) return; const d = photoDraft[drag.s], img = drag.box.querySelector('img'), r = img.getBoundingClientRect(), k = d.img.width / r.width;
    d.q[drag.i] = [Math.max(0, Math.min(d.img.width, (e.clientX - r.left) * k)), Math.max(0, Math.min(d.img.height, (e.clientY - r.top) * k))]; placeHandles(drag.s); });
  document.addEventListener('pointerup', () => { drag = null; }); }

async function edit(p) {
  if (p && p.sealed && !(await vaultReady())) return;
  const old = p || null, cs = C.worldCountriesForSheet ? C.worldCountriesForSheet() : ['AE', 'IN'];
  const sec = old && old.sealed ? (await V().get(old.id).catch(() => null)) || {} : {};
  const val = k => old ? (sec[k] ?? (old.pend || {})[k] ?? old[k] ?? '') : '';
  photoDraft = {};
  const T = v => TYPES[v.type] || TYPES.other, has = (v, id) => T(v).f.some(f => f[0] === id);
  const fields = [{ id: 'type', label: 'Type', value: old ? old.type : 'eid', options: typeOpts() },
    { id: 'face', label: 'Card face', value: old ? old.face || 'design' : 'design', options: [['photo', 'Photo of the card'], ['design', 'Pocket design']] }];
  for (const id of FIELD_IDS) {
    const t = Object.values(TYPES).find(t => t.f.some(f => f[0] === id)), [, label, kd] = t.f.find(f => f[0] === id);
    fields.push({ id, label, value: val(id), type: kd === 'd' ? 'date' : 'text', quick: false, attrs: kd === 's' || kd === 'n' ? 'autocapitalize="characters" autocomplete="off"' : '', when: v => has(v, id),
});
  }
  fields.push({ id: 'name', label: 'Name on the card list', value: old ? old.name || '' : '', placeholder: 'Optional', when: v => ['loyalty', 'transport', 'other', 'member'].includes(v.type) },
    { id: 'expiry', label: 'Expires', type: 'date', quick: false, value: old ? old.expiry || '' : '', when: v => !T(v).noexp },
    { id: 'holder', label: 'Name on it', value: old ? old.holder || '' : '' },
    { id: 'balance', label: 'Balance', mode: 'amount', value: old && old.balance != null ? old.balance : '', when: v => !!T(v).bal },
    { id: 'code', label: 'At the till', value: old ? old.code || 'none' : 'none', dflt: 'none', options: [['none', 'Number'], ['code128', 'Barcode']], when: v => !!T(v).code, more: 1 },
    { id: 'country', label: 'Country', value: old ? old.country || 'AE' : 'AE', dflt: 'AE', options: cs.map(c => [c, `${flag(c)} ${C.countryName ? C.countryName(c) : c}`]), more: 1 },
    { id: 'remind', label: 'Remind me', value: old && old.remind != null ? String(old.remind) : '', dflt: '', options: [['', 'Usual for this card'], ['30', '30 days before'], ['60', '60 days before'], ['90', '90 days before'], ['0', 'No reminder']], more: 1 },
    { id: 'note', label: 'Note', value: old ? old.note || '' : '', more: 1 });
  const draftOf = v => { const t = T(v), x = { id: old ? old.id : 'new', type: v.type, face: v.face, holder: v.holder, country: v.country, expiry: v.expiry, color: old && old.color, note: v.note, name: v.name, balance: v.balance === '' ? null : +v.balance, cur: curOf(v.country), ph: {} };
    for (const [k, , kd] of t.f) { if (kd === 's') { if (k === t.main) x.last4 = four(v[k]); } else x[k] = v[k]; }
    return x; };
  const warn = v => { const t = T(v); return t.chk ? CHECK[t.chk](v[t.main] || '') : ''; };
  const r = await C.sheet({ title: old ? 'Edit card' : 'Add a card', ok: old ? 'Save' : 'Add',
    top: v => `<div class="cd-prev">${v.face === 'photo' && photoDraft.f ? `<span class="pface doc has-ph"><img class="doc-ph" src="${photoDraft.f.url}" alt=""><span class="pf-top"><span class="pf-name">${esc(titleOf(draftOf(v)))}</span></span></span>` : face(draftOf(v), true)}</div>`,
    html: `<div id="cdPhotos">${photoBox(old)}</div>`, fields, foot: old ? `<button value="del" class="ghost small danger" formnovalidate>Remove card</button>` : '',
    say: v => { const w = warn(v); const box = $('cdPhotos'); if (box) box.hidden = v.face !== 'photo'; return w ? '⚠ ' + w : (T(v).rem || v.remind) && v.expiry ? `Pocket reminds you ${v.remind === '0' ? 'never' : `${v.remind || T(v).rem} days before it expires`}.` : ''; },
    check: v => !v[T(v).main] && !v.name && !v.holder && !photoDraft.f && !(old && (old.ph || {}).f) ? 'Add the number, a name or a photo.' : '' });
  if (!r) { if (old && $('pkSheet').returnValue === 'del') await remove(old); return; }
  await save(old, r);
}
async function save(old, v) {
  const t = TYPES[v.type] || TYPES.other, id = old ? old.id : 'pw' + Date.now().toString(36);
  const sec = {}, n = { id, type: v.type, face: v.face, at: Date.now() };
  for (const [k, , kd] of t.f) { const x = String(v[k] || '').trim(); if (!x) continue; if (kd === 's') sec[k] = x; else n[k] = x; }
  for (const k of ['holder', 'country', 'expiry', 'note', 'name']) if (v[k] && String(v[k]).trim()) n[k] = String(v[k]).trim();
  if (old && old.color) n.color = old.color; // a colour chosen before stays; otherwise the group's colour
  if (t.noexp) delete n.expiry;
  if (v.remind !== '') n.remind = +v.remind;
  if (t.bal) { const b = parseFloat(String(v.balance).replace(/[^\d.-]/g, '')); if (isFinite(b)) { n.balance = b; n.balAsOf = old && old.balance === b ? old.balAsOf : iso(new Date()); n.cur = curOf(v.country); } }
  if (t.code && v.code === 'code128') n.code = 'code128';
  n.ph = { ...((old && old.ph) || {}) };
  if (sec[t.main]) n.last4 = four(sec[t.main]);
  const needVault = Object.keys(sec).length || Object.keys(photoDraft).length || (old && old.sealed);
  if (needVault) {
    if (!(await vaultReady('Your ID numbers and card photos are encrypted with a wallet password, on your phone, before they reach your account.'))) return;
    try {
      for (const s of Object.keys(photoDraft)) { await V().put(id + '.' + s, await toJpeg(warp(photoDraft[s].img, photoDraft[s].q))); n.ph[s] = 1; }
      await V().put(id, sec); n.sealed = 1;
    } catch (e) { C.fault && C.fault('saving a card', e); C.sheet({ title: 'The card wasn’t saved', text: 'Pocket couldn’t reach your account. Nothing was changed; try again.', ok: 'OK' }); return; }
  }
  if (!n.ph.f && !n.ph.b) delete n.ph;
  photoDraft = {};
  if (old) C.settings.passes = P().map(x => x === old ? n : x); else P().push(n);
  secrets[id] = sec; openCard(id); C.persist([], true); C.renderAll(); // the new or changed card, open in its pile
}
// removed: kept with its numbers and photos in Removed cards (the edit icon), to put back or delete for good
const GONE = () => (C.settings.passGone ||= []);
async function remove(p) {
  if (!(await C.ask(`Remove ${titleOf(p)}?`, 'Remove', true, 'You can put it back from the edit icon › Removed cards.'))) return;
  GONE().unshift({ ...p, gone: Date.now() });
  C.settings.passes = P().filter(x => x !== p); C.persist([], true); C.renderAll();
}
async function removed(g) {
  const r = await C.sheet({ title: titleOf(g), text: `Removed ${nice(iso(new Date(g.gone)))}.`, ok: 'Put back', foot: '<button value="purge" class="ghost small danger" formnovalidate>Delete for good</button>' });
  const i = GONE().indexOf(g); if (i < 0) return;
  if (r) { const p = { ...g }; delete p.gone; GONE().splice(i, 1); if (!P().some(x => x.id === p.id)) P().push(p); C.persist([], true); C.renderAll(); return; }
  if ($('pkSheet').returnValue !== 'purge' || !(await C.ask(`Delete ${titleOf(g)} for good?`, 'Delete', true, 'Its numbers and photos are deleted from your account. This can’t be undone.'))) return;
  try { for (const k of [g.id, g.id + '.f', g.id + '.b']) await V().del(k); } catch (e) { C.fault && C.fault('deleting a card', e); return; }
  GONE().splice(GONE().indexOf(g), 1); C.persist([], true); C.renderAll();
}

/* ---------- Code 128 (set B) barcode, drawn as SVG (loyalty cards at the till) ---------- */
const C128 = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(' ');
function barcode(text) {
  const vals = [104]; for (const ch of String(text)) { const v = ch.charCodeAt(0) - 32; if (v < 0 || v > 94) return ''; vals.push(v); }
  vals.push(vals.reduce((a, v, i) => a + v * (i || 1), 0) % 103, 106);
  const W = vals.map(v => C128[v]).join(''); let x = 10, bars = '';
  [...W].forEach((w, i) => { if (i % 2 === 0) bars += `<rect x="${x}" y="0" width="${w}" height="60"/>`; x += +w; });
  return `<svg class="pass-bc" viewBox="0 0 ${x + 10} 60" preserveAspectRatio="none" aria-label="Barcode" role="img"><rect width="100%" height="60" fill="#fff"/><g fill="#000">${bars}</g></svg>`;
}
C.code128 = barcode;

/* ---------- Home: one row to the page; Accounts › Wallet: cards that hold money; reminders ---------- */
function renderHome() {
  const home = $('hubAccts') && $('hubAccts').closest('.hcard'); if (!home) return;
  let box = $('passBlock'); if (!box) { box = document.createElement('div'); box.id = 'passBlock'; box.className = 'hcard'; home.after(box); }
  const L = P(), soon = L.filter(p => p.expiry && !tOf(p).noexp).sort((a, b) => a.expiry.localeCompare(b.expiry))[0];
  const sub = !L.length ? 'Emirates ID, visa, insurance, Aadhaar…' : `${L.length} card${L.length === 1 ? '' : 's'}${soon ? ` · ${titleOf(soon)} ${daysTo(soon.expiry) < 0 ? 'expired' : 'expires ' + nice(soon.expiry)}` : ''}`;
  box.innerHTML = C.ui.row('type="button" data-go="docs"', I('card'), 'Cards & documents', esc(sub), ''); // the row takes markup: a card's name is text
}
C.passRows = c => P().filter(p => (p.country || 'AE') === c && p.balance != null).map(p => `<button class="brow" data-pass="${esc(p.id)}"><span class="bi">${C.ui.ic('bills', -1, titleOf(p))}</span><span class="bn"><b>${esc(titleOf(p))}</b><span>${esc(tOf(p).n)}</span></span><span class="ba">${document.documentElement.classList.contains('hideamt') ? '••••' : C.fmtH(p.balance)}</span></button>`).join('');
// a card anywhere (Accounts › Wallet, a reminder): open it on the page
document.addEventListener('click', e => { const t = e.target.closest('[data-pass]'); if (!t || e.target.closest('#v-docs')) return; openCard(t.dataset.pass); C.show('docs'); });
// reminders: each card on its own lead time; a residency renewal (visa, Emirates ID, labour contract ending within a month of each other) is one reminder
const leadOf = p => p.remind != null ? p.remind : tOf(p).rem || 30;
const dates = p => [[p.expiry, expLine(p) ? (tOf(p).exp || 'Expires').toLowerCase() : ''], [p.insexp, 'insurance expires']].filter(([d]) => d && !tOf(p).noexp);
function passDue(days) {
  const out = [], res = [];
  for (const p of P()) for (const [d, what] of dates(p)) {
    const n = daysTo(d); if (leadOf(p) === 0 || n > Math.max(days, 0) || n > leadOf(p)) continue;
    const row = { pass: p.id, date: d, what: `${titleOf(p)}${p.holder ? ' (' + p.holder + ')' : ''} ${n < 0 ? what.replace('expires', 'expired').replace('ends', 'ended') : what}`, late: n < 0, cur: 'AED' };
    (tOf(p).g === 'res' || p.type === 'eid') ? res.push([p, row]) : out.push(row);
  }
  const used = new Set();
  for (const [p, row] of res.sort((a, b) => a[1].date.localeCompare(b[1].date))) {
    if (used.has(row)) continue;
    const grp = res.filter(([q, r]) => !used.has(r) && (q.holder || '') === (p.holder || '') && Math.abs(daysTo(r.date) - daysTo(row.date)) <= 31);
    grp.forEach(([, r]) => used.add(r));
    out.push(grp.length > 1 ? { ...row, what: `Residency renewal${p.holder ? ' (' + p.holder + ')' : ''}: ${grp.map(([q]) => titleOf(q)).join(', ')}` } : row);
  }
  return out;
}
C.addReminders('passes', passDue);

const prev = C.renderWorld; C.renderWorld = () => { if (prev) prev(); if (oldToNew()) C.persist([], true); renderHome(); if (!$('v-docs').hidden) paint(); };
C.passTypes = TYPES; C.passCheck = CHECK; C.passWarp = warp; // tests
C.renderAll();
