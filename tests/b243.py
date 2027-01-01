"""Build 243: a payment keeps its bank message, the rename sheet says which payment it renames, a cut-short AutoPay SMS gets
the right bill's name, and a rename for one payment follows it when its SMS and statement rows fold together.
Made-up data. Run with the repo on localhost:8765."""
import json, asyncio
from playwright.async_api import async_playwright
from today import pin

ACC = [{'id': 'a1', 'bank': 'Indian Bank', 'type': 'Savings', 'last4': '1111', 'balance': 5000, 'balDate': '2026-12-01'}]
def st(i, d, kind, amt): return {'id': 's' + i, 'acct': 'a1', 'date': d, 'desc': f'UPI/AutoPay Zed Power {kind[:6]} /PPAUTOPAY{kind.upper()}@ybl/UPI/1{i}', 'amount': -amt, 'balance': 4000.0, 'seq': 1, 'label': 'Zed ' + kind, 'cat': 'bills', 'key': 'AUTOPAY ZED POWER ' + kind[:6].upper()}
DTX = [st('1', '2026-11-27', 'Electricity', 410.0), st('2', '2026-11-06', 'Broadband', 589.0), st('3', '2026-10-26', 'Electricity', 380.0), st('4', '2026-10-06', 'Broadband', 589.0)]
S = {'rules': {}, 'imports': [], 'plans': [], 'cards': [], 'passes': []}
DOM = {'accounts': ACC, 'deposits': [], 'loans': [], 'rules': {}, 'imports': []}

async def main():
    fails = 0
    def check(name, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(service_workers='block', viewport={'width': 390, 'height': 844})
        await pin(ctx)
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script("if(!sessionStorage.s){localStorage.clear();localStorage.setItem('sc.ftx.welcome','1');localStorage.setItem('salaryCards'," + json.dumps(json.dumps({'tx': [], 'settings': S, 'dom': DOM, 'dtx': DTX})) + ");sessionStorage.s=1}")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
        E = pg.evaluate
        msg = 'Rs.452.00 debited from a/c XX1111 towards mandate for AutoPay Zed on 20-12-26. Made-up test message.'
        r = await E("m => window.__core.addDom(452, 'AutoPay · Zed', false, { sms: true, smsT: m, acct: 'a1', date: '2026-12-20', id: 'dmT1' })", msg)
        t = await E("() => window.__core.dtx.find(x => x.id === 'dmT1')")
        el = await E("() => window.__core.dtx.find(x => x.id === 's1').label")
        check('a cut-short AutoPay SMS takes the name of the bill on the nearest day (electricity, not broadband)', r == '' and t and t['label'] == el and t['key'] == 'AUTOPAY ZED POWER ELECTR', [r, t and t['label'], t and t['key']])
        check('the record keeps the message that made it', t and t.get('smsT') == msg and t.get('sms') is True)
        # the detail sheet shows where it came from
        await E("() => window.__core.show('d-activity')"); await pg.wait_for_timeout(400)
        await E("() => document.querySelector('[data-dtx=dmT1]').click()"); await pg.wait_for_timeout(400)
        raw = await E("() => document.getElementById('dtdRaw').textContent")
        check('the payment sheet shows the bank message', 'From the message: ' + msg in raw, raw)
        await E("() => document.getElementById('dtxDlg').close()")
        # rename: the sheet names the payment, and a real tap on "Only this one" saves a rule for it alone
        await E("() => window.__core.openRename(window.__core.dtx.find(x => x.id === 'dmT1'), 'IN')"); await pg.wait_for_timeout(300)
        what = await E("() => document.getElementById('nmWhat').textContent")
        check('the rename sheet says which payment: date and amount', '20 Dec' in what and '452' in what, what)
        await pg.click('#nmDlg label:has-text("Only this one")'); await pg.fill('#nmIn', 'Home power'); await pg.click('#nmDlg button[value=save]'); await pg.wait_for_timeout(500)
        rules = await E("() => window.__core.settings.names")
        check('"Only this one" (tapped) saves a rule for this payment only', rules == [{'c': 'IN', 'id': 'dmT1', 'name': 'Home power'}], rules)
        check('the other electricity payments keep their name', await E("() => window.__core.dtx.find(x => x.id === 's1').label") == el)
        # the statement row for it arrives and the two fold: the rename follows
        await E("() => window.__core.archive('dtx', window.__core.dtx.find(x => x.id === 'dmT1'), 's9', 'Same payment')")
        check('a rename for one payment follows it into the row it folded into', await E("() => window.__core.settings.names.map(r => r.id)") == ['s9'], await E("() => window.__core.settings.names"))
        check('no page errors', not errs, errs[:3])
        await b.close()
    print('ALL OK' if not fails else f'{fails} FAILED'); return fails

if __name__ == '__main__': raise SystemExit(asyncio.run(main()))
