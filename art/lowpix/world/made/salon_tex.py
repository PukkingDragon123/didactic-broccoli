# Hand-painted pixel-art textures for the salon pieces (art/lowpix/world/made/salon.py): the operating chair, the hood
# dryer and the stylist's tools in the tokoya (src/world/Tokoya.js, the dressing room's set), and the bottles the
# houses use. Every texture is drawn texel by texel in fixed palette ramps (hard pixels, no anti-aliasing, no speckle
# noise): long lacquer brush streaks with a few chips, stepped chrome and brass reflections, tortoiseshell, bristle, the
# bottle labels in a pixel font, and the operating chair's brown vinyl, ribbed rubber and its lamp's prismatic lens.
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
    'navy': ramp('#0a1020', '#14223e', '#223a62', '#34558a', '#5276aa', '#8eaad0'),
    'mint': ramp('#20423c', '#3e786a', '#6aaa96', '#94cdb8', '#bde6d6', '#e6fbf2'),
    'gold': ramp('#3e260c', '#74501a', '#a87a26', '#d6a63e', '#f2d070', '#fff2c0'),
    'chrome': ramp('#22242c', '#4c505c', '#8a909c', '#bcc2cc', '#e2e6ec', '#ffffff'),
    'steel': ramp('#1c1e24', '#3a3e48', '#62687a', '#8c94a4', '#b4bcca', '#e4e8f0'),
    'red': ramp('#30080e', '#5e1420', '#922434', '#c03a48', '#e0646c', '#ffa4a0'),
    'ink': ramp('#100c10', '#1e1820', '#2e2630', '#403640', '#564a56', '#6e626e'),
}

ONLY = set(__import__('sys').argv[1:])  # (names given: only those are written, e.g. `salon_tex.py vinyl rubber lens`)
def save(im, name):
    if ONLY and name not in ONLY: return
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
lacquer('plastic_mint', RAMPS['mint'], streaks=14, chips=6, seed=13)
lacquer('lacquer_red', RAMPS['red'], size=128, streaks=10, chips=4, seed=14)
lacquer('dark_inner', RAMPS['ink'], size=128, streaks=8, chips=0, seed=16)
metal('chrome', RAMPS['chrome'], seed=21)
metal('gold', RAMPS['gold'], seed=22)
metal('steel', RAMPS['steel'], size=128, seed=23)
metal('chrome_v', RAMPS['chrome'], horizontal=False, seed=25)  # (streaks along a pole: the chair's uprights)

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

# ---- bottles: one 256 px atlas, a column per bottle (glass / plastic body with a label band), caps at the bottom
FONT = '/mnt/skills/examples/canvas-design/canvas-fonts/PixelifySans-Medium.ttf'
font = ImageFont.truetype(FONT, 16) if os.path.exists(FONT) else None
bt = Image.new('RGB', (256, 256), (0, 0, 0)); d = ImageDraw.Draw(bt); d.fontmode = '1'
cols = [  # body ramp, label bg, label ink, word
    (ramp('#3a1c08', '#6a3410', '#9a5418', '#c47c2c', '#e6a858', '#fbd89a'), rgb('#f2e6cc'), rgb('#6a1a1a'), 'TONIC'),
    (RAMPS['cream'], rgb('#1e3a6a'), rgb('#f8f0dc'), 'SILK'),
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
# caps / lids strip: gold, black, chrome, navy
for i, R in enumerate([RAMPS['gold'], RAMPS['ink'], RAMPS['chrome'], RAMPS['navy']]):
    for y in range(200, 256):
        for x in range(i * 64, i * 64 + 64):
            bt.putpixel((x, y), R[[1, 2, 3, 4, 5, 4, 3, 2][((x - i * 64) * 8) // 64]])
save(bt, 'bottles')

# ---- the operating chair (salon.py opchair): brown vinyl, tileable at 256 px (0.5 m at the chair's 512 px/m). A deep
# chocolate base with wide soft-edged sheen bands (stepped one tone up, wavy edges that wrap, the light catching the padding),
# a hard glint riding the brightest, short creases where the vinyl folds (a dark fold, a light lip), and wear: a few
# rubbed patches where the top coat has gone matt and paler, with fine crazing in them. No noise.
def vinyl(name, R, size=256, seed=0):
    rnd = random.Random(seed)
    im = Image.new('RGB', (size, size), R[2]); px = im.load()
    for _ in range(9):  # sheen bands
        y0 = rnd.randrange(size); hgt = rnd.choice([6, 8, 10, 12, 14]); x0 = rnd.randrange(size); ln = rnd.randrange(size // 2, size)
        per = rnd.choice([size // 2, size]); amp = rnd.choice([2, 3, 4])
        for i in range(ln):
            x = (x0 + i) % size
            taper = min(i, ln - i); hh = hgt if taper > 24 else max(2, hgt - (24 - taper) // 3)
            dy = round(amp * math.sin(2 * math.pi * x / per))
            for k in range(hh):
                t = 4 if (hh > 6 and 2 <= k < 4 and taper > 30) else 3
                px[x, (y0 + dy + k) % size] = R[t]
    for _ in range(14):  # glints along a few band tops
        y = rnd.randrange(size); x0 = rnd.randrange(size); ln = rnd.randrange(4, 16)
        for i in range(ln): px[(x0 + i) % size, y] = R[5] if i % 5 else R[4]
    for _ in range(18):  # creases: a dark fold with a light lip beside it, slightly slanted
        x, y = rnd.randrange(size), rnd.randrange(size); ln = rnd.randrange(6, 18); sl = rnd.choice([-3, -2, 2, 3, 0])
        for i in range(ln):
            X, Y = (x + i) % size, (y + (i // sl if sl else 0)) % size
            px[X, Y] = R[1]; px[X, (Y + 1) % size] = R[3] if i % 4 else R[4]
    for _ in range(5):  # rubbed patches (a ragged blob of a few lobes, flat paler tone) with crazing
        cx, cy = rnd.randrange(size), rnd.randrange(size); rw, rh = rnd.randrange(10, 22), rnd.randrange(5, 9)
        lobes = [(cx + rnd.randrange(-rw // 2, rw // 2 + 1), cy + rnd.randrange(-2, 3), rnd.randrange(rw // 3, rw // 2 + 2), rnd.randrange(2, rh)) for _ in range(4)]
        for lx, ly, a, b in lobes:
            for j in range(-b, b + 1):
                span = int(a * math.sqrt(max(0, 1 - (j / b) ** 2))) + rnd.choice([-1, 0, 0, 1])
                for i in range(-span, span + 1):
                    X, Y = (lx + i) % size, (ly + j) % size
                    if px[X, Y] == R[2]: px[X, Y] = R[3]
        for _ in range(3):
            x, y = cx + rnd.randrange(-rw // 2, rw // 2), cy + rnd.randrange(-rh // 2, rh // 2)
            for i in range(rnd.randrange(3, 7)): px[(x + i) % size, (y + (i % 3 == 2)) % size] = R[1]
    save(im, name); return im
vinyl('vinyl', ramp('#140a06', '#28160c', '#422614', '#5e3a20', '#825434', '#b0825c'), seed=61)

# ribbed rubber (the chair's bellows, its pump pedal and the footplate's tread)
im = Image.new('RGB', (128, 128)); px = im.load()
RB = ramp('#121012', '#1e1a1e', '#2a2428', '#36302e', '#463e3a', '#5a504a')
for y in range(128):
    for x in range(128):
        t = [1, 3, 4, 3, 2, 1, 1, 2][y % 8]
        if (x * 13 + y * 7) % 61 == 0: t = max(0, t - 1)
        px[x, y] = RB[t]
save(im, 'rubber')

# the lamp's lens: a prismatic glass seen from below, laid flat over the disc (plan UVs): stepped concentric rings
# (alternate bright and cool steps), a warm hot spot where the bulb sits, a dark chrome-rimmed edge
R = ramp('#3a3c44', '#8e94a0', '#c8ccd4', '#ece6d6', '#fff6e2', '#ffffff')
S = 96; im = Image.new('RGB', (S, S), R[2]); px = im.load()
for y in range(S):
    for x in range(S):
        d = math.hypot(x + 0.5 - S / 2, y + 0.5 - S / 2) / (S / 2)
        ring = int(d * 9)
        t = 0 if d > 0.96 else 1 if d > 0.9 else 5 if d < 0.16 else 4 if d < 0.3 else (3 if ring % 2 else 2)
        if 0.3 < d < 0.9 and ring % 2 and (x * 5 + y * 3) % 23 == 0: t = 5
        px[x, y] = R[t]
save(im, 'lens')
