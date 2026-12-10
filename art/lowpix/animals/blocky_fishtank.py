"""The fish's homes in the museum's decor catalogue, rebuilt as our own low-poly models (the owner's rule: no voxel
assets): the koi pond and the aquarium, built the same way as the blocky animals (lofted chamfered tubes, flat-shaded,
one hand-painted pixel-art atlas each). The water, the glass and the lamp's diffuser are real materials added in code
(src/animals/fishDecor.js), and the fish swim in them (art/lowpix/animals/blocky_fish.py).
  koi_pond  a raised garden pond (2 m): an earth-and-moss bank round a sunken basin of river pebbles and stones, granite
            rim boulders with moss on their tops and north sides, floating lily pads with a lotus in flower and a bud, a
            clump of hanashobu irises at the back, a granite yukimi-doro lantern on the crest with one leg in the water
  aquarium  a 90 cm tank on a dark-stained wooden stand (frame-and-panel doors, brass knobs, a plinth), black trims and
            silicone corner beads, a bed of natural river gravel sloping up to the back, stones and a rock pile, two
            pieces of driftwood with roots, a red ceramic taiko bridge, eelgrass, an anubias, stem plants and a marimo,
            a heater on suction cups, an internal filter, an air stone and its air line, the enamelled hood with its lamp,
            switch and cord
The extras' deco lists say where fishDecor.js puts the card plants (sedge, grass, moss, cattails, reeds, ferns, card
lily pads; hair grass, java fern and moss, the stem plants' leaves) and the bubbles.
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


def ngon(r, n=6, rot=0.0):
    """A regular n-gon section (bottom first, counter-clockwise; vertices at -90 deg + k * 360 / n)."""
    return [(np.cos(rot - np.pi / 2 + j * TAU / n) * r, np.sin(rot - np.pi / 2 + j * TAU / n) * r) for j in range(n)]


def rod(name, pts, r, part, n=6, dens=1.0, cap0='flat', cap1='flat', ref=(1, 0, 0), rot=0.0):
    """A lean n-sided rod along pts (radius per point): pipes, cables, posts, legs."""
    rs = [ring(np.asarray(p, float), loop=ngon(ri, n, rot)) for p, ri in zip(pts, r)]
    return Tube(name, rs, part=part, ref=ref, cap0=cap0, cap1=cap1, dens=dens, flipx=False)


def vprism(name, c, rings_, part, n=6, dens=1.0, cap0='flat', cap1='flat', rot=0.0):
    """An upright n-sided solid of revolution: rings_ = [(y, r), ...] (bottom up) about the vertical through c."""
    rs = [ring((c[0], y, c[2]), loop=ngon(r, n, rot), up=(0, 0, 1), t=(0, 1, 0)) for y, r in rings_]
    return Tube(name, rs, part=part, ref=(0, 0, 1), cap0=cap0, cap1=cap1, dens=dens, flipx=False)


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


BANK = [(0, 0), (0.15, 0), (0.128, 0.05), (0.094, 0.113), (0.052, 0.154), (0, 0.167), (-0.038, 0.164), (-0.066, 0.152),
        (-0.083, 0.112), (-0.094, 0.06), (-0.108, 0.03), (-0.112, 0.0)]
LANTERN_A = 5.35            # the yukimi-doro stands on the bank's crest here (back right), the irises at 4.4


def bank_y(x, z):
    """The ground's height over (x, z): the bank's surface (its section run outward from the ring's centre line), the
    basin's floor inside it, 0 beyond its foot."""
    a = np.arctan2(z, x)
    s = np.hypot(x, z) - (pond_r(a) + 0.04)
    ss, uu = [p[0] for p in BANK[1:]], [p[1] for p in BANK[1:]]
    return float(max(np.interp(s, ss[::-1], uu[::-1], left=0.0, right=0.0), POND['floor'] if s < 0 else 0.0))


def lantern(M, cx, cz, S=1.45):
    """A granite yukimi-doro (snow-viewing lantern) on the bank, one of its three splayed legs standing in the water:
    a hexagonal platform, the firebox (its windows and sun and moon cut-outs painted), the wide roof with curled-up
    corners, the jewel on top. Returns its feet."""
    g0 = bank_y(cx, cz)
    c = (cx, 0.0, cz)
    a_in = np.arctan2(-cz, -cx)                 # (toward the pond's middle)
    feet = []
    for k in range(3):
        a = a_in + k * TAU / 3
        d = np.array([np.cos(a), 0, np.sin(a)])
        sp = S * (1.33 if k == 0 else 1.0)
        fx, fz = cx + d[0] * 0.075 * sp, cz + d[2] * 0.075 * sp
        foot = bank_y(fx, fz) - 0.014
        pts = [np.array([cx, g0 + 0.122 * S, cz]) + d * 0.026 * S, np.array([cx, g0 + 0.085 * S, cz]) + d * 0.05 * sp,
               np.array([cx, g0 + 0.035 * S, cz]) + d * 0.068 * sp, np.array([fx, foot, fz])]
        M.add(rod('lantern_leg%d' % k, pts, [0.011 * S, 0.012 * S, 0.013 * S, 0.016 * S], 'lantern', n=6, dens=1.8, rot=a))
        feet.append((fx, foot + 0.014, fz))
    b = g0 + 0.118 * S
    M.add(vprism('lantern_deck', c, [(b, 0.048 * S), (b + 0.005 * S, 0.06 * S), (b + 0.02 * S, 0.06 * S), (b + 0.024 * S, 0.052 * S)], 'lantern', dens=1.8))
    M.add(vprism('lantern_box', c, [(b + 0.022 * S, 0.04 * S), (b + 0.094 * S, 0.04 * S)], 'lantern', dens=2.4))
    r0 = b + 0.092 * S
    M.add(vprism('lantern_roof', c, [(r0, 0.045 * S), (r0 - 0.006 * S, 0.12 * S), (r0 + 0.01 * S, 0.124 * S), (r0 + 0.02 * S, 0.11 * S), (r0 + 0.053 * S, 0.045 * S),
                                     (r0 + 0.06 * S, 0.03 * S)], 'lantern', dens=1.8))
    for j in range(6):
        a = -np.pi / 2 + j * TAU / 6
        d = np.array([np.cos(a), 0, np.sin(a)])
        p = np.array([cx, r0 + 0.004 * S, cz]) + d * 0.118 * S
        M.add(rod('lantern_curl%d' % j, [p, p + (d * 0.008 + (0, 0.012, 0)) * S, p + (d * 0.002 + (0, 0.02, 0)) * S], [0.008 * S, 0.007 * S, 0.0045 * S], 'lantern', n=5,
                  dens=1.8, cap1=('dome', 0.003 * S)))
    t = r0 + 0.06 * S
    M.add(vprism('lantern_jewel', c, [(t - 0.002 * S, 0.02 * S), (t + 0.006 * S, 0.026 * S), (t + 0.018 * S, 0.024 * S), (t + 0.028 * S, 0.012 * S), (t + 0.034 * S, 0.003 * S)],
                 'lantern', n=8, dens=2.0, cap1=('dome', 0.004 * S)))
    return feet


def koi_pond():
    M = Model()
    rng = np.random.default_rng(7)
    # the bank: an earth ring round the basin, lofted round in four quarters; its section (out from the ring's centre
    # line, up): the outer foot, the slope, the rounded top, the inner lip, the wall down to the basin's floor
    prof = BANK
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
    near = lambda a, b, w: abs(((a - b) + np.pi) % TAU - np.pi) < w
    tops = []                                   # (x, top y, z, size): the card moss and grass go on and between them
    for i in range(15):
        a = i * TAU / 15 + (rng.random() - 0.5) * 0.12
        if near(a, 4.4, 0.32): continue
        rr = pond_r(a) + 0.02 + rng.random() * 0.03
        s = 0.15 + rng.random() * 0.09
        sz = (s, s * (0.62 + rng.random() * 0.2), 0.08 + rng.random() * 0.07)
        yaw = a + np.pi / 2 + (rng.random() - 0.5) * 0.6
        if not near(a, LANTERN_A, 0.3):
            M.add(rock('stone%d' % k, (np.cos(a) * rr, 0.13, np.sin(a) * rr), sz, yaw, 100 + i, 'stone', dens=1.2))
            tops.append((np.cos(a) * rr, 0.13 + sz[2] * 0.72, np.sin(a) * rr, s))
            k += 1
        if rng.random() < 0.55:
            a2 = a + TAU / 30
            rr2 = pond_r(a2) + 0.09 + rng.random() * 0.03
            s2 = 0.07 + rng.random() * 0.04
            sz2 = (s2, s2 * 0.75, 0.05 + rng.random() * 0.03)
            yaw2 = rng.random() * TAU
            if near(a2, LANTERN_A, 0.32): continue
            M.add(rock('stone%d' % k, (np.cos(a2) * rr2, 0.15, np.sin(a2) * rr2), sz2, yaw2, 300 + i, 'stone', dens=1.2))
            tops.append((np.cos(a2) * rr2, 0.15 + sz2[2] * 0.72, np.sin(a2) * rr2, s2))
            k += 1
    # the stone lantern on the crest, a few small stones in the basin
    lx, lz = np.cos(LANTERN_A) * (pond_r(LANTERN_A) + 0.045), np.sin(LANTERN_A) * (pond_r(LANTERN_A) + 0.045)
    feet = lantern(M, lx, lz)
    for j, (a, f, s) in enumerate([(0.9, 0.55, 0.05), (2.4, 0.7, 0.04), (3.9, 0.45, 0.06), (5.7, 0.62, 0.035), (1.6, 0.3, 0.045)]):
        rr = pond_r(a) * f
        M.add(rock('bstone%d' % j, (np.cos(a) * rr, POND['floor'] - 0.004, np.sin(a) * rr), (s, s * 0.7, s * 0.45), a * 1.7, 700 + j, 'stone', n=7, dens=1.2, sink=0.35))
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
    G = M.build(atlas=(2048, 2048), dens=480, parts=['bank', 'basin', 'stone', 'pad', 'lotus', 'stem', 'leaf', 'iris', 'lantern'])
    tex = paint_pond(G, pads)
    # where the card plants go (src/animals/fishDecor.js builds them from the park's ground-cover kit): [x, y, z, turn,
    # scale]; sedge round the bank's foot, fine grass on the crest between the stones, moss cushions on the stones and
    # round the lantern's feet, cattails and reeds standing in the shallows, ferns by the lantern, card lily pads and
    # water lilies among the modelled ones
    r5 = lambda *v: [round(float(a), 4) for a in v]
    at = lambda a, ds: (np.cos(a) * (pond_r(a) + ds), np.sin(a) * (pond_r(a) + ds))
    deco = {k: [] for k in ('sedge', 'tuft', 'moss', 'cattail', 'reed', 'fern', 'pad', 'lily')}
    for j in range(16):
        a = j * TAU / 16 + 0.15
        x, z = at(a, 0.205)
        deco['sedge'].append(r5(x, 0.0, z, a * 2.3, 0.38 + 0.08 * (j % 3)))
    for j in range(11):
        a = j * TAU / 11 + 0.42
        if near(a, LANTERN_A, 0.28) or near(a, 4.4, 0.3): continue
        x, z = at(a, 0.075)
        deco['tuft'].append(r5(x, bank_y(x, z) - 0.006, z, a * 1.9, 0.3 + 0.05 * (j % 2)))
    for (x, ty, z, s) in tops[::2]:
        deco['moss'].append(r5(x, ty - 0.014, z, x * 40, 0.7 + s * 2))
    for (x, fy, z) in feet[1:]:
        deco['moss'].append(r5(x, fy - 0.01, z, x * 20, 0.9))
    x, z = at(3.3, -0.12); deco['cattail'].append(r5(x, POND['floor'], z, 0.4, 0.33))
    x, z = at(3.75, -0.1); deco['reed'].append(r5(x, POND['floor'], z, 1.1, 1.0))
    x, z = at(2.75, -0.11); deco['reed'].append(r5(x, POND['floor'], z, 2.2, 0.85))
    for da in (-0.22, 0.24):
        x, z = at(LANTERN_A + da, 0.17)
        deco['fern'].append(r5(x, bank_y(x, z) - 0.01, z, LANTERN_A + da, 0.34))
    for (x, z) in [(-0.22, -0.26), (0.0, 0.2), (0.3, -0.25)]:
        deco['pad'].append(r5(x, wy + 0.0026, z, x * 9 + z * 5, 1.0))
    for (x, z) in [(-0.2, -0.24), (0.31, -0.23)]:
        deco['lily'].append(r5(x, wy + 0.009, z, x * 7, 1.0))
    extras = {'pond': {k: float(v) for k, v in POND.items()}, 'pads': [[float(a) for a in p] for p in pads], 'deco': deco}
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
    # moss: cushions on the tops, creeping down the shaded north sides in tongues, thin in the cracks
    mn = vnoise3(x * 22, y * 22, z * 22, 19)
    smoss = st & (((N[..., 1] > 0.7 - jg * 0.12) & (mn > 0.46)) | ((N[..., 1] > 0.1) & (N[..., 2] < -0.3) & (mn > 0.4 + (0.22 - y) * 2)))
    put(out, smoss, Mo, tone + tuft * 0.7 - 0.1, 0.6)
    medge = st & ~smoss & (N[..., 1] > 0.4) & (mn > 0.4) & (mn <= 0.46)
    out[medge] = out[medge] * 0.7 + Mo[3] * 0.3
    # the lantern: weathered granite (the same stone, darker and greyer with age), rain streaks under the roof's edge,
    # pale lichen rosettes, moss on the roof and the platform; the firebox's openings deep black, its sun and moon
    # cut-outs shadowed
    la = ok & (part == 'lantern')
    lpatch = (vnoise3(x * 18, y * 18, z * 18, 41) - 0.5) * 1.8 + relief(T, 1.2, 1.2, 0.45, seed=44, low=0.35)
    streak = np.where(vnoise3(x * 160, y * 6, z * 160, 43) > 0.6, -0.55, 0.0)
    put(out, la, G_, tone * 1.25 + lpatch * 0.7 + streak - 0.35, 0.5)
    lich = la & (vnoise3(x * 60, y * 60, z * 60, 45) > 0.68)
    out[lich] = out[lich] * 0.45 + hx('#b8b89a') * 0.55
    lmn = vnoise3(x * 34, y * 34, z * 34, 47)
    lmoss = la & (N[..., 1] > 0.55) & (lmn > 0.56)
    put(out, lmoss, Mo, tone + tuft * 0.7 - 0.5, 0.6)
    ledge = la & ~lmoss & (N[..., 1] > 0.4) & (lmn > 0.5)
    out[ledge] = out[ledge] * 0.75 + Mo[2] * 0.25
    box = la & (tname == 'lantern_box') & (np.abs(N[..., 1]) < 0.5)
    lcx, lcz = np.cos(LANTERN_A) * (pond_r(LANTERN_A) + 0.045), np.sin(LANTERN_A) * (pond_r(LANTERN_A) + 0.045)
    fa = np.arctan2(z - lcz, x - lcx)                       # (each face's own index from its centre angle)
    face = np.round((fa + np.pi / 3) / (np.pi / 3)).astype(int) % 6
    fc = face * (np.pi / 3) - np.pi / 3
    hor = -(x - lcx) * np.sin(fc) + (z - lcz) * np.cos(fc)  # across the face, m
    yb = y - y[box].min() if box.any() else y
    LS = 1.45                                               # (the lantern's scale)
    hor, vy = hor / LS, ((yb - 0.036 * LS) if box.any() else yb) / LS
    win = box & np.isin(face, [1, 4]) & (np.abs(hor) < 0.012) & (np.abs(vy) < 0.022)
    out[win] = hx('#08080a')
    sun = box & np.isin(face, [2, 5]) & (np.hypot(hor, vy) < 0.011)
    out[sun] = hx('#0e0e10')
    moon = box & np.isin(face, [0, 3]) & (np.hypot(hor, vy) < 0.012) & (np.hypot(hor - 0.006, vy + 0.002) > 0.01)
    out[moon] = hx('#0e0e10')
    rim = box & ~(win | sun | moon) & ((np.abs(np.abs(hor) - 0.014) < 0.002) & np.isin(face, [1, 4]) & (np.abs(vy) < 0.025))
    out[rim] = out[rim] * 0.7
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
    # the hood: a low enamelled steel lid (a square front lip for the lamp's lens) with the lamp housing along its back,
    # a vent grille on top
    M.add(box_tube('hood', -w / 2 - 0.004, w / 2 + 0.004, y0 + h + 0.018, 0.0, d / 2 + 0.004, 0.018, 'hood', bev=0.14))
    M.add(box_tube('lamp', -w / 2 + 0.02, w / 2 - 0.02, y0 + h + 0.046, -0.045, 0.07, 0.012, 'hood', bev=0.45))
    # (the lamp's rocker switch on the lid, its cord down the back to the stand)
    M.add(box_tube('hood_switch', w / 2 - 0.085, w / 2 - 0.06, y0 + h + 0.039, 0.115, 0.009, 0.004, 'plastic', bev=0.4))
    M.add(rod('lamp_cord', [(w / 2 - 0.03, y0 + h + 0.046, -0.1), (w / 2 - 0.02, y0 + h + 0.03, -d / 2 - 0.012), (w / 2 - 0.015, y0 + h * 0.5, -d / 2 - 0.016),
                            (w / 2 - 0.01, y0 + 0.004, -d / 2 - 0.018)], [0.003, 0.003, 0.003, 0.003], 'plastic', n=5, dens=1.5))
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
    gyt = lambda x, zz: gy(x, zz) + 0.006 * np.sin(x * 11 + zz * 7) - 0.008 * np.exp(-((x - 0.12) ** 2 + (zz - 0.08) ** 2) / 0.006)
    # (the driftwood's roots running into the gravel, a branch up from its high end, a second small piece lying in front)
    M.add(stalk('drift3', [dw[0] + (0.004, 0.003, -0.004), dw[0] + (0.0, -0.004, -0.045), dw[0] + (0.022, -0.012, -0.075)], [0.008, 0.006, 0.0035], 'drift', dens=2.0))
    M.add(stalk('drift4', [dw[2] + (0.0, 0.0, 0.0), dw[2] + (-0.02, 0.055, -0.012), dw[2] + (-0.05, 0.1, -0.026)], [0.006, 0.0045, 0.0025], 'drift', dens=2.0))
    M.add(stalk('drift5', [dw[1] + (0.012, -0.01, 0.004), dw[1] + (0.05, -0.022, 0.03), dw[1] + (0.08, -0.03, 0.035)], [0.006, 0.0045, 0.003], 'drift', dens=2.0))
    d6 = [np.array(p) for p in [(-0.225, gyt(-0.225, -0.02) - 0.004, -0.02), (-0.17, gyt(-0.17, 0.0) + 0.004, 0.0), (-0.125, gyt(-0.125, 0.02) + 0.002, 0.024)]]
    M.add(stalk('drift6', d6, [0.0095, 0.008, 0.005], 'drift', dens=2.0))
    M.add(stalk('drift7', [d6[1], d6[1] + (0.01, 0.03, -0.012), d6[1] + (0.004, 0.055, -0.02)], [0.0045, 0.0035, 0.002], 'drift', dens=2.0))
    # a rock pile at the front left (one stone resting on two), small stones scattered over the gravel
    for i, (sx, sz, s, hgt, yaw, lift, sk) in enumerate([(-0.315, 0.07, 0.09, 0.05, 0.3, 0.0, 0.3), (-0.255, 0.105, 0.06, 0.035, 1.4, 0.0, 0.3),
                                                         (-0.3, 0.08, 0.062, 0.032, 2.1, 0.027, 0.15), (-0.2, 0.03, 0.03, 0.016, 0.5, 0.0, 0.3),
                                                         (0.35, 0.05, 0.035, 0.018, 1.1, 0.0, 0.3), (-0.02, -0.02, 0.028, 0.015, 2.4, 0.0, 0.3),
                                                         (-0.37, -0.03, 0.032, 0.017, 0.8, 0.0, 0.3), (0.115, -0.135, 0.03, 0.017, 1.9, 0.0, 0.3)]):
        M.add(rock('tstone%d' % (4 + i), (sx, gyt(sx, sz) + lift, sz), (s, s * 0.72, hgt), yaw, 520 + i, 'tstone', n=8 if s > 0.05 else 6, dens=2.0, sink=sk))
    # a red ceramic taiko bridge on the gravel at the front right: the arched deck, a rail each side on its posts,
    # bronze giboshi on the end posts
    bxc, bzc, span, bh, bw = 0.22, 0.035, 0.15, 0.048, 0.02
    by = gyt(bxc, bzc) - 0.004
    us = np.linspace(-1, 1, 11)
    arch = lambda u: np.array([bxc + u * span / 2, by + bh * (1 - u * u) ** 0.85, bzc])
    rs = []
    for u in us:
        tg = nrm(arch(min(u + 0.01, 1)) - arch(max(u - 0.01, -1)))
        rs.append(ring(arch(u), bsec(0.0035, 0.0035, bw, bw, bev=0.3, mid=False, m=2), t=tg))
    M.add(Tube('bridge_deck', rs, part='ceramic', ref=(0, 0, 1), cap0='flat', cap1='flat', dens=2.6, flipx=False))
    nrmA = lambda u: nrm(np.cross(np.array([0, 0, 1.0]), nrm(arch(min(u + 0.01, 1)) - arch(max(u - 0.01, -1)))))
    for sd in (-1, 1):
        rail = [arch(u) + nrmA(u) * 0.019 + (0, 0, sd * (bw - 0.002)) for u in us[1:-1]]
        M.add(rod('bridge_rail%d' % (sd > 0), rail, [0.0022] * len(rail), 'ceramic', n=5, dens=2.6, ref=(0, 0, 1)))
        for j, u in enumerate((-0.8, -0.4, 0.0, 0.4, 0.8)):
            b0 = arch(u) + nrmA(u) * 0.003 + (0, 0, sd * (bw - 0.002))
            t0 = arch(u) + nrmA(u) * 0.019 + (0, 0, sd * (bw - 0.002))
            M.add(rod('bridge_post%d_%d' % (sd > 0, j), [b0, t0], [0.0024, 0.0024], 'ceramic', n=4, dens=2.6, ref=(0, 0, 1)))
            if abs(u) > 0.7:
                M.add(rod('giboshi%d_%d' % (sd > 0, j), [t0, t0 + (0, 0.004, 0), t0 + (0, 0.008, 0), t0 + (0, 0.012, 0)], [0.0032, 0.0042, 0.0026, 0.0006],
                          'ceramic', n=6, dens=2.6, ref=(0, 0, 1)))
    # the heater: a glass tube on two suction cups in the back right corner, its black cap above the water, the cable
    # running up under the hood
    hx_, hz_ = 0.395, -d / 2 + 0.026
    M.add(rod('heater_glass', [(hx_, 0.63, hz_), (hx_, 0.638, hz_), (hx_, 0.925, hz_)], [0.005, 0.0085, 0.0085], 'heater', n=8, dens=2.6, cap0=('dome', 0.004)))
    M.add(rod('heater_cap', [(hx_, 0.918, hz_), (hx_, 0.925, hz_), (hx_, 0.962, hz_), (hx_, 0.968, hz_)], [0.0095, 0.011, 0.011, 0.0085], 'plastic', n=8, dens=2.6))
    M.add(rod('heater_cable', [(hx_, 0.966, hz_), (hx_, 0.978, hz_ - 0.006), (hx_ - 0.01, 0.986, -d / 2 + 0.01)], [0.0026, 0.0026, 0.0026], 'plastic', n=5, dens=2.0))
    for j, yy in enumerate((0.69, 0.87)):
        M.add(rod('heater_cup%d' % j, [(hx_, yy, -d / 2 + 0.0045), (hx_, yy, -d / 2 + 0.008), (hx_, yy, -d / 2 + 0.017)], [0.009, 0.006, 0.0028], 'plastic', n=8,
                  dens=2.4, ref=(0, 1, 0)))
        M.add(rod('heater_clip%d' % j, [(hx_, yy - 0.004, hz_), (hx_, yy + 0.004, hz_)], [0.0105, 0.0105], 'plastic', n=8, dens=2.4))
    # an internal power filter in the back left corner: a slotted body on suction cups, the motor head, the outlet
    # nozzle just under the surface, the venturi air line up under the hood
    fx_, fz_ = -0.395, -d / 2 + 0.031
    M.add(box_tube('filter_body', 0.625, 0.885, fx_, fz_, 0.0165, 0.027, 'plastic', bev=0.3, axis='y'))
    M.add(box_tube('filter_head', 0.885, 0.928, fx_, fz_, 0.019, 0.029, 'plastic', bev=0.35, axis='y'))
    M.add(rod('filter_out', [(fx_ + 0.027, 0.912, fz_ + 0.004), (fx_ + 0.042, 0.914, fz_ + 0.006), (fx_ + 0.046, 0.914, fz_ + 0.006)], [0.0065, 0.006, 0.0075], 'plastic',
              n=6, dens=2.4, ref=(0, 1, 0)))
    M.add(rod('filter_air', [(fx_ - 0.012, 0.927, fz_ - 0.006), (fx_ - 0.012, 0.96, fz_ - 0.008), (fx_ - 0.012, 0.986, -d / 2 + 0.008)], [0.0028, 0.0028, 0.0028], 'plastic', n=5, dens=2.0))
    for j, yy in enumerate((0.7, 0.84)):
        M.add(rod('filter_cup%d' % j, [(fx_, yy, -d / 2 + 0.0045), (fx_, yy, -d / 2 + 0.008), (fx_, yy, fz_ - 0.0155)], [0.009, 0.006, 0.0035], 'plastic', n=8,
                  dens=2.4, ref=(0, 1, 0)))
    # the air stone (a porous cylinder half in the gravel at the back) and its air line up the back glass
    ax0, az0 = -0.09, -0.145
    ay0 = gyt(ax0, az0) + 0.006
    M.add(rod('airstone', [(ax0 - 0.016, ay0, az0), (ax0 - 0.014, ay0, az0), (ax0 + 0.014, ay0, az0), (ax0 + 0.016, ay0, az0)], [0.009, 0.011, 0.011, 0.009], 'airstone',
              n=8, dens=3.0, ref=(0, 1, 0)))
    M.add(rod('airline', [(ax0 - 0.016, ay0, az0), (ax0 - 0.026, ay0 + 0.004, az0 - 0.012), (ax0 - 0.03, ay0 + 0.03, -d / 2 + 0.0075), (ax0 - 0.03, 0.986, -d / 2 + 0.0075)],
              [0.0026, 0.0026, 0.0026, 0.0026], 'plastic', n=5, dens=2.0))
    # silicone beads up the four inside corners of the glass
    for j, (sx, sz) in enumerate([(-1, -1), (1, -1), (1, 1), (-1, 1)]):
        cxx, czz = sx * (w / 2 - 0.0062), sz * (d / 2 - 0.0062)
        M.add(rod('seam%d' % j, [(cxx, y0 + tr, czz), (cxx, y0 + h - tr, czz)], [0.0032, 0.0032], 'trim', n=4, rot=np.pi / 4, dens=1.0))
    # stem plants (3D stems; fishDecor.js hangs card foliage on them) behind the driftwood
    stems = []
    for j in range(7):
        sx = 0.02 + j * 0.032 + rng.random() * 0.01
        sz = -0.15 + rng.random() * 0.018
        b = np.array([sx, gyt(sx, sz) - 0.004, sz])
        hh = 0.17 + rng.random() * 0.12
        top = b + (np.sin(j * 1.7) * 0.012, hh, np.cos(j * 2.3) * 0.008)
        M.add(rod('stem%d' % j, [b, b + (top - b) * 0.5 + (0.004, 0, 0), top], [0.0016, 0.0015, 0.0012], 'plant', n=4, dens=2.0, cap1=('dome', 0.002)))
        stems.append([float(v) for v in b] + [float(hh)] + [float(v) for v in top])
    # eelgrass (vallisneria): long ribbons from a clump at the back left, bending over at the surface
    vx, vz = -0.3, -0.115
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
    my = gyt(mx, mz) + 0.018
    rs = [ring((mx, my - 0.021, mz), loop=loop_poly(0.008, 0.008, 10, rng, jit=0.05), t=(0, 1, 0), up=(0, 0, 1))]
    for yy, rr in ((-0.014, 0.017), (0.0, 0.022), (0.014, 0.017)):
        rs.append(ring((mx, my + yy, mz), loop=loop_poly(rr, rr, 10, rng, jit=0.08), t=(0, 1, 0), up=(0, 0, 1)))
    M.add(Tube('marimo', rs, part='marimo', ref=(0, 0, 1), cap0='flat', cap1=('dome', 0.007), dens=2.5, flipx=False))
    G = M.build(atlas=(2048, 2048), dens=520, parts=['wood', 'brass', 'trim', 'hood', 'gravel', 'tstone', 'drift', 'plant', 'marimo', 'backing',
                                                    'ceramic', 'heater', 'plastic', 'airstone'])
    tex = paint_tank(G)
    # where the card plants and the bubbles go (src/animals/fishDecor.js): a carpet of hair grass in three patches
    # along the front, java fern and java moss tied onto the driftwood and a stone, the stem plants' leaf cards, the air
    # stone's bubble column and the filter's outlet
    r5 = lambda *v: [round(float(a), 4) for a in v]
    deco = {'carpet': [], 'fern': [], 'moss': [], 'stems': stems}
    crng = np.random.default_rng(5)
    for (x0, x1, z0, z1, n) in [(-0.41, -0.21, 0.02, 0.15, 9), (-0.07, 0.11, -0.005, 0.085, 6), (0.31, 0.41, -0.03, 0.15, 6)]:
        for j in range(n):
            x, z = x0 + (x1 - x0) * crng.random(), z0 + (z1 - z0) * crng.random()
            deco['carpet'].append(r5(x, gyt(x, z) - 0.002, z, crng.random() * TAU, 0.075 + crng.random() * 0.03))
    for (p, sc, turn) in [(dw[1] + (0.0, 0.006, 0.0), 0.11, 0.4), (dw[2] + (0.0, 0.004, 0.0), 0.09, 2.2), (d6[1] + (0, 0.006, 0), 0.08, 4.0)]:
        deco['fern'].append(r5(*p, turn, sc))
    for (p, sc) in [(dw[0] * 0.5 + dw[1] * 0.5 + (0, 0.008, 0), 0.07), (dw[2] * 0.6 + dw[3] * 0.4 + (0, 0.006, 0), 0.05), (d6[0] * 0.4 + d6[1] * 0.6 + (0, 0.008, 0), 0.06),
                    (np.array([-0.3, gyt(-0.3, 0.08) + 0.055, 0.08]), 0.05)]:
        deco['moss'].append(r5(*p, float(p[0]) * 30, sc))
    deco['bubbles'] = r5(ax0, ay0 + 0.01, az0)
    deco['outlet'] = r5(fx_ + 0.046, 0.914, fz_ + 0.006)
    extras = {'tank': {k: float(v) for k, v in TANK.items()}, 'gravelY': [float(gf), float(gb)], 'inner': [float(iw), float(idp)], 'deco': deco}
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
    # black plastic: the trims (the hood is painted over below), soft-lit bevels, fine scuffs along the edges
    PL = ramp_hex(['#08090a', '#0e0f11', '#141518', '#1b1c20', '#24262a', '#2e3035', '#3a3c42', '#484a50'])
    pl = ok & np.isin(part, ['trim', 'hood'])
    put(out, pl, PL, form(T, k=1.6) + relief(T, 3.0, 9.0, 0.2, seed=3, low=0.2) - 0.2, 0.4)
    # the hood (lid and lamp housing): pressed steel in a dark green-grey hammertone enamel, the dimples catching the
    # light, the paint chipped to bare metal along the edges and corners, a little rust where the chips are oldest, dust
    # on the top, the vent slots; a frosted lamp lens along the front of the lid, lit from inside
    hd = ok & np.isin(tname, ['hood', 'lamp'])
    HOOD = ramp_hex(['#161e1c', '#1f2926', '#293530', '#34423c', '#405048', '#4c5e55', '#596b62', '#677a70', '#76897e', '#889a8f'])
    ham = vnoise3(x * 260, y * 260, z * 260, 21)
    dimple = np.where(ham > 0.68, 0.9, np.where(ham < 0.3, -0.7, 0.0)) * np.clip(N[..., 1] * 0.6 + np.abs(N[..., 2]) * 0.4, 0.3, 1)
    put(out, hd, HOOD, form(T, k=1.5) + dimple + (vnoise3(x * 14, y * 14, z * 14, 22) - 0.5) * 1.1 + 0.2, 0.5)
    bevel = (np.abs(N[..., 0]) < 0.92) & (np.abs(N[..., 1]) < 0.92) & (np.abs(N[..., 2]) < 0.92)
    corner = np.clip((np.abs(x) - 0.38) / 0.07, 0, 1)
    # (chips only where things knock it: the lid's front and back edges, its ends, the bevels)
    hdx, hdz, htop = TANK['w'] / 2 + 0.004, TANK['d'] / 2 + 0.004, TANK['y0'] + TANK['h'] + 0.036
    nearE = bevel | ((tname == 'hood') & ((hdz - np.abs(z) < 0.008) | (hdx - np.abs(x) < 0.012) | ((htop - y < 0.004) & (hdz - np.abs(z) < 0.02))))
    chip = hd & nearE & (vnoise3(x * 70, y * 70, z * 70, 23) > 0.66 - corner * 0.12)
    out[chip] = np.where((vnoise3(x * 400, y * 400, z * 400, 24) > 0.5)[chip][:, None], hx('#a7aca8'), hx('#868c89'))
    rust = chip & (corner > 0.3) & (vnoise3(x * 60, y * 60, z * 60, 25) > 0.5)
    out[rust] = np.where((hash2(T['X'], T['Y'], 26) > 0.5)[rust][:, None], hx('#6e3a1c'), hx('#8c5226'))
    dust = hd & (N[..., 1] > 0.9) & (vnoise3(x * 24, y * 24, z * 24, 27) > 0.7)
    out[dust] = out[dust] * 0.75 + hx('#8a8a80') * 0.25
    vent = hd & (tname == 'hood') & (N[..., 1] > 0.9) & (z > 0.02) & (z < 0.15) & (np.abs(x) < 0.3) & ((np.round(x * 400) % 6) < 2)
    out[vent] = HOOD[0]
    hy0 = TANK['y0'] + TANK['h']
    lens = hd & (tname == 'hood') & (N[..., 2] > 0.9) & (np.abs(x) < TANK['w'] / 2 - 0.035) & (y > hy0 + 0.008) & (y < hy0 + 0.026)
    rim = hd & (tname == 'hood') & (N[..., 2] > 0.9) & (np.abs(x) < TANK['w'] / 2 - 0.03) & (y > hy0 + 0.005) & (y < hy0 + 0.029) & ~lens
    out[rim] = HOOD[0]
    LENS = ramp_hex(['#8c9a94', '#aab8b0', '#c6d2c8', '#dde6dc', '#eef3ea', '#fbfcf6'])
    lt = 1.0 - np.abs(y - (hy0 + 0.017)) / 0.009 + (vnoise3(x * 30, y * 30, z, 28) - 0.5) * 0.5 - np.clip((np.abs(x) - 0.3) / 0.1, 0, 1) * 0.8
    put(out, lens, LENS, lt * 2.4 - 0.4, 0.55)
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
    stm = pm & np.char.startswith(tname, 'stem')
    put(out, stm, ramp_hex(['#2a1e10', '#3a2a16', '#4c3a1c', '#5e4a24', '#6e5a2c', '#7e6a36']), tone + np.where(T['X'] % 3 == 0, 0.5, 0.0) + 0.2, 0.5)
    # the taiko bridge: vermilion glaze, glossy on the lit facets, the deck's treads across it, a film of brown-green
    # algae where it meets the gravel; bronze giboshi
    ce = ok & (part == 'ceramic')
    VER = ramp_hex(['#2e0a06', '#4a120a', '#681a0e', '#862212', '#a42c16', '#be3a1c', '#d24c24', '#e2622e', '#ee7e44', '#f6a070'])
    put(out, ce, VER, form(T, k=1.8) * 1.2 + tone * 0.4 + relief(T, 2.0, 2.0, 0.2, seed=21, low=0.2) + 0.5, 0.5)
    deck = ce & (tname == 'bridge_deck') & (N[..., 1] > 0.3)
    tread = deck & (((x - 0.22) * 90) % 1.0 < 0.14)
    out[tread] = out[tread] * 0.62
    gib = ce & np.char.startswith(tname, 'giboshi')
    put(out, gib, ramp_hex(['#2a1e0c', '#463214', '#62481e', '#7e5e2a', '#9c763a', '#b8904e', '#d0aa66']), form(T, k=2.2) + 0.4, 0.5)
    alg = ce & (y < 0.556 + (vnoise3(x * 90, y * 90, z * 90, 23) - 0.5) * 0.012)
    out[alg] = out[alg] * 0.55 + hx('#4a4a26') * 0.4
    # the heater: a glass tube, the coiled element and its white ceramic core seen through it, a lit edge down one side
    hg = ok & (part == 'heater')
    put(out, hg, ramp_hex(['#24302e', '#34423f', '#4a5a56', '#62746e', '#7e908a', '#9eb0a8', '#c2d0ca', '#e2ece6']), form(T, k=1.4) + 0.3, 0.5)
    ang = np.arctan2(z + 0.154, x - 0.395)
    coil = hg & (y > 0.66) & (y < 0.9) & (((y * 230 + ang / TAU) % 1.0) < 0.4)
    out[coil] = out[coil] * 0.45 + hx('#6a4430') * 0.5
    core = hg & (y > 0.655) & (y < 0.905) & ~coil
    out[core] = out[core] * 0.75 + hx('#d8d2c4') * 0.25
    glint = hg & (np.abs(ang - 1.0) < 0.22)
    out[glint] = out[glint] * 0.5 + hx('#f2f8f4') * 0.5
    # plastics: the filter and the heater's cap black, the suction cups and air lines clear (pale and see-through
    # looking), the filter's intake slots, its outlet, the heater's lamp and dial
    pls = ok & (part == 'plastic')
    put(out, pls, PL, form(T, k=1.6) + relief(T, 3.0, 9.0, 0.2, seed=13, low=0.2) - 0.1, 0.45)
    cup = pls & (np.char.find(tname, 'cup') >= 0)
    put(out, cup, ramp_hex(['#4a5254', '#626c6e', '#7e8888', '#9aa4a4', '#b4bcbc', '#ccd2d2']), form(T, k=1.4) + 0.4, 0.5)
    line = pls & ((tname == 'airline') | (tname == 'filter_air'))
    put(out, line, ramp_hex(['#2c3a34', '#405248', '#56685e', '#6e8276', '#8a9c90']), form(T, k=1.4) + 0.3, 0.5)
    fb = pls & (tname == 'filter_body')
    acr = np.where(np.abs(N[..., 0]) > 0.6, z + 0.149, x + 0.395)
    slot_ = fb & (y < 0.86) & (((y - 0.62) * 125) % 1.0 < 0.38) & (np.abs(acr) < 0.012) & (np.abs(N[..., 1]) < 0.5)
    out[slot_] = PL[0] * 0.6
    fo = pls & (tname == 'filter_out') & (x > -0.352)
    out[fo] = PL[0] * 0.5
    led = pls & (tname == 'heater_cap') & (N[..., 2] > 0.5) & (np.abs(x - 0.395) < 0.0026) & (np.abs(y - 0.952) < 0.0026)
    out[led] = hx('#ff9a2a')
    dial = pls & (tname == 'heater_cap') & (N[..., 1] > 0.8)
    out[dial] = out[dial] * 0.6 + hx('#8a8e90') * 0.4
    tick_ = dial & (np.abs(z + 0.154 - 0.004) < 0.0012) & (np.abs(x - 0.395) < 0.006)
    out[tick_] = hx('#e8e4da')
    # the air stone: blue-grey, porous (its pits a clustered pattern, darker underneath)
    ast = ok & (part == 'airstone')
    put(out, ast, ramp_hex(['#222c36', '#303c48', '#404e5a', '#52606c', '#66737e', '#7c8892']), tone + form(T, k=1.2) * 0.6 + 0.4, 0.5)
    pit = ast & (vnoise3(x * 520, y * 520, z * 520, 25) > 0.66)
    out[pit] = out[pit] * 0.55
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
