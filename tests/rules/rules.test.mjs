// firestore.rules, checked against Firebase's own emulator with made-up accounts:
// your data stays yours; the SMS and iCloud shortcuts keep working; a family member reads the family budget and adds
// (or changes) only their own expenses, only to parts open to them; nobody else can do anything with your family.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, serverTimestamp, setLogLevel } from 'firebase/firestore';
setLogLevel('error');
const env = await initializeTestEnvironment({ projectId: 'demo-pocket', firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') } });
let fails = 0, n = 0;
const t = async (name, p) => { n++; try { await p; console.log('OK  ', name); } catch (e) { fails++; console.log('FAIL', name, '·', e.message.split('\n')[0]); } };
const OWNER = 'owner1', MEM = 'mem1', OTHER = 'stranger', MEM2 = 'mem2';
const db = uid => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();
await env.withSecurityRulesDisabled(async c => { const d = c.firestore();
  await setDoc(doc(d, `users/${OWNER}/meta/shortcut`), { k: 'secret-key' });
  await setDoc(doc(d, `users/${OWNER}/bk/secret-key`), { b: 'backup' });
  await setDoc(doc(d, `users/${OWNER}/data/main`), { x: 1 });
  await setDoc(doc(d, `families/${OWNER}/members/${MEM}`), { name: 'Member One', parts: ['g', 'm'], lang: 'en' });
  await setDoc(doc(d, `families/${OWNER}/members/${MEM2}`), { name: 'Member Two', parts: ['g'], blocked: true });
  await setDoc(doc(d, `families/${OWNER}/members/mem3`), { name: 'Member Three', parts: ['g'], lang: 'en', rent: true });
  await setDoc(doc(d, `families/${OWNER}/view/budget`), { open: ['g'], month: '2026-12' });
  await setDoc(doc(d, `families/${OWNER}/entries/old1`), { id: 'old1', kind: 'expense', amt: 50, cat: 'g', method: 'cash', date: '2026-12-01', by: MEM, at: new Date(), note: 'Food – Bread' });
  await setDoc(doc(d, `families/${OWNER}/entries/old2`), { id: 'old2', kind: 'expense', amt: 70, cat: 'g', method: 'cash', date: '2026-12-01', by: OWNER, at: new Date() });
});
const E = (id, x = {}) => ({ id, kind: 'expense', amt: 120, cat: 'g', method: 'cash', date: '2026-12-27', by: MEM, at: serverTimestamp(), note: 'Food – Fruit', ...x });

// your own Pocket, as today
await t('you read and write your own data', assertSucceeds(setDoc(doc(db(OWNER), `users/${OWNER}/data/main`), { x: 2 })));
await t('a member cannot read your data', assertFails(getDoc(doc(db(MEM), `users/${OWNER}/data/main`))));
await t('a stranger cannot read your data', assertFails(getDoc(doc(db(OTHER), `users/${OWNER}/data/main`))));
await t('no one signed out can read your data', assertFails(getDoc(doc(db(null), `users/${OWNER}/data/main`))));
await t('iCloud shortcut reads the backup with the key', assertSucceeds(getDoc(doc(db(null), `users/${OWNER}/bk/secret-key`))));
await t('…but not with a wrong key', assertFails(getDoc(doc(db(null), `users/${OWNER}/bk/wrong-key`))));
await t('SMS shortcut adds to the inbox with the key', assertSucceeds(addDoc(collection(db(null), `users/${OWNER}/inbox`), { k: 'secret-key', note: 'AED 10 spent', where: 'sms' })));
await t('…but not with a wrong key', assertFails(addDoc(collection(db(null), `users/${OWNER}/inbox`), { k: 'nope', note: 'x' })));
await t('…and not with extra fields', assertFails(addDoc(collection(db(null), `users/${OWNER}/inbox`), { k: 'secret-key', note: 'x', evil: 1 })));

// family: what a member can do
await t('a member reads the family budget', assertSucceeds(getDoc(doc(db(MEM), `families/${OWNER}/view/budget`))));
await t('a member reads their own access', assertSucceeds(getDoc(doc(db(MEM), `families/${OWNER}/members/${MEM}`))));
await t("a member cannot read another member's access", assertFails(getDoc(doc(db(MEM), `families/${OWNER}/members/${MEM2}`))));
await t('a member reads the family expenses', assertSucceeds(getDoc(doc(db(MEM), `families/${OWNER}/entries/old2`))));
await t('a member adds an expense to an open part allowed to them', assertSucceeds(setDoc(doc(db(MEM), `families/${OWNER}/entries/n1`), E('n1'))));
await t('…not to a part allowed to them but not open yet (money not given)', assertFails(setDoc(doc(db(MEM), `families/${OWNER}/entries/n2`), E('n2', { cat: 'm' }))));
await t('…not to a part not allowed to them', assertFails(setDoc(doc(db(MEM), `families/${OWNER}/entries/n3`), E('n3', { cat: 'd' }))));
await t('…not in someone else\'s name', assertFails(setDoc(doc(db(MEM), `families/${OWNER}/entries/n4`), E('n4', { by: OWNER }))));
await t('…not with a made-up time', assertFails(setDoc(doc(db(MEM), `families/${OWNER}/entries/n5`), E('n5', { at: new Date(2020, 0, 1) }))));
await t('…not a negative or zero amount', assertFails(setDoc(doc(db(MEM), `families/${OWNER}/entries/n6`), E('n6', { amt: -5 }))));
await t('…not with extra fields', assertFails(setDoc(doc(db(MEM), `families/${OWNER}/entries/n7`), { ...E('n7'), approved: true })));
await t('a member changes their own expense', assertSucceeds(updateDoc(doc(db(MEM), `families/${OWNER}/entries/old1`), { amt: 60 })));
await t('a member removes their own expense (deleted: true)', assertSucceeds(updateDoc(doc(db(MEM), `families/${OWNER}/entries/old1`), { deleted: true })));
await t("a member cannot change someone else's expense", assertFails(updateDoc(doc(db(MEM), `families/${OWNER}/entries/old2`), { amt: 1 })));
await t('a member cannot really delete anything', assertFails(deleteDoc(doc(db(MEM), `families/${OWNER}/entries/old1`))));
await t('a member cannot move their expense to a part not allowed', assertFails(updateDoc(doc(db(MEM), `families/${OWNER}/entries/old1`), { cat: 'd' })));
const RENT = (id, by, x = {}) => ({ id, kind: 'rent', amt: 4000, cat: '', note: '', method: 'cash', date: '2026-12-27', by, at: serverTimestamp(), ...x });
await t('a member you allowed enters rent cash they received', assertSucceeds(setDoc(doc(db('mem3'), `families/${OWNER}/entries/r1`), RENT('r1', 'mem3'))));
await t('…not a member you did not allow', assertFails(setDoc(doc(db(MEM), `families/${OWNER}/entries/r2`), RENT('r2', MEM))));
await t('…not straight into a part (where it goes is yours to decide)', assertFails(setDoc(doc(db('mem3'), `families/${OWNER}/entries/r3`), RENT('r3', 'mem3', { cat: 'g' }))));
await t('…not as bank money', assertFails(setDoc(doc(db('mem3'), `families/${OWNER}/entries/r4`), RENT('r4', 'mem3', { method: 'bank' }))));
await t('a member cannot turn an expense into rent', assertFails(updateDoc(doc(db(MEM), `families/${OWNER}/entries/n1`), { kind: 'rent', cat: '' })));
await t('a member cannot change the budget', assertFails(setDoc(doc(db(MEM), `families/${OWNER}/view/budget`), { open: ['g', 'm', 'd'] })));
await t('a member cannot give themselves more parts', assertFails(updateDoc(doc(db(MEM), `families/${OWNER}/members/${MEM}`), { parts: ['g', 'm', 'd'] })));
await t('a blocked member reads nothing', assertFails(getDoc(doc(db(MEM2), `families/${OWNER}/view/budget`))));
await t('a blocked member adds nothing', assertFails(setDoc(doc(db(MEM2), `families/${OWNER}/entries/b1`), E('b1', { by: MEM2 }))));

// family: strangers and the owner
await t('a stranger reads nothing of the family', assertFails(getDoc(doc(db(OTHER), `families/${OWNER}/view/budget`))));
await t('a stranger adds nothing', assertFails(setDoc(doc(db(OTHER), `families/${OWNER}/entries/s1`), E('s1', { by: OTHER }))));
await t('a stranger cannot make themselves a member', assertFails(setDoc(doc(db(OTHER), `families/${OWNER}/members/${OTHER}`), { parts: ['g'] })));
await t('you add a member and point their phone at your family', assertSucceeds((async () => { const d = db(OWNER);
  await setDoc(doc(d, `families/${OWNER}/members/mem3`), { name: 'Member Three', parts: ['g'] }); await setDoc(doc(d, `memberOf/mem3`), { fid: OWNER }); })()));
await t('a member reads which family they belong to', assertSucceeds(getDoc(doc(db('mem3'), `memberOf/mem3`))));
await t("a stranger cannot point someone at their own family", assertFails(setDoc(doc(db(OTHER), `memberOf/mem3`), { fid: OTHER })));
await t("…nor at a family that didn't add them", assertFails(setDoc(doc(db(OTHER), `memberOf/mem9`), { fid: OTHER })));
await t('you change or remove any family expense', assertSucceeds(updateDoc(doc(db(OWNER), `families/${OWNER}/entries/n1`), { amt: 99 })));
await t('you publish the family budget', assertSucceeds(setDoc(doc(db(OWNER), `families/${OWNER}/view/budget`), { open: ['g', 'm'] })));

await env.cleanup();
console.log(`${n - fails} of ${n} rules checks passed`);
process.exit(fails ? 1 : 0);
