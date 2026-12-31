"""Build 181, made-up data: one amount format. Every amount is the currency code then the number, on one line
(list rows, big figures, card figures); INR uses Indian grouping; budget rows use whole units. Run: python3 tests/b181.py"""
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
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3500)
        await pg.evaluate("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');document.documentElement.classList.remove('hideamt')")
        R = await pg.evaluate("""(() => { const u = window.__core.ui, box = document.createElement('div'); box.style.cssText = 'position:fixed;top:0;left:0;width:300px';
          box.innerHTML = `<div class="bv">${u.amount(-120.68, 'AED')}</div><div class="kpi"><div class="n">${u.hero(123456, 'INR')}</div></div><div class="bv">${u.amount(5, 'INR', { sign: 'always' })}</div>`;
          document.body.append(box); const t = [...box.children].map(e => [e.innerText, e.getBoundingClientRect().height / parseFloat(getComputedStyle(e.querySelector('.amt')).lineHeight || 20)]);
          box.remove(); return { t, fig: u.fig(-4000, 'AED'), money: u.money(250000.5, 'INR') }; })()""")
        check(f'list row: code first, one line {R["t"][0]}', R['t'][0][0] == '−AED 120.68' and '\n' not in R['t'][0][0])
        check(f'big figure: INR with Indian grouping {R["t"][1]}', R['t'][1][0] == 'INR 1,23,456.00')
        check(f'money in: sign before the code {R["t"][2]}', R['t'][2][0] == '+INR 5.00')
        check(f'card figure reads like every other amount {R["fig"]}', R['fig'] == '−AED 4,000.00')
        check(f'sentence amount {R["money"]}', R['money'] == 'INR 2,50,000.50')
        check(f'no page errors {errs[:2]}', not errs)
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); return fails
if __name__ == '__main__':
    raise SystemExit(asyncio.run(main()))
