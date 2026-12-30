"""Build 227: the first-time experience and the Seam logo. Made-up data only.
1. A new visitor: Welcome → country (search by country or currency) → a guide whose highlight sits on each real button
   (at 320 and 430 px wide) → Home with "Set up your Pocket" (country ticked). Tips show once on Accounts and Budget.
2. "I already have an account" goes to sign-in. "Show the guide again" in Profile replays the guide.
3. Someone with data (an existing user) never sees the welcome, the set-up card or the tips.
4. The logo: the opening screen, sign-in and the icons all draw the Seam mark."""
import json, asyncio, pathlib, re
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
src = (ROOT / 'tests' / 'consistency.py').read_text(); ns = {}; exec(src[:src.index('\nasync def main')], ns); DATA = ns['DATA']

async def main():
    fails = 0
    def ok(m, c, *x):
        nonlocal fails; print(('OK  ' if c else 'FAIL') + ' ' + m, *[json.dumps(v)[:300] for v in x] if not c else ''); fails += 0 if c else 1
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        errs = []
        async def page(w, data=None):
            ctx = await b.new_context(viewport={'width': w, 'height': 844}, service_workers='block')
            await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
            init = "localStorage.clear();" + (f"localStorage.setItem('salaryCards',{json.dumps(json.dumps(data))});" if data else '')
            await ctx.add_init_script(f"if(!sessionStorage.s){{{init}sessionStorage.s=1}}")
            pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3500)
            return ctx, pg
        for w in (320, 430):
            ctx, pg = await page(w)
            ok(f'{w}px: a new visitor sees the welcome', await pg.evaluate("!!document.querySelector('#ftx:not([hidden]) .ftx-w')"))
            await pg.click('[data-ftx="country"]')
            await pg.fill('#ftxQ', 'inr'); await pg.wait_for_timeout(100)
            rows = await pg.evaluate("[...document.querySelectorAll('.ftx-row span:first-child')].map(e => e.textContent)")
            ok(f'{w}px: search by currency finds the country, in capitals', rows[:1] == ['INDIA'], rows)
            await pg.click('[data-ftxc="IN"]'); await pg.click('[data-ftx="guide"]'); await pg.wait_for_timeout(400)
            ok(f'{w}px: the chosen country is the home region', await pg.evaluate("localStorage.getItem('sc.region')") == 'IN')
            off = []
            for i, sel in enumerate(['#htabs [data-v="hub"]', '#htabs [data-v="accounts"]', '#hubAdd', '#htabs [data-v="d-budget"]', '#htabs [data-v="activity"]', '#hpill']):
                d = await pg.evaluate("""(sel) => { const a = document.querySelector(sel).getBoundingClientRect(), s = document.getElementById('ftxSpot').getBoundingClientRect(), c = document.getElementById('ftxCard').getBoundingClientRect();
                  return { dx: Math.abs((s.left + s.width / 2) - (a.left + a.width / 2)), dy: Math.abs((s.top + s.height / 2) - (a.top + a.height / 2)), cardIn: c.top >= 0 && c.bottom <= innerHeight, overlap: !(c.bottom <= s.top || c.top >= s.bottom) }; }""", sel)
                if d['dx'] > 2 or d['dy'] > 2 or not d['cardIn'] or d['overlap']: off.append([i, d])
                await pg.click('[data-ftx="next"]'); await pg.wait_for_timeout(300)
            ok(f'{w}px: each highlight sits on its real button, its card on screen and clear of it', not off, off)
            r = await pg.evaluate("({ open: !document.getElementById('ftx') || !document.getElementById('ftx').hidden, card: (document.getElementById('ftxSetup') || {}).innerText || '' })")
            ok(f'{w}px: after the guide, Home shows Set up your Pocket with the country ticked', not r['open'] and '1 of 4' in r['card'], r)
            await pg.evaluate("window.__core.show('accounts')"); await pg.wait_for_timeout(200)
            ok(f'{w}px: a tip the first time Accounts opens', await pg.evaluate("!!document.querySelector('#v-accounts .ftx-tip')"))
            await pg.click('#v-accounts .ftx-tip button'); await pg.evaluate("window.__core.show('hub'); window.__core.show('accounts')"); await pg.wait_for_timeout(200)
            ok(f'{w}px: and never again', not await pg.evaluate("!!document.querySelector('#v-accounts .ftx-tip')"))
            await pg.evaluate("window.__core.show('profile')"); await pg.click('[data-ftx="replay"]'); await pg.wait_for_timeout(300)
            ok(f'{w}px: Show the guide again replays it', await pg.evaluate("!!document.getElementById('ftxSpot') && !document.getElementById('ftx').hidden"))
            await ctx.close()
        # I already have an account → sign-in
        ctx, pg = await page(390)
        await pg.click('[data-ftx="signin"]'); await pg.wait_for_timeout(300)
        ok('I already have an account opens sign-in', await pg.evaluate("!document.getElementById('auth').hidden && document.getElementById('ftx').hidden"))
        await ctx.close()
        # an existing user: no welcome, no set-up card, no tips
        ctx, pg = await page(390, DATA)
        await pg.evaluate("window.__core.show('accounts')"); await pg.wait_for_timeout(200)
        r = await pg.evaluate("({ welcome: !!document.querySelector('#ftx:not([hidden])'), setup: !!document.getElementById('ftxSetup'), tip: !!document.querySelector('.ftx-tip') })")
        ok('someone with data sees no welcome, set-up card or tips', r == {'welcome': False, 'setup': False, 'tip': False}, r)
        # the logo
        mark = (ROOT / 'pocket-mark.svg').read_text()
        seam = 'M222 446Q222 404 264 404H760'
        r = await pg.evaluate("({ auth: document.querySelector('#auth .auth-logo').getAttribute('src'), icon: document.querySelector('link[rel=icon]').getAttribute('href') })")
        r['splash'] = re.search(r'<div id="splash".*?</svg>', (ROOT / 'index.html').read_text(), re.S).group(0)  # the opening screen leaves once Home is drawn
        ok('the opening screen, sign-in and icon use the Seam mark', seam in mark and seam in r['splash'] and r['auth'] == 'pocket-mark.svg' and r['icon'] == 'pocket-mark.svg', r)
        ok('no green in the opening screen', '#9ef59a' not in r['splash'].lower())
        await ctx.close()
        ok('no page errors', not errs, errs[:3])
        await b.close()
    print('ALL OK' if not fails else f'{fails} FAILED')
    if fails: raise SystemExit(1)
asyncio.run(main())
