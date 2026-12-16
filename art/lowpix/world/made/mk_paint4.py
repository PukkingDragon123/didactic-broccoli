"""Hand-painted pixel-art textures for Mikawa-ya's umbrella stand and its umbrellas (mk_fixtures2.py mk_umbrella_stand,
mk_umbrella_a / _b). Same method as mk_paint.py / mk_paint2.py: a CC0 Poly Haven photo de-lit and mapped onto a
hand-picked ramp, mode-filtered into clean clusters, the wear painted over it. 512 px per metre; the stand's wall wraps
the tile once round (its UVs are scaled so), so the tile wraps across x.
    python3 art/lowpix/world/made/mk_paint4.py"""
import os, sys, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
H = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, H)
import mk_paint2 as P2  # (its photo / ramp helpers; importing it repaints its own textures, which is harmless)
OUT = P2.OUT
random.seed(1977)
S = 512


def save(im, name): im.save(os.path.join(OUT, name + '.png'))


def wrap(L):
    """Cross-fade the left and right 48 px so the tile wraps round the bucket without a seam."""
    a = np.asarray(L, dtype=np.float32); b = np.roll(a, S // 2, axis=1); w = np.ones(S, np.float32)
    for i in range(48): w[i] = w[S - 1 - i] = i / 48
    return Image.fromarray((a * w + b * (1 - w)).astype(np.uint8))


def spangle(L, cells=260, amt=14):
    """Hot-dip zinc spangle: crystal facets 1-3 cm across, each a touch lighter or darker, hard edged."""
    rnd = np.random.default_rng(7)
    pts = rnd.uniform(0, S, (cells, 2)); off = rnd.integers(-amt, amt + 1, cells)
    yy, xx = np.mgrid[0:S, 0:S]
    best = np.full((S, S), 1e9, np.float32); idx = np.zeros((S, S), np.int32)
    for i, (px, py) in enumerate(pts):
        dx = np.abs(xx - px); dx = np.minimum(dx, S - dx); dy = np.abs(yy - py); dy = np.minimum(dy, S - dy)
        d = dx * dx + dy * dy * 1.6
        m = d < best; best[m] = d[m]; idx[m] = i
    a = np.asarray(L, dtype=np.int32) + off[idx]
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


ZN = [(96, 102, 104), (118, 124, 126), (138, 144, 146), (156, 162, 164), (174, 180, 182), (192, 198, 198), (210, 214, 212)]
RU = [(84, 46, 26), (110, 60, 30), (136, 76, 36), (160, 96, 48), (184, 120, 66)]
INNER = [(56, 58, 58), (70, 74, 74), (84, 88, 88), (98, 102, 102), (114, 118, 118), (130, 134, 132)]


def rustmask(bias, lo, hi):
    """Where the photo (Poly Haven rusty_metal_02: zinc-white sheet freckled with rust) is rusty: its red-minus-blue
    against a threshold that runs from `lo` at the top of the tile to `hi` at the bottom (more rust low down) plus
    `bias` along the rows the caller asks for (an (y0, y1, amount) list)."""
    im = Image.open(os.path.join(P2.PH, 'rusty_metal_02', 'diff.jpg')).convert('RGB').resize((S, S), Image.LANCZOS)
    a = np.asarray(im, dtype=np.float32); r = a[..., 0] - a[..., 2]
    r = np.asarray(Image.fromarray(np.clip(r, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8)), dtype=np.float32)
    t = np.linspace(lo, hi, S, dtype=np.float32)[:, None] * np.ones((1, S), np.float32)
    for y0, y1, k in bias: t[y0:y1] -= k
    return np.asarray(wrap(Image.fromarray(np.clip(r - t + 128, 0, 255).astype(np.uint8))), dtype=np.int32) > 128


def blot(d, x, y, n, cols):
    """A chip / bloom: a short random walk of pixels (never a square), the colours from the edge in."""
    px, py = x, y
    for k in range(n):
        d.point((px % S, py), fill=cols[min(len(cols) - 1, k * len(cols) // n)])
        px += random.choice([-1, 0, 1]); py = max(0, min(S - 1, py + random.choice([-1, 0, 1])))


def compose(L, ramp, mask, rust_ramp):
    zn = np.asarray(P2.ramp_map(L, ramp, mode=3)); ru = np.asarray(P2.ramp_map(L, rust_ramp, mode=0))
    return Image.fromarray(np.where(mask[..., None], ru, zn).astype(np.uint8))


def streaks(d, n, y0, y1, c1, c2):
    """Wet streaks run down from the rim: broken, wandering a pixel, fading out."""
    for _ in range(n):
        x, y = random.randrange(S), random.randint(y0, y1)
        for k in range(random.randint(20, 120)):
            if random.random() < 0.82: d.point((x % S, y + k), fill=c1 if k % 7 else c2)
            if random.random() < 0.06: x += random.choice([-1, 1])
            if y + k >= S - 1: break


HOOPS = [S - 1 - int(zh * 512 * 1.047) for zh in (0.13, 0.40)]
# ---- galvanised tin, outside: the spangled zinc, dulled; rust low down and along the hoops' crowns where the zinc has
# worn through, white rust blooming at the foot, wet streaks running down from the rim, scuffs in the kick band
L = wrap(P2.grime(P2.stretch(P2.photo('rusty_metal_02'), k=0.4, mid=156), 16))
L = spangle(L, 200, 10)
mask = rustmask([(h - 5, h + 5, 18) for h in HOOPS] + [(S - 40, S, 14)], 146, 124)
im = compose(L, ZN, mask, RU)
d = ImageDraw.Draw(im)
streaks(d, 40, 236, 262, (182, 186, 184), (150, 156, 158))
for _ in range(70):  # the scuffs: short horizontal scratches in the kick band (z 0.05-0.2)
    x, y = random.randrange(S), random.randint(S - 104, S - 26)
    d.line([(x, y), (x + random.randint(3, 14), y + random.choice([-1, 0, 0, 1]))], fill=random.choice([(206, 210, 208), (104, 108, 110)]))
for _ in range(80): blot(d, random.randrange(S), random.randint(S - 50, S - 2), random.randint(6, 26), [(186, 184, 174), (208, 206, 196), (222, 220, 212)])
save(im, 'galv_tin')

# ---- galvanised tin, inside: darker (it lives in shadow), rustier, the tide lines of old rainwater near the bottom
L = wrap(P2.grime(P2.stretch(P2.photo('rusty_metal_02'), k=0.4, mid=120), 26))
im = compose(L, INNER, rustmask([(S - 80, S, 18)], 132, 112), RU[:4])
d = ImageDraw.Draw(im)
for y0, c in ((S - 76, (128, 104, 80)), (S - 92, (112, 96, 78))):  # tide lines, broken and wandering
    y = y0
    for x in range(S):
        if random.random() < 0.06: y = max(y0 - 2, min(y0 + 2, y + random.choice([-1, 1])))
        if random.random() < 0.7: d.point((x, y), fill=c)
save(im, 'galv_in')

# ---- the painted rim and handles: a deep green enamel, chipped to the zinc at the edges, rust in the chips
L = P2.grime(P2.stretch(P2.photo('green_metal_rust'), k=0.3, mid=150), 20)
im = P2.ramp_map(L, [(22, 54, 38), (30, 70, 48), (40, 88, 60), (52, 106, 74), (68, 126, 90)], mode=3)
d = ImageDraw.Draw(im)
for _ in range(110):
    x, y = random.randrange(S), random.randrange(S)
    for k in range(random.randint(1, 4)): blot(d, x + random.randint(-3, 3), y + random.randint(-2, 2), random.randint(14, 60), [(168, 172, 170), (140, 146, 146), RU[2], RU[1]])
save(im, 'galv_paint')

# ---- umbrella cloth: a tight polyester weave, its sheen in long lighter runs down the gores; the hem binding, dust low
for name, ramp in (('umb_navy', [(18, 24, 44), (24, 32, 58), (32, 42, 72), (42, 54, 88), (56, 70, 108), (74, 90, 128)]),
                   ('umb_wine', [(44, 14, 20), (60, 20, 28), (78, 28, 36), (96, 36, 44), (118, 48, 56), (140, 64, 70)])):
    L = P2.stretch(P2.photo('rough_linen'), k=0.25, mid=118)
    d = ImageDraw.Draw(L)
    for _ in range(60):  # sheen runs along the folds (v runs up the umbrella)
        x, y = random.randrange(S), random.randrange(S)
        d.line([(x, y), (x + random.randint(-3, 3), y + random.randint(40, 160))], fill=random.randint(150, 190), width=random.choice([2, 3, 4]))
    for _ in range(40):  # the deep creases
        x, y = random.randrange(S), random.randrange(S)
        d.line([(x, y), (x + random.randint(-2, 2), y + random.randint(30, 120))], fill=random.randint(40, 70), width=random.choice([1, 2]))
    im = P2.ramp_map(L.filter(ImageFilter.GaussianBlur(1.2)), ramp, mode=3)
    d = ImageDraw.Draw(im)
    for _ in range(50):  # dust and dried rain spots near the tip
        x, y = random.randrange(S), random.randint(S - 60, S - 1)
        d.point((x, y), fill=tuple(min(255, c + 46) for c in ramp[3]))
    save(im, name)
print('ok', [f for f in ('galv_tin', 'galv_in', 'galv_paint', 'umb_navy', 'umb_wine') if os.path.exists(os.path.join(OUT, f + '.png'))])
