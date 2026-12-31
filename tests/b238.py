"""Build 238, made-up data: a typed purchase is never folded into a same-amount transfer to a person (UAE and India),
the row whose name agrees wins, ordinary matching still works; Kept aside names the row that stands now; the
Activity search ends when you go to another main page. Run with the repo on localhost:8765."""
import json, asyncio
from playwright.async_api import async_playwright
from today import pin

ACC = 'Test Bank Current Account ••9001'
def bank(i, date, amt, desc, label, cat, bal): return {'id': f'b{i}', 'date': date, 'desc': desc, 'amount': amt, 'balance': bal, 'src': ACC, 'label': label, 'cat': cat, 'key': desc}
def typed(i, date, amt, name, cat): return {'id': f'm{i}', 'kind': 'hand', 'at': 1, 'date': date, 'desc': name, 'label': name, 'amount': amt, 'balance': None, 'src': 'Manual', 'paid': 'acct', 'card': '', 'key': name.upper(), 'cat': cat}
S = {'rules': {}, 'imports': [], 'plans': [], 'cards': []}
DOM = {'accounts': [{'id': 'a1', 'name': 'Test Savings', 'bank': 'Test Bank India', 'kind': 'bank', 'cur': 'INR'}], 'deposits': [], 'loans': [], 'rules': {}, 'imports': []}

async def main():
    fails = 0
    def check(name, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        async def page(data):
            ctx = await b.new_context(service_workers='block', viewport={'width': 390, 'height': 844})
            await pin(ctx)  # the tests' fixed "today" (tests/today.py)
            await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
            await ctx.add_init_script("if(!sessionStorage.s){localStorage.clear();localStorage.setItem('sc.ftx.welcome','1');localStorage.setItem('salaryCards'," + json.dumps(json.dumps(data)) + ");sessionStorage.s=1}")
            pg = await ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
            return ctx, pg, errs
        state = "() => { const C = window.__core; return { tx: C.tx.map(t => t.id).sort(), dtx: C.dtx.map(t => t.id).sort(), folded: (C.settings.folded || []).map(f => [f.row.id, f.into]) }; }"

        # 1. UAE: AED 17 typed at a cafeteria, AED 17 "To Sam T." the same day -> kept
        rows = [bank(1, '2026-11-14', -17.0, 'TRANSFER TO SAM T MOBILE', 'To Sam T.', 'transfer', 983.0), bank(2, '2026-11-15', -5.0, 'POS TEST SHOP', 'Test Shop', 'shopping', 978.0)]
        ctx, pg, errs = await page({'tx': rows + [typed(1, '2026-11-14', -17.0, 'Corner Cafe', 'food')], 'settings': S, 'dom': DOM, 'dtx': []})
        r = await pg.evaluate(state)
        check('a typed cafeteria payment is not folded into a transfer to a person', 'm1' in r['tx'] and not r['folded'], r)
        check('no page errors (1)', not errs, errs); await ctx.close()

        # 2. the cafeteria's own row on the statement (a day later) is picked over the same-day transfer
        rows2 = [bank(1, '2026-11-14', -17.0, 'TRANSFER TO SAM T MOBILE', 'To Sam T.', 'transfer', 983.0), bank(3, '2026-11-15', -17.0, 'POS CORNER CAFE DUBAI', 'Corner Cafe', 'food', 966.0)]
        ctx, pg, errs = await page({'tx': rows2 + [typed(1, '2026-11-14', -17.0, 'Corner Cafe', 'food')], 'settings': S, 'dom': DOM, 'dtx': []})
        r = await pg.evaluate(state)
        check('the entry goes into the cafeteria row, not the transfer', r['folded'] == [['m1', 'b3']], r)
        await ctx.close()

        # 3. an ordinary match still happens (a typed name that differs from the bank's)
        rows3 = [bank(4, '2026-12-28', -20.0, 'POS STARBUCKS MALL', 'Starbucks', 'food', 980.0)]
        ctx, pg, errs = await page({'tx': rows3 + [typed(2, '2026-12-28', -20.0, 'Coffee', 'food')], 'settings': S, 'dom': DOM, 'dtx': []})
        r = await pg.evaluate(state)
        check('a typed purchase still folds into its statement row', r['folded'] == [['m2', 'b4']], r)
        check('rent typed and paid by transfer still match', await pg.evaluate("() => window.__same.canBe({ cat: 'rent' }, { cat: 'transfer' }) && !window.__same.canBe({ cat: 'food' }, { cat: 'transfer' }) && window.__same.canBe({}, { cat: 'transfer' })"))
        await ctx.close()

        # 4. India: the same rule
        drows = [{'id': 'd1', 'acct': 'a1', 'date': '2026-11-03', 'desc': 'UPI/DR/123456789012/TO RAVI K', 'amount': -45.0, 'balance': 955.0, 'seq': 1, 'label': 'To Ravi K', 'cat': 'transfer', 'key': 'X'},
                 {'id': 'dm1', 'acct': 'a1', 'date': '2026-11-03', 'desc': 'Google', 'amount': -45.0, 'balance': None, 'seq': 0, 'label': 'Google', 'key': 'GOOGLE', 'cat': 'subs', 'manual': True}]
        ctx, pg, errs = await page({'tx': [], 'settings': S, 'dom': DOM, 'dtx': drows})
        r = await pg.evaluate(state)
        check('India: a typed subscription is not folded into a transfer to a person', 'dm1' in r['dtx'] and not r['folded'], r)
        check('no page errors (4)', not errs, errs); await ctx.close()

        # 5. Kept aside: a row that went into a row folded later names the row that stands now
        F = [{'kind': 'tx', 'row': typed(5, '2026-12-20', -30.0, 'Lunch', 'food'), 'into': 'old1', 'why': 'Your entry, now on the statement', 'at': 1},
             {'kind': 'tx', 'row': bank(9, '2026-12-20', -30.0, 'POS CAFE ONE', 'Cafe One', 'food', 1.0) | {'id': 'old1'}, 'into': 'b5', 'why': 'Same payment in two files', 'at': 1}]
        ctx, pg, errs = await page({'tx': [bank(5, '2026-12-20', -30.0, 'POS CAFE ONE', 'Cafe One', 'food', 970.0)], 'settings': S | {'folded': F}, 'dom': DOM, 'dtx': []})
        await pg.evaluate("() => window.__core.show('statements')"); await pg.wait_for_timeout(500)
        t = await pg.evaluate("() => (document.getElementById('foldedBox') || {}).innerText || ''")
        check('Kept aside follows to the row that stands now', 'Lunch' in t and 'matched to Cafe One' in t and 'matched to the statement' not in t, t[:300])

        # 6. Activity search: ends on another main page, kept on the page itself
        await pg.evaluate("() => window.__core.openActivity('all', '', { q: 'cafe' })"); await pg.wait_for_timeout(300)
        q1 = await pg.evaluate("() => document.getElementById('actQ').value")
        await pg.evaluate("() => window.__core.show('hub')"); await pg.wait_for_timeout(300)
        await pg.evaluate("() => window.__core.show('activity')"); await pg.wait_for_timeout(300)
        q2 = await pg.evaluate("() => [document.getElementById('actQ').value, document.getElementById('actBody').innerText.includes('Nothing matches')]")
        check('a search from Home opens Activity with the word', q1 == 'cafe', q1)
        check('going to Home and back: the search is cleared, the list shows', q2 == ['', False], q2)
        for v in ('accounts', 'd-budget'):
            await pg.evaluate("() => { document.getElementById('actQ').value = 'x'; window.__core.show('activity'); }")
            await pg.evaluate(f"() => window.__core.show('{v}')"); await pg.wait_for_timeout(200)
            check(f'{v} clears it too', await pg.evaluate("() => document.getElementById('actQ').value") == '')
        await pg.evaluate("() => { window.__core.show('activity'); document.getElementById('actQ').value = 'cafe'; window.__core.show('statements'); window.__core.show('activity'); }")
        check('another page (not a main one) keeps it', await pg.evaluate("() => document.getElementById('actQ').value") == 'cafe')
        check('no page errors (5–6)', not errs, errs)
        await ctx.close(); await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED')
    raise SystemExit(1 if fails else 0)

asyncio.run(main())
