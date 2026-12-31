"""Build 185, made-up data: "Add statement" on an India account (and Upload on the Statements page) opens the file
picker for that account, never the account's edit form. Run: python3 tests/b185.py"""
import json, asyncio
from playwright.async_api import async_playwright
from today import pin
DATA = {"tx": [{"id": "a1", "date": "2026-12-01", "desc": "SALARY", "amount": 3000, "balance": 3000, "cat": "salary", "src": "Emirates NBD Current Account ••9001", "key": "SALARY"}],
        "settings": {"rules": {}, "imports": [], "cards": []}, "dom": {"accounts": [{"id": "in1", "bank": "Test Bank", "type": "Savings", "last4": "1234", "status": "Open"}], "deposits": [], "loans": [], "rules": {}, "imports": []}, "dtx": []}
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
        await pg.evaluate("window.__core.show('d-home')"); await pg.wait_for_timeout(500)
        btn = pg.locator('#v-d-home button[data-wup=india]').first
        check('the India page has an Add statement button', await btn.count() == 1)
        async with pg.expect_file_chooser(timeout=3000) as fc: await btn.click()
        await pg.wait_for_timeout(300)
        st = await pg.evaluate("[document.getElementById('dImpAcct').value, [...document.querySelectorAll('dialog[open]')].map(d => d.id), document.getElementById('dAcctForm').hidden]")
        check(f'it picks a file for that account and opens no form {st}', st[0] == 'in1' and not st[1] and st[2])
        check(f'no page errors {errs[:2]}', not errs)
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); return fails
if __name__ == '__main__':
    raise SystemExit(asyncio.run(main()))
