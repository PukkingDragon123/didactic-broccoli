#!/usr/bin/env python3
"""Photo-bash sources for the animal coats painted here (bostonpaint.py): crops of real CC BY photos of Boston
terriers (credited in CREDITS.md and public/CREDITS.txt), turned into the two fields the painter lays under its
brushwork, stored as <name>.npz (uint8, 256 px), the same fields as the toys' (art/blender/toys/lib/photos):
  det  the fine surface detail (the lie of the short hair, its sheen): the crop's luminance minus its 4 px blur
  mot  the mottling (brindle streaks, muscle sheen, patches): the luminance band between a 4 px and a 32 px blur
Sources:
  "BOSTON TERRIER, Vingardens Essi von Richards" by Svenska Massan, CC BY 2.0 (Wikimedia Commons, from Flickr)
  "Boston Terrier DSC 0004" by Pets Adviser, CC BY 2.0 (Wikimedia Commons, from Flickr)
  the fish (blocky_fish.py: the scale rows' sheen and fine detail), from Google Open Images (CC BY 2.0, Flickr):
  "white koi" by VangieAdH (Open Images 35f21a5881189976): a silver flank, big clear scales and the lateral line
  "Pair of common carp (Cyprinus carpio)" by robposse (Open Images 369f0c72fbe894ba): a carp's flank
  "Koi" by Becky Wetherington (Open Images 7212aa7b22ef847b): a metallic gold koi's flank
Run with the system python (PIL), from the repo root:  python3 -I art/lowpix/animals/photos/make.py
"""
import os, urllib.request
import numpy as np
from PIL import Image, ImageFilter, ImageOps

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), *['..'] * 4))
CACHE = os.path.join(ROOT, 'shots', '.art-cache', 'commons', 'animal')
OUT = os.path.dirname(os.path.abspath(__file__))
UA = {'User-Agent': 'gg-art-tool/1.0'}
CM = 'https://commons.wikimedia.org/wiki/Special:FilePath/%s?width=1600'
ESSI = 'BOSTON_TERRIER,_Vingårdens_Essi_von_Richards_(23995273800).2.jpg'
DSC = 'Boston_Terrier_DSC_0004_(16399046489).2.jpg'
# name: (commons file, crop box as fractions x0, y0, x1, y1)
SRC = {
    'boston_brindle': (DSC, (0.42, 0.40, 0.64, 0.56)),     # a brindle flank: the red-brown streaks in the black
    'boston_black': (ESSI, (0.44, 0.33, 0.70, 0.52)),      # a glossy black flank: the sheen and the lie of the hair
    'boston_white': (ESSI, (0.19, 0.42, 0.31, 0.58)),      # the white chest: short white hair over pink skin
}
N = 256
OI = 'https://s3.amazonaws.com/open-images-dataset/test/%s.jpg'
# the fish flanks: (Open Images id, crop box; the fish's head-to-tail axis along the crop's x)
FISH = {
    'fish_silver': ('35f21a5881189976', (0.20, 0.33, 0.50, 0.63)),
    'fish_carp': ('369f0c72fbe894ba', (0.05, 0.47, 0.33, 0.75)),
    'fish_gold': ('7212aa7b22ef847b', (0.62, 0.50, 0.92, 0.95)),
}


def load_oi(name):
    oid, box = FISH[name]
    p = os.path.join(ROOT, 'shots', '.art-cache', 'oi', oid + '.jpg')
    if not os.path.exists(p):
        os.makedirs(os.path.dirname(p), exist_ok=True)
        open(p, 'wb').write(urllib.request.urlopen(urllib.request.Request(OI % oid, headers=UA), timeout=120).read())
    im = ImageOps.exif_transpose(Image.open(p)).convert('RGB')
    w, h = im.size
    x0, y0, x1, y1 = box
    c = im.crop((int(x0 * w), int(y0 * h), int(x1 * w), int(y1 * h)))
    s = min(c.size)
    c = c.crop(((c.size[0] - s) // 2, (c.size[1] - s) // 2, (c.size[0] - s) // 2 + s, (c.size[1] - s) // 2 + s))
    return c.resize((N, N), Image.LANCZOS)


def load(name):
    f, box = SRC[name]
    p = os.path.join(CACHE, f)
    if not os.path.exists(p):
        os.makedirs(CACHE, exist_ok=True)
        url = CM % urllib.request.quote(f)
        open(p, 'wb').write(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120).read())
    im = ImageOps.exif_transpose(Image.open(p)).convert('RGB')
    w, h = im.size
    x0, y0, x1, y1 = box
    c = im.crop((int(x0 * w), int(y0 * h), int(x1 * w), int(y1 * h)))
    s = min(c.size)
    c = c.crop(((c.size[0] - s) // 2, (c.size[1] - s) // 2, (c.size[0] - s) // 2 + s, (c.size[1] - s) // 2 + s))
    return c.resize((N, N), Image.LANCZOS)


def fields(c):
    L = c.convert('L')
    a = np.asarray(L, np.float32)
    b4 = np.asarray(L.filter(ImageFilter.GaussianBlur(4)), np.float32)
    b32 = np.asarray(L.filter(ImageFilter.GaussianBlur(32)), np.float32)
    det, mot = a - b4, b4 - b32
    q = lambda f: np.clip(f / (f.std() + 1e-6) * 42 + 128, 0, 255).astype(np.uint8)
    return q(det), q(mot)


if __name__ == '__main__':
    for name in FISH:
        det, mot = fields(load_oi(name))
        np.savez_compressed(os.path.join(OUT, name + '.npz'), det=det, mot=mot)
        print('wrote', name, det.shape)
    for name in SRC:
        det, mot = fields(load(name))
        np.savez_compressed(os.path.join(OUT, name + '.npz'), det=det, mot=mot)
        print('wrote', name, det.shape)
