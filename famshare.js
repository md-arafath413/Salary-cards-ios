/* Pocket · Family members (plan: claude/pocket-family-members-plan.md, 27 Dec).
   Your Pocket owns the family budget (dom.family). The shared family space in Firestore carries only what members need:
     families/{you}/view/budget      this month's budget as members see it (you publish it; they read it)
     families/{you}/members/{m}      a member: name, parts they may add to, language, blocked (you write it)
     families/{you}/entries/{id}     expenses members add; your Pocket takes them into the family budget by id
     memberOf/{m}                    { fid: you }: tells a member's phone which family it belongs to
   firestore.rules decides who may do what. Nothing is shared until you give someone a login. */
import { famMonth, famBudget } from './family.js';
import { firebaseConfig, memberDomain } from './firebase-config.js';
const C = window.__core;
const store = () => window.__auth && window.__auth.store;
const iso = d => C.iso(d);
const thisMonth = () => iso(new Date()).slice(0, 7);
const withLogin = fam => (fam.people || []).filter(p => p.uid);

// the family's country: the one its budgets are kept in (a budget this month first)
export function famRegion(fam, m) {
  const keys = Object.keys(fam.budgets || {}), here = keys.filter(k => k.endsWith('|' + m)).map(k => k.split('|')[0]);
  return fam.region && (here.includes(fam.region) || !here.length) ? fam.region : here[0] || fam.region || 'IN';
}

/* What members see: the whole month, read-only. A part kept for a person shows that person's name (your "Mom" is
   for you). A part is open for members' expenses when its money has been given and it tracks spending. */
export function memberView(fam, m = thisMonth()) {
  const ctry = famRegion(fam, m), S = famMonth(fam, m, ctry); if (!S) return null;
  const person = id => (fam.people || []).find(p => p.id === id);
  const parts = S.cats.filter(c => !c.pool).map(c => {
    const p = c.person && person(c.person);
    return { id: c.id, name: p ? p.name : c.name, person: p ? p.id : '', toSpend: c.toSpend, given: c.handed, spent: c.logged, inHand: c.withThem, direct: c.direct, left: c.left, track: !!c.track };
  });
  const counted = S.rows.filter(e => e.remote).map(e => e.id);
  // num: your number style (Settings › Currency & Format), for the family page
  return { v: 1, m, ctry, cur: S.cur, num: (C.prefs && C.prefs().num) || '', toSpend: S.avail, used: S.used, left: S.left, parts,
    open: parts.filter(p => p.track && p.given > 0).map(p => p.id), people: (fam.people || []).filter(p => !p.archived).map(p => ({ id: p.id, name: p.name })), counted };
}

/* Members' expenses into the family budget: one record per id, marked with who added it.
   docs: [{ id, kind, amt, cat, note, method, date, by, at, deleted }] → true when something changed */
export function mergeEntries(fam, docs, ctry) {
  let changed = false;
  for (const d of docs) {
    if (!['expense', 'rent'].includes(d.kind) || !(d.amt > 0) || !d.date) continue;
    const p = (fam.people || []).find(x => x.uid === d.by), rent = d.kind === 'rent';
    // rent a member received in cash: they hold it; where it goes and how it counts waits for you (ask)
    const rec = { kind: d.kind, amt: d.amt, cat: rent ? '' : d.cat || '', note: rent ? '' : d.note || '', method: rent ? 'cash' : d.method === 'bank' ? 'bank' : 'cash', date: d.date, member: p ? p.id : '', ctry, status: 'ok', at: d.at || Date.now(), by: 'member', remote: d.by };
    const e = (fam.entries ||= []).find(x => x.id === d.id);
    if (!e) { if (d.deleted) continue; fam.entries.push({ id: d.id, ...rec, ...(rent ? { ask: 1 } : {}) }); changed = true; continue; }
    const want = { ...rec, ...(rent ? { cat: e.cat || '' } : {}), ctry: e.ctry || ctry, deleted: d.deleted ? e.deleted || Date.now() : undefined };
    if (Object.keys(want).some(k => (e[k] ?? null) !== (want[k] ?? null))) { Object.assign(e, want); if (!d.deleted) delete e.deleted; changed = true; }
  }
  return changed;
}

// your change to a member's expense goes back to the shared copy, so their phone and yours agree
C.famPush = e => {
  const S = store(), me = S && S.uid(); if (!me || !e || !e.remote) return;
  S.set(`families/${me}/entries/${e.id}`, { id: e.id, kind: e.kind === 'rent' ? 'rent' : 'expense', amt: e.amt, cat: e.kind === 'rent' ? '' : e.cat, note: e.note || '', method: e.method, date: e.date, by: e.remote, at: S.time(e.at || Date.now()), deleted: !!e.deleted })
    .catch(er => console.warn('family share', er));
};

/* ---------- logins ---------- */
// a member's sign-in address: never mailed, only a name Firebase accepts (a real domain, so its email check passes)
// Firebase's reason, in words you can act on (the code stays at the end, for checking)
export function loginError(er) {
  const c = String((er && er.code) || ''), why = {
    'auth/email-already-in-use': 'That username is taken. Try another.',
    'auth/operation-not-allowed': 'Email and password sign-in is off in Firebase. Turn it on: Firebase › Authentication › Sign-in method › Email/Password.',
    'auth/admin-restricted-operation': 'Firebase doesn’t allow new accounts. Turn it on: Firebase › Authentication › Settings › User actions › Enable create (sign-up).',
    'auth/weak-password': 'Firebase wants a stronger password. Try a longer one.',
    'auth/password-does-not-meet-requirements': 'The password doesn’t meet your Firebase password rules. Try a longer one with letters and numbers.',
    'auth/invalid-email': 'Firebase didn’t accept that username. Use letters and numbers only.',
    'auth/network-request-failed': 'No connection. Try again online.',
    'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
    'permission-denied': 'Firebase refused the member record: paste the latest Pocket rules in Firebase (Firestore › Rules › Publish), then try again.' }[c];
  return (why || 'The login could not be made.') + (c ? ` (${c})` : er && er.message ? ` (${er.message})` : '');
}
export const loginOk = u => /^[a-z0-9][a-z0-9._-]{2,29}$/.test(u);
const memberDoc = (fam, p) => ({ name: p.name, parts: (p.parts || []).filter(id => (famBudget(fam, thisMonth(), famRegion(fam, thisMonth())) || { cats: [] }).cats.some(c => c.id === id)), lang: p.lang === 'ta' ? 'ta' : 'en', blocked: !!p.blocked, rent: !!p.rent });

// a new login for a person (a second one replaces the first: the old one is blocked)
C.famLogin = async (p, username, password) => {
  const S = store(), me = S && S.uid(); if (!me) throw new Error('Sign in to Pocket first.');
  const u = String(username || '').trim().toLowerCase();
  if (!loginOk(u)) throw new Error('A username is 3 to 30 letters or numbers (. _ - allowed), starting with a letter or number.');
  if (String(password || '').length < 8) throw new Error('A password needs at least 8 characters.');
  let made; try { made = await S.newUser(`${u}@${memberDomain}`, password); } catch (er) { throw new Error(loginError(er)); }
  const fam = C.dom.family, old = p.uid, m = made.uid;
  try {
    await S.set(`families/${me}/members/${m}`, memberDoc(fam, p));
    await S.set(`memberOf/${m}`, { fid: me });
  } catch (er) { await S.del(`families/${me}/members/${m}`).catch(() => {}); await made.done(false).catch(() => {}); throw new Error(loginError(er)); }
  await made.done(true).catch(() => {});
  if (old) { await S.set(`families/${me}/members/${old}`, { blocked: true }, true).catch(() => {}); await S.del(`memberOf/${old}`).catch(() => {}); }
  Object.assign(p, { uid: m, login: u, oldUids: old ? [...(p.oldUids || []), old] : p.oldUids });
  lastView = ''; publish();
  return u;
};
// name, parts, language or blocked changed: the member's record follows
C.famMemberSync = p => {
  const S = store(), me = S && S.uid(); if (!me || !p || !p.uid) return;
  S.set(`families/${me}/members/${p.uid}`, memberDoc(C.dom.family, p)).catch(er => console.warn('family share', er));
};

/* ---------- publish and listen ---------- */
let lastView = '', timer = 0, unlisten = null, listening = '';
function publish() {
  const S = store(), me = S && S.uid(), fam = C.dom && C.dom.family; if (!me || !fam || !withLogin(fam).length) return;
  const v = memberView(fam); if (!v) return;
  const j = JSON.stringify(v); if (j === lastView) return; lastView = j;
  S.set(`families/${me}/view/budget`, { ...v, at: Date.now() }).catch(er => { lastView = ''; console.warn('family share', er); });
}
function listen() {
  const S = store(), me = S && S.uid(), fam = C.dom && C.dom.family;
  if (!me || !fam || !withLogin(fam).length) return;
  if (listening === me) return; if (unlisten) unlisten(); listening = me;
  unlisten = S.listen(`families/${me}/entries`, docs => {
    const f = C.dom.family; if (!f) return;
    if (mergeEntries(f, docs, famRegion(f, thisMonth()))) { C.dpersist([], true); C.renderAll(); }
  });
}
const follow = () => { clearTimeout(timer); timer = setTimeout(() => { try { listen(); publish(); } catch (er) { console.warn('family share', er); } }, 1500); };
C.onChange('family share', follow); // the member view follows your data, not each drawing
addEventListener('pocket:store', () => { if (unlisten) { unlisten(); unlisten = null; } listening = ''; lastView = ''; follow(); });

/* self-check (made-up data) */
{
  const f = { region: 'IN', people: [{ id: 'p1', name: 'Asha', uid: 'u1' }], allocs: [], entries: [], budgets: { 'IN|2030-01': { total: 3000, cur: 'INR', cats: [{ id: 'a', name: 'Mom', alloc: 1000, person: 'p1', track: true }, { id: 'b', name: 'House', alloc: 2000 }], rentMode: 'extra' } } };
  console.assert(mergeEntries(f, [{ id: 'x1', kind: 'expense', amt: 50, cat: 'a', note: 'Tea', method: 'cash', date: '2030-01-03', by: 'u1', at: 5 }], 'IN') && f.entries[0].member === 'p1', 'famshare merge');
  console.assert(!mergeEntries(f, [{ id: 'x1', kind: 'expense', amt: 50, cat: 'a', note: 'Tea', method: 'cash', date: '2030-01-03', by: 'u1', at: 5 }], 'IN'), 'famshare merge again: nothing new');
  const v = memberView(f, '2030-01');
  console.assert(v.parts[0].name === 'Asha' && v.parts[1].name === 'House' && !v.open.length && v.counted[0] === 'x1', 'famshare view', v);
}
