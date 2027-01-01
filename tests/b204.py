"""Build 204, made-up data: one account page for every account.
Emirates NBD current and card, Tabby card and cash, and each bank in India draw the same page: the provider as the title,
an "Updated <date>" chip, the same four actions (Add · Statement · Activity · Insights), Transactions then Statements, no
category section; card and pay-later pages show the same three figures (Due · Minimum · Charges). Accounts rows name the bank
on their second line; the India switch holds only that bank's own accounts; text uses three weights only.
Uses the made-up ledger of tests/consistency.py. Run: python3 tests/b204.py"""
import json, asyncio, pathlib
from playwright.async_api import async_playwright
src = pathlib.Path(__file__).with_name('consistency.py').read_text()
ns = {}; exec(src[:src.index('async def main')], ns); DATA = ns['DATA']
# a second Indian bank, so two "Savings account" rows must tell themselves apart
DATA['dom']['accounts'].append({'id': 'i9', 'bank': 'Sample Bank', 'type': 'savings', 'last4': '4321', 'balance': 1000, 'asOf': '2024-12-01'})
ACTS = ['Add', 'Statement', 'Activity', 'Insights']
async def main():
    fails = 0
    def check(n, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', n, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', timezone_id='Asia/Dubai')
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('sc.hide','0');localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}}")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        E = pg.evaluate
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3500)
        await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');window.__core.renderAll()")
        async def page(v):
            await E(f"window.__core.show('{v}')"); await pg.wait_for_timeout(450)
            return await E(f"""(() => {{ const s = document.getElementById('v-{v}');
              return {{ acts: [...s.querySelectorAll('.ac-acts .bu-a span:last-child')].map(x => x.textContent),
                heads: [...s.querySelectorAll('.bu-h > span')].map(x => x.textContent), upd: (s.querySelector('.ac-upd') || {{}}).textContent || '',
                tiles: [...s.querySelectorAll('.ac-tile > span')].map(x => x.textContent), title: document.getElementById('title').textContent,
                more: (b => !!b && !b.hidden)(document.getElementById('navMore')), text: s.innerText }}; }})()""")
        pages = {}
        for mode in ['acc', 'crd']:
            await E(f"localStorage.setItem('sc.ovmode','{mode}')"); await E("window.__core.tapAttr('data-ovgo=\"" + mode + "\"')"); await pg.wait_for_timeout(300)
            pages['ENBD ' + mode] = await page('overview')
        for mode in ['card', 'cash']:
            await E(f"localStorage.setItem('sc.tbmode','{mode}')"); await E("window.__core.tapAttr('data-tbmode=\"" + mode + "\"')"); await pg.wait_for_timeout(400)
            pages['Tabby ' + mode] = await page('tabby')
        pages['India'] = await page('d-home')
        for n, P in pages.items():
            check(f'{n}: the same four actions {P["acts"]}', P['acts'] == ACTS, P['acts'])
            check(f'{n}: Transactions, then Statements {P["heads"]}', P['heads'][:2] == ['Transactions', 'Statements'], P['heads'])
            check(f'{n}: one "Updated" chip ({P["upd"]})', P['upd'].startswith('Updated ') or P['upd'] == '', P['upd'])
            check(f'{n}: no category section, no Pay button', 'by category' not in P['text'].lower() and 'Bought in' not in P['text'] and '\nPay\n' not in P['text'], P['text'][:200])
            check(f'{n}: ⋯ holds the extras', P['more'])
        for n in ['ENBD crd', 'Tabby card']:
            check(f'{n}: Due · Minimum · Charges', [t.lower() for t in pages[n]['tiles']] == ['due', 'minimum', 'charges'], pages[n]['tiles'])
        for n in ['ENBD acc', 'Tabby cash', 'India']:
            check(f'{n}: a balance page has no card tiles', not pages[n]['tiles'], pages[n]['tiles'])
        check(f'page titles are the provider: {[P["title"] for P in pages.values()]}', [P['title'] for P in pages.values()] == ['Emirates NBD', 'Emirates NBD', 'Tabby', 'Tabby', 'Indian Bank'])
        chips = await E("[...document.querySelectorAll('#dChips [data-dchip]')].map(b => b.dataset.dchip)")
        check(f'the India switch holds only this bank: {chips}', 'i9' not in chips, chips)
        # Accounts: the bank on the second line
        await E("window.__core.show('accounts')"); await pg.wait_for_timeout(400)
        rows = await E("[...document.querySelectorAll('#v-accounts .brow')].map(r => (r.querySelector('.bn > span') || {}).textContent || '')")
        check(f'Accounts rows name their bank: {rows}', not any('· ·' in r or r.endswith('·') for r in rows) and any(r.startswith('Indian Bank') for r in rows) and any(r.startswith('Sample Bank') for r in rows) and any(r.startswith('Emirates NBD') for r in rows), rows)
        # three weights only, on every page drawn
        w = await E("""(() => { const W = new Set(); for (const v of ['overview', 'tabby', 'd-home', 'accounts', 'hub']) { window.__core.show(v);
            for (const el of document.querySelectorAll('#v-' + v + ' *')) if (el.childNodes.length && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) W.add(getComputedStyle(el).fontWeight); } return [...W].sort(); })()""")
        check(f'text uses 300, 400 and 500 only: {w}', set(w) <= {'300', '400', '500'}, w)
        check('no page errors', not errs, errs)
        await b.close()
    print(f'{fails} failed'); raise SystemExit(1 if fails else 0)
asyncio.run(main())
