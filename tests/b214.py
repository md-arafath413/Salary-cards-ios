"""Build 214, made-up data: the one form (forms redesign, phase 1).
- Rows in groups: a short choice is one-tap pills (chips when the names are longer), a date has Today / Yesterday.
- The amount is the big number at the top; a line says what Save will do and follows the form as it changes.
- × closes without saving; Remove sits at the end of a detail sheet, after its lines and the main button.
- What Save returns is the same as before (rent going to a part, received in cash, on the day picked).
Run with the repo on localhost:8765:  python3 tests/b214.py"""
import json, asyncio, pathlib, datetime
from zoneinfo import ZoneInfo
from playwright.async_api import async_playwright
from _pk import put
src = pathlib.Path(__file__).with_name('consistency.py').read_text(); ns = {}; exec(src[:src.index('async def main')], ns); DATA = ns['DATA']
from today import pin, TODAY
# the tests' fixed today: 'yesterday' stays in the same month (on the 1st it wouldn't)
T = TODAY; M = T.strftime('%Y-%m'); Y = (T - datetime.timedelta(days=1)).strftime('%Y-%m-%d')
DATA['dom']['family'] = {"v": 3, "region": "IN", "people": [], "allocs": [], "audit": [], "entries": [],
  "budgets": {f"IN|{M}": {"total": 6000, "cur": "INR", "cats": [{"id": "g", "name": "Household", "alloc": 4000}, {"id": "e", "name": "Elder", "alloc": 2000}], "rentMode": "included", "carry": "off"}}}
async def main():
    fails = 0
    def check(n, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', n, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', timezone_id='Asia/Dubai')
        await pin(ctx)
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('sc.hide','0');localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}}")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        E = pg.evaluate; W = pg.wait_for_timeout
        await pg.goto('http://localhost:8765/index.html'); await W(3500)
        await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');window.__core.show('family')"); await W(400)
        await E("document.querySelector('#v-family [data-fm=rent]').click()"); await W(400)
        K = await E("""[!!document.querySelector('#pkSheet .pk-hero #pk_amt'), document.querySelectorAll('#pkSheet .pk-p [data-pkf=method]').length,
          document.querySelectorAll('#pkSheet :is(.pk-c,.pk-p) [data-pkf=cat]').length, document.querySelectorAll('#pkSheet [data-pkday]').length, !!document.querySelector('#pkSheet .pk-x[value=cancel]')]""")
        check(f'rows: big amount, Cash/Bank pills, one-tap parts, Today/Yesterday, × to close {K}', K == [True, 2, 3, 2, True])
        await pg.fill('#pk_amt', '4000'); await put(pg, 'cat', 'Household'); await W(100)
        say = await E("document.querySelector('#pkSheet .pk-say').textContent")
        check(f'it says what Save will do, as the form changes: {say!r}', 'INR 4,000' in say and 'Household' in say)
        await put(pg, 'method', 'Bank'); await W(100)
        check('…and follows a change', 'into the bank' in await E("document.querySelector('#pkSheet .pk-say').textContent"))
        await put(pg, 'method', 'Cash')
        await E("document.querySelector('#pkSheet [data-pkday]:nth-child(2)').click()")
        check('Yesterday sets the date', await E("document.getElementById('pk_date').value") == Y)
        await E("document.querySelector('#pkSheet button[value=ok]').click()"); await W(500)
        e = await E("window.__core.dom.family.entries[0]")
        check(f'saved as before: {e}', e['kind'] == 'rent' and e['amt'] == 4000 and e['cat'] == 'g' and e['method'] == 'cash' and e['date'] == Y)
        # × closes without saving
        await E("document.querySelector('#v-family [data-fm=add]').click()"); await W(300)
        await pg.fill('#pk_amt', '99'); await E("document.querySelector('#pkSheet .pk-x').click()"); await W(300)
        check('× closes without saving', await E("window.__core.dom.family.entries.length") == 1 and not await E("document.getElementById('pkSheet').open"))
        # a detail sheet: lines, then Change, then Remove at the end
        await E("window.__core.renderAll(); document.querySelector('#v-family [data-fment]').click()"); await W(400)
        order = await E("[...document.querySelectorAll('#pkSheet .pk-g, #pkSheet .pk-ok, #pkSheet #fmDel')].map(x => x.id || x.className.split(' ')[0])")
        txt = await E("document.getElementById('pkSheet').innerText")
        check(f'details first, then Change, then Remove: {order}', order == ['pk-g', 'pk-ok', 'fmDel'] and 'Goes to' in txt and 'Household' in txt and 'Received as' in txt)
        await E("document.getElementById('pkSheet').close()")
        check(f'no page errors {errs[:3]}', not errs)
        await b.close()
    print('\n' + ('ALL PASSED' if not fails else f'{fails} FAILED')); raise SystemExit(1 if fails else 0)
asyncio.run(main())
