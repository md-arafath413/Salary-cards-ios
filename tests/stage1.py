"""Stage 1: one payment matcher, nothing lost. Loads a real-shaped backup (path in POCKET_BACKUP, default /home/claude/bk/b.json).
Run with the repo served on localhost:8765:  python3 tests/stage1.py"""
import json, asyncio, sys, os
from playwright.async_api import async_playwright
B = json.load(open(os.environ.get('POCKET_BACKUP', '/home/claude/bk/b.json')))
DATA = {"tx": B["tx"], "settings": B["settings"], "dom": B["dom"], "dtx": B["dtx"]}
INIT = "if(!sessionStorage.s){localStorage.clear();localStorage.setItem('salaryCards'," + json.dumps(json.dumps(DATA)) + ");sessionStorage.s=1}"

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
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
        r = await pg.evaluate("""(()=>{const C=window.__core,F=C.folded;
          return {tx:C.tx.length,dtx:C.dtx.length,w:(C.settings.wtx||[]).length,f:F.length,why:F.map(f=>f.row.date+' '+f.row.amount+' '+(f.row.label||f.row.desc)+' | '+f.why),
          eco:C.tx.filter(t=>t.amount===-703.4).length,bryce:C.tx.filter(t=>t.amount===-14&&t.date==='2026-11-25').length,
          jan5:C.tx.filter(t=>t.amount===-650&&t.date==='2026-01-05').length, apple:C.dtx.filter(t=>Math.abs(t.amount)===5&&t.date>='2026-09-19'&&t.date<='2026-09-21').length,
          typed:C.tx.filter(t=>t.src==='Manual'&&(t.amount===-1468.11||t.amount===-100)).length}})()""")
        n0 = len(B['tx']) + len(B['dtx']) + len(B['settings'].get('wtx', []))
        print('rows', r['tx'], r['dtx'], r['w'], 'archived', r['f'])
        for w in r['why']: print('   ', w)
        check(f"nothing lost: {r['tx']}+{r['dtx']}+{r['w']}+{r['f']} = {n0}", r['tx'] + r['dtx'] + r['w'] + r['f'] == n0)
        check(f"Eco Drive 703.40 counted once: {r['eco']}", r['eco'] == 1)
        check(f"Bryce 14 counted once: {r['bryce']}", r['bryce'] == 1)
        check(f"5 Jan: two transfers to different accounts both kept: {r['jan5']}", r['jan5'] >= 2)
        check(f"India Apple 5 charges and refunds (own bank references) all kept: {r['apple']}", r['apple'] == 4)
        check(f"typed card payments joined to the statement: left {r['typed']}", r['typed'] == 0)
        await pg.evaluate("location.hash='statements'"); await pg.wait_for_timeout(500)
        txt = await pg.inner_text('#foldedBox')
        check('Statements page lists matched copies', 'Matched copies' in txt and 'Eco Drive' in txt)
        eco_id = await pg.evaluate("window.__core.folded.find(f=>f.row.amount===-703.4).row.id")
        await pg.evaluate(f"window.__core.putBack('{eco_id}')"); await pg.wait_for_timeout(600)
        e2 = await pg.evaluate("window.__core.tx.filter(t=>t.amount===-703.4).length")
        check(f'put back stays a separate payment: {e2}', e2 == 2)
        if errs: print('ERRORS', errs[:4]); fails += 1
        await b.close(); sys.exit(1 if fails else 0)
asyncio.run(main())
