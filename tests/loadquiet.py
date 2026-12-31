"""Opening Pocket changes nothing you'd see in History (build 158). Pocket's own work on load – the name book naming
rows, newer naming rules, load-time repairs – is not your change: History stays empty and no payment's amount, date,
card or category moves. Made-up data shaped like the rows that used to flip ("Google" ↔ "Google One").
Run with the repo on localhost:8765:  python3 tests/loadquiet.py"""
import json, asyncio
from playwright.async_api import async_playwright
from today import pin
G = lambda i, d: {"id": f"g{i}", "date": d, "desc": "GOOGLE ONE 650-2530000 USA", "label": "Google", "label0": "Google One", "shop": "Google One", "key": "GOOGLE ONE", "amount": -7.73, "src": "Emirates NBD card ••1234", "onCard": True, "card": "1234", "cat": "subs", "balance": None, "note": ""}
R = lambda i, d: {"id": f"r{i}", "date": d, "desc": "BLUE PALM RES DUBAI ARE", "label": "Blue Palm", "label0": "Blue Palm Res", "shop": "Blue Palm Res", "key": "BLUE PALM RES", "amount": -5, "src": "Emirates NBD card ••1234", "onCard": True, "card": "1234", "cat": "other", "balance": None, "note": ""}
P = lambda i, d: {"id": f"p{i}", "date": d, "desc": "CREDIT CARD PAYMENT CC NO.-4000-1XXX-XXXX-1234 RMA REF NO.-EBIB4D29E4A6E57", "label": "Credit Card Payment", "label0": "CREDIT CARD PAYMENT CC NO.-4000-1XXX-XXXX-1234 RMA REF NO.-EBIB4D29E4A6E57", "shop": "Credit Card Payment", "key": "CREDIT CARD PAYMENT", "amount": -500, "src": "Emirates NBD Current Account ••9001", "onCard": False, "balance": None, "cat": "ccpay", "note": ""}
TX = [G(i, f"2026-{m:02d}-12") for i, m in enumerate(range(1, 12))] + [R(i, f"2026-03-1{i}") for i in range(3)] + [P(i, f"2026-{m:02d}-05") for i, m in enumerate(range(6, 12))] + [
    {"id": "gg", "date": "2026-11-20", "desc": "GOOGLE CLOUD", "label": "Google", "key": "GOOGLE", "amount": -3, "src": "Emirates NBD card ••1234", "onCard": True, "card": "1234", "cat": "subs", "balance": None, "note": ""}]
DATA = {"tx": TX, "settings": {"rules": {}, "imports": [], "cards": [{"last4": "1234"}], "plans": []}, "dom": {"accounts": [], "deposits": [], "loans": [], "rules": {}, "imports": []}, "dtx": []}
KEEP = ('amount', 'date', 'card', 'src', 'onCard', 'cat', 'key', 'link')
async def main():
    fails = 0
    def check(n, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', n, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for run in range(3):  # the old flip depended on timing: open three times
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
            await pin(ctx)  # the tests' fixed "today" (tests/today.py)
            await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
            await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}}")
            pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(4000)
            h = await pg.evaluate("window.__core.history.map(h => h.t)")
            check(f'open #{run + 1}: History stays empty {h}', h == [])
            rows = {t['id']: t for t in json.loads(await pg.evaluate("JSON.stringify(window.__core.tx)"))}
            moved = [(i, k) for i, t in ((x['id'], x) for x in TX) for k in KEEP if t.get(k) != rows[i].get(k)]
            check(f'open #{run + 1}: no amount, date, card, category or link changed', not moved, moved[:5])
            if run == 0:
                names = sorted({rows[x['id']]['label'] for x in TX})
                print('   names shown:', names)
                # a real change after loading is still logged
                await pg.evaluate("(() => { const t = window.__core.tx.find(x => x.id === 'gg'); t.note = 'mine'; window.__core.persist([t.date.slice(0, 7)], false); })()"); await pg.wait_for_timeout(1200)
                h2 = await pg.evaluate("window.__core.history.map(h => h.t)")
                check(f'a change you make is still logged: {h2}', len(h2) == 1)
            check(f'no page errors {errs[:2]}', not errs)
            await ctx.close()
        await b.close()
    print('\n' + ('ALL PASSED' if not fails else f'{fails} FAILED')); raise SystemExit(1 if fails else 0)
asyncio.run(main())
