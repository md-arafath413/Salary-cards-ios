"""Builds 173 and 178, made-up data: the gold calculator bills like a jeweller (metal, stones, making in grams, as an
amount or in percent, discount, tax with its source and date), keeps rates per region, metal and purity, and does old gold. Run: python3 tests/b173.py"""
import json, asyncio
from playwright.async_api import async_playwright
from today import pin
DATA = {"tx": [{"id": "a1", "date": "2026-12-01", "desc": "SALARY", "amount": 3000, "balance": 3000, "cat": "salary", "src": "Emirates NBD Current Account ••9001", "key": "SALARY"}],
        "settings": {"rules": {}, "imports": [], "cards": []}, "dom": {"accounts": [], "deposits": [], "loans": [], "rules": {}, "imports": []}, "dtx": []}
async def main():
    fails = 0
    def check(n, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', n, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
        await pin(ctx)  # the tests' fixed "today" (tests/today.py)
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}}")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: 'Assertion failed' in m.text and errs.append(m.text))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3500)
        await pg.evaluate("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');window.__core.renderAll();window.__core.show('gold')"); await pg.wait_for_timeout(400)
        lines = lambda: pg.evaluate("[...document.querySelectorAll('#v-gold .gd-l')].map(x=>x.innerText.replace(/\\n/g,' = '))")
        await pg.fill('#gdRate', '260'); await pg.fill('#gdW', '8'); await pg.click('[data-gdmk=grams]'); await pg.fill('#gdMk', '1'); await pg.wait_for_timeout(300)
        L = await lines()
        check(f'grams: (8 + 1) g × 260, GST 3% from CBIC with its date: {L[:5]}', 'Subtotal = INR 2,340.00' in L and any(x.startswith('GST 3% · CBIC · as of') and x.endswith('INR 70.20') for x in L) and 'Grand total = INR 2,410.00' in L and 'Sovereigns = 1' in L)
        await pg.click('[data-gdmk=amount]'); await pg.fill('#gdMk', '208'); await pg.wait_for_timeout(300)
        L = await lines(); check(f'amount: 8 g × 260 + 208, making 10% and 0.8 g: {L[:3]}', 'Subtotal = INR 2,288.00' in L and any(x.startswith('Making 10% · 0.8 g') for x in L))
        await pg.click('[data-gdsadd]'); await pg.fill('[data-gdsf=value][data-gdsi="0"]', '500'); await pg.click('[data-gddc=amount]'); await pg.click('[data-gddon=all]'); await pg.fill('#gdDc', '288'); await pg.wait_for_timeout(300)
        L = await lines(); check(f'stone 500 and discount 288: GST on 2,500: {L}', 'Stones = INR 500.00' in L and 'Discount on bill = −INR 288.00' in L and 'Grand total = INR 2,575.00' in L)
        await pg.click('[data-gddon=making]'); await pg.wait_for_timeout(200); L = await lines()
        check(f'discount on making stops at the making charge: {L}', 'Discount on making = −INR 208.00' in L)
        await pg.fill('#gdDc', '0'); await pg.click('[data-gdan]'); await pg.wait_for_timeout(200)
        check('analyse with no quotes asks for 3', 'Save 3 more quotes' in await pg.inner_text('.gd-an'))
        for shop, mk in (('Shop A', '10'), ('Shop B', '20'), ('Shop C', '30')):
            await pg.click('[data-gdmk=pct]'); await pg.fill('#gdMk', mk); await pg.click('[data-gdsave]'); await pg.click('[data-gdsok]')
            if mk == '10': check('a quote needs a shop name', await pg.evaluate("window.__core.settings.gold.quotes.length") == 0)
            await pg.fill('#gdShop', shop); await pg.click('[data-gdsok]'); await pg.wait_for_timeout(150)
        check('3 quotes saved', await pg.evaluate("window.__core.settings.gold.quotes.length") == 3)
        await pg.fill('#gdMk', '35'); await pg.wait_for_timeout(200); A = await pg.inner_text('.gd-an')
        check(f'35% making against 10–30%: high, try the next store: {A}', 'High · try the next store' in A and 'Ask for' in A)
        await pg.fill('#gdMk', '8'); await pg.wait_for_timeout(200); check('8% making: good price', 'Good price' in await pg.inner_text('.gd-an'))
        await pg.click('[data-gdmk=amount]'); await pg.fill('#gdMk', '208'); await pg.click('[data-gddon=all]'); await pg.click('[data-gdan]')
        await pg.click('[data-gdpur="75"]'); await pg.wait_for_timeout(300)
        check('18K worked out from the 22K rate', await pg.evaluate("document.getElementById('gdRate').placeholder") == '212.88 est.')
        await pg.click('[data-gdmet=silver]'); await pg.wait_for_timeout(300)
        check('silver has its own empty rate', await pg.evaluate("document.getElementById('gdRate').value") == '')
        await pg.click('[data-gdmet=gold]'); await pg.click('[data-gdpur="91.6"]')
        await pg.click('[data-gdmode=exchange]'); await pg.fill('#gdExG', '10'); await pg.fill('#gdExC', '2'); await pg.wait_for_timeout(300)
        L = await lines(); check(f'exchange: 10 g of 22K, 2% cut: {L}', 'Value = INR 2,600.00' in L and 'You get = INR 2,548.00' in L)
        await pg.select_option('#gdReg', 'AE'); await pg.click('[data-gdmode=buy]'); await pg.fill('#gdRate', '300'); await pg.wait_for_timeout(300)
        L = await lines(); check(f'UAE: its own rate in AED and 5% VAT: {L[:5]}', any(x.startswith('VAT 5% · UAE VAT guide') for x in L) and all('INR' not in x for x in L))
        check('each region keeps its own rate', await pg.evaluate("JSON.stringify(window.__core.settings.gold.rates)") == '{"IN||gold|91.6":260,"AE||gold|91.6":300}')
        # My gold (build 186): a piece typed in, one from a quote marked bought, worth today, exchange fills Old gold
        await pg.select_option('#gdReg', 'IN'); await pg.select_option('#gdCity', ''); await pg.click('[data-gdmode=mine]'); await pg.click('[data-gdpadd]')
        await pg.fill('[data-gdpf=name]', 'Chain'); await pg.fill('[data-gdpf=w]', '8'); await pg.fill('[data-gdpf=paid]', '2500'); await pg.click('[data-gdpok]'); await pg.wait_for_timeout(200)
        T = await pg.inner_text('#v-gold')
        check(f'my gold: 8 g of 22K at 260 is worth INR 2,080, 420 less than paid: {T[-400:]!r}', 'INR 2,080.00' in T and 'Less than you paid' in T and 'INR 420.00' in T and '1 sovereign' in T)
        await pg.click('[data-gdpex]'); await pg.wait_for_timeout(200)
        check('Exchange fills Old gold with the piece', await pg.evaluate("[window.__core.settings.gold.mode, window.__core.settings.gold.ex.grams]") == ['exchange', '8'])
        await pg.click('[data-gdmode=buy]'); await pg.click('[data-gdsave]'); await pg.fill('#gdShop', 'Shop D'); await pg.check('#gdBought'); await pg.click('[data-gdsok]'); await pg.wait_for_timeout(200)
        check('a quote marked bought joins My gold', await pg.evaluate("window.__core.settings.gold.owned.length") == 2)
        check('Gold has its own group on Accounts', await pg.evaluate("[...document.querySelectorAll('#v-accounts .gh')].some(h=>h.textContent==='Gold') && !document.querySelector('.acc-tools [data-go=gold]')"))
        await pg.select_option('#gdReg', 'IN'); await pg.select_option('#gdCity', 'Chennai'); await pg.wait_for_timeout(300)
        cv = await pg.evaluate("[document.getElementById('gdRate').value, document.querySelector('.gd-note a').href]"); check(f'a city has its own rate and a link to its rates {cv}', cv == ['', 'https://groww.in/gold-rates/gold-rate-today-in-chennai'])
        check(f'no page errors or failed checks {errs[:2]}', not errs)
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); return fails
if __name__ == '__main__':
    raise SystemExit(asyncio.run(main()))
