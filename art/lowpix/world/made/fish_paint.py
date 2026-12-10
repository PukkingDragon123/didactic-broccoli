"""Hand-painted source textures for the fishing gear (fish_props.py: Pepsi's stall at the river, src/fishing/): a spinning
rod's lacquered blank, its cork grip, thread wraps and guides, the reel's metal and black plastic and its spool of line;
the float's painted bands; the bait tin, its loam and the worms; the kraft bag of bread crusts. Painted brushwork with
soft wear, no per-pixel noise; lowpix turns them into the game's pixel art. Run: python3 art/lowpix/world/made/fish_paint.py"""
import os, random, math
from PIL import Image, ImageDraw, ImageFilter
H = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(H, 'fish_tex')
os.makedirs(OUT, exist_ok=True)
random.seed(1907)
S = 512


def mix(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def wear(im, amt=20, edge=True, dark=(52, 44, 36)):
    """Soft dark blotches, a few scratches, darker edges."""
    W, Hh = im.size
    lay = Image.new('L', (W, Hh), 0); d = ImageDraw.Draw(lay)
    for _ in range(max(8, W * Hh // 8000)):
        x, y, r = random.randrange(W), random.randrange(Hh), random.randint(8, 30)
        d.ellipse([x - r, y - r * 0.6, x + r, y + r * 0.6], fill=random.randint(amt // 2, amt))
    for _ in range(max(5, W * Hh // 18000)):
        x, y = random.randrange(W), random.randrange(Hh)
        d.line([x, y, x + random.randint(-40, 40), y + random.randint(-5, 5)], fill=amt * 2, width=1)
    if edge:
        for k in range(10): d.rectangle([k, k, W - 1 - k, Hh - 1 - k], outline=int(amt * (1 - k / 10)))
    lay = lay.filter(ImageFilter.GaussianBlur(2.5))
    return Image.composite(Image.new('RGB', (W, Hh), dark), im.convert('RGB'), lay.point(lambda v: min(95, v)))


def strokes(name, base, dark, light, n=260, w=(1, 3), amp=2.5, wamt=14, edge=False, vertical=False):
    """Long wavy brush strokes in two tones (fibres, grain)."""
    im = Image.new('RGB', (S, S), base); d = ImageDraw.Draw(im)
    for _ in range(n):
        y = random.uniform(0, S); a = random.uniform(0.3, amp); ph = random.uniform(0, 6); ww = random.randint(*w)
        c = mix(dark, light, random.random()) if random.random() < 0.7 else mix(base, dark, random.uniform(0.3, 0.7))
        x0 = random.uniform(-S * 0.3, S * 0.5); L = random.uniform(S * 0.3, S)
        pts = [(x, y + math.sin(x / random.uniform(30, 80) + ph) * a) for x in range(int(x0), int(x0 + L), 8)]
        if len(pts) > 1: d.line(pts, fill=c, width=ww)
    if vertical: im = im.rotate(90)
    wear(im, wamt, edge).save(os.path.join(OUT, name + '.png'))


def paint(name, base, dark, chips=0, chipc=(90, 80, 70), blur=1.2, wamt=16, edge=True):
    im = Image.new('RGB', (S, S), base); d = ImageDraw.Draw(im)
    for _ in range(170):
        x, y = random.uniform(0, S), random.uniform(0, S)
        d.line([(x, y), (x + random.uniform(20, 90), y + random.uniform(-6, 6))], fill=mix(base, dark, random.uniform(0.05, 0.35)), width=random.choice([2, 3, 4]))
    im = im.filter(ImageFilter.GaussianBlur(blur)); d = ImageDraw.Draw(im)
    for _ in range(chips):
        x, y = random.randrange(S), random.randrange(S); r = random.randint(2, 6)
        d.polygon([(x + random.randint(-r, r), y + random.randint(-r, r)) for _ in range(6)], fill=chipc)
    wear(im, wamt, edge).save(os.path.join(OUT, name + '.png'))


# --- the rod: a glass blank in deep bottle-green lacquer (long highlights along it), the thread wraps (red silk under
# varnish, gold trim lines), the guides' dark frames, cork (pores and filler), the reel's gunmetal and black plastic
strokes('blank', (30, 58, 44), (16, 34, 26), (64, 104, 82), n=200, w=(1, 2), amp=0.3, wamt=8, vertical=True)
im = Image.new('RGB', (S, S), (150, 30, 26)); d = ImageDraw.Draw(im)
for y in range(0, S, 4): d.line([(0, y), (S, y + 2)], fill=(118, 22, 20), width=1)
for y in (60, 64, 250, 254, 440, 444): d.line([(0, y), (S, y)], fill=(206, 168, 72), width=2)
wear(im.filter(ImageFilter.GaussianBlur(0.6)), 14, edge=False, dark=(70, 16, 12)).save(os.path.join(OUT, 'wrap.png'))
paint('guide', (46, 48, 52), (20, 22, 24), chips=14, chipc=(110, 112, 116), wamt=10)
im = Image.new('RGB', (S, S), (182, 140, 92)); d = ImageDraw.Draw(im)
for _ in range(900):
    x, y = random.uniform(0, S), random.uniform(0, S); r = random.uniform(1.5, 5)
    d.ellipse([x - r, y - r * 0.6, x + r, y + r * 0.6], fill=mix((182, 140, 92), (104, 70, 40), random.uniform(0.3, 1)))
for _ in range(120):
    x, y = random.uniform(0, S), random.uniform(0, S)
    d.line([(x, y), (x + random.uniform(10, 40), y + random.uniform(-2, 2))], fill=(212, 176, 126), width=2)
for y in range(0, S, 64): d.line([(0, y), (S, y)], fill=(132, 96, 58), width=2)      # the rings of cork glued up
wear(im.filter(ImageFilter.GaussianBlur(0.8)), 18, edge=False, dark=(90, 62, 36)).save(os.path.join(OUT, 'cork.png'))
strokes('reel', (88, 92, 98), (56, 58, 64), (138, 142, 148), n=320, w=(1, 2), amp=0.3, wamt=14)
paint('reel_dark', (30, 30, 32), (14, 14, 16), chips=8, chipc=(70, 70, 74), wamt=8)
# the line on the spool: pale green monofilament wound in a cross lay
im = Image.new('RGB', (S, S), (150, 176, 132)); d = ImageDraw.Draw(im)
for x in range(-S, S * 2, 5):
    d.line([(x, 0), (x + S * 0.35, S)], fill=(124, 150, 108), width=1)
    d.line([(x, 0), (x - S * 0.35, S)], fill=(176, 198, 158), width=1)
im.filter(ImageFilter.GaussianBlur(0.5)).save(os.path.join(OUT, 'mono.png'))

# --- the float (uki): bands up its length (v = z / 0.08): the black stem, the eyelet's brass, a dark green body with a
# gold ring, the red top half, the fluorescent orange and black bands of the antenna, its red tip (row 0 = the top)
UH = 512
im = Image.new('RGB', (64, UH), (20, 20, 18)); d = ImageDraw.Draw(im)
def band(z0, z1, col):
    y0, y1 = int((1 - z1 / 0.08) * UH), int((1 - z0 / 0.08) * UH)
    d.rectangle([0, y0, 63, y1], fill=col)
band(0.0, 0.017, (34, 30, 24))           # the stem (lacquered bamboo, dark)
band(0.017, 0.031, (24, 52, 40))         # the body's lower half
band(0.031, 0.0325, (196, 160, 70))      # the gold ring
band(0.0325, 0.05, (198, 42, 28))        # the red upper half
band(0.05, 0.056, (238, 110, 28))        # the antenna: orange / black / orange / black / red tip
band(0.056, 0.0585, (20, 20, 18))
band(0.0585, 0.065, (240, 118, 30))
band(0.065, 0.0675, (20, 20, 18))
band(0.0675, 0.08, (214, 36, 26))
im = im.filter(ImageFilter.GaussianBlur(0.4))
wear(im, 8, edge=False, dark=(40, 30, 20)).save(os.path.join(OUT, 'uki.png'))

# --- the bait tin: a plain galvanised tin, dull, rust starting at the rim and the seams; loam with fibres and grit;
# the worms red-brown, ringed, the saddle (clitellum) a paler band a third of the way down each
paint('tin', (150, 152, 146), (104, 106, 100), chips=70, chipc=(130, 80, 44), wamt=26)
im = Image.new('RGB', (S, S), (92, 56, 28)); d = ImageDraw.Draw(im)
for _ in range(1400):
    x, y = random.uniform(0, S), random.uniform(0, S); r = random.uniform(1, 4)
    d.ellipse([x - r, y - r, x + r, y + r], fill=mix((92, 56, 28), (48, 26, 12) if random.random() < 0.6 else (134, 90, 50), random.uniform(0.3, 1)))
for _ in range(140):
    x, y = random.uniform(0, S), random.uniform(0, S); a = random.uniform(0, 6.3); L = random.uniform(6, 22)
    d.line([(x, y), (x + math.cos(a) * L, y + math.sin(a) * L)], fill=(120, 96, 60), width=1)
wear(im.filter(ImageFilter.GaussianBlur(0.6)), 12, edge=False, dark=(40, 22, 10)).save(os.path.join(OUT, 'soil.png'))
im = Image.new('RGB', (S, S), (178, 78, 92)); d = ImageDraw.Draw(im)
for y in range(0, S, 6): d.line([(0, y), (S, y)], fill=(140, 52, 68), width=2)
for x in range(0, S, 32): d.line([(x, 0), (x, S)], fill=(212, 120, 128), width=3)     # the lit side along each worm
d.rectangle([0, int((1 - 0.11) * S), S, int((1 - 0.07) * S)], fill=(222, 150, 140))   # the saddle
wear(im.filter(ImageFilter.GaussianBlur(0.7)), 14, edge=False, dark=(80, 30, 30)).save(os.path.join(OUT, 'worm.png'))

# --- the bag of bread crusts (pan no mimi, the bakery's offcuts): a brown kraft bag, creased, and the crusts golden
# brown with the pale crumb showing where they're torn
paint('kraft', (172, 130, 84), (140, 102, 64), blur=2.0, wamt=18, edge=False)
im = Image.open(os.path.join(OUT, 'kraft.png')); d = ImageDraw.Draw(im)
for _ in range(22):
    x, y = random.uniform(0, S), random.uniform(0, S); a = math.pi / 2 + random.uniform(-0.35, 0.35); L = random.uniform(40, 160)
    d.line([(x, y), (x + math.cos(a) * L, y + math.sin(a) * L)], fill=(126, 90, 54), width=2)
    d.line([(x, y + 2), (x + math.cos(a) * L, y + 2 + math.sin(a) * L)], fill=(204, 166, 118), width=1)
im.save(os.path.join(OUT, 'kraft.png'))
im = Image.new('RGB', (S, S), (168, 102, 44)); d = ImageDraw.Draw(im)
for _ in range(700):
    x, y = random.uniform(0, S), random.uniform(0, S); r = random.uniform(2, 7)
    d.ellipse([x - r, y - r * 0.5, x + r, y + r * 0.5], fill=mix((168, 102, 44), (120, 64, 24) if random.random() < 0.6 else (196, 134, 64), random.uniform(0.3, 1)))
for _ in range(60):
    x, y = random.uniform(0, S), random.uniform(0, S); r = random.uniform(6, 16)
    d.polygon([(x + math.cos(a) * r * random.uniform(0.6, 1.1), y + math.sin(a) * r * 0.6 * random.uniform(0.6, 1.1)) for a in [k * 0.9 for k in range(7)]],
              fill=(232, 212, 168))
im = im.filter(ImageFilter.GaussianBlur(0.8))
wear(im, 10, edge=False, dark=(100, 56, 20)).save(os.path.join(OUT, 'crust.png'))

# --- the tin bucket (tin_bucket in fish_props.py): galvanised steel, the zinc's spangle in crisp crystal patches, run
# marks from the rim, chalky white rust in places, grime and rust low down by the base; inside darker, a water line
# and rust on the floor; the bail's wire; the wooden grip worn smooth and dark where the hand goes. The body's rows run
# up the bucket (v 0.05 at the base, 0.945 at the rim: image row (1 - v) * S) and three tiles go round, so the sides wrap.
def row(v): return int((1 - v) * S)
def wrapdraw(d, fn):
    for ox in (-S, 0, S): fn(d, ox)
random.seed(4471)
def blotches(im, n, y0, y1, r0, r1, col, amt, squash=0.6, blur=3.0):
    """Soft painted blotches of col (wrapping round), strongest amt, between rows y0 and y1."""
    lay = Image.new('L', im.size, 0); dd = ImageDraw.Draw(lay)
    for _ in range(n):
        x, y, r = random.uniform(0, S), random.uniform(y0, y1), random.uniform(r0, r1); v = random.randint(amt // 2, amt)
        for ox in (-S, 0, S): dd.ellipse([x + ox - r, y - r * squash, x + ox + r, y + r * squash], fill=v)
    return Image.composite(Image.new('RGB', im.size, col), im, lay.filter(ImageFilter.GaussianBlur(blur)))
im = Image.new('RGB', (S, S), (128, 134, 132))
seeds = [(random.uniform(0, S), random.uniform(0, S), random.choice([-16, -11, -6, 5, 10, 15])) for _ in range(70)]
px = im.load()
for y in range(S):
    for x in range(S):
        best, b2, tint = 1e9, 1e9, 0
        for sx, sy, t in seeds:
            dx = min(abs(x - sx), S - abs(x - sx)); dd = dx * dx + (y - sy) ** 2 * 1.6
            if dd < best: b2, best, tint = best, dd, t
            elif dd < b2: b2 = dd
        c = 128 + tint + (-10 if (b2 ** 0.5 - best ** 0.5) < 1.4 else 0)
        px[x, y] = (c, c + 6, c + 5 + (2 if tint > 0 else 0))
d = ImageDraw.Draw(im)
for sx, sy, t in seeds:                       # feathered crystal lines in some of the cells
    if t > 0 and random.random() < 0.5:
        a = random.uniform(0, math.pi)
        for k in range(-2, 3):
            L = random.uniform(8, 18)
            def f(dd, ox, sx=sx, sy=sy, a=a, k=k, L=L): dd.line([(sx + ox + k * 3 * math.sin(a), sy - k * 3 * math.cos(a)), (sx + ox + k * 3 * math.sin(a) + math.cos(a) * L, sy - k * 3 * math.cos(a) + math.sin(a) * L)], fill=(156, 163, 161), width=1)
            wrapdraw(d, f)
im = blotches(im, 18, row(0.6), row(0.25), 8, 18, (170, 174, 168), 100, squash=0.7, blur=2.0)    # white rust, chalky
lay = Image.new('L', (S, S), 0); dl = ImageDraw.Draw(lay)
for _ in range(9):                            # run marks down from the rim: wavering, fading
    x = random.uniform(0, S); y = random.uniform(row(0.94), row(0.86)); L = random.uniform(90, 260); w = random.choice([3, 4, 6])
    pts = [(x + math.sin(t * 0.05) * 2 + random.uniform(-0.6, 0.6), y + t) for t in range(0, int(L), 6)]
    for ox in (-S, 0, S): dl.line([(p[0] + ox, p[1]) for p in pts], fill=46, width=w)
im = Image.composite(Image.new('RGB', (S, S), (92, 96, 92)), im, lay.filter(ImageFilter.GaussianBlur(1.6)))
im = blotches(im, 70, row(0.26), row(0.05), 10, 30, (78, 74, 64), 150, squash=0.45, blur=4.0)     # grime toward the base
im = blotches(im, 30, row(0.92), row(0.84), 8, 22, (92, 94, 88), 110, squash=0.4, blur=3.0)       # and under the rim
im = blotches(im, 40, row(0.13), row(0.05), 4, 12, (122, 62, 30), 230, squash=0.8, blur=1.0)    # rust along the base seam
im = blotches(im, 10, row(0.5), row(0.3), 3, 8, (128, 70, 34), 220, squash=0.9, blur=0.8)       # and in a knock or two
d = ImageDraw.Draw(im)
for _ in range(30):                           # scratches
    x, y = random.uniform(0, S), random.uniform(row(0.9), row(0.1)); L = random.uniform(10, 40)
    def f(dd, ox, x=x, y=y, L=L): dd.line([(x + ox, y), (x + ox + L, y + random.uniform(-3, 3))], fill=(180, 186, 184), width=1)
    wrapdraw(d, f)
im.filter(ImageFilter.GaussianBlur(0.35)).save(os.path.join(OUT, 'galv.png'))
im = Image.new('RGB', (S, S), (92, 96, 92))
im = blotches(im, 160, 0, S, 8, 24, (76, 80, 76), 110, blur=3.0)
im = blotches(im, 120, 0, S, 6, 18, (106, 110, 106), 90, blur=3.0)
d = ImageDraw.Draw(im)
d.line([(0, row(0.61)), (S, row(0.61))], fill=(80, 78, 68), width=3)                               # the water line
im = blotches(im, 50, row(0.6), row(0.05), 14, 34, (82, 82, 74), 110, squash=0.5, blur=5.0)       # silt below it
im = blotches(im, 22, row(0.2), row(0.04), 5, 14, (118, 64, 32), 200, squash=0.7, blur=1.4)       # rust on the floor
im.filter(ImageFilter.GaussianBlur(0.5)).save(os.path.join(OUT, 'galv_in.png'))
strokes('grip', (122, 80, 44), (78, 48, 24), (164, 116, 70), n=240, w=(1, 3), amp=0.6, wamt=10, vertical=True)
im = Image.open(os.path.join(OUT, 'grip.png'))
mask = Image.new('L', (S, S), 0); ImageDraw.Draw(mask).rectangle([int(S * 0.22), 0, int(S * 0.78), S], fill=70)
im = Image.composite(Image.new('RGB', (S, S), (64, 40, 22)), im, mask.filter(ImageFilter.GaussianBlur(30)))
im.save(os.path.join(OUT, 'grip.png'))
paint('wire', (118, 122, 122), (74, 78, 80), chips=30, chipc=(132, 78, 42), wamt=10, edge=False)

# --- the bait tin goes in 'direct' (lowpix would fold its loam into the tin's grey ramp), so its textures are pixelled
# here instead: no blur, a small palette, hard pixels
def pixel(name, size, colours):
    im = Image.open(os.path.join(OUT, name + '.png')).convert('RGB')
    if im.size[0] != size: im = im.resize((size, size), Image.BOX)
    im.quantize(colours, Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB').save(os.path.join(OUT, name + '.png'))
pixel('tin', 256, 10)
pixel('soil', 256, 10)
pixel('worm', 256, 8)
# the bucket ships 'direct' as well (lowpix's ramps would turn the zinc green and fold the wooden grip into it)
pixel('galv', 256, 16)
pixel('galv_in', 256, 12)
pixel('grip', 128, 10)
pixel('wire', 128, 8)

# --- Pepsi's price board: two old cedar planks under a coat of white paint gone chalky, worn through to the grey wood
# along the edges and the grain, grime and a rust run under each nail; the stake, bare weathered wood
im = Image.new('RGB', (S, S), (112, 104, 92)); d = ImageDraw.Draw(im)
for _ in range(300):                          # the grain under the paint (runs along u: the planks lie across the board)
    y = random.uniform(0, S); a = random.uniform(0.3, 1.6); ph = random.uniform(0, 6)
    c = mix((84, 76, 66), (146, 136, 120), random.random())
    x0 = random.uniform(-S * 0.3, S * 0.6); L = random.uniform(S * 0.3, S)
    pts = [(x, y + math.sin(x / random.uniform(40, 90) + ph) * a) for x in range(int(x0), int(x0 + L), 8)]
    if len(pts) > 1: d.line(pts, fill=c, width=random.choice([1, 2, 2, 3]))
paintc = Image.new('RGB', (S, S), (226, 220, 204)); dp = ImageDraw.Draw(paintc)
for _ in range(220):                          # the white coat's brush marks, along the planks
    x, y = random.uniform(0, S), random.uniform(0, S)
    dp.line([(x, y), (x + random.uniform(30, 120), y + random.uniform(-2, 2))], fill=mix((226, 220, 204), (196, 190, 176), random.uniform(0.2, 0.8)), width=random.choice([2, 3, 4]))
lay = Image.new('L', (S, S), 235); dl = ImageDraw.Draw(lay)
for _ in range(90):                           # worn through along the grain: long thin gaps in the coat
    y = random.uniform(0, S); x = random.uniform(-40, S); L = random.uniform(20, 110)
    dl.line([(x, y), (x + L, y + random.uniform(-1.5, 1.5))], fill=random.randint(0, 60), width=random.choice([1, 2, 3]))
for _ in range(16):                           # and in patches
    x, y, r = random.uniform(0, S), random.uniform(0, S), random.uniform(6, 22)
    dl.ellipse([x - r * 1.8, y - r * 0.5, x + r * 1.8, y + r * 0.5], fill=random.randint(10, 80))
im = Image.composite(paintc, im, lay.filter(ImageFilter.GaussianBlur(0.8)))
im = blotches(im, 40, 0, S, 10, 30, (150, 142, 124), 90, squash=0.5, blur=4.0)            # grime
lay = Image.new('L', (S, S), 0); dl = ImageDraw.Draw(lay)
for _ in range(6):                            # rust runs (the nails are round about these: the board is big in u)
    x, y = random.uniform(0, S), random.uniform(0, S)
    dl.line([(x, y), (x + random.uniform(-2, 2), y + random.uniform(24, 60))], fill=150, width=random.choice([2, 3]))
im = Image.composite(Image.new('RGB', (S, S), (138, 92, 58)), im, lay.filter(ImageFilter.GaussianBlur(1.4)))
im.filter(ImageFilter.GaussianBlur(0.4)).save(os.path.join(OUT, 'plank.png'))
strokes('stake', (118, 108, 94), (80, 72, 62), (150, 140, 124), n=260, w=(1, 3), amp=0.8, wamt=14, vertical=True)
pixel('plank', 256, 16)
pixel('stake', 128, 10)
print('ok', sorted(os.listdir(OUT)))
