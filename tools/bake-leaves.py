#!/usr/bin/env python3
"""Fallen-leaf piles for the shrine sweep (src/plugins/shrinechores.js): hand-pixelled leaves (keyaki and camphor:
an ovate blade with a serrated edge, a midrib, a stalk; drawn pixel by pixel in eight turns, four sizes of each), in
the autumn colours of the precinct (russet, ochre, tan, the odd one still green, dark wet ones at the bottom), strewn
into cut-out cards: three ground piles (a dense middle thinning to single leaves at the edge) and one heaped card that
stands up for the mound in the middle and the basket's heap. One RGBA sheet, 1024 x 512, nearest filtered in the game
at ~430 px a metre (a leaf is 18-28 px), alpha cut, no soft edges.
    python3 tools/bake-leaves.py      -> public/img/tex/leaf_piles.png"""
import os, random, math
from PIL import Image
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = os.path.join(ROOT, 'public', 'img', 'tex', 'leaf_piles.png')
random.seed(1116)

# ramps: [outline, dark, mid, light] per colour
RAMPS = [
    [(62, 30, 16), (120, 54, 26), (164, 82, 36), (196, 116, 52)],     # russet keyaki
    [(70, 44, 14), (146, 98, 30), (194, 142, 48), (226, 184, 82)],    # ochre
    [(64, 46, 28), (118, 90, 58), (152, 122, 82), (184, 156, 110)],   # dry tan
    [(84, 30, 18), (150, 48, 28), (190, 72, 36), (222, 108, 58)],     # red
    [(38, 48, 20), (74, 92, 36), (106, 124, 52), (140, 156, 76)],     # still green (camphor)
    [(36, 26, 18), (66, 48, 30), (88, 66, 42), (110, 86, 56)],        # wet, from the bottom of the pile
]


def leaf(L, W, ang, ramp):
    """One leaf as a dict {(x, y): rgb}: length L px, width W px, turned by ang."""
    px = {}
    ca, sa = math.cos(ang), math.sin(ang)
    R = int(L / 2) + 3
    for y in range(-R, R + 1):
        for x in range(-R, R + 1):
            u = (x * ca + y * sa) / (L / 2)          # along the leaf, -1 stalk end .. 1 tip
            v = (-x * sa + y * ca) / (W / 2)         # across
            if u < -1.15 or u > 1: continue
            half = math.sin(math.pi * min(1, max(0, (u + 1) / 2))) ** 0.75 * (1 - 0.18 * max(0, u))  # ovate, a drawn-out tip
            saw = 0.12 * (1 if int((u + 1) * L * 0.45) % 2 else 0)                                     # the serrated edge
            if u < -0.98:                                                                               # the stalk
                if abs(v * W / 2) < 0.6: px[(x, y)] = ramp[1]
                continue
            if abs(v) > half - saw * (abs(v) > half * 0.6): continue
            edge = abs(v) > half - 0.32
            light = v < 0                                                                               # one half catches the light
            c = ramp[0] if edge else ramp[3] if light and u > -0.6 else ramp[2] if light else ramp[1]
            if abs(v) * W / 2 < 0.55 and u > -0.95: c = ramp[1] if light else ramp[0]                  # the midrib
            px[(x, y)] = c
    return px


def stamp(im, px, cx, cy, shade=1.0):
    W, H = im.size
    for (x, y), c in px.items():
        X, Y = cx + x, cy + y
        if 0 <= X < W and 0 <= Y < H:
            im.putpixel((X, Y), tuple(int(v * shade) for v in c) + (255,))


def pile(w, h, n, dense=0.55, heap=False):
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    for i in range(n):
        if heap:   # a mound seen from the side: leaves packed into a dome, the lower ones darker
            x = random.uniform(0.08, 0.92); top = 1 - 0.85 * math.sin(math.pi * x) ** 0.8
            y = random.uniform(top, 1.0)
        else:      # a drift seen from above: dense in the middle, thinning out
            r = random.random() ** dense; a = random.uniform(0, 2 * math.pi)
            x = 0.5 + math.cos(a) * r * 0.46; y = 0.5 + math.sin(a) * r * 0.46
        depth = i / n
        ramp = RAMPS[5] if depth < 0.18 else random.choice(RAMPS[:5] if random.random() < 0.97 else RAMPS[4:5])
        L = random.choice([18, 20, 22, 24, 26, 28]); W = int(L * random.uniform(0.42, 0.55))
        stamp(im, leaf(L, W, random.uniform(0, 2 * math.pi), ramp), int(x * w), int(y * h), 0.8 + 0.2 * depth)
    return im


sheet = Image.new('RGBA', (1024, 512), (0, 0, 0, 0))
sheet.paste(pile(512, 512, 1100, 1.1), (0, 0))
sheet.paste(pile(256, 256, 340, 1.2), (512, 0))
sheet.paste(pile(256, 256, 260, 0.9), (768, 0))
sheet.paste(pile(512, 256, 900, heap=True), (512, 256))
sheet.save(OUT)
print('ok', OUT)
