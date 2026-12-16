"""Hand-painted pixel-art textures for Mikawa-ya's second set of fixtures (mk_fixtures2.py): the glass-door drinks
cooler and its lit header, the shopping baskets, the oden pot and what simmers in it, the magazine stand and the
newspaper rack, the pegboard. Same method as mk_paint.py (a CC0 Poly Haven photo de-lit, painted over with wear and
mapped onto a hand-picked ramp, mode-filtered into clean clusters) for the materials; the header sign's lettering is set
with tools/pixprint.py (Alagard for the name, DotGothic16 for the kana), never anti-aliased. 512 px per metre.
    python3 art/lowpix/world/made/mk_paint2.py"""
import os, sys, random
from PIL import Image, ImageDraw, ImageFilter
H = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(H, '..', '..', '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
from pixprint import Sheet
OUT = os.path.join(H, 'mk_tex')
PH = os.path.join(ROOT, 'art', 'lowpix', 'photos')
random.seed(1964)
S = 512


def photo(pid, size=S):
    im = Image.open(os.path.join(PH, pid, 'diff.jpg')).convert('L').resize((size, size), Image.LANCZOS)
    low = im.filter(ImageFilter.GaussianBlur(size / 8))
    lo = low.tobytes(); m = sum(lo) / (size * size)
    return Image.frombytes('L', im.size, bytes(min(255, int(a * m / max(8, b))) for a, b in zip(im.tobytes(), lo)))


def stretch(im, lo=0.04, hi=0.96, k=1.0, mid=128):
    h = sorted(im.tobytes()); n = len(h); a, b = h[int(n * lo)], h[int(n * hi)]
    return im.point(lambda v: max(0, min(255, int(mid + ((v - a) * 255 / max(1, b - a) - 128) * k))))


def grime(L, amt=30, n=None, r=(10, 40)):
    W, Hh = L.size
    lay = Image.new('L', L.size, 0); d = ImageDraw.Draw(lay)
    for _ in range(n or max(6, W * Hh // 14000)):
        x, y, rr = random.randrange(W), random.randrange(Hh), random.randint(*r)
        d.ellipse([x - rr, y - rr * 0.6, x + rr, y + rr * 0.6], fill=random.randint(amt // 2, amt))
    return Image.frombytes('L', L.size, bytes(max(0, a - b) for a, b in zip(L.tobytes(), lay.filter(ImageFilter.GaussianBlur(8)).tobytes())))


def ramp_map(L, ramp, mode=3):
    n = len(ramp)
    q = L.point(lambda v: min(n - 1, v * n // 256))
    if mode: q = q.filter(ImageFilter.ModeFilter(mode))
    pal = Image.new('P', (1, 1)); flat = []
    for c in ramp: flat += list(c)
    pal.putpalette(flat + [0] * (768 - len(flat)))
    p = Image.frombytes('P', q.size, q.tobytes()); p.putpalette(pal.getpalette())
    return p.convert('RGB')


def save(im, name): im.save(os.path.join(OUT, name + '.png'))


def material(name, pid, ramp, amt=30, k=1.0, mid=128):
    im = ramp_map(grime(stretch(photo(pid), k=k, mid=mid), amt), ramp); save(im, name); return im


def flat(name, ramp, n=160, amt=20):
    L = Image.new('L', (S, S), 150); d = ImageDraw.Draw(L)
    for _ in range(n):
        x, y = random.uniform(0, S), random.uniform(0, S)
        d.line([(x, y), (x + random.uniform(20, 90), y + random.uniform(-6, 6))], fill=random.randint(110, 200), width=random.choice([3, 4, 6]))
    im = ramp_map(grime(L.filter(ImageFilter.GaussianBlur(2)), amt), ramp); save(im, name); return im


# ---- brushed stainless (the oden pot, the cooler's kick plate): a fine horizontal grain on a cool mid-grey ramp (it is
# shipped metallic, world.json mats, so the room's reflection probe does the brightness), broth splashes and fingerprints
# dulled into it, a brown heat tint in patches
L = Image.new('L', (S, S), 140); d = ImageDraw.Draw(L)
for y in range(S):
    if random.random() < 0.55: d.line([(0, y), (S, y)], fill=random.randint(100, 180))
for _ in range(260):  # short scratches across the grain
    x, y = random.uniform(0, S), random.uniform(0, S); d.line([(x, y), (x + random.uniform(6, 30), y + random.uniform(-4, 4))], fill=random.choice([90, 196]), width=1)
L = grime(L.filter(ImageFilter.GaussianBlur(0.5)), 46, r=(8, 30))
im = ramp_map(L, [(62, 64, 66), (84, 86, 90), (106, 108, 112), (128, 130, 134), (150, 152, 156), (172, 174, 176)], 0)
d = ImageDraw.Draw(im)
for _ in range(12):  # dried broth spots and the heat's straw tint
    x, y, r = random.randrange(S), random.randrange(S), random.randint(2, 5)
    d.ellipse([x - r, y - r * 0.7, x + r, y + r * 0.7], fill=random.choice([(110, 102, 88), (96, 90, 80), (124, 116, 100)]))
save(im, 'stainless')

# ---- shopping basket plastic: a moulded grid (rectangular slots 20 x 8 mm, 4 mm ribs), the inside seen through the slots
for name, ramp in (('basket_red', [(90, 18, 16), (140, 28, 24), (176, 40, 32), (204, 58, 44), (226, 86, 64)]),
                   ('basket_blue', [(18, 40, 86), (26, 62, 126), (40, 86, 160), (62, 110, 188), (96, 140, 210)])):
    L = Image.new('L', (S, S), 170); d = ImageDraw.Draw(L)
    for y in range(0, S, 7):
        off = 0 if (y // 7) % 2 == 0 else 6
        for x in range(-12 + off, S, 12): d.rectangle([x + 2, y + 2, x + 10, y + 4], fill=40)
    for y in range(0, S, 7): d.line([(0, y + 1), (S, y + 1)], fill=215)
    L = grime(L, 18)
    save(ramp_map(L, ramp, 0), name)

# ---- the cooler's lit header: an original maker on red enamel, the kana for "cold drinks", a white keyline
Q = Sheet(512, 128, 0xc8241e)
Q.rect(0, 0, 512, 6, 0xf4f0e4); Q.rect(0, 122, 512, 6, 0xf4f0e4)
Q.rect(10, 14, 492, 100, 0xb01e1a); Q.frame(10, 14, 492, 100, 0xf4f0e4, 2)
Q.text('KAWASEMI', 256, 50, 'ala', 4, 0xfbf8f2, anchor='mm', outline=[(2, 0x231c1a)])
Q.text('つめたい のみもの', 256, 96, 'dot', 2, 0xf6d23a, anchor='mm', outline=[(1, 0x231c1a)])
Q.image().save(os.path.join(OUT, 'fridge_sign.png'))

# ---- oden: the broth, daikon, boiled egg in its brown skin, konnyaku (grey, speckled), chikuwa (grilled tube)
material('broth', 'concrete_floor_worn_001', [(98, 60, 22), (122, 78, 30), (146, 98, 40), (170, 120, 56), (196, 150, 80)], 10, k=0.5, mid=150)
flat('daikon', [(176, 140, 84), (196, 162, 102), (214, 184, 124), (228, 204, 150), (238, 222, 176)], amt=12)
flat('oden_egg', [(118, 70, 30), (142, 90, 42), (166, 112, 58), (188, 136, 78), (206, 160, 100)], amt=10)
im = flat('konnyaku', [(64, 62, 60), (82, 80, 76), (100, 96, 92), (118, 114, 108), (136, 132, 124)], amt=10)
d = ImageDraw.Draw(im)
for _ in range(900): x, y = random.randrange(S), random.randrange(S); d.rectangle([x, y, x + 1, y + 1], fill=(40, 38, 36))
save(im, 'konnyaku')
flat('chikuwa', [(120, 70, 30), (158, 98, 46), (194, 134, 70), (222, 176, 112), (238, 214, 164)], amt=14)
# ---- the newspaper rack's green paint, the magazine stand's light oak
material('rack_green', 'green_metal_rust', [(30, 58, 40), (42, 80, 56), (58, 102, 72), (76, 124, 90), (98, 146, 110)], 26, k=0.35, mid=160)
material('oak', 'wood_table_001', [(122, 84, 48), (148, 106, 64), (172, 128, 82), (194, 150, 100), (212, 172, 122), (226, 192, 146)], 14, k=0.8, mid=150)
print('ok', sorted(f for f in os.listdir(OUT) if f.split('.')[0] in ('stainless', 'basket_red', 'basket_blue', 'fridge_sign', 'broth', 'daikon', 'oden_egg', 'konnyaku', 'chikuwa', 'rack_green', 'oak')))
