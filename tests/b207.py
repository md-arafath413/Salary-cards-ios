"""Build 207, made-up data: the opening.
iPhone's launch picture and Pocket's opening screen are the same picture (no second logo, no jump); the opening screen
has no fade-in or grow; it leaves once Home is drawn, not after a fixed wait; Home shows the saved name before sign-in
has loaded from the internet. Run: python3 tests/b207.py"""
import asyncio, json, pathlib, io
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
ROOT = pathlib.Path(__file__).resolve().parent.parent
src = (ROOT / 'tests' / 'consistency.py').read_text(); ns = {}; exec(src[:src.index('async def main')], ns); DATA = ns['DATA']
async def main():
    fails = 0
    def check(n, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', n, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        # 1. the launch picture is the opening screen (largest iPhone, 440 × 956 at 3×)
        ctx = await b.new_context(viewport={'width': 440, 'height': 956}, device_scale_factor=3, service_workers='block')
        await ctx.add_init_script("addEventListener('pocket:ready', e => e.stopImmediatePropagation())")  # keep the opening screen up to photograph it
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        pg = await ctx.new_page(); await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(800)
        anim = await pg.evaluate("[...document.querySelectorAll('#splash, #splash *')].map(e => getComputedStyle(e).animationName).filter(a => a && a !== 'none')")
        check(f'the opening screen does not fade in or grow: {anim}', not anim, anim)
        # the logo and (since build 234) its words are drawings in the page: no picture or font file to wait for
        logo = await pg.evaluate("[document.querySelectorAll('#splash .sp-mark svg').length, document.querySelectorAll('#splash img').length, [...document.querySelectorAll('#splash .sp-name, #splash .sp-tag')].every(e => e.tagName === 'svg')]")
        check(f'the opening logo and words are drawn in the page, no file to wait for: {logo}', logo == [1, 0, True], logo)
        await pg.evaluate("document.body.style.visibility='hidden'; const s=document.getElementById('splash'); s.style.visibility='visible'; s.classList.remove('out'); s.style.transition='none'")
        shot = Image.open(io.BytesIO(await pg.screenshot())).convert('RGB'); launch = Image.open(ROOT / 'launch' / '1320x2868.png').convert('RGB')
        d = ImageChops.difference(shot, launch).convert('L').point(lambda v: 255 if v > 40 else 0)
        box = d.getbbox(); share = sum(d.histogram()[255:]) / (1320 * 2868)
        check(f'launch picture = opening screen (only text smoothing may differ): {box} {share:.5f}', shot.size == launch.size and share < 0.003, (box, share))
        await ctx.close()
        # 2. it leaves when Home is drawn; 3. the saved name is there before sign-in loads (sign-in can't load here)
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        # what Home holds at the moment the opening screen is told to go: every part of Home must be drawn by then
        await ctx.add_init_script("addEventListener('pocket:ready', () => { window.__readyAt = performance.now(); window.__atReady = { name: (document.getElementById('hubName') || {}).textContent, net: document.querySelectorAll('#hubSum button').length, cards: document.querySelectorAll('#v-hub .pface').length }; }, { once: true })")
        await ctx.add_init_script("if(!sessionStorage.s){localStorage.clear();localStorage.setItem('sc.user','u-test');localStorage.setItem('sc.profile.u-test',JSON.stringify({acct:{name:'Sam Rivers',email:'sam@example.com',photo:''}}));localStorage.setItem('salaryCards',"+json.dumps(json.dumps(DATA))+");sessionStorage.s=1}")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html')
        await pg.wait_for_timeout(3000)
        t = await pg.evaluate("[window.__readyAt ? 'ready' : 'none', Math.round(window.__readyAt || 0)]")
        gone = await pg.evaluate("!document.getElementById('splash')")
        check(f'Home drawn → the opening screen goes ({t[0]})', t[0] == 'ready' and gone, t)
        at = await pg.evaluate("window.__atReady")
        check(f'when the opening screen goes, Home is whole (name, net worth, cards): {at}', at and at['name'] == 'Sam' and at['net'] > 0 and at['cards'] > 0, at)
        name = await pg.evaluate("document.getElementById('hubName').textContent")
        av = await pg.evaluate("(document.querySelector('[data-avatar]') || {}).innerText || ''")
        check(f'Home has the saved name and initials before sign-in loads: {name} {av}', name == 'Sam' and av.strip() == 'SR', (name, av))
        check('no page errors', not errs, errs)
        # 4. from the Home Screen the page box can start shorter than the screen. Measured on his iPhone (31 Dec recording):
        #    it starts at the top and is 60 pt short at the bottom (not below the status bar, as this check first assumed).
        #    The logo must still be on the launch picture's row (410 pt from the top of the screen).
        ctx = await b.new_context(viewport={'width': 440, 'height': 896}, screen={'width': 440, 'height': 956}, service_workers='block')
        await ctx.add_init_script("Object.defineProperty(navigator, 'standalone', { value: true }); addEventListener('pocket:ready', e => e.stopImmediatePropagation())")
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        pg = await ctx.new_page(); await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(500)
        top = await pg.evaluate("Math.round(document.querySelector('#splash .sp-mark').getBoundingClientRect().top)")
        check(f'in a page box 60 pt short at the bottom the logo is on the launch picture\'s row (410 pt): {top}', abs(top - 410) <= 1, top)
        await ctx.close()
        await b.close()
    print(f'{fails} failed'); raise SystemExit(1 if fails else 0)
asyncio.run(main())
