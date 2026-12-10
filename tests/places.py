"""Provider + product: every account, card, plan and wallet has one name and one icon on every page.
Loads a real-shaped backup (POCKET_BACKUP, default /home/claude/bk/b.json). Run with the repo on localhost:8765."""
import json, asyncio, sys, os
from playwright.async_api import async_playwright
B = json.load(open(os.environ.get('POCKET_BACKUP', '/home/claude/bk/b.json')))
DATA = {"tx": B["tx"], "settings": B["settings"], "dom": B["dom"], "dtx": B["dtx"]}
INIT = "if(!sessionStorage.s){localStorage.clear();localStorage.setItem('salaryCards'," + json.dumps(json.dumps(DATA)) + ");sessionStorage.s=1}"
SHOT = os.environ.get('SHOTS')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, service_workers='block')
        await ctx.route(lambda u: not u.startswith('http://localhost') or u.endswith('.mp4'), lambda r: r.abort())
        await ctx.add_init_script(INIT)
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(4000)
        await pg.add_style_tag(content='#auth{display:none!important}')
        await pg.evaluate("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');window.__core.renderAll()")
        await pg.wait_for_timeout(800)
        fails = 0
        def check(name, ok):
            nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name)
        n = await pg.evaluate("""(()=>{const C=window.__core;return [C.placeName('Emirates NBD Bank','current'),C.placeName('Emirates NBD','card'),C.placeName('Emirates NBD','emi'),C.placeName('Tabby','card'),
          C.placeName('Tabby','wallet'),C.placeName('Tabby','paylater'),C.placeName('Tamara','paylater'),C.placeName('','cash'),C.placeName('Mashreq','current'),C.placeName('Indian Bank','savings',C.acctProduct('nre'))]})()""")
        check(f'names: {n}', n == ['ENBD Current Account', 'ENBD Credit Card', 'ENBD Card EMIs', 'Tabby Card', 'Tabby Cash', 'Tabby Pay Later', 'Tamara Pay Later', 'Cash in Hand', 'Mashreq Current Account', 'Indian Bank NRE Account'])
        t = await pg.evaluate("[window.__core.tile('Emirates NBD','card'), window.__core.tile('Emirates NBD','current'), window.__core.tile('Tabby','paylater')]")
        check('one colour per provider, one symbol per product', t[0].split('<svg')[0] == t[1].split('<svg')[0] and '#i-card' in t[0] and '#i-bank' in t[1] and '#i-bag' in t[2] and '#3BFFC1' in t[2])
        for page in ['hub', 'accounts', 'statements']:
            await pg.evaluate(f"location.hash='{page}'"); await pg.wait_for_timeout(700)
            if SHOT: await pg.screenshot(path=f'{SHOT}/{page}.png', full_page=True)
            r = await pg.evaluate(f"""(()=>{{const v=document.getElementById('{ 'hubAccts' if page=='hub' else 'accBody' if page=='accounts' else 'stWorld'}');
              return {{titles:[...v.querySelectorAll('.bn b')].filter(b=>'{page}'==='hub'||b.offsetParent).map(b=>b.textContent), pics:v.querySelectorAll('.bi img').length, tiles:v.querySelectorAll('.ptile').length}}}})()""")
            print('   ', page, r['titles'])
            check(f'{page}: icon tiles only, no card pictures in lists ({r["tiles"]} tiles)', r['pics'] == 0 and r['tiles'] >= len(r['titles']) > 0)
            check(f'{page}: each name once per list', len(set(r['titles'])) == len(r['titles']) - r['titles'].count('Cash in Hand') + (1 if 'Cash in Hand' in r['titles'] else 0))
            check(f'{page}: no old names', not any(x in ('Emirates NBD', 'Cash', 'Cash in hand') or '–' in x for x in r['titles']))
        check(f'no page errors {errs}', not errs)
        await b.close(); sys.exit(1 if fails else 0)
asyncio.run(main())
