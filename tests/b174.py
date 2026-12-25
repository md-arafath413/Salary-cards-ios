"""Build 174, made-up data: the family budget. Set a budget with its parts, add rent and expenses, and every figure is
counted from the entries: rent as extra money or part of the budget, carry forward, a changed or removed entry
recounts, a changed budget only affects its month onward, and the family money never adds to your own spending.
Run: python3 tests/b174.py"""
import json, asyncio, datetime
from playwright.async_api import async_playwright
td = datetime.date.today(); M = td.isoformat()[:7]
DATA = {"tx": [{"id": "a1", "date": f"{M}-01", "desc": "SALARY", "amount": 3000, "balance": 3000, "cat": "salary", "src": "Emirates NBD Current Account ••9001", "key": "SALARY"}],
        "settings": {"rules": {}, "imports": [], "cards": []}, "dom": {"accounts": [{"id": "i1", "bank": "Indian Bank", "type": "Savings", "last4": "4321", "balance": 50000, "asOf": f"{M}-01"}], "deposits": [], "loans": [], "rules": {}, "imports": []}, "dtx": []}
async def main():
    fails = 0
    def check(n, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', n, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}}")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: 'Assertion failed' in m.text and errs.append(m.text))
        E = pg.evaluate
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3500)
        await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');window.__core.renderAll()")
        spend0 = await E("window.__core.dtx.length + window.__core.tx.length")
        await E("window.__core.show('family')"); await pg.wait_for_timeout(300)
        async def sheet(vals):
            await pg.wait_for_selector('#pkSheet[open]')
            for k, v in vals.items():
                el = await pg.query_selector(f'#pk_{k}')
                if await el.evaluate("e=>e.tagName") == 'SELECT': await pg.select_option(f'#pk_{k}', label=v) if await el.evaluate(f"e=>![...e.options].some(o=>o.value==={json.dumps(v)})") else await pg.select_option(f'#pk_{k}', v)
                else: await pg.fill(f'#pk_{k}', v)
            await pg.click('#pkSheet button[value=ok]'); await pg.wait_for_timeout(300)
        await pg.click('[data-fm=setup]'); await sheet({})  # the starter: 25,000 = Dad 10,000 + General 15,000, rent extra
        for who in ('Dad', 'Mom'): await pg.click('[data-fm=member]'); await sheet({'name': who})
        check('members are records you add', await E("window.__core.dom.family.people.map(p=>p.name).join()") == 'Dad,Mom')
        await pg.click('[data-fm=rent]'); await sheet({'amt': '4000', 'method': 'cash'})
        await pg.click('[data-fm=add]'); await sheet({'amt': '850', 'cat': 'dad', 'member': 'Dad', 'note': 'Pharmacy', 'method': 'cash'})
        await pg.click('[data-fm=add]'); await sheet({'amt': '26000', 'cat': 'gen', 'member': 'Mom', 'note': 'Groceries', 'method': 'bank'})
        S = lambda: E(f"(()=>{{ const s = window.__core.famMonthNow(); return [s.avail, s.spent, s.left, s.rentUsed, s.rentLeft, s.cats.filter(c=>!c.pool).map(c=>c.left)]; }})()")
        check(f'rent as extra money: 29,000 to spend, 2,150 left, 1,850 of rent used: {await S()}', await S() == [29000, 26850, 2150, 1850, 2150, [9150, -11000]])
        txt = await E("(document.documentElement.classList.remove('hideamt'), window.__core.show('family'), document.getElementById('v-family').innerText)")
        check('the page shows what is left and the over-spent part', 'INR 2,150' in txt and 'Over by INR 11,000' in txt)
        await pg.click('[data-fm=setup]'); await sheet({'rentMode': 'included'})
        check(f'rent as part of the budget: 25,000 to spend, you send 21,000: {await S()}', (await S())[:3] == [25000, 26850, -1850] and await E("window.__core.famMonthNow().youFund") == 21000)
        # change an entry: Groceries 26,000 → 20,000
        await E("[...document.querySelectorAll('[data-fment]')].find(b=>b.innerText.includes('Groceries')).click()"); await pg.wait_for_timeout(300)
        await pg.click('#pkSheet button[value=ok]'); await pg.wait_for_timeout(300); await sheet({'amt': '20000'})
        check(f'a changed entry recounts: {await S()}', (await S())[1] == 20850)
        # remove the pharmacy entry: kept as removed, not counted
        await E("[...document.querySelectorAll('[data-fment]')].find(b=>b.innerText.includes('Pharmacy')).click()"); await pg.wait_for_timeout(300)
        await pg.click('#fmDel'); await pg.wait_for_timeout(400)
        check(f'a removed entry stops counting but is kept: {await S()}', (await S())[1] == 20000 and await E("window.__core.dom.family.entries.filter(e=>e.deleted).length") == 1)
        check('the family money never adds to your own rows', await E("window.__core.dtx.length + window.__core.tx.length") == spend0)
        check('every change is in the family record', await E("window.__core.dom.family.audit.length") >= 6)
        import os
        if os.environ.get('SHOT'): await pg.screenshot(path=os.environ['SHOT'], full_page=True)
        check(f'no page errors or failed checks {errs[:2]}', not errs)
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); return fails
if __name__ == '__main__':
    raise SystemExit(asyncio.run(main()))
