"""Syncing with your account never brings back what another device deleted, never mixes in another account's data,
keeps this device's changes that hadn't reached the account yet, saves a restored backup to the account, and tries a
refused save again. Also: amounts with a thousands comma ("1,250") are read in full from voice and the Back Tap shortcut.
A stand-in for Firestore runs in the page. Made-up data only. Run with the repo on localhost:8765."""
import json, asyncio
from playwright.async_api import async_playwright
from today import pin

ACC = 'Emirates NBD Current Account ••9001'
def T(i, date, amt=-10.0): return {'id': f't{i}', 'date': date, 'desc': f'POS SHOP {i}', 'amount': amt, 'src': ACC, 'label': f'Shop {i}', 'cat': 'shop', 'key': f'k{i}'}
def S(cards): return {'rules': {}, 'imports': [], 'plans': [], 'cards': [{'last4': c, 'name': f'Card {c}'} for c in cards]}
DOM = {'accounts': [], 'deposits': [], 'loans': [], 'rules': {}, 'imports': []}
def LOCAL(tx, cards): return {'tx': tx, 'settings': S(cards), 'dom': DOM, 'dtx': []}

# the stand-in account: docs by id (the JSON body Pocket stores), writes can be made to fail
FAKE = """window.__fake = (docs) => {
  const store = new Map(Object.entries(docs).map(([k, v]) => [k, JSON.stringify(v)]));
  const F = { store, fail: null, writes: [], cb: null,
    adapter: { collection: () => ({
      get: async () => ({ docs: [...store].map(([id, j]) => ({ id, data: () => JSON.parse(j) })) }),
      doc: id => ({ set: async b => { await new Promise(r => setTimeout(r, 5)); if (F.fail && F.fail(id)) { const e = new Error('refused'); e.code = 'invalid-argument'; throw e; } F.writes.push(id); store.set(id, JSON.stringify(b)); },
                    delete: async () => { store.delete(id); } }) }) },
    listen: cb => { F.cb = cb; },
    doc: id => store.has(id) ? JSON.parse(store.get(id)) : null };
  return F;
};"""

async def main():
    fails = 0
    def check(name, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        errs = []
        async def page(local, sync=None):
            ctx = await b.new_context(service_workers='block')
            await pin(ctx)  # the tests' fixed "today" (tests/today.py)
            await ctx.route(lambda u: not u.startswith('http://localhost') or u.endswith('.mp4'), lambda r: r.abort())
            init = f"localStorage.setItem('salaryCards',{json.dumps(json.dumps(local))});" if local else ''
            if sync is not None: init += f"localStorage.setItem('salaryCards.sync',{json.dumps(json.dumps(sync))});"
            await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();{init}sessionStorage.s=1}}" + FAKE)
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
            await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
            return ctx, pg
        async def attach(pg, cloud, who='u1'):
            return await pg.evaluate("""async ([cloud, who]) => { const F = window.__F = window.__fake(cloud);
              await window.__core.attachCloud(F.adapter, who, F.listen); await new Promise(r => setTimeout(r, 900));
              const C = window.__core; return { ids: C.tx.map(t => t.id).sort(), cards: C.settings.cards.map(c => c.last4), writes: F.writes, pend: C.pend,
                tx01: (F.doc('tx-2026-01') || {}).items?.map(t => t.id).sort(), tx02: (F.doc('tx-2026-02') || {}).items?.map(t => t.id).sort(),
                before: !!(await window.__core.devGet('salaryCards.beforeSync')) }; }""", [cloud, who])
        cloud = {'tx-2026-01': {'items': [T(1, '2026-01-05')]}, 'settings': S(['1111']), 'domestic': DOM}

        # 1. deleted on another device: this device's older copy (more rows, more cards) doesn't bring anything back
        ctx, pg = await page(LOCAL([T(1, '2026-01-05'), T(2, '2026-01-09')], ['1111', '2222']), {'owner': 'u1', 'pend': {}})
        r = await attach(pg, cloud)
        check('a payment deleted on another device stays deleted', r['ids'] == ['t1'], r)
        check('a card removed on another device stays removed (settings not replaced by an older copy)', r['cards'] == ['1111'], r)
        check('nothing is written back to the account', r['writes'] == [], r)
        await ctx.close()

        # 2. a change made on this device before it reached the account is kept and sent
        ctx, pg = await page(LOCAL([T(1, '2026-01-05'), T(3, '2026-02-02')], ['1111']), {'owner': 'u1', 'pend': {'tx-2026-02': 1}})
        r = await attach(pg, cloud)
        check('an unsynced payment from this device is kept', r['ids'] == ['t1', 't3'], r)
        check('…and saved to the account', r['tx02'] == ['t3'] and r['pend'] == {}, r)
        check('…without touching months that were already in sync', 'tx-2026-01' not in r['writes'], r)
        await ctx.close()

        # 3. another account's data on this device is never mixed in
        ctx, pg = await page(LOCAL([T(7, '2026-01-07')], ['9999']), {'owner': 'u2', 'pend': {'tx-2026-01': 1}})
        r = await attach(pg, cloud)
        check('another account’s payments are not mixed in', r['ids'] == ['t1'] and r['cards'] == ['1111'] and r['writes'] == [], r)
        check('…and its copy is kept aside, not lost', r['before'], r)
        ctx2, pg2 = await page(LOCAL([T(7, '2026-01-07')], ['9999']), {'owner': 'u2', 'pend': {}})
        r = await attach(pg2, {})
        check('another account’s data is not uploaded to an empty account', r['ids'] == [] and r['writes'] == [], r)
        await ctx.close(); await ctx2.close()

        # 4. a copy saved before this version (no sync record): the account wins, the device copy is kept aside
        ctx, pg = await page(LOCAL([T(1, '2026-01-05'), T(2, '2026-01-09')], ['1111', '2222']))
        r = await attach(pg, cloud)
        check('an older device copy doesn’t bring back deleted rows', r['ids'] == ['t1'] and r['cards'] == ['1111'] and r['before'], r)
        # changes from another device that arrive while open replace what's shown
        got = await pg.evaluate("""async () => { const F = window.__F, C = window.__core;
          F.cb([{ id: 'tx-2026-01', b: { items: [] } }, { id: 'settings', b: JSON.parse(F.store.get('settings')) }]); await new Promise(r => setTimeout(r, 100));
          return C.tx.map(t => t.id); }""")
        check('a delete arriving from another device while open is shown', got == [], got)

        # 5. restoring a backup while signed in is saved to the account (old months emptied)
        got = await pg.evaluate("""async (bk) => { const F = window.__F, C = window.__core;
          C.tx.push(${T9}); const p = C.backup.restore(JSON.stringify({ app: 'salary-cards', v: 2, ...bk })); await new Promise(r => setTimeout(r, 400));
          const ok = document.querySelector('#pkSheet[open] .ok, dialog[open] button[value=ok], dialog[open] .primary'); if (ok) ok.click();
          await p; await new Promise(r => setTimeout(r, 900));
          return { mem: C.tx.map(t => t.id).sort(), jan: (F.doc('tx-2026-01') || {}).items?.map(t => t.id), mar: (F.doc('tx-2026-03') || {}).items?.map(t => t.id).sort(), cards: F.doc('settings').cards.map(c => c.last4), pend: C.pend }; }"""
          .replace('${T9}', json.dumps(T(9, '2026-01-20'))), LOCAL([T(5, '2026-03-01'), T(6, '2026-03-04')], ['5555']))
        check('a restored backup is in the account', got['mar'] == ['t5', 't6'] and got['cards'] == ['5555'], got)
        check('…and months the backup doesn’t have are emptied there', got['jan'] == [] and got['mem'] == ['t5', 't6'] and got['pend'] == {}, got)

        # 6. a save the account refuses is shown, kept, and tried again
        got = await pg.evaluate("""async () => { const F = window.__F, C = window.__core;
          F.fail = id => id === 'settings'; C.settings.budget = 1234; C.persist([], true); await new Promise(r => setTimeout(r, 1200));
          const st = document.getElementById('saveState'), shown = !st.hidden && /Couldn’t sync/.test(st.textContent), pend1 = C.pend;
          F.fail = null; window.dispatchEvent(new Event('online')); await new Promise(r => setTimeout(r, 600));
          return { shown, msg: st.textContent, pend1, pend2: C.pend, budget: F.doc('settings').budget }; }""")
        check('a refused save is shown, not hidden', got['shown'], got)
        check('…stays waiting to be sent', 'settings' in got['pend1'], got)
        check('…and is sent when tried again', got['budget'] == 1234 and got['pend2'] == {}, got)
        await ctx.close()

        # 7. amounts with a thousands comma
        ctx, pg = await page(LOCAL([T(1, '2026-01-05')], ['1111']), {'owner': 'u1', 'pend': {}})
        got = await pg.evaluate("""() => { const C = window.__core;
          return { a: C.parseSpoken('1,250 dirhams rent, card'), b: C.parseSpoken('40 dirhams taxi'), c: C.parseSpoken('12,5 aed coffee'),
                   d: C.amtIn('Lunch 1,250.50'), e: C.amtIn('2,500,000'), f: C.amtIn('12.75 tea') }; }""")
        check('voice: "1,250 dirhams rent" is 1250', got['a']['amt'] == 1250 and got['a']['note'] == 'Rent' and got['a']['pay'] == 'card', got['a'])
        check('voice: "40 dirhams taxi" is 40', got['b']['amt'] == 40 and got['b']['note'] == 'Taxi', got['b'])
        check('voice: a decimal comma "12,5" is 12.5', got['c']['amt'] == 12.5, got['c'])
        check('text: 1,250.50 / 2,500,000 / 12.75', got['d']['v'] == 1250.5 and got['e']['v'] == 2500000 and got['f']['v'] == 12.75, got)
        got = await pg.evaluate("""async () => { const C = window.__core; C.importInbox({ id: 'x1', note: 'Lunch 1,250', where: 'uae', pay: 'cash' }); await new Promise(r => setTimeout(r, 300));
          const t = C.tx.find(t => t.id === 'scx1'); return t ? { amount: t.amount, label: t.label || t.desc } : null; }""")
        check('Back Tap: "Lunch 1,250" is saved as 1250', got and got['amount'] == -1250, got)
        await ctx.close(); await b.close()
    check(f'no page errors {errs[:3]}', not errs)
    print('\n' + ('ALL PASSED' if not fails else f'{fails} FAILED')); raise SystemExit(1 if fails else 0)
asyncio.run(main())
