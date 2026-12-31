"""Build 224 (Phase 3): two devices, one account, nothing lost; drawing never changes data.
- A month changed on this device while offline and on the other device is merged row by row: rows added on either device
  are kept, a row deleted on one device stays deleted, different fields of one row are both kept, the same field keeps
  the later save, and History notes the choice so Undo can put the other value back. Settings merge the same way.
- After a restart offline, the saved base still lets the merge tell the two devices' changes apart.
- Opening every page and redrawing changes no data.
A stand-in for Firestore runs in the page. Made-up data only. Run with the repo on localhost:8765."""
import json, asyncio
from playwright.async_api import async_playwright
from today import pin

ACC = 'Gulf Test Bank Current Account ••9001'
def T(i, amt=-10.0, **k): return {'id': f't{i}', 'date': '2026-01-0' + str(i), 'desc': f'POS SHOP {i}', 'amount': amt, 'src': ACC, 'label': f'Shop {i}', 'cat': 'shop', 'key': f'k{i}', **k}
def S(**k): return {'rules': {}, 'imports': [], 'plans': [], 'cards': [{'last4': '1111', 'name': 'Card one', 'limit': 1000}], **k}
DOM = {'accounts': [], 'deposits': [], 'loans': [], 'rules': {}, 'imports': []}
ROWS = [T(i) for i in range(1, 6)]
LOCAL = {'tx': ROWS, 'settings': S(), 'dom': DOM, 'dtx': []}
CLOUD = {'tx-2026-01': {'items': ROWS}, 'settings': S(), 'domestic': DOM}

FAKE = """window.__fake = (docs, at) => {
  const store = new Map(Object.entries(docs).map(([k, v]) => [k, JSON.stringify(v)])), times = new Map(Object.keys(docs).map(k => [k, at[k] || 1]));
  const F = { store, fail: null, writes: [], cb: null,
    adapter: { collection: () => ({
      get: async () => ({ docs: [...store].map(([id, j]) => ({ id, at: times.get(id), data: () => JSON.parse(j) })) }),
      doc: id => ({ set: async b => { await new Promise(r => setTimeout(r, 5)); if (F.fail && F.fail(id)) { const e = new Error('offline'); e.code = 'unavailable'; throw e; } F.writes.push(id); store.set(id, JSON.stringify(b)); times.set(id, Date.now()); },
                    delete: async () => { store.delete(id); } }) }) },
    listen: cb => { F.cb = cb; },
    snap: () => [...store].map(([id, j]) => ({ id, b: JSON.parse(j), at: times.get(id) })),
    put: (id, b, t) => { store.set(id, JSON.stringify(b)); times.set(id, t); },
    doc: id => store.has(id) ? JSON.parse(store.get(id)) : null };
  return F;
};"""
STATE = """() => { const C = window.__core, r = id => C.tx.find(t => t.id === id) || null;
  return { ids: C.tx.map(t => t.id).sort(), t1: r('t1'), t2: r('t2'), t5: r('t5'), card: C.settings.cards[0], hist: (C.settings.history || []).map(h => h.t), pend: Object.keys(C.pend || {}) }; }"""

async def main():
    fails = 0
    def check(name, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name, '' if ok else json.dumps(got)[:600])
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        errs = []
        async def page(sync):
            ctx = await b.new_context(service_workers='block')
            await pin(ctx)  # the tests' fixed "today" (tests/today.py)
            await ctx.route(lambda u: not u.startswith('http://localhost') or u.endswith('.mp4'), lambda r: r.abort())
            init = f"localStorage.setItem('salaryCards',{json.dumps(json.dumps(LOCAL))});localStorage.setItem('salaryCards.sync',{json.dumps(json.dumps(sync))});"
            await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();{init}sessionStorage.s=1}}" + FAKE)
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
            await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
            return ctx, pg
        attach = """async ([cloud, at]) => { const F = window.__F = window.__fake(cloud, at); await window.__core.attachCloud(F.adapter, 'u1', F.listen); await new Promise(r => setTimeout(r, 900)); }"""
        # this device's changes: notes on t1 and t2 (the other device changes t2's note too), t3 deleted, t6 added, the card renamed
        local_edit = """() => { const C = window.__core, r = id => C.tx.find(t => t.id === id);
          r('t1').note = 'Mine'; r('t2').note = 'Here'; C.tx.splice(C.tx.indexOf(r('t3')), 1);
          C.tx.push({ id: 't6', date: '2026-01-06', desc: 'POS SHOP 6', amount: -6, src: '""" + ACC + """', label: 'Shop 6', cat: 'shop', key: 'k6' });
          C.settings.cards[0].name = 'Renamed here'; C.persist(['2026-01'], true); }"""
        # the other device's changes: t1's category, t2's note, t4 deleted, t5's amount, t7 added, the card's limit
        def other(rows):
            out = []
            for t in rows:
                t = dict(t)
                if t['id'] == 't4': continue
                if t['id'] == 't1': t['cat'] = 'food'
                if t['id'] == 't2': t['note'] = 'There'
                if t['id'] == 't5': t['amount'] = -55.0
                out.append(t)
            return out + [T(7)]

        # 1. both devices online, this one's save doesn't reach the account; the other device's save arrives (listener)
        ctx, pg = await page({'owner': 'u1', 'pend': {}})
        await pg.evaluate(attach, [CLOUD, {}])
        await pg.evaluate("() => { window.__F.fail = () => true; }")
        await pg.evaluate(local_edit); await pg.wait_for_timeout(1500)
        later = await pg.evaluate("() => Date.now() + 60000")
        await pg.evaluate("""([rows, card, t]) => { const F = window.__F; F.put('tx-2026-01', { items: rows }, t); const s = F.doc('settings'); s.cards[0].limit = card; F.put('settings', s, t); F.cb(F.snap()); }""", [other(ROWS), 5000, later])
        await pg.wait_for_timeout(400)
        r = await pg.evaluate(STATE)
        check('rows added on either device are kept', 't6' in r['ids'] and 't7' in r['ids'], r)
        check('a row deleted on either device stays deleted', 't3' not in r['ids'] and 't4' not in r['ids'], r)
        check('two different fields of one row are both kept', r['t1'] and r['t1'].get('note') == 'Mine' and r['t1']['cat'] == 'food', r['t1'])
        check('a field changed only on the other device arrives', r['t5'] and r['t5']['amount'] == -55.0, r['t5'])
        check('the same field changed on both keeps the later save (the other device, here)', r['t2'] and r['t2'].get('note') == 'There', r['t2'])
        check('settings merge by field: this card name and the other device\'s limit', r['card']['name'] == 'Renamed here' and r['card']['limit'] == 5000, r['card'])
        check('History notes the choice', any('two devices' in h for h in r['hist']), r['hist'])
        # once the account takes saves again, the merged month goes up and nothing is pending
        await pg.evaluate("() => { window.__F.fail = null; window.__core.persist(['2026-01'], true); }"); await pg.wait_for_timeout(1500)
        up = await pg.evaluate("() => ({ ids: window.__F.doc('tx-2026-01').items.map(t => t.id).sort(), pend: Object.keys(window.__core.pend || {}) })")
        check('the merged month reaches the account', up['ids'] == ['t1', 't2', 't5', 't6', 't7'] and up['pend'] == [], up)
        # Undo puts this device's value back
        u = await pg.evaluate("""() => { const C = window.__core, e = C.settings.history.find(h => /two devices/.test(h.t)); const m = C.undoChange(e.id); return { m, t2: C.tx.find(t => t.id === 't2').note }; }""")
        check('Undo puts the other value back', u['m'] == '' and u['t2'] == 'Here', u)
        await ctx.close()

        # 2. offline, closed and opened again: the base saved on the device still separates the two devices' changes
        ctx, pg = await page({'owner': 'u1', 'pend': {}})
        await pg.evaluate(attach, [CLOUD, {}])
        await pg.evaluate("() => window.__core.detachCloud()")
        await pg.evaluate(local_edit); await pg.wait_for_timeout(1500)
        await pg.reload(); await pg.wait_for_timeout(3000)
        early = await pg.evaluate("() => Date.now() - 3600e3")
        cloud2 = {'tx-2026-01': {'items': other(ROWS)}, 'settings': {**S(), 'cards': [{'last4': '1111', 'name': 'Card one', 'limit': 5000}]}, 'domestic': DOM}
        await pg.evaluate(attach, [cloud2, {'tx-2026-01': early, 'settings': early}])
        r = await pg.evaluate(STATE)
        acct = await pg.evaluate("() => ({ ids: window.__F.doc('tx-2026-01').items.map(t => t.id).sort(), t2: window.__F.doc('tx-2026-01').items.find(t => t.id === 't2').note })")
        check('after a restart: both devices\' rows kept, both deletes kept', r['ids'] == ['t1', 't2', 't5', 't6', 't7'], r['ids'])
        check('after a restart: different fields both kept', r['t1'].get('note') == 'Mine' and r['t1']['cat'] == 'food' and r['t5']['amount'] == -55.0, r)
        check('after a restart: the same field keeps the later save (this device, here)', r['t2'].get('note') == 'Here', r['t2'])
        check('after a restart: the card keeps both changes', r['card']['name'] == 'Renamed here' and r['card']['limit'] == 5000, r['card'])
        check('after a restart: the merged month is saved to the account', acct == {'ids': ['t1', 't2', 't5', 't6', 't7'], 't2': 'Here'}, acct)
        await ctx.close()

        # 3. drawing changes nothing: open every page and redraw, the data is the same
        ctx, pg = await page({'owner': 'u1', 'pend': {}})
        fp = "() => { const C = window.__core, j = x => JSON.stringify(x, (k, v) => k[0] === '_' ? undefined : v), s = L => [...L].sort((a, b) => String(a.id).localeCompare(String(b.id))); const S = { ...C.settings }; delete S.history; return j([s(C.tx), s(C.dtx), C.dom, S]); }"
        a = await pg.evaluate(fp)
        await pg.evaluate("async () => { const C = window.__core; for (const e of document.querySelectorAll('[id^=v-]')) { C.show(e.id.slice(2)); await new Promise(r => setTimeout(r, 30)); } for (let i = 0; i < 3; i++) C.renderAll(); }")
        await pg.wait_for_timeout(1200)
        check('opening every page and redrawing changes no data', a == await pg.evaluate(fp))
        await ctx.close()
        check('no page errors', not errs, errs[:3])
        await b.close()
    print('ALL OK' if not fails else f'{fails} FAILED')
    if fails: raise SystemExit(1)

asyncio.run(main())
