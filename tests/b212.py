"""Build 212, made-up data: family members add their own expenses.
Your side (index.html) with a stand-in for the shared family space:
- Members › a member › Edit: parts they can add to, their language, and a login (username + password) → the member's
  record and memberOf are written, and the person keeps the login.
- Your Pocket publishes the month as members see it: a part kept for a person shows the person's name; only a part
  whose money is given and that tracks spending is open.
- An expense the member adds comes into the family budget, marked with who added it; your removal goes back to them.
The member's phone (member.html) with a stand-in for Firebase:
- A wrong password is refused; the right one opens their language (Tamil), their name, the budget and the parts.
- Add expense offers only the parts open to them; it saves who added it; the figures move at once.
- English on a tap; a paused member sees only that their access is paused.
Run with the repo on localhost:8765:  python3 tests/b212.py"""
import json, asyncio, datetime, pathlib
from zoneinfo import ZoneInfo
from playwright.async_api import async_playwright
src = pathlib.Path(__file__).with_name('consistency.py').read_text()
ns = {}; exec(src[:src.index('async def main')], ns); DATA = ns['DATA']
from today import pin, TODAY as _TODAY  # the tests' one fixed today (Dubai date), the same the browser runs on
M = _TODAY.strftime('%Y-%m')
DATA['dom']['family'] = {"v": 3, "region": "IN", "people": [{"id": "p1", "name": "Asha", "relation": "Mother", "archived": ""}], "allocs": [], "audit": [],
  "entries": [{"id": "r1", "kind": "rent", "amt": 6000, "cat": "g", "member": "", "method": "cash", "date": f"{M}-02", "ctry": "IN", "status": "ok", "at": 1}],
  "budgets": {f"IN|{M}": {"total": 8000, "cur": "INR", "cats": [{"id": "g", "name": "General family", "alloc": 6000, "track": True}, {"id": "a", "name": "Mom", "alloc": 2000, "person": "p1"}], "rentMode": "included", "carry": "off"}}}

FAKE_STORE = """
window.__fakeDocs = {}; window.__fakeL = [];
window.__fakeStore = { uid: () => 'own1', time: v => v,
  set: async (p, d, merge) => { window.__fakeDocs[p] = merge ? { ...(window.__fakeDocs[p] || {}), ...d } : { ...d }; for (const [c, cb] of window.__fakeL) if (p.startsWith(c + '/')) cb(Object.entries(window.__fakeDocs).filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), ...v }))); },
  del: async p => { delete window.__fakeDocs[p]; },
  listen: (c, cb) => { window.__fakeL.push([c, cb]); cb([]); return () => {}; },
  newUser: async (email, pw) => { if (window.__fakeFail) throw { code: window.__fakeFail }; window.__fakeNew = [email, pw.length]; return { uid: 'mem1', done: async keep => { window.__fakeKept = keep; } }; } };
"""

MEMBER_API = """
(() => {
  const docs = { 'memberOf/mem1': { fid: 'own1' }, 'families/own1/members/mem1': { name: 'Asha', parts: ['g', 'a'], lang: 'ta', blocked: false },
    'families/own1/view/budget': VIEW };
  const ents = []; let user = null, onU = null; const W = []; window.__mdocs = docs; window.__ments = ents;
  const fire = () => { for (const [p, cb] of W) cb(p.endsWith('/entries') ? ents.map(e => ({ ...e })) : docs[p] || null); };
  window.__mfire = fire;
  window.__memberApi = {
    onUser: cb => { onU = cb; cb(user); },
    signIn: async (u, p) => { if (u !== 'asha' || p !== 'secret123') throw { code: 'auth/invalid-credential' }; user = 'mem1'; onU(user); },
    signOut: async () => { user = null; onU(null); },
    get: async p => docs[p] || null,
    watch: (p, cb, bad) => { if (docs['families/own1/members/mem1'].blocked && !p.includes('/members/')) { bad({ code: 'permission-denied' }); return () => {}; } W.push([p, cb]); cb(docs[p] || null); return () => {}; },
    watchAll: (p, cb) => { W.push([p, cb]); cb(ents.map(e => ({ ...e }))); return () => {}; },
    create: async (p, d) => { ents.push({ ...d, at: 99 }); window.__mcreated = [p, d]; fire(); },
    update: async (p, d) => { const e = ents.find(x => p.endsWith('/' + x.id)); Object.assign(e, d); fire(); } };
})();
"""

async def main():
    fails = 0
    def check(n, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', n, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', timezone_id='Asia/Dubai')
        await pin(ctx)  # the tests' fixed "today" (tests/today.py)
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('sc.hide','0');localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}}" + FAKE_STORE)
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        E = pg.evaluate; W = pg.wait_for_timeout; OK = "document.querySelector('#pkSheet button[value=ok]').click()"
        await pg.goto('http://localhost:8765/index.html'); await W(3500)
        await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait')")
        await E("window.__auth.store = window.__fakeStore; dispatchEvent(new Event('pocket:store')); window.__core.renderAll(); window.__core.show('family')"); await W(600)
        # your side: give Asha a login
        async def try_login(fail):
            await E(f"window.__fakeFail = {json.dumps(fail)}; document.querySelector('#v-family [data-fmmem=p1]').click()"); await W(400)
            await E(OK); await W(400)
            await E("document.getElementById('pk_login').value = 'asha'; document.getElementById('pk_pw').value = 'secret123'"); await E(OK); await W(600)
            msg = await E("document.getElementById('pkSheet').open ? document.getElementById('pkSheet').innerText : ''")
            await E(OK); await W(300); return msg
        msg = await try_login('auth/operation-not-allowed')
        check(f'Firebase’s reason is shown, with what to do: {msg[:120]!r}', 'Email/Password' in msg and 'auth/operation-not-allowed' in msg)
        # Firebase refuses the member record (rules not pasted): the half-made login is removed again
        await E("window.__fakeFail = null; window.__fakeStore._set = window.__fakeStore.set; window.__fakeStore.set = async (p, d, m) => { if (p.startsWith('memberOf/')) throw { code: 'permission-denied' }; return window.__fakeStore._set(p, d, m); }; 0")
        await E("document.querySelector('#v-family [data-fmmem=p1]').click()"); await W(400); await E(OK); await W(400)
        await E("document.getElementById('pk_login').value = 'asha'; document.getElementById('pk_pw').value = 'secret123'"); await E(OK); await W(600)
        msg = await E("document.getElementById('pkSheet').innerText"); await E(OK); await W(300)
        check(f'rules not pasted: says so, and the login is undone: {msg[:100]!r}', 'paste the latest Pocket rules' in msg and await E("window.__fakeKept === false && !window.__fakeDocs['families/own1/members/mem1'] && !window.__core.dom.family.people[0].uid"))
        await E("window.__fakeStore.set = window.__fakeStore._set; window.__fakeKept = null")
        await E("document.querySelector('#v-family [data-fmmem=p1]').click()"); await W(400)
        await E(OK); await W(400)
        form = await E("document.getElementById('pkSheet').innerText")
        check('the member form offers parts, language and a login', 'Can add expenses to' in form and 'Their language' in form and 'Login' in form and 'member.html' in form, form[:300])
        await E("""(() => { document.querySelector('[data-pkc=parts][value=g]').checked = true; document.querySelector('[data-pkc=parts][value=a]').checked = true;
          document.getElementById('pk_lang').value = 'ta'; document.getElementById('pk_login').value = 'Asha'; document.getElementById('pk_pw').value = 'secret123'; })()""")
        await E(OK); await W(800)
        done = await E("document.getElementById('pkSheet').open && document.getElementById('pkSheet').innerText")
        check(f'Login made, with the username: {str(done)[:90]!r}', bool(done) and 'Login made' in done and 'asha' in done)
        await E(OK); await W(300)
        D = await E("window.__fakeDocs")
        check('the member record: name, parts, language, rent', D.get('families/own1/members/mem1') == {'name': 'Asha', 'parts': ['g', 'a'], 'lang': 'ta', 'blocked': False, 'rent': False}, D.get('families/own1/members/mem1'))
        check('memberOf points the member at your family', D.get('memberOf/mem1') == {'fid': 'own1'})
        check('the sign-in address is made from the username', await E("window.__fakeNew[0]") == 'asha@members.finance-tracker-c993d.firebaseapp.com')
        check('the new login is kept', await E("window.__fakeKept") is True)
        pp = await E("window.__core.dom.family.people[0]")
        check('the person keeps the login', pp.get('uid') == 'mem1' and pp.get('login') == 'asha' and pp.get('lang') == 'ta')
        await E("window.__core.renderAll()"); await W(2000)
        V = await E("window.__fakeDocs['families/own1/view/budget']")
        check('the month is published for members', bool(V) and V['m'] == M, V)
        names = [x['name'] for x in V['parts']] if V else []
        check(f'a part kept for a person shows the person: {names}', names == ['General family', 'Asha'])
        check(f"only a part with money given and tracking is open: {V and V['open']}", V and V['open'] == ['g'])
        # an expense Asha added comes in
        await E(f"window.__fakeStore.set('families/own1/entries/me1', {{ id: 'me1', kind: 'expense', amt: 300, cat: 'g', note: 'Tea', method: 'cash', date: '{M}-05', by: 'mem1', at: 77 }})"); await W(500)
        e = await E("window.__core.dom.family.entries.find(x => x.id === 'me1')")
        check('the member’s expense is in the family budget, by Asha', bool(e) and e['member'] == 'p1' and e['amt'] == 300 and e['remote'] == 'mem1', e)
        await E("window.__core.renderAll()"); await W(2000)
        V = await E("window.__fakeDocs['families/own1/view/budget']")
        check('the published month counts it', V['counted'] == ['me1'] and V['parts'][0]['spent'] == 300, V and V['parts'][0])
        # you remove it: it goes back to the shared copy
        await E("window.__core.show('family')"); await W(300)
        await E("document.querySelector('#v-family [data-fment=me1]') ? document.querySelector('#v-family [data-fment=me1]').click() : (document.querySelector('[data-budmore]').click(), setTimeout(() => document.querySelector('#v-family [data-fment=me1]').click(), 200))"); await W(700)
        await E("document.getElementById('fmDel').click()"); await W(500)
        check('your removal goes back to the member', (await E("window.__fakeDocs['families/own1/entries/me1']")).get('deleted') is True)
        check(f'no page errors (your side) {errs[:3]}', not errs)
        VIEW = await E("window.__fakeDocs['families/own1/view/budget']")
        VIEW['counted'] = []
        # the member's phone
        mp = await ctx.new_page(); merrs = []; mp.on('pageerror', lambda e: merrs.append(str(e)))
        await mp.add_init_script("localStorage.removeItem('pm.lang'); localStorage.removeItem('pm.lang.set');" + MEMBER_API.replace('VIEW', json.dumps(VIEW)))
        await mp.goto('http://localhost:8765/member.html'); await mp.wait_for_timeout(800)
        ME = mp.evaluate; MW = mp.wait_for_timeout
        await ME("document.getElementById('mu').value = 'asha'; document.getElementById('mp').value = 'wrong'; document.querySelector('#signin button').click()"); await MW(300)
        check('a wrong password is refused', 'Wrong username or password' in await ME("document.getElementById('merr').textContent"))
        await ME("document.getElementById('mu').value = 'Asha'; document.getElementById('mp').value = 'secret123'; document.querySelector('#signin button').click()"); await MW(500)
        page = await ME("document.body.innerText")
        check('signed in: their language (Tamil), their name, the budget', 'வணக்கம்' in page and 'Asha' in page and 'குடும்ப பட்ஜெட்' in page, page[:300])
        await ME("document.querySelector('[data-lang=en]').click()"); await MW(200)
        page = await ME("document.body.innerText")
        check('English on a tap', 'Hello' in page and 'My expenses this month' in page and 'General family' in page, page[:400])
        check('a part switched on but not given yet waits', 'Waiting for the money to be given' in page)
        L = await ME("(() => ({ big: [...document.querySelectorAll('svg')].filter(s => s.getClientRects().length).map(s => s.getBoundingClientRect()).filter(r => r.width > 48 || r.height > 48).length, short: document.body.getBoundingClientRect().height < innerHeight }))()")
        check('the family page: icons icon-sized, at least a screen tall (same rules as Pocket, b244ui)', L == {'big': 0, 'short': False}, L)
        await ME("document.querySelector('[data-add]').click()"); await MW(300)
        opts = await ME("[...document.querySelectorAll('#ep option')].map(o => o.value)")
        check(f'Add expense offers only the open parts: {opts}', opts == ['g'])
        await ME("document.getElementById('ea').value = '250'; document.getElementById('en').value = 'Vegetables'; document.querySelector('#ef button[value=ok]').click()"); await MW(400)
        cr = await ME("window.__mcreated")
        check('saved with who added it', cr and cr[0].startswith('families/own1/entries/me') and cr[1]['by'] == 'mem1' and cr[1]['amt'] == 250 and cr[1]['cat'] == 'g' and cr[1]['kind'] == 'expense' and set(cr[1]) <= {'id', 'kind', 'amt', 'cat', 'note', 'method', 'date', 'by'}, cr)
        page = await ME("document.body.innerText")
        check('it shows at once, not counted yet', 'Vegetables' in page and 'Not counted yet' in page, page[:500])
        # change, then remove with a second tap
        await ME("document.querySelector('[data-e]').click()"); await MW(300)
        await ME("document.getElementById('ea').value = '260'; document.querySelector('#ef button[value=ok]').click()"); await MW(300)
        check('a change is saved', await ME("window.__ments[0].amt") == 260)
        await ME("document.querySelector('[data-e]').click()"); await MW(300)
        await ME("document.querySelector('[data-del]').click()"); await MW(100)
        check('remove asks once more first', await ME("!window.__ments[0].deleted && document.querySelector('[data-del]').textContent.includes('Remove this')"))
        await ME("document.querySelector('[data-del]').click()"); await MW(300)
        check('then removes', await ME("window.__ments[0].deleted === true"))
        # paused
        await ME("window.__mdocs['families/own1/members/mem1'].blocked = true; window.__mfire()"); await MW(300)
        check('a paused member sees only that', 'access is paused' in await ME("document.body.innerText"))
        check(f'no page errors (member) {merrs[:3]}', not merrs)
        await b.close()
    print('\n' + ('ALL PASSED' if not fails else f'{fails} FAILED')); raise SystemExit(1 if fails else 0)
asyncio.run(main())
