"""Gate-fold doors: ivory card with raised pearl filigree + burgundy satin ribbon band.

python3 -I doors.py <out_dir> [width]
Writes doors.webp (both doors side by side; each door shows its half) and inner.webp.
"""
import sys, os, math
import numpy as np
from PIL import Image
from quarter import quarter
from lib import Filigree, light, blur, shift, to_img, col, mix, grain, fibers, smooth_noise

OUT = sys.argv[1]
W = int(sys.argv[2]) if len(sys.argv) > 2 else 1080
H = int(round(W * 1.4))
SS = 2                                   # supersampling
Wd = W / 2                               # door width (final px)
BAND = 0.072 * H                         # ribbon band height
os.makedirs(OUT, exist_ok=True)


def quarter_filigree(seed=5):
    """Top-left quarter of the left door, in door units (x: 0 outer edge -> 1 seam,
    y: 0 top -> 1.4 band centre)."""
    F = Filigree(seed)
    r = 0.0108
    # spine: beaded line hugging the outer edge, with small leaves along it
    ys = np.linspace(0.075, 1.36, 260)
    spine = np.stack([0.105 + 0.005 * np.sin(ys * 9), ys], 1)
    F.bead_line(spine, r * 0.95, r * 0.95)
    for k, y in enumerate(np.arange(0.2, 1.3, 0.16)):
        F.leaf(0.112, y, -0.55 if k % 2 else 0.55, 0.085, 0.034, r * 0.5)
    # A: top corner - sweeps right along the top, curls down
    F.scroll((0.11, 0.16), -0.42, 0.78, 5.4, r * 1.15, depth=3, sprouts=4, side=1, double=0.55, leaves=2)
    # B: upper middle - rises from the spine and curls back
    F.scroll((0.11, 0.62), -0.95, 0.74, -5.6, r * 1.1, depth=3, sprouts=4, side=-1, double=0.5, leaves=2)
    # D: middle - heads right and curls down
    F.scroll((0.11, 0.86), -0.15, 0.62, 5.2, r * 1.0, depth=2, sprouts=3, side=1, double=0.4, leaves=1)
    # C: the big sweep toward the seal, just above the ribbon
    F.scroll((0.11, 1.12), 0.12, 1.02, -6.0, r * 1.2, depth=3, sprouts=5, side=-1, double=0.6, leaves=3)
    # a small curl hugging the band
    F.scroll((0.12, 1.31), -0.05, 0.40, -4.6, r * 0.9, depth=1, sprouts=2, side=1)
    # scattered pearls + trefoils in the open spaces
    rng = np.random.default_rng(seed + 3)
    for _ in range(46):
        x, y = rng.uniform(0.15, 0.66), rng.uniform(0.08, 1.32)
        F.dot(x, y, r * rng.uniform(0.55, 0.95))
    for _ in range(10):
        F.trefoil(rng.uniform(0.18, 0.6), rng.uniform(0.1, 1.3), r * 0.62, rng.uniform(0, 6.28))
    # keep inside the panel and drop beads that overlap heavily
    keep = []
    grid = {}
    for b in F.beads:
        if not (0.062 < b[0] < 0.94 and 0.052 < b[1] < 1.42):
            continue
        gx, gy = int(b[0] / 0.02), int(b[1] / 0.02)
        ok = True
        for ix in (gx - 1, gx, gx + 1):
            for iy in (gy - 1, gy, gy + 1):
                for q in grid.get((ix, iy), ()):
                    if (q[0] - b[0]) ** 2 + (q[1] - b[1]) ** 2 < (0.55 * (q[2] + b[2])) ** 2:
                        ok = False
        if ok:
            keep.append(b)
            grid.setdefault((gx, gy), []).append(b)
    F.beads = keep
    return F


def build():
    w2, h2 = int(W * SS), int(H * SS)
    s = Wd * SS                           # door units -> supersampled px
    F = quarter()
    qh = int(math.ceil(1.4 * s)) + 4
    qw = int(math.ceil(s)) + 2
    Hq, Mq = F.height(qw, qh, ss=s)
    # full left door: top quarter + vertical mirror about the band centre
    door_h = np.zeros((h2, int(s)), np.float32)
    door_m = np.zeros_like(door_h)
    cy = h2 / 2
    top = Hq[:int(cy), :int(s)]
    door_h[:top.shape[0], :] = top
    door_m[:top.shape[0], :] = Mq[:int(cy), :int(s)]
    door_h[int(cy):, :] = np.flipud(door_h[:h2 - int(cy), :])
    door_m[int(cy):, :] = np.flipud(door_m[:h2 - int(cy), :])
    # panel ridge (raised frame line) + bevelled door edges
    yy, xx = np.mgrid[0:h2, 0:int(s)].astype(np.float32)
    ins = 0.045 * s
    d_out = np.minimum.reduce([xx, int(s) - 1 - xx, yy, h2 - 1 - yy])
    dx = np.minimum(np.abs(xx - ins), np.abs(xx - (int(s) - ins)))
    dy = np.minimum(np.abs(yy - ins), np.abs(yy - (h2 - ins)))
    in_x = (xx > ins - 2) & (xx < int(s) - ins + 2)
    in_y = (yy > ins - 2) & (yy < h2 - ins + 2)
    rid = np.minimum(np.where(in_y, dx, 1e9), np.where(in_x, dy, 1e9))
    ridge = np.clip(1 - (rid / (0.0065 * s)) ** 2, 0, 1) ** 0.5 * 0.0055 * s
    edge = np.clip(d_out / (0.012 * s), 0, 1)
    edge = np.sin(edge * math.pi / 2) * 0.006 * s
    paper = edge + ridge
    hgt = np.maximum(paper, door_h + edge * 0.5)
    pearl = door_m
    # two doors: left as is, right mirrored
    Hfull = np.concatenate([hgt, np.fliplr(hgt)], 1)
    Mfull = np.concatenate([pearl, np.fliplr(pearl)], 1)
    Hfull = Hfull[:, :w2] if Hfull.shape[1] >= w2 else np.pad(Hfull, ((0, 0), (0, w2 - Hfull.shape[1])), mode='edge')
    Mfull = Mfull[:, :w2] if Mfull.shape[1] >= w2 else np.pad(Mfull, ((0, 0), (0, w2 - Mfull.shape[1])), mode='edge')
    tex = fibers(w2, h2, 11, 0.25) + smooth_noise(w2, h2, 260, 12) * 0.6
    Ht = Hfull + tex
    dif, spec, nz = light(Ht, 1.0, L=(-0.42, -0.62, 0.66), shininess=26.0)
    # soft cast shadow + ambient occlusion around the relief
    sh = np.clip(blur(shift(Hfull, 0.006 * s, 0.009 * s), 0.006 * s) - Hfull, 0, None) / (0.012 * s)
    ao = np.clip(blur(Hfull, 0.012 * s) - Hfull, 0, None) / (0.01 * s)
    paper_c = col('#efe7da')
    shade_c = col('#b3a38c')
    pearl_c = col('#f7f2ea')
    base = mix(paper_c, pearl_c, Mfull)
    lit = 0.50 + 0.62 * dif - 0.40 * np.clip(sh, 0, 1) - 0.22 * np.clip(ao, 0, 1)
    rgb = mix(shade_c, base, np.clip(lit, 0, 1.08)) + (0.12 + 0.30 * Mfull)[..., None] * spec[..., None] * col('#fffdf6')
    # gentle light falloff across the card
    yy, xx = np.mgrid[0:h2, 0:w2].astype(np.float32)
    g = 1 - 0.10 * ((xx / w2 - 0.45) ** 2 * 2 + (yy / h2 - 0.3) ** 2 * 1.4)
    rgb = rgb * g[..., None]
    # seam between the doors (thin shadow line)
    seam = np.exp(-((xx - w2 / 2) / (0.0035 * s)) ** 2)
    rgb = rgb * (1 - 0.35 * seam)[..., None]
    return rgb, yy, xx


def ribbon_band(rgb, yy, xx):
    """Burgundy satin band across both doors, with its shadow on the card."""
    h2, w2 = rgb.shape[:2]
    cy = h2 / 2
    bh = BAND * SS
    t = (yy - (cy - bh / 2)) / bh              # 0..1 across the band
    inside = np.clip(np.minimum(t, 1 - t) * bh + 0.5, 0, 1)
    # shadow below the band
    sh = np.clip(1 - np.abs((yy - (cy + bh * 0.06)) / (bh * 0.62)), 0, 1) ** 1.6
    rgb = rgb * (1 - 0.30 * sh)[..., None]
    # satin: rounded cross-section, faint lengthwise sheen, fine weave
    u = np.clip(t, 0, 1)
    prof = 1 - 0.5 * np.abs(2 * u - 1) ** 5
    sheen = 0.5 + 0.5 * smooth_noise(w2, h2, int(240 * SS), 21)
    weave = np.sin(xx * 1.9) * 0.010 + np.sin(yy * 2.3) * 0.006
    dark, mid, hi = col('#3d0710'), col('#7d1727'), col('#c75a6b')
    k = np.clip(0.30 + 0.62 * prof + 0.10 * sheen - 0.18 * u, 0, 1)
    band = mix(dark, mid, k)
    spec = np.exp(-((u - 0.34) / 0.20) ** 2) * (0.22 + 0.30 * sheen)
    band = band + (hi - band) * spec[..., None] * 0.6 + weave[..., None]
    return mix(rgb, band, inside)


if __name__ == '__main__':
    rgb, yy, xx = build()
    plain = rgb.copy()
    rgb = ribbon_band(rgb, yy, xx)
    rgb = rgb + grain(rgb.shape[1], rgb.shape[0], 3, 0.006)[..., None]
    img = to_img(rgb).resize((W, H), Image.LANCZOS)
    img.save(os.path.join(OUT, 'doors.webp'), quality=84, method=6)
    print('doors', img.size)
