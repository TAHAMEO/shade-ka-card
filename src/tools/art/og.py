"""Link-preview picture (og.jpg, 1200 x 630): the sealed envelope, no text.

python3 -I og.py <repo_root>

Composed from the envelope artwork in src/assets/b (run envelope.py first).
"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageOps

root = sys.argv[1]
B = os.path.join(root, 'src', 'assets', 'b')
W, H = 1200, 630
C = (W // 2, int(H * .48))
SS = 2   # supersample the polygon edges


def load(name):
    return Image.open(os.path.join(B, name)).convert('RGB')


def cover(im, bw, bh, ax=.5, ay=.5):
    s = max(bw / im.width, bh / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x = int((im.width - bw) * ax)
    y = int((im.height - bh) * ay)
    return im.crop((x, y, x + bw, y + bh))


def tri(pts):
    m = Image.new('L', (W * SS, H * SS), 0)
    ImageDraw.Draw(m).polygon([(x * SS, y * SS) for x, y in pts], fill=255)
    return m.resize((W, H), Image.LANCZOS)


out = Image.new('RGB', (W, H), '#120506')
side = load('envside.webp')
# the stretch of the flap with the largest roses, centred on the opening
crop = side.crop((0, 1236 - 340, 600, 1236 - 340 + 700)).resize((W // 2, H), Image.LANCZOS)
left = Image.new('RGB', (W, H)); left.paste(crop, (0, 0)); left.paste(ImageOps.mirror(crop), (W // 2, 0))
out.paste(left, (0, 0))
bot = Image.new('RGB', (W, H)); bot.paste(cover(load('envbot.webp'), W, H - C[1], .5, 1), (0, C[1]))
out.paste(bot, (0, 0), tri([(0, H), C, (W, H)]))
top = Image.new('RGB', (W, H)); top.paste(cover(load('envtop.webp'), W, C[1]), (0, 0))
out.paste(top, (0, 0), tri([(0, 0), (W, 0), C]))

# gold hairlines from the corners to the seal
lines = Image.new('RGBA', (W * SS, H * SS), (0, 0, 0, 0))
d = ImageDraw.Draw(lines)
for p in [(0, 0), (W, 0), (0, H), (W, H)]:
    d.line([(p[0] * SS, p[1] * SS), (C[0] * SS, C[1] * SS)], fill=(8, 0, 0, 120), width=5 * SS)
    d.line([(p[0] * SS, p[1] * SS), (C[0] * SS, C[1] * SS)], fill=(205, 165, 124, 235), width=int(1.6 * SS))
out = out.convert('RGBA')
out.alpha_composite(lines.resize((W, H), Image.LANCZOS))

# a soft glow behind the seal, then the seal
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
r = np.sqrt((xx - C[0]) ** 2 + (yy - C[1]) ** 2)
glow = np.clip(1 - r / 260, 0, 1) ** 2 * .35
arr = np.asarray(out).astype(np.float32)
arr[..., :3] += np.array([255, 214, 180])[None, None, :] * glow[..., None] * .55
vign = 1 - .32 * (((xx - W / 2) / (W * .62)) ** 2 + ((yy - H / 2) / (H * .85)) ** 2)
arr[..., :3] *= np.clip(vign, 0, 1)[..., None]
out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGBA')
seal = Image.open(os.path.join(B, 'seal.webp')).convert('RGBA')
D = 200   # visible wax diameter
seal = seal.resize((round(seal.width * D / 360), round(seal.height * D / 360)), Image.LANCZOS)
out.alpha_composite(seal, (C[0] - seal.width // 2, C[1] - seal.height // 2))

p = os.path.join(root, 'og.jpg')
out.convert('RGB').save(p, quality=86, optimize=True, progressive=True)
print('og.jpg', out.size, '%.0f KB' % (os.path.getsize(p) / 1024))
