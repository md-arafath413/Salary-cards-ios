"""Build 221, made-up data: a bill already linked by hand shows once (under its fixed bill, not also under Paid directly);
Not this payment takes a wrong match off for good; Link payment ties a payment you pick to the bill."""
import json, asyncio, pathlib, sys
from playwright.async_api import async_playwright
from today import pin
src = pathlib.Path(__file__).with_name('consistency.py').read_text(); ns = {}; exec(src[:src.index('\nasync def main')], ns); DATA = ns['DATA']
DATA['dtx'] = [{"id": "d1", "acct": "i1", "date": "2027-01-06", "desc": "UPI/NET BROADBAND", "label": "Broadband Bill", "amount": -707, "cat": "bills"}]
DATA['dom']['family'] = {"v": 3, "region": "IN", "people": [], "audit": [], "entries": [],
  "allocs": [{"id": "a1", "row": "d1", "amt": 707, "cur": "INR", "bud": "IN", "part": "g", "kind": "bill", "date": "2027-01-06", "month": "2027-01"}],
  "bills": [{"id": "b1", "ctry": "IN", "part": "g", "name": "Broadband", "amt": 707, "every": 1, "from": "2027-01", "pay": "bank", "find": "broadband"}],
  "budgets": {"IN|2027-01": {"total": 10000, "cur": "INR", "cats": [{"id": "g", "name": "Household", "alloc": 10000}], "rentMode": "included", "carry": "off"}}}
async def main():
    fails = 0
    def ok(m, c, *x):
        nonlocal fails; print(('OK  ' if c else 'FAIL') + ' ' + m, *x); fails += 0 if c else 1
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
        await pin(ctx)  # the tests' fixed "today" (tests/today.py)
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('sc.hide','0');localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}}")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type == 'error' and 'Failed to load' not in m.text and errs.append(m.text))
        E = pg.evaluate; W = pg.wait_for_timeout
        await pg.goto('http://localhost:8765/index.html'); await W(3000)
        await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait')")
        await E("window.__core.show('family')"); await W(300)
        for _ in range(14):
            if 'January 2027' in await E("document.querySelector('#v-family').innerText"): break
            await E("document.querySelector('#v-family [data-fm=' + (/2027/.test(document.querySelector('#v-family').innerText) ? 'prev' : 'next') + ']').click()"); await W(250)
        await E("document.querySelector('#v-family [data-fmpart=g]').click()"); await W(500)
        pt = await E("document.querySelector('#v-fam-part').innerText.replace(/\\s+/g,' ')")
        ok('the hand-made link shows as the bill, paid', 'Broadband' in pt and 'Paid' in pt, pt[:300])
        ok('…and not a second time under Paid directly', 'Paid directly' not in pt, pt)
        n = len(await E("window.__core.dom.family.allocs.filter(a => !a.removed)"))
        ok('auto-find adds no second link', n == 1, n)
        # wrong match: take it off
        await E("document.querySelector('#v-fam-part [data-fmbill=b1]').click()"); await W(500)
        await E("document.getElementById('fmBillOff').click()"); await W(500)
        pt = await E("document.querySelector('#v-fam-part').innerText.replace(/\\s+/g,' ')")
        al = await E("window.__core.dom.family.allocs")
        ok('Not this payment: the bill is due again', 'bank · due' in pt, pt[:300])
        ok('…the link is kept as removed, marked with the bill', al[0].get('removed') and al[0].get('bill') == 'b1' and len(al) == 1, al)
        await E("window.__core.show('family')"); await W(400); await E("document.querySelector('#v-family [data-fmpart=g]').click()"); await W(400)
        al = await E("window.__core.dom.family.allocs.filter(a => !a.removed)")
        ok('…and it is not found again by itself', len(al) == 0, al)
        # link it by hand from the bill
        await E("document.querySelector('#v-fam-part [data-fmbill=b1]').click()"); await W(500)
        await E("document.getElementById('fmBillLink').click()"); await W(600)
        await E("document.querySelector('#pkSheet .pk-ok').click()"); await W(500)
        al = await E("window.__core.dom.family.allocs.filter(a => !a.removed)")
        ok('Link payment ties it to the bill', len(al) == 1 and al[0].get('bill') == 'b1' and al[0]['kind'] == 'bill' and al[0]['amt'] == 707, al)
        pt = await E("document.querySelector('#v-fam-part').innerText.replace(/\\s+/g,' ')")
        ok('…shown paid, once', 'Paid' in pt and 'Paid directly' not in pt, pt[:300])
        # press and hold a part on the Budget page: its edit form, not its page
        await E("window.__core.show('family')"); await W(400)
        el = pg.locator('#v-family [data-fmpart=g]'); bb = await el.bounding_box()
        await pg.mouse.move(bb['x'] + 40, bb['y'] + 20); await pg.mouse.down(); await W(800); await pg.mouse.up(); await W(400)
        t = await E("document.getElementById('pkSheet').open ? document.querySelector('#pkSheet').innerText.slice(0, 80) : ''")
        on = await E("document.getElementById('v-fam-part').offsetParent !== null")
        ok('press and hold opens the edit form of the part', 'Household' in t, t)
        ok('…and does not open the part page', not on, on)
        ok('no errors', not errs, errs[:2])
        await b.close()
    print('ALL OK' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
asyncio.run(main())
