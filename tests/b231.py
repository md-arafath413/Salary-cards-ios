"""Build 231: one trend chart (app.js ui.trend) for Insight and the budget pages. Made-up data only.
1. Insight shows the months up to this one, starting with the first month that has any money (no zeros drawn before),
   the picked month marked, its amount on the chart. The amounts on the chart are the page's own (C.tally) for each month.
2. Tapping a month opens it and the chart stays where it is; the legend switches between Went out and Came in.
3. Year draws the year's months; tapping one opens that month.
4. The chart for the budget pages has the plan as a dashed line; a month below zero is drawn; Hide Amounts hides the figures.
5. The old bar chart and the unused short-number helpers are gone. No page errors."""
import json, asyncio, pathlib, re
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
src = (ROOT / 'tests' / 'consistency.py').read_text(); ns = {}; exec(src[:src.index('\nasync def main')], ns); DATA = ns['DATA']

async def main():
    fails = 0
    def ok(m, c, *x):
        nonlocal fails; print(('OK  ' if c else 'FAIL') + ' ' + m, *[json.dumps(v)[:300] for v in x] if not c else ''); fails += 0 if c else 1
    code = {f: (ROOT / f).read_text() for f in ('app.js', 'budui.js', 'india.js', 'insight.js')}
    ok('the old bars and the unused short-number helpers are gone', 'bu-track' not in code['budui.js'] and not re.search(r'\bconst sh = ', code['budui.js'])
       and 'fmtK' not in code['app.js'] and 'shortNum' not in code['app.js'] + code['india.js'] and 'fRk' not in code['india.js'])
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});localStorage.setItem('sc.hide','0');sessionStorage.s=1}}")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3500)
        E = pg.evaluate
        await E("window.__core.openInsight('accounts')"); await pg.wait_for_timeout(500)
        st = lambda: E("""() => { const t = [...document.querySelectorAll('.ins-trend .tr-svg text')].map(e => e.textContent);
          return { labels: t.filter(x => /^[A-Z][a-z]{2}$/.test(x)), tip: t.find(x => /\\d/.test(x)) || '', period: document.querySelector('.ins-nav span').textContent,
            cur: [...document.querySelectorAll('.tr-hit')].findIndex(h => h.getAttribute('aria-current')), keys: [...document.querySelectorAll('.tr-key')].map(k => [k.textContent.trim(), k.getAttribute('aria-pressed')]),
            out: document.querySelector('.ins-kept .ins-io') ? document.querySelector('.ins-kept .ins-io').textContent : '' }; }""")
        first = await E("window.__core.actItems().filter(x => x.cur === 'AED' && !String(x.k || '').startsWith('w:')).reduce((a, x) => x.d < a ? x.d : a, '9999').slice(0, 7)")
        r = await st()
        months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
        ok('Month: the chart starts at the first month with money and ends at this one, which is marked', r['labels'] and r['labels'][0] == months[int(first[5:7]) - 1] and r['cur'] == len(r['labels']) - 1, r, first)
        # each month's amount on the chart is what the page itself counts for that month
        bad = []
        for i, lab in enumerate(r['labels']):
            await pg.click(f'.tr-hit >> nth={i}'); await pg.wait_for_timeout(250)
            s2 = await st()
            outs = re.findall(r'Out\s*AED\s*([\d,]+)', s2['out'])
            if not outs or s2['tip'].replace('AED', '').replace(',', '').strip() != outs[0].replace(',', '') or s2['labels'] != r['labels'] or s2['cur'] != i or not s2['period'].startswith(lab): bad.append([i, s2])
        ok('tapping each month opens it, the chart stays put, and its amount matches the page', not bad, bad)
        await pg.click('[data-insline="i"]'); await pg.wait_for_timeout(250); r2 = await st()
        ok('the legend switches the line to Came in', [k[1] for k in r2['keys']] == ['false', 'true'], r2['keys'])
        await pg.click('[data-insline="o"]'); await pg.click('[data-insp="y"]'); await pg.wait_for_timeout(300); r3 = await st()
        ok('Year: the year\'s months from the first with money, none picked', r3['labels'][0] == months[int(first[5:7]) - 1] and r3['cur'] == -1 and r3['labels'][-1] in months, r3)
        await pg.click('.tr-hit >> nth=0'); await pg.wait_for_timeout(300); r4 = await st()
        ok('tapping a month in Year opens that month', r4['period'].startswith(r3['labels'][0]) and await E("document.querySelector('[data-insp=\"m\"]').getAttribute('aria-checked')") == 'true', r4)
        # the chart for budgets: a plan line, a month below zero, hidden amounts
        r5 = await E("""() => { const C = window.__core, h = C.ui.trend({ labels: ['Jul', 'Aug', 'Sep'], a: [500, -200, 300], level: 400, sel: 2, cur: 'AED', label: 'By month' });
          const d = document.createElement('div'); d.innerHTML = h; const svg = d.querySelector('svg'), vb = svg.viewBox.baseVal, line = svg.querySelector('line');
          const ys = [...svg.querySelectorAll('path')].map(p => p.getAttribute('d')).join(' ').match(/-?[\\d.]+,-?[\\d.]+/g).map(x => +x.split(',')[1]);
          return { plan: !!line && line.getAttribute('stroke-dasharray') === '4 5', inside: ys.every(y => y >= 0 && y <= vb.height), tip: [...svg.querySelectorAll('text')].map(t => t.textContent)[0], one: C.ui.trend({ labels: ['Jul'], a: [1] }) }; }""")
        ok('budget chart: the plan is a dashed line, a month below zero stays on the chart, one month draws nothing', r5['plan'] and r5['inside'] and r5['one'] == '', r5)
        await E("document.getElementById('hideAmt').click()"); await pg.wait_for_timeout(200)
        r6 = await E("[...document.querySelectorAll('.ins-trend .tr-svg text')].map(t => t.textContent).filter(x => /AED/.test(x)).concat(window.__core.ui.trend({ labels: ['a', 'b'], a: [1, 2], sel: 1, cur: 'AED' }).match(/AED[^<]*/g))")
        ok('Hide Amounts hides the figures on the chart', r6 and all('•' in x and not re.search(r'\d', x) for x in r6), r6)
        ok('no page errors', not errs, errs)
        await ctx.close()
    print('\n' + ('All checks passed' if not fails else f'{fails} check(s) failed'))

asyncio.run(main())
