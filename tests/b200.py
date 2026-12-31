"""Build 200, made-up data: financial trust.
A statement whose Debit and Credit columns came in swapped is put right by its running balance (any bank); a page note caught
on a row leaves its name; no date shows its year twice; an account number shows only its last four; a refunded fee and an
EMI paid off early are not fees you paid; Pay-off names the last statement's interest; an amount stays in one piece; a
subscription's next date is never in the past; Home's Coming up total equals its rows. Run: python3 tests/b200.py"""
import json, asyncio, datetime, re
from playwright.async_api import async_playwright
from today import pin, TODAY as _TODAY  # the tests' one fixed today (Dubai date), the same the browser runs on
T = _TODAY.date()
def ago(n): return (T - datetime.timedelta(days=n)).isoformat()
OLD = (T.replace(year=T.year - 2)).isoformat()[:7]
# a savings account whose rows came in with the wrong signs: the balance falls on "+" rows and rises on "−" rows
SBI = [("UPI/DR/1111/TEST SHOP/X", 300, 700), ("UPI/CR/2222/TEST FRIEND/X", -200, 900), ("TEST BILL", 100, 800),
       ("INTEREST CREDIT *All dates are in DD-MM-YY format", -4, 804), ("UPI/DR/3333/TEST CAFE/X", 54, 750)]
DTX = [{"id": f"s{i}", "acct": "a1", "date": f"{OLD}-{10 + i:02d}", "desc": d, "label": d.title(), "key": d, "amount": a, "balance": b, "seq": i, "cat": "other"} for i, (d, a, b) in enumerate(SBI)]
CARD = "Emirates NBD Credit Card ••4321"
TX = [{"id": "c1", "date": ago(20), "desc": "FINANCE CHARGES", "label": "Interest", "key": "FINANCE CHARGES", "amount": -100, "cat": "charges", "src": CARD, "onCard": True},
      {"id": "c2", "date": ago(60), "desc": "LATE PAYMENT FEE", "label": "Late fee", "key": "LATE PAYMENT FEE", "amount": -50, "cat": "charges", "src": CARD, "onCard": True},
      {"id": "c3", "date": ago(55), "desc": "LATE PAYMENT FEE REVERSAL", "label": "Late fee", "key": "LATE PAYMENT FEE", "amount": 50, "cat": "charges", "src": CARD, "onCard": True},
      {"id": "c4", "date": ago(40), "desc": "FORECLOSURE DEBIT TRANSACTION", "label": "Card EMI paid off early", "key": "FORECLOSURE DEBIT TRANSACTION", "amount": -900, "cat": "charges", "src": CARD, "onCard": True},
      {"id": "c5", "date": ago(70), "desc": "TEST STREAM SUB", "label": "Test Stream", "key": "TEST STREAM SUB", "amount": -9.99, "cat": "subs", "src": CARD, "onCard": True},
      {"id": "c6", "date": ago(39), "desc": "TEST STREAM SUB", "label": "Test Stream", "key": "TEST STREAM SUB", "amount": -9.99, "cat": "subs", "src": CARD, "onCard": True}]
DATA = {"tx": TX, "settings": {"rules": {"FORECLOSURE DEBIT TRANSACTION": "charges"}, "imports": [], "region": "AE",
        "cards": [{"id": "k1", "name": "Test Card", "bank": "Emirates NBD", "last4": "4321", "limit": 5000, "balance": 1000, "due": ago(-10)}]},
        "dom": {"accounts": [{"id": "a1", "bank": "State Bank of India", "type": "Savings", "last4": "8901", "acctNo": "12345678901", "status": "Open"}], "deposits": [], "loans": [], "rules": {}, "imports": []},
        "dtx": DTX}
PAGES = ['hub', 'accounts', 'cards', 'payoff', 'emis', 'activity', 'subs', 'reminders', 'statements', 'd-home', 'insight', 'profile']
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
        pg.on('console', lambda m: m.type == 'warning' and 'reconcile' in m.text and errs.append(m.text[:200]))
        E = pg.evaluate
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3500)
        await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');window.__core.renderAll()")
        await pg.wait_for_timeout(500)
        R = await E("window.__core.dtx.filter(t => t.acct === 'a1').sort((a, b) => a.seq - b.seq).map(t => [t.amount, t.balance, t.desc])")
        chain = all(abs(R[i - 1][1] + R[i][0] - R[i][1]) < 0.01 for i in range(1, len(R)))
        check(f'swapped signs put right by the running balance: {[r[0] for r in R]}', chain and R[0][0] == -300 and R[3][0] == 4, R)
        check('the page note left the row', not any('All dates' in r[2] for r in R), R)
        text = {}
        for v in PAGES:
            await E(f"window.__core.show('{v}')"); await pg.wait_for_timeout(350)
            text[v] = await E(f"(document.getElementById('v-{v}') || document.body).innerText")
        dbl = {v: m.group(0) for v, t in text.items() for m in [re.search(r'\b(20\d\d) \1\b', t)] if m}
        check('no date shows its year twice, on any page', not dbl, dbl)
        check('the account number shows only its last four', '12345678901' not in text['d-home'] and '•••• 8901' in text['d-home'], text['d-home'][:900])
        fees = text['cards']
        check('a refunded fee and an EMI paid off early are not fees you paid', 'Late fee' not in fees and 'paid off early' not in fees and 'Interest' in fees, fees[:400])
        po = re.search(r'Interest is your most expensive bill[^\n]*\n[^\n]*', text['payoff'])
        check(f'Pay-off names the last statement\'s interest: {po and po.group(0)}', bool(po) and '100.00' in po.group(0) and 'last statement' in po.group(0), po and po.group(0))
        split = await E("[...document.querySelectorAll('.dec')].filter(d => !d.parentElement.closest('.amtw, .cur') && !d.closest('[class*=amt]') && getComputedStyle(d.parentElement).display.includes('flex')).length")
        check('an amount never splits from its cents', split == 0, split)
        nxt = [m.group(1) for m in re.finditer(r'next (\d{1,2} [A-Z][a-z]{2}(?: \d{4})?)', text['subs'])]
        def past(s):
            d = datetime.datetime.strptime(s if re.search(r'\d{4}$', s) else f'{s} {T.year}', '%d %b %Y').date()
            return d < T
        check(f'no subscription shows a next date in the past: {nxt}', nxt and not any(past(x) for x in nxt), nxt)
        # the total, currency by currency, must be the sum of the money-out rows it shows (rounded as shown)
        hub = await E("""(() => { const t = document.getElementById('hubDueTot').textContent, sums = {};
          for (const r of document.querySelectorAll('#hubDue .mrow')) { const m = r.innerText.replace(/\\s+/g, ' ').match(/([−-])([A-Z]{3}) ([\\d,]+(?:\\.\\d+)?)\\s*$/); if (m) sums[m[2]] = (sums[m[2]] || 0) + +m[3].replace(/,/g, ''); }
          return [t, sums]; })()""")
        want = ' · '.join(f"{c} {round(v):,}" for c, v in hub[1].items())
        check(f'Coming up total equals its rows: {hub}', bool(hub[1]) and hub[0] == want, [hub, want])
        check('no page errors', not errs, errs)
        await b.close()
    print('ALL PASS' if not fails else f'{fails} FAILED'); return fails
raise SystemExit(asyncio.run(main()))
