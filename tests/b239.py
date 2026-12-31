"""Build 239: the vault. Card numbers and photos are encrypted on the device; the wallet password and the recovery code
each open it; a new password keeps every item readable; another account on the same phone never uses the key; the key
lives in the device store that signing out deletes. A stand-in Firebase (made-up accounts, an in-memory database).
Run with the repo on localhost:8765."""
import json, asyncio, re
from playwright.async_api import async_playwright

FB = re.compile(r'https://www\.gstatic\.com/firebasejs/.*/firebase-(app|auth|firestore)\.js')
MODS = {
 'app': "export const initializeApp = () => ({}); export const deleteApp = async () => {};",
 'auth': """const S = () => window.__fb; let cb = null;
export const getAuth = () => ({ get currentUser() { return S().user; } });
export const getRedirectResult = async () => null;
export const onAuthStateChanged = (a, f) => { cb = f; window.__fbAs = u => { S().user = u; f(u); }; setTimeout(() => f(S().user), 50); return () => {}; };
export const signOut = async () => { S().user = null; cb && cb(null); };
export class GoogleAuthProvider {}
export const signInWithPopup = async () => {}, signInWithRedirect = async () => {}, signInWithEmailAndPassword = async () => {},
  createUserWithEmailAndPassword = async () => {}, sendPasswordResetEmail = async () => {}, updateProfile = async () => {}, deleteUser = async () => {};""",
 'firestore': """const S = () => window.__fb;
export const initializeFirestore = () => ({}), getFirestore = () => ({}), persistentLocalCache = () => ({});
export const collection = (db, ...p) => ({ p: p.join('/') }), doc = (c, ...p) => ({ p: [c.p, ...p].filter(Boolean).join('/') });
const snap = (p, v) => ({ id: p.split('/').pop(), exists: () => v !== undefined, data: () => v === undefined ? undefined : JSON.parse(v) });
export const getDocs = async c => ({ docs: Object.entries(S().db).filter(([k]) => k.startsWith(c.p + '/') && k.split('/').length === c.p.split('/').length + 1).map(([k, v]) => snap(k, v)) });
export const getDoc = async d => snap(d.p, S().db[d.p]);
export const setDoc = async (d, v) => { S().db[d.p] = JSON.stringify(v); }, deleteDoc = async d => { delete S().db[d.p]; };
export const onSnapshot = () => () => {}, runTransaction = async () => 1;
export const Timestamp = { fromMillis: v => v };"""}

async def main():
    fails = 0
    def check(name, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(service_workers='block')
        async def fb(r):
            m = FB.match(r.request.url)
            await r.fulfill(status=200, content_type='text/javascript', body=MODS[m.group(1)]) if m else await r.abort()
        await ctx.route(lambda u: not u.startswith('http://localhost'), fb)
        await ctx.add_init_script("window.__fb = { user: { uid: 'u1', email: 'owner@example.com' }, db: {} }; if(!sessionStorage.s){localStorage.clear();localStorage.setItem('sc.ftx.welcome','1');sessionStorage.s=1}")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
        V = "window.__vault"
        r = await pg.evaluate(f"async () => {{ const s0 = await {V}.state(); let short = ''; try {{ await {V}.setup('short'); }} catch (e) {{ short = e.message; }}"
                              f" const code = await {V}.setup('test wallet pass 1'); return {{ s0, short, code, s1: await {V}.state() }}; }}")
        check('a new account starts with no wallet password', r['s0'] == 'new', r)
        check('a short password is refused', 'at least 8' in r['short'], r)
        check('set-up gives a recovery code (6 groups of 4)', re.fullmatch(r'([2-9A-HJ-NP-Z]{4}-){5}[2-9A-HJ-NP-Z]{4}', r['code'] or '') is not None, r)
        check('…and the vault is ready on this phone', r['s1'] == 'ready', r)
        code = r['code']
        r = await pg.evaluate(f"""async () => {{
          await {V}.put('c1', {{ number: '784-1990-1234567-1', holder: 'Test Person' }});
          const pic = new Uint8Array(5000).map((_, i) => i % 251); await {V}.put('c1.front', pic);
          const db = JSON.stringify(window.__fb.db), back = await {V}.get('c1'), bp = await {V}.get('c1.front');
          return {{ back, picOk: bp.length === 5000 && bp.every((v, i) => v === i % 251), plain: /1234567|Test Person/.test(db), keyDoc: Object.keys(window.__fb.db) }};
        }}""")
        check('a card\'s numbers read back', r['back'] == {'number': '784-1990-1234567-1', 'holder': 'Test Person'}, r['back'])
        check('a photo reads back byte for byte', r['picOk'])
        check('nothing readable is saved in the account (numbers, names)', not r['plain'], r['keyDoc'])
        check('the wrapped key and items sit under the account', 'users/u1/meta/vault' in r['keyDoc'] and 'users/u1/vault/c1' in r['keyDoc'], r['keyDoc'])
        r = await pg.evaluate(f"""async () => {{
          await {V}.forget(); const s = await {V}.state(); let locked = ''; try {{ await {V}.get('c1'); }} catch (e) {{ locked = e.message; }}
          const wrong = await {V}.unlock('not the password'), right = await {V}.unlock('test wallet pass 1');
          return {{ s, locked, wrong, right, after: (await {V}.get('c1')).number }}; }}""")
        check('another device (key forgotten) is locked and reads nothing', r['s'] == 'locked' and r['locked'] == 'locked', r)
        check('a wrong password doesn\'t open it; the right one does', r['wrong'] is False and r['right'] is True and r['after'] == '784-1990-1234567-1', r)
        r = await pg.evaluate(f"""async code => {{
          await {V}.forget(); const ok = await {V}.unlock(code.toLowerCase().replace(/-/g, ' '), true);
          const nc = await {V}.change(code, true, 'a new wallet pass 2'); await {V}.forget();
          const oldP = await {V}.unlock('test wallet pass 1'), oldC = await {V}.unlock(code, true), newP = await {V}.unlock('a new wallet pass 2');
          return {{ ok, nc: !!nc && nc !== code, oldP, oldC, newP, still: (await {V}.get('c1')).number }}; }}""", code)
        check('the recovery code opens it (any case, spaces instead of dashes)', r['ok'] is True, r)
        check('a new password from the code: old password and old code stop working, the new one works', r['nc'] and r['oldP'] is False and r['oldC'] is False and r['newP'] is True, r)
        check('…and every item is still readable', r['still'] == '784-1990-1234567-1', r)
        r = await pg.evaluate(f"""async () => {{
          const keyRow = await window.__core.devGet('vault.key');
          window.__fbAs({{ uid: 'u2', email: 'other@example.com' }}); await new Promise(r => setTimeout(r, 300));
          const s = await {V}.state(); let err = ''; try {{ await {V}.put('x', {{ a: 1 }}); }} catch (e) {{ err = e.message; }}
          window.__fbAs({{ uid: 'u1', email: 'owner@example.com' }}); await new Promise(r => setTimeout(r, 300));
          return {{ inDeviceStore: !!(keyRow && keyRow.uid === 'u1' && keyRow.key && keyRow.key.extractable === false), s, err, wrote: Object.keys(window.__fb.db).some(k => k.startsWith('users/u2/vault')) }}; }}""")
        check('the device key is kept in the store sign-out deletes, and can\'t be read out', r['inDeviceStore'], r)
        check('another account on this phone never uses the key', r['s'] == 'new' and r['err'] == 'locked' and not r['wrote'], r)
        check('App Lock off: the check says so (the caller asks another way)', await pg.evaluate("async () => (await window.__lock.confirm()) === false && window.__lock.on() === false"))
        check('no page errors', not errs, errs)
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED')
    raise SystemExit(1 if fails else 0)

asyncio.run(main())
