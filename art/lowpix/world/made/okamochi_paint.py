"""Pixel-art textures for Ramen Yamada's okamochi (okamochi.py): one atlas for the box (okamochi.png, 1024 px; regions
in okamochi.py R) and one for the sliding front (okamochi_lid.png, 512 px). Painted pixel by pixel on fixed ramps
(no blur, no per-pixel noise): rolled-sheet aluminium brushed in long horizontal runs, soft dents (a shadowed and a lit
side, in steps), scuffs and scratches, dull handling smudges near the top, a darker grime line along the bottom where it
is set down; a duller, greasier inside with rings where bowls have stood; a worn black rubber grip with ridges; the
shop name 山田 / RAMEN YAMADA painted on the front in red (DotGothic16 and Jersey 20, pixel fonts at whole-number
scales), chipped and worn through, and old broth drips. Texel density: 1280 px/m outside.
Run: python3 art/lowpix/world/made/okamochi_paint.py"""
import os, sys
import numpy as np
from PIL import Image
H = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(H, '..', '..', '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
import pixprint as PX
PX.FACES.setdefault('dot', ('dotgothic16/DotGothic16-Regular.ttf', 16))
OUT = os.path.join(H, 'okamochi_tex')
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(4146)


def ramp(lo, hi, n):
    lo, hi = np.array(lo, float), np.array(hi, float)
    return np.array([lo + (hi - lo) * (k / (n - 1)) ** 0.9 for k in range(n)])


# cool aluminium greys (a slight blue in the shadows, warm in the lights), the inside duller and warmer
ALU = ramp((74, 80, 88), (228, 228, 224), 12)
ALU_IN = ramp((58, 58, 56), (176, 174, 166), 10)
RUB = ramp((18, 18, 20), (92, 90, 88), 7)
RED = ramp((96, 26, 22), (196, 64, 48), 6)
BROTH = ramp((92, 60, 30), (176, 128, 64), 5)


def brushed(w, h, mid, spread=1, run=(30, 240), streak=0.55):
    """Tone indices: long horizontal runs a step up or down from mid (rolled sheet's grain), rows drift slowly."""
    t = np.full((h, w), float(mid))
    drift = np.cumsum(rng.normal(0, 0.06, h)); drift -= drift.mean()
    t += np.clip(drift, -0.8, 0.8)[:, None]
    for y in range(h):
        x = int(rng.integers(-run[1], 0))
        while x < w:
            L = int(rng.integers(*run))
            if rng.random() < streak:
                t[y, max(0, x):max(0, min(w, x + L))] += rng.choice([-spread, spread, spread * 0.5, -spread * 0.5])
            x += L + int(rng.integers(4, 60))
    return t


def dents(t, n, size, depth=2.0):
    h, w = t.shape
    yy, xx = np.mgrid[0:h, 0:w]
    for _ in range(n):
        cx, cy, r = rng.uniform(0, w), rng.uniform(0, h), rng.uniform(*size)
        ang = rng.uniform(0, np.pi)
        dx, dy = xx - cx, yy - cy
        q = (dx / r) ** 2 + (dy / (r * rng.uniform(0.5, 0.9))) ** 2
        inside = q < 1
        side = np.cos(ang) * dx + np.sin(ang) * dy   # light from the top left: one side dark, the other lit
        t[inside & (side < -r * 0.15)] -= depth * (1 if rng.random() < 0.7 else 0.5)
        t[inside & (side > r * 0.25) & (q < 0.6)] += depth * 0.5
    return t


def scratches(t, n, amt, length=(6, 40)):
    h, w = t.shape
    for _ in range(n):
        x, y = rng.uniform(0, w), rng.uniform(0, h)
        a = rng.uniform(-0.6, 0.6) + (np.pi if rng.random() < 0.5 else 0)
        L = rng.uniform(*length)
        for s in np.arange(0, L, 0.7):
            px, py = int(x + np.cos(a) * s), int(y + np.sin(a) * s * 0.6)
            if 0 <= px < w and 0 <= py < h: t[py, px] += amt
    return t


def smudges(t, n, amt, ys=(0, 1), size=(8, 26)):
    """Dull handling marks: blotchy, stepped (a couple of tones), no soft edges."""
    h, w = t.shape
    yy, xx = np.mgrid[0:h, 0:w]
    for _ in range(n):
        cx, cy = rng.uniform(0, w), rng.uniform(ys[0] * h, ys[1] * h)
        for k in range(int(rng.integers(3, 7))):
            r = rng.uniform(*size) * 0.5
            ox, oy = cx + rng.normal(0, r), cy + rng.normal(0, r * 0.6)
            t[((xx - ox) / r) ** 2 + ((yy - oy) / (r * 0.7)) ** 2 < 1] -= amt
    return t


def to_rgb(t, R):
    i = np.clip(np.round(t), 0, len(R) - 1).astype(int)
    return R[i].astype(np.uint8)


def text_mask(s, face, scale):
    S = PX.Sheet(1200, 300, 0x000000)
    x0, y0, x1, y1 = S.text(s, 10, 10, face, scale, 0xffffff)
    a = np.asarray(S.image().convert('L')).astype(np.float32) / 255
    return a[int(y0):int(y1) + 1, int(x0):int(x1) + 1] > 0.5


atlas = np.zeros((1024, 1024, 3), np.uint8)
# --- the outside (0, 0, 640, 640): 0.5 x 0.5 m, v up from the bottom edge of the box (row 639 = the bottom)
t = brushed(640, 640, 7.0)
t = dents(t, 22, (10, 34))
t = scratches(t, 90, 2.0)
t = scratches(t, 40, -1.5, (4, 14))
t = smudges(t, 10, 1.0, (0.18, 0.36))                       # where hands go: high on the sides (the box is 0.36 m)
z = (639 - np.arange(640)) / 1280.0                          # metres above the bottom
t[(z < 0.03)] -= 1.0                                         # set down on counters and doorsteps: darker low down
t[(z < 0.012)] -= 1.0
gl = (np.abs(z - 0.017) < 0.0012)                            # the grime line where the sill meets the sheet
t[gl] -= 3.0
t[(np.abs(z - 0.0195) < 0.0008)] += 1.0                      # a lit edge above it (a fold)
t[(np.abs(z - 0.352) < 0.0012)] -= 2.0                       # grime in the fold under the rolled lip
atlas[0:640, 0:640] = to_rgb(t, ALU)
# --- the inside (640, 0, 384, 384): duller, greasy, rings where bowls stood, darker in the corners
t = brushed(384, 384, 5.0, 1, (20, 120), 0.4)
t = dents(t, 6, (8, 20), 1.5)
t = smudges(t, 8, 1.0, (0, 1), (10, 30))
yy, xx = np.mgrid[0:384, 0:384]
for _ in range(5):
    cx, cy, r = rng.uniform(40, 344), rng.uniform(40, 344), rng.uniform(26, 44)
    d = np.hypot(xx - cx, yy - cy)
    t[(np.abs(d - r) < 1.2)] -= 2.0
    t[(np.abs(d - r + 2) < 0.8)] += 0.8
t[(yy > 340)] -= 1.0
atlas[0:384, 640:1024] = to_rgb(t, ALU_IN)
# broth stains inside: a few dull brown blotches
blot = np.zeros((384, 384), bool)
for _ in range(4):
    cx, cy, r = rng.uniform(40, 344), rng.uniform(200, 370), rng.uniform(6, 14)
    blot |= ((xx - cx) / r) ** 2 + ((yy - cy) / (r * 0.6)) ** 2 < 1
sub = atlas[0:384, 640:1024]
sub[blot] = (sub[blot] * 0.55 + BROTH[1] * 0.45).astype(np.uint8)
# --- the grip sleeve (640, 384, 384, 128): 0.16 m along the bar (u), round it (v); black rubber, ridges, worn shiny
t = np.full((128, 384), 2.0)
u = np.arange(384)
ridge = ((u // 6) % 2 == 0)
t[:, ridge] += 1.0
t[:, (u % 6) == 0] -= 1.0
t += (rng.random((128, 384)) < 0.02) * 1.0
mid = (np.abs(u - 192) < 120)
t[40:90, mid] += 1.5                                         # worn to a shine where the fist goes
t[:, (u < 8) | (u > 375)] -= 1.0
atlas[384:512, 640:1024] = to_rgb(t, RUB)
# --- the brackets (640, 512, 384, 128): stamped sheet, a step darker than the box, worn bright on the edges
t = brushed(384, 128, 5.5, 1, (10, 80), 0.5)
t = scratches(t, 30, 2.0, (4, 16))
atlas[512:640, 640:1024] = to_rgb(t, ALU)
# --- the dark parts (640, 640, 384, 128): grooves, louvres, feet: grimy and oily
t = brushed(384, 128, 2.5, 1, (8, 40), 0.5)
t = smudges(t, 10, 1.0, (0, 1), (6, 18))
atlas[640:768, 640:1024] = to_rgb(t, ALU)
# --- rivets (0, 640, 256, 128): bright, slightly worn domes (the dome's own shape does the shading)
t = brushed(256, 128, 8.5, 1, (4, 20), 0.5)
atlas[640:768, 0:256] = to_rgb(t, ALU)
# the unused rest: mid grey (dilation margin)
atlas[768:, :] = ALU[6].astype(np.uint8)
atlas[640:768, 256:640] = ALU[6].astype(np.uint8)
Image.fromarray(atlas).save(os.path.join(OUT, 'okamochi.png'))

# --- the sliding front: 0.34 m across 512 px (1506 px/m), v up from 0.02 m (row 511)
t = brushed(512, 512, 7.5)
t = dents(t, 14, (10, 30))
t = scratches(t, 70, 2.0)
t = smudges(t, 6, 1.0, (0.05, 0.35), (10, 28))              # thumbs on the pull at the top
z = (511 - np.arange(512)) / 1506.0
t[(z < 0.012)] -= 1.5
t[(np.abs(z - 0.006) < 0.001)] -= 2.0
lid = to_rgb(t, ALU)
# the name: 山田 big, RAMEN YAMADA under it, brushed on in red, chipped and worn through where hands rub
paint = np.zeros((512, 512), bool)
k1 = text_mask('山田', 'dot', 8)
k2 = text_mask('RAMEN YAMADA', 'jersey20', 1)          # Jersey 20 at its native grid: the R reads at arm's length
y1 = 150; x1 = (512 - k1.shape[1]) // 2
paint[y1:y1 + k1.shape[0], x1:x1 + k1.shape[1]] |= k1
y2 = y1 + k1.shape[0] + 22; x2 = (512 - k2.shape[1]) // 2
paint[y2:y2 + k2.shape[0], x2:x2 + k2.shape[1]] |= k2
# a hand-painted rule under it
paint[y2 + k2.shape[0] + 12:y2 + k2.shape[0] + 16, x2:x2 + k2.shape[1]] = True
yy, xx = np.mgrid[0:512, 0:512]
chip = np.zeros((512, 512), bool)
for _ in range(70):
    cx, cy = rng.uniform(x1 - 10, 512 - x1 + 10), rng.uniform(y1, y2 + k2.shape[0] + 16)
    r = rng.uniform(1.5, 4.5)
    chip |= ((xx - cx) / r) ** 2 + ((yy - cy) / (r * 0.7)) ** 2 < 1
worn = (rng.random((512, 512)) < 0.05) & (np.abs(xx - 256) < 60)
show = paint & ~chip & ~worn
pt = 3.2 + (t - 7.5) * 0.5
pt[paint & np.roll(~paint, -2, axis=0)] -= 1.0              # the paint pooled a little at the bottom of each stroke
lid[show] = to_rgb(pt, RED)[show]
edge = paint & chip & ~np.roll(chip, 1, axis=1)
lid[edge] = to_rgb(np.full((512, 512), 9.5), ALU)[edge]   # the bare metal at a chip's edge catches the light
# old broth drips run down from the slot under the pull, dried thin: a faint tea-brown stain, never a painted bar
for _ in range(7):
    x = rng.uniform(40, 472); y0 = int(rng.uniform(400, 440)); L = int(rng.uniform(18, 56)); w0 = rng.uniform(1.6, 2.6)
    for i, y in enumerate(range(y0, min(511, y0 + L))):
        f = i / L
        x += rng.choice([0, 0, 0, 0.5, -0.5])               # runs wander a little down the brushing
        w = max(1, int(round(w0 * (1 - 0.5 * f))))
        a = 0.42 * (1 - 0.55 * f)
        xs = slice(int(x), int(x) + w)
        lid[y, xs] = (lid[y, xs] * (1 - a) + BROTH[1] * a).astype(np.uint8)
    yb = min(510, y0 + L); xs = slice(int(x) - 1, int(x) + w + 1)
    lid[yb, xs] = (lid[yb, xs] * 0.6 + BROTH[0] * 0.4).astype(np.uint8)   # the bead where it dried
Image.fromarray(lid).save(os.path.join(OUT, 'okamochi_lid.png'))
print('ok', OUT)
