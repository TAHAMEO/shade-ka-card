"""Ivory champagne satin drape (background).  python3 -I satin.py <out.webp> [w h seed]"""
import sys, math
import numpy as np
from lib import smooth_noise, light, blur, to_img, col, mix, grain


def satin(W, H, seed=7):
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    # folds flow diagonally (top-left -> bottom-right) and fan out a little
    wx = smooth_noise(W, H, 520, seed + 1) * 150 + smooth_noise(W, H, 210, seed + 2) * 34
    ang = math.radians(-58) + smooth_noise(W, H, 900, seed + 3) * 0.26
    u = x * np.cos(ang) + y * np.sin(ang) + wx      # across the folds
    h = np.zeros((H, W), np.float32)
    # soft rounded folds: a few overlapping waves whose strength drifts along the cloth
    for k, (lam, amp) in enumerate([(150, 1.0), (88, 0.55), (300, 0.9), (52, 0.22)]):
        m = 0.55 + 0.45 * smooth_noise(W, H, 420, seed + 10 + k)
        ph = rng.uniform(0, 6.28)
        h += amp * m * np.sin(u / lam * 2 * math.pi + ph) * lam * 0.33
    # a few sharper creases
    c = -W * 0.2
    while c < W + H * 0.6:
        w = rng.uniform(14, 34)
        t = (u - c) / w
        h -= rng.uniform(6, 16) * np.exp(-t * t)
        c += rng.uniform(140, 320)
    h += smooth_noise(W, H, 70, seed + 4) * 3
    h = blur(h, 1.2)
    dif, spec, nz = light(h, 0.9, L=(-0.25, -0.7, 0.66), shininess=7.0)
    _, spec2, _ = light(h, 0.9, L=(0.3, -0.5, 0.8), shininess=36.0)
    base = col('#e9dccb')
    shadow = col('#a49180')
    hi = col('#fffaf2')
    shade = np.clip(0.28 + 0.85 * dif, 0, 1.2)
    rgb = mix(shadow, base, np.clip(shade, 0, 1))
    rgb = rgb + (hi - base) * (0.55 * spec)[..., None] + 0.16 * spec2[..., None]
    rim = (1 - nz) ** 1.5
    rgb = rgb + 0.10 * rim[..., None] * hi
    # soft vignette and warm light from the top
    vy = (y / H - 0.35)
    vx = (x / W - 0.5)
    vig = 1 - 0.20 * (vx * vx * 2.2 + vy * vy * 1.6)
    rgb = rgb * vig[..., None]
    rgb = rgb + grain(W, H, seed + 9, 0.008)[..., None]
    return rgb


if __name__ == '__main__':
    out = sys.argv[1]
    W = int(sys.argv[2]) if len(sys.argv) > 2 else 1080
    H = int(sys.argv[3]) if len(sys.argv) > 3 else 1920
    seed = int(sys.argv[4]) if len(sys.argv) > 4 else 7
    img = to_img(satin(W, H, seed))
    img.save(out, quality=82, method=6)
    print('wrote', out, img.size)
