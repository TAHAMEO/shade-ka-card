"""Inline fonts, artwork, CSS and JS into one self-contained index.html.

Usage (from the repo root):  python3 -I src/tools/build.py
Optional: OG_IMAGE_URL=<absolute url of og.jpg> for the link-preview picture.
"""
import base64, json, os, random, sys

import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(ROOT, 'src')
A = os.path.join(SRC, 'assets')


def b64(path):
    with open(path, 'rb') as f:
        return base64.b64encode(f.read()).decode('ascii')


def read(path):
    with open(path, encoding='utf-8') as f:
        return f.read()


FONTS = [
    ('Josefin Sans', 'josefin.woff2', 'normal', '300 600'),
    ('Cormorant Garamond', 'cormorant.woff2', 'normal', '400 700'),
    ('Cormorant Garamond', 'cormorant-italic.woff2', 'italic', '400 600'),
    ('Great Vibes', 'greatvibes.woff2', 'normal', '400'),
    ('Amiri', 'amiri.woff2', 'normal', '400'),
]


def font_css():
    out = []
    for fam, fn, style, weight in FONTS:
        out.append("@font-face{font-family:'%s';src:url(data:font/woff2;base64,%s) format('woff2');"
                   "font-style:%s;font-weight:%s;font-display:swap}" % (fam, b64(os.path.join(A, 'fonts', fn)), style, weight))
    return '\n'.join(out)


def glint_points(n=72, seed=4):
    """Pick sparkle spots on the gold filigree of the card art (card pixel coords)."""
    im = np.asarray(Image.open(os.path.join(A, 'card-art.webp')).convert('RGB')).astype(np.float64)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    mx, mn = im.max(2), im.min(2)
    sat = (mx - mn) / (mx + 1e-6)
    gold = (r > 175) & (g > 140) & (b < 150) & (r - b > 70) & (sat > .3) & (r >= g)
    pts = []
    cell = 26
    H, W = gold.shape
    for y0 in range(0, H, cell):
        for x0 in range(0, W, cell):
            m = gold[y0:y0 + cell, x0:x0 + cell]
            if m.sum() > cell * cell * .12:
                ys, xs = np.nonzero(m)
                lum = im[y0:y0 + cell, x0:x0 + cell].sum(2)[ys, xs]
                k = int(lum.argmax())
                pts.append((int(x0 + xs[k]), int(y0 + ys[k])))
    random.Random(seed).shuffle(pts)
    # keep them spread out
    keep = []
    for p in pts:
        if all((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 > 48 ** 2 for q in keep):
            keep.append(p)
        if len(keep) >= n:
            break
    return keep


def main():
    html = read(os.path.join(SRC, 'template.html'))
    css = read(os.path.join(SRC, 'style.css'))
    js = read(os.path.join(SRC, 'app.js'))
    glints = glint_points()
    js = js.replace('__GLINTS__', json.dumps(glints, separators=(',', ':')))
    style = '<style>\n' + font_css() + '\n' + css + '\n</style>'
    assets = ('<script>window.__setAssets&&window.__setAssets({art:"data:image/webp;base64,%s",'
              'bism:"data:image/png;base64,%s"});</script>' % (b64(os.path.join(A, 'card-art.webp')),
                                                               b64(os.path.join(A, 'bismillah-mask.png'))))
    html = html.replace('<!--STYLE-->', style)
    html = html.replace('<!--SCRIPT-->', '<script>\n' + js + '\n</script>')
    html = html.replace('<!--ASSETS-->', assets)
    # Link-preview picture (WhatsApp etc.). Scrapers prefer an absolute URL, so once the page
    # is hosted, rebuild with e.g.  OG_IMAGE_URL=https://example.com/og.jpg  python3 -I src/tools/build.py
    og = os.environ.get('OG_IMAGE_URL', '').strip() or 'og.jpg'
    html = html.replace('<!--OG_IMAGE-->', '<meta property="og:image" content="%s">\n<meta property="og:image:width" content="1200">\n'
                                           '<meta property="og:image:height" content="630">' % og)
    out = os.path.join(ROOT, 'index.html')
    with open(out, 'w', encoding='utf-8') as f:
        f.write(html)
    print('wrote', out, '%.0f KB' % (os.path.getsize(out) / 1024), '| glints:', len(glints))


if __name__ == '__main__':
    sys.exit(main())
