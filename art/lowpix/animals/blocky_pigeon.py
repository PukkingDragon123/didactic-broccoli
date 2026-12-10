"""The lane's feral pigeon (dobato, Columba livia, the blue-bar rock dove: 32 cm beak to tail) as a blocky low-poly animal
(the owner's rule: world animals are blocky low poly like the people): a chamfered box body tilted as a standing pigeon
holds it (the deep breast, the back sloping to the tail), the thick neck rising into a small square head with a short
slender bill and its white cere, folded wings as long plates over the upper flanks with the primaries crossing over the
tail, a flat fanned tail with its dark band, coral legs with three toes forward and one back. One hand-painted pixel-art
atlas: rows of small contour feathers, the green and purple neck sheen painted as colour, the two black wing bars.
src/animals/pigeon.js draws a whole flock as one instanced draw call with per-bird morph weights, so the glb carries the
rest pose (standing, wings folded) and four morph targets with the same topology, as absolute positions and normals in
custom attributes: _P1 / _N1 peck (the bird tips forward, the neck bends down), _P2 / _N2 head-bob (the head thrust
forward), _P3 / _N3 wings up and _P4 / _N4 wings down (in flight: the body levels out, the legs tuck, the folded wing
plates open out into spread wings, the same rings re-laid along the span).
    python3 art/lowpix/animals/blocky_pigeon.py [--view]
Writes public/models/lowpix/animals/pigeon.glb and a review sheet art/lowpix/animals/out/pigeon.png.
"""
import copy, io, os, sys
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from blocky import Model, Tube, Ring, ring, bsec, mirror, fields, nrm
from blockypaint import ramp_hex, put, form, spheres_of, ao, ground, under, scales, jag, hx, to_u8, relief
from blockyface import place_eyes, paint_eye, EYES
from blocky_dog import R
from glbio import write_glb

ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(ROOT, 'public', 'models', 'lowpix', 'animals')
ART = os.path.join(HERE, 'out')

# pivots for the poses (as the old lofted pigeon had them, so the flock's behaviour code reads the same)
TILT, TP = 0.14, np.array([0, 0.05, 0.0])  # the standing bird's body is tipped back about its belly (breast up, tail down)
HIPP = np.array([0, 0.04, 0.0])         # the whole bird tips forward about the feet to peck
MID = np.array([0, 0.1, 0.0])           # in flight the body levels out about its middle
NW = 9                                  # rings along each wing (the same rings folded or spread)


def rotx(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def tilt(p):
    return TP + rotx(-TILT) @ (np.asarray(p, float) - TP)


NECK = tilt([0, 0.15, 0.055])           # the neck bends about its base


def wing_loop(a, b, t):
    """A wing plate's section: thickness t (lx), the chord from +a (the folded wing's top edge) to -b (its lower edge),
    the edges chamfered; the same 10 points in every pose."""
    return [(0.0, a), (t * 0.55, a * 0.82), (t, a * 0.3), (t, -b * 0.3), (t * 0.5, -b * 0.85), (0.0, -b),
            (-t * 0.5, -b * 0.85), (-t, -b * 0.3), (-t, a * 0.3), (-t * 0.55, a * 0.82)]


# the folded wing (left): along the upper flank from the shoulder back over the rump, the primaries crossing over the tail
FOLD = [  # centre, (a, b, t), up (the chord's direction: the top of the plate leans in over the back)
    ((0.037, 0.142, 0.05), (0.008, 0.016, 0.0055), (-0.3, 1, 0)),
    ((0.0435, 0.137, 0.028), (0.012, 0.026, 0.006), (-0.3, 1, 0)),
    ((0.046, 0.131, 0.0), (0.013, 0.032, 0.0055), (-0.32, 1, 0)),
    ((0.0455, 0.125, -0.028), (0.013, 0.029, 0.005), (-0.36, 1, 0)),
    ((0.0415, 0.119, -0.055), (0.012, 0.027, 0.0045), (-0.42, 1, 0)),
    ((0.034, 0.114, -0.08), (0.011, 0.019, 0.004), (-0.55, 1, 0)),
    ((0.0255, 0.11, -0.103), (0.009, 0.015, 0.0034), (-0.68, 1, 0)),
    ((0.0175, 0.106, -0.124), (0.0065, 0.009, 0.0028), (-0.75, 1, 0)),
    ((0.011, 0.103, -0.14), (0.0035, 0.0045, 0.002), (-0.8, 1, 0)),
]


def spread(s):
    """The spread wing (left) for a wing-up (s = 1) or wing-down (s = -1) stroke: the same rings laid out along the span
    from the shoulder, the outer face up; a long inner wing, a pointed hand, the trailing edge notched into feathers."""
    out = []
    for i in range(NW):
        t = i / (NW - 1)
        c = (0.036 + 0.27 * t, 0.13 + s * (0.04 * t + 0.06 * t * t), 0.05 - 0.015 * t - 0.04 * t * t)
        lead = 0.018 - 0.011 * t
        trail = 0.075 * (1 - 0.15 * t) if t < 0.45 else 0.075 * 0.9325 + (0.02 - 0.075 * 0.9325) * (t - 0.45) / 0.55
        if 0 < i < NW - 1: trail += 0.006 if i % 2 else -0.004
        th = 0.006 - 0.0035 * t
        out.append((c, (trail, lead, th), (0, 0.25 * s * t, -1)))
    return out


def build_model():
    M = Model()
    # the body: rump -> loin -> the deep keel of the breast -> the base of the neck, then the thick neck rising
    body = [R(-0.098, 0.118, 0.09, 0.017, 0.015, bev=0.45), R(-0.078, 0.132, 0.072, 0.031, 0.029, bulge=0.003),
            R(-0.05, 0.143, 0.056, 0.042, 0.04, bulge=0.005), R(-0.016, 0.151, 0.048, 0.048, 0.046, bulge=0.006),
            R(0.018, 0.157, 0.05, 0.049, 0.045, bulge=0.006, keel=0.003), R(0.043, 0.161, 0.064, 0.044, 0.038, bulge=0.004, keel=0.005),
            ring((0, 0.152, 0.06), bsec(0.034, 0.034, 0.03, 0.036, bulge=0.003), t=(0, 0.6, 0.8)),
            ring((0, 0.166, 0.068), bsec(0.027, 0.027, 0.025, 0.028, bulge=0.002), t=(0, 0.8, 0.55)),
            ring((0, 0.178, 0.072), bsec(0.021, 0.021, 0.021, 0.022), t=(0, 0.95, 0.3)),
            ring((0, 0.186, 0.072), bsec(0.017, 0.017, 0.017, 0.018), t=(0, 1, 0.1))]
    for r, k in zip(body, [0, 0, 0, 0, 0, 0, 0.0, 0.4, 0.75, 0.95]): r.tag = k
    M.add(Tube('body', body, cap0=('dome', 0.006), cap1='flat'))
    # the head: small and square, the crown rounded off, the forehead sloping into the bill
    head = [R(0.058, 0.2, 0.177, 0.0125, 0.012, bev=0.45), R(0.065, 0.207, 0.171, 0.0165, 0.0155, bulge=0.002),
            R(0.075, 0.21, 0.17, 0.018, 0.0165, bulge=0.003), R(0.085, 0.207, 0.172, 0.0165, 0.0148, bulge=0.002),
            R(0.093, 0.2, 0.176, 0.0125, 0.0112), R(0.0985, 0.192, 0.18, 0.0072, 0.0068, bev=0.4)]
    M.add(Tube('head', head, cap0=('dome', 0.004), cap1='flat', dens=1.7))
    # the white cere over the base of the bill, the slender dark bill, its tip a little decurved
    M.add(Tube('cere', [R(0.0955, 0.1915, 0.1838, 0.0043, 0.0047, bev=0.45), R(0.1035, 0.19, 0.1836, 0.0036, 0.004, bev=0.45)], part='head',
               cap1=('dome', 0.002), dens=1.8))
    M.add(Tube('bill', [R(0.098, 0.1868, 0.1792, 0.0034, 0.0032, bev=0.35), R(0.106, 0.1855, 0.179, 0.0026, 0.0023, bev=0.35),
                        R(0.113, 0.1838, 0.1786, 0.0018, 0.0015, bev=0.35)], part='head', cap1=('point', (0, 0.1806, 0.1186)), dens=1.8))
    # folded wings
    w = M.add(Tube('wing_l', [Ring(np.array(c), loop=wing_loop(*s), up=u) for c, s, u in FOLD], part='wing_l', ref=(0, 1, 0),
                   cap0=('dome', 0.004), cap1=('dome', 0.006), flipx=False))
    M.add(mirror(w, 'wing_r', 'wing_r'))
    # the tail: a flat fan sloping down from the rump, wider toward its square end
    tq = lambda c, wd, th: ring(c, bsec(wd, wd, th, th, bev=0.3, m=2))
    M.add(Tube('tail', [tq((0, 0.106, -0.082), 0.02, 0.007), tq((0, 0.098, -0.11), 0.026, 0.0042), tq((0, 0.089, -0.14), 0.032, 0.0036),
                        tq((0, 0.081, -0.166), 0.036, 0.0031), tq((0, 0.077, -0.18), 0.035, 0.0028)], ref=(0, 1, 0), cap1=('dome', 0.003)))
    # legs: short coral tarsi out of the belly feathers, three toes forward and the hallux back, dark claws
    lg = lambda c, w_, f, b: ring(c, bsec(w_, w_, f, b, bev=0.4, m=2))
    l_ = M.add(Tube('leg_l', [lg((0.019, 0.058, 0.006), 0.0075, 0.009, 0.009), lg((0.02, 0.046, 0.008), 0.0048, 0.0045, 0.0045),
                              lg((0.021, 0.026, 0.01), 0.0036, 0.0034, 0.0034), lg((0.021, 0.009, 0.012), 0.0034, 0.0034, 0.0034)],
                   ref=(0, 0, 1), cap0=('dome', 0.004), cap1='flat'))
    M.add(mirror(l_, 'leg_r', 'leg_r'))
    toe = lambda c, w_: ring(c, bsec(w_, w_ * 0.9, w_ * 0.8, w_ * 0.8, bev=0.4, m=2))
    base = np.array([0.021, 0.0055, 0.012])
    for k, (tip, n) in enumerate([((0.036, 0.0022, 0.037), 3), ((0.0215, 0.0022, 0.043), 3), ((0.007, 0.0022, 0.036), 3), ((0.021, 0.0022, -0.006), 2)]):
        tip = np.array(tip)
        rings = [toe(base + (tip - base) * t + [0, 0.0015 * (1 - t), 0], 0.0026 - 0.001 * t) for t in np.linspace(0, 0.85, n + 1)]
        t_ = M.add(Tube('toe%d_l' % k, rings, part='leg_l', ref=(0, 1, 0), cap0='flat', cap1=('point', tuple(tip - [0, 0.0012, 0]))))
        M.add(mirror(t_, 'toe%d_r' % k, 'leg_r'))
    # stand the body up: everything but the legs tipped back about the belly
    Rm = rotx(-TILT)
    for t in M.tubes:
        if t.mirror_of is not None or t.part in ('leg_l', 'leg_r'): continue
        for r in t.rings:
            if r.up is None: r.up = t.ref.copy()
            r.c = tilt(r.c); r.up = nrm(Rm @ r.up)
            if r.t is not None: r.t = nrm(Rm @ r.t)
        for cap in ('cap0', 'cap1'):
            cp = getattr(t, cap)
            if isinstance(cp, tuple) and cp[0] == 'point': setattr(t, cap, ('point', tuple(tilt(cp[1]))))
    return M




def pose_model(M, pose):
    """A copy of the model in a pose: {'peck': 0..1, 'bob': 0..1, 'wing': 'fold' | 'up' | 'down'}. Every ring keeps its
    loop size and order (the spread wings re-lay the wing rings), so the mesh's topology is the same as at rest."""
    Q = copy.deepcopy(M)
    peck, bob, wing = pose.get('peck', 0), pose.get('bob', 0), pose.get('wing', 'fold')
    flying = wing != 'fold'

    def head_x(p, k):
        """The neck / head bend for a ring (k: how far up the neck, 1 = the head), then the whole bird's tilt."""
        q = NECK + rotx(peck * 0.95 * k + (-0.25 * k if flying else 0)) @ (p - NECK)
        q = q + np.array([0, -bob * 0.003 * k, bob * 0.018 * k])
        return q

    def whole(p):
        q = HIPP + rotx(peck * 0.42) @ (p - HIPP)
        if flying: q = MID + rotx(0.32 + TILT) @ (q - MID)
        return q

    def rot_of(k):
        return rotx((peck * 0.42 + (0.32 + TILT if flying else 0)) + peck * 0.95 * k + (-0.25 * k if flying else 0))

    def move(r, fn, Rm):
        r.c = fn(np.asarray(r.c, float))
        if r.up is not None: r.up = nrm(Rm @ r.up)
        if r.t is not None: r.t = nrm(Rm @ r.t)

    for t in Q.tubes:
        if t.mirror_of is not None: continue
        for r in t.rings:
            if r.up is None: r.up = t.ref.copy()
        k = 1.0 if t.part == 'head' else 0.0
        if t.name in ('wing_l',) and flying:
            for r, (c, s, u) in zip(t.rings, spread(1 if wing == 'up' else -1)):
                r.c, r.loop, r.up, r.t = np.array(c, float), wing_loop(*s), nrm(np.array(u, float)), None
            continue
        if t.part in ('leg_l', 'leg_r') and flying:
            # the legs tuck up under the body (about the top of the leg), then go with the body
            top = np.array([0.019, 0.058, 0.006])
            Rt = rotx(-1.5)
            for r in t.rings:
                move(r, lambda p: whole(top + Rt @ (p - top)), rot_of(0) @ Rt)
            if isinstance(t.cap1, tuple) and t.cap1[0] == 'point':
                t.cap1 = ('point', tuple(whole(top + Rt @ (np.array(t.cap1[1]) - top))))
            continue
        for r in t.rings:
            kk = r.tag if (t.name == 'body' and isinstance(r.tag, (int, float))) else k
            move(r, lambda p, kk=kk: whole(head_x(p, kk)) if kk else whole(p), rot_of(kk))
        for cap in ('cap0', 'cap1'):
            cp = getattr(t, cap)
            if isinstance(cp, tuple) and cp[0] == 'point':
                p = np.array(cp[1], float)
                setattr(t, cap, ('point', tuple(whole(head_x(p, k)) if k else whole(p))))
    return Q


def tube_points(t):
    """Every point mesh_tube emits for a tube: the ring points, then the cap tips (in its order)."""
    P, _ = t.points()
    pts = [p for ring_ in P for p in ring_]
    fr = t.frames()
    C = [r.c for r in t.rings]
    for end, cap in ((0, t.cap0), (len(P) - 1, t.cap1)):
        if not cap: continue
        T_ = fr[end][0]
        sg = -1 if end == 0 else 1
        if cap == 'flat': tip = C[end]
        elif cap[0] == 'dome': tip = C[end] + T_ * cap[1] * sg
        else: tip = np.asarray(cap[1], float)
        pts.append(np.asarray(tip, float))
    return np.array(pts)


def posed_vertices(M, G, Q):
    """The rest mesh's vertices moved to the posed model Q: each vertex is matched to the ring point (or cap tip) it was
    made from, by index, so the topology is untouched."""
    out = np.zeros_like(G['P'])
    for tid, (t, tq) in enumerate(zip(M.tubes, Q.tubes)):
        sel = np.where(G['tube'] == tid)[0]
        if not len(sel): continue
        src, srcq = (t.mirror_of or t), (tq.mirror_of or tq)
        a, b = tube_points(src), tube_points(srcq)
        if t.mirror_of is not None:
            a = a * [-1, 1, 1]; b = b * [-1, 1, 1]
        d = np.linalg.norm(G['P'][sel][:, None, :] - a[None], axis=-1)
        j = d.argmin(1)
        assert d[np.arange(len(sel)), j].max() < 1e-7, (t.name, d[np.arange(len(sel)), j].max())
        out[sel] = b[j]
    return out


def facet_normals(P, F):
    n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    N = np.zeros_like(P)
    for k in range(3): np.add.at(N, F[:, k], n)
    return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)


# ------------------------------------------------------------------ painting
def paint(G, E):
    T = fields(G)
    H, W = T['H'], T['W']
    out = np.zeros((H, W, 3), np.float32)
    names = [t.name for t in G['tubes']]
    tname = np.array(names)[T['tube']]
    S = spheres_of(G['tubes'])
    P, N, ok = T['P'], T['N'], T['ok']
    part = np.array(G['parts'])[T['part']]
    # the markings are placed on the body as authored, before it was tipped back
    legm = np.isin(part, ['leg_l', 'leg_r'])[..., None]
    Ri = rotx(TILT)
    P = np.where(legm, P, TP + (P - TP) @ Ri.T)
    N = np.where(legm, N, N @ Ri.T)
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    ax = np.abs(x)
    jg = jag(T, 80, 3, 0.01)
    tone = form(T, k=1.4) - 1.3 * ao(T, S) - ground(T, 0.05, 0.6) - under(T, 0.45)
    # the blue-bar rock dove: slate-grey head and neck, a paler blue-grey back and wings, a pale rump, the breast
    # washed with the neck's purple; green and purple sheen on the neck
    GREY = ramp_hex(['#2e323c', '#3a3f4a', '#474d59', '#555b68', '#636a78', '#717887', '#7f8796', '#8e96a5', '#9da5b3', '#adb4c1'])
    SLATE = ramp_hex(['#24272f', '#2d3039', '#363a44', '#40444f', '#4b505c', '#575c69', '#646a77', '#727886', '#818795'])
    PALE = ramp_hex(['#4a505c', '#5a606d', '#6b717e', '#7c838f', '#8e95a1', '#a0a7b2', '#b1b8c2', '#c1c7cf'])
    GREEN, PURPLE = hx('#3f8a68'), hx('#8a5694')
    BAR = ramp_hex(['#14151a', '#1b1c22', '#23242b', '#2c2e35'])
    flow = np.array([-1 if (n.startswith('wing') or n.startswith('tail')) else 1 for n in names])[T['tube']]
    sc, a_, b_, _ = scales(T, cw=6.0, ch=5.0, seed=5, flow=1, lit=0.8, gap=-1.0)
    sc_r, _, _, _ = scales(T, cw=6.0, ch=5.0, seed=5, flow=-1, lit=0.8, gap=-1.0)
    feath = np.where(flow > 0, sc, sc_r) * 0.7 + relief(T, 1.6, 4.0, 0.3, seed=7, low=0.25)
    body = ok & (part == 'body')
    head = ok & (tname == 'head')
    wings = ok & np.char.startswith(tname, 'wing')
    tail = ok & (tname == 'tail')
    neck = body & (z > 0.045) & (y > 0.128 + jg * 1.5)
    # body and head
    put(out, body & ~neck & (y > 0.1 + jg * 2), GREY, tone + feath + 0.15, 0.55)
    put(out, body & ~neck & (y <= 0.1 + jg * 2), GREY, tone + feath + 0.05, 0.62)
    rump = body & (z < -0.07) & (N[..., 1] > 0.2)
    put(out, rump, PALE, tone + feath, 0.62)
    put(out, neck | head, SLATE, tone + feath * 0.8 + 0.1, 0.55)
    # the neck sheen: green high on the sides, purple low toward the breast, stepped on the lit planes
    side = np.abs(N[..., 0])
    lit = np.clip(form(T, L=(0.3, 0.9, 0.5), k=1.0), 0, 1)
    shn = neck & (side > 0.3)
    k_ = (np.round(np.clip((side - 0.3) * 0.7 + lit * 0.3, 0, 0.4) / 0.1) * 0.1)[..., None]
    col = np.where((y > 0.162 + jg * 1.5)[..., None], GREEN, PURPLE)
    out[shn] = out[shn] * (1 - k_[shn]) + col[shn] * k_[shn]
    breast = body & (z > 0.02) & (y > 0.06) & (y < 0.135) & (N[..., 2] > 0.3)
    out[breast] = out[breast] * 0.82 + PURPLE * 0.1 + out[breast] * 0.08
    # wings: pale blue-grey coverts, two black bars across the secondaries, the primaries darker slate with shaft lines;
    # the outer face (-lx) carries the pattern (it is the upper face in flight)
    vf = T['vf']
    outer = T['lx'] < 0.0005
    X_ = T['X']
    shaft = (X_ % 7)
    flight = np.where(shaft == 0, -1.0, np.where(shaft == 3, 0.45, (shaft / 7 - 0.5) * 0.4))
    prim = wings & (vf > 0.68 + jg * 2)
    put(out, wings & ~prim, PALE, tone + feath * 0.9 - 0.1, 0.55)
    put(out, prim, SLATE, tone + flight * 0.8 + 0.2, 0.55)
    bars = wings & outer & ((np.abs(vf - 0.44 - jg * 1.5) < 0.04) | (np.abs(vf - 0.6 - jg * 1.5) < 0.04)) & (T['ly'] < 0.008)
    put(out, bars, BAR, tone * 0.5 + feath * 0.4, 0.6)
    # the tail: grey with the dark band at its end, the feathers' shafts
    band = tail & (z < -0.152 + jg * 1.2)
    put(out, tail & ~band, GREY, tone + flight * 0.6 + 0.1, 0.55)
    put(out, band, BAR, tone * 0.5 + flight * 0.4 + 0.4, 0.5)
    # bill, cere, legs
    BILL = ramp_hex(['#141418', '#1c1c21', '#26262c', '#313138', '#3d3d45', '#4a4a53'])
    put(out, ok & (tname == 'bill'), BILL, form(T, k=1.6) - under(T, 0.4), 0.5)
    CERE = ramp_hex(['#8a8680', '#a8a49c', '#c4c0b8', '#dad6ce', '#e8e4dc', '#f2efe8'])
    put(out, ok & (tname == 'cere'), CERE, form(T, k=1.4) + relief(T, 1.0, 2.0, 0.6, seed=2, low=0.2), 0.62)
    leg = ok & np.isin(part, ['leg_l', 'leg_r'])
    LEG = ramp_hex(['#5a2422', '#74302d', '#8e3c38', '#a84a44', '#bc5852', '#cc6a62', '#d87c72'])
    Y_ = T['Y']
    scute = np.where((Y_ % 4) == 0, -0.9, np.where((Y_ % 4) == 1, 0.5, 0.0))
    put(out, leg, LEG, form(T, k=1.3) + scute - ground(T, 0.02, 0.4), 0.55)
    thigh = leg & (y > 0.05) & np.char.startswith(tname, 'leg')
    put(out, thigh, GREY, tone + feath, 0.6)
    claw = leg & np.char.startswith(tname, 'toe') & (T['vf'] > 0.82)
    out[claw] = hx('#2a2220')
    # the eyes: one small dark round shape each, on plates lined up with the facet
    paint_eye(out, T, tname, E, EYES['pigeon'], skin=part == 'head')
    return to_u8(out)


def build(view=False):
    M = build_model()
    e = tilt([0.0158, 0.1915, 0.0815])
    E = place_eyes(M, dict(x=e[0], y=e[1], z=e[2], axis=tuple(rotx(-TILT) @ np.array([1.0, 0.12, 0.2])), w=0.0034, h=0.0034, shape='round'), rise=0.0008, depth=0.002)
    G = M.build(atlas=(1024, 1024), dens=1700)
    tex = paint(G, E)
    F = G['F']
    poses = [dict(peck=1), dict(bob=1), dict(wing='up'), dict(wing='down')]
    extra = {'_PART': (G['part'][:, None].astype(np.float32), 'SCALAR')}
    for i, ps in enumerate(poses):
        Pp = posed_vertices(M, G, pose_model(M, ps))
        extra['_P%d' % (i + 1)] = (Pp.astype(np.float32), 'VEC3')
        extra['_N%d' % (i + 1)] = (facet_normals(Pp, F).astype(np.float32), 'VEC3')
    png = io.BytesIO(); Image.fromarray(tex).save(png, 'PNG', optimize=True)
    os.makedirs(OUT, exist_ok=True)
    write_glb(os.path.join(OUT, 'pigeon.glb'), G['P'], G['N'], G['UV'], F, png.getvalue(), name='pigeon', rough=0.82, extra=extra,
              extras={'parts': G['parts'], 'morphs': ['peck', 'bob', 'wingsUp', 'wingsDown'],
                      'source': 'blocky low-poly build (art/lowpix/animals/blocky_pigeon.py)', 'tris': int(len(F))})
    print('pigeon tris', len(F), 'png', png.tell())
    if view: review(G, tex, extra)


def review(G, tex, extra):
    from view3 import render, sheet
    os.makedirs(ART, exist_ok=True)
    P, F, UV = G['P'], G['F'], G['UV']
    t = tex.astype(np.float32)
    head = P[G['tube'] == [x.name for x in G['tubes']].index('head')]
    fr = (head.min(0) - 0.012, head.max(0) + 0.012)
    up, dn, pk = extra['_P3'][0], extra['_P4'][0], extra['_P1'][0]
    tiles = [(render(P, F, UV, t, yaw=0.0, pitch=0.12), 'front'), (render(P, F, UV, t, yaw=np.pi / 2, pitch=0.08), 'side'),
             (render(P, F, UV, t, yaw=0.8, pitch=0.3), '3/4'), (render(pk, F, UV, t, yaw=np.pi / 2, pitch=0.1), 'peck'),
             (render(up, F, UV, t, yaw=0.5, pitch=0.5), 'wings up'), (render(dn, F, UV, t, yaw=-2.6, pitch=-0.3), 'wings down (below)'),
             (render(P, F, UV, t, yaw=0.45, pitch=0.1, frame=fr, size=(480, 400)), 'face'), (Image.fromarray(tex).resize((400, 400), Image.NEAREST), 'atlas')]
    sheet(tiles, 4).save(os.path.join(ART, 'pigeon.png'))


if __name__ == '__main__':
    build(view='--view' in sys.argv)
