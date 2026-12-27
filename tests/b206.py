"""Build 206, made-up data: paste a list of expenses into a family part.
A pasted list (Excel, Notes or WhatsApp) becomes checked rows; a row already in Pocket starts unticked; the added rows are
cash spent from the money given, named "Category – detail". Run: python3 tests/b206.py
Build 205 setup reused:, made-up data: a family part's money given, and (when it tracks its spending) what was spent from it.
Cash from an ATM linked to a part with "Track what it's spent on" shows Given · Done once it covers the part, then
"Spent X · Y in hand"; its own page lists the money given and each expense with what was left. A transfer linked with
"Just mark it given" is Done with nothing more asked. The figures of the month do not change.
Uses the made-up ledger of tests/consistency.py. Run: python3 tests/b205.py"""
import json, asyncio, datetime, pathlib
from playwright.async_api import async_playwright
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
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('sc.hide','0');localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}}")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: 'Assertion failed' in m.text and errs.append(m.text))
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
        await E("document.querySelector('#v-family [data-fmpart=g]').click()"); await W(500)
        # one typed before: the pasted copy of it must not count twice
        await E("document.querySelector('#v-fam-part [data-fm=add]').click()"); await W(400)
        await E("document.getElementById('pk_amt').value = '1230'; document.getElementById('pk_note').value = 'Bread'; document.getElementById('pk_date').value = '2026-12-11'; document.querySelector('#pkSheet button[value=ok]').click()"); await W(600)
        LIST = "Date\tExpense Description\tAmount (\u20b9)\n10 Dec\tFood \u2013 Bread\t1,230\n12 Dec\tTuition\t250\n14 Dec\tFood \u2013 Beans\t610\n26 Dec\tFood \u2013 Fruit & Nuts\t475\n\tTotal Expenses\t2,565"
        await E("document.querySelector('#v-fam-part [data-fm=paste]').click()"); await W(400)
        part = await E("document.getElementById('pk_cat').value")
        check(f'Paste starts with this part: {part}', part == 'g')
        await E(f"document.getElementById('pk_paste').value = {json.dumps(LIST)}; document.querySelector('#pkSheet button[value=ok]').click()"); await W(600)
        T = await E("[document.querySelector('#pkSheet h2').textContent, document.querySelector('#pkSheet button[value=ok]').textContent, [...document.querySelectorAll('#pkSheet [data-fpck]')].map(b => b.checked), document.querySelector('#pkSheet .fp-list').innerText]")
        check(f'4 rows read, Total skipped, the Bread already in Pocket unticked: {T[:3]}', T[0] == '4 rows found' and T[2] == [False, True, True, True] and 'Already in Pocket' in T[3] and T[1] == 'Add 3 expenses \u00b7 INR 1,335', T)
        await E("(b => { b.checked = true; b.dispatchEvent(new Event('change', { bubbles: true })); })(document.querySelector('#pkSheet [data-fpck=\"0\"]'))"); await W(150)
        check('ticking a row changes the button', await E("document.querySelector('#pkSheet button[value=ok]').textContent") == 'Add 4 expenses \u00b7 INR 2,565')
        await E("(b => { b.checked = false; b.dispatchEvent(new Event('change', { bubbles: true })); })(document.querySelector('#pkSheet [data-fpck=\"0\"]'))"); await W(150)
        await E("document.documentElement.dataset.theme='dark'"); await pg.screenshot(path='/home/claude/pocket-private/tmp/s206-sheet.png')
        await E("document.querySelector('#pkSheet button[value=ok]').click()"); await W(700)
        ents = await E("window.__core.dom.family.entries.filter(e => !e.deleted && e.src === 'paste').map(e => [e.date, e.note, e.amt, e.method, e.cat])")
        check(f'3 cash expenses of the part, named as typed: {ents}', ents == [['2026-12-12', 'Tuition', 250, 'cash', 'g'], ['2026-12-14', 'Food \u2013 Beans', 610, 'cash', 'g'], ['2026-12-26', 'Food \u2013 Fruit & Nuts', 475, 'cash', 'g']], ents)
        page = await E("document.getElementById('v-fam-part').innerText")
        check('the page: detail as the name, category beside it', 'Fruit & Nuts' in page and 'Food' in page and 'Tuition' in page and 'Other' in page, page[:600])
        await E("window.__core.show('family')"); await W(400)
        row = await E("document.querySelector('#v-family [data-fmpart=g]').innerText.replace(/\\s+/g, ' ')")
        check(f'the part: spent 2,565 of the 6,000 given {row!r}', 'Spent 2,565 \u00b7 3,435 in hand' in row, row)
        check('no page errors', not errs, errs)
        await b.close()
    print(f'{fails} failed'); raise SystemExit(1 if fails else 0)
asyncio.run(main())
