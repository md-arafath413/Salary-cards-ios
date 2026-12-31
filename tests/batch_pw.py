"""One password for a batch of locked PDFs, and one name per shop.
Makes its own locked test PDFs (made-up, no statement layout). Run with the repo on localhost:8765:  python3 tests/batch_pw.py"""
import json, asyncio, sys, tempfile, os
from playwright.async_api import async_playwright
from today import pin
from reportlab.pdfgen import canvas
from reportlab.lib import pdfencrypt
T = tempfile.mkdtemp() + '/'
for name, pw in [('a1', 'secret1'), ('a2', 'secret1'), ('a3', 'secret1'), ('b1', 'other22')]:
    c = canvas.Canvas(T + name + '.pdf', encrypt=pdfencrypt.StandardEncryption(pw, canPrint=1)); c.drawString(72, 720, f'Test page {name}'); c.save()
DATA = {"tx": [{"id": "j1", "date": "2026-11-12", "desc": "SUNRISE CAFTERIA DUBAI", "label": "Sunrise Cafteria", "key": "SUNRISE CAFTERIA", "amount": -18, "src": "Emirates NBD card ••9002", "onCard": True, "card": "9002", "cat": "food"},
               {"id": "j2", "date": "2026-11-20", "desc": "Sunrise", "label": "Sunrise", "key": "SUNRISE", "amount": -12, "src": "Emirates NBD Current Account ••9001", "cat": "food"},
               {"id": "j3", "date": "2026-11-21", "desc": "SUNRISE CAFETERIA LLC", "label": "Sunrise Cafeteria LLC", "key": "SUNRISE CAFETERIA LLC", "amount": -9, "src": "Emirates NBD Current Account ••9001", "cat": "food"},
               {"id": "n1", "date": "2026-11-22", "desc": "NOON MINUTES", "label": "Noon Minutes", "key": "NOON MINUTES", "amount": -40, "src": "Emirates NBD Current Account ••9001", "cat": "shopping"},
               {"id": "n2", "date": "2026-11-23", "desc": "NOON", "label": "Noon", "key": "NOON", "amount": -50, "src": "Emirates NBD Current Account ••9001", "cat": "subs"}],
        "settings": {"rules": {}, "imports": [], "cards": [], "plans": []},
        "dom": {"accounts": [], "deposits": [], "loans": [], "rules": {}, "imports": []}, "dtx": []}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
        await pin(ctx)  # the tests' fixed "today" (tests/today.py)
        await ctx.route(lambda u: not u.startswith('http://localhost') or u.endswith('.mp4'), lambda r: r.abort())
        await ctx.add_init_script(f"""if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}}""")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
        await pg.add_style_tag(content='#auth{display:none!important}')
        await pg.evaluate("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');window.__core.renderAll()")
        fails = 0
        def check(name, ok):
            nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name)
        labs = await pg.evaluate("window.__core.tx.map(t=>t.id+'='+t.label+'/'+t.cat+'/'+(t.label0||'')).join(' | ')")
        check(f'one name per shop: {labs}', 'j1=Sunrise/' in labs and 'j2=Sunrise/' in labs and 'j3=Sunrise/' in labs)
        # three locked PDFs, same password, uploaded together on the Statements page
        await pg.evaluate("location.hash='statements'"); await pg.wait_for_timeout(500)
        await pg.set_input_files('#pick', [T + 'a1.pdf', T + 'a2.pdf', T + 'a3.pdf', T + 'b1.pdf'])
        await pg.wait_for_selector('#pkSheet[open]', timeout=15000)
        t1 = await pg.inner_text('#pkSheet')
        check(f'asked once for 4 files: {t1[:90]!r}', '4 PDFs' in t1)
        await pg.fill('#pk_pw', 'secret1'); await pg.click('#pkSheet button[value=ok]')
        await pg.wait_for_timeout(2500)
        t2 = await pg.inner_text('#pkSheet')
        check(f'asked again only for the one it did not open: {t2[:90]!r}', 'Wrong password' in t2 and 'b1.pdf' in t2 and 'a1.pdf' not in t2)
        await pg.fill('#pk_pw', 'other22'); await pg.click('#pkSheet button[value=ok]')
        await pg.wait_for_timeout(2500)
        log = await pg.inner_text('#importLog')
        opened = sum(log.count(f) for f in ['a1.pdf', 'a2.pdf', 'a3.pdf', 'b1.pdf'])
        check(f'all 4 opened and read (test PDFs have no statement layout): {opened}', opened == 4 and 'password' not in log.lower())
        if errs: print('ERRORS', errs[:4]); fails += 1
        await b.close(); sys.exit(1 if fails else 0)
asyncio.run(main())
