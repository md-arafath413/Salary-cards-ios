"""Credit-card bill: every payment counted exactly once, whatever shows it (account statement, app export, SMS,
card statement) and in whatever order it arrives; statement minimum, paid since, minimum left and the amount
that avoids interest stay separate values. Made-up data only. Run with the repo served on localhost:8765:
  python3 tests/cardpay.py"""
import json, asyncio
from playwright.async_api import async_playwright
from today import pin

ACCT, CARD = 'Emirates NBD Current Account ••9001', 'Emirates NBD card ••4242'
STMT = '2026-12-06'
def card(last4='4242', total=10000.00, minimum=1000.00, stmt=STMT):
    return {'id': 'c' + last4, 'last4': last4, 'name': f'Credit card ••{last4}', 'limit': 15000, 'balance': total, 'stmt': total, 'minDue': minimum,
            'due': '2026-12-31', 'rate': 3.25, 'info': {'stmtDate': stmt, 'totalDue': total, 'minDue': minimum, 'due': '2026-12-31', 'current': total, 'limit': 15000, 'available': 5000}}
n = 0
def row(side, date, amount, desc=None, card4='4242', hand=False):
    """side 'acct': money leaving the account for the card; 'card': money reaching the card. hand = an SMS/typed entry."""
    global n; n += 1
    if side == 'acct':
        return {'id': f'r{n}', 'date': date, 'amount': -amount, 'desc': desc or f'CC NO.-424242XXXXXX{card4} RMA REF NO.-EBI{n:010d}', 'cat': 'ccpay',
                'src': 'Manual' if hand else ACCT, **({'paid': 'acct', 'kind': 'sms'} if hand else {'card': card4, 'balance': 1000})}
    return {'id': f'r{n}', 'date': date, 'amount': amount, 'desc': desc or ('Card payment' if hand else 'TRANSFER PAYMENT RECEIVED THANK YOU'), 'cat': 'ccpay', 'card': card4,
            **({'src': 'Manual', 'paid': 'card', 'kind': 'sms'} if hand else {'src': CARD, 'onCard': True})}

# name, rows, cards, expected (paid, minimum left, to avoid interest) for card 4242
CASES = [
    ('R1 shape: account row + card SMS, same payment', [row('acct', '2026-12-07', 1500), row('card', '2026-12-07', 1500, hand=True)], None, (1500, 0, 8500)),
    ('R1 shape, arriving the other way round', [row('card', '2026-12-07', 1500, hand=True), row('acct', '2026-12-07', 1500)], None, (1500, 0, 8500)),
    ('account row only', [row('acct', '2026-12-07', 1500)], None, (1500, 0, 8500)),
    ('card SMS only', [row('card', '2026-12-07', 1500, hand=True)], None, (1500, 0, 8500)),
    ('card statement row only (paid from another bank)', [row('card', '2026-12-09', 400)], None, (400, 600, 9600)),
    ('account row + card SMS + card statement row', [row('acct', '2026-12-07', 1500), row('card', '2026-12-07', 1500, hand=True), row('card', '2026-12-08', 1500)], None, (1500, 0, 8500)),
    ('the same SMS read twice', [row('card', '2026-12-07', 700, hand=True), row('card', '2026-12-07', 700, hand=True)], None, (700, 300, 9300)),
    ('two partial payments, both sides', [row('acct', '2026-12-08', 300), row('card', '2026-12-08', 300), row('acct', '2026-12-12', 200), row('card', '2026-12-13', 200, hand=True)], None, (500, 500, 9500)),
    ('two equal payments, days apart', [row('acct', '2026-12-08', 100), row('card', '2026-12-08', 100), row('acct', '2026-12-11', 100), row('card', '2026-12-11', 100)], None, (200, 800, 9800)),
    ('payment before the statement does not count', [row('acct', '2026-12-04', 900), row('card', '2026-12-05', 900)], None, (0, 1000, 10000)),
    ('more than the statement', [row('acct', '2026-12-08', 12000)], None, (12000, 0, 0)),
    ('next cycle starts from zero', [row('acct', '2026-12-07', 1500), row('card', '2026-12-07', 1500, hand=True)], [card(stmt='2027-01-06')], (0, 1000, 10000)),
    ('a payment to another card is not this card\'s', [row('acct', '2026-12-07', 800, card4='5555'), row('card', '2026-12-07', 800, card4='5555')], [card(), card('5555')], (0, 1000, 10000)),
] + [(f'card number written {d!r}', [row('acct', '2026-12-07', 250, desc=d)], None, (250, 750, 9750)) for d in [
    'CREDIT CARD PAYMENT 4242-4XXX-XXXX-4242', 'CREDIT CARD PAYMENT 4242 4XXX XXXX 4242', 'CREDIT CARD PAYMENT 42424XXXXXXXXX4242',
    'CREDIT CARD PAYMENT CC NO.-4242-4XXX-XXXX-4242 RMA REF NO.-EBIB9D99E9A', 'PAYMENT TO CARD ENDING 4242', 'CC PAYMENT ****4242']]

DATA = {'tx': [], 'settings': {'rules': {}, 'imports': [], 'cards': [], 'plans': []}, 'dom': {'accounts': [], 'deposits': [], 'loans': [], 'rules': {}, 'imports': []}, 'dtx': []}

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', timezone_id='Asia/Dubai')
        await pin(ctx)  # the tests' fixed "today" (tests/today.py)
        await ctx.route(lambda u: not u.startswith('http://localhost') or u.endswith('.mp4'), lambda r: r.abort())
        await ctx.add_init_script(f"""if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}}""")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
        fails = 0
        def check(name, ok, got=''):
            nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name, '' if ok else got)
        for name, rows, cards, (paid, left, avoid) in CASES:
            got = await pg.evaluate("""([rows, cards]) => { const C = window.__core; C.tx.splice(0, C.tx.length, ...rows); C.settings.cards = cards;
              const c = cards[0], B = C.cardBill(c), L = C.liveCalc(c), N = C.cardNow(c), R = C.upcomingList(60).filter(x => x.what.includes(c.last4));
              return { paid: B.paid, left: B.minLeft, avoid: B.toAvoid, min: B.min, total: B.total, lMin: L.minLeft, lAvoid: L.toAvoid, nowPaid: N.paid, rem: R.map(x => x.amt) }; }""", [rows, cards or [card()]])
            ok = (got['paid'], got['left'], got['avoid']) == (paid, left, avoid) and got['min'] == 1000 and got['total'] == 10000
            ok = ok and (got['lMin'], got['lAvoid']) == (left, avoid) and got['nowPaid'] == paid   # every screen reads the same bill
            ok = ok and (got['rem'] == ([left] if left else []))                                    # reminder: only what's left of the minimum
            check(name, ok, got)
        # shuffling the rows never changes the bill
        rows = [row('acct', '2026-12-07', 1500), row('card', '2026-12-07', 1500, hand=True), row('card', '2026-12-08', 1500), row('acct', '2026-12-12', 200), row('card', '2026-12-12', 200)]
        res = await pg.evaluate("""(rows) => { const C = window.__core, out = new Set(); C.settings.cards = [""" + json.dumps(card()) + """];
          for (let k = 0; k < 24; k++) { const r = rows.slice(); for (let i = r.length - 1; i > 0; i--) { const j = (k * 7 + i * 13) % (i + 1); [r[i], r[j]] = [r[j], r[i]]; }
            C.tx.splice(0, C.tx.length, ...r); out.add(C.cardBill(C.settings.cards[0]).paid); } return [...out]; }""", rows)
        check(f'24 arrival orders, one answer: {res}', res == [1700])
        # the account's own reading of every masked form (shared reader)
        r = await pg.evaluate("""['CC NO.-424242XXXXXX4242 RMA REF NO.-EBI1','CREDIT CARD PAYMENT 4242-4XXX-XXXX-4242','CC PAYMENT ****4242','PAYMENT TO CARD ENDING 4242'].map(d => window.__core.describe ? window.__core.describe(d, -100) : null).map(x => x && [x.card, x.cat])""")
        check(f'describe() reads the card and calls it a card payment: {r}', all(x == ['4242', 'ccpay'] for x in r))
        check(f'no page errors {errs[:3]}', not errs)
        # the due date gone by, the minimum unpaid: the reminder stays, late (it used to vanish the day after the due date)
        late = await pg.evaluate("""(c) => { const C = window.__core; C.tx.splice(0, C.tx.length); c.due = c.info.due = '2026-12-15'; c.info.stmtDate = '2026-11-20'; C.settings.cards = [c];
          const R = C.reminders(60).filter(x => x.src === 'cards'); return R.map(x => [x.amt, x.late, x.date]); }""", card(stmt='2026-11-20'))
        check('an unpaid minimum past its due date stays, as late', late == [[1000, True, '2026-12-15']], late)
        paid = await pg.evaluate("""(rows) => { const C = window.__core; C.tx.splice(0, C.tx.length, ...rows); return C.reminders(60).filter(x => x.src === 'cards').length; }""", [row('acct', '2026-12-18', 1000)])
        check('…and goes once the minimum is paid (even after the due date)', paid == 0, paid)
        # one rule for every source: a date gone by and still to do is overdue
        od = await pg.evaluate("""() => { const C = window.__core; C.tx.splice(0, C.tx.length); C.settings.cards = [];
          C.dom.loans = [{ id: 'l1', name: 'Test loan', principal: 10000, rate: 10, start: '2026-01-10', months: 12, emiDay: 10, paid: 0 }];
          return C.reminders(60).filter(x => x.date < '2026-12-20' && !x.income).map(x => [x.src, !!x.late]); }""")
        check('anything overdue is marked late, from every source', all(l for _, l in od), od)
        print('\n' + ('ALL PASSED' if not fails else f'{fails} FAILED')); await b.close()
        raise SystemExit(1 if fails else 0)
asyncio.run(main())
