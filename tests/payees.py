"""Payee book check: one payee, one name and key, on any bank.
- India rows ending "/BRANCH : ATM SERVICE BRANCH" are not ATM withdrawals; real ATM WDL rows are; ATM charges are fees.
- A UAE transfer to a masked IBAN (AE000000*****9004) is keyed by the account's real last 4 digits, so a rename made
  on old rows (saved with the wrong key) reaches every payment to that account.
- An IPP transfer is named by the person, not by its reference number.
Run with the repo served on localhost:8765:  python3 tests/payees.py"""
import json, asyncio, sys
from playwright.async_api import async_playwright
from today import pin
B = "/BRANCH : ATM SERVICE BRANCH"
RMA = "RMA 1001 260101123456789ABCD 123456 AE000000*****9004 SAMPLE NAME"
DATA = {"tx": [{"id": "r1", "date": "2026-11-05", "desc": RMA, "label": "Bank transfer to account …0240", "key": "BANK TRANSFER TO ACCOUNT …0240", "amount": -703, "src": "Emirates NBD account ••9001", "cat": "transfer"},
               {"id": "r2", "date": "2026-12-05", "desc": RMA.replace('1001', '1002'), "label": "RMA 1002", "key": "RMA 1002", "amount": -703, "src": "Emirates NBD account ••9001", "cat": "transfer"},
               {"id": "p1", "date": "2026-12-02", "desc": "IPP 20261202ABC12 TRANSFER AED 500.00 RAVI KUMAR FAMILY SUPPORT", "label": "IPP 20261202ABC12", "key": "IPP 20261202ABC12", "amount": -500, "src": "Emirates NBD account ••9001", "cat": "other"}],
        "settings": {"rules": {}, "imports": [], "cards": [], "plans": [],
                     "names": [{"c": "AE", "name": "Room Rent", "a": 703, "ks": ["BANK TRANSFER TO ACCOUNT …0240"]}]},
        "dom": {"accounts": [{"id": "i1", "bank": "Indian Bank", "type": "Savings", "last4": "8642", "balance": 1000, "asOf": "2026-12-06"}], "deposits": [], "loans": [], "rules": {}, "imports": []},
        "dtx": [{"id": "d1", "acct": "i1", "date": "2026-12-01", "desc": "HDFC0MERUPI/MYJIO/XXXXX12345/myjio.easebuzz@hdfcbank /UPI/100000000002/Pay" + B, "label": "ATM Withdrawal", "label0": "Myjio", "key": "MYJIO", "amount": -299, "cat": "cash"},
                {"id": "d2", "acct": "i1", "date": "2026-12-02", "desc": "TRAN DATE -(MMDD) 1209 TRAN TIME -(HHMMSS) 101500/SELF-HOMETOWN 04 Hometown IN/ATM WDL SEQ NO 1234" + B, "label": "x", "key": "X", "amount": -2000, "cat": "other"},
                {"id": "d3", "acct": "i1", "date": "2026-12-03", "desc": "ATM INSUFFICIENT FUNDS CHARGES" + B, "label": "x", "key": "Y", "amount": -25, "cat": "other"}]}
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
        await pg.evaluate("window.__core.renderAll()")
        fails = 0
        def check(name, ok):
            nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name)
        get = lambda arr, i: pg.evaluate(f"(()=>{{const t=window.__core.{arr}.find(t=>t.id==='{i}');return [t.label,t.cat,t.key]}})()")
        d1, d2, d3 = await get('dtx', 'd1'), await get('dtx', 'd2'), await get('dtx', 'd3')
        check(f'UPI row with branch text is not ATM: {d1}', d1[0] != 'ATM withdrawal' and d1[1] != 'cash')
        check(f'real ATM WDL stays a withdrawal: {d2}', d2[0] == 'ATM withdrawal' and d2[1] == 'cash')
        check(f'ATM charges are a fee: {d3}', d3[1] == 'charges')
        r1, r2 = await get('tx', 'r1'), await get('tx', 'r2')
        check(f'masked IBAN keyed by its real last 4: {r1[2]}', r1[2].endswith('9004') and r2[2] == r1[2])
        check(f'rename made on the old key reaches both transfers: {r1[0]} / {r2[0]}', r1[0] == r2[0] == 'Room Rent')
        p1 = await get('tx', 'p1')
        check(f'IPP named by the person, filed as a transfer: {p1}', p1[0] == 'To Ravi K.' and p1[1] == 'transfer')
        bt = await pg.evaluate("window.__core.bankText('UPI/123/Pay /BRANCH : ATM SERVICE BRANCH')")
        check(f'bank-text cleaner drops the branch suffix: {bt}', bt == 'UPI/123/Pay')
        rb = await pg.evaluate("""(()=>{const C=window.__core,u='UPI/DR/100000000002/MYJIO/HDFC/myjio@hdfcbank/Pay /BRANCH : ATM SERVICE BRANCH';
          return [C.readBank(u,-299,'IN').cat, C.readBank(u,-299,'IN').label, C.readBank('POS  CARREFOUR   DUBAI /BRANCH : MAIN',-50,'AE').label, C.readBank('SALARY  NOV',4500,'GB').cat]})()""")
        check(f'one reader: India rules for India, branch text gone everywhere: {rb}', rb[0] != 'cash' and 'BRANCH' not in rb[1].upper() and 'BRANCH' not in rb[2].upper() and '  ' not in rb[2] and rb[3] == 'salary')
        n = await pg.evaluate("window.__core.tx.length + window.__core.dtx.length")
        check(f'no row lost: {n}', n == 6)
        check(f'no page errors {errs}', not errs)
        await b.close(); sys.exit(1 if fails else 0)
asyncio.run(main())
