"""Build 230: Settings and Profile. Made-up data only.
1. Settings: the profile card on top, then General, Security, Data & Sharing, Support; every setting that was there before
   is still one tap away and opens its page with the right title.
2. The profile card opens Profile: name, email, phone and date of birth. Phone and date of birth are kept in the synced
   settings (settings.me) and come back after reopening.
3. Hide Amounts on Settings and on Privacy are the same setting.
4. Shortcuts holds Bank SMS, Back Tap and iCloud Backup, each opening its set-up steps.
5. Firebase rules show only in About › Developer, after five taps on the build. They're gone from the SMS and Backup steps.
6. Signed out, no empty Sign Out card. In Arabic the new words are translated. No page errors."""
import json, asyncio, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
src = (ROOT / 'tests' / 'consistency.py').read_text(); ns = {}; exec(src[:src.index('\nasync def main')], ns); DATA = ns['DATA']

async def main():
    fails = 0
    def ok(m, c, *x):
        nonlocal fails; print(('OK  ' if c else 'FAIL') + ' ' + m, *[json.dumps(v, ensure_ascii=False)[:300] for v in x] if not c else ''); fails += 0 if c else 1
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        async def page(lang='en'):
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
            await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
            await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});localStorage.setItem('sc.lang','{lang}');sessionStorage.s=1}}")
            pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3500)
            return ctx, pg, errs
        ctx, pg, errs = await page()
        E = pg.evaluate
        await E("window.__core.show('profile')"); await pg.wait_for_timeout(300)
        r = await E("""() => ({ title: document.getElementById('title').textContent, card: !!document.querySelector('#v-profile .pf-card[data-go="me"]'),
          groups: [...document.querySelectorAll('#v-profile h3.gh')].map(h => h.textContent.trim()),
          rows: [...document.querySelectorAll('#v-profile .set-row')].map(e => [e.querySelector('b').textContent, e.dataset.go || e.dataset.ftx || e.id || (e.querySelector('[data-hidesw]') ? 'hidesw' : '')]) })""")
        ok('Settings has its title and the profile card on top', r['title'] == 'Settings' and r['card'], r)
        ok('four groups, in order', r['groups'] == ['General', 'Security', 'Data & Sharing', 'Support'], r['groups'])
        want = {'set-notify': 'Notifications', 'set-look': 'Appearance', 'set-lang': 'Language', 'set-privacy': 'Privacy', 'set-app': 'Backup', 'set-history': 'History',
                'family': 'Budget', 'set-shortcuts': 'Shortcuts', 'set-help': 'Help Center', 'set-contact': 'Contact Us', 'set-about': 'About'}
        bad = []
        for go, t in want.items():
            await E("window.__core.show('profile')"); await pg.wait_for_timeout(150)
            await pg.click(f'#v-profile [data-go="{go}"]'); await pg.wait_for_timeout(250)
            got = await E("[document.body.dataset.view, document.getElementById('title').textContent]")
            if got != [go, t]: bad.append([go, got])
        ok('every row opens its page with the right title', not bad, bad)
        ok('App Tour and Sign Out are there too', any(x[1] == 'replay' for x in r['rows']) and any(x[1] == 'pfOut' for x in r['rows']), r['rows'])
        # Profile
        await E("window.__core.show('profile')"); await pg.click('#v-profile .pf-card'); await pg.wait_for_timeout(300)
        r = await E("({ v: document.body.dataset.view, rows: [...document.querySelectorAll('#v-me .set-row b')].map(b => b.textContent) })")
        ok('the card opens Profile with name, email, phone and date of birth', r['v'] == 'me' and r['rows'][:4] == ['Name', 'Email', 'Phone', 'Date of Birth'], r)
        await pg.fill('#pfPhone', '+971 50 000 0000'); await pg.press('#pfPhone', 'Tab')
        await pg.fill('#pfDob', '1990-01-31'); await pg.press('#pfDob', 'Tab'); await pg.wait_for_timeout(600)
        saved = await E("window.__core.settings.me")
        ok('phone and date of birth are saved in the synced settings', saved == {'phone': '+971 50 000 0000', 'dob': '1990-01-31'}, saved)
        await pg.reload(); await pg.wait_for_timeout(3500); await E("window.__core.show('me')"); await pg.wait_for_timeout(300)
        back = await E("[document.getElementById('pfPhone').value, document.getElementById('pfDob').value]")
        ok('and come back after reopening', back == ['+971 50 000 0000', '1990-01-31'], back)
        # one Hide Amounts setting
        await E("window.__core.show('profile')"); await pg.wait_for_timeout(200)
        before = await E("document.documentElement.classList.contains('hideamt')")
        await pg.click('#v-profile label.set-row:has([data-hidesw])'); await pg.wait_for_timeout(200)
        r = await E("({ on: document.documentElement.classList.contains('hideamt'), sw: [...document.querySelectorAll('[data-hidesw]')].map(x => x.checked) })")
        ok('Hide Amounts on Settings changes the one setting, and Privacy shows the same', r['on'] != before and r['sw'] == [r['on'], r['on']], r)
        # Shortcuts
        await E("window.__core.show('set-shortcuts')"); await pg.wait_for_timeout(200)
        await pg.click('#openSms'); await pg.wait_for_timeout(300); sms = await E("document.getElementById('smsDlg').open"); await E("document.getElementById('smsDlg').close()")
        await pg.click('#openBt'); await pg.wait_for_timeout(300); bt = await E("document.getElementById('btDlg').open"); await E("document.getElementById('btDlg').close()")
        await pg.click('#openIc'); await pg.wait_for_timeout(400); ic = await E("[document.body.dataset.view, document.getElementById('abIcloud').open]")
        ok('Shortcuts opens the SMS steps, Back Tap and the iCloud steps', sms and bt and ic == ['set-app', True], [sms, bt, ic])
        # Firebase rules only in About › Developer
        r = await E("[...document.querySelectorAll('[data-rulescopy]')].map(e => !!e.closest('#devBox'))")
        ok('the rules button lives only in About › Developer', r == [True], r)
        await E("window.__core.show('set-about')"); await pg.wait_for_timeout(200)
        hid = await E("document.getElementById('devBox').classList.contains('hide')")
        for _ in range(5): await pg.click('#abVer')
        shown = await E("!document.getElementById('devBox').classList.contains('hide')")
        ok('Developer is hidden until the build is tapped five times', hid and shown, [hid, shown])
        r = await E("[getComputedStyle(document.querySelector('#devBox a.set-row .go')).width, document.getElementById('setAbV').textContent]")
        ok('link rows have a normal arrow, and About shows the build', r[0] == '18px' and r[1].startswith('Build '), r)
        # signed out: no empty Sign Out card
        r = await E("getComputedStyle(document.querySelector('.pf-out')).display")
        ok('signed out, there is no empty Sign Out card', r == 'none', r)
        ok('no page errors', not errs, errs)
        await ctx.close()
        ctx, pg, errs = await page('ar')
        await pg.evaluate("window.__core.show('profile')"); await pg.wait_for_timeout(400)
        r = await pg.evaluate("[...document.querySelectorAll('#v-profile h3.gh')].map(h => h.textContent.trim())")
        ok('in Arabic the new group names are translated', r == ['عام', 'الأمان', 'البيانات والمشاركة', 'الدعم'], r)
        ok('no page errors in Arabic', not errs, errs)
        await ctx.close()
    print('\n' + ('All checks passed' if not fails else f'{fails} check(s) failed'))

asyncio.run(main())
