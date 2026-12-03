"""Hand-painted source textures for the station roadworks props (roadworks.py): the breaker, the foreman's drawing tube,
the flagman's flag, the steel road plates, the site fence panels and the prefab site hut. Painted brushwork with soft
wear, no per-pixel noise; lowpix turns them into the game's pixel art. Run: python3 art/lowpix/world/made/roadworks_paint.py"""
import os, random, math
from PIL import Image, ImageDraw, ImageFilter
H = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(H, 'rw_tex')
os.makedirs(OUT, exist_ok=True)
random.seed(4242)
S = 512


def mix(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def wear(im, amt=20, edge=True, dirt=(52, 44, 36)):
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
    return Image.composite(Image.new('RGB', (W, Hh), dirt), im.convert('RGB'), lay.point(lambda v: min(95, v)))


def paint(name, base, dark, chips=30, chipc=(90, 80, 70), size=S, amt=18):
    """Enamel paint: soft brush strokes, chips at random showing what's under."""
    im = Image.new('RGB', (size, size), base); d = ImageDraw.Draw(im)
    for _ in range(160 * size // S):
        x, y = random.uniform(0, size), random.uniform(0, size)
        d.line([(x, y), (x + random.uniform(20, 90), y + random.uniform(-6, 6))], fill=mix(base, dark, random.uniform(0.05, 0.35)), width=random.choice([2, 3, 4]))
    im = im.filter(ImageFilter.GaussianBlur(1.2)); d = ImageDraw.Draw(im)
    for _ in range(chips):
        x, y = random.randrange(size), random.randrange(size); r = random.randint(2, 6)
        d.polygon([(x + random.randint(-r, r), y + random.randint(-r, r)) for _ in range(6)], fill=chipc)
    im = wear(im, amt)
    im.save(os.path.join(OUT, name + '.png'))
    return im


def metal(name, base, streak, rust=0, brushed=True):
    im = Image.new('RGB', (S, S), base); d = ImageDraw.Draw(im)
    if brushed:
        for _ in range(420):
            y = random.uniform(0, S); x = random.uniform(-100, S); L = random.uniform(60, 300)
            d.line([(x, y), (x + L, y + random.uniform(-1, 1))], fill=mix(base, streak, random.uniform(0.2, 1)), width=1)
    for _ in range(26):
        x, y, r = random.randrange(S), random.randrange(S), random.randint(10, 34)
        d.ellipse([x - r, y - r * 0.7, x + r, y + r * 0.7], fill=mix(base, streak, 0.55))
    im = im.filter(ImageFilter.GaussianBlur(0.6)); d = ImageDraw.Draw(im)
    for _ in range(rust):
        x, y = random.randrange(S), random.randrange(S)
        for k in range(random.randint(3, 8)):
            d.ellipse([x + k * 2 - 3, y + k * 5 - 2, x + k * 2 + 3, y + k * 5 + 2], fill=random.choice([(140, 74, 40), (120, 60, 34), (160, 96, 54)]))
    wear(im, 14, edge=False).save(os.path.join(OUT, name + '.png'))


def wood(name, base, dark, light):
    im = Image.new('RGB', (S, S), base); d = ImageDraw.Draw(im)
    for _ in range(260):
        y = random.uniform(0, S); amp = random.uniform(0.5, 3); ph = random.uniform(0, 6); w = random.choice([1, 1, 2, 2, 3])
        c = mix(dark, light, random.random()) if random.random() < 0.7 else mix(base, dark, random.uniform(0.3, 0.7))
        d.line([(x, y + math.sin(x / random.uniform(40, 90) + ph) * amp) for x in range(-8, S + 9, 8)], fill=c, width=w)
    wear(im, 16).save(os.path.join(OUT, name + '.png'))


# the breaker: a cast grey body, an orange-red top housing, black rubber grips, the steel moil point
metal('cast_grey', (118, 122, 124), (150, 154, 156), rust=6, brushed=False)
paint('breaker_red', (196, 70, 38), (140, 44, 24), chips=40, chipc=(70, 66, 62))
paint('rubber', (34, 32, 32), (16, 16, 16), chips=0, amt=10)
metal('steel_worn', (138, 142, 146), (176, 180, 184), rust=14)
# the drawing tube: black ribbed plastic, the strap's woven webbing
im = Image.new('RGB', (S, S), (38, 38, 40)); d = ImageDraw.Draw(im)
for y in range(0, S, 12): d.line([(0, y), (S, y)], fill=(56, 56, 60), width=3); d.line([(0, y + 4), (S, y + 4)], fill=(26, 26, 28), width=1)
for _ in range(30):
    x, y = random.randrange(S), random.randrange(S); d.line([(x, y), (x + random.randint(10, 50), y + random.randint(-2, 2))], fill=(88, 88, 92), width=1)
wear(im, 12, edge=False, dirt=(70, 66, 58)).save(os.path.join(OUT, 'tube_black.png'))
im = Image.new('RGB', (S, S), (42, 58, 92)); d = ImageDraw.Draw(im)
for x in range(0, S, 6): d.line([(x, 0), (x, S)], fill=(34, 46, 74), width=2)
for y in range(0, S, 6): d.line([(0, y), (S, y)], fill=(54, 72, 110), width=1)
wear(im, 10, edge=False).save(os.path.join(OUT, 'webbing.png'))
# the flag: red cotton with soft fold shading and a hemmed edge, the pine stick
im = Image.new('RGB', (S, S), (208, 40, 34)); d = ImageDraw.Draw(im)
for _ in range(36):
    x = random.uniform(0, S); d.line([(x, 0), (x + random.uniform(-60, 60), S)], fill=(168, 28, 26), width=random.choice([4, 6, 10]))
im = im.filter(ImageFilter.GaussianBlur(4)); d = ImageDraw.Draw(im)
for k in (6, S - 8): d.line([(0, k), (S, k)], fill=(150, 24, 22), width=3)
wear(im, 10, edge=False).save(os.path.join(OUT, 'flag_red.png'))
wood('pine', (178, 130, 82), (126, 84, 48), (206, 162, 108))
# the road plate (敷鉄板): mill-scaled steel gone brown with use, tyre polish in two lanes, lifting holes ringed with paint
im = Image.new('RGB', (S, S), (86, 80, 74)); d = ImageDraw.Draw(im)
for _ in range(500):
    x, y = random.uniform(0, S), random.uniform(0, S); r = random.uniform(4, 22)
    d.ellipse([x - r, y - r * 0.6, x + r, y + r * 0.6], fill=random.choice([(98, 70, 48), (74, 70, 66), (110, 82, 56), (66, 62, 58), (92, 88, 84)]))
im = im.filter(ImageFilter.GaussianBlur(2)); d = ImageDraw.Draw(im)
for cx in (S * 0.3, S * 0.7):  # polished tyre lanes
    for _ in range(160):
        x = cx + random.gauss(0, 26); y = random.uniform(0, S)
        d.line([(x, y), (x + random.uniform(-2, 2), y + random.uniform(20, 70))], fill=random.choice([(136, 132, 128), (120, 116, 112)]), width=random.choice([1, 2]))
wear(im, 22, edge=True, dirt=(46, 40, 34)).save(os.path.join(OUT, 'plate.png'))
# the site fence: white painted corrugated steel sheet with its green band at the foot, grime splashed up from the road
im = Image.new('RGB', (S, S), (230, 230, 224)); d = ImageDraw.Draw(im)
for x in range(0, S, 32):
    d.rectangle([x, 0, x + 6, S], fill=(206, 206, 200)); d.rectangle([x + 16, 0, x + 19, S], fill=(244, 244, 240))
im = im.filter(ImageFilter.GaussianBlur(1.0)); d = ImageDraw.Draw(im)
d.rectangle([0, S - 60, S, S], fill=(56, 120, 82))
for x in range(0, S, 32): d.rectangle([x, S - 60, x + 6, S], fill=(44, 98, 66))
for _ in range(120):
    x = random.uniform(0, S); y0 = S - 60 - random.uniform(0, 90)
    d.line([(x, y0), (x + random.uniform(-3, 3), S - 60)], fill=random.choice([(170, 160, 146), (190, 182, 170)]), width=random.choice([1, 2, 3]))
for _ in range(14):  # rust weeping from the bolt heads
    x, y = random.randrange(S), random.randrange(S - 80)
    d.line([(x, y), (x + random.uniform(-2, 2), y + random.uniform(20, 70))], fill=(176, 120, 80), width=2)
wear(im, 14, edge=False).save(os.path.join(OUT, 'fence_white.png'))
metal('galv', (160, 164, 160), (196, 198, 194), rust=6, brushed=False)
# the prefab hut: cream steel sandwich panels (soft streaks under the eaves), the light grey roof, the dark inside
paint('prefab_cream', (222, 214, 192), (184, 172, 146), chips=14, chipc=(150, 140, 120))
paint('prefab_grey', (150, 156, 158), (112, 118, 122), chips=10, chipc=(90, 90, 90))
paint('alu', (168, 172, 172), (130, 134, 136), chips=0, amt=12)
im = Image.new('RGB', (S, S), (46, 58, 66)); d = ImageDraw.Draw(im)
for _ in range(20):
    x = random.uniform(0, S); d.line([(x, 0), (x - 120, S)], fill=(70, 84, 92), width=random.choice([6, 12, 20]))
im.filter(ImageFilter.GaussianBlur(6)).save(os.path.join(OUT, 'glass_dark.png'))
paint('vinyl', (124, 112, 96), (94, 84, 72), chips=20, chipc=(70, 62, 54))     # the floor
paint('plywood', (196, 160, 112), (156, 120, 80), chips=12, chipc=(120, 96, 66))  # the inside walls, the bench
paint('conc_block', (150, 146, 138), (118, 114, 106), chips=60, chipc=(104, 100, 94))
# the hut's ribbed steel wall panels (one tile a metre): cream paint, a shadowed rib every 15 cm, rust weeping down from
# the top rail and the panel bolts, a few dents (a dark crescent under a light one), grime splashed up the foot
im = Image.new('RGB', (S, S), (220, 212, 190)); d = ImageDraw.Draw(im)
for _ in range(140):
    x, y = random.uniform(0, S), random.uniform(0, S)
    d.line([(x, y), (x + random.uniform(-4, 4), y + random.uniform(30, 120))], fill=mix((220, 212, 190), (186, 176, 152), random.uniform(0.1, 0.4)), width=random.choice([2, 3]))
for k in range(0, S, 77):  # the ribs: a lit edge, the shadowed flank
    d.line([(k + 2, 0), (k + 2, S)], fill=(238, 232, 214), width=3)
    d.line([(k + 8, 0), (k + 8, S)], fill=(176, 166, 142), width=6)
    d.line([(k + 14, 0), (k + 14, S)], fill=(196, 188, 166), width=3)
im = im.filter(ImageFilter.GaussianBlur(0.8)); d = ImageDraw.Draw(im)
for _ in range(16):  # rust weeping
    x, y0 = random.uniform(0, S), random.choice([0, 0, random.uniform(0, S * 0.6)])
    L = random.uniform(50, 220)
    for k in range(int(L / 3)):
        a_ = 1 - k / (L / 3)
        d.line([(x + math.sin(k * 0.3) * 1.2, y0 + k * 3), (x + math.sin(k * 0.3) * 1.2, y0 + k * 3 + 3)], fill=mix((222, 212, 190), random.choice([(150, 82, 40), (128, 70, 36), (168, 104, 58)]), 0.75 * a_), width=random.choice([2, 3]))
for _ in range(5):  # dents
    x, y, r = random.uniform(40, S - 40), random.uniform(60, S - 80), random.uniform(10, 22)
    d.arc([x - r, y - r * 0.6, x + r, y + r * 0.6], 200, 340, fill=(160, 150, 128), width=4)
    d.arc([x - r, y - r * 0.6 + 3, x + r, y + r * 0.6 + 3], 20, 160, fill=(238, 232, 216), width=3)
for _ in range(60):  # grime splashed up from the ground (the texture's bottom = the panel foot)
    x, y = random.uniform(0, S), S - random.uniform(0, 70) ** 1.0
    d.ellipse([x - 3, y - 2, x + 3, y + 2], fill=(120, 108, 88))
wear(im, 14, edge=False).save(os.path.join(OUT, 'prefab_rib.png'))
# the window: dusty glass with a net curtain behind it (lace mesh, a scalloped hem, gathered to one side)
im = Image.new('RGB', (S, S), (62, 74, 82)); d = ImageDraw.Draw(im)
for _ in range(14):
    x = random.uniform(0, S); d.line([(x, 0), (x - 120, S)], fill=(84, 98, 106), width=random.choice([6, 12, 20]))
im = im.filter(ImageFilter.GaussianBlur(5)); d = ImageDraw.Draw(im)
lace = Image.new('L', (S, S), 0); dl = ImageDraw.Draw(lace)
edge = int(S * 0.72)
for x in range(0, edge, 6):
    for y in range(0, S - 30, 6):
        dl.point((x + (y // 6) % 2 * 3, y), fill=170)
for x in range(0, edge, 24):  # the gathered folds: brighter bands
    dl.line([(x + 6, 0), (x + 6, S - 30)], fill=220, width=4)
for x in range(0, edge, 18):  # the scalloped hem with a little flower each
    dl.arc([x, S - 44, x + 18, S - 26], 0, 180, fill=230, width=2)
    dl.ellipse([x + 7, S - 40, x + 11, S - 36], fill=240)
lace = lace.filter(ImageFilter.GaussianBlur(0.6))
im = Image.composite(Image.new('RGB', (S, S), (236, 234, 226)), im, lace)
wear(im, 10, edge=True).save(os.path.join(OUT, 'glass_net.png'))
# the folded futon mat on Gen's bench: indigo cotton with a white kasuri cross pattern, worn pale at the folds
im = Image.new('RGB', (S, S), (44, 58, 96)); d = ImageDraw.Draw(im)
for x in range(0, S, 32):
    for y in range(0, S, 32):
        ox = 16 if (y // 32) % 2 else 0
        d.line([(x + ox - 4, y + 8), (x + ox + 4, y + 8)], fill=(210, 214, 226), width=2)
        d.line([(x + ox, y + 4), (x + ox, y + 12)], fill=(210, 214, 226), width=2)
for _ in range(120):
    x, y = random.uniform(0, S), random.uniform(0, S)
    d.line([(x, y), (x + random.uniform(20, 60), y + random.uniform(-3, 3))], fill=mix((44, 58, 96), (70, 84, 120), random.uniform(0.2, 0.7)), width=2)
wear(im.filter(ImageFilter.GaussianBlur(0.7)), 16, edge=True).save(os.path.join(OUT, 'mat_indigo.png'))
# rubber boots: dark green-black rubber, a paler cuff band, mud dried up the foot
im = Image.new('RGB', (S, S), (38, 46, 40)); d = ImageDraw.Draw(im)
for _ in range(90):
    x, y = random.uniform(0, S), random.uniform(0, S)
    d.line([(x, y), (x + random.uniform(-3, 3), y + random.uniform(20, 70))], fill=mix((38, 46, 40), (62, 72, 64), random.uniform(0.2, 0.8)), width=2)
for _ in range(70):
    x, y, r = random.uniform(0, S), S * 0.62 + random.uniform(0, S * 0.38), random.uniform(4, 14)
    d.ellipse([x - r, y - r * 0.6, x + r, y + r * 0.6], fill=random.choice([(116, 96, 70), (98, 82, 60), (130, 112, 86)]))
wear(im.filter(ImageFilter.GaussianBlur(0.8)), 12, edge=False).save(os.path.join(OUT, 'boots_rubber.png'))
print('ok', sorted(os.listdir(OUT)))
