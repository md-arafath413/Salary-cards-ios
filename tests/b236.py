"""Build 236: a row with no icon gives the name the room (the Manage / Close sheet squeezed names into the 48 pt icon
column), and a sheet opens with focus on itself, not a ring on its first button. Made-up data only.
Run with the repo on localhost:8765."""
import asyncio
from playwright.async_api import async_playwright

async def main():
    fails = 0
    def check(name, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(service_workers='block', viewport={'width': 390, 'height': 844})
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script("if(!sessionStorage.s){localStorage.clear();localStorage.setItem('sc.ftx.welcome','1');sessionStorage.s=1}")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(2500)
        r = await pg.evaluate("""() => {
          const d = document.getElementById('acctInfoDlg'), body = d.querySelector('.sheet-in'), first = d.querySelector('button');
          d.showModal();
          const focus = document.activeElement === d, ring = first ? getComputedStyle(first).outlineStyle : 'none';
          body.insertAdjacentHTML('beforeend', '<div class="card" id="t236"><div class="mrow"><span class="mt"><b>Test Bank Current account</b><span>Bank</span></span><button type="button" class="ghost small">Close</button></div>'
            + '<div class="mrow"><span class="mic">T</span><span class="mt"><b>Test Bank Credit card</b></span><button type="button" class="ghost small">Close</button></div></div>');
          const [a, c] = document.querySelectorAll('#t236 .mrow'), w = e => Math.round(e.getBoundingClientRect().width), h = e => Math.round(e.getBoundingClientRect().height);
          const out = { focus, ring, nameW: w(a.querySelector('.mt b')), nameH: h(a.querySelector('.mt b')), btnW: w(a.querySelector('button')), rowW: w(a),
                        iconCol: w(c.querySelector('.mic')), iconNameW: w(c.querySelector('.mt')) };
          document.getElementById('t236').remove(); d.close(); return out; }""")
        check('a sheet opens with focus on the sheet, not its first button', r['focus'] and r['ring'] == 'none', r)
        check('a row with no icon: the name takes the width (one line)', r['nameW'] > r['rowW'] * 0.5 and r['nameH'] < 30, r)
        check('…and the button keeps its own size', r['btnW'] < r['rowW'] * 0.35, r)
        check('a row with an icon keeps the 48 pt icon column', r['iconCol'] == 48 and r['iconNameW'] > 100, r)
        check('no page errors', not errs, errs)
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED')
    raise SystemExit(1 if fails else 0)

asyncio.run(main())
