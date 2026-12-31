"""Build 223 (Phase 2, one account list and one ledger view), made-up data only.
A made-up new user: two Emirates NBD credit cards (••1111 and ••2222), an add-on card ••3333 on ••1111, a UAE bank that
isn't Emirates NBD (Gulf Test Bank), cash in a third country (GB), and a card number Pocket doesn't know (••4444).
- every Activity row names an account from the one list; an add-on's rows count on its main card; two cards keep their own figures
- the unknown card is asked about once, never guessed; the answer moves its rows to the card you name
- Accounts shows each card on its own row; the + sheet records on any card, the other UAE bank, and the third country"""
import json, asyncio, pathlib, sys, datetime
from playwright.async_api import async_playwright
from today import pin, TODAY as _TODAY  # the tests' one fixed today (Dubai date), the same the browser runs on
T = _TODAY.date(); D = lambda k: (T - datetime.timedelta(days=k)).isoformat()
S0 = D(20)
def row(i, card, amt, k=3): return {"id": f"t{i}", "date": D(k), "desc": f"TEST SHOP {i}", "label": f"Test Shop {i}", "amount": amt, "cat": "shopping", "src": f"Emirates NBD card ••{card}", "onCard": True, "card": card}
TX = [row(1, '1111', -100), row(2, '1111', -50), row(3, '2222', -70), row(4, '3333', -30),
      {"id": "m4", "date": D(2), "desc": "TEST CAFE", "label": "Test Cafe", "amount": -12, "cat": "food", "src": "Manual", "paid": "card", "card": "4444", "kind": "sms"},
      {"id": "a1", "date": D(5), "desc": "TEST SALARY", "label": "Salary", "amount": 5000, "balance": 5000, "cat": "salary", "src": "Emirates NBD Current Account ••9001"}]
card = lambda l4, out, lim: {"id": "c" + l4, "last4": l4, "name": f"Credit card ••{l4}", "limit": lim, "balance": out, "stmt": out, "minDue": 10, "due": D(-10), "rate": 3.25, "shield": False,
                             "live": {"outstanding": out, "available": lim - out, "asOf": S0, "at": 1}}
DATA = {"tx": TX, "dtx": [], "dom": {"accounts": [], "wallet": {}},
        "settings": {"rules": {}, "imports": [], "region": "AE", "cards": [dict(card('1111', 1000, 5000), addOns=['3333']), card('2222', 400, 3000)],
                     "banks": [{"id": "gt1", "bank": "Gulf Test Bank", "country": "AE", "type": "current", "last4": "5555", "cur": "AED"}],
                     "world": {"closed": {}, "bnpl": [], "cash": ["GB"]}, "wtx": []}}
async def main():
    fails = 0
    def ok(m, c, *x):
        nonlocal fails; print(('OK  ' if c else 'FAIL') + ' ' + m, *x); fails += 0 if c else 1
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
        await pin(ctx)  # the tests' fixed "today" (tests/today.py)
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('sc.hide','0');localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}}")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        E = pg.evaluate; W = pg.wait_for_timeout
        await pg.goto('http://localhost:8765/index.html'); await W(3000)
        await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait')")
        acc = await E("Object.fromEntries(window.__core.actItems().filter(x => /^t|^m4|^a1/.test(x.id)).map(x => [x.id, x.acct]))")
        ok('each row names its account; the add-on counts on its main card', acc == {'t1': 'card:1111', 't2': 'card:1111', 't3': 'card:2222', 't4': 'card:1111', 'm4': 'card:?4444', 'a1': 'enbd-acct'}, acc)
        res = await E("window.__core.actItems().filter(x => !x.acct.startsWith('card:?') && !window.__core.account(x.acct)).map(x => x.id)")
        ok('every other row is an account in the list', res == [], res)
        tot = await E("window.__core.settings.cards.map(c => [c.last4, window.__core.cardTotal(c).out])")
        ok('two cards keep their own owed: ••1111 = 1,000 + 180 since (add-on included), ••2222 = 400 + 70', tot == [['1111', 1180], ['2222', 470]], tot)
        await E("window.__core.show('reminders')"); await W(500)
        nf = await E("[...document.querySelectorAll('#v-reminders .nf-i')].map(e => e.textContent).join(' | ')")
        ok('the unknown card is asked about, once', nf.count('Card ending 4444 isn’t set up') == 1, nf[:600])
        # answer: an add-on to ••2222
        await E("document.querySelector('[data-nfact=\"cardask|4444\"]').click()"); await W(500)
        await E("(() => { const s = document.querySelector('#pkSheet select, #pkSheet [data-pkv]'); })()")
        await E("(() => { const b = [...document.querySelectorAll('#pkSheet [data-pkv]')].find(x => x.dataset.pkv === 'add:2222'); if (b) b.click(); else { const s = document.querySelector('#pkSheet select'); s.value = 'add:2222'; s.dispatchEvent(new Event('change', { bubbles: true })); } })()"); await W(200)
        await E("document.querySelector('#pkSheet .pk-ok').click()"); await W(600)
        r = await E("[window.__core.accountOf(window.__core.tx.find(t => t.id === 'm4')), window.__core.settings.cards[1].addOns, window.__core.cardTotal(window.__core.settings.cards[1]).out, window.__core.unknownCards().length]")
        ok('the answer moves its rows to ••2222, and the question goes', r == ['card:2222', ['4444'], 482, 0], r)
        await E("window.__core.show('accounts')"); await W(500)
        rows = await E("[...document.querySelectorAll('#v-accounts [data-ovgo=\"crd\"]')].map(e => e.dataset.ovcard)")
        ok('Accounts shows each card on its own row', rows == ['1111', '2222'], rows)
        await E("document.querySelector('#v-accounts [data-ovcard=\"2222\"]').click()"); await W(600)
        pgc = await E("window.__core.ovCardId()")
        ok('opening ••2222 opens ••2222', pgc == 'card:2222', pgc)
        # quick add: the choices, then one on ••2222, one at the other UAE bank, one in GB
        opts = await E("(() => { window.__core.openQuick({ where: 'uae' }); return [...document.querySelectorAll('#qkPay [data-pay]')].map(b => b.dataset.pay); })()")
        ok('+ offers both cards and the other UAE bank', 'card:1111' in opts and 'card:2222' in opts and 'bank:gt1' in opts, opts)
        await E("for (const d of document.querySelectorAll('dialog[open]')) d.close()")
        sv = await E("""(() => { const C = window.__core; const a = C.quickSave ? 0 : 1; return a; })()""")
        add = await E("""(async () => { const C = window.__core, out = [];
          for (const [pay, where, note] of [['card:2222', 'uae', 'Test Bakery'], ['bank:gt1', 'uae', 'Test Pharmacy'], ['cash:GB', 'GB', 'Test Tea Room']]) {
            C.openQuick({ where, pay, lock: true }); document.getElementById('qkAmt').value = '9'; document.getElementById('qkNote').value = note;
            document.getElementById('qkSave').click(); await new Promise(r => setTimeout(r, 900)); for (const d of document.querySelectorAll('dialog[open]')) d.close(); }
          const t = C.tx.find(x => x.label === 'Test Bakery' || x.desc === 'Test Bakery'), w = (C.settings.wtx || []);
          return [t && C.accountOf(t), (w.find(x => x.desc === 'Test Pharmacy') || {}).item, (w.find(x => x.desc === 'Test Tea Room') || {}).item]; })()""")
        ok('the + sheet records on ••2222, at the other UAE bank, and in GB', add == ['card:2222', 'bank:gt1', 'cash:GB'], add)
        nm = await E("Object.fromEntries(window.__core.actItems().filter(x => /Test Pharmacy|Test Tea Room|Test Bakery/i.test(x.t + ' ' + (x.note || '') + ' ' + (x.desc || ''))).map(x => [x.t + '|' + x.desc, x.w]))")
        ok('Activity names each by its own account (with two cards, the card number too)', 'Gulf Test Bank' in nm.get('Test Pharmacy|undefined', '') and 'ending 2222' in nm.get('Test|Test Bakery', '') and 'Cash' in nm.get('Test Tea Room|undefined', ''), nm)
        ok('no page errors', not errs, errs[:3])
        await b.close()
    print('ALL OK' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
asyncio.run(main())
