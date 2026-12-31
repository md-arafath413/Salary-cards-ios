"""Coming up: instalments settled by real payments (build 158). Made-up data, dates relative to today (Dubai).
A payment settles an instalment only with the provider's name + the exact amount + a date from 10 days before to
20 days after the due date; unsure cases ask Yes/No; part payments leave the rest due; refunds undo the link;
one payment settles one instalment; nothing is deleted. Run with the repo on localhost:8765:  python3 tests/settle.py"""
import json, asyncio, datetime as dt
from zoneinfo import ZoneInfo
from playwright.async_api import async_playwright
from today import pin, TODAY as _TODAY  # the tests' one fixed today (Dubai date), the same the browser runs on
T = _TODAY.date()
def mon(k, d=T):
    m = d.month - 1 + k; y = d.year + m // 12; m = m % 12 + 1
    import calendar; return dt.date(y, m, min(d.day, calendar.monthrange(y, m)[1]))
D = lambda x: x.isoformat()
first = mon(-2)                                   # instalments: 2 months ago, last month, today, next month
card = lambda i, d, amt, desc: {"id": i, "date": D(d), "desc": desc, "label": desc.title(), "key": desc, "amount": amt, "src": "Emirates NBD card ••1234", "onCard": True, "card": "1234", "cat": "bnpl", "balance": None, "note": ""}
TX = [card('a1', first, -50, 'TAMARA DUBAI ARE'),                          # #1 on the day
      card('a2', mon(-1) + dt.timedelta(days=5), -50, 'TAMARA DUBAI ARE'),  # #2 posted 5 days late
      card('a3', T - dt.timedelta(days=3), -50, 'TAMARA DUBAI ARE'),        # #3 paid 3 days early
      card('x1', T - dt.timedelta(days=1), -50, 'NOON PAYMENTS DUBAI ARE'), # same amount, no provider name: never linked
      card('d1', T - dt.timedelta(days=2), -30, 'POSTPAY DUBAI ARE'),       # two Postpay plans of 30 due today: ask
      card('p1', T - dt.timedelta(days=1), -40, 'TABBY FZ LLC DUBAI ARE')]  # less than Tabby's 100: ask, part payment
PL = [{"id": "pS", "prov": "Tamara", "name": "Shoes", "amt": 50, "n": 4, "paid": 0, "first": D(first)},
      {"id": "pA", "prov": "Postpay", "name": "Phone", "amt": 30, "n": 3, "paid": 0, "first": D(T)},
      {"id": "pB", "prov": "Postpay", "name": "Watch", "amt": 30, "n": 3, "paid": 0, "first": D(T)},
      {"id": "pT", "prov": "Tabby", "name": "TV", "amt": 100, "n": 4, "paid": 0, "first": D(T - dt.timedelta(days=2))},
      {"id": "pM", "prov": "Tamara", "name": "Bag", "amt": 77, "n": 3, "paid": 2, "first": D(mon(-2))}]  # marked by hand, no payments
DATA = {"tx": TX, "settings": {"rules": {}, "imports": [], "cards": [{"last4": "1234"}], "plans": PL}, "dom": {"accounts": [], "deposits": [], "loans": [], "rules": {}, "imports": []}, "dtx": []}
async def main():
    fails = 0
    def check(n, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', n, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', timezone_id='Asia/Dubai')
        await pin(ctx)  # the tests' fixed "today" (tests/today.py)
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}}")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3500)
        await pg.evaluate("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait','hideamt');window.__core.dataChanged(); window.__core.renderAll()"); await pg.wait_for_timeout(400)
        plan = lambda pid: pg.evaluate(f"(() => {{ const p = window.__core.settings.plans.find(x => x.id === '{pid}'); return {{ paid: p.paid, links: p.links || {{}}, no: p.no || [] }}; }})()")
        asks = lambda: pg.evaluate("window.__core.planAsks().map(a => [a.p.id, a.i, a.t.id, !!a.part])")
        due = lambda: pg.evaluate("window.__core.toPay().filter(x => x.prov).map(x => [x.prov + ' ' + x.name, x.of, x.amt, !!x.late])")
        S = await plan('pS')
        check(f'on the day, 5 days late and 3 days early: instalments 1–3 paid and linked {S}', S['paid'] == 3 and [S['links'][k]['ids'] for k in ('0', '1', '2')] == [['a1'], ['a2'], ['a3']])
        check('a payment without the provider\'s name is never linked', 'x1' not in json.dumps(await pg.evaluate("window.__core.settings.plans")))
        A = await asks()
        check(f'two plans could take the same payment: Pocket asks, links neither {A}', any(a[2] == 'd1' for a in A) and not (await plan('pA'))['links'] and not (await plan('pB'))['links'])
        check('the payment is asked about once, not for both plans', sum(a[2] == 'd1' for a in A) == 1)
        check('less than the instalment: asked as a part payment', any(a[2] == 'p1' and a[3] for a in A))
        M = await plan('pM'); check(f'marked paid by hand, no payment found: stays as you marked it {M}', M['paid'] == 2 and not M['links'])
        # Home shows the questions with Yes / No
        n = await pg.evaluate("document.querySelectorAll('#hubDue [data-planyes]').length"); check(f'Home shows the questions with Yes/No ({n})', n == 2)
        hh = await pg.evaluate("document.querySelector('#v-hub .cu-h .hc-h').getBoundingClientRect().height")
        check(f'the "Coming up" heading sits on one line ({hh:.0f} px)', hh < 50)
        await pg.add_style_tag(content='#auth,#splash,.tabbar{display:none!important}')
        await pg.locator('#hubDue').locator('xpath=..').screenshot(path='/tmp/cu_asks.png')
        # Yes to the part payment: 60 left, still due
        await pg.evaluate("document.querySelector('#hubDue [data-planyes^=\"pT|\"]').click()"); await pg.wait_for_timeout(500)
        d = [x for x in await due() if x[0] == 'Tabby TV']
        check(f'Yes to a part payment: the rest stays due {d}', d and d[0][2] == 60)
        txt = await pg.evaluate("document.getElementById('hubDue').innerText")
        check('Home says how much of it is paid', '40.00 paid' in txt or '40 paid' in txt, txt)
        # the rest arrives: settled
        await pg.evaluate(f"(() => {{ window.__core.tx.push({json.dumps(card('p2', T, -60, 'TABBY FZ LLC DUBAI ARE'))}); window.__core.persist([], true); window.__core.dataChanged(); window.__core.renderAll(); }})()"); await pg.wait_for_timeout(400)
        Tt = await plan('pT'); check(f'the rest paid later: the instalment is paid {Tt}', Tt['paid'] == 1 and sorted(Tt['links']['0']['ids']) == ['p1', 'p2'])
        # No to the Postpay question: never asked again
        await pg.evaluate("document.querySelector('[data-planno$=\"|d1\"]').click()"); await pg.wait_for_timeout(400)
        A2 = await asks(); check(f'No for one plan: asked about the other plan instead, still not linked by itself {A2}', any(a[0] == 'pB' and a[2] == 'd1' for a in A2) and not (await plan('pB'))['links'])
        await pg.evaluate("document.querySelector('[data-planno$=\"|d1\"]').click()"); await pg.wait_for_timeout(400)
        check('No for both: never asked about that payment again', not any(a[2] == 'd1' for a in await asks()))
        # a refund of a linked payment: the instalment is due again
        await pg.evaluate(f"(() => {{ window.__core.tx.push({json.dumps(card('r3', T, 50, 'TAMARA REFUND DUBAI ARE'))}); window.__core.dataChanged(); window.__core.renderAll(); }})()"); await pg.wait_for_timeout(400)
        S2 = await plan('pS'); check(f'a refund of the linked payment: instalment 3 is due again {S2["paid"]}', S2['paid'] == 2 and '2' not in S2['links'])
        check('…and shows in Coming up', any(x[0] == 'Tamara Shoes' and x[1] == '3 of 4' for x in await due()))
        # a linked payment you delete: unlinked, instalment due again; nothing else removed
        await pg.evaluate("(() => { const C = window.__core, i = C.tx.findIndex(t => t.id === 'r3'); C.tx.splice(i, 1); C.dataChanged(); C.renderAll(); })()"); await pg.wait_for_timeout(300)
        S3 = await plan('pS'); check(f'refund removed again: the payment settles it again {S3["paid"]}', S3['paid'] == 3)
        # duplicates: the same payment imported twice can only settle one instalment
        await pg.evaluate(f"(() => {{ window.__core.tx.push({json.dumps({**card('a4', mon(1), -50, 'TAMARA DUBAI ARE')})}); window.__core.dataChanged(); window.__core.renderAll(); }})()"); await pg.wait_for_timeout(300)
        ids = [i for L in (await plan('pS'))['links'].values() for i in L['ids']]
        check(f'one payment, one instalment: no id used twice {ids}', len(ids) == len(set(ids)))
        # traceable: the payment's sheet says what it paid
        await pg.evaluate("location.hash='transactions'"); await pg.wait_for_timeout(500)
        await pg.evaluate("document.querySelector('[data-txid=\"a2\"]').click()"); await pg.wait_for_timeout(300)
        raw = await pg.evaluate("document.getElementById('txdRaw').textContent")
        check(f'the payment says which instalment it paid: "{raw}"', 'Pays Tamara – Shoes, 2 of 4' in raw)
        await pg.evaluate("document.getElementById('txDlg').close()")
        # the full list: Paid section with where it was paid from
        await pg.evaluate("location.hash='reminders'"); await pg.wait_for_timeout(500)
        rl = await pg.evaluate("document.getElementById('remList').innerText")
        check('the full list has a Paid section with the account', 'Paid' in rl and 'Tamara – Shoes (2/4)' in rl and 'ENBD' in rl, rl[:300])
        n_tx = await pg.evaluate("window.__core.tx.length"); n_pl = await pg.evaluate("window.__core.settings.plans.length")
        check(f'nothing deleted: payments {n_tx}, plans {n_pl}', n_tx == len(TX) + 2 and n_pl == len(PL))
        check(f'no page errors {errs[:2]}', not errs)
        await b.close()
    print('\n' + ('ALL PASSED' if not fails else f'{fails} FAILED')); raise SystemExit(1 if fails else 0)
asyncio.run(main())
