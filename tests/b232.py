"""Build 232: the opening screen goes in two steps. Frame by frame from the moment it starts to go:
1. The mark and words are gone (under 5% visible) while the dark screen still covers Home (over 90%).
2. The dark screen is gone by about 400 ms, as before, and the opening screen is then removed.
3. With reduced motion there is no fade: both are gone at once."""
import json, asyncio
from playwright.async_api import async_playwright
REC = """(() => { const out = window.__sp = []; let t0 = 0;
  new MutationObserver(() => { const el = document.getElementById('splash');
    if (el && el.classList.contains('out') && !t0) { t0 = performance.now();
      const tick = () => { const e = document.getElementById('splash'); if (!e) { out.push([Math.round(performance.now() - t0), -1, -1]); return; }
        out.push([Math.round(performance.now() - t0), +getComputedStyle(e).opacity, +getComputedStyle(e.querySelector('.sp-in')).opacity]); requestAnimationFrame(tick); };
      tick(); } }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] }); })();"""

async def main():
    fails = 0
    def ok(m, c, *x):
        nonlocal fails; print(('OK  ' if c else 'FAIL') + ' ' + m, *[json.dumps(v)[:400] for v in x] if not c else ''); fails += 0 if c else 1
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for motion in ('no-preference', 'reduce'):
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', reduced_motion=motion)
            await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
            await ctx.add_init_script("if(!sessionStorage.s){localStorage.clear();sessionStorage.s=1}" + REC)
            pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(5000)
            F = await pg.evaluate("window.__sp")
            live = [f for f in F if f[1] >= 0]
            gone = next((f[0] for f in F if f[1] < 0), None)
            if motion == 'no-preference':
                words_out = next((f for f in live if f[2] < 0.05), None)
                ok('the mark and words go first, while the dark screen still covers Home', words_out and words_out[1] > 0.9 and words_out[0] <= 200, words_out, F[:12])
                ok('the words never show over a fading screen', all(f[2] < 0.05 for f in live if f[1] < 0.9), [f for f in live if f[1] < 0.9 and f[2] >= 0.05][:5])
                ok('the dark screen is gone by about 400 ms and then removed', gone is not None and gone <= 520 and all(f[1] < 0.05 for f in live if f[0] >= 400), gone, F[-6:])
            else:
                ok('reduced motion: both gone at once, no fade', live and all(f[1] == 0 and f[2] == 0 for f in live), live[:4])
            ok(f'{motion}: no page errors', not errs, errs)
            await ctx.close()
    print('\n' + ('All checks passed' if not fails else f'{fails} check(s) failed'))

asyncio.run(main())
