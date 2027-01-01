"""Build 243, made-up data: a family bill whose amount changes (electricity) is found in the bank by its name and month, whatever
the amount; a bill with a set amount still needs the amount to be close."""
import json, asyncio, pathlib
from playwright.async_api import async_playwright
from today import pin
src = pathlib.Path(__file__).with_name('consistency.py').read_text(); ns = {}; exec(src[:src.index('\nasync def main')], ns); DATA = ns['DATA']
DATA['dtx'] = [{"id": "d1", "acct": "i1", "date": "2027-01-12", "desc": "UPI/ZED ELECTRICITY", "label": "Zed Electricity", "amount": -650, "cat": "bills"},
               {"id": "d2", "acct": "i1", "date": "2027-01-08", "desc": "UPI/ZED WATER", "label": "Zed Water", "amount": -650, "cat": "bills"}]
DATA['dom']['family'] = {"v": 3, "region": "IN", "people": [], "audit": [], "entries": [], "allocs": [],
  "bills": [{"id": "b1", "ctry": "IN", "part": "g", "name": "Electricity", "amt": 400, "vary": True, "every": 1, "from": "2027-01", "pay": "bank", "find": "electricity"},
            {"id": "b2", "ctry": "IN", "part": "g", "name": "Water", "amt": 400, "every": 1, "from": "2027-01", "pay": "bank", "find": "water"}],
  "budgets": {"IN|2027-01": {"total": 10000, "cur": "INR", "cats": [{"id": "g", "name": "Household", "alloc": 10000}], "rentMode": "included", "carry": "off"}}}
async def main():
    fails = 0
    def ok(m, c, *x):
        nonlocal fails; print(('OK  ' if c else 'FAIL') + ' ' + m, *x); fails += 0 if c else 1
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
        await pin(ctx)
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('sc.hide','0');localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}}")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        E = pg.evaluate; W = pg.wait_for_timeout
        await pg.goto('http://localhost:8765/index.html'); await W(3000)
        await E("window.__core.show('family')"); await W(300)
        for _ in range(14):
            if 'January 2027' in await E("document.querySelector('#v-family').innerText"): break
            await E("document.querySelector('#v-family [data-fm=' + (/2027/.test(document.querySelector('#v-family').innerText) ? 'prev' : 'next') + ']').click()"); await W(250)
        await W(800)
        A = await E("window.__core.dom.family.allocs.filter(a => !a.removed).map(a => [a.row, a.bill, a.amt])")
        ok('the bill that changes is found at its real amount', ['d1', 'b1', 650] in A, A)
        ok('a bill with a set amount is not matched to a payment far from it', not any(a[1] == 'b2' for a in A), A)
        ok('no page errors', not errs, errs[:3])
        await b.close()
    print('ALL OK' if not fails else f'{fails} FAILED'); return fails
if __name__ == '__main__': raise SystemExit(asyncio.run(main()))
