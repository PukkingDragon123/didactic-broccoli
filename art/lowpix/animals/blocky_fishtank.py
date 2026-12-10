"""The fish's homes in the museum's decor catalogue, rebuilt as our own low-poly models (the owner's rule: no voxel
assets): the koi pond and the aquarium, built the same way as the blocky animals (lofted chamfered tubes, flat-shaded,
one hand-painted pixel-art atlas each). The water, the glass and the lamp's diffuser are real materials added in code
(src/animals/fishDecor.js), and the fish swim in them (art/lowpix/animals/blocky_fish.py).
  koi_pond  a raised garden pond (2 m): an earth-and-moss bank round a sunken basin of river pebbles, granite rim
            boulders with moss on their tops, floating lily pads with a lotus in flower and a bud, a clump of
            hanashobu irises at the back
  aquarium  a 90 cm tank on a dark-stained wooden stand (frame-and-panel doors, brass knobs, a plinth), black trims,
            a bed of natural river gravel sloping up to the back, stones, a piece of driftwood, eelgrass, an anubias
            and a marimo, the black hood with its lamp
    python3 art/lowpix/animals/blocky_fishtank.py [koi_pond] [aquarium] [--view]
Writes public/models/lowpix/decor/<id>.glb (extras: the water's outline / the tank's inside) and a review sheet
art/lowpix/animals/out/<id>.png.
"""
import io, os, sys
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from blocky import Model, Tube, Ring, ring, bsec, mirror, fields, nrm
from blockypaint import ramp_hex, put, form, spheres_of, ao, under, relief, strands, jag, hx, to_u8
from coat import vnoise3, hash2
from glbio import write_glb

ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(ROOT, 'public', 'models', 'lowpix', 'decor')
ART = os.path.join(HERE, 'out')
TAU = 2 * np.pi


# ------------------------------------------------------------------ shared parts
def loop_poly(rad_s, rad_u, n, rng, jit=0.18, flat=None):
    """An irregular closed section (bottom centre first, up the +s side, over the top, down the -s side)."""
    pts = []
    for j in range(n):
        th = -np.pi / 2 + j * TAU / n
        k = 1 + (rng.random() - 0.5) * 2 * jit if j else 1.0
        s, u = np.cos(th) * rad_s * k, np.sin(th) * rad_u * k
        if flat is not None: u = max(u, -flat * rad_u)
        pts.append((s, u))
    return pts


def rock(name, c, size, yaw, seed, part, n=8, dens=1.0, sink=0.25):
    """A faceted boulder: a short tube along its long axis through four irregular sections, domed ends, its bottom
    flattened and sunk a little into what it sits on."""
    rng = np.random.default_rng(seed)
    L, Wd, Ht = size
    ax = np.array([np.cos(yaw), 0, np.sin(yaw)])
    rs = []
    for t, k in ((-0.5, 0.55), (-0.22, 0.95), (0.18, 1.0), (0.5, 0.6)):
        cc = np.array(c, float) + ax * (t * L) + (0, Ht * (0.5 - sink) * (0.8 + 0.2 * k) + (rng.random() - 0.5) * Ht * 0.08, 0)
        rs.append(ring(cc, loop=loop_poly(Wd / 2 * k, Ht / 2 * k, n, rng, flat=0.7), up=(0, 1, 0), t=ax))
    return Tube(name, rs, part=part, ref=(0, 1, 0), cap0=('dome', L * 0.12), cap1=('dome', L * 0.14), dens=dens, flipx=False)


def blade(name, pts, w, th, up, part, dens=1.0, cap1=('dome', 0.002), cup=0.0):
    """A thin leaf / petal plate along pts (half-width w per point, thickness th, its face normal ~ up); cup bends the
    sides up toward the normal."""
    rs = []
    for p, wi in zip(pts, w):
        sec = [(0.0, -th / 2), (wi * 0.6, -th / 2 + wi * cup * 0.36), (wi, wi * cup - th * 0.1), (wi * 0.6, th / 2 + wi * cup * 0.36), (0.0, th / 2)]
        rs.append(ring(p, sec, up=up))
    return Tube(name, rs, part=part, ref=up, cap0='flat', cap1=cap1, dens=dens, flipx=False)


def stalk(name, pts, r, part, dens=1.0):
    rs = [ring(p, bsec(ri, ri, ri, ri, bev=0.45)) for p, ri in zip(pts, r)]
    return Tube(name, rs, part=part, ref=(1, 0, 0), cap0='flat', cap1=('dome', r[-1]), dens=dens, flipx=False)


def pebbles(P, size, seed, axes=(0, 2), vary=0.0):
    """Rounded pebbles on a surface (a jittered grid of cells in two world axes): per texel the cell's id, the distance
    to its edge (the gap between stones) and the offset from its centre (for the pebble's own light and shade)."""
    # (the cell grid turned off the model's axes and every other row shifted half a cell, so no rows line up)
    a0, b0 = P[..., axes[0]] / size, P[..., axes[1]] / size
    a, b = a0 * 0.857 + b0 * 0.515, -a0 * 0.515 + b0 * 0.857
    ib = np.floor(b).astype(np.int64)
    d1 = np.full(a.shape, 9.0); d2 = np.full(a.shape, 9.0)
    cid = np.zeros(a.shape, np.int64); off = np.zeros(a.shape + (2,))
    for db in (-1, 0, 1):
        cb = ib + db
        sh = (cb & 1) * 0.5                       # (this row's half-cell shift)
        ia = np.floor(a + sh).astype(np.int64)
        for da in (-1, 0, 1):
            ca = ia + da
            ja = ca - sh + 0.08 + 0.84 * hash2(ca & 0xffff, cb & 0xffff, seed)
            jb = cb + 0.1 + 0.8 * hash2(ca & 0xffff, cb & 0xffff, seed + 1)
            # each pebble a little oval, turned its own way
            ang = hash2(ca & 0xffff, cb & 0xffff, seed + 2) * np.pi
            ea, eb = a - ja, b - jb
            ra = ea * np.cos(ang) + eb * np.sin(ang); rb = -ea * np.sin(ang) + eb * np.cos(ang)
            d = np.hypot(ra / 1.25, rb * 1.1) / (1 + vary * (hash2(ca & 0xffff, cb & 0xffff, seed + 3) - 0.5) * 2)  # (each its own size)
            closer = d < d1
            d2 = np.where(closer, d1, np.minimum(d2, d))
            off = np.where(closer[..., None], np.stack([ea, eb], -1), off)
            cid = np.where(closer, (ca * 7919 + cb * 104729) & 0x7fffffff, cid)
            d1 = np.where(closer, d, d1)
    return cid, d2 - d1, off, d1


# ------------------------------------------------------------------ the koi pond
POND = dict(r0=0.6, a2=0.08, p2=0.5, a3=0.05, p3=1.3, water=0.128, floor=0.02)


def pond_r(a):
    return POND['r0'] + POND['a2'] * np.sin(2 * a + POND['p2']) + POND['a3'] * np.sin(3 * a + POND['p3'])


def koi_pond():
    M = Model()
    rng = np.random.default_rng(7)
    # the bank: an earth ring round the basin, lofted round in four quarters; its section (out from the ring's centre
    # line, up): the outer foot, the slope, the rounded top, the inner lip, the wall down to the basin's floor
    prof = [(0, 0), (0.15, 0), (0.128, 0.05), (0.094, 0.113), (0.052, 0.154), (0, 0.167), (-0.038, 0.164), (-0.066, 0.152),
            (-0.083, 0.112), (-0.094, 0.06), (-0.108, 0.03), (-0.112, 0.0)]
    NQ = 9
    for q in range(4):
        rs = []
        for i in range(NQ):
            a = (q + i / (NQ - 1)) * TAU / 4
            r = pond_r(a) + 0.04
            c = np.array([np.cos(a) * r, 0.0, np.sin(a) * r])
            t = np.array([-np.sin(a), 0, np.cos(a)])
            jj = [(s * (1 + (0.05 * np.sin(a * 5 + k) if s > 0.05 else 0)), u + (0.006 * np.sin(a * 7 + k * 1.7) if u > 0.1 else 0)) for k, (s, u) in enumerate(prof)]
            rs.append(ring(c, loop=jj, up=(0, 1, 0), t=t))
        M.add(Tube('bank%d' % q, rs, part='bank', ref=(0, 1, 0), dens=1.0, flipx=False))
    # the basin's floor: lofted across the pond (rings along x, each a strip between the outline's two sides)
    rs = []
    # (its edge runs under the bank's inner wall, so no crack opens between them)
    A = np.linspace(0, TAU, 720, endpoint=False)
    OX, OZ = np.cos(A) * (pond_r(A) - 0.02), np.sin(A) * (pond_r(A) - 0.02)
    xs = np.linspace(OX.min() + 0.003, OX.max() - 0.003, 21)
    for x in xs:
        # the outline's two crossings at this x (or a sliver at the very ends)
        zz = []
        for i in range(len(A)):
            j = (i + 1) % len(A)
            if (OX[i] - x) * (OX[j] - x) <= 0 and OX[i] != OX[j]:
                tt = (x - OX[i]) / (OX[j] - OX[i]); zz.append(OZ[i] + (OZ[j] - OZ[i]) * tt)
        if len(zz) < 2: continue
        z0, z1 = min(zz), max(zz)
        hl, zc = (z1 - z0) / 2, (z1 + z0) / 2
        top = POND['floor']
        sec = [(0.0, -0.01), (hl, -0.01), (hl, top + 0.004), (hl * 0.6, top), (hl * 0.2, top - 0.004), (0.0, top - 0.005),
               (-hl * 0.2, top - 0.004), (-hl * 0.6, top), (-hl, top + 0.004), (-hl, -0.01)]
        rs.append(ring((x, 0, zc), loop=sec, up=(0, 1, 0), t=(1, 0, 0)))
    M.add(Tube('basin', rs, part='basin', ref=(0, 1, 0), cap0='flat', cap1='flat', dens=1.0, flipx=False))
    # granite rim boulders along the inner lip (a gap at the back for the irises), a few smaller ones between
    k = 0
    for i in range(15):
        a = i * TAU / 15 + (rng.random() - 0.5) * 0.12
        if abs(((a - 4.4) + np.pi) % TAU - np.pi) < 0.32: continue
        rr = pond_r(a) + 0.02 + rng.random() * 0.03
        s = 0.15 + rng.random() * 0.09
        M.add(rock('stone%d' % k, (np.cos(a) * rr, 0.13, np.sin(a) * rr), (s, s * (0.62 + rng.random() * 0.2), 0.08 + rng.random() * 0.07),
                   a + np.pi / 2 + (rng.random() - 0.5) * 0.6, 100 + i, 'stone', dens=1.2))
        k += 1
        if rng.random() < 0.55:
            a2 = a + TAU / 30
            rr2 = pond_r(a2) + 0.09 + rng.random() * 0.03
            s2 = 0.07 + rng.random() * 0.04
            M.add(rock('stone%d' % k, (np.cos(a2) * rr2, 0.15, np.sin(a2) * rr2), (s2, s2 * 0.75, 0.05 + rng.random() * 0.03), rng.random() * TAU, 300 + i, 'stone', dens=1.2))
            k += 1
    # lily pads floating on the water (thin discs with their notch), a lotus in flower on one and a bud
    wy = POND['water']
    pads = []
    for j, (px, pz, r, notch) in enumerate([(0.3, 0.2, 0.11, 0.6), (-0.36, 0.22, 0.085, 2.3), (0.12, -0.38, 0.095, 4.1), (0.43, -0.06, 0.07, 1.1),
                                            (-0.12, 0.42, 0.065, 3.2), (0.2, 0.33, 0.06, 5.2), (-0.42, -0.1, 0.075, 0.2)]):
        pts = []
        n = 16
        for i in range(n):
            th = -np.pi / 2 + i * TAU / n
            d = ((th - notch + np.pi) % TAU) - np.pi
            rr = r * (1 + 0.04 * np.sin(th * 3 + j)) * (0.12 if abs(d) < 0.16 else (0.9 if abs(d) < 0.3 else 1.0))
            pts.append((np.cos(th) * rr, np.sin(th) * rr))
        rs = [ring((px, wy + 0.0005, pz), loop=pts, up=(0, 0, 1), t=(0, 1, 0)), ring((px, wy + 0.0035, pz), loop=pts, up=(0, 0, 1), t=(0, 1, 0))]
        M.add(Tube('pad%d' % j, rs, part='pad', ref=(0, 0, 1), cap0='flat', cap1='flat', dens=1.3, flipx=False))
        pads.append((px, pz, r, notch))
    # the lotus: two rings of cupped petals round the seed head, on the biggest pad
    cx, cz = 0.3, 0.2
    base = wy + 0.004
    for ring_i, (nn, r0, r1, lift, w, a0) in enumerate([(8, 0.012, 0.05, 0.03, 0.017, 0.0), (6, 0.008, 0.034, 0.046, 0.014, 0.4)]):
        for i in range(nn):
            a = a0 + i * TAU / nn
            d = np.array([np.cos(a), 0, np.sin(a)])
            p0 = np.array([cx, base + 0.006, cz]) + d * r0
            p1 = np.array([cx, base + lift * 0.55, cz]) + d * (r0 + (r1 - r0) * 0.6)
            p2 = np.array([cx, base + lift, cz]) + d * r1
            nrm_ = nrm(d * -0.8 + np.array([0, 0.6, 0]))
            M.add(blade('petal%d_%d' % (ring_i, i), [p0, p1, p2], [w * 0.45, w, w * 0.55], 0.0018, tuple(nrm_), 'lotus', dens=2.0, cup=0.35))
    M.add(stalk('seedhead', [(cx, base + 0.004, cz), (cx, base + 0.022, cz), (cx, base + 0.03, cz)], [0.007, 0.012, 0.011], 'lotus', dens=2.0))
    # a bud on its stalk, out of the water by the lotus
    bx, bz = 0.38, 0.32
    M.add(stalk('budstem', [(bx, wy - 0.02, bz), (bx + 0.006, wy + 0.08, bz + 0.004), (bx + 0.01, wy + 0.15, bz + 0.006)], [0.0045, 0.004, 0.0036], 'stem', dens=1.5))
    M.add(stalk('bud', [(bx + 0.01, wy + 0.145, bz + 0.006), (bx + 0.011, wy + 0.17, bz + 0.007), (bx + 0.012, wy + 0.2, bz + 0.008), (bx + 0.012, wy + 0.215, bz + 0.008)],
                [0.008, 0.017, 0.012, 0.004], 'lotus', dens=2.0))
    # the irises: a clump of sword leaves at the back of the bank, two flowers on their stems
    ix, iz = np.cos(4.4) * (pond_r(4.4) + 0.06), np.sin(4.4) * (pond_r(4.4) + 0.06)
    for i in range(15):
        a = rng.random() * TAU
        rad = rng.random() * 0.07
        b = np.array([ix + np.cos(a) * rad, 0.15, iz + np.sin(a) * rad])
        lean = nrm(np.array([np.cos(a) * 0.35 + (rng.random() - 0.5) * 0.3, 1, np.sin(a) * 0.35 + (rng.random() - 0.5) * 0.3]))
        hgt = 0.3 + rng.random() * 0.2
        pts = [b + lean * hgt * t + np.array([np.cos(a), 0, np.sin(a)]) * (t * t) * hgt * 0.18 for t in (0, 0.35, 0.7, 1.0)]
        side = nrm(np.cross(lean, np.array([np.cos(a + 1.3), 0, np.sin(a + 1.3)])))
        M.add(blade('iris_leaf%d' % i, pts, [0.009, 0.0095, 0.007, 0.002], 0.0016, tuple(side), 'leaf', dens=1.3, cap1=('dome', 0.012)))
    for j, (dx, dz, h) in enumerate([(0.02, 0.03, 0.5), (-0.05, -0.01, 0.44)]):
        b = np.array([ix + dx, 0.15, iz + dz])
        top = b + (0, h, 0)
        M.add(stalk('iris_stem%d' % j, [b, b + (0.004, h * 0.5, 0), top], [0.004, 0.0035, 0.003], 'stem', dens=1.3))
        for i in range(3):
            a = i * TAU / 3 + j
            d = np.array([np.cos(a), 0, np.sin(a)])
            # falls: broad petals arching out and down
            M.add(blade('iris_fall%d_%d' % (j, i), [top + d * 0.004, top + d * 0.025 + (0, 0.008, 0), top + d * 0.045 - (0, 0.006, 0), top + d * 0.055 - (0, 0.022, 0)],
                        [0.004, 0.013, 0.016, 0.008], 0.0014, tuple(nrm(np.array([0, 1, 0]) - d * 0.2)), 'iris', dens=2.2, cup=0.15))
            # standards: smaller, upright between them
            d2 = np.array([np.cos(a + np.pi / 3), 0, np.sin(a + np.pi / 3)])
            M.add(blade('iris_std%d_%d' % (j, i), [top + d2 * 0.003, top + d2 * 0.012 + (0, 0.018, 0), top + d2 * 0.016 + (0, 0.032, 0)],
                        [0.003, 0.008, 0.004], 0.0012, tuple(d2), 'iris', dens=2.2, cup=0.25))
    G = M.build(atlas=(2048, 2048), dens=420, parts=['bank', 'basin', 'stone', 'pad', 'lotus', 'stem', 'leaf', 'iris'])
    tex = paint_pond(G, pads)
    extras = {'pond': {k: float(v) for k, v in POND.items()}, 'pads': [[float(a) for a in p] for p in pads]}
    return G, tex, extras


MOSS = ['#1e2a14', '#2a3a1a', '#36481e', '#435824', '#51682a', '#607832', '#70883c', '#829846', '#94a852']
EARTH = ['#2a2018', '#3a2c20', '#4a3828', '#5a4532', '#6a523c', '#7a6048', '#8a6e56']
GRANITE = ['#3a3a3c', '#4a4a4c', '#5a5a5a', '#6a6968', '#7a7976', '#8a8884', '#9a9792', '#aaa6a0', '#bab6ae', '#c8c4bc']
PEB = [['#5a5048', '#6e6258', '#82766a', '#968a7e', '#a89c90'], ['#4a4c4e', '#5c5e60', '#707274', '#848688', '#989a9a'],
       ['#6a5434', '#7e6640', '#92784e', '#a68a5e', '#b89c70'], ['#3e3a36', '#4e4a44', '#5e5952', '#6e6960', '#7e786e'],
       ['#8a8478', '#9e988a', '#b0aa9c', '#c2bcae', '#d2ccbe'], ['#5e3e2e', '#724c38', '#865c44', '#9a6c52', '#ac7e62']]


def pebble_paint(out, mask, P, size, seed, tone, axes=(0, 2), wet=0.0, pal=PEB, vary=0.0, lit=2.2):
    cid, edge, off, d1 = pebbles(P, size, seed, axes, vary)
    k = (cid % len(pal))
    shade = (off[..., 0] * -0.6 + off[..., 1] * -0.8) * lit - np.clip(d1 - 0.35, 0, 1) * 2.0
    t = np.clip(np.round(2 + shade + tone - wet), 0, 4).astype(int)
    gap = edge < 0.09
    for i, p in enumerate(pal):
        R = ramp_hex(p)
        m = mask & (k == i)
        out[m] = R[t[m]]
    out[mask & gap] = out[mask & gap] * 0.45


def paint_pond(G, pads):
    T = fields(G)
    H, W = T['H'], T['W']
    out = np.zeros((H, W, 3), np.float32)
    names = np.array([t.name for t in G['tubes']]); tname = names[T['tube']]
    part = np.array(G['parts'])[T['part']]
    ok, P, N = T['ok'], T['P'], T['N']
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    S = spheres_of(G['tubes'], skip=('bank', 'basin', 'pad'))
    tone = form(T, k=1.1) - 1.2 * ao(T, S) - under(T, 0.6)
    jg = jag(T, 30, 5, 1.0)
    rad = np.hypot(x, z)
    a = np.arctan2(z, x)
    inner = rad - pond_r(a)                     # < 0 over the basin
    wy = POND['water']
    # the bank: dark earth on the wall below the water and the slopes, moss over the top and down the outer slope in
    # tongues, a wet band at the waterline
    bank = ok & (part == 'bank')
    E_, Mo = ramp_hex(EARTH), ramp_hex(MOSS)
    rel = relief(T, 2.2, 2.2, 0.9, seed=4, low=0.6)
    put(out, bank, E_, tone + rel * 0.8 + 0.3, 0.5)
    moss = bank & ((y > 0.13 + jg * 0.03) | ((y > 0.05 + jg * 0.05) & (inner > 0.08)))
    tuft = relief(T, 1.6, 1.6, 1.2, seed=9, low=0.3) + strands(T, L=(2, 4), p_dark=0.25, p_light=0.25, seed=3) * 0.8
    put(out, moss, Mo, tone + tuft + 0.2, 0.55)
    wetb = bank & (y < wy + 0.012) & (y > wy - 0.02)
    out[wetb] = out[wetb] * 0.7
    under_w = bank & (y < wy - 0.02)
    out[under_w] = out[under_w] * 0.62 + hx('#1e2a22') * 0.3
    # the basin: river pebbles in silt, darker toward the middle
    bas = ok & (part == 'basin')
    put(out, bas, ramp_hex(['#141a14', '#1c241a', '#242e20', '#2e3826', '#38422c']), tone * 0.5 + 0.5, 0.5)
    peb = bas & (vnoise3(x * 14, y * 14, z * 14, 3) > 0.5)
    pebble_paint(out, peb, P, 0.024, 21, tone * 0.5 - 0.6, wet=0.6)
    silt = peb & (vnoise3(x * 40, y * 40, z * 40, 5) > 0.62)
    out[silt] = out[silt] * 0.5 + hx('#2a3424') * 0.5
    out[bas] = out[bas] * 0.62 + hx('#16241c') * 0.3
    # granite: broad grey patches, the facets lit, moss on the upward faces
    st = ok & (part == 'stone')
    G_ = ramp_hex(GRANITE)
    gpatch = (vnoise3(x * 14, y * 14, z * 14, 8) - 0.5) * 2.2 + relief(T, 1.3, 1.3, 0.5, seed=12, low=0.4)
    put(out, st, G_, tone * 1.2 + gpatch * 0.8 + 0.2, 0.52)
    vein = st & (np.abs(vnoise3(x * 30, y * 30, z * 30, 14) - 0.5) < 0.012)
    out[vein] = out[vein] * 1.18
    smoss = st & (N[..., 1] > 0.84 - jg * 0.12) & (vnoise3(x * 22, y * 22, z * 22, 19) > 0.6)   # (small cushions on the tops only)
    put(out, smoss, Mo, tone + tuft * 0.7 - 0.1, 0.6)
    stw = st & (y < wy + 0.006)
    out[stw] = out[stw] * 0.6
    # lily pads: glossy green, the veins running out from the centre, a red-brown rim
    pad = ok & (part == 'pad')
    PADC = ramp_hex(['#1c3416', '#24421a', '#2e521e', '#386224', '#44722a', '#528232', '#62923c', '#74a248'])
    put(out, pad, PADC, tone * 0.8 + relief(T, 2.5, 2.5, 0.4, seed=6, low=0.3), 0.55)
    for (px, pz, r, notch) in pads:
        m = pad & (np.hypot(x - px, z - pz) < r * 1.1)
        aa = np.arctan2(z - pz, x - px)
        dd = np.hypot(x - px, z - pz) / r
        v = m & (np.abs(((aa * 11 / TAU) % 1.0) - 0.5) < 0.06 + 0.02 * dd) & (dd > 0.08) & (dd < 0.92) & (N[..., 1] > 0.5)
        out[v] = out[v] * 1.22
        rim = m & ((dd > 0.9) | (N[..., 1] < 0.5))
        out[rim] = out[rim] * 0.55 + hx('#6a2e22') * 0.4
    # the lotus: petals white at the base, pink toward their tips with fine veins; the seed head yellow-green
    lot = ok & (part == 'lotus')
    PINK = ramp_hex(['#8a4a5a', '#a45a6c', '#bc6e80', '#d08494', '#e09ca8', '#eab4bc', '#f2c8ce', '#f8dce0'])
    pet = lot & np.char.startswith(tname, 'petal')
    vf = T['vf']
    put(out, pet, PINK, tone * 0.7 + (vf - 0.7) * -3.0 + np.where(T['X'] % 3 == 0, -0.4, 0.0) + 0.6, 0.55)
    head = lot & (tname == 'seedhead')
    put(out, head, ramp_hex(['#6a6a1e', '#828428', '#9a9c34', '#b0b244', '#c4c656']), tone + 0.5, 0.5)
    holes = head & (N[..., 1] > 0.6) & (vnoise3(x * 400, y * 400, z * 400, 2) > 0.62)
    out[holes] = out[holes] * 0.6
    bud = lot & (tname == 'bud')
    put(out, bud, PINK, tone * 0.8 + (y - wy - 0.18) * 60 + 0.2, 0.5)
    budg = bud & (y < wy + 0.158)
    put(out, budg, PADC, tone + 0.4, 0.55)
    # stems and iris leaves: green with a midrib; the iris flowers purple with a yellow signal on each fall
    stem = ok & (part == 'stem')
    put(out, stem, PADC, tone + 0.3 + relief(T, 1.0, 4.0, 0.3, seed=2, low=0.2), 0.55)
    leaf = ok & (part == 'leaf')
    LEAF = ramp_hex(['#1a3018', '#223e1e', '#2a4c24', '#345a2a', '#3e6a32', '#4a7a3a', '#588a44', '#689a50'])
    mid = np.abs(T['lx']) < 0.0012
    put(out, leaf, LEAF, tone + np.where(mid, 0.8, 0.0) + strands(T, L=(5, 10), p_dark=0.2, p_light=0.15, seed=4) * 0.5 + 0.2, 0.55)
    tip = leaf & (T['vf'] > 0.93)
    out[tip] = out[tip] * 0.85 + hx('#8a7a3a') * 0.15
    iris = ok & (part == 'iris')
    PUR = ramp_hex(['#24143a', '#30184c', '#3e2060', '#4c2a74', '#5c3688', '#6e449a', '#8258ac', '#966ebc', '#aa86cc'])
    put(out, iris, PUR, tone * 0.8 + np.where(T['X'] % 4 == 0, -0.6, 0.0) + 0.3, 0.55)
    sig = iris & np.char.startswith(tname, 'iris_fall') & (T['vf'] > 0.2) & (T['vf'] < 0.55) & (np.abs(T['lx']) < 0.003)
    out[sig] = hx('#e8c440')
    return to_u8(out)


# ------------------------------------------------------------------ the aquarium
TANK = dict(w=0.9, d=0.36, y0=0.5, h=0.5, trim=0.026, water=0.94, gravel_back=0.075, gravel_front=0.036)


def box_tube(name, x0, x1, yc, zc, hz, hy, part, bev=0.12, dens=1.0, cap='flat', axis='x'):
    """A chamfered box run along x (or y / z) between x0 and x1: half-depth hz, half-height hy at (yc, zc)."""
    if axis == 'x':
        rs = [ring((x0, yc, zc), bsec(hz, hz, hy, hy, bev=bev, mid=False), t=(1, 0, 0)), ring((x1, yc, zc), bsec(hz, hz, hy, hy, bev=bev, mid=False), t=(1, 0, 0))]
        return Tube(name, rs, part=part, ref=(0, 1, 0), cap0=cap, cap1=cap, dens=dens, flipx=False)
    if axis == 'y':
        # (here x0 / x1 are the heights, yc / zc the box's x / z, hz / hy its half-depth (z) / half-width (x))
        rs = [ring((yc, x0, zc), bsec(hy, hy, hz, hz, bev=bev, mid=False), up=(0, 0, 1), t=(0, 1, 0)),
              ring((yc, x1, zc), bsec(hy, hy, hz, hz, bev=bev, mid=False), up=(0, 0, 1), t=(0, 1, 0))]
        return Tube(name, rs, part=part, ref=(0, 0, 1), cap0=cap, cap1=cap, dens=dens, flipx=False)
    # z: x0 / x1 are z ends, yc the height, zc the x; hz half-width (x), hy half-height
    rs = [ring((zc, yc, x0), bsec(hz, hz, hy, hy, bev=bev, mid=False), t=(0, 0, 1)), ring((zc, yc, x1), bsec(hz, hz, hy, hy, bev=bev, mid=False), t=(0, 0, 1))]
    return Tube(name, rs, part=part, ref=(0, 1, 0), cap0=cap, cap1=cap, dens=dens, flipx=False)


def aquarium():
    M = Model()
    rng = np.random.default_rng(11)
    # the stand: carcass, plinth, top board overhanging, two frame-and-panel doors with brass knobs
    M.add(box_tube('carcass', -0.49, 0.49, 0.262, 0.0, 0.205, 0.212, 'wood', bev=0.04))
    M.add(box_tube('plinth', -0.475, 0.475, 0.026, -0.006, 0.19, 0.026, 'wood', bev=0.1))
    M.add(box_tube('topboard', -0.505, 0.505, 0.4875, 0.0, 0.222, 0.0125, 'wood', bev=0.35))
    fz = 0.205
    for s, (xa, xb) in enumerate([(-0.47, -0.008), (0.008, 0.47)]):
        # stiles (up the sides), rails (top and bottom), the panel set back between them
        for j, xx in enumerate((xa + 0.026, xb - 0.026)):
            M.add(box_tube('stile%d_%d' % (s, j), 0.075, 0.455, xx, fz + 0.009, 0.009, 0.026, 'wood', bev=0.25, axis='y'))
        for j, yy in enumerate((0.1, 0.43)):
            M.add(box_tube('rail%d_%d' % (s, j), xa + 0.05, xb - 0.05, yy, fz + 0.009, 0.009, 0.025, 'wood', bev=0.25))
        M.add(box_tube('panel%d' % s, xa + 0.05, xb - 0.05, 0.265, fz + 0.004, 0.005, 0.141, 'wood', bev=0.3))
        kx = xb - 0.06 if s == 0 else xa + 0.06
        M.add(stalk('knob%d' % s, [(kx, 0.33, fz + 0.016), (kx, 0.33, fz + 0.026), (kx, 0.33, fz + 0.034), (kx, 0.33, fz + 0.04)],
                    [0.006, 0.0045, 0.009, 0.007], 'brass', dens=2.5))
    # the tank's black trims: a bottom frame on the top board and a top frame under the hood, the four corner seams
    w, d, y0, h, tr = TANK['w'], TANK['d'], TANK['y0'], TANK['h'], TANK['trim']
    for nm, yy in (('trim_bot', y0 + tr / 2), ('trim_top', y0 + h - tr / 2)):
        M.add(box_tube(nm + '_f', -w / 2, w / 2, yy, d / 2 - 0.006, 0.008, tr / 2, 'trim', bev=0.3))
        M.add(box_tube(nm + '_b', -w / 2, w / 2, yy, -d / 2 + 0.006, 0.008, tr / 2, 'trim', bev=0.3))
        M.add(box_tube(nm + '_l', -d / 2 + 0.014, d / 2 - 0.014, yy, -w / 2 + 0.006, 0.008, tr / 2, 'trim', bev=0.3, axis='z'))
        M.add(box_tube(nm + '_r', -d / 2 + 0.014, d / 2 - 0.014, yy, w / 2 - 0.006, 0.008, tr / 2, 'trim', bev=0.3, axis='z'))
    # a dark backing sheet on the back glass (the fish and plants read against it, not the room)
    M.add(box_tube('backing', -w / 2 + 0.012, w / 2 - 0.012, y0 + h / 2, -d / 2 + 0.003, 0.0015, h / 2 - tr * 0.8, 'backing', bev=0.1))
    # the hood: a low black lid with the lamp housing along its back, a vent grille on top
    M.add(box_tube('hood', -w / 2 - 0.004, w / 2 + 0.004, y0 + h + 0.018, 0.0, d / 2 + 0.004, 0.018, 'hood', bev=0.4))
    M.add(box_tube('lamp', -w / 2 + 0.02, w / 2 - 0.02, y0 + h + 0.046, -0.045, 0.07, 0.012, 'hood', bev=0.45))
    # the gravel bed: lofted across the tank (rings along x), sloping up toward the back, a little hollow in front
    gb, gf = TANK['gravel_back'], TANK['gravel_front']
    rs = []
    iw, idp = w / 2 - 0.012, d / 2 - 0.012
    for x in np.linspace(-iw, iw, 19):
        top = []
        for zz in np.linspace(-idp, idp, 9):
            t = (idp - zz) / (2 * idp)
            hh = gf + (gb - gf) * t ** 1.3 + 0.006 * np.sin(x * 11 + zz * 7) + (-0.008 * np.exp(-((x - 0.12) ** 2 + (zz - 0.08) ** 2) / 0.006))
            top.append((zz, y0 + tr * 0.4 + hh))
        # the section in (s = -z, u = y) about (x, y0, 0): the bottom centre, up the back, over the top to the front, down
        loop = [(0.0, 0.002), (idp, 0.002)] + [(-zz, u - y0) for zz, u in top] + [(-idp, 0.002)]
        rs.append(ring((x, y0, 0.0), loop=loop, up=(0, 1, 0), t=(1, 0, 0)))
    M.add(Tube('gravel', rs, part='gravel', ref=(0, 1, 0), cap0='flat', cap1='flat', dens=3.2, flipx=False))
    gy = lambda x, zz: y0 + tr * 0.4 + gf + (gb - gf) * ((idp - zz) / (2 * idp)) ** 1.3
    # stones and driftwood
    for i, (sx, sz, s, hgt, yaw) in enumerate([(-0.28, -0.08, 0.13, 0.085, 0.4), (-0.18, -0.11, 0.08, 0.06, 1.9), (0.3, -0.1, 0.1, 0.07, 2.6), (0.05, 0.05, 0.05, 0.03, 0.9)]):
        M.add(rock('tstone%d' % i, (sx, gy(sx, sz), sz), (s, s * 0.7, hgt), yaw, 500 + i, 'tstone', dens=2.0, sink=0.3))
    dw = [np.array(p) for p in [(-0.05, gy(-0.05, -0.06) - 0.005, -0.06), (0.06, gy(0.06, -0.05) + 0.02, -0.05), (0.16, gy(0.16, -0.08) + 0.06, -0.08), (0.2, gy(0.2, -0.1) + 0.13, -0.1)]]
    M.add(stalk('drift0', dw, [0.016, 0.013, 0.01, 0.006], 'drift', dens=2.0))
    M.add(stalk('drift1', [dw[1], dw[1] + (0.03, 0.05, 0.03), dw[1] + (0.045, 0.1, 0.05)], [0.008, 0.006, 0.0035], 'drift', dens=2.0))
    M.add(stalk('drift2', [dw[0] + (0.02, 0.003, 0), dw[0] + (-0.05, 0.02, 0.04), dw[0] + (-0.09, 0.03, 0.07)], [0.009, 0.007, 0.004], 'drift', dens=2.0))
    # eelgrass (vallisneria): long ribbons from a clump at the back left, bending over at the surface
    vx, vz = -0.33, -0.12
    wl = TANK['water']
    for i in range(14):
        a = rng.random() * TAU
        b = np.array([vx + np.cos(a) * rng.random() * 0.05, gy(vx, vz) - 0.004, vz + np.sin(a) * rng.random() * 0.04])
        L = 0.25 + rng.random() * 0.15
        lean = np.array([np.cos(a) * 0.2 + 0.15, 1, np.sin(a) * 0.15])
        lean = nrm(lean)
        pts = []
        for t in np.linspace(0, 1, 6):
            p = b + lean * L * t + np.array([np.sin(t * 3 + i) * 0.012, 0, np.cos(t * 2.5 + i) * 0.01])
            p[1] = min(p[1], wl - 0.01 - i * 0.0008)
            pts.append(p)
        side = nrm(np.cross(lean, np.array([np.cos(a + 1.5), 0, np.sin(a + 1.5)])))
        M.add(blade('vallis%d' % i, pts, [0.003, 0.0042, 0.0042, 0.004, 0.0036, 0.0015], 0.0008, tuple(side), 'plant', dens=2.0))
    # an anubias: broad leaves on short stalks from a rhizome on the right-hand stone
    ax_, az_ = 0.3, -0.1
    ab = np.array([ax_, gy(ax_, az_) + 0.05, az_])
    for i in range(7):
        a = i * TAU / 7 + rng.random() * 0.4
        d = np.array([np.cos(a), 0, np.sin(a)])
        p0 = ab + d * 0.008
        p1 = ab + d * 0.03 + (0, 0.03 + rng.random() * 0.02, 0)
        M.add(stalk('anub_stalk%d' % i, [p0, p1], [0.0025, 0.002], 'plant', dens=2.0))
        tipd = nrm(d + np.array([0, 0.5, 0]))
        q = [p1, p1 + tipd * 0.02, p1 + tipd * 0.045, p1 + tipd * 0.06]
        M.add(blade('anub_leaf%d' % i, q, [0.006, 0.016, 0.014, 0.005], 0.0012, tuple(nrm(np.cross(tipd, np.cross((0, 1, 0), tipd)) + np.array([0, 0.6, 0]))), 'plant', dens=2.2, cup=0.15))
    # a marimo moss ball on the gravel at the front
    mx, mz = -0.1, 0.09
    my = gy(mx, mz) + 0.02
    rs = [ring((mx, my - 0.021, mz), loop=loop_poly(0.008, 0.008, 10, rng, jit=0.05), t=(0, 1, 0), up=(0, 0, 1))]
    for yy, rr in ((-0.014, 0.017), (0.0, 0.022), (0.014, 0.017)):
        rs.append(ring((mx, my + yy, mz), loop=loop_poly(rr, rr, 10, rng, jit=0.08), t=(0, 1, 0), up=(0, 0, 1)))
    M.add(Tube('marimo', rs, part='marimo', ref=(0, 0, 1), cap0='flat', cap1=('dome', 0.007), dens=2.5, flipx=False))
    G = M.build(atlas=(2048, 2048), dens=520, parts=['wood', 'brass', 'trim', 'hood', 'gravel', 'tstone', 'drift', 'plant', 'marimo', 'backing'])
    tex = paint_tank(G)
    extras = {'tank': {k: float(v) for k, v in TANK.items()}, 'gravelY': [float(gf), float(gb)], 'inner': [float(iw), float(idp)]}
    return G, tex, extras


WOOD = ['#1e120c', '#26170e', '#2e1c12', '#382215', '#422918', '#4c301c', '#583822', '#644028', '#704a30', '#7c5438']


def paint_tank(G):
    T = fields(G)
    H, W = T['H'], T['W']
    out = np.zeros((H, W, 3), np.float32)
    names = np.array([t.name for t in G['tubes']]); tname = names[T['tube']]
    part = np.array(G['parts'])[T['part']]
    ok, P, N = T['ok'], T['P'], T['N']
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    S = spheres_of(G['tubes'], skip=('wood', 'trim', 'hood', 'gravel'))
    tone = form(T, k=1.0) - 1.0 * ao(T, S) - under(T, 0.5)
    # the stand: dark-stained wood, the grain running along each board (along x on the carcass, rails and panels,
    # up the stiles; the side panels' grain upright), varnished: lit edges a step brighter
    wood = ok & (part == 'wood')
    up_ = np.char.startswith(tname, 'stile') | ((tname == 'carcass') & (np.abs(N[..., 0]) > 0.7))
    a1 = np.where(up_, x * 0.0 + z, y)            # across the grain
    a2 = np.where(up_, y, x)                      # along it
    a3 = np.where(up_, x, z)
    wob = vnoise3(a1 * 18, a2 * 2.2, a3 * 18, 4) * 7 + vnoise3(a1 * 60, a2 * 6, a3 * 60, 5) * 1.5
    gr = np.sin((a1 * 260 + a3 * 90 + wob) * 1.0)
    grain = np.where(gr > 0.82, -1.1, np.where(gr > 0.55, -0.45, 0.0)) + (vnoise3(a1 * 8, a2 * 1.2, a3 * 8, 6) - 0.5) * 1.4
    edge = np.clip(1 - np.abs(np.abs(N[..., 1]) - 0.7) * 3, 0, 1) * 0.6
    put(out, wood, ramp_hex(WOOD), tone * 1.2 + grain + edge * 0.8 + 0.4, 0.5)
    # (the gap round each door panel, the floor shadow under the plinth)
    seam = wood & np.char.startswith(tname, 'panel') & (np.abs(N[..., 2]) < 0.6)
    out[seam] = out[seam] * 0.6
    brass = ok & (part == 'brass')
    put(out, brass, ramp_hex(['#3a2a10', '#5a4218', '#7a5c22', '#9a7830', '#ba9442', '#d6b05a', '#ecca7a', '#f6e0a6']), form(T, k=2.2) + 0.6, 0.5)
    # black plastic: trims and hood, soft-lit bevels, fine scuffs along the edges, the hood's vent slots
    PL = ramp_hex(['#08090a', '#0e0f11', '#141518', '#1b1c20', '#24262a', '#2e3035', '#3a3c42', '#484a50'])
    pl = ok & np.isin(part, ['trim', 'hood'])
    put(out, pl, PL, form(T, k=1.6) + relief(T, 3.0, 9.0, 0.2, seed=3, low=0.2) - 0.2, 0.4)
    vent = pl & (tname == 'hood') & (N[..., 1] > 0.9) & (z > 0.02) & (z < 0.15) & (np.abs(x) < 0.3) & ((np.round(x * 400) % 6) < 2)
    out[vent] = PL[0]
    # gravel: natural river gravel (tan, grey, brown, a few pale ones), each stone lit on its upper side
    gv = ok & (part == 'gravel')
    out[gv] = hx('#2a241e')
    top = gv & (N[..., 1] > 0.3)
    pebble_paint(out, top, P, 0.0105, 33, 0.3 + tone * 0.3, vary=0.35, lit=1.5)
    sides = gv & ~top
    pebble_paint(out, sides, P, 0.0105, 34, tone * 0.3, axes=(0, 1), vary=0.35, lit=1.5)
    # stones: dark slate-grey with lighter edges
    tst = ok & (part == 'tstone')
    put(out, tst, ramp_hex(['#1e2024', '#282a2e', '#323438', '#3e4044', '#4a4c50', '#58595c', '#66676a', '#76777a']),
        tone * 1.3 + (vnoise3(x * 30, y * 30, z * 30, 3) - 0.5) * 2 + relief(T, 1.4, 1.4, 0.4, seed=4, low=0.3) + 0.3, 0.5)
    # driftwood: grey-brown, the grain along each branch, darker in the cracks
    dr = ok & (part == 'drift')
    put(out, dr, ramp_hex(['#241a12', '#30241a', '#3e3022', '#4c3c2c', '#5c4a38', '#6c5a46', '#7c6a56']),
        tone + strands(T, L=(6, 14), p_dark=0.35, p_light=0.2, seed=8) * 0.9 + 0.3, 0.5)
    # plants: eelgrass ribbons (pale green, translucent edges), anubias (dark, glossy, a pale midrib)
    pm = ok & (part == 'plant')
    VAL = ramp_hex(['#1e3a14', '#28481a', '#325820', '#3e6828', '#4c7830', '#5a883a', '#6a9844', '#7ca852'])
    val = pm & np.char.startswith(tname, 'vallis')
    put(out, val, VAL, tone * 0.8 + np.where(np.abs(T['lx']) < 0.0006, 0.6, 0.0) + strands(T, L=(5, 12), p_dark=0.15, p_light=0.1, seed=6) * 0.4 + 0.5, 0.5)
    an = pm & ~val
    ANU = ramp_hex(['#0e2210', '#142c14', '#1a3818', '#22441e', '#2a5224', '#34602c', '#407036'])
    put(out, an, ANU, tone + np.where(np.abs(T['lx']) < 0.0009, 0.9, 0.0) + 0.3, 0.5)
    mar = ok & (part == 'marimo')
    put(out, mar, ramp_hex(['#14280e', '#1c3412', '#244218', '#2e501e', '#3a5e26', '#486e30']),
        tone + relief(T, 1.0, 1.0, 1.1, seed=7, low=0.3) + strands(T, L=(2, 3), p_dark=0.3, p_light=0.3, seed=2) * 0.6 + 0.3, 0.5)
    # the backing: deep blue-green, darker toward the bottom in a few soft steps
    bk = ok & (part == 'backing')
    put(out, bk, ramp_hex(['#06100f', '#081614', '#0b1c1a', '#0e2422', '#122c2a', '#163432']), (y - 0.5) * 9 + relief(T, 4.0, 8.0, 0.25, seed=5, low=0.3) - 1.2, 0.5)
    return to_u8(out)


# ------------------------------------------------------------------ build
def build(kind, view=False):
    G, tex, extras = koi_pond() if kind == 'koi_pond' else aquarium()
    png = io.BytesIO(); Image.fromarray(tex).save(png, 'PNG', optimize=True)
    os.makedirs(OUT, exist_ok=True)
    mn, mx = G['P'].min(0), G['P'].max(0)
    extras.update(source='own low-poly build (art/lowpix/animals/blocky_fishtank.py)', tris=int(len(G['F'])), size=[float(v) for v in mx - mn])
    write_glb(os.path.join(OUT, f'{kind}.glb'), G['P'], G['N'], G['UV'], G['F'], png.getvalue(), name=kind, rough=0.8,
              extra={'_PART': (G['part'][:, None].astype(np.float32), 'SCALAR')}, extras=dict(extras, parts=G['parts']))
    print(kind, 'tris', len(G['F']), 'png', png.tell(), 'size', np.round(mx - mn, 3))
    if view: review(kind, G, tex)


def review(kind, G, tex):
    from view3 import render, sheet
    os.makedirs(ART, exist_ok=True)
    P, F, UV = G['P'], G['F'], G['UV']
    t = tex.astype(np.float32)
    tiles = [(render(P, F, UV, t, yaw=0.0, pitch=0.35), 'front'), (render(P, F, UV, t, yaw=0.7, pitch=0.6), '3/4 above'),
             (render(P, F, UV, t, yaw=2.6, pitch=0.3), 'back'), (Image.fromarray(tex).resize((400, 400), Image.NEAREST), 'atlas')]
    sheet(tiles, 2).save(os.path.join(ART, f'{kind}.png'))


if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if not x.startswith('--')] or ['koi_pond', 'aquarium']
    for k in a: build(k, view='--view' in sys.argv)
