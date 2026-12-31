"""Build 222 (Phase 1, stop silent errors), made-up data only.
1. No rate is ever assumed: with no rate of your own, no market rate and no money sent home, a conversion is unknown
   (never 24, never 0), and the totals that need it say what they leave out; your own rate is used when set.
2. A copy on this phone that can't be read is kept aside unchanged and never sent to the account; the page says so.
3. An error Pocket catches is recorded (sc.faults), including one nobody caught."""
import json, asyncio, pathlib, sys, copy, datetime
from playwright.async_api import async_playwright
src = pathlib.Path(__file__).with_name('consistency.py').read_text(); ns = {}; exec(src[:src.index('\nasync def main')], ns); BASE = ns['DATA']
from today import pin, TODAY as _TODAY  # the tests' one fixed today (Dubai date), the same the browser runs on
M = _TODAY.date().isoformat()[:7]
def data(fx=None):
    D = copy.deepcopy(BASE); D['tx'] = [t for t in D['tx'] if t.get('cat') != 'remit']; D['dom']['fx'] = fx
    D['dom']['family'] = {"v": 3, "region": "IN", "people": [], "allocs": [], "audit": [], "bills": [],
      "entries": [{"id": "e1", "kind": "expense", "ctry": "IN", "amt": 2000, "cat": "g", "note": "Tea", "method": "cash", "date": M + "-02", "status": "ok"}],
      "budgets": {f"IN|{M}": {"total": 10000, "cur": "INR", "cats": [{"id": "g", "name": "Household", "alloc": 10000, "track": True}], "rentMode": "extra", "carry": "off"}}}
    return D
async def main():
    fails = 0
    def ok(m, c, *x):
        nonlocal fails; print(('OK  ' if c else 'FAIL') + ' ' + m, *x); fails += 0 if c else 1
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        async def page(init):
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
            await pin(ctx)  # the tests' fixed "today" (tests/today.py)
            await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())  # no market rates: offline
            await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('sc.hide','0');{init};sessionStorage.s=1}}")
            pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
            await pg.evaluate("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait')")
            return ctx, pg, errs
        put = lambda D: f"localStorage.setItem('salaryCards',{json.dumps(json.dumps(D))})"
        # 1. no rate known
        ctx, pg, errs = await page(put(data()))
        E = pg.evaluate
        r = await E("[window.__core.rateOf('AED','INR'), window.__core.fxTo(10,'AED','INR'), window.__core.rateOf('AED','USD'), window.__core.fxTo(10,'AED','USD'), window.__core.fxTo(10,'AED','AED')]")
        ok('no rate known: AED to INR and AED to USD are unknown, never 24 or 0', r == [0, None, 0, None, 10], r)
        s = await E(f"(() => {{ const v = window.__core.savingsOf('{M}'); return [v.missing.map(r => [r.cur, r.v]), v.spent]; }})()")
        ok('savings leave out the family rupees they cannot convert, and say so', s[0] == [['INR', 2000]], s)
        tile = await E("window.__core.savingsTile().p2")
        ok('the savings tile names what it left out', 'Leaves out' in tile and '2,000' in tile and 'no rate' in tile, tile)
        acc = await E("(document.querySelector('.acc-all') || {}).textContent || ''")
        ok('All countries leaves out India with no rate, and says so', 'Leaves out INR' in acc and 'no rate yet' in acc, acc)
        # thrown outside any handler (a microtask: the tests' clock wraps setTimeout, which would catch it first)
        await E("queueMicrotask(() => { throw new Error('made-up failure b222') })"); await pg.wait_for_timeout(300)
        f = await E("JSON.parse(localStorage.getItem('sc.faults') || '[]').map(x => x.msg)")
        ok('an error nobody caught is recorded', any('made-up failure b222' in x for x in f), f[:3])
        ok('no page errors besides the made-up one', all('made-up failure b222' in e for e in errs), errs[:2])
        await ctx.close()
        # 1b. your own rate is used
        ctx, pg, errs = await page(put(data(fx=20)))
        r = await pg.evaluate(f"[window.__core.fxTo(10,'AED','INR'), window.__core.savingsOf('{M}').missing.length]")
        ok('your own rate is used for every conversion', r == [200, 0], r)
        await ctx.close()
        # 2. a copy on this phone that can't be read
        ctx, pg, errs = await page("localStorage.setItem('salaryCards','{this is not a saved copy')")
        kept = await pg.evaluate("""new Promise(ok => { const q = indexedDB.open('pocket-device', 1); q.onsuccess = () => { const t = q.result.transaction('kv').objectStore('kv'), out = []; const c = t.openCursor(); c.onsuccess = () => { const x = c.result; if (!x) return ok(out); if (String(x.key).startsWith('salaryCards.unreadable.')) out.push(x.value); x.continue(); }; }; q.onerror = () => ok(['no db']); })""")
        ok('the unreadable copy is kept aside, unchanged', kept == ['{this is not a saved copy'], kept)
        st = await pg.evaluate("JSON.parse(localStorage.getItem('salaryCards.sync') || '{}').stale")
        ok('…marked never to be sent over the account', st is True, st)
        note = await pg.evaluate("(document.getElementById('drawErr') || {}).textContent || ''")
        ok('…and the page says so', 'reading the copy saved on this phone' in note, note)
        await ctx.close()
        await b.close()
    print('ALL OK' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
asyncio.run(main())
