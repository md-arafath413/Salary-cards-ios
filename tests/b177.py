"""Build 177, made-up data: Done means paid everywhere (a plan instalment ticked in Notifications is paid on EMIs; a
subscription's month moves on); a Tabby statement bigger than its purchases shows what is in Pocket and adds the
rest in one tap; a typed or SMS row matching another on the same day is shown as a possible duplicate with its
reason. Run: python3 tests/b177.py"""
import json, asyncio, datetime
from playwright.async_api import async_playwright
from today import pin, TODAY as _TODAY  # the tests' one fixed today (Dubai date), the same the browser runs on
td = _TODAY.date()
def d(n): return (td + datetime.timedelta(days=n)).isoformat()
def am(ds, k=1):  # a month on, the same day (the one schedule: a day the month doesn't have is its last day)
    import calendar; y, m, dd = map(int, ds.split('-')); m += k; y += (m - 1) // 12; m = (m - 1) % 12 + 1
    return f"{y:04d}-{m:02d}-{min(dd, calendar.monthrange(y, m)[1]):02d}"
pm = (td.replace(day=1) - datetime.timedelta(days=1)); PM = pm.isoformat()[:7]
S1 = "Emirates NBD Current Account ••9001"
tx = [{"id": "s1", "date": d(-20), "desc": "SALARY", "amount": 3000, "balance": 3000, "cat": "salary", "src": S1, "key": "SALARY"},
      {"id": "k1", "date": d(-1), "desc": "KFC", "label": "KFC", "amount": -14, "cat": "food", "src": "Manual", "paid": "acct", "sms": True, "at": 1, "key": "KFC"},
      {"id": "k2", "date": d(-1), "desc": "KFC", "label": "KFC", "amount": -14, "cat": "food", "src": "Manual", "paid": "acct", "sms": True, "at": 2, "key": "KFC"}]
DATA = {"tx": tx, "settings": {"rules": {}, "imports": [], "cards": [],
          "plans": [{"id": "pl1", "prov": "Tabby", "name": "Shop", "n": 4, "paid": 1, "amt": 50, "first": d(-28), "cur": "AED"}],
          "subsManual": [{"id": "m1", "name": "Streamly", "amt": 25, "cur": "AED", "every": 30.4, "first": d(3)}],
          "tabby": {"stmts": {PM: {"amt": 100, "due": d(5)}}, "tx": [{"id": "tb1", "date": PM + "-10", "mer": "Cafe", "amt": 60, "cat": "food"}]}},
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
        R = "window.__core.reminders(60)"
        key = await E(f"({R}.find(x=>x.plan==='pl1')||{{}}).key")
        await E(f"window.__core.remMark({json.dumps(key)}, 'done')"); await pg.wait_for_timeout(200)
        check('Done on a plan instalment marks it paid on EMIs too', await E("window.__core.settings.plans[0].paid") == 2)
        sk = await E(f"({R}.find(x=>/Streamly/.test(x.what))||{{}}).key")
        await E(f"window.__core.remMark({json.dumps(sk)}, 'done')"); await pg.wait_for_timeout(200)
        nd = await E(f"({R}.find(x=>/Streamly/.test(x.what))||{{}}).date")
        check(f'Done on a subscription moves it to next month: {nd}', nd == am(d(3)))
        al = await E("window.__core.watchAlerts().map(a=>a.t)")
        check(f'two SMS rows alike on one day are a possible duplicate: {al}', 'Possible duplicates' in al)
        await E(f"(()=>{{ const b=document.createElement('button'); b.dataset.nfact='twins'; document.body.append(b); b.click(); b.remove(); }})()"); await pg.wait_for_timeout(400)
        txt = await E("document.getElementById('pkSheet').innerText")
        check('it says why: same shop, amount and day, both from SMS', 'Same shop, amount and day' in txt and txt.count('from an SMS') == 2)
        await pg.click('#pkSheet button[value=ok]'); await pg.wait_for_timeout(300)
        check('"They are different" stops asking', 'Possible duplicates' not in await E("window.__core.watchAlerts().map(a=>a.t)"))
        await E("window.__core.show('tabby')"); await pg.wait_for_timeout(400)
        await E(f"document.querySelector('[data-tbst=\"{PM}\"]').click()"); await pg.wait_for_timeout(400)
        g = await E("(document.querySelector('#pkSheet .ts-gap')||{}).innerText||''")
        check(f'the statement says what is missing and what is in Pocket: {g[:120]!r}', 'is missing' in g and 'Cafe' in g)
        await E("document.querySelector('[data-tbgap]').click()"); await pg.wait_for_timeout(400)
        check('one tap opens a purchase for the missing amount in that month', await E("[document.getElementById('pk_amt').value, document.getElementById('pk_date').value.slice(0,7)]") == ['40', PM])
        check(f'no page errors {errs[:2]}', not errs)
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); return fails
if __name__ == '__main__':
    raise SystemExit(asyncio.run(main()))
