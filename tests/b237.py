"""Build 237: the notice bar (#toast) is fully off the screen when hidden, at any status-bar height, and can't be
tapped; it still slides in. The iPhone's status bar is emulated by setting the safe-area top on the page.
Run with the repo on localhost:8765."""
import asyncio
from playwright.async_api import async_playwright

async def main():
    fails = 0
    def check(name, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(service_workers='block', viewport={'width': 440, 'height': 956})
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script("if(!sessionStorage.s){localStorage.clear();localStorage.setItem('sc.ftx.welcome','1');sessionStorage.s=1}")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(2500)
        for sa in (0, 47, 59, 62):
            # stand-in for env(safe-area-inset-top): the same rule with a fixed status-bar height, two lines of text
            r = await pg.evaluate("""async sa => {
              const t = document.getElementById('toast'); t.classList.remove('on');
              document.getElementById('toastT').textContent = 'A reminder with a longer title that wraps onto two lines';
              const css = [...document.styleSheets].flatMap(s => { try { return [...s.cssRules]; } catch (e) { return []; } })
                .filter(r => r.selectorText === '.toast').map(r => r.style.transform).pop();
              t.style.top = (sa + 8) + 'px'; t.style.transform = css.replaceAll('env(safe-area-inset-top)', sa + 'px'); t.style.transition = 'none';
              await new Promise(r => setTimeout(r, 50));
              const box = t.getBoundingClientRect(), vis = getComputedStyle(t).visibility;
              const hit = document.elementFromPoint(220, Math.max(1, sa / 2));
              t.style.top = t.style.transform = t.style.transition = '';
              return { bottom: Math.round(box.bottom), h: Math.round(box.height), vis, hit: hit === t || t.contains(hit) };
            }""", sa)
            check(f'status bar {sa} pt: the hidden bar ends above the screen (with its shadow)', r['bottom'] + 40 <= 0, r)
            check(f'status bar {sa} pt: hidden bar is not shown or tappable', r['vis'] == 'hidden' and not r['hit'], r)
        await pg.evaluate("() => document.getElementById('toast').classList.add('on')"); await pg.wait_for_timeout(700)
        r = await pg.evaluate("() => { const t = document.getElementById('toast'), b = t.getBoundingClientRect(); return { top: Math.round(b.top), vis: getComputedStyle(t).visibility }; }")
        check('it still slides in below the status bar', r['top'] == 8 and r['vis'] == 'visible', r)
        await pg.evaluate("() => document.getElementById('toast').classList.remove('on')"); await pg.wait_for_timeout(200)
        v = await pg.evaluate("() => getComputedStyle(document.getElementById('toast')).visibility")
        check('it stays visible while sliding away', v == 'visible', v)
        check('no page errors', not errs, errs)
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED')
    raise SystemExit(1 if fails else 0)

asyncio.run(main())
