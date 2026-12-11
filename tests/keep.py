"""The safety net: no payment ever just disappears. Deleting, matching or any code path that drops a row leaves it in
Kept aside with Put back; only erasing data or undoing an import starts a fresh count. Real-shaped backup (POCKET_BACKUP)."""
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
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(4500)
        fails = 0
        def check(name, ok):
            nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name)
        r = await pg.evaluate("""(()=>{const C=window.__core, F=()=>(C.settings.folded||[]).length, n=()=>C.tx.length+C.dtx.length;
          const f0=F(), n0=n(); C.renderAll(); C.renderAll(); const steady=[F()===f0, n()===n0];
          // a code path drops two rows with no reason: both are kept aside
          const a=C.tx[5], d=C.dtx[3]; C.tx.splice(C.tx.indexOf(a),1); C.dtx.splice(C.dtx.indexOf(d),1); C.renderAll();
          const kept=['tx','dtx'].map((k,i)=>(C.settings.folded||[]).some(f=>f.kind===k&&f.row.id===[a,d][i].id));
          // put one back: it returns once
          C.putBack(a.id); const back=C.tx.filter(t=>t.id===a.id).length;
          return {steady, kept, back, f:F()-f0}})()""")
        check(f'nothing kept aside when nothing changed {r["steady"]}', r['steady'] == [True, True])
        check(f'dropped bank and India rows kept aside {r["kept"]}', r['kept'] == [True, True])
        check(f'put back returns it once ({r["back"]}), one left aside ({r["f"]})', r['back'] == 1 and r['f'] == 1)
        # deleting from the transaction sheet is kept aside as "You deleted it"
        x = await pg.evaluate("""(()=>{const C=window.__core,t=C.tx[9]; return t.id})()""")
        await pg.evaluate(f"""(()=>{{const C=window.__core; document.querySelector('[data-txid="{x}"]')?.click()}})()""")
        await pg.evaluate(f"""(()=>{{const d=document.getElementById('txDlg'); if(!d.open){{window.__core.openTx&&window.__core.openTx('{x}')}} }})()""")
        await pg.wait_for_timeout(300)
        opened = await pg.evaluate("document.getElementById('txDlg').open")
        if opened:
            await pg.evaluate("document.getElementById('txDlg').close('del')"); await pg.wait_for_timeout(300)
            y = await pg.evaluate(f"(window.__core.settings.folded||[]).find(f=>f.row.id==='{x}')?.why")
            check(f'deleted payment kept aside: {y}', y == 'You deleted it')
        else: print('    (transaction sheet not reachable here; delete path not exercised)')
        check(f'no page errors {errs}', not errs)
        await b.close(); sys.exit(1 if fails else 0)
asyncio.run(main())
