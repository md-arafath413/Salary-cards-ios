"""Build 211, made-up data: rent received in cash, given to a part.
- A part's page has "+ Rent": this month's rent still in the family pool is added to the part as money given.
- With rent part of the budget, ATM 6,000 + rent 4,000 cover a 10,000 part: all given.
- With rent as extra money, the part's page says the rent raises what it can use.
- The Rent tile opens the rent already received (to change where it goes); back to the pool restores the figures.
Uses the made-up ledger of tests/consistency.py. Run: python3 tests/b211.py"""
import json, asyncio, pathlib
from playwright.async_api import async_playwright
from today import pin
src = pathlib.Path(__file__).with_name('consistency.py').read_text()
ns = {}; exec(src[:src.index('async def main')], ns); DATA = ns['DATA']
M = '2026-12'
DATA['dom']['family'] = {"v": 3, "region": "IN", "people": [], "allocs": [], "audit": [],
  "entries": [{"id": "r1", "kind": "rent", "amt": 4000, "cat": "", "member": "", "method": "cash", "date": f"{M}-05", "ctry": "IN", "status": "ok", "at": 1}],
  "budgets": {f"IN|{M}": {"total": 10000, "cur": "INR", "cats": [{"id": "g", "name": "Household", "alloc": 10000, "track": False}], "rentMode": "included", "carry": "off"}}}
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
        E = pg.evaluate; W = pg.wait_for_timeout; OK = "document.querySelector('#pkSheet button[value=ok]').click()"
        await pg.goto('http://localhost:8765/index.html'); await W(3500)
        await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');window.__core.renderAll()")
        await E("window.__core.show('family')"); await W(500)
        rid = await E("(window.__core.actItems().find(x => /ATM/.test(x.t + ' ' + (x.desc || '')) && x.a < 0) || {}).id")
        await E("document.querySelector('#v-family [data-fm=link]').click()"); await W(400)
        await E(f"document.getElementById('pk_row').value = {json.dumps(rid)}; {OK}"); await W(500)
        await E(f"(() => {{ document.getElementById('pk_to1').value = 'p:g'; document.getElementById('pk_amt1').value = '6000'; document.getElementById('pk_track').value = 'off'; {OK}; }})()"); await W(700)
        tile = await E("[...document.querySelectorAll('#v-family [data-fm=rentopen]')].map(x => x.innerText.replace(/\\s+/g, ' ')).join()")
        check(f'the Rent tile says the rent is in the pool: {tile!r}', 'In the family pool' in tile)
        # the part's page: + Rent
        await E("document.querySelector('#v-family [data-fmpart=g]').click()"); await W(500)
        await E("document.querySelector('#v-fam-part [data-fm=rentto]').click()"); await W(400)
        q = await E("document.getElementById('pkSheet').innerText")
        check(f'+ Rent asks to add the pool rent to this part: {q[:80]!r}', 'Add rent to Household' in q and '4,000' in q)
        await E(OK); await W(600)
        page = await E("document.getElementById('v-fam-part').innerText")
        check('the rent is listed under Money given', 'Rent' in page and '4,000' in page, page[:400])
        await E("window.__core.show('family')"); await W(300)
        row = await E("[...document.querySelectorAll('#v-family [data-fmpart]')].map(r => r.innerText.replace(/\\s+/g, ' '))[0]")
        check(f'ATM 6,000 + rent 4,000 cover the 10,000 part: {row!r}', 'Given · Done' in row, row)
        tile = await E("[...document.querySelectorAll('#v-family [data-fm=rentopen]')].map(x => x.innerText.replace(/\\s+/g, ' ')).join()")
        check(f'the tile now says where the rent went: {tile!r}', 'Added to Household' in tile)
        # rent as extra money: the part's page explains the higher amount
        await E("window.__core.dom.family.budgets['IN|2026-12'].rentMode = 'extra'; window.__core.renderAll()")
        await E("document.querySelector('#v-family [data-fmpart=g]').click()"); await W(500)
        page = await E("document.getElementById('v-fam-part').innerText")
        check('rent as extra money: the page says so', 'Rent is extra money this month' in page and '14,000' in page, page[:500])
        await E("window.__core.dom.family.budgets['IN|2026-12'].rentMode = 'included'; window.__core.show('family')"); await W(400)
        # the tile opens the rent received; back to the pool restores the figures
        await E("document.querySelector('#v-family [data-fm=rentopen]').click()"); await W(400)
        f = await E("[document.querySelector('#pkSheet h2,#pkSheet .pk-t') && document.getElementById('pkSheet').innerText.slice(0, 40), (document.getElementById('pk_cat') || {}).value, (document.getElementById('pk_amt') || {}).value]")
        check(f'the Rent tile opens the rent received, going to Household: {f}', f[1] == 'g' and f[2] in ('4000', '4000.00'), f)
        await E(f"document.getElementById('pk_cat').value = ''; {OK}"); await W(600)
        row = await E("[...document.querySelectorAll('#v-family [data-fmpart]')].map(r => r.innerText.replace(/\\s+/g, ' '))[0]")
        n = await E("window.__core.dom.family.entries.filter(e => e.kind === 'rent' && !e.deleted).length")
        check(f'back to the pool: the part is short again, still one rent: {row!r} {n}', 'Given · Done' not in row and n == 1, row)
        # no rent yet: + Rent opens Rent received with this part chosen
        await E("window.__core.dom.family.entries.forEach(e => e.deleted = 1); window.__core.renderAll()")
        await E("document.querySelector('#v-family [data-fmpart=g]').click()"); await W(500)
        await E("document.querySelector('#v-fam-part [data-fm=rentto]').click()"); await W(400)
        v = await E("(document.getElementById('pk_cat') || {}).value")
        check(f'no rent yet: + Rent opens Rent received going to this part: {v}', v == 'g')
        await E("document.getElementById('pkSheet').close()")
        check(f'no page errors {errs[:3]}', not errs)
        await b.close()
    print('\n' + ('ALL PASSED' if not fails else f'{fails} FAILED')); raise SystemExit(1 if fails else 0)
asyncio.run(main())
