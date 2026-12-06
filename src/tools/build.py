"""Inline fonts, artwork, CSS and JS into one self-contained index.html.

Usage (from the repo root):  python3 -I src/tools/build.py
Optional: OG_IMAGE_URL=<absolute url of og.jpg> for the link-preview picture.

Artwork comes from src/assets/b/*.webp (rendered by the scripts in src/tools/art/);
each file becomes the CSS variable --img-<name without dashes>.  The Bismillah
calligraphy (src/assets/bismillah-mask.png) becomes --bism.
"""
import base64, glob, os, sys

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
    ('Pinyon Script', 'pinyon.woff2', 'normal', '400'),
    ('Cormorant Garamond', 'cormorant.woff2', 'normal', '400 700'),
    ('Cormorant Garamond', 'cormorant-italic.woff2', 'italic', '400 600'),
]


def font_css():
    out = []
    for fam, fn, style, weight in FONTS:
        out.append("@font-face{font-family:'%s';src:url(data:font/woff2;base64,%s) format('woff2');"
                   "font-style:%s;font-weight:%s;font-display:swap}" % (fam, b64(os.path.join(A, 'fonts', fn)), style, weight))
    return '\n'.join(out)


# the sealed envelope: shown first, so it is sent first
COVER = ['envside', 'envbot', 'envtop', 'seal', 'envsidegold', 'envbotgold', 'envsideline', 'envbotline']


def assets_scripts():
    """Two scripts: the envelope's artwork first (so it can show while the rest
    is read), then the invitation's artwork."""
    files = sorted(glob.glob(os.path.join(A, 'b', '*.webp')))
    keyed = {os.path.splitext(os.path.basename(p))[0].replace('-', ''): p for p in files}
    first = ['%s:"data:image/webp;base64,%s"' % (k, b64(keyed[k])) for k in COVER if k in keyed]
    rest_keys = sorted(k for k in keyed if k not in COVER)
    rest = ['%s:"data:image/webp;base64,%s"' % (k, b64(keyed[k])) for k in rest_keys]
    rest.append('bism:"data:image/png;base64,%s"' % b64(os.path.join(A, 'bismillah-mask.png')))
    tag = '<script>window.__setAssets&&window.__setAssets({%s});</script>'
    return tag % ','.join(first) + '\n' + tag % ','.join(rest), [k for k in COVER if k in keyed] + rest_keys + ['bism']


def main():
    html = read(os.path.join(SRC, 'template.html'))
    css = read(os.path.join(SRC, 'style.css'))
    js = read(os.path.join(SRC, 'app.js'))
    style = '<style>\n' + font_css() + '\n' + css + '\n</style>'
    assets, keys = assets_scripts()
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
    print('wrote', out, '%.0f KB' % (os.path.getsize(out) / 1024), '| art:', ', '.join(keys))


if __name__ == '__main__':
    sys.exit(main())
