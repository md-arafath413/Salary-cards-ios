"""Build 163, made-up data: the EMIs page – a ring per running plan, this month's instalments, finished plans folded
away (run to the end, or paid off early), and a plan's details with its payments. Run: python3 tests/b163.py"""
import json, asyncio, datetime
from playwright.async_api import async_playwright
from today import pin, TODAY as _TODAY  # the tests' one fixed today (Dubai date), the same the browser runs on
T = _TODAY.date()
def ym(k): y, m = divmod(T.month - 1 + k, 12); return f"{T.year + y}-{m + 1:02d}"
def emi(date, k, n, name, amt, i): return {"id": f"e{i}", "date": date, "desc": f"INSTALLMENT PLAN EMI ({k:02d}/{n}) {name}", "amount": -amt, "balance": None, "src": "Test Bank card ••1234", "onCard": True, "label": "Card EMI", "card": "1234", "key": "CARD EMI", "cat": "loan"}
rows = [emi(f"{ym(k - 4)}-06", k, 12, 'SOFA HOUSE', 50, k) for k in range(1, 4)]
rows.append({"id": "fc1", "date": f"{ym(0)}-02", "desc": "FORECLOSURE DEBIT TRANSACTION", "amount": -450, "balance": None, "src": "Test Bank card ••1234", "onCard": True, "label": "x", "card": "1234", "key": "F", "cat": "loan"})
P = [
  {"id": "pa", "prov": "Card EMI", "name": "TV TOWN", "amt": 100, "n": 10, "paid": 3, "first": f"{ym(-3)}-10", "freq": "1m", "fee": 0, "viaCard": "1234", "of": 1000},   # running, due this month
  {"id": "pb", "prov": "Shop Later", "lender": "bnpl:AE:Shop Later", "type": "split", "name": "Shoes", "amt": 25, "n": 4, "paid": 3, "first": f"{ym(-3)}-15", "freq": "1m", "fee": 0},  # last one this month
  {"id": "pc", "prov": "Card EMI", "name": "BED BARN", "amt": 30, "n": 6, "paid": 6, "first": f"{ym(-8)}-10", "freq": "1m", "fee": 0, "viaCard": "1234"},  # finished
  {"id": "pd", "prov": "Shop Later", "lender": "bnpl:AE:Shop Later", "type": "split", "name": "Lamp", "amt": 10, "n": 4, "paid": 0, "first": f"{ym(1)}-03", "freq": "1m", "fee": 0}]  # nothing paid yet
DATA = {"tx": rows, "settings": {"rules": {}, "imports": [], "cards": [{"last4": "1234", "name": "Test card ••1234"}], "plans": P}, "dom": {"accounts": [], "deposits": [], "loans": [], "rules": {}, "imports": []}, "dtx": []}
async def main():
    fails = 0
    def check(name, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for theme in ['light', 'dark']:
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
            await pin(ctx)  # the tests' fixed "today" (tests/today.py)
            await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
            await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});localStorage.setItem('sc.theme','{theme}');localStorage.setItem('sc.hide','0');sessionStorage.s=1}}")
            pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
            E = pg.evaluate
            await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');window.__core.show('emis')"); await pg.wait_for_timeout(600)
            txt = await E("document.getElementById('emiBody').innerText")
            run = await E("[...document.querySelectorAll('#emiBody .ip-rg')].map(r=>r.innerText.replace(/\\s+/g,' '))")
            check(f'{theme}: running plans have a ring with what is left, biggest first: {run}', len(run) == 3 and run[0].startswith('7 left') and 'TV TOWN' in run[0] and 'Lamp' in run[1] and '4 left' in run[1] and 'Shoes' in run[2])
            check(f'{theme}: this month lists what is due, the last one marked', 'last one' in txt and 'Shoes' in txt.split('Running')[0])
            fin = await E("(d=>d&&[d.open,d.textContent.replace(/\\s+/g,' ')])(document.querySelector('.ip-fin'))")
            check(f'{theme}: finished plans folded away – run to the end, and paid off early: {fin}', fin and not fin[0] and 'Finished · 2' in fin[1] and 'Paid off early' in fin[1] and 'BED BARN' in fin[1])
            check(f'{theme}: debt-free date shown', 'debt-free by' in txt)
            await E("document.querySelector('[data-iview=pa]').click()"); await pg.wait_for_timeout(400)
            v = await E("document.getElementById('ivBody').innerText.replace(/\\s+/g,' ')")
            check(f'{theme}: details: borrowed, next first, then paid, the rest in one line: {v[:220]}', 'Borrowed' in v and '6 more to come' in v and v.index('4 · ') < v.index('3 · ') < v.index('1 · '))
            await E("document.getElementById('ivDlg').close()")
            sofa = await E("window.__core.settings.plans.find(p=>p.name==='SOFA HOUSE').id")
            await E(f"window.__core.show('emis');document.querySelector('.ip-fin').open=true;document.querySelector('[data-iview=\"{sofa}\"]').click()"); await pg.wait_for_timeout(400)
            v = await E("document.getElementById('ivBody').innerText.replace(/\\s+/g,' ')")
            check(f'{theme}: a plan paid off early shows the payoff line and nothing to come: {v[:200]}', 'Paid off early' in v and 'more to come' not in v and 'next' not in v.lower().split('payments')[1])
            check(f'{theme}: no page errors {errs[:2]}', not errs)
            await ctx.close()
        await b.close()
    print('\n' + ('ALL PASSED' if not fails else f'{fails} FAILED')); raise SystemExit(1 if fails else 0)
asyncio.run(main())
