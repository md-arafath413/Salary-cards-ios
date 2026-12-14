#!/usr/bin/env python3
"""Check sheet: every bank's original logo next to its one-colour version on two card colours, same slot and size rule."""
import sys, json, os, subprocess, tempfile, base64
import numpy as np, cv2
src, mono, out = sys.argv[1], sys.argv[2], sys.argv[3]
names = json.load(open(sys.argv[4])) if len(sys.argv) > 4 else {}
rep = json.load(open(f'{mono}/report.json'))
slugs = sys.argv[5].split(',') if len(sys.argv) > 5 else sorted(rep)
ROW_H, CW, CH = 74, 300, 74
def orig(s):
    with tempfile.NamedTemporaryFile(suffix='.png') as f:
        subprocess.run(['rsvg-convert', '-h', '48', '-b', 'white', '-o', f.name, f'{src}/{s}/logo.svg'], check=True)
        return cv2.imread(f.name)
def card(c1, c2):
    g = np.linspace(0, 1, CW)[None, :, None]
    return (np.array(c1)[None, None] * (1 - g) + np.array(c2)[None, None] * g).repeat(CH, 0).astype(np.float32)
# the on-card rule (same as the app): equal ink area, max height, max width; left-aligned, centred in the row
AREA, HMAX, WMAX = 0.30 * CH * 0.30 * CH * 3.2, 0.42 * CH, 0.62 * CW
rows = []
for s in slugs:
    r = rep[s]; o = orig(s)
    row = np.full((ROW_H, 1100, 3), 18, np.uint8)
    oh, ow = o.shape[:2]; ow2 = min(ow, 330); o = cv2.resize(o, (ow2, int(oh * ow2 / ow))) if ow > 330 else o
    row[(ROW_H - o.shape[0]) // 2:(ROW_H - o.shape[0]) // 2 + o.shape[0], 10:10 + o.shape[1]] = o
    for j, (c1, c2) in enumerate([((90, 50, 25), (30, 18, 12)), ((40, 40, 120), (20, 14, 40))]):
        cd = card(c1, c2)
        if os.path.exists(f'{mono}/{s}.png') and 'ar' in r:
            m = cv2.imread(f'{mono}/{s}.png', cv2.IMREAD_UNCHANGED); ar = r['ar']
            h = min((AREA / ar) ** .5 * max(1, 0.45 / max(0.15, r.get('fill', .45))) ** .3, HMAX)  # dense plates a little smaller, airy wordmarks a little bigger: same visual weight; h = WMAX / ar if h * ar > WMAX else h
            w = max(1, int(round(h * ar))); h = max(1, int(round(h)))
            m = cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA); al = m[..., 3:4] / 255.
            y = (CH - h) // 2; x = 16
            cd[y:y + h, x:x + w] = cd[y:y + h, x:x + w] * (1 - al) + 255 * al
        row[:, 360 + j * 320:360 + j * 320 + CW] = cd.astype(np.uint8)
    lab = f"{s} {names.get(s, '')[:34]}"
    cv2.putText(row, lab, (360, 12), cv2.FONT_HERSHEY_SIMPLEX, 0.36, (200, 200, 200), 1, cv2.LINE_AA)
    if r.get('flags'): cv2.putText(row, 'REVIEW: ' + ', '.join(r['flags'])[:60], (360, ROW_H - 4), cv2.FONT_HERSHEY_SIMPLEX, 0.36, (80, 80, 255), 1, cv2.LINE_AA)
    rows.append(row)
cv2.imwrite(out, np.vstack(rows))
