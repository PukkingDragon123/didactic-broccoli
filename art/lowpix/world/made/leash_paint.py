"""Leash textures: pixel-painted strips that wrap round the leash tube (src/life/jobs/walkKit.js Leash).

    python3 art/lowpix/world/made/leash_paint.py   -> public/img/tex/leash_nylon.png, leash_leather.png

u runs round the tube (16 px = its 3.5 cm girth, ~460 px/m, the hand-held standard), v along it (128 px = 27.7 cm,
repeated down the lead). Pochi's: a red 8-strand braided nylon rope (diamond braid, fibres along each strand, the
strands dipping under each other, a little fuzz and road dirt). Iggy's: a rolled brown leather lead (grain pits,
mottled oil, a seam stitched shut with waxed thread, hand-polished bare patches). Ramps only, no gradients.
"""
import os
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../..'))
OUT = os.path.join(ROOT, 'public/img/tex')
W, H = 16, 128
rng = np.random.default_rng(23)


def hexs(*c):
    return np.array([[int(h[i:i + 2], 16) for i in (1, 3, 5)] for h in c], np.uint8)


def smooth_noise(w, h, cells, seed):
    """Low-frequency value noise that tiles in both directions (wraps round the tube and down the lead)."""
    r = np.random.default_rng(seed).random((cells[1], cells[0]))
    ys, xs = np.mgrid[0:h, 0:w]
    fx, fy = xs / w * cells[0], ys / h * cells[1]
    x0, y0 = np.floor(fx).astype(int), np.floor(fy).astype(int)
    tx, ty = fx - x0, fy - y0
    tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
    x1, y1 = (x0 + 1) % cells[0], (y0 + 1) % cells[1]
    x0, y0 = x0 % cells[0], y0 % cells[1]
    a = r[y0, x0] * (1 - tx) + r[y0, x1] * tx
    b = r[y1, x0] * (1 - tx) + r[y1, x1] * tx
    return a * (1 - ty) + b * ty


BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16 - 0.47


def quant(level, n):
    """A float tone level onto a ramp index with a light 4x4 ordered dither (only at the tone boundaries)."""
    ys, xs = np.mgrid[0:level.shape[0], 0:level.shape[1]]
    return np.clip(np.floor(level + 0.5 + BAYER[ys % 4, xs % 4] * 0.55), 0, n - 1).astype(int)


def nylon():
    ramp = hexs('#2c0a0c', '#4a1012', '#6c1618', '#8e1e1f', '#ae2a28', '#c83a30', '#dc5640', '#ea7a5a')
    ys, xs = np.mgrid[0:H, 0:W]
    P, SW = 16, 4                             # braid repeat and strand width (px)
    a, b = (xs + ys) % P, (xs - ys) % P       # along the S strands' width / the Z strands' width
    i, j = a // SW, b // SW
    s_top = ((i + j) % 2) == 0                # plain over-under: which strand shows at each crossing
    across = np.where(s_top, a % SW, b % SW) / (SW - 1)     # 0..1 across the visible strand
    along = np.where(s_top, b % SW, a % SW) / (SW - 1)      # 0..1 along it inside the crossing
    lvl = 4.3
    lvl += 1.6 * (1 - (2 * across - 1) ** 2) - 0.9           # round strand: lit crown, darker flanks
    lvl -= 2.6 * np.abs(2 * along - 1) ** 2.5                # dips into shadow where it goes under the next one
    lvl -= 0.9 * (across < 0.01)                             # the groove between two strands
    lvl += (smooth_noise(W, H, (2, 8), 5) - 0.5) * 0.8       # strand-to-strand dye and wear
    k = np.clip(np.round(lvl), 0, len(ramp) - 1).astype(int)
    rgb = ramp[k].astype(float)
    # road dirt worked into the low spots and a few raised fuzz pixels
    dirt = smooth_noise(W, H, (2, 6), 9)
    dz = (dirt > 0.62) & (k <= 3)
    rgb[dz] = rgb[dz] * 0.72 + np.array([70, 58, 50]) * 0.28
    fz = rng.random((H, W)) < 0.025
    rgb[fz] = ramp[np.minimum(k[fz] + 2, len(ramp) - 1)]
    return rgb.astype(np.uint8)


def leather():
    ramp = hexs('#1e0f08', '#33190d', '#4a2414', '#60301b', '#763e24', '#8a4e2e', '#a0623c', '#b8794e')
    thread = hexs('#5a4630', '#8c7048', '#b89a68', '#d2b888')
    ys, xs = np.mgrid[0:H, 0:W]
    lvl = 3.6 + (smooth_noise(W, H, (2, 10), 3) - 0.5) * 1.6       # oil-darkened and dried patches
    lvl += (smooth_noise(W, H, (4, 24), 4) - 0.5) * 0.8
    # the seam: the leather rolled round, its two edges butted at u 7..8 (a dark crease, the edges raised beside it)
    d = np.abs(xs - 7.5)
    lvl -= np.where(d < 1, 2.4, 0) - np.where((d >= 1) & (d < 2), 0.5, 0)
    # hand polish on the side opposite the seam: a few bare glossy patches
    pol = smooth_noise(W, H, (1, 6), 8)
    lvl += np.where((np.abs(xs - 0) < 3) | (np.abs(xs - 15) < 3), (pol > 0.6) * 1.1, 0)
    k = quant(lvl, len(ramp))
    grain = rng.random((H, W))
    k = np.where((grain < 0.1) & (d >= 2), np.maximum(k - 1, 0), k)          # grain pits
    k = np.where((grain > 0.965) & (d >= 2), np.minimum(k + 1, len(ramp) - 1), k)
    rgb = ramp[k].astype(float)
    # waxed thread: a slanted stitch across the seam every 5 px, a shadow under its low end
    for y in range(0, H, 5):
        for dx, t in ((-1, 1), (0, 3), (1, 2)):
            x = 7 + dx + (1 if dx > 0 else 0)
            yy = (y + (dx + 1)) % H
            rgb[yy, x] = thread[t]
        rgb[(y + 3) % H, 9] = ramp[1]
    return rgb.astype(np.uint8)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name, f in (('leash_nylon', nylon), ('leash_leather', leather)):
        p = os.path.join(OUT, name + '.png')
        Image.fromarray(f(), 'RGB').save(p, optimize=True)
        print('wrote', os.path.relpath(p, ROOT))
