"""Build 197, made-up data: the family budget logic fixes.
A bill linked to a part counts at once; money handed over and logged counts once; rent kept aside is the Family pool, so the
parts add up to the month; a payment made a few days before the month counts in the month it was linked to; a typed bank
expense that matches a recorded payment counts once (Personal leaves it out); one family budget per country, and the
picker only switches between them; old records move to version 3 with the same sums. Run: python3 tests/b197.py"""
import json, asyncio, datetime
from playwright.async_api import async_playwright
from _pk import put
from today import pin, TODAY as _TODAY  # the tests' one fixed today (Dubai date), the same the browser runs on
T = _TODAY.date(); M = T.isoformat()[:7]
P = (T.replace(day=1) - datetime.timedelta(days=1)).isoformat()[:7]
def d(n): return f"{M}-{n:02d}"
DATA = {"tx": [], "settings": {"rules": {}, "imports": [], "cards": [], "region": "IN"},
        "dom": {"accounts": [{"id": "in1", "bank": "Test Bank", "type": "Savings", "last4": "1234", "status": "Open"}], "deposits": [], "loans": [], "rules": {}, "imports": [],
                "family": {"v": 2, "people": [{"id": "m1", "name": "Aunt", "relation": "", "archived": ""}], "allocs": [], "audit": [],
                           "budgets": {M: {"total": 9000, "cur": "INR", "cats": [{"id": "g", "name": "Home", "alloc": 5000}, {"id": "e", "name": "Elder", "alloc": 3000}], "rentMode": "extra", "carry": "off"}},
                           "entries": [{"id": "k1", "kind": "expense", "amt": 500, "cat": "g", "member": "", "note": "Water", "method": "bank", "date": d(4), "status": "ok"},
                                       {"id": "k2", "kind": "rent", "amt": 1000, "cat": "", "member": "", "note": "", "method": "cash", "date": d(3), "status": "ok"}]}},
        "dtx": [{"id": "r1", "acct": "in1", "date": d(6), "desc": "BROADBAND", "label": "Test Broadband", "amount": -707, "balance": 9000, "cat": "bills"},
                {"id": "r2", "acct": "in1", "date": P + "-28", "desc": "TRANSFER TO TEST ELDER", "label": "Test Elder", "amount": -3000, "balance": 9707, "cat": "transfer"},
                {"id": "r3", "acct": "in1", "date": d(4), "desc": "WATER CO", "label": "Water Co", "amount": -500, "balance": 8500, "cat": "bills"}]}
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
        await E("window.__core.show('family')"); await pg.wait_for_timeout(600)
        F = await E("(f => [f.v, Object.keys(f.budgets), f.entries.map(e => e.ctry), f.region])(window.__core.dom.family)")
        check(f'old records move to version 3, the budget kept as India: {F}', F == [3, [f'IN|{M}'], ['IN', 'IN'], 'IN'], F)
        S = lambda: E("(s => [s.left, s.cats.map(c => [c.name, c.toSpend, c.used, c.left])])(window.__core.famMonthNow())")
        s0 = await S()
        check(f'rent kept aside is the Family pool, and the parts add up to the month: {s0}', s0[1][-1][0] == 'Family pool' and s0[1][-1][1] == 2000 and round(sum(c[3] for c in s0[1]), 2) == s0[0], s0)
        check('a typed bank expense matching a payment counts once: Personal leaves that payment out', await E("window.__core.famPending('r3')") == 500 and await E("window.__core.famPending('r1')") == 0)
        async def link(name, part):
            await E("document.querySelector('[data-fm=link]').click()"); await pg.wait_for_selector('#pkSheet[open]')
            await pg.fill('#pkSheet .pk-q', name); await E("[...document.querySelectorAll('#pkSheet [data-pkv]')].find(b => !b.hidden).click()")
            await pg.click('#pkSheet button[value=ok]'); await pg.wait_for_timeout(300); await pg.wait_for_selector('#pkSheet[open]')
            await put(pg, 'to1', part); await pg.click('#pkSheet button[value=ok]'); await pg.wait_for_timeout(400)
        await link('broadband', 'Home')
        g = await E("(c => [c.direct, c.used])(window.__core.famMonthNow().cats.find(c => c.id === 'g'))")
        check(f'a linked bill counts in its part at once (707 + the typed 500): {g}', g == [1207, 1207], g)
        await link('3000', 'Elder')
        a = await E("(a => [a.date, a.kind, a.bud])(window.__core.dom.family.allocs.find(x => x.row === 'r2'))")
        check(f'a payment made before the month counts in the month it was linked to: {a}', a == [f'{M}-01', 'give', 'IN'], a)
        await E("window.__core.dom.family.entries.push({id:'k3',kind:'expense',amt:1200,cat:'e',member:'m1',note:'Medicine',method:'cash',date:'" + d(9) + "',status:'ok',ctry:'IN'});window.__core.renderAll()"); await pg.wait_for_timeout(300)
        e = await E("(c => [c.handed, c.logged, c.used, c.withThem])(window.__core.famMonthNow().cats.find(c => c.id === 'e'))")
        check(f'money handed over and then logged counts once; the rest is still with them: {e}', e == [3000, 1200, 3000, 1800], e)
        # one budget per country: the picker only switches
        await E("(s => { s.value = 'AE'; s.dispatchEvent(new Event('change', { bubbles: true })); })(document.querySelector('[data-fmreg]'))"); await pg.wait_for_timeout(400)
        ae = await E("[!window.__core.famMonthNow(), !!document.querySelector('#v-family [data-fm=setup]')]")
        inb = await E(f"(B => [B.total, B.cur])(window.__core.dom.family.budgets['IN|{M}'])")
        check(f'UAE has no family budget yet; India keeps INR 9,000 as it was: {ae} {inb}', ae == [True, True] and inb == [9000, 'INR'], [ae, inb])
        await E("(s => { s.value = 'IN'; s.dispatchEvent(new Event('change', { bubbles: true })); })(document.querySelector('[data-fmreg]'))"); await pg.wait_for_timeout(400)
        check('back to India shows its budget again', await E("!!window.__core.famMonthNow() && window.__core.famMonthNow().ctry === 'IN'"))
        check('no page errors or failed checks', not errs, errs)
        await b.close()
    print('\n' + ('ALL PASSED' if not fails else f'{fails} FAILED')); raise SystemExit(1 if fails else 0)
asyncio.run(main())
