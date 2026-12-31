"""Build 199, made-up data: the Pocket look, done once for every page.
Even 12px gaps between cards; every transaction its own rounded card; money shows faded decimals; a page about one
card or bank takes its colour (ice blue elsewhere); Today / Yesterday headings; a filter button on Activity; account rows
name the product only (the logo shows the bank); Pocket's own words are in sentence case.
Run: python3 tests/b199.py"""
import json, asyncio, datetime, re
from playwright.async_api import async_playwright
# the page runs on Dubai time, whatever the test machine's clock
from today import pin, TODAY as _TODAY  # the tests' one fixed today (Dubai date), the same the browser runs on
T = _TODAY.date(); Y = T - datetime.timedelta(days=1)
src = "Emirates NBD Current Account ••1111"
def t(i, date, desc, amt, cat): return {"id": f"x{i}", "date": date.isoformat(), "desc": desc, "amount": amt, "balance": 9000.5, "cat": cat, "src": src, "key": desc}
TX = [t(1, T, "TEST MARKET", -12.5, "groceries"), t(2, Y, "TEST TAXI", -30.25, "transport"), t(3, T.replace(day=1), "SALARY", 9000, "salary")]
DATA = {"tx": TX, "settings": {"rules": {}, "imports": [], "cards": [], "region": "AE"},
        "dom": {"accounts": [], "deposits": [], "loans": [], "rules": {}, "imports": []}, "dtx": []}
PAGES = ['hub', 'activity', 'cards', 'tabby', 'acc', 'budgets', 'd-budget', 'family', 'insight', 'statements', 'settings']
# names keep their own case: banks, brands, countries, currencies
NAMES = r"Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|ENBD|Emirates|NBD|Tabby|Tamara|Pocket|UAE|India|AED|INR|USD|EMIs?|PDF|Excel|Google|Apple|iPhone|Face|ID|Gold|Ayoob|SMS|NRE|NRO|FD|OK|AM|PM|[A-Z]{2,}|\d.*"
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
        await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');document.documentElement.classList.remove('hideamt');window.__core.renderAll()")
        gaps, title = {}, {}
        for v in PAGES:
            await E(f"window.__core.show('{v}')"); await pg.wait_for_timeout(450)
            gaps[v] = await E(f"""(() => {{ const s = document.getElementById('v-{v}'); if (!s) return [];
              return [...s.querySelectorAll(':is(.card,.hcard,.ucard)+:is(.card,.hcard,.ucard)')].filter(e => e.offsetParent && e.previousElementSibling.offsetParent)
                .map(e => Math.round(e.getBoundingClientRect().top - e.previousElementSibling.getBoundingClientRect().bottom)).filter(g => g < 12); }})()""")
            title[v] = await E(f"""(() => {{ const s = document.getElementById('v-{v}'); if (!s) return [];
              return [...s.querySelectorAll('h1,h2,h3,button,label,.sec-h,.hc-h,.bn b,.ws-head span,.bu-h')].filter(e => e.offsetParent && !e.closest('[data-noi18n],.tbx,.pface'))
                .map(e => (e.childNodes.length && [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.nodeValue).join(' ') || '').trim()).filter(Boolean); }})()""")
        check('every page: at least 12px between cards', not any(gaps.values()), {k: v for k, v in gaps.items() if v})
        bad = {}
        for v, L in title.items():
            for s in L:
                w = s.split()
                # a word right after a name starts the phrase ("ENBD Current account")
                if len(w) > 1 and any(re.fullmatch(r"[A-Z][a-z]+", x) and not re.fullmatch(NAMES, x) and not re.fullmatch(NAMES, w[i]) for i, x in enumerate(w[1:])): bad.setdefault(v, set()).add(s)
        check("Pocket's own words in sentence case", not bad, bad)
        await E("window.__core.show('activity')"); await pg.wait_for_timeout(400)
        r = await E("(() => { const x = document.querySelector('#v-activity .tbx'); const s = getComputedStyle(x); return [parseInt(s.borderTopLeftRadius), [...document.querySelectorAll('#v-activity .dayh')].map(e => e.textContent.trim())]; })()")
        check(f'Activity: each transaction its own rounded card; headings {r[1]}', r[0] >= 16 and 'Today' in r[1] and 'Yesterday' in r[1], r)
        f = await E("[document.getElementById('actMonth').hidden, (document.getElementById('actFilt').click(), document.getElementById('actMonth').hidden), document.getElementById('actFilt').getAttribute('aria-expanded')]")
        check(f'filter button opens the month picker {f}', f == [True, False, 'true'], f)
        await E("window.__core.show('hub')"); await pg.wait_for_timeout(500)
        dec = await E("[...document.querySelectorAll('#v-hub .dec')].map(e => e.textContent).slice(0, 3)")
        check(f'decimals are faded spans {dec}', dec and all(re.fullmatch(r"\.\d\d", x) for x in dec), dec)
        pc = await E("getComputedStyle(document.body).getPropertyValue('--pc').trim()")
        await E("window.__core.show('tabby')"); await pg.wait_for_timeout(500)
        pt = await E("getComputedStyle(document.body).getPropertyValue('--pc').trim()")
        check(f'page colour: ice on Home, Tabby green on Tabby ({pc} / {pt})', pc == '#8fc8f5' and '3ecf8e' in pt, [pc, pt])
        await E("window.__core.show('acc')"); await pg.wait_for_timeout(300); await E("window.__core.show('hub')"); await pg.wait_for_timeout(500)
        nm = await E("[...document.querySelectorAll('#v-hub .brow .bn b, #v-hub .bn b')].map(e => e.textContent.trim())")
        check(f'account rows name the product only {nm[:4]}', 'Current account' in nm and not any(x.startswith('ENBD ') for x in nm), nm)
        check('no page errors', not errs, errs)
        await b.close()
    print('ALL PASS' if not fails else f'{fails} FAILED'); return fails
raise SystemExit(asyncio.run(main()))
