"""Paper for the invitation page: a torn watercolour band (section divider) and a
seamless paper-fibre tile.

python3 -I paper.py <out_dir>   ->  band.webp, paper.webp
"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lib import smooth_noise, col  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else '.'
os.makedirs(OUT, exist_ok=True)


def periodic_noise(n, power, seed):
    """Seamless noise: white noise shaped by 1/f^power in the Fourier domain."""
    rng = np.random.default_rng(seed)
    f = np.fft.fft2(rng.normal(0, 1, (n, n)))
    ky = np.fft.fftfreq(n)[:, None]
    kx = np.fft.fftfreq(n)[None, :]
    k = np.sqrt(kx * kx + ky * ky)
    k[0, 0] = 1
    out = np.real(np.fft.ifft2(f / k ** power))
    out -= out.mean()
    return (out / (np.abs(out).max() + 1e-9)).astype(np.float32)


def paper_tile(n=256):
    fib = np.zeros((n, n), np.float32)
    rng = np.random.default_rng(5)
    # fibres: periodic noise stretched along a few directions
    for k in range(4):
        base = periodic_noise(n, 0.6, 10 + k)
        ang = rng.uniform(0, 180)
        r = ndi.rotate(np.tile(base, (3, 3)), ang, reshape=False, mode='wrap')
        r = ndi.gaussian_filter(r, (0.5, 5))
        r = ndi.rotate(r, -ang, reshape=False, mode='wrap')[n:2 * n, n:2 * n]
        fib += r
    fib /= np.abs(fib).max() + 1e-9
    blot = periodic_noise(n, 1.4, 21)
    grain = periodic_noise(n, 0.2, 22)
    v = 0.55 * fib + 0.35 * blot + 0.25 * grain
    v = v / (np.abs(v).max() + 1e-9)
    # dark specks/fibres where v < 0, a faint light lift where v > 0
    a_dark = np.clip(-v, 0, 1) * 0.075
    a_light = np.clip(v, 0, 1) * 0.05
    dark, light = col('#6e4a3a'), col('#ffffff')
    a = a_dark + a_light
    rgb = (dark * a_dark[..., None] + light * a_light[..., None]) / np.maximum(a[..., None], 1e-6)
    arr = np.dstack([np.clip(rgb, 0, 1) * 255, np.clip(a, 0, 1) * 255]).astype(np.uint8)
    im = Image.fromarray(arr, 'RGBA')
    p = os.path.join(OUT, 'paper.webp')
    im.save(p, quality=50, alpha_quality=40, method=6)
    print('paper.webp', im.size, '%.1f KB' % (os.path.getsize(p) / 1024))


def band(w=1080, h=260):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    rng = np.random.default_rng(31)
    # torn top edge: a few octaves of noise along x
    x = np.arange(w, dtype=np.float32)
    def n1(scale, seed):
        pts = rng.normal(0, 1, int(w / scale) + 4)
        return np.interp(x / scale, np.arange(len(pts)), pts)
    edge = 78 + 14 * n1(90, 1) + 5 * n1(22, 2) + 2.2 * n1(6, 3) + 0.9 * n1(2, 4)
    d = yy - edge[None, :]                       # >0 below the tear
    inside = np.clip(d + 0.5, 0, 1)
    fade = np.clip(1 - (yy - 120) / 130, 0, 1) ** 1.4
    wash = smooth_noise(w, h, 60, 41, 3)
    a = inside * fade * (0.62 + 0.16 * wash)
    # pigment pooling just under the tear
    pool = np.exp(-np.clip(d, 0, None) / 10) * inside
    base = col('#dfbcac')
    rgb = np.broadcast_to(base, (h, w, 3)).copy()
    rgb = rgb * (1 - 0.10 * pool)[..., None] * (1 + 0.04 * wash)[..., None]
    # the torn paper lip: a bright fibrous rim above the tear
    lip = np.exp(-((d + 3.0) / 2.4) ** 2)
    fib = smooth_noise(w, h, 3, 42, 2)
    lip *= np.clip(0.75 + 0.6 * fib, 0, 1)
    light = col('#fffaf6')
    a_lip = lip * 0.8
    out_a = a_lip + a * (1 - a_lip)
    out_rgb = (light * a_lip[..., None] + rgb * (a * (1 - a_lip))[..., None]) / np.maximum(out_a[..., None], 1e-6)
    # a soft shadow cast by the lip onto the wash
    sh = np.exp(-np.clip(d - 2, 0, None) / 5) * inside * 0.12
    out_rgb *= (1 - sh)[..., None]
    arr = np.dstack([np.clip(out_rgb, 0, 1) * 255, np.clip(out_a, 0, 1) * 255]).astype(np.uint8)
    # nearest colour into the transparent area (avoids lossy-alpha halos)
    vis = arr[..., 3] > 8
    idx = ndi.distance_transform_edt(~vis, return_distances=False, return_indices=True)
    arr[..., :3] = arr[idx[0], idx[1], :3]
    im = Image.fromarray(arr, 'RGBA')
    p = os.path.join(OUT, 'band.webp')
    im.save(p, quality=78, alpha_quality=80, method=6)
    print('band.webp', im.size, '%.1f KB' % (os.path.getsize(p) / 1024))


if __name__ == '__main__':
    paper_tile()
    band()
