"""Convert the rendered page layers (PNG) into compact WebP files for the page.

python3 -I pack_layers.py <png_dir> <out_dir> [names...]
Transparent pixels get the colour of the nearest visible pixel first, so lossy
compression cannot bleed light petals into dark shadows (no halos).
"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

src, out = sys.argv[1], sys.argv[2]
only = set(sys.argv[3:])
os.makedirs(out, exist_ok=True)
total = 0
for fn in sorted(os.listdir(src)):
    name = fn[:-4]
    if not fn.endswith('.png') or (only and name not in only):
        continue
    A = np.asarray(Image.open(os.path.join(src, fn)).convert('RGBA'))
    a = A[..., 3]
    dst = os.path.join(out, name + '.webp')
    if a.min() == 255:
        Image.fromarray(A[..., :3]).save(dst, quality=78, method=6)
    else:
        seen = a > 6
        idx = ndimage.distance_transform_edt(~seen, return_distances=False, return_indices=True)
        rgb = A[..., :3][idx[0], idx[1]]
        Image.fromarray(np.dstack([rgb, a]).astype(np.uint8), 'RGBA').save(dst, quality=76, method=6, alpha_quality=80)
    kb = os.path.getsize(dst) / 1024
    total += kb
    print('%-12s %6.1f KB' % (name, kb))
print('total %.0f KB' % total)
