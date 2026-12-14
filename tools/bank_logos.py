#!/usr/bin/env python3
"""One-colour bank logos for Pocket's card faces, made the same way for every bank.

Source of truth: the original colour logo (an SVG). Nothing is read from its code (fills, classes, boxes):
the logo is drawn first, and the decisions are made on what is actually painted, so gradients, clipping,
masks, style sheets and embedded pictures all behave.

  1. Draw the logo large (rsvg-convert), transparent background.
  2. Split what's painted into areas of one colour (colours clustered in Lab; edge pixels join their area).
  3. A white or near-white area touching the outside is a border meant for coloured backgrounds: it's dropped.
  4. Depth: areas touching the outside are depth 0; an area inside depth n is n+1 (exact enclosure, per pixel).
  5. Even depth = ink (white), odd = cut out (the card shows through). That is how a printed one-colour logo works:
     SBI's keyhole, PNB's letters on their plate, HDFC's squares.
  6. Trim to the ink, smooth the edges, save white-on-transparent PNG + its proportions.
  7. Checks: anything that comes out blank, a solid block, much smaller than the original, or losing most of its
     detail is NOT used: it's listed for review and the card shows no logo until it's fixed.
Usage: bank_logos.py <logos dir: slug/logo.svg> <out dir> [slug ...]
"""
import sys, os, json, subprocess, tempfile
import numpy as np, cv2
from scipy import ndimage as ndi

W = 1800          # drawing width for analysis
OUT_H = 160       # stored height in px (≈3× the on-card height on a large phone)

def draw(svg):
    with tempfile.NamedTemporaryFile(suffix='.png') as f:
        subprocess.run(['rsvg-convert', '-w', str(W), '-b', 'none', '-o', f.name, svg], check=True, capture_output=True)
        im = cv2.imread(f.name, cv2.IMREAD_UNCHANGED)
    if im is None: raise ValueError('could not draw')
    if im.shape[2] == 3: im = np.dstack([im, np.full(im.shape[:2], 255, np.uint8)])
    # a transparent margin all round: a logo drawn edge to edge still has an outside to start from
    return cv2.copyMakeBorder(im, 24, 24, 24, 24, cv2.BORDER_CONSTANT, value=(0, 0, 0, 0))

def palette(lab, core):
    """the logo's inks: colours of solid interior pixels (not blended edges), every colour with a real presence kept,
    however small (a detail is never outvoted by a big plate); near-identical colours merged"""
    px = lab[core]
    q = np.round(px / 4).astype(np.int32)
    keys, inv, cnt = np.unique(q, axis=0, return_inverse=True, return_counts=True)
    inv = inv.ravel()
    sums = np.zeros((len(keys), 3)); np.add.at(sums, inv, px)
    means = sums / cnt[:, None]
    floor = max(40, 0.0004 * len(px))
    order = np.argsort(-cnt); cen, wt = [], []
    for i in order:
        if cnt[i] < floor: break
        for j, c in enumerate(cen):
            if np.linalg.norm(c - means[i]) < 14:
                cen[j] = (c * wt[j] + means[i] * cnt[i]) / (wt[j] + cnt[i]); wt[j] += cnt[i]; break
        else: cen.append(means[i].copy()); wt.append(cnt[i])
    return np.array(cen)

def convert(svg):
    im = draw(svg)
    a = im[..., 3]
    solid = a > 160                                # clearly painted
    if solid.sum() < 50: raise ValueError('nothing painted')
    rgb = im[..., :3]
    lab = cv2.cvtColor(rgb, cv2.COLOR_BGR2LAB).astype(np.float32)
    lab[..., 0] *= 100 / 255; lab[..., 1:] -= 128
    # interior pixels: the 5x5 around them is one colour (edges blend two colours and are left out of the palette)
    mu = cv2.blur(lab, (5, 5)); var = cv2.blur(lab * lab, (5, 5)) - mu * mu
    core0 = solid & (var.sum(2) < 12) & (cv2.erode(a, np.ones((5, 5), np.uint8)) > 200)
    P = palette(lab, core0)
    d = np.stack([np.linalg.norm(lab - c, axis=2) for c in P])
    idx = d.argmin(0)
    # edge pixels (blend of two colours) join the area they touch most
    core = solid & (d.min(0) < 18)
    lbl = np.full(a.shape, -1, np.int32); lbl[core] = idx[core]
    if (solid & ~core).any():
        dist, (iy, ix) = ndi.distance_transform_edt(lbl < 0, return_indices=True)
        fill = lbl[iy, ix]; m = solid & ~core; lbl[m] = fill[m]
    white = [i for i, c in enumerate(P) if c[0] > 90 and np.hypot(c[1], c[2]) < 10]
    # areas = connected pieces of one colour
    areas = np.full(a.shape, -1, np.int32); n = 0; colour = []
    for i in range(len(P)):
        cc, k = ndi.label(lbl == i)
        areas[cc > 0] = cc[cc > 0] - 1 + n; colour += [i] * k; n += k
    # one surface, not two: neighbouring areas with no sharp edge between them (a gradient that the colour groups cut
    # into bands, like Bank of India's plate) are merged. A real edge jumps colour within a pixel or two.
    gx = cv2.Sobel(lab, cv2.CV_32F, 1, 0, ksize=3); gy = cv2.Sobel(lab, cv2.CV_32F, 0, 1, ksize=3)
    G = np.sqrt((gx * gx + gy * gy).sum(2)) / 8          # Lab change per pixel
    parent = list(range(n))
    def root(x):
        while parent[x] != x: parent[x] = parent[parent[x]]; x = parent[x]
        return x
    pairs = {}
    for A, B, g in ((areas[:, :-1], areas[:, 1:], np.maximum(G[:, :-1], G[:, 1:])), (areas[:-1], areas[1:], np.maximum(G[:-1], G[1:]))):
        m = (A >= 0) & (B >= 0) & (A != B)
        for a_, b_, gg in zip(A[m], B[m], g[m]):
            k = (min(a_, b_), max(a_, b_)); pairs.setdefault(k, []).append(gg)
    for (a_, b_), gs in pairs.items():
        if len(gs) >= 8 and np.percentile(gs, 90) < 4.5:   # soft all along the shared border
            parent[root(a_)] = root(b_)
    roots = np.array([root(i) for i in range(n)])
    if (roots != np.arange(n)).any():
        ok = areas >= 0; areas[ok] = roots[areas[ok]]
        _, inv = np.unique(np.r_[roots], return_inverse=True)
        colour = [colour[r] for r in range(n)]  # colour of a merged area: the colour of its root
        colour = [colour[roots[i]] for i in range(n)]
    sizes = np.bincount(areas[areas >= 0], minlength=n)
    # an outline drawn around a shape is part of that shape, not a layer of its own (UCO's hairline, Bank of Ceylon's
    # letter outlines): a ring that encloses more than itself and is thin next to what it holds joins the biggest area inside it
    k3b = np.ones((3, 3), bool)
    for r in range(n):
        m = areas == r
        if sizes[r] < 200 or colour[r] in white: continue   # white borders are for coloured backgrounds: dropped below, never merged
        inside = ndi.binary_fill_holes(m) & ~m
        if inside.sum() < 1.5 * sizes[r]: continue
        # thin relative to what it surrounds: a hairline (UCO) or an outline drawn round a letter (Bank of Ceylon),
        # not a frame or plate that is part of the design (HDFC's red square is as thick as what it holds)
        ring = 2 * ndi.distance_transform_edt(m).max()
        held = 2 * ndi.distance_transform_edt(inside).max()
        if ndi.binary_erosion(m, k3b, iterations=3).any() and ring > 0.35 * held: continue
        nb = areas[inside & ndi.binary_dilation(m, k3b, iterations=2)]; nb = nb[(nb >= 0) & (nb != r)]
        if len(nb):
            t = np.bincount(nb).argmax()
            if colour[t] in white: continue   # a white inside is a cut-out by design (Central Bank): the ring stays a layer
            areas[m] = t; sizes[t] += sizes[r]; sizes[r] = 0
    # tiny specks (antialias leftovers) join their biggest neighbour
    tiny = set(np.where(sizes < (W * W) * 2e-6)[0])
    outside = areas < 0
    # depth by enclosure: BFS over touching areas, starting from the outside
    depth = np.full(n, -1)
    k3 = np.ones((3, 3), bool)
    frontier_mask = ndi.binary_dilation(outside, k3) & ~outside
    level = 0
    assigned = np.zeros(a.shape, bool)
    cur = set(np.unique(areas[frontier_mask]))
    cur.discard(-1)
    # white borders touching the outside: treated as outside (they only exist to sit on coloured backgrounds)
    changed = True
    while changed:
        changed = False
        for r in list(cur):
            if colour[r] in white and r not in tiny:
                outside |= areas == r; changed = True; cur.discard(r); depth[r] = -2
        if changed:
            fm = ndi.binary_dilation(outside, k3) & ~outside
            cur = set(np.unique(areas[fm])) - {-1}; cur = {r for r in cur if depth[r] == -1}
    seen = outside.copy()
    while cur:
        for r in cur: depth[r] = level
        layer = np.isin(areas, list(cur)); seen |= layer
        nxt = set(np.unique(areas[ndi.binary_dilation(layer, k3) & ~seen])) - {-1}
        cur = {r for r in nxt if depth[r] == -1}; level += 1
    # holes of transparency inside the logo (counters of letters) stay transparent
    ink_area = np.zeros(n, bool)
    for r in range(n):
        if depth[r] >= 0 and depth[r] % 2 == 0: ink_area[r] = True
    for r in tiny:   # specks take the decision of the area around them
        nb = np.unique(areas[ndi.binary_dilation(areas == r, k3)]); nb = [x for x in nb if x >= 0 and x != r and x not in tiny]
        if nb: ink_area[r] = ink_area[max(nb, key=lambda x: sizes[x])]
    ink = np.zeros(a.shape, bool)
    ok = areas >= 0
    ink[ok] = ink_area[areas[ok]]
    # soft edges: keep the original's own anti-aliasing at the logo's outer edge
    alpha = (ink.astype(np.float32) * 255)
    alpha = cv2.GaussianBlur(alpha, (0, 0), 0.8)
    alpha = np.minimum(alpha, a.astype(np.float32) + (ink * 0).astype(np.float32) + (alpha * 0) + 255 * (a > 0))
    ys, xs = np.where(alpha > 20)
    if not len(ys): raise ValueError('blank after conversion')
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    crop = alpha[y0:y1, x0:x1]
    # checks
    painted = (a[y0:y1, x0:x1] > 160).sum() or 1
    fill_box = (crop > 128).mean()
    keep_share = (crop > 128).sum() / max(1, (a > 160).sum())
    cut_share = 1 - (ink & solid).sum() / max(1, solid.sum())
    detail = len(P)
    flags = []
    if fill_box > 0.96: flags.append('solid block')
    if keep_share < 0.18: flags.append('lost most of the logo')
    if detail >= 2 and cut_share < 0.01 and (crop > 128).mean() > 0.85: flags.append('no detail left')
    h = OUT_H; w = max(1, round(crop.shape[1] * h / crop.shape[0]))
    small = cv2.resize(crop, (w, h), interpolation=cv2.INTER_AREA)
    out = np.dstack([np.full((h, w), 255, np.uint8)] * 3 + [small.clip(0, 255).astype(np.uint8)])
    return out, {'ar': round(crop.shape[1] / crop.shape[0], 4), 'flags': flags, 'colours': int(detail), 'cut': round(float(cut_share), 3), 'fill': round(float(fill_box), 3)}

if __name__ == '__main__':
    src, dst = sys.argv[1], sys.argv[2]; os.makedirs(dst, exist_ok=True)
    slugs = sys.argv[3:] or sorted(s for s in os.listdir(src) if os.path.exists(f'{src}/{s}/logo.svg'))
    report = {}
    for s in slugs:
        try:
            img, info = convert(f'{src}/{s}/logo.svg')
            cv2.imwrite(f'{dst}/{s}.png', img); report[s] = info
        except Exception as e:
            report[s] = {'flags': ['failed: ' + str(e)]}
        print(s, report[s], flush=True)
    json.dump(report, open(f'{dst}/report.json', 'w'), indent=1)
