"""Build 244, made-up data:
1. SMS time: the shortcut's stamp in the phone's own words ("@ 20 Dec 2026 at 1:12 AM") or ISO dates each message; a text that
   waited offline keeps the time it came in, a purchase just before midnight stays on its day; no stamp = "time not known", said.
2. A card payment shows as two rows, each named by its side, linked in the payment sheet; the card side is never income.
3. AutoPay SMS with a cut-short biller: told apart by day and amount (a fixed broadband bill by its amount); old rows healed;
   a rename of the cut-short name reaches only payments of about the same amount.
Run with the repo on localhost:8765."""
import json, asyncio
from playwright.async_api import async_playwright
from today import pin
PAY = "Payment of AED 100.00 towards your Credit Card ending 9002 on 18/12/2026 was received through Online / Mobile Banking. Your available limit is AED 98.78."
BUY = "Purchase of AED 14.00 with Credit Card ending 9002 at ZED MART, DUBAI. Avl Cr. Limit is AED 84.78"
BUY2 = "Purchase of AED 6.50 with Credit Card ending 9002 at ZED SHOP, DUBAI. Avl Cr. Limit is AED 78.28"
IN1 = "A/c *8642 debited by Rs.720.00 towards mandate for AutoPay Zed on 19-12-26.RRN:100000000009.Avl bal is Rs.40000.00 -INDIAN BANK"
def st(i, d, kind, amt): return {'id': 's' + i, 'acct': 'a1', 'date': d, 'desc': f'UPI/AutoPay Zed Power {kind[:6]} /PPAUTOPAY{kind.upper()}@ybl/UPI/1{i}', 'amount': -amt, 'balance': 4000.0, 'seq': 1, 'label': 'Zed ' + kind, 'cat': 'bills', 'key': 'AUTOPAY ZED POWER ' + kind[:6].upper()}
DTX = [st('1', '2026-11-20', 'Electricity', 1210.0), st('2', '2026-11-24', 'Broadband', 707.0), st('3', '2026-10-21', 'Electricity', 380.0), st('4', '2026-10-24', 'Broadband', 707.0),
       {'id': 'old1', 'acct': 'a1', 'date': '2026-12-21', 'desc': 'AutoPay · Zed', 'amount': -455.0, 'balance': None, 'seq': 0, 'label': 'AutoPay · Zed', 'key': 'AUTOPAY · ZED', 'cat': 'other', 'manual': True, 'sms': True}]
TX = [{'id': 'b1', 'date': '2026-12-18', 'desc': 'CREDIT CARD PAYMENT CC NO.-5555-4XXX-XXXX-9002 RMA REF NO.-EBI000000000000', 'label': 'CREDIT CARD PAYMENT', 'amount': -100.0, 'balance': 900.0, 'cat': 'ccpay', 'src': 'Emirates NBD Current Account ••1111', 'key': 'CREDIT CARD PAYMENT'}]
DATA = {"tx": TX, "settings": {"rules": {}, "imports": [], "plans": [], "cards": [{"id": "c1", "bank": "Emirates NBD", "last4": "9002", "limit": 1000}]},
        "dom": {"accounts": [{"id": "a1", "bank": "Indian Bank", "type": "Savings", "last4": "8642", "balance": 40000, "asOf": "2026-12-01"}], "deposits": [], "loans": [], "rules": {}, "imports": []}, "dtx": DTX}
async def main():
    fails = 0
    def check(name, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', timezone_id='Asia/Dubai')
        await pin(ctx)
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('sc.ftx.welcome','1');localStorage.setItem('sc.hide','0');localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}}")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
        E = pg.evaluate
        await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait')")
        # 3b first: the old SMS row from before this build is named by the statement now (electricity: day 21, amount 455)
        o = await E("window.__core.dtx.find(x => x.id === 'old1')")
        check('an old cut-short AutoPay SMS row is named from the statement (455 fits no fixed bill: the electricity that varies)', o and o['key'] == 'AUTOPAY ZED POWER ELECTR', o and o['key'])
        # 1. a delivery that waited offline: each message keeps its own time, in the phone's words (narrow space before AM) or ISO
        note = '<<<SMS>>> @ 20 Dec 2026 at 1:12\u202fAM ' + PAY + ' <<<SMS>>> @ 19 Dec 2026 at 11:40 PM ' + BUY + ' <<<SMS>>> @2026-12-20T09:05:00+0400 ' + IN1 + ' <<<SMS>>> ' + BUY2
        await E(f"window.__core.importInbox({{id:'b1',where:'sms',note:{json.dumps(note)}}})"); await pg.wait_for_timeout(1000)
        T = await E("window.__core.tx.filter(t => t.sms).map(t => [t.amount, t.date, new Date(t.at).toTimeString().slice(0, 5), t.cat, t.label, !!t.atGuess])")
        buy = [x for x in T if x[0] == -14]; pay = [x for x in T if x[0] == 100]; b2 = [x for x in T if x[0] == -6.5]
        check('a purchase at 11:40 PM stays on its day with its time (not the day it reached Pocket)', buy and buy[0][1:3] == ['2026-12-19', '23:40'], buy)
        check('the card payment: the bank’s date in the text, the time it came in', pay and pay[0][1:3] == ['2026-12-18', '01:12'], pay)
        i1 = await E("(t => t && [t.date, new Date(t.at).toTimeString().slice(0, 5), t.key])(window.__core.dtx.find(x => x.sms && x.amount === -720))")
        check('an India SMS keeps the time it came in (ISO stamp)', i1 and i1[1] == '09:05', i1)
        check('a fixed bill (broadband 707) is told apart by its amount, even near the electricity day', i1 and i1[2] == 'AUTOPAY ZED POWER BROADB', i1)
        check('a message with no stamp: its time is marked not known', b2 and b2[0][5] is True, b2)
        check('…and Pocket says the shortcut isn’t sending times', await E("(p => p && p.k)(window.__core.smsProblem())") == 'stamp')
        await E("delete window.__core.settings.smsHealth.nostamp")
        await E(f"window.__core.importInbox({{id:'b9',where:'sms',note:{json.dumps('<<<SMS>>> ' + BUY2)}}})"); await pg.wait_for_timeout(600)
        check('an old text resent from the queue without a time is not reported as missing one', not await E("window.__core.settings.smsHealth.nostamp"))
        # 2. the card payment: two rows, named by side, linked; the card side is never income
        check('the card side is named “Payment received”, a card payment (not money received)', pay and pay[0][3:5] == ['ccpay', 'Payment received'], pay)
        acct = await E("(t => t && [t.label, t.cat])(window.__core.tx.find(x => x.id === 'b1'))")
        check('the account side is named “Paid card ••9002”', acct == ['Paid card ••9002', 'ccpay'], acct)
        K = await E("(x => window.__core.countAs(x))(window.__core.actItems().find(x => x.a === 100))")
        check('the card side counts as a move, never income', K == 'move', K)
        pid0 = await E("window.__core.tx.find(t => t.sms && t.amount === 100).id")
        await E(f"window.__core.openRename(window.__core.tx.find(x => x.id === '{pid0}'), 'AE')"); await pg.wait_for_timeout(300)
        await pg.click('#nmDlg label:has-text("Only this one")'); await pg.fill('#nmIn', 'My card top-up'); await pg.click('#nmDlg button[value=save]'); await pg.wait_for_timeout(600)
        K2 = await E("(x => [x.t, window.__core.countAs(x)])(window.__core.actItems().find(x => x.a === 100))")
        check('a name you give the card side keeps it a move (not income)', K2 == ['My card top-up', 'move'], K2)
        await E("window.__core.settings.names = []; window.__core.persist([], true); window.__core.renderAll()"); await pg.wait_for_timeout(600)
        pid = await E("window.__core.tx.find(t => t.sms && t.amount === 100).id")
        await E("window.__core.show('transactions')"); await pg.wait_for_timeout(300)
        await E(f"(f => {{ f.dataset.txid = '{pid}'; document.body.append(f); f.click(); f.remove(); }})(document.createElement('span'))"); await pg.wait_for_timeout(400)
        L = await E("[!document.getElementById('txdPair').classList.contains('hide'), document.getElementById('txdPair').textContent, document.getElementById('txdRaw').textContent]")
        check('its sheet links the other side', L[0] and 'paid from your account' in L[1], L[:2])
        check('…and says when the SMS came in', 'SMS came in 20 Dec, 01:12' in L[2], L[2][:120])
        await E("document.getElementById('txdPair').click()"); await pg.wait_for_timeout(400)
        check('tapping the link opens the account side', await E("document.getElementById('txDlg').dataset.tid") == 'b1')
        await E("document.getElementById('txDlg').close()")
        # 3c. a rename of the cut-short name (no statement row for it) reaches only payments of about that amount
        await E("""(() => { const C = window.__core; C.dtx.push({ id: 'n1', acct: 'a1', date: '2026-12-05', desc: 'AutoPay · Qxz', amount: -725, balance: null, seq: 0, label: 'AutoPay · Qxz', key: 'AUTOPAY · QXZ', cat: 'other', manual: true, sms: true },
          { id: 'n2', acct: 'a1', date: '2026-12-12', desc: 'AutoPay · Qxz', amount: -380, balance: null, seq: 0, label: 'AutoPay · Qxz', key: 'AUTOPAY · QXZ', cat: 'other', manual: true, sms: true }); C.dpersist([], true); })()"""); await pg.wait_for_timeout(500)
        await E("window.__core.openRename(window.__core.dtx.find(x => x.id === 'n1'), 'IN')"); await pg.wait_for_timeout(300)
        await pg.fill('#nmIn', 'Broadband'); await pg.click('#nmDlg button[value=save]'); await pg.wait_for_timeout(600)
        N = await E("['n1', 'n2'].map(id => window.__core.dtx.find(x => x.id === id).label)")
        check('renaming one cut-short AutoPay payment (All matching) leaves a bill of another amount alone', N == ['Broadband', 'AutoPay · Qxz'], N)
        check('no page errors', not errs, errs[:3])
        await b.close()
    print('ALL OK' if not fails else f'{fails} FAILED'); return fails
if __name__ == '__main__': raise SystemExit(asyncio.run(main()))
