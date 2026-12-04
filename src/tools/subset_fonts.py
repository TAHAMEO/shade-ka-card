"""Subset the web fonts to the characters the invitation uses and write WOFF2 files.

Usage: python3 -I subset_fonts.py <ttf_dir> <out_dir>
"""
import sys, os, io
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)

LATIN = ''.join(chr(c) for c in range(0x20, 0x7F)) + ' ·–—‘’“”•…×é♥'
# only the dua on the invitation page is set in Arabic type (the Bismillah is artwork)
ARABIC = 'اللَّهُمَّ اجْعَلْهُ زَوَاجًا مُبَارَكًا مَيْمُونًا «» '

def run(name, ttf, text, axes=None, out_name=None):
    f = TTFont(os.path.join(src, ttf), lazy=False)
    if axes:
        f = instancer.instantiateVariableFont(f, axes)
        buf = io.BytesIO(); f.save(buf); buf.seek(0)
        f = TTFont(buf, lazy=False)
    opts = subset.Options()
    opts.flavor = 'woff2'
    opts.layout_features = ['*']
    opts.name_IDs = [0, 1, 2, 3, 4, 5, 6]
    opts.hinting = False
    opts.desubroutinize = True
    opts.notdef_outline = True
    s = subset.Subsetter(opts)
    s.populate(text=text)
    s.subset(f)
    p = os.path.join(out, (out_name or name) + '.woff2')
    f.flavor = 'woff2'
    f.save(p)
    print(f'{name:28s} {os.path.getsize(p)/1024:7.1f} KB')

run('josefin', 'JosefinSans[wght].ttf', LATIN, axes={'wght': (300, 600)})
run('cormorant', 'CormorantGaramond[wght].ttf', LATIN, axes={'wght': (400, 700)})
run('cormorant-italic', 'CormorantGaramond-Italic[wght].ttf', LATIN, axes={'wght': (400, 600)})
run('cinzel', 'Cinzel[wght].ttf', LATIN, axes={'wght': (400, 700)})
run('pinyon', 'PinyonScript-Regular.ttf', LATIN)
run('amiri', 'Amiri-Regular.ttf', ARABIC + ' ()')
