"""Shared helpers for the procedural artwork (height maps -> lit, realistic surfaces).

Everything here is original, generated art: no photos or third-party images.
"""
import math
import numpy as np
from PIL import Image
from scipy import ndimage as ndi


def smooth_noise(w, h, cell, seed, octaves=1):
    """Smooth value noise in [-1, 1] (bicubic-upscaled random grid)."""
    rng = np.random.default_rng(seed)
    out = np.zeros((h, w), np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        c = max(2, int(cell / (2 ** o)))
        gw, gh = w // c + 3, h // c + 3
        g = rng.uniform(-1, 1, (gh, gw)).astype(np.float32)
        im = Image.fromarray(g, 'F').resize((gw * c, gh * c), Image.BICUBIC)
        a = np.asarray(im, np.float32)[c:c + h, c:c + w]
        out += a * amp
        tot += amp
        amp *= 0.5
    return out / tot


def normals(h, strength=1.0):
    gy, gx = np.gradient(h.astype(np.float32))
    nx, ny, nz = -gx * strength, -gy * strength, np.ones_like(h, np.float32)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + 1.0)
    return nx * inv, ny * inv, nz * inv


def unit(v):
    v = np.asarray(v, np.float32)
    return v / np.linalg.norm(v)


def light(h, strength=1.0, L=(-0.45, -0.6, 0.66), shininess=24.0, V=(0, 0, 1)):
    """Return (diffuse, specular) terms for a height map."""
    nx, ny, nz = normals(h, strength)
    L = unit(L)
    V = unit(V)
    H = unit(L + V)
    dif = np.clip(nx * L[0] + ny * L[1] + nz * L[2], 0, 1)
    ndh = np.clip(nx * H[0] + ny * H[1] + nz * H[2], 0, 1)
    spec = ndh ** shininess
    return dif, spec, nz


def blur(a, s):
    return ndi.gaussian_filter(a.astype(np.float32), s)


def shift(a, dx, dy):
    return ndi.shift(a, (dy, dx), order=1, mode='nearest')


def to_img(rgb, alpha=None):
    rgb = np.clip(rgb * 255 + 0.5, 0, 255).astype(np.uint8)
    if alpha is None:
        return Image.fromarray(rgb, 'RGB')
    a = np.clip(alpha * 255 + 0.5, 0, 255).astype(np.uint8)
    return Image.fromarray(np.dstack([rgb, a]), 'RGBA')


def col(hexstr):
    hexstr = hexstr.lstrip('#')
    return np.array([int(hexstr[i:i + 2], 16) / 255.0 for i in (0, 2, 4)], np.float32)


def mix(a, b, t):
    t = np.asarray(t, np.float32)
    if t.ndim == 2:
        t = t[..., None]
    return a * (1 - t) + b * t


def grain(w, h, seed, amount=0.02):
    rng = np.random.default_rng(seed)
    g = rng.normal(0, 1, (h, w)).astype(np.float32)
    g = blur(g, 0.6)
    return g * amount


def fibers(w, h, seed, amount=0.03):
    """Paper fibre texture: stretched noise in a few directions."""
    out = np.zeros((h, w), np.float32)
    rng = np.random.default_rng(seed)
    for k in range(3):
        n = rng.normal(0, 1, (h // 2 + 1, w // 2 + 1)).astype(np.float32)
        im = Image.fromarray(n, 'F').resize((w, h), Image.BILINEAR)
        a = np.asarray(im, np.float32)
        ang = rng.uniform(0, 180)
        a = ndi.rotate(ndi.gaussian_filter(ndi.rotate(a, ang, reshape=False, mode='reflect'), (0.6, 6)), -ang, reshape=False, mode='reflect')
        out += a
    out /= np.abs(out).max() + 1e-6
    return out * amount


# ----------------------------------------------------------------------------
# beaded filigree ("pearl piping") generator
# ----------------------------------------------------------------------------
class Filigree:
    """Collects beads (x, y, r) laid along spiralling scroll curves."""

    def __init__(self, seed=1):
        self.beads = []
        self.rng = np.random.default_rng(seed)

    def curve(self, p0, ang, length, turn, steps=240, tighten=2.4):
        """Turtle curve whose curvature grows along its length -> ends in a curl.
        turn: total turning (radians, signed)."""
        ts = np.linspace(0, 1, steps)
        w = 0.35 + tighten * ts ** 2.2
        w = w / w.sum() * turn
        a = ang + np.cumsum(w)
        ds = length / steps
        xs = p0[0] + np.cumsum(np.cos(a) * ds)
        ys = p0[1] + np.cumsum(np.sin(a) * ds)
        return np.stack([xs, ys], 1), a

    def bead_line(self, pts, r0, r1, gap=1.72, start=0.0):
        seg = np.sqrt(((pts[1:] - pts[:-1]) ** 2).sum(1))
        s = np.concatenate([[0], np.cumsum(seg)])
        L = s[-1]
        pos = start
        while pos < L:
            t = pos / L
            r = r0 + (r1 - r0) * t
            i = np.searchsorted(s, pos)
            i = min(max(i, 1), len(s) - 1)
            f = (pos - s[i - 1]) / max(seg[i - 1], 1e-6)
            p = pts[i - 1] + (pts[i] - pts[i - 1]) * f
            self.beads.append((float(p[0]), float(p[1]), float(r)))
            pos += r * gap
        return L

    def dot(self, x, y, r):
        self.beads.append((x, y, r))

    def trefoil(self, x, y, r, ang):
        for k in range(3):
            a = ang + k * 2 * math.pi / 3
            self.dot(x + math.cos(a) * r * 1.25, y + math.sin(a) * r * 1.25, r)

    def leaf(self, x, y, ang, L, wdt, r):
        """Paisley/teardrop loop of small pearls, tip at (x, y)."""
        t = np.linspace(0, 2 * math.pi, 90)
        lx = L * (1 - np.cos(t)) / 2
        ly = wdt * np.sin(t) * (1 - np.cos(t)) / 2
        ca, sa = math.cos(ang), math.sin(ang)
        pts = np.stack([x + lx * ca - ly * sa, y + lx * sa + ly * ca], 1)
        self.bead_line(pts, r, r, gap=1.8)

    def scroll(self, p0, ang, length, turn, r0, depth=0, sprouts=3, side=1, end_dot=True, double=0.0, leaves=0):
        pts, a = self.curve(p0, ang, length, turn)
        self.bead_line(pts, r0, r0 * 0.5)
        if double > 0:
            n = int(len(pts) * double)
            off = np.stack([-np.sin(a[:n]), np.cos(a[:n])], 1) * r0 * 1.75 * np.sign(turn or 1)
            self.bead_line(pts[:n] + off, r0 * 0.8, r0 * 0.5, start=r0 * 0.6)
        if leaves:
            for k in range(leaves):
                t = 0.15 + 0.6 * (k + 0.5) / leaves
                i = int(t * (len(pts) - 1))
                sgn = 1 if k % 2 else -1
                self.leaf(pts[i][0], pts[i][1], a[i] + sgn * 0.9, length * 0.13, length * 0.05, r0 * 0.55)
        if end_dot:
            e = pts[-1]
            self.dot(e[0], e[1], r0 * 0.95)
        if depth <= 0:
            return pts
        rng = self.rng
        for k in range(sprouts):
            t = 0.18 + 0.62 * (k + rng.uniform(0.1, 0.9)) / sprouts
            i = int(t * (len(pts) - 1))
            sgn = side * (1 if k % 2 == 0 else -1)
            b_ang = a[i] + sgn * rng.uniform(0.55, 1.0)
            b_len = length * rng.uniform(0.22, 0.34) * (1 - t * 0.5)
            b_turn = -sgn * rng.uniform(3.6, 5.2) * np.sign(turn if turn else 1)
            self.scroll(pts[i], b_ang, b_len, b_turn, r0 * 0.74, depth - 1, sprouts=max(2, sprouts - 1), side=-side,
                        leaves=1 if depth > 1 else 0)
            if rng.uniform() < 0.55:
                q = pts[i]
                off = a[i] - sgn * 1.2
                self.dot(q[0] + math.cos(off) * r0 * 4, q[1] + math.sin(off) * r0 * 4, r0 * 0.7)
        return pts

    def height(self, w, h, ss=1.0, profile=0.92):
        """Rasterise beads into a height map (hemispheres, max-combined)."""
        H = np.zeros((h, w), np.float32)
        M = np.zeros((h, w), np.float32)
        for (x, y, r) in self.beads:
            x, y, r = x * ss, y * ss, r * ss
            x0, x1 = int(max(0, x - r - 2)), int(min(w, x + r + 3))
            y0, y1 = int(max(0, y - r - 2)), int(min(h, y + r + 3))
            if x1 <= x0 or y1 <= y0:
                continue
            yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
            d2 = (xx + 0.5 - x) ** 2 + (yy + 0.5 - y) ** 2
            inside = np.clip(r - np.sqrt(d2) + 0.5, 0, 1)
            hh = np.sqrt(np.clip(r * r - d2, 0, None)) * profile
            H[y0:y1, x0:x1] = np.maximum(H[y0:y1, x0:x1], hh)
            M[y0:y1, x0:x1] = np.maximum(M[y0:y1, x0:x1], inside)
        return H, M


def bezier(p0, p1, p2, p3, n=120):
    t = np.linspace(0, 1, n)[:, None]
    p0, p1, p2, p3 = (np.asarray(p, np.float64) for p in (p0, p1, p2, p3))
    return ((1 - t) ** 3) * p0 + 3 * ((1 - t) ** 2) * t * p1 + 3 * (1 - t) * t * t * p2 + (t ** 3) * p3


def spiral(c, r0, th0, turns, cw=True, shrink=0.16, n=260):
    """Logarithmic spiral starting at radius r0, angle th0, tightening to r0*shrink."""
    th = np.linspace(0, turns * 2 * math.pi, n)
    k = -math.log(shrink) / (turns * 2 * math.pi)
    r = r0 * np.exp(-k * th)
    sgn = 1 if cw else -1
    a = th0 + sgn * th
    pts = np.stack([c[0] + r * np.cos(a), c[1] + r * np.sin(a)], 1)
    # tangent at the start (direction of travel)
    d = np.array([-k * math.cos(th0) - sgn * math.sin(th0), -k * math.sin(th0) + sgn * math.cos(th0)])
    return pts, d / np.linalg.norm(d)


def cscroll(attach, adir, center, r0, th0, turns, cw=True, reach=(0.45, 0.45), shrink=0.16):
    """Smooth lead-in from `attach` (heading `adir`, radians) into a spiral curl."""
    sp, d = spiral(center, r0, th0, turns, cw, shrink)
    s0 = sp[0]
    L = math.hypot(s0[0] - attach[0], s0[1] - attach[1])
    p1 = (attach[0] + math.cos(adir) * L * reach[0], attach[1] + math.sin(adir) * L * reach[0])
    p2 = (s0[0] - d[0] * L * reach[1], s0[1] - d[1] * L * reach[1])
    lead = bezier(attach, p1, p2, s0, max(30, int(L * 600)))
    return np.concatenate([lead[:-1], sp], 0), len(lead)
