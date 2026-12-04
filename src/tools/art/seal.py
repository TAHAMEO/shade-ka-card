"""Burgundy wax seal (botanical stamp) + two satin ribbon tails, with soft shadows.

python3 -I seal.py <out_dir> [card_width]
Writes seal-group.webp (tails + seal, positioned for the cover) and seal.webp (seal only).
Prints the seal centre inside seal-group.webp so the page can anchor it.
"""
import sys, os, math, json
import numpy as np
from PIL import Image, ImageDraw
from lib import light, blur, to_img, col, mix, smooth_noise

OUT = sys.argv[1]
W = int(sys.argv[2]) if len(sys.argv) > 2 else 1080
H = W * 1.4
SS = 2
os.makedirs(OUT, exist_ok=True)

D = 0.27 * W                 # seal diameter
R = D / 2
TW = 0.072 * H               # tail width (= band height)
TL = 0.245 * H               # tail length from the seal centre
TA = math.radians(24)        # tail angle from vertical


def motif_mask(n, R):
    """Pressed botanical sprig, drawn at size n x n (seal centred)."""
    im = Image.new('L', (n, n), 0)
    d = ImageDraw.Draw(im)
    c = n / 2
    s = R / 100.0
    def P(x, y):
        return (c + x * s, c + y * s)
    lw = max(2, int(3.2 * s))
    # stem
    d.line([P(0, 44), P(0, -38)], fill=255, width=lw)
    # top bud (pointed leaf/diamond)
    d.polygon([P(0, -60), P(8.5, -42), P(0, -30), P(-8.5, -42)], fill=255)
    # paired leaves, smaller toward the top
    for i, (y, L, a) in enumerate([(30, 30, 52), (14, 27, 46), (-2, 23, 40), (-17, 18, 34)]):
        for sgn in (-1, 1):
            ang = math.radians(-90 + sgn * a)
            pts = []
            for t in np.linspace(0, math.pi, 24):
                along = (1 - math.cos(t)) / 2 * L
                wid = math.sin(t) * L * 0.24
                pts.append((along, wid))
            for t in np.linspace(math.pi, 2 * math.pi, 24):
                along = (1 - math.cos(t)) / 2 * L
                wid = math.sin(t) * L * 0.24
                pts.append((along, wid))
            q = [P(math.cos(ang) * a_ - math.sin(ang) * w_, y + math.sin(ang) * a_ + math.cos(ang) * w_)
                 for (a_, w_) in pts]
            d.polygon(q, fill=255)
    # base curls
    for sgn in (-1, 1):
        pts = []
        for t in np.linspace(0, 1.6 * math.pi, 40):
            rr = 13 * (1 - t / (2.4 * math.pi))
            pts.append(P(sgn * (13 - math.cos(t) * rr), 46 - math.sin(t) * rr))
        d.line(pts, fill=255, width=max(2, int(2.6 * s)), joint='curve')
    # dotted stamp border
    for k in range(48):
        a = k / 48 * 2 * math.pi
        x, y = math.cos(a) * 64, math.sin(a) * 64
        r = 1.7
        d.ellipse([P(x - r, y - r), P(x + r, y + r)], fill=255)
    return np.asarray(im, np.float32) / 255.0


def seal_layers(n, R, seed=3):
    """Height, alpha for a wax seal centred in an n x n canvas (supersampled px)."""
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    c = n / 2
    dx, dy = xx - c, yy - c
    th = np.arctan2(dy, dx)
    rr = np.sqrt(dx * dx + dy * dy)
    rng = np.random.default_rng(seed)
    edge = 1 + 0.045 * np.sin(8 * th + 0.4) + 0.02 * np.sin(13 * th + 1.3) + 0.012 * np.sin(21 * th + 2.1)
    edge += 0.012 * np.sin(3 * th + rng.uniform(0, 6))
    rho = rr / (R * edge)
    alpha = np.clip((1 - rho) * R * 0.9 + 0.5, 0, 1)
    h = np.zeros_like(rho)
    Hm = 0.10 * R
    # rounded wax edge -> raised rim -> bevel down into the pressed disc
    t = np.clip((1 - rho) / 0.16, 0, 1)
    h += Hm * np.sin(t * math.pi / 2) ** 0.8
    h += 0.035 * R * np.exp(-((rho - 0.80) / 0.06) ** 2)
    press = 1 / (1 + np.exp((rr / R - 0.70) / 0.018))
    h -= 0.05 * R * press
    m = motif_mask(n, R)
    m = blur(m, 0.012 * R)
    h += 0.024 * R * m * press
    h += smooth_noise(n, n, max(4, int(R * 0.18)), seed + 5) * 0.004 * R
    return h, alpha, m


def shade_wax(h, alpha, m):
    dif, spec, nz = light(h, 1.0, L=(-0.45, -0.62, 0.64), shininess=34.0)
    _, broad, _ = light(h, 1.0, L=(-0.45, -0.62, 0.64), shininess=6.0)
    dark, mid, hi = col('#320509'), col('#7a1424'), col('#b43a4c')
    k = np.clip(0.12 + 0.95 * dif, 0, 1)
    rgb = mix(dark, mid, k)
    rgb = rgb + (hi - rgb) * (0.35 * broad)[..., None]
    rgb = rgb + col('#ffd7dd') * (0.55 * spec)[..., None]
    # pressed motif reads slightly lighter (wax pushed thin)
    rgb = rgb + 0.04 * m[..., None] * col('#ff9aa8')
    return rgb


def tail(n_w, n_h, origin, ang, width, length, seed):
    """Satin tail as (rgb, alpha) on an n_h x n_w canvas.  ang: direction (radians, 0=down)."""
    yy, xx = np.mgrid[0:n_h, 0:n_w].astype(np.float32)
    dx, dy = xx - origin[0], yy - origin[1]
    ux, uy = math.cos(ang), math.sin(ang)          # across
    vx, vy = -math.sin(ang), math.cos(ang)         # along (down)
    v = dx * vx + dy * vy
    u = dx * ux + dy * uy
    un = u / width                                  # -0.5..0.5
    notch = 0.42 * width * (1 - np.abs(un) * 2)
    inside = np.minimum.reduce([(0.5 - np.abs(un)) * width, length - notch - v, v + width])
    alpha = np.clip(inside + 0.5, 0, 1)
    vn = np.clip(v / length, 0, 1)
    # twist: highlight drifts across; a fold darkens the top third
    hpos = -0.22 + 0.42 * vn
    hl = np.exp(-((un - hpos) / 0.16) ** 2)
    prof = 1 - (un * 2) ** 4 * 0.45
    fold = 1 - 0.38 * np.exp(-((vn - 0.18) / 0.10) ** 2)
    sheen = 0.5 + 0.5 * smooth_noise(n_w, n_h, 60, seed)
    dark, mid, hi = col('#3a0610'), col('#7d1727'), col('#c75a6b')
    k = np.clip((0.35 + 0.55 * prof) * fold + 0.06 * sheen, 0, 1)
    rgb = mix(dark, mid, k)
    rgb = rgb + (hi - rgb) * (hl * (0.45 + 0.2 * sheen) * fold)[..., None]
    edge = np.exp(-((0.5 - np.abs(un)) / 0.03) ** 2)
    rgb = rgb * (1 - 0.3 * edge)[..., None]
    return rgb, alpha


def over(dst_rgb, dst_a, src_rgb, src_a):
    a = src_a[..., None]
    out_a = src_a + dst_a * (1 - src_a)
    out = (src_rgb * a + dst_rgb * dst_a[..., None] * (1 - a)) / np.maximum(out_a[..., None], 1e-6)
    return out, out_a


def shadow_of(alpha, dx, dy, s, k):
    from lib import shift
    return np.clip(blur(shift(alpha, dx, dy), s), 0, 1) * k


def render_group():
    gw = int((2 * (math.sin(TA) * TL + TW * 0.6) + 0.1 * W) * SS)
    top = R * 1.3
    gh = int((top + math.cos(TA) * TL + TW * 0.5 + 0.06 * W) * SS)
    cx, cy = gw / 2, top * SS
    rgb = np.zeros((gh, gw, 3), np.float32)
    a = np.zeros((gh, gw), np.float32)
    parts = []
    for i, sgn in enumerate((1, -1)):          # left tail first (points down-left)
        trgb, ta = tail(gw, gh, (cx, cy), sgn * TA, TW * SS, TL * SS, 30 + i)
        parts.append((trgb, ta))
    # seal canvas placed at (cx, cy)
    n = int(D * 1.25 * SS)
    sh_, sa, m = seal_layers(n, R * SS)
    srgb = shade_wax(sh_, sa, m)
    big_rgb = np.zeros((gh, gw, 3), np.float32)
    big_a = np.zeros((gh, gw), np.float32)
    x0, y0 = int(cx - n / 2), int(cy - n / 2)
    big_rgb[y0:y0 + n, x0:x0 + n] = srgb
    big_a[y0:y0 + n, x0:x0 + n] = sa
    # shadows on the card (tails lie flat-ish -> short shadow; seal stands proud -> longer)
    tail_a = np.maximum(parts[0][1], parts[1][1])
    sh = np.maximum(shadow_of(tail_a, 0.004 * W * SS, 0.008 * W * SS, 0.006 * W * SS, 0.38),
                    shadow_of(big_a, 0.01 * W * SS, 0.018 * W * SS, 0.016 * W * SS, 0.55))
    rgb, a = over(rgb, a, np.zeros_like(rgb) + col('#2a1408'), sh)
    for trgb, ta in parts:
        rgb, a = over(rgb, a, trgb, ta)
    # the seal also shades the tails right under it
    rgb, a = over(rgb, a, np.zeros_like(rgb), shadow_of(big_a, 0.006 * W * SS, 0.012 * W * SS, 0.01 * W * SS, 0.35) * tail_a)
    rgb, a = over(rgb, a, big_rgb, big_a)
    img = to_img(rgb, a).resize((gw // SS, gh // SS), Image.LANCZOS)
    img.save(os.path.join(OUT, 'seal-group.webp'), quality=90, method=6)
    # seal alone (with its own shadow) for the bows on later pages
    pad = int(0.14 * D * SS)
    n2 = n + 2 * pad
    r2 = np.zeros((n2, n2, 3), np.float32)
    a2 = np.zeros((n2, n2), np.float32)
    srgb2 = np.zeros((n2, n2, 3), np.float32)
    sa2 = np.zeros((n2, n2), np.float32)
    srgb2[pad:pad + n, pad:pad + n] = srgb
    sa2[pad:pad + n, pad:pad + n] = sa
    r2, a2 = over(r2, a2, np.zeros_like(r2) + col('#2a0a08'), shadow_of(sa2, 0.0, 0.03 * D * SS, 0.05 * D * SS, 0.5))
    r2, a2 = over(r2, a2, srgb2, sa2)
    img2 = to_img(r2, a2).resize((n2 // SS, n2 // SS), Image.LANCZOS)
    img2.save(os.path.join(OUT, 'seal.webp'), quality=90, method=6)
    info = {'group': [gw // SS, gh // SS], 'center': [cx / SS, cy / SS], 'seal': n2 // SS, 'D': D}
    print(json.dumps(info))


if __name__ == '__main__':
    render_group()
