#!/usr/bin/env python3
"""bake-mkgoods.py: the printed labels of Mikawa-ya's stock (art/lowpix/world/made/mk_goods_spec.py), one rect per
product laid out per its template's REGIONS (the UVs of the Blender packs, mk_goods.py), set in pixel type (Alagard for
the names, DotGothic16 for kana and kanji, PixelSans for the small print) over Google Open Images photos (CC BY 2.0,
the bake-print.py PH table, credited in CREDITS.md). The makers and products are the game's own.
  python3 tools/bake-mkgoods.py [--sheet out.png]
-> public/img/print/mkgoods.webp (near-lossless) and src/data/mkgoods.json (per product: template, size, names, price,
   label rect), read by src/world/mikawayaGoods.js."""
import importlib.util, json, math, os, random, sys, zlib
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..', 'art', 'lowpix', 'world', 'made'))
from PIL import Image
from printkit import mixc, ROOT
from pixprint import Sheet, text_size, save_webp
from mk_goods_spec import P, TEMPLATES, rect_px

_s = importlib.util.spec_from_file_location('bake_print', os.path.join(HERE, 'bake-print.py'))
bp = importlib.util.module_from_spec(_s); _s.loader.exec_module(bp)
ph, pack, pyen, vtext, on, INK, WHITE, RED, Y = bp.ph, bp.pack, bp.pyen, bp.vtext, bp.on, bp.INK, bp.WHITE, bp.RED, bp.Y

def hexc(c): return c if isinstance(c, int) else (c[0] << 16) | (c[1] << 8) | c[2]
def mix(a, b, t): return hexc(mixc(a, b, t))
def dark(c, t=0.35): return mix(c, 0, t)
def light(c, t=0.5): return mix(c, 0xffffff, t)
SILVER, SILVER_HI, SILVER_LO = 0xb4b8be, 0xe2e6ea, 0x7c8088
GOLDTIN, GOLDTIN_HI, GOLDTIN_LO = 0xc8a85a, 0xead08a, 0x8a6e30

# what the backs say (short, plain, the way real packs read)
ING = {
    'bag_potato': 'potatoes, vegetable oil, salt', 'bag_ebi': 'wheat flour, shrimp, starch, sugar, salt', 'bag_corn': 'corn grits, vegetable oil, salt, cheese powder',
    'bag_caramel': 'corn, sugar, butter, peanuts, salt', 'bag_senbei': 'rice, soy sauce, sugar', 'bag_nori': 'potatoes, vegetable oil, salt, green laver',
    'bag_karinto': 'wheat flour, brown sugar, vegetable oil', 'bag_konpeito': 'sugar, flavouring, colours', 'bag_drops': 'sugar, starch syrup, fruit juice, acidulant',
    'bag_popcorn': 'corn, vegetable oil, butter, salt', 'bag_surume': 'squid, sugar, salt, sorbitol', 'bag_strawb': 'sugar, strawberry juice, gelling agent',
    'egg_ten': 'keep refrigerated. cook well before eating.', 'rice_5kg': 'domestic rice, single origin, new crop', 'rice_2kg': 'domestic rice, blended',
}
FOCUS = {  # photo crops (fx, fy, zoom) where the default misses the subject
    'octopus': (0.5, 0.5, 1.4), 'cows': (0.5, 0.6, 1.3), 'fuji': (0.5, 0.42, 1.2), 'wrestling': (0.5, 0.4, 1.2), 'cat': (0.5, 0.4, 1.3),
}
def f_of(k, z=1.2): return FOCUS.get(k, (0.5, 0.5, z))
def jan(q): return '49' + '%010d' % (zlib.crc32(q['id'].encode()) % 10 ** 10)
NEW = {'bag_corn', 'cup_tantan', 'pet_lemon', 'can_melon', 'box_cereal', 'gab_strawb'}
DAGASHI = {'bag_konpeito', 'bag_drops', 'bag_strawb', 'box_caramel', 'box_ramune', 'box_gum', 'box_matches'}


class L:
    """One product's label: its pixel rect, the template's regions as pixel boxes."""
    def __init__(self, q):
        self.q = q; self.T = TEMPLATES[q['t']]
        self.W, self.H = rect_px(q)
        self.S = Sheet(self.W, self.H, q['ground'])
        self.rn = random.Random(q['id'])
    def box(self, reg):
        x, y, w, h = self.T['regions'][reg]
        X, Y = int(round(x * self.W)), int(round(y * self.H))
        return X, Y, int(round((x + w) * self.W)) - X, int(round((y + h) * self.H)) - Y


# ------------------------------------------------------------------ shared pieces
def maker_tag(S, q, x, y, anchor='lt', ink=None, paper=WHITE):
    return S.tag(x, y, q['maker'], fill=paper, ink=ink or dark(q['accent'] if q['accent'] != 0xffffff else q['ground'], 0.2), line=dark(q['ground'], 0.4), anchor=anchor, pad=2)

def kana_size(s, w, k=2):
    """The biggest DotGothic16 setting of s that fits w: (scale, lines, height)."""
    for kk in range(k, 0, -1):
        tw, th = text_size(s, 'dot', kk)
        if tw <= w: return kk, [s], th
    th = text_size(s, 'dot', 1)[1]; h1 = (len(s) + 1) // 2
    return 1, [s[:h1], s[h1:]], 2 * th + 2

def kana(S, s, cx, cy, w, fill, k=2, outline=None):
    """s centred on (cx, cy), at the biggest scale that fits w (two lines at 1x when even that is too wide)."""
    kk, lines, hh = kana_size(s, w, k)
    th = text_size(lines[0], 'dot', kk)[1]
    for i, l in enumerate(lines):
        S.text(l, cx, cy - hh / 2 + th / 2 + i * (th + 2), 'dot', kk, fill, anchor='mm', outline=outline)
    return hh

def eng(S, s, cx, y, w, fill, outline=None):
    """An English name, Alagard when it fits, else PixelSans (wrapped); returns the y below."""
    if text_size(s, 'ala', 1)[0] <= w: S.text(s, cx, y, 'ala', 1, fill, anchor='mt', outline=outline); return y + text_size(s, 'ala', 1)[1] + 3
    if text_size(s.upper(), 'pxs', 1)[0] <= w: S.text(s.upper(), cx, y, 'pxs', 1, fill, anchor='mt'); return y + 14
    return S.para(s.upper(), cx - w / 2, y, w, 'pxs', 1, fill, align='m')

def name_block(S, q, cx, y, w, kscale=2, accent_band=True):
    """The kana name (DotGothic16), the English name (Alagard) under it, centred on cx; returns the y below."""
    g, a = q['ground'], q['accent']
    kh = kana_size(q['kana'], w - 6, kscale)[2]
    if accent_band:
        S.rect(cx - w / 2, y, w, kh + 8, a); S.rect(cx - w / 2, y + kh + 8, w, 2, dark(a))
        kana(S, q['kana'], cx, y + 4 + kh / 2, w - 6, on(a), kscale)
        y += kh + 12
    else:
        kana(S, q['kana'], cx, y + kh / 2, w - 6, a, kscale, outline=[(1, on(a) if on(a) != on(g) else dark(g, 0.5))])
        y += kh + 4
    return eng(S, q['name'], cx, y, w - 4, on(g))

def window(S, k, x, y, w, h, r=6, line=None, z=1.2):
    """A photo window with stepped round corners and a hard keyline."""
    x, y, w, h = int(x), int(y), int(w), int(h)
    if line is not None: S.rrect(x - 2, y - 2, w + 4, h + 4, line, r=r + 1)
    pts = []
    for cx, cy, a0 in ((x + w - r, y + r, -90), (x + w - r, y + h - r, 0), (x + r, y + h - r, 90), (x + r, y + r, 180)):
        for i in range(5): a = math.radians(a0 + 90 * i / 4); pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    S.photo(ph(k), x, y, w, h, f=f_of(k, z), sat=0.98, clip=pts)

def oval(S, k, x, y, w, h, line=None, z=1.2):
    x, y, w, h = int(x), int(y), int(w), int(h)
    if line is not None: S.ellipse(x - 2, y - 2, w + 4, h + 4, line)
    pts = [(x + w / 2 + w / 2 * math.cos(2 * math.pi * i / 40), y + h / 2 + h / 2 * math.sin(2 * math.pi * i / 40)) for i in range(40)]
    S.photo(ph(k), x, y, w, h, f=f_of(k, z), sat=0.98, clip=pts)

def fine_lines(S, x, y, w, h, ink, step=3, rn=None):
    """Body copy too small to set (newsprint, the back of a cover): rows of 1 px word strokes with gaps."""
    rn = rn or random.Random(w * 7 + h)
    for yy in range(int(y), int(y + h), step):
        xx = int(x); end = int(x + w - rn.randint(0, 6) if rn.random() < 0.2 else x + w)
        while xx < end:
            L_ = rn.randint(3, 9)
            S.rect(xx, yy, min(L_, end - xx), 1, ink); xx += L_ + rn.choice((2, 2, 3))

def small_print(S, q, x, y, w, ink, maxy):
    ing = ING.get(q['id'], {'cup': 'noodles, soup base, dried vegetables', 'pet': 'water, %s' % q['name'].lower(), 'can': '%s, water, sugar' % q['name'].lower(),
                            'tin': '%s, water, salt' % q['name'].lower(), 'gable': 'milk' if 'Milk' in q['name'] else 'fruit juice', 'box': 'see the side panel',
                            'deterg': 'surfactants, softener, fragrance', 'blister': 'keep away from small children'}.get(q['t'], ''))
    y = S.para('INGREDIENTS: ' + ing.upper(), x, y, w, 'pxs', 1, ink, maxy=maxy)
    if maxy - y > 30:
        y = S.para('KEEP AWAY FROM SUNLIGHT AND HEAT.', x, y + 2, w, 'pxs', 1, ink, maxy=maxy)
    if maxy - y > 22: y = S.para('%s CO. TOKYO' % q['maker'], x, y + 2, w, 'pxs', 1, ink, maxy=maxy)
    return y

def crimp(S, x, y, w, h, c):
    """A heat-sealed crimp: fine vertical ridges, a lit row and a shade row."""
    S.rect(x, y, w, h, c)
    for xx in range(int(x), int(x + w), 3): S.rect(xx, y, 1, h, dark(c, 0.22))
    S.rect(x, y, w, 1, light(c, 0.35)); S.rect(x, y + h - 1, w, 1, dark(c, 0.3))

def new_roundel(S, cx, cy, r=13):
    S.roundel(cx, cy, r, fill=RED, line=WHITE, t=1); S.text('NEW', cx, cy, 'pxs', 1, WHITE, anchor='mm')

def price_roundel(S, q, cx, cy, r=15):
    S.roundel(cx, cy, r, fill=Y, line=INK, t=1); pyen(S, q['price'], cx, cy, RED, k=1)

def metal(S, x, y, w, h, base=SILVER, hi=SILVER_HI, lo=SILVER_LO, rows=None):
    """Bare aluminium / tinplate in stepped tones: rows [(fraction, 'h'|'l'|'b')] of hard lit and shade lines."""
    S.rect(x, y, w, h, base)
    for fr, k in (rows or ()):
        yy = int(y + fr * h)
        S.rect(x, yy, w, 1, hi if k == 'h' else lo if k == 'l' else base)

def disc_metal(S, x, y, w, h, base, hi, lo, rings=(1.0, 0.86, 0.6)):
    for i, r in enumerate(rings):
        c = (base, lo, hi, base)[i % 4] if i else lo
        S.ellipse(x + w * (1 - r) / 2, y + h * (1 - r) / 2, w * r, h * r, c)
        if i == 0: S.ellipse(x + w * 0.06, y + h * 0.06, w * 0.88, h * 0.88, base)


# ------------------------------------------------------------------ the templates
def bag(L_):
    S, q, g, a = L_.S, L_.q, L_.q['ground'], L_.q['accent']
    fx, fy, fw, fh = L_.box('front'); bx, by, bw, bh = L_.box('back')
    c = int(round(0.075 * fh))
    # front
    S.rect(fx, fy, fw, fh, g)
    S.rect(fx, fy + c, fw, 4, a)
    maker_tag(S, q, fx + 6, fy + c + 8)
    if q['id'] in NEW: new_roundel(S, fx + fw - 18, fy + c + 20)
    elif q['id'] in DAGASHI: price_roundel(S, q, fx + fw - 20, fy + c + 22)
    y = name_block(S, q, fx + fw / 2, fy + c + 30, fw - 8)
    ph_h = fy + fh - c - 14 - y
    if q['photo'] and ph_h > 24:
        oval(S, q['photo'], fx + 10, y + 2, fw - 20, ph_h, line=WHITE if on(g) == INK else a)
    if q.get('sub'):
        sw = text_size(q['sub'], 'pxs')[0] + 12
        S.ribbon(fx + fw / 2 - sw / 2, fy + fh - c - 24, sw, 13, a, line=dark(a), notch='lr')
        S.text(q['sub'], fx + fw / 2, fy + fh - c - 18, 'pxs', 1, on(a), anchor='mm')
    S.text('NET %dg' % (40 + 10 * (zlib.crc32(q['id'].encode()) % 8)), fx + fw - 4, fy + fh - c - 3, 'pxs', 1, on(g), anchor='rb')
    crimp(S, fx, fy, fw, c, dark(g, 0.12)); crimp(S, fx, fy + fh - c, fw, c, dark(g, 0.12))
    # back: the white panel, the small print, the barcode
    S.rect(bx, by, bw, bh, light(g, 0.25))
    pw = bw - 16
    S.rect(bx + 8, by + c + 8, pw, bh - 2 * c - 16, WHITE); S.frame(bx + 8, by + c + 8, pw, bh - 2 * c - 16, dark(g, 0.3))
    S.text(q['name'].upper(), bx + bw / 2, by + c + 13, 'pxs', 1, INK, anchor='mt', maxw=pw - 6)
    yb = by + bh - c - 12 - 30
    small_print(S, q, bx + 13, by + c + 28, pw - 10, INK, yb - 4)
    if pw >= 116: S.barcode(int(bx + bw / 2 - 47), yb, jan(q), h=16)
    crimp(S, bx, by, bw, c, dark(g, 0.12)); crimp(S, bx, by + bh - c, bw, c, dark(g, 0.12))


def cup(L_):
    S, q, g, a = L_.S, L_.q, L_.q['ground'], L_.q['accent']
    wx, wy, ww, wh = L_.box('wall'); lx, ly, lw, lh = L_.box('lid'); tx, ty, tw, th = L_.box('tab')
    lip, foot = int(0.1 * wh), int(0.94 * wh)
    S.rect(wx, wy, ww, wh, g)
    S.rect(wx, wy + lip, ww, 3, a); S.rect(wx, wy + foot - 6, ww, 6, a)
    fc = wx + ww / 2  # the front
    # the band with the kana on the front, the photo on the right side, the maker round the back
    band_y = wy + lip + 16
    kh = text_size(q['kana'], 'dot', 2)[1]
    S.rect(wx, band_y, ww, kh + 8, a); S.rect(wx, band_y + kh + 8, ww, 2, dark(a))
    kana(S, q['kana'], fc, band_y + 4 + kh / 2, ww * 0.36, on(a))
    S.text(q['name'].upper(), fc, wy + lip + 5, 'pxs', 1, on(g), anchor='mt')
    S.text(q['maker'], fc, band_y + kh + 14, 'ala', 1, on(g), anchor='mt')
    window(S, q['photo'], wx + ww * 0.68, band_y - 4, ww * 0.24, foot - band_y - 4 - 6, r=5, line=WHITE)
    S.roundel(wx + ww * 0.33, wy + foot - 22, 12, fill=WHITE, line=INK, t=1); S.text('3', wx + ww * 0.33, wy + foot - 26, 'pxs', 1, INK, anchor='mm')
    S.text('MIN', wx + ww * 0.33, wy + foot - 17, 'pxs', 1, INK, anchor='mm')
    S.text(q['maker'], wx + ww * 0.06, wy + lip + 6, 'pxs', 1, on(g))
    if q['id'] in NEW: new_roundel(S, wx + ww * 0.6, wy + lip + 14, 11)
    S.rect(wx, wy, ww, lip, light(g, 0.4)); S.rect(wx, wy + lip - 2, ww, 1, dark(g, 0.2)); S.rect(wx, wy + 2, ww, 1, WHITE)  # the rolled lip
    S.rect(wx, wy + foot, ww, wh - foot, light(g, 0.3))
    # the lid: paper and foil, the logo, the tab side at the bottom (the front)
    S.rect(lx, ly, lw, lh, light(g, 0.15))
    S.ellipse(lx + 1, ly + 1, lw - 2, lh - 2, dark(g, 0.15)); S.ellipse(lx + 4, ly + 4, lw - 8, lh - 8, WHITE)
    S.ellipse(lx + 10, ly + 10, lw - 20, lh - 20, a)
    if text_size(q['kana'], 'dot', 1)[0] <= lw - 26: S.text(q['kana'], lx + lw / 2, ly + lh / 2 - 6, 'dot', 1, on(a), anchor='mm')
    else: S.text(q['maker'][0], lx + lw / 2, ly + lh / 2 - 8, 'ala', 2, on(a), anchor='mm')
    S.text(q['maker'], lx + lw / 2, ly + lh / 2 + 9, 'pxs', 1, on(a), anchor='mm', maxw=lw - 26)
    S.text('OPEN', lx + lw / 2, ly + lh - 12, 'pxs', 1, INK, anchor='mm')
    S.rect(tx, ty, tw, th, a); S.rect(tx, ty, tw, 1, light(a, 0.4))


def pet(L_):
    S, q, g, a = L_.S, L_.q, L_.q['ground'], L_.q['accent']
    W, H = L_.W, L_.H
    liq = q.get('liquid', 0xd8e8f0)
    r = lambda f: int(round(f * H))
    # the clear bottle over its drink: stepped tone columns (a lit strip left of the front, shade at the sides)
    S.rect(0, 0, W, H, liq)
    for x0, x1, c in ((0.36, 0.4, light(liq, 0.45)), (0.41, 0.43, light(liq, 0.25)), (0.0, 0.1, dark(liq, 0.18)), (0.9, 1.0, dark(liq, 0.18)), (0.62, 0.66, light(liq, 0.15))):
        S.rect(int(x0 * W), r(0.08), int((x1 - x0) * W), r(1) - r(0.08), c)
    S.rect(0, r(0.08), W, r(0.24) - r(0.08), light(liq, 0.35))  # the shoulder: an air gap / the neck
    for x0, x1, c in ((0.36, 0.4, light(liq, 0.7)),): S.rect(int(x0 * W), r(0.08), int((x1 - x0) * W), r(0.24) - r(0.08), c)
    for f in (0.235, 0.92): S.rect(0, r(f), W, 1, dark(liq, 0.25))
    # the ribbed cap
    cap = a if q['id'] not in ('pet_water', 'pet_sports') else 0x2a6ad8
    S.rect(0, 0, W, r(0.08), cap)
    for x in range(0, W, 4): S.rect(x, 0, 2, r(0.08) - 3, dark(cap, 0.2))
    S.rect(0, r(0.08) - 3, W, 3, light(cap, 0.25))
    # the label band
    y0, y1 = r(0.24), r(0.76); lh = y1 - y0
    S.rect(0, y0, W, lh, g)
    S.rect(0, y0, W, 3, a); S.rect(0, y1 - 3, W, 3, a)
    fc = W / 2
    if len(q['kana']) <= 3 and any(ord(ch) > 0x4e00 for ch in q['kana']):  # tea: the name set down the front
        S.rect(fc - 22, y0 + 6, 44, lh - 12, WHITE if g != 0xf4f0e4 else a)
        vtext(S, q['kana'], fc, y0 + 10, 'dot', 2, g if g != 0xf4f0e4 else WHITE, 30)
        S.text(q['maker'], fc - 28, y0 + 10, 'pxs', 1, on(g), anchor='rt')
        S.para(q['name'].upper(), fc - 28 - 40, y0 + 26, 40, 'pxs', 1, on(g), align='r', maxy=y1 - 20)
    else:
        S.text(q['maker'], fc, y0 + 8, 'pxs', 1, on(g), anchor='mt')
        kana(S, q['kana'], fc, y0 + 22 + 15, W * 0.4, a if on(g) == INK or a != 0xffffff else WHITE, outline=[(1, dark(g, 0.45))])
        eng(S, q['name'], fc, y0 + 58, W * 0.4, on(g))
    S.text('500ml', fc, y1 - 8, 'pxs', 1, on(g), anchor='mb')
    window(S, q['photo'], W * 0.7, y0 + 8, W * 0.2, lh - 16, r=4, line=WHITE if on(g) == INK else a)
    S.para('PET  KEEP COOL  ' + q['name'].upper(), W * 0.03, y0 + 10, W * 0.22, 'pxs', 1, on(g), maxy=y1 - 10)
    if q['id'] in NEW: new_roundel(S, W * 0.3, y0 + 22, 11)


def can(L_):
    S, q, g, a = L_.S, L_.q, L_.q['ground'], L_.q['accent']
    wx, wy, ww, wh = L_.box('wrap'); lx, ly, lw, lh = L_.box('lid')
    r = lambda f: int(round(wy + f * wh))
    S.rect(lx, ly, L_.W - lx, L_.H, SILVER)
    metal(S, wx, wy, ww, r(0.12) - wy, rows=[(0.15, 'h'), (0.4, 'l'), (0.55, 'h'), (0.85, 'l')])
    metal(S, wx, r(0.9), ww, wy + wh - r(0.9), rows=[(0.2, 'l'), (0.6, 'h')])
    y0, y1 = r(0.12), r(0.9); bh = y1 - y0; fc = wx + ww / 2
    S.rect(wx, y0, ww, bh, g)
    S.rect(wx, y0, ww, 2, dark(g, 0.3)); S.rect(wx, y1 - 2, ww, 2, dark(g, 0.3))
    beer = q['id'] == 'can_beer'
    window(S, q['photo'], wx + ww * 0.66, y0 + 8, ww * 0.26, bh - 16, r=4, line=a)
    S.rect(wx + ww * 0.3, y0 + 10, ww * 0.4, 2, a)
    S.text(q['maker'], fc, y0 + 14, 'pxs', 1, on(g), anchor='mt')
    kana(S, q['kana'], fc, y0 + 42, ww * 0.36, a, outline=[(1, on(a) if on(a) != on(g) else dark(g, 0.5))])
    S.text(q['name'].upper(), fc, y0 + 62, 'pxs', 1, on(g), anchor='mt', maxw=ww * 0.36)
    S.text('190g' if q['size'][1] < 0.11 else '350ml', fc, y1 - 6, 'pxs', 1, on(g), anchor='mb')
    S.para(('ALC 5%  ' if beer else '') + 'STORE COOL  ' + q['maker'] + ' CO.', wx + ww * 0.04, y0 + 10, ww * 0.22, 'pxs', 1, on(g), maxy=y1 - 6)
    if q['id'] in NEW: new_roundel(S, wx + ww * 0.29, y0 + 30, 10)
    # the lid: the rim ring, the countersink, the panel and the scored opening at the front
    S.ellipse(lx, ly, lw, lh, SILVER_LO); S.ellipse(lx + 2, ly + 2, lw - 4, lh - 4, SILVER_HI); S.ellipse(lx + 5, ly + 5, lw - 10, lh - 10, SILVER)
    S.rect(lx + lw * 0.38, ly + lh * 0.6, lw * 0.24, lh * 0.22, SILVER_LO); S.rect(lx + lw * 0.4, ly + lh * 0.62, lw * 0.2, lh * 0.18, 0xa0a4aa)


def tin(L_):
    S, q, g, a = L_.S, L_.q, L_.q['ground'], L_.q['accent']
    wx, wy, ww, wh = L_.box('wrap'); lx, ly, lw, lh = L_.box('lid')
    r = lambda f: int(round(wy + f * wh))
    gold = q['id'] in ('tin_saba', 'tin_tuna')
    base, hi, lo = (GOLDTIN, GOLDTIN_HI, GOLDTIN_LO) if gold else (SILVER, SILVER_HI, SILVER_LO)
    S.rect(lx, ly, L_.W - lx, L_.H, base)
    metal(S, wx, wy, ww, r(0.14) - wy, base, hi, lo, rows=[(0.2, 'h'), (0.7, 'l')])
    metal(S, wx, r(0.86), ww, wy + wh - r(0.86), base, hi, lo, rows=[(0.3, 'l'), (0.7, 'h')])
    y0, y1 = r(0.14), r(0.86); bh = y1 - y0
    S.rect(wx, y0, ww, bh, g); S.rect(wx, y0, ww, 2, a); S.rect(wx, y1 - 2, ww, 2, a)
    n = 3; cw = ww / n
    for i in range(n):  # the label repeats three times round the tin; the first panel sits on the front
        cx = wx + cw * (i + 0.5)
        window(S, q['photo'], cx - cw * 0.46, y0 + 4, cw * 0.34, bh - 8, r=3, line=WHITE if on(g) == INK else a)
        S.text(q['kana'], cx + cw * 0.14, y0 + 13, 'dot', 1, a if on(g) == INK and a != 0xffffff else on(g), anchor='mm', outline=[(1, dark(g, 0.4))] if a == 0xffffff else None)
        nm = q['name'].upper() if text_size(q['name'].upper(), 'pxs')[0] <= cw * 0.6 else q['name'].split()[0].upper()
        S.text(nm, cx + cw * 0.14, y0 + 23, 'pxs', 1, on(g), anchor='mt')
    # the lid: seam ring, the embossed rings, the scored panel
    S.ellipse(lx, ly, lw, lh, lo); S.ellipse(lx + 2, ly + 2, lw - 4, lh - 4, hi); S.ellipse(lx + 4, ly + 4, lw - 8, lh - 8, base)
    for k in (0.7, 0.45):
        S.ellipse(lx + lw * (1 - k) / 2, ly + lh * (1 - k) / 2, lw * k, lh * k, lo); S.ellipse(lx + lw * (1 - k) / 2 + 1, ly + lh * (1 - k) / 2 + 1, lw * k - 2, lh * k - 2, base)
    S.text(q['maker'][:4], lx + lw / 2, ly + lh / 2, 'pxs', 1, lo, anchor='mm')


def gable(L_):
    S, q, g, a = L_.S, L_.q, L_.q['ground'], L_.q['accent']
    F = L_.box('front'); R = L_.box('right'); B = L_.box('back'); Lf = L_.box('left')
    for reg in ('roof_f', 'roof_b', 'end_r', 'end_l', 'fin', 'base'):
        x, y, w, h = L_.box(reg); S.rect(x, y, w, h, a if reg in ('roof_f', 'roof_b', 'fin') else g)
    # roofs: the maker on the front slope, OPEN HERE on the back
    x, y, w, h = L_.box('roof_f'); S.rect(x, y + h - 3, w, 3, dark(a, 0.2)); S.text(q['maker'], x + w / 2, y + h / 2, 'pxs', 1, on(a), anchor='mm', maxw=w - 4)
    x, y, w, h = L_.box('roof_b'); S.text('OPEN', x + w / 2, y + h / 2 - 2, 'pxs', 1, on(a), anchor='mm'); S.rect(x + w / 2 - 10, y + h / 2 + 6, 20, 1, on(a))
    x, y, w, h = L_.box('fin'); S.rect(x, y + 3, w, 1, dark(a, 0.3)); S.text('%02d.%02d' % (L_.rn.randint(1, 12), L_.rn.randint(1, 28)), x + w / 2, y + h / 2 + 3, 'pxs', 1, on(a), anchor='mm', maxw=w - 2)
    for reg in ('end_r', 'end_l'):
        x, y, w, h = L_.box(reg); S.rect(x, y, w, 2, dark(g, 0.15))
    # front: the photo, the name, the volume
    x, y, w, h = F
    S.rect(x, y, w, 6, a)
    kana(S, q['kana'], x + w / 2, y + 12 + 15, w - 4, a if on(g) == INK and a != 0xffffff else on(g), outline=[(1, WHITE if on(g) == INK else dark(g, 0.5))])
    eng(S, q['name'], x + w / 2, y + 46, w - 4, on(g))
    ph_h = h - 64 - 22
    if ph_h > 20: window(S, q['photo'], x + 5, y + 62, w - 10, ph_h, r=4, line=a)
    S.rect(x, y + h - 18, w, 18, a); S.text(q['ml'], x + w / 2, y + h - 9, 'pxs', 1, on(a), anchor='mm')
    # right: the facts panel; back: a short line about the dairy and a second photo; left: the date box
    x, y, w, h = R
    S.rect(x, y, w, 6, a); S.rect(x + 4, y + 12, w - 8, h - 40, WHITE); S.frame(x + 4, y + 12, w - 8, h - 40, a)
    S.para('FACTS PER 200ml', x + 7, y + 15, w - 14, 'pxs', 1, INK)
    fine_lines(S, x + 7, y + 42, w - 14, h - 74, mix(INK, WHITE, 0.3), step=4, rn=L_.rn)
    S.rect(x, y + h - 18, w, 18, a)
    x, y, w, h = B
    S.rect(x, y, w, 6, a)
    S.text(q['maker'], x + w / 2, y + 12, 'ala', 1, on(g), anchor='mt', maxw=w - 4)
    yy = S.para('FROM OUR OWN FARMS IN NAGANO. SHAKE WELL.' if 'Milk' in q['name'] else 'SQUEEZED FRESH. SHAKE WELL.', x + 5, y + 30, w - 10, 'pxs', 1, on(g), maxy=y + h * 0.55)
    if h - (yy - y) > 50: window(S, q['photo'], x + 6, yy + 4, w - 12, min(60, y + h - 24 - yy - 4), r=3)
    S.rect(x, y + h - 18, w, 18, a)
    x, y, w, h = Lf
    S.rect(x, y, w, 6, a); S.rect(x + 6, y + 16, w - 12, 30, WHITE); S.frame(x + 6, y + 16, w - 12, 30, INK)
    S.text('BEST BY', x + w / 2, y + 20, 'pxs', 1, INK, anchor='mt'); S.text('%02d.%02d' % (L_.rn.randint(1, 12), L_.rn.randint(1, 28)), x + w / 2, y + 32, 'pxs', 1, RED, anchor='mt')
    S.para('KEEP BELOW 10C', x + 6, y + 56, w - 12, 'pxs', 1, on(g))
    S.rect(x, y + h - 18, w, 18, a)


def box(L_):
    S, q, g, a = L_.S, L_.q, L_.q['ground'], L_.q['accent']
    fx, fy, fw, fh = L_.box('front')
    land = fw > fh * 1.25
    S.rect(fx, fy, fw, fh, g)
    S.frame(fx, fy, fw, fh, a, 2 if fh > 40 else 1)
    if fh < 40:  # a slim pack (gum, toothpaste): one line
        if fw > 200 and q['photo']: S.photo(ph(q['photo']), fx + fw * 0.64, fy + 3, fw * 0.32, fh - 6, f=f_of(q['photo']))
        S.text(q['kana'], fx + fw * (0.3 if fw > 200 else 0.5), fy + fh / 2, 'dot', 1, on(g) if fw > 200 else a, anchor='mm', maxw=fw * 0.5, outline=[(1, dark(g, 0.5))] if fw <= 200 else None)
        if fw > 200: S.text(q['maker'], fx + fw * 0.06, fy + fh / 2, 'pxs', 1, on(a), anchor='lm')
    elif fw < 90:  # a little dagashi pack: maker band, the kana, the photo, the price
        S.rect(fx, fy, fw, 14, a); S.text(q['maker'], fx + fw / 2, fy + 7, 'pxs', 1, on(a), anchor='mm', maxw=fw - 2)
        kh = kana(S, q['kana'], fx + fw / 2, fy + 32, fw - 6, a if a != 0xffffff else on(g), outline=[(1, WHITE if on(g) == INK else dark(g, 0.5))])
        if q['photo']: window(S, q['photo'], fx + 5, fy + 34 + kh / 2, fw - 10, fh - 40 - kh / 2 - 4, r=3, line=WHITE)
    elif land:
        pw = fw * 0.38
        if q['photo']: window(S, q['photo'], fx + fw - pw - 6, fy + 6, pw, fh - 12, r=5, line=WHITE if on(g) == INK else a)
        tx = fx + (fw - pw - 6) / 2
        maker_tag(S, q, fx + 6, fy + 6)
        y = name_block(S, q, tx, fy + 24, fw - pw - 18, kscale=2, accent_band=fh > 80)
        if q.get('sub') and y + 14 < fy + fh: S.text(q['sub'], tx, y, 'pxs', 1, on(g), anchor='mt')
    else:
        maker_tag(S, q, fx + fw / 2, fy + 5, anchor='mt')
        y = name_block(S, q, fx + fw / 2, fy + 22, fw - 6, kscale=2 if fw > 80 else 1, accent_band=fw > 80)
        if q['photo'] and fy + fh - 8 - y > 18: window(S, q['photo'], fx + 6, y + 2, fw - 12, fy + fh - 8 - y, r=4, line=WHITE if on(g) == INK else a)
    if q['id'] in NEW: new_roundel(S, fx + fw - 16, fy + 16, 12)
    elif q['id'] in DAGASHI and fh >= 40: price_roundel(S, q, fx + fw - 15, fy + fh - 15, 12)
    # back: the copy and the barcode
    bx, by, bw, bh = L_.box('back')
    S.rect(bx, by, bw, bh, light(g, 0.3)); S.frame(bx, by, bw, bh, a, 1)
    if bh > 40:
        yb = by + bh - 34 if bw >= 116 else by + bh
        small_print(S, q, bx + 6, by + 6, bw - 12, INK, yb - 4)
        if bw >= 116: S.barcode(int(bx + bw / 2 - 47), yb + 2, jan(q), h=14)
    else: S.text(q['name'].upper(), bx + bw / 2, by + bh / 2, 'pxs', 1, INK, anchor='mm', maxw=bw - 4)
    # sides, ends, the tuck flap (the inside of the board)
    for reg in ('right', 'left'):
        x, y, w, h = L_.box(reg); S.rect(x, y, w, h, a)
        if w >= 12 and h >= 60: vtext(S, q['kana'][:max(1, (h - 8) // 17)], x + w / 2, y + 6, 'dot', 1, on(a), 17)
    for reg in ('top', 'bottom'):
        x, y, w, h = L_.box(reg); S.rect(x, y, w, h, g); S.frame(x, y, w, h, a, 1)
        if h >= 12: S.text(q['maker'], x + w / 2, y + h / 2, 'pxs', 1, on(g), anchor='mm', maxw=w - 4)
    x, y, w, h = L_.box('flap'); S.rect(x, y, w, h, 0xd8d0bc); S.rect(x, y, w, 1, dark(g, 0.2))


def eggs(L_):
    S, q, g, a = L_.S, L_.q, L_.q['ground'], L_.q['accent']
    x, y, w, h = L_.box('egg')  # the shell: warm brown, paler toward the tip, a few dark flecks
    for i, c in enumerate((0xc8946a, 0xd09e74, 0xd6a87e, 0xdcb088)): S.rect(x, y + h * i / 4, w, h / 4 + 1, c)
    for _ in range(14): S.rect(x + L_.rn.randint(0, w - 2), y + L_.rn.randint(4, h - 4), 1, 1, 0x9a6a48)
    x, y, w, h = L_.box('flange')  # clear PET: grey-blue, a lit stripe
    S.rect(x, y, w, h, 0xc4ccd0); S.rect(x, y + h * 0.1, w, 2, 0xeef2f4); S.rect(x, y + h * 0.5, w, 1, 0xdce2e6); S.rect(x, y + h * 0.8, w, 1, 0xa8b0b6)
    x, y, w, h = L_.box('band')
    S.rect(x, y, w, h, WHITE); S.rect(x, y, w, 8, a); S.rect(x, y + h * 0.82 - 4, w, 4, a)
    S.text(q['kana'], x + w / 2, y + 12 + 15, 'dot', 2, a, anchor='mm', maxw=w - 6)
    S.text('10 EGGS', x + w / 2, y + 48, 'ala', 1, INK, anchor='mt', maxw=w - 4)
    S.text('SIZE M', x + w / 2, y + 66, 'pxs', 1, INK, anchor='mt')
    S.text(q['maker'], x + w / 2, y + 80, 'pxs', 1, a, anchor='mt')
    S.rect(x + 4, y + h * 0.82 + 3, w - 8, h * 0.18 - 6, light(a, 0.8)); S.text('KEEP COLD', x + w / 2, y + h * 0.91, 'pxs', 1, INK, anchor='mm', maxw=w - 8)


def rice(L_):
    S, q, g, a = L_.S, L_.q, L_.q['ground'], L_.q['accent']
    fx, fy, fw, fh = L_.box('front'); bx, by, bw, bh = L_.box('back'); sx, sy, sw, sh = L_.box('side')
    top = int(0.14 * fh)
    for x0, w0 in ((fx, fw), (bx, bw)):  # the sealed top: kraft board, the handle cut-out reinforced
        S.rect(x0, fy, w0, top, 0xc8a878); S.rect(x0, fy + top - 3, w0, 3, a)
        hx0, hx1 = x0 + w0 * 0.34, x0 + w0 * 0.66
        S.rrect(hx0 - 3, fy + fh * 0.025 - 3, hx1 - hx0 + 6, fh * 0.045 + 6, 0xa88858, r=3); S.rrect(hx0, fy + fh * 0.025, hx1 - hx0, fh * 0.045, 0x2a2018, r=2)
        for xx in range(int(x0), int(x0 + w0), 3): S.rect(xx, fy + top - 8, 1, 4, 0xa88858)
    # front: the name down the left, the photo, the weight roundel
    y0 = fy + top
    S.rect(fx, y0, fw, fh - top, g)
    S.rect(fx + 6, y0 + 8, 40, fh - top - 50, a)
    vtext(S, q['kana'], fx + 26, y0 + 14, 'dot', 2, WHITE, 32)
    window(S, q['photo'], fx + 54, y0 + 10, fw - 62, (fh - top) * 0.5, r=5, line=a)
    S.text(q['maker'], fx + 54 + (fw - 62) / 2, y0 + 16 + (fh - top) * 0.5, 'ala', 1, a, anchor='mt', maxw=fw - 62)
    S.para(q['name'].upper(), fx + 54, y0 + 36 + (fh - top) * 0.5, fw - 62, 'pxs', 1, INK)
    S.roundel(fx + fw - 26, fy + fh - 30, 20, fill=a, line=WHITE, t=2); S.text(q['sub'], fx + fw - 26, fy + fh - 30, 'pxs', 1, WHITE, anchor='mm', maxw=34)
    S.rect(fx, fy + fh - 8, fw, 8, a)
    # back: the copy, the barcode
    S.rect(bx, y0, bw, bh - top, light(g, 0.3))
    S.text(q['maker'] + ' RICE', bx + bw / 2, y0 + 8, 'ala', 1, a, anchor='mt')
    yy = small_print(S, q, bx + 10, y0 + 28, bw - 20, INK, by + bh - 60)
    S.para('WASH THE RICE, SOAK IT 30 MINUTES, THEN COOK.', bx + 10, yy + 4, bw - 20, 'pxs', 1, INK, maxy=by + bh - 56)
    S.barcode(int(bx + bw / 2 - 47), by + bh - 48, jan(q), h=18)
    S.rect(bx, by + bh - 8, bw, 8, a)
    # the gusset
    S.rect(sx, sy, sw, sh, g); S.rect(sx, sy, sw, int(0.14 * sh), 0xc8a878)
    for k in range(3): S.rect(sx + sw * (0.2 + 0.3 * k), sy + 0.14 * sh, 4, sh * 0.86, a)


def deterg(L_):
    S, q, g, a = L_.S, L_.q, L_.q['ground'], L_.q['accent']
    fx, fy, fw, fh = L_.box('front'); bx, by, bw, bh = L_.box('back')
    for reg in ('front', 'back', 'side', 'plastic'):
        x, y, w, h = L_.box(reg); S.rect(x, y, w, h, g)
    x, y, w, h = L_.box('side'); S.rect(x + w * 0.3, y, w * 0.12, h, light(g, 0.3)); S.rect(x + w * 0.75, y, w * 0.1, h, dark(g, 0.15))
    x, y, w, h = L_.box('cap'); S.rect(x, y, w, h, a if a != 0xffffff else 0xe8e8e8)
    for xx in range(x, x + w, 3): S.rect(xx, y, 1, h, dark(a if a != 0xffffff else 0xe8e8e8, 0.15))
    # the front sticker label
    lx, ly, lw, lh = fx + 6, fy + fh * 0.18, fw - 12, fh * 0.74
    S.rrect(lx, ly, lw, lh, WHITE, r=5, line=dark(g, 0.3))
    S.text(q['maker'], lx + lw / 2, ly + 5, 'pxs', 1, g, anchor='mt')
    S.text(q['kana'], lx + lw / 2, ly + 22 + 14, 'dot', 2, g, anchor='mm', maxw=lw - 6)
    S.text(q['name'], lx + lw / 2, ly + 52, 'ala', 1, INK, anchor='mt', maxw=lw - 6)
    if q['photo'] and lh - 72 > 20: window(S, q['photo'], lx + 8, ly + 70, lw - 16, lh - 80, r=4, line=g)
    S.rect(fx, fy + fh * 0.06, fw, 3, light(g, 0.35))
    # the back label
    S.rrect(bx + 6, by + bh * 0.18, bw - 12, bh * 0.74, WHITE, r=5, line=dark(g, 0.3))
    yb = by + bh * 0.92 - 34
    small_print(S, q, bx + 12, by + bh * 0.18 + 6, bw - 24, INK, yb - 4)
    if bw >= 118: S.barcode(int(bx + bw / 2 - 47), yb + 2, jan(q), h=14)


def blister(L_):
    S, q, g, a = L_.S, L_.q, L_.q['ground'], L_.q['accent']
    x, y, w, h = L_.box('front')
    S.rect(x, y, w, h, g)
    S.rect(x, y, w, h * 0.16, a); S.rect(x, y + h * 0.16, w, 2, dark(a))
    S.rrect(x + w * 0.367, y + h * 0.069, w * 0.266, h * 0.037 + 1, 0x2a2420, r=2)  # the euro slot (cut on LOD0)
    S.text(q['maker'], x + w / 2, y + h * 0.13, 'pxs', 1, on(a), anchor='mm', maxw=w - 4)
    bx0, bx1, by0, by1 = x + w * 0.133, x + w * 0.867, y + h * 0.1125, y + h * 0.7
    if q['photo']: S.photo(ph(q['photo']), bx0 + 4, by0 + 18, bx1 - bx0 - 8, by1 - by0 - 22, f=f_of(q['photo'], 1.3))
    else:  # batteries: a type-only card under the bubble (size, count, the long-life line)
        S.rect(bx0 + 4, by0 + 18, bx1 - bx0 - 8, by1 - by0 - 22, 0x231c1a)
        cx = (bx0 + bx1) / 2
        S.text('単3', cx, by0 + 40, 'dot', 2, Y, anchor='mm'); S.text('x4', cx, by0 + 62, 'ala', 2, WHITE, anchor='mm')
        S.rect(bx0 + 8, by0 + 78, bx1 - bx0 - 16, 2, RED); S.text('LONG LIFE', cx, by0 + 88, 'pxs', 1, WHITE, anchor='mt')
    S.rect(bx0 + 4, by0 + 18, bx1 - bx0 - 8, 2, 0xf4f8fa)  # the bubble's lit top edge
    S.text(q['kana'], x + w / 2, y + h * 0.78, 'dot', 1, on(g), anchor='mm', maxw=w - 6)
    S.text(q['name'].upper(), x + w / 2, y + h * 0.86, 'pxs', 1, on(g), anchor='mm', maxw=w - 4)
    if q.get('sub'): S.text(q['sub'], x + w / 2, y + h * 0.93, 'pxs', 1, on(g), anchor='mm', maxw=w - 4)
    else: pyen(S, q['price'], x + w / 2, y + h * 0.93, on(g), k=1)
    x, y, w, h = L_.box('back'); S.rect(x, y, w, h, 0xe8e0cc); fine_lines(S, x + 3, y + h * 0.2, w - 6, h * 0.6, 0x8a8070, 4, L_.rn)


def mag(L_):
    S, q, g, a = L_.S, L_.q, L_.q['ground'], L_.q['accent']
    fx, fy, fw, fh = L_.box('front'); bx, by, bw, bh = L_.box('back')
    comic = q['maker'] == 'KOMIKKU'
    if comic:  # a comic volume: the photo panel, the title band, the volume number
        S.rect(fx, fy, fw, fh, g)
        S.photo(ph(q['photo']), fx + 6, fy + 6, fw - 12, fh * 0.66, f=f_of(q['photo'], 1.15))
        S.frame(fx + 6, fy + 6, fw - 12, fh * 0.66, INK, 2)
        t, _, vol = q['name'].rpartition(' ')
        S.text(t, fx + fw / 2, fy + fh * 0.66 + 14, 'ala', 1, a, anchor='mt', maxw=fw - 8, outline=[(1, INK)])
        S.text(q['kana'], fx + fw / 2, fy + fh * 0.66 + 34, 'dot', 1, on(g), anchor='mt')
        S.rect(fx + fw - 34, fy + fh - 20, 28, 14, a); S.text(vol.upper(), fx + fw - 20, fy + fh - 13, 'pxs', 1, on(a), anchor='mm', maxw=26)
        S.text(q['maker'], fx + 8, fy + fh - 13, 'pxs', 1, on(g), anchor='lm')
    else:  # a magazine: full-bleed photo, the masthead, cover lines, issue and price
        S.photo(ph(q['photo']), fx, fy, fw, fh, f=f_of(q['photo'], 1.1))
        S.rect(fx, fy, fw, 44, g)
        S.text(q['name'].upper(), fx + fw / 2, fy + 22, 'ala', 2, on(g), anchor='mm', maxw=fw - 8)
        S.text(q['maker'] + '  NO.%d' % (L_.rn.randint(12, 48)), fx + 6, fy + 48, 'pxs', 1, WHITE, anchor='lt', outline=[(1, INK)])
        S.text(q['kana'], fx + fw - 6, fy + 48, 'dot', 2, a, anchor='rt', outline=[(1, INK)])
        lines = {'mag_pro': ['TITLE MATCH!', 'THE GIANT FALLS', 'POSTER INSIDE'], 'mag_travel': ['HOT SPRINGS', 'OF THE NORTH', '50 INNS'],
                 'mag_sky': ['NEW AIRLINER', 'COCKPIT TOUR', 'MODEL PLANS'], 'mag_cats': ['WINTER CARE', 'READERS CATS', 'CAT CALENDAR'],
                 'mag_cook': ['30 SIDE DISHES', 'BENTO WEEK', 'GYOZA AT HOME']}.get(q['id'], ['SPECIAL', 'ISSUE'])
        yy = fy + fh * 0.56
        for i, l in enumerate(lines):
            S.text(l, fx + 6, yy + i * 16, 'pxs', 1, WHITE if i else Y, anchor='lt', outline=[(1, INK)])
        S.roundel(fx + fw - 24, fy + fh - 24, 18, fill=a, line=INK, t=1); pyen(S, q['price'], fx + fw - 24, fy + fh - 24, on(a), k=1)
    # back cover: an ad (another photo), the barcode
    S.rect(bx, by, bw, bh, WHITE)
    ads = [('beans', 'KOGANE COFFEE'), ('cola', 'KAWASEMI COLA'), ('chips', 'HOSHIYA CHIPS'), ('beer2', 'SHIRANAMI LAGER'), ('ramen_miso', 'HINODE RAMEN'), ('caramelcorn', 'TSURUYA CARAMEL')]
    k, ad = ads[zlib.crc32(q['id'].encode()) % len(ads)]
    S.photo(ph(k), bx + 6, by + 6, bw - 12, bh * 0.6, f=(0.5, 0.5, 1.2))
    eng(S, ad, bx + bw / 2, by + bh * 0.6 + 14, bw - 8, INK)
    if bw >= 118: S.barcode(int(bx + bw / 2 - 47), by + bh - 34, jan(q), h=14)
    x, y, w, h = L_.box('spine'); S.rect(x, y, w, h, a); S.rect(x, y + 8, w, 2, on(a))
    x, y, w, h = L_.box('pages'); S.rect(x, y, w, h, 0xece6d8)
    for yy in range(y, y + h, 3): S.rect(x, yy, w, 1, 0xd8d0c0)


def news(L_):
    S, q, g, a = L_.S, L_.q, L_.q['ground'], L_.q['accent']
    x, y, w, h = L_.box('top')
    paper, ink = 0xeae4d4, 0x2a2622
    S.rect(x, y, w, h, paper)
    S.text(q['maker'], x + w / 2, y + 8, 'ala', 2, a if q['id'] == 'news_sports' else ink, anchor='mt', maxw=w - 12)
    S.rect(x + 6, y + 36, w - 12, 1, ink); S.rect(x + 6, y + 50, w - 12, 1, ink)
    S.text(q['kana'], x + 8, y + 39, 'dot', 1, ink, anchor='lt')
    S.text('SHOWA 50  NO. %d' % L_.rn.randint(8000, 9999), x + w - 8, y + 41, 'pxs', 1, ink, anchor='rt')
    head = {'news_daily': ['RAIL STRIKE', 'ENDS AT DAWN'], 'news_sports': ['GIANTS WIN', 'IN EXTRA TIME']}[q['id']]
    for i, l in enumerate(head):
        S.text(l, x + 8, y + 58 + i * 24, 'ala', 2 if q['id'] == 'news_sports' else 1, RED if (q['id'] == 'news_sports' and i == 0) else ink, anchor='lt', maxw=w - 16)
    pyH = 112
    S.photo(ph(q['photo']), x + 8, y + 112, w * 0.58, pyH, f=f_of(q['photo'], 1.2), sat=0.0 if q['id'] == 'news_daily' else 0.7)
    S.frame(x + 8, y + 112, w * 0.58, pyH, ink)
    fine_lines(S, x + 8 + w * 0.58 + 6, y + 112, w - w * 0.58 - 22, pyH, ink, 3, L_.rn)
    for c in range(3):
        cx = x + 8 + c * (w - 16) / 3
        S.text(['CITY', 'MARKETS', 'WEATHER'][c] if q['id'] == 'news_daily' else ['BASEBALL', 'SUMO', 'RACING'][c], cx, y + 232, 'pxs', 1, ink)
        fine_lines(S, cx, y + 248, (w - 16) / 3 - 6, h - 248 - 12, ink, 3, L_.rn)
    S.rect(x + 8 + (w - 16) / 3 - 3, y + 230, 1, h - 240, ink); S.rect(x + 8 + 2 * (w - 16) / 3 - 3, y + 230, 1, h - 240, ink)
    x, y, w, h = L_.box('under')  # the back page: the TV listings
    S.rect(x, y, w, h, paper)
    S.text('TV TONIGHT', x + 8, y + 8, 'ala', 1, ink)
    for c in range(4):
        cx = x + 8 + c * (w - 16) / 4
        S.rect(cx, y + 30, (w - 16) / 4 - 4, 12, ink); S.text('CH %d' % (1 + 2 * c), cx + 4, y + 33, 'pxs', 1, paper)
        fine_lines(S, cx, y + 48, (w - 16) / 4 - 6, h - 60, ink, 3, L_.rn)


PAINT = dict(bag=bag, cup=cup, pet=pet, can=can, tin=tin, gable=gable, box=box, eggs=eggs, rice=rice, deterg=deterg, blister=blister, mag=mag, news=news)


def main():
    ims = {}
    for q in P:
        L_ = L(q); PAINT[q['t']](L_); ims[q['id']] = L_.S.image()
    out, idx = pack(ims, 2048)
    W, H = idx.pop('_size')
    os.makedirs(os.path.join(ROOT, 'public', 'img', 'print'), exist_ok=True)
    save_webp(out, os.path.join(ROOT, 'public', 'img', 'print', 'mkgoods.webp'))
    data = {'atlas': 'img/print/mkgoods.webp', 'size': [W, H],
            'templates': {t: {'size': T['size'], 'rough': T['rough'], 'model': 'made/gd_' + t} for t, T in TEMPLATES.items()},
            'products': {q['id']: {'t': q['t'], 'size': [round(v, 4) for v in q['size']], 'name': q['name'], 'kana': q['kana'], 'maker': q['maker'],
                                   'price': q['price'], 'rect': idx[q['id']]} for q in P}}
    with open(os.path.join(ROOT, 'src', 'data', 'mkgoods.json'), 'w') as f: json.dump(data, f, separators=(',', ':'))
    print('mkgoods', (W, H), os.path.getsize(os.path.join(ROOT, 'public', 'img', 'print', 'mkgoods.webp')) // 1024, 'KB', len(P), 'products')
    if '--sheet' in sys.argv: out.save(sys.argv[sys.argv.index('--sheet') + 1])


if __name__ == '__main__':
    main()
