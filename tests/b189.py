"""Build 189, made-up data: Personal and Family budgets on the same transactions (the budgets audit doc, section F).
Old family records move to version 2 with every month's totals unchanged; one bank row split between two parts is
"to family" in Personal and given in Family; more than the row is refused; one ATM withdrawal shared by two members
leaves your cash and becomes theirs; their cash spends come off it; switching Personal · Family · Both changes no data;
Home shows no budget. Run: python3 tests/b189.py"""
import json, asyncio, datetime
from playwright.async_api import async_playwright
from _pk import put
from today import pin, TODAY as _TODAY  # the tests' one fixed today (Dubai date), the same the browser runs on
td = _TODAY.date(); M = td.isoformat()[:7]; D = f"{M}-02"
DATA = {"tx": [{"id": "a1", "date": f"{M}-01", "desc": "SALARY", "amount": 8000, "balance": 8000, "cat": "salary", "src": "Emirates NBD Current Account ••9001", "key": "SALARY"},
               {"id": "t1", "date": D, "desc": "TRANSFER TO TEST PERSON", "label": "To Test P.", "amount": -1000, "balance": 7000, "cat": "transfer", "src": "Emirates NBD Current Account ••9001", "key": "T1"},
               {"id": "c1", "date": D, "desc": "ATM WITHDRAWAL", "label": "ATM Withdrawal", "amount": -400, "balance": 6600, "cat": "cash", "src": "Emirates NBD Current Account ••9001", "key": "C1"},
               {"id": "m1", "date": D, "desc": "Tea", "label": "Tea", "amount": -10, "cat": "food", "src": "Manual", "paid": "cash", "key": "M1"}],
        "settings": {"rules": {}, "imports": [], "cards": [], "budgets": {"AE": {"total": 5000, "groups": []}}, "cashStart": {"AE": {"amt": 100, "at": 1}}, "links": {"c1": {"to": "cash", "c": "AE", "d": D, "amt": -400}}},
        "dom": {"accounts": [], "deposits": [], "loans": [], "rules": {}, "imports": [], "budget": {"total": 9000, "buckets": [{"id": "b1", "name": "Old group", "plan": 9000, "rule": "cash"}]},
                "family": {"budgets": {f"{M}": {"total": 3000, "cur": "AED", "cats": [{"id": "dad", "name": "Dad · medical", "alloc": 2000}, {"id": "gen", "name": "Home", "alloc": 1000}], "rentMode": "extra", "carry": "off"}},
                           "members": ["Dad", "Mom"], "entries": [{"id": "e1", "kind": "expense", "amt": 50, "cat": "gen", "member": "Mom", "method": "bank", "date": D}], "audit": []}}, "dtx": []}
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
        async def menu(label, wait=300):
            await E("document.getElementById('navMore').click()"); await pg.wait_for_selector('#pkSheet[open] [data-bumenu]')
            await E(f"[...document.querySelectorAll('#pkSheet [data-bumenu]')].find(b => b.querySelector('b').textContent === {label!r}).click()"); await pg.wait_for_timeout(wait + 150)
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3500)
        await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');document.documentElement.classList.remove('hideamt');window.__core.renderAll()")
        await E("window.__core.show('family')"); await pg.wait_for_timeout(300)
        check('an India budget from the old version moves over once', await E("!!window.__core.settings.budgets.IN && window.__core.dom.budget.moved === 1"))
        F = await E("(f => [f.v, f.people.map(p => p.name), f.entries[0].member === f.people[1].id, f.entries[0].member0, window.__core.famMonthNow().spent])(window.__core.dom.family)")
        check(f'old family records moved to version 3, totals the same: {F}', F == [3, ['Dad', 'Mom'], True, 'Mom', 50])
        spent0 = await E("window.__core.budgetOf('AE', 0).spent"); cash0 = await E("window.__core.cashNow('AE')")
        async def give(rowid, vals):
            await E(f"(window.__core.famSplit(window.__core.actItems().find(x => x.id === '{rowid}')), 0)"); await pg.wait_for_selector('#pkSheet[open]')
            if 'to2' in vals: await E("document.querySelector('#pkSheet .pk-more').open = true")  # a second person or part is under More details
            for k, v in vals.items():
                await put(pg, k, v)
            await pg.click('#pkSheet button[value=ok]'); await pg.wait_for_timeout(300)
        await give('t1', {'to1': 'Dad · medical', 'amt1': '600', 'to2': 'Home', 'amt2': '400'})
        R = await E("(R => [R.spent, R.toFamily])(window.__core.budgetOf('AE', 0))"); S = await E("(S => [S.given, S.cats.map(c => c.given)])(window.__core.famMonthNow())")
        check(f'a 1,000 transfer split 600 + 400 is to family in Personal ({spent0} → {R}) and given in Family {S}', R == [spent0 - 1000, 1000] and S == [1000, [600, 450]])
        n0 = await E("window.__core.dom.family.allocs.length")
        await E("(window.__core.famSplit(window.__core.actItems().find(x => x.id === 't1')), 0)"); await pg.wait_for_selector('#pkSheet[open]')
        T = await E("document.getElementById('pkSheet').innerText")
        check('a payment already all given shows where it went (no empty form to give more)', 'In the family budget' in T and 'Dad · medical' in T and not await E("!!document.getElementById('pk_amt1')"), T[:200])
        await pg.click('#pkSheet button[value=ok]'); await pg.wait_for_timeout(300)
        check('…and saving it unchanged changes nothing', await E("window.__core.dom.family.allocs.length") == n0)
        await E("document.getElementById('pkSheet').open && document.getElementById('pkSheet').close()")
        await give('c1', {'to1': 'Dad', 'amt1': '200', 'to2': 'Mom', 'amt2': '200'})
        P = await E("window.__core.famMonthNow().people.map(p => p.cash)")
        cash1 = await E("window.__core.cashNow('AE')"); check(f'one ATM withdrawal of 400 counted into your cash, shared: each holds 200 {P}, your cash {cash0} → {cash1}', P == [200, 200] and cash1 == cash0 - 400)
        await E("window.__core.dom.family.entries.push({ id: 'e2', kind: 'expense', amt: 30, cat: 'gen', member: window.__core.dom.family.people[1].id, method: 'cash', date: '" + D + "' }); window.__core.show('family')")
        check('a member’s cash spend comes off what they hold', await E("window.__core.famMonthNow().people.map(p => p.cash)") == [200, 170])
        snap = await E("JSON.stringify([window.__core.settings.budgets, window.__core.dom.family])")
        for v in ['d-budget', 'family', 'budgets', 'family']:
            await E(f"window.__core.show('{v}')"); await pg.wait_for_timeout(200)
            check(f'{v} has the Personal · Family · Both switch', await E(f"!!document.querySelector('#v-{v} .bud-seg')"))
        check('switching modes changes no data', await E("JSON.stringify([window.__core.settings.budgets, window.__core.dom.family])") == snap)
        both = await pg.inner_text('#v-budgets')
        check(f'Both is the savings plan: saved this month, you and the family: {both[:120]!r}', 'Saved this month' in both and 'You ·' in both and 'Family ·' in both)
        # one small country picker, no big region buttons; Family has it too (build 190)
        await E("window.__core.show('d-budget')"); await pg.wait_for_timeout(300)
        check('Personal: a small country picker, no big buttons; Reset and Delete all in the ⋯ menu', await E("!!document.querySelector('#v-d-budget select.bud-reg') && !document.querySelector('#v-d-budget [data-budc]') && (b => !!b && !b.hidden)(document.getElementById('navMore'))"))
        check('Family: the same picker', await E("(window.__core.show('family'), !!document.querySelector('#v-family select.bud-reg'))"))
        # reset clears the setup only, and Undo puts it back
        await E("window.__core.show('d-budget')"); await pg.wait_for_timeout(200); await menu('Reset')
        gone = await E("!window.__core.settings.budgets.AE && window.__core.tx.length === 4"); await pg.click('#toast'); await pg.wait_for_timeout(200)
        check('Personal reset clears the budget only; Undo brings it back', gone and await E("window.__core.settings.budgets.AE.total") == 5000 and await E("window.__core.tx.length") == 4)
        await E("window.__core.show('family')"); await pg.wait_for_timeout(200); n = await E("window.__core.dom.family.entries.length + window.__core.dom.family.allocs.length")
        await menu('Reset')
        gone = await E(f"Object.keys(window.__core.dom.family.budgets).length === 0 && window.__core.dom.family.entries.length + window.__core.dom.family.allocs.length === {n}"); await pg.click('#toast'); await pg.wait_for_timeout(200)
        check('Family reset clears the budget only, keeps expenses and money given; Undo brings it back', gone and await E("Object.keys(window.__core.dom.family.budgets).length") == 1)
        check('tapping Undo keeps you on the page (it used to open Reminders)', await E("document.body.dataset.view") == 'family')
        # Everything: both budgets start over (setups, family expenses, members, money given); transactions stay; Undo
        await menu('Delete all', 0); await pg.wait_for_selector('#pkSheet[open]')
        Q = await E("document.getElementById('pkSheet').innerText"); await pg.click('#pkSheet button[value=ok]'); await pg.wait_for_timeout(300)
        A = await E("(f => [Object.keys(window.__core.settings.budgets).length, Object.keys(f.budgets).length, f.entries.length, f.people.length, f.allocs.length, window.__core.tx.map(t => t.id).join(), !!(window.__core.settings.links || {}).c1])(window.__core.dom.family)")
        check(f'Delete all asks once, then clears both budgets, family records, the typed cash spend and the cash link; bank rows stay {A}', 'Cash spends typed in' in Q and A[:5] == [0, 0, 0, 0, 0] and sorted(A[5].split(',')) == ['a1', 'c1', 't1'] and not A[6])
        await E("window.__core.renderAll(); window.__core.show('d-budget')"); await pg.wait_for_timeout(300)
        check('the India budget from the old version does not come back after Delete all', await E("!window.__core.settings.budgets.IN"))
        await pg.click('#toast'); await pg.wait_for_timeout(300)
        A = await E("(f => [Object.keys(window.__core.settings.budgets).length, f.entries.length, f.people.length, f.allocs.length, window.__core.tx.map(t => t.id).sort().join(), !!window.__core.settings.links.c1])(window.__core.dom.family)")
        check(f'Undo brings everything back {A}', A == [2, 2, 2, 4, 'a1,c1,m1,t1', True])
        await E("window.__core.show('hub')"); await pg.wait_for_timeout(300)
        check('Home shows no budget', await E("!document.getElementById('xBudgetCard')"))
        check(f'no page errors {errs[:2]}', not errs)
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); return fails
if __name__ == '__main__':
    raise SystemExit(asyncio.run(main()))
