"""Link-preview picture (og.jpg, 1200 x 630): the sealed card resting on satin, no text.

python3 -I og.py <repo_root>
"""
import os, sys
import numpy as np
from PIL import Image, ImageFilter

root = sys.argv[1]
B = os.path.join(root, 'src', 'assets', 'b')
W, H = 1200, 630
sat = Image.open(os.path.join(B, 'satin.webp')).convert('RGB')
sat = sat.resize((W, int(sat.height * W / sat.width)), Image.LANCZOS)
y0 = int(sat.height * .38)
bg = sat.crop((0, y0, W, y0 + H)).convert('RGBA')
# soft vignette
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
v = 1 - .28 * (((xx - W / 2) / (W * .62)) ** 2 + ((yy - H / 2) / (H * .8)) ** 2)
arr = np.asarray(bg).astype(np.float32)
arr[..., :3] *= np.clip(v, 0, 1)[..., None]
bg = Image.fromarray(arr.clip(0, 255).astype(np.uint8), 'RGBA')

ch = 548
cw = round(ch / 1.4)
k = cw / 1080
cx, cy = (W - cw) // 2, (H - ch) // 2 - 2
# shadow under the card
sh = Image.new('L', (W, H), 0)
sh.paste(255, (cx + 10, cy + 22, cx + cw + 6, cy + ch + 16))
sh = sh.filter(ImageFilter.GaussianBlur(22)).point(lambda p: int(p * .5))
shadow = Image.new('RGBA', (W, H), (58, 34, 18, 0)); shadow.putalpha(sh)
bg.alpha_composite(shadow)
doors = Image.open(os.path.join(B, 'doors.webp')).convert('RGBA').resize((cw, ch), Image.LANCZOS)
bg.alpha_composite(doors, (cx, cy))
sg = Image.open(os.path.join(B, 'seal-group.webp')).convert('RGBA')
sg = sg.resize((round(sg.width * k), round(sg.height * k)), Image.LANCZOS)
bg.alpha_composite(sg, (round(cx + 270.25 * k), round(cy + 566.46 * k)))
bg.convert('RGB').save(os.path.join(root, 'og.jpg'), quality=86, optimize=True, progressive=True)
print('og.jpg', os.path.getsize(os.path.join(root, 'og.jpg')) // 1024, 'KB')
