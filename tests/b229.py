"""Build 229: one scroll edge and one round button. Made-up data only.
1. Scrolled on Accounts and Activity, the bars that stay at the top (top bar, country switch) paint nothing of their own:
   one scroll edge (body::after) reaches just past the lowest stuck bar and is painted with the page glow over the page colour.
   At the top of a page the edge only sits behind the clock.
2. Content scrolling under the bars is hidden (the pixel under the country switch matches the glow, not the card behind).
3. Every round icon button has the same look; a button beside a country pill is exactly the pill's height and lines up with it;
   Cards on Home keeps its ice-blue ring.
4. The bank icon (.bi) has one size."""
import json, asyncio, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
src = (ROOT / 'tests' / 'consistency.py').read_text(); ns = {}; exec(src[:src.index('\nasync def main')], ns); DATA = ns['DATA']

async def main():
    fails = 0
    def ok(m, c, *x):
        nonlocal fails; print(('OK  ' if c else 'FAIL') + ' ' + m, *[json.dumps(v)[:300] for v in x] if not c else ''); fails += 0 if c else 1
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for theme in ('dark', 'light'):
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
            await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
            await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});localStorage.setItem('sc.appearance','{theme}');sessionStorage.s=1}}")
            pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3500)
            for v, bar in (('accounts', '.acc-top'), ('activity', '.act-top')):
                await pg.evaluate(f"window.__core.show('{v}')"); await pg.wait_for_timeout(300)
                top = await pg.evaluate("() => { const a = getComputedStyle(document.body, '::after'); return { h: parseFloat(a.height), scrolled: document.documentElement.classList.contains('scrolled') }; }")
                ok(f'{theme} {v}: at the top the edge only covers the clock', not top['scrolled'] and top['h'] <= 60, top)
                await pg.evaluate("scrollTo(0, 600)"); await pg.wait_for_timeout(400)
                r = await pg.evaluate(f"""() => {{ const bar = [...document.querySelectorAll('{bar}')].find(e => e.offsetParent), nav = document.getElementById('nav'), a = getComputedStyle(document.body, '::after');
                  const none = e => {{ const s = getComputedStyle(e); return s.backgroundColor === 'rgba(0, 0, 0, 0)' && s.backgroundImage === 'none' && s.backdropFilter === 'none'; }};
                  const rb = bar.getBoundingClientRect();
                  return {{ barClear: none(bar), navClear: none(nav), stuck: Math.abs(rb.top - nav.getBoundingClientRect().bottom) <= 2, edge: parseFloat(a.height), barBottom: rb.bottom,
                    glow: a.backgroundImage.startsWith('radial-gradient'), z: +a.zIndex, barZ: +getComputedStyle(bar).zIndex }}; }}""")
                ok(f'{theme} {v}: scrolled, the bars paint nothing of their own', r['barClear'] and r['navClear'], r)
                ok(f'{theme} {v}: the country bar is stuck under the top bar', r['stuck'], r)
                ok(f'{theme} {v}: one edge, painted with the glow, reaches past the lowest bar and sits under it', r['glow'] and r['barBottom'] + 20 <= r['edge'] <= r['barBottom'] + 28 and r['z'] < r['barZ'], r)
                # what shows just under the pill is the page, not the card scrolling behind it
                shot = await pg.screenshot(clip={'x': 2, 'y': r['barBottom'] - 4, 'width': 2, 'height': 2})
                from PIL import Image; import io
                px = Image.open(io.BytesIO(shot)).convert('RGB').getpixel((0, 0))
                await pg.evaluate("document.body.classList.add('t229')"); await pg.add_style_tag(content='.t229 .wrap{visibility:hidden}')
                bare = Image.open(io.BytesIO(await pg.screenshot(clip={'x': 2, 'y': r['barBottom'] - 4, 'width': 2, 'height': 2}))).convert('RGB').getpixel((0, 0))
                await pg.evaluate("document.body.classList.remove('t229')")
                ok(f'{theme} {v}: under the bar only the page glow shows (nothing scrolling behind)', max(abs(a - b) for a, b in zip(px, bare)) <= 3, px, bare)
                await pg.evaluate("scrollTo(0, 0)"); await pg.wait_for_timeout(200)
            # round buttons
            looks = await pg.evaluate("""async () => { const C = window.__core, out = {};
              const look = e => { const s = getComputedStyle(e); return [s.backgroundColor, s.borderRadius, s.backdropFilter].join('|'); };
              C.show('accounts'); await new Promise(r => setTimeout(r, 200));
              const pill = document.querySelector('.acc-top .gsw').getBoundingClientRect();
              out.acc = [...document.querySelectorAll('.acc-top .ib')].map(e => { const r = e.getBoundingClientRect(); return { look: look(e), h: Math.round(r.height), w: Math.round(r.width), mid: Math.round(r.top + r.height / 2), ring: getComputedStyle(e).boxShadow.includes('159, 208, 255') }; });
              out.accPill = { h: Math.round(pill.height), mid: Math.round(pill.top + pill.height / 2) };
              C.show('activity'); await new Promise(r => setTimeout(r, 200));
              const f = document.getElementById('actFilt').getBoundingClientRect(), sg = document.getElementById('actSeg').getBoundingClientRect();
              out.filt = { look: look(document.getElementById('actFilt')), h: Math.round(f.height), w: Math.round(f.width), mid: Math.round(f.top + f.height / 2) };
              out.seg = { h: Math.round(sg.height), mid: Math.round(sg.top + sg.height / 2) };
              C.show('reminders'); await new Promise(r => setTimeout(r, 200));
              out.rem = [...document.querySelectorAll('.rem-ic')].filter(e => e.offsetParent).slice(0, 1).map(e => ({ look: look(e), h: Math.round(e.getBoundingClientRect().height) }));
              out.nav = [...document.querySelectorAll('.nav .ib')].filter(e => e.offsetParent).slice(0, 1).map(e => ({ look: look(e), h: Math.round(e.getBoundingClientRect().height) }));
              return out; }""")
            all_looks = {x['look'] for x in looks['acc'] + [looks['filt']] + looks['rem'] + looks['nav']}
            ok(f'{theme}: every round button has the same look', len(all_looks) == 1, looks)
            ok(f'{theme}: buttons beside a pill are the pill\'s height, round, and line up with it',
               all(x['h'] == looks['accPill']['h'] == x['w'] and abs(x['mid'] - looks['accPill']['mid']) <= 1 for x in looks['acc'])
               and looks['filt']['h'] == looks['seg']['h'] == looks['filt']['w'] and abs(looks['filt']['mid'] - looks['seg']['mid']) <= 1, looks)
            ok(f'{theme}: Cards on Home keeps its ring, the other buttons have none', [x['ring'] for x in looks['acc']] == [True, False], looks['acc'])
            ok(f'{theme}: small buttons in a row are 40, the top bar\'s are 44', all(x['h'] == 40 for x in looks['rem']) and all(x['h'] == 44 for x in looks['nav']), looks)
            bi = await pg.evaluate("() => { const e = document.createElement('span'); e.className = 'bi'; document.body.append(e); const s = getComputedStyle(e); const r = [s.width, s.height]; e.remove(); return r; }")
            ok(f'{theme}: the bank icon has one size', bi == ['44px', '44px'], bi)
            ok(f'{theme}: no page errors', not errs, errs)
            await ctx.close()
    print('\n' + ('All checks passed' if not fails else f'{fails} check(s) failed'))

asyncio.run(main())
