"""Home cards (build 156): one card per account in India, each from its own account (opening SBI never turns another
card into SBI); the one saved list decides which cards are on Home and their order ("Cards on Home" sheet: switches
and drag); the old single India card's picture moves to its account; bank logos by name. Made-up data.
Run with the repo on localhost:8765:  python3 tests/homecards.py"""
import json, asyncio
from playwright.async_api import async_playwright
from today import pin

DATA = {'tx': [], 'settings': {'rules': {}, 'imports': [], 'cards': [], 'plans': [], 'cardStyle': 'plain', 'cardArt': {'in': 'data:image/jpeg;base64,AAAA'}},
        'dom': {'accounts': [{'id': 'a1', 'bank': 'Indian Bank', 'type': 'Savings', 'last4': '1111', 'balance': 1000, 'balDate': '2026-12-01'},
                             {'id': 'a2', 'bank': 'State Bank of India', 'type': 'Savings', 'last4': '2222', 'balance': 5000, 'balDate': '2026-12-01'}],
                'deposits': [], 'loans': [], 'rules': {}, 'imports': []}, 'dtx': []}

async def main():
    fails = 0
    def check(name, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', has_touch=True)
        await pin(ctx)  # the tests' fixed "today" (tests/today.py)
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});localStorage.setItem('sc.dacct','a1');sessionStorage.s=1}}")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
        await pg.add_style_tag(content='#auth,#splash{display:none!important}')
        await pg.evaluate("document.documentElement.classList.remove('authwait','hideamt'); window.__core.renderAll()"); await pg.wait_for_timeout(400)
        cards = lambda: pg.evaluate("[...document.querySelectorAll('#wStack .wcard')].map(c => c.dataset.wid + '|' + c.getAttribute('aria-label'))")
        c0 = await cards()
        check(f'one card per India account, each its own bank and balance: {c0}', len(c0) == 2 and c0[0].startswith('in:a1|Indian Bank') and '1,000' in c0[0] and c0[1].startswith('in:a2|State Bank of India') and '5,000' in c0[1])
        # open SBI's page and come back: the Indian Bank card is still Indian Bank
        await pg.evaluate("localStorage.setItem('sc.dacct','a2'); document.querySelector('[data-dgo]') ; window.__core.renderAll()"); await pg.wait_for_timeout(300)
        c1 = await cards(); check('opening another account changes no card', c1 == c0, c1)
        s = await pg.evaluate("[window.__core.settings.cardArt, window.__core.settings.cardStyle]")
        check(f'saved card pictures and the Photo style are cleared: {s}', s == [None, None])
        faces = await pg.evaluate("[...document.querySelectorAll('#wStack .pf-logo')].map(x => x.getAttribute('src'))")
        check(f'each card shows its own bank\'s logo: {faces}', len(faces) == 2 and 'logos/mark/indianbank.png' in faces[0] and 'logos/in/sbin.png' in faces[1])
        check('no bank name written on the card', not await pg.evaluate("document.querySelector('#wStack .pf-name')"))
        # the Cards on Home sheet: drag SBI above Indian Bank, switch Indian Bank off
        await pg.evaluate("location.hash = 'accounts'"); await pg.wait_for_timeout(400)
        await pg.click('[data-homecards]'); await pg.wait_for_timeout(300)
        rows = await pg.evaluate("[...document.querySelectorAll('#hcList .hc-row')].map(r => r.dataset.hc)")
        check(f'the sheet lists every card: {rows}', rows == ['in:a1', 'in:a2'])
        h = await pg.query_selector('#hcList .hc-row:nth-child(2) .hc-grip'); bb = await h.bounding_box()
        await pg.mouse.move(bb['x'] + 10, bb['y'] + 20); await pg.mouse.down(); await pg.mouse.move(bb['x'] + 10, bb['y'] - 40, steps=8); await pg.mouse.up()
        rows = await pg.evaluate("[...document.querySelectorAll('#hcList .hc-row')].map(r => r.dataset.hc)")
        check(f'dragging a row moves it: {rows}', rows == ['in:a2', 'in:a1'])
        await pg.click('#hcList .hc-row:nth-child(2) .sw')
        dis = await pg.evaluate("document.querySelector('#hcList .hc-row:nth-child(1) .sw').disabled")
        check('the last card on Home cannot be switched off', dis)
        await pg.click('#pkSheet button[value=ok]'); await pg.wait_for_timeout(400)
        hc = await pg.evaluate("JSON.stringify(window.__core.settings.homeCards)")
        check(f'saved as one list: {hc}', hc == '{"order":["in:a2","in:a1"],"off":["in:a1"]}')
        await pg.evaluate("location.hash = 'hub'"); await pg.wait_for_timeout(400)
        c2 = await cards(); check(f'Home follows the list: {c2}', len(c2) == 1 and c2[0].startswith('in:a2|'))
        # a new account appears on Home by itself, after the others
        await pg.evaluate("""window.__core.dom.accounts.push({ id: 'a3', bank: 'HDFC Bank', type: 'Savings', balance: 10, balDate: '2026-12-01' }); window.__core.renderAll()"""); await pg.wait_for_timeout(300)
        c3 = await cards(); check(f'a new account shows without being switched on: {c3}', [x.split('|')[0] for x in c3] == ['in:a2', 'in:a3'])
        # on Home, spread the stack (hold and pull down), then hold a card and drag it up: the order is saved
        cdp = await ctx.new_cdp_session(pg)
        async def touch(kind, x, y): await cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [] if kind == 'touchEnd' else [{'x': x, 'y': y}]})
        async def hold_drag(x, y, dy):
            await touch('touchStart', x, y); await pg.wait_for_timeout(450)
            for k in range(1, 11): await touch('touchMove', x, y + dy * k / 10); await pg.wait_for_timeout(30)
            await touch('touchEnd', x, y + dy); await pg.wait_for_timeout(500)
        r = await pg.evaluate("(() => { const r = document.querySelector('#wStack').getBoundingClientRect(); return [r.x + r.width / 2, r.y + 40]; })()")
        await pg.evaluate("scrollTo(0, 0)")
        await hold_drag(r[0], r[1], 380)
        sp = await pg.evaluate("[...document.querySelectorAll('#wStack .wcard')].map(c => Math.round(c.getBoundingClientRect().y))")
        check(f'hold and pull down spreads the cards: {sp}', len(sp) == 2 and abs(sp[1] - sp[0]) > 150)
        ys = await pg.evaluate("[...document.querySelectorAll('#wStack .wcard')].map(c => [c.dataset.wid, Math.round(c.getBoundingClientRect().y)])")
        check(f'spread shows the saved order top to bottom: {ys}', ys[0][1] < ys[1][1] and [x[0] for x in ys] == ['in:a2', 'in:a3'])
        last = await pg.evaluate("(() => { const c = [...document.querySelectorAll('#wStack .wcard')].pop().getBoundingClientRect(); return [c.x + c.width / 2, c.y + 60]; })()")
        await hold_drag(last[0], last[1], -230)
        hc = await pg.evaluate("window.__core.settings.homeCards.order.slice(0, 2).join(',')")
        check(f'holding a spread card and dragging it up moves it first: {hc}', hc == 'in:a3,in:a2')
        c4 = await cards(); check(f'the stack shows the new order: {[x.split("|")[0] for x in c4]}', [x.split('|')[0] for x in c4] == ['in:a3', 'in:a2'])
        # still spread: a quick tap on a card stacks them all again with that card in front (build 157)
        sp2 = await pg.evaluate("[...document.querySelectorAll('#wStack .wcard')].map(c => Math.round(c.getBoundingClientRect().y))")
        tap = await pg.evaluate("(() => { const c = document.querySelector('#wStack .wcard[data-wid=\"in:a2\"]').getBoundingClientRect(); return [c.x + c.width / 2, c.y + 60]; })()")
        await touch('touchStart', tap[0], tap[1]); await pg.wait_for_timeout(60); await touch('touchEnd', tap[0], tap[1]); await pg.wait_for_timeout(700)
        sp3 = await pg.evaluate("[...document.querySelectorAll('#wStack .wcard')].map(c => Math.round(c.getBoundingClientRect().y))")
        sel = await pg.evaluate("localStorage.getItem('sc.wsel')")
        check(f'tap in the spread stacks the cards again, tapped card in front: {sp2} -> {sp3}, front {sel}', abs(sp2[1] - sp2[0]) > 150 and abs(sp3[1] - sp3[0]) < 150 and sel == 'in:a2')
        check('logos are images, never CSS masks (iPhone drops masks while cards move)', await pg.evaluate("[...document.querySelectorAll('.pf-logo,.pf-net,.pt-sym')].every(x => x.tagName === 'IMG' && getComputedStyle(x).webkitMaskImage === 'none')"))
        # account tiles: the bank's own symbol on its colour
        t = await pg.evaluate("window.__core.tile('HDFC Bank', 'savings')")
        check('account tiles show the bank\'s symbol', 'logos/in/hdfc-s.png' in t)
        check(f'no page errors {errs[:3]}', not errs)
        await b.close()
    print('\n' + ('ALL PASSED' if not fails else f'{fails} FAILED')); raise SystemExit(1 if fails else 0)
asyncio.run(main())
