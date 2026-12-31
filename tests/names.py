"""Rename check: a payment renamed once shows the new name on every page, for past and new payments.
Run with the repo served on localhost:8765:  python3 tests/names.py"""
import json, asyncio, sys
from playwright.async_api import async_playwright
from today import pin
SMS = "A/c *8642 debited by Rs.345.00 towards mandate for AutoPay  Zed on 06/12/2026.RRN:100000000001.Avl bal is Rs.51230.00 -INDIAN BANK"
DATA = {"tx": [{"id": "u1", "date": "2026-11-12", "desc": "NETFLIX.COM", "label": "Netflix", "key": "NETFLIX", "amount": -39, "src": "Emirates NBD card ••9002", "onCard": True, "card": "9002", "cat": "subs"},
               {"id": "u2", "date": "2026-10-12", "desc": "NETFLIX.COM", "label": "Netflix", "key": "NETFLIX", "amount": -39, "src": "Emirates NBD card ••9002", "onCard": True, "card": "9002", "cat": "subs"}],
        "settings": {"rules": {}, "imports": [], "cards": [], "plans": []},
        "dom": {"accounts": [{"id": "i1", "bank": "Indian Bank", "type": "Savings", "last4": "8642", "balance": 51230, "asOf": "2026-12-06"}], "deposits": [], "loans": [], "rules": {}, "imports": []},
        "dtx": [{"id": "d1", "acct": "i1", "manual": True, "sms": True, "date": "2026-12-06", "desc": "Rs", "label": "Rs", "key": "RS", "amount": -345, "cat": "mobile"},
                {"id": "d0", "acct": "i1", "manual": True, "sms": True, "date": "2026-11-06", "desc": "Rs", "label": "Rs", "key": "RS", "amount": -345, "cat": "mobile"},
                {"id": "d2", "acct": "i1", "date": "2026-12-04", "desc": "RAVI KUMAR S", "label": "RAVI KUMAR S", "key": "RAVI KUMAR S", "amount": -1, "cat": "other"}]}
LOG = [{"at": 1765000000000, "t": SMS, "r": "added"}]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
        await pin(ctx)  # the tests' fixed "today" (tests/today.py)
        await ctx.route(lambda u: not u.startswith('http://localhost') or u.endswith('.mp4'), lambda r: r.abort())
        await ctx.add_init_script(f"""if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});localStorage.setItem('sc.smslog',{json.dumps(json.dumps(LOG))});sessionStorage.s=1}}""")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
        await pg.add_style_tag(content='#auth{display:none!important}')
        await pg.evaluate("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');window.__core.renderAll()")
        fails = 0
        def check(name, ok): 
            nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name)
        lab = await pg.evaluate("window.__core.dtx.filter(t=>t.amount===-345).map(t=>t.label).join('|')")
        check(f'old "Rs" entries get their name from the SMS: {lab}', lab == 'AutoPay · Zed|AutoPay · Zed')
        # rename from the India payment sheet
        await pg.evaluate("location.hash='d-activity'"); await pg.wait_for_timeout(400)
        await pg.locator('[data-dtx="d1"]:visible').first.click(); await pg.click('#dtxDlg [data-rename]')
        prev = await pg.evaluate("document.getElementById('nmAllT').textContent")
        check(f'preview counts both months: {prev}', prev == 'All 2 matching')
        await pg.fill('#nmIn', 'Home internet plan'); await pg.click('#nmForm button[value=save]'); await pg.wait_for_timeout(500)
        pages = {}
        for v in ['d-home', 'activity', 'subs']:  # d-activity is an old address: it opens Activity
            await pg.evaluate(f"location.hash='{v}'"); await pg.wait_for_timeout(450)
            pages[v] = await pg.evaluate(f"document.getElementById('v-{v}').innerText")
        for v, txt in pages.items(): check(f'"Home internet plan" on {v}', 'Home internet plan' in txt and 'AutoPay · Zed' not in txt)
        # a new AutoPay SMS next month gets the name straight away
        await pg.evaluate("""window.__core.importInbox({id:'n2',where:'sms',note:'A/c *8642 debited by Rs.345.00 towards mandate for AutoPay  Zed on 06/01/2027.RRN:1.Avl bal is Rs.4.00 -INDIAN BANK'})""")
        await pg.wait_for_timeout(600)
        nl = await pg.evaluate("window.__core.dtx.filter(t=>t.date==='2027-01-06').map(t=>t.label).join('|')")
        check(f"next month's SMS is named too: {nl}", nl == 'Home internet plan')
        # the bank's own name comes back on reset
        await pg.evaluate("location.hash='d-activity'"); await pg.wait_for_timeout(300)
        await pg.locator('[data-dtx="d1"]:visible').first.click(); await pg.click('#dtxDlg [data-rename]'); await pg.click('#nmReset'); await pg.wait_for_timeout(400)
        rl = await pg.evaluate("window.__core.dtx.find(t=>t.id==='d1').label")
        check(f'reset gives the bank name back: {rl}', rl == 'AutoPay · Zed')
        # notifications page
        await pg.evaluate("location.hash='reminders'"); await pg.wait_for_timeout(500)
        nt = await pg.evaluate("document.getElementById('v-reminders').innerText")
        check('notifications page lists the bank SMS', 'bank sms' in nt.lower() and 'AutoPay' in nt)  # section headings are in the label style (capitals)
        # one channel-word rule for every bank (index.html stripChannel)
        cases = {'POS KFC': 'KFC', 'ECOM DU': 'du', 'AUTOPAY GOOGLE PLAY': 'Google', 'POSITIVE PHARMACY': 'Positive Pharmacy', 'AutoPay · Zed': 'AutoPay · Zed'}
        got = await pg.evaluate("c => Object.fromEntries(Object.keys(c).map(k => [k, window.__core.shortName(k)]))", cases)
        check(f'channel words come off the same way everywhere: {got}', got == cases)
        if errs: print('ERRORS', errs[:4]); fails += 1
        await b.close(); sys.exit(1 if fails else 0)
asyncio.run(main())
