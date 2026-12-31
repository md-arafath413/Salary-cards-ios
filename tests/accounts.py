"""Accounts page (build 158): each country page takes only its own height (no gap above the converter on the shorter
country), and every provider tile shows its own mark – Tabby and Tamara their logos – sized by its ink.
Run with the repo on localhost:8765:  python3 tests/accounts.py"""
import json, asyncio
from playwright.async_api import async_playwright
from today import pin
DATA = {'tx': [{'id': 'c1', 'date': '2026-12-01', 'desc': 'SHOP', 'label': 'Shop', 'amount': -5, 'src': 'Emirates NBD card ••1234', 'onCard': True, 'card': '1234', 'cat': 'other', 'balance': None, 'note': ''},
               {'id': 'b1', 'date': '2026-12-01', 'desc': 'SALARY', 'label': 'Salary', 'amount': 100, 'src': 'Emirates NBD Current Account ••9001', 'onCard': False, 'cat': 'salary', 'balance': 100, 'note': ''}],
        'settings': {'rules': {}, 'imports': [], 'cards': [{'last4': '1234', 'balance': 5}], 'plans': [{'id': 'p1', 'prov': 'Tamara', 'name': 'Noon', 'amt': 10, 'n': 3, 'paid': 0, 'first': '2026-12-20'}],
                     'tabby': {'stmts': {}, 'tx': []}},
        'dom': {'accounts': [{'id': 'a1', 'bank': 'Indian Bank', 'type': 'Savings', 'last4': '1111', 'balance': 10, 'balDate': '2026-12-01'}], 'deposits': [], 'loans': [], 'rules': {}, 'imports': [], 'wallet': {'tbCash': 5}}, 'dtx': []}
async def main():
    fails = 0
    def check(n, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', n, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for w, h in [(390, 844), (320, 568), (844, 390)]:
            ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block')
            await pin(ctx)  # the tests' fixed "today" (tests/today.py)
            await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
            await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}}")
            pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
            await pg.evaluate("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait'); location.hash='accounts'"); await pg.wait_for_timeout(700)
            gap = "(() => { const p = document.querySelector('.acc-pane:not([inert])'), f = document.querySelector('#v-accounts .fx-box'); return [p.dataset.c, Math.round(f.getBoundingClientRect().top - p.getBoundingClientRect().bottom), Math.round(p.getBoundingClientRect().height)]; })()"
            out = []
            for c in ['UAE', 'INDIA', 'UAE']:
                await pg.evaluate(f"[...document.querySelectorAll('#v-accounts .gsw button')].find(b => b.textContent.includes('{c}')).click()"); await pg.wait_for_timeout(600)
                out.append(await pg.evaluate(gap))
            check(f'{w}×{h}: the converter follows each country\'s own length {out}', all(0 <= g < 80 for _, g, _ in out) and out[0][2] != out[1][2])
            if w == 390:
                t = await pg.evaluate("['Tabby', 'Tamara', 'Indian Bank', 'Emirates NBD'].map(n => window.__core.tile(n, 'card'))")
                check('Tabby and Tamara tiles show their own logos (Tabby Card: white on black, since build 164)', 'logos/mark/tabby.png' in t[0] and 'background:#0b0b0b' in t[0] and 'pt-sym dark' not in t[0] and 'logos/mark/tamara.png' in t[1] and 'dark' not in t[1])
                check('banks show their symbol', 'logos/in/idib-s.png' in t[2] and 'logos/in/' in t[3] and '-s.png' in t[3])
                sz = await pg.evaluate("""(() => { const box = document.createElement('div'); document.body.append(box);
                  const names = Object.values(window.POCKET_INBANKS).map(v => v[0]).concat(['Tabby', 'Tamara', 'Emirates NBD']);
                  box.innerHTML = names.map(n => window.__core.tile(n, 'savings')).join('');
                  return [...box.querySelectorAll('.pt-sym')].map(i => [i.getBoundingClientRect().width, i.getBoundingClientRect().height]); })()""")
                check(f'{len(sz)} tile marks all fit inside 34 × 26 px of the 44 px tile', len(sz) > 80 and all(w_ <= 34.5 and h_ <= 26.5 for w_, h_ in sz))
                wide = await pg.evaluate("[...document.querySelectorAll('#v-accounts .pt-sym')].every(i => getComputedStyle(i).objectFit === 'contain' && i.getBoundingClientRect().width < 40)")
                check('no mark is stretched to the tile', wide)
            check(f'no page errors {errs[:2]}', not errs)
            await ctx.close()
        await b.close()
    print('\n' + ('ALL PASSED' if not fails else f'{fails} FAILED')); raise SystemExit(1 if fails else 0)
asyncio.run(main())
