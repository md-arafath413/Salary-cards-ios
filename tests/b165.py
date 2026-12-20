"""Build 165, made-up data.
Device copy: kept in the browser database (room for far more than the ~5 MB key store); an older copy in the key store
moves across once, checked, then its space is freed; data bigger than 5 MB saves and comes back after a reload.
Save statement, many at once: each PDF's account found by itself (card / current / savings, last 4 digits); one
password for the locked ones, asked again only when it doesn't open one; a file it can't match is flagged and you
choose; one share sheet saves every ticked file; the files picked are never changed; passwords never kept.
Run: python3 tests/b165.py"""
import json, asyncio, sys, os, tempfile, subprocess, base64
from pypdf import PdfReader, PdfWriter
from playwright.async_api import async_playwright
T = tempfile.mkdtemp() + '/'; F = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'files')
subprocess.run([sys.executable, F + '/make_enbd_card_2023.py', T + 'card.pdf'], check=True, capture_output=True)
subprocess.run([sys.executable, F + '/make_enbd_2023.py', T + 'acct.pdf'], check=True, capture_output=True)
def lock(src, dst, pw):
    w = PdfWriter(clone_from=src); w.encrypt(user_password=pw, owner_password='own', algorithm='RC4-128'); w.write(dst)
lock(T + 'card.pdf', T + 'card locked.pdf', 'secret1'); lock(T + 'acct.pdf', T + 'acct other pw.pdf', 'second2')
ORIG = {n: open(T + n, 'rb').read() for n in ['card locked.pdf', 'acct other pw.pdf']}
open(T + 'photo.pdf', 'wb').write(b'not a pdf')
from PIL import Image; Image.new('RGB', (900, 560), (200, 40, 40)).save(T + 'card.jpg')
big = [{"id": f"b{i}", "date": "2025-01-01", "desc": "X" * 3000, "amount": -1 - i, "src": "Emirates NBD Current Account ••9001", "cat": "other"} for i in range(1500)]  # ~4.5 MB of text → ~8 MB in the key store
DATA = {"tx": [{"id": "ac1", "date": "2023-03-03", "desc": "SALARY", "amount": 2500, "balance": 2500, "cat": "salary", "src": "Emirates NBD Current Account ••9001"}],
  "settings": {"rules": {}, "imports": [], "cards": [{"id": "c1234", "last4": "1234", "name": ""}], "plans": []}, "dom": {"accounts": [], "deposits": [], "loans": [], "rules": {}, "imports": []}, "dtx": []}
async def main():
    fails = 0
    def check(n, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', n, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', timezone_id='Asia/Dubai')
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});localStorage.setItem('sc.hide','0');sessionStorage.s=1}}")
        await ctx.add_init_script("navigator.canShare = () => true; navigator.share = async d => { window.__shared = await Promise.all(d.files.map(async f => [f.name, btoa(String.fromCharCode(...new Uint8Array(await f.arrayBuffer())))])); };")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3500)
        E = pg.evaluate
        await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');window.__core.renderAll()"); await pg.wait_for_timeout(800)
        mv = await E("async () => [!!(await window.__core.devGet('salaryCards')), localStorage.getItem('salaryCards')]")
        check(f'the old copy moved to the browser database, checked, old space freed: {mv[0]}, old={mv[1] is not None}', mv[0] and mv[1] is None)
        await E(f"window.__core.tx.push(...{json.dumps(big)}); window.__core.persist(['2025-01'], true)"); await pg.wait_for_timeout(2500)
        sz = await E("async () => (await window.__core.devGet('salaryCards')).length")
        st = await E("document.getElementById('saveState').hidden ? '' : document.getElementById('saveState').textContent")
        check(f'data bigger than the old 5 MB limit saves on the device ({sz/1e6:.1f} M characters), no "full" warning: {st!r}', sz > 3_000_000 and 'full' not in st)
        await pg.reload(wait_until='domcontentloaded', timeout=90000); await pg.wait_for_timeout(8000)
        n = await E("window.__core.tx.length")
        check(f'and comes back after a reload: {n} rows', n == 1501)
        await E("window.__core.tx.splice(0, window.__core.tx.length, ...window.__core.tx.filter(t=>!t.id.startsWith('b'))); window.__core.persist(['2025-01'], true)"); await pg.wait_for_timeout(1500)
        # Save statement, many at once
        await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');window.__core.show('accounts')"); await pg.wait_for_timeout(600)
        await E("document.querySelector('[data-savestmt=AE]').click()"); await pg.wait_for_timeout(300)
        await pg.set_input_files('#ssPick', [T + 'card locked.pdf', T + 'acct other pw.pdf', T + 'photo.pdf']); await pg.wait_for_selector('#ssPw', timeout=10000)
        await pg.fill('#ssPw', 'secret1'); await E("document.querySelector('[data-ssunlock]').click()"); await pg.wait_for_timeout(2500)
        t = await E("document.getElementById('ssBody').innerText")
        check('the second file has another password: asked again for it only', 'acct other pw.pdf' in t and "doesn't open this one" in t)
        await pg.fill('#ssPw', 'second2'); await E("document.querySelector('[data-ssunlock]').click()"); await pg.wait_for_selector('[data-sssave]', timeout=15000)
        R = await E("[...document.querySelectorAll('.ss-item')].map(d=>({acc:d.querySelector('select').selectedOptions[0].textContent, m:d.querySelector('[data-ssmon]').value, n:d.querySelector('[data-ssname]').value, w:[...d.querySelectorAll('.ss-warn')].map(x=>x.textContent)}))")
        check(f'each statement found its own account, month and name: {R}', len(R) == 2 and 'Credit Card' in R[0]['acc'] and R[0]['m'] == '2023-03' and R[0]['n'] == 'ENBD_CreditCard_March_2023.pdf' and 'Current Account' in R[1]['acc'] and R[1]['n'] == 'ENBD_CurrentAccount_March_2023.pdf' and not R[0]['w'] and not R[1]['w'])
        check('a file that isn\'t a PDF is listed, not saved', "photo.pdf: This isn't a PDF" in (await E("document.getElementById('ssBody').innerText")).replace('\n', ' '))
        await E("document.querySelector('[data-sssave]').click()"); await pg.wait_for_timeout(1000)
        sh = await E("window.__shared||[]"); ok = len(sh) == 2
        for nm, b64 in sh:
            open(T + 'o.pdf', 'wb').write(base64.b64decode(b64)); r = PdfReader(T + 'o.pdf'); ok = ok and not r.is_encrypted and len(r.pages[0].extract_text() or '') > 50
        check(f'one share sheet, both unlocked with text kept: {[x[0] for x in sh]}', ok)
        check('the files picked are untouched', all(open(T + k, 'rb').read() == v for k, v in ORIG.items()))
        dv = await E("async () => await window.__core.devGet('salaryCards')")
        check('no password kept anywhere', 'secret1' not in dv and 'second2' not in dv and 'secret1' not in json.dumps(await E("Object.assign({}, localStorage)")))
        # a statement for an account Pocket doesn't have: flagged, you choose
        await E("document.querySelector('[data-ssagain]').click(); window.__core.settings.cards.splice(0)"); await E("window.__core.renderAll(); document.getElementById('ssDlg').close(); document.querySelector('[data-savestmt=AE]').click()"); await pg.wait_for_timeout(300)
        await pg.set_input_files('#ssPick', [T + 'card.pdf']); await pg.wait_for_selector('[data-ssacc]', timeout=15000)
        t = await E("document.getElementById('ssBody').innerText"); dis = await E("document.querySelector('[data-sssave]').disabled")
        check(f'no matching account: flagged, Save waits for your choice: {dis}', "couldn't find which account" in t and dis)
        await E("const s=document.querySelector('[data-ssacc]'); s.value='0'; s.dispatchEvent(new Event('change',{bubbles:true}))"); await pg.wait_for_timeout(300)
        t = await E("document.getElementById('ssBody').innerText")
        check('chose a bank account for a card statement: warned', 'credit card statement; the account chosen is a Current Account' in t)
        # which months have no saved statement: from the first statement to last month; imported-but-not-saved told apart
        await E("document.getElementById('ssDlg').close(); const S = window.__core.settings; S.cards.push({id:'c1234', last4:'1234', name:''}); S.stmtSaved = [{acct:'card:1234', month:'2026-08', name:'a', at:'2026-12-20'}, {acct:'card:1234', month:'2026-10', name:'b', at:'2026-12-20'}]; S.imports = [{src:'Emirates NBD card ••1234', from:'2026-08-07', to:'2026-09-06', n:3, at:'2026-12-20'}]; window.__core.renderAll()")
        mm = await E("JSON.stringify(window.__core.stmtMissing('AE').map(x=>[x.a.type, x.notSaved, x.none]))")
        check(f'missing months per account: {mm}', '["Credit Card",["2026-09"],["2026-11"]]' in mm)
        await E("document.querySelector('[data-savestmt=AE]').click()"); await pg.wait_for_timeout(300)
        t = (await E("document.getElementById('ssBody').innerText")).replace('\n', ' ')
        check(f'shown in Save statement: {t[-160:]}', 'No statement: Nov 2026' in t and 'In Pocket, not saved to Files: Sep 2026' in t)
        # every DirectRemit is Sent Home: a statement line with no rupee part, and the SMS
        await E("window.__core.tx.push({id:'dr1', date:'2026-11-20', desc:'DIRECTREMIT RMA REF: TESTREF0001 MOBILE', amount:-500, src:'Emirates NBD Current Account ••9001', cat:'other', key:'DIRECTREMIT RMA REF'}); window.__core.renderAll()")
        await E("window.__core.importInbox({id:'dr2', where:'sms', note:'<<<SMS>>> @2026-11-26T12:00:00+04:00 AED 1,850.00 has been deducted from your account 101XXX00XXX01 for issuance of DirectRemit. The available balance is AED 2,400.00.'})"); await pg.wait_for_timeout(500)
        dr = await E("window.__core.tx.filter(t=>t.id==='dr1'||t.amount===-1850).map(t=>t.label+'|'+t.cat)")
        check(f'every DirectRemit is Sent Home: {dr}', dr == ['Sent Home|remit', 'Sent Home|remit'])
        # a card's own picture: the sheet's Choose a picture button, then Save
        await E("document.getElementById('ssDlg').open&&document.getElementById('ssDlg').close(); window.__core.show('hub')"); await pg.wait_for_timeout(500)
        cid = await E("(()=>{ const id = (document.querySelector('[data-cardart]')||{}).dataset?.cardart || 'enbd-card'; const b = document.createElement('button'); b.dataset.cardart = id; document.body.append(b); b.click(); b.remove(); return id; })()"); await pg.wait_for_selector('#pkArt', state='attached', timeout=5000)
        await pg.set_input_files('#pkArt', T + 'card.jpg'); await pg.wait_for_timeout(200)
        await E("document.querySelector('#pkSheet button[value=ok]').click()"); await pg.wait_for_timeout(1200)
        art = await E(f"((window.__core.settings.cardArt||{{}})[{json.dumps(cid)}]||'').slice(0,23)")
        check(f'Choose a picture → Save sets the card picture: {cid} {art}', art.startswith('data:image/jpeg'))
        check(f'no page errors {errs[:2]}', not errs)
        await b.close()
    print('\n' + ('ALL PASSED' if not fails else f'{fails} FAILED')); raise SystemExit(1 if fails else 0)
asyncio.run(main())
