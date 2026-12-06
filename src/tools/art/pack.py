"""Finish the canvas renders with a watercolour pass and pack them as WebP.

python3 -I pack.py <png_dir> <out_dir> [only,these,layers]

The watercolour pass softens the pigment a little, darkens the wet edges of
each wash, and lays a paper-fibre texture over the paint.  Transparent pixels
are filled with the nearest painted colour before encoding, so the lossy
alpha never shows a dark or light halo.
"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lib import fibers, smooth_noise  # noqa: E402

# name: (watercolour strength 0..1, webp quality, alpha quality, max width or None)
LAYERS = {
    'heroback': (0.7, 74, 100, None),
    'heroarch': (0.9, 76, 82, None),
    'swans': (0.6, 82, 86, None),
    'rosesl': (1.0, 80, 84, None),
    'rosesr': (1.0, 80, 84, None),
    'tlrose': (0.6, 86, 90, None),
    'venue': (0.9, 78, 84, None),
}


def g(a, s):
    return ndi.gaussian_filter(a, s)


def watercolour(rgba, k, seed):
    rgb = rgba[..., :3].astype(np.float32) / 255.0
    a = rgba[..., 3].astype(np.float32) / 255.0
    h, w = a.shape
    # 1. pigment bleed: soften the colour inside the paint only (never across the outline,
    #    which would spread light colour into the soft shadows around each shape)
    s = 0.5 + 0.45 * k
    soft = np.stack([g(rgb[..., c], s) for c in range(3)], -1)
    interior = np.clip((ndi.minimum_filter(a, size=5) - 0.96) * 25, 0, 1)
    rgb2 = rgb + (soft - rgb) * interior[..., None]
    a2 = a
    # 2. wet edges: pigment collects on the dark side of every boundary
    L = rgb2 @ np.array([0.3, 0.59, 0.11], np.float32)
    rim = np.clip(g(L, 2.2) - L, 0, None)
    rgb2 *= (1 - np.clip(rim * 2.2 * k, 0, 0.35))[..., None]
    # ...and along the inside of each shape's outline
    inner = np.clip(a - g(a, 3.0), 0, None)
    rgb2 *= (1 - 0.35 * k * inner)[..., None]
    # 3. uneven pigment and paper
    blot = smooth_noise(w, h, 70, seed, 2)
    rgb2 *= (1 + 0.035 * k * blot)[..., None]
    fib = fibers(w, h, seed + 1, 1.0)
    grain = np.random.default_rng(seed + 2).normal(0, 1, (h, w)).astype(np.float32)
    grain = g(grain, 0.7)
    dark = 1 - L
    rgb2 *= (1 + (0.035 * fib + 0.025 * grain * (0.4 + dark)) * k)[..., None]
    out = np.dstack([np.clip(rgb2, 0, 1) * 255, np.clip(a2, 0, 1) * 255]).astype(np.uint8)
    return out


def flatten_transparent(arr):
    """Copy the nearest visible colour into fully transparent pixels."""
    a = arr[..., 3]
    vis = a > 8
    if vis.all() or not vis.any():
        return arr
    idx = ndi.distance_transform_edt(~vis, return_distances=False, return_indices=True)
    out = arr.copy()
    out[..., :3] = arr[idx[0], idx[1], :3]
    return out


def main():
    src, dst = sys.argv[1], sys.argv[2]
    os.makedirs(dst, exist_ok=True)
    only = sys.argv[3].split(',') if len(sys.argv) > 3 else None
    for i, (name, (k, q, aq, maxw)) in enumerate(LAYERS.items()):
        if only and name not in only:
            continue
        p = os.path.join(src, name + '.png')
        if not os.path.exists(p):
            continue
        im = Image.open(p).convert('RGBA')
        if maxw and im.width > maxw:
            im = im.resize((maxw, round(im.height * maxw / im.width)), Image.LANCZOS)
        arr = np.asarray(im)
        if k > 0:
            arr = watercolour(arr, k, 300 + i * 7)
        opaque = (arr[..., 3] > 250).all()
        if opaque:
            out = Image.fromarray(arr[..., :3], 'RGB')
            out.save(os.path.join(dst, name + '.webp'), quality=q, method=6)
        else:
            arr = flatten_transparent(arr)
            out = Image.fromarray(arr, 'RGBA')
            out.save(os.path.join(dst, name + '.webp'), quality=q, alpha_quality=aq, method=6)
        print('%-10s %s %.1f KB' % (name, out.size, os.path.getsize(os.path.join(dst, name + '.webp')) / 1024))


if __name__ == '__main__':
    main()
