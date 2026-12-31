"""One SMS read twice (build 210). Made-up data.
- A text holding two messages is split even when it reads as one (the first message with the second one's balance):
  a card SMS that arrives alone and then again glued to another bank's message is one entry, not two.
- Two same-amount messages glued together stay two entries.
- Rows an older Pocket saved twice that way (same card, shop, amount and arrival second) are folded to one after sign-in, once.
Run with the repo on localhost:8765:  python3 tests/b210.py"""
import json, asyncio
from playwright.async_api import async_playwright
from today import pin
CARD = "Purchase of AED 14.00 with Credit Card ending 1234 at RED FOX GRILL, Dubai. Avl Cr. Limit is AED 300.00"
OTHER = "A/c *8642 debited by Rs.900.00 towards mandate for AutoPay  Zed on 23/12/2026.RRN:100000000009.Avl bal is Rs.23000.00 -INDIAN BANK"
BUS = "Purchase of AED 5.00 with Credit Card ending 1234 at CITY BUS, Dubai. Avl Cr. Limit is AED 200.00"
BUS2 = "Purchase of AED 5.00 with Credit Card ending 1234 at CITY BUS, Dubai. Avl Cr. Limit is AED 195.00"
AT = 1798042401000
OLD = lambda i: {"kind": "sms", "id": "rsold" + i, "at": AT - 864e5, "date": "2026-12-22", "desc": "BLUE CAFE", "amount": -9, "balance": None, "src": "Manual", "paid": "card", "sms": True, "card": "1234", "cat": "food"}
DATA = {"tx": [OLD('a'), OLD('b')], "settings": {"rules": {}, "imports": [], "cards": [{"last4": "1234", "bank": "Emirates NBD", "limit": 1000}], "plans": []},
        "dom": {"accounts": [{"id": "i1", "bank": "Indian Bank", "type": "Savings", "last4": "8642", "balance": 24000, "asOf": "2026-12-01"}], "deposits": [], "loans": [], "rules": {}, "imports": []}, "dtx": []}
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
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
        await pg.evaluate("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait')")
        await pg.evaluate("window.__retrySms()")  # runs after sign-in on the phone
        old = await pg.evaluate("window.__core.tx.filter(t => t.desc === 'BLUE CAFE').length")
        check(f'rows saved twice before are folded to one: {old}', old == 1)
        check('that clean-up runs once', await pg.evaluate("window.__core.settings.gluedFixed === 1"))
        stamp = '@' + await pg.evaluate(f"new Date({AT}).toISOString()") + ' '
        await pg.evaluate(f"window.__core.importInbox({{id:'b1',where:'sms',note:{json.dumps('<<<SMS>>> ' + stamp + CARD)}}})"); await pg.wait_for_timeout(400)
        await pg.evaluate(f"window.__core.importInbox({{id:'b2',where:'sms',note:{json.dumps('<<<SMS>>> ' + stamp + CARD + ' ' + OTHER)}}})"); await pg.wait_for_timeout(400)
        n = await pg.evaluate("window.__core.tx.filter(t => t.sms && Math.abs(t.amount) === 14).length")
        check(f'one SMS told twice in the same second is one entry: {n}', n == 1)
        await pg.evaluate(f"window.__core.importInbox({{id:'b3',where:'sms',note:{json.dumps('<<<SMS>>> ' + stamp + BUS + BUS2)}}})"); await pg.wait_for_timeout(400)
        nb = await pg.evaluate("window.__core.tx.filter(t => t.sms && Math.abs(t.amount) === 5).length")
        check(f'two messages glued together stay two entries: {nb}', nb == 2)
        check(f'no page errors {errs[:3]}', not errs)
        await b.close()
    print('\n' + ('ALL PASSED' if not fails else f'{fails} FAILED')); raise SystemExit(1 if fails else 0)
asyncio.run(main())
