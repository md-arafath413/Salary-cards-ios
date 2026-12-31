"""Build 225 (Phase 4): one schedule for everything that repeats, and exchange rates by date. Made-up data only.
1. The schedule: months count from the first date's own day (no drift); a day the month doesn't have is its last day;
   weeks, days and years; a number of times or until a date; next date and dates in a range.
2. Instalment plans give the same dates as before; fixed bills fall in the same months as before.
3. A subscription saved as "every 30.4 days" stays on its own day of the month.
4. Rates by date: your own rate as it was then, money sent home that month, the market rate of the day, the nearest
   earlier one; none → left out. Setting a new own rate today changes today, not a past month."""
import json, asyncio, pathlib, copy, datetime
from playwright.async_api import async_playwright
from today import pin
src = pathlib.Path(__file__).with_name('consistency.py').read_text(); ns = {}; exec(src[:src.index('\nasync def main')], ns); BASE = ns['DATA']
from today import TODAY as _T
TODAY = _T.date().isoformat()  # the tests' fixed today, the same date the browser runs on

def data():
    D = copy.deepcopy(BASE)
    D['tx'] = [t for t in D['tx'] if t.get('cat') != 'remit'] + [
        {'id': 'r1', 'date': '2026-03-05', 'desc': 'REMITTANCE INR 24,000.00', 'amount': -1000.0, 'src': D['tx'][0]['src'], 'cat': 'remit', 'label': 'Money home', 'key': 'rm'}]
    D['dom']['fx'] = None; D['dom'].pop('fxOwn', None)
    D['dom']['fxDay'] = {'2026-06-10': {'GBP': 0.2, 'INR': 23.0}}
    D['settings']['subsManual'] = [{'id': 's1', 'name': 'Test Music', 'amt': 9.99, 'cur': 'AED', 'every': 30.4, 'first': '2025-01-15'}]
    return D

T = """() => { const C = window.__core, S = C.sched, R = [];
  const ok = (n, c, got) => R.push([n, !!c, got]);
  // 1. the schedule
  ok('31 Jan → 28 Feb → 31 Mar', S.nth({ first: '2026-01-31' }, 1) === '2026-02-28' && S.nth({ first: '2026-01-31' }, 2) === '2026-03-31', [S.nth({ first: '2026-01-31' }, 1), S.nth({ first: '2026-01-31' }, 2)]);
  ok('31 Jan in a leap year → 29 Feb', S.nth({ first: '2028-01-31' }, 1) === '2028-02-29');
  ok('yearly from 29 Feb → 28 Feb, then 29 Feb again', S.nth({ first: '2024-02-29', unit: 'y' }, 1) === '2025-02-28' && S.nth({ first: '2024-02-29', unit: 'y' }, 4) === '2028-02-29');
  ok('every 2 weeks', S.nth({ first: '2026-12-28', every: 2, unit: 'w' }, 1) === '2027-01-11');
  ok('15th stays the 15th for 24 months', Array.from({ length: 24 }, (_, i) => S.nth({ first: '2025-01-15' }, i)).every(d => d.endsWith('-15')));
  const r = { first: '2026-01-31', n: 4 };
  ok('a number of times', JSON.stringify(S.between(r, '2026-01-01', '2027-12-31').map(x => x[0])) === JSON.stringify(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']), S.between(r, '2026-01-01', '2027-12-31'));
  ok('until a date', S.between({ first: '2026-01-10', until: '2026-03-10' }, '2026-01-01', '2026-12-31').length === 3);
  ok('next date on or after a day', S.next({ first: '2025-01-15' }, '2026-12-30') === '2027-01-15' && S.next({ first: '2026-01-31', n: 2 }, '2026-03-01') === '');
  ok('dates in a month', S.inMonth({ first: '2025-11-01', every: 3 }, '2026-05').length === 1 && S.inMonth({ first: '2025-11-01', every: 3 }, '2026-04').length === 0);
  ok('older day counts read as their repeat', JSON.stringify([30.4, 7, 91, 365, 10].map(S.ofDays)) === JSON.stringify([{ every: 1, unit: 'm' }, { every: 1, unit: 'w' }, { every: 3, unit: 'm' }, { every: 1, unit: 'y' }, { every: 10, unit: 'd' }]));
  // 2. plans the same as the old rule (months from the first day, month-end clamp; 2 weeks)
  const old = p => { const out = [], d0 = new Date(p.first + 'T00:00:00'); for (let i = 0; i < p.n; i++) { const d = new Date(d0); if (p.freq === '2w') d.setDate(d.getDate() + 14 * i); else { d.setMonth(d.getMonth() + i); if (d.getDate() !== d0.getDate()) d.setDate(0); } out.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')); } return out; };
  const plans = [{ first: '2026-01-31', n: 14 }, { first: '2025-08-29', n: 24 }, { first: '2026-03-15', n: 6, freq: '2w' }, { first: '2027-02-28', n: 13 }];
  ok('instalment plan dates as before', plans.every(p => JSON.stringify(C.planDates(p)) === JSON.stringify(old(p))));
  // 3. a subscription saved as every 30.4 days stays on the 15th
  const sub = C.findSubs().find(s => s.manual === 's1');
  ok('a monthly subscription keeps its day', sub && sub.next.endsWith('-15') && sub.next >= '""" + TODAY + """' && sub.label === 'Monthly', sub && [sub.next, sub.label]);
  // 4. rates by date
  ok('money sent home sets that month', Math.abs(C.rateOn('AED', 'INR', '2026-03-20') - 24) < 1e-9, C.rateInfo('AED', 'INR', '2026-03-20'));
  ok('the market rate kept for that day', C.rateOn('AED', 'GBP', '2026-06-10') === 0.2);
  const e = C.rateInfo('AED', 'GBP', '2026-06-25');
  ok('the nearest earlier day, with its date', e.r === 0.2 && e.src === 'earlier' && e.at === '2026-06-10', e);
  ok('no rate before any is known: left out', C.rateOn('AED', 'GBP', '2026-01-02') === 0 && C.fxOn(10, 'AED', 'GBP', '2026-01-02') === null);
  ok('the other way round', Math.abs(C.rateOn('GBP', 'AED', '2026-06-10') - 5) < 1e-9);
  return R; }"""

OWN = """() => { const C = window.__core;
  // an own rate set on 1 Jul (kept with its date), then a new one set today
  C.dom.fxOwnHist = { 'AED>GBP': [['2026-07-01', 0.25]] }; C.dom.fxOwn = { 'AED>GBP': 0.25 };
  const before = [C.rateOn('AED', 'GBP', '2026-07-05'), C.rateOn('AED', 'GBP', '2026-06-10')];
  C.dom.fxOwnHist['AED>GBP'].push([C.iso(C.today()), 0.3]); C.dom.fxOwn['AED>GBP'] = 0.3;
  return { before, after: C.rateOn('AED', 'GBP', '2026-07-05'), today: C.rateOn('AED', 'GBP', C.iso(C.today())) }; }"""

async def main():
    fails = 0
    def ok(m, c, *x):
        nonlocal fails; print(('OK  ' if c else 'FAIL') + ' ' + m, *[json.dumps(v)[:300] for v in x] if not c else ''); fails += 0 if c else 1
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
        await pin(ctx)  # the tests' fixed "today" (tests/today.py)
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())  # offline: no live rate
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('sc.hide','0');localStorage.setItem('salaryCards',{json.dumps(json.dumps(data()))});sessionStorage.s=1}}")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(4000)
        for n, c, got in await pg.evaluate(T): ok(n, c, got)
        r = await pg.evaluate(OWN)
        ok('your own rate as it was then', r['before'] == [0.25, 0.2], r)
        ok('a new own rate today leaves 5 Jul as it was', r['after'] == 0.25 and r['today'] == 0.3, r)
        ok('no page errors', not errs, errs[:3])
        await b.close()
    print('ALL OK' if not fails else f'{fails} FAILED')
    if fails: raise SystemExit(1)
asyncio.run(main())
