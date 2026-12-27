"""Makes iPhone's launch pictures (launch/*.png) from Pocket's own opening screen (#splash in index.html), so the
picture iPhone shows while Pocket starts and the screen Pocket then draws are the same, pixel for pixel.
Run after changing the opening screen: python3 tools/launch.py   (needs Playwright + Chromium)"""
import asyncio, pathlib, re
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
html = (ROOT / 'index.html').read_text()
# the opening screen's own styles and markup, nothing else
css = '\n'.join(l for l in html.splitlines() if re.match(r'\s*(#splash|\.sp-)', l))
mark = re.search(r'<div id="splash".*?</div></div>', html).group(0)
font = re.search(r'@font-face\{[^}]*\}', html).group(0)
PAGE = f'''<!doctype html><html><head><meta charset="utf-8"><style>{font}
:root{{--font:"Outfit",-apple-system,system-ui,sans-serif}}html,body{{margin:0;background:#050506}}{css}</style></head><body>{mark}</body></html>'''
async def main():
    sizes = re.findall(r'<link rel="apple-touch-startup-image" href="launch/(\d+)x(\d+)\.png" media="\(device-width: (\d+)px\) and \(device-height: (\d+)px\) and \(-webkit-device-pixel-ratio: (\d)\)', html)
    assert sizes, 'no launch pictures listed in index.html'
    (ROOT / '_launch.html').write_text(PAGE)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for W, H, w, h, r in sizes:
            assert int(w) * int(r) == int(W) and int(h) * int(r) == int(H), (W, H, w, h, r)
            pg = await b.new_page(viewport={'width': int(w), 'height': int(h)}, device_scale_factor=int(r))
            await pg.goto((ROOT / '_launch.html').as_uri()); await pg.evaluate('document.fonts.ready'); await pg.wait_for_timeout(200)
            await pg.screenshot(path=str(ROOT / 'launch' / f'{W}x{H}.png')); await pg.close()
            print('made', f'launch/{W}x{H}.png')
        await b.close()
    (ROOT / '_launch.html').unlink()
asyncio.run(main())
