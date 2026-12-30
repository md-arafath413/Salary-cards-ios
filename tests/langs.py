"""Languages (found in build 230): Arabic, Tamil and Hindi had shown English since build 199, because one missing comma in
i18n.js joined two rows into nothing and the table read stopped on it. Checks:
1. Every row of the table is four non-empty texts (English, Arabic, Tamil, Hindi), so no row can be lost again.
2. In each language Pocket opens without a page error and its bottom bar is in that language (Arabic right-to-left)."""
import json, asyncio, pathlib, re, subprocess
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent

async def main():
    fails = 0
    def ok(m, c, *x):
        nonlocal fails; print(('OK  ' if c else 'FAIL') + ' ' + m, *[json.dumps(v, ensure_ascii=False)[:300] for v in x] if not c else ''); fails += 0 if c else 1
    js = """const src=require('fs').readFileSync(process.argv[1],'utf8');const m=src.match(/const T = \\[([\\s\\S]*?)\\n  \\];/);const T=eval('['+m[1]+']');
      console.log(JSON.stringify({n:T.length,bad:T.map((r,i)=>[i,r]).filter(([i,r])=>!Array.isArray(r)||r.length!==4||r.some(x=>typeof x!=='string'||!x.trim())).map(([i,r])=>[i,i?T[i-1]:null])}))"""
    r = json.loads(subprocess.run(['node', '-e', js, str(ROOT / 'i18n.js')], capture_output=True, text=True).stdout)
    ok(f'every one of the {r["n"]} rows is English, Arabic, Tamil and Hindi', not r['bad'], r['bad'])
    want = {'ar': ['الرئيسية', 'الحسابات'], 'ta': ['முகப்பு', 'கணக்குகள்'], 'hi': ['होम', 'खाते']}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for lang, words in want.items():
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
            await ctx.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
            await ctx.add_init_script(f"if(!sessionStorage.s){{localStorage.clear();localStorage.setItem('sc.lang','{lang}');sessionStorage.s=1}}")
            pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
            tabs = await pg.evaluate("[...document.querySelectorAll('#htabs [data-v]')].map(e => e.textContent.trim())")
            d = await pg.evaluate("document.documentElement.dir")
            ok(f'{lang}: opens with no page error', not errs, errs)
            ok(f'{lang}: the bottom bar is in {lang}', all(any(w in t for t in tabs) for w in words), tabs)
            ok(f'{lang}: reads {"right-to-left" if lang == "ar" else "left-to-right"}', d == ('rtl' if lang == 'ar' else 'ltr'), d)
            await ctx.close()
    print('\n' + ('All checks passed' if not fails else f'{fails} check(s) failed'))

asyncio.run(main())
