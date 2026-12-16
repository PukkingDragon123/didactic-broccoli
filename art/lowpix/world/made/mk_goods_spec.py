"""Mikawa-ya's stock: the packaging templates (modelled in Blender by mk_goods.py) and the product catalogue (labels baked
by tools/bake-mkgoods.py from Open Images photos in pixel type). Shared by both scripts; the baker writes the runtime
table src/data/mkgoods.json (template, size, name, label rect key per product).

Templates are modelled once at a nominal size (metres, bottom centre at the origin, front = game +z) and stretched per
product by the instance matrix. Every template's UVs cover one product label rect (u right, v down from the rect's top);
REGIONS gives each template's layout as fractions of that rect (x, y, w, h), so the label painter knows where the front,
the back, the cap or the lid land. Rects are sized per product (FRONT_PX: pixels per metre on the printed front), so the
front and back of every pack get square pixels whatever its proportions; the round templates'
fixed rects are proportioned so their wraps and lids get square pixels too."""

DENS = 1100  # px per metre on a label's printed front (fine pixel type up close)

# template: nominal size (w, h, d) m, regions (fractions of the label rect), which region is the printed front (sizes the rect)
TEMPLATES = {
    # a pillow snack bag: puffed film, crimped and serrated seals top and bottom
    'bag': dict(size=(0.15, 0.21, 0.056), rough=0.42, regions={'front': (0, 0, 0.5, 1), 'back': (0.5, 0, 0.5, 1)}, front='front'),
    # a cup noodle: tapered paper cup, rolled lip, foil lid with its pull tab
    'cup': dict(size=(0.098, 0.106, 0.098), rough=0.55, regions={'wall': (0, 0, 0.75, 1), 'lid': (0.75, 0, 0.25, 0.866), 'tab': (0.75, 0.866, 0.25, 0.134)}, front=None, px=(388, 112)),
    # a 500 ml PET bottle: ribbed cap, neck ring, shoulder, two grip ribs, the label band, petaloid foot
    'pet': dict(size=(0.066, 0.205, 0.066), rough=0.28, regions={'wrap': (0, 0, 1, 1)}, front=None, px=(248, 184)),
    # a drink can: domed base, necked top, rolled rim, the lid with its tab
    'can': dict(size=(0.066, 0.122, 0.066), rough=0.32, regions={'wrap': (0, 0, 0.84, 1), 'lid': (0.84, 0, 0.16, 0.324)}, front=None, px=(260, 128)),
    # a food tin: double seams, two beads, a ring-pull lid
    'tin': dict(size=(0.086, 0.048, 0.086), rough=0.35, regions={'wrap': (0, 0, 0.85, 1), 'lid': (0.85, 0, 0.15, 1)}, front=None, px=(372, 56)),
    # a gable-top carton: four printed sides, the gable roof, the folded ends and the sealed fin
    'gable': dict(size=(0.07, 0.235, 0.07), rough=0.6, fy=0.19 / 0.235, regions={'front': (0, 0.18, 0.22, 0.82), 'right': (0.22, 0.18, 0.22, 0.82), 'back': (0.44, 0.18, 0.22, 0.82), 'left': (0.66, 0.18, 0.22, 0.82),
               'roof_f': (0, 0, 0.22, 0.18), 'end_r': (0.22, 0, 0.22, 0.18), 'roof_b': (0.44, 0, 0.22, 0.18), 'end_l': (0.66, 0, 0.22, 0.18), 'fin': (0.88, 0, 0.12, 0.18), 'base': (0.88, 0.18, 0.12, 0.2)}, front='front'),
    # a tuck-end carton: thumb notch in the front, the tuck flap showing behind it
    'box': dict(size=(0.1, 0.15, 0.04), rough=0.66, regions={'front': (0, 0, 0.4, 0.8), 'back': (0.4, 0, 0.4, 0.8), 'right': (0.8, 0, 0.1, 0.8), 'left': (0.9, 0, 0.1, 0.8),
               'top': (0, 0.8, 0.4, 0.2), 'bottom': (0.4, 0.8, 0.4, 0.2), 'flap': (0.8, 0.8, 0.2, 0.2)}, front='front'),
    # a pack of ten eggs in a clear tray: the eggs, the flange, the paper band over the lid
    'eggs': dict(size=(0.25, 0.07, 0.11), rough=0.45, regions={'egg': (0, 0, 0.34, 1), 'flange': (0.34, 0, 0.32, 1), 'band': (0.66, 0, 0.34, 1)}, front=None, px=(200, 128)),
    # a rice sack: gusseted kraft-and-film bag, the sealed top with its die-cut handle
    'rice': dict(size=(0.28, 0.42, 0.1), rough=0.62, regions={'front': (0, 0, 0.4, 1), 'back': (0.4, 0, 0.4, 1), 'side': (0.8, 0, 0.2, 1)}, front='front'),
    # a laundry-liquid jug: moulded handle, shoulder, the measuring cap
    'deterg': dict(size=(0.16, 0.27, 0.085), rough=0.4, fy=0.205 / 0.27, regions={'front': (0, 0, 0.36, 1), 'back': (0.36, 0, 0.36, 1), 'side': (0.72, 0, 0.18, 1), 'cap': (0.9, 0, 0.1, 0.4), 'plastic': (0.9, 0.4, 0.1, 0.6)}, front='front'),
    # a blister card on a peg: the card with its euro slot, the clear bubble over the printed goods
    'blister': dict(size=(0.09, 0.16, 0.024), rough=0.35, regions={'front': (0, 0, 0.8, 1), 'back': (0.8, 0, 0.2, 1)}, front='front'),
    # a magazine / comic: covers, spine, page block
    'mag': dict(size=(0.182, 0.257, 0.008), rough=0.5, regions={'front': (0, 0, 0.45, 1), 'back': (0.45, 0, 0.45, 1), 'spine': (0.9, 0, 0.05, 1), 'pages': (0.95, 0, 0.05, 1)}, front='front'),
    # a newspaper folded in half, lying flat: the masthead page up, the soft fold
    'news': dict(size=(0.27, 0.012, 0.4), rough=0.7, regions={'top': (0, 0, 0.5, 1), 'under': (0.5, 0, 0.5, 1)}, front=None, px=(512, 384)),
}

# products: id, template, size (w, h, d) m, maker, English name, kana, ground colour, accent, photo key (tools/bake-print PH), price
P = []
def p(id, t, size, maker, name, kana, ground, accent, photo, price, **kw):
    P.append(dict(id=id, t=t, size=size, maker=maker, name=name, kana=kana, ground=ground, accent=accent, photo=photo, price=price, **kw))

# --- snack bags
p('bag_potato', 'bag', (0.15, 0.21, 0.056), 'HOSHIYA', 'Potato Chips', 'うすしお', 0xf6d23a, 0xc8241e, 'chips', 120, sub='LIGHTLY SALTED')
p('bag_ebi', 'bag', (0.14, 0.2, 0.05), 'KAMOME', 'Shrimp Crackers', 'えびせん', 0xf08a5a, 0xffffff, 'shrimp', 100, sub='REAL SHRIMP')
p('bag_corn', 'bag', (0.13, 0.19, 0.05), 'KUMADO', 'Corn Puffs', 'コーンスナック', 0x2f6fd6, 0xf6d23a, 'cornchips', 80, sub='CRUNCHY')
p('bag_caramel', 'bag', (0.14, 0.2, 0.054), 'TSURUYA', 'Caramel Corn', 'キャラメル', 0xc8241e, 0xf6d23a, 'caramelcorn', 100, sub='SWEET & SALTY')
p('bag_senbei', 'bag', (0.16, 0.22, 0.05), 'OKAME', 'Rice Crackers', 'しょうゆせんべい', 0x6a3a1e, 0xf2d488, 'crackers', 150, sub='SOY GLAZED')
p('bag_nori', 'bag', (0.15, 0.21, 0.056), 'HOSHIYA', 'Nori Salt Chips', 'のりしお', 0x2a8a4a, 0xffffff, 'chips', 120, sub='SEAWEED SALT')
p('bag_karinto', 'bag', (0.13, 0.2, 0.04), 'AOBA', 'Karinto', 'かりんとう', 0x3a2414, 0xe8b860, 'choco_old', 130, sub='BROWN SUGAR')
p('bag_konpeito', 'bag', (0.1, 0.15, 0.035), 'HOTARU', 'Konpeito', 'こんぺいとう', 0xf4b8d0, 0x8a3a8a, 'konpeito', 60, sub='STAR SUGAR')
p('bag_drops', 'bag', (0.11, 0.16, 0.035), 'SUZURAN', 'Fruit Drops', 'フルーツあめ', 0x8ad8f0, 0xc8241e, 'gumdrop', 80, sub='5 FLAVOURS')
p('bag_popcorn', 'bag', (0.15, 0.22, 0.06), 'KAWASEMI', 'Popcorn', 'ポップコーン', 0xf4ead2, 0xe0443a, 'popcorn', 100, sub='BUTTER')
p('bag_surume', 'bag', (0.1, 0.16, 0.025), 'NAGISA', 'Dried Squid', 'するめ', 0xe8dcc0, 0x1e2a6a, 'octopus', 150, sub='GRILLED')
p('bag_strawb', 'bag', (0.11, 0.16, 0.035), 'SUZURAN', 'Strawberry Jelly', 'いちごゼリー', 0xf06a8a, 0xffffff, 'strawberry', 80, sub='FRUIT JELLY')
# --- cup noodles
p('cup_shoyu', 'cup', None, 'HINODE', 'Shoyu Ramen', 'しょうゆ', 0xf4f0e4, 0xc8241e, 'ramen_shoyu', 150)
p('cup_miso', 'cup', None, 'HINODE', 'Miso Ramen', 'みそ', 0xe8a030, 0x6a2a10, 'ramen_miso', 150)
p('cup_tonkotsu', 'cup', None, 'HINODE', 'Tonkotsu', 'とんこつ', 0xf4f0e4, 0x2a2a2a, 'ramen_tonkotsu', 160)
p('cup_tantan', 'cup', None, 'KOGANE', 'Tantan Men', 'たんたんめん', 0xc8241e, 0xf6d23a, 'tantan', 180)
p('cup_curry', 'cup', None, 'KOGANE', 'Curry Udon', 'カレーうどん', 0xf6d23a, 0x8a3a10, 'curry', 160)
# --- PET bottles
p('pet_greentea', 'pet', None, 'TOMOE', 'Green Tea', 'お茶', 0x2a7a3a, 0xf4f0e4, 'teafield', 130, liquid=0x9aa83a)
p('pet_oolong', 'pet', None, 'TOMOE', 'Oolong Tea', 'ウーロン茶', 0x8a2a1a, 0xf2d488, 'oolong', 130, liquid=0x8a4a1a)
p('pet_water', 'pet', None, 'FUJIMI', 'Spring Water', 'おいしい水', 0x2a6ad8, 0xffffff, 'fuji', 110, liquid=0xd8e8f0)
p('pet_cola', 'pet', None, 'KAWASEMI', 'Cola', 'コーラ', 0xc8241e, 0xffffff, 'cola', 150, liquid=0x3a1a0e)
p('pet_sports', 'pet', None, 'NAGISA', 'Sports Water', 'スポーツドリンク', 0x58a8e8, 0xffffff, 'sea', 150, liquid=0xe0ecf0)
p('pet_lemon', 'pet', None, 'SUZURAN', 'Lemon Soda', 'レモン', 0xf6d23a, 0x2a8a3a, 'lemons', 140, liquid=0xf0eca0)
p('pet_mugi', 'pet', None, 'TOMOE', 'Barley Tea', '麦茶', 0xa86a2a, 0xf4f0e4, 'barley', 120, liquid=0x9a5a22)
# --- cans (coffee and soup are the short 190 g cans)
p('can_coffee', 'can', (0.053, 0.105, 0.053), 'KOGANE', 'Black Coffee', 'コーヒー', 0x2a1a12, 0xc9a24a, 'beans', 120)
p('can_aulait', 'can', (0.053, 0.105, 0.053), 'KOGANE', 'Cafe au Lait', 'カフェオレ', 0xe8d8b8, 0x6a3a1e, 'milk', 120)
p('can_cider', 'can', None, 'SUZURAN', 'Cider', 'サイダー', 0x2a6ad8, 0xffffff, 'soda', 130)
p('can_melon', 'can', None, 'KAWASEMI', 'Melon Soda', 'メロンソーダ', 0x3ac850, 0xffffff, 'melon', 130)
p('can_beer', 'can', None, 'SHIRANAMI', 'Lager Beer', 'ビール', 0xc9a24a, 0x1e2a6a, 'beer2', 250)
p('can_potage', 'can', (0.053, 0.105, 0.053), 'HINODE', 'Corn Potage', 'コーンスープ', 0xf6d23a, 0xc8241e, 'corn', 130)
p('can_mikan', 'can', None, 'AOBA', 'Mikan Juice', 'みかん', 0xf8a030, 0x2a8a3a, 'mikan', 120)
p('can_grape', 'can', None, 'AOBA', 'Grape Soda', 'グレープ', 0x6a2a9a, 0xf4d030, 'grape', 120)
# --- food tins
p('tin_saba', 'tin', None, 'NAGISA', 'Mackerel', 'さば水煮', 0xf4f0e4, 0x1e4a8a, 'sardines', 220)
p('tin_tuna', 'tin', None, 'NAGISA', 'Tuna Flakes', 'ツナ', 0x1e4a8a, 0xf6d23a, 'tuna', 180)
p('tin_mikan', 'tin', None, 'AOBA', 'Mikan in Syrup', 'みかん缶', 0xf8a030, 0xffffff, 'mikan', 200)
p('tin_corn', 'tin', None, 'HOSHIYA', 'Sweet Corn', 'コーン', 0x2a8a3a, 0xf6d23a, 'corn', 160)
# --- gable-top cartons
p('gab_milk', 'gable', None, 'KAWASEMI', 'Fresh Milk', '牛乳', 0xf4f4f0, 0x2a6ad8, 'cows', 180, ml='1000ml')
p('gab_coffee', 'gable', (0.07, 0.15, 0.07), 'KAWASEMI', 'Coffee Milk', 'コーヒー牛乳', 0x8a5a2a, 0xf4f0e4, 'beans', 120, ml='500ml')
p('gab_strawb', 'gable', (0.07, 0.15, 0.07), 'KAWASEMI', 'Strawberry Milk', 'いちご牛乳', 0xf4a0b8, 0xc8241e, 'strawberry', 120, ml='500ml')
p('gab_orange', 'gable', None, 'AOBA', 'Orange Juice', 'オレンジ', 0xf8a030, 0x2a8a3a, 'mikan', 200, ml='1000ml')
# --- tuck boxes
p('box_caramel', 'box', (0.045, 0.09, 0.02), 'TSURUYA', 'Milk Caramel', 'キャラメル', 0xf6d23a, 0x2a6ad8, 'caramelcorn', 50)
p('box_biscuit', 'box', (0.17, 0.1, 0.04), 'KUMADO', 'Butter Biscuits', 'ビスケット', 0x2a6ad8, 0xf6d23a, 'biscuit', 150)
p('box_choco', 'box', (0.13, 0.075, 0.025), 'HOSHIYA', 'Milk Chocolate', 'チョコレート', 0x5a2e16, 0xe0443a, 'chocolate', 100)
p('box_curry', 'box', (0.17, 0.1, 0.03), 'HINODE', 'Curry Roux', 'カレー', 0xf6d23a, 0xc8241e, 'curry', 200, sub='MEDIUM HOT')
p('box_tea', 'box', (0.09, 0.13, 0.065), 'TOMOE', 'Green Tea Bags', '緑茶', 0x2a7a3a, 0xf4f0e4, 'teafield', 250, sub='20 BAGS')
p('box_cereal', 'box', (0.19, 0.27, 0.06), 'SAKURADO', 'Corn Flakes', 'コーンフレーク', 0xf6d23a, 0xc8241e, 'cereal', 380)
p('box_soap', 'box', (0.095, 0.065, 0.04), 'SUZURAN', 'Bath Soap', 'せっけん', 0x8ad8f0, 0x2a6ad8, 'bubbles', 90)
p('box_matches', 'box', (0.056, 0.036, 0.015), 'TOMOE', 'Safety Matches', 'マッチ', 0xc8241e, 0xf6d23a, 'matchbox', 10)
p('box_paste', 'box', (0.18, 0.042, 0.038), 'SAKURADO', 'Tooth Paste', 'はみがき', 0xf4f0e4, 0xc8241e, 'jasmine', 150)
p('box_ramune', 'box', (0.05, 0.085, 0.02), 'KAMOME', 'Ramune Candy', 'ラムネ', 0x8ad8f0, 0x2a6ad8, 'lollipop', 30)
p('box_cocoa', 'box', (0.1, 0.14, 0.06), 'KUMADO', 'Cocoa', 'ココア', 0x6a2a14, 0xf4e0b0, 'cocoa', 300)
p('box_powder', 'box', (0.22, 0.2, 0.12), 'SAKURADO', 'Laundry Powder', '洗たく洗剤', 0xf4f0e4, 0x2a6ad8, 'bubbles', 450, sub='1.2 KG')
p('box_gum', 'box', (0.075, 0.022, 0.02), 'KAMOME', 'Mint Gum', 'ガム', 0x58c0b0, 0xffffff, 'jelly', 30)
p('box_cracker', 'box', (0.15, 0.1, 0.045), 'OKAME', 'Sesame Crackers', 'ごませんべい', 0xe8c88a, 0x6a3a1e, 'crackers', 180)
# --- eggs, rice, detergent
p('egg_ten', 'eggs', None, 'MARUKO', 'Fresh Eggs', 'たまご', 0xf4f0e4, 0xc8241e, None, 220)
p('rice_5kg', 'rice', None, 'MIZUHO', 'Koshihikari Rice', 'こしひかり', 0xf4f0e4, 0x2a7a3a, 'rice', 2400, sub='5 KG')
p('rice_2kg', 'rice', (0.21, 0.3, 0.075), 'MIZUHO', 'New Crop Rice', 'しんまい', 0xf4e8c8, 0xc8241e, 'rice', 1000, sub='2 KG')
p('det_laundry', 'deterg', None, 'SAKURADO', 'Laundry Liquid', '洗たく', 0x2a6ad8, 0xffffff, 'bubbles', 380)
p('det_dish', 'deterg', (0.11, 0.2, 0.06), 'SUZURAN', 'Dish Soap', '台所用', 0xf6d23a, 0x2a8a3a, 'lemons', 180)
# --- blister cards for the pegs
p('bl_batt', 'blister', None, 'KUMADO', 'Batteries', 'かんでんち', 0xc8241e, 0xf6d23a, None, 200, sub='SIZE 3 x 4')
p('bl_brush', 'blister', None, 'SAKURADO', 'Tooth Brush', 'はぶらし', 0xf4f0e4, 0x2a6ad8, 'jasmine', 120)
p('bl_car', 'blister', None, 'KUMADO', 'Pull-Back Car', 'ミニカー', 0x2a6ad8, 0xf6d23a, 'tank', 300)
p('bl_dino', 'blister', None, 'HOTARU', 'Dino Stickers', 'シール', 0x3ac850, 0xffffff, 'dino', 100)
p('bl_hair', 'blister', None, 'SUZURAN', 'Hair Ties', 'ヘアゴム', 0xf4a0b8, 0xc8241e, 'sakura', 150)
p('bl_balloon', 'blister', None, 'KAMOME', 'Balloons', 'ふうせん', 0xf6d23a, 0xc8241e, 'bubbles', 100)
p('bl_film', 'blister', None, 'FUJIMI', 'Camera Film', 'フィルム', 0x2a8a3a, 0xf6d23a, 'fuji', 500)
# --- magazines and comics
p('mag_pro', 'mag', None, 'WEEKLY', 'Pro Wrestling', 'プロレス', 0xc8241e, 0xf6d23a, 'wrestling', 300)
p('mag_travel', 'mag', None, 'MONTHLY', 'Travel Japan', '旅', 0x2a6ad8, 0xffffff, 'fuji', 450)
p('mag_sky', 'mag', None, 'MONTHLY', 'Sky & Wings', '航空', 0x1e2a3a, 0xf6d23a, 'plane', 500)
p('mag_robo', 'mag', (0.113, 0.176, 0.016), 'KOMIKKU', 'Robo Kid Vol.3', 'ロボ', 0xf6d23a, 0xc8241e, 'robot', 400)
p('mag_space', 'mag', (0.113, 0.176, 0.016), 'KOMIKKU', 'Star Road Vol.7', 'うちゅう', 0x2a1a3a, 0x8ad8f0, 'milkyway', 400)
p('mag_cats', 'mag', None, 'MONTHLY', 'Cat Life', 'ねこ', 0xf4a0b8, 0x231c1a, 'cat', 450)
p('mag_cook', 'mag', None, 'WEEKLY', 'Home Kitchen', 'おかず', 0xf6d23a, 0x2a8a3a, 'gyoza', 350)
p('mag_sea', 'mag', (0.113, 0.176, 0.016), 'KOMIKKU', 'Ship Ahoy Vol.2', 'うみ', 0x2a6ad8, 0xf6d23a, 'ship', 400)
# --- newspapers
p('news_daily', 'news', None, 'TOKYO DAILY', 'Morning Edition', '朝刊', 0xf2eee2, 0x231c1a, 'fuji', 100)
p('news_sports', 'news', None, 'SPORTS NIPPO', 'Sports', 'スポーツ', 0xf2eee2, 0xc8241e, 'wrestling', 130)

PRODUCTS = {q['id']: q for q in P}
for q in P:
    if q['size'] is None: q['size'] = TEMPLATES[q['t']]['size']


def rect_px(q):
    """The label rect (w, h) px of a product: square pixels on its printed front at DENS px/m."""
    T = TEMPLATES[q['t']]
    if T.get('px'):  # round things: a fixed rect, scaled with the pack
        s = q['size'][1] / T['size'][1] if q['t'] != 'news' else 1
        return max(16, round(T['px'][0] * s / 4) * 4), max(16, round(T['px'][1] * s / 4) * 4)
    fx, fy, fw, fh = T['regions'][T['front']]
    w, h, d = q['size']
    W, H = w * DENS / fw, h * T.get('fy', 1) * DENS / fh  # (fy: the printed front's share of the pack's height)
    k = min(1.0, 400 / W, 400 / H)  # (never bigger than 400 px a side)
    return max(16, round(W * k / 4) * 4), max(16, round(H * k / 4) * 4)
