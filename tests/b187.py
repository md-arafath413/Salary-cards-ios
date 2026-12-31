"""Build 187, made-up data: Mobile plans. A SIM's plan end and incoming-SMS reminders reach the one reminder list;
Recharged moves the end date on; a postpaid SIM never nags. Run: python3 tests/b187.py"""
import json, asyncio
from playwright.async_api import async_playwright
from today import pin
DATA = {"tx": [{"id": "a1", "date": "2026-12-01", "desc": "SALARY", "amount": 3000, "balance": 3000, "cat": "salary", "src": "Emirates NBD Current Account ••9001", "key": "SALARY"}],
        "settings": {"rules": {}, "imports": [], "cards": []}, "dom": {"accounts": [{"id": "in1", "bank": "Test Bank", "type": "Savings", "last4": "1234", "status": "Open"}], "deposits": [], "loans": [], "rules": {}, "imports": []}, "dtx": []}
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
        await pg.evaluate("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait');document.documentElement.classList.remove('hideamt')")
        E = pg.evaluate
        await E("document.documentElement.classList.remove('hideamt'); window.__core.show('sims')"); await pg.wait_for_timeout(300)
        await pg.click('[data-simadd]'); await pg.fill('[data-simf=name]', 'TestTel'); await pg.fill('[data-simf=price]', '299'); await pg.fill('[data-simf=days]', '28')
        end = await E("(() => { const d = new Date(); d.setDate(d.getDate() + 2); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })()")
        await pg.fill('[data-simf=ends]', end); await pg.click('[data-simok]'); await pg.wait_for_timeout(200)
        T = await pg.inner_text('#v-sims')
        check(f'the SIM shows days left and when SMS stops: {T[:160]!r}', 'TestTel' in T and '2 days left' in T and 'about' in T)
        R = await E("window.__core.reminders(45).filter(x => x.src === 'sims').map(x => x.what)")
        check(f'recharge reminder in the one list (3 days before by default): {R}', R == ['Recharge TestTel'])
        await pg.click('[data-simdone]'); await pg.wait_for_timeout(200)
        e2 = await E("window.__core.settings.sims[0].ends")
        check(f'Recharged moves the end on by 28 days: {end} → {e2}', e2 > end)
        check('nothing to remind after the recharge', await E("window.__core.reminders(45).filter(x => x.src === 'sims').length") == 0)
        await pg.click('[data-simadd]'); await pg.fill('[data-simf=name]', 'PostTel'); await pg.check('[data-simf=auto]'); await pg.wait_for_timeout(100); await pg.click('[data-simok]'); await pg.wait_for_timeout(200)
        check('a SIM that renews by itself shows that and never nags', 'Renews by itself' in await pg.inner_text('#v-sims') and await E("window.__core.reminders(45).filter(x => x.src === 'sims').length") == 0)
        check(f'no page errors {errs[:2]}', not errs)
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); return fails
if __name__ == '__main__':
    raise SystemExit(asyncio.run(main()))
