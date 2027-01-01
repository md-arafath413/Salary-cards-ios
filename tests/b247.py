"""Build 247, made-up data: Settings › Currency & Format (numbers, dates, totals currency), Profile › Location (one country
order for every list) and Delete Account (typed DELETE, sign in again, every part of the account and family space removed,
then the sign-in, then this device). Uses the stand-in Firebase of b239. Run with the repo on localhost:8765."""
import json, asyncio, os, pathlib
from playwright.async_api import async_playwright
from today import pin
HERE = os.path.dirname(os.path.abspath(__file__)); g = {}; exec(open(os.path.join(HERE, 'b239.py')).read().split('async def main')[0], g)
FB, MODS = g['FB'], dict(g['MODS'])
MODS['auth'] = MODS['auth'].replace("export class GoogleAuthProvider {}", "export class GoogleAuthProvider { setCustomParameters() {} }").replace("deleteUser = async () => {};", "deleteUser = async () => { window.__fb.deleted = true; S().user = null; };") + """
export const reauthenticateWithPopup = async () => { window.__fb.reauth = (window.__fb.reauth || 0) + 1; };
export const reauthenticateWithCredential = async () => { window.__fb.reauth = (window.__fb.reauth || 0) + 1; };
export const EmailAuthProvider = { credential: (e, p) => ({ e, p }) };"""
src = pathlib.Path(HERE, 'consistency.py').read_text(); ns = {}; exec(src[:src.index('\nasync def main')], ns); DATA = ns['DATA']
SEED = {'users/u1/inbox/x1': '{"note":"t"}', 'users/u1/meta/shortcut': '{"k":"abc"}', 'users/u1/backups/b1': '{}', 'users/u1/bk/abc': '{}',
        'families/u1/members/m1': '{"name":"Made Up"}', 'families/u1/view/budget': '{}', 'families/u1/entries/e1': '{}', 'memberOf/m1': '{"fid":"u1"}',
        'users/u2/data/settings': '{"j":"{}","at":1}', 'families/u2/members/m9': '{}'}
async def main():
    fails = 0
    def check(name, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(service_workers='block', viewport={'width': 390, 'height': 844})
        await pin(ctx)
        async def fb(r):
            m = FB.match(r.request.url)
            await r.fulfill(status=200, content_type='text/javascript', body=MODS[m.group(1)]) if m else await r.abort()
        await ctx.route(lambda u: not u.startswith('http://localhost'), fb)
        await ctx.add_init_script(f"if(!sessionStorage.s){{window.__fb = {{ user: {{ uid: 'u1', email: 'owner@example.com', providerData: [{{ providerId: 'google.com' }}] }}, db: {json.dumps(SEED)} }};sessionStorage.fb=JSON.stringify(window.__fb);localStorage.clear();localStorage.setItem('sc.ftx.welcome','1');localStorage.setItem('sc.hide','0');localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}} else window.__fb = JSON.parse(sessionStorage.fb); addEventListener('pagehide', () => {{ sessionStorage.fb = JSON.stringify(window.__fb); }});")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e) + ' @ ' + (e.stack or '')[:300]))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
        E = pg.evaluate
        await E("document.getElementById('splash')&&document.getElementById('splash').remove();document.documentElement.classList.remove('authwait')")
        C = "window.__core"
        # ----- Currency & Format
        d0 = await E(f"[{C}.nice('2026-12-05'), {C}.ui.money(1234567.5, 'AED'), {C}.ui.money(1234567.5, 'INR')]")
        check('defaults unchanged: 5 Dec, AED 1,234,567.50, INR 12,34,567.50', d0 == ['5 Dec', 'AED 1,234,567.50', 'INR 12,34,567.50'], d0)
        await E(f"{C}.show('set-format')"); await pg.wait_for_timeout(300)
        rows = await E("[...document.querySelectorAll('#fmtList [data-fmt]')].map(b => b.innerText.replace(/\\s+/g, ' ').trim())")
        check('the page has Show totals in, Numbers, Dates', len(rows) == 3 and rows[0].startswith('Show totals in') and rows[1].startswith('Numbers') and rows[2].startswith('Dates'), rows)
        async def choose(v):  # a few choices are chips, a long list is a picker: either way, the shared form's own control
            await E(f"""(() => {{ const S = document.getElementById('pkSheet'), c = S.querySelector('[data-pkv="{v}"]'); if (c) return c.click();
              const sel = S.querySelector('select'); sel.value = '{v}'; sel.dispatchEvent(new Event('change', {{ bubbles: true }})); }})()""")
        async def pick(k, v):
            await E(f"document.querySelector('[data-fmt={k}]').click()"); await pg.wait_for_selector('#pkSheet[open]')
            await choose(v); await pg.click('#pkSheet button[value=ok]'); await pg.wait_for_timeout(400)
        await pick('num', 'in'); await pick('date', 'mdy')
        d1 = await E(f"[{C}.nice('2026-12-05'), {C}.nice('2025-03-09'), {C}.ui.money(1234567.5, 'AED'), {C}.settings.prefs]")
        check('Dates: Dec 5, Mar 9, 2025', d1[:2] == ['Dec 5', 'Mar 9, 2025'], d1)
        check('Numbers: Indian grouping for AED too', d1[2] == 'AED 12,34,567.50', d1)
        check('…saved with your settings (syncs)', d1[3].get('num') == 'in' and d1[3].get('date') == 'mdy', d1[3])
        fv = await E("document.querySelector('[data-fmt=date] .set-v').textContent")
        check('the row shows the chosen style', fv == 'Dec 31', fv)
        await pick('num', ''); await pick('date', 'num')
        check('Dates as numbers: 05/12', await E(f"{C}.nice('2026-12-05')") == '05/12')
        await pick('date', '')
        # ----- Location: one country order
        o0 = await E(f"[{C}.myCountries(), {C}.worldCountries()]")
        check('Location defaults: UAE, then India', o0[0] == ['AE', 'IN'], o0)
        await E(f"{C}.show('me')"); await pg.wait_for_timeout(300)
        L = await E("[document.getElementById('pfCountry').textContent, document.getElementById('pfHome').textContent]")
        check('Profile shows Country and Home Country', L == ['United Arab Emirates', 'India'], L)
        await E("document.querySelector('[data-loc=country]').click()"); await pg.wait_for_selector('#pkSheet[open]')
        await choose('IN'); await pg.click('#pkSheet button[value=ok]'); await pg.wait_for_timeout(500)
        o1 = await E(f"[{C}.myCountries(), {C}.worldCountries(), document.getElementById('pfCountry').textContent, document.getElementById('pfHome').textContent]")
        check('choosing home’s country as where you live swaps them', o1[0] == ['IN', 'AE'] and o1[2:] == ['India', 'United Arab Emirates'], o1)
        check('…and every list puts India first', o1[1][:2] == ['IN', 'AE'], o1[1])
        await E(f"{C}.show('accounts')"); await pg.wait_for_timeout(400)
        allc = await E("(e => e && e.innerText)(document.querySelector('.acc-all'))")
        check('Accounts total is in your first country’s money (INR)', bool(allc) and 'INR' in allc, allc)
        await E(f"{C}.settings.prefs.totals = 'AED'; {C}.persist([], true); {C}.renderAll()"); await pg.wait_for_timeout(500)
        allc = await E("(e => e && e.innerText)(document.querySelector('.acc-all'))")
        check('Show totals in AED: the total follows', bool(allc) and 'AED' in allc, allc)
        # ----- Delete Account
        await E(f"{C}.show('me')"); await pg.wait_for_timeout(300)
        check('Delete Account shows when signed in', await E("!document.getElementById('pfDelete').classList.contains('hide')"))
        await E("window.__fb.db['users/u1/data/tx-2026-12'] = '{}'")  # the account's own data (put in only now, so it didn't replace this device's copy at sign-in)
        await E("document.getElementById('pfDelete').click()"); await pg.wait_for_selector('#pkSheet[open]')
        await pg.fill('#pk_w', 'delete it'); await pg.click('#pkSheet button[value=ok]'); await pg.wait_for_timeout(500)
        t = await E("document.getElementById('pkSheet').open && document.getElementById('pkSheet').innerText")
        check('anything but DELETE: nothing is deleted, and it says so', 'Nothing was deleted' in (t or '') and len(await E("Object.keys(window.__fb.db)")) >= 11, t)
        await E("document.getElementById('pkSheet').close()"); await pg.wait_for_timeout(200)
        await E("document.getElementById('pfDelete').click()"); await pg.wait_for_selector('#pkSheet[open]')
        await pg.fill('#pk_w', 'DELETE')
        await pg.click('#pkSheet button[value=ok]'); await pg.wait_for_timeout(2500)
        left = await E("Object.keys(JSON.parse(sessionStorage.fb || '{}').db || {})")
        # the page reloaded: read what the stand-in kept (it is saved back below before the reload)
        check('after DELETE: every part of your account and family space is gone, other accounts untouched', sorted(left) == ['families/u2/members/m9', 'users/u2/data/settings'], left)
        check('…you were asked to sign in again, and the sign-in itself was removed', await E("(j => j.reauth === 1 && j.deleted === true)(JSON.parse(sessionStorage.fb || '{}'))"))
        check('…and this device’s copy is cleared', not await E("localStorage.getItem('salaryCards')"))
        check('no page errors', not errs, errs[:3])
        await b.close()
    print('ALL OK' if not fails else f'{fails} FAILED'); return fails
if __name__ == '__main__': raise SystemExit(asyncio.run(main()))
