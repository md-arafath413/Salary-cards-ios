// Sign-in (Firebase: Google or email + password) and the Profile page.
// Your money data still lives only on this iPhone; signing in just locks the app to your account.
import { firebaseConfig, isMemberLogin } from './firebase-config.js';

const FB = 'https://www.gstatic.com/firebasejs/13.5.1/';
const $ = id => document.getElementById(id);
const root = document.documentElement;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// the account Pocket works for: the signed-in account, unless it is a family member's login (they use member.html)
const owner = () => { const u = auth && auth.currentUser; return u && !isMemberLogin(u) ? u : null; };
let fa = null, auth = null, user = null, signUp = false, sync = null, unInbox = null, shortcutInfo = null, Fmod = null, fdbRef = null;

/* ---------- profile (kept on this iPhone, per account) ---------- */
// the account known on this phone (sc.user, kept by sign-in) is used before sign-in has loaded, so Home opens with your name
const known = () => { try { return localStorage.getItem('sc.user') || ''; } catch (e) { return ''; } };
const pKey = () => 'sc.profile.' + (user ? user.uid : known() || 'local');
const readP = () => { try { return JSON.parse(localStorage.getItem(pKey()) || '{}'); } catch (e) { return {}; } };
const writeP = p => { try { localStorage.setItem(pKey(), JSON.stringify(p)); } catch (e) { window.__core?.sheet?.({ title: 'That picture is too big', ok: 'OK' }); } };
function profile() {
  const p = readP();
  const email = user?.email || '';
  const name = p.name || user?.displayName || p.acct?.name || (email ? email.split('@')[0].replace(/[._\d]+/g, ' ').trim().replace(/\b\w/g, c => c.toUpperCase()) : '');
  return { name, email: email || p.acct?.email || '', photo: p.photo || user?.photoURL || p.acct?.photo || '', own: !!p.photo };
}
function avatarHTML(p) {
  if (p.photo) return `<img src="${esc(p.photo)}" alt="" referrerpolicy="no-referrer">`;
  const ini = (p.name || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  return ini ? `<b>${esc(ini)}</b>` : '<svg class="i" viewBox="0 0 24 24"><use href="#i-user"/></svg>';
}
function paint() {
  if (user) { const a = { name: user.displayName || '', email: user.email || '', photo: user.photoURL || '' }, o = readP();
    if (JSON.stringify(o.acct || {}) !== JSON.stringify(a)) writeP({ ...o, acct: a }); }
  const p = profile();
  for (const el of document.querySelectorAll('[data-avatar]')) el.innerHTML = avatarHTML(p);
  $('pfName').textContent = p.name || 'Your profile';
  $('pfCardName').textContent = p.name || 'Your profile';
  // phone and date of birth: in your synced settings (settings.me), so they come back on any phone you sign in on
  const me = (window.__core && window.__core.settings && window.__core.settings.me) || {};
  for (const [id, k] of [['pfPhone', 'phone'], ['pfDob', 'dob']]) if (document.activeElement !== $(id)) $(id).value = me[k] || '';
  $('pfEmail').textContent = p.email || (auth ? '' : 'Not signed in');
  if (document.activeElement !== $('pfNameIn')) $('pfNameIn').value = p.name;
  const google = user?.providerData?.some(x => x.providerId === 'google.com');
  $('pfVia').textContent = !user ? 'Not signed in' : google ? 'Google' : 'Email and password';
  $('pfRemove').classList.toggle('hide', !p.own);
  $('pfReset').classList.toggle('hide', !user || google);
  $('pfOut').classList.toggle('hide', !user);
  $('pfDelete').classList.toggle('hide', !user);
  $('pfOff').classList.toggle('hide', !!auth);
  const parts = (p.name || '').split(/\s+/).filter(Boolean);
  const fn = (parts.find(w => !/^(md|mohd|mohamed|mohammed|muhammad|mr|ms|dr)\.?$/i.test(w)) || parts[0] || '');
  if (fn !== window.__auth.firstName) { window.__auth.firstName = fn; window.__core?.renderHub?.(); }
}

/* ---------- photo: shrink to a 320px square before saving ---------- */
async function shrink(file) {
  const img = await createImageBitmap(file).catch(() => null);
  if (!img) throw new Error('bad');
  const S = 320, c = document.createElement('canvas'); c.width = c.height = S;
  const k = Math.min(img.width, img.height), sx = (img.width - k) / 2, sy = (img.height - k) / 2;
  c.getContext('2d').drawImage(img, sx, sy, k, k, 0, 0, S, S);
  return c.toDataURL('image/jpeg', 0.82);
}
$('pfPhotoBtn').addEventListener('click', () => $('pfPick').click());
$('pfPhoto2').addEventListener('click', () => $('pfPick').click());
$('pfPick').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const photo = await shrink(f); writeP({ ...readP(), photo }); paint(); }
  catch (er) { window.__core?.sheet?.({ title: 'Use a JPEG or PNG picture', ok: 'OK' }); }
});
$('pfRemove').addEventListener('click', () => { const p = readP(); delete p.photo; writeP(p); paint(); });
for (const [id, k] of [['pfPhone', 'phone'], ['pfDob', 'dob']]) $(id).addEventListener('change', e => {
  const C = window.__core; if (!C || !C.settings) return; const v = e.target.value.trim().slice(0, 40);
  C.settings.me = { ...(C.settings.me || {}), [k]: v }; if (!v) delete C.settings.me[k]; C.persist([], true);
});
$('pfNameIn').addEventListener('change', async e => {
  const name = e.target.value.trim(); writeP({ ...readP(), name }); paint();
  if (user && fa) { try { await fa.updateProfile(user, { displayName: name }); } catch (er) {} }
});
// Signing out also wipes this device's copy (your data stays safe in your account).
async function clearDevice() {
  try { for (const k of Object.keys(localStorage)) if (k === 'salaryCards' || k === 'salaryCards.beforeSync' || k === 'salaryCards.sync' || (k.startsWith('sc.') && !['sc.lock', 'sc.hide', 'sc.authOn'].includes(k))) localStorage.removeItem(k); } catch (e) {}
  try { await new Promise(r => { const q = indexedDB.deleteDatabase('pocket-device'); q.onsuccess = q.onerror = q.onblocked = r; }); } catch (e) {} // the device copy (index.html devDb)
  try { if (Fmod && fdbRef) { await Fmod.terminate(fdbRef); await Fmod.clearIndexedDbPersistence(fdbRef); } } catch (e) {}
  try { if (window.caches) for (const k of await caches.keys()) await caches.delete(k); } catch (e) {}
}
$('pfOut').addEventListener('click', async () => {
  if (!auth || !(await window.__core.ask('Sign out on this device?', 'Sign out', true, 'Your data stays in your account.'))) return;
  await fa.signOut(auth); await clearDevice(); location.replace(location.pathname);
});
/* Delete Account: everything in your account, on every device, then the sign-in itself. Can't be undone.
   Order: confirm (DELETE typed) → sign in again (Firebase allows deleting only right after a sign-in) → stop syncing →
   remove each part of your account → remove the sign-in → clear this device. A step that fails stops everything after it
   and says so; your sign-in is removed last, so a failed step never leaves data without an account to reach it. */
async function deleteAccount() {
  const C = window.__core, u = auth && auth.currentUser; if (!u || !Fmod || !fdbRef) return;
  const v = await C.sheet({ title: 'Delete your Pocket account?', text: 'Everything in your account is removed from all your devices: payments, budgets, cards & documents, SMS inbox and family access. This can’t be undone.',
    fields: [{ id: 'w', label: 'Type DELETE to confirm', value: '' }], foot: '<button type="button" class="pk-link" id="pfDelBk">Download a backup first ›</button>', ok: 'Sign in again and delete', danger: true });
  if (!v) return;
  if (String(v.w).trim().toUpperCase() !== 'DELETE') return C.ask('Nothing was deleted', 'OK', false, 'Type DELETE to confirm.');
  try {
    if ((u.providerData || []).some(p => p.providerId === 'google.com')) { const g = new fa.GoogleAuthProvider(); g.setCustomParameters({ prompt: 'select_account' }); await fa.reauthenticateWithPopup(u, g); }
    else {
      const p = await C.sheet({ title: 'Your password', fields: [{ id: 'pw', label: 'Password for ' + (u.email || ''), type: 'password' }], ok: 'Delete' }); if (!p) return;
      await fa.reauthenticateWithCredential(u, fa.EmailAuthProvider.credential(u.email, p.pw));
    }
  } catch (er) { return C.ask('Nothing was deleted', 'OK', false, msgFor(er)); }
  const F = Fmod, uid = u.uid, gone = async (...path) => { const q = await F.getDocs(F.collection(fdbRef, ...path)); for (const d of q.docs) await F.deleteDoc(F.doc(fdbRef, ...path, d.id)); };
  try {
    await sync(null); // no save or inbox read runs while the account is emptied
    const mem = await F.getDocs(F.collection(fdbRef, 'families', uid, 'members'));
    for (const d of mem.docs) { try { await F.deleteDoc(F.doc(fdbRef, 'memberOf', d.id)); } catch (e) {} await F.deleteDoc(F.doc(fdbRef, 'families', uid, 'members', d.id)); } // a member's phone no longer points here
    for (const c of ['view', 'entries']) await gone('families', uid, c);
    for (const c of ['inbox', 'backups', 'bk', 'data', 'meta']) await gone('users', uid, c);
    await fa.deleteUser(u);
  } catch (er) { console.error('delete account', er); return C.ask('Your account isn’t fully deleted', 'OK', false, 'Something stopped it part way (' + (er.code || er.message || 'error') + '). Sign in again and try once more.'); }
  await clearDevice(); location.replace(location.pathname);
}
$('pfDelete').addEventListener('click', () => deleteAccount().catch(er => console.error('delete account', er)));
document.addEventListener('click', e => { if (e.target.closest('#pfDelBk')) document.getElementById('bkSave')?.click(); });
$('pfReset').addEventListener('click', async () => {
  try { await fa.sendPasswordResetEmail(auth, user.email); window.__core.sheet({ title: 'Check your email', text: `A link to set a new password went to ${user.email}.`, ok: 'OK' }); }
  catch (er) { window.__core.sheet({ title: msgFor(er), ok: 'OK' }); }
});

/* ---------- sign-in screen ---------- */
const MSG = {
  'auth/invalid-credential': 'That email and password don’t match. Try again or reset your password.',
  'auth/wrong-password': 'That password isn’t right.', 'auth/user-not-found': 'No account with that email. Tap “Create an account”.',
  'auth/invalid-email': 'That doesn’t look like an email address.', 'auth/email-already-in-use': 'There’s already an account with that email. Sign in instead.',
  'auth/weak-password': 'Use at least 6 characters for the password.', 'auth/missing-password': 'Enter your password.',
  'auth/network-request-failed': 'No internet connection. Connect and try again.', 'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
  'auth/unauthorized-domain': 'This website isn’t allowed in Firebase yet: add md-arafath413.github.io under Authentication > Settings > Authorized domains.',
  'auth/operation-not-allowed': 'This sign-in method is off in Firebase. Turn on Google and Email/Password under Authentication > Sign-in method.',
};
const msgFor = e => MSG[e?.code] || 'Something went wrong signing in. Try again.';
const say = (t, ok) => { $('aMsg').textContent = t || ''; $('aMsg').classList.toggle('ok', !!ok); };
const busy = b => { for (const id of ['aGo', 'aGoogle']) $(id).disabled = b; };
function mode(up) {
  signUp = up; say('');
  $('authT').textContent = up ? 'Create your account' : 'Welcome back';
  $('authS').textContent = up ? 'Use your Gmail and a password.' : 'Sign in to Pocket';
  $('aNameBox').hidden = !up; $('aGo').textContent = up ? 'Create account' : 'Sign in';
  $('aPass').autocomplete = up ? 'new-password' : 'current-password';
  $('aSwitchT').textContent = up ? 'Have an account?' : 'New here?';
  $('aSwitch').textContent = up ? 'Sign in' : 'Create an account';
  $('aForgot').hidden = up;
}
$('aSwitch').addEventListener('click', () => mode(!signUp));
$('aForm').addEventListener('submit', async e => {
  e.preventDefault(); if (!auth) return;
  const email = $('aEmail').value.trim(), pass = $('aPass').value;
  busy(true); say('');
  try {
    if (signUp) {
      const r = await fa.createUserWithEmailAndPassword(auth, email, pass);
      const name = $('aName').value.trim();
      if (name) { await fa.updateProfile(r.user, { displayName: name }).catch(() => {}); user = r.user; writeP({ ...readP(), name }); paint(); }
    } else await fa.signInWithEmailAndPassword(auth, email, pass);
  } catch (er) { say(msgFor(er)); }
  busy(false);
});
$('aForgot').addEventListener('click', async () => {
  const email = $('aEmail').value.trim();
  if (!email) { say('Type your email above first, then tap “Forgot password?”.'); $('aEmail').focus(); return; }
  try { await fa.sendPasswordResetEmail(auth, email); say(`Check ${email} for a link to set a new password.`, true); } catch (er) { say(msgFor(er)); }
});
$('aGoogle').addEventListener('click', async () => {
  if (!auth) return;
  const g = new fa.GoogleAuthProvider(); g.setCustomParameters({ prompt: 'select_account' });
  busy(true); say('');
  try { await fa.signInWithPopup(auth, g); }
  catch (er) {
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/web-storage-unsupported'].includes(er.code)) {
      try { await fa.signInWithRedirect(auth, g); return; } catch (e2) { say(msgFor(e2)); }
    } else if (!['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(er.code)) say(msgFor(er));
  }
  busy(false);
});

function lockScreen(on) {
  root.classList.remove('authwait');
  $('auth').hidden = !on;
  document.body.classList.toggle('locked', on);
  $('aLater').hidden = true;
  if (on) { mode(false); window.scrollTo(0, 0); dispatchEvent(new Event('pocket:signinpage')); } // welcome.js: the sign-in page is what to see now
  else setTimeout(() => window.__core?.processPending?.(), 400);
}
// Anyone can open Pocket and look around; signing in is asked for only when they start adding their own data.
let offline = false;
function ask(why) {
  if (user) return;
  lockScreen(true); document.querySelector('.aswitch').hidden = false;
  $('authT').textContent = 'Sign in to Pocket';
  $('authS').textContent = why || 'Sign in to start adding your own accounts and cards.';
  $('aLater').hidden = false;
  if (offline) { busy(true); say('Connect to the internet to sign in.'); }
}
$('aLater').addEventListener('click', () => { say(''); lockScreen(false); });
function memberShown(m) {
  const was = !$('aMember').hidden; $('aMember').hidden = !m;
  if (!m) { if (was) ask(); return; } // the family login signed out: back to the ordinary sign-in page
  const name = String(m.displayName || m.email.split('@')[0]).replace(/\b\w/g, c => c.toUpperCase());
  lockScreen(true); document.querySelector('.aswitch').hidden = false; $('aLater').hidden = false;
  $('authT').textContent = 'This is a family login';
  $('authS').textContent = `Signed in as ${name}, a family member. Family members add their expenses on the family page. To use your own Pocket, sign in below.`;
}
$('aMemberOut').addEventListener('click', async () => { try { await fa.signOut(auth); } catch (e) {} });
const guest = on => window.__guest?.set?.(on);

/* ---------- start ---------- */
window.__auth = { enabled: false, firstName: '', paint, profile, ask, get signedIn() { return !!user; } };
paint(); // at once, from this phone: sign-in loads from the internet and checks it afterwards
// Shortcut details (Back Tap / Bank SMS): load or make the private key when a sheet opens, in case sign-in finished before the page was ready.
window.__auth.getShortcut = async () => {
  if (shortcutInfo) return shortcutInfo;
  const u = owner();
  if (!u) return { error: 'signin' };
  if (!Fmod || !fdbRef) return { error: 'Pocket is still connecting. Close this and try again in a few seconds.' };
  try {
    const ref = Fmod.doc(fdbRef, 'users', u.uid, 'meta', 'shortcut');
    let k = (await Fmod.getDoc(ref)).data()?.k;
    if (!k) { k = Array.from(crypto.getRandomValues(new Uint8Array(18)), b => b.toString(16).padStart(2, '0')).join(''); await Fmod.setDoc(ref, { k }); }
    shortcutInfo = { uid: u.uid, key: k }; return shortcutInfo;
  } catch (er) { return { error: (er && (er.code || er.message)) || 'unknown' }; }
};
// Back Tap: replace the shortcut's secret key, so an old copy of the shortcut text stops working.
window.__auth.newShortcutKey = async () => {
  if (!Fmod || !fdbRef || !shortcutInfo) throw new Error('Sign in first.');
  const k = Array.from(crypto.getRandomValues(new Uint8Array(18)), b => b.toString(16).padStart(2, '0')).join('');
  await Fmod.setDoc(Fmod.doc(fdbRef, 'users', shortcutInfo.uid, 'meta', 'shortcut'), { k });
  shortcutInfo = { ...shortcutInfo, key: k };
  window.__core?.paintShortcut?.(shortcutInfo);
};
/* ---------- Automatic backups: a dated copy each day (last 30 kept) + the latest copy for the iCloud Shortcut ----------
   A Firestore document holds at most 1 MiB, so a copy bigger than BKPART is kept in pieces: the day's document plus
   "<day> #2", "<day> #3"… (n = how many). Pocket compresses copies first, so pieces are only needed for very large data. */
const BKMAX = 30, BKPART = 900000;
const bkPieces = (day, n) => Array.from({ length: Math.max(0, (n || 1) - 1) }, (_, i) => `${day} #${i + 2}`);
window.__auth.backups = {
  ready: () => !!(Fmod && fdbRef && owner()),
  async save(text, day, ic = text) { // ic: the iCloud Drive copy (sealed or plain), or false to leave it as it is
    const u = owner(); if (!u || !Fmod) return { error: 'signin' };
    const F = Fmod, metaRef = F.doc(fdbRef, 'users', u.uid, 'meta', 'backups'), at = Date.now();
    const parts = []; for (let i = 0; i < text.length; i += BKPART) parts.push(text.slice(i, i + BKPART));
    const ids = [day, ...bkPieces(day, parts.length)];
    for (let i = parts.length - 1; i >= 0; i--) await F.setDoc(F.doc(fdbRef, 'users', u.uid, 'backups', ids[i]), i ? { j: parts[i], at } : { j: parts[0], n: parts.length, at }); // the day's document last: it marks the copy complete
    const meta = (await F.getDoc(metaRef)).data() || {};
    const was = (meta.list || []).find(x => x.d === day);
    for (const id of bkPieces(day, was && was.n).slice(parts.length - 1)) { try { await F.deleteDoc(F.doc(fdbRef, 'users', u.uid, 'backups', id)); } catch (e) {} } // a smaller copy today: drop the extra pieces
    let list = (meta.list || []).filter(x => x.d !== day).concat([{ d: day, at, size: text.length, n: parts.length }]).sort((a, b) => b.d.localeCompare(a.d));
    for (const old of list.slice(BKMAX)) for (const id of [old.d, ...bkPieces(old.d, old.n)]) { try { await F.deleteDoc(F.doc(fdbRef, 'users', u.uid, 'backups', id)); } catch (e) {} }
    list = list.slice(0, BKMAX);
    // the latest copy, readable only with your private shortcut key (for the iCloud Drive shortcut, which reads one document)
    let icloud = false;
    try { const sc = await window.__auth.getShortcut(); if (ic !== false && sc && sc.key && ic.length <= BKPART) { await F.setDoc(F.doc(fdbRef, 'users', u.uid, 'bk', sc.key), { json: ic, at, day, sealed: ic !== text }); icloud = true; } } catch (e) {}
    await F.setDoc(metaRef, { list, last: Date.now(), icloudCopy: icloud }, { merge: true });
    return { ok: true, list };
  },
  async list() { const u = owner(); if (!u || !Fmod) return []; try { return ((await Fmod.getDoc(Fmod.doc(fdbRef, 'users', u.uid, 'meta', 'backups'))).data() || {}).list || []; } catch (e) { return []; } },
  async get(day) {
    const u = owner(); if (!u || !Fmod) return null;
    const read = async id => ((await Fmod.getDoc(Fmod.doc(fdbRef, 'users', u.uid, 'backups', id))).data() || null);
    const d = await read(day); if (!d) return null;
    const rest = await Promise.all(bkPieces(day, d.n).map(read));
    return rest.some(x => !x) ? null : [d, ...rest].map(x => x.j).join('');
  },
  async icloudUrl() { const sc = await window.__auth.getShortcut(); if (!sc || !sc.key) return null; return `https://firestore.googleapis.com/v1/projects/finance-tracker-c993d/databases/(default)/documents/users/${sc.uid}/bk/${sc.key}`; }
};
if (!firebaseConfig || !firebaseConfig.apiKey) {
  try { localStorage.removeItem('sc.authOn'); } catch (e) {}
  lockScreen(false); paint();
} else {
  try { localStorage.setItem('sc.authOn', '1'); } catch (e) {}
  window.__auth.enabled = true;
  try {
    const [app, A, F] = await Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')]);
    fa = A;
    const fbApp = app.initializeApp(firebaseConfig);
    auth = A.getAuth(fbApp);
    let fdb; try { fdb = F.initializeFirestore(fbApp, { localCache: F.persistentLocalCache() }); } catch (e) { fdb = F.getFirestore(fbApp); }
    Fmod = F; fdbRef = fdb;
    // the shared family space (famshare.js): a path is "families/<uid>/view/budget"; times come back as milliseconds
    const ref = p => F.doc(fdb, ...p.split('/')), ms = d => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v && v.toMillis ? v.toMillis() : v]));
    window.__auth.store = {
      uid: () => user && user.uid,
      set: (p, d, merge) => F.setDoc(ref(p), d, merge ? { merge: true } : {}),
      del: p => F.deleteDoc(ref(p)),
      get: async p => { const d = await F.getDoc(ref(p)); return d.exists() ? ms(d.data()) : null; },
      listen: (p, cb) => F.onSnapshot(F.collection(fdb, ...p.split('/')), q => cb(q.docs.map(x => ({ id: x.id, ...ms(x.data()) }))), er => console.warn('family share', er)),
      time: v => F.Timestamp.fromMillis(v),
      // a member's login, made from a second Firebase app so your own sign-in stays as it is.
      // done(true) keeps it; done(false) removes it again (a later step failed), so the username stays free
      async newUser(email, password) {
        const two = app.initializeApp(firebaseConfig, 'member' + Date.now()), a2 = A.getAuth(two), end = () => app.deleteApp(two).catch(() => {});
        let c; try { c = await A.createUserWithEmailAndPassword(a2, email, password); } catch (er) { end(); throw er; }
        return { uid: c.user.uid, done: async keep => { try { if (!keep) await A.deleteUser(c.user); await A.signOut(a2); } finally { end(); } } };
      } };
    // Each account's data lives at users/{uid}/data/{part}; Firestore rules only let that account read or write it.
    const adapter = uid => { const col = F.collection(fdb, 'users', uid, 'data'); return { collection: () => ({
      get: async () => { const q = await F.getDocs(col); return { docs: q.docs.map(d => ({ id: d.id, at: d.data().at || 0, data: () => JSON.parse(d.data().j || '{}') })) }; },
      doc: id => ({ set: b => F.setDoc(F.doc(col, id), { j: JSON.stringify(b), at: Date.now() }), delete: () => F.deleteDoc(F.doc(col, id)),
        // written only if the account's copy is still the one this device saw (its save time), else refused as 'pocket/changed'
        setIf: (b, seen) => F.runTransaction(fdb, async t => { const r = F.doc(col, id), d = await t.get(r), at = d.exists() ? (d.data().at || 0) : 0;
          if (at !== seen) { const e = new Error('changed on another device'); e.code = 'pocket/changed'; throw e; }
          const now = Math.max(Date.now(), at + 1); t.set(r, { j: JSON.stringify(b), at: now }); return now; }) }) }) }; };
    let unlisten = null;
    sync = async u => {
      if (unlisten) { unlisten(); unlisten = null; }
      if (unInbox) { unInbox(); unInbox = null; }
      if (!u) { window.__core?.detachCloud?.(); return; }
      for (let i = 0; i < 50 && !window.__core?.attachCloud; i++) await new Promise(r => setTimeout(r, 100));
      const col = F.collection(fdb, 'users', u.uid, 'data');
      try {
        await window.__core.attachCloud(adapter(u.uid), u.uid, cb => { unlisten = F.onSnapshot(col, q => { if (q.metadata.hasPendingWrites || q.metadata.fromCache) return; cb(q.docs.map(d => ({ id: d.id, b: JSON.parse(d.data().j || '{}'), at: d.data().at || 0 }))); }); });
      } catch (er) { console.error('sync', er); window.__core?.setSave?.('Sync failed – saved on this device'); }
      if (!window.__smsRetried && window.__retrySms) { window.__smsRetried = true; try { window.__retrySms(); } catch (er) { console.warn('sms retry', er); } }
      // Shortcut inbox: the Back Tap shortcut drops entries in users/{uid}/inbox using a secret key; Pocket files them and empties the inbox.
      try {
        const metaRef = F.doc(fdb, 'users', u.uid, 'meta', 'shortcut');
        let k = (await F.getDoc(metaRef)).data()?.k;
        if (!k) { k = Array.from(crypto.getRandomValues(new Uint8Array(18)), b => b.toString(16).padStart(2, '0')).join(''); await F.setDoc(metaRef, { k }); }
        shortcutInfo = { uid: u.uid, key: k };
        window.__core?.paintShortcut?.(shortcutInfo);
        unInbox = F.onSnapshot(F.collection(fdb, 'users', u.uid, 'inbox'), q => {
          for (const d of q.docs) {
            if (d.metadata.hasPendingWrites) continue;
            const v = d.data();
            const ok = window.__core?.importInbox?.({ id: d.id, amt: v.amt, note: v.note, where: v.where, inc: v.in, when: v.when, pay: v.pay });
            if (ok !== false) F.deleteDoc(d.ref).catch(() => {});
          }
          // your data is loaded by now: read skipped messages again with today's reader (once each time Pocket opens)
          if (!window.__smsRetried && window.__retrySms) { window.__smsRetried = true; try { window.__retrySms(); } catch (er) { console.warn('sms retry', er); } }
        });
      } catch (er) { console.error('inbox', er); }
    };
    A.getRedirectResult(auth).catch(er => { ask(); say(msgFor(er)); });
    A.onAuthStateChanged(auth, a => {
      // a family member's login on this phone (from the family page) is never opened as a Pocket: nothing is synced,
      // backed up or saved for it, and the sign-in page says whose login it is
      const u = isMemberLogin(a) ? null : a; memberShown(a && !u ? a : null);
      user = u;
      try { u ? localStorage.setItem('sc.user', u.uid) : localStorage.removeItem('sc.user'); } catch (e) {}
      if (u || $('aLater').hidden) lockScreen(false); paint();
      guest(!u); // signed out: explore with sample data; signed in: the sample is cleared before your own data loads
      if (u && window.__core) window.__core.show(location.hash.slice(1) || 'hub');
      if (sync) sync(u);
      dispatchEvent(new Event('pocket:store')); // the family space follows the account (famshare.js)
    });
  } catch (er) {
    // Offline and Firebase not cached yet: let a previously signed-in user in, otherwise ask to connect.
    let known = null; try { known = localStorage.getItem('sc.user'); } catch (e) {}
    if (known) { lockScreen(false); paint(); }
    else { offline = true; lockScreen(false); paint(); guest(true); }
  }
}
