"""Build 173, made-up data: the gold calculator follows his sheet's rules (wastage in grams, as an amount, in percent,
old gold exchange) and shows the country's tax with its source and date. Run: python3 tests/b173.py"""
import json, asyncio
from playwright.async_api import async_playwright
DATA = {"tx": [{"id": "a1", "date": "2026-12-01", "desc": "SALARY", "amount": 3000, "balance": 3000, "cat": "salary", "src": "Emirates NBD Current Account ••9001", "key": "SALARY"}],
        "settings": {"rules": {}, "imports": [], "cards": []}, "dom": {"accounts": [], "deposits": [], "loans": [], "rules": {}, "imports": []}, "dtx": []}
async def main():
    fails = 0
    def check(n, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', n, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}}")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: 'Assertion failed' in m.text and errs.append(m.text))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3500)
        await pg.evaluate("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');window.__core.renderAll();window.__core.show('gold')"); await pg.wait_for_timeout(400)
        lines = lambda: pg.evaluate("[...document.querySelectorAll('#v-gold .gd-l')].map(x=>x.innerText.replace(/\\n/g,' = '))")
        await pg.fill('#gdRate', '260'); await pg.fill('#gdW', '8'); await pg.click('[data-gdmode=grams]'); await pg.fill('#gdX', '1'); await pg.wait_for_timeout(300)
        L = await lines()
        check(f'grams: (8 + 1) g × 260, GST 3% from CBIC with its date: {L[:5]}', 'Price = INR 2,340.00' in L and any(x.startswith('GST 3% · CBIC · as of') and x.endswith('INR 70.20') for x in L) and 'Total = INR 2,410.20' in L and 'Sovereigns = 1' in L)
        await pg.click('[data-gdmode=amount]'); await pg.fill('#gdX', '208'); await pg.wait_for_timeout(300)
        L = await lines(); check(f'amount: 8 g × 260 + 208, making 10% and 0.8 g: {L[:3]}', 'Price = INR 2,288.00' in L and any(x.startswith('Making 10% · 0.8 g') for x in L))
        await pg.click('[data-gdmode=exchange]'); await pg.fill('#gdExG', '10'); await pg.fill('#gdExC', '2'); await pg.wait_for_timeout(300)
        L = await lines(); check(f'exchange: 10 g of 22K, 2% cut: {L}', 'Value = INR 2,600.00' in L and 'You get = INR 2,548.00' in L)
        await pg.select_option('#gdReg', 'AE'); await pg.click('[data-gdmode=pct]'); await pg.fill('#gdRate', '300'); await pg.wait_for_timeout(300)
        L = await lines(); check(f'UAE: its own rate in AED and 5% VAT: {L[:5]}', any(x.startswith('VAT 5% · UAE VAT guide') for x in L) and all('INR' not in x for x in L))
        check('each country keeps its own rate', await pg.evaluate("JSON.stringify(window.__core.settings.gold.rate)") == '{"IN":260,"AE":300}')
        check(f'no page errors or failed checks {errs[:2]}', not errs)
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); return fails
if __name__ == '__main__':
    raise SystemExit(asyncio.run(main()))
