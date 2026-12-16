#!/usr/bin/env python3
"""bake-signs.py: the lane's shop signs, laid out like real sign-painters' work in pixel type only (tools/pixprint.py
faces: Alagard for every name and line on a sign (the owner: big text is Alagard, never a low-res face blown up),
DotGothic16 for kana and kanji), set on the texture grid at whole-number scales (one font pixel = a block of texels,
nearest only: no blur, no smoothing), with a painted keyline and hard pixel drop shade only (no glow, no gradient), on
real board surfaces (ambientCG CC0 scans in the art cache) with light, real wear. The boards are drawn 4x and reduced
once, then the type is laid, then the wear goes over both. Layouts are in board px; the big fascias bake at R = 2
texels a board px (~400 px per metre) so the type's own pixels stay fine close up, and their scale numbers are in
those texels.
  sign:mikawaya   Mikawa-ya's fascia (src/world/CornerShop.js, 6.15 x 0.78 m; 2560 x 324)
  sign:tobacco    the closed tobacco shop's faded board (src/world/Neighbours.js, 3.9 x 0.55 m; 2048 x 288)
  sign:warehouse  the warehouse lettering by the park (src/world/Park.js, 4.6 x 1.34 m; 2048 x 596)
  sign:apt        Sakura Heights' name plate (src/world/Neighbours.js, 0.9 x 0.36 m; 384 x 154)
  sign:ramen      Ramen Yamada's signboard (src/places/ramen/Ramen.js, 2.3 x 0.46 m; 1600 x 320)
  sign:tokoya     Kaburagi's barbershop fascia (src/world/Tokoya.js, 4.64 x 0.58 m; 2320 x 290)
  sign:tokoya_price  its price board in the display window (0.42 x 0.56 m; 336 x 448)
  sign:tokoya_noren  its half-length noren over the door, three panels (1.62 x 0.5 m; 648 x 200)
Output: public/img/print/signs.webp + src/gfx/print/signs.json (read by the painters in src/gfx/textures.js and by
Ramen.js; main.js waits for the sheet before the world is built).
  python3 -I tools/bake-signs.py [--sheet out.png]
"""
import os, sys, importlib.util
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from printkit import font, CACHE, ROOT, cover, printed
import paperkit as PK
import pixprint as PX
PX.FACES.setdefault('dot', ('dotgothic16/DotGothic16-Regular.ttf', 16))
_bp = importlib.util.spec_from_file_location('bake_print', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bake-print.py'))
BP = importlib.util.module_from_spec(_bp); _bp.loader.exec_module(BP)

SS = 4  # supersampling
ACG = os.path.join(CACHE, 'acg')
OI = os.path.join(CACHE, 'oi')


def hexc(c, a=255): return ((c >> 16) & 255, (c >> 8) & 255, c & 255, a)


class Sign:
    """A sign face drawn at SS x its final size; every coordinate below is in board px (R texels each)."""
    def __init__(self, w, h, base, R=1):
        self.R, self.w, self.h = R, w * R, h * R
        self.im = Image.new('RGBA', (self.w * SS, self.h * SS), hexc(base))
        self.d = ImageDraw.Draw(self.im)
        self.late = []

    def surface(self, name, tint, k=1.0, scale=1.0):
        """Multiply a real surface scan (lightness only, normalised) over the face: paint over planks, enamel over steel."""
        src = Image.open(os.path.join(ACG, name + '.jpg')).convert('L')
        W, H = self.im.size
        s = cover(src.convert('RGB'), int(W * scale), int(H * scale)).convert('L').resize((W, H), Image.BICUBIC)
        L = np.asarray(s, np.float32) / 255; L = L / max(1e-3, L.mean())
        a = np.asarray(self.im, np.float32)
        g = np.clip(1 + (L - 1) * k, 0.7, 1.08)[..., None]
        a[..., :3] = np.clip(a[..., :3] * g, 0, 255)
        self.im = Image.fromarray(a.astype(np.uint8), 'RGBA'); self.d = ImageDraw.Draw(self.im)

    def rect(self, x, y, w, h, c, r=0, line=0):
        Q = SS * self.R
        box = [x * Q, y * Q, (x + w) * Q - 1, (y + h) * Q - 1]
        if line: self.d.rounded_rectangle(box, r * Q, outline=hexc(c), width=int(line * Q))
        else: self.d.rounded_rectangle(box, r * Q, fill=hexc(c))

    def circle(self, cx, cy, r, c, line=0):
        Q = SS * self.R
        box = [(cx - r) * Q, (cy - r) * Q, (cx + r) * Q, (cy + r) * Q]
        if line: self.d.ellipse(box, outline=hexc(c), width=int(line * Q))
        else: self.d.ellipse(box, fill=hexc(c))

    def photo(self, path, cx, cy, r, ring=None):
        """A real photo in a round frame (the ramen bowls on the board)."""
        Q = SS * self.R
        ph = printed(cover(Image.open(path).convert('RGB'), int(2 * r * Q), int(2 * r * Q)), sat=0.95, con=1.03)
        m = Image.new('L', ph.size, 0); ImageDraw.Draw(m).ellipse([0, 0, ph.size[0] - 1, ph.size[1] - 1], fill=255)
        self.im.paste(ph, (int((cx - r) * Q), int((cy - r) * Q)), m)
        if ring: self.circle(cx, cy, r, ring[0], line=ring[1])

    def text(self, s, x, y, face, scale, fill, anchor='mt', **kw):
        """Pixel type laid after the board is reduced: (x, y) board px of the ink box anchor, scale in final texels;
        kw: track, shadow, outline."""
        self.late.append((s, x * self.R, y * self.R, face, scale, fill, anchor, kw))

    def _type(self, im):
        P = PX.Sheet(self.w, self.h, 0xffffff); P.im = im; P.d = ImageDraw.Draw(im)
        for s, x, y, face, scale, fill, anchor, kw in self.late:
            P.text(s, x, y, face, scale, fill, anchor=anchor, **kw)
        return im

    def wear(self, k=0.25, seed=0, fade=0.0, grime='SurfaceImperfections009'):
        """Real-scan grime and a little sun fade (the paint's own age), then the one reduction to final size."""
        im = self._type(self.im.convert('RGB').resize((self.w, self.h), Image.LANCZOS)).convert('RGBA')
        a = np.asarray(im, np.float32) / 255
        if fade: a[..., :3] = np.clip(PK.fade_cmy(a[..., :3], fade), 0, 1)
        if k:
            src = Image.open(os.path.join(ACG, grime + '.jpg')).convert('L')
            rnd = np.random.default_rng(seed)
            ox, oy = rnd.integers(0, max(1, src.width - self.w)), rnd.integers(0, max(1, src.height - self.h))
            g = np.asarray(cover(src.convert('RGB'), max(self.w, 512), max(self.h, 512)).convert('L').crop((0, 0, self.w, self.h)).filter(ImageFilter.GaussianBlur(1.2)), np.float32) / 255
            g = g / max(1e-3, g.mean())
            a[..., :3] *= np.clip(1 + (g[..., None] - 1) * k, 0.72, 1.0)  # grime only darkens: no bright specks
        return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8), 'RGBA')


# ------------------------------------------------------------------ Mikawa-ya (general store fascia)
def mikawaya():
    W, H = 1280, 162
    S = Sign(W, H, 0x1d5438, R=2)
    S.surface('Planks012', None, k=0.35, scale=1.0)            # painted over tongue-and-groove boards
    S.rect(8, 8, W - 16, H - 16, 0xefe6cf, r=6, line=3)         # the cream keyline
    S.rect(15, 15, W - 30, H - 30, 0x123a26, r=3, line=1.2)
    # the shop's crest: a red disc with a cream ring and 三 (three bars: Mikawa)
    S.circle(88, H / 2, 54, 0xc33a2a); S.circle(88, H / 2, 46, 0xefe6cf, line=4)
    S.text('三', 88, H // 2, 'dot', 4, 0xf6eedb, anchor='mm', bold=1)
    # the name: Alagard at 8 texels a font px, a hard pixel drop shade
    S.text('MIKAWA-YA', 592, 24, 'ala', 8, 0xf3ead2, shadow=(1, 1, 0x0b2216), track=1)
    S.rect(176, 100, 832, 3, 0xd9b44a)
    S.text('GENERAL STORE - SAKE - RICE - GROCERIES', 592, 110, 'ala', 5, 0xe2bd55)
    # right panel: the name in kanji and the phone
    S.rect(1034, 26, 2, H - 52, 0xd9b44a)
    S.text('三河屋', 1146, 36, 'dot', 4, 0xf3ead2, shadow=(1, 1, 0x0b2216), bold=1)
    S.text('TEL 2-1048', 1146, 102, 'ala', 4, 0xe2bd55)
    return S.wear(k=0.12, seed=3, grime='SurfaceImperfections003')


# ------------------------------------------------------------------ the closed tobacco shop (old enamel, faded)
def tobacco():
    W, H = 1024, 144
    S = Sign(W, H, 0xeee3c6, R=2)
    S.surface('Paper004', None, k=0.2)
    S.rect(5, 5, W - 10, H - 10, 0x6a2a20, r=10, line=6)
    S.rect(17, 17, W - 34, H - 34, 0x6a2a20, r=6, line=1.5)
    S.circle(80, H / 2, 54, 0xb02a22); S.text('たばこ', 80, H // 2, 'dot', 4, 0xf4ead2, anchor='mm', bold=1)
    S.circle(W - 80, H / 2, 54, 0x2a4f8a); S.text('塩', W - 80, H // 2, 'dot', 4, 0xf4ead2, anchor='mm', bold=1)
    S.text('TOBACCO', W // 2, 26, 'ala', 8, 0xa22a20, track=2)
    S.text('SALT - STAMPS - POSTCARDS', W // 2, 92, 'ala', 5, 0x2a3f6a, track=1)
    return S.wear(k=0.3, seed=11, fade=0.34, grime='SurfaceImperfections003')


# ------------------------------------------------------------------ the warehouse by the park (painted on the boards)
def warehouse():
    W, H = 1024, 298
    S = Sign(W, H, 0xe6dfcd, R=2)
    S.surface('Planks012', None, k=0.35, scale=0.8)
    S.rect(26, 28, W - 52, H - 56, 0x2c4a78, line=5)
    S.text('KAMIYAMA', W // 2, 52, 'ala', 10, 0x2c4a78, track=1)
    S.text('WAREHOUSE CO.', W // 2, 128, 'ala', 6, 0x2c4a78, track=1)
    S.rect(W / 2 - 170, 190, 340, 3, 0xa8352a)
    S.text('No. 3 - 上山倉庫', W // 2, 202, 'ala', 4, 0xa8352a)
    return S.wear(k=0.25, seed=21, fade=0.25, grime='SurfaceImperfections003')


# ------------------------------------------------------------------ Sakura Heights (the apartment's name plate)
def apt():
    W, H = 384, 154
    S = Sign(W, H, 0xf2ead7)
    S.surface('Paper004', None, k=0.12)
    S.rect(4, 4, W - 8, H - 8, 0x6e4a32, r=8, line=5)
    S.rect(14, 14, W - 28, H - 28, 0x6e4a32, r=4, line=1.2)
    S.text('SAKURA', W // 2, 22, 'ala', 3, 0x7a2e4a, track=1)
    S.text('HEIGHTS', W // 2, 62, 'ala', 2, 0x7a2e4a, track=2)
    S.text('さくら荘', W // 2, 94, 'dot', 2, 0x3a2a1c, bold=1)
    return S.wear(k=0.12, seed=31, fade=0.1, grime='SurfaceImperfections003')


# ------------------------------------------------------------------ Ramen Yamada (dark-stained board, two real bowls)
def ramen():
    W, H = 800, 160
    S = Sign(W, H, 0x3a2418, R=2)
    S.surface('Wood051', None, k=0.6, scale=1.2)
    S.rect(6, 6, W - 12, H - 12, 0xd8b26a, r=4, line=3)
    S.photo(os.path.join(OI, '02866b5332267a21.jpg'), 82, H / 2, 56, ring=(0xd8b26a, 3))
    S.photo(os.path.join(OI, '5b1c17cb6d748fa0.jpg'), W - 82, H / 2, 56, ring=(0xd8b26a, 3))
    S.text('RAMEN', W // 2, 26, 'ala', 8, 0xf1e6cc, shadow=(1, 1, 0x140a06), track=2)
    S.rect(W / 2 - 190, 98, 380, 2, 0xc8402e)
    S.text('YAMADA - らーめん山田', W // 2, 106, 'ala', 4, 0xe25a40)
    return S.wear(k=0.1, seed=41, grime='SurfaceImperfections003')


# ------------------------------------------------------------------ Kaburagi barbershop (理容 カブラギ): navy enamel fascia
def tokoya():
    W, H = 1160, 145
    S = Sign(W, H, 0x1c2c50, R=2)
    S.surface('Metal009', None, k=0.25, scale=1.0)              # enamel over pressed steel
    S.rect(7, 7, W - 14, H - 14, 0xf1e8d0, r=8, line=3)          # the cream keyline
    S.rect(14, 14, W - 28, H - 28, 0x0f1a34, r=4, line=1.2)
    # the crest: a red disc ringed in cream with 理容 (barbering) in it
    S.circle(80, H / 2, 50, 0xb4222a); S.circle(80, H / 2, 43, 0xf1e8d0, line=3)
    S.text('理容', 80, H // 2, 'dot', 3, 0xf6eedb, anchor='mm', bold=1)
    S.text('KABURAGI', 545, 20, 'ala', 8, 0xf3ead2, shadow=(1, 1, 0x070d1c), track=1)
    S.rect(160, 98, 770, 3, 0xd6a63e)
    S.text('BARBER - HAIRCUTS - SHAVES - PERMS', 545, 107, 'ala', 4, 0xe2bd55, track=1)
    S.rect(968, 24, 2, H - 48, 0xd6a63e)
    S.text('かぶらぎ', 1062, 30, 'dot', 3, 0xf3ead2, shadow=(1, 1, 0x070d1c), bold=1)
    S.text('TEL 2-0831', 1062, 96, 'ala', 3, 0xe2bd55)
    return S.wear(k=0.12, seed=51, grime='SurfaceImperfections003')


def tokoya_price():
    W, H = 168, 224
    S = Sign(W, H, 0xf2ead4, R=2)
    S.surface('Paper004', None, k=0.15)
    S.rect(4, 4, W - 8, H - 8, 0x1c2c50, r=4, line=4)
    S.rect(11, 11, W - 22, H - 22, 0x1c2c50, r=2, line=1)
    S.text('料金', W // 2, 18, 'dot', 2, 0xb4222a, bold=1)
    S.text('PRICES', W // 2, 52, 'ala', 2, 0x1c2c50, track=1)
    S.rect(24, 78, W - 48, 1.5, 0xb4222a)
    rows = [('HAIRCUT', '1200'), ('SHAVE', '600'), ('SHAMPOO', '400'), ('PERM', '2500'), ('CHILD', '800')]
    for i, (a, b) in enumerate(rows):
        y = 88 + i * 24
        S.text(a, 22, y, 'ala', 1, 0x1c1816, anchor='lt')
        S.text(b + ' YEN', W - 22, y, 'ala', 1, 0x1c2c50, anchor='rt')
    S.text('CLOSED MONDAYS', W // 2, 206, 'ala', 1, 0xb4222a, anchor='mt')
    return S.wear(k=0.15, seed=53, fade=0.12, grime='SurfaceImperfections003')


def tokoya_noren():
    W, H = 648, 200
    S = Sign(W, H, 0x1a2a4e)
    S.surface('Paper006', None, k=0.35, scale=0.7)               # the weave of the indigo cotton
    for i, ch in enumerate('とこや'):
        cx = 108 + i * 216
        S.circle(cx, 92, 62, 0xe8e2d0, line=5)
        S.text(ch, cx, 92, 'dot', 5, 0xf2ecdc, anchor='mm', bold=1)
    S.rect(0, 0, W, 10, 0x121c36)
    S.text('KABURAGI', W // 2, 172, 'ala', 1, 0xd8d0bc, anchor='mt', track=2)
    return S.wear(k=0.2, seed=55, fade=0.18, grime='SurfaceImperfections005')


SIGNS = {'sign:mikawaya': mikawaya, 'sign:tobacco': tobacco, 'sign:warehouse': warehouse, 'sign:apt': apt, 'sign:ramen': ramen,
         'sign:tokoya': tokoya, 'sign:tokoya_price': tokoya_price, 'sign:tokoya_noren': tokoya_noren}

if __name__ == '__main__':
    ims = {k: fn() for k, fn in SIGNS.items()}
    out, idx = BP.pack(ims, 2564, alpha=False)
    if '--sheet' in sys.argv:
        p = sys.argv[sys.argv.index('--sheet') + 1]; out.convert('RGB').save(p); print('sheet', p, out.size)
    else:
        import json  # lossy WebP with smart chroma subsampling (the pixel type keeps its colour edges)
        PX.save_webp(out.convert('RGB'), os.path.join(BP.OUT, 'signs.webp'), near=False, quality=92)
        json.dump(idx, open(os.path.join(BP.REGIONS, 'signs.json'), 'w'), separators=(',', ':'))
        print('signs', out.size, os.path.getsize(os.path.join(BP.OUT, 'signs.webp')) // 1024, 'KB')
