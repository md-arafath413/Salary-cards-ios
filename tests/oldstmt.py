"""Emirates NBD's 2023–2025 account statement layout (DDMONYY dates, text below the date, Debits/Credits headers, Cr balances):
read in full, named and filed right. Builds its own test PDF with tests/files/make_enbd_2023.py. Run with the repo on localhost:8765."""
import json, asyncio, sys, base64, subprocess, os, tempfile
from playwright.async_api import async_playwright
PDF = os.path.join(tempfile.mkdtemp(), 'enbd_2023.pdf')
subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), 'files', 'make_enbd_2023.py'), PDF], check=True)
D = {"tx": [], "settings": {"rules": {}, "imports": [], "cards": [], "plans": []}, "dom": {"accounts": [], "deposits": [], "loans": [], "rules": {}, "imports": []}, "dtx": []}
WANT = [['2023-03-03', 2500, 2500, 'Salary', 'salary'], ['2023-03-03', -800, 1700, 'ATM Withdrawal', 'cash'], ['2023-03-03', -2, 1698, 'ATM Charges', 'charges'],
        ['2023-03-04', -20, 1678, 'Almasa', 'food'], ['2023-03-03', -6.25, 1671.75, 'West Zone Fresh', 'groceries'], ['2023-03-04', -10, 1661.75, 'e&', 'mobile'], ['2023-03-06', -50, 1611.75, 'Carrefour Moe', 'groceries']]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(service_workers='block')
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script("if(!sessionStorage.s){localStorage.clear();localStorage.setItem('salaryCards'," + json.dumps(json.dumps(D)) + ");sessionStorage.s=1}")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
        await pg.evaluate('window.__core.demoEnd && window.__core.demoEnd()')
        b64 = base64.b64encode(open(PDF, 'rb').read()).decode()
        await pg.evaluate("""async b64=>{const u=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)); await window.__app.importFile(new File([u],'enbd_2023.pdf',{type:'application/pdf'}))}""", b64)
        await pg.wait_for_timeout(600)
        fails = 0
        def check(name, ok):
            nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name)
        got = await pg.evaluate("window.__app.tx.map(t=>[t.date,t.amount,t.balance,t.label,t.cat])")
        for w in WANT: check(f'{w}', w in got)
        check(f'nothing extra, no CARRIED/BROUGHT FORWARD rows ({len(got)})', len(got) == len(WANT))
        imp = await pg.evaluate("window.__app.settings.imports[0]")
        check(f'period and balance check: {imp}', imp['from'] == '2023-03-02' and imp['to'] == '2023-04-01' and imp['ok'] is True)
        sal = await pg.evaluate("(()=>{const x=window.__core.actItems().find(x=>x.cat==='salary');return window.__core.countDate(x)})()")
        check(f'salary counts in the month the bank names (FOR THE MONTH 022023): {sal}', sal == '2023-02-28')
        check(f'no page errors {errs}', not errs)
        await b.close(); sys.exit(1 if fails else 0)
asyncio.run(main())
