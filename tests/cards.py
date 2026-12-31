"""Card numbers: every account takes its debit card's last 4 in the same field, and a bank SMS that names only the card
finds the right account. Run with the repo served on localhost:8765:  python3 tests/cards.py"""
import json, asyncio, sys
from playwright.async_api import async_playwright
from today import pin
DATA = {"tx": [{"id": "e1", "date": "2026-12-01", "desc": "SALARY", "label": "Salary", "key": "SALARY", "amount": 5000, "balance": 5000, "src": "Emirates NBD Current Account ••9001", "cat": "salary"}],
        "settings": {"rules": {}, "imports": [], "cards": [], "plans": [], "acctInfo": {"Emirates NBD Current Account ••9001": {"iban": "AE070260001234567890123"}}},
        "dom": {"accounts": [{"id": "i1", "bank": "Indian Bank", "type": "Savings", "last4": "8642", "balance": 1000, "asOf": "2026-12-01"},
                             {"id": "i2", "bank": "State Bank of India", "type": "Savings", "last4": "7788", "card4": "4321", "balance": 500, "asOf": "2026-12-01"}],
                "deposits": [], "loans": [], "rules": {}, "imports": []}, "dtx": []}
SMS = "Your SBI Debit Card ending 4321 has been used for Rs.250.00 at KFC on 08/12/2026. Avl bal Rs.250.00"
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
        n = await pg.evaluate("['da_card4'].filter(i=>document.getElementById(i)).length")
        check(f'the India form has its card field: {n}/1', n == 1)
        h = await pg.evaluate("[window.__core.holds({last4:'7788',card4:'4321'},'XX4321'), window.__core.holds({last4:'7788'},'7788'), window.__core.holds({last4:'7788'},'')]")
        check(f'matcher: card number, account number, empty: {h}', h == [True, True, False])
        # UAE bank form saves the debit card
        await pg.evaluate("(window.__core.openBank(null,'AE'), 0)")
        await pg.wait_for_timeout(300)
        await pg.evaluate("Object.entries({pk_bank:'Mashreq',pk_last4:'1111',pk_card4:'2222',pk_bal:'10'}).forEach(([i,v])=>document.getElementById(i).value=v)")
        await pg.evaluate("document.querySelector('#pkSheet button[value=ok]').click()"); await pg.wait_for_timeout(400)
        bk = await pg.evaluate("JSON.stringify((window.__core.settings.banks||[]).map(x=>[x.last4,x.card4]))")
        check(f'UAE bank keeps its debit card: {bk}', bk == '[["1111","2222"]]')
        # an SMS naming only the SBI card goes to SBI, not the first account
        await pg.evaluate(f"(()=>{{const t=document.getElementById('smsTry');t.value={json.dumps(SMS)};t.dispatchEvent(new Event('input',{{bubbles:true}}));document.getElementById('smsAdd').click()}})()"); await pg.wait_for_timeout(600)
        acct = await pg.evaluate("(window.__core.dtx.find(t=>Math.abs(t.amount)===250)||{}).acct")
        check(f'SMS with the card number lands on SBI: {acct}', acct == 'i2')
        # Emirates NBD account: Edit in its details sets the card
        await pg.evaluate("location.hash='overview'"); await pg.wait_for_timeout(500)
        await pg.evaluate("window.__core.tapAttr('data-ovgo=acc')"); await pg.wait_for_timeout(300)
        await pg.evaluate("window.__core.tapAttr('data-enbdinfo')"); await pg.wait_for_timeout(200)
        await pg.evaluate("document.getElementById('aiEdit').click()"); await pg.wait_for_timeout(200)
        india_open = await pg.evaluate("!document.getElementById('dAcctForm').hidden")
        await pg.fill('#pk_c4', '9876'); await pg.click('#pkSheet button[value=ok]'); await pg.wait_for_timeout(300)
        c4 = await pg.evaluate("window.__core.settings.acctInfo['Emirates NBD Current Account ••9001'].card4")
        check(f'ENBD debit card saved: {c4}', c4 == '9876' and not india_open)
        check(f'no page errors {errs}', not errs)
        await b.close(); sys.exit(1 if fails else 0)
asyncio.run(main())
