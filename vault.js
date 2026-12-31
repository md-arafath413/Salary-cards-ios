// The vault: card numbers and card photos, encrypted on this device before they are saved, readable only in your account.
// One random data key (AES-GCM 256) encrypts everything. It is saved in your account only wrapped twice: by your wallet
// password and by a recovery code shown once at set-up. Each device asks for the password once and keeps the key in
// this device's store (cleared when you sign out); App Lock (Face ID / PIN) then decides when the vault opens.
// Documents: users/{uid}/meta/vault (the wrapped key), users/{uid}/vault/{id} (one encrypted item each, ≤ ~1 MB).
const ITER = 310000, KEYDEV = 'vault.key', enc = new TextEncoder(), dec = new TextDecoder();
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const store = () => window.__auth && window.__auth.store, core = () => window.__core;
const uid = () => { const S = store(); return S && S.uid && S.uid(); };

async function kek(secret, salt) { // the key that wraps the data key, from the password or the recovery code
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function seal(key, bytes) { const iv = crypto.getRandomValues(new Uint8Array(12)); return { iv: b64(iv), ct: b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes))) }; }
async function open(key, box) { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.ct))); }
const asKey = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']); // not extractable: can't be read back out
// recovery code: 24 letters/digits without look-alikes (0/O, 1/I), shown as 6 groups of 4
const ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const newCode = () => [...crypto.getRandomValues(new Uint8Array(24))].map(b => ABC[b % 32]).join('').match(/.{4}/g).join('-');
const normCode = s => String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/I/g, '1');

let key = null, keyFor = null; // the data key on this device, once known, and whose account it is
const metaPath = () => `users/${uid()}/meta/vault`, itemPath = id => `users/${uid()}/vault/${id}`;
const meta = async () => { const S = store(); if (!S || !uid()) throw new Error('signin'); return S.get(metaPath()); };
async function wrapBoth(raw, password, code) {
  const sp = crypto.getRandomValues(new Uint8Array(16)), sr = crypto.getRandomValues(new Uint8Array(16));
  return { v: 1, iter: ITER, sp: b64(sp), wp: await seal(await kek(password, sp), raw), sr: b64(sr), wr: await seal(await kek(normCode(code), sr), raw), at: Date.now() };
}
async function keep(raw) { key = await asKey(raw); keyFor = uid(); try { await core().devPut(KEYDEV, { uid: keyFor, key }); } catch (e) { core().fault && core().fault('keeping the vault key on this device', e); } }
// the key belongs to one account: another account on this phone never uses it
async function deviceKey() { if (key && keyFor === uid()) return key; key = null; try { const k = await core().devGet(KEYDEV); if (k && k.uid === uid() && k.key && k.key.type === 'secret') { key = k.key; keyFor = k.uid; } } catch (e) {} return key; }
const checkPw = p => String(p || '').length >= 8 ? '' : 'Use at least 8 characters.';

const vault = {
  // 'signin' (no account), 'new' (no wallet password yet), 'locked' (set, not on this device), 'ready'
  async state() { if (!uid()) return 'signin'; if (await deviceKey()) return 'ready'; return (await meta()) ? 'locked' : 'new'; },
  checkPw,
  // first time in this account: returns the recovery code to show once
  async setup(password) {
    const bad = checkPw(password); if (bad) throw new Error(bad);
    if (await meta()) throw new Error('A wallet password is already set. Unlock with it instead.');
    const raw = crypto.getRandomValues(new Uint8Array(32)), code = newCode();
    await store().set(metaPath(), await wrapBoth(raw, password, code));
    await keep(raw); raw.fill(0); return code;
  },
  // on this device, once: the password (or the recovery code); false when it isn't right
  async unlock(secret, byCode = false) {
    const m = await meta(); if (!m) throw new Error('No wallet password yet.');
    try { const raw = await open(await kek(byCode ? normCode(secret) : secret, unb64(byCode ? m.sr : m.sp)), byCode ? m.wr : m.wp); await keep(raw); raw.fill(0); return true; }
    catch (e) { if (e && e.name === 'OperationError') return false; throw e; }
  },
  // a new password (from the old one, or the recovery code): only the wrapped key changes, never the items; a new recovery code too
  async change(secret, byCode, password) {
    const bad = checkPw(password); if (bad) throw new Error(bad);
    const m = await meta(); let raw;
    try { raw = await open(await kek(byCode ? normCode(secret) : secret, unb64(byCode ? m.sr : m.sp)), byCode ? m.wr : m.wp); } catch (e) { return null; }
    const code = newCode(); await store().set(metaPath(), await wrapBoth(raw, password, code)); await keep(raw); raw.fill(0); return code;
  },
  // one item: any JSON (a card's numbers) or bytes (a photo, kind 'b')
  async put(id, value) {
    const k = await deviceKey(); if (!k) throw new Error('locked');
    const bytes = value instanceof Uint8Array ? value : enc.encode(JSON.stringify(value));
    const box = await seal(k, bytes); if (box.ct.length > 1000000) throw new Error('too big');
    await store().set(itemPath(id), { ...box, b: value instanceof Uint8Array ? 1 : 0, at: Date.now() });
  },
  async get(id) {
    const k = await deviceKey(); if (!k) throw new Error('locked');
    const d = await store().get(itemPath(id)); if (!d) return null;
    const bytes = await open(k, d); return d.b ? bytes : JSON.parse(dec.decode(bytes));
  },
  del: id => store().del(itemPath(id)),
  // for a backup: the wrapped key and the encrypted card numbers as they are (photos stay in the account: too big for a backup)
  async export(ids) {
    const S = store(); if (!S || !uid()) return null; const m = await meta(); if (!m) return null;
    const items = {}; for (const id of ids) { const d = await S.get(itemPath(id)); if (d && !d.b) items[id] = { iv: d.iv, ct: d.ct, b: 0, at: d.at }; }
    return { meta: m, items };
  },
  // restoring a backup: its numbers come back into the vault they were made with. An account that has another wallet
  // password already can't read them (a different key), so they are left out and said so: 'other'
  async import(pack) {
    if (!pack || !pack.meta || !pack.items) return 'none'; const S = store(); if (!S || !uid()) return 'signin';
    const m = await meta();
    if (m && (m.sp !== pack.meta.sp || m.wp.ct !== pack.meta.wp.ct) && m.sr !== pack.meta.sr) return 'other';
    if (!m) await S.set(metaPath(), pack.meta);
    for (const [id, box] of Object.entries(pack.items)) if (!(await S.get(itemPath(id)))) await S.set(itemPath(id), box);
    return 'ok';
  },
  // forget the key on this device (the account keeps the vault)
  async forget() { key = keyFor = null; try { await core().devPut(KEYDEV, null); } catch (e) {} }
};
window.__vault = vault;
if (window.__core) window.__core.vault = vault;
export default vault;
