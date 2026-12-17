#!/usr/bin/env python3
"""Pocket's list of Indian banks with their card logos, made in one step from github.com/praveenpuglia/indian-banks.

Input:  that repo's data/banks.json (slug = IFSC prefix → name) and the one-colour logos made by tools/bank_logos.py
        (logo dir and symbol dir, each with <slug>.png + report.json), plus the original colour logo.png for the card colour.
Output: logos/in/<slug>.png (wordmark, for card faces) and logos/in/<slug>-s.png (symbol, for account tiles):
        white-on-transparent, 112 px high, alpha only (the app paints them as a mask, so only the shape matters);
        logos/in/banks.js: window.POCKET_INBANKS = { slug: [name, ratio, fill, symbolRatio, color] } (ratio 0 = no usable file).
A logo the converter flagged is left out (the card shows the bank's name instead) and listed for review.
Usage: bank_registry.py <indian-banks repo> <logo out dir> <symbol out dir> <pocket repo>
"""
import sys, os, json, re
import numpy as np
from PIL import Image

H = 112

def clean(name):
    return re.sub(r'\s+(Limited|Ltd\.?)$', '', name.strip())

def save_mask(src, dst):
    a = Image.open(src).getchannel('A')
    a = a.resize((max(1, round(a.width * H / a.height)), H), Image.LANCZOS).point(lambda v: (v * 31 // 255) * 255 // 31)
    Image.merge('LA', (Image.new('L', a.size, 255), a)).save(dst, optimize=True)
    return round(a.width / a.height, 4)

def main_colour(png):
    """the bank's main colour: the most common clearly-coloured ink of its original logo (grey/white/black only if nothing else)"""
    try: im = np.asarray(Image.open(png).convert('RGBA')).reshape(-1, 4)
    except Exception: return ''
    px = im[im[:, 3] > 200][:, :3].astype(int)
    if not len(px): return ''
    mx, mn = px.max(1), px.min(1); sat = (mx - mn) / np.maximum(mx, 1)
    pick = px[(sat > 0.25) & (mx > 40)]
    if not len(pick): pick = px[mx < 200]
    if not len(pick): return ''
    q = (pick // 16) * 16 + 8
    keys, cnt = np.unique(q, axis=0, return_counts=True)
    c = keys[cnt.argmax()]
    # darken very light colours so white ink stays readable on the card
    lum = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
    if lum > 150: c = (c * 150 / lum).astype(int)
    return '#%02x%02x%02x' % tuple(int(v) for v in c)

repo, lout, sout, pocket = sys.argv[1:5]
names = json.load(open(f'{repo}/data/banks.json'))
lrep = json.load(open(f'{lout}/report.json')); srep = json.load(open(f'{sout}/report.json'))
dst = f'{pocket}/logos/in'; os.makedirs(dst, exist_ok=True)
reg, review = {}, []
for slug, name in sorted(names.items()):
    L, S = lrep.get(slug), srep.get(slug)
    ar = sar = fill = 0
    if L and not L.get('flags') and os.path.exists(f'{lout}/{slug}.png'): ar = save_mask(f'{lout}/{slug}.png', f'{dst}/{slug}.png'); fill = L.get('fill', 0)
    elif L or os.path.exists(f'{repo}/assets/logos/{slug}/logo.svg'): review.append(f'{slug} logo: {(L or {}).get("flags") or "not converted"}')
    if S and not S.get('flags') and os.path.exists(f'{sout}/{slug}.png'): sar = save_mask(f'{sout}/{slug}.png', f'{dst}/{slug}-s.png')
    elif S: review.append(f'{slug} symbol: {S.get("flags")}')
    reg[slug] = [clean(name), ar, round(fill, 3), sar, main_colour(f'{repo}/assets/logos/{slug}/logo.png')]
with open(f'{dst}/banks.js', 'w') as f:
    f.write('// Indian banks for Pocket, made by tools/bank_registry.py from github.com/praveenpuglia/indian-banks (logos belong to the banks).\n')
    f.write('// slug (IFSC prefix): [name, logo width÷height (0 = none yet), logo fill share, symbol width÷height (0 = none), main colour]\n')
    f.write('window.POCKET_INBANKS = ' + json.dumps(reg, separators=(',', ':')).replace('],"', '],\n"') + ';\n')
print(f'{len(reg)} banks, {sum(1 for v in reg.values() if v[1])} logos, {sum(1 for v in reg.values() if v[3])} symbols')
print('for review:', review or 'none')
