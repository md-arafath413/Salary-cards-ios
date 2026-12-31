"""Build 205, made-up data: a family part's money given, and (when it tracks its spending) what was spent from it.
Cash from an ATM linked to a part with "Track what it's spent on" shows Given · Done once it covers the part, then
"Spent X · Y in hand"; its own page lists the money given and each expense with what was left. A transfer linked with
"Just mark it given" is Done with nothing more asked. The figures of the month do not change.
Uses the made-up ledger of tests/consistency.py. Run: python3 tests/b205.py"""
import json, asyncio, datetime, pathlib
from playwright.async_api import async_playwright
from today import pin
src = pathlib.Path(__file__).with_name('consistency.py').read_text()
ns = {}; exec(src[:src.index('async def main')], ns); DATA = ns['DATA']
M = '2026-12'
DATA['dom']['family'] = {"v": 3, "region": "IN", "people": [], "allocs": [], "audit": [], "entries": [],
                         "budgets": {f"IN|{M}": {"total": 16000, "cur": "INR", "cats": [{"id": "g", "name": "Household", "alloc": 6000}, {"id": "e", "name": "Elder", "alloc": 10000}], "rentMode": "extra", "carry": "off"}}}
async def main():
    fails = 0
    def check(n, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', n, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', timezone_id='Asia/Dubai')
        await pin(ctx)  # the tests' fixed "today" (tests/today.py)
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('sc.hide','0');localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}}")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        E = pg.evaluate; W = pg.wait_for_timeout
        await pg.goto('http://localhost:8765/index.html'); await W(3500)
        await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');window.__core.renderAll()")
        await E("window.__core.show('family')"); await W(500)
        idOf = lambda desc: E(f"(window.__core.actItems().find(x => /{desc}/.test(x.t + ' ' + (x.desc || '')) && x.a < 0) || {{}}).id")
        async def link(desc, part, amt, track):
            await E(f"window.__core.show('family')"); await W(300)
            await E("document.querySelector('#v-family [data-fm=link]').click()"); await W(400)
            rid = await idOf(desc)
            await E(f"document.getElementById('pk_row').value = {json.dumps(rid)}; document.querySelector('#pkSheet button[value=ok]').click()"); await W(500)
            await E(f"(() => {{ const s = document.getElementById('pk_to1'); s.value = 'p:{part}'; document.getElementById('pk_amt1').value = '{amt}'; document.getElementById('pk_track').value = '{track}'; document.querySelector('#pkSheet button[value=ok]').click(); }})()"); await W(700)
        await link('ATM', 'g', 6000, 'on')
        await link('DAD', 'e', 10000, 'off')
        before = await E("(document.querySelector('#v-family .bu-big')||{}).textContent")
        rows = await E("[...document.querySelectorAll('#v-family [data-fmpart]')].map(r => r.innerText.replace(/\\s+/g, ' '))")
        check(f'cash given, tracked: Given · Done and in hand {rows[0]!r}', 'Given · Done' in rows[0] and 'Spent 0 · 6,000 in hand' in rows[0], rows)
        check(f'transfer, just given: Done and not tracked {rows[1]!r}', 'Given · Done' in rows[1] and 'Completed' in rows[1], rows)
        # spending from the cash given, typed from the part's own page
        await E("document.querySelector('#v-family [data-fmpart=g]').click()"); await W(500)
        check('a part opens its own page, named after it', await E("window.__core.curView") == 'fam-part' and await E("document.getElementById('title').textContent") == 'Household')
        for amt, note in [(1500, 'Milk'), (500, 'Vegetables')]:
            await E("document.querySelector('#v-fam-part [data-fm=add]').click()"); await W(400)
            part, meth = await E("[document.getElementById('pk_cat').value, document.getElementById('pk_method').value]")
            check(f'Add expense starts with this part, paid in cash: {part} {meth}', part == 'g' and meth == 'cash')
            await E(f"document.getElementById('pk_amt').value = '{amt}'; document.getElementById('pk_note').value = '{note}'; document.getElementById('pk_date').value = '{M}-1{amt % 7}'; document.querySelector('#pkSheet button[value=ok]').click()"); await W(600)
        page = await E("document.getElementById('v-fam-part').innerText")
        check('the page: in hand, the money given, and each expense with what was left', 'In hand' in page and 'ATM' in page and '4,500 left' in page and '4,000 left' in page and 'Track spending' in page, page[:500])
        await E("window.__core.show('family')"); await W(400)
        rows = await E("[...document.querySelectorAll('#v-family [data-fmpart]')].map(r => r.innerText.replace(/\\s+/g, ' '))")
        check(f'the row: spent and in hand {rows[0]!r}', 'Spent 2,000 · 4,000 in hand' in rows[0] and 'Given · Done' in rows[0], rows)
        after = await E("(document.querySelector('#v-family .bu-big')||{}).textContent")
        check(f'the month left is what was given, spending from it adds nothing: {after}', after.startswith('INR 0') and after == before, (before, after))
        # turning tracking off on a page is saved on the part
        await E("document.querySelector('#v-family [data-fmpart=g]').click()"); await W(400)
        await E("(s => { s.checked = false; s.dispatchEvent(new Event('change', { bubbles: true })); })(document.querySelector('[data-fptrack]'))"); await W(500)
        tr = await E("window.__core.dom.family.budgets['IN|2026-12'].cats.find(c => c.id === 'g').track")
        check(f'Track spending off is saved on the part: {tr}', tr is False)
        # going over what was given
        await E("(s => { s.checked = true; s.dispatchEvent(new Event('change', { bubbles: true })); })(document.querySelector('[data-fptrack]'))"); await W(500)
        await E("document.querySelector('#v-fam-part [data-fm=add]').click()"); await W(400)
        await E(f"document.getElementById('pk_amt').value = '5000'; document.getElementById('pk_date').value = '{M}-20'; document.querySelector('#pkSheet button[value=ok]').click()"); await W(600)
        await E("window.__core.show('family')"); await W(400)
        rows = await E("[...document.querySelectorAll('#v-family [data-fmpart]')].map(r => r.innerText.replace(/\\s+/g, ' '))")
        check(f'spent past what was given: said plainly {rows[0]!r}', 'Spent 7,000 of 6,000 given' in rows[0] and 'Over by' in rows[0], rows)
        check('no page errors', not errs, errs)
        await b.close()
    print(f'{fails} failed'); raise SystemExit(1 if fails else 0)
asyncio.run(main())
