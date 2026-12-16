#!/usr/bin/env python3
"""bake-print.py: the printed things other than the drinks, baked from real photographs in real typefaces (printkit.py):
  goods   Mikawa-ya's own packs as 3D goods (src/products/goods.js regions: milk carton, cup noodles, rice balls, buns,
          pudding, puff stick, sweets)                                         -> public/img/print/goods.webp / .json
  shop    the packs, tins, model-kit boxes, posters, calendar and price board in Mikawa-ya's atlas
          (src/world/mikawayaArt.js cells, keys 'mk:<cell>')                    -> public/img/print/shop.webp / .json
  tokoya  the barbershop's bottle labels (tonic, hair oil, talc, the steriliser), baked into the props' own atlas by
          art/lowpix/world/made/tokoya_tex.py (keys 'tk:label<i>')   -> art/lowpix/world/made/tokoya_tex/labels.png / .json
Each panel has exactly the size and layout of the region it replaces (UVs and models are untouched). The pictures are
Google Open Images photos (CC BY 2.0), credited in CREDITS.md; the names and makers are the game's own.
  python3 -I tools/bake-print.py [goods|shop ...] [--sheet out.png]
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image, ImageDraw
from printkit import Panel, mixc, ROOT, CACHE
from pixprint import Sheet as PxSheet, text_size

OUT = os.path.join(ROOT, 'public', 'img', 'print')
PH = {
    'shrimp': '0381e5e25585560d@validation',
    'biscuit': '0b8024808dcd7382@test',
    'crackers': '01f92a05010cabe0@validation',
    'chocolate': '0cd76710f90bf31e@validation',
    'caramelcorn': '0ec1189ce664eb0c@test',
    'octopus': '0bf5980ee7b42dd0@test',
    'popcorn': '0209d8ca4058580d@validation',
    'cereal': '04dcd9b74778a51b@test',
    'tank': '021d9739adae9f9c@test',
    'ship': '068d0ed1c82328ab@validation',
    'plane': '015c3c4a93dbf669@test',
    'robot': '098d3d6d0e2a1f19@test',
    'jelly': '0fc5e500a2beaf26@test',
    'matchbox': '2e402ae4b2addb7e@validation',
    'mikan': '0079ae4be5f70d5b@test',
    'tuna': '2ede3d43e9a4c9e5@test',
    'cat': 'bb32d4035b4776ad@test',
    'sardines': '308ced763b5f08bb@test',
    'curry': '94b560a540fe777a@test',
    'choco_old': 'a532a5538cff244f@test',
    'strawberry': '8a9d7da8e50cf3df@test',
    'konpeito': '6aa2cf5b69830d9c@validation',
    'gumdrop': '436ed2d6e9cd8ca4@test',
    'chips': '2bac4cbaa3859a6b@test',
    'cornchips': '0cb64ff535dd698a@validation',
    'melonpan': '071cf4dfd81e444e@test',
    'anpan': 'edce30188dc01bef@test',
    'flan': '1e1283c785486215@test',
    'onigiri': '2d66a2282db22f20@test',
    'ramen_shoyu': '02866b5332267a21@test',
    'ramen_tonkotsu': '01dde2016d147b23@test',
    'ramen_miso': '036577fa0421c5c6@test',
    'ramen4': '0913640030c7608e@test',
    'gyoza': '5b1c17cb6d748fa0@test',
    'asagao': 'd9010cd519a5f329@test',
    'lollipop': '0c97ce20e62e4106@validation',
    'milkyway': '0b4f76675243c81d@test',
    'wrestling': '10895bc3d7562b66@test',
    'dino': '098164e17499945c@test',
    'icecream': '00290e34951731ac@test',
    'sakura': '09598149cb9a5f78@test', 'ramen4': '0423752f180ef665@test', 'rice': '00ae02779702fe2a@test', 'kaedama': '027eed09ac62674b@test',
    'beer2': '0f79f3c11a3acce9@test', 'sake': '239d60ab92280542@test', 'cola': '27bc7351ff155958@test',
    'cows': '6b792f8539a62e67@test', 'milk': '1636d912cb396b1b@test', 'soda': '17b3ba937734b010@test', 'grape': '03e2cc8f5547bcbe@validation',
    'melon': '0aebb420d22f3e6e@validation', 'ume': '6d31cfc15b4efd11@test', 'lemons': '015af6da5e40d1d8@test', 'corn': '0039d1a14d295dee@test',
    'beans': '59bc07aff213dead@test', 'fuji': '04da2550440dd624@validation', 'bubbles': '086e20b26cefa816@test', 'teafield': '2c6b472a3ddd5dd7@test',
    'cocoa': '0af12cae5301c91d@validation', 'barley': '16f8a879d09ef4cb@test', 'jasmine': '129df409588b04f4@test', 'sea': '011d1dcbfb65a15f@test',
}
PH.update({'oolong': '0b850f65c891705e@test', 'tantan': '57d0794f60026f31@test', 'guitar': '3037fe7b526d0c27@test'})
def ph(k): return 'oi:' + PH[k]
INK = 0x231c1a; WHITE = 0xfbf8f2; RED = 0xc8241e; GOLD = 0xc9a24a; Y = 0xf6d23a


def fine(P, x, y, w, text, ink=INK, size=5.2, maxy=None):
    return P.lines(text, 'biz', size, x, y, w, ink, lh=size * 1.3, maxy=maxy)

def facts(P, x, y, w, rows, ink=INK, size=5.4, maxy=None, paper=None):
    if paper is not None: P.rect(x, y, w, (maxy or P.h) - y, paper)
    return P.info(x, y, w, rows, ink=ink, size=size, maxy=maxy)

def maker_band(P, x, y, w, h, jp, en, band, ink):
    P.rect(x, y, w, h, band)
    P.text(jp, 'kaku', h * 0.6, x + 4, y + h / 2, ink, anchor='lm')
    P.text(en, 'barlow', h * 0.48, x + w - 4, y + h / 2, ink, anchor='rm')

def on(c):
    r, g, b = (c >> 16) & 255, (c >> 8) & 255, c & 255
    return INK if 0.3 * r + 0.59 * g + 0.11 * b > 150 else WHITE

def price_tag(P, x, y, yen):
    P.rect(x, y, 40, 16, 0xfff6a8); P.rect(x, y, 40, 16, RED, line=1)
    P.text('%d円' % yen, 'kaku', 9, x + 20, y + 8, RED)


# ================================================================== goods (src/products/goods.js)
G = {}
def good(key, w, h):
    def deco(fn): G[key] = (w, h, fn); return fn
    return deco

@good('milk', 560, 322)
def _(P):
    B = 0x1f4ea8
    for x0 in (0, 280):  # the two printed sides of the carton
        P.photo(ph('cows'), x0, 26, 140, 190, f=(0.5, 0.55, 1.25), sat=0.95)
        P.rect(x0, 0, 140, 26, B); P.text('モーベル牧場', 'kakub', 10, x0 + 70, 13, WHITE)
        P.rect(x0 + 14, 34, 112, 50, WHITE)
        P.text('牛乳', 'tokumin', 34, x0 + 70, 58, B)
        P.rect(x0, 216, 140, 106, B)
        P.rect(x0 + 24, 226, 92, 15, WHITE); P.text('成分無調整', 'kakub', 9, x0 + 70, 233.5, B)
        P.text('生乳100%使用', 'kaku', 11, x0 + 70, 256, WHITE)
        P.text('1000ml', 'barlowx', 18, x0 + 70, 280, Y)
        P.text('MOOBELL FARM FRESH MILK', 'barlow', 7, x0 + 70, 304, WHITE, track=0.5)
    # the right side: nutrition table, a photo of a glass of milk
    x0 = 140; P.rect(x0, 0, 140, 322, WHITE); P.rect(x0, 0, 140, 6, B); P.rect(x0, 316, 140, 6, B)
    P.text('栄養成分表示', 'kakub', 9, x0 + 70, 18, B); P.text('（200mlあたり）', 'biz', 6.5, x0 + 70, 30, B)
    y = 38
    for a, v in [('エネルギー', '137kcal'), ('たんぱく質', '6.8g'), ('脂質', '7.8g'), ('炭水化物', '9.9g'), ('ナトリウム', '85mg'), ('カルシウム', '227mg')]:
        P.hline(x0 + 8, y, 124, B, 0.6); P.text(a, 'biz', 7, x0 + 10, y + 7, INK, anchor='lm'); P.text(v, 'bizb', 7, x0 + 130, y + 7, INK, anchor='rm'); y += 14
    P.hline(x0 + 8, y, 124, B, 0.6)
    P.photo(ph('milk'), x0 + 14, y + 10, 112, 92, f=(0.55, 0.5, 1.2), sat=0.9)
    fine(P, x0 + 10, y + 110, 120, '開封後は賞味期限にかかわらず、お早めにお飲みください。', B, 6.2)
    # the back: the legal box, the code
    x0 = 420; P.rect(x0, 0, 140, 322, WHITE); maker_band(P, x0, 0, 140, 16, 'モーベル牧場', 'MOOBELL', B, WHITE)
    y = facts(P, x0 + 5, 22, 130, [('種類別', '牛乳'), ('商品名', 'モーベル牛乳'), ('乳脂肪分', '3.6%以上'), ('無脂乳固形分', '8.3%以上'), ('原材料名', '生乳100%'), ('殺菌', '130℃ 2秒間'), ('内容量', '1000ml'), ('賞味期限', '上部に記載'), ('保存方法', '要冷蔵(10℃以下)'), ('製造者', 'モーベル乳業（株）高原村まきば520')], size=5.8, maxy=272)
    P.barcode(x0 + 22, 288, '494073600901', h=16)
    for x in (140, 280, 420): P.rect(x, 0, 0.6, 322, 0xd8dce8)

@good('milkTop', 280, 126)
def _(P):
    B = 0x1f4ea8
    P.rect(0, 0, 280, 100, WHITE); P.rect(0, 92, 280, 8, B)
    P.text('あけぐち', 'kaku', 16, 70, 22, B)
    P.poly([(20, 56), (44, 46), (44, 66)], RED); P.poly([(120, 56), (96, 46), (96, 66)], RED); P.rect(44, 52, 52, 8, RED)
    P.text('左右に開いてください', 'biz', 7, 70, 78, INK)
    P.text('賞味期限', 'kakub', 9, 210, 18, INK)
    P.text('99.04.18', 'barlowx', 15, 210, 44, INK, track=1); P.text('MB7  14:20', 'barlow', 10, 210, 66, INK, track=1)
    P.rect(0, 100, 280, 26, 0xeeeee6)

@good('noodle', 528, 190)
def _(P):
    R = 0xc8281e
    P.rect(0, 0, 264, 190, WHITE)
    P.photo(ph('ramen_shoyu'), 0, 60, 264, 112, f=(0.5, 0.45, 1.15), sat=0.98)
    P.rect(0, 0, 528, 14, R); P.rect(0, 172, 528, 18, R); P.rect(0, 14, 528, 2, GOLD); P.rect(0, 170, 528, 2, GOLD)
    P.text('ねこ印', 'kakub', 9, 34, 28, R)
    P.text('しょうゆ味', 'dela', 20, 150, 30, R, stroke=(1.4, WHITE))
    P.text('カップめん', 'kaku', 15, 150, 50, INK)
    P.rect(196, 128, 56, 34, R, r=3); P.text('お湯をいれて', 'kakub', 5.5, 224, 136, WHITE); P.text('3分', 'kaku', 13, 224, 151, WHITE)
    P.text('NEKO-JIRUSHI  SOY SAUCE NOODLES', 'barlow', 8, 132, 181, WHITE, track=1)
    x0 = 264; P.rect(x0, 16, 264, 154, WHITE)
    y = facts(P, x0 + 8, 22, 248, [('名称', '即席カップめん'), ('原材料名', '油揚げめん（小麦粉、植物油脂、食塩）、スープ（しょうゆ、食塩、糖類、香辛料）、かやく（ねぎ、なると、メンマ）'), ('内容量', '77g（めん65g）'), ('賞味期限', '底面に記載'), ('製造者', 'ねこ印食品（株）汐見市しょうゆ町9')], size=6.2, maxy=134)
    P.barcode(x0 + 14, 140, '498122000455', h=14)
    P.text('希望小売価格', 'bizb', 5.5, x0 + 130, 142, INK, anchor='lt'); P.text('180円', 'kaku', 11, x0 + 130, 150, INK, anchor='lt')

@good('noodleLid', 192, 192)
def _(P):
    R = 0xc8281e; c = 96
    P.rect(0, 0, 192, 192, 0xf2efe6)
    P.ellipse(1, 1, 190, 190, R); P.ellipse(7, 7, 178, 178, 0xf6f3ea)
    P.photo(ph('ramen_shoyu'), 40, 66, 112, 70, f=(0.5, 0.45, 1.3), shape='ellipse')
    P.text('しょうゆ味', 'dela', 18, c, 40, R)
    P.text('ねこ印 カップめん', 'kakub', 9, c, 148, INK)
    P.text('熱湯3分', 'kaku', 10, c, 162, R)
    P.poly([(c - 8, 178), (c + 8, 178), (c, 188)], R)

def onigiri(kind):
    name, col, filling, yen = {'ume': ('梅', 0xd8302a, 'うめぼし', 120), 'tuna': ('ツナマヨ', 0x2a6ad8, 'ツナマヨネーズ', 130), 'shake': ('鮭', 0xe0782a, '焼きさけ', 140)}[kind]
    def fn(P):
        for x0 in (0, 192):
            P.photo(ph('onigiri'), x0, 0, 192, 168, f=(0.36, 0.52, 2.0), sat=0.95)
        # front: the pull strip and its numbers, the flavour sticker
        P.rect(91, 0, 10, 168, col); P.text('1', 'kaku', 9, 96, 20, WHITE)
        P.rect(46, 92, 100, 52, WHITE, r=4); P.rect(49, 95, 94, 46, col, r=3, line=1.4)
        P.text(name, 'mincho', 22 if len(name) == 1 else 15, 96, 112, col)
        P.text('手づくりおにぎり', 'kakub', 6.5, 96, 132, INK)
        for n, x in (('2', 30), ('3', 162)): P.ellipse(x - 8, 150 - 8, 16, 16, WHITE); P.text(n, 'kaku', 9, x, 150, col)
        # back: the facts sticker, the price
        P.rect(192 + 20, 80, 152, 70, WHITE)
        facts(P, 192 + 22, 82, 148, [('名称', 'おにぎり（' + filling + '）'), ('消費期限', '99.4.18 午前3時'), ('製造者', '三河屋 横丁かど')], size=6, maxy=148)
        price_tag(P, 192 + 130, 58, yen)
    return fn
for k in ('ume', 'tuna', 'shake'): G['oni:' + k] = (384, 168, onigiri(k))

def bun(kind):
    melon = kind == 'melon'
    def fn(P):
        P.rect(0, 0, 200, 200, 0xd8a050)
        P.photo(ph('melonpan' if melon else 'anpan'), 0, 0, 200, 200, f=(0.3, 0.45, 2.2) if melon else (0.55, 0.5, 1.9), sat=0.95)
        P.rect(0, 130, 200, 30, 0x3f8a3a); P.rect(0, 128, 200, 2, WHITE); P.rect(0, 160, 200, 2, WHITE)
        P.text('メロンパン' if melon else 'あんぱん', 'kaku', 15, 100, 145, WHITE)
        P.ellipse(110, 34, 64, 64, 0x4a2a14); P.ellipse(112, 36, 60, 60, 0xfff4d8)
        P.text('かめパン', 'mincho', 10, 142, 58, 0x4a2a14); P.text('本舗', 'mincho', 8, 142, 72, 0x4a2a14)
        price_tag(P, 12, 26, 130 if melon else 120)
    return fn
G['bun:melon'] = (200, 200, bun('melon')); G['bun:an'] = (200, 200, bun('an'))

@good('purin', 224, 104)
def _(P):
    P.photo(ph('flan'), 0, 0, 224, 104, f=(0.5, 0.55, 1.6), sat=0.95)
    P.rect(0, 22, 224, 40, WHITE); P.rect(0, 22, 224, 2, 0x2f6fd6); P.rect(0, 60, 224, 2, 0x2f6fd6)
    P.text('なめらかプリン', 'kaku', 12, 60, 42, 0x6a3210)
    P.text('モーベル牧場', 'kakub', 7, 168, 36, 0x2f6fd6); P.text('CUSTARD PUDDING 90g', 'barlow', 6.5, 168, 50, 0x2f6fd6)

@good('purinLid', 144, 144)
def _(P):
    c = 72
    P.rect(0, 0, 144, 144, 0xe8e4d8); P.ellipse(1, 1, 142, 142, 0xd8a830); P.ellipse(6, 6, 132, 132, 0xf6f2e8)
    P.text('プリン', 'kaku', 18, c, 30, 0x6a3210)
    P.photo(ph('flan'), 34, 46, 76, 50, f=(0.5, 0.5, 1.4), shape='round', r=4)
    P.text('カスタード', 'kakub', 8, c, 106, 0x2f6fd6); P.text('MOOBELL', 'barlow', 7, c, 118, 0x2f6fd6)

@good('puff', 188, 220)
def _(P):
    R = 0xd8382a
    P.rect(0, 0, 188, 220, Y)
    P.photo(ph('cornchips'), 0, 120, 94, 90, f=(0.5, 0.5, 1.3), sat=1.0)
    P.rect(0, 0, 188, 10, R); P.rect(0, 210, 188, 10, R)
    P.text('サクサク棒', 'dela', 15, 47, 64, R, vert=True, maxh=96, stroke=(1, WHITE))
    P.rect(4, 112, 86, 14, INK); P.text('チーズ味', 'kakub', 8, 47, 119, Y)
    P.ellipse(60, 176, 30, 30, WHITE); P.text('10円', 'kaku', 8, 75, 191, R)
    P.text('チュー太製菓', 'kakub', 6, 30, 16, INK)
    x0 = 94; P.rect(x0, 10, 94, 200, Y)
    facts(P, x0 + 3, 16, 88, [('名称', 'スナック菓子'), ('原材料名', 'コーン、植物油脂、チーズパウダー、食塩'), ('内容量', '6g'), ('製造者', 'チュー太製菓（株）')], size=5.2, maxy=150, paper=WHITE)
    P.text('あたりが出たらもう1本', 'bizb', 5, x0 + 47, 162, INK)

@good('candy', 96, 48)
def _(P):
    P.photo(ph('gumdrop'), 0, 0, 96, 48, f=(0.5, 0.5, 1.4), sat=0.95)
    P.rect(0, 16, 96, 16, WHITE); P.text('フルーツあめ', 'kakub', 8, 48, 24, RED)


# ================================================================== shop (src/world/mikawayaArt.js cells, 4x)
S = {}
SNACKS = [  # name, ground, accent, photo, focus
    ('えびせん', 0xf2a08a, 0xc8302a, 'shrimp'), ('ポテト', 0xf8d030, 0xc8302a, 'chips'), ('キャラメル', 0xf4c81a, 0x8a4a1a, 'caramelcorn'), ('ガム', 0x58c0b0, WHITE, 'jelly'),
    ('ラムネ', 0x8ad8f0, 0x2a6ad8, 'konpeito'), ('こんぺい', 0x8a5ad8, 0xffd23f, 'konpeito'), ('せんべい', 0x8a4a1a, 0xe8c040, 'crackers'), ('ビスケ', 0xe8b870, 0x6a3a1e, 'biscuit'),
    ('チョコ', 0x5a2e16, 0xe0443a, 'chocolate'), ('あめ', 0xe0443a, WHITE, 'gumdrop'), ('するめ', 0xe8dcc0, 0x1e2a6a, 'octopus'), ('きなこ', 0xd8a850, 0x6a3a1e, 'beans'),
    ('ふがし', 0x7a4a26, 0xf4e6c4, 'barley'), ('ポン', 0xf4ead2, 0xe0443a, 'popcorn'), ('ゼリー', 0x58c06c, 0xff6f91, 'strawberry'), ('カレー', 0xf08a2a, 0x6a1a0a, 'curry'),
    ('のりしお', 0x2a8a4a, WHITE, 'chips'), ('うめ', 0xa8283a, 0xf8a8c0, 'ume'), ('ソース', 0x4a2a14, 0xf4c040, 'crackers'), ('ミント', 0xb8ecd8, 0x2a8a6a, 'jasmine'),
    ('ココア', 0x2a5ab0, WHITE, 'cocoa'), ('みかん', 0xf8a030, 0x2a8a3a, 'mikan'), ('ぶどう', 0x6a2a9a, 0xf4d030, 'grape'), ('メロン', 0x3ac850, WHITE, 'melon'),
]
# The packs, boxes, tins and kit boxes are set in pixel type (tools/pixprint.py: DotGothic16 for kana at its 16 px em
# or 2x, PixelSans for the makers' names and small print, nothing anti-aliased) over the Open Images photos, at twice
# their old size so the labels stay fine up close (~1000 px/m on a 12 cm box). The makers are the game's own.
BRANDS = ['HOSHIYA', 'KUMADO', 'HINODE', 'TSURUYA', 'MARUKO', 'YAMAKI', 'OKAME', 'SAKURADO']
def pixpanel(fn): fn.pix = True; return fn
def pyen(Q, v, cx, cy, fill, k=2):
    """'10円' centred on (cx, cy): the figures in PixelSans (k x), the 円 in DotGothic16."""
    s = str(v); w1 = text_size(s, 'pxs', k)[0]; w2 = text_size('円', 'dot', max(1, k // 2))[0]
    x0 = int(cx - (w1 + 2 + w2) / 2)
    Q.text(s, x0, cy, 'pxs', k, fill, anchor='lm'); Q.text('円', x0 + w1 + 2, cy, 'dot', max(1, k // 2), fill, anchor='lm')
def vtext(Q, s, cx, y, face, k, fill, step):
    for j, ch in enumerate(s): Q.text(ch, cx, y + j * step, face, k, fill, anchor='mt')
def dark(c, t=0.35): return mixc(c, 0, t)
def snack(i):
    name, bg, ac, k = SNACKS[i]
    @pixpanel
    def fn(Q):
        Q.rect(0, 0, 128, 128, bg)
        Q.photo(ph(k), 0, 38, 128, 90, f=(0.5, 0.5, 1.2 + (i % 3) * 0.2), sat=0.95)
        Q.rect(0, 0, 128, 38, ac); Q.rect(0, 38, 128, 2, dark(ac))
        Q.text(name, 64, 20, 'dot', 2, on(ac), anchor='mm', maxw=120)
        br = BRANDS[i % len(BRANDS)]; bw = text_size(br, 'pxs')[0]
        Q.rect(0, 40, bw + 8, 13, WHITE); Q.text(br, 4, 43, 'pxs', 1, INK)
        yv = [10, 20, 30, 50, 100][(i * 3) % 5]
        d = 44 if yv < 100 else 56
        Q.ellipse(124 - d, 124 - d, d, d, Y, line=INK, t=2); pyen(Q, yv, 124 - d / 2, 124 - d / 2, RED)
        Q.frame(0, 0, 128, 128, dark(bg), 2)
    return fn
for i in range(24): S['snack%d' % i] = (128, 128, snack(i))

TALLS = [('ピカピカ', '洗剤', 0xf4f0e4, 0x2f6fd6, 'bubbles'), ('せっけん', 'ミルク', 0x2f8ab0, WHITE, 'milk'), ('コーン', 'フレーク', 0xf8d030, 0xc8302a, 'cereal'), ('マッチ', 'ふじ', 0xc8302a, WHITE, 'matchbox'),
         ('かとり', '線香', 0x2a7a4a, 0xf4e6c8, None), ('歯みがき', 'さわやか', 0xf4e6c8, 0xc83a2a, 'jasmine'), ('ティッシュ', 'やわらか', 0x2a4a9a, 0xe8b830, 'sakura'), ('ねこごはん', 'かつお味', 0xf08aa8, WHITE, 'cat')]
def tall(i):
    name, sub, bg, ac, k = TALLS[i]
    @pixpanel
    def fn(Q):
        Q.rect(0, 0, 128, 192, bg)
        Q.text(BRANDS[(i + 3) % len(BRANDS)], 64, 8, 'pxs', 1, on(bg), anchor='mt')
        if k: Q.photo(ph(k), 8, 68, 112, 92, f=(0.5, 0.5, 1.3), sat=0.95)
        else:
            Q.rect(8, 68, 112, 92, 0x1e4a2a)
            for r in (40, 30, 20, 10): Q.ellipse(64 - r, 114 - r, 2 * r, 2 * r, 0x6a8a4a); Q.ellipse(64 - r + 3, 114 - r + 3, 2 * r - 6, 2 * r - 6, 0x1e4a2a)
        Q.rect(0, 20, 128, 42, ac); Q.rect(0, 18, 128, 2, dark(ac)); Q.rect(0, 62, 128, 2, dark(ac))
        Q.text(name, 64, 41, 'dot', 2, on(ac), anchor='mm', maxw=120)
        Q.rrect(20, 166, 88, 22, WHITE, r=3, line=dark(bg), t=1); Q.text(sub, 64, 177, 'dot', 1, INK, anchor='mm', maxw=84)
        Q.frame(0, 0, 128, 192, dark(bg), 2)
    return fn
for i in range(8): S['tall%d' % i] = (128, 192, tall(i))

TINS = [('ねこ缶', 'まぐろ', 0xd8463a, 'cat'), ('さば', '水煮', 0xf4f0e4, 'sardines'), ('みかん', 'シロップ', 0x2f8ab0, 'mikan'), ('コーン', 'つぶ', 0xe8b830, 'corn'), ('カレー', '中辛', 0x3aa65a, 'curry'), ('のり', 'つくだ煮', 0x1e2a3a, 'sea')]
def tin(i):
    name, sub, bg, k = TINS[i]
    light = bg in (0xf4f0e4, 0xe8b830)
    @pixpanel
    def fn(Q):
        Q.rect(0, 0, 256, 128, bg)
        for y0 in (0, 116):  # the rolled rims: tinplate, a hard highlight and shade line
            Q.rect(0, y0, 256, 12, 0xb8bcc2); Q.rect(0, y0 + 2, 256, 2, 0xe4e8ec); Q.rect(0, y0 + 9, 256, 2, 0x8a8e94)
        for x0 in (0, 128):
            Q.rect(x0 + 4, 18, 120, 30, RED if light else WHITE)
            Q.text(name, x0 + 64, 33, 'dot', 2, WHITE if light else RED, anchor='mm', maxw=112)
            Q.photo(ph(k), x0 + 8, 54, 80, 58, f=(0.5, 0.5, 1.3)); Q.frame(x0 + 8, 54, 80, 58, dark(bg), 1)
            vtext(Q, sub, x0 + 106, 56, 'dot', 1, INK if light else WHITE, 17)
            Q.text(BRANDS[(i + 5) % len(BRANDS)], x0 + 64, 104, 'pxs', 1, INK if light else WHITE, anchor='mt')
    return fn
for i in range(6): S['can%d' % i] = (256, 128, tin(i))

KITS = [('ロボ', 0x1a2a5a, 'robot'), ('せんしゃ', 0x6a4a2a, 'tank'), ('ふね', 0x1a4a7a, 'ship'), ('ひこうき', 0xd86a2a, 'plane'), ('えんばん', 0x2a1a3a, 'milkyway')]
def kit(i):
    name, c0, k = KITS[i]
    @pixpanel
    def fn(Q):
        Q.photo(ph(k), 88, 0, 168, 128, f=(0.5, 0.5, 1.1), sat=0.9)
        Q.rect(0, 0, 88, 128, c0); Q.rect(88, 0, 4, 128, 0xffd23f)
        vtext(Q, name, 22, 8, 'dot', 2, 0xffd23f, 30)
        Q.text('1/100', 64, 14, 'pxs', 2, WHITE, anchor='mt')
        Q.text('HOBBY', 64, 34, 'pxs', 1, WHITE, anchor='mt'); Q.text('KUMADO', 64, 46, 'pxs', 1, WHITE, anchor='mt')
        Q.rect(44, 88, 40, 22, RED); Q.text('NEW', 64, 99, 'pxs', 2, WHITE, anchor='mm')
        Q.frame(0, 0, 256, 128, 0xf4ecd8, 2)
    return fn
for i in range(5): S['kit%d' % i] = (256, 128, kit(i))

def poster(title, sub, k, f, ground, ink, accent, face='dela', size=26, vert=False):
    def fn(P):
        P.rect(0, 0, 160, 240, ground)
        P.photo(ph(k), 0, 70, 160, 140, f=f, sat=0.92)
        P.text(title, face, size, 80, 38, ink, stroke=(1.6, accent), maxw=148)
        P.text(sub, 'kakub', 9, 80, 224, ink, maxw=150)
        P.rect(0, 0, 160, 240, mixc(ground, 0, 0.3), line=1)
    return fn
# Mikawa-ya's walls: half the posters are real 1930s railway travel posters (public domain, Wikimedia Commons), sun-faded
# for decades in the shop window; the rest are our own, on the same real paper (tools/paperkit.py).
import paperkit as PK
import random
COMMONS = os.path.join(CACHE, 'commons')
def aged(fn, **age):
    def f(P):
        fn(P); P.post = lambda im: PK.age(im, **age).convert('RGB')
    return f
def pxaged(**age):
    """A pixel panel printed on (or enamelled over) a real scanned stock: the finished pixels multiplied by the scan,
    faded, creased (tools/paperkit.py age: per pixel, nothing resampled, so the type stays on its grid)."""
    def deco(fn):
        fn.pix = True; fn.post = lambda im: PK.age(im, **age).convert('RGB')
        return fn
    return deco
def chips(Q, w, h, n, seed, steel=0x2c2a28, rust=0x7a3c1c):
    """Enamel knocked off a pressed-steel sign: small chips along the rim and round the screw holes, dark steel with a
    ring of rust."""
    rn = random.Random(seed)
    for k in range(n):
        side = rn.random()
        if side < 0.25: x, y = rn.randint(0, w - 1), rn.randint(0, 3)
        elif side < 0.5: x, y = rn.randint(0, w - 1), h - 1 - rn.randint(0, 3)
        elif side < 0.75: x, y = rn.randint(0, 3), rn.randint(0, h - 1)
        else: x, y = w - 1 - rn.randint(0, 3), rn.randint(0, h - 1)
        r = rn.choice((1, 1, 2, 2, 3))
        Q.ellipse(x - r - 1, y - r - 1, 2 * r + 3, 2 * r + 2, rust); Q.ellipse(x - r, y - r, 2 * r + 1, 2 * r, steel)
def screw(Q, x, y):
    Q.ellipse(x - 3, y - 3, 7, 7, 0x6a6058); Q.ellipse(x - 2, y - 2, 5, 5, 0xb8b0a4); Q.rect(x - 2, y, 5, 1, 0x4a4440)
def vposter(name, f=(0.5, 0.5, 1.0)):
    def fn(P): P.photo('file:' + os.path.join(COMMONS, name), 0, 0, P.w, P.h, f=f, sat=1.0, con=1.0)
    return fn
S['poster0'] = (160, 240, poster('ラムネ', '冷えてます 一本80円', 'soda', (0.5, 0.5, 1.3), 0x2a6ad8, WHITE, 0x123e8a))
S['poster1'] = (160, 240, poster('アイス', 'つめたい アイスクリーム あります', 'icecream', (0.5, 0.5, 1.2), 0xfbf6ee, RED, WHITE))
S['poster2'] = (160, 240, vposter('1930s_Japan_Travel_Poster_-_13.jpg'))
S['poster3'] = (160, 240, vposter('1930s_Japan_Travel_Poster_-_03.jpg'))
S['poster4'] = (160, 240, vposter('1930s_Japan_Travel_Poster_-_14.jpg'))
S['poster5'] = (160, 240, poster('大怪獣', '汐見東映 4月29日より公開', 'dino', (0.5, 0.45, 1.1), 0x1a0a0a, 0xffd23f, 0x8a1a10, size=30))

@pxaged(paper='Paper001', fade=0.1, crease=0.3, seed=7)
def calendar(Q):  # the shop's wall calendar (0.34 x 0.5 m): a real photo, the month big in Alagard, the days in PixelSans
    w, h = 128, 192
    Q.photo('acg:Paper001', 0, 0, w, h, f=(0.3, 0.6, 2.0), sat=0.6, con=1.0)
    Q.photo(ph('sakura'), 6, 8, w - 12, 74, f=(0.5, 0.5, 1.1), sat=0.95); Q.frame(6, 8, w - 12, 74, 0xc8c0b0, 1)
    r = Q.text('4', 8, 88, 'ala3', 1, RED)
    Q.text('APRIL', r[2] + 6, 88, 'ala', 1, INK); Q.text('1999', w - 8, 89, 'pxs', 1, INK, anchor='rt')
    Q.text('平成11年', r[2] + 6, 102, 'dot', 1, INK)
    for i, d in enumerate('SMTWTFS'): Q.text(d, 13 + i * 17, 122, 'pxs', 1, RED if i == 0 else 0x2a5aa8 if i == 6 else INK, anchor='mt')
    Q.rect(6, 132, w - 12, 1, 0xb8ac98)
    for d in range(1, 31):
        k = d + 3; i, j = k % 7, k // 7
        Q.text(str(d), 13 + i * 17, 136 + (j - 0) * 9, 'pxs', 1, RED if i == 0 or d == 29 else 0x2a5aa8 if i == 6 else INK, anchor='mt')
    Q.text('MIKAWA-YA', w // 2, h - 4, 'pxs', 1, INK, anchor='mb')
    Q.rect(w // 2 - 3, 0, 6, 5, 0x6a6a6a)
S['calendar'] = (128, 192, calendar)
for i, (fd, sd) in enumerate([(0.35, 1), (0.25, 2), (0.55, 3), (0.5, 4), (0.45, 5), (0.3, 6)]):
    w_, h_, fn_ = S['poster%d' % i]
    S['poster%d' % i] = (w_, h_, aged(fn_, paper='Paper001', fade=fd, crease=0.8, folds=(1, 1) if i % 2 else (0, 0), specks=0.4, yellow=0.6, seed=sd))

def menu(P):
    w, h = 176, 240
    P.rect(0, 0, w, h, 0x5a3a22); P.rect(0, 0, w, h, 0x3a2414, line=3)
    P.text('おしながき', 'mincho', 16, w / 2, 16, 0xf4e6c4, track=2)
    for i, (a, b) in enumerate([('牛乳', 150), ('ほうき', 600), ('工具セット', 900), ('乾電池', 300), ('蛍光ランプ', 400), ('チラシ', 500), ('懐中時計', 4000)]):
        y = 32 + i * 29; P.rect(8, y, w - 16, 25, 0xf4ecd8 if i % 2 else 0xfbf6e8)
        P.text(a, 'mincho', 12, 14, y + 12.5, INK, anchor='lm'); P.text('%d円' % b, 'kaku', 12, w - 14, y + 12.5, RED, anchor='rm')
S['menu'] = (176, 240, menu)


# ---- Ramen Yamada (src/products/ramenArt.js): the dishes on the ticket machine and the menu, the signboard, the beer
# poster (keys 'rm:...', in the shop sheet)
DISH = {'rm_shoyu': ('ramen_shoyu', (0.5, 0.5, 1.3)), 'rm_miso': ('ramen_miso', (0.5, 0.5, 1.4)), 'rm_tonkotsu': ('ramen_tonkotsu', (0.5, 0.5, 1.3)),
        'rm_shio': ('ramen4', (0.5, 0.5, 1.3)), 'rm_tantan': ('tantan', (0.5, 0.5, 1.2)), 'rm_gyoza': ('gyoza', (0.5, 0.5, 1.3)),
        'rm_rice': ('rice', (0.5, 0.5, 1.6)), 'rm_chashu': ('ramen_shoyu', (0.62, 0.42, 2.6)), 'rm_beer': ('beer2', (0.5, 0.45, 1.2)),
        'rm_sake': ('sake', (0.5, 0.5, 1.2)), 'rm_oolong': ('oolong', (0.5, 0.5, 1.3)), 'rm_kaedama': ('kaedama', (0.5, 0.4, 1.4))}
def dish(k, f):
    def fn(P):
        P.photo(ph(k), 0, 0, P.w, P.h, f=f, sat=0.98, con=1.06)
        P.rect(0, 0, P.w, P.h, 0x2e1f28, line=0.8)
    return fn
for i, (k, f) in DISH.items(): S['rm:dish:' + i] = (44, 36, dish(k, f))

def sign(P):
    w, h = 320, 64
    P.texture('acg:Wood049', 0, 0, w, h, tint=0x3a2416, k=1.0, mode='normal')
    P.rect(0, 0, w, 4, 0xc8a060); P.rect(0, h - 4, w, 4, 0xc8a060)
    P.text('らーめん 山田', 'mincho', 32, w / 2, 28, 0xf4e8c8, track=3)
    P.text('RAMEN YAMADA', 'serifb', 8, w / 2, 52, 0xe8402a, track=4)
    P.photo(ph('ramen_shoyu'), 10, 12, 40, 40, f=(0.5, 0.5, 1.3), shape='ellipse')
    P.photo(ph('gyoza'), 270, 12, 40, 40, f=(0.5, 0.5, 1.3), shape='ellipse')
S['rm:sign'] = (320, 64, sign)

def beer(P):
    w, h = 64, 96
    P.photo(ph('beer2'), 0, 0, w, h, f=(0.5, 0.5, 1.1), sat=0.95)
    P.rect(0, 0, w, 20, 0x14204e); P.text('生ビール', 'kaku', 10, w / 2, 10, 0xf4f0e0)
    P.rect(0, 76, w, 20, 0xc9a24a); P.text('ホーホー酒造', 'kakub', 6, w / 2, 82, 0x14204e); P.text('中ジョッキ 550円', 'kakub', 5, w / 2, 90, 0x14204e)
S['rm:beer'] = (64, 96, beer)

# the laminated menu on the counter (Ramen.js drawMenuCard draws this, then its selection on top): 704 x 400, two columns
# of six dishes, each with its real photo. Layout constants mirrored in Ramen.js (MENU_LAYOUT).
RM = [('rm_shoyu', '醤油らーめん', 650), ('rm_miso', '味噌らーめん', 750), ('rm_tonkotsu', '豚骨らーめん', 800), ('rm_shio', '塩らーめん', 650),
      ('rm_tantan', '担々麺', 850), ('rm_gyoza', '餃子', 350), ('rm_rice', 'ライス', 150), ('rm_chashu', 'チャーシュー丼', 400),
      ('rm_beer', '瓶ビール', 550), ('rm_sake', '熱燗', 450), ('rm_oolong', '烏龍茶', 200), ('rm_kaedama', '替え玉', 150)]
def menucard(P):
    w, h = 704, 400
    P.rect(0, 0, w, h, 0xf6eedc)
    P.rect(0, 0, w, 48, 0xb8241c)
    P.text('お品書き', 'oldmincho', 30, 18, 24, 0xfbf6ea, anchor='lm')
    P.text('らーめん山田', 'oldminchob', 16, w - 18, 20, 0xfbf6ea, anchor='rm')
    P.text('RAMEN YAMADA  SINCE 1971', 'bebas', 10, w - 18, 38, 0xf0c8b8, anchor='rm', track=1.5)
    for i, (k, jp, yen) in enumerate(RM):
        x = 16 + (i // 6) * 344; y = 58 + (i % 6) * 56
        f = DISH[k]
        P.photo(ph(f[0]), x, y, 66, 48, f=f[1], sat=0.98, con=1.06)
        P.rect(x, y, 66, 48, 0x2e1f28, line=0.8)
        P.text(jp, 'shippori', 17, x + 76, y + 18, INK, anchor='lm', maxw=170)
        P.text('%d' % yen, 'bebas', 22, x + 300, y + 20, RED, anchor='rm'); P.text('円', 'kakub', 10, x + 314, y + 22, RED, anchor='rm')
        P.hline(x + 76, y + 40, 240, 0xc8b898, 0.8)
    P.rect(352, 56, 1, 336, 0xc8b898)
    P.text('食券は入口の券売機でお求めください', 'kakub', 9, w / 2, h - 8, 0x6a5a4a)
# the wall plaques (お品書き, one per dish: wood, vertical mincho, the price), the ticket machine's photo buttons, the
# standing board outside, the noren and the nobori flag (Ramen.js draws these; layout mirrored there)
for k, jp, yen in RM:
    def plaque(P, k=k, jp=jp, yen=yen):
        P.texture('acg:Wood049', 0, 0, 48, 132, tint=0xd8b07a, k=1.0, mode='normal')
        P.text(jp.replace('ー', '｜')[:6], 'oldmincho', 15, 24, 8, INK, anchor='mt', vert=True, maxh=96)
        P.text('%d円' % yen, 'kakub', 9, 24, 122, RED)
    S['rm:plaque:' + k] = (48, 132, plaque)
def tickets(P):
    w, h = 400, 496
    P.rect(0, 0, w, h, 0xf4f2ec); P.rect(0, 0, w, 40, RED)
    P.text('食券', 'kaku', 24, 12, 20, WHITE, anchor='lm'); P.text('MEAL TICKETS', 'bebas', 14, w - 12, 20, WHITE, anchor='rm', track=1)
    for i, (k, jp, yen) in enumerate(RM):
        x, y = 12 + (i % 3) * 128, 52 + (i // 3) * 108
        P.rect(x, y, 120, 96, 0xfbfaf6); P.rect(x, y, 120, 96, 0x8a8478, line=1)
        P.photo(ph(DISH[k][0]), x + 4, y + 4, 112, 52, f=DISH[k][1], sat=1.0, con=1.06)
        P.text(jp, 'kakub', 12, x + 60, y + 68, INK, maxw=110)
        P.text('%d円' % yen, 'kaku', 13, x + 60, y + 86, RED)
S['rm:tickets'] = (400, 496, tickets)
def board(P):
    w, h = 192, 288
    P.texture('acg:Wood049', 0, 0, w, h, tint=0x5a3a22, k=1.0, mode='normal'); P.rect(8, 8, w - 16, h - 16, 0x1e2a22)
    P.text('お品書き', 'oldmincho', 20, w / 2, 26, 0xf4f0e4)
    for i, (k, jp, yen) in enumerate(RM[:5]):
        y = 48 + i * 46
        P.photo(ph(DISH[k][0]), 16, y, 52, 40, f=DISH[k][1]); P.text(jp, 'kakub', 11, 74, y + 14, 0xf4f0e4, anchor='lm', maxw=100)
        P.text('%d円' % yen, 'bebas', 14, w - 16, y + 32, 0xffd23f, anchor='rm')
S['rm:board'] = (192, 288, board)
def noren(P):
    w, h = 192, 128
    P.rect(0, 0, w, h, 0x1e2a52)
    for x in (63, 127): P.rect(x, 0, 2, h, 0x141c3a)
    P.text('らーめん', 'oldmincho', 34, w / 2, 64, 0xf4f0e4, track=4)
    P.post = lambda im: PK.age(im, paper='Paper004', grain_k=0.8, fade=0.15, seed=3).convert('RGB')
S['rm:noren'] = (192, 128, noren)
def flag(P):
    w, h = 64, 256
    P.rect(0, 0, w, h, 0xc8302a); P.rect(0, 0, w, 10, WHITE)
    P.text('ラーメン', 'oldmincho', 34, w / 2, 20, WHITE, anchor='mt', vert=True, maxh=222)
S['rm:flag'] = (64, 256, flag)
S['rm:menu'] = (704, 400, aged(menucard, paper='Paper001', grain_k=0.5, fade=0.05, rings=0.35, seed=12))


# ---- the rest of Mikawa-ya's printed matter (phase 15), 4x the old cells: cardboard sides, the newspaper bundle, the
# kuji board, menko and bromide sheets, strips of bagged sweets, a framed photo, the hand-written signs and price tags
def kraft(P, w, h): P.texture('acg:Cardboard002', 0, 0, w, h, k=1.0, mode='normal')
for i, (t, col) in enumerate([('みかん', 0x8a2a1a), ('ラムネ', 0x2a5aa8), ('こわれもの', 0x8a2a1a), ('三河屋', 0x3a2a1a)]):
    @pixpanel
    def card_(Q, t=t, col=col, i=i):
        Q.photo('acg:Cardboard002', 0, 0, 256, 160, f=(0.5, 0.5, 1.0), sat=1.0, con=1.0)
        Q.text(t, 128, 70, 'dot', 4 if len(t) <= 3 else 3, col, anchor='mm', maxw=236)
        Q.rect(16, 124, 224, 4, col); Q.text(BRANDS[i + 2] + '  SHIOMI', 128, 136, 'pxs', 1, col, anchor='mt')
    S['card%d' % i] = (256, 160, card_)

@pxaged(paper='Paper002', fade=0.15, seed=19)
def news(Q):  # the top sheet of a bundle of the local paper
    Q.photo('acg:Paper002', 0, 0, 64, 64, f=(0.5, 0.5, 2.0), sat=0.3, con=1.0)
    Q.text('SHIOMI', 32, 2, 'ala', 1, INK, anchor='mt'); Q.rect(3, 15, 58, 1, INK)
    Q.photo('local:lane/baseball.jpg', 3, 18, 30, 24, sat=0.0, con=1.2)
    Q.text('夏', 48, 18, 'dot', 1, INK, anchor='mt'); Q.text('WIN', 48, 36, 'pxs', 1, RED, anchor='mt')
    for y, t in ((46, 'NINE WIN'), (55, 'GAME 3-1')): Q.text(t, 32, y, 'pxs', 1, 0x3a3630, anchor='mt')
S['news'] = (64, 64, news)

@pxaged(paper='Paper001', fade=0.3, crease=0.4, seed=21)
def kuji(Q):  # a lucky-dip board in the window: pull a tab, win a prize (real photos of the prizes)
    w, h = 160, 208
    Q.photo('acg:Paper001', 0, 0, w, h, f=(0.6, 0.3, 2.0), sat=0.6, con=1.0)
    Q.rect(0, 0, w, 30, RED); Q.text('くじびき', w // 2, 15, 'dot', 2, WHITE, anchor='mm', outline=[(1, 0x7a1410)])
    for k, (ref, lab) in enumerate([(ph('robot'), '1等'), (ph('plane'), '2等'), (ph('gumdrop'), '3等')]):
        x = 6 + k * 50
        Q.photo(ref, x, 36, 46, 38, f=(0.5, 0.5, 1.2)); Q.rect(x, 74, 46, 18, INK); Q.text(lab, x + 23, 83, 'dot', 1, Y, anchor='mm')
    cols = [0xf6a0b8, 0xf8e080, 0xa8d8f0, 0xb8e8a0]
    rn = random.Random(17)
    for j in range(7):
        for i in range(9):
            x, y = 8 + i * 16 + (j % 2) * 2, 98 + j * 13
            if rn.random() < 0.3: Q.rect(x, y, 13, 10, 0xd8c8a8); continue
            Q.rect(x, y, 13, 10, cols[(i + j) % 4]); Q.rect(x, y + 4, 13, 1, mixc(cols[(i + j) % 4], 0, 0.25))
    r = Q.text('1回', 56, h - 10, 'dot', 1, RED, anchor='mm'); pyen(Q, 20, r[2] + 26, h - 10, RED, 2)
S['kuji'] = (160, 208, kuji)

@pxaged(paper='Paper001', fade=0.35, seed=22)
def menko(Q):  # a sheet of menko cards, not yet punched out
    w, h = 128, 160
    Q.photo('acg:Paper001', 0, 0, w, h, f=(0.4, 0.5, 2.0), sat=0.7, con=1.0)
    refs = [ph('wrestling'), 'local:lane/sumo.jpg', 'local:lane/baseball.jpg', ph('robot'), ph('tank'), ph('dino')]
    for k, ref in enumerate(refs):
        i, j = k % 2, k // 2; x, y = 6 + i * 60, 6 + j * 51
        Q.rect(x, y, 56, 48, [RED, 0x2a5aa8, 0xe8b830, 0x3aa65a, 0x8a5ad8, 0xf08a3a][k])
        Q.photo(ref, x + 4, y + 4, 48, 28, f=(0.5, 0.45, 1.2), sat=1.1)
        Q.text(['横綱', '大関', '四番', '超合金', '戦車', '怪獣'][k], x + 28, y + 40, 'dot', 1, WHITE, anchor='mm', outline=[(1, INK)])
S['menko'] = (128, 160, menko)

@pxaged(paper='Paper001', fade=0.4, seed=23)
def bromide(Q):  # a sheet of bromide photo cards
    w, h = 128, 168
    Q.photo('acg:Paper001', 0, 0, w, h, f=(0.7, 0.4, 2.0), sat=0.7, con=1.0)
    Q.text('ブロマイド', w // 2, 3, 'dot', 1, INK, anchor='mt')
    refs = ['local:lane/cat_black.jpg', 'local:lane/cat_grey.jpg', 'local:lane/shiba.jpg', 'local:lane/shinkansen.jpg', 'local:lane/fuji_morning.jpg', 'local:lane/snow_monkeys.jpg']
    for k, ref in enumerate(refs):
        i, j = k % 3, k // 3; x, y = 4 + i * 41, 22 + j * 72
        Q.rect(x, y, 38, 68, WHITE); Q.photo(ref, x + 2, y + 2, 34, 52, sat=0.0 if k % 2 else 0.8, con=1.1)
        Q.text('No.%d' % (k + 1), x + 19, y + 57, 'pxs', 1, INK, anchor='mt')
S['bromide'] = (128, 168, bromide)

for i, k in enumerate(['gumdrop', 'konpeito', 'lollipop', 'caramelcorn']):
    @pixpanel
    def strip_(Q, k=k, i=i):  # a hanging card of bagged sweets (0.2 x 0.9 m in the shop: 480 px/m)
        w, h = 96, 432; band = [RED, 0x2a5aa8, 0x3aa65a, 0xe8b830][i]
        Q.rect(0, 0, w, h, 0xdcd8d0); Q.rect(w // 2 - 6, 0, 12, h, band)
        Q.rect(0, 0, w, 18, band); Q.ellipse(w // 2 - 5, 4, 10, 10, 0xdcd8d0, line=dark(band), t=1)  # the hanging hole
        for j in range(5):
            y = 24 + j * 81
            Q.rect(6, y, 84, 76, WHITE); Q.photo(ph(k), 8, y + 2, 80, 56, f=(0.5, 0.5, 1.2 + j * 0.15), sat=1.0)
            Q.rect(8, y + 58, 80, 16, WHITE); pyen(Q, 10, 34, y + 66, RED, 2); Q.text(['HOSHI', 'KUMA', 'HINODE', 'TSURU', 'MARUKO'][(i + j) % 5], 86, y + 62, 'pxs', 1, INK, anchor='rt')
            Q.frame(6, y, 84, 76, dark(0xdcd8d0), 1)
    S['strip%d' % i] = (96, 432, strip_)

def photo_(P):
    P.rect(0, 0, 64, 80, 0x5a3a22); P.photo('local:lane/fuji_izu.jpg', 6, 6, 52, 68, sat=0.5, warm=0.1)
S['photo'] = (64, 80, aged(photo_, paper='Paper001', fade=0.5, seed=24))

# the shop's signs, re-set in pixel type (Alagard for the big words, PixelSans for small print, DotGothic16 for kana /
# kanji): pressed-steel enamel ones (chipped to the steel at the rim, screwed up) and hand-lettered card ones on real paper
@pxaged(paper='Metal009', grain_k=0.35, fade=0.12, specks=0.35, seed=31)
def tabako(Q):  # the red tobacco plate behind the east window
    w, h = 160, 60
    Q.rect(0, 0, w, h, 0xb8241c); Q.frame(3, 3, w - 6, h - 6, 0xf4ead2, 2)
    Q.text('たばこ', w // 2, h // 2, 'dot', 3, 0xf8f0dc, anchor='mm', shadow=(2, 2, 0x6a1410))
    screw(Q, 10, h // 2); screw(Q, w - 11, h // 2); chips(Q, w, h, 16, 31)
S['tabako'] = (160, 60, tabako)
@pxaged(paper='Metal009', grain_k=0.45, fade=0.2, specks=0.6, seed=37)
def tabakoBack(Q):  # its back, seen from inside the shop: the plate's painted steel, rust at the holes
    w, h = 160, 60
    Q.rect(0, 0, w, h, 0x4a5048); Q.frame(0, 0, w, h, 0x3a3e38, 2)
    for x in (10, w - 11): Q.ellipse(x - 4, h // 2 - 4, 9, 9, 0x7a3c1c); Q.ellipse(x - 2, h // 2 - 2, 5, 5, 0x2a2826)
    chips(Q, w, h, 10, 38, steel=0x3a3632)
S['tabakoBack'] = (160, 60, tabakoBack)

# the two posters taped in the shop windows, facing the street (0.42 x 0.64 m, 457 px/m): the lane's summer festival
# (a real photo of the Sumida River fireworks, CC BY) and a band's release gig (a real Open Images photo of an electric
# guitar, CC BY 2.0), set in Alagard / PixelSans with DotGothic16 for the kana, sun-faded on real paper; and their backs
# (what you see from inside the shop: the print showing through the backlit paper, mirrored and faint)
WIN_AGE = {'winFest': dict(paper='Paper001', fade=0.22, crease=0.25, seed=41), 'winLive': dict(paper='Paper002', fade=0.18, crease=0.2, seed=42)}
def winFest(Q):
    w, h = 192, 292
    Q.rect(0, 0, w, h, 0x18203e)
    Q.photo('local:fireworks.jpg', 6, 6, w - 12, 170, f=(0.42, 0.42, 1.15), sat=1.0, con=1.06)
    Q.frame(6, 6, w - 12, 170, 0x0c1024, 1)
    vtext(Q, '夏祭り', w - 24, 14, 'dot', 2, WHITE, 34)
    Q.text('SUMMER', w // 2, 184, 'ala2', 1, 0xffd23f, anchor='mt', outline=[(1, INK)], shadow=(2, 2, 0xc8241e))
    Q.text('FESTIVAL', w // 2, 210, 'ala2', 1, 0xffd23f, anchor='mt', outline=[(1, INK)], shadow=(2, 2, 0xc8241e))
    Q.text('BON DANCE  STALLS  FIREWORKS', w // 2, 242, 'pxs', 1, WHITE, anchor='mt')
    Q.rect(26, 256, w - 52, 14, 0xc8241e); Q.text('SAT AUG 14  FROM 6 PM', w // 2, 263, 'pxs', 1, WHITE, anchor='mm')
    Q.text('KAMIYAMA RESIDENTS ASSOC.', w // 2, 276, 'pxs', 1, 0xb8b4cc, anchor='mt')
def winLive(Q):
    w, h = 192, 292
    Q.photo(ph('guitar'), 0, 0, w, h, f=(0.6, 0.55, 1.05), sat=1.0, con=1.08)
    Q.rect(0, 0, w, 6, INK); Q.rect(0, 212, w, h - 212, 0x141018); Q.rect(0, 210, w, 2, 0xc8241e)
    Q.text('LIVE!', w // 2, 12, 'ala4', 1, 0xffd23f, anchor='mt', outline=[(2, INK)], shadow=(3, 3, 0xc8241e))
    Q.rect(37, 76, 118, 14, 0xc8241e); Q.text('NEW SINGLE OUT NOW', w // 2, 83, 'pxs', 1, WHITE, anchor='mm')
    Q.roundel(158, 172, 27, fill=0xc8241e, line=INK, t=2, shadow=(2, 2, INK)); Q.text('ライブ', 158, 172, 'dot', 1, WHITE, anchor='mm')
    Q.text('SEAWALL', w // 2, 220, 'ala2', 1, WHITE, anchor='mt', outline=[(1, 0xc8241e)])
    Q.text('SAT 7.24  SHIOMI CIVIC HALL', w // 2, 250, 'pxs', 1, WHITE, anchor='mt')
    Q.text('DOORS 6 PM', w // 2, 262, 'pxs', 1, WHITE, anchor='mt')
    Q.text('ADV 1800 YEN  DOOR 2000 YEN', w // 2, 276, 'pxs', 1, 0xffd23f, anchor='mt')
def winBack(key, fn):
    def b(Q): fn(Q)
    b.pix = True
    def post(im):
        from PIL import ImageOps
        f = PK.age(im, **WIN_AGE[key]).convert('RGB')
        m = ImageOps.mirror(ImageOps.grayscale(f).convert('RGB'))
        paper = PK.age(Image.new('RGB', im.size, (246, 242, 232)), paper='Paper001', fade=0.2, seed=WIN_AGE[key]['seed'] + 9).convert('RGB')
        return Image.blend(paper, m, 0.2).resize((im.width // 2, im.height // 2), Image.BOX)
    b.post = post
    return b
for k, fn in (('winFest', winFest), ('winLive', winLive)):
    S[k] = (192, 292, pxaged(**WIN_AGE[k])(fn))
    S[k + 'B'] = (192, 292, winBack(k, fn))
@pxaged(paper='Metal009', grain_k=0.3, fade=0.1, specks=0.3, seed=32)
def kinen(Q):  # the no-smoking plate over the back-room opening
    w, h = 96, 48
    Q.rect(0, 0, w, h, 0xf4f0e4); Q.frame(2, 2, w - 4, h - 4, RED, 2)
    Q.text('禁煙', w // 2, 4, 'dot', 2, RED, anchor='mt'); Q.text('NO SMOKING', w // 2, h - 6, 'pxs', 1, INK, anchor='mb')
    chips(Q, w, h, 8, 32)
S['kinen'] = (96, 48, kinen)
@pxaged(paper='Paper004', fade=0.15, crease=0.3, seed=33)
def manbiki(Q):  # a printed notice over the door
    w, h = 272, 58
    Q.photo('acg:Paper004', 0, 0, w, h, f=(0.5, 0.5, 2.0), sat=0.6, con=1.0)
    Q.frame(3, 3, w - 6, h - 6, INK, 1)
    Q.text('万引きは犯罪です', w // 2, 8, 'dot', 2, RED, anchor='mt')
    Q.text('SHOPLIFTING IS A CRIME', w // 2, h - 8, 'pxs', 1, INK, anchor='mb')
S['manbiki'] = (272, 58, manbiki)
@pxaged(paper='Paper005', fade=0.2, crease=0.5, seed=34)
def tsuke(Q):  # the old man's own: no credit, felt pen on a strip of card
    w, h = 300, 59
    Q.photo('acg:Paper005', 0, 0, w, h, f=(0.4, 0.6, 2.0), sat=0.6, con=1.0)
    r = Q.text('ツケはききません', 12, 8, 'dot', 2, INK, bounce=[0, 1, 0, -1, 1, 0, -1, 0])
    Q.text('店主', w - 10, h - 3, 'dot', 1, INK, anchor='rb'); Q.text('NO CREDIT', 12, h - 4, 'pxs', 1, RED, anchor='lb')
    Q.line([(12, r[3] + 3), (r[2] - 80, r[3] + 4), (r[2] - 44, r[3] + 2)], RED, 2)
S['tsuke'] = (300, 59, tsuke)
@pxaged(paper='Metal009', grain_k=0.35, fade=0.15, specks=0.4, seed=35)
def dagashi(Q):  # the penny-sweets plate in the west window
    w, h = 160, 60
    Q.rect(0, 0, w, h, 0x24509a); Q.frame(3, 3, w - 6, h - 6, 0xe8b830, 2)
    Q.text('だがし', w // 2, h // 2, 'dot', 3, 0xf8f0dc, anchor='mm', shadow=(2, 2, 0x10244a))
    screw(Q, 10, h // 2); screw(Q, w - 11, h // 2); chips(Q, w, h, 14, 35)
S['dagashi'] = (160, 60, dagashi)
@pxaged(paper='Metal009', grain_k=0.35, fade=0.15, specks=0.4, seed=36)
def milkSign(Q):  # a dairy's milk plate
    w, h = 112, 56
    Q.rect(0, 0, w, h, 0x1f4ea8); Q.frame(3, 3, w - 6, h - 6, 0xf8f0dc, 1)
    Q.text('牛乳', w // 2, 7, 'dot', 2, 0xf8f0dc, anchor='mt'); Q.text('MILK', w // 2, h - 7, 'ala', 1, Y, anchor='mb')
    chips(Q, w, h, 8, 36)
S['milkSign'] = (112, 56, milkSign)
@pxaged(paper='Paper006', fade=0.1, crease=0.3, seed=39)
def flyerSign(Q):  # the little card on the flyer box: take one
    w, h = 128, 68
    Q.photo('acg:Paper006', 0, 0, w, h, f=(0.5, 0.5, 2.0), sat=0.6, con=1.0)
    Q.text('チラシ', w // 2, 5, 'dot', 2, RED, anchor='mt', bounce=[0, 1, -1])
    Q.text('ご自由に', w // 2, 41, 'dot', 1, INK, anchor='mt'); Q.text('FREE - TAKE ONE', w // 2, h - 4, 'pxs', 1, 0x2a5aa8, anchor='mb')
S['flyerSign'] = (128, 68, flyerSign)
for i, v in enumerate(['10', '20', '30', '50']):
    @pixpanel
    def tag_(Q, v=v):
        Q.rect(0, 0, 96, 64, 0xfbf8f0); Q.rect(0, 0, 96, 8, RED); Q.frame(0, 0, 96, 64, 0xd8d0c0, 1); pyen(Q, v, 48, 37, RED, 2)
    S['tag%d' % i] = (96, 64, tag_)
# the old man's hand-written price cards (128 x 96 px: 7.5 x 5.6 cm in the shop, ~1700 px/m): a scrap of real card (the
# ambientCG paper scans), the name in black or blue felt pen, the price big in red, a note under it; the letters a little
# off their line, the underline drawn freehand
import random
PCARDS = [('キャラメル', 10, 'おひとつ', INK, 'Paper004'), ('ラムネ', 10, 'すっぱいよ', 0x1f3f8a, 'Paper005'), ('ガム', 10, 'あたりつき', INK, 'Paper001'),
          ('カップめん', 150, 'おゆ あります', INK, 'Paper004'), ('おかし', 100, 'ふくろ', 0x1f3f8a, 'Paper006'), ('かんづめ', 120, 'さば ツナ', INK, 'Paper005'),
          ('せんざい', 280, 'とくばい', INK, 'Paper001'), ('おこめ 2kg', 980, 'しんまい', INK, 'Paper004'), ('牛乳', 180, 'つめたい', 0x1f3f8a, 'Paper005', 2),
          ('アイス', 50, 'えらんでね', 0x1f3f8a, 'Paper006'), ('おでん', 80, 'たまご 100円', INK, 'Paper004'), ('まんが', 300, 'たちよみ ダメ', INK, 'Paper001')]
for i, (name, v, note, ink, paper, *kn) in enumerate(PCARDS):  # (kn: the note's scale, for the big card on the fridge door)
    @pixpanel
    def pcard_(Q, name=name, v=v, note=note, ink=ink, paper=paper, i=i, kn=(kn or [1])[0]):
        Q.photo('acg:' + paper, 0, 0, 128, 96, f=(0.2 + (i % 4) * 0.2, 0.3 + (i % 3) * 0.2, 2.2), sat=0.7, con=1.0)
        k = 2 if len(name) <= 3 else 1
        y = Q.text(name, 64, 6, 'dot', k, ink, anchor='mt', bounce=[0, 1, 0, -1, 1, 0, -1], maxw=120)[3] + 3
        rn = random.Random(40 + i)
        Q.line([(14 + rn.randint(-2, 2), y + rn.randint(-1, 1)), (64, y + rn.randint(-1, 1)), (114 + rn.randint(-2, 2), y + rn.randint(-1, 1))], RED, 2)
        s_ = str(v); w1 = text_size(s_, 'pxs', 3)[0]; w2 = text_size('円', 'dot', 1)[0]; x0 = int(64 - (w1 + 3 + w2) / 2)
        r = Q.text(s_, x0, (y + 3 + 76) // 2, 'pxs', 3, RED, anchor='lm', bounce=[0, -1, 1]); Q.text('円', r[2] + 3, r[3], 'dot', 1, RED, anchor='lb')
        Q.text(note, 64, 91, 'dot', kn, ink, anchor='mb', bounce=[0, 1, 0, -1], maxw=122)
    S['pc%d' % i] = (128, 96, pcard_)


# ================================================================== street (src/world/LanePosters.js, keys 'lane:<design>:<n>')
# Posters and notices pasted up round the lane, 4x their old size: (48 x 68 -> 192 x 272, 40 x 58 -> 160 x 232,
# 56 x 44 -> 224 x 176). Photos: the lane set already shipped in public/img/photos (credited there).
L = {}
def lp(n): return 'local:lane/' + n + '.jpg'
def tape(P, w):
    for x in (6, w - 30): P.rect(x, 0, 24, 9, 0xe9e1c6)

def travel(src, title, sub, f=(0.5, 0.5, 1.0)):
    def fn(P):
        w, h = P.w, P.h
        P.rect(0, 0, w, h, 0xf4efe2)
        P.photo(src, 8, 8, w - 16, round(h * 0.66), f=f, sat=0.88, warm=0.03)
        P.text(title, 'mincho', 26 if len(title) <= 3 else 20, w / 2, round(h * 0.66) + 34, INK, maxw=w - 20)
        P.text(sub, 'serifb', 10, w / 2, h - 30, 0x8a2a2a, track=3)
        P.rect(14, h - 14, w - 28, 3, RED); P.text('上山鉄道', 'kakub', 7, w - 18, h - 22, 0x1f4a9a, anchor='rm')
        tape(P, w)
    return fn
for i, (n, t, s, f) in enumerate([('fuji_morning', '富士山', 'SEE JAPAN', (0.5, 0.5, 1.0)), ('snow_monkeys', '湯けむり', 'ONSEN', (0.5, 0.5, 1.0)), ('sailboat', '夏の海', 'SUMMER', (0.5, 0.5, 1.0)), ('hydrangea', '旅に出よう', 'BY RAIL', (0.5, 0.5, 1.0)), ('shinkansen', 'ふるさと', 'BY RAIL', (0.5, 0.4, 1.0)), ('fuji_izu', '伊豆の春', 'SEE JAPAN', (0.45, 0.45, 1.2))]):
    L['travel:%d' % i] = (192, 272, travel(lp(n), t, s, f))

def event(sumo):
    def fn(P):
        w, h = P.w, P.h
        P.rect(0, 0, w, h, 0xf8f4ea)
        P.rect(0, 0, w, 64, 0xb82020 if sumo else 0x1f4a9a)
        P.text('大相撲' if sumo else '少年野球', 'mincho' if sumo else 'kaku', 34 if sumo else 26, w / 2, 33, WHITE)
        P.photo(lp('sumo' if sumo else 'baseball'), 8, 72, w - 16, 130, sat=0.9)
        P.text('上山場所' if sumo else '夏季大会', 'mincho', 18, w / 2, 222, INK)
        P.text('8月15日〜20日 市民体育館' if sumo else '7月27日(日) 河川敷グラウンド', 'kakub', 8.5, w / 2, 246, 0xb82020, maxw=w - 16)
        tape(P, w)
    return fn
L['event:0'] = (192, 272, event(True)); L['event:1'] = (192, 272, event(False))

def zoo(n, aq):
    def fn(P):
        w, h = P.w, P.h
        P.photo(lp(n), 0, 0, w, h, sat=0.92)
        P.rect(12, h - 84, w - 24, 64, 0xf2c41a); P.rect(12, h - 84, w - 24, 64, INK, line=1.5)
        P.text('すいぞくかん' if aq else 'どうぶつえん', 'maru', 17, w / 2, h - 62, INK, maxw=w - 36)
        P.text('汐見市立' + ('水族館' if aq else '動物園') + ' 月曜休園', 'kakub', 7, w / 2, h - 34, 0x8a2a2a)
        tape(P, w)
    return fn
for i, n in enumerate(['elephant', 'giraffe', 'aquarium']): L['zoo:%d' % i] = (192, 272, zoo(n, n == 'aquarium'))

def kakigori(P):
    w, h = P.w, P.h
    P.rect(0, 0, w, h, 0xfbf8f0)
    P.text('氷', 'mincho', 54, w / 2 - 34, 46, RED); P.text('かき氷', 'kaku', 18, w / 2 + 30, 46, 0x2a5ab0, vert=True, maxh=74)
    P.photo(lp('kakigori'), 10, 92, w - 20, 104, sat=0.95)
    P.text('はじめました', 'mincho', 16, w / 2, 212, RED)
    P.text('いちご・メロン・レモン 各100円', 'kakub', 7, w / 2, 228, INK, maxw=w - 16)
    tape(P, w)
L['kakigori:0'] = (160, 232, kakigori)

def festival(i):
    def fn(P):
        w, h = P.w, P.h
        P.rect(0, 0, w, h, 0x1a2448)
        P.photo('local:fireworks.jpg', 8, 8, w - 16, round(h * 0.5), f=(0.5 - 0.15 * i, 0.5, 1.2), sat=0.95)
        y = round(h * 0.5) + 8
        P.text('夏祭り', 'mincho', 30 if w > 170 else 26, w / 2, y + 28, 0xffd23f)
        P.text('盆踊り・夜店・花火', 'kakub', 9, w / 2, y + 52, WHITE)
        P.text('8月14日(土) 午後6時から', 'kakub', 8, w / 2, h - 38, 0xffd23f, maxw=w - 12)
        P.text('上山町内会', 'mincho', 9, w / 2, h - 18, 0xc8c4d8)
        tape(P, w)
    return fn
L['festival:0'] = (192, 272, festival(0)); L['festival:1'] = (160, 232, festival(1))

def lost(n, dog, name):
    def fn(P):
        w, h = P.w, P.h
        P.rect(0, 0, w, h, 0xfbf8ee)
        P.text('迷い犬' if dog else '迷い猫', 'kaku', 28, w / 2, 24, RED)
        P.text('さがしています', 'kakub', 9, w / 2, 48, INK)
        P.photo(lp(n), 12, 58, w - 24, 92, sat=0.85, con=1.0)
        P.lines('名前：%s　%s。赤い首輪をしています。見かけた方はご連絡ください。' % (name, '柴犬 オス 3才' if dog else 'メス 2才'), 'biz', 7, 12, 156, w - 24, INK, lh=9.5, maxy=h - 50)
        for x in range(4, w - 16, 19):  # tear-off phone tabs
            P.rect(x, h - 44, 1, 44, 0xb8b4a8)
            P.text('TEL 23-4567', 'biz', 5.6, x + 9.5, h - 22, INK, rot=90)
        tape(P, w)
    return fn
for i, (n, dog, nm) in enumerate([('cat_black', 0, 'クロ'), ('cat_grey', 0, 'タマ'), ('cat_birman', 0, 'モモ'), ('cat_fluffy', 0, 'ミカン'), ('shiba', 1, 'ポチ'), ('shiba_puppy', 1, 'コタ')]):
    L['lost:%d' % i] = (160, 232, lost(n, dog, nm))

def rent(i):
    def fn(P):
        w, h = P.w, P.h
        P.rect(0, 0, w, h, 0xfbf8f0); P.rect(2, 2, w - 4, h - 4, 0x1f4a9a, line=2)
        P.text('貸室', 'mincho', 34, w / 2, 32, 0x1f4a9a)
        x0, y0, pw, ph = 18, 62, w - 36, 80
        P.rect(x0, y0, pw, ph, INK, line=1.4); P.rect(x0 + pw * 0.45, y0, 1.2, ph, INK); P.rect(x0, y0 + ph / 2, pw * 0.45, 1.2, INK)
        P.rect(x0 + pw * 0.45 + 2, y0 + 2, pw * 0.55 - 4, ph - 4, 0xd8d0a0)
        for k in range(7): P.rect(x0 + pw * 0.45 + 4, y0 + 8 + k * 10, pw * 0.55 - 8, 0.8, 0xb8a870)
        P.text('和6', 'kakub', 7, x0 + pw * 0.72, y0 + ph / 2, INK); P.text('DK', 'kakub', 7, x0 + pw * 0.22, y0 + ph * 0.25, INK); P.text('洋4.5', 'kakub', 6, x0 + pw * 0.22, y0 + ph * 0.75, INK)
        P.text('2DK 駅徒歩8分', 'kakub', 10, w / 2, 160, INK)
        P.text('家賃 %s円' % ('45,000' if i == 0 else '38,000'), 'kaku', 13, w / 2, 182, RED)
        P.text('太田不動産', 'mincho', 11, w / 2, h - 22, 0x1f4a9a)
    return fn
L['rent:0'] = (160, 232, rent(0)); L['rent:1'] = (160, 232, rent(1))

def print_(src, cap, f=(0.5, 0.5, 1.0)):
    def fn(P):
        w, h = P.w, P.h
        P.rect(0, 0, w, h, 0xf4f0e4)
        P.photo(src, 10, 10, w - 20, h - 44, f=f, sat=0.88, warm=0.03)
        P.text(cap, 'barlow', 10, w / 2, h - 18, 0x6a6a6a, track=2)
    return fn
for i, (src, cap) in enumerate([('local:sakura.jpg', 'APRIL 1987'), (lp('fuji_morning'), 'SHOWA 62'), ('local:skyline.jpg', 'JUNE'), ('local:cumulus.jpg', 'AUGUST'), ('local:rainy_lane.jpg', 'JUNE'), (lp('kakigori'), 'AUGUST')]):
    L['print:%d' % i] = (224, 176, print_(src, cap))


# ------------------------------------------------------------------ Kaburagi's bottle labels (tokoya)
# Each wraps right round its bottle (128 x 110 px: a column of the props' 512 px bottles atlas, ~700 px/m): the front
# (the middle 64 px) carries the maker, the name in Alagard and a real photo; the back the kana name (DotGothic16,
# vertical) and the contents in PixelSans.
T = {}
LABELS = [  # name, over, kana, contents, photo, focus, paper, ink, band
    ('TONIC', 'BAMBOO', 'ヘアトニック', '180ML', 'local:prints/bamboo_forest.jpg', (0.5, 0.45, 1.4), 0xf2e6cc, 0x1e3a6a, 0xb8862e),
    ('OIL', 'LEMON', 'ヘアオイル', '150ML', ph('lemons'), (0.5, 0.5, 1.5), 0xf4ecd6, 0x1a4a30, 0xc89a2a),
    ('TALC', 'JASMINE', 'てんかふん', '120G', ph('jasmine'), (0.5, 0.5, 1.6), 0x1e3a6a, 0xf4ecd6, 0xc9a24a),
    ('STERI', 'FOR COMBS', 'しょうどく', '500ML', ph('bubbles'), (0.5, 0.5, 1.3), 0xf4f0e2, 0x0a2a3a, 0x3494b0),
]
def label(i):
    name, over, kana, amount, ref, f, paper, ink, band = LABELS[i]
    @pixpanel
    def fn(Q):
        Q.rect(0, 0, 128, 110, paper)
        Q.rect(0, 2, 128, 3, ink); Q.rect(0, 105, 128, 3, ink); Q.rect(0, 7, 128, 1, band); Q.rect(0, 102, 128, 1, band)
        Q.text('KABURAGI', 64, 11, 'pxs', 1, band, anchor='mt')
        Q.text(over, 64, 22, 'pxs', 1, ink, anchor='mt')
        Q.text(name, 64, 33, 'ala', 1, ink, anchor='mt')
        Q.photo(ref, 36, 48, 56, 42, f=f, sat=0.95); Q.frame(35, 47, 58, 44, ink, 1)
        Q.text(amount, 64, 93, 'pxs', 1, ink, anchor='mt')
        vtext(Q, kana, 16, 11, 'dot', 1, ink, 14)
        for j, row in enumerate(['FOR', 'SHOP', 'USE', 'ONLY']): Q.text(row, 112, 22 + j * 14, 'pxs', 1, ink, anchor='mt')
    return fn
for i in range(len(LABELS)): T['label%d' % i] = (128, 110, label(i))


# ------------------------------------------------------------------ Pepsi's price board at the riverside (fishing.js)
# The print over the front of price_board.glb (0.446 x 0.306 m at 600 px/m): two whitewashed cedar planks (the real
# Wood049 scan under a lime wash) with the 12 mm gap between them, lettered by hand with a brush, the prices read from
# src/fishing/gear.js. Its nails are the model's own (at x 29 / 233, rows 43 / 140): the lettering keeps clear of them.
RV = {}
def shop_prices():
    import re
    src = open(os.path.join(ROOT, 'src', 'fishing', 'gear.js'), encoding='utf-8').read()
    return {k: int(v) for k, v in re.findall(r'(\w+): \{ price: (\d+)', src)}
BOARD = (268, 184, 88, 95)  # w, h, the top plank's last row, the bottom plank's first
def whitewash(Q, seed):
    """Lime wash over the real cedar scan: the grain greys through it, the wash thins to bare wood in the deepest
    grain lines, grime along the planks' edges, the gap between them in shadow."""
    import numpy as np
    w, h, t1, b0 = BOARD
    wash = np.array([0.91, 0.885, 0.82], np.float32); out = np.zeros((h, w, 3), np.float32)
    for y0, y1, ox in ((0, t1, 37 * seed), (b0, h, 211 + 53 * seed)):
        a = PK.stock('Wood049', w, y1 - y0, 0.55, ox, 90 + 41 * seed)
        L = PK._lum(a); Ln = L / max(1e-3, L.mean())
        c = wash * np.clip(1 + (Ln - 1) * 0.85, 0.7, 1.08)[..., None]
        bare = np.clip((0.8 - Ln) * 3.0, 0, 0.55)[..., None]  # the wash worn off in the grain
        c = c * (1 - bare) + a * 1.15 * bare
        e = np.ones(y1 - y0, np.float32); e[:2] = (0.78, 0.88); e[-2:] = (0.9, 0.8)  # grime on the arrises
        out[y0:y1] = c * e[:, None, None]
    out[t1:b0] = np.array([0.13, 0.11, 0.09], np.float32)
    out[t1 + 2:b0 - 2] = np.array([0.2, 0.17, 0.13], np.float32)  # (the cleat behind, just catching light)
    Q.im.paste(Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).convert(Q.im.mode), (0, 0))
def board(reel):
    BRUSH = [0, 1, 0, 0, -1, 0, 1, -1, 0, 0, 1, 0]  # a hand-lettered line: the letters don't all sit level
    INKB, RUST, FRESH, DOTS = 0x2a1d16, 0xa3221b, 0x1c2c4e, 0x8a7b6c
    @pxaged(paper='Wood049', grain_k=0.35, fade=0.12, streak=0.35, specks=0.3, seed=41 + reel)
    def fn(Q):
        w, h, t1, b0 = BOARD
        whitewash(Q, 1)
        P = shop_prices(); mx = 38  # (clear of the nails)
        def row(label, v, y, ink, k0, xl=mx, xr=w - mx):
            r = Q.text(label, xl, y, 'pxs', 2, ink, bounce=BRUSH[k0:] + BRUSH[:k0])
            s = str(v); w1 = text_size(s, 'pxs', 2)[0]; w2 = text_size('円', 'dot', 1)[0]
            x0 = xr - (w1 + 2 + w2)
            Q.text(s, x0, y + 7, 'pxs', 2, ink, anchor='lm', bounce=BRUSH[k0 + 3:] + BRUSH[:k0 + 3])
            Q.text('円', x0 + w1 + 2, y + 7, 'dot', 1, ink, anchor='lm')
            for dx in range(r[2] + 6, x0 - 6, 6): Q.rect(dx, y + 12 + (dx // 6) % 2, 2, 2, DOTS)
        y = 6 if reel else 16
        hd = Q.text('BAIT & TACKLE', w // 2, y, 'ala2', 1, RUST, anchor='mt', bounce=BRUSH)
        Q.line([(hd[0] + 6, hd[3] + 4), (w // 2, hd[3] + 5), (hd[2] - 4, hd[3] + 3)], RUST, 2)  # one stroke under it
        ky = hd[3] + 10
        Q.text('つり具・えさ', mx, ky, 'dot', 1, INKB)
        Q.text('CASH ONLY', w - mx, ky + 4, 'pxs', 1, RUST, anchor='rt')
        if reel:  # added later, in a fresher ink: the new rod
            Q.text('NEW', 13, ky + 25, 'pxs', 1, RUST)  # (in the margin: this row is clear of the nails)
            row('Spinning rod', P['fish_rod_reel'], ky + 21, FRESH, 5, xr=w - 20)
        rows = [('Worms (10)', 'bait_tin'), ('Bread crumbs', 'crumb_bag'), ('Bucket', 'fish_bucket'), ('Bamboo rod', 'fish_rod')]
        for i, (lab, id_) in enumerate(rows): row(lab, P[id_], b0 + 6 + i * 21, INKB, i * 3)
    return fn
RV['board'] = (BOARD[0], BOARD[1], board(0)); RV['boardReel'] = (BOARD[0], BOARD[1], board(1))


SHEETS = {'goods': (G, 'goods:'), 'shop': (S, 'mk:'), 'street': (L, 'lane:'), 'tokoya': (T, 'tk:'), 'river': (RV, 'rv:')}
TOKOYA_TEX = os.path.join(ROOT, 'art', 'lowpix', 'world', 'made', 'tokoya_tex')


REGIONS = os.path.join(ROOT, 'src', 'gfx', 'print')  # region maps, imported by src/gfx/printAtlas.js
GUTTER = 2  # px between panels, filled with each panel's own edge so mip levels don't bleed


def pack(ims, width=1024, gutter=GUTTER, alpha=False):
    """Shelf-pack panels into one sheet -> (sheet, { key: [x, y, w, h] , _size: [W, H] })."""
    order = sorted(ims, key=lambda i: (-ims[i].height, -ims[i].width))
    x = y = rh = 0; idx = {}
    for i in order:
        w, h = ims[i].size
        if x + w + gutter > width: x = 0; y += rh + gutter; rh = 0
        idx[i] = [x + gutter, y + gutter, w, h]; x += w + gutter; rh = max(rh, h)
    H = y + rh + 2 * gutter
    H = (H + 3) // 4 * 4
    out = Image.new('RGBA' if alpha else 'RGB', (width, H), (0, 0, 0, 0) if alpha else (0, 0, 0))
    for i, (x, y, w, h) in idx.items():
        im = ims[i].convert(out.mode)
        if gutter:  # bleed the panel's edge pixels into the gutter
            big = im.resize((w + 2 * gutter, h + 2 * gutter), Image.NEAREST)
            big.paste(im, (gutter, gutter))
            for g in range(gutter):
                big.paste(im.crop((0, 0, w, 1)), (gutter, g)); big.paste(im.crop((0, h - 1, w, h)), (gutter, h + gutter + g))
                big.paste(im.crop((0, 0, 1, h)), (g, gutter)); big.paste(im.crop((w - 1, 0, w, h)), (w + gutter + g, gutter))
            out.paste(big, (x - gutter, y - gutter))
        out.paste(im, (x, y))
    idx['_size'] = [width, H]
    return out, idx


def save_sheet(name, out, idx, quality=92, near=False):
    os.makedirs(OUT, exist_ok=True); os.makedirs(REGIONS, exist_ok=True)
    if near:  # sheets with 1 px pixel type: near-lossless (tools/pixprint.py save_webp)
        from pixprint import save_webp
        save_webp(out, os.path.join(OUT, name + '.webp'))
    else: out.save(os.path.join(OUT, name + '.webp'), quality=quality, method=6, alpha_quality=90)
    json.dump(idx, open(os.path.join(REGIONS, name + '.json'), 'w'), separators=(',', ':'))
    print(name, out.size, os.path.getsize(os.path.join(OUT, name + '.webp')) // 1024, 'KB')


def bake_sheet(name, width=1024):
    reg, prefix = SHEETS[name]
    ims = {}
    for k, (w, h, fn) in reg.items():
        if getattr(fn, 'pix', False):
            Q = PxSheet(w, h, 0xffffff); fn(Q); im = Q.image()
            if callable(getattr(fn, 'post', None)): im = fn.post(im)  # (@pxaged: per-pixel paper / enamel ageing, text stays on its grid)
        else:
            P = Panel(w, h, 0xffffff); r = fn(P); im = P.image()
            if callable(getattr(P, 'post', None)): im = P.post(im)
        ims[k if k.startswith('rm:') else prefix + k] = im
    if name == 'shop':  # Ramen Yamada's print is its own sheet (only ever read into its canvases, never uploaded whole)
        rm = {k: v for k, v in ims.items() if k.startswith('rm:')}
        o2, i2 = pack(rm, width); save_sheet('ramen', o2, i2)
        ims = {k: v for k, v in ims.items() if not k.startswith('rm:')}
    alpha = any(im.mode == 'RGBA' for im in ims.values())
    if name == 'tokoya':  # baked into the props (tokoya_tex.py), not loaded by the game: lossless, kept with the art
        out, idx = pack(ims, 256, alpha=alpha)
        out.save(os.path.join(TOKOYA_TEX, 'labels.png')); json.dump(idx, open(os.path.join(TOKOYA_TEX, 'labels.json'), 'w'), separators=(',', ':'))
        print(name, out.size, 'art/lowpix/world/made/tokoya_tex/labels.png')
        return out
    out, idx = pack(ims, width, alpha=alpha)
    save_sheet(name, out, idx, near=name in ('shop', 'river'))
    return out


def main():
    args = [a for a in sys.argv[1:] if a in SHEETS]
    names = args or list(SHEETS)
    for n in names:
        out = bake_sheet(n)
        if '--sheet' in sys.argv: out.resize((out.width * 2, out.height * 2), Image.NEAREST).save(sys.argv[sys.argv.index('--sheet') + 1].replace('.png', '_' + n + '.png'))


if __name__ == '__main__':
    main()
