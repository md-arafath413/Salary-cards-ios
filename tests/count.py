"""One counting rule (count.js): what every row counts as, and every page adding up the same way.
Loads the real-shaped backup (POCKET_BACKUP, default /home/claude/bk/b.json). Run with the repo on localhost:8765."""
import json, asyncio, sys, os
from playwright.async_api import async_playwright
B = json.load(open(os.environ.get('POCKET_BACKUP', '/home/claude/bk/b.json')))
DATA = {"tx": B["tx"], "settings": B["settings"], "dom": B["dom"], "dtx": B["dtx"]}
INIT = "if(!sessionStorage.s){localStorage.clear();localStorage.setItem('salaryCards'," + json.dumps(json.dumps(DATA)) + ");sessionStorage.s=1}"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
        await ctx.route(lambda u: not u.startswith('http://localhost') or u.endswith('.mp4'), lambda r: r.abort())
        await ctx.add_init_script(INIT)
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(4500)
        fails = 0
        def check(name, ok):
            nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name)
        r = await pg.evaluate("""(()=>{const C=window.__core, A=()=>true, bank=a=>a==='enbd-acct';
          const k=(o,s=A)=>C.countAs({id:'x'+Math.random(),d:'2026-11-10',acct:'enbd-acct',cur:'AED',t:'',...o},s);
          return {
            billBoth: k({cat:'ccpay',a:-500,t:'Card payment'}),
            billBankOnly: k({cat:'ccpay',a:-500,t:'Card payment'},bank),
            billOnCard: k({cat:'ccpay',a:500,acct:'enbd-card',t:'Payment received'}),
            tabbyCardNoBuys: k({cat:'ccpay',a:-200,acct:'enbd-card',t:'Tabby',d:'2024-01-10'}),
            payLater: k({cat:'bnpl',a:-187,acct:'enbd-card',t:'Tamara'}),
            cardEmi: k({cat:'loan',a:-300,acct:'enbd-card',t:'INSTALLMENT PLAN EMI (03/12) Balance conversion'}),
            conversion: k({cat:'received',a:3000,acct:'enbd-card',t:'Balance conversion'}),
            refund: k({cat:'refund',a:50,acct:'enbd-card',t:'Amazon'}),
            tabbyBack: k({cat:'received',a:40,t:'TABBY FZ LLC DUBAI ARE'}),
            friend: k({cat:'received',a:100,t:'From Azeez A.'}),
            homeAlone: k({cat:'remit',a:-1000,t:'Sent home'}), arriveAlone: k({cat:'fromuae',a:20000,acct:'in:x',cur:'INR',t:'From UAE'}),
            indiaBillNoCard: k({cat:'cc',a:-9000,acct:'in:x',cur:'INR',t:'HDFC card payment'}),
            worldCardEmi: (()=>{const w=(C.worldItems()||[]).find(i=>i.card&&i.id.startsWith('bank:'));return w?k({cat:'emi',a:-100,acct:w.id,t:'EMI'}):'move'})(),
            salaryEarly: C.countDate({cat:'salary',a:4500,d:'2026-12-01'}), salaryLate: C.countDate({cat:'salary',a:4500,d:'2025-12-31'}),
          }})()""")
        want = {'billBoth': 'move', 'billBankOnly': 'spend', 'billOnCard': 'move', 'tabbyCardNoBuys': 'spend', 'payLater': 'spend', 'cardEmi': 'move',
                'conversion': 'move', 'refund': 'refund', 'tabbyBack': 'refund', 'friend': 'income', 'homeAlone': 'spend', 'arriveAlone': 'income',
                'indiaBillNoCard': 'spend', 'worldCardEmi': 'move', 'salaryEarly': '2026-11-30', 'salaryLate': '2025-12-31'}
        for k_, v in want.items(): check(f'{k_}: {r[k_]}', r[k_] == v)
        # the linker on your rows: each kind found, both sides agree, every link undoable
        lk = await pg.evaluate("""(()=>{const C=window.__core, A=C.autoLinks(), by={}; let bad=0;
          for (const [id,l] of A) { by[l.to]=(by[l.to]||0)+1; if (l.to!=='plan') { const o=A.get(l.ref); if(!o||o.ref!==id) bad++; } }
          const L=C.actItems(), home=L.find(x=>x.cat==='remit'&&A.get(x.id)), bill=L.find(x=>x.a<0&&A.get(x.id)&&A.get(x.id).to==='bill');
          const all=()=>true, uae=a=>!/^(in:|cash:IN)/.test(a), bank=a=>a==='enbd-acct';
          return {by, bad, homeAll: home&&C.countAs(home,all), homeUae: home&&C.countAs(home,uae), billAll: bill&&C.countAs(bill,all), billBank: bill&&C.countAs(bill,bank),
            plan: [...A.values()].filter(l=>l.to==='plan').slice(0,3).map(l=>l.name)}})()""")
        print('    links found:', lk['by'], lk['plan'])
        check('plans, card bills and sent-home all linked', all(lk['by'].get(k_, 0) > 0 for k_ in ('plan', 'bill', 'home')))
        check(f'both sides of every pair point at each other ({lk["bad"]} bad)', lk['bad'] == 0)
        check(f'linked home: move on everything, out on UAE alone ({lk["homeAll"]}, {lk["homeUae"]})', lk['homeAll'] == 'move' and lk['homeUae'] == 'spend')
        check(f'linked bill: move with the card, out on the bank alone ({lk["billAll"]}, {lk["billBank"]})', lk['billAll'] == 'move' and lk['billBank'] == 'spend')
        # undoing a found link: the bill counts as spent once, the card's 'payment received' never becomes income; relink brings it back
        u = await pg.evaluate("""(()=>{const C=window.__core,A=C.autoLinks(),[id,l]=[...A].find(([,l])=>l.to==='bill'&&!/card/.test(C.actItems().find(x=>x.id===A.get(l.ref).ref)?.acct||''));
          const S=C.settings.links; S[id]={to:'none',ref:l.ref}; S[l.ref]={to:'none',ref:id}; C.renderAll();
          const L=C.actItems(), a=L.find(x=>x.id===id), b=L.find(x=>x.id===l.ref), r=[C.countAs(a),C.countAs(b),!!C.linkOf(id)];
          delete S[id]; delete S[l.ref]; C.renderAll(); r.push(!!C.linkOf(id)); return r})()""")
        check(f'unlinked bill: bank side spend, card side not income, link gone, then back ({u})', u == ['spend', 'move', False, True])
        # every page adds up the same: Budgets spend = Insight spend, for each country and month
        for c, cur in (('AE', 'AED'), ('IN', 'INR')):
            for m in ('2026-09', '2026-10', '2026-11'):
                x = await pg.evaluate(f"""(()=>{{const C=window.__core, mine=C.actItems().filter(x=>(String(x.k||'').startsWith('w:')?x.k.slice(2):x.cur==='INR'?'IN':'AE')==='{c}'), ac=new Set(mine.map(x=>x.acct));
                  const T=C.tally(mine,'{m}-01','{m}-31',a=>ac.has(a)), b=C.budgetMonth('{m}','{c}'); return [Math.round(T.I),Math.round(T.S),Math.round(T.R),Math.round(T.O),Math.round(b.spent)]}})()""")
                print(f'    {c} {m}: in {x[0]:,}  spent {x[1]:,}  refunds {x[2]:,}  out {x[3]:,}  budget {x[4]:,}')
                check(f'{c} {m}: Budget spend = Insight spend', x[1] == x[4])
        # nothing is lost: every row is counted as exactly one thing
        n = await pg.evaluate("(()=>{const C=window.__core, L=C.actItems(); const k=new Set(L.map(x=>C.countAs(x))); return [L.length, [...k].sort().join(',')]})()")
        check(f'every row has one kind: {n}', n[0] > 2000 and set(n[1].split(',')) <= {'spend', 'income', 'refund', 'move'})
        check(f'no page errors {errs}', not errs)
        await b.close(); sys.exit(1 if fails else 0)
asyncio.run(main())
