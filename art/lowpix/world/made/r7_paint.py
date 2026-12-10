"""Hand-painted source textures for the round-7 props (r7_props.py: the shrine chores, the river clean-up and the lost
property): bamboo and its twigs, hinoki, netting, PET, a perished tyre and rusty rim, a karakusa furoshiki, a school
cap's yellow twill, the sorting bins' plastic, fresh mochi. Painted brushwork with soft wear, no per-pixel noise; lowpix
turns them into the game's pixel art. Run: python3 art/lowpix/world/made/r7_paint.py"""
import os, random, math
from PIL import Image, ImageDraw, ImageFilter
H = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(H, 'r7_tex')
os.makedirs(OUT, exist_ok=True)
random.seed(707)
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


def strokes(name, base, dark, light, n=260, vertical=False, w=(1, 3), amp=2.5, blur=0, wamt=14, edge=False, size=S):
    """Long wavy brush strokes in two tones (fibres, grain)."""
    im = Image.new('RGB', (size, size), base); d = ImageDraw.Draw(im)
    for _ in range(n):
        y = random.uniform(0, size); a = random.uniform(0.3, amp); ph = random.uniform(0, 6); ww = random.randint(*w)
        c = mix(dark, light, random.random()) if random.random() < 0.7 else mix(base, dark, random.uniform(0.3, 0.7))
        x0 = random.uniform(-size * 0.3, size * 0.5); L = random.uniform(size * 0.3, size)
        pts = [(x, y + math.sin(x / random.uniform(30, 80) + ph) * a) for x in range(int(x0), int(x0 + L), 8)]
        if len(pts) > 1: d.line(pts, fill=c, width=ww)
    if blur: im = im.filter(ImageFilter.GaussianBlur(blur))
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


# --- the bamboo broom: the cane (straw-green, its fibres along u), the dried twigs, the binding
strokes('bamboo', (196, 180, 112), (150, 136, 74), (224, 212, 150), n=300, w=(1, 2), amp=0.6, wamt=10)
strokes('twigs', (132, 104, 62), (84, 62, 34), (176, 146, 94), n=420, w=(1, 3), amp=1.2, wamt=18)
strokes('cord', (88, 70, 50), (52, 40, 28), (120, 98, 70), n=300, w=(2, 4), amp=3, wamt=10)
# --- hinoki (the slip box, the sanbō): pale cypress, fine straight grain
strokes('hinoki', (214, 188, 146), (176, 146, 102), (236, 216, 180), n=240, w=(1, 2), amp=0.8, wamt=12, edge=True)
# --- the slips' paper band: red print round white washi
im = Image.new('RGB', (S, S), (238, 232, 218)); d = ImageDraw.Draw(im)
for y in range(0, S, 128):
    d.rectangle([0, y + 40, S, y + 88], fill=(184, 40, 34))
    d.rectangle([0, y + 46, S, y + 49], fill=(238, 232, 218)); d.rectangle([0, y + 79, S, y + 82], fill=(238, 232, 218))
wear(im, 10, edge=False).save(os.path.join(OUT, 'band.png'))
# --- the landing net: a knotted green nylon mesh (cut out), and the aluminium handle
im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
step = 32
for k in range(-S, 2 * S, step):
    for (x0, y0, x1, y1) in ((k, 0, k + S, S), (k, S, k + S, 0)):
        c = (62 + random.randint(-8, 8), 96 + random.randint(-10, 8), 70 + random.randint(-8, 8), 255)
        d.line([(x0, y0), (x1, y1)], fill=c, width=3)
for x in range(0, S + step, step):
    for y in range(0, S + step, step):
        for (xx, yy) in ((x, y), (x + step // 2, y + step // 2)):
            d.ellipse([xx - 3, yy - 3, xx + 3, yy + 3], fill=(48, 76, 54, 255))       # the knots
im.save(os.path.join(OUT, 'netting.png'))
strokes('alu', (150, 156, 150), (112, 118, 112), (192, 196, 190), n=420, w=(1, 1), amp=0.3, wamt=12)
# --- PET bottle: clear plastic painted as what shows through it (river water tint, the bright rim of each rib)
im = Image.new('RGB', (S, S), (168, 186, 182)); d = ImageDraw.Draw(im)
for y in range(0, S, 24): d.rectangle([0, y, S, y + 3], fill=(214, 228, 224)); d.rectangle([0, y + 10, S, y + 12], fill=(132, 150, 146))
for _ in range(30):
    x, y = random.randrange(S), random.randrange(S); d.ellipse([x - 9, y - 4, x + 9, y + 4], fill=(120, 116, 84))   # silt
wear(im.filter(ImageFilter.GaussianBlur(1.2)), 18, edge=False, dark=(86, 92, 70)).save(os.path.join(OUT, 'pet.png'))
im = Image.new('RGB', (S, S), (60, 120, 170)); d = ImageDraw.Draw(im)            # a sun-bleached label (no name left)
d.rectangle([0, 200, S, 312], fill=(236, 232, 220)); d.rectangle([0, 220, S, 226], fill=(60, 120, 170))
for _ in range(14):
    x = random.randrange(S); d.polygon([(x, 0), (x + random.randint(20, 60), 0), (x + random.randint(0, 30), random.randint(40, 140))], fill=(210, 220, 216))
wear(im.filter(ImageFilter.GaussianBlur(0.8)), 30, edge=True, dark=(120, 120, 100)).save(os.path.join(OUT, 'pet_label.png'))
paint('pet_cap', (236, 236, 230), (190, 190, 182), wamt=24)
# --- the bike wheel: perished black tyre, a rusted chrome rim, the spokes
strokes('tyre', (40, 38, 36), (22, 20, 20), (70, 66, 60), n=260, w=(2, 4), amp=0.4, wamt=8)
im = Image.new('RGB', (S, S), (168, 170, 172)); d = ImageDraw.Draw(im)
for _ in range(500):
    x, y = random.uniform(0, S), random.uniform(0, S); d.line([(x, y), (x + random.uniform(30, 120), y)], fill=mix((168, 170, 172), (212, 214, 216), random.random()), width=1)
for _ in range(90):
    x, y, r = random.randrange(S), random.randrange(S), random.randint(4, 18)
    d.ellipse([x - r, y - r * 0.6, x + r, y + r * 0.6], fill=random.choice([(146, 78, 40), (120, 62, 34), (168, 102, 56), (98, 56, 34)]))
wear(im.filter(ImageFilter.GaussianBlur(0.8)), 20, edge=False, dark=(90, 50, 30)).save(os.path.join(OUT, 'rim_rust.png'))
paint('spoke', (120, 104, 92), (80, 60, 46), chips=40, chipc=(150, 84, 44), wamt=20, edge=False)
# --- the furoshiki: green cotton with the white karakusa (arabesque) scrolls, softly faded on the folds
im = Image.new('RGB', (S, S), (46, 110, 70)); d = ImageDraw.Draw(im)
for cy in range(-64, S + 64, 128):
    for cx in range(-64 + (cy // 128 % 2) * 64, S + 64, 128):
        for turn in (1, -1):
            pts = []
            for k in range(40):
                a = k * 0.32 * turn; r = 4 + k * 1.15
                pts.append((cx + math.cos(a) * r * 0.9 + turn * 20, cy + math.sin(a) * r * 0.75))
            d.line(pts, fill=(238, 238, 226), width=5)
            for k in range(8, 40, 9):  # the little leaves along the scroll
                a = k * 0.32 * turn; r = 4 + k * 1.15; x, y = cx + math.cos(a) * r * 0.9 + turn * 20, cy + math.sin(a) * r * 0.75
                d.ellipse([x - 5, y - 3, x + 5, y + 3], fill=(238, 238, 226))
for _ in range(50):
    x = random.uniform(0, S); d.line([(x, 0), (x + random.uniform(-60, 60), S)], fill=(36, 88, 56), width=random.choice([3, 6, 9]))
im = im.filter(ImageFilter.GaussianBlur(0.9))
wear(im, 14, edge=False, dark=(24, 50, 34)).save(os.path.join(OUT, 'furoshiki.png'))
paint('lacquer', (40, 24, 22), (20, 12, 12), chips=10, chipc=(150, 40, 30), wamt=10)
# --- the school cap: bright yellow cotton twill with stitch rows, a white name tag, black elastic
im = Image.new('RGB', (S, S), (246, 206, 40)); d = ImageDraw.Draw(im)
for x in range(-S, S, 6): d.line([(x, 0), (x + S, S)], fill=(232, 190, 32), width=2)        # the twill
for y in range(0, S, 64): d.line([(0, y), (S, y)], fill=(204, 160, 24), width=2)              # stitch rows
for _ in range(16):
    x, y, r = random.randrange(S), random.randrange(S), random.randint(10, 30); d.ellipse([x - r, y - r * 0.6, x + r, y + r * 0.6], fill=(220, 184, 60))  # grubby
wear(im.filter(ImageFilter.GaussianBlur(0.7)), 14, edge=False, dark=(120, 96, 40)).save(os.path.join(OUT, 'cap_yellow.png'))
paint('cap_tag', (240, 238, 230), (210, 206, 196), wamt=10, edge=True)
strokes('elastic', (30, 30, 32), (14, 14, 16), (60, 60, 64), n=200, w=(1, 2), amp=0.4, wamt=6)
# --- the sorting bins: matt moulded plastic (light, tinted per bin in the game), a darker lid rim
paint('bin_plastic', (226, 226, 222), (196, 196, 190), chips=6, chipc=(150, 150, 146), blur=1.6, wamt=22)
paint('bin_dark', (70, 72, 74), (44, 46, 48), chips=10, chipc=(120, 120, 118), wamt=14)
# --- fresh maru-mochi: soft white, a dusting of starch, faint shine
im = Image.new('RGB', (S, S), (244, 240, 230)); d = ImageDraw.Draw(im)
for _ in range(200):
    x, y, r = random.randrange(S), random.randrange(S), random.randint(3, 12)
    d.ellipse([x - r, y - r, x + r, y + r], fill=random.choice([(252, 250, 244), (232, 226, 214)]))
im.filter(ImageFilter.GaussianBlur(2)).save(os.path.join(OUT, 'mochi.png'))
# --- the gumboot: dull black-green rubber, river mud dried pale on the sole and the toe, a band of grime at the top
im = Image.new('RGB', (S, S), (44, 56, 46)); d = ImageDraw.Draw(im)
for _ in range(220):
    x, y = random.uniform(0, S), random.uniform(0, S)
    d.line([(x, y), (x + random.uniform(10, 60), y + random.uniform(-3, 3))], fill=mix((44, 56, 46), (70, 84, 70), random.random()), width=random.choice([2, 3]))
for _ in range(60):
    x, y, r = random.uniform(0, S), random.uniform(S * 0.7, S), random.randint(6, 26)
    d.ellipse([x - r, y - r * 0.5, x + r, y + r * 0.5], fill=random.choice([(140, 126, 98), (120, 108, 84), (156, 142, 112)]))
im = im.filter(ImageFilter.GaussianBlur(1.0))
wear(im, 18, edge=False, dark=(30, 34, 28)).save(os.path.join(OUT, 'boot.png'))

# --- the houki and the landing net are converted 'direct' (their cut-outs kept: the twig fan, the netting), so their
# textures are pixelled here instead of by lowpix: no blur, a small palette, hard pixels
def pixel(src, name, size, colours):
    im = Image.open(os.path.join(OUT, src + '.png')).convert('RGB')
    if im.size[0] != size: im = im.resize((size, size), Image.BOX)
    im.quantize(colours, Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB').save(os.path.join(OUT, name + '.png'))
pixel('bamboo', 'hk_cane', 512, 18)
pixel('twigs', 'hk_twig', 256, 14)
pixel('cord', 'hk_cord', 128, 10)
pixel('alu', 'nt_alu', 256, 12)
pixel('cord', 'nt_cord', 128, 10)
# the twig fan: dried bamboo twigs from the binding (top middle) out to a ragged edge (bottom), side shoots, a few
# lighter split ends; dense where they bunch at the binding, cut out between (u across the fan, v up it)
T = 512
im = Image.new('RGBA', (T, T), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
TW = [(92, 66, 36), (112, 82, 46), (134, 102, 58), (150, 118, 70), (170, 138, 86)]
for i in range(150):
    x0 = T / 2 + random.uniform(-0.09, 0.09) * T
    a = (i / 149 - 0.5) * 2
    x1 = T / 2 + a * T * 0.49 + random.uniform(-10, 10)
    y1 = T - random.uniform(2, 46) - 30 * abs(a) ** 2
    bend = random.uniform(-16, 16)
    c = random.choice(TW)
    pts = []
    for k in range(9):
        t = k / 8
        pts.append((x0 + (x1 - x0) * t ** 0.85 + math.sin(math.pi * t) * bend, 2 + (y1 - 2) * t))
    for k in range(8):
        w = 3 if k < 3 else 2 if k < 6 else 1
        d.line([pts[k], pts[k + 1]], fill=c + (255,), width=w)
    if random.random() < 0.6:   # side shoots off the lower half
        k = random.randint(3, 6); px_, py_ = pts[k]; side = random.choice((-1, 1))
        L = random.uniform(18, 60)
        d.line([(px_, py_), (px_ + side * L * 0.55, py_ + L * 0.8)], fill=random.choice(TW) + (255,), width=1)
    if random.random() < 0.25:  # a pale split end
        px_, py_ = pts[-1]
        d.line([pts[-2], (px_ + random.uniform(-4, 4), py_ + random.uniform(4, 10))], fill=(196, 166, 112, 255), width=1)
for _ in range(240):            # the bunch at the binding: short dark-and-light dashes, dense
    x, y = T / 2 + random.gauss(0, T * 0.05), random.uniform(0, T * 0.22)
    d.line([(x, y), (x + random.uniform(-3, 3), y + random.uniform(10, 24))], fill=random.choice(TW) + (255,), width=random.choice((1, 2)))
im.save(os.path.join(OUT, 'hk_card.png'))
# the landing net's bag: knotted pale-green nylon, open diamonds with the light coming through
im = Image.new('RGBA', (T, T), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
step = 32
for k in range(-T, 2 * T, step):
    for (x0, y0, x1, y1) in ((k, 0, k + T, T), (k, T, k + T, 0)):
        d.line([(x0, y0), (x1, y1)], fill=(126 + random.randint(-10, 8), 172 + random.randint(-10, 8), 118 + random.randint(-8, 8), 255), width=3)
for x in range(0, T + step, step):
    for y in range(0, T + step, step):
        for (xx, yy) in ((x, y), (x + step // 2, y + step // 2)):
            d.rectangle([xx - 2, yy - 2, xx + 2, yy + 2], fill=(92, 138, 92, 255))      # the knots
            d.point([(xx - 1, yy - 1)], fill=(170, 206, 156, 255))
im.save(os.path.join(OUT, 'nt_mesh.png'))
# a fortune slip folded long and tied on the rack (mikuji_knot, u across the strip, v along it): the real washi scan
# (public/img/tex/shoji_paper.jpg, ambientCG Paper001, CC0) warmed, with long kozo fibres in it, the printed red rule
# along both edges, the print showing through backwards (real DotGothic16 glyphs), a crease at every fold. The strip is
# only 1.6 cm across on the rack (20-30 px at arm's length), so every mark is drawn big enough to survive that: the
# rules 7 px of the 128, the fibres 2 px wide, the show-through ink a mid grey
G = os.path.join(H, '..', '..', '..', '..')
scan = Image.open(os.path.join(G, 'public', 'img', 'tex', 'shoji_paper.jpg')).convert('RGB')
im = Image.new('RGB', (128, 512))
for k in range(2): im.paste(scan.crop((40, 0, 168, 256)), (0, k * 256))
import numpy as np
_g = np.asarray(im, float).mean(2, keepdims=True)  # (the scan's own grain, its contrast lifted, on a warm off-white)
im = Image.fromarray(np.clip(np.array([241, 238, 229]) + (_g - _g.mean()) * 2.4, 0, 255).astype(np.uint8), 'RGB')
d = ImageDraw.Draw(im)
for _ in range(22):  # kozo fibres: long, wavy, a shade darker or lighter than the sheet
    x, y, ang = random.uniform(0, 128), random.uniform(0, 512), random.uniform(-0.5, 0.5) + math.pi / 2 * random.choice((0, 1, 1))
    pts = [(x, y)]
    for k in range(random.randint(5, 9)):
        ang += random.uniform(-0.35, 0.35); x += math.cos(ang) * 7; y += math.sin(ang) * 7; pts.append((x, y))
    d.line(pts, fill=random.choice([(226, 220, 205), (221, 214, 198), (251, 250, 245), (251, 250, 245)]), width=2)
fp = os.path.join(G, 'shots', '.art-cache', 'fonts', 'px', 'DotGothic16-Regular.ttf')
if os.path.exists(fp):
    from PIL import ImageFont
    f16 = ImageFont.truetype(fp, 16)
    lay = Image.new('L', (128, 512), 0); dl = ImageDraw.Draw(lay)
    words = ['商売', '願望', '待人', '失物', '旅行', '学問', '縁談', '病気']
    y = 20
    while y < 490:
        dl.text((20, y), random.choice(words) + '　' + random.choice(['吉', '良し', '叶う', '来る', '出る', '控えよ']), font=f16, fill=255)
        y += random.choice((22, 24, 30))
    lay = lay.point(lambda v: 255 if v > 110 else 0).transpose(Image.FLIP_LEFT_RIGHT)
    im = Image.composite(Image.new('RGB', im.size, (150, 142, 132)), im, lay.point(lambda v: 150 if v else 0))
im = im.quantize(16, Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')  # (the paper; the ink after, unmerged)
d = ImageDraw.Draw(im)
for x0 in (5, 116):  # the red rule, worn in places
    for y in range(0, 512, 2):
        if random.random() < 0.95: d.rectangle([x0, y, x0 + 6, y + 1], fill=(176, 52, 40) if random.random() < 0.85 else (150, 44, 36))
for y in range(64, 512, 64):  # the folds: a shadowed crease and the lit edge beside it
    d.rectangle([0, y - 1, 127, y + 1], fill=(170, 162, 146)); d.rectangle([0, y + 2, 127, y + 3], fill=(250, 248, 242))
im.save(os.path.join(OUT, 'mk_knot.png'))
print('ok', sorted(os.listdir(OUT)))
