"""Build 220, made-up data: fixed bills inside a part, cash still to give, given ahead, and rent found in the bank.
January: Household plans 10,000 with rent part of the budget. Broadband 707 is paid from the bank and found by itself,
rent 4,000 came in cash, so 5,293 is still to give. Rent into the bank waits for your choice."""
import json, asyncio, pathlib, sys
from playwright.async_api import async_playwright
from today import pin
src = pathlib.Path(__file__).with_name('consistency.py').read_text(); ns = {}; exec(src[:src.index('async def main')], ns); DATA = ns['DATA']
DATA['dtx'] = [{"id": "d1", "acct": "i1", "date": "2027-01-05", "desc": "UPI/ACT FIBERNET/BILL", "label": "Act Fibernet", "amount": -707, "cat": "bills"},
               {"id": "d2", "acct": "i1", "date": "2027-01-08", "desc": "NEFT/TENANT KUMAR", "label": "Tenant Kumar", "amount": 3500, "cat": "other"}]
DATA['dom']['family'] = {"v": 3, "region": "IN", "people": [{"id": "m1", "name": "Aunt"}], "allocs": [], "audit": [],
  "entries": [{"id": "r1", "kind": "rent", "ctry": "IN", "amt": 4000, "cat": "g", "member": "m1", "method": "cash", "date": "2027-01-03", "status": "ok"}],
  "bills": [{"id": "b1", "ctry": "IN", "part": "g", "name": "Broadband", "amt": 707, "every": 1, "from": "2027-01", "pay": "bank", "find": "fibernet"},
            {"id": "b2", "ctry": "IN", "part": "g", "name": "Water tax", "amt": 600, "every": 3, "from": "2026-10", "pay": "cash"}],
  "budgets": {"IN|2027-01": {"total": 10000, "cur": "INR", "cats": [{"id": "g", "name": "Household", "alloc": 10000}], "rentMode": "included", "carry": "off", "rentFind": "tenant"}}}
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
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        E = pg.evaluate; W = pg.wait_for_timeout
        await pg.goto('http://localhost:8765/index.html'); await W(3000)
        await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait')")
        await E("window.__core.show('family')"); await W(400)
        txt = ''
        for _ in range(14):  # step to January 2027 from whatever month is open
            txt = await E("document.querySelector('#v-family').innerText")
            if 'January 2027' in txt: break
            await E("document.querySelector('#v-family [data-fm=' + (/2027/.test(document.querySelector('#v-family').innerText) ? 'prev' : 'next') + ']').click()"); await W(250)
        ok('January 2027 open', 'January 2027' in txt)
        al = await E("window.__core.dom.family.allocs")
        ok('broadband found in the bank by itself, as the bill', len(al) == 1 and al[0].get('bill') == 'b1' and al[0]['amt'] == 707 and al[0]['kind'] == 'bill', al)
        ok('rent in the bank waits for a choice', 'came into your bank' in txt, txt[:300])
        row = await E("document.querySelector('#v-family [data-fmpart=g]').innerText.replace(/\\s+/g,' ')")
        ok('the part says 5,293 to give (10,000 − 707 − 4,000)', '5,293 to give' in row, row)
        await E("document.querySelector('#v-family [data-fmpart=g]').click()"); await W(500)
        pt = await E("document.querySelector('#v-fam-part').innerText.replace(/\\s+/g,' ')")
        ok('part page lists the bills', 'Broadband' in pt and 'Water tax' in pt and 'Paid' in pt, pt[:400])
        ok('ATM round amount', 'Taking out 5,500' in pt and 'extra 207' in pt, pt)
        # water tax (quarterly from Oct) is due in January: mark it paid from the cash given
        await E("document.querySelector('#v-fam-part [data-fmbill=b2]').click()"); await W(500)
        note = await E("document.getElementById('pk_note').value"); a = await E("document.getElementById('pk_amt').value")
        ok('Mark paid fills the bill', note == 'Water tax' and a.replace(',', '') == '600', note, a)
        await E("document.querySelector('#pkSheet .pk-ok').click()"); await W(500)
        e = await E("window.__core.dom.family.entries.find(x => x.bill === 'b2')")
        ok('the expense remembers its bill', bool(e) and e['amt'] == 600, e)
        pt = await E("document.querySelector('#v-fam-part').innerText.replace(/\\s+/g,' ')")
        ok('water tax now paid', pt.count('Paid') >= 2, pt[:300])
        # rent into the bank: decide
        await E("window.__core.show('family')"); await W(400)
        await E("document.querySelector('#v-family [data-fmrentask]').click()"); await W(500)
        await E("document.querySelector('#pkSheet .pk-ok').click()"); await W(500)
        r = await E("window.__core.dom.family.entries.find(x => x.row === 'd2')")
        ok('bank rent decided', r and 'ask' not in r and r['cat'] == 'g', r)
        # February: overgiving in January comes off February
        # given ahead: 5,500 handed in January against 5,293 still to give → 207 comes off February
        f = await E("""import('./family.js').then(M => { const fam = { budgets: { 'IN|2027-01': { total: 10000, cur: 'INR', cats: [{ id: 'g', name: 'H', alloc: 10000, track: false }], rentMode: 'included' } },
          entries: [{ id: 'r', kind: 'rent', amt: 4000, cat: 'g', method: 'cash', date: '2027-01-03', ctry: 'IN' }],
          allocs: [{ id: 'x1', row: 'z1', amt: 707, cur: 'INR', bud: 'IN', part: 'g', kind: 'bill', bill: 'b', date: '2027-01-05' }, { id: 'x2', row: 'z2', amt: 5500, cur: 'INR', bud: 'IN', part: 'g', kind: 'give', date: '2027-01-06' }],
          bills: [{ id: 'b', part: 'g', name: 'Broadband', amt: 707, every: 1, from: '2027-01', pay: 'bank' }], people: [] };
          const j = M.famMonth(fam, '2027-01', 'IN').cats[0], f = M.famMonth(fam, '2027-02', 'IN').cats[0]; return [j.left, f.ahead, f.reserve, f.toGive]; })""")
        ok('207 given ahead comes off February (10,000 − 207 − 707 bill kept for the bank)', f == [-207, 207, 707, 9086], f)
        # a member's rent: comes in held by them, waiting for you; your choice of part isn't undone by the next sync
        m = await E("""import('./famshare.js').then(M => { const fam = { people: [{ id: 'p1', name: 'Aunt', uid: 'u1' }], entries: [] };
          const d = { id: 'me1', kind: 'rent', amt: 4000, cat: '', note: '', method: 'cash', date: '2027-01-04', by: 'u1', at: 1 };
          M.mergeEntries(fam, [d], 'IN'); const e = fam.entries[0], first = { ...e }; e.cat = 'g'; delete e.ask; M.mergeEntries(fam, [d], 'IN');
          return [first.kind, first.member, first.ask, first.method, fam.entries[0].cat, fam.entries[0].ask || 0]; })""")
        ok('member rent arrives held by them and waits; your part stays', m == ['rent', 'p1', 1, 'cash', 'g', 0], m)
        ok('no errors', not errs, errs[:2])
        await b.close()
    print('ALL OK' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
asyncio.run(main())
