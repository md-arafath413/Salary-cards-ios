"""Build 233: the opening screen matches iPhone's launch picture, and the phone's copy keeps saving after iPhone closes
the database connection. Made-up data only.
1. As on his iPhone (Home Screen app, screen 956 pt, page box 896 pt at first): the opening screen covers the whole screen
   and the logo's centre lands where the launch picture has it (the page laid out on a full 956 pt screen).
2. The measurement is kept for About › Developer, and says the two match.
3. iPhone closes the database connection: the next save reopens it and succeeds; no "storage is full" message.
4. A phone that really is full says so, and the real error is in the fault log; a later good save clears the message."""
import json, asyncio, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
src = (ROOT / 'tests' / 'consistency.py').read_text(); ns = {}; exec(src[:src.index('\nasync def main')], ns); DATA = ns['DATA']
APP = "Object.defineProperty(navigator,'standalone',{get:()=>true});Object.defineProperty(screen,'height',{get:()=>956});Object.defineProperty(screen,'width',{get:()=>440});"

async def main():
    fails = 0
    def ok(m, c, *x):
        nonlocal fails; print(('OK  ' if c else 'FAIL') + ' ' + m, *[json.dumps(v)[:300] for v in x] if not c else ''); fails += 0 if c else 1
    LOGO = "(() => { const e = document.getElementById('splash'); if (!e) return null; const m = e.querySelector('.sp-mark').getBoundingClientRect(), b = e.getBoundingClientRect(); return { logo: Math.round(m.top + m.height / 2), top: Math.round(b.top), h: Math.round(b.height) }; })()"
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        async def page(w, h, init='', data=True):
            ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block')
            await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
            seed = f"localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});" if data else ''
            await ctx.add_init_script(init + f"if(!sessionStorage.s){{localStorage.clear();{seed}sessionStorage.s=1}}"
                                      "addEventListener('pocket:ready',()=>{},{once:true});")
            pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            return ctx, pg, errs
        # the launch picture: the opening screen laid out on the full screen (what tools/launch.py photographs)
        ctx, pg, _ = await page(440, 956)
        await pg.route('**/splash.js', lambda r: r.fulfill(body='', content_type='text/javascript'))  # keep it on screen
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(300)
        launch = await pg.evaluate(LOGO); await ctx.close()
        # his iPhone: Home Screen app, the page box 60 pt short at the bottom
        ctx, pg, errs = await page(440, 896, APP)
        await pg.route('**/splash.js', lambda r: r.continue_())
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(80)
        got = await pg.evaluate(LOGO)
        ok('the opening screen covers the whole screen from the top', got and got['top'] == 0 and got['h'] == 956, got)
        ok('the logo lands where the launch picture has it', got and launch and abs(got['logo'] - launch['logo']) <= 1, got, launch)
        await pg.wait_for_timeout(3500)
        S = await pg.evaluate("JSON.parse(localStorage.getItem('sc.splash') || 'null')")
        ok('the measurement is kept, and says logo and launch picture match', S and S['app'] and S['logo'] == S['launch'] == launch['logo'], S, launch)
        await pg.evaluate("window.__core.show('set-about')"); await pg.wait_for_timeout(200)
        await pg.evaluate("window.__core.renderAll && window.__core.renderAll()"); await pg.wait_for_timeout(200)
        dev = await pg.evaluate("document.getElementById('devSplash').textContent")
        ok('About › Developer shows it', '✓' in dev and 'screen 956' in dev, dev)
        ok('no page errors (iPhone app)', not errs, errs)
        await ctx.close()
        # the phone's copy
        ctx, pg, errs = await page(390, 844)
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3500)
        E = pg.evaluate
        change = "(() => { const C = window.__core; C.settings.me = { ...(C.settings.me || {}), phone: '%s' }; C.persist([], true); })()"
        read = "(async () => { const d = await new Promise(r => { const q = indexedDB.open('pocket-device', 1); q.onsuccess = () => r(q.result); }); const v = await new Promise(r => { const g = d.transaction('kv').objectStore('kv').get('salaryCards'); g.onsuccess = () => r(g.result); }); d.close(); return (JSON.parse(v).settings.me || {}).phone; })()"
        save = "(() => { const s = document.getElementById('saveState'); return { text: s.textContent, shown: !s.hidden }; })()"
        # iPhone closes the connection: the next transaction on it fails with InvalidStateError
        await E("""(() => { const t = IDBDatabase.prototype.transaction; let n = 1; IDBDatabase.prototype.transaction = function (...a) {
          if (n-- > 0) throw new DOMException('The database connection is closing.', 'InvalidStateError'); return t.apply(this, a); }; })()""")
        await E(change % '+971 50 111 1111'); await pg.wait_for_timeout(1500)
        r = await E(save); v = await E(read)
        ok('after iPhone closes the connection, the save reopens it and succeeds', v == '+971 50 111 1111', v)
        ok('and no storage message', not r['shown'] and 'full' not in r['text'], r)
        # a full phone
        await E("""(() => { const t = IDBDatabase.prototype.transaction; window.__full = true; IDBDatabase.prototype.transaction = function (...a) {
          if (window.__full && a[1] === 'readwrite') throw new DOMException('The quota has been exceeded.', 'QuotaExceededError'); return t.apply(this, a); }; })()""")
        await E(change % '+971 50 222 2222'); await pg.wait_for_timeout(1500)
        r = await E(save)
        F = await E("JSON.parse(localStorage.getItem('sc.faults') || '[]').find(x => x.where === 'saving the copy on this phone')")
        ok('a full phone says it is full', r['shown'] and 'full' in r['text'], r)
        ok('the real error is in the fault log', F and F['name'] == 'QuotaExceededError', F)
        await E("window.__full = false"); await E(change % '+971 50 333 3333'); await pg.wait_for_timeout(1500)
        r = await E(save); v = await E(read)
        ok('a later good save clears the message', not r['shown'] and v == '+971 50 333 3333', r, v)
        ok('no page errors', not [e for e in errs if 'quota' not in e.lower() and 'closing' not in e.lower()], errs)
        await ctx.close()
    print('\n' + ('All checks passed' if not fails else f'{fails} check(s) failed'))

asyncio.run(main())
