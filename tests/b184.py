"""Build 184, made-up data: layout. Scrolled to the end, every page's last row sits above the tab bar.
Run: python3 tests/b184.py"""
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
        for v in ['activity', 'accounts', 'emis', 'gold', 'reminders', 'profile']:
            r = await pg.evaluate(f"""(async () => {{ window.__core.show('{v}'); await new Promise(r => setTimeout(r, 400)); window.scrollTo(0, 1e7); await new Promise(r => setTimeout(r, 300));
              const tb = document.querySelector('.tabbar'), sec = document.getElementById('v-{v}'), on = tb && tb.getBoundingClientRect().height > 0 && getComputedStyle(tb).visibility !== 'hidden';
              const els = [...sec.querySelectorAll('button, .card, .hcard, a, p')].filter(e => e.offsetParent && e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().bottom <= innerHeight + 1);
              const last = Math.max(0, ...els.map(e => e.getBoundingClientRect().bottom)); return [on ? tb.getBoundingClientRect().top : innerHeight, last]; }})()""")
            check(f'{v}: last row ends above the tab bar {r}', r[1] <= r[0] + 1)
        check(f'no page errors {errs[:2]}', not errs)
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); return fails
if __name__ == '__main__':
    raise SystemExit(asyncio.run(main()))
