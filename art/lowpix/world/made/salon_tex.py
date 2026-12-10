# Hand-painted pixel-art textures for the beauty salon's own models (art/lowpix/world/made/salon.py): the Glass Slipper
# salon in the dressing room (src/dressing/salon.js). Every texture is drawn texel by texel in fixed palette ramps (hard
# pixels, no anti-aliasing, no speckle noise): long lacquer brush streaks with a few chips, stepped chrome and brass
# reflections, milk-glass bulbs, the mirror's painted fallback glass, the rug's medallion, the bottle labels in a pixel font.
# The wood comes from the house's own HD rosewood (public/textures/hd/woodDark.webp, 256 px/m) so the density matches.
# Run: python3 art/lowpix/world/made/salon_tex.py   (writes art/lowpix/world/made/salon_tex/*.png)
import os, math, random
from PIL import Image, ImageDraw, ImageFont

H = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(H, 'salon_tex')
ROOT = os.path.abspath(os.path.join(H, '..', '..', '..', '..'))
os.makedirs(OUT, exist_ok=True)
random.seed(1972)

def rgb(h):
    h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
def ramp(*hs): return [rgb(h) for h in hs]

RAMPS = {
    'cream': ramp('#5e4a40', '#a8907a', '#d8c4a8', '#ecdcc0', '#f8eed8', '#fffaee'),
    'pink': ramp('#4e1c2e', '#8e3c58', '#c86a86', '#e293a8', '#f3b9c6', '#ffe2e8'),
    'plum': ramp('#1e0e1c', '#3a1a34', '#5a2a50', '#7a3e6c', '#9a5a88', '#c08aae'),
    'mint': ramp('#20423c', '#3e786a', '#6aaa96', '#94cdb8', '#bde6d6', '#e6fbf2'),
    'gold': ramp('#3e260c', '#74501a', '#a87a26', '#d6a63e', '#f2d070', '#fff2c0'),
    'chrome': ramp('#22242c', '#4c505c', '#8a909c', '#bcc2cc', '#e2e6ec', '#ffffff'),
    'steel': ramp('#1c1e24', '#3a3e48', '#62687a', '#8c94a4', '#b4bcca', '#e4e8f0'),
    'red': ramp('#30080e', '#5e1420', '#922434', '#c03a48', '#e0646c', '#ffa4a0'),
    'ink': ramp('#100c10', '#1e1820', '#2e2630', '#403640', '#564a56', '#6e626e'),
}

def save(im, name):
    im.save(os.path.join(OUT, name + '.png')); print('wrote', name)

def lacquer(name, R, size=256, streaks=22, chips=14, seed=0):
    """Tileable lacquer: a mid tone with long horizontal brush streaks (one tone up or down, wavy edges that wrap), a few
    lighter flecks riding the streaks and small chips of the dark undercoat."""
    rnd = random.Random(seed or hash(name) & 0xffff)
    im = Image.new('RGB', (size, size), R[3]); px = im.load()
    for _ in range(streaks):
        y0 = rnd.randrange(size); hgt = rnd.choice([2, 2, 3, 3, 4, 5]); tone = rnd.choice([2, 4, 4, 2, 4])
        x0 = rnd.randrange(size); ln = rnd.randrange(size // 3, size)
        per = rnd.choice([size // 4, size // 2, size]); amp = rnd.choice([0, 1, 1, 2])
        for i in range(ln):
            x = (x0 + i) % size
            taper = min(i, ln - i)
            hh = hgt if taper > 10 else max(1, hgt - (10 - taper) // 4)
            dy = round(amp * math.sin(2 * math.pi * x / per))
            for k in range(hh): px[x, (y0 + dy + k) % size] = R[tone]
    for _ in range(streaks // 2):  # flecks of the light tone along a few streak tops
        y = rnd.randrange(size); x0 = rnd.randrange(size); ln = rnd.randrange(6, 30)
        for i in range(ln): px[(x0 + i) % size, y] = R[5] if i % 7 else R[4]
    for _ in range(chips):
        x, y = rnd.randrange(size), rnd.randrange(size); w, h = rnd.choice([(2, 1), (2, 2), (3, 2), (1, 2), (4, 2)])
        for i in range(w):
            for j in range(h): px[(x + i) % size, (y + j) % size] = R[1] if (i + j) % 3 else R[2]
        px[(x + w) % size, (y) % size] = R[5]
    save(im, name); return im

def metal(name, R, size=128, horizontal=True, seed=0):
    """Stepped reflections (chrome / brass): bands of the ramp from dark to bright and back, hard steps, a thin bright
    line at each sky band, plus a few short scuffs. Bands run along u (horizontal) so a lathe's sides read as turned metal."""
    rnd = random.Random(seed or hash(name) & 0xffff)
    im = Image.new('RGB', (size, size), R[3]); px = im.load()
    seq = [2, 3, 4, 5, 4, 3, 2, 1, 0, 1, 2, 3, 3, 4, 5, 5, 4, 2, 1, 1, 2, 3]
    rows = []
    while len(rows) < size:
        for t in seq: rows += [t] * rnd.choice([3, 4, 5, 6, 8])
    rows = rows[:size]
    for y in range(size):
        for x in range(size):
            t = rows[y] if horizontal else rows[x]
            px[x, y] = R[t]
    for _ in range(size // 8):
        x, y = rnd.randrange(size), rnd.randrange(size); ln = rnd.randrange(3, 10)
        for i in range(ln):
            X, Y = ((x + i) % size, y) if horizontal else (x, (y + i) % size)
            px[X, Y] = R[5] if rnd.random() < 0.5 else R[1]
    save(im, name); return im

# ---- lacquers, plastics, metals
lacquer('lacquer_cream', RAMPS['cream'], seed=11)
lacquer('lacquer_pink', RAMPS['pink'], seed=12)
lacquer('plastic_mint', RAMPS['mint'], streaks=14, chips=6, seed=13)
lacquer('lacquer_red', RAMPS['red'], size=128, streaks=10, chips=4, seed=14)
lacquer('lacquer_plum', RAMPS['plum'], seed=15)
lacquer('dark_inner', RAMPS['ink'], size=128, streaks=8, chips=0, seed=16)
metal('chrome', RAMPS['chrome'], seed=21)
metal('gold', RAMPS['gold'], seed=22)
metal('steel', RAMPS['steel'], size=128, seed=23)
metal('steel2', RAMPS['steel'], size=128, seed=24)

# ---- rosewood from the house HD wood (256 px/m): a 512 px (2 m) square, pulled a little redder for rosewood
wd = Image.open(os.path.join(ROOT, 'public/textures/hd/woodDark.webp')).convert('RGB')
r, g, b = wd.split()
wd = Image.merge('RGB', (r.point(lambda v: min(255, int(v * 1.08 + 4))), g.point(lambda v: int(v * 0.9)), b.point(lambda v: int(v * 0.9))))
save(wd, 'rosewood')

# ---- milk-glass bulb: warm white with a soft stepped hot core toward the top (lit from inside; the game adds emissive)
R = ramp('#d8c4a0', '#efdcbc', '#fbeed4', '#fff7e6', '#fffcf4', '#ffffff')
im = Image.new('RGB', (64, 64), R[2]); px = im.load()
for y in range(64):
    for x in range(64):
        d = abs(y - 22) / 26
        t = 5 if d < 0.18 else 4 if d < 0.36 else 3 if d < 0.6 else 2 if d < 0.85 else 1
        px[x, y] = R[t]
save(im, 'bulb')

# ---- the mirror's painted glass (shown only where live reflections are off): the salon seen in the glass, soft blocks
# of the room's colours (cream walls, the mint dado, the pink-checked floor) under two diagonal sheen bands
W, Hh = 256, 192
im = Image.new('RGB', (W, Hh), rgb('#c9c3c4')); d = ImageDraw.Draw(im)
d.rectangle([0, 0, W, 70], fill=rgb('#d8cfc8'))            # the far wall
d.rectangle([0, 70, W, 118], fill=rgb('#9cc4b6'))          # mint dado
d.rectangle([0, 118, W, Hh], fill=rgb('#d6b4bc'))          # floor
for i in range(0, W, 24): d.rectangle([i, 118, i + 11, Hh], fill=rgb('#c49aa6'))
d.rectangle([150, 20, 210, 118], fill=rgb('#a6a8b2'))      # the window to the lane
d.rectangle([156, 26, 204, 112], fill=rgb('#c8d2da'))
d.rectangle([30, 40, 80, 118], fill=rgb('#7a5a58'))        # a cabinet
sheen = rgb('#f0f2f6'); sheen2 = rgb('#e2e6ec')
for k in range(-Hh, W, 1):
    pass
d.polygon([(40, 0), (70, 0), (10, Hh), (-20, Hh)], fill=sheen2)
d.polygon([(84, 0), (96, 0), (66, Hh), (54, Hh)], fill=sheen)
d.polygon([(190, 0), (230, 0), (200, Hh), (160, Hh)], fill=sheen2)
im = im.quantize(colors=14, dither=Image.Dither.NONE).convert('RGB')
save(im, 'glass')

# ---- the signboard's face: dark plum lacquer (the lettering is drawn live in the game)
lacquer('sign_face', RAMPS['plum'], size=256, streaks=18, chips=4, seed=31)

# ---- tortoiseshell (the comb): amber with dark blotches, hand-placed as polygons
R = ramp('#2a1408', '#58280e', '#8a4416', '#b86a24', '#e09a40', '#f6c674')
im = Image.new('RGB', (128, 128), R[3]); d = ImageDraw.Draw(im)
rnd = random.Random(41)
for _ in range(26):
    x, y = rnd.randrange(128), rnd.randrange(128); rr = rnd.randrange(4, 14)
    pts = [(x + rr * math.cos(a) * (0.6 + rnd.random() * 0.6), y + rr * 0.7 * math.sin(a) * (0.6 + rnd.random() * 0.6)) for a in [i * math.pi / 4 for i in range(8)]]
    d.polygon(pts, fill=R[rnd.choice([0, 1, 1, 2])])
for _ in range(10):
    x, y = rnd.randrange(128), rnd.randrange(128); d.rectangle([x, y, x + rnd.randrange(3, 9), y], fill=R[5])
save(im, 'tortoise')

# ---- bristles: a stepped dome of soft goat hair, dark tips
R = ramp('#2a1c14', '#4a3222', '#7a563a', '#a8805a', '#ccaa84', '#ecd8bc')
im = Image.new('RGB', (64, 64), R[3]); px = im.load()
for x in range(64):
    tip = 10 + (x * 7) % 5
    for y in range(64):
        t = 0 if y < tip - 4 else 1 if y < tip else 3 if (x + y // 3) % 4 else 4
        if y > 52: t = 2
        px[x, y] = R[t]
save(im, 'bristle')

# ---- the rug: a round Shōwa wool rug, 1.9 m, burgundy field, gold scallop border, a cream and teal medallion
S = 512; C = S / 2
rug = Image.new('RGB', (S, S), rgb('#5a1a26')); d = ImageDraw.Draw(rug)
P = {'deep': rgb('#3e0e1a'), 'field': rgb('#6e2232'), 'field2': rgb('#84303e'), 'gold': rgb('#d6a640'), 'gold2': rgb('#a8782a'),
     'cream': rgb('#f0e2c2'), 'teal': rgb('#2e7470'), 'teal2': rgb('#4ea294'), 'rose': rgb('#d8788a'), 'ink': rgb('#26080e')}
def ring(r0, r1, col): d.ellipse([C - r1, C - r1, C + r1, C + r1], fill=col); d.ellipse([C - r0, C - r0, C + r0, C + r0], fill=None)
def disc(r, col): d.ellipse([C - r, C - r, C + r, C + r], fill=col)
def polar(r, a): return (C + r * math.cos(a), C + r * math.sin(a))
disc(255, P['deep']); disc(247, P['gold2']); disc(243, P['gold'])
disc(236, P['deep'])
# a ring of scallops
for i in range(40):
    a = i * 2 * math.pi / 40
    x, y = polar(222, a); d.ellipse([x - 13, y - 13, x + 13, y + 13], fill=P['gold'])
    x, y = polar(224, a); d.ellipse([x - 8, y - 8, x + 8, y + 8], fill=P['cream'])
    x, y = polar(226, a); d.ellipse([x - 3, y - 3, x + 3, y + 3], fill=P['rose'])
disc(206, P['ink']); disc(203, P['field'])
# the field: a polar lattice of little four-petal flowers
for ri, rr in enumerate([180, 152, 124]):
    n = [36, 30, 24][ri]
    for i in range(n):
        a = (i + 0.5 * (ri % 2)) * 2 * math.pi / n
        x, y = polar(rr, a)
        for k in range(4):
            b = a + k * math.pi / 2
            px_, py_ = x + 5 * math.cos(b), y + 5 * math.sin(b)
            d.ellipse([px_ - 3, py_ - 3, px_ + 3, py_ + 3], fill=P['rose'] if ri != 1 else P['teal2'])
        d.rectangle([x - 1, y - 1, x + 1, y + 1], fill=P['gold'])
    # a fine dotted ring between rows
    for i in range(n * 3):
        x, y = polar(rr - 14, i * 2 * math.pi / (n * 3)); d.rectangle([x, y, x + 1, y + 1], fill=P['field2'])
# the medallion: an eight-petal star in cream, teal and gold
disc(100, P['ink']); disc(97, P['gold2']); disc(93, P['deep'])
for k in range(8):
    a = k * math.pi / 4
    pts = [polar(18, a - 0.38), polar(88, a - 0.12), polar(92, a), polar(88, a + 0.12), polar(18, a + 0.38)]
    d.polygon(pts, fill=P['cream'])
    pts = [polar(26, a - 0.2), polar(72, a - 0.06), polar(76, a), polar(72, a + 0.06), polar(26, a + 0.2)]
    d.polygon(pts, fill=P['teal'])
    x, y = polar(60, a + math.pi / 8); d.ellipse([x - 7, y - 7, x + 7, y + 7], fill=P['rose']); d.ellipse([x - 3, y - 3, x + 3, y + 3], fill=P['gold'])
disc(24, P['gold']); disc(18, P['gold2']); disc(12, P['rose']); disc(5, P['cream'])
# wool wear: a few short darker strokes across the field (no noise)
rnd = random.Random(51)
for _ in range(60):
    a = rnd.random() * 2 * math.pi; rr = rnd.uniform(110, 200); x, y = polar(rr, a)
    d.line([x, y, x + rnd.randint(2, 6), y + rnd.randint(-1, 1)], fill=P['field2'] if rnd.random() < 0.6 else P['deep'])
save(rug, 'rug')

# ---- bottles: one 256 px atlas, a column per bottle (glass / plastic body with a label band), caps at the bottom
FONT = '/mnt/skills/examples/canvas-design/canvas-fonts/PixelifySans-Medium.ttf'
font = ImageFont.truetype(FONT, 16) if os.path.exists(FONT) else None
bt = Image.new('RGB', (256, 256), (0, 0, 0)); d = ImageDraw.Draw(bt); d.fontmode = '1'
cols = [  # body ramp, label bg, label ink, word
    (ramp('#3a1c08', '#6a3410', '#9a5418', '#c47c2c', '#e6a858', '#fbd89a'), rgb('#f2e6cc'), rgb('#6a1a1a'), 'TONIC'),
    (RAMPS['pink'], rgb('#fff4f0'), rgb('#8e3c58'), 'SILK'),
    (ramp('#0c2a1a', '#1a4a30', '#2a6e48', '#3e9464', '#6cbc8a', '#b8e6c4'), rgb('#f4ecd6'), rgb('#1a4a30'), 'OIL'),
    (ramp('#3a3e58', '#5a6088', '#8a90b8', '#b4bad8', '#d8dcf0', '#f6f8ff'), rgb('#2a2240'), rgb('#f2d070'), 'No.9'),
]
for i, (R, lab, ink, word) in enumerate(cols):
    x0 = i * 64
    for y in range(256):
        for x in range(64):
            t = [1, 2, 3, 4, 3, 3, 2, 2][(x * 8) // 64]
            bt.putpixel((x0 + x, y), R[t])
    for x in range(64):  # a bright edge glint down the body
        if (x * 8) // 64 == 3: [bt.putpixel((x0 + x, y), R[5]) for y in range(0, 200, 1) if (y // 6) % 3 == 0]
    d.rectangle([x0, 96, x0 + 63, 150], fill=lab)
    d.rectangle([x0, 98, x0 + 63, 99], fill=ink); d.rectangle([x0, 147, x0 + 63, 148], fill=ink)
    if font:
        w = d.textlength(word, font=font); d.text((x0 + 32 - w / 2, 112), word, font=font, fill=ink)
# caps / lids strip: gold, black, chrome, pink
for i, R in enumerate([RAMPS['gold'], RAMPS['ink'], RAMPS['chrome'], RAMPS['pink']]):
    for y in range(200, 256):
        for x in range(i * 64, i * 64 + 64):
            bt.putpixel((x, y), R[[1, 2, 3, 4, 5, 4, 3, 2][((x - i * 64) * 8) // 64]])
save(bt, 'bottles')

# ---- the wardrobe rooms' pieces (head forms, rails): a natural linen canvas for the milliner's head forms, woven texel
# by texel: over-and-under threads two texels wide (lit top, shaded under), a few thicker slub threads running across,
# and a little stain where hands lift them (no noise: every texel belongs to a thread)
def linen(name, R, size=256, seed=0):
    rnd = random.Random(seed)
    im = Image.new('RGB', (size, size), R[3]); px = im.load()
    slub_rows = set(rnd.sample(range(0, size, 2), size // 14))
    slub_cols = set(rnd.sample(range(0, size, 2), size // 18))
    for y in range(size):
        for x in range(size):
            cx, cy = x // 2, y // 2
            over = (cx + cy) % 2 == 0           # the weft over the warp here (a plain weave)
            sub = (y % 2) if over else (x % 2)  # which texel of the thread: its lit side or its shaded one
            t = 4 if sub == 0 else 3
            if not over: t -= 1
            if (y - y % 2) in slub_rows and over: t = min(5, t + 1)
            if (x - x % 2) in slub_cols and not over: t = max(1, t - 1)
            px[x, y] = R[t]
    # two soft handling marks (stepped, one tone down), wrapped
    for _ in range(2):
        cx, cy, r = rnd.randrange(size), rnd.randrange(size), rnd.randrange(10, 22)
        for y in range(-r, r + 1):
            for x in range(-r, r + 1):
                if x * x + y * y <= r * r and ((x + y) % 2 == 0):
                    X, Y = (cx + x) % size, (cy + y) % size
                    c = px[X, Y]; i = R.index(c) if c in R else 3
                    px[X, Y] = R[max(1, i - 1)]
    save(im, name)

linen('linen', ramp('#4e463e', '#7e7468', '#a89c8a', '#c8bca6', '#ddd2bc', '#efe6d2'), seed=41)
# brass tubing (rails, uprights): the reflection bands run along the tube, not round it
metal('gold_tube', RAMPS['gold'], size=128, horizontal=False, seed=42)

# ---- phase 2: the hair book, the dye rack, the chair's vials and compacts, the build room's scale and height rule,
# the coat stand, garment bags, shoe boxes, the cheval glass. Small print in PixelSans at its native 11 px (or 22 px),
# hard pixels, no anti-aliasing.
PS = os.path.join(ROOT, 'src/assets/fonts/PixelSans.ttf')
ps11 = ImageFont.truetype(PS, 11); ps22 = ImageFont.truetype(PS, 22)

# the book's cloth covers: a plum book cloth (the linen weave in plum), and the page edges: a stack of cream leaves
linen('cloth_plum', ramp('#1c0c1a', '#34162e', '#4e2246', '#66305c', '#7e4272', '#9a5a8a'), seed=61)
im = Image.new('RGB', (128, 128), rgb('#efe4cc')); px = im.load(); rnd = random.Random(62)
PG = ramp('#8a7a62', '#b8a888', '#d6c8aa', '#e8dcc2', '#f4ead4', '#fffaee')
for y in range(128):
    t = rnd.choice([3, 4, 4, 4, 5, 3, 2]) if y % 2 == 0 else 3
    for x in range(128): px[x, y] = PG[t]
for _ in range(10):  # a few leaves standing a texel proud, darker on the fore-edge
    y = rnd.randrange(0, 128, 2)
    for x in range(128): px[x, y] = PG[1 if x % 16 else 2]
save(im, 'paper_block')

# a scale dial: cream enamel face, ticks round 300 degrees (0 to 150 kg, a tick a kilo, a long one every ten with its
# number), a red band past 100, the maker's name; the needle is a part of its own
def dial(name):
    S = 256; C = S / 2
    im = Image.new('RGB', (S, S), rgb('#f4ead4')); d = ImageDraw.Draw(im); d.fontmode = '1'
    d.ellipse([2, 2, S - 3, S - 3], fill=rgb('#f8f0dc'), outline=rgb('#c8b896'))
    a0, a1 = math.radians(120), math.radians(420)
    for kg in range(0, 151):
        a = a0 + (a1 - a0) * kg / 150
        r1 = 118; r0 = 100 if kg % 10 == 0 else 108 if kg % 5 == 0 else 112
        col = rgb('#b82a2a') if kg > 100 else rgb('#2a1e1e')
        d.line([C + r0 * math.cos(a), C + r0 * math.sin(a), C + r1 * math.cos(a), C + r1 * math.sin(a)], fill=col, width=2 if kg % 10 == 0 else 1)
        if kg % 10 == 0:
            s = str(kg); w = d.textlength(s, font=ps11)
            x, y = C + 86 * math.cos(a), C + 86 * math.sin(a)
            d.text((round(x - w / 2), round(y - 7)), s, font=ps11, fill=col)
    for kg in range(100, 151):  # the red band
        a = a0 + (a1 - a0) * kg / 150
        d.line([C + 119 * math.cos(a), C + 119 * math.sin(a), C + 123 * math.cos(a), C + 123 * math.sin(a)], fill=rgb('#c83a3a'), width=2)
    for word, y in (('GLASS SLIPPER', 150), ('kg', 168)):
        w = d.textlength(word, font=ps11); d.text((round(C - w / 2), y), word, font=ps11, fill=rgb('#5a2a50'))
    d.ellipse([C - 10, C - 10, C + 10, C + 10], fill=rgb('#3a2e2e'))
    save(im, name)
dial('dial')

# the height rule: a cream enamel strip, 0.8 m to 2.0 m over 1024 texels (a tick a centimetre, longer every five, a
# number every ten), a plum edge line
im = Image.new('RGB', (96, 1024), rgb('#f4ead4')); d = ImageDraw.Draw(im); d.fontmode = '1'
for x in range(96):
    for y in range(1024):
        if (y * 7 + x * 3) % 97 == 0: im.putpixel((x, y), rgb('#ece0c6'))
d.rectangle([0, 0, 3, 1023], fill=rgb('#5a2a50')); d.rectangle([92, 0, 95, 1023], fill=rgb('#5a2a50'))
for cm in range(80, 201):
    y = round(1023 - (cm - 80) / 120 * 1023)
    ln = 30 if cm % 10 == 0 else 20 if cm % 5 == 0 else 12
    d.line([4, y, 4 + ln, y], fill=rgb('#2a1e1e'))
    if cm % 10 == 0 and 84 < cm < 200:
        s = str(cm); d.text((40, y - 7), s, font=ps11, fill=rgb('#2a1e1e'))
save(im, 'rule')

# ribbed rubber for the scale's platform
im = Image.new('RGB', (128, 128)); px = im.load()
RB = ramp('#121012', '#1e1a1e', '#2a2428', '#36302e', '#463e3a', '#5a504a')
for y in range(128):
    for x in range(128):
        t = [1, 3, 4, 3, 2, 1, 1, 2][y % 8]
        if (x * 13 + y * 7) % 61 == 0: t = max(0, t - 1)
        px[x, y] = RB[t]
save(im, 'rubber')

# dye glass (tinted per colour in the game): a pale body with stepped vertical glints, and its label band
im = Image.new('RGB', (64, 64)); px = im.load()
GL = ramp('#7a7a7a', '#9a9a9a', '#bcbcbc', '#d8d8d8', '#eeeeee', '#ffffff')
for y in range(64):
    for x in range(64):
        px[x, y] = GL[[1, 2, 3, 3, 4, 5, 3, 2][(x * 8) // 64] if y % 9 else [1, 2, 3, 3, 4, 4, 3, 2][(x * 8) // 64]]
save(im, 'dyeglass')
im = Image.new('RGB', (128, 64), rgb('#f6eedc')); d = ImageDraw.Draw(im); d.fontmode = '1'
d.rectangle([0, 0, 127, 3], fill=rgb('#5a2a50')); d.rectangle([0, 60, 127, 63], fill=rgb('#5a2a50'))
d.rectangle([0, 6, 127, 7], fill=rgb('#d6a63e')); d.rectangle([0, 56, 127, 57], fill=rgb('#d6a63e'))
for word, y in (('GLASS SLIPPER', 14), ('HAIR COLOUR', 34)):
    w = d.textlength(word, font=ps11); d.text((round(64 - w / 2), y), word, font=ps11, fill=rgb('#3a1a34'))
save(im, 'label_dye')

# pressed powder (tinted per tone in the game): fine stepped rings from the pan's middle, a brush dip worn into it
S = 64; im = Image.new('RGB', (S, S)); px = im.load()
PW = ramp('#9a9a9a', '#b4b4b4', '#cacaca', '#dcdcdc', '#ececec', '#f8f8f8')
for y in range(S):
    for x in range(S):
        r = math.hypot(x - 32, y - 32); t = 3 + (1 if int(r) % 6 < 2 else 0)
        if math.hypot(x - 24, y - 28) < 11: t = 2 if (x + y) % 3 else 1
        px[x, y] = PW[min(5, t)]
save(im, 'powder')

# a garment bag: dark plum nylon (the weave) with a zip running down its middle
linen('bagcloth', ramp('#120a12', '#22141f', '#30202c', '#3e2a38', '#4e3646', '#624656'), seed=71)
im = Image.open(os.path.join(OUT, 'bagcloth.png')); px = im.load()
for y in range(im.height):  # (at the texture's edge: the bag's box UVs put u = 0 down its middle)
    for x in (254, 255, 0, 1):
        px[x, y] = RAMPS['chrome'][3 if (y + x) % 4 < 2 else 1]
save(im, 'bagcloth')

# shoe boxes: a lid of pink card with the shop's name, the box kraft with a size label (the box UVs put u = 0, v = 0 at
# the middle of a face's x and at its bottom: each design is drawn centred, then rolled to the texture's corner)
from PIL import ImageChops
im = Image.new('RGB', (256, 256)); d = ImageDraw.Draw(im); d.fontmode = '1'
pk = RAMPS['pink']
for y in range(256):
    for x in range(256): im.putpixel((x, y), pk[3] if (y // 3 + x // 40) % 7 else pk[4])
for word, y, f in (('GLASS SLIPPER', 104, ps22), ('shoes and things', 132, ps11)):
    w = d.textlength(word, font=f); d.text((round(128 - w / 2), y), word, font=f, fill=rgb('#3a1a34'))
d.rectangle([0, 0, 255, 2], fill=pk[1])
save(ImageChops.offset(im, 128, 128), 'shoebox_lid')
im = Image.new('RGB', (256, 256), rgb('#c8a27a')); d = ImageDraw.Draw(im); d.fontmode = '1'; rnd = random.Random(81)
for _ in range(500):
    x, y = rnd.randrange(256), rnd.randrange(256); im.putpixel((x, y), rgb('#b8926a') if rnd.random() < 0.6 else rgb('#d4ae86'))
d.rectangle([100, 200, 156, 236], fill=rgb('#f6eedc')); d.rectangle([100, 200, 156, 201], fill=rgb('#5a2a50'))
for word, y in (('24.5', 204), ('No.21', 220)):
    w = d.textlength(word, font=ps11); d.text((round(128 - w / 2), y), word, font=ps11, fill=rgb('#2a1e1e'))
save(ImageChops.offset(im, 128, 0), 'shoebox')
