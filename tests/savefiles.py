"""Statements kept as files (build 161; names from build 164: Bank_Type_Month_Year): after an upload, one button hands every statement just read – unlocked and
named by what Pocket read in it – to the share sheet (Save to Files / iCloud). The bank's lock is RC4-128 (tested here).
Makes its own made-up PDFs. Run with the repo on localhost:8765:  python3 tests/savefiles.py"""
import json, asyncio, sys, tempfile, os, subprocess, base64
from pypdf import PdfReader, PdfWriter
from playwright.async_api import async_playwright
T = tempfile.mkdtemp() + '/'; F = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'files')
subprocess.run([sys.executable, F + '/make_enbd_card_2023.py', T + 'card.pdf'], check=True)
subprocess.run([sys.executable, F + '/make_enbd_2023.py', T + 'acct.pdf'], check=True)
w = PdfWriter(clone_from=T + 'card.pdf'); w.encrypt(user_password='secret1', owner_password='own', algorithm='RC4-128'); w.write(T + 'locked card.pdf')
D = {"tx": [], "settings": {"rules": {}, "imports": [], "cards": [], "plans": []}, "dom": {"accounts": [], "deposits": [], "loans": [], "rules": {}, "imports": []}, "dtx": []}
async def main():
    fails = 0
    def check(n, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', n, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', timezone_id='Asia/Dubai')
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(D))});sessionStorage.s=1}}")
        # the share sheet, recorded: names and contents of what would be saved
        await ctx.add_init_script("navigator.canShare = () => true; navigator.share = async d => { window.__shared = await Promise.all(d.files.map(async f => [f.name, f.type, btoa(String.fromCharCode(...new Uint8Array(await f.arrayBuffer())))])); };")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
        await pg.add_style_tag(content='#auth{display:none!important}')
        await pg.evaluate("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');window.__core.demoEnd&&window.__core.demoEnd();window.__core.renderAll()")
        await pg.evaluate("location.hash='statements'"); await pg.wait_for_timeout(500)
        await pg.set_input_files('#pick', [T + 'locked card.pdf', T + 'acct.pdf'])
        await pg.wait_for_selector('#pkSheet[open]', timeout=15000)
        await pg.fill('#pk_pw', 'secret1'); await pg.click('#pkSheet button[value=ok]')
        await pg.wait_for_timeout(4000)
        await pg.wait_for_selector('#pkSheet[open]', timeout=15000)  # "Add 12 new transactions?"
        await pg.click('#pkSheet button[value=ok]'); await pg.wait_for_timeout(800)
        btn = await pg.evaluate("[...document.querySelectorAll('#importLog > button')].map(b => b.textContent)")
        check(f'one button for both statements: {btn}', btn == ['Save 2 statements to Files'])
        await pg.evaluate("document.querySelector('#importLog > button').click()"); await pg.wait_for_timeout(800)
        sh = await pg.evaluate("window.__shared || []")
        names = sorted(n for n, _, _ in sh)
        check(f'named by what was read: {names}', names == ['ENBD_CreditCard_March_2023.pdf', 'ENBD_CurrentAccount_March_2023.pdf'] and all(n.endswith('.pdf') and '_20' in n for n in names), names)
        for n, t, b64 in sh:
            path = T + 'out_' + n; open(path, 'wb').write(base64.b64decode(b64)); r = PdfReader(path)
            check(f'{n}: a PDF with no password, text kept', t == 'application/pdf' and not r.is_encrypted and len(r.pages[0].extract_text() or '') > 50)
        check('the button goes once saved', not await pg.evaluate("!!document.querySelector('#importLog > button')"))
        check(f'no page errors {errs[:2]}', not errs)
        await b.close()
    print('\n' + ('ALL PASSED' if not fails else f'{fails} FAILED')); raise SystemExit(1 if fails else 0)
asyncio.run(main())
