"""Build 182, made-up data: minimal cards. One shared ⓘ opens a short sheet of lines; dates from another year show
the year; Done and Later are small labelled icons. Run: python3 tests/b182.py"""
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
        R = await pg.evaluate("""(() => { const C = window.__core, box = document.createElement('div');
          box.innerHTML = C.infoI('This month', [['Spent', 'AED 10'], null, ['Fees', 'AED 2']]); document.body.append(box); box.querySelector('[data-info]').click();
          const d = document.getElementById('pkSheet'), t = d && d.open ? d.innerText : ''; d && d.close(); box.remove();
          return { t, old: C.nice('2025-08-06'), now: C.nice(new Date().getFullYear() + '-03-04') }; })()""")
        check(f'ⓘ opens one sheet with its lines {R["t"]!r}', 'This month' in R['t'] and 'Spent' in R['t'] and 'AED 2' in R['t'])
        check(f'a date from another year shows the year: {R["old"]}, this year: {R["now"]}', R['old'] == '6 Aug 2025' and R['now'] == '4 Mar')
        check(f'no page errors {errs[:2]}', not errs)
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); return fails
if __name__ == '__main__':
    raise SystemExit(asyncio.run(main()))
