"""Build 201, made-up data: navigation you can rely on.
Back returns to where you were on the page before; the phone's own Back steps through Pocket's pages; the bottom-bar tab
stays lit on every page under it; one tap on Add adds one payment; every tap area is at least 44 points; a page that fails
to draw says so. Run: python3 tests/b201.py"""
import json, asyncio, datetime
from playwright.async_api import async_playwright
from today import pin, TODAY as _TODAY  # the tests' one fixed today (Dubai date), the same the browser runs on
T = _TODAY.date()
src = "Test Bank Current Account ••1111"
TX = [{"id": f"x{i}", "date": (T - datetime.timedelta(days=i)).isoformat(), "desc": f"TEST SHOP {i}", "label": f"Test Shop {i}", "key": f"TEST SHOP {i}",
       "amount": -10 - i, "balance": 5000 - i, "cat": "groceries", "src": src} for i in range(80)]
DATA = {"tx": TX, "settings": {"rules": {}, "imports": [], "cards": [], "region": "AE"}, "dom": {"accounts": [], "deposits": [], "loans": [], "rules": {}, "imports": []}, "dtx": []}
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
        E = pg.evaluate
        await pg.goto('http://localhost:8765/index.html#hub'); await pg.wait_for_timeout(3500)
        await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait')")
        # Activity, scrolled; open a page from it; Back returns to the same place
        await pg.click('#htabs button[data-v="activity"]'); await pg.wait_for_timeout(500)
        await E("window.scrollTo(0, 1500)"); await pg.wait_for_timeout(200)
        y0 = await E("window.scrollY")
        await E("window.__core.show('profile')"); await pg.wait_for_timeout(400)
        lit = await E("[...document.querySelectorAll('#htabs button[aria-selected=true]')].map(b => b.dataset.v)")
        check(f'the tab you came from stays lit on a page under it: {lit}', lit == ['activity'], lit)
        await pg.click('#back'); await pg.wait_for_timeout(600)
        v, y1 = await E("[document.body.dataset.view, window.scrollY]")
        check(f'Back returns to where you were: {v} at {y1} (was {y0})', v == 'activity' and abs(y1 - y0) < 5, [v, y1, y0])
        # the phone's own Back steps through Pocket's pages
        await E("window.__core.show('profile')"); await pg.wait_for_timeout(300)
        await E("window.__core.show('set-look')"); await pg.wait_for_timeout(300)
        await pg.go_back(); await pg.wait_for_timeout(500)
        v1 = await E("document.body.dataset.view")
        await pg.go_back(); await pg.wait_for_timeout(500)
        v2 = await E("document.body.dataset.view")
        check(f"the phone's Back steps back through the pages: {v1}, {v2}", v1 == 'profile' and v2 == 'activity', [v1, v2])
        # one tap on Add adds one payment
        await pg.click('#htabs button[data-v="hub"]'); await pg.wait_for_timeout(300)
        await pg.click('#hubAdd'); await pg.wait_for_timeout(400)
        if await E("document.getElementById('quickDlg').open"):
            await pg.fill('#qkAmt', '12'); await pg.fill('#qkNote', 'Test double tap')
            await E("const b = document.getElementById('qkSave'); b.click(); b.click();"); await pg.wait_for_timeout(900)
            n = await E("window.__core.tx.filter(t => /double tap/i.test((t.desc || '') + (t.label || '') + (t.note || ''))).length")
            check(f'one tap on Add adds one payment (two taps: {n})', n == 1, n)
        else: check('the + sheet opens', False, 'not open')
        # every tap area is at least 44 points on the pages people use most
        small = {}
        for v in ['hub', 'accounts', 'activity', 'emis', 'profile']:
            await E(f"window.__core.show('{v}')"); await pg.wait_for_timeout(300)
            s = await E(f"""[...document.querySelectorAll('#v-{v} button, #v-{v} [role=button], #htabs button')].filter(e => e.offsetParent && !e.closest('.pface,.hstack,.wcard')).map(e => {{
                const r = e.getBoundingClientRect(), a = getComputedStyle(e, '::after'); const w = Math.max(r.width, a.content !== 'none' ? parseFloat(a.width) || 0 : 0), h = Math.max(r.height, a.content !== 'none' ? parseFloat(a.height) || 0 : 0);
                return [Math.round(w), Math.round(h), (e.getAttribute('aria-label') || e.textContent).trim().slice(0, 24)]; }}).filter(([w, h]) => w < 43 || h < 43)""")
            if s: small[v] = s[:6]
        check('every tap area is at least 44 points', not small, small)
        # a page that fails to draw says so
        await E("window.__core.show('hub')"); await pg.wait_for_timeout(200)
        note = await E("(() => { const C = window.__core, keep = C.renderHub; C.renderHub = () => { throw new Error('test failure'); }; C.renderAll(); const t = (document.getElementById('drawErr') || {}).textContent || ''; C.renderHub = keep; C.renderAll(); return [t, !!document.getElementById('drawErr')]; })()")
        check(f'a page that fails to draw says so, and the note clears: {note}', 'couldn’t update' in note[0] and not note[1], note)
        check('no page errors', not errs, errs)
        await b.close()
    print('ALL PASS' if not fails else f'{fails} FAILED'); return fails
raise SystemExit(asyncio.run(main()))
