"""SMS timing and the shortcut-queue warning (build 157). Made-up data.
- A message the shortcut stamps "@<time> " keeps that time (log and entry), and the stamp never changes how it is recognised again.
- A batch that is mostly messages Pocket already has means the shortcut's queue isn't emptying: Pocket says so.
- No SMS for 2 days: "No SMS since …" instead of "Working".
Run with the repo on localhost:8765:  python3 tests/smstime.py"""
import json, asyncio
from playwright.async_api import async_playwright
from today import pin
SMS = "A/c *8642 debited by Rs.345.00 towards mandate for AutoPay  Zed on 06/12/2026.RRN:100000000001.Avl bal is Rs.51230.00 -INDIAN BANK"
SMS2 = "A/c *8642 debited by Rs.120.00 towards mandate for AutoPay  Jio on 07/12/2026.RRN:100000000003.Avl bal is Rs.51110.00 -INDIAN BANK"
DATA = {"tx": [], "settings": {"rules": {}, "imports": [], "cards": [], "plans": []},
        "dom": {"accounts": [{"id": "i1", "bank": "Indian Bank", "type": "Savings", "last4": "8642", "balance": 51234, "asOf": "2026-12-01"}], "deposits": [], "loans": [], "rules": {}, "imports": []}, "dtx": []}
async def main():
    fails = 0
    def check(name, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
        await pin(ctx)  # the tests' fixed "today" (tests/today.py)
        await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}}")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
        await pg.evaluate("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');window.__core.renderAll()")
        # one batch, two messages, each stamped with the time the iPhone received it
        t1, t2 = '2026-12-06T09:15:00+04:00', '2026-12-07T18:40:30+04:00'
        await pg.evaluate(f"window.__core.importInbox({{id:'b1',where:'sms',note:{json.dumps('<<<SMS>>> @'+t1+' '+SMS+' <<<SMS>>> @'+t2+' '+SMS2)}}})"); await pg.wait_for_timeout(500)
        log = await pg.evaluate("window.__core.settings.smsLog.map(x => [x.t.slice(0, 30), x.at, x.r])")
        want = await pg.evaluate(f"[Date.parse('{t1}'), Date.parse('{t2}')]")
        ats = sorted(x[1] for x in log)
        check(f'each message keeps its own received time: {log}', ats == want and all(not x[0].startswith('@') for x in log))
        n = await pg.evaluate("window.__core.dtx.filter(t => t.sms).length")
        check(f'both were added: {n}', n == 2)
        # the same messages again: without a stamp, and with a different stamp – nothing new
        await pg.evaluate(f"window.__core.importInbox({{id:'b2',where:'sms',note:{json.dumps('<<<SMS>>> '+SMS+' <<<SMS>>> @2026-12-08T10:00:00Z '+SMS2)}}})"); await pg.wait_for_timeout(500)
        n2 = await pg.evaluate("window.__core.dtx.filter(t => t.sms).length")
        check(f'the stamp never makes a message look new: {n2}', n2 == 2)
        H = await pg.evaluate("window.__core.settings.smsHealth")
        check(f'Pocket notes how much of the batch it already had: {H}', H.get('parts') == 2 and H.get('old') == 2)
        # a big batch of repeats: the shortcut's queue isn't emptying
        await pg.evaluate("Object.assign(window.__core.settings.smsHealth, { parts: 30, old: 29, size: 12000, last: Date.now() })")
        pr = await pg.evaluate("window.__core.smsProblem()")
        check(f'warns when the queue keeps repeating: {pr}', pr and pr['k'] == 'grow')
        await pg.evaluate("Object.assign(window.__core.settings.smsHealth, { parts: 3, old: 1, size: 70000 })")
        pr = await pg.evaluate("window.__core.smsProblem()")
        check('warns when the queue is near the inbox limit', pr and pr['k'] == 'grow')
        # healthy, but quiet for 2 days
        await pg.evaluate("Object.assign(window.__core.settings.smsHealth, { parts: 1, old: 0, size: 300, last: Date.now() - 2.2 * 864e5 })")
        pr = await pg.evaluate("window.__core.smsProblem()")
        check(f'"No SMS since …" after a quiet 2 days: {pr and pr["t"]}', pr and pr['k'] == 'quiet' and pr['t'].startswith('No SMS since'))
        await pg.evaluate("Object.assign(window.__core.settings.smsHealth, { last: Date.now() - 3 * 36e5 })")
        await pg.evaluate("window.__core.importInbox({id:'b4',where:'sms',note:'<<<SMS>>> A/c *8642 debited by Rs.7.00 towards mandate for AutoPay  Nst on 09/12/2026.RRN:7.Avl bal is Rs.1.00 -INDIAN BANK'})"); await pg.wait_for_timeout(300)
        check('a new message that came without a time is pointed out', (await pg.evaluate("window.__core.smsProblem()") or {}).get('k') == 'stamp')
        await pg.evaluate("delete window.__core.settings.smsHealth.nostamp")
        check('no warning when SMS arrived today', not await pg.evaluate("window.__core.smsProblem()"))
        # a stamp in the future (clock wrong) is not trusted
        await pg.evaluate("window.__core.importInbox({id:'b3',where:'sms',note:'<<<SMS>>> @2030-01-01T00:00:00Z A/c *8642 debited by Rs.5.00 towards mandate for AutoPay  Tst on 09/12/2026.RRN:9.Avl bal is Rs.1.00 -INDIAN BANK'})"); await pg.wait_for_timeout(400)
        fut = await pg.evaluate("Math.max(...window.__core.settings.smsLog.map(x => x.at))")
        check('a time in the future is ignored', fut < 1.9e12)
        check(f'no page errors {errs[:3]}', not errs)
        await b.close()
    print('\n' + ('ALL PASSED' if not fails else f'{fails} FAILED')); raise SystemExit(1 if fails else 0)
asyncio.run(main())
