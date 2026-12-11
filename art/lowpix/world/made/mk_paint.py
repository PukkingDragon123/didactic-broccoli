"""Hand-painted pixel-art textures for Mikawa-ya's fixtures (mk_fixtures.py): the steel wall gondola, the till counter,
the glass-front sweets case, the dagashi island, the milk case, the jar shelf and the small things on the counter.

Photo-bashed (docs/LOWPOLY.md 4): a real CC0 Poly Haven photo per material (art/lowpix/photos/<id>/diff.jpg, credited in
CREDITS.md) is de-lit (its big light falloff divided out), painted over with wear (grime in soft blotches, chips down to
the primer, scratches, rub marks), then mapped onto a hand-picked 5-7 step ramp and cleaned with a mode filter, so it
reads as hand-painted pixel art in clean clusters (no per-pixel speckle). Planar UVs in metres: S = 512 px per metre
(the close-surface standard is 256 px/m, docs/ART.md). Print (price cards, keys, pack faces) is set in PixelSans at its
native 11 px em, never anti-aliased.
    python3 art/lowpix/world/made/mk_paint.py"""
import os, random, math
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps, ImageChops
H = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(H, '..', '..', '..', '..'))
OUT = os.path.join(H, 'mk_tex')
PH = os.path.join(ROOT, 'art', 'lowpix', 'photos')
PXS = os.path.join(ROOT, 'src', 'assets', 'fonts', 'PixelSans.ttf')
os.makedirs(OUT, exist_ok=True)
random.seed(1958)
S = 512


def mix(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def photo(pid, size=S, rot=0):
    im = Image.open(os.path.join(PH, pid, 'diff.jpg')).convert('L')
    if rot: im = im.rotate(rot, expand=True)
    im = im.resize((size, size), Image.LANCZOS)
    # de-light: divide out the big falloff, keep the grain
    low = im.filter(ImageFilter.GaussianBlur(size / 8))
    lo = low.tobytes(); m = sum(lo) / (size * size)
    px = bytes(min(255, int(a * m / max(8, b))) for a, b in zip(im.tobytes(), lo))
    im = Image.frombytes('L', im.size, px)
    return im


def stretch(im, lo=0.04, hi=0.96):
    """Spread the luminance over the full ramp (percentile stretch)."""
    h = sorted(im.tobytes()); n = len(h)
    a, b = h[int(n * lo)], h[int(n * hi)]
    return im.point(lambda v: max(0, min(255, int((v - a) * 255 / max(1, b - a)))))


def grime(L, amt=40, n=None, r=(10, 40), seed=None):
    """Soft darker blotches painted into the luminance layer (dirt where cloths don't reach)."""
    W, Hh = L.size
    lay = Image.new('L', L.size, 0); d = ImageDraw.Draw(lay)
    for _ in range(n or max(6, W * Hh // 14000)):
        x, y, rr = random.randrange(W), random.randrange(Hh), random.randint(*r)
        d.ellipse([x - rr, y - rr * 0.6, x + rr, y + rr * 0.6], fill=random.randint(amt // 2, amt))
    lay = lay.filter(ImageFilter.GaussianBlur(6))
    return ImageChops.subtract(L, lay)


def scratches(L, n=30, amt=50, light=True, horiz=True):
    d = ImageDraw.Draw(L)
    for _ in range(n):
        x, y = random.randrange(S), random.randrange(S)
        L2 = random.randint(10, 50)
        dx, dy = (L2, random.randint(-4, 4)) if horiz else (random.randint(-4, 4), L2)
        c = 255 if light else 0
        d.line([x, y, x + dx, y + dy], fill=c if random.random() < 0.5 else (amt if not light else 200), width=1)
    return L


def ramp_map(L, ramp, mode=3):
    """Luminance -> a hand-picked ramp (len(ramp) steps), then a mode filter so the clusters stay clean."""
    n = len(ramp)
    q = L.filter(ImageFilter.GaussianBlur(0.7)).point(lambda v: min(n - 1, v * n // 256))
    if mode: q = q.filter(ImageFilter.ModeFilter(mode))
    out = Image.new('RGB', L.size); po, pq = out.load(), q.load()
    for y in range(L.size[1]):
        for x in range(L.size[0]): po[x, y] = ramp[pq[x, y]]
    return out


def chips(im, n, cols, r=(2, 5), keep=None):
    """Paint chips knocked off the enamel (a darker rim round the primer / bare steel)."""
    d = ImageDraw.Draw(im)
    for _ in range(n):
        x, y = random.randrange(S), random.randrange(S)
        if keep and not keep(x, y): continue
        rr = random.randint(*r)
        pts = [(x + math.cos(a) * rr * random.uniform(0.5, 1.2), y + math.sin(a) * rr * random.uniform(0.4, 1.0)) for a in [k * math.pi / 3 for k in range(6)]]
        d.polygon(pts, fill=cols[0])
        if rr > 2: d.polygon([(px * 0.6 + x * 0.4, py * 0.6 + y * 0.4) for px, py in pts], fill=cols[1])
    return im


def save(im, name):
    im.save(os.path.join(OUT, name + '.png'))


def material(name, pid, ramp, grime_amt=40, scr=0, rot=0, contrast=(0.04, 0.96), chip=None, post=None, k=1.0, mid=128):
    L = stretch(photo(pid, rot=rot), *contrast)
    if k != 1.0 or mid != 128: L = L.point(lambda v: max(0, min(255, int(mid + (v - 128) * k))))  # enamel: a narrow spread
    L = grime(L, grime_amt)
    if scr: L = scratches(L, scr)
    im = ramp_map(L, ramp)
    if chip: im = chips(im, *chip)
    if post: im = post(im)
    save(im, name)
    return im


# ------------------------------------------------------------------ woods
WOOD_TOP = [(74, 46, 26), (102, 66, 38), (132, 90, 54), (160, 116, 72), (186, 142, 94), (208, 168, 118), (224, 190, 142)]
WOOD_CASE = [(70, 40, 22), (98, 60, 32), (124, 80, 44), (148, 100, 58), (170, 122, 74), (192, 144, 92), (210, 166, 112)]
WOOD_DARK = [(26, 14, 8), (42, 24, 14), (60, 36, 20), (80, 50, 30), (102, 66, 40), (124, 84, 54)]
PINE = [(118, 82, 48), (146, 106, 66), (172, 132, 86), (196, 158, 108), (216, 182, 132), (232, 204, 158)]
material('wood_top', 'wood_table_001', WOOD_TOP, 14, scr=30, rot=90, k=0.85, mid=150)        # the scrubbed counter top (grain along x)
material('wood_case', 'wood_cabinet_worn_long', WOOD_CASE, 26, rot=90, k=0.62, mid=136)      # varnished case wood (grain along x)
material('wood_case_v', 'wood_cabinet_worn_long', WOOD_CASE, 26, k=0.62, mid=136)            # the same, grain up (stiles, posts)
material('wood_dark', 'lacquered_cherry_wood', WOOD_DARK, 18, scr=20, k=0.8, mid=135)       # dark lacquered frames and mouldings
material('pine', 'plywood', PINE, 24)                                       # light shelf boards, tray bottoms

# ------------------------------------------------------------------ painted steel (enamel over grey primer, chips, rust)
MINT = [(62, 88, 80), (92, 124, 112), (122, 156, 140), (150, 182, 164), (174, 202, 184), (194, 218, 200), (212, 230, 214)]
CREAM = [(118, 108, 90), (160, 150, 128), (192, 182, 158), (214, 206, 184), (230, 224, 204), (242, 238, 222)]
CHROME = [(64, 68, 74), (98, 104, 110), (134, 140, 146), (170, 176, 182), (202, 206, 210), (228, 230, 234), (246, 248, 250)]
RED = [(84, 20, 18), (122, 30, 26), (160, 42, 34), (190, 58, 44), (214, 80, 60)]
material('steel_mint', 'green_metal_rust', MINT, 30, chip=(70, [(72, 70, 66), (128, 76, 46)]), k=0.32, mid=170)
material('steel_cream', 'green_metal_rust', CREAM, 20, chip=(26, [(96, 92, 86), (136, 84, 52)]), k=0.22, mid=184)
material('chrome', 'painted_metal_shutter', CHROME, 16, rot=0, k=0.5, mid=150)
material('enamel_red', 'green_metal_rust', RED, 20, chip=(18, [(70, 66, 62), (40, 36, 34)]), k=0.3, mid=150)
material('steel_dark', 'green_metal_rust', [(30, 32, 34), (44, 46, 50), (60, 62, 66), (78, 80, 84), (96, 98, 102)], 20, k=0.4, mid=130)

# the gondola's back: pegboard (有孔ボード) in the same mint enamel, a hole every 25 mm (12.8 px), drawn crisp
im = Image.open(os.path.join(OUT, 'steel_mint.png')).copy(); d = ImageDraw.Draw(im)
for y in range(6, S, 13):
    for x in range(6, S, 13):
        d.rectangle([x, y, x + 2, y + 2], fill=(40, 52, 48)); d.point((x + 2, y + 3), fill=(168, 196, 178))
save(im, 'pegboard')
# the uprights' slot column (a 32 mm wide face: 16 px; slots 2 x 8 px every 25 mm): u across 0..1 = the face width
im = Image.new('RGB', (64, S), MINT[4]); d = ImageDraw.Draw(im)
src = Image.open(os.path.join(OUT, 'steel_mint.png')).crop((0, 0, 64, S)); im.paste(src)
for y in range(4, S, 13):
    d.rectangle([28, y, 35, y + 7], fill=(30, 40, 36)); d.line([28, y + 8, 35, y + 8], fill=MINT[6])
save(im, 'upright')

# ------------------------------------------------------------------ price rail: a grey plastic channel, a clear cover, price cards
fnt = ImageFont.truetype(PXS, 11)
def rail(name, prices):
    W, Hh = 1024, 32  # 2 m of rail (u = x / 2) x its 30 mm face (v 0..1)
    im = Image.new('RGB', (W, Hh), (176, 180, 182)); d = ImageDraw.Draw(im); d.fontmode = '1'
    d.rectangle([0, 0, W, 2], fill=(214, 218, 220)); d.rectangle([0, Hh - 3, W, Hh], fill=(120, 124, 128))
    x = 18
    while x < W - 60:
        w = random.choice([44, 48, 52])
        card = random.choice([(250, 248, 238), (250, 248, 238), (252, 236, 120), (248, 214, 214)])
        d.rectangle([x, 5, x + w, Hh - 6], fill=card)
        d.rectangle([x, 5, x + w, 7], fill=(200, 40, 36) if card[2] > 200 else (60, 60, 60))
        t = random.choice(prices)
        d.text((x + 4, 10), t, font=fnt, fill=(30, 28, 26) if random.random() < 0.6 else (190, 30, 28))
        x += w + random.choice([60, 90, 120, 150])
    # the clear cover: a pale streak along it, some dust
    d.line([0, 9, W, 9], fill=None)
    im = Image.blend(im, Image.new('RGB', im.size, (232, 236, 238)), 0.08)
    save(im, name)
rail('rail', ['¥10', '¥20', '¥30', '¥50', '¥80', '¥100', '¥120', '¥150', '¥200', '¥350'])

# ------------------------------------------------------------------ small hard materials
def flat_paint(name, ramp, n=160, amt=24, chip=None):
    L = Image.new('L', (S, S), 150); d = ImageDraw.Draw(L)
    for _ in range(n):
        x, y = random.uniform(0, S), random.uniform(0, S)
        d.line([(x, y), (x + random.uniform(20, 90), y + random.uniform(-6, 6))], fill=random.randint(110, 200), width=random.choice([3, 4, 6]))
    L = grime(L.filter(ImageFilter.GaussianBlur(2)), amt)
    im = ramp_map(L, ramp)
    if chip: im = chips(im, *chip)
    save(im, name)
flat_paint('black', [(18, 18, 20), (28, 28, 30), (40, 40, 42), (54, 54, 56), (70, 70, 72)])
flat_paint('rubber', [(20, 20, 20), (30, 28, 28), (40, 38, 36), (50, 48, 46)])
flat_paint('brass', [(96, 70, 28), (138, 104, 44), (176, 140, 64), (204, 170, 90), (228, 204, 132)], chip=(10, [(86, 74, 50), (110, 96, 64)]))
flat_paint('iron', [(26, 24, 24), (38, 36, 34), (52, 48, 44), (68, 62, 56), (86, 78, 70)], chip=(30, [(110, 64, 36), (90, 52, 30)]))
flat_paint('paper', [(206, 200, 184), (224, 218, 202), (236, 232, 218), (246, 244, 234)], amt=10)
flat_paint('kraft', [(126, 92, 56), (150, 112, 70), (172, 134, 88), (190, 154, 106)], amt=18)
flat_paint('cloth_green', [(28, 60, 44), (38, 78, 56), (50, 96, 70), (64, 114, 84), (80, 132, 98)], amt=16)
flat_paint('glass_tint', [(118, 140, 140), (146, 168, 166), (172, 192, 190), (196, 214, 212), (220, 232, 230)], amt=8)

# the island's skirt: a faded red-and-cream striped cotton (stripes 64 mm, a hem band, soft fold shading comes from the model)
im = Image.new('RGB', (S, S), (238, 228, 204)); d = ImageDraw.Draw(im)
for x in range(0, S, 64): d.rectangle([x, 0, x + 31, S], fill=(196, 56, 46))
for x in range(0, S, 64): d.line([x + 33, 0, x + 33, S], fill=(214, 200, 176)); d.line([x + 62, 0, x + 62, S], fill=(214, 200, 176))
d.rectangle([0, S - 26, S, S - 20], fill=(150, 40, 34))
for _ in range(26):  # a few soft stains and fading where the sun from the door reaches
    x, y, r = random.randrange(S), random.randrange(S), random.randint(14, 40)
    lay = Image.new('L', (S, S), 0); ImageDraw.Draw(lay).ellipse([x - r, y - r * 0.6, x + r, y + r * 0.6], fill=random.randint(20, 40))
    im = Image.composite(Image.new('RGB', (S, S), (120, 90, 70)), im, lay.filter(ImageFilter.GaussianBlur(8)))
save(im.quantize(20, dither=Image.Dither.NONE).convert('RGB'), 'skirt')

# the milk case's cold interior: white enamel, a pale blue back with a fine louvre (cold air), a chrome trim
im = Image.open(os.path.join(OUT, 'steel_cream.png')).copy()
im = Image.blend(im, Image.new('RGB', im.size, (200, 224, 236)), 0.45); d = ImageDraw.Draw(im)
for y in range(0, S, 10): d.line([0, y, S, y], fill=(150, 176, 190)); d.line([0, y + 1, S, y + 1], fill=(226, 240, 246))
save(im, 'cold_back')
# the compressor grille: horizontal slats
im = Image.open(os.path.join(OUT, 'steel_dark.png')).copy(); d = ImageDraw.Draw(im)
for y in range(0, S, 12): d.rectangle([0, y, S, y + 5], fill=(14, 14, 16)); d.line([0, y + 6, S, y + 6], fill=(110, 112, 116))
save(im, 'grille')

# ------------------------------------------------------------------ the counter's small things (each has its own little sheet)
# calculator: a cream case, dark keys with white legends (PixelSans 11 px, crisp), an orange '=' and a green LCD window
im = Image.new('RGB', (256, 256), (214, 206, 186)); d = ImageDraw.Draw(im); d.fontmode = '1'
d.rectangle([0, 0, 255, 255], fill=(208, 200, 180))
d.rectangle([20, 20, 236, 64], fill=(54, 58, 52)); d.rectangle([28, 28, 228, 56], fill=(150, 168, 130))
d.text((150, 33), '1250', font=fnt, fill=(40, 48, 36))
keys = ['C', '%', '/', 'x', '7', '8', '9', '-', '4', '5', '6', '+', '1', '2', '3', '=', '0', '00', '.', 'M']
for i, k in enumerate(keys):
    cx, cy = 22 + (i % 4) * 54, 80 + (i // 4) * 34
    col = (214, 110, 40) if k == '=' else (60, 60, 64) if k not in ('C', 'M') else (170, 50, 40)
    d.rectangle([cx, cy, cx + 44, cy + 26], fill=col); d.line([cx, cy + 26, cx + 44, cy + 26], fill=(24, 24, 26))
    d.text((cx + 22 - len(k) * 3, cy + 7), k, font=fnt, fill=(244, 242, 236))
im = Image.blend(im, Image.new('RGB', im.size, (120, 100, 80)), 0.04)
save(im, 'calc')
# receipt slips: thermal-white paper, PixelSans lines in faded grey, the shop's name
im = Image.new('RGB', (256, 256), (238, 236, 228)); d = ImageDraw.Draw(im); d.fontmode = '1'
for c in range(4):
    x0 = c * 64
    d.text((x0 + 6, 6), 'MIKAWAYA', font=fnt, fill=(70, 70, 72))
    for r in range(9):
        y = 24 + r * 12
        d.text((x0 + 6, y), random.choice(['GUM', 'RAMUNE', 'MILK', 'BREAD', 'CANDY', 'TUBE', 'SNACK']), font=fnt, fill=(110, 110, 112))
        d.text((x0 + 40, y), str(random.choice([10, 30, 50, 80, 120])), font=fnt, fill=(110, 110, 112))
    d.text((x0 + 6, 140), 'TOTAL', font=fnt, fill=(60, 60, 62))
    d.line([x0 + 62, 0, x0 + 62, 255], fill=(214, 210, 200))
save(im, 'receipt')
# the rubber-band ball: bands wound every way (red, tan, yellow, green), a hard little highlight band on each
im = Image.new('RGB', (256, 256), (150, 110, 70)); d = ImageDraw.Draw(im)
BC = [(184, 52, 44), (214, 170, 96), (220, 190, 60), (96, 140, 70), (150, 110, 70), (200, 90, 60)]
for _ in range(90):
    y = random.uniform(-20, 276); a = random.uniform(-0.6, 0.6); c = random.choice(BC); w = random.choice([6, 7, 8])
    pts = [(x, y + math.tan(a) * x + math.sin(x / 30) * 4) for x in range(-10, 270, 10)]
    d.line(pts, fill=mix(c, (0, 0, 0), 0.35), width=w + 2); d.line(pts, fill=c, width=w); d.line([(p[0], p[1] - w // 3) for p in pts], fill=mix(c, (255, 255, 255), 0.35), width=1)
save(im, 'bands')
# the tissue box: a pale blue carton, a white band of sea-wave pattern? (no: plain printed band and the maker's name)
im = Image.new('RGB', (256, 256), (176, 206, 222)); d = ImageDraw.Draw(im); d.fontmode = '1'
d.rectangle([0, 96, 255, 160], fill=(246, 246, 240))
d.text((80, 112), 'KOMACHI', font=fnt, fill=(60, 100, 150)); d.text((70, 130), 'SOFT TISSUE 200', font=fnt, fill=(110, 130, 150))
for x in range(0, 256, 16): d.line([x, 96, x + 8, 92], fill=(140, 176, 200))
save(im, 'tissue_box')
flat_paint('tissue', [(222, 222, 218), (236, 236, 232), (246, 246, 242), (252, 252, 250)], amt=6)
# the bell's nickel dome and the spike's steel are 'chrome'; the spike's base is 'iron'
# ------------------------------------------------------------------ cigarette packs: original makes, flat printed faces
# 8 pack faces (64 x 96 px each) in a 512 x 96 strip, set in PixelSans; the 'kinen' and 'tabako' signs elsewhere stay
PACKS = [('KIRI', (236, 232, 220), (40, 70, 140)), ('HIBARI', (40, 70, 60), (230, 210, 140)), ('NAMI', (30, 60, 120), (240, 240, 236)),
         ('TSUBAME', (200, 40, 36), (250, 244, 230)), ('KAZE', (238, 226, 190), (150, 40, 40)), ('AOI', (120, 170, 200), (250, 250, 250)),
         ('KOHAKU', (180, 120, 40), (250, 240, 210)), ('YAMA', (60, 60, 64), (220, 190, 90))]
im = Image.new('RGB', (512, 96), (0, 0, 0)); d = ImageDraw.Draw(im); d.fontmode = '1'
for i, (nm, bg, fg) in enumerate(PACKS):
    x0 = i * 64
    d.rectangle([x0, 0, x0 + 63, 95], fill=bg)
    d.rectangle([x0, 0, x0 + 63, 10], fill=mix(bg, (255, 255, 255), 0.5))          # the foil top
    d.rectangle([x0 + 6, 30, x0 + 57, 33], fill=fg)
    w = d.textlength(nm, font=fnt); d.text((x0 + 32 - w / 2, 40), nm, font=fnt, fill=fg)
    d.rectangle([x0 + 6, 56, x0 + 57, 57], fill=fg)
    d.rectangle([x0 + 4, 74, x0 + 59, 90], fill=(244, 242, 234)); d.text((x0 + 8, 77), '20', font=fnt, fill=(60, 60, 60))
save(im, 'packs')
print('ok', sorted(os.listdir(OUT)))
# glass sweet jars: boiled sweets and wrapped candies seen through the glass (round drops with a hard highlight, a few
# twist wrappers), the glass's vertical shine streaks, and the clear neck band at the top (v ~ 0.78..1 of a 0.24 m jar)
random.seed(77)
im = Image.new('RGB', (S, S), (210, 222, 218)); d = ImageDraw.Draw(im)
SW = [(196, 64, 52), (226, 184, 82), (128, 168, 96), (220, 146, 160), (236, 228, 214), (150, 104, 150), (222, 130, 66), (170, 110, 70)]
for _ in range(2600):
    x, y, r = random.uniform(0, S), random.uniform(S * 0.24, S), random.uniform(4, 6.5)
    c = random.choice(SW)
    d.ellipse([x - r, y - r * 0.8, x + r, y + r * 0.8], fill=mix(c, (0, 0, 0), 0.25)); d.ellipse([x - r + 2, y - r * 0.8 + 1, x + r - 2, y + r * 0.8 - 2], fill=c)
    d.rectangle([x - r * 0.4, y - r * 0.5, x - r * 0.4 + 2, y - r * 0.5 + 1], fill=mix(c, (255, 255, 255), 0.7))
d.rectangle([0, 0, S, int(S * 0.2)], fill=(200, 216, 214))   # the empty glass above the sweets
for x in range(0, S, 128): d.rectangle([x + 20, 0, x + 26, S], fill=(236, 244, 242)); d.rectangle([x + 30, 0, x + 31, S], fill=(226, 238, 236))
save(im, 'jar_candy')
print('jar ok')

# ------------------------------------------------------------------ fixtures for other places (sweep_fixtures.py): the
# station's embankment fence and kerb, its poster frames and sign hangers, the Kaikan's blade-sign case, room #102's
# kitchen cupboard and frosted window
random.seed(2026)
material('concrete', 'concrete_floor_worn_001', [(92, 90, 84), (116, 114, 106), (138, 136, 128), (158, 156, 148), (178, 176, 168), (196, 194, 186)], 30, k=0.6, mid=140)
material('fence_green', 'green_metal_rust', [(44, 56, 48), (62, 76, 66), (80, 96, 84), (100, 116, 104), (122, 138, 126)], 22, chip=(40, [(110, 70, 44), (84, 56, 40)]), k=0.35, mid=140)
material('alu', 'painted_metal_shutter', [(112, 116, 120), (140, 144, 148), (164, 168, 172), (186, 190, 194), (204, 208, 212), (222, 224, 228)], 10, k=0.35, mid=150)
material('case_grey', 'rusty_painted_metal', [(50, 54, 60), (68, 72, 78), (86, 90, 96), (106, 110, 116), (128, 132, 138)], 24, chip=(24, [(96, 64, 44), (40, 40, 42)]), k=0.4, mid=135)
material('cupboard', 'plywood', [(200, 190, 164), (216, 208, 184), (228, 222, 202), (238, 233, 216), (246, 243, 230)], 12, rot=90, k=0.28, mid=176)
# patterned (kasumi) glass, lit from outside: a fine stepped wash with the pattern's diamonds and glints, hand-pixelled
im = Image.new('RGB', (S, S)); d = ImageDraw.Draw(im)
GL = [(214, 210, 198), (226, 222, 210), (236, 232, 220), (244, 240, 230)]
for y in range(S):
    for x in range(S):
        c = GL[((x // 6 + y // 6) % 2) + (1 if (x * 7 + y * 13) % 29 < 9 else 0)]
        if (x + y) % 12 == 0 or (x - y) % 12 == 0: c = GL[0]
        if (x * 31 + y * 17) % 97 == 0: c = (250, 248, 242)
        im.putpixel((x, y), c)
save(im, 'glass_pattern')
print('sweep ok')

# corrugated cardboard (kraft liner over flutes: faint vertical flute lines, scuffs, dents, a water stain) and packing tape
random.seed(2027)
L = Image.new('L', (S, S), 150); d = ImageDraw.Draw(L)
for x in range(0, S, 6): d.line([x, 0, x, S], fill=158); d.line([x + 3, 0, x + 3, S], fill=144)
for _ in range(120):
    x, y = random.uniform(0, S), random.uniform(0, S)
    d.line([(x, y), (x + random.uniform(-30, 30), y + random.uniform(10, 60))], fill=random.randint(120, 185), width=random.choice([2, 3, 5]))
L = grime(L.filter(ImageFilter.GaussianBlur(1.2)), 30)
L = scratches(L, 24, 40)
save(ramp_map(L, [(112, 78, 44), (138, 100, 60), (160, 120, 76), (180, 140, 92), (198, 160, 110), (214, 180, 132)]), 'cardboard')
flat_paint('tape', [(150, 112, 62), (176, 136, 82), (196, 158, 102), (214, 180, 126), (228, 200, 150)], n=220, amt=10)
print('boxes ok')

# ------------------------------------------------------------------ sweep round 2: room #102's fridge, Mikawa-ya's
# mechanical register (number flags, round keys), the taxi stand's sign post
random.seed(2028)
# the fridge's enamel: a pale Showa aqua, gone a touch creamy, chips down to the grey primer and a little rust round them,
# rub marks by the handles, fine scratches (the door faces are 0.66 m: the 1 m repeat never shows twice on one face)
AQUA = [(92, 136, 128), (118, 160, 150), (142, 182, 170), (164, 200, 188), (182, 214, 200), (198, 226, 212), (214, 236, 224)]
material('fridge_enamel', 'green_metal_rust', AQUA, 22, scr=26, chip=(34, [(96, 100, 98), (128, 82, 50)], (2, 5)), k=0.3, mid=164)
flat_paint('gasket', [(26, 26, 28), (36, 36, 38), (48, 48, 50), (62, 62, 64)], amt=12)
# celluloid key caps: ivory with a faint yellowing, the black rims are their own ring
flat_paint('keycap', [(196, 186, 160), (214, 206, 182), (228, 222, 202), (238, 234, 218)], amt=10)
# the register's number flags: four enamel tabs (32 x 32 px each = one tab face), a red '¥' and black figures in PixelSans
# at 2x, crisp (the tab is 3 cm, so 1067 px/m), a thin black border
im = Image.new('RGB', (128, 32), (240, 236, 224)); d = ImageDraw.Draw(im); d.fontmode = '1'
f2 = ImageFont.truetype(PXS, 22)
for i, ch in enumerate(['¥', '1', '2', '0']):
    x0 = i * 32
    d.rectangle([x0, 0, x0 + 31, 31], outline=(30, 28, 26))
    d.rectangle([x0 + 1, 1, x0 + 30, 2], fill=(252, 250, 244))
    w = d.textlength(ch, font=f2)
    d.text((x0 + 16 - int(w) // 2, 3), ch, font=f2, fill=(178, 34, 30) if ch == '¥' else (26, 24, 22))
save(im, 'reg_flags')
# the register's cast brass: a worn plate photo on a brass ramp, tarnish in soft patches, fine polish scratches
material('reg_brass', 'green_metal_rust', [(92, 64, 26), (124, 90, 38), (156, 118, 52), (186, 148, 70), (210, 176, 96), (230, 202, 130), (244, 224, 168)], 26, scr=40, k=0.4, mid=160)
print('round2 ok')
