# one-colour logo picture -> vector SVG (ink = dark pixels), traced at high resolution so edges stay smooth
# Used for Tabby and Tamara (15 Dec): python3 tools/trace_logo.py <picture> <out.svg> <upscale: 1 for big pictures, 10 for small>
import sys, cv2, numpy as np
from PIL import Image
src, out, up = sys.argv[1], sys.argv[2], int(sys.argv[3])
im = Image.open(src).convert('RGBA'); a = np.array(im).astype(np.float32)
lum = (0.2126*a[...,0]+0.7152*a[...,1]+0.0722*a[...,2])/255
ink = (1-lum)*(a[...,3]/255)                    # dark and opaque = ink
ink = cv2.resize(ink, None, fx=up, fy=up, interpolation=cv2.INTER_CUBIC)
ink = cv2.GaussianBlur(ink, (0,0), up*0.35)
m = (ink > 0.5).astype(np.uint8)
ys, xs = np.where(m); y0,y1,x0,x1 = ys.min(), ys.max()+1, xs.min(), xs.max()+1
m = m[y0:y1, x0:x1]
cs, _ = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
d = []
for c in cs:
    c = cv2.approxPolyDP(c, 0.6, True)[:,0,:]
    if len(c) < 3: continue
    d.append('M' + 'L'.join(f'{x} {y}' for x, y in c) + 'Z')
H, W = m.shape
open(out,'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><path fill="#000" fill-rule="evenodd" d="{"".join(d)}"/></svg>')
print(out, W, H, round(W/H,3), len(d), 'paths')
