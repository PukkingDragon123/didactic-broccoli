# Hand-painted pixel-art textures for the tokoya (理容 カブラギ, src/world/Tokoya.js; models in tokoya.py): the Shōwa
# barbershop on the lane that is also the dressing room. Drawn texel by texel in fixed palette ramps (hard pixels, no
# anti-aliasing, no speckle noise) at the close-surface density, 256 px/m (docs/ART.md), the small props at 512 px/m.
# The big plain surfaces (floor tiles, the tiled dado, plaster, ceiling boards, wood, mortar) are the game's own HD set
# (public/textures/hd, 256 px/m), named 'hd:<key>' on the models and swapped in at runtime; these are the rest:
#   copper      the facade's verdigris copper cladding (一文字葺き: staggered horizontal plates, laps and seams, run-off)
#   awning      the shop's green-and-cream striped canvas
#   frost       Shōwa pattern glass (型板ガラス, the "diamond" figure) for the sliding door
#   enamel_*    stove enamel: cream (fittings), jade (the station and steamer cabinets), navy (the sign and pole caps)
#   chrome, chrome_v, steel   stepped reflections for tube, trim and trays
#   porcelain   the basins' white glaze;  vinyl_brown  the bench and the second chair's seats;  terry  white towels
#   pole        the barber pole's red, white and blue spiral;  tube  a fluorescent tube's lit glass
#   bottles     the tonic / hair oil / talc / steriliser bottles, a column each, with tools/bake-print.py's real-photo labels
# Run: python3 art/lowpix/world/made/tokoya_tex.py [names]   (writes art/lowpix/world/made/tokoya_tex/*.png)
import os, sys, math, random
from PIL import Image, ImageDraw, ImageFont

H = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(H, 'tokoya_tex')
ROOT = os.path.abspath(os.path.join(H, '..', '..', '..', '..'))
os.makedirs(OUT, exist_ok=True)

def rgb(h):
    h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
def ramp(*hs): return [rgb(h) for h in hs]

RAMPS = {
    'cream': ramp('#5e4a40', '#a8907a', '#d8c8aa', '#ece0c4', '#f8f0dc', '#fffbf0'),
    'jade': ramp('#14302a', '#2a564a', '#4a8270', '#72a894', '#9ccab6', '#d4f0e2'),
    'navy': ramp('#0a1020', '#14223e', '#223a62', '#34558a', '#5276aa', '#8eaad0'),
    'chrome': ramp('#22242c', '#4c505c', '#8a909c', '#bcc2cc', '#e2e6ec', '#ffffff'),
    'steel': ramp('#1c1e24', '#3a3e48', '#62687a', '#8c94a4', '#b4bcca', '#e4e8f0'),
    'brass': ramp('#3e260c', '#74501a', '#a87a26', '#d6a63e', '#f2d070', '#fff2c0'),
    'ink': ramp('#100c10', '#1e1820', '#2e2630', '#403640', '#564a56', '#6e626e'),
}

ONLY = set(sys.argv[1:])
def save(im, name):
    if ONLY and name not in ONLY: return
    im.save(os.path.join(OUT, name + '.png')); print('wrote', name, im.size)

def lacquer(name, R, size=256, streaks=22, chips=14, seed=0):
    """Tileable stove enamel: a mid tone with long horizontal brush streaks one tone up or down (wavy edges that wrap),
    light flecks riding a few streak tops, small chips showing the dark undercoat."""
    rnd = random.Random(seed)
    im = Image.new('RGB', (size, size), R[3]); px = im.load()
    for _ in range(streaks):
        y0 = rnd.randrange(size); hgt = rnd.choice([2, 2, 3, 3, 4, 5]); tone = rnd.choice([2, 4, 4, 2, 4])
        x0 = rnd.randrange(size); ln = rnd.randrange(size // 3, size)
        per = rnd.choice([size // 4, size // 2, size]); amp = rnd.choice([0, 1, 1, 2])
        for i in range(ln):
            x = (x0 + i) % size; taper = min(i, ln - i)
            hh = hgt if taper > 10 else max(1, hgt - (10 - taper) // 4)
            dy = round(amp * math.sin(2 * math.pi * x / per))
            for k in range(hh): px[x, (y0 + dy + k) % size] = R[tone]
    for _ in range(streaks // 2):
        y = rnd.randrange(size); x0 = rnd.randrange(size); ln = rnd.randrange(6, 30)
        for i in range(ln): px[(x0 + i) % size, y] = R[5] if i % 7 else R[4]
    for _ in range(chips):
        x, y = rnd.randrange(size), rnd.randrange(size); w, h = rnd.choice([(2, 1), (2, 2), (3, 2), (1, 2), (4, 2)])
        for i in range(w):
            for j in range(h): px[(x + i) % size, (y + j) % size] = R[1] if (i + j) % 3 else R[2]
        px[(x + w) % size, y % size] = R[5]
    save(im, name); return im

def metal(name, R, size=128, horizontal=True, seed=0):
    """Stepped reflections: bands of the ramp from dark to bright and back with hard steps, a few short scuffs."""
    rnd = random.Random(seed)
    im = Image.new('RGB', (size, size), R[3]); px = im.load()
    seq = [2, 3, 4, 5, 4, 3, 2, 1, 0, 1, 2, 3, 3, 4, 5, 5, 4, 2, 1, 1, 2, 3]
    rows = []
    while len(rows) < size:
        for t in seq: rows += [t] * rnd.choice([3, 4, 5, 6, 8])
    rows = rows[:size]
    for y in range(size):
        for x in range(size): px[x, y] = R[rows[y] if horizontal else rows[x]]
    for _ in range(size // 8):
        x, y = rnd.randrange(size), rnd.randrange(size); ln = rnd.randrange(3, 10)
        for i in range(ln):
            X, Y = ((x + i) % size, y) if horizontal else (x, (y + i) % size)
            px[X, Y] = R[5] if rnd.random() < 0.5 else R[1]
    save(im, name); return im

# ------------------------------------------------------------------ enamel, metal
lacquer('enamel_cream', RAMPS['cream'], seed=101)
lacquer('enamel_jade', RAMPS['jade'], seed=102)
lacquer('enamel_navy', RAMPS['navy'], size=128, streaks=10, chips=4, seed=103)
metal('chrome', RAMPS['chrome'], seed=111)
metal('chrome_v', RAMPS['chrome'], horizontal=False, seed=112)
metal('steel', RAMPS['steel'], seed=113)
metal('brass', RAMPS['brass'], size=64, seed=114)

# ------------------------------------------------------------------ the facade's copper (256 px = 1 m)
# 一文字葺き: rows of plates 0.25 m high (64 px), each 0.5 m long (128 px), staggered half a plate row to row. Every
# plate has its own patina mix: the verdigris ground in three greens, a darker lap shadow under the plate above, a lit
# folded lip along its top, a hairline seam at its ends; brown copper shows where the patina is thin (near the laps),
# and pale run-off streaks hang from a few laps. Fixed palette, hard pixels.
CU = ramp('#18302c', '#2a4a42', '#3e6a5c', '#548a76', '#6ea890', '#94c8ae', '#c4e6d2')
BR = ramp('#2a160e', '#4a2818', '#6e3e22', '#8e5a32')
rnd = random.Random(201)
S = 256; im = Image.new('RGB', (S, S), CU[3]); px = im.load()
for row in range(4):
    y0 = row * 64; off = 64 if row % 2 else 0
    for col in range(3):
        x0 = (col * 128 + off) % S
        base = rnd.choice([2, 3, 3, 4]); alt = base + rnd.choice([-1, 1])
        mot = [(rnd.randrange(128), rnd.randrange(64), rnd.randrange(10, 30), rnd.randrange(4, 10)) for _ in range(5)]
        for j in range(64):
            for i in range(128):
                x, y = (x0 + i) % S, y0 + j
                t = base
                for mx, my, mw, mh in mot:  # broad soft-edged patina clouds of the next tone (stepped, no noise)
                    if abs(i - mx) < mw and abs(j - my) < mh: t = alt
                if j < 2: t = 5 if j == 0 else 4          # the folded lip catches the light
                elif j < 6: t = 1 if (i // 9) % 5 else 2  # the lap shadow under the plate above
                elif j == 63: t = 0
                if i in (0, 127) and j > 1: t = 1         # the seam at the plate ends
                px[x, y] = CU[max(0, min(6, t))]
        for _ in range(rnd.randrange(1, 4)):  # brown copper showing through near the lap
            cx = rnd.randrange(8, 120); w = rnd.randrange(4, 14)
            for i in range(w):
                for j in range(6, 6 + rnd.randrange(2, 5)):
                    px[(x0 + cx + i) % S, y0 + j] = BR[2 if (i + j) % 4 else 3]
        for _ in range(rnd.randrange(1, 3)):  # pale run-off streaks hanging from the lip
            cx = rnd.randrange(4, 124); ln = rnd.randrange(10, 50)
            for j in range(2, min(63, 2 + ln)):
                px[(x0 + cx) % S, y0 + j] = CU[6] if j < 2 + ln // 3 else CU[5]
                if j < ln // 2: px[(x0 + cx + 1) % S, y0 + j] = CU[5]
save(im, 'copper')

# ------------------------------------------------------------------ the awning canvas (256 px = 1 m)
# deep green and cream stripes 0.125 m wide running down the slope (u across), a faint weave (a darker row every 4 px
# in the cream, every 3 in the green, broken), sun-faded patches one tone up, a few soot / rain stains one tone down.
GR = ramp('#0e2a1c', '#1a4430', '#24603f', '#2f7a4e', '#4a9466')
CR = ramp('#8a8270', '#b8b09a', '#d8d0b8', '#ece6d0', '#f8f4e4')
rnd = random.Random(211)
im = Image.new('RGB', (S, S)); px = im.load()
fade = [(rnd.randrange(S), rnd.randrange(S), rnd.randrange(20, 60), rnd.randrange(10, 30)) for _ in range(6)]
stain = [(rnd.randrange(S), rnd.randrange(S), rnd.randrange(3, 8), rnd.randrange(12, 40)) for _ in range(7)]
for y in range(S):
    for x in range(S):
        green = (x // 32) % 2 == 0
        R = GR if green else CR
        t = 3
        if (y % (3 if green else 4)) == 0 and (x * 7 + y) % 11 > 2: t = 2
        for fx, fy, fw, fh in fade:
            if abs((x - fx + S // 2) % S - S // 2) < fw and abs((y - fy + S // 2) % S - S // 2) < fh: t = min(4, t + 1)
        for sx, sy, sw, sh in stain:
            if abs((x - sx + S // 2) % S - S // 2) < sw and 0 <= (y - sy) % S < sh: t = max(1, t - 1)
        if x % 32 == 0: t = max(1, t - 1)  # the stitched stripe seam
        px[x, y] = R[t]
save(im, 'awning')

# ------------------------------------------------------------------ pattern glass (128 px = 0.5 m)
# 型板ガラス "diamond": a grid of small raised diamonds (16 px pitch) on a frosted ground: each diamond's upper-left
# facets catch the light, the lower-right ones go one step darker, the ground is a flat pale grey-green.
GL = ramp('#7c8a88', '#9eaeac', '#bccac6', '#d4e0dc', '#e8f0ec', '#fafffc')
im = Image.new('RGB', (128, 128), GL[2]); px = im.load()
for y in range(128):
    for x in range(128):
        cx, cy = (x % 16) - 7.5, (y % 16) - 7.5
        d = abs(cx) + abs(cy)
        if d < 6.5:
            t = 4 if (cx + cy) < -1 else 1 if (cx + cy) > 2 else 3
            if d < 1.6: t = 5
            px[x, y] = GL[t]
        elif d < 7.5: px[x, y] = GL[1] if (cx + cy) > 0 else GL[3]
save(im, 'frost')

# ------------------------------------------------------------------ porcelain glaze (256 px = 0.5 m)
PO = ramp('#8e9aa0', '#bcc8cc', '#dfe8ea', '#eef4f4', '#f8fcfc', '#ffffff')
lacquer('porcelain', PO, streaks=12, chips=2, seed=221)

# ------------------------------------------------------------------ brown vinyl (256 px = 0.5 m)
def vinyl(name, R, size=256, seed=0):
    rnd = random.Random(seed)
    im = Image.new('RGB', (size, size), R[2]); px = im.load()
    for _ in range(9):
        y0 = rnd.randrange(size); hgt = rnd.choice([6, 8, 10, 12, 14]); x0 = rnd.randrange(size); ln = rnd.randrange(size // 2, size)
        per = rnd.choice([size // 2, size]); amp = rnd.choice([2, 3, 4])
        for i in range(ln):
            x = (x0 + i) % size; taper = min(i, ln - i); hh = hgt if taper > 24 else max(2, hgt - (24 - taper) // 3)
            dy = round(amp * math.sin(2 * math.pi * x / per))
            for k in range(hh): px[x, (y0 + dy + k) % size] = R[4 if (hh > 6 and 2 <= k < 4 and taper > 30) else 3]
    for _ in range(14):
        y = rnd.randrange(size); x0 = rnd.randrange(size); ln = rnd.randrange(4, 16)
        for i in range(ln): px[(x0 + i) % size, y] = R[5] if i % 5 else R[4]
    for _ in range(18):
        x, y = rnd.randrange(size), rnd.randrange(size); ln = rnd.randrange(6, 18); sl = rnd.choice([-3, -2, 2, 3, 0])
        for i in range(ln):
            X, Y = (x + i) % size, (y + (i // sl if sl else 0)) % size
            px[X, Y] = R[1]; px[X, (Y + 1) % size] = R[3] if i % 4 else R[4]
    save(im, name); return im
vinyl('vinyl_brown', ramp('#120a06', '#26160c', '#3e2414', '#5a361e', '#7c5032', '#a87a56'), seed=231)

# ------------------------------------------------------------------ terry towel (128 px = 0.25 m)
TW = ramp('#9aa0a0', '#c4caca', '#dfe4e2', '#eef2f0', '#fafcfa')
im = Image.new('RGB', (128, 128), TW[3]); px = im.load()
for y in range(128):
    for x in range(128):
        t = 3
        if y % 4 == 0: t = 2                              # the loop rows
        if (x + (y // 4) * 2) % 6 == 0 and y % 4 == 2: t = 4  # loops catching the light
        if 108 <= y < 116: t = 2 if y % 2 else 1          # the woven border (dobby band)
        px[x, y] = TW[t]
save(im, 'terry')

# ------------------------------------------------------------------ the barber pole's spiral (128 x 256, wraps around)
# red, white, blue and white bands at 45 degrees around the cylinder (u = angle, v = height), each band with a lit
# edge and a shaded edge so it reads as a turning drum under the glass.
PR = {'r': ramp('#4a0a0e', '#7e1418', '#b4222a', '#d8403e', '#f07a6a'),
      'w': ramp('#8e9294', '#c2c6c4', '#e6e8e2', '#f6f6f0', '#ffffff'),
      'b': ramp('#0a1638', '#14286a', '#1e3e9a', '#3a5ec0', '#6e8ee0')}
im = Image.new('RGB', (128, 256)); px = im.load()
order = ['r', 'w', 'b', 'w']
for y in range(256):
    for x in range(128):
        k = ((x * 2 + y) // 32) % 4; f = (x * 2 + y) % 32
        t = 3 if 3 < f < 28 else 4 if f <= 3 else 1
        sh = int(1.5 * math.cos(2 * math.pi * x / 128 - 0.8))  # the drum's own shading round the side
        px[x, y] = PR[order[k]][max(0, min(4, t + sh))]
save(im, 'pole')

# ------------------------------------------------------------------ a fluorescent tube's lit glass, a mirror's backing
im = Image.new('RGB', (128, 128), rgb('#f4fbff')); d = ImageDraw.Draw(im)  # (128 px: the close-surface 256 px/m)
d.rectangle([0, 0, 127, 15], fill=rgb('#d8e4ea')); d.rectangle([0, 112, 127, 127], fill=rgb('#d8e4ea'))
save(im, 'tube')

# ------------------------------------------------------------------ bottles (a 128 x 512 column each: ~700 px/m round)
# amber tonic, green hair oil, a white talc tin, the steriliser: the glass in vertical shading bands with a stepped
# highlight, the label band (rows 192-301) the real-photo labels baked by tools/bake-print.py (tokoya: labels.png /
# .json, keys 'tk:label<i>'), the caps below (rows 400-511): brass, black, chrome, navy
import json
LB = Image.open(os.path.join(OUT, 'labels.png')).convert('RGB'); LJ = json.load(open(os.path.join(OUT, 'labels.json')))
bt = Image.new('RGB', (512, 512), (0, 0, 0))
ramps = [
    ramp('#2a1406', '#5a2c0c', '#8a4a14', '#b87028', '#e09c48', '#fbd08a'),
    ramp('#0c2a1a', '#1a4a30', '#2a6e48', '#3e9464', '#6cbc8a', '#b8e6c4'),
    ramp('#8a8a84', '#b4b4ac', '#d8d8ce', '#ecece2', '#f8f8f0', '#ffffff'),
    ramp('#0a2a3a', '#124a62', '#1e6e8a', '#3494b0', '#6cc0d4', '#bfeaf2'),
]
for i, R in enumerate(ramps):
    x0 = i * 128
    for y in range(400):
        for x in range(128):
            t = [1, 2, 3, 4, 3, 3, 2, 2][(x * 8) // 128]
            if (x * 8) // 128 == 3 and (y // 12) % 3 == 0: t = 5
            bt.putpixel((x0 + x, y), R[t])
    lx, ly, lw, lh = LJ['tk:label%d' % i]
    bt.paste(LB.crop((lx, ly, lx + lw, ly + lh)), (x0, 192))
for i, R in enumerate([RAMPS['brass'], RAMPS['ink'], RAMPS['chrome'], RAMPS['navy']]):  # caps: brass, black, chrome, navy
    for y in range(400, 512):
        for x in range(i * 128, i * 128 + 128):
            bt.putpixel((x, y), R[[1, 2, 3, 4, 5, 4, 3, 2][((x - i * 128) * 8) // 128]])
save(bt, 'bottles')

# ------------------------------------------------------------------ the disinfectant's blue (jar liquid), the jar glass
im = Image.new('RGB', (64, 64), rgb('#1e7a9a')); d = ImageDraw.Draw(im)
for y in range(0, 64, 8): d.line([0, y, 63, y], fill=rgb('#2a92b4'))
d.rectangle([0, 0, 63, 3], fill=rgb('#6cc8de'))
save(im, 'steri')

# ------------------------------------------------------------------ the waiting-bench magazines (512 x 256: four covers)
# each cover 128 x 171 px (0.21 x 0.28 m at ~610 px/m): a real photo (public/img/photos/prints, credited) under an
# Alagard masthead and PixelSans cover lines, set on the pixel grid; the strip under them is the page block / spine.
if not ONLY or 'mags' in ONLY:
    sys.path.insert(0, os.path.join(ROOT, 'tools'))
    import pixprint as PX
    def cover_photo(path, w, h, fx=0.5, fy=0.5):
        im = Image.open(path).convert('RGB')
        s = max(w / im.width, h / im.height)
        im = im.resize((int(im.width * s + 0.5), int(im.height * s + 0.5)), Image.LANCZOS)
        x, y = int((im.width - w) * fx), int((im.height - h) * fy)
        return im.crop((x, y, x + w, y + h)).quantize(colors=48, dither=Image.Dither.NONE).convert('RGB')
    S = PX.Sheet(512, 256, 0xe8e2d2)
    covers = [  # photo, masthead, its band colour, ink, lines
        ('lighthouse.jpg', 'VOYAGE', 0x1e3a6a, 0xf8f4e8, ['SEA ROADS', 'NO.32 SUMMER']),
        ('fluffy_kitten.jpg', 'NEKO', 0xe0b030, 0x1c1816, ['CAT LIFE', 'KITTEN SPECIAL']),
        ('ramen_bowl.jpg', 'RAMEN', 0xb4222a, 0xf8f4e8, ['50 SHOPS', 'TONKOTSU WAR']),
        ('waterfall.jpg', 'OUTDOOR', 0x24603f, 0xf8f4e8, ['MOUNTAIN STREAMS', 'TENT GUIDE']),
    ]
    for i, (ph, title, band, ink, lines) in enumerate(covers):
        x0 = i * 128
        S.im.paste(cover_photo(os.path.join(ROOT, 'public/img/photos/prints', ph), 128, 171), (x0, 0))
        S.rect(x0, 0, 128, 30, band)
        S.text(title, x0 + 64, 15, face='ala', scale=2, fill=ink, anchor='mm', maxw=120)
        S.rect(x0, 150, 128, 21, 0xf8f4e8)
        S.text(lines[0], x0 + 5, 153, face='pxs', fill=0x1c1816)
        S.text(lines[1], x0 + 5, 162, face='pxs', fill=band if band != 0xe0b030 else 0x8a5a10)
        for y in range(171, 256):  # the page block
            S.rect(x0, y, 128, 1, 0xf0ece0 if y % 3 else 0xd8d2c2)
    save(S.im.convert('RGB'), 'mags')

# ------------------------------------------------------------------ the salon's small things (the dressing room's 3D
# icons and the shop's own: tokoya.py dye / handmirror / scale / hatstand / nosestand / trousers / bag / tag / steamer
# / sign / tape), 512 px/m
def grain(name, R, size=128, seed=0, ring=9, knots=2):
    """Wood along u: long wavy grain lines a tone down, a few lit flecks, a knot or two (stepped, wraps)."""
    rnd = random.Random(seed)
    im = Image.new('RGB', (size, size), R[3]); px = im.load()
    lines = [(rnd.randrange(size), rnd.choice([1, 1, 2]), rnd.choice([size // 2, size]), rnd.choice([1, 2, 3])) for _ in range(ring)]
    for y0, th, per, amp in lines:
        for x in range(size):
            dy = round(amp * math.sin(2 * math.pi * x / per))
            for k in range(th): px[x, (y0 + dy + k) % size] = R[2]
    for _ in range(size // 6):
        x, y = rnd.randrange(size), rnd.randrange(size)
        for i in range(rnd.randrange(3, 9)): px[(x + i) % size, y] = R[4]
    for _ in range(knots):
        cx, cy = rnd.randrange(size), rnd.randrange(size)
        for j in range(-3, 4):
            for i in range(-5, 6):
                d = (i / 5) ** 2 + (j / 3) ** 2
                if d <= 1: px[(cx + i) % size, (cy + j) % size] = R[1] if d < 0.35 else R[2]
    save(im, name); return im
grain('walnut', ramp('#1e0e06', '#3a1e0e', '#5a3218', '#7a4a26', '#9c6838', '#c08a52'), seed=301)
grain('beech', ramp('#5a3a1a', '#8a5e30', '#b08048', '#cca064', '#e0bc84', '#f2d8a8'), seed=302, ring=7, knots=1)

# tan leather: a pebbled grain (a regular stepped pattern, never noise), a stitched seam row every 64 px
LE = ramp('#2a1408', '#4e2a12', '#76421e', '#9a5e2e', '#bc8048', '#dcaa72')
im = Image.new('RGB', (128, 128), LE[3]); px = im.load()
for y in range(128):
    for x in range(128):
        t = 3
        if ((x // 3) + (y // 3) * 2) % 5 == 0: t = 2
        if (x % 6 == 0 and y % 5 == 1): t = 4
        if y % 64 in (60, 61): t = 1
        if y % 64 == 62 and x % 6 < 3: t = 5  # the stitches
        px[x, y] = LE[t]
save(im, 'leather')

# denim: a 3/1 twill (diagonal wales), the weft showing pale in every fourth step, a faded crease band
DN = ramp('#0c1426', '#16264a', '#22386a', '#30508c', '#5274aa', '#9cb0d0')
im = Image.new('RGB', (128, 128), DN[3]); px = im.load()
for y in range(128):
    for x in range(128):
        t = 3 if (x + y) % 4 else 2
        if (x - y) % 8 == 0: t = 4
        if 56 <= x < 66 and (x + y) % 3 == 0: t = min(5, t + 1)
        px[x, y] = DN[t]
save(im, 'denim')

# tortoiseshell: amber clouds in dark brown, banded and stepped
TO = ramp('#120804', '#2e1408', '#4e260e', '#7a4216', '#a8661e', '#d89634')
im = Image.new('RGB', (128, 128)); px = im.load()
for y in range(128):
    for x in range(128):
        v = math.sin(x * 0.11 + y * 0.05) + 0.9 * math.sin(x * 0.04 - y * 0.13 + 1.7) + 0.6 * math.sin((x + y) * 0.07 + 0.6)
        v = v + 0.35 * math.sin(2 * math.pi * x / 128 * 3) * math.sin(2 * math.pi * y / 128 * 2)
        px[x, y] = TO[1 if v < -1.2 else 2 if v < -0.2 else 3 if v < 0.7 else 4 if v < 1.4 else 5]
save(im, 'tort')

# a hand mirror's silvered glass: stepped blue-grey reflections at a slant, two bright streaks
MG = ramp('#2e3c46', '#4e6472', '#7a94a2', '#a8c0cc', '#d6e8ee', '#ffffff')
im = Image.new('RGB', (64, 64)); px = im.load()
for y in range(64):
    for x in range(64):
        d = x + y
        t = 2 if y > 34 else 3
        if 22 <= d < 28: t = 5
        elif 31 <= d < 34: t = 4
        elif d > 100: t = 1
        px[x, y] = MG[t]
save(im, 'mirrorglass')

# black rubber: a ribbed mat (bathroom scale, bell foot)
RB = ramp('#0c0c10', '#16161c', '#22222a', '#30303a', '#44444e', '#5e5e6a')
im = Image.new('RGB', (64, 64), RB[2]); px = im.load()
for y in range(64):
    for x in range(64): px[x, y] = RB[[1, 3, 4, 2][y % 4]]
save(im, 'rubber')

# dye liquid: near white bands (the game tints it to the colour)
im = Image.new('RGB', (32, 32), rgb('#e8e8e8')); px = im.load()
for y in range(32):
    for x in range(32): px[x, y] = rgb(['#ffffff', '#f0f0f0', '#e0e0e0', '#c8c8c8', '#e0e0e0', '#f4f4f4', '#ffffff', '#ececec'][(x * 8) // 32])
save(im, 'liquid')
lacquer('enamel_red', ramp('#2a0808', '#5e1210', '#8e1e18', '#b42c22', '#d8503c', '#f08868'), size=128, streaks=12, chips=5, seed=311)

# the sign, the gauge, the scale's top, the tape, the price tag: printed on the pixel grid (Alagard / PixelSans)
if not ONLY or ONLY & {'tksign', 'gauge', 'scaletop', 'tape', 'tintag'}:
    sys.path.insert(0, os.path.join(ROOT, 'tools'))
    import pixprint as PX
    # the OPEN / CLOSED sign: 256 x 128, the two faces side by side (each 128 x 96 enamel on its top 3 / 4, the cord
    # loop's eyelets), navy and red enamel, cream lettering
    S = PX.Sheet(256, 128, 0x14223e)
    for i, (word, kana, band, ink) in enumerate([('OPEN', '営業中', 0x223a62, 0xf8f0dc), ('CLOSED', '準備中', 0x8e1e18, 0xf8f0dc)]):
        x0 = i * 128
        S.rect(x0, 0, 128, 96, 0xece0c4); S.rect(x0 + 4, 4, 120, 88, 0x100c10); S.rect(x0 + 6, 6, 116, 84, band)
        S.rect(x0 + 6, 6, 116, 2, 0x34558a if i == 0 else 0xb42c22)
        S.text(word, x0 + 64, 38, face='ala2', fill=ink, anchor='mm', maxw=112)
        S.text(kana, x0 + 64, 72, face='dot', fill=0xf2d070, anchor='mm', maxw=110)
        for ex in (x0 + 14, x0 + 114): S.ellipse(ex - 3, 9, 7, 7, 0xd6a63e, line=0x100c10)
        S.rect(x0, 96, 128, 32, 0x8c94a4)
    save(S.im.convert('RGB'), 'tksign')
    # the steamer's pressure gauge (64 x 64): a cream face, ink ticks, a red sector at the top end
    S = PX.Sheet(64, 64, 0x100c10)
    S.ellipse(2, 2, 60, 60, 0xf8f0dc, line=0x8a909c, t=3)
    for k in range(9):
        a = math.pi * (0.75 + 1.5 * k / 8); r0, r1 = 20, 26
        for s in range(r0, r1):
            S.rect(32 + math.cos(a) * s, 32 + math.sin(a) * s, 2, 2, 0xb42c22 if k == 8 else 0x100c10)
    S.text('TOWEL', 32, 44, face='pxs', fill=0x223a62, anchor='mm')
    save(S.im.convert('RGB'), 'gauge')
    # the scale's top (128 x 128): cream enamel, the ribbed mat, the dial window with its numbers
    S = PX.Sheet(128, 128, 0xece0c4)
    for y in range(4, 124, 4): S.rect(8, y, 112, 2, 0x22222a)
    S.rect(36, 6, 56, 30, 0x100c10); S.rect(38, 8, 52, 26, 0xf8f0dc)
    for k, n in enumerate(['50', '60', '70']): S.text(n, 46 + k * 18, 20, face='pxs', fill=0x100c10, anchor='mm')
    S.rect(63, 9, 2, 22, 0xb42c22)
    save(S.im.convert('RGB'), 'scaletop')
    # the tape (64 x 16): yellow steel tape, ticks every 2 px, a long one and a number every 16
    S = PX.Sheet(64, 16, 0xe8c440)
    for x in range(0, 64, 2): S.rect(x, 0, 1, 4 if x % 16 else 9, 0x100c10)
    for k in range(4): S.text(str(k + 1), k * 16 + 4, 10, face='pxs', fill=0xb42c22)
    save(S.im.convert('RGB'), 'tape')
    # the tin price tag (64 x 32): cream enamel, a red border line, its brass eyelet (the price floats beside it)
    S = PX.Sheet(64, 32, 0xece0c4)
    S.frame(2, 2, 60, 28, 0xb42c22, t=2); S.rect(0, 0, 64, 1, 0xfffbf0)
    S.ellipse(6, 12, 8, 8, 0xd6a63e, line=0x5e4a40)
    save(S.im.convert('RGB'), 'tintag')
