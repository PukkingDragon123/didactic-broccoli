"""handjet.py: Handjet (Rosetta Type, OFL, Google Fonts; src/assets/fonts/Handjet.ttf, the variable font cut to Latin;
licence in src/assets/fonts/Handjet-OFL.txt), the owner's face for the game title logo and the gacha series / banner
titles (the 3D extruded titles of tools/logo3d.py and tools/menulogo.py): a high-res, blocky "real font", set at wght
800, ELGR 1, ELSH 1 (the owner's pick). Handjet is built from elements on a grid of 480 units (17 per em, 11 per cap
height); at ELSH 1 each element is a stepped wedge, at ELSH 2 the full square it sits in. Set at em = 17 k px every
element is exactly k px apart, so the steps rasterise identically everywhere: k = 3 gives 34 px caps (the cards'
titles), k = 4 45 px caps (the title screen). Rasterised with no anti-alias (fontmode '1'), never resampled.
  glyph(ch, k=3, shape=1) -> (rows of '#'/'.', advance px, baseline row)  rows run from the ascent (15 k px over the
                    baseline) to the descent (4 k px under it); columns from the pen origin
  pair(ch, k=3) -> (wedge rows, square rows, advance, baseline): the ELSH 1 letter and its ELSH 2 body on one grid (the
                    3D titles extrude the body and lay the wedges on its face, so the notches show the darker body)
"""
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
TTF = os.path.join(ROOT, 'src', 'assets', 'fonts', 'Handjet.ttf')
WGHT, ELGR, ELSH = 800, 1, 1
ASC, DESC, CAP = 15, 4, 11  # in elements
ALIAS = {'’': "'", '‘': "'", '“': '"', '”': '"', '–': '-', '—': '-', '…': '...', 'ō': 'o', 'ū': 'u', 'Ō': 'O', 'Ū': 'U'}

_F, _G = {}, {}


def _font(k, shape):
    if (k, shape) not in _F:
        from PIL import ImageFont
        f = ImageFont.truetype(TTF, 17 * k); f.set_variation_by_axes([WGHT, ELGR, shape])
        _F[(k, shape)] = f
    return _F[(k, shape)]


def _raster(ch, k, shape, width):
    from PIL import Image, ImageDraw
    import numpy as np
    pad = 2 * k
    im = Image.new('L', (width + 2 * pad, (ASC + DESC) * k + 2 * pad), 0); d = ImageDraw.Draw(im); d.fontmode = '1'
    d.text((pad, pad + ASC * k), ch, font=_font(k, shape), fill=255, anchor='ls')
    return (np.asarray(im) > 127)[pad:pad + (ASC + DESC) * k, pad:]


# Letters redrawn for the 3D titles, element by element (the font's own elements, only some left out): extruded,
# tilted and keylined at card size, Handjet's S closes into an 8 and its G into a B (their mouths are a few pixels
# high); one element off the top-right hook (and, on the S, one off the foot of the lower-left stem) opens them.
# (char, k): [(top row of the element's square over the baseline, its left column)]
DROP = {('S', 3): [(-13, 2), (-28, 14)], ('G', 3): [(-25, 14)], ('G', 4): [(-34, 18)]}
SQ = {3: (5, 5), 4: (8, 7)}  # an element's square at k (rows, columns); its wedge: rows of columns .. 1 px from its top


def _elements(A, B, k):
    """The elements of a k-grid glyph (top-left corners of their squares)."""
    h, w = SQ[k]; H, W = A.shape
    return [(t, c) for t in range(H - h + 1) for c in range(W - w + 1)
            if B[t:t + h, c:c + w].all() and all(A[t + i, c:c + w - i].all() for i in range(w))]


def _stamp(E, shape, k):
    import numpy as np
    h, w = SQ[k]; A = np.zeros(shape, bool); B = np.zeros(shape, bool)
    for t, c in E:
        B[t:t + h, c:c + w] = True
        for i in range(w): A[t + i, c:c + w - i] = True
    return A, B


def _drop(a, b, k, drops):
    """a, b with the given elements left out (only the pixels under those elements are redrawn, from the elements
    that overlap them)."""
    E = _elements(a, b, k); h, w = SQ[k]
    gone = [e for e in E if (e[0] - ASC * k, e[1]) in drops]
    assert len(gone) == len(drops), 'handjet: an element to drop is not there'
    A2, B2 = _stamp([e for e in E if e not in gone], a.shape, k)
    for t, c in gone:
        sl = (slice(t, t + h), slice(c, c + w)); a[sl] = A2[sl]; b[sl] = B2[sl]
    return a, b


def pair(ch, k=3):
    key = (ch, k)
    if key in _G: return _G[key]
    import numpy as np
    ch = ALIAS.get(ch, ch)
    adv = int(round(_font(k, ELSH).getlength(ch)))
    a = _raster(ch, k, ELSH, adv + 6 * k); b = _raster(ch, k, 2, adv + 6 * k) | a
    if (ch, k) in DROP: a, b = _drop(a, b, k, DROP[(ch, k)])
    cols = np.flatnonzero(b.any(0)); right = max(adv, (cols[-1] + 1) if len(cols) else adv)  # (none starts left of 0)
    rows = lambda m: [''.join('#' if v else '.' for v in r[:right]) for r in m]
    _G[key] = (rows(a), rows(b), adv, ASC * k)
    return _G[key]


def glyph(ch, k=3, shape=ELSH):
    a, b, adv, base = pair(ch, k)
    return (a if shape == ELSH else b), adv, base


if __name__ == '__main__':
    for c, k in (('S', 3), ('G', 3), ('G', 4)):
        a, b, adv, base = pair(c, k)
        print(c, adv, base)
        for ra, rb in zip(a, b):
            if '#' in rb: print(ra, rb)
