"""Build 242: iPhone stays quiet and the wallet password can be changed.
1. Every field in Pocket has AutoFill, autocorrect and spell check off (only sign-in and sign-up ask for AutoFill); no field except the
   sign-in password is a password field (iPhone offers to create and save a password for each one).
2. Settings › Privacy: change the wallet password with the current one, or reset it with the recovery key; either way a new
   key is shown, the old password and key stop working, every number stays readable.
3. Cards & documents looks: Piles, Wallet list, Fan, chosen from the edit icon.
A stand-in Firebase (tests/b239.py), made-up data. Run with the repo on localhost:8765."""
import json, asyncio, os, re
from playwright.async_api import async_playwright
from today import pin

HERE = os.path.dirname(os.path.abspath(__file__))
g = {}; exec(open(os.path.join(HERE, 'b239.py')).read().split('async def main')[0], g)
FB, MODS = g['FB'], g['MODS']
S = {'rules': {}, 'imports': [], 'plans': [], 'cards': [], 'passes': []}
DOM = {'accounts': [], 'deposits': [], 'loans': [], 'rules': {}, 'imports': []}

async def main():
    fails = 0
    def check(name, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(service_workers='block', viewport={'width': 390, 'height': 844})
        await pin(ctx)  # the tests' fixed "today" (tests/today.py)
        async def fb(r):
            m = FB.match(r.request.url)
            await r.fulfill(status=200, content_type='text/javascript', body=MODS[m.group(1)]) if m else await r.abort()
        await ctx.route(lambda u: not u.startswith('http://localhost'), fb)
        await ctx.add_init_script("window.__fb = { user: { uid: 'u1', email: 'owner@example.com' }, db: {} }; if(!sessionStorage.s){localStorage.clear();localStorage.setItem('sc.ftx.welcome','1');localStorage.setItem('salaryCards'," + json.dumps(json.dumps({'tx': [], 'settings': S, 'dom': DOM, 'dtx': []})) + ");sessionStorage.s=1}")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
        E = pg.evaluate
        sheet = "() => { const d = document.getElementById('pkSheet'); return d && d.open ? d.querySelector('h2').textContent : '' }"
        FIELDS = """() => [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):not([type=color]):not([type=hidden]),textarea')].filter(el => !['aEmail', 'aPass', 'aName'].includes(el.id))
          .filter(el => el.getAttribute('autocomplete') !== 'off' || el.getAttribute('autocorrect') !== 'off' || el.getAttribute('spellcheck') !== 'false').map(el => el.id || el.outerHTML.slice(0, 60))"""
        bad = await E(FIELDS)
        check('every field on the page: AutoFill, autocorrect and spell check off', bad == [], bad[:8])
        pw = await E("() => [...document.querySelectorAll('input[type=password]')].map(el => el.id)")
        check('the only password field is the sign-in password', pw == ['aPass'], pw)
        check('sign-in still asks for AutoFill (Keychain fills it)', await E("() => [document.getElementById('aEmail').getAttribute('autocomplete'), document.getElementById('aPass').getAttribute('autocomplete')]") == ['email', 'current-password'])
        # a form drawn later, with a password in it
        await E("() => { window.__core.sheet({ title: 'T', fields: [{ id: 'nm', label: 'Name' }, { id: 'pw', label: 'Password', type: 'password' }, { id: 'nt', label: 'Note' }] }); }"); await pg.wait_for_timeout(300)
        r = await E("() => ['nm', 'pw', 'nt'].map(k => { const el = document.getElementById('pk_' + k); return [el.type, el.className, el.getAttribute('autocomplete'), el.getAttribute('autocorrect'), el.getAttribute('spellcheck')]; })")
        check('fields drawn later get the same, and a password there is dots, not a password field', r == [['text', '', 'off', 'off', 'false'], ['text', 'secret', 'off', 'off', 'false'], ['text', '', 'off', 'off', 'false']], r)
        await E("() => document.getElementById('pkSheet').close()")
        # the wallet password: set, then change with it, then reset with the key
        code = await E("async () => { const c = await window.__vault.setup('test wallet pass 1'); await window.__vault.put('x1', { eid: '784-1990-1234567-1' }); return c; }")
        await E("() => window.__core.show('set-privacy')"); await pg.wait_for_timeout(300)
        check('Settings › Privacy has the wallet password rows', await E("() => ['pw', 'code'].every(k => !!document.querySelector('#v-set-privacy [data-wpw=' + k + ']'))"))
        await E("() => document.querySelector('[data-wpw=pw]').click()"); await pg.wait_for_timeout(500)
        check('Change wallet password asks for the current one and a new one', await E(sheet) == 'Change wallet password')
        await pg.fill('#pk_old', 'not it at all'); await pg.fill('#pk_p1', 'test wallet pass 2'); await pg.fill('#pk_p2', 'test wallet pass 2'); await pg.click('#pkSheet .pk-ok'); await pg.wait_for_timeout(2500)
        check('a wrong current password changes nothing and says so', await E(sheet) == 'That password isn’t right')
        await pg.click('#pkSheet .pk-ok'); await pg.wait_for_timeout(400)
        await pg.fill('#pk_old', 'test wallet pass 1'); await pg.fill('#pk_p1', 'test wallet pass 2'); await pg.fill('#pk_p2', 'test wallet pass 2'); await pg.click('#pkSheet .pk-ok'); await pg.wait_for_timeout(2500)
        k2 = await E("() => (document.getElementById('vkCode') || {}).textContent")
        check('the new password gives a new recovery key', await E(sheet) == 'Your new recovery key' and k2 and k2 != code, [await E(sheet), k2])
        await pg.click('#pkSheet .pk-ok'); await pg.wait_for_timeout(300)
        r = await E(f"async () => {{ const V = window.__vault; await V.forget(); const a = await V.unlock('test wallet pass 1'), c0 = await V.unlock({json.dumps(code)}, true), b2 = await V.unlock('test wallet pass 2'); return [a, c0, b2, (await V.get('x1')).eid]; }}")
        check('old password and old key stop working; the new password opens every number', r == [False, False, True, '784-1990-1234567-1'], r)
        # forgot it: reset with the key just given
        await E("() => document.querySelector('[data-wpw=code]').click()"); await pg.wait_for_timeout(500)
        check('Reset with recovery key asks for the key and a new password', await E(sheet) == 'Reset with recovery key')
        await pg.fill('#pk_old', k2.lower().replace('-', ' ')); await pg.fill('#pk_p1', 'test wallet pass 3'); await pg.fill('#pk_p2', 'test wallet pass 3'); await pg.click('#pkSheet .pk-ok'); await pg.wait_for_timeout(2500)
        k3 = await E("() => (document.getElementById('vkCode') || {}).textContent")
        check('the key (any case, spaces for dashes) resets it, and a new key is shown', await E(sheet) == 'Your new recovery key' and k3 and k3 not in (code, k2), k3)
        await pg.click('#pkSheet .pk-ok'); await pg.wait_for_timeout(300)
        r = await E(f"async () => {{ const V = window.__vault; await V.forget(); const a = await V.unlock({json.dumps(k2)}, true), b3 = await V.unlock('test wallet pass 3'); return [a, b3, (await V.get('x1')).eid]; }}")
        check('the used key stops working; the new password opens every number', r == [False, True, '784-1990-1234567-1'], r)
        # looks
        await E("""() => { const C = window.__core; C.settings.passes.push(
          { id: 'c1', type: 'eid', face: 'design', holder: 'Test Person', country: 'AE', last4: '5671' }, { id: 'c2', type: 'visa', face: 'design', country: 'AE', last4: '4567' },
          { id: 'c3', type: 'transport', face: 'design', name: 'nol', country: 'AE', cardno: '1234567890' }); C.persist([], true); C.show('docs'); }"""); await pg.wait_for_timeout(800)
        check('the first look is Piles', await E("() => document.querySelectorAll('#v-docs .cd-pile').length") == 3)
        async def look(v):
            await E("() => document.querySelector('[data-cdedit]').click()"); await pg.wait_for_timeout(400)
            await E(f"() => document.querySelector('#pkSheet [data-pkv={v}]').click()"); await pg.click('#pkSheet .pk-ok'); await pg.wait_for_timeout(700)
        await look('list')
        r = await E("() => [document.querySelectorAll('#v-docs .cd-pile').length, document.querySelectorAll('#cdStack .wcard').length, [...document.querySelectorAll('#cdStack .wcard')].map(c => /rotate/.test(c.style.transform))]")
        check('Wallet list: every card in one list, not turned', r == [0, 3, [False, False, False]], r)
        await look('fan')
        r = await E("() => [document.querySelectorAll('#cdStack .wcard').length, [...document.querySelectorAll('#cdStack .wcard')].map(c => (c.style.transform.match(/rotate\\(([-0-9.]+)deg/) || [0, '0'])[1])]")
        check('Fan: every card, each turned a little (outer ones most)', r[0] == 3 and float(r[1][0]) < 0 < float(r[1][2]), r)
        await E("() => document.querySelector('#cdStack .wcard[data-wid=c2]').click()"); await pg.wait_for_timeout(600)
        check('a tap opens a card in the fan', await E("() => document.querySelector('#cdStack .wcard[data-wid=c2]').getAttribute('aria-expanded')") == 'true')
        check('the look is kept in your settings (all your devices)', await E("() => window.__core.settings.cardLook") == 'fan')
        await E("() => { window.__core.show('hub'); window.__core.show('docs'); }"); await pg.wait_for_timeout(500)
        await look('piles')
        check('back to Piles', await E("() => document.querySelectorAll('#v-docs .cd-pile').length") == 3)
        bad = await E(FIELDS)
        check('after all of it, still no field with AutoFill or autocorrect on', bad == [], bad[:8])
        check('no page errors', not errs, errs)
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED')
    raise SystemExit(1 if fails else 0)

asyncio.run(main())
