"""Build 162, made-up data: one payment told twice by SMS is kept once, messages the phone ran together are each read,
and card EMI plans follow their statement lines (finished, paid off early, set up from lines alone, furthest statement wins).
Run with the repo on localhost:8765:  python3 tests/b162.py"""
import json, asyncio
from playwright.async_api import async_playwright
from today import pin
BUY = "Purchase of AED 40.00 with Credit Card ending 1234 at BLUE PALM, Dubai. Avl Cr. Limit is AED 900.00"
AD = "Get a loan of Rs. 12,500 today, check your offer now: https://ex.am/ple1"
def emi(card, date, k, n, name, amt, i): return {"id": f"e{i}", "date": date, "desc": f"INSTALLMENT PLAN EMI ({k:02d}/{n}) {name}", "amount": -amt, "balance": None, "src": f"Test Bank card ••{card}", "onCard": True, "label": "Card EMI", "card": card, "key": "CARD EMI", "cat": "loan"}
rows = []
for k in range(1, 13): rows.append(emi('1234', f"2024-{k:02d}-06", k, 12, 'GADGET SHOP', 100 if k < 12 else 100.03, len(rows)))   # finished
for k in range(1, 5): rows.append(emi('1234', f"2025-{k:02d}-06", k, 12, 'SOFA HOUSE', 50, len(rows)))                           # paid off early
rows.append({"id": "fc1", "date": "2025-04-20", "desc": "FORECLOSURE DEBIT TRANSACTION", "amount": -390, "balance": None, "src": "Test Bank card ••1234", "onCard": True, "label": "x", "card": "1234", "key": "FORECLOSURE DEBIT TRANSACTION", "cat": "other"})
for k in range(1, 6): rows.append(emi('1234', f"2025-{k + 5:02d}-06", k, 6, 'PHONE PLACE', 80, len(rows)))                       # plan from an older statement at 1/6
for k in range(1, 3): rows.append(emi('1234', f"2026-{k:02d}-06", k, 12, 'TV TOWN', 70, len(rows))); rows.append(emi('1234', f"2026-{k:02d}-06", k, 12, 'BED BARN', 30, len(rows)))  # two plans, same start
rows.append({"id": "cv1", "date": "2025-05-03", "desc": "CONVERSION TO INSTALLMENT 480.0", "amount": 480, "balance": None, "src": "Test Bank card ••1234", "onCard": True, "label": "x", "card": "1234", "key": "X", "cat": "loan"})
PLAN = {"id": "emi-1234-2025-05-03", "prov": "Card EMI", "name": "PHONE PLACE", "of": 480, "amt": 80, "n": 6, "paid": 1, "first": "2025-05-03", "freq": "1m", "fee": 0, "viaCard": "1234", "remaining": 400}
DATA = {"tx": rows, "settings": {"rules": {}, "imports": [], "cards": [{"last4": "1234", "name": "Test card ••1234"}], "plans": [PLAN]}, "dom": {"accounts": [], "deposits": [], "loans": [], "rules": {}, "imports": []}, "dtx": []}
async def main():
    fails = 0
    def check(name, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
        await pin(ctx)  # the tests' fixed "today" (tests/today.py)
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}}")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
        E = pg.evaluate
        await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');window.__core.renderAll()")
        P = {x[0]: x for x in await E("window.__core.settings.plans.map(p=>[p.name,p.paid,p.n,p.closed||'',window.__core.planLeft(p),window.__core.planNext(p),p.of])")}
        check(f"a plan known only from its lines is set up, and finished: {P.get('GADGET SHOP')}", P.get('GADGET SHOP') and P['GADGET SHOP'][1] == 12 and P['GADGET SHOP'][4] == 0)
        check(f"paid off early: closed on the payoff date, nothing left or due: {P.get('SOFA HOUSE')}", P.get('SOFA HOUSE') and P['SOFA HOUSE'][3] == '2025-04-20' and P['SOFA HOUSE'][4] == 0 and not P['SOFA HOUSE'][5])
        check(f"a later line moves a plan on, whatever order statements came in: {P.get('PHONE PLACE')}", P['PHONE PLACE'][1] == 5 and P['PHONE PLACE'][4] == 1)
        check(f"two plans started the same day stay two: {P.get('TV TOWN')} {P.get('BED BARN')}", P.get('TV TOWN') and P.get('BED BARN') and P['TV TOWN'][1] == 2 and P['BED BARN'][1] == 2 and len(P) == 5)
        fc = await E("(t=>[t.label,t.cat])(window.__core.tx.find(t=>t.id==='fc1'))")
        check(f"the payoff line is named and filed as the plan's: {fc}", fc == ['Card EMI paid off early', 'loan'])
        await E("window.__core.renderAll()"); n = await E("window.__core.settings.plans.length")
        check('running again changes nothing', n == 5)
        # SMS: the same message twice, once with an ad run onto its end – one payment
        await E(f"window.__core.importInbox({{id:'s1',where:'sms',note:{json.dumps('<<<SMS>>> @2026-12-18T10:00:00+04:00 ' + BUY + ' <<<SMS>>> @2026-12-18T10:00:00+04:00 ' + BUY + 'உங்கள் எண் 99')}}})"); await pg.wait_for_timeout(500)
        n = await E("window.__core.tx.filter(t=>t.sms&&t.amount===-40).length")
        check(f'one payment told twice (same limit left) is kept once: {n}', n == 1)
        # an ad with the bank message run onto it: the bank message is still read
        await E(f"window.__core.importInbox({{id:'s2',where:'sms',note:{json.dumps('<<<SMS>>> @2026-12-18T12:00:00+04:00 ' + AD + BUY.replace('40.00', '12.00').replace('900.00', '888.00'))}}})"); await pg.wait_for_timeout(500)
        n = await E("window.__core.tx.filter(t=>t.sms&&t.amount===-12).length")
        check(f'a bank message after an ad is read: {n}', n == 1)
        # a real second charge (the limit went down) stays
        await E(f"window.__core.importInbox({{id:'s3',where:'sms',note:{json.dumps('<<<SMS>>> @2026-12-18T13:00:00+04:00 ' + BUY.replace('900.00', '848.00'))}}})"); await pg.wait_for_timeout(500)
        n = await E("window.__core.tx.filter(t=>t.sms&&t.amount===-40).length")
        check(f'a real second charge (lower limit) is kept: {n}', n == 2)
        # the same amount and limit on another card is another payment
        await E(f"window.__core.importInbox({{id:'s4',where:'sms',note:{json.dumps('<<<SMS>>> @2026-12-18T13:00:00+04:00 ' + BUY.replace('1234', '5678').replace('900.00', '848.00'))}}})"); await pg.wait_for_timeout(500)
        n = await E("window.__core.tx.filter(t=>t.sms&&t.amount===-40).length")
        check(f'the same amount on another card is kept: {n}', n == 3)
        check(f'no page errors {errs[:2]}', not errs)
        await b.close()
    print('\n' + ('ALL PASSED' if not fails else f'{fails} FAILED')); raise SystemExit(1 if fails else 0)
asyncio.run(main())
