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

# --- the bait tin goes in 'direct' (lowpix would fold its loam into the tin's grey ramp), so its textures are pixelled
# here instead: no blur, a small palette, hard pixels
def pixel(name, size, colours):
    im = Image.open(os.path.join(OUT, name + '.png')).convert('RGB')
    if im.size[0] != size: im = im.resize((size, size), Image.BOX)
    im.quantize(colours, Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB').save(os.path.join(OUT, name + '.png'))
pixel('tin', 256, 10)
pixel('soil', 256, 10)
pixel('worm', 256, 8)
print('ok', sorted(os.listdir(OUT)))
