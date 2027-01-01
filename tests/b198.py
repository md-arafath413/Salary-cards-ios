"""Build 198, made-up data: the budget planner redesign.
Every budget page (Personal, Family, Both, any country) has the same sizes and nothing cut off; parts move by dragging ⠿;
month end is your choice (Carry forward or Mark as spent) for Personal and Family; the savings plan is salary − your spending −
what the family used, money sent home is not spending; Insights has This month and This year; the ⋯ menu shows on budget pages only.
Run: python3 tests/b198.py"""
import json, asyncio, datetime
from playwright.async_api import async_playwright
from today import pin, TODAY as _TODAY  # the tests' one fixed today (Dubai date), the same the browser runs on
T = _TODAY.date(); M = T.isoformat()[:7]
PM = (T.replace(day=1) - datetime.timedelta(days=1)).isoformat()[:7]
def d(n, m=M): return f"{m}-{n:02d}"
src = "Test Bank Current Account ••1111"
def t(i, date, desc, amt, cat): return {"id": f"x{i}", "date": date, "desc": desc, "amount": amt, "balance": 9000, "cat": cat, "src": src, "key": desc}
TX = [t(1, d(1), "SALARY", 9000, "salary"), t(2, d(2), "TEST MARKET", -300, "groceries"), t(3, d(3), "TEST TAXI", -50, "transport"), t(4, d(4), "RENT TRANSFER", -2500, "rent"),
      t(5, d(5), "SEND HOME INR 40000", -2000, "remit"), t(6, d(10, PM), "TEST MARKET", -200, "groceries")]
DATA = {"tx": TX, "settings": {"rules": {}, "imports": [], "cards": [], "region": "AE", "savings": {"goal": 3000, "rates": {"INR": 20}},
        "budgets": {"AE": {"total": 5000, "groups": [{"id": "r", "name": "Rent", "plan": 2500, "fixed": True, "cats": ["rent"]}, {"id": "h", "name": "Send home", "plan": 2000, "fixed": True, "cats": ["remit"]},
                                                    {"id": "f", "name": "Food", "plan": 400, "cats": ["groceries"]}, {"id": "t", "name": "Transport", "plan": 100, "cats": ["transport"]}]}}},
        "dom": {"accounts": [], "deposits": [], "loans": [], "rules": {}, "imports": [],
                "family": {"v": 3, "region": "IN", "people": [], "allocs": [], "audit": [],
                           "budgets": {f"IN|{PM}": {"total": 10000, "cur": "INR", "cats": [{"id": "a", "name": "Home", "alloc": 6000}, {"id": "b", "name": "School", "alloc": 4000}], "rentMode": "extra", "carry": "off"}},
                           "entries": [{"id": "k1", "kind": "expense", "amt": 2000, "cat": "a", "method": "cash", "date": d(5), "ctry": "IN", "status": "ok"},
                                       {"id": "k0", "kind": "expense", "amt": 7000, "cat": "a", "method": "cash", "date": d(12, PM), "ctry": "IN", "status": "ok"}]}},
        "dtx": []}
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
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3500)
        await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');document.documentElement.classList.remove('hideamt');window.__core.renderAll()")
        SIZE = """(v => { const s = document.getElementById(v); const H = q => [...new Set([...s.querySelectorAll(q)].map(e => Math.round(e.getBoundingClientRect().height)))];
          const cut = [...s.querySelectorAll('.bu-hero *, .bu-tile *, .bu-row *')].filter(e => getComputedStyle(e).textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim());
          return [H('.bu-hero'), H('.bu-tile'), H('.bu-row'), H('.bu-a'), cut]; })"""
        sizes = {}
        for v, js in [('v-d-budget', "window.__core.show('d-budget')"), ('v-family', "window.__core.show('family')"), ('v-budgets', "window.__core.show('budgets')")]:
            await E(js); await pg.wait_for_timeout(400); sizes[v] = await E(SIZE + f"('{v}')")
        same = all(x[0] == [196] and x[1] == [150] and x[2] in ([72],) and len(x[3]) == 1 and not x[4] for x in sizes.values()) and len({x[3][0] for x in sizes.values()}) == 1
        check(f'every budget page: the same card, small cards, rows and buttons, nothing cut off {sizes}', same, sizes)
        check('⋯ menu shows on a budget page', await E("(window.__core.show('family'), (b => !!b && !b.hidden)(document.getElementById('navMore')))"))
        await E("window.__core.show('hub')"); await pg.wait_for_timeout(300)
        check('and not on Home', await E("(b => !b || b.hidden)(document.getElementById('navMore'))"))
        # month end: Personal
        await E("window.__core.show('d-budget')"); await pg.wait_for_timeout(300)
        before = await E("window.__core.budgetOf('AE', 0).money")
        ask = await E("!!document.querySelector('#v-d-budget [data-bme=carry]')")
        await E("document.querySelector('#v-d-budget [data-bme=carry]').click()"); await pg.wait_for_timeout(300)
        after = await E("[window.__core.budgetOf('AE', 0).money, window.__core.budgetOf('AE', 0).carryIn, !document.querySelector('#v-d-budget [data-bme]')]")
        check(f'Personal month end: asked once; Carry forward adds last month\'s 4,800 left {before} → {after}', ask and after[1] == 4800 and after[0] == before + 4800 and after[2], after)
        await E(f"window.__core.settings.budgets.AE.monthEnd['{PM}-01'] = 'spent'; window.__core.renderAll()")
        check('Mark as spent: nothing carried', await E("window.__core.budgetOf('AE', 0).carryIn") == 0)
        # month end: Family
        await E("window.__core.show('family')"); await pg.wait_for_timeout(300)
        f0 = await E("window.__core.famMonthNow().avail"); await E("document.querySelector('#v-family [data-fmme=carry]').click()"); await pg.wait_for_timeout(300)
        f1 = await E("(S => [S.avail, S.carryIn])(window.__core.famMonthNow())")
        check(f'Family month end: Carry forward adds last month\'s 3,000 left {f0} → {f1}', f1 == [f0 + 3000, 3000], f1)
        # the savings plan: 9,000 − (300 + 50 + rent 2,500) − family 2,000 at 20 = 6,050; money sent home is not spending
        await E(f"window.__core.dom.family.monthEnd['IN|{PM}'] = 'spent'; window.__core.renderAll()")
        sv = await E(f"(v => [v.salary, v.spent, v.saved, v.goal])(window.__core.savingsOf('{M}'))")
        check(f'savings: salary − your spending − family used; sending home is not spending {sv}', sv == [9000, 2950, 6050, 3000], sv)
        await E("window.__core.show('budgets')"); await pg.wait_for_timeout(300)
        check('Both shows the savings against the goal', 'AED 6,050' in await pg.inner_text('#v-budgets .bu-hero') and '202% of goal' in await pg.inner_text('#v-budgets .bu-hero'))
        # drag ⠿: Personal and Family
        async def drag(view, i, rows):
            g = await pg.query_selector(f'#{view} .bu-part:nth-child({i + 1}) [data-budgrip]'); await g.evaluate("e => e.scrollIntoView({ block: 'center' })"); await pg.wait_for_timeout(200); bx = await g.bounding_box()
            await pg.mouse.move(bx['x'] + 5, bx['y'] + 5); await pg.mouse.down(); await pg.mouse.move(bx['x'] + 5, bx['y'] + 5 + 72 * rows, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(300)
        await E("window.__core.show('d-budget')"); await pg.wait_for_timeout(300); await drag('v-d-budget', 0, 2)
        check('Personal: drag Rent two places down', await E("window.__core.settings.budgets.AE.groups.map(g => g.name).join()") == 'Send home,Food,Rent,Transport')
        await E("window.__core.show('family')"); await pg.wait_for_timeout(300); await drag('v-family', 1, -1)
        fo = await E("window.__core.famMonthNow().cats.filter(c => !c.pool).map(c => c.name).join()"); check(f'Family: drag School to the top {fo}', fo == 'School,Home', fo)
        # a part's icon and colour
        await E("document.querySelector('#v-family [data-fmpart=\"b\"]').click()"); await pg.wait_for_timeout(300); await E("document.getElementById('navMore').click()"); await pg.wait_for_timeout(250); await E("document.querySelector('#pkSheet [data-bumenu=\"0\"]').click()"); await pg.wait_for_timeout(250); await pg.wait_for_selector('#pkSheet[open]')
        await pg.select_option('#pk_icon', 'pen'); await pg.select_option('#pk_color', 'green'); await E("document.querySelector('#pkSheet [data-pkstep=\"500\"]').click()")
        await pg.click('#pkSheet button[value=ok]'); await pg.wait_for_timeout(300)
        c = await E("(c => [c.icon, c.color, c.alloc])(window.__core.famMonthNow().cats.find(c => c.id === 'b'))")
        check(f'part sheet: icon, colour and + 500 on the amount {c}', c == ['pen', 'green', 4500], c)
        # Insights: month and year
        await E("document.querySelector('#v-family [data-budins]').click()"); await pg.wait_for_timeout(300)
        m1 = await pg.inner_text('#v-bud-insights'); await E("document.querySelector('[data-insp=year]').click()"); await pg.wait_for_timeout(300); y1 = await pg.inner_text('#v-bud-insights')
        check('Insights: This month, then This year by month', 'Last six months' in m1 and 'This year by month' in y1 and 'Total used' in y1)
        check('no page errors or failed checks', not errs, errs)
        await b.close()
    print('\n' + ('ALL PASSED' if not fails else f'{fails} FAILED')); raise SystemExit(1 if fails else 0)
asyncio.run(main())
