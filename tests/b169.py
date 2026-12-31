"""Build 169, made-up data: a payment ticks off what it pays. A subscription added by hand moves to its next date when a
payment with the same name and price lands near its date, from any place (here the Tabby Card); the payment isn't
listed again as a second subscription; a different price doesn't count; subscriptions paid only on the Tabby Card are
found too. Run: python3 tests/b169.py"""
import json, asyncio, datetime
from playwright.async_api import async_playwright
from today import pin, TODAY as _TODAY  # the tests' one fixed today (Dubai date), the same the browser runs on
td = _TODAY.date()
def d(n): return (td + datetime.timedelta(days=n)).isoformat()
def am(ds, k=1):  # a month on, the same day (the one schedule: a day the month doesn't have is its last day)
    import calendar; y, m, dd = map(int, ds.split('-')); m += k; y += (m - 1) // 12; m = (m - 1) % 12 + 1
    return f"{y:04d}-{m:02d}-{min(dd, calendar.monthrange(y, m)[1]):02d}"
def data(tabby):
    return {"tx": [{"id": "ac1", "date": d(-40), "desc": "SALARY", "amount": 3000, "balance": 3000, "cat": "salary", "src": "Emirates NBD Current Account ••9001", "key": "SALARY"}],
            "settings": {"rules": {}, "imports": [], "cards": [], "cardStyle": "plain",
                         "subsManual": [{"id": "m1", "name": "Claude Pro Plan", "amt": 79.99, "cur": "AED", "every": 30.4, "first": d(6)}],
                         "tabby": {"stmts": {}, "tx": tabby}},
            "dom": {"accounts": [], "deposits": [], "loans": [], "rules": {}, "imports": []}, "dtx": []}
STREAM = [{"id": "sp1", "date": d(-35), "mer": "Streamly", "amt": 25, "cat": "subs"}, {"id": "sp2", "date": d(-5), "mer": "Streamly", "amt": 25, "cat": "subs"}]
CASES = {
    'not paid yet': STREAM,
    'paid on the Tabby Card': STREAM + [{"id": "cl1", "date": d(0), "mer": "Claude.ai", "amt": 79.99, "cat": "subs"}],
    'different price': STREAM + [{"id": "cl2", "date": d(0), "mer": "Claude.ai", "amt": 59.99, "cat": "subs"}],
}
async def main():
    fails = 0
    def check(n, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', n, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        got = {}
        for name, tb in CASES.items():
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', timezone_id='Asia/Dubai')
            await pin(ctx)  # the tests' fixed "today" (tests/today.py)
            await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
            await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(data(tb)))});sessionStorage.s=1}}")
            pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
            await pg.evaluate("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');window.__core.renderAll()")
            got[name] = await pg.evaluate("window.__core.toPay().filter(x=>x.src==='subs').map(x=>[x.what,x.date])")
            check(f'{name}: no page errors', not errs, errs[:2])
            await ctx.close()
        await b.close()
    clo = lambda L: [dt for w, dt in L if 'Claude Pro' in w]
    check(f'not paid yet: Claude Pro due on its date {got["not paid yet"]}', clo(got['not paid yet']) == [d(6)])
    check(f'paid on the Tabby Card: next date moves a month on, listed once {got["paid on the Tabby Card"]}', clo(got['paid on the Tabby Card']) == [am(d(6))] and not [w for w, _ in got['paid on the Tabby Card'] if w.startswith('Claude.ai')])
    check(f'different price: still due on its date {got["different price"]}', clo(got['different price']) == [d(6)])
    st = [dt for w, dt in got['not paid yet'] if 'Streamly' in w]
    check(f'a subscription paid only on the Tabby Card is found: {st}', st == [am(d(-5))])
    print('ALL PASSED' if not fails else f'{fails} FAILED'); return fails
if __name__ == '__main__':
    raise SystemExit(asyncio.run(main()))
