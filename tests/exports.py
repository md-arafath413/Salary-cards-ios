"""Every name another file reads from Pocket's shared core (window.__core?.x, core().x) must exist once Pocket has loaded.
Optional calls (?.) fail silently, so a removed or renamed export would break a feature with no error: this catches it.
Run with the repo on localhost:8765."""
import asyncio, glob, os, re, json
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
names = set()
for f in glob.glob(os.path.join(ROOT, '*.js')) + glob.glob(os.path.join(ROOT, '*.html')):
    s = open(f, encoding='utf8').read()
    names |= set(re.findall(r'window\.__core\?\.([A-Za-z_$][\w$]*)', s)) | set(re.findall(r'\bcore\(\)\.([A-Za-z_$][\w$]*)', s))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await (await b.new_context(service_workers='block')).new_page()
        await pg.route(lambda u: not u.startswith('http://localhost'), lambda r: r.abort())
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
        missing = await pg.evaluate(f"{json.dumps(sorted(names))}.filter(n => !(n in window.__core))")
        await b.close()
    ok = not missing
    print(('OK  ' if ok else 'FAIL') + f' every name other files read from the shared core exists ({len(names)} names)', '' if ok else missing)
    print('ALL OK' if ok else '1 FAILED'); return 0 if ok else 1
if __name__ == '__main__': raise SystemExit(asyncio.run(main()))
