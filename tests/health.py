"""Statement health: one card on Statements listing what stops the totals being right, each with a tap.
Loads the real-shaped backup (POCKET_BACKUP). Run with the repo on localhost:8765."""
import json, asyncio, sys, os
from playwright.async_api import async_playwright
B = json.load(open(os.environ.get('POCKET_BACKUP', '/home/claude/bk/b.json')))
DATA = {"tx": B["tx"], "settings": B["settings"], "dom": B["dom"], "dtx": B["dtx"]}
INIT = "if(!sessionStorage.s){localStorage.clear();localStorage.setItem('salaryCards'," + json.dumps(json.dumps(DATA)) + ");sessionStorage.s=1}"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, service_workers='block')
        await ctx.route(lambda u: not u.startswith('http://localhost') or u.endswith('.mp4'), lambda r: r.abort())
        await ctx.add_init_script(INIT)
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(4500)
        await pg.add_style_tag(content='#auth{display:none!important}')
        await pg.evaluate("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');location.hash='statements'")
        await pg.wait_for_timeout(900)
        fails = 0
        def check(name, ok):
            nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name)
        H = await pg.evaluate("window.__core.health().map(h=>[h.k,h.n,h.s])")
        for h in H: print('   ', h)
        rows = await pg.evaluate("[...document.querySelectorAll('#stHealth [data-health]')].map(b=>b.dataset.health)")
        check(f'health card on Statements, one row each: {rows}', rows == [h[0] for h in H] and len(rows) > 0)
        if os.environ.get('SHOTS'): await pg.screenshot(path=os.environ['SHOTS'] + '/health.png')
        if 'plan' in rows:
            await pg.click('#stHealth [data-health=plan]'); await pg.wait_for_timeout(500)
            check('pay-later row opens Plans', await pg.evaluate("location.hash.includes('emis') || !document.getElementById('v-emis').hidden"))
        if 'bal' in rows:
            await pg.evaluate("window.__core.show('statements')"); await pg.wait_for_timeout(500)
            await pg.click('#stHealth [data-health=bal]'); await pg.wait_for_timeout(400)
            await pg.evaluate("document.querySelector('#pkSheet button[value=ok]').click()"); await pg.wait_for_timeout(500)
            check('balance row opens Activity for that account and month', await pg.evaluate("!document.getElementById('v-activity').hidden"))
        check(f'no page errors {errs}', not errs)
        await b.close(); sys.exit(1 if fails else 0)
asyncio.run(main())
