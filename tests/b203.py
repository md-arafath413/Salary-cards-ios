"""Build 203, made-up data: speed without stale pages.
Only the page on screen is drawn on a change; a page you open next is drawn as you open it, with the newest figures; card
payments are paired once per set of payments; a redraw with 3,000 rows stays well inside a time budget. Run: python3 tests/b203.py"""
import json, asyncio, datetime, random
from playwright.async_api import async_playwright
from today import pin, TODAY as _TODAY  # the tests' one fixed today (Dubai date), the same the browser runs on
T = _TODAY.date(); random.seed(7)
CARD = "Emirates NBD Credit Card ••4321"; ACC = "Emirates NBD Current Account ••1111"
TX = []
for i in range(3000):
    d = (T - datetime.timedelta(days=i % 400)).isoformat()
    TX.append({"id": f"r{i}", "date": d, "desc": f"TEST SHOP {i % 90}", "label": f"Test Shop {i % 90}", "key": f"TEST SHOP {i % 90}", "amount": -round(random.uniform(5, 90), 2),
               "cat": random.choice(["food", "groceries", "transport"]), "src": CARD if i % 2 else ACC, "onCard": bool(i % 2), "card": "4321" if i % 2 else ""})
for k in range(12):
    d = (T - datetime.timedelta(days=30 * k + 5)).isoformat()
    TX.append({"id": f"p{k}a", "date": d, "desc": "CC PAYMENT 4321", "amount": -500, "cat": "ccpay", "src": ACC, "card": "4321"})
    TX.append({"id": f"p{k}c", "date": d, "desc": "PAYMENT RECEIVED THANK YOU", "amount": 500, "cat": "ccpay", "src": CARD, "onCard": True, "card": "4321"})
DATA = {"tx": TX, "settings": {"rules": {}, "imports": [], "region": "AE",
        "cards": [{"id": "k1", "name": "Test Card", "bank": "Emirates NBD", "last4": "4321", "limit": 9000, "balance": 2000, "stmt": 1800, "minDue": 100, "due": (T + datetime.timedelta(days=9)).isoformat(),
                   "info": {"limit": 9000, "stmtDate": (T - datetime.timedelta(days=20)).isoformat()}}]},
        "dom": {"accounts": [], "deposits": [], "loans": [], "rules": {}, "imports": []}, "dtx": []}
async def main():
    fails = 0
    def check(n, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', n, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', timezone_id='Asia/Dubai')
        await pin(ctx)  # the tests' fixed "today" (tests/today.py)
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('sc.hide','0');localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}}")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        E = pg.evaluate
        await pg.goto('http://localhost:8765/index.html#hub'); await pg.wait_for_timeout(4000)
        await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait')")
        ms = await E("(() => { const C = window.__core, r = []; for (let i = 0; i < 3; i++) { const t = performance.now(); C.renderAll(); r.push(performance.now() - t); } return Math.round(Math.min(...r)); })()")
        check(f'a redraw with 3,000 rows stays inside the budget: {ms} ms (budget 900)', ms < 900, ms)
        # while on Home, a new fee arrives; Cards (not on screen) is drawn when opened, with it
        await E(f"window.__core.tx.push({{id: 'fee1', date: '{T.isoformat()}', desc: 'ANNUAL FEE', label: 'Annual fee', key: 'ANNUAL FEE', amount: -315, cat: 'charges', src: '{CARD}', onCard: true, card: '4321'}}); window.__core.persist([], true); window.__core.renderAll()")
        before = await E("document.getElementById('chargeList').innerText")
        await E("window.__core.show('cards')"); await pg.wait_for_timeout(400)
        after = await E("document.getElementById('chargeList').innerText")
        check('a page not on screen waits, and is drawn with the newest figures when opened', 'Annual fee' not in before and 'Annual fee' in after, [before[:80], after[:120]])
        # card payments: the same set of payments is paired once
        # one 500 payment since the statement, seen on both sides (account and card): counted once, and the rest is still to pay
        same = await E("(() => { const C = window.__core, c = C.settings.cards[0], B = C.cardBill(c); return [B.paid, B.pays.length, B.total, B.toAvoid]; })()")
        check(f"the card's payments since the statement are counted once: {same}", same == [500, 1, 1800, 1300], same)
        check('no page errors', not errs, errs)
        await b.close()
    print('ALL PASS' if not fails else f'{fails} FAILED'); return fails
raise SystemExit(asyncio.run(main()))
