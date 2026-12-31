"""Build 171, made-up data: a card keeps its history when its number changes. Changing a credit card's last 4 moves
its rows and statements to the new ending (the old one kept on each row), the card's total doesn't change, a message
or statement with the old ending reads as the same card, and it all survives a reload. The Tabby Card's ending is kept
in one place, and changing it keeps every Tabby purchase. An ending another card still has is never treated as old.
Run: python3 tests/b171.py"""
import json, asyncio, datetime
from playwright.async_api import async_playwright
from today import pin, TODAY as _TODAY  # the tests' one fixed today (Dubai date), the same the browser runs on
td = _TODAY.date()
def d(n): return (td + datetime.timedelta(days=n)).isoformat()
SRC = "Emirates NBD card ••1234"
tx = [{"id": f"c{i}", "date": d(-3 - i), "desc": f"SHOP {i}", "label": f"Shop {i}", "amount": -10 * (i + 1), "cat": "shopping", "src": SRC, "onCard": True, "card": "1234", "key": f"SHOP{i}"} for i in range(4)]
tx += [{"id": "ac1", "date": d(-20), "desc": "SALARY", "amount": 3000, "balance": 3000, "cat": "salary", "src": "Emirates NBD Current Account ••9001", "key": "SALARY"}]
DATA = {"tx": tx, "settings": {"rules": {}, "imports": [{"src": SRC, "from": d(-30), "to": d(-1), "file": "s.pdf"}], "cards": [{"id": "c1234", "last4": "1234", "name": "", "limit": 5000}],
        "tabby": {"stmts": {}, "tx": [{"id": "t1", "date": d(-2), "mer": "Shop", "amt": 50, "cat": "shopping"}], "last4": "1357"}},
        "dom": {"accounts": [], "deposits": [], "loans": [], "rules": {}, "imports": [], "wallet": {}}, "dtx": []}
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
        async def open_():
            await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
            await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');window.__core.dataChanged(); window.__core.renderAll()"); await pg.wait_for_timeout(300)
        await open_()
        rows = "window.__core.tx.filter(t=>t.onCard).map(t=>t.card+'|'+(t.card0||'')+'|'+t.src.slice(-6))"
        tot0 = await E("window.__core.cardTotal(window.__core.settings.cards[0])")
        check('no endings recorded as old at the start', await E("JSON.stringify(window.__core.settings.cardNums||{})") == '{}')
        tb = await E("[window.__core.dom.wallet.tbL4, (window.__core.settings.tabby||{}).last4]")
        check(f'the Tabby Card ending is kept in one place: {tb}', tb == ['1357', None])
        await E("window.__core.settings.cards[0].last4='5678'; window.__core.dataChanged(); window.__core.renderAll()"); await pg.wait_for_timeout(300)
        r = await E(rows)
        check(f'every row of the card moves to the new ending, the old one kept: {r}', len(r) == 4 and all(x == '5678|1234|••5678' for x in r))
        check('the card total is unchanged', await E("window.__core.cardTotal(window.__core.settings.cards[0])") == tot0)
        check('the statement moves to the new ending', await E("window.__core.settings.imports[0].src") == 'Emirates NBD card ••5678')
        check('a message with the old ending reads as the same card', await E("[window.__core.cardNo('1234'), window.__same.cardRef('PAYMENT TO CREDIT CARD 4000-0XXX-XXXX-1234')].join()") == '5678,5678')
        await E("window.__core.dom.wallet.tbL4='2468'; window.__core.dataChanged(); window.__core.renderAll()"); await pg.wait_for_timeout(300)
        check('a new Tabby Card ending keeps every purchase and reads the old one as it', await E("[window.__core.settings.tabby.tx.length, window.__core.cardNo('1357')].join()") == '1,2468')
        # another card still ending in 1234: that ending is live again, so it's never read as the old one
        await E("window.__core.settings.cards.push({id:'c9999',last4:'1234',name:''}); window.__core.dataChanged(); window.__core.renderAll()"); await pg.wait_for_timeout(300)
        check('an ending another card has is not read as old', await E("window.__core.cardNo('1234')") == '1234')
        await E("window.__core.settings.cards.pop(); window.__core.dataChanged(); window.__core.renderAll()"); await pg.wait_for_timeout(1500)
        await open_()
        r2 = await E(rows)
        check(f'after a reload the rows stay with the new ending: {r2}', r2 == r)
        check(f'no page errors {errs[:2]}', not errs)
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); return fails
if __name__ == '__main__':
    raise SystemExit(asyncio.run(main()))
