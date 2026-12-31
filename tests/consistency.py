"""Pocket consistency check: the same figure must appear the same on every page.
Run:  python3 -m http.server 8765  (in the repo), then  python3 tests/consistency.py
Seeds sample data in a fresh browser, reads Pocket's one ledger, and checks every page that shows each figure."""
import json, asyncio, sys
from playwright.async_api import async_playwright
from today import pin
CHROME = '/usr/bin/google-chrome'

_V = ['subs', 'd-budget', 'd-home', 'reminders', 'hub', 'accounts', 'emis', 'activity', 'overview', 'transactions', 'cards', 'tabby', 'plans', 'payoff',
         'statements', 'reminders', 'settings', 'set-app', 'set-look', 'set-privacy', 'profile',
         'd-home', 'd-activity', 'd-insights', 'd-deposits', 'd-loans']

DATA = {
  "tx": [
    {"id": "a1", "date": "2026-11-25", "desc": "SALARY", "amount": 9000, "src": "Emirates NBD Current Account ••9001", "cat": "salary"},
    {"id": "a2", "date": "2026-11-27", "desc": "CARREFOUR", "amount": -230.5, "src": "Emirates NBD card ••9002", "onCard": True, "card": "9002", "cat": "groceries"},
    {"id": "a3", "date": "2026-12-01", "desc": "DEWA", "amount": -410, "src": "Emirates NBD Current Account ••9001", "cat": "bills"},
    {"id": "n1", "date": "2026-10-12", "desc": "NETFLIX.COM", "label": "Netflix", "key": "NETFLIX", "amount": -39, "src": "Emirates NBD card ••9002", "onCard": True, "card": "9002", "cat": "subs"}, {"id": "n2", "date": "2026-11-12", "desc": "NETFLIX.COM", "label": "Netflix", "key": "NETFLIX", "amount": -39, "src": "Emirates NBD card ••9002", "onCard": True, "card": "9002", "cat": "subs"}, {"id": "e1", "date": "2026-11-20", "desc": "ETISALAT", "label": "Etisalat", "key": "ETISALAT", "amount": -125, "src": "Emirates NBD Current Account ••9001", "cat": "bills"}, {"id": "e2", "date": "2026-10-21", "desc": "ETISALAT", "label": "Etisalat", "key": "ETISALAT", "amount": -125, "src": "Emirates NBD Current Account ••9001", "cat": "bills"}, {"id": "a4", "date": "2026-12-03", "desc": "TALABAT", "amount": -55, "src": "Emirates NBD card ••9002", "onCard": True, "card": "9002", "cat": "food"}
  ],
  "settings": {
    "smsHealth": {"last": 1764950000000, "queue": True, "inr": 1764950000000, "aed": 1762000000000},
    "rules": {}, "imports": [], "budget": 1500, "method": "avalanche", "salary": 9000,
    "cards": [{"id": "c9002", "last4": "9002", "name": "Credit card ••9002", "limit": 20000, "balance": 14899.97, "stmt": 14000, "minDue": 700, "due": "2026-12-20", "rate": 3.25, "shield": False}],
    "plans": [
      {"id": "p1", "prov": "Card EMI (Emirates NBD)", "name": "Balance conversion on card ••9002 (10,000)", "amt": 612.50, "n": 24, "paid": 16, "first": "2025-08-06", "freq": "1m", "fee": 0, "viaCard": "9002", "lender": "card:9002", "country": "AE", "cur": "AED", "type": "card"},
      {"id": "p2", "prov": "Tamara", "name": "Shop", "amt": 23.09, "n": 6, "paid": 4, "first": "2026-08-15", "freq": "1m", "fee": 0},
      {"id": "p3", "prov": "Tamara", "name": "Noon", "amt": 56.56, "n": 6, "paid": 4, "first": "2026-08-18", "freq": "1m", "fee": 0}
    ]
  },
  "dom": {"accounts": [{"id": "i1", "bank": "Indian Bank", "type": "Savings", "last4": "8642", "bal": 42000, "asOf": "2026-12-01"}], "deposits": [], "loans": [], "rules": {}, "imports": [], "fx": None},
  "dtx": [{"id": "d1", "acct": "i1", "date": "2026-12-02", "desc": "ATM WDL TOWNPUR", "amount": -6000, "cat": "cash"}, {"id": "d2", "acct": "i1", "date": "2026-12-01", "desc": "NEFT CR REMIT", "amount": 50000, "cat": "received"}, {"id": "d3", "acct": "i1", "date": "2026-12-03", "desc": "UPI TO DAD", "amount": -10000, "cat": "transfer"}, {"id": "d4", "acct": "i1", "date": "2026-12-04", "desc": "AIRTEL RECHARGE", "amount": -399, "cat": "bills"}, {"id": "d5", "acct": "i1", "date": "2026-11-04", "desc": "AIRTEL RECHARGE", "amount": -399, "cat": "bills"}, {"id": "d6", "acct": "i1", "date": "2026-10-04", "desc": "AIRTEL RECHARGE", "amount": -399, "cat": "bills"}]
}


DATA['settings']['cards'][0]['live'] = {"available": 80.03, "outstanding": 19919.97, "asOf": "2026-12-05", "at": 1, "fromSms": True}
DATA['settings']['cards'][0]['info'] = {"limit": 20000, "stmtDate": "2026-11-28"}
DATA['dom']['wallet'] = {"tbLimit": 300, "tbCash": 25, "ccLimit": 20000}
DATA['tx'].insert(0, {"id": "b0", "date": "2026-11-24", "desc": "OPENING", "amount": 0, "balance": 2501.04, "src": "Emirates NBD Current Account ••9001", "cat": "other"})
DATA['tx'].append({"id": "m9", "kind": "hand", "date": "2026-12-04", "desc": "Cash in", "label": "Cash in", "amount": 800, "balance": None, "src": "Manual", "paid": "cash", "cat": "received", "at": 1})
DATA['dom']['accounts'][0]['balance'] = 42000

# figure -> pages that must show it
CHECKS = [
  ('UAE net worth', lambda L: L['AE']['net'], 'fmt0', ['accounts']),  # net worth lives on Accounts only (build 115)
  ('Credit card owed', lambda L: L['AE']['card'], 'fmt', ['hub', 'accounts', 'cards']),
  ('ENBD account balance', lambda L: L['AE']['bank'], 'fmt', ['hub', 'accounts', 'overview']),
  ('Cash in hand (UAE)', lambda L: L['AE']['cash'], 'fmt', ['accounts']),
  ('Pay later owed', lambda L: L['AE']['bnpl'], 'fmt', ['accounts']),  # Home shows cards; pay later is on Accounts
  ('India bank balance', lambda L: L['IN']['bank'], 'fmt', ['hub', 'accounts', 'd-home']),
  ('India net worth', lambda L: L['IN']['net'], 'fmt0', ['accounts']),
]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
        await pin(ctx)  # the tests' fixed "today" (tests/today.py)
        await ctx.route(lambda u: not u.startswith('http://localhost') or u.endswith('.mp4'), lambda r: r.abort())
        await ctx.add_init_script(f"""try{{if(!localStorage.getItem('seeded')){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});localStorage.setItem('sc.hide','0');localStorage.setItem('seeded','1');}}}}catch(e){{}}""")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: m.type == 'error' and 'Failed to load resource' not in m.text and errs.append(m.text))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
        await pg.evaluate("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');window.__core.renderAll()")
        L = await pg.evaluate("window.__core.ledger()")
        texts = {}
        for v in sorted({v for c in CHECKS for v in c[3]}):
            await pg.evaluate(f"location.hash='{v}'"); await pg.wait_for_timeout(450)
            texts[v] = (await pg.evaluate(f"document.getElementById('v-{v}').innerText")).replace('\u2212', '-')
        fails = 0
        for name, get, f, pages in CHECKS:
            val = get(L); s = await pg.evaluate(f"window.__core.{f}({abs(val)})")
            miss = [v for v in pages if s not in texts[v]]
            fails += bool(miss)
            print(('OK  ' if not miss else 'FAIL'), f'{name} {s}', ('missing on: ' + ', '.join(miss)) if miss else '')
        if errs: print('ERRORS:', errs[:5]); fails += 1
        print('ledger', json.dumps(L)); await b.close(); sys.exit(1 if fails else 0)
asyncio.run(main())
