"""The sealed envelope: embossed rose flaps (dark and gold-lit), the velvet top
flap, and the blush wax seal with the couple's monogram.

python3 -I envelope.py <out_dir>

Writes envside.webp / envsidegold.webp / envsideline.webp (left flap, mirrored
for the right), envbot.webp / envbotgold.webp / envbotline.webp (bottom flap),
envtop.webp (top flap) and
seal.webp (the wax seal with its shadow).  All artwork is procedural.
"""
import io, os, sys, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lib import light, blur, to_img, col, mix, smooth_noise, unit  # noqa: E402
from relief import Relief  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else '.'
os.makedirs(OUT, exist_ok=True)
FONTS = os.path.join(HERE, '..', '..', 'assets', 'fonts')


def font(name, size):
    f = TTFont(os.path.join(FONTS, name))
    f.flavor = None
    buf = io.BytesIO()
    f.save(buf)
    buf.seek(0)
    return ImageFont.truetype(buf, size)


# ------------------------------------------------------------------ surfaces
def leather(w, h, seed, base):
    """Velvety dark paper: soft mottling + fine grain around a base colour."""
    n = 0.035 * smooth_noise(w, h, 90, seed, 3) + 0.02 * smooth_noise(w, h, 9, seed + 1, 2)
    g = np.random.default_rng(seed + 2).normal(0, 1, (h, w)).astype(np.float32)
    n += 0.012 * blur(g, 0.7)
    return base[None, None, :] * (1 + n[..., None])


def shade_dark(R, base, seed):
    H = blur(R.H, 1.4)
    Ld = (-0.55, -0.78, 0.42)
    dif, spec, nz = light(H, 1.0, L=Ld, shininess=26.0)
    flat = unit(Ld)[2]
    rel = dif - flat
    # crevices: a little ambient occlusion
    ao = np.clip(blur(H, 7) - H, 0, None)
    ao = ao / (ao.max() + 1e-6)
    w, h = R.w, R.h
    rgb = leather(w, h, seed, base)
    rgb = rgb * (1 + 0.8 * rel - 0.3 * ao)[..., None]
    rgb += col('#e8b49a') * (0.09 * spec)[..., None]
    return np.clip(rgb, 0, 1), H, dif


def shade_gold(R, base, seed):
    """The same relief caught by warm golden light (the reveal sweep)."""
    H = blur(R.H, 1.4)
    Lg = (-0.25, -0.85, 0.48)
    dif, spec, nz = light(H, 1.25, L=Lg, shininess=16.0)
    _, broad, _ = light(H, 1.25, L=Lg, shininess=4.0)
    flat = unit(Lg)[2]
    rel = np.clip(dif - flat * 0.82, -1, 1)
    m = np.clip(blur(R.M, 1.2), 0, 1)
    # higher parts of the relief catch more light
    hn = H / (np.percentile(H[R.M > 0.5], 98) + 1e-6) if (R.M > 0.5).any() else H
    hn = np.clip(hn, 0, 1)
    shadow, mid, lit, hot = col('#260a05'), col('#8a3c14'), col('#d9813a'), col('#ffd49a')
    k = np.clip(0.30 + 1.6 * rel + 0.25 * hn, 0, 1)
    gold = mix(shadow, mid, np.clip(k * 1.4, 0, 1))
    gold = mix(gold, lit, np.clip((k - 0.45) * 1.8, 0, 1))
    gold += hot * (0.85 * spec + 0.18 * broad * hn)[..., None]
    w, h = R.w, R.h
    bg = leather(w, h, seed, base * 1.18)
    bg = bg * (1 + 0.6 * rel)[..., None]
    rgb = mix(bg, gold, m * 0.97)
    return np.clip(rgb, 0, 1)


def glow_lines(R, scale, name):
    """The relief's outlines as glowing gold line art, shown when the light pours
    out of the opening envelope.  One flat warm-gold colour; the line and its
    halo live in the alpha channel, which keeps the file small."""
    L = np.clip(blur(R.L, 0.55) * 1.35, 0, 1)
    g1 = np.clip(blur(R.L, 2.6) * 2.4, 0, 1)
    g2 = np.clip(blur(R.L, 6.0) * 3.0, 0, 1)
    a = np.clip(L + 0.5 * g1 * (1 - L) + 0.2 * g2, 0, 1)
    h, w = a.shape
    arr = np.zeros((h, w, 4), np.uint8)
    arr[..., :3] = (np.array([255, 214, 150]))[None, None, :]
    arr[..., 3] = (a * 255).astype(np.uint8)
    im = Image.fromarray(arr, 'RGBA')
    im = im.resize((round(w * scale), round(h * scale)), Image.LANCZOS)
    p = os.path.join(OUT, name)
    im.save(p, quality=50, alpha_quality=60, method=6)
    print(name, im.size, '%.1f KB' % (os.path.getsize(p) / 1024))


def save(img, name, q=82):
    p = os.path.join(OUT, name)
    img.save(p, quality=q, method=6)
    print(name, img.size, '%.1f KB' % (os.path.getsize(p) / 1024))


# ------------------------------------------------------------------ the left flap
def side_relief():
    W, H = 600, 2400
    R = Relief(W, H, seed=11)
    rng = R.rng
    roses = [(98, 440, 104), (236, 805, 150), (300, 1236, 176), (150, 1650, 136), (70, 1995, 96)]
    # leaves first (they tuck under the blooms)
    for (cx, cy, r) in roses:
        for k in range(4):
            a = rng.uniform(0, 6.283)
            L = r * rng.uniform(0.95, 1.25)
            x0, y0 = cx + math.cos(a) * r * 0.55, cy + math.sin(a) * r * 0.55
            R.leaf_shape(x0, y0, a, L, L * 0.30, amp=L * 0.22, serr=0.06)
    # small sprigs filling the gaps
    for (x, y, a, L) in [(40, 610, -0.4, 190), (330, 560, -1.05, 170), (60, 1020, 0.35, 220), (430, 1010, -0.7, 150),
                         (60, 1440, -0.25, 200), (300, 1480, 0.7, 160), (40, 1830, 0.5, 170), (200, 2140, 0.9, 150),
                         (60, 2240, -0.3, 130), (40, 250, 0.9, 160)]:
        R.sprig(x, y, a, L, L * 0.34, n=5, bend=rng.uniform(-0.4, 0.4), serr=0.05)
    for (x, y, r, a) in [(345, 520, 40, -0.7), (440, 990, 46, -0.35), (345, 1500, 42, 0.5), (40, 1190, 46, -1.2),
                         (210, 1860, 38, 0.8), (190, 300, 34, -1.0)]:
        R.bud(x, y, r, a)
    for (cx, cy, r) in roses:
        R.rose(cx, cy, r, sq=rng.uniform(0.8, 0.92))
    return R


def bottom_relief():
    W, H = 1080, 1200
    R = Relief(W, H, seed=23)
    rng = R.rng
    # two laurel-like sprays rising from the lower corners of the bottom flap, plus a few strays
    # the flap's slanted edges run from the lower corners to the centre at about -66 degrees
    edge = math.atan2(-1200, 540)
    for side in (-1, 1):
        def A(a):          # mirror an angle for the right-hand spray
            return a if side < 0 else math.pi - a
        x = 540 + side * 270
        R.sprig(x, 1192, A(edge - 0.10), 560, 88, n=9, bend=-side * 0.18, wdt=0.28, serr=0.05)
        R.sprig(x - side * 40, 1195, A(edge - 0.55), 330, 70, n=6, bend=-side * 0.25, wdt=0.28, serr=0.05)
        R.sprig(x + side * 60, 1196, A(edge + 0.35), 240, 58, n=5, bend=side * 0.15, wdt=0.3)
    return R


def top_flap():
    W, H = 720, 680
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    t = yy / H
    base = mix(col('#5a2328'), col('#3e1518'), np.clip(t ** 0.9, 0, 1))
    # a broad soft sheen across the velvet
    sheen = np.exp(-((xx / W - 0.38 - 0.25 * t) / 0.28) ** 2) * (1 - t) * 0.10
    n = 0.03 * smooth_noise(W, H, 70, 5, 3) + 0.012 * smooth_noise(W, H, 6, 6, 1)
    rgb = base * (1 + sheen + n)[..., None]
    return to_img(np.clip(rgb, 0, 1))


# ------------------------------------------------------------------ wax seal with the monogram
def monogram_mask(n, R):
    im = Image.new('L', (n, n), 0)
    d = ImageDraw.Draw(im)
    s1 = int(R * 1.02)
    big = font('pinyon.woff2', s1)
    amp = font('pinyon.woff2', int(s1 * 0.56))
    c = n / 2

    def put(ch, f, x, y):
        bb = d.textbbox((0, 0), ch, font=f)
        d.text((x - (bb[0] + bb[2]) / 2, y - (bb[1] + bb[3]) / 2), ch, font=f, fill=255)
    put('K', big, c - R * 0.30, c - R * 0.04)
    put('A', big, c + R * 0.31, c - R * 0.02)
    put('&', amp, c + R * 0.01, c + R * 0.10)
    # fine inner ring and a dotted border, like a stamped seal
    lw = max(2, int(R * 0.022))
    rr = R * 0.66
    d.ellipse([c - rr, c - rr, c + rr, c + rr], outline=255, width=lw)
    for k in range(56):
        a = k / 56 * 2 * math.pi
        x, y = c + math.cos(a) * R * 0.585, c + math.sin(a) * R * 0.585
        r = R * 0.011
        d.ellipse([x - r, y - r, x + r, y + r], fill=255)
    return np.asarray(im, np.float32) / 255.0


def seal_layers(n, R, seed=7):
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    c = n / 2
    dx, dy = xx - c, yy - c
    th = np.arctan2(dy, dx)
    rr = np.sqrt(dx * dx + dy * dy)
    rng = np.random.default_rng(seed)
    edge = 1 + 0.05 * np.sin(9 * th + 0.3) + 0.022 * np.sin(14 * th + 1.1) + 0.012 * np.sin(23 * th + 2.0)
    edge += 0.015 * np.sin(2 * th + rng.uniform(0, 6))
    rho = rr / (R * edge)
    alpha = np.clip((1 - rho) * R * 0.9 + 0.5, 0, 1)
    h = np.zeros_like(rho)
    t = np.clip((1 - rho) / 0.2, 0, 1)
    h += 0.11 * R * np.sin(t * math.pi / 2) ** 0.75
    h += 0.03 * R * np.exp(-((rho - 0.82) / 0.07) ** 2)
    press = 1 / (1 + np.exp((rr / R - 0.72) / 0.02))
    h -= 0.055 * R * press
    m = monogram_mask(n, R)
    m = blur(m, 0.008 * R)
    h += 0.036 * R * m * press
    h += smooth_noise(n, n, max(4, int(R * 0.2)), seed + 3) * 0.004 * R
    return h, alpha, m


def shade_wax(h, m):
    Ls = (-0.45, -0.62, 0.64)
    dif, spec, _ = light(h, 1.0, L=Ls, shininess=40.0)
    _, broad, _ = light(h, 1.0, L=Ls, shininess=5.0)
    dark, midc, hi = col('#a56c55'), col('#e9bfa8'), col('#fbe4d6')
    k = np.clip(0.2 + 0.9 * dif, 0, 1)
    rgb = mix(dark, midc, k)
    rgb = rgb + (hi - rgb) * (0.45 * broad)[..., None]
    rgb = rgb + col('#ffffff') * (0.6 * spec)[..., None]
    # the stamped monogram reads a touch deeper (gilded-taupe)
    rgb = mix(rgb, rgb * col('#b98466'), 0.75 * np.clip(m, 0, 1))
    return np.clip(rgb, 0, 1)


def over(dst_rgb, dst_a, src_rgb, src_a):
    a = src_a[..., None]
    out_a = src_a + dst_a * (1 - src_a)
    out = (src_rgb * a + dst_rgb * dst_a[..., None] * (1 - a)) / np.maximum(out_a[..., None], 1e-6)
    return out, out_a


def seal(D=360, SS=2):
    R = D / 2 * SS
    n = int(D * 1.18 * SS)
    h, a, m = seal_layers(n, R)
    rgb = shade_wax(h, m)
    pad = int(0.16 * D * SS)
    N = n + 2 * pad
    out = np.zeros((N, N, 3), np.float32)
    oa = np.zeros((N, N), np.float32)
    sa = np.zeros((N, N), np.float32)
    srgb = np.zeros((N, N, 3), np.float32)
    sa[pad:pad + n, pad:pad + n] = a
    srgb[pad:pad + n, pad:pad + n] = rgb
    from lib import shift
    sh = np.clip(blur(shift(sa, 0.01 * D * SS, 0.045 * D * SS), 0.05 * D * SS), 0, 1) * 0.75
    out, oa = over(out, oa, np.zeros_like(out) + col('#0c0303'), sh)
    out, oa = over(out, oa, srgb, sa)
    img = to_img(out, oa).resize((N // SS, N // SS), Image.LANCZOS)
    save(img, 'seal.webp', q=88)
    print('seal: diameter %.0f px inside a %d px square' % (D, N // SS))


def main():
    side_base = col('#2d1315')
    R = side_relief()
    rgb, H, dif = shade_dark(R, side_base, 3)
    save(to_img(rgb), 'envside.webp', q=80)
    save(to_img(shade_gold(R, side_base, 3)), 'envsidegold.webp', q=80)
    glow_lines(R, 2 / 3, 'envsideline.webp')
    B = bottom_relief()
    bot_base = col('#2a1214')
    rgb, _, _ = shade_dark(B, bot_base, 9)
    save(to_img(rgb), 'envbot.webp', q=80)
    save(to_img(shade_gold(B, bot_base, 9)), 'envbotgold.webp', q=80)
    glow_lines(B, 2 / 3, 'envbotline.webp')
    save(top_flap(), 'envtop.webp', q=84)
    seal()


if __name__ == '__main__':
    main()
