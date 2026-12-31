// App lock for this device: Face ID / Touch ID (a passkey on this device) with a PIN as backup.
// Locks only after Pocket has been away longer than the chosen time (default 5 minutes), even if iPhone closed the app meanwhile. Nothing leaves the device.
const $ = id => document.getElementById(id);
const root = document.documentElement;
const KEY = 'sc.lock', SEEN = 'sc.lockseen', AFTERK = 'sc.lockafter';
const AFTERS = [[0, 'Immediately'], [60e3, 'After 1 minute'], [5 * 60e3, 'After 5 minutes'], [15 * 60e3, 'After 15 minutes'], [60 * 60e3, 'After 1 hour'], [4 * 60 * 60e3, 'After 4 hours']];
const after = () => { const v = parseInt(localStorage.getItem(AFTERK), 10); return isNaN(v) ? 5 * 60e3 : v; };
const markSeen = () => { try { if (!root.classList.contains('applock')) localStorage.setItem(SEEN, String(Date.now())); } catch (e) {} };
const needLock = () => { if (!read()) return false; const seen = +localStorage.getItem(SEEN) || 0; return Date.now() - seen > after(); };
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
const write = v => { try { v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY); } catch (e) {} };
async function hashPin(pin, salt) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: unb64(salt), iterations: 210000, hash: 'SHA-256' }, k, 256));
}
const faceAvailable = async () => { try { return !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch (e) { return false; } };
const isMac = /Macintosh/.test(navigator.userAgent) && !('ontouchend' in document);
const faceWord = isMac ? 'Touch ID' : 'Face ID';

let fails = 0, waitUntil = 0;
const say = t => { $('lkMsg').textContent = t || ''; };
function showLock() {
  const L = read(); if (!L) return;
  root.classList.add('applock'); say(''); $('lkPin').value = '';
  $('lkFace').hidden = !L.cred; $('lkFace').lastChild.textContent = `Unlock with ${faceWord}`;
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  if (L.cred) setTimeout(() => useFace(true), 350); // ask for Face ID straight away; the PIN stays as backup
}
let waiting = [];
function unlock() { root.classList.remove('applock'); markSeen(); waiting.splice(0).forEach(r => r(true)); setTimeout(() => window.__core?.processPending?.(), 200); }
// is it you, now? With App Lock on: the lock screen (Face ID, then PIN) and true once unlocked. Off: false (the caller asks another way)
const confirm = () => read() ? new Promise(r => { waiting.push(r); showLock(); }) : Promise.resolve(false);
async function useFace(auto) {
  const L = read(); if (!L?.cred) return;
  try {
    await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: 'public-key', id: unb64(L.cred) }], userVerification: 'required', timeout: 60000, rpId: location.hostname } });
    unlock();
  } catch (e) { if (auto === true) return; say(`${faceWord} didn’t unlock Pocket. Enter your PIN instead.`); $('lkPin').focus(); }
}
$('lkFace').addEventListener('click', () => useFace());
$('lkForm').addEventListener('submit', async e => {
  e.preventDefault();
  const L = read(); if (!L) return unlock();
  if (Date.now() < waitUntil) { say(`Too many tries. Wait ${Math.ceil((waitUntil - Date.now()) / 1000)} seconds.`); return; }
  if (await hashPin($('lkPin').value, L.salt) === L.pin) { fails = 0; unlock(); return; }
  fails++; $('lkPin').value = '';
  if (fails >= 5) { fails = 0; waitUntil = Date.now() + 30000; say('Too many tries. Wait 30 seconds.'); } else say(`Wrong PIN. ${5 - fails} ${5 - fails === 1 ? 'try' : 'tries'} left before a 30-second wait.`);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) markSeen();
  else if (!root.classList.contains('applock') && needLock()) showLock(); else markSeen();
});
addEventListener('pagehide', markSeen);
setInterval(() => { if (!document.hidden) markSeen(); }, 15000);

/* ----- Settings: turn the lock on or off ----- */
async function paint() {
  const L = read(), box = $('secBox'); if (!box) return;
  const face = await faceAvailable();
  box.className = 'card opt-group';
  box.innerHTML = L
    ? `<div class="sw-row"><span><b>${L.cred ? faceWord + ' + PIN' : 'PIN'}</b></span><select id="secAfter" aria-label="Lock after" style="width:auto;margin:0">${AFTERS.map(([v, t]) => `<option value="${v}" ${v === after() ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="sw-row"><span><b>Turn off lock</b></span><button type="button" class="ghost small" id="secOff">Off</button></div>`
    : `<div class="sw-row"><span><b>App lock</b><small>Off</small></span><button type="button" class="small" id="secOn">${face ? `Use ${faceWord}` : 'Use a PIN'}</button></div>`;
}
document.addEventListener('click', async e => {
  if (e.target.closest('#secOn')) { $('lsCur').closest('div').hidden = true; $('lsNewBox').hidden = false; $('lsTitle').textContent = 'Choose a PIN'; $('lsMsg').textContent = ''; $('lsGo').textContent = 'Turn on lock'; $('lockDlg').dataset.mode = 'on'; $('lockDlg').showModal(); setTimeout(() => $('lsPin').focus(), 60); }
  if (e.target.closest('#secOff')) { $('lsCur').closest('div').hidden = false; $('lsNewBox').hidden = true; $('lsTitle').textContent = 'Turn off lock'; $('lsMsg').textContent = ''; $('lsGo').textContent = 'Turn off'; $('lockDlg').dataset.mode = 'off'; $('lockDlg').showModal(); setTimeout(() => $('lsCur').focus(), 60); }
});
$('lsForm').addEventListener('submit', async e => {
  if (e.submitter && e.submitter.value === 'cancel') return;
  e.preventDefault();
  const msg = t => { $('lsMsg').textContent = t; };
  if ($('lockDlg').dataset.mode === 'off') {
    const L = read();
    if (!L || await hashPin($('lsCur').value, L.salt) === L.pin) { write(null); $('lsCur').value = ''; $('lockDlg').close(); paint(); }
    else msg('That PIN isn’t right.');
    return;
  }
  const p1 = $('lsPin').value.trim(), p2 = $('lsPin2').value.trim();
  if (!/^\d{4,8}$/.test(p1)) return msg('Use 4 to 8 digits.');
  if (p1 !== p2) return msg('The two PINs don’t match.');
  const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
  const L = { salt, pin: await hashPin(p1, salt) };
  if (await faceAvailable()) {
    try {
      const email = window.__auth?.profile?.().email || 'me';
      const cred = await navigator.credentials.create({ publicKey: {
        rp: { name: 'Pocket', id: location.hostname }, challenge: crypto.getRandomValues(new Uint8Array(32)),
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: email, displayName: 'Pocket lock' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000 } });
      L.cred = b64(cred.rawId);
    } catch (er) { msg(`${faceWord} wasn’t set up, so Pocket will use your PIN.`); }
  }
  write(L); $('lsPin').value = $('lsPin2').value = '';
  setTimeout(() => $('lockDlg').close(), L.cred ? 0 : 1400); paint();
});
document.addEventListener('change', e => { if (e.target.id === 'secAfter') { try { localStorage.setItem(AFTERK, e.target.value); } catch (er) {} markSeen(); } });
paint();
window.__lock = { showLock, paint, confirm, on: () => !!read() };
if (needLock()) showLock(); else { root.classList.remove('applock'); markSeen(); }
