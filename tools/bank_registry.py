#!/usr/bin/env python3
"""Pocket's list of Indian banks with their card logos, made in one step from github.com/praveenpuglia/indian-banks.

Input:  that repo's data/banks.json (slug = IFSC prefix → name) and the one-colour logos made by tools/bank_logos.py
        (logo dir and symbol dir, each with <slug>.png + report.json), plus the original colour logo.png for the card colour.
Output: logos/in/<slug>.png (wordmark, for card faces) and logos/in/<slug>-s.png (symbol, for account tiles):
        white-on-transparent, 112 px high, trimmed to the ink, drawn by the app as ordinary images;
        logos/in/banks.js: window.POCKET_INBANKS = { slug: [name, ratio, ink, symbolRatio, color] } (ratio 0 = no usable file)
        and window.POCKET_MARKS = { own: {name: [file, ratio, ink, letters]}, net: {id: [file, ratio, ink, letters]} } for his own logo files
        (logos/*.svg, any colour) and the card networks, made the same way.
        "ink" = the share of the logo's box that is actually painted, measured on the image, the same way for every logo:
        the app sizes logos by it so they all look the same size.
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
    """white ink on transparent, trimmed to the ink, H px high; returns (width÷height, ink share)"""
    a = Image.open(src).convert('RGBA').getchannel('A')
    box = a.point(lambda v: 255 if v > 12 else 0).getbbox()
    if box: a = a.crop(box)
    a = a.resize((max(1, round(a.width * H / a.height)), H), Image.LANCZOS).point(lambda v: (v * 31 // 255) * 255 // 31)
    Image.merge('LA', (Image.new('L', a.size, 255), a)).save(dst, optimize=True)
    return round(a.width / a.height, 4), round(float(np.asarray(a).mean()) / 255, 3)

def letter_share(png):
    """how much of the logo's height its letters take: the median height of its painted shapes (letters outnumber a
    symbol), over the logo's height. 0 when it has fewer than 3 letter-like shapes (a symbol, or one joined script),
    then the app sizes it by ink instead. The app sizes logos by this so their letters look the same size."""
    a = np.asarray(Image.open(png).convert('LA').getchannel('A')) > 100
    import cv2
    n, _, st, _ = cv2.connectedComponentsWithStats(a.astype(np.uint8), 8)
    hs = sorted(int(st[i, 3]) for i in range(1, n) if st[i, 4] > a.sum() * 0.003)
    return round(hs[len(hs) // 2] / a.shape[0], 3) if len(hs) >= 3 else 0

def svg_png(svg):
    import subprocess, tempfile
    out = tempfile.mktemp(suffix='.png'); subprocess.run(['rsvg-convert', '-h', '448', svg, '-o', out], check=True); return out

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

if __name__ == '__main__':
    repo, lout, sout, pocket = sys.argv[1:5]
    names = json.load(open(f'{repo}/data/banks.json'))
    lrep = json.load(open(f'{lout}/report.json')); srep = json.load(open(f'{sout}/report.json'))
    dst = f'{pocket}/logos/in'; os.makedirs(dst, exist_ok=True)
    reg, review = {}, []
    for slug, name in sorted(names.items()):
        L, S = lrep.get(slug), srep.get(slug)
        ar = sar = fill = sfill = 0
        if L and not L.get('flags') and os.path.exists(f'{lout}/{slug}.png'): ar, fill = save_mask(f'{lout}/{slug}.png', f'{dst}/{slug}.png')
        elif L or os.path.exists(f'{repo}/assets/logos/{slug}/logo.svg'): review.append(f'{slug} logo: {(L or {}).get("flags") or "not converted"}')
        if S and not S.get('flags') and os.path.exists(f'{sout}/{slug}.png'): sar, sfill = save_mask(f'{sout}/{slug}.png', f'{dst}/{slug}-s.png')
        elif S: review.append(f'{slug} symbol: {S.get("flags")}')
        reg[slug] = [clean(name), ar, fill, sar, main_colour(f'{repo}/assets/logos/{slug}/logo.png'), sfill, letter_share(f'{dst}/{slug}.png') if ar else 0]
    # his own logo files and the card networks: the same treatment (the file's colour doesn't matter, only its shape)
    OWN = {'Emirates NBD': 'enbd', 'Indian Bank': 'indianbank', 'Tamara': 'tamara', 'Tabby': 'tabby'}
    NET = {'visa': 'visa', 'rupay': 'rupay'}
    mdst = f'{pocket}/logos/mark'; os.makedirs(mdst, exist_ok=True)
    def mark(key):
        r, f = save_mask(svg_png(f'{pocket}/logos/{key}.svg'), f'{mdst}/{key}.png'); return [f'logos/mark/{key}.png', r, f, letter_share(f'{mdst}/{key}.png')]
    marks = {'own': {n: mark(k) for n, k in OWN.items()}, 'net': {n: mark(k) for n, k in NET.items()}}
    with open(f'{dst}/banks.js', 'w') as f:
        f.write('// Indian banks for Pocket, made by tools/bank_registry.py from github.com/praveenpuglia/indian-banks (logos belong to the banks).\n')
        f.write('// slug (IFSC prefix): [name, logo width÷height (0 = none yet), logo fill share, symbol width÷height (0 = none), main colour, symbol fill share, letter height share (0 = size by ink)]\n')
        f.write('window.POCKET_INBANKS = ' + json.dumps(reg, separators=(',', ':')).replace('],"', '],\n"') + ';\n')
        f.write('window.POCKET_MARKS = ' + json.dumps(marks, separators=(',', ':')) + ';\n')
    print(f'{len(reg)} banks, {sum(1 for v in reg.values() if v[1])} logos, {sum(1 for v in reg.values() if v[3])} symbols')
    print('for review:', review or 'none')
