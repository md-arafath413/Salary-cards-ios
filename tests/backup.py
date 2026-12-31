"""Backups keep working at any data size: password-protected files (no stack overflow), compressed cloud copies,
copies split into pieces when a Firestore document would be too big, and every kind restores to the same data.
Made-up data, about 1.1 MB (bigger than the old 950 KB cloud limit). Run with the repo on localhost:8765."""
import json, asyncio, random, subprocess, os
from playwright.async_api import async_playwright
random.seed(7)
tx = [{'id': f't{i}', 'date': f'2026-{1 + i % 12:02d}-{1 + i % 28:02d}', 'desc': f'POS {random.choice(["CARREFOUR", "NOON", "TALABAT", "ADNOC", "AMAZON"])} DUBAI REF {random.randint(10**9, 10**10)}',
       'amount': -round(random.uniform(5, 900), 2), 'src': 'Emirates NBD Current Account ••9001', 'label': 'Shop', 'cat': 'shop', 'key': f'k{i}'} for i in range(5600)]
DATA = {'tx': tx, 'settings': {'rules': {}, 'imports': [], 'cards': [], 'plans': []}, 'dom': {'accounts': [], 'deposits': [], 'loans': [], 'rules': {}, 'imports': []}, 'dtx': []}

async def main():
    fails = 0
    def check(name, ok, got=''):
        nonlocal fails; fails += not ok; print('OK  ' if ok else 'FAIL', name, '' if ok else got)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(service_workers='block')
        await ctx.route(lambda u: not u.startswith('http://localhost') or u.endswith('.mp4'), lambda r: r.abort())
        await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('salaryCards',{json.dumps(json.dumps(DATA))});sessionStorage.s=1}}")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3500)
        pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
        r = json.loads(await pg.evaluate("""async () => { const K = window.__core.backup, plain = await K.text(), z = await K.pack(plain), sealed = await K.seal(plain, 'correct horse 9');
          return JSON.stringify({ plain: plain.length, z: z.length, zApp: JSON.parse(z).z, sealed: sealed.length, sealedEnc: !!JSON.parse(sealed).enc, z1: z }); }"""))
        check(f'data is bigger than the old cloud limit: {r["plain"]:,} chars', r['plain'] > 950000)
        check(f'password backup seals without error: {r["sealed"]:,} chars', r['sealedEnc'])
        check(f'cloud copy compressed to {r["z"]:,} chars ({r["z"] * 100 // r["plain"]}%)', r['zApp'] == 'gzip' and r['z'] < 900000)
        # each kind restores to exactly the same data (ask() confirm is clicked through)
        for kind in ('plain', 'compressed', 'password'):
            got = await pg.evaluate("""async (kind) => { const C = window.__core, K = C.backup, plain = await K.text(), before = JSON.stringify(C.tx);
              let t = kind === 'plain' ? plain : kind === 'compressed' ? await K.pack(plain) : await K.seal(plain, 'correct horse 9');
              if (kind === 'password') document.getElementById('bkPw').value = 'correct horse 9';
              C.tx.splice(0, C.tx.length);                       // lose everything first
              const p = K.restore(t); await new Promise(r => setTimeout(r, 300));
              const ok = document.querySelector('#pkSheet[open] .ok, dialog[open] button[value=ok], dialog[open] .primary'); if (ok) ok.click();
              await p; await new Promise(r => setTimeout(r, 300));
              return { same: JSON.stringify(window.__core.tx) === before, n: window.__core.tx.length, log: document.getElementById('bkLog').innerText }; }""", kind)
            check(f'{kind} backup restores the same {got["n"]:,} transactions', got['same'], got)
        await b.close()
    # cloud storage in pieces: auth.js save/get with a stand-in for Firestore that enforces the 1 MiB document limit
    out = subprocess.run(['node', os.path.join(os.path.dirname(__file__), 'backup_store.js')], capture_output=True, text=True)
    for line in out.stdout.strip().splitlines(): check(line[5:], line.startswith('OK'))
    if out.returncode and not out.stdout: check('backup_store.js ran', False, out.stderr[-400:])
    check(f'no page errors {errs[:3]}', not errs)
    print('\n' + ('ALL PASSED' if not fails else f'{fails} FAILED')); raise SystemExit(1 if fails else 0)
asyncio.run(main())
