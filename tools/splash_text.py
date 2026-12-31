"""Draws the opening screen's words ("Pocket" in Outfit 600 30px, the tagline in Inter 500 14px) as SVG shapes, so the
opening screen needs no font file: nothing to wait for, no swap from iPhone's own font, and the launch pictures
(tools/launch.py) are the same picture. Letters are placed where Chrome places them (kerning included), measured here.
Run after changing the words or their fonts: python3 tools/splash_text.py   (prints the two <svg> elements for index.html)"""
import asyncio, base64, pathlib
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
WORDS = [('sp-name', 'Pocket', 'Outfit.ttf', 600, 30), ('sp-tag', 'More than a wallet', 'Inter.ttf', 500, 14)]

def metrics(f):
    o = f['OS/2']; h = f['hhea']; upm = f['head'].unitsPerEm
    asc, desc = (o.sTypoAscender, -o.sTypoDescender) if o.fsSelection & (1 << 7) else (h.ascent, -h.descent)
    return upm, asc, desc

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 400, 'height': 100})
        for cls, text, file, wght, size in WORDS:
            raw = (ROOT / 'fonts' / file).read_bytes()
            await pg.set_content(f'<style>@font-face{{font-family:F;src:url(data:font/ttf;base64,{base64.b64encode(raw).decode()});font-weight:100 900}}'
                                 f'#t{{position:absolute;left:0;top:0;font:{wght} {size}px/1 F;letter-spacing:0;white-space:pre}}</style><span id="t">{text}</span>')
            await pg.evaluate('document.fonts.ready'); await pg.wait_for_timeout(150)
            r = await pg.evaluate("""() => { const t = document.getElementById('t'), n = t.firstChild, xs = [];
              for (let i = 0; i < n.length; i++) { const R = document.createRange(); R.setStart(n, i); R.setEnd(n, i + 1); xs.push(R.getBoundingClientRect().left); }
              return { xs, w: t.getBoundingClientRect().width }; }""")
            f = instancer.instantiateVariableFont(TTFont(ROOT / 'fonts' / file), {'wght': wght}) if 'fvar' in TTFont(ROOT / 'fonts' / file) else TTFont(ROOT / 'fonts' / file)
            upm, asc, desc = metrics(f); s = size / upm
            base = (size - (asc + desc) * s) / 2 + asc * s  # the baseline inside a line box of line-height 1
            gs, cmap, d = f.getGlyphSet(), f.getBestCmap(), ''
            for ch, x in zip(text, r['xs']):
                if ch == ' ': continue
                pen = SVGPathPen(gs, ntos=lambda v: ('%.2f' % v).rstrip('0').rstrip('.')); gs[cmap[ord(ch)]].draw(TransformPen(pen, (s, 0, 0, -s, x, base))); d += pen.getCommands()
            w = round(r['w'], 2)
            print(f'<svg class="{cls}" viewBox="0 0 {w} {size}" width="{w}" height="{size}" aria-hidden="true"><path fill="currentColor" d="{d}"/></svg>')
        await b.close()

asyncio.run(main())
