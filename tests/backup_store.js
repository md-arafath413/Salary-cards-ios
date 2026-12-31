// auth.js backups.save/get against a stand-in Firestore (1 MiB per document): pieces, re-saves, the 30-copy limit.
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'auth.js'), 'utf8');
const a = src.indexOf('const BKMAX'), b = src.indexOf('  async icloudUrl()');
const db = new Map(), LIMIT = 1048576;
const Fmod = { doc: (_, ...p) => p.join('/'), setDoc: async (k, v, o) => { const s = JSON.stringify(v); if (s.length > LIMIT) throw new Error('document too big: ' + k); db.set(k, o && o.merge ? { ...(db.get(k) || {}), ...v } : v); },
  getDoc: async k => ({ data: () => db.get(k) }), deleteDoc: async k => { db.delete(k); } };
const window = { __auth: { getShortcut: async () => ({ key: 'K', uid: 'u' }) } }, auth = { currentUser: { uid: 'u' } }, fdbRef = {};
const owner = () => auth.currentUser; // auth.js: the signed-in account unless it is a family member's login
const B = new Function('Fmod', 'window', 'auth', 'fdbRef', 'owner', src.slice(a, b) + '  };\n return window.__auth.backups;')(Fmod, window, auth, fdbRef, owner);
const ok = (name, c) => console.log((c ? 'OK   ' : 'FAIL ') + name);
(async () => {
  const big = 'x'.repeat(2500000), small = 'y'.repeat(300000);
  let r = await B.save(big, '2026-12-17');
  ok('a 2.5 MB copy saves in 3 pieces', r.ok && r.list[0].n === 3 && db.has('users/u/backups/2026-12-17 #3'));
  ok('it reads back whole', (await B.get('2026-12-17')) === big);
  ok('a copy in pieces is not sent to the one-document shortcut copy', !db.has('users/u/bk/K'));
  r = await B.save(small, '2026-12-17');
  ok('saving a smaller copy the same day drops the old pieces', !db.has('users/u/backups/2026-12-17 #2') && (await B.get('2026-12-17')) === small);
  ok('a one-piece copy goes to the shortcut copy', db.get('users/u/bk/K').json === small);
  for (let d = 1; d <= 31; d++) await B.save(d === 1 ? big : small, `2026-11-${String(d).padStart(2, '0')}`);
  const list = await B.list();
  ok('only the newest 30 copies are kept, with their pieces', list.length === 30 && !db.has('users/u/backups/2026-11-01') && !db.has('users/u/backups/2026-11-01 #2'));
  db.delete('users/u/backups/2026-11-30 #2'); await B.save(big, '2026-11-30'); db.delete('users/u/backups/2026-11-30 #2');
  ok('a copy with a missing piece reads as missing, not as damaged data', (await B.get('2026-11-30')) === null);
})().catch(e => { console.log('FAIL backup_store crashed: ' + e.message); process.exit(1); });
