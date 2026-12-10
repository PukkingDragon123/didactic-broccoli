"""The soggy fishing magazine fished out of the river (r7_props.py magazine_soggy, world.json `magazine_soggy` is
`direct`): one 512 px atlas painted here. The front cover (0..384 x 0..512) is a made-up 1987 issue of TSURI MONTHLY:
the real koi photo already in the game (public/img/photos/prints/koi_fish.jpg, credited in CREDITS.md), the masthead in
GG Display, the kana in DotGothic16, cover lines in Jersey 20, all pixel type set on the grid; then the river's work:
colours bled and washed out, brown tide marks, wrinkles, the print gone soft where the paper swelled. The right strip
holds the back cover (a sun-faded advert photo, sunflowers.jpg) and the swollen page block.
Run: python3 art/lowpix/world/made/magazine_paint.py"""
import os, sys, random, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance
H = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(H, '..', '..', '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
import pixprint as PX
PX.FACES.setdefault('dot', ('dotgothic16/DotGothic16-Regular.ttf', 16))
random.seed(1987)
OUT = os.path.join(H, 'r7_tex', 'magazine.png')


def cover_photo(path, w, h, fx=0.5, fy=0.5):
    im = Image.open(path).convert('RGB')
    s = max(w / im.width, h / im.height)
    im = im.resize((int(im.width * s + 0.5), int(im.height * s + 0.5)), Image.LANCZOS)
    x, y = int((im.width - w) * fx), int((im.height - h) * fy)
    return im.crop((x, y, x + w, y + h))


# ------------------------------------------------------------------ the front cover, printed
C = PX.Sheet(384, 512, 0xf4efe2)
C.im.paste(cover_photo(os.path.join(ROOT, 'public/img/photos/prints/koi_fish.jpg'), 384, 400, 0.5, 0.5), (0, 112))
C.rect(0, 0, 384, 112, 0x1d4e8f)
C.text('TSURI', 14, 16, 'ggd', 3, 0xfff6e0, shadow=(2, 2, 0x0c2244))
C.text('MONTHLY', 372, 18, 'ggd', 1, 0xffd23f, anchor='rt')
C.text('釣り月刊', 372, 42, 'dot', 2, 0xfff6e0, anchor='rt')
C.text('JULY 1987  No.7', 14, 88, 'jersey20', 1, 0xbcd4f0)
C.text('¥380', 372, 88, 'jersey20', 1, 0xffd23f, anchor='rt')
C.rect(0, 112, 384, 3, 0xffd23f)
C.text('CARP SEASON!', 16, 132, 'jersey20', 2, 0xffd23f, outline=[(1, 0x1c1816)])
C.text('RIGS FOR THE RIVER', 16, 196, 'jersey20', 1, 0xfff6e0, outline=[(1, 0x1c1816)])
C.text('BEST BAITS OF SUMMER', 16, 222, 'jersey20', 1, 0xfff6e0, outline=[(1, 0x1c1816)])
C.rrect(262, 412, 108, 66, 0xe8402a, r=4, line=0x1c1816, t=2)
C.text('BIG', 316, 420, 'jersey20', 1, 0xfff6e0, anchor='mt')
C.text('CATCH', 316, 446, 'jersey20', 1, 0xfff6e0, anchor='mt')
cov = C.image().convert('RGB')

# ------------------------------------------------------------------ the strip: back cover advert, page block
strip = Image.new('RGB', (128, 512), (232, 224, 204))
strip.paste(cover_photo(os.path.join(ROOT, 'public/img/photos/prints/sunflowers.jpg'), 128, 170), (0, 0))
d = ImageDraw.Draw(strip)
for y in range(172, 512, 3): d.line([(0, y), (128, y)], fill=(214 + random.randint(-10, 6), 206 + random.randint(-10, 6), 186 + random.randint(-8, 6)))
atlas = Image.new('RGB', (512, 512)); atlas.paste(cov, (0, 0)); atlas.paste(strip, (384, 0))

# ------------------------------------------------------------------ a week in the river
a = np.asarray(atlas).astype(np.float32) / 255
grey = a.mean(-1, keepdims=True)
a = a * 0.55 + grey * 0.45                                     # the inks bled and faded
a = a * 0.8 + np.array([0.86, 0.82, 0.7]) * 0.2                # silt-yellowed paper showing through
yy, xx = np.mgrid[0:512, 0:512]
stain = np.zeros((512, 512), np.float32)
for _ in range(7):                                             # tide marks: a dark ring where each puddle dried
    cx, cy, r = random.uniform(0, 512), random.uniform(0, 512), random.uniform(50, 160)
    th = np.arctan2(yy - cy, xx - cx)
    rr = r * (1 + 0.12 * np.sin(3 * th + random.uniform(0, 6)) + 0.07 * np.sin(7 * th + random.uniform(0, 6)))
    dist = np.hypot(xx - cx, yy - cy)
    stain += np.clip(1 - np.abs(dist - rr) / 3.0, 0, 1) * 0.55 + (dist < rr) * 0.08
for _ in range(16):                                            # wrinkles: a dark crease with a lit side
    x0, y0 = random.uniform(0, 512), random.uniform(0, 512); ang = random.uniform(0, math.pi); L = random.uniform(60, 220)
    nx, ny = -math.sin(ang), math.cos(ang)
    t = (xx - x0) * math.cos(ang) + (yy - y0) * math.sin(ang); s = (xx - x0) * nx + (yy - y0) * ny
    on = (t > 0) & (t < L)
    a[on & (np.abs(s) < 1.2)] *= 0.82
    a[on & (s > 1.2) & (s < 3)] = np.minimum(1, a[on & (s > 1.2) & (s < 3)] * 1.08)
a *= (1 - np.clip(stain, 0, 0.6)[..., None] * np.array([0.35, 0.45, 0.6]))
img = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
# the print swelled soft where it soaked (the lower right), crisp elsewhere
soft = img.filter(ImageFilter.BoxBlur(1))
m = Image.fromarray((np.clip((xx + yy - 520) / 260, 0, 1) * 255).astype(np.uint8))
img = Image.composite(soft, img, m)
img.save(OUT)
print('ok', OUT)
