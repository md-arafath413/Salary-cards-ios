"""Build 164, made-up data: Coming up holds only payments; top-ups bought every few days aren't a subscription; an SMS
shop name keeps its own words ("Digital Dubai, Dubai"); Tabby Card has its own black tile; tucked cards' logos one
height; Save statement (Accounts, each country): pick account → PDF → password → what Pocket read → month and name →
share sheet (now tested in b165.py). Run: python3 tests/b164.py"""
import json, asyncio, sys, os, tempfile, subprocess, base64, datetime
from pypdf import PdfReader, PdfWriter
from playwright.async_api import async_playwright
from today import pin
T = tempfile.mkdtemp() + '/'; F = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'files')
subprocess.run([sys.executable, F + '/make_enbd_card_2023.py', T + 'card.pdf'], check=True, capture_output=True)
subprocess.run([sys.executable, F + '/make_enbd_2023.py', T + 'acct.pdf'], check=True, capture_output=True)
w = PdfWriter(clone_from=T + 'card.pdf'); w.encrypt(user_password='secret1', owner_password='own', algorithm='RC4-128'); w.write(T + 'locked.pdf')
ORIG = open(T + 'locked.pdf', 'rb').read()
open(T + 'note.pdf', 'wb').write(b'not a pdf at all')
from today import TODAY as _T
td = _T.date()  # the tests' fixed today, the same date the browser runs on
def d(n): return (td + datetime.timedelta(days=n)).isoformat()
tx = [{"id": f"dg{i}", "date": d(-5 * i - 1), "desc": "Digital", "label": "Digital", "amount": -10, "cat": "other", "src": "Manual", "paid": "card", "key": "DIGITAL"} for i in range(6)]
tx += [{"id": f"nf{i}", "date": d(-30 * i - 3), "desc": "NETFLIX.COM", "label": "Netflix", "amount": -39, "cat": "subs", "src": "Emirates NBD card ••1234", "onCard": True, "card": "1234", "key": "NETFLIX"} for i in range(3)]
tx += [{"id": "ac1", "date": d(-40), "desc": "SALARY", "amount": 3000, "balance": 3000, "cat": "salary", "src": "Emirates NBD Current Account ••9001", "key": "SALARY"}]
plans = [{"id": "pt", "prov": "Tamara", "lender": "bnpl:AE:Tamara", "type": "split", "name": "Shoes", "amt": 25, "n": 4, "paid": 1, "first": d(-25), "freq": "1m", "fee": 0}]
DATA = {"tx": tx, "settings": {"rules": {}, "imports": [], "cards": [{"id": "c1234", "last4": "1234", "name": ""}], "plans": plans, "cardStyle": "plain",
  "passes": [{"id": "p1", "kind": "id", "name": "ID card", "expiry": d(10)}], "loans": [{"id": "l1", "who": "Sam", "dir": "lent", "amt": 100, "cur": "AED", "due": d(5), "date": d(-20), "back": []}]},
  "dom": {"accounts": [{"id": "a1", "bank": "State Bank of India", "type": "Savings", "last4": "4321"}], "deposits": [], "loans": [], "rules": {}, "imports": []}, "dtx": []}
async def main():
    fails = 0
    def check(n, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', n, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', timezone_id='Asia/Dubai')
        await pin(ctx)  # the tests' fixed "today" (tests/today.py)
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});localStorage.setItem('sc.hide','0');sessionStorage.s=1}}")
        await ctx.add_init_script("navigator.canShare = () => true; navigator.share = async d => { if (window.__cancel) { window.__cancel = 0; const e = new Error('x'); e.name = 'AbortError'; throw e; } window.__shared = await Promise.all(d.files.map(async f => [f.name, btoa(String.fromCharCode(...new Uint8Array(await f.arrayBuffer())))])); };")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: print('CONSOLE', m.text[:300]) if 'save statement' in m.text else None)
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3500)
        E = pg.evaluate
        await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');window.__core.renderAll()")
        due = await E("window.__core.toPay().map(x=>[x.what,x.amt,!!x.income])")
        check(f'Coming up: payments only (no salary, no money owed to you, no ID expiry): {due}', any('Shoes' in w for w, *_ in due) and not any(inc for *_, inc in due) and not any('ID' in w or 'Sam' in w for w, *_ in due))
        subs = await E("(window.__core.findSubs?window.__core.findSubs():[]).map(s=>s.name)") if await E("!!window.__core.findSubs") else None
        hub = await E("document.getElementById('hubDue').innerText")
        check(f'a 10.00 top-up every few days is not a subscription "renewing": {hub!r}', 'Digital' not in hub)
        rem = await E("window.__core.toPay().map(x=>x.what).join('|')")
        check(f'a monthly subscription still renews: {rem}', 'Netflix renews' in rem or 'NETFLIX' in rem.upper())
        await E("window.__core.importInbox({id:'s1',where:'sms',note:'<<<SMS>>> @'+new Date().toISOString().slice(0,10)+'T10:00:00+04:00 Purchase of AED 11.00 with Credit Card ending 1234 at Digital Dubai, Dubai. Avl Cr. Limit is AED 900.00'})"); await pg.wait_for_timeout(400)
        nm = await E("(t=>t&&(t.desc+'|'+t.label))(window.__core.tx.find(t=>t.amount===-11))")
        check(f'SMS shop name keeps its own words: {nm!r}', nm and nm.upper().startswith('DIGITAL DUBAI'))
        tl = await E("[window.__core.tile('Tabby','card'), window.__core.tile('Tabby','paylater')].map(h=>(h.match(/background:([^;]+)/)||[])[1])")
        check(f'every Tabby tile is black, not the brand mint (build 183): {tl}', tl[0] == '#0b0b0b' and tl[1].lower() == '#0b0b0b')
        await E("window.__core.show('hub')"); await pg.wait_for_timeout(700)
        hs = await E("[...document.querySelectorAll('#wStack .wcard')].filter(c=>+getComputedStyle(c).opacity>0.5).map(c=>{const l=c.querySelector('.pf-logo');return l?Math.round((l.getBoundingClientRect().height-l.offsetHeight)*10)/10:null}).filter(x=>x!==null)")
        check(f'tucked cards keep their logo at its own size (shown − drawn, px): {hs}', len(hs) >= 2 and all(abs(x) <= 0.6 for x in hs))
        await E("window.__core.show('accounts')"); await pg.wait_for_timeout(500)
        btns = await E("[...document.querySelectorAll('[data-savestmt]')].map(b=>b.dataset.savestmt)")
        check(f'Save statement in every country (the flow itself: b165.py): {btns}', 'AE' in btns and 'IN' in btns)
        # India and other banks: the period a statement states, and its rows
        pi = await E("window.__core.periodIn('Statement Period : 01-11-2026 to 30-11-2026 Account No 0000004321')")
        check(f'period written in a statement, any bank: {pi}', pi == ['2026-11-01', '2026-11-30'])
        di = await E("JSON.stringify(window.__core.dStmtInfo(['STATE BANK OF INDIA','Account Number : 00000004321','Account Type : Savings','Statement Period 01/11/2026 to 30/11/2026','Date Description Debit Credit Balance','01/11/2026 OPENING BALANCE 1,000.00','05/11/2026 UPI/DR/412345678901/SHOP 200.00 800.00','20/11/2026 NEFT CR SALARY 5,000.00 5,800.00']))")
        check(f'Indian statement facts: {di}', '"from":"2026-11-01"' in di and '"to":"2026-11-30"' in di and '"last4":"4321"' in di and '"closing":5800' in di)
        nm2 = await E("window.__core.stmtSaveName ? window.__core.stmtSaveName({bank:'State Bank of India',type:'Savings Account',month:'2026-11'}) : ''")
        check(f'Indian bank short name: {nm2}', nm2 == 'SBI_SavingsAccount_November_2026.pdf')
        cut = []
        for v in ['hub', 'accounts', 'activity', 'emis', 'reminders']:
            await E(f"window.__core.show('{v}')"); await pg.wait_for_timeout(400)
            cut += await E("[...document.querySelectorAll('body *')].filter(e=>e.offsetParent&&(getComputedStyle(e).textOverflow==='ellipsis'||getComputedStyle(e).webkitLineClamp!=='none'&&getComputedStyle(e).webkitLineClamp)).map(e=>e.className).slice(0,5)")
        check(f'no text is cut with "…" on Home, Accounts, Activity, EMIs, Due: {cut}', not cut)
        check(f'no page errors {errs[:2]}', not errs)
        await b.close()
    print('\n' + ('ALL PASSED' if not fails else f'{fails} FAILED')); raise SystemExit(1 if fails else 0)
asyncio.run(main())
