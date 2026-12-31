"""Build 202, made-up data: the same figures and the same meaning on every screen.
Card EMIs read as part of the card's balance, never a second debt; the card page says what was bought, with interest named on
its own line; each alert sits on the page it is about; red in Notifications is for real problems only; History says what
changed in the family budget. Uses the made-up ledger of tests/consistency.py. Run: python3 tests/b202.py"""
import json, asyncio, re, datetime, pathlib
from playwright.async_api import async_playwright
src = pathlib.Path(__file__).with_name('consistency.py').read_text()
ns = {}; exec(src[:src.index('async def main')], ns); DATA = ns['DATA']
from today import pin, TODAY as _TODAY  # the tests' one fixed today (Dubai date), the same the browser runs on
M = _TODAY.date().isoformat()[:7]
DATA['dom']['family'] = {"v": 3, "region": "IN", "people": [], "allocs": [], "audit": [], "entries": [],
                         "budgets": {f"IN|{M}": {"total": 9000, "cur": "INR", "cats": [{"id": "g", "name": "Home", "alloc": 5000}, {"id": "e", "name": "Elder", "alloc": 4000}], "rentMode": "extra", "carry": "off"}}}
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
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3500)
        await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');window.__core.renderAll()")
        await E("window.__core.show('accounts')"); await pg.wait_for_timeout(400)
        emi = await E("(e => e ? e.parentElement.parentElement.textContent : '')(document.querySelector('#v-accounts .in-card'))")
        check(f"card EMIs read as part of the card's balance, no minus: {emi}", 'part of the card' in emi.lower() and '\u2212' not in emi, emi)
        # each alert on its own page
        await E("localStorage.setItem('sc.ovmode','acc')"); await E("window.__core.show('overview')"); await pg.wait_for_timeout(400)
        cards = await E("window.__core.settings.cards.map(c => c.name)")
        acc = await E("document.getElementById('v-overview').innerText")
        check('the current account shows no card alerts (alerts live on the bell)', not any(n and n in acc for n in cards), acc)
        # Notifications: red only for real problems
        await E("window.__core.show('reminders')"); await pg.wait_for_timeout(500)
        ic = await E("[...document.querySelectorAll('#v-reminders .nf-i')].map(i => [(i.querySelector('.nf-t b') || {}).textContent, (i.querySelector('.nf-ic') || {}).className])")
        bad = [t for t, c in ic if t and re.search(r'in review|Link cash|Sort these', t) and 'bad' in (c or '')]
        check(f'red is for real problems only: {ic}', not bad, bad)
        # History says what changed in the family budget
        await E("window.__core.persist([], true); window.__core.dpersist([], true)"); await pg.wait_for_timeout(1500)  # anything Pocket repaired by itself is logged first
        await E(f"(() => {{ const C = window.__core; const b = C.dom.family.budgets['IN|{M}']; b.cats[0].alloc = 6000; C.dpersist([], true); }})()"); await pg.wait_for_timeout(1500)
        h = await E("(window.__core.settings.history || [])[0]")
        t = h and h.get('t') or ''
        check(f'History names the change: {t}', 'Home' in t and '6,000' in t, t)
        check('no page errors', not errs, errs)
        await b.close()
    print('ALL PASS' if not fails else f'{fails} FAILED'); return fails
raise SystemExit(asyncio.run(main()))
