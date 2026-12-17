"""Card logos (build 157): one size rule for every bank, from each logo's measured ink, so no logo looks much bigger
than another (SBI vs Indian Bank); every logo's top edge the same distance from the card's top; logos are images.
Run with the repo on localhost:8765:  python3 tests/logos.py"""
import json, asyncio, statistics
from playwright.async_api import async_playwright
NAMES = ['Indian Bank', 'State Bank of India', 'HDFC Bank', 'Canara Bank', 'Emirates NBD', 'Tabby', 'Tamara', 'Mashreq', 'Kotak Mahindra Bank']
DATA = {'tx': [], 'settings': {'rules': {}, 'imports': [], 'cards': [], 'plans': [], 'cardStyle': 'plain'},
        'dom': {'accounts': [{'id': f'a{i}', 'bank': n, 'type': 'Savings', 'last4': f'{1000+i}', 'balance': 10, 'balDate': '2026-12-01'} for i, n in enumerate(NAMES[:4])],
                'deposits': [], 'loans': [], 'rules': {}, 'imports': []}, 'dtx': []}
async def main():
    fails = 0
    def check(name, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}}")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
        await pg.evaluate("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait','hideamt');window.__core.renderAll()"); await pg.wait_for_timeout(500)
        # every logo Pocket knows: ink area on the card = height × width × share of the box that is ink
        rows = await pg.evaluate("""(() => { const M = window.POCKET_MARKS, B = Object.values(window.POCKET_INBANKS || {});
          const names = Object.keys(M.own).concat(B.map(b => b[0]));
          return names.map(n => { const L = window.__core.bankMark(n).logo; if (!L) return null;
            const own = Object.keys(M.own).find(k => n.toLowerCase().startsWith(k.toLowerCase())), ink = own ? M.own[own][2] : (B.find(b => b[0] === n) || [])[2];
            return [n, L[1], L[2], ink]; }).filter(Boolean); })()""")
        # logos at a limit (as tall as the logo row, or half the card wide) can't grow further: they are counted, not sized
        free = [h * h * ar * ink for n, h, ar, ink in rows if ink and h < 9 and h * ar < 45.9]
        capped = len(rows) - len(free)
        med = statistics.median(free); q = statistics.quantiles(free, n=10)
        check(f'{len(free)} logos sized by the rule ({capped} at a size limit): 8 in 10 within ±25% of the typical ink (p10 {q[0]/med:.2f}, p90 {q[-1]/med:.2f})', len(free) > 50 and q[0] / med > 0.75 and q[-1] / med < 1.25)
        wide = [n for n, h, ar, ink in rows if h * ar > 46.01]
        check('no logo wider than about half the card', not wide, wide)
        sb = {n: h * h * ar * ink for n, h, ar, ink in rows if n in ('Indian Bank', 'State Bank of India')}
        check(f'SBI and Indian Bank look the same size: {sb}', len(sb) == 2 and 0.8 < sb['State Bank of India'] / sb['Indian Bank'] < 1.25)
        tops = await pg.evaluate("[...document.querySelectorAll('#wStack .wcard')].map(c => { const l = c.querySelector('.pf-logo'); if (!l) return null; let y = 0, e = l; while (e && e !== c) { y += e.offsetTop; e = e.offsetParent; } return [c.classList.contains('back') ? 'back' : 'front', Math.round(y / c.offsetWidth * 1000) / 10]; })")
        # tucked-behind cards show only a strip, so their logo row sits higher – the same for every bank
        back = [y for k, y in tops if k == 'back']; front = [y for k, y in tops if k == 'front']
        check(f'every bank\'s logo starts the same distance from the top (% of card width): {tops}', len(tops) == 4 and max(back) - min(back) < 0.3 and len(front) == 1 and abs(front[0] - 6.5) < 0.3)
        # and each bank in front: same place
        fr = []
        for i in range(4):
            await pg.evaluate(f"localStorage.setItem('sc.wsel', 'in:a{i}'); window.__core.renderAll()"); await pg.wait_for_timeout(250)
            fr += await pg.evaluate("[...document.querySelectorAll('#wStack .wcard.sel')].map(c => { const l = c.querySelector('.pf-logo'); let y = 0, e = l; while (e && e !== c) { y += e.offsetTop; e = e.offsetParent; } return Math.round(y / c.offsetWidth * 1000) / 10; })")
        check(f'each bank\'s card in front: logo at the same place: {fr}', len(fr) == 4 and max(fr) - min(fr) < 0.3)
        check(f'no page errors {errs[:3]}', not errs)
        await b.close()
    print('\n' + ('ALL PASSED' if not fails else f'{fails} FAILED')); raise SystemExit(1 if fails else 0)
asyncio.run(main())
