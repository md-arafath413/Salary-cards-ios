"""Build 240: Cards & documents. Old cards move to the new types with nothing lost (transport and loyalty numbers stay
readable; ID numbers go into the vault once it's open, then leave the list and History); the page is the shared stack
with + and edit; the form has each type's fields and warns (never blocks) on a wrong number; Show needs the wallet password
(App Lock off) and hides again in the background; photos are cut to the card and saved without camera data; removed cards
can be put back; visa, Emirates ID and labour contract ending together are one reminder; backups carry the encrypted numbers.
A stand-in Firebase (tests/b239.py), made-up data only. Run with the repo on localhost:8765."""
import json, asyncio, io, os
from playwright.async_api import async_playwright
from today import pin
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
g = {}; exec(open(os.path.join(HERE, 'b239.py')).read().split('async def main')[0], g)
FB, MODS = g['FB'], g['MODS']
OLD = [{'id': 'pa1', 'kind': 'id', 'name': 'Emirates ID', 'number': '784-1990-1234567-1', 'expiry': '2027-01-20', 'country': 'AE'},
       {'id': 'pa2', 'kind': 'transport', 'name': 'nol', 'number': '1234567890', 'balance': 42.5, 'country': 'AE'},
       {'id': 'pa3', 'kind': 'loyalty', 'name': 'Test Rewards', 'number': 'TR998877', 'code': 'code128', 'country': 'AE'}]
import time
HIST = [{'id': 'h1', 'at': int(__import__('today').TODAY.timestamp() * 1000) - 86400000, 't': 'Other cards', 'rows': [], 'ch': [['S', 'passes', json.dumps(OLD + [{'id': 'pa9', 'kind': 'id', 'name': 'Passport', 'number': 'Z1234567'}]), 'x']]}]
S = {'rules': {}, 'imports': [], 'plans': [], 'cards': [], 'passes': OLD, 'history': HIST}
DOM = {'accounts': [], 'deposits': [], 'loans': [], 'rules': {}, 'imports': []}
PW = 'test wallet pass 1'

def photo_bytes():  # a made-up card photo with camera data (EXIF) that must not be kept
    im = Image.new('RGB', (800, 600), (40, 40, 40)); d = ImageDraw.Draw(im); d.rectangle([100, 100, 700, 480], fill=(200, 30, 30)); d.rectangle([100, 100, 160, 160], fill=(30, 200, 30))
    ex = Image.Exif(); ex[0x010F] = 'TestCam'; b = io.BytesIO(); im.save(b, 'JPEG', exif=ex); return b.getvalue()

async def main():
    fails = 0
    def check(name, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(service_workers='block', viewport={'width': 390, 'height': 844})
        await pin(ctx)  # the tests' fixed "today" (tests/today.py)
        async def fb(r):
            m = FB.match(r.request.url)
            await r.fulfill(status=200, content_type='text/javascript', body=MODS[m.group(1)]) if m else await r.abort()
        await ctx.route(lambda u: not u.startswith('http://localhost'), fb)
        await ctx.add_init_script("window.__fb = { user: { uid: 'u1', email: 'owner@example.com' }, db: {} }; if(!sessionStorage.s){localStorage.clear();localStorage.setItem('sc.ftx.welcome','1');localStorage.setItem('salaryCards'," + json.dumps(json.dumps({'tx': [], 'settings': S, 'dom': DOM, 'dtx': []})) + ");sessionStorage.s=1}")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
        E = pg.evaluate
        sheet = "() => { const d = document.getElementById('pkSheet'); return d && d.open ? d.querySelector('h2').textContent : '' }"
        L = await E("() => window.__core.settings.passes")
        by = {x['id']: x for x in L}
        check('old cards take the new types', [by[k]['type'] for k in ('pa1', 'pa2', 'pa3')] == ['eid', 'transport', 'loyalty'], L)
        check('transport and loyalty numbers stay readable; the barcode stays', by['pa2'].get('cardno') == '1234567890' and by['pa3'].get('cardno') == 'TR998877' and by['pa3'].get('code') == 'code128', L)
        check('the Emirates ID number waits for the vault (nothing lost), its last 4 shown', by['pa1'].get('pend', {}).get('eid') == '784-1990-1234567-1' and by['pa1'].get('last4') == '5671' and 'number' not in by['pa1'], by['pa1'])
        check('Home shows one row to the page', 'Cards & documents' in await E("() => document.getElementById('passBlock').innerText"))
        # first open: set the wallet password, see the recovery code once
        await E("() => window.__core.show('docs')"); await pg.wait_for_timeout(900)
        check('first open asks for a wallet password', await E(sheet) == 'Set a wallet password', await E(sheet))
        await pg.fill('#pk_p1', 'short'); await pg.fill('#pk_p2', 'short'); await pg.click('#pkSheet .pk-ok'); await pg.wait_for_timeout(300)
        check('a short password is refused in the form', await E(sheet) == 'Set a wallet password' and 'at least 8' in await E("() => document.querySelector('#pkSheet .pk-say').textContent"))
        await pg.fill('#pk_p1', PW); await pg.fill('#pk_p2', PW); await pg.click('#pkSheet .pk-ok'); await pg.wait_for_timeout(2500)
        check('the recovery code is shown', await E(sheet) == 'Your recovery code' and len(await E("() => document.getElementById('vkCode').textContent")) == 29)
        await pg.click('#pkSheet .pk-ok'); await pg.wait_for_timeout(2500)
        r = await E("""async () => { const C = window.__core, L = C.settings.passes; return { pend: L.filter(p => p.pend).length, sealed: L.find(p => p.id === 'pa1').sealed,
          v1: (await window.__vault.get('pa1')).eid, v9: (await window.__vault.get('pa9')) && (await window.__vault.get('pa9')).passno,
          hist: JSON.stringify(C.settings.history), list: JSON.stringify(L) }; }""")
        check('the number moved into the vault and out of the list', r['pend'] == 0 and r['sealed'] == 1 and r['v1'] == '784-1990-1234567-1' and '1234567-1' not in r['list'], r['list'][:200])
        check('History no longer holds ID numbers; old cards in it take the new shape', '1234567-1' not in r['hist'] and 'Z1234567' not in r['hist'] and '"kind"' not in r['hist'], r['hist'][:300])
        check('a card removed before (only in History) keeps its number in the vault, so Undo brings it back whole', r['v9'] == 'Z1234567', r)
        check('transport numbers in History are kept (not secret)', '1234567890' in r['hist'])
        r = await E("() => [[...document.querySelectorAll('#v-docs .cd-pile')].map(b => b.dataset.cdgroup), !!document.querySelector('#v-docs [data-cdadd]') && !!document.querySelector('#v-docs [data-cdedit]'), !!document.getElementById('cdStack')]")
        check('the page shows one pile per group, + and edit only', r == [['id', 'tr', 'loy'], True, False], r)
        await E("() => document.querySelector('[data-cdgroup=id]').click()"); await pg.wait_for_timeout(500)
        r = await E("() => [[...document.querySelectorAll('#cdStack .wcard')].map(c => c.dataset.wid), !!document.querySelector('.cd-back')]")
        check('a pile opens its cards, with a way back to the groups', r == [['pa1'], True], r)
        await E("() => document.querySelector('#cdStack .wcard').click()"); await pg.wait_for_timeout(500)
        check('inside a pile one tap opens a card (no tap to bring it forward first)', await E("() => document.querySelector('#cdStack .wcard').getAttribute('aria-expanded')") == 'true')
        await E("() => document.querySelector('.cd-back').click()"); await pg.wait_for_timeout(400)
        check('Groups goes back to the piles', await E("() => document.querySelectorAll('#v-docs .cd-pile').length") == 3)
        # add a visa: its own fields; then a labour contract and the reminders
        await pg.click('[data-cdadd]'); await pg.wait_for_timeout(400)
        await E("() => { const s = document.getElementById('pk_type'); s.value = 'visa'; s.dispatchEvent(new Event('change', { bubbles: true })); }"); await pg.wait_for_timeout(200)
        vis = await E("() => ['vfile', 'vuid', 'sponsor', 'eid', 'plate'].map(k => { const r = document.getElementById('pk_' + k).closest('[data-pkwhen]'); return !r || !r.hidden; })")
        check('a visa shows its own fields only', vis == [True, True, True, False, False], vis)
        await pg.fill('#pk_vfile', '201/2024/1234567'); await pg.fill('#pk_sponsor', 'Test Trading LLC'); await pg.fill('#pk_expiry', '2027-01-25'); await pg.fill('#pk_holder', 'Test Person')
        await pg.click('#pkSheet .pk-ok'); await pg.wait_for_timeout(1500)
        r = await E("async () => { const p = window.__core.settings.passes.find(x => x.type === 'visa'); return { p, v: await window.__vault.get(p.id) }; }")
        check('the visa is saved: file number in the vault, sponsor in the list', r['v'].get('vfile') == '201/2024/1234567' and r['p'].get('sponsor') == 'Test Trading LLC' and 'vfile' not in r['p'] and r['p'].get('sealed') == 1, r)
        await pg.click('[data-cdadd]'); await pg.wait_for_timeout(400)
        await E("() => { const s = document.getElementById('pk_type'); s.value = 'eid'; s.dispatchEvent(new Event('change', { bubbles: true })); }")
        await pg.fill('#pk_eid', '784-1990-1234567-2'); await pg.wait_for_timeout(200)
        w = await E("() => document.querySelector('#pkSheet .pk-say').textContent")
        check('a wrong Emirates ID digit is a warning…', 'may be wrong' in w, w)
        await pg.fill('#pk_holder', 'Test Spouse'); await pg.click('#pkSheet .pk-ok'); await pg.wait_for_timeout(1500)
        check('…and it still saves', await E("() => window.__core.settings.passes.filter(p => p.type === 'eid').length") == 2)
        await pg.click('[data-cdadd]'); await pg.wait_for_timeout(400)
        await E("() => { const s = document.getElementById('pk_type'); s.value = 'labour'; s.dispatchEvent(new Event('change', { bubbles: true })); }")
        await pg.fill('#pk_cno', 'MB123456620'); await pg.fill('#pk_employer', 'Test Trading LLC'); await pg.fill('#pk_expiry', '2027-01-22'); await pg.fill('#pk_holder', 'Test Person')
        await pg.click('#pkSheet .pk-ok'); await pg.wait_for_timeout(1500)
        await E("() => { const p = window.__core.settings.passes.find(x => x.id === 'pa1'); p.holder = 'Test Person'; window.__core.persist([], true); }")
        due = await E("() => window.__core.reminders(400).filter(x => x.src === 'passes').map(x => x.what)")
        rr = [x for x in (due or []) if 'Residency renewal' in x]
        check('visa, Emirates ID and labour contract ending together are one reminder', len(rr) == 1 and all(k in rr[0] for k in ('visa', 'Emirates ID', 'Labour')), due)
        # Show: App Lock is off, so the wallet password; numbers on the card; hidden again in the background
        await E("(id) => { const b = document.createElement('button'); b.dataset.pass = id; document.body.appendChild(b); b.click(); b.remove(); }", 'pa1'); await pg.wait_for_timeout(700)
        check('a card opened from elsewhere opens in its pile, on top', await E("() => document.querySelector('#cdStack .wcard[data-wid=pa1]').getAttribute('aria-expanded')") == 'true')
        await E("() => document.querySelector('[data-cdshow]').click()"); await pg.wait_for_timeout(500)
        check('Show asks for the wallet password when App Lock is off', await E(sheet) == 'Enter your wallet password', await E(sheet))
        await pg.fill('#pk_s', PW); await pg.click('#pkSheet .pk-ok'); await pg.wait_for_timeout(1500)
        t = await E("() => [(document.querySelector('#cdStack .wcard[data-wid=pa1] .doc-num') || {}).textContent, document.querySelector('#cdStack .wcard[data-wid=pa1] .pf-no').textContent]")
        check('after it, the full number shows on the card (the strip keeps the last 4)', t == ['784-1990-1234567-1', '•••• 5671'], t)
        await E("() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }"); await pg.wait_for_timeout(500)
        t = await E("() => [!!document.querySelector('#cdStack .wcard[data-wid=pa1] .doc-num'), document.body.innerText.includes('1234567-1')]")
        check('going to the background hides it again (before the app-switcher picture)', t == [False, False], t)
        await E("() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); }")
        # a photo card: cut to the card, saved without the camera data
        await pg.click('[data-cdadd]'); await pg.wait_for_timeout(400)
        await E("() => { const s = document.getElementById('pk_type'); s.value = 'medins'; s.dispatchEvent(new Event('change', { bubbles: true })); document.querySelector('#pkSheet [data-pkv=photo]').click(); }"); await pg.wait_for_timeout(300)
        await pg.set_input_files('#pkSheet [data-shot=f]', files=[{'name': 'card.jpg', 'mimeType': 'image/jpeg', 'buffer': photo_bytes()}]); await pg.wait_for_timeout(1200)
        check('the photo shows 4 corners to drag', await E("() => document.querySelectorAll('#pkSheet [data-crop=f] .cd-h').length") == 4)
        await pg.fill('#pk_insurer', 'Test Health'); await pg.click('#pkSheet .pk-ok'); await pg.wait_for_timeout(3000)
        r = await E("""async () => { const p = window.__core.settings.passes.find(x => x.type === 'medins'), f = await window.__vault.get(p.id + '.f');
          const asc = String.fromCharCode(...f.subarray(0, 4000)); return { ph: p.ph, jpeg: f[0] === 0xFF && f[1] === 0xD8, exif: asc.includes('Exif') || asc.includes('TestCam'), size: f.length, face: p.face }; }""")
        check('the photo is saved in the vault as a JPEG card', r['ph'] == {'f': 1} and r['jpeg'] and r['face'] == 'photo' and r['size'] < 320000, r)
        check('…without the camera data', not r['exif'], r)
        cut = await E("""() => { const c = document.createElement('canvas'); c.width = 400; c.height = 300; const x = c.getContext('2d'); x.fillStyle = '#f00'; x.fillRect(0, 0, 400, 300); x.fillStyle = '#0f0'; x.fillRect(50, 50, 40, 40);
          const o = window.__core.passWarp(c, [[50, 50], [350, 50], [350, 250], [50, 250]]), d = o.getContext('2d').getImageData(20, 20, 1, 1).data, e = o.getContext('2d').getImageData(700, 400, 1, 1).data;
          return [o.width, o.height, d[1] > 200 && d[0] < 60, e[0] > 200 && e[1] < 60]; }""")
        check('cutting to the 4 corners straightens the card (corner and middle land right)', cut == [1000, 631, True, True], cut)
        # remove → Removed cards → put back
        await E("() => window.__core.show('hub')"); await pg.wait_for_timeout(200)
        await E("(id) => { const b = document.createElement('button'); b.dataset.pass = id; document.body.appendChild(b); b.click(); b.remove(); }", 'pa2'); await pg.wait_for_timeout(700)
        await E("() => document.querySelector('[data-cdedit]').click()"); await pg.wait_for_timeout(500)
        check('edit opens the open card', await E(sheet) == 'Edit card' and await E("() => document.getElementById('pk_type').value") == 'transport')
        await E("() => document.querySelector('#pkSheet button[value=del]').click()"); await pg.wait_for_timeout(400)
        await pg.wait_for_timeout(300); await pg.click('#pkSheet .pk-ok'); await pg.wait_for_timeout(600)
        r = await E("() => [window.__core.settings.passes.some(p => p.id === 'pa2'), (window.__core.settings.passGone || []).map(g => g.id)]")
        check('a removed card leaves the stack and waits in Removed cards', r == [False, ['pa2']], r)
        await E("() => { window.__core.show('hub'); window.__core.show('docs'); }"); await pg.wait_for_timeout(400)
        await E("() => document.querySelector('[data-cdedit]').click()"); await pg.wait_for_timeout(400)
        await E("() => { const s = document.getElementById('pk_c'); s.value = 'gone:pa2'; s.dispatchEvent(new Event('change', { bubbles: true })); }"); await pg.click('#pkSheet .pk-ok'); await pg.wait_for_timeout(500)
        await pg.click('#pkSheet .pk-ok'); await pg.wait_for_timeout(600)
        r = await E("() => [window.__core.settings.passes.find(p => p.id === 'pa2'), (window.__core.settings.passGone || []).length]")
        check('Put back brings it back whole', r[0] and r[0].get('cardno') == '1234567890' and r[0].get('balance') == 42.5 and r[1] == 0, r)
        # backup carries the encrypted numbers, never the numbers themselves
        bk = await E("() => window.__core.backup.text()")
        o = json.loads(bk)
        check('a backup carries the vault (wrapped key, encrypted numbers), no number in the clear', 'vault' in o and 'pa1' in o['vault']['items'] and '1234567-1' not in bk and '201/2024' not in bk, list(o.get('vault', {}).get('items', {}).keys()))
        check('no page errors', not errs, errs)
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED')
    raise SystemExit(1 if fails else 0)

asyncio.run(main())
