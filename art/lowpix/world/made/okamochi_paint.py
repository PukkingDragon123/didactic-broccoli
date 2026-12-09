"""Hand-painted source textures for Ramen Yamada's okamochi (okamochi.py): worn aluminium sheet with brushed streaks,
soft dents, dull handling marks and grime in the folds; a darker, greasier inside; the sliding front with old broth
drips along its bottom edge. Brushwork, no per-pixel noise; lowpix turns them into the game's pixel art.
Run: python3 art/lowpix/world/made/okamochi_paint.py"""
import os, random, math
from PIL import Image, ImageDraw, ImageFilter
H = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(H, 'okamochi_tex')
os.makedirs(OUT, exist_ok=True)
random.seed(4146)


def mix(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def brushed(S, base, lo, hi, strokes=420):
    """Aluminium sheet: long horizontal brush streaks in a few greys (the grain of rolled sheet)."""
    im = Image.new('RGB', (S, S), base); d = ImageDraw.Draw(im)
    for _ in range(strokes):
        y = random.uniform(0, S); x0 = random.uniform(-S * 0.2, S); L = random.uniform(S * 0.2, S * 0.9)
        c = mix(lo, hi, random.random()); w = random.choice([1, 1, 1, 2])
        d.line([(x0, y), (x0 + L, y + random.uniform(-1.5, 1.5))], fill=c, width=w)
    return im.filter(ImageFilter.GaussianBlur(0.6))


def dents(im, n, dark, light):
    """Soft dents: a shadowed crescent with a highlight on the far side."""
    W, Hh = im.size; lay = Image.new('RGBA', (W, Hh), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    for _ in range(n):
        x, y, r = random.uniform(0, W), random.uniform(0, Hh), random.uniform(6, 22)
        d.ellipse([x - r, y - r * 0.7, x + r * 0.2, y + r * 0.7], fill=dark + (70,))
        d.ellipse([x - r * 0.1, y - r * 0.6, x + r, y + r * 0.6], fill=light + (60,))
    lay = lay.filter(ImageFilter.GaussianBlur(3))
    im.paste(lay, (0, 0), lay)
    return im


def grime(im, amt=30, edge=12, spots=10, col=(70, 66, 58)):
    """Dull handling marks and dirt that collects in the folds near the edges."""
    W, Hh = im.size; lay = Image.new('L', (W, Hh), 0); d = ImageDraw.Draw(lay)
    for _ in range(spots):
        x, y, r = random.randrange(W), random.randrange(Hh), random.randint(10, 34)
        d.ellipse([x - r, y - r * 0.5, x + r, y + r * 0.5], fill=random.randint(amt // 3, amt))
    for k in range(edge): d.rectangle([k, k, W - 1 - k, Hh - 1 - k], outline=int(amt * 1.6 * (1 - k / edge)))
    lay = lay.filter(ImageFilter.GaussianBlur(3))
    return Image.composite(Image.new('RGB', (W, Hh), col), im, lay.point(lambda v: min(110, v)))


def scratches(im, n, col):
    d = ImageDraw.Draw(im); W, Hh = im.size
    for _ in range(n):
        x, y = random.uniform(0, W), random.uniform(0, Hh); a = random.uniform(-0.5, 0.5); L = random.uniform(8, 40)
        d.line([(x, y), (x + math.cos(a) * L, y + math.sin(a) * L)], fill=col, width=1)
    return im


S = 512
# the outside: bright worn aluminium
alu = brushed(S, (178, 182, 186), (150, 154, 158), (212, 214, 214))
alu = dents(alu, 26, (118, 122, 126), (226, 228, 226))
alu = scratches(alu, 60, (206, 208, 208))
alu = grime(alu, 26, 14, 12)
# rivet heads in a row (they land on the sides where the handle straps and the shelf are fixed)
d = ImageDraw.Draw(alu)
for x in range(40, S, 72):
    for y in (S * 0.18, S * 0.52):
        d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=(150, 152, 154)); d.ellipse([x - 4, y - 5, x + 3, y + 2], fill=(214, 216, 214)); d.point((x + 2, y + 3), fill=(96, 98, 100))
alu.save(os.path.join(OUT, 'alu.png'))

# the inside: duller, a little greasy, a ring where bowls have stood
ins = brushed(256, (132, 134, 134), (112, 114, 112), (156, 158, 156), 220)
ins = dents(ins, 8, (92, 92, 88), (170, 170, 166))
d = ImageDraw.Draw(ins)
for _ in range(5):
    x, y, r = random.uniform(30, 226), random.uniform(30, 226), random.uniform(18, 30)
    d.ellipse([x - r, y - r, x + r, y + r], outline=(116, 104, 86), width=2)
ins = grime(ins, 40, 10, 8, (84, 74, 60))
ins.save(os.path.join(OUT, 'alu_in.png'))

# the sliding front: aluminium, a pressed rib, old broth drips along the bottom
lid = brushed(S, (184, 188, 190), (156, 160, 162), (216, 218, 218))
lid = dents(lid, 18, (122, 126, 128), (228, 230, 228))
lid = scratches(lid, 70, (210, 212, 212))
d = ImageDraw.Draw(lid, 'RGBA')
for _ in range(14):
    x = random.uniform(10, S - 10); y0 = S * random.uniform(0.82, 0.9); L = random.uniform(10, 46)
    d.line([(x, y0), (x + random.uniform(-2, 2), y0 + L)], fill=(150, 112, 62, 110), width=random.choice([2, 3, 4]))
    d.ellipse([x - 3, y0 + L - 2, x + 3, y0 + L + 3], fill=(140, 100, 52, 120))
lid = grime(lid, 30, 16, 10)
lid.save(os.path.join(OUT, 'lid.png'))

# the handle's grip: aluminium tube worn bright where the hand goes, darker at the ends
grip = brushed(128, (168, 172, 174), (140, 144, 146), (214, 216, 216), 120)
d = ImageDraw.Draw(grip, 'RGBA')
d.rectangle([34, 0, 94, 128], fill=(236, 236, 232, 70))
grip = grime(grip, 34, 8, 3)
grip.save(os.path.join(OUT, 'grip.png'))
print('ok', OUT)
