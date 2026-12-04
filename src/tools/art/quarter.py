"""Hand-designed filigree for the top-left quarter of the left door (door units)."""
import math
import numpy as np
from lib import Filigree, cscroll, spiral


def offset(pts, d):
    v = np.gradient(pts, axis=0)
    n = np.stack([-v[:, 1], v[:, 0]], 1)
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    return pts + n * d


def quarter(seed=5):
    F = Filigree(seed)
    r = 0.0112
    # spine
    ys = np.linspace(0.075, 1.315, 240)
    F.bead_line(np.stack([np.full_like(ys, 0.104), ys], 1), r * 0.95, r * 0.95)

    def S(attach, adir, center, r0, th0, turns, cw, rr, dbl=0.0, reach=(0.45, 0.45), dots=0.0):
        pts, nl = cscroll(attach, adir, center, r0, th0, turns, cw, reach)
        sgn = 1 if cw else -1
        # continuous piped stroke (closely overlapping beads -> smooth tube), tapering
        F.bead_line(pts, rr * 0.82, rr * 0.36, gap=0.32)
        e = pts[-1]
        F.dot(e[0], e[1], rr * 1.0)
        # pearl trim along the outside of the curve
        m = int(len(pts) * 0.8)
        F.bead_line(offset(pts[2:m], sgn * rr * 2.05), rr * 0.62, rr * 0.38, gap=1.85)
        if dbl:
            n = int(nl * dbl) + 1
            F.bead_line(offset(pts[:n], -sgn * rr * 2.0), rr * 0.6, rr * 0.45, gap=1.85, start=rr)
        if dots:
            F.bead_line(offset(pts[nl // 2:int(len(pts) * 0.7)], sgn * rr * 4.6), rr * 0.4, rr * 0.34, gap=3.2)
        return pts

    def B(main, t, side, length, rr, turns=5.0, spread=0.85, trim=True):
        """A curl sprouting from a point along `main`, curling back on itself."""
        i = int(t * (len(main) - 1))
        d = main[min(i + 2, len(main) - 1)] - main[max(i - 2, 0)]
        ang = math.atan2(d[1], d[0]) + side * spread
        pts, a = F.curve(main[i], ang, length, -side * turns * -1, steps=200, tighten=3.0)
        F.bead_line(pts, rr * 0.8, rr * 0.34, gap=0.32)
        e = pts[-1]
        F.dot(e[0], e[1], rr * 0.95)
        if trim:
            m = int(len(pts) * 0.75)
            F.bead_line(offset(pts[3:m], side * rr * 1.95), rr * 0.55, rr * 0.36, gap=1.9)
        return pts

    # T: top corner curl
    T = S((0.104, 0.105), -0.1, (0.37, 0.18), 0.08, -math.pi / 2, 1.55, True, r * 1.25, dbl=0.6, dots=1)
    B(T, 0.18, 1, 0.16, r * 0.9)
    B(T, 0.40, -1, 0.15, r * 0.85)
    # U: upper scroll
    U = S((0.104, 0.42), -0.85, (0.38, 0.41), 0.09, math.pi, 1.6, True, r * 1.3, dbl=0.55, dots=1)
    B(U, 0.22, 1, 0.19, r * 0.95)
    B(U, 0.42, -1, 0.16, r * 0.85)
    # M: big middle S-scroll
    M = S((0.104, 0.88), -0.95, (0.53, 0.67), 0.11, math.pi * 1.1, 1.7, True, r * 1.4, dbl=0.7, dots=1)
    B(M, 0.16, 1, 0.21, r * 1.05)
    B(M, 0.33, -1, 0.19, r * 0.95)
    B(M, 0.47, 1, 0.15, r * 0.85)
    # G: the grand sweep toward the seal
    G = S((0.104, 1.25), -0.55, (0.71, 1.07), 0.125, math.pi * 1.05, 1.65, False, r * 1.5, dbl=0.75, dots=1)
    B(G, 0.15, -1, 0.23, r * 1.1)
    B(G, 0.31, 1, 0.2, r * 1.0)
    B(G, 0.45, -1, 0.16, r * 0.9)
    # curls sprouting from the spine between the main scrolls
    for (y, c, th, cw) in [(0.27, (0.20, 0.235), math.pi * 0.5, False), (0.63, (0.21, 0.585), math.pi * 0.5, False),
                           (1.05, (0.22, 1.00), math.pi * 0.5, False)]:
        S((0.104, y), -0.2, c, 0.042, th, 1.35, cw, r * 0.9)
    # pearl sprays fanning out beyond the big curls
    for (cx, cy, a0, rad, n) in [(0.37, 0.18, -0.9, 0.125, 6), (0.38, 0.41, 0.2, 0.13, 6),
                                 (0.53, 0.67, -0.5, 0.165, 7), (0.71, 1.07, -1.2, 0.18, 7)]:
        for k in range(n):
            aa = a0 + (k - (n - 1) / 2) * 0.24
            F.dot(cx + math.cos(aa) * rad, cy + math.sin(aa) * rad, r * (0.75 - 0.05 * abs(k - (n - 1) / 2)))
    # small curl hugging the band
    S((0.104, 1.30), -0.05, (0.31, 1.255), 0.042, math.pi * 0.5, 1.3, False, r * 1.0)
    # leaves along the spine and in the gaps
    for (x, y, a, L) in [(0.106, 0.27, 0.5, 0.07), (0.106, 0.62, 0.55, 0.075), (0.106, 1.05, 0.5, 0.08)]:
        F.leaf(x, y, a, L, L * 0.4, r * 0.48)
    # pearl trefoils
    for (x, y) in [(0.58, 0.10), (0.68, 0.40), (0.80, 0.70), (0.88, 1.00)]:
        F.trefoil(x, y, r * 0.62, 0.3)
    # tidy: inside the panel, no heavy overlaps
    keep, grid = [], {}
    for b in F.beads:
        if not (0.062 < b[0] < 0.94 and 0.052 < b[1] < 1.42):
            continue
        gx, gy = int(b[0] / 0.02), int(b[1] / 0.02)
        ok = True
        for ix in (gx - 1, gx, gx + 1):
            for iy in (gy - 1, gy, gy + 1):
                for q in grid.get((ix, iy), ()):
                    if q[2] > b[2] * 1.6 and (q[0] - b[0]) ** 2 + (q[1] - b[1]) ** 2 < (0.75 * (q[2] + b[2])) ** 2:
                        ok = False
        if ok:
            keep.append(b)
            grid.setdefault((gx, gy), []).append(b)
    F.beads = keep
    return F
