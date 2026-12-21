#!/usr/bin/env python3
"""Rebuild the web fonts in assets/fonts from full OFL font files.

  uv run --with fonttools --with brotli python scripts/subset-fonts.py \
      NotoSansSC-900.otf BricolageGrotesque-Bold.ttf InstrumentSans-Regular.ttf InstrumentSans-Bold.ttf

The Chinese display font holds only the characters used in the Chinese page's h1/h2 and
other display text. Run this after changing one of those lines; `build-home.mjs` stops
with the missing characters if you forget. The character list is assets/fonts/tb-display-zh.txt.
"""
import re, sys, pathlib
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets/fonts'
LATIN = ''.join(map(chr, [*range(0x20, 0x7F), *range(0xA0, 0x100), 0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2026, 0x2192, 0x2197]))

def display_text():
    html = (ROOT / 'zh/index.html').read_text()
    parts = re.findall(r'<h[12][^>]*>(.*?)</h[12]>|<p class="dl-group">(.*?)</p>|<div class="same"><h3>(.*?)</h3>|<figcaption><b>(.*?)</b>', html, re.S)
    return re.sub(r'<[^>]+>|\s', '', ''.join(map(''.join, parts)))

def make(src, chars, name):
    font = TTFont(src)
    opt = subset.Options(flavor='woff2', layout_features=['*'], name_IDs=['*'], hinting=False)
    s = subset.Subsetter(opt); s.populate(text=chars); s.subset(font)
    font.flavor = 'woff2'; font.save(OUT / name)
    print(name, (OUT / name).stat().st_size // 1024, 'KB')

zh, bricolage, regular, bold = sys.argv[1:5]
chars = ''.join(sorted({c for c in display_text() if ord(c) > 0x2FF}))
(OUT / 'tb-display-zh.txt').write_text(chars + '\n')
make(zh, chars, 'tb-display-zh.woff2')
make(bricolage, LATIN, 'bricolage-bold.woff2')
make(regular, LATIN, 'instrument-regular.woff2')
make(bold, LATIN, 'instrument-bold.woff2')
