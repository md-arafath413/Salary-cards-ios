"""Build 235: a family member's login is never opened as a Pocket, and an account that already has data ends the
first-time tips. A stand-in Firebase (made-up accounts) is served in place of the real one.
Run with the repo on localhost:8765."""
import json, asyncio, re
from playwright.async_api import async_playwright
from today import pin

BASE = 'http://localhost:8765/'
FB = re.compile(r'https://www\.gstatic\.com/firebasejs/.*/firebase-(app|auth|firestore)\.js')
# window.__fb: { user, docs } set before the page loads; writes recorded in window.__fb.writes
MODS = {
 'app': "export const initializeApp = () => ({}); export const deleteApp = async () => {};",
 'auth': """const S = () => window.__fb; let cb = null;
export const getAuth = () => { const a = { get currentUser() { return S().user; } }; return a; };
export const getRedirectResult = async () => null;
export const onAuthStateChanged = (a, f) => { cb = f; setTimeout(() => f(S().user), 50); return () => {}; };
export const signOut = async () => { S().user = null; cb && cb(null); };
export class GoogleAuthProvider {}
export const signInWithPopup = async () => {}, signInWithRedirect = async () => {}, signInWithEmailAndPassword = async () => {},
  createUserWithEmailAndPassword = async () => {}, sendPasswordResetEmail = async () => {}, updateProfile = async () => {}, deleteUser = async () => {};""",
 'firestore': """const S = () => window.__fb;
export const initializeFirestore = () => ({}), getFirestore = () => ({}), persistentLocalCache = () => ({});
export const collection = (db, ...p) => ({ p: p.join('/') }), doc = (c, ...p) => ({ p: [c.p, ...p].filter(Boolean).join('/') });
export const getDocs = async c => { S().reads.push(c.p); return { docs: Object.entries(S().docs).map(([id, b]) => ({ id, data: () => ({ j: JSON.stringify(b), at: 1 }) })) }; };
export const getDoc = async d => { S().reads.push(d.p); return { data: () => ({ k: 'key' }), exists: () => true }; };
export const setDoc = async d => { S().writes.push(d.p); }, deleteDoc = async () => {};
export const onSnapshot = () => () => {}, runTransaction = async () => 1;
export const Timestamp = { fromMillis: v => v };"""}

ACC = 'Test Bank Current Account ••9001'
HAS = {'tx-2026-12': {'items': [{'id': 't1', 'date': '2026-12-05', 'desc': 'POS SHOP', 'amount': -10.0, 'src': ACC, 'label': 'Shop', 'cat': 'shop', 'key': 'k1'}]},
       'settings': {'rules': {}, 'imports': [], 'plans': [], 'cards': []},
       'domestic': {'accounts': [{'id': 'a1', 'name': 'Test Bank', 'kind': 'bank', 'cur': 'AED'}], 'deposits': [], 'loans': [], 'rules': {}, 'imports': []}}

async def main():
    fails = 0
    def check(name, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        async def page(user, docs, ls=None):
            ctx = await b.new_context(service_workers='block', viewport={'width': 390, 'height': 844})
            await pin(ctx)  # the tests' fixed "today" (tests/today.py)
            async def fb(r):
                m = FB.match(r.request.url)
                await r.fulfill(status=200, content_type='text/javascript', body=MODS[m.group(1)]) if m else await r.abort()
            await ctx.route(lambda u: not u.startswith('http://localhost'), fb)
            await ctx.add_init_script("window.__fb = " + json.dumps({'user': user, 'docs': docs, 'writes': [], 'reads': []}) + ";"
                                      + "if(!sessionStorage.s){localStorage.clear();" + ''.join(f"localStorage.setItem({json.dumps(k)},{json.dumps(v)});" for k, v in (ls or {}).items()) + "sessionStorage.s=1}")
            pg = await ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(BASE + 'index.html'); await pg.wait_for_timeout(2500)
            return ctx, pg, errs

        # 1. a family member's login (from the family page, same site) on Pocket
        member = {'uid': 'm1', 'email': 'sara@members.finance-tracker-c993d.firebaseapp.com', 'displayName': 'Sara'}
        ctx, pg, errs = await page(member, {})
        r = await pg.evaluate("""() => ({ auth: !document.getElementById('auth').hidden, member: !document.getElementById('aMember').hidden,
            t: document.getElementById('authT').textContent, s: document.getElementById('authS').textContent,
            user: localStorage.getItem('sc.user'), fb: window.__fb, hello: (document.querySelector('#v-hub') || {}).innerText || '' })""")
        check('a family login shows the sign-in page, not a Pocket', r['auth'] and r['member'], r)
        check('…and says whose login it is', 'family login' in r['t'] and 'Sara' in r['s'], (r['t'], r['s']))
        check('nothing is read from or written to an account for it', not r['fb']['writes'] and not [x for x in r['fb']['reads'] if x.startswith('users/m1')], r['fb'])
        check('this phone is not marked signed in as that login', r['user'] is None, r['user'])
        check('the greeting never uses the family member\'s name', 'Sara' not in r['hello'], r['hello'][:80])
        sh = await pg.evaluate("async () => [await window.__auth.getShortcut(), window.__auth.backups.ready()]")
        check('shortcut and backups do not use the family login', sh[0].get('error') == 'signin' and sh[1] is False, sh)
        await pg.click('#aMemberOut'); await pg.wait_for_timeout(300)
        r = await pg.evaluate("() => ({ member: !document.getElementById('aMember').hidden, t: document.getElementById('authT').textContent })")
        check('signing out of it goes back to the ordinary sign-in page', not r['member'] and r['t'] == 'Sign in to Pocket', r)
        check('no page errors (member)', not errs, errs)
        await ctx.close()

        # 2. an owner account that already has data, on a phone marked new (tips would show)
        owner = {'uid': 'u1', 'email': 'owner@example.com', 'displayName': 'Test Owner'}
        ctx, pg, errs = await page(owner, HAS, {'sc.ftx.new': '1', 'sc.ftx.welcome': '1'})
        await pg.wait_for_timeout(800)
        await pg.evaluate("() => window.__core.show('accounts')"); await pg.wait_for_timeout(300)
        r = await pg.evaluate("""() => ({ newMark: localStorage.getItem('sc.ftx.new'), tips: document.querySelectorAll('.ftx-tip').length,
            setup: !!document.getElementById('ftxSetup'), auth: !document.getElementById('auth').hidden, reads: window.__fb.reads })""")
        check('an owner account opens as a Pocket (synced)', not r['auth'] and 'users/u1/data' in r['reads'], r)
        check('an account with data ends the first-time marks', r['newMark'] is None, r)
        check('no tip and no set-up card after its data arrives', r['tips'] == 0 and not r['setup'], r)
        check('no page errors (owner)', not errs, errs)
        await ctx.close()

        # 3. a truly new account (nothing saved yet) keeps its tips
        ctx, pg, errs = await page({'uid': 'u2', 'email': 'new@example.com', 'displayName': 'New'}, {}, {'sc.ftx.new': '1', 'sc.ftx.welcome': '1'})
        await pg.wait_for_timeout(800)
        await pg.evaluate("() => window.__core.show('accounts')"); await pg.wait_for_timeout(300)
        r = await pg.evaluate("() => ({ newMark: localStorage.getItem('sc.ftx.new'), tips: document.querySelectorAll('.ftx-tip').length })")
        check('a new account still gets its tips', r['newMark'] == '1' and r['tips'] == 1, r)
        check('no page errors (new)', not errs, errs)
        await ctx.close()

        # 4. "I already have an account" on the welcome doesn't leave the phone marked new
        ctx, pg, errs = await page(None, {})
        await pg.wait_for_timeout(500)
        has = await pg.evaluate("() => !!document.querySelector('[data-ftx=\"signin\"]')")
        if has:
            await pg.evaluate("() => document.querySelector('[data-ftx=\"signin\"]').click()"); await pg.wait_for_timeout(300)
        n = await pg.evaluate("() => localStorage.getItem('sc.ftx.new')")
        check('"I already have an account" clears the new mark', has and n is None, (has, n))
        await ctx.close()
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED')
    raise SystemExit(1 if fails else 0)

asyncio.run(main())
