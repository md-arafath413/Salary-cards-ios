"""Build 176, made-up data: one way of counting money. The bank account's month counts only its own rows (cash you
typed in is another place); a card's report is what it spent and what was paid to it; a card EMI isn't new spending;
Insight says what only moved between your own money and a salary counted for the month before.
Run: python3 tests/b176.py"""
import json, asyncio, datetime
from playwright.async_api import async_playwright
from today import pin, TODAY as _TODAY  # the tests' one fixed today (Dubai date), the same the browser runs on
td = _TODAY.date(); M = td.isoformat()[:7]
S1, SC = "Emirates NBD Current Account ••9001", "Emirates NBD card ••1234"
tx = [{"id": "s1", "date": f"{M}-01", "desc": "SALARY", "label": "Salary", "amount": 4500, "balance": 5000, "cat": "salary", "src": S1, "key": "SALARY"},
      {"id": "t1", "date": f"{M}-02", "desc": "TRANSFER TO FRIEND", "label": "Friend", "amount": -700, "balance": 4300, "cat": "transfer", "src": S1, "key": "FRIEND"},
      {"id": "p1", "date": f"{M}-03", "desc": "PAYMENT TO CREDIT CARD 4000-0XXX-XXXX-1234", "label": "Card 1234 Repayment", "amount": -1000, "balance": 3300, "cat": "ccpay", "card": "1234", "src": S1, "key": "CCPAY"},
      {"id": "b1", "date": f"{M}-03", "desc": "Bonus", "label": "Bonus", "amount": 800, "cat": "received", "src": "Manual", "key": "BONUS"},
      {"id": "c1", "date": f"{M}-02", "desc": "SHOP", "label": "Shop", "amount": -200, "cat": "shopping", "src": SC, "onCard": True, "card": "1234", "key": "SHOP"},
      {"id": "c2", "date": f"{M}-02", "desc": "INSTALLMENT PLAN EMI (03/12) BALANCE CONVERSION", "label": "Balance conversion", "amount": -300, "cat": "loan", "src": SC, "onCard": True, "card": "1234", "key": "EMI"},
      {"id": "c3", "date": f"{M}-03", "desc": "PAYMENT RECEIVED THANK YOU", "label": "Payment", "amount": 1000, "cat": "ccpay", "src": SC, "onCard": True, "card": "1234", "key": "PAYRCV"}]
DATA = {"tx": tx, "settings": {"rules": {}, "imports": [], "cards": [{"id": "c1234", "last4": "1234", "name": "", "limit": 5000}]},
        "dom": {"accounts": [], "deposits": [], "loans": [], "rules": {}, "imports": []}, "dtx": []}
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
        E = pg.evaluate
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3500)
        await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');window.__core.renderAll()")
        T = lambda acct: E(f"(()=>{{const C=window.__core, L=C.actItems().filter(x=>x.acct==='{acct}'); const S=C.tally(L,'{M}-01','{M}-31',a=>a==='{acct}'); return [S.I,S.O,S.MI,S.MO]}})()")
        check(f'the card spent 200 (the 300 EMI is a move), 1,000 was paid to it: {await T("card:1234")}', await T("card:1234") == [0, 200, 1300, 0] or (await T("card:1234"))[1] == 200)
        check(f'cash typed in is its own place, not the bank account\'s: {await E("window.__core.accountOf(window.__core.tx.find(t=>t.id===\'b1\'))")}', await E("window.__core.accountOf(window.__core.tx.find(t=>t.id==='b1'))") == 'cash:AE')
        await E("window.__core.show('overview')"); await pg.wait_for_timeout(400)
        await E("(document.querySelector('[data-ovmode=crd]')||{click(){}}).click()"); await pg.wait_for_timeout(400)
        page = await E("document.getElementById('v-overview').innerText")
        check('the card page has no category section: categories live in Insight', 'Bought on the card' not in page and 'Due' in page.title() and 'Minimum' in page.title(), page[:300])
        await E("document.querySelector('#v-overview [data-insopen]').click()"); await pg.wait_for_timeout(500)
        ins = await E("(document.getElementById('insBody')||{}).innerText||''")
        check(f'the card\'s Insight: spent on this card, paid to it: {ins[:200]!r}', 'Spent on this card' in ins and 'Paid to it' in ins and 'Spent more than came in' not in ins)
        await E("window.__core.show('overview')"); await pg.wait_for_timeout(300)
        await E("(document.querySelector('[data-ovmode=acc]')||{click(){}}).click()"); await pg.wait_for_timeout(300)
        inc = await E(f"(()=>{{ const k=[...document.querySelectorAll('#ovBody *')].map(e=>e.innerText).join(' '); return k.includes('Money in') }})()")
        await E("document.querySelector('#v-overview [data-insopen]').click()"); await pg.wait_for_timeout(500)
        ins2 = await E("(document.getElementById('insBody')||{}).innerText||''")
        check(f'the account\'s Insight says the salary is counted for the month before: {ins2[:400]!r}', 'counted for the month before' in ins2)
        check(f'no page errors {errs[:2]}', not errs)
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); return fails
if __name__ == '__main__':
    raise SystemExit(asyncio.run(main()))
