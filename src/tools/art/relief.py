"""Embossed botanical relief (roses, buds, leaves, stems) as height maps.

Shapes are rasterised one by one in painter's order: each new petal or leaf
overwrites what lies beneath it with its own pillowy profile, so the front
petals sit on top of the back ones with a crisp step that the lighting picks
up as an edge.  Everything is original procedural artwork.
"""
import math
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi


class Relief:
    def __init__(self, w, h, seed=1):
        self.w, self.h = w, h
        self.H = np.zeros((h, w), np.float32)
        self.M = np.zeros((h, w), np.float32)          # coverage (where any motif is)
        self.L = np.zeros((h, w), np.float32)          # visible outlines (a line drawing of the relief)
        self.rng = np.random.default_rng(seed)

    # -------------------------------------------------------------- core stamp
    def stamp(self, poly, base, amp, soft, groove=None, tilt=None):
        """Overwrite the height inside polygon `poly` with a pillow profile.
        base: height at the edge; amp: rise toward the inside; soft: px scale of the rise.
        groove: optional polyline (list of points) pressed into the shape (veins).
        tilt: optional (cx, cy, k) adds k * distance-from-(cx, cy) (cupped petals)."""
        xs = [p[0] for p in poly]
        ys = [p[1] for p in poly]
        x0, x1 = int(max(0, min(xs) - 3)), int(min(self.w, max(xs) + 4))
        y0, y1 = int(max(0, min(ys) - 3)), int(min(self.h, max(ys) + 4))
        if x1 <= x0 or y1 <= y0:
            return
        ss = 2
        im = Image.new('L', ((x1 - x0) * ss, (y1 - y0) * ss), 0)
        ImageDraw.Draw(im).polygon([((x - x0) * ss, (y - y0) * ss) for x, y in poly], fill=255)
        im = im.resize((x1 - x0, y1 - y0), Image.BOX)
        cov = np.asarray(im, np.float32) / 255.0
        inside = cov > 0.5
        if not inside.any():
            return
        d = ndi.distance_transform_edt(inside).astype(np.float32)
        prof = base + amp * (1 - np.exp(-d / max(soft, 0.5)))
        if tilt is not None:
            yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
            prof += tilt[2] * np.sqrt((xx - tilt[0]) ** 2 + (yy - tilt[1]) ** 2)
        if groove is not None:
            g = Image.new('L', ((x1 - x0) * ss, (y1 - y0) * ss), 0)
            ImageDraw.Draw(g).line([((x - x0) * ss, (y - y0) * ss) for x, y in groove], fill=255,
                                   width=max(2, int(groove_w(amp) * ss)), joint='curve')
            g = g.resize((x1 - x0, y1 - y0), Image.BOX)
            gm = ndi.gaussian_filter(np.asarray(g, np.float32) / 255.0, 0.8)
            prof -= gm * amp * 0.55
        else:
            gm = None
        sub = self.H[y0:y1, x0:x1]
        a = np.clip(cov, 0, 1)
        self.H[y0:y1, x0:x1] = sub * (1 - a) + prof * a
        self.M[y0:y1, x0:x1] = np.maximum(self.M[y0:y1, x0:x1], a)
        # line drawing: this shape hides the outlines beneath it and adds its own
        ring = np.clip(1.6 - d, 0, 1) * inside
        if gm is not None:
            ring = np.maximum(ring, np.clip((gm - 0.55) * 1.6, 0, 0.42))
        subL = self.L[y0:y1, x0:x1]
        self.L[y0:y1, x0:x1] = np.maximum(subL * (1 - a), ring)

    # -------------------------------------------------------------- motifs
    def petal_poly(self, cx, cy, ang, rb, rt, hw, wob=0.03, sq=1.0, rot=0.0, n=26):
        """Fan-shaped petal from radius rb to a scalloped outer edge at rt.
        sq squashes the rose vertically (3/4 view), rot rotates the squash axis."""
        pts = []
        def P(r, a):
            x, y = math.cos(a) * r, math.sin(a) * r
            # squash along an axis rotated by rot
            cr, sr = math.cos(rot), math.sin(rot)
            u, v = x * cr + y * sr, -x * sr + y * cr
            v *= sq
            return (cx + u * cr - v * sr, cy + u * sr + v * cr)
        pts.append(P(rb, ang))
        pts.append(P(rt * 0.6, ang - hw * 1.02))
        ph = self.rng.uniform(0, 6.3)
        for i in range(n + 1):
            t = i / n
            a = ang - hw + 2 * hw * t
            r = rt * (0.84 + 0.16 * math.sin(t * math.pi)) * (1 + wob * math.sin(t * 9.0 + ph))
            # a soft notch in the middle of the petal edge
            r *= 1 - 0.05 * math.exp(-((t - 0.5) / 0.07) ** 2)
            pts.append(P(r, a))
        pts.append(P(rt * 0.6, ang + hw * 1.02))
        return pts

    def rose(self, cx, cy, R, rot=None, sq=0.86, tilt_axis=None, height=1.0):
        rng = self.rng
        rot = rng.uniform(0, 6.283) if rot is None else rot
        tax = rng.uniform(0, 3.14) if tilt_axis is None else tilt_axis
        k = height
        rings = [(6, 1.00, 1.22, 0.00, 0.30), (5, 0.80, 1.18, 0.10, 0.30),
                 (5, 0.62, 1.12, 0.21, 0.28), (4, 0.45, 1.10, 0.32, 0.26), (3, 0.31, 1.15, 0.42, 0.24)]
        for ri, (n, rr, wf, base, amp) in enumerate(rings):
            off = rng.uniform(0, 1)
            for i in range(n):
                a = rot + (i + off + rng.uniform(-0.15, 0.15)) * 2 * math.pi / n
                rt = rr * R * rng.uniform(0.93, 1.06)
                hw = wf * math.pi / n
                poly = self.petal_poly(cx, cy, a, R * 0.05, rt, hw, sq=sq, rot=tax)
                # petals cup upward toward their rim
                self.stamp(poly, base * R * 0.5 * k, amp * R * 0.5 * k, R * 0.09,
                           tilt=(cx, cy, 0.10 * k))
        # the tight centre: crescents spiralling in
        cR = R * 0.24
        for s in range(7):
            t = s / 7
            ang = rot + s * 2.1
            rr = cR * (1 - t * 0.72)
            pts = []
            for j in range(22):
                u = j / 21
                aa = ang - 1.9 + 3.6 * u
                r_ = rr * (0.92 + 0.08 * math.sin(u * math.pi))
                pts.append((cx + math.cos(aa) * r_ + math.cos(ang) * rr * 0.2,
                            cy + (math.sin(aa) * r_ + math.sin(ang) * rr * 0.2) * sq))
            pts.append((cx - math.cos(ang) * rr * 0.15, cy - math.sin(ang) * rr * 0.15 * sq))
            self.stamp(pts, (0.50 + 0.05 * t) * R * 0.5 * k, 0.16 * R * 0.5 * k, R * 0.05)

    def bud(self, cx, cy, R, ang):
        """Closed bud (side view) pointing along ang, with two sepals."""
        ca, sa = math.cos(ang), math.sin(ang)
        def T(u, v):
            return (cx + u * ca - v * sa, cy + u * sa + v * ca)
        body = []
        for j in range(30):
            t = j / 29 * math.pi
            u = -0.9 * R + (1 - math.cos(t)) / 2 * 1.9 * R
            v = math.sin(t) ** 0.8 * R * 0.62 * (1 - 0.35 * (u / R + 0.9) / 1.9)
            body.append(T(u, v))
        for j in range(30):
            t = j / 29 * math.pi
            u = 1.0 * R - (1 - math.cos(t)) / 2 * 1.9 * R
            v = -math.sin(t) ** 0.8 * R * 0.62 * (1 - 0.35 * (u / R + 0.9) / 1.9)
            body.append(T(u, v))
        self.stamp(body, 0.05 * R, 0.42 * R, R * 0.25)
        # wrapped petal line
        self.stamp([T(-0.2 * R, -0.55 * R), T(0.9 * R, -0.05 * R), T(0.75 * R, 0.1 * R), T(-0.3 * R, -0.35 * R)],
                   0.25 * R, 0.18 * R, R * 0.12)
        for s in (-1, 1):
            self.leaf_shape(T(-0.7 * R, 0)[0], T(-0.7 * R, 0)[1], ang + math.pi + s * 0.5, R * 0.9, R * 0.22,
                            base=0.1 * R, amp=0.22 * R, vein=False)

    def leaf_shape(self, x, y, ang, L, wdt, base=0.0, amp=None, vein=True, serr=0.0):
        amp = amp if amp is not None else wdt * 0.9
        ca, sa = math.cos(ang), math.sin(ang)
        pts = []
        n = 40
        for side in (1, -1):
            rng_t = range(n + 1) if side == 1 else range(n, -1, -1)
            for i in rng_t:
                t = i / n
                wv = math.sin(math.pi * t ** 0.85) * wdt * (1 - 0.15 * t)
                if serr:
                    wv *= 1 + serr * (0.5 + 0.5 * math.sin(t * 38))
                u, v = t * L, side * wv
                pts.append((x + u * ca - v * sa, y + u * sa + v * ca))
        groove = None
        if vein:
            groove = [(x + t * L * ca, y + t * L * sa) for t in np.linspace(0.05, 0.92, 12)]
        self.stamp(pts, base, amp, max(1.0, wdt * 0.35), groove=groove)

    def stem(self, pts, width, base=0.0, amp=None):
        """Raised stem along a polyline."""
        amp = amp if amp is not None else width * 0.6
        # build a thick polygon from the polyline
        P = np.asarray(pts, np.float64)
        d = np.gradient(P, axis=0)
        nrm = np.stack([-d[:, 1], d[:, 0]], 1)
        nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-9
        wv = np.linspace(1.0, 0.55, len(P))[:, None] * width / 2
        left = P + nrm * wv
        right = P - nrm * wv
        poly = [tuple(p) for p in left] + [tuple(p) for p in right[::-1]]
        self.stamp(poly, base, amp, max(1.0, width * 0.3))

    def sprig(self, x, y, ang, L, leaf_L, n=7, bend=0.25, seed_off=0, tip=True, wdt=0.3, serr=0.0):
        """A stem with alternating leaves, ending in a leaf."""
        rng = self.rng
        pts = []
        for i in range(30):
            t = i / 29
            a = ang + bend * t
            if i == 0:
                px, py = x, y
            else:
                px, py = pts[-1][0] + math.cos(a) * L / 29, pts[-1][1] + math.sin(a) * L / 29
            pts.append((px, py))
        self.stem(pts, max(2.0, leaf_L * 0.09))
        for k in range(n):
            t = 0.18 + 0.8 * k / max(1, n - 1) * 0.92
            i = min(29, int(t * 29))
            a = ang + bend * t
            s = 1 if k % 2 == 0 else -1
            ll = leaf_L * (1.05 - 0.35 * t) * rng.uniform(0.85, 1.1)
            self.leaf_shape(pts[i][0], pts[i][1], a + s * rng.uniform(0.6, 0.9), ll, ll * wdt, base=0.0,
                            amp=ll * wdt * 0.8, serr=serr)
        if tip:
            e = pts[-1]
            a = ang + bend
            self.leaf_shape(e[0], e[1], a, leaf_L * 0.9, leaf_L * 0.9 * wdt, base=0.0, amp=leaf_L * wdt * 0.7, serr=serr)
        return pts


def groove_w(amp):
    return max(1.5, amp * 0.18)
