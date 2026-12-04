"""Inner champagne card (revealed when the gate opens).  python3 -I inner.py <out_dir> [width]"""
import sys, os, math
import numpy as np
from PIL import Image
from lib import light, blur, to_img, col, mix, grain, fibers, smooth_noise

OUT = sys.argv[1]
W = int(sys.argv[2]) if len(sys.argv) > 2 else 1080
H = int(round(W * 1.4))
os.makedirs(OUT, exist_ok=True)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
d_out = np.minimum.reduce([xx, W - 1 - xx, yy, H - 1 - yy])
# bevelled edge + an impressed (debossed) frame line
edge = np.sin(np.clip(d_out / (0.01 * W), 0, 1) * math.pi / 2) * 0.008 * W
ins = 0.032 * W
rid = np.minimum(np.where((yy > ins) & (yy < H - ins), np.minimum(np.abs(xx - ins), np.abs(xx - (W - ins))), 1e9),
                 np.where((xx > ins) & (xx < W - ins), np.minimum(np.abs(yy - ins), np.abs(yy - (H - ins))), 1e9))
groove = -np.exp(-(rid / (0.0022 * W)) ** 2) * 0.0035 * W
h = edge + groove + fibers(W, H, 41, 0.18) + smooth_noise(W, H, 200, 42) * 0.4
dif, spec, nz = light(h, 1.0, L=(-0.4, -0.6, 0.7), shininess=18.0)
base, shadow, hi = col('#e9dcc8'), col('#a08d75'), col('#fbf4e8')
lit = np.clip(0.55 + 0.55 * dif, 0, 1.05)
rgb = mix(shadow, base, lit) + 0.06 * spec[..., None] * hi
# soft studio light: brighter upper-middle, warmer toward the bottom
g = 1.04 - 0.16 * ((xx / W - 0.5) ** 2 * 2.4 + (yy / H - 0.28) ** 2 * 1.2)
rgb = rgb * g[..., None] + (1 - g)[..., None] * col('#3a2410') * 0.12
rgb = rgb + grain(W, H, 44, 0.006)[..., None]
img = to_img(rgb)
img.save(os.path.join(OUT, 'inner.webp'), quality=84, method=6)
print('inner', img.size)
