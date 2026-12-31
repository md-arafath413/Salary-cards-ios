"""Build 196, made-up data: card logos centred on the number's line; the "+N" chip sits after the top card's number;
fields show one rounded ice-blue ring (none on bare search / inline fields, whose bar lights up instead);
an INR family budget only lists INR payments to link, in a searchable list; the subscription icon is not a phone.
Run: python3 tests/b196.py"""
import json, asyncio, datetime
from playwright.async_api import async_playwright
from today import pin, TODAY as _TODAY  # the tests' one fixed today (Dubai date), the same the browser runs on
M = _TODAY.date().isoformat()[:7]
def d(n): return f"{M}-{n:02d}"
DATA = {"tx": [{"id": "a1", "date": d(1), "desc": "SALARY", "amount": 8000, "balance": 8000, "cat": "salary", "src": "Emirates NBD Current Account ••9001", "key": "SALARY"},
               {"id": "a2", "date": d(2), "desc": "CAFE TEST DUBAI", "amount": -38, "balance": 7962, "cat": "food", "src": "Emirates NBD Current Account ••9001", "key": "CAFE TEST"}],
        "settings": {"rules": {}, "imports": [], "cards": [{"id": "c1", "last4": "1111", "name": "Credit card ••1111", "limit": 5000, "balance": 100}, {"id": "c2", "last4": "5555", "name": "Credit card ••5555", "limit": 5000, "balance": 50}, {"id": "c3", "last4": "6666", "name": "Credit card ••6666", "limit": 5000, "balance": 20}]},
        "dom": {"accounts": [{"id": "in1", "bank": "Indian Bank", "type": "Savings", "last4": "2222", "status": "Open"}], "deposits": [], "loans": [], "rules": {}, "imports": [],
                "wallet": {"tbL4": "3333", "tbCash4": "4444"},
                "family": {"v": 2, "people": [], "allocs": [], "audit": [], "entries": [], "budgets": {M: {"total": 6000, "cur": "INR", "cats": [{"id": "p1", "name": "Home", "alloc": 6000}]}}}},
        "dtx": [{"id": "r1", "acct": "in1", "date": d(3), "desc": "TRANSFER TO TEST PERSON", "label": "Test Person", "amount": -3000, "balance": 9000, "cat": "transfer"}]}
async def main():
    fails = 0
    def check(n, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', n, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', timezone_id='Asia/Dubai')
        await pin(ctx)  # the tests' fixed "today" (tests/today.py)
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}}")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        E = pg.evaluate
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3500)
        await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');window.__core.renderAll()"); await pg.wait_for_timeout(600)
        # logos centred on the number's line, on every card
        off = await E("""[...document.querySelectorAll('.wcard .pf-top')].filter(t => t.querySelector('.pf-logo')).map(t => { const l = t.querySelector('.pf-logo').getBoundingClientRect(), n = t.querySelector('.pf-no').getBoundingClientRect(); return Math.abs((l.top + l.bottom) / 2 - (n.top + n.bottom) / 2); })""")
        check(f'every logo centred on its number ({len(off)} cards)', off and max(off) < 1.5, off)
        check('no badge drawn over the card itself', await E("!document.querySelector('.wcard[data-more]')"))
        more = await E("[...document.querySelectorAll('.pf-no[data-more]')].map(e => e.dataset.more)")
        check(f'+N chip, if any, sits on a card number: {more}', all(m.startswith('+') for m in more), more)
        # focus: a bare search field gets no ring of its own; its bar lights up
        await E("window.__core.show('activity')"); await pg.wait_for_timeout(300); await pg.focus('#actQ')
        ring = await E("[getComputedStyle(document.getElementById('actQ')).outlineStyle, getComputedStyle(document.getElementById('actQ')).boxShadow, getComputedStyle(document.getElementById('actSearch')).boxShadow]")
        check(f'search field: no square box, the bar shows the ring: {ring}', ring[0] == 'none' and ring[1] == 'none' and ring[2] != 'none', ring)
        await E("window.__core.show('me')"); await pg.wait_for_timeout(300); await pg.focus('#pfNameIn')
        nm = await E("[getComputedStyle(document.getElementById('pfNameIn')).outlineStyle, getComputedStyle(document.getElementById('pfNameIn')).boxShadow]")
        check(f'inline name field: no box: {nm}', nm == ['none', 'none'], nm)
        check('profile shows the email once', await E("!document.getElementById('pfMail')"))
        # INR family budget: Link lists only INR payments, as a searchable list
        await E("window.__core.show('family')"); await pg.wait_for_timeout(500)
        await E("document.querySelector('[data-fm=link]').click()"); await pg.wait_for_selector('#pkSheet[open]')
        rows = await E("[...document.querySelectorAll('#pkSheet [data-pkv]')].map(b => b.textContent)")
        check(f'only INR payments to link: {rows}', rows and all('AED' not in r for r in rows) and any('Test P' in r for r in rows), rows)
        await pg.fill('#pkSheet .pk-q', 'zzz'); vis = await E("[...document.querySelectorAll('#pkSheet [data-pkv]')].filter(b => !b.hidden).length")
        check('search narrows the list', vis == 0, vis)
        sel = await E("document.getElementById('pk_row').value")
        check('first payment picked by default', sel == 'r1', sel)
        await pg.click('#pkSheet button[value=cancel]')
        check('subscription icon is a screen, not a phone', await E("document.querySelector('#i-media rect').getAttribute('width') === '18'"))
        check('no page errors', not errs, errs)
        await b.close()
    print('\n' + ('all passed' if not fails else f'{fails} failed')); raise SystemExit(1 if fails else 0)
asyncio.run(main())
