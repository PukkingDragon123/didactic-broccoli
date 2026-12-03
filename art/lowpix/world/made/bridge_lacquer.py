"""Repaint the riverside bridge's flat red (rv_bridge, converted from Levi Walker's CC BY model) as old vermilion
lacquer: the baked shading kept as steps of a shu-iro ramp, sun-faded patches, chips worn through to dark wood (more of
them along the edges of each part), a darker lacquer lip round every chip. Pixel-art: ramp steps, clustered marks,
no per-pixel noise.
Run (after any re-conversion of rv_bridge):
  node art/lowpix/world/made/retouch.mjs extract rv_bridge /tmp/rv_bridge.png
  python3 art/lowpix/world/made/bridge_lacquer.py /tmp/rv_bridge.png /tmp/rv_bridge_lacquer.png
  node art/lowpix/world/made/retouch.mjs apply rv_bridge /tmp/rv_bridge_lacquer.png"""
import sys, math
import numpy as np
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
H, W, _ = im.shape
r, g, b = im[..., 0], im[..., 1], im[..., 2]
red = (r > 100) & (r > g * 2.2) & (r > b * 2.2)


def vnoise(scale, seed):
    """Smooth value noise at a texel scale (bilinear between hashed lattice values, smoothstepped)."""
    rng = np.random.default_rng(seed)
    gh, gw = H // scale + 2, W // scale + 2
    lat = rng.random((gh, gw)).astype(np.float32)
    ys, xs = np.mgrid[0:H, 0:W].astype(np.float32)
    fy, fx = ys / scale, xs / scale
    iy, ix = fy.astype(int), fx.astype(int)
    ty, tx = fy - iy, fx - ix
    ty, tx = ty * ty * (3 - 2 * ty), tx * tx * (3 - 2 * tx)
    a, b_, c, d = lat[iy, ix], lat[iy, ix + 1], lat[iy + 1, ix], lat[iy + 1, ix + 1]
    return a + (b_ - a) * tx + (c - a) * ty + (a - b_ - c + d) * tx * ty


# distance (in texels, up to 4) to the nearest non-red texel: the edges of each part wear first
# (measured on the mask closed by 2 texels, so the dark grain lines inside a part don't count as edges)
def grow(mk, n, op):
    for _ in range(n):
        sh = mk.copy()
        for s0, s1 in (((slice(1, None), slice(None)), (slice(None, -1), slice(None))), ((slice(None, -1), slice(None)), (slice(1, None), slice(None))),
                       ((slice(None), slice(1, None)), (slice(None), slice(None, -1))), ((slice(None), slice(None, -1)), (slice(None), slice(1, None)))):
            sh[s0] = op(sh[s0], mk[s1])
        mk = sh
    return mk
edge = np.zeros((H, W), np.float32)
m = grow(grow(red, 2, np.logical_or), 2, np.logical_and)
for k in range(1, 5):
    sh = m.copy()
    sh[1:, :] &= m[:-1, :]; sh[:-1, :] &= m[1:, :]; sh[:, 1:] &= m[:, :-1]; sh[:, :-1] &= m[:, 1:]
    edge[m & ~sh] = k
    m = sh
edge[m] = 5

RAMP = np.array([[104, 30, 24], [142, 42, 28], [176, 58, 34], [200, 76, 44], [222, 100, 62], [236, 132, 96]], np.float32)
FADE = np.array([[150, 52, 36], [178, 70, 46], [200, 92, 62], [218, 116, 84]], np.float32)
WOOD = np.array([[52, 36, 28], [70, 48, 36], [88, 62, 44]], np.float32)
LIP = np.array([96, 30, 24], np.float32)

bayer = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]], np.float32) / 16 - 0.5
bay = np.tile(bayer, (H // 4 + 1, W // 4 + 1))[:H, :W]

# the baked light, as ramp steps (the source red runs ~140..220)
shade = np.clip((r - 138) / 82, 0, 1)
k = np.clip(np.round(shade * 3.2 + 0.6 + (vnoise(22, 3) - 0.5) * 0.7 + bay * 0.2), 0, 4).astype(int)
out = RAMP[k]
# sun-faded, chalky patches
fade = vnoise(48, 7) * 0.7 + vnoise(16, 8) * 0.3
fk = np.clip(np.round(shade * 2.4 + 0.4 + bay * 0.2), 0, 3).astype(int)
out = np.where((fade > 0.74)[..., None], FADE[fk], out)
# chips through to the wood: clustered, more at the edges, a darker lacquer lip round them
cn = vnoise(6, 11) * 0.55 + vnoise(19, 12) * 0.45 + np.where(edge <= 2, 0.26, np.where(edge <= 3, 0.13, 0))
chip = cn > 0.87
lip = (cn > 0.84) & ~chip
grain = vnoise(3, 21)
wk = np.clip(np.round(grain * 2.2 + shade * 0.8 - 0.4), 0, 2).astype(int)
out = np.where(chip[..., None], WOOD[wk], out)
out = np.where(lip[..., None], LIP, out)
# grime settled in the lowest-lit creases
out = np.where(((shade < 0.05) & (vnoise(9, 31) > 0.72))[..., None], np.array([78, 34, 28], np.float32), out)

res = np.where(red[..., None], out, im).astype(np.uint8)
Image.fromarray(res, 'RGB').save(dst)
print('lacquered', int(red.sum()), 'texels of', W * H)
