"""Build 188, made-up data: Contacts. A number typed locally is kept in full international form; Call, WhatsApp and
Email links are right; Email shows only when saved; filters and search work. Run: python3 tests/b188.py"""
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
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', timezone_id='Asia/Dubai')
        await pin(ctx)  # the tests' fixed "today" (tests/today.py)
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}}")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3500)
        await pg.evaluate("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');document.documentElement.classList.remove('hideamt')")
        E = pg.evaluate
        await E("window.__core.show('contacts')"); await pg.wait_for_timeout(300)
        await pg.click('[data-ctadd]'); await pg.fill('[data-ctf=name]', 'Test Person'); await pg.select_option('[data-ctf=cc]', 'AE'); await pg.fill('[data-ctf=phone]', '050 123 4567'); await pg.click('[data-ctok]'); await pg.wait_for_timeout(200)
        L = await E("[...document.querySelectorAll('#v-contacts .ct-a')].map(a => a.getAttribute('href') || a.textContent)")
        check(f'call and WhatsApp from the full number, no Email without one: {L}', L[:2] == ['tel:+971501234567', 'https://wa.me/971501234567'] and not any(str(x).startswith('mailto') for x in L))
        await pg.click('[data-ctadd]'); await pg.fill('[data-ctf=name]', 'Test Bank'); await pg.select_option('[data-ctf=cc]', 'IN'); await pg.fill('[data-ctf=phone]', '1800 123 4567'); await pg.fill('[data-ctf=email]', 'help@example.com'); await pg.click('[data-ctype=bank]'); await pg.click('[data-ctok]'); await pg.wait_for_timeout(200)
        L = await E("[...document.querySelectorAll('#v-contacts .ct-a')].map(a => a.getAttribute('href') || a.textContent)")
        check(f'Email shows when saved: {L}', 'mailto:help@example.com' in L and 'tel:+9118001234567' in L)
        await pg.click('[data-ctfil=family]'); await pg.wait_for_timeout(100)
        check('Family shows only family', await E("[...document.querySelectorAll('#v-contacts .ct-t b')].map(b => b.textContent)") == ['Test Person'])
        await pg.click('[data-ctfil=all]'); await pg.fill('#ctQ', 'bank'); await pg.wait_for_timeout(100)
        check('search finds by name', await E("[...document.querySelectorAll('#v-contacts .ct-t b')].map(b => b.textContent)") == ['Test Bank'])
        await pg.click('[data-ctadd]'); await pg.fill('[data-ctf=name]', 'No Number'); await pg.click('[data-ctok]')
        check('a contact needs a number', await E("window.__core.settings.contacts.length") == 2)
        check(f'no page errors {errs[:2]}', not errs)
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); return fails
if __name__ == '__main__':
    raise SystemExit(asyncio.run(main()))
