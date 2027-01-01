"""Emirates NBD credit card statement, 2023 layout (build 159): read in full, the bank's totals check passes when the
statement has an instalment processing fee and VAT (the bank counts those as Other charges), and the
"CONVERSION TO INSTALLMENT" credit is the purchase moving into a Card EMI – not a refund, not income.
Builds its own PDF with tests/files/make_enbd_card_2023.py. Run with the repo on localhost:8765."""
import json, asyncio, sys, base64, subprocess, os, tempfile
from playwright.async_api import async_playwright
PDF = os.path.join(tempfile.mkdtemp(), 'card_2023.pdf')
subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), 'files', 'make_enbd_card_2023.py'), PDF], check=True)
D = {"tx": [], "settings": {"rules": {}, "imports": [], "cards": [], "plans": []}, "dom": {"accounts": [], "deposits": [], "loans": [], "rules": {}, "imports": []}, "dtx": []}
async def main():
    fails = 0
    def check(n, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', n, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(service_workers='block', timezone_id='Asia/Dubai')
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script("if(!sessionStorage.s){localStorage.clear();localStorage.setItem('salaryCards'," + json.dumps(json.dumps(D)) + ");sessionStorage.s=1}")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
        await pg.evaluate('window.__core.demoEnd && window.__core.demoEnd()')
        b64 = base64.b64encode(open(PDF, 'rb').read()).decode()
        await pg.evaluate("""async b64=>{const u=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)); await window.__app.importFile(new File([u],'card_2023.pdf',{type:'application/pdf'}))}""", b64)
        await pg.wait_for_timeout(800)
        rows = await pg.evaluate("window.__app.tx.map(t=>[t.date,t.amount,t.label,t.cat])")
        want = [['2023-02-26', -1200, 'Jumbo Electronics', 'shopping'], ['2023-02-26', 1200, 'Moved to Card EMI', 'loan'], ['2023-02-26', -49, None, 'charges'], ['2023-02-26', -2.45, 'VAT', 'charges'], ['2023-03-06', -100, 'Card EMI 01/12', 'loan']]
        for w in want: check(f'{w}', any(r[0] == w[0] and r[1] == w[1] and (w[2] is None or r[2] == w[2]) and r[3] == w[3] for r in rows), rows)
        check(f'5 lines, nothing extra ({len(rows)})', len(rows) == 5)
        imp = await pg.evaluate("window.__app.settings.imports[0]")
        check(f'period read and every bank total matches: {imp}', imp['from'] == '2023-02-14' and imp['to'] == '2023-03-06' and imp['ok'] is True)
        kinds = await pg.evaluate("window.__core.actItems().filter(x => Math.abs(Math.abs(x.a) - 1200) < .01).map(x => [x.a, window.__core.countAs(x)])")
        check(f'the purchase counts as spending once; the conversion is a move, never a refund {kinds}', sorted(kinds) == [[-1200, 'spend'], [1200, 'move']])
        pl = await pg.evaluate("window.__app.settings.plans.map(p=>[p.amt,p.n,p.paid])")
        check(f'the 12-month plan is found {pl}', pl == [[100, 12, 1]])
        # other wordings Emirates NBD used: the automatic direct-debit payment, and a whole balance moved into a plan (build 160)
        await pg.evaluate("""(() => { const C = window.__core, row = (id, d, amt, desc) => ({ id, date: d, desc, label: desc, key: desc, amount: amt, src: 'Emirates NBD card ••1234', onCard: true, card: '1234', cat: 'refund', balance: null, note: '' });
          C.tx.push(row('dd1', '2023-05-31', 100, 'DIRECT DEBIT.PAYMENT RECVD THANK YOU'), row('ip1', '2024-05-27', 900, 'Full balance IPP')); C.dataChanged(); C.renderAll(); })()""")
        await pg.wait_for_timeout(300)
        more = await pg.evaluate("['dd1', 'ip1'].map(id => { const t = window.__core.tx.find(x => x.id === id); return [t.label, t.cat, window.__core.countAs(window.__core.actItems().find(x => x.id === id) || { a: t.amount, t })]; })")
        check(f'"DIRECT DEBIT.PAYMENT RECVD" is a card payment, not a refund {more[0]}', more[0][1] == 'ccpay' and more[0][2] == 'move' and more[0][0] == 'Payment received')
        check(f'"Full balance IPP" is the balance moving into a Card EMI {more[1]}', more[1][:2] == ['Moved to Card EMI', 'loan'] and more[1][2] == 'move')
        check(f'no page errors {errs[:2]}', not errs)
        await b.close()
    print('\n' + ('ALL PASSED' if not fails else f'{fails} FAILED')); raise SystemExit(1 if fails else 0)
asyncio.run(main())
