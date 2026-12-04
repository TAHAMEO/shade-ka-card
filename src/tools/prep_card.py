"""Prepare card artwork for the animated invitation.

- Erases the printed text/icons from the original card (diffusion inpainting)
  so the HTML can re-draw and animate them live.
- Extracts the Bismillah calligraphy as a high-resolution alpha mask.

Usage: python3 -I prep_card.py <original.jpg> <out_dir>
"""
import sys
import numpy as np
from PIL import Image, ImageFilter

src, out = sys.argv[1], sys.argv[2]
img = Image.open(src).convert('RGB')
A = np.asarray(img).astype(np.float64)
H, W, _ = A.shape
BG = np.array([250.2, 247.6, 236.4])

# (x0, y0, x1, y1, rule)  rule: 'any' = anything differing from ivory, 'ink' = dark neutral text only
BOXES = [
    (412, 172, 672, 308, 'any'),   # Bismillah calligraphy
    (322, 316, 788, 344, 'any'),   # IN THE NAME OF ALLAH ...
    (432, 360, 668, 389, 'any'),   # MR. & MRS. JAVED BUTTAR
    (392, 399, 708, 436, 'any'),   # REQUEST THE HONOUR ...
    (332, 468, 790, 552, 'any'),   # KAINAT JAVED
    (482, 558, 598, 602, 'any'),   # WITH
    (372, 612, 708, 688, 'any'),   # AREEB ALI
    (428, 714, 652, 748, 'any'),   # divider ornament
    (272, 756, 808, 814, 'any'),   # paragraph
    (300, 820, 800, 900, 'any'),   # icons + separators (upper part)
    (436, 820, 800, 942, 'any'),   # venue / time text + separators
    (252, 880, 436, 932, 'ink'),   # date text (leaves nearby -> ink only)
    (456, 982, 724, 1038, 'any'),  # RSVP block
]

diff = np.abs(A - BG).max(axis=2)
lum = A.mean(axis=2)
sat = A.max(axis=2) - A.min(axis=2)
mask = np.zeros((H, W), bool)
for x0, y0, x1, y1, rule in BOXES:
    d = diff[y0:y1, x0:x1]
    if rule == 'any':
        m = d > 9
    else:
        m = (lum[y0:y1, x0:x1] < 215) & (sat[y0:y1, x0:x1] < 45)
    mask[y0:y1, x0:x1] |= m

def dilate(m, r):
    out = m.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            if dx * dx + dy * dy <= r * r + 1:
                out |= np.roll(np.roll(m, dy, 0), dx, 1)
    return out

ink_area = np.zeros_like(mask)
for x0, y0, x1, y1, rule in BOXES:
    if rule == 'ink':
        ink_area[y0:y1, x0:x1] = True
mask = (dilate(mask & ~ink_area, 4)) | dilate(mask & ink_area, 2)
# never touch pixels outside the boxes
box_area = np.zeros_like(mask)
for x0, y0, x1, y1, _ in BOXES:
    box_area[y0 - 3:y1 + 3, x0 - 3:x1 + 3] = True
mask &= box_area
print('masked pixels:', int(mask.sum()))

# --- Bismillah alpha (before inpainting) ---
bx0, by0, bx1, by1 = 412, 172, 672, 308
reg = A[by0:by1, bx0:bx1]
dark = reg.reshape(-1, 3)[diff[by0:by1, bx0:bx1].reshape(-1) > 120]
ink = np.median(dark, axis=0)
print('bismillah ink colour', ink.round(1))
v = BG - ink
alpha = ((BG - reg) @ v) / (v @ v)
alpha = np.clip(alpha, 0, 1)
alpha[alpha < 0.06] = 0
aimg = Image.fromarray((alpha * 255).astype(np.uint8), 'L')
S = 3
big = aimg.resize((aimg.width * S, aimg.height * S), Image.BICUBIC).filter(ImageFilter.GaussianBlur(0.6))
b = np.asarray(big).astype(np.float64) / 255
# sharpen edges with a smoothstep contrast curve (vector-like edges)
t = np.clip((b - 0.30) / 0.42, 0, 1)
b = t * t * (3 - 2 * t)
la = np.zeros((big.height, big.width, 2), np.uint8)
la[..., 0] = 0
la[..., 1] = (b * 255).round().astype(np.uint8)
# trim to content
ys, xs = np.where(la[..., 1] > 0)
y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
la = la[max(0, y0 - 6):y1 + 6, max(0, x0 - 6):x1 + 6]
Image.fromarray(la, 'LA').save(f'{out}/bismillah-mask.png', optimize=True)
print('bismillah crop in card px: x', bx0 + (x0 - 6) / S, '->', bx0 + (x1 + 6) / S, ' y', by0 + (y0 - 6) / S, '->', by0 + (y1 + 6) / S)

# --- diffusion inpainting ---
R = A.copy()
ys, xs = np.where(mask)
Y0, Y1, X0, X1 = ys.min() - 2, ys.max() + 3, xs.min() - 2, xs.max() + 3
sub = R[Y0:Y1, X0:X1].copy()
msub = mask[Y0:Y1, X0:X1]
sub[msub] = BG
for it in range(900):
    avg = (np.roll(sub, 1, 0) + np.roll(sub, -1, 0) + np.roll(sub, 1, 1) + np.roll(sub, -1, 1)) / 4
    sub[msub] = avg[msub]
R[Y0:Y1, X0:X1] = sub
# inside the date (ink-only) area, never let leaf colour bleed into the fill
bleed = mask & ink_area & (np.abs(R - BG).max(axis=2) > 5)
R[bleed] = BG
rng = np.random.default_rng(7)
noise = rng.normal(0, 1.0, R.shape)
R[mask] += noise[mask]
R = np.clip(R, 0, 255).round().astype(np.uint8)
blank = Image.fromarray(R, 'RGB')
blank.save(f'{out}/card-blank.png')
blank.save(f'{out}/card-blank.jpg', quality=90, optimize=True, progressive=True, subsampling=0)
blank.save(f'{out}/card-blank.webp', quality=88, method=6)
Image.fromarray((mask * 255).astype(np.uint8)).save(f'{out}/_mask.png')
print('done')
