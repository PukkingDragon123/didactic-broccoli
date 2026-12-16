"""Hand-painted pixel-art textures for Mikawa-ya's third set of fixtures (mk_fixtures2.py): the ice-cream chest freezer
(white enamel, its frosted well, the maker's enamel panel and the ices inside), the coir door mat, the kuji stand (its
prize board, header and the prizes hanging off it) and the hanging rack's goods (mk_fixtures.py mk_cig_rack: no tobacco,
the shop keeps gum, mints, matches, plasters, playing cards and film on it now). Same method as mk_paint.py /
mk_paint2.py: a CC0 photo de-lit and mapped onto a hand-picked ramp for the materials; everything printed is set with
tools/pixprint.py (Alagard for names, DotGothic16 for kana, PixelSans for small print), never anti-aliased, round real
photographs (Google Open Images, CC BY 2.0, the tools/bake-print.py PH table, credited in CREDITS.md). 512 px per metre.
    python3 art/lowpix/world/made/mk_paint3.py"""
import os, sys, random, importlib.util
from PIL import Image, ImageDraw, ImageFilter
H = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(H, '..', '..', '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'tools')); sys.path.insert(0, H)
from pixprint import Sheet, text_size
_s = importlib.util.spec_from_file_location('bake_print', os.path.join(ROOT, 'tools', 'bake-print.py'))
bp = importlib.util.module_from_spec(_s); _s.loader.exec_module(bp)
ph = bp.ph
import mk_paint2 as P2  # (its photo / ramp helpers; importing it repaints its own textures, which is harmless)
OUT = P2.OUT
random.seed(1971)
S = 512
INK, WHITE, RED = 0x231c1a, 0xfbf8f2, 0xc8241e


def save(im, name): im.save(os.path.join(OUT, name + '.png'))


def yen(Q, v, cx, cy, fill, k=2):
    """'20円' centred: the figures in PixelSans, the 円 in DotGothic16."""
    s = str(v); w1 = text_size(s, 'pxs', k)[0]; w2 = text_size('円', 'dot', max(1, k // 2))[0]
    x0 = int(cx - (w1 + 2 + w2) / 2)
    Q.text(s, x0, cy, 'pxs', k, fill, anchor='lm'); Q.text('円', x0 + w1 + 2, cy, 'dot', max(1, k // 2), fill, anchor='lm')


# ---- white enamel (the freezer's cabinet): a painted steel sheet, yellowed a little, grime low down, chips to the iron
L = P2.grime(P2.stretch(P2.photo('painted_metal_shutter'), k=0.25, mid=175), 22)
im = P2.ramp_map(L, [(176, 172, 160), (204, 200, 188), (222, 220, 210), (234, 232, 224), (242, 241, 236), (248, 247, 244)])
d = ImageDraw.Draw(im)
for _ in range(24):  # chips: a dark iron fleck in a ring of broken enamel
    x, y, r = random.randrange(S), random.randrange(S), random.choice([1, 1, 2, 2, 3])
    d.rectangle([x - r - 1, y - r - 1, x + r + 1, y + r], fill=(196, 190, 176)); d.rectangle([x - r, y - r, x + r - 1, y + r - 1], fill=(70, 58, 48))
save(im, 'enamel_white')

# ---- the frosted well: rime on the liner, blue-white, with the scraped streaks
L = P2.grime(P2.stretch(P2.photo('concrete_floor_worn_001'), k=0.6, mid=170), 12)
im = P2.ramp_map(L, [(150, 176, 196), (176, 200, 218), (198, 218, 232), (218, 232, 242), (234, 242, 248), (246, 250, 252)])
d = ImageDraw.Draw(im)
for _ in range(40):
    x, y = random.randrange(S), random.randrange(S)
    d.line([(x, y), (x + random.randint(30, 120), y + random.randint(-3, 3))], fill=(250, 252, 254), width=random.choice([2, 3]))
save(im, 'frost')

# ---- the freezer's enamel panel: an original maker, FUBUKI (a blizzard), on cobalt enamel, the ice in its window
Q = Sheet(512, 128, 0x1f4fa0)
Q.rect(0, 0, 512, 5, 0xf4f0e4); Q.rect(0, 123, 512, 5, 0xf4f0e4)
Q.rect(8, 12, 496, 104, 0x1a4290); Q.frame(8, 12, 496, 104, 0xf4f0e4, 2)
Q.rect(356, 18, 140, 92, 0xf4f0e4); Q.photo(ph('icecream'), 360, 22, 132, 84, f=(0.5, 0.5, 1.15), sat=1.0)
Q.text('FUBUKI', 184, 44, 'ala', 4, 0xfbf8f2, anchor='mm', outline=[(2, INK)])
Q.text('ふぶき アイスクリーム', 184, 92, 'dot', 2, 0xf6d23a, anchor='mm', outline=[(1, INK)])
save(Q.image(), 'ice_panel')

# ---- the ices: eight wrappers (128 x 128 each, 1024 px/m on a 12 cm bar) in a 512 x 256 sheet
ICES = [('いちご', 'strawberry', 0xe8506a, WHITE), ('メロン', 'melon', 0x4aa65a, WHITE), ('みかん', 'mikan', 0xf08a2a, WHITE),
        ('ココア', 'cocoa', 0x5a2e16, 0xf6d23a), ('バニラ', 'icecream', 0xf4ecd6, 0x1f4fa0), ('レモン', 'lemons', 0xf2d23a, 0x6a3a10),
        ('さくら', 'sakura', 0xf4a8c0, 0x7a1a3a), ('ソーダ', 'bubbles', 0x3a8ad8, WHITE)]
Q = Sheet(512, 256, 0xffffff)
for i, (nm, k, bg, fg) in enumerate(ICES):
    x0, y0 = (i % 4) * 128, (i // 4) * 128
    Q.rect(x0, y0, 128, 128, bg)
    Q.rect(x0, y0, 128, 8, 0xf4f0e4); Q.rect(x0, y0 + 120, 128, 8, 0xf4f0e4)          # the crimps
    for x in range(x0, x0 + 128, 4): Q.rect(x, y0 + 2, 2, 4, 0xd8d4c8); Q.rect(x, y0 + 122, 2, 4, 0xd8d4c8)
    Q.text('FUBUKI', x0 + 64, y0 + 20, 'pxs', 1, fg, anchor='mm')
    Q.rect(x0 + 10, y0 + 27, 108, 48, 0xf4f0e4); Q.photo(ph(k), x0 + 12, y0 + 29, 104, 44, f=(0.5, 0.5, 1.2), sat=1.0)
    Q.text(nm, x0 + 64, y0 + 92, 'dot', 2, fg, anchor='mm', outline=[(1, INK)])
    yen(Q, 30 if i % 3 else 50, x0 + 64, y0 + 113, fg, 1)
save(Q.image(), 'ice_stock')

# ---- the coir door mat: bristle (hessian, coarse, gold-brown), worn pale down the middle where feet go, the shop's
# greeting stencilled across it, a dark rubber edge (its own material)
W, Hh = 640, 288
L = P2.stretch(Image.open(os.path.join(P2.PH, 'hessian_230', 'diff.jpg')).convert('L').resize((W // 2, Hh // 2), Image.LANCZOS).resize((W, Hh), Image.NEAREST), k=1.2, mid=128)
wear = Image.new('L', (W, Hh), 0); dw = ImageDraw.Draw(wear)
dw.ellipse([W * 0.22, Hh * 0.08, W * 0.78, Hh * 0.92], fill=36); wear = wear.filter(ImageFilter.GaussianBlur(40))
L = Image.frombytes('L', L.size, bytes(min(255, a + b) for a, b in zip(L.tobytes(), wear.tobytes())))
L = P2.grime(L, 26, n=30, r=(14, 40))
im = P2.ramp_map(L, [(78, 52, 26), (104, 72, 36), (130, 92, 48), (154, 114, 62), (176, 136, 80), (196, 160, 104)], 0)
Q = Sheet(W, Hh, 0); Q.im = im; Q.d = ImageDraw.Draw(im)
Q.text('いらっしゃいませ', W // 2, Hh // 2 - 22, 'dot', 4, 0x160c04, anchor='mm', outline=[(1, 0x160c04)])  # (woven in: a heavier stroke)
Q.text('MIKAWA-YA', W // 2, Hh // 2 + 48, 'ala', 4, 0x160c04, anchor='mm')
im = Q.image(); d = ImageDraw.Draw(im)
for _ in range(500):  # bristle ends catching the light, grit trodden in
    x, y = random.randrange(W), random.randrange(Hh)
    d.point((x, y), fill=(206, 172, 116) if random.random() < 0.6 else (52, 40, 30))
save(im, 'coir')
im = P2.ramp_map(P2.grime(P2.stretch(P2.photo('concrete_floor_worn_001'), k=0.4, mid=120), 14), [(26, 26, 26), (36, 36, 34), (46, 46, 44), (58, 58, 54), (70, 68, 64)])
save(im, 'mat_rubber')

# ---- the kuji stand: the prize board (pull a paper tab, ten yen a go), its enamel header, the prizes hanging off it
Q = Sheet(512, 512, 0xf6efe0)
Q.photo('acg:Paper001', 0, 0, 512, 512, f=(0.5, 0.5, 1.0), sat=0.6, con=1.0)
Q.rect(0, 0, 512, 92, RED); Q.rect(0, 92, 512, 4, INK)
Q.text('ATARI KUJI', 256, 34, 'ala', 4, WHITE, anchor='mm', outline=[(2, INK)])
Q.text('あたりくじ 1回 10円', 256, 74, 'dot', 2, 0xf6d23a, anchor='mm')
for k, (ref, lab) in enumerate([('robot', '1等'), ('plane', '2等'), ('dino', '3等'), ('ship', '4等')]):
    x = 12 + k * 124
    Q.rect(x, 106, 116, 112, INK); Q.photo(ph(ref), x + 4, 110, 108, 80, f=(0.5, 0.5, 1.2), sat=1.05)
    Q.text(lab, x + 58, 204, 'dot', 2, 0xffd23f, anchor='mm')
cols = [0xf6a0b8, 0xf8e080, 0xa8d8f0, 0xb8e8a0]
rn = random.Random(17)
for j in range(8):
    for i in range(12):
        x, y = 18 + i * 40, 232 + j * 30
        if rn.random() < 0.28: Q.rect(x, y, 34, 24, 0xd8c8a8); Q.rect(x, y, 34, 2, 0xc0ae8a); continue  # a tab pulled
        c = cols[(i + j) % 4]
        Q.rect(x, y, 34, 24, c); Q.rect(x, y + 11, 34, 2, 0x8a7a6a); Q.frame(x, y, 34, 24, 0x8a7a6a, 1)
save(Q.image(), 'kuji_board')
Q = Sheet(512, 96, RED)
Q.rect(0, 0, 512, 4, 0xf4f0e4); Q.rect(0, 92, 512, 4, 0xf4f0e4); Q.frame(8, 10, 496, 76, 0xf4f0e4, 2)
Q.text('くじびき', 150, 48, 'dot', 4, WHITE, anchor='mm', outline=[(2, INK)])
Q.text('PRIZES!', 370, 48, 'ala', 3, 0xf6d23a, anchor='mm', outline=[(2, INK)])
save(Q.image(), 'kuji_sign')
Q = Sheet(512, 128, 0xffffff)
for i, (k, nm, bg) in enumerate([('robot', 'ROBO', 0xe8b830), ('tank', 'TANK', 0x3aa65a), ('plane', 'JET', 0x2a5aa8), ('lollipop', 'POP', 0xe8506a)]):
    x0 = i * 128
    Q.rect(x0, 0, 128, 128, bg); Q.rect(x0, 0, 128, 14, 0xf4f0e4); Q.ellipse(x0 + 58, 3, 12, 8, bg)   # the header and its hole
    Q.rect(x0 + 8, 20, 112, 80, 0xf4f0e4); Q.photo(ph(k), x0 + 10, 22, 108, 76, f=(0.5, 0.5, 1.2), sat=1.05)
    Q.text(nm, x0 + 64, 113, 'ala', 1, WHITE, anchor='mm', outline=[(1, INK)])
save(Q.image(), 'kuji_prize')

# ---- the hanging rack's goods (8 faces of 64 x 96 px in a 512 x 96 strip, mk_cig_rack's 'packs'): gum, mints, matches,
# playing cards, tea, lemon drops, melon candy, mikan jelly; each with its photo, name and price
GOODS = [('GUM', 'ガム', 'strawberry', 0xe8506a, WHITE), ('MINTS', 'ミント', 'bubbles', 0x3aa6a0, WHITE),
         ('MATCH', 'マッチ', 'matchbox', 0xc8241e, 0xf6d23a), ('CARDS', 'カード', 'sakura', 0x2a5aa8, WHITE),
         ('TEA', 'おちゃ', 'teafield', 0x5a8a4a, WHITE), ('DROPS', 'あめ', 'lemons', 0xf2d23a, 0x1c1816),
         ('CANDY', 'メロン', 'melon', 0x3aa65a, WHITE), ('JELLY', 'みかん', 'mikan', 0xf08a2a, WHITE)]
Q = Sheet(512, 96, 0xffffff)
for i, (en, kana, k, bg, fg) in enumerate(GOODS):
    x0 = i * 64
    Q.rect(x0, 0, 64, 96, bg); Q.rect(x0, 0, 64, 6, 0xf4f0e4)
    Q.text(en, x0 + 32, 13, 'pxs', 1, fg, anchor='mm')
    Q.rect(x0 + 5, 21, 54, 40, 0xf4f0e4); Q.photo(ph(k), x0 + 6, 22, 52, 38, f=(0.5, 0.5, 1.25), sat=1.0)
    Q.text(kana, x0 + 32, 72, 'dot', 1, fg, anchor='mm')
    Q.rect(x0 + 4, 81, 56, 12, 0xf4f0e4); yen(Q, [20, 30, 10, 100, 50, 10, 20, 30][i], x0 + 32, 87, INK, 1)
save(Q.image(), 'packs')
print('ok', [f for f in ('enamel_white', 'frost', 'ice_panel', 'ice_stock', 'coir', 'mat_rubber', 'kuji_board', 'kuji_sign', 'kuji_prize', 'packs') if os.path.exists(os.path.join(OUT, f + '.png'))])
