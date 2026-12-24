#!/usr/bin/env python3
"""Rebuild the web fonts in assets/fonts from full OFL font files.

  uv run --with fonttools --with brotli python scripts/subset-fonts.py \
      NotoSansSC-900.otf [BricolageGrotesque-Bold.ttf InstrumentSans-Regular.ttf InstrumentSans-Bold.ttf]

The Chinese display fonts hold only the characters used in the h1/h2 and other display
text of one page: tb-display-zh for the homepage, tb-display-zh-guide for the guide. Run
`build-home.mjs --no-font` and then this after changing one of those lines; `build-home.mjs`
stops with the missing characters if you forget. The character lists are the .txt files
beside the fonts; a font whose list did not change is left alone. The three Latin fonts
are rebuilt only when their files are given.
"""
import re, sys, pathlib
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets/fonts'
LATIN = ''.join(map(chr, [*range(0x20, 0x7F), *range(0xA0, 0x100), 0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2026, 0x2192, 0x2197]))

def display_text(page):
    html = (ROOT / page).read_text()
    parts = re.findall(r'<h[12][^>]*>(.*?)</h[12]>|<p class="dl-group">(.*?)</p>|<div class="same"><h3>(.*?)</h3>|<figcaption><b>(.*?)</b>', html, re.S)
    return re.sub(r'<[^>]+>|\s', '', ''.join(map(''.join, parts)))

def make(src, chars, name):
    font = TTFont(src)
    opt = subset.Options(flavor='woff2', layout_features=['*'], name_IDs=['*'], hinting=False)
    s = subset.Subsetter(opt); s.populate(text=chars); s.subset(font)
    font.flavor = 'woff2'; font.save(OUT / name)
    print(name, (OUT / name).stat().st_size // 1024, 'KB')

zh, latin = sys.argv[1], sys.argv[2:5]
for page, name in (('zh/index.html', 'tb-display-zh'), ('zh/guide.html', 'tb-display-zh-guide')):
    chars = ''.join(sorted({c for c in display_text(page) if ord(c) > 0x2FF}))
    listed = OUT / f'{name}.txt'
    if listed.exists() and listed.read_text() == chars + '\n' and (OUT / f'{name}.woff2').exists():
        print(name, 'unchanged')
        continue
    listed.write_text(chars + '\n')
    make(zh, chars, f'{name}.woff2')
for src, name in zip(latin, ('bricolage-bold.woff2', 'instrument-regular.woff2', 'instrument-bold.woff2')):
    make(src, LATIN, name)
