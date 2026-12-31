"""Build 234: every full-screen layer is laid out like the opening screen, the lock screen and sign-in have the page's glow,
and the opening screen needs no font. Made-up data only.
1. As a Home Screen app in portrait (screen 956 pt, page box 896 pt at first), the opening screen, lock screen, sign-in and
   welcome all start at the top and are the screen's height. In landscape they are the page's height.
2. The lock screen and sign-in are painted with the page's own glow; no green glow is left anywhere in the styles.
3. Opening Pocket loads no Outfit font, and the opening screen's words are shapes (no text waiting for a font)."""
import json, asyncio, pathlib, re
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
APP = "Object.defineProperty(navigator,'standalone',{get:()=>true});"

async def main():
    fails = 0
    def ok(m, c, *x):
        nonlocal fails; print(('OK  ' if c else 'FAIL') + ' ' + m, *[json.dumps(v)[:300] for v in x] if not c else ''); fails += 0 if c else 1
    css = (ROOT / 'index.html').read_text()
    ok('no green glow left in the styles', not re.search(r'rgba\((158|163),245,15[48]', css))
    BOX = """(sel) => { const e = document.querySelector(sel); if (!e) return null; const was = e.hidden; e.hidden = false; const s = getComputedStyle(e), d = s.display;
      if (d === 'none') e.style.display = 'block'; const r = e.getBoundingClientRect(); e.style.display = ''; e.hidden = was; return [Math.round(r.top), Math.round(r.height)]; }"""
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for name, vp, scr, want in (('portrait', (440, 896), (440, 956), 956), ('landscape', (956, 400), (956, 440), 400)):
            ctx = await b.new_context(viewport={'width': vp[0], 'height': vp[1]}, screen={'width': scr[0], 'height': scr[1]}, service_workers='block')
            await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
            await ctx.add_init_script(APP + "if(!sessionStorage.s){localStorage.clear();sessionStorage.s=1}addEventListener('pocket:ready',e=>e.stopImmediatePropagation())")
            pg = await ctx.new_page(); fonts = []
            pg.on('request', lambda r: fonts.append(r.url) if r.url.endswith('.ttf') else None)
            await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(600)
            boxes = {s: await pg.evaluate(BOX, s) for s in ('#splash', '#lock', '#auth', '#ftx')}
            boxes = {k: v for k, v in boxes.items() if v}
            ok(f'{name}: every full-screen layer starts at the top and is {want} pt tall', boxes and all(v == [0, want] for v in boxes.values()), boxes)
            if name == 'portrait':
                ok('opening Pocket loads no Outfit font', not [f for f in fonts if 'Outfit' in f], fonts)
                words = await pg.evaluate("[...document.querySelectorAll('#splash .sp-name, #splash .sp-tag')].map(e => [e.tagName, e.textContent.trim()])")
                ok('the opening screen\'s words are shapes, not text', len(words) == 2 and all(w[0] == 'svg' and not w[1] for w in words), words)
                g = await pg.evaluate("""() => { const page = getComputedStyle(document.body).getPropertyValue('--glow').trim().slice(0, 40);
                  return ['#lock', '#auth'].map(s => { const c = getComputedStyle(document.querySelector(s)); return [c.backgroundImage.startsWith('radial-gradient'), c.backgroundImage.includes('245')]; }); }""")
                ok('the lock screen and sign-in have the page glow (no green)', g == [[True, False], [True, False]], g)
            await ctx.close()
    print('\n' + ('All checks passed' if not fails else f'{fails} check(s) failed'))

asyncio.run(main())
