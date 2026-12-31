"""Build 226 (Phase 5): security. Made-up data only.
1. No inline script is left in Pocket's pages, and the page protection (CSP) refuses inline scripts.
2. Hostile text typed into names, notes, shops, contacts, plans, cards, SIMs, passes and family entries shows as text on
   every page: it never becomes markup, and an injected script never runs.
3. Saves check the account's copy first: two saves that cross are merged, not overwritten (see also b224).
4. The iCloud Drive copy is sealed with the backup password, and opens again with it."""
import json, asyncio, pathlib, copy, re
from playwright.async_api import async_playwright
from today import pin
ROOT = pathlib.Path(__file__).resolve().parent.parent
src = (ROOT / 'tests' / 'consistency.py').read_text(); ns = {}; exec(src[:src.index('\nasync def main')], ns); BASE = ns['DATA']
P = '<img src="x:inj" data-inj="1" onerror="window.__pwned=1"><script>window.__pwned=1</script>'

def data():
    D = copy.deepcopy(BASE)
    for t in D['tx'][:12]: t['label'] = 'Shop ' + P; t['note'] = 'Note ' + P; t['desc'] = 'POS ' + P
    S = D['settings']
    for c in S.get('cards', []): c['name'] = 'Card ' + P
    for p in S.get('plans', []): p['name'] = 'Plan ' + P
    S['contacts'] = [{'id': 'c1', 'name': 'Friend ' + P, 'phone': '0500000000', 'note': P}]
    S['subsManual'] = [{'id': 's1', 'name': 'Music ' + P, 'amt': 9, 'cur': 'AED', 'every': 30.4, 'first': '2026-11-15'}]
    S['sims'] = [{'id': 'm1', 'name': 'SIM ' + P, 'country': 'AE', 'price': 50, 'days': 28, 'paid': '2026-12-01'}]
    S['passes'] = [{'id': 'p1', 'name': 'Pass ' + P, 'expiry': '2027-01-05'}]
    S['names'] = {'k1': {'name': 'Name ' + P}}
    D['dom']['family'] = {'v': 3, 'people': [{'id': 'f1', 'name': 'Member ' + P}], 'budgets': {}, 'entries': [{'id': 'e1', 'date': '2026-12-10', 'amt': 100, 'note': 'Entry ' + P, 'cat': 'x'}], 'region': 'IN'}
    return D

async def main():
    fails = 0
    def ok(m, c, *x):
        nonlocal fails; print(('OK  ' if c else 'FAIL') + ' ' + m, *[json.dumps(v)[:300] for v in x] if not c else ''); fails += 0 if c else 1
    # 1. no inline scripts, and the protection says so
    for f in ['index.html', 'member.html']:
        h = (ROOT / f).read_text()
        ok(f'{f}: no inline script', not re.search(r'<script(?![^>]*\bsrc=)[^>]*>', h))
        csp = re.search(r'Content-Security-Policy" content="([^"]+)"', h)
        sc = csp and re.search(r"script-src ([^;]+)", csp.group(1))
        ok(f'{f}: scripts only from Pocket and Google sign-in', bool(sc) and "'unsafe-inline'" not in sc.group(1) and "'unsafe-eval'" not in sc.group(1), sc and sc.group(1))
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
        await pin(ctx)  # the tests' fixed "today" (tests/today.py)
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('sc.hide','0');localStorage.setItem('salaryCards',{json.dumps(json.dumps(data()))});sessionStorage.s=1}}")
        pg = await ctx.new_page(); errs = []; csp = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: csp.append(m.text) if 'Content Security Policy' in m.text else None)
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(4000)
        # an inline script added to the page is refused
        ran = await pg.evaluate("() => new Promise(r => { const s = document.createElement('script'); s.textContent = 'window.__inline = 1'; document.body.appendChild(s); setTimeout(() => r(!!window.__inline), 300); })")
        ok('an inline script added to the page is refused', not ran)
        # 2. every page drawn with hostile text: nothing becomes markup, nothing runs
        bad = []
        for v in await pg.evaluate("Array.from(document.querySelectorAll('[id^=v-]')).map(e => e.id.slice(2))"):
            await pg.evaluate(f"window.__core.show({json.dumps(v)})"); await pg.wait_for_timeout(60)
            n = await pg.evaluate("document.querySelectorAll('[data-inj], img[src^=\"x:inj\"]').length")
            if n: bad.append([v, n])
        ok('hostile text stays text on every page', not bad, bad)
        shown = await pg.evaluate("(() => { window.__core.show('hub'); return document.body.innerText.includes('<img src=\"x:inj\"'); })()")
        ok('and it is shown as typed', shown)
        ok('no injected script ran', not await pg.evaluate("!!window.__pwned"))
        # 4. the iCloud copy: sealed with the backup password, opens again with it
        r = await pg.evaluate("""async () => { const C = window.__core, text = JSON.stringify({ tx: [{ id: 'z', amount: -5 }] });
          const sealed = await C.sealBackup(text, 'pw-test-1'), back = await C.openBackup(JSON.parse(sealed), 'pw-test-1');
          let wrong = null; try { wrong = await C.openBackup(JSON.parse(sealed), 'nope'); } catch (e) { wrong = 'refused'; }
          return { plain: sealed.includes('"amount"'), back: back === text, wrong }; }""")
        ok('the iCloud copy is unreadable without the password', not r['plain'] and r['wrong'] == 'refused', r)
        ok('and opens with it', r['back'], r)
        r = await pg.evaluate("""async () => { const C = window.__core, t = '{"tx":[],"settings":{}}';
          const before = await C.icloudCopy(t);
          await C.icloudSealSet('pw-test-2'); const sealed = await C.icloudCopy(t), opened = await C.openBackup(JSON.parse(sealed), 'pw-test-2');
          await new Promise(r => { const q = indexedDB.open('pocket-device'); q.onsuccess = () => { const t = q.result.transaction('kv', 'readwrite'); t.objectStore('kv').delete('salaryCards.icloudKey'); t.oncomplete = r; }; }); const other = await C.icloudCopy(t); // a phone that hasn't the password
          return { before: before === t, sealed: sealed !== t && !sealed.includes('settings'), opened: opened === t, other }; }""")
        ok('no password set: the copy is as before', r['before'], r)
        ok('password set: the nightly copy is sealed and opens with it', r['sealed'] and r['opened'], r)
        ok('a phone without the password sends no copy, never an unlocked one', r['other'] is False, r)
        ok('no page errors', not errs, errs[:3])
        # 3. two saves that cross: the account's copy changed after this device read it
        await ctx.close(); ctx = await b.new_context(service_workers='block'); await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await pin(ctx)  # the tests' fixed "today" (tests/today.py)
        rows = [{'id': f't{i}', 'date': f'2026-01-0{i}', 'desc': f'POS SHOP {i}', 'amount': -10.0, 'src': 'Gulf Test Bank ••9001', 'label': f'Shop {i}', 'cat': 'shop', 'key': f'k{i}'} for i in range(1, 4)]
        local = {'tx': rows, 'settings': {'rules': {}, 'imports': [], 'cards': []}, 'dom': {'accounts': [], 'deposits': [], 'loans': [], 'rules': {}, 'imports': []}, 'dtx': []}
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(local))});localStorage.setItem('salaryCards.sync',{json.dumps(json.dumps({'owner': 'u1', 'pend': {}}))});sessionStorage.s=1}}")
        pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
        r = await pg.evaluate('''async (rows) => { const C = window.__core, store = new Map(), at = new Map(), refused = [];
          const put = (id, b, t) => { store.set(id, JSON.stringify(b)); at.set(id, t); };
          put('tx-2026-01', { items: rows }, 100); put('settings', { rules: {}, imports: [], cards: [] }, 100); put('domestic', { accounts: [], deposits: [], loans: [], rules: {}, imports: [] }, 100);
          const adapter = { collection: () => ({ get: async () => ({ docs: [...store].map(([id, j]) => ({ id, at: at.get(id), data: () => JSON.parse(j) })) }),
            doc: id => ({ set: async b => put(id, b, Date.now()),
              setIf: async (b, seen) => { await new Promise(r => setTimeout(r, 5)); if ((at.get(id) || 0) !== seen) { refused.push(id); const e = new Error('changed'); e.code = 'pocket/changed'; throw e; } const t = Math.max(Date.now(), (at.get(id) || 0) + 1); put(id, b, t); return t; } }) }) };
          await C.attachCloud(adapter, 'u1', () => {}); await new Promise(r => setTimeout(r, 300));
          // the other device saves the month (a new row) just before this device's save
          const other = JSON.parse(store.get('tx-2026-01')); other.items.push({ id: 't9', date: '2026-01-09', desc: 'POS OTHER', amount: -9, src: 'Gulf Test Bank ••9001', label: 'Other', cat: 'shop', key: 'k9' }); put('tx-2026-01', other, 200);
          C.tx.find(t => t.id === 't1').note = 'Mine'; C.persist(['2026-01'], true);
          await new Promise(r => setTimeout(r, 2500));
          const acct = JSON.parse(store.get('tx-2026-01')).items;
          return { refused, ids: acct.map(t => t.id).sort(), note: (acct.find(t => t.id === 't1') || {}).note, pend: Object.keys(C.pend || {}) }; }''', rows)
        ok('a save that crossed the other device\'s is refused, then merged', r['refused'][:1] == ['tx-2026-01'] and 't9' in r['ids'] and r['note'] == 'Mine', r)
        ok('and nothing is left waiting', r['pend'] == [], r)
        await b.close()
    print('ALL OK' if not fails else f'{fails} FAILED')
    if fails: raise SystemExit(1)
asyncio.run(main())
