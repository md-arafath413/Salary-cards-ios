"""Build 244, made-up data: every page of Pocket, signed in with data and as a new user, is checked for the layout faults
that reached the phone once: an icon with no size (drawn 300px wide), a settings row drawn as a big button, a page shorter
than the screen (on iPhone that lifts the bottom bar), and another page's top-bar buttons. The family page is checked in b212.
Run with the repo on localhost:8765."""
import json, asyncio, pathlib, os
from playwright.async_api import async_playwright
from today import pin
src = pathlib.Path(__file__).with_name('consistency.py').read_text(); ns = {}; exec(src[:src.index('\nasync def main')], ns); DATA = ns['DATA']
DATA['settings'].setdefault('passes', [])
HERE = os.path.dirname(os.path.abspath(__file__)); g = {}; exec(open(os.path.join(HERE, 'b239.py')).read().split('async def main')[0], g)
FB, MODS = g['FB'], g['MODS']  # a stand-in Firebase: both runs are signed in (a new user = signed in, nothing added yet)
EMPTY = {'tx': [], 'settings': {'rules': {}, 'imports': [], 'plans': [], 'cards': [], 'passes': []}, 'dom': {'accounts': [], 'deposits': [], 'loans': [], 'rules': {}, 'imports': []}, 'dtx': []}
PROBE = """() => {
  const big = [...document.querySelectorAll('svg.i')].filter(s => s.getClientRects().length && s.closest('section:not([hidden]),header,nav,.nav')).map(s => s.getBoundingClientRect()).filter(r => r.width > 48 || r.height > 48).length;
  const pill = [...document.querySelectorAll('.set-row')].filter(b => b.getClientRects().length).filter(b => { const c = getComputedStyle(b); return c.backgroundColor !== 'rgba(0, 0, 0, 0)' && c.backgroundColor !== 'transparent'; }).length;
  const w = document.querySelector('.wrap'), short = !w || w.getBoundingClientRect().height < innerHeight;
  const acts = [...document.querySelectorAll('#navActs > *')].length;
  return { big, pill, short, acts };
}"""
async def run(p, data, who, check):
    b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
    await pin(ctx)
    async def fb(r):
        m = FB.match(r.request.url)
        await r.fulfill(status=200, content_type='text/javascript', body=MODS[m.group(1)]) if m else await r.abort()
    await ctx.route(lambda u: not u.startswith('http://localhost'), fb)
    await ctx.add_init_script(f"window.__fb = {{ user: {{ uid: 'u1', email: 'owner@example.com' }}, db: {{}} }}; if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('sc.ftx.welcome','1');localStorage.setItem('sc.hide','0');" + f"localStorage.setItem('salaryCards',{json.dumps(json.dumps(data))});" + "sessionStorage.s=1}")
    pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
    E = pg.evaluate
    await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');document.querySelectorAll('.ftx').forEach(x=>x.remove())")
    views = await E("window.__core.VIEWS.slice()")
    bad = []
    for v in views:
        await E(f"window.__core.show('{v}')"); await pg.wait_for_timeout(150)
        r = await E(PROBE)
        if r['big'] or r['pill'] or r['short']: bad.append((v, r))
    check(f'{who}: every page ({len(views)}): icons icon-sized, settings rows as rows, at least a screen tall', not bad, bad[:6])
    # top-bar buttons belong to their page only
    await E("window.__core.show('docs')"); await pg.wait_for_timeout(300)
    d = await E("[!!document.querySelector('#navActs [data-cdedit]'), !!document.querySelector('#navActs [data-cdadd]'), !!document.querySelector('#v-docs [data-cdadd]')]")
    check(f'{who}: Cards & documents has edit and add in the top bar (not in the page)', d == [True, True, False], d)
    await E("document.querySelector('#navActs [data-cdadd]').click()"); await pg.wait_for_timeout(500)
    check(f'{who}: tapping the top-bar + opens the add form', await E("(d => !!d && d.open)(document.getElementById('pkSheet'))"))
    await E("document.getElementById('pkSheet').open && document.getElementById('pkSheet').close()"); await pg.wait_for_timeout(200)
    await E("window.__core.show('hub')"); await pg.wait_for_timeout(200)
    check(f'{who}: Home shows no other page’s top-bar buttons', await E("!document.querySelector('#navActs [data-cdadd], #navActs #navMore')"))
    check(f'{who}: no page errors', not errs, errs[:3])
    await b.close()
async def main():
    fails = 0
    def check(name, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name, '' if ok else got)
    async with async_playwright() as p:
        await run(p, DATA, 'signed in with data', check)
        await run(p, EMPTY, 'new user', check)
    print('ALL OK' if not fails else f'{fails} FAILED'); return fails
if __name__ == '__main__': raise SystemExit(asyncio.run(main()))
