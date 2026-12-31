"""Build 195, made-up data: one budget page for Personal, Family and Both (claude/pocket-budget-redesign.md).
Typed expenses that are real payments get a Link chip (bank: same amount; cash: an ATM withdrawal with room, best fit);
tapping it counts the payment once; Undo brings the typed copy back; rent goes to a part; parts can be added, edited
and deleted (with Undo); Insights opens on its own page; Personal and Both use the same layout. Run: python3 tests/b195.py"""
import json, asyncio, datetime
from playwright.async_api import async_playwright
from _pk import put
from today import pin, TODAY as _TODAY  # the tests' one fixed today (Dubai date), the same the browser runs on
M = _TODAY.date().isoformat()[:7]
def d(n): return f"{M}-{n:02d}"
DATA = {"tx": [{"id": "a1", "date": d(1), "desc": "SALARY", "amount": 8000, "balance": 8000, "cat": "salary", "src": "Emirates NBD Current Account ••9001", "key": "SALARY"}],
        "settings": {"rules": {}, "imports": [], "cards": [], "region": "IN", "budgets": {"IN": {"total": 9000, "groups": [{"name": "Food", "plan": 3000, "cats": ["food"]}]}}},
        "dom": {"accounts": [{"id": "in1", "bank": "Test Bank", "type": "Savings", "last4": "1234", "status": "Open"}], "deposits": [], "loans": [], "rules": {}, "imports": [],
                "family": {"v": 2, "people": [], "allocs": [], "audit": [], "budgets": {M: {"total": 6000, "cur": "INR", "cats": [{"id": "p1", "name": "Elder", "alloc": 3000}, {"id": "p2", "name": "Home", "alloc": 3000}], "rentMode": "extra", "carry": "off"}},
                           "entries": [{"id": "e1", "kind": "expense", "amt": 3000, "cat": "p1", "member": "", "note": "", "method": "bank", "date": d(3), "status": "ok"},
                                       {"id": "e2", "kind": "expense", "amt": 1000, "cat": "p2", "member": "", "note": "Shop", "method": "cash", "date": d(4), "status": "ok"},
                                       {"id": "e3", "kind": "rent", "amt": 500, "cat": "", "member": "", "note": "", "method": "cash", "date": d(5), "status": "ok"}]}},
        "dtx": [{"id": "r1", "acct": "in1", "date": d(3), "desc": "TRANSFER TO TEST PERSON", "label": "Test Person", "amount": -3000, "balance": 9000, "cat": "transfer"},
                {"id": "r2", "acct": "in1", "date": d(4), "desc": "ATM", "label": "ATM Cash Withdrawal", "amount": -2000, "balance": 7000, "cat": "cash"},
                {"id": "r3", "acct": "in1", "date": d(4), "desc": "ATM", "label": "ATM Cash Withdrawal", "amount": -1500, "balance": 5500, "cat": "cash"},
                {"id": "r4", "acct": "in1", "date": d(6), "desc": "SHOP", "label": "Test Shop", "amount": -200, "balance": 5300, "cat": "food"}]}
async def main():
    fails = 0
    def check(n, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', n, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', timezone_id='Asia/Dubai')
        await pin(ctx)  # the tests' fixed "today" (tests/today.py)
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}}")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: 'Assertion failed' in m.text and errs.append(m.text))
        E = pg.evaluate
        async def sheet(vals, ok=True):
            await pg.wait_for_selector('#pkSheet[open]')
            for k, v in vals.items():
                await put(pg, k, v)
            await pg.click('#pkSheet button[value=ok]' if ok else '#pkSheet button[value=cancel]'); await pg.wait_for_timeout(300)
        async def tap(sel): await E(f"document.querySelectorAll({json.dumps(sel.split(' >> nth=')[0])})[{int(sel.split(' >> nth=')[1]) if ' >> nth=' in sel else 0}].click()"); await pg.wait_for_timeout(200)
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3500)
        await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');document.documentElement.classList.remove('hideamt');window.__core.renderAll();window.__core.show('family')"); await pg.wait_for_timeout(400)
        chips = await E("[...document.querySelectorAll('#v-family [data-fmmatch]')].map(b => b.dataset.fment + '>' + b.dataset.fmmatch).sort()")
        check(f'typed bank expense matches the transfer; typed cash matches the ATM it fits best {chips}', chips == ['e1>r1', 'e2>r3'])
        await pg.click('[data-fmmatch="r1"] .bu-chip'); await pg.wait_for_timeout(300)
        A = await E("(f => [f.entries.find(e => e.id === 'e1').deleted > 0, f.allocs.filter(a => !a.removed).map(a => a.row + ':' + a.part + ':' + a.amt).join(), window.__core.famMonthNow().cats[0].left])(window.__core.dom.family)")
        check(f'Link counts the payment once: the typed copy is set aside, the row goes to the part {A}', A == [True, 'r1:p1:3000', 0])
        await pg.click('#toast'); await pg.wait_for_timeout(300)
        check('Undo brings the typed expense back', await E("(f => !f.entries.find(e => e.id === 'e1').deleted && !f.allocs.some(a => !a.removed))(window.__core.dom.family)"))
        await E("document.querySelector('[data-fmmatch=\"r1\"] .bu-chip').click()"); await pg.wait_for_timeout(300)
        # rent goes to a part: Home's to-spend and given grow by it
        await E("document.querySelector('[data-fment=\"e3\"]').click()"); await sheet({})
        await sheet({'cat': 'Home'})
        H = await E("(c => [c.toSpend, c.given, c.left])(window.__core.famMonthNow().cats.find(c => c.id === 'p2'))")
        check(f'rent sent to Home: to spend 3,500; the 1,000 cash spent uses the 500 rent first, so 1,000 used, 2,500 left {H}', H == [3500, 1000, 2500])
        # parts: add, edit, delete (with Undo)
        await tap('[data-fm=addpart]'); await sheet({'name': 'Gifts', 'alloc': '800'})
        check('Add part', await E("window.__core.famMonthNow().cats.filter(c => !c.pool).map(c => c.name).join()") == 'Elder,Home,Gifts')
        await tap('[data-fmpart] >> nth=2'); await E("document.getElementById('navMore').click()"); await pg.wait_for_timeout(250); await E("document.querySelector('#pkSheet [data-bumenu=\"0\"]').click()"); await pg.wait_for_timeout(250); await sheet({'name': 'Gifts & festivals', 'alloc': '900'})
        P = await E("(c => [c.name, c.alloc, c.logs])(window.__core.famMonthNow().cats[2])")
        check(f'Edit part: name and amount {P}', P[:2] == ['Gifts & festivals', 900] and P[2] is None)
        await tap('[data-fmpart] >> nth=2'); await E("document.getElementById('navMore').click()"); await pg.wait_for_timeout(250); await E("document.querySelector('#pkSheet [data-bumenu=\"0\"]').click()"); await pg.wait_for_timeout(250); await pg.wait_for_selector('#pkSheet[open]'); await pg.click('#fmPartDel'); await pg.wait_for_timeout(300)
        gone = await E("window.__core.famMonthNow().cats.filter(c => !c.pool).length") == 2; await pg.click('#toast'); await pg.wait_for_timeout(300)
        check('Delete part, and Undo brings it back', gone and await E("window.__core.famMonthNow().cats.filter(c => !c.pool).length") == 3)
        # Link a payment: any payment out, then the split
        await tap('[data-fm=link]'); await pg.wait_for_selector('#pkSheet[open]')
        await pg.fill('#pkSheet .pk-q', 'test shop'); await E("[...document.querySelectorAll('#pkSheet [data-pkv]')].find(b => !b.hidden).click()")
        await pg.click('#pkSheet button[value=ok]'); await pg.wait_for_timeout(300)
        await sheet({'to1': 'Home', 'amt1': '200'})
        check('Link a payment gives a recorded payment to a part', await E("window.__core.dom.family.allocs.some(a => !a.removed && a.row === 'r4' && a.part === 'p2')"))
        # Insights on its own page
        await tap('[data-budins="family"]'); await pg.wait_for_timeout(300)
        T = await pg.inner_text('#v-bud-insights')
        check('Insights opens on its own page: month or year, ring, three rings, by month, by part', all(k in T for k in ['This month', 'This year', 'Total used', 'Budget', 'Used', 'Left', 'Last six months', 'By part']))
        # Personal and Both on the same layout
        for v in ['d-budget', 'budgets']:
            await E(f"window.__core.setRegion('IN', true); window.__core.show('{v}')"); await pg.wait_for_timeout(400)
            check(f'{v}: the same layout (left, bar, parts, Insights)', await E(f"!!document.querySelector('#v-{v} .bu-hero .bu-bar') && !!document.querySelector('#v-{v} .bu-part') && !!document.querySelector('#v-{v} [data-budins]')"))
        check(f'no page errors {errs[:2]}', not errs)
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); return fails
if __name__ == '__main__':
    raise SystemExit(asyncio.run(main()))
