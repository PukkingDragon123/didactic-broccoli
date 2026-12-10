"""Hand-painted source textures for the riverside shrine's own props (river_props.py): weathered granite, the
red-and-white bell rope, the tying rack's old hemp rope, cedar-bark roof shingles, old grey cedar, the offering box's dark lacquered wood and the
paper fortune slips. Painted brushwork with soft wear, no per-pixel noise; lowpix turns them into the game's pixel art.
Run: python3 art/lowpix/world/made/river_paint.py"""
import os, random, math
from PIL import Image, ImageDraw, ImageFilter
H = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(H, 'river_tex')
os.makedirs(OUT, exist_ok=True)
random.seed(1957)
S = 512


def mix(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def wear(im, amt=20, edge=True, dirt=(52, 44, 36)):
    """Soft dark blotches, a few scratches, darker edges."""
    W, Hh = im.size
    lay = Image.new('L', (W, Hh), 0); d = ImageDraw.Draw(lay)
    for _ in range(max(8, W * Hh // 8000)):
        x, y, r = random.randrange(W), random.randrange(Hh), random.randint(8, 30)
        d.ellipse([x - r, y - r * 0.6, x + r, y + r * 0.6], fill=random.randint(amt // 2, amt))
    for _ in range(max(5, W * Hh // 18000)):
        x, y = random.randrange(W), random.randrange(Hh)
        d.line([x, y, x + random.randint(-40, 40), y + random.randint(-5, 5)], fill=amt * 2, width=1)
    if edge:
        for k in range(10): d.rectangle([k, k, W - 1 - k, Hh - 1 - k], outline=int(amt * (1 - k / 10)))
    lay = lay.filter(ImageFilter.GaussianBlur(2.5))
    return Image.composite(Image.new('RGB', (W, Hh), dirt), im.convert('RGB'), lay.point(lambda v: min(95, v)))


def blob(d, x, y, rx, ry, c): d.ellipse([x - rx, y - ry, x + rx, y + ry], fill=c)


def dabs(d, n, cols, rmin, rmax, squash=0.7):
    for _ in range(n):
        x, y, r = random.uniform(0, S), random.uniform(0, S), random.uniform(rmin, rmax)
        a = random.uniform(0, math.pi)
        pts = [(x + math.cos(a + t) * r * (1 if k % 2 else squash), y + math.sin(a + t) * r * (squash if k % 2 else 1))
               for k, t in enumerate([i * math.pi / 3 + random.uniform(-0.3, 0.3) for i in range(6)])]
        d.polygon(pts, fill=random.choice(cols))


def granite():
    """Weathered grey granite: dabbed mid-greys, darker lichen-ish patches, green moss low down."""
    im = Image.new('RGB', (S, S), (128, 126, 118)); d = ImageDraw.Draw(im)
    dabs(d, 900, [(118, 116, 108), (138, 135, 126), (106, 104, 98), (146, 143, 133), (124, 122, 112)], 6, 16)
    dabs(d, 260, [(92, 90, 86), (160, 157, 147), (84, 82, 78)], 2, 5, 0.6)
    for _ in range(14):  # lichen
        x, y = random.uniform(0, S), random.uniform(0, S)
        for _ in range(12): blob(d, x + random.uniform(-18, 18), y + random.uniform(-12, 12), 5, 3, random.choice([(150, 152, 128), (136, 140, 112), (164, 160, 134)]))
    for _ in range(9):  # moss
        x, y = random.uniform(0, S), random.uniform(S * 0.55, S)
        for _ in range(16): blob(d, x + random.uniform(-22, 22), y + random.uniform(-10, 10), 4, 3, random.choice([(86, 104, 58), (98, 116, 64), (74, 92, 50)]))
    wear(im, 18, False).save(os.path.join(OUT, 'granite.png'))


def rope():
    """The bell rope (suzu-no-o): twisted strands of red, white and a little purple, long diagonal brush strokes."""
    im = Image.new('RGB', (S, S), (182, 38, 36)); d = ImageDraw.Draw(im)
    cols = [(196, 44, 40), (230, 222, 206), (168, 30, 34), (98, 52, 112), (214, 206, 190)]
    k = 0
    for x0 in range(-S, S * 2, 22):
        c = cols[k % len(cols)]; k += 1
        for j in range(5):
            d.line([(x0 + j * 4, 0), (x0 + j * 4 - S * 0.6, S)], fill=mix(c, (40, 20, 20), random.uniform(0, 0.25)), width=3)
        d.line([(x0 + 21, 0), (x0 + 21 - S * 0.6, S)], fill=mix(c, (20, 10, 10), 0.5), width=2)
    wear(im, 14, False).save(os.path.join(OUT, 'rope_red.png'))


def shingle():
    """Cedar-bark shingle roof (sugi-kawa): overlapping rows of brown bark strips, some greyed, a little moss."""
    im = Image.new('RGB', (S, S), (92, 64, 44)); d = ImageDraw.Draw(im)
    row = 36
    for y in range(0, S, row):
        x = random.uniform(-30, 0)
        while x < S:
            w = random.uniform(26, 48)
            c = random.choice([(104, 72, 48), (118, 84, 56), (88, 62, 44), (126, 112, 98), (96, 70, 50)])
            d.rectangle([x, y, x + w - 2, y + row - 2], fill=c)
            for _ in range(5):
                xx = random.uniform(x + 2, x + w - 4)
                d.line([(xx, y + 2), (xx + random.uniform(-2, 2), y + row - 4)], fill=mix(c, (40, 28, 20), 0.35), width=1)
            d.line([(x, y + row - 3), (x + w, y + row - 3)], fill=(46, 32, 24), width=3)
            x += w
    for _ in range(10):
        x, y = random.uniform(0, S), random.uniform(0, S)
        for _ in range(10): blob(d, x + random.uniform(-16, 16), y + random.uniform(-6, 6), 4, 2, random.choice([(82, 100, 56), (96, 112, 62)]))
    wear(im, 16, False).save(os.path.join(OUT, 'shingle.png'))


def wood(name, base, dark, light, plank=0, knots=3, amt=16):
    im = Image.new('RGB', (S, S), base); d = ImageDraw.Draw(im)
    for _ in range(260):
        y = random.uniform(0, S); amp = random.uniform(0.5, 3); ph = random.uniform(0, 6); w = random.choice([1, 1, 2, 2, 3])
        c = mix(dark, light, random.random()) if random.random() < 0.7 else mix(base, dark, random.uniform(0.3, 0.7))
        d.line([(x, y + math.sin(x / random.uniform(40, 90) + ph) * amp) for x in range(-8, S + 9, 8)], fill=c, width=w)
    for _ in range(knots):
        x, y = random.randrange(40, S - 40), random.randrange(20, S - 20)
        for r in range(12, 2, -3): d.ellipse([x - r * 1.8, y - r * 0.7, x + r * 1.8, y + r * 0.7], outline=mix(dark, base, r / 14), width=2)
        d.ellipse([x - 4, y - 2, x + 4, y + 2], fill=dark)
    if plank:
        for y in range(0, S, plank):
            d.line([(0, y), (S, y)], fill=mix(dark, (20, 14, 10), 0.5), width=3)
            d.line([(0, y + 3), (S, y + 3)], fill=light, width=1)
    wear(im, amt).save(os.path.join(OUT, name + '.png'))


def slips():
    """Folded white paper fortune slips, the odd one with a faint printed line showing through."""
    im = Image.new('RGB', (S, S), (232, 228, 214)); d = ImageDraw.Draw(im)
    for _ in range(140):
        x, y = random.uniform(0, S), random.uniform(0, S)
        d.line([(x, y), (x + random.uniform(-30, 30), y + random.uniform(-3, 3))], fill=random.choice([(218, 214, 200), (240, 238, 228), (206, 202, 188)]), width=2)
    for _ in range(40):
        x, y = random.uniform(0, S), random.uniform(0, S)
        d.line([(x, y), (x, y + random.uniform(8, 22))], fill=(170, 160, 150), width=1)
    wear(im, 10, False, (150, 140, 120)).save(os.path.join(OUT, 'slips.png'))


def hemp():
    """Old hemp rope (asa-nawa) for the tying rack: two strands laid round each other (once round the rope = 16 px
    across, so the tile wraps round it, see river_props.py MU_R), each strand shaded round with its fibres twisted the
    other way, a dark groove between strands, weathered tan, a few loose fibres standing off it."""
    import numpy as np
    rnd = np.random.default_rng(31)
    LP = 26.0                                             # px along the rope for one full turn of a strand (the lay)
    y, x = np.mgrid[0:S, 0:S].astype(float)
    q = 2 * (y / LP + x / 16.0)
    s, seg = q % 1.0, np.floor(q).astype(int)
    tone = np.sin(np.pi * s) ** 0.6                       # round: the groove dark, the crown of the strand light
    tone = tone - 0.22 * np.clip((s - 0.55) / 0.45, 0, 1)  # (the far flank of each strand in shade)
    var = rnd.uniform(-0.09, 0.09, seg.max() + 2)          # every strand-length a little lighter or darker
    tone += var[seg]
    ph = rnd.uniform(0, 3, seg.max() + 2)[seg]
    fib = ((y * 0.5 - x * 0.8 + ph * 2.2) % 3.2) < 1.0    # the fibres, twisted against the strand
    tone -= 0.16 * fib * (s > 0.12) * (s < 0.9)
    pal = np.array([(54, 40, 26), (92, 70, 44), (126, 98, 62), (156, 124, 80), (182, 150, 102), (204, 178, 128)], float)
    i = np.clip(np.round(tone * 5.2), 0, 5).astype(int)
    im = Image.fromarray(pal[i].astype(np.uint8), 'RGB'); d = ImageDraw.Draw(im)
    for _ in range(90):                                  # loose fibres
        x0, y0 = random.uniform(0, S), random.uniform(0, S); L = random.uniform(4, 9)
        d.line([(x0, y0), (x0 + L * random.choice([-1, 1]) * 0.8, y0 + L * 0.6)], fill=random.choice([(214, 190, 140), (190, 162, 112)]), width=1)
    wear(im, 14, False, (72, 58, 40)).save(os.path.join(OUT, 'hemp.png'))


granite(); rope(); shingle(); slips()
wood('cedar_grey', (128, 118, 104), (88, 80, 70), (156, 148, 132), 0, 4, 18)        # old unpainted cedar, silvered
wood('box_wood', (78, 48, 30), (46, 28, 18), (112, 74, 46), 64, 2, 14)              # the offering box's dark oiled keyaki
wood('bell_wood', (150, 108, 68), (104, 70, 42), (184, 140, 92), 0, 2, 12)          # fresh light hinoki
hemp()
print('painted', sorted(os.listdir(OUT)))
