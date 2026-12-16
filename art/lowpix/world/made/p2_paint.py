"""Hand-painted tiles for the map pass 2 models (p2_props.py), written into mk_tex/ beside the others:
  nagashi  the sink unit's top: hairline-brushed stainless, the brushing's sheen bands, dried water spots (limescale rings
           with a duller middle, clustered where the tap splashes), a few dried drip runs and fine scratches
Painted strokes and soft marks, no per-pixel noise. Run: python3 art/lowpix/world/made/p2_paint.py"""
import os, random, math
from PIL import Image, ImageDraw, ImageFilter, ImageChops
H = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(H, 'mk_tex')
random.seed(2027)
S = 512


def mix(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def nagashi():
    base, dark, light = (184, 188, 192), (156, 160, 166), (214, 217, 220)
    im = Image.new('RGB', (S, S), base); d = ImageDraw.Draw(im)
    # the sheen: broad soft bands along the brushing (the grain catches the light in stripes)
    for y in range(S):
        t = 0.5 + 0.22 * math.sin(y / S * math.pi * 4 + 0.7) + 0.1 * math.sin(y / S * math.pi * 10 + 2.1)
        d.line([(0, y), (S, y)], fill=mix(dark, light, 0.25 + 0.5 * t))
    im = im.filter(ImageFilter.GaussianBlur(3)); d = ImageDraw.Draw(im)
    # the hairline brushing: long thin strokes along u, lighter and darker, wrapping round the tile
    for _ in range(1500):
        y = random.uniform(0, S); x = random.uniform(0, S); L = random.uniform(40, 420)
        c = mix(dark, light, 0.3 + 0.45 * random.random() ** 0.8)  # (fine: the strokes only just part from the sheen)
        for k in (0, -S):
            d.line([(x + k, y), (x + k + L, y + random.uniform(-0.6, 0.6))], fill=c, width=1)
    im = im.filter(ImageFilter.BoxBlur(0.5))
    # dried water spots: a lime ring, a duller middle; clustered round the splash and scattered further out
    spot = Image.new('RGBA', (S, S), (0, 0, 0, 0)); sd = ImageDraw.Draw(spot)
    centres = [(random.uniform(0, S), random.uniform(0, S)) for _ in range(5)]
    for i in range(110):
        if i < 100:
            cx, cy = random.choice(centres); a = random.uniform(0, 6.28); r0 = random.uniform(0, 70) ** 1.1
            x, y = (cx + math.cos(a) * r0) % S, (cy + math.sin(a) * r0 * 0.8) % S
        else:
            x, y = random.uniform(0, S), random.uniform(0, S)
        r = random.choice([2, 2, 3, 3, 4, 4, 5, 6, 8, 11])
        ry = r * random.uniform(0.75, 1.0)
        ph = [random.uniform(0, 6.28) for _ in range(3)]
        def blob(k):  # a drop's edge is never a true circle: it dried where it was pinned
            return [(x + math.cos(t) * r * k * (1 + 0.16 * math.sin(2 * t + ph[0]) + 0.1 * math.sin(3 * t + ph[1])),
                     y + math.sin(t) * ry * k * (1 + 0.12 * math.sin(2 * t + ph[2]))) for t in [j * 6.2832 / 18 for j in range(18)]]
        sd.polygon(blob(1.0), fill=(150, 154, 158, 28))
        sd.line(blob(1.0) + [blob(1.0)[0]], fill=(226, 228, 224, 70), width=1)
        if r > 7 and random.random() < 0.5:  # a second, fainter ring where the drop shrank as it dried
            sd.line(blob(0.6) + [blob(0.6)[0]], fill=(220, 222, 218, 45), width=1)
    # dried drip runs (a wiped stroke that left a tide line) and limescale bloom
    for _ in range(9):
        x, y = random.uniform(0, S), random.uniform(0, S); a = random.uniform(-0.4, 0.4); L = random.uniform(30, 90)
        pts = [(x + math.cos(a) * t + math.sin(t / 9) * 3, y + math.sin(a) * t) for t in range(0, int(L), 3)]
        sd.line(pts, fill=(226, 228, 224, 70), width=random.choice([1, 2]))
    for _ in range(6):
        x, y, r = random.uniform(0, S), random.uniform(0, S), random.uniform(10, 24)
        sd.ellipse([x - r, y - r * 0.6, x + r, y + r * 0.6], fill=(236, 236, 230, 34))
    # fine scratches across the brushing (pans, the scourer)
    for _ in range(70):
        x, y = random.uniform(0, S), random.uniform(0, S); a = random.uniform(0, math.pi); L = random.uniform(8, 50)
        sd.line([(x, y), (x + math.cos(a) * L, y + math.sin(a) * L)], fill=(212, 215, 218, 70) if random.random() < 0.8 else (140, 144, 150, 50), width=1)
    im = Image.alpha_composite(im.convert('RGBA'), spot).convert('RGB')
    im.save(os.path.join(OUT, 'nagashi.png'))


nagashi()
print('ok nagashi')
