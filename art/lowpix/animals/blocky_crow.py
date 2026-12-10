"""The jungle crow (hashibuto-garasu, Corvus macrorhynchos) as a blocky low-poly animal (the owner's rule: world animals are
blocky low poly like the people): a chamfered box body tilted as a perched crow holds it, the shaggy throat, the high
domed forehead and the heavy arched bill, folded wings as long plates over the back with the primaries crossing over
the tail, the wedge tail, feathered "trousers", scaly tarsi and four toes with claws; for flight, open wings with a
leading-edge arm, a scalloped row of secondaries and seven fingered primaries, grown out of the shoulder (bone scale)
only in the fly clip. One hand-painted pixel-art atlas: feather rows, the blue-violet sheen painted as colour.
Rig and clips as src/animals/crow.js expects them (from art/lowpix/animals/crow.py): bones root / body / neck / head /
tail / wing.L / hand.L / wing.R / hand.R / leg.L / leg.R, clips idle (loop), hop, peck and fly at 24 fps.
    python3 art/lowpix/animals/blocky_crow.py [--view]
Writes public/models/lowpix/animals/crow.glb and a review sheet art/lowpix/animals/out/crow.png.
"""
import io, os, sys, math
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from blocky import Model, Tube, Ring, ring, bsec, mirror, fields, nrm, raycast
from blockypaint import ramp_hex, put, form, spheres_of, ao, ground, under, scales, jag, hx, to_u8, relief
from blockyface import place_eyes, paint_eye, EYES
from blocky_dog import R
from glbio import write_skinned_glb
from coat import hash2

ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(ROOT, 'public', 'models', 'lowpix', 'animals')
ART = os.path.join(HERE, 'out')

SH = np.array([0.058, 0.2, 0.095])                 # the shoulder (left)
BONES = [('root', None, (0, 0, 0)), ('body', 0, (0, 0.1, -0.02)), ('neck', 1, (0, 0.17, 0.1)), ('head', 2, (0, 0.215, 0.14)),
         ('tail', 1, (0, 0.11, -0.1)), ('wing.L', 1, tuple(SH)), ('hand.L', 5, (0.258, 0.212, 0.125)),
         ('wing.R', 1, (-SH[0], SH[1], SH[2])), ('hand.R', 7, (-0.258, 0.212, 0.125)),
         ('leg.L', 1, (0.028, 0.095, 0.06)), ('leg.R', 1, (-0.028, 0.095, 0.06))]
BI = {b[0]: k for k, b in enumerate(BONES)}


def sm(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def card(c, loop, **kw):
    return Ring(c, loop=loop, **kw)


def build_model():
    M = Model()
    # the body: tilted as a perched crow holds it, the breast deep, the back sloping down to the tail
    body = [R(-0.122, 0.13, 0.076, 0.028, 0.032, bev=0.45), R(-0.095, 0.152, 0.071, 0.044, 0.046),
            R(-0.055, 0.176, 0.068, 0.052, 0.054, bulge=0.004), R(-0.015, 0.199, 0.07, 0.056, 0.057, bulge=0.005),
            R(0.025, 0.219, 0.079, 0.057, 0.055, bulge=0.005), R(0.062, 0.237, 0.097, 0.053, 0.049, bulge=0.004, keel=0.005),
            R(0.095, 0.252, 0.124, 0.046, 0.042, keel=0.006),
            ring((0, 0.215, 0.12), bsec(0.04, 0.038, 0.054, 0.06, bulge=0.003, keel=0.006), t=(0, 0.45, 0.89)),     # the shaggy throat
            ring((0, 0.242, 0.142), bsec(0.035, 0.033, 0.047, 0.047), t=(0, 0.3, 0.95))]
    M.add(Tube('body', body, cap0=('dome', 0.008), cap1='flat'))
    # the head: a high, domed forehead rising steeply from the bill, the crown flat behind it
    head = [R(0.128, 0.293, 0.216, 0.031, 0.029, bev=0.45), R(0.146, 0.31, 0.208, 0.037, 0.034, bulge=0.003),
            R(0.165, 0.315, 0.211, 0.038, 0.034, bulge=0.003), R(0.181, 0.311, 0.228, 0.032, 0.028),
            R(0.191, 0.301, 0.245, 0.019, 0.018, bev=0.4)]
    M.add(Tube('head', head, cap0=('dome', 0.006), cap1='flat', dens=1.6))
    # the bill: the jungle crow's tall, thick bill, as deep as the forehead at its base, the culmen arched in one curve
    # from the steep brow down to a hooked point
    bill = [R(0.186, 0.298, 0.257, 0.0162, 0.0142, bev=0.3, ridge=0.003), R(0.199, 0.2965, 0.2585, 0.0134, 0.0114, bev=0.3, ridge=0.0028),
            R(0.211, 0.292, 0.26, 0.0106, 0.0088, bev=0.32, ridge=0.0022), R(0.222, 0.2845, 0.2615, 0.0078, 0.0064, bev=0.34, ridge=0.0016),
            R(0.2315, 0.275, 0.2625, 0.005, 0.0042, bev=0.36)]
    M.add(Tube('bill', bill, part='head', cap1=('point', (0, 0.2615, 0.2425)), dens=1.6))
    # folded wings: long plates lying along the flanks from the shoulder, the primaries crossing over the tail
    fw = lambda c, up, dn, t: ring(c, bsec(t, t * 0.8, up, dn, bev=0.45, m=2))
    wing = [fw((0.047, 0.215, 0.078), 0.022, 0.03, 0.0075), fw((0.054, 0.195, 0.04), 0.026, 0.042, 0.009), fw((0.057, 0.171, -0.01), 0.027, 0.042, 0.009),
            fw((0.053, 0.152, -0.062), 0.024, 0.034, 0.008), fw((0.042, 0.136, -0.115), 0.017, 0.022, 0.0062), fw((0.028, 0.121, -0.165), 0.01, 0.012, 0.0042)]
    w = M.add(Tube('wingf_l', wing, part='body', ref=(0, 1, 0), cap0=('dome', 0.006), cap1=('point', (0.019, 0.113, -0.2)))); M.add(mirror(w, 'wingf_r', 'body'))
    # the tail: a long wedge of stiff feathers, slightly fanned, the end rounded
    tq = lambda c, wd, th: ring(c, bsec(wd, wd, th, th, bev=0.3, m=2))
    M.add(Tube('tail', [tq((0, 0.113, -0.098), 0.024, 0.012), tq((0, 0.097, -0.145), 0.029, 0.0075), tq((0, 0.072, -0.198), 0.032, 0.0055),
                        tq((0, 0.048, -0.24), 0.03, 0.0042)], ref=(0, 1, 0), cap1=('dome', 0.008)))
    # legs: the feathered tibia out of the belly, the scaly tarsus, four toes (three forward, the hallux back), claws
    lg = lambda c, w_, f, b, m=2: ring(c, bsec(w_, w_, f, b, bev=0.4, m=m))
    leg = [lg((0.026, 0.108, 0.058), 0.013, 0.014, 0.016), lg((0.028, 0.082, 0.062), 0.011, 0.012, 0.012), lg((0.029, 0.062, 0.064), 0.006, 0.0055, 0.006, 2),
           lg((0.03, 0.036, 0.067), 0.0042, 0.0042, 0.0045, 2), lg((0.03, 0.014, 0.07), 0.0044, 0.0045, 0.0045, 2)]
    l_ = M.add(Tube('leg_l', leg, ref=(0, 0, 1), cap0=('dome', 0.004), cap1='flat')); M.add(mirror(l_, 'leg_r', 'leg_r'))
    toe = lambda c, w_: ring(c, bsec(w_, w_ * 0.9, w_ * 0.8, w_ * 0.8, bev=0.4, m=2))
    for k, (tip, n) in enumerate([((0.044, 0.003, 0.108), 3), ((0.032, 0.003, 0.114), 3), ((0.018, 0.003, 0.106), 3), ((0.03, 0.003, 0.034), 2)]):
        base = np.array([0.03, 0.009, 0.07])
        tip = np.array(tip)
        rings = [toe(base + (tip - base) * t + [0, 0.002 * (1 - t), 0], 0.0034 - 0.0012 * t) for t in np.linspace(0, 0.86, n + 1)]
        t_ = M.add(Tube('toe%d_l' % k, rings, part='leg_l', ref=(0, 1, 0), cap1=('point', tuple(tip - [0, 0.002, 0])), cap0='flat'))
        M.add(mirror(t_, 'toe%d_r' % k, 'leg_r'))
    # the open wings (fly clip only): the arm along the leading edge (a rounded wedge thinning to the hand), the
    # secondaries' plate with its scalloped trailing edge, seven fingered primaries out of the hand
    def wpt(u, v, dz=0.0):
        return np.array([SH[0] + u, SH[1] + 0.06 * u + dz, SH[2] - v])
    arm = []
    for i, u in enumerate([0.0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.31]):
        le = -0.04 + 0.012 * (u / 0.31) ** 2
        tr = 0.072 - 0.045 * (u / 0.31) + (0.006 if i % 2 else -0.003)
        th = 0.015 * (1 - 0.55 * u / 0.31)
        sec = [(le, 0.0), (le + 0.008, th * 0.65), (le + 0.03, th), ((le + tr) / 2 + 0.01, th * 0.55), (tr, 0.0025), (tr - 0.004, -0.001), ((le + tr) / 2, -th * 0.3), (le + 0.012, -th * 0.4)]
        arm.append(card(wpt(u, 0), [(v, dz) for v, dz in sec], up=(0, 1, 0), t=(1, 0, 0)))
    a = M.add(Tube('arm_l', arm, part='wing_l', ref=(0, 1, 0), cap1='flat', flipx=False))
    M.add(mirror(a, 'arm_r', 'wing_r'))
    sec_rings = []
    for i in range(21):
        u = 0.01 + i * 0.0115
        tr = 0.205 - 0.04 * (u / 0.25) ** 2 + (-0.016 if i % 2 else 0.0)
        sec_rings.append(card(wpt(u, 0, -0.004), [(0.03, 0.0012), (tr, 0.0006), (tr, -0.0006), (0.03, -0.0012)], up=(0, 1, 0), t=(1, 0, 0)))
    s_ = M.add(Tube('sec_l', sec_rings, part='wing_l', ref=(0, 1, 0), flipx=False))
    M.add(mirror(s_, 'sec_r', 'wing_r'))
    FING = [(0.465, 0.0), (0.47, 0.045), (0.455, 0.092), (0.43, 0.137), (0.395, 0.178), (0.35, 0.205), (0.3, 0.215)]
    for i, (u, v) in enumerate(FING):
        r0 = np.array([0.255 - 0.012 * i, 0.026 * i])
        tipuv = np.array([u, v])
        d = tipuv - r0; Ld = np.linalg.norm(d)
        dz = 0.0035 * (len(FING) - i) - 0.006
        curl = 0.014 if i < 5 else 0.004
        ws = [0.032, 0.036, 0.03 if i < 5 else 0.034]
        rings = []
        for t, wd in zip((0.0, 0.42, 0.8), ws):
            q = r0 + d * t
            rings.append(card(wpt(q[0], q[1], dz + curl * t * t), [(-wd / 2, 0.001), (wd / 2, 0.001), (wd / 2, -0.001), (-wd / 2, -0.001)], up=(0, 1, 0)))
        f_ = M.add(Tube('prim%d_l' % i, rings, part='wing_l', ref=(0, 1, 0), cap1=('point', tuple(wpt(u, v, dz + curl))), flipx=False))
        M.add(mirror(f_, 'prim%d_r' % i, 'wing_r'))
    return M


def skin(G):
    """Two influences per vertex: the body shells by what they are, the neck and tail blended in, the open wings arm
    -> hand along the span."""
    P = G['P']
    part = np.array(G['parts'])[G['part']]
    name = np.array([G['tubes'][t].name for t in G['tube']])
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    n = len(P)
    J = np.zeros((n, 4), np.uint16); W = np.zeros((n, 4), np.float32)

    def set2(m, a, b, wb):
        J[m, 0] = BI[a]; J[m, 1] = BI[b]; W[m, 0] = 1 - wb[m] if np.ndim(wb) else 1 - wb; W[m, 1] = wb[m] if np.ndim(wb) else wb
    body = part == 'body'
    nk = sm(0.07, 0.115, z) * sm(0.125, 0.165, y)
    tl = sm(-0.13, -0.18, z) * (1 - sm(0.1, 0.15, y)) * ~np.char.startswith(name, 'wingf')
    set2(body, 'body', 'neck', nk)
    m = body & (tl > nk)
    set2(m, 'body', 'tail', tl)
    hd = part == 'head'
    set2(hd, 'neck', 'head', sm(0.115, 0.15, z))
    tail = part == 'tail'
    set2(tail, 'body', 'tail', sm(-0.1, -0.16, z))
    for s in ('l', 'r'):
        lm = part == 'leg_' + s
        set2(lm, 'leg.' + s.upper(), 'body', sm(0.088, 0.108, y))
        wm = part == 'wing_' + s
        set2(wm, 'wing.' + s.upper(), 'hand.' + s.upper(), sm(0.16, 0.26, np.abs(x) - SH[0]))
    return J, W


# ------------------------------------------------------------------ clips (from crow.py; Blender X -> X, Y -> -Z, Z -> Y)
def qax(axis, ang):
    a = np.asarray(axis, float); a = a / np.linalg.norm(a)
    s = math.sin(ang / 2)
    return np.array([a[0] * s, a[1] * s, a[2] * s, math.cos(ang / 2)])


def qmul(a, b):
    x1, y1, z1, w1 = a; x2, y2, z2, w2 = b
    return np.array([w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2, w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2,
                     w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2, w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2])


X, BY, BZ = (1, 0, 0), (0, 0, -1), (0, 1, 0)       # Blender's x, y and z axes in the game's frame
TAU = math.pi * 2
bump = lambda t, a, d: math.sin(math.pi * float(np.clip((t - a) / d, 0, 1)))
s1 = lambda a, b, x: float(sm(a, b, x))


def idle(t):
    br = math.sin(t * TAU * 2) * 0.03
    look = 0.5 * (s1(0.18, 0.24, t) - s1(0.45, 0.5, t)) - 0.6 * (s1(0.6, 0.66, t) - s1(0.86, 0.92, t))
    tilt = 0.25 * (s1(0.3, 0.34, t) - s1(0.42, 0.46, t))
    return {'body': qax(X, br * 0.5), 'neck': qax(X, -br), 'head': qmul(qax(BZ, look), qax(BY, tilt)), 'tail': qax(X, math.sin(t * TAU * 2 + 1) * 0.06)}


def hop(t):
    air = bump(t, 0.22, 0.5)
    crouch = bump(t, 0, 0.25) * 0.7 + bump(t, 0.72, 0.28) * 0.5
    up = air * 0.06 - crouch * 0.01
    pitch = 0.22 * crouch - 0.1 * air
    return {'_root': (0, up, 0), 'body': qax(X, pitch), 'neck': qax(X, -pitch * 0.8), 'leg.L': qax(X, 0.35 * air - 0.25 * crouch),
            'leg.R': qax(X, 0.35 * air - 0.25 * crouch), 'tail': qax(X, -0.2 * air + 0.15 * crouch)}


def peck(t):
    down = s1(0.0, 0.25, t) * (1 - s1(0.8, 1.0, t))
    stab = 0.3 * (bump(t, 0.25, 0.2) + bump(t, 0.52, 0.2))
    return {'body': qax(X, 0.5 * down), 'neck': qax(X, 0.35 * down + stab), 'head': qax(X, 0.25 * down + stab * 0.5), 'tail': qax(X, -0.3 * down)}


def fly(t):
    flap = 0.62 * math.cos(t * TAU)
    out = {}
    for s, sg in (('L', 1), ('R', -1)):
        out['wing.' + s] = qax(BY, sg * flap)
        out['hand.' + s] = qmul(qax(BY, sg * 0.45 * flap), qax(BZ, -sg * 0.18 * max(0, -flap)))
    bob = math.cos(t * TAU) * 0.012
    out.update({'_root': (0, 0.06 + bob, 0), 'body': qax(X, 0.3), 'neck': qax(X, -0.25), 'head': qax(X, -0.1), 'tail': qax(X, -0.3),
                'leg.L': qax(X, 1.25), 'leg.R': qax(X, 1.25), '_wings': 1.0})
    return out


def clips():
    out = {}
    for name, frames, fn in (('idle', 72, idle), ('hop', 12, hop), ('peck', 18, peck), ('fly', 8, fly)):
        times = np.arange(frames + 1) / 24.0
        tracks = {b[0]: {'translation': [], 'rotation': [], 'scale': []} for b in BONES}
        for f in range(frames + 1):
            pose = fn(f / frames)
            for bn, par, p in BONES:
                rest = np.asarray(p, float) - (np.asarray(BONES[par][2], float) if par is not None else 0)
                loc = rest + (np.asarray(pose['_root']) if bn == 'root' and '_root' in pose else 0)
                q = pose.get(bn, np.array([0, 0, 0, 1.0]))
                sc = pose.get('_wings', 0.01) if bn.startswith('wing.') else 1.0
                tracks[bn]['translation'].append(loc); tracks[bn]['rotation'].append(q); tracks[bn]['scale'].append([sc] * 3)
        out[name] = (times, tracks)
    return out


# ------------------------------------------------------------------ painting
def paint(G, E):
    T = fields(G)
    H, W = T['H'], T['W']
    out = np.zeros((H, W, 3), np.float32)
    names = [t.name for t in G['tubes']]
    tname = np.array(names)[T['tube']]
    S = spheres_of(G['tubes'], skip=('wing_l', 'wing_r'))
    P, N, ok = T['P'], T['N'], T['ok']
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    part = np.array(G['parts'])[T['part']]
    tone = form(T, k=1.5) - 1.3 * ao(T, S) - ground(T, 0.06, 0.6) - under(T, 0.4)
    # crow black with the blue-violet sheen on the lit planes (painted as colour), a cooler green-blue on the neck
    CROW = ramp_hex(['#0f0f15', '#15151d', '#1b1b26', '#22222f', '#2a2a3a', '#333347', '#3d3d56', '#484a68', '#55587c', '#646993'])
    NECKC = ramp_hex(['#0f1115', '#14171d', '#1a1e25', '#20262e', '#272f39', '#2f3945', '#384553', '#425263', '#4d6074', '#5a7088'])
    BILL = ramp_hex(['#0a0a0c', '#111114', '#19191d', '#222227', '#2c2c33', '#38383f', '#46464e'])
    SHEEN = hx('#6a62b0')       # the blue-violet gloss on the lit feather planes
    flow = np.array([1 if not (n.startswith('wingf') or n.startswith('tail') or n.startswith('prim') or n.startswith('sec')) else -1 for n in names])[T['tube']]
    # feathers: overlapping rows of small contour feathers (body, head, coverts), long flight feathers with dark
    # shaft lines and edges on the folded wings, the tail and the open wings
    sc, a, b, _ = scales(T, cw=7.0, ch=6.0, seed=5, flow=1, lit=0.9, gap=-1.1)
    sc_r, a_r, b_r, _ = scales(T, cw=7.0, ch=6.0, seed=5, flow=-1, lit=0.9, gap=-1.1)
    feath = np.where(flow > 0, sc, sc_r)
    long_ = np.char.startswith(tname, 'tail') | np.char.startswith(tname, 'prim') | np.char.startswith(tname, 'sec')
    wingf = np.char.startswith(tname, 'wingf')
    X_, Y_ = T['X'], T['Y']
    colw = 9
    shaft = ((X_ + (hash2(Y_ // 40, np.zeros_like(Y_), 3) * 0).astype(int)) % colw)
    flight = np.where(shaft == 0, -1.2, np.where(shaft == colw // 2, 0.5, (shaft / colw - 0.5) * 0.5))
    fl_zone = wingf & (z < 0.0) | long_
    tex_t = np.where(fl_zone, flight, feath * 0.8) + relief(T, 1.6, 4.0, 0.35, seed=7, low=0.3)
    body_ = ok & ~np.isin(part, ['leg_l', 'leg_r'])
    neck = (part == 'body') & (z > 0.06) | ((part == 'head') & (y < 0.26))
    put(out, body_ & ~neck, CROW, tone + tex_t + 0.35, 0.3)
    put(out, body_ & neck, NECKC, tone + tex_t * 0.9 + 0.35, 0.3)
    # the iridescence: the lit planes of the back, wings, tail and crown take a blue-violet gloss, the hackles a greener blue
    # (whole feathers: the free half of each contour feather, the outer vane of each flight feather; stepped amounts)
    vane = np.where(sc > -0.5, sc, -1)
    vane_r = np.where(sc_r > -0.5, sc_r, -1)
    tipf = np.where(flow > 0, vane, vane_r) > 0.02
    outer = (shaft >= 1) & (shaft <= colw // 2 - 1)
    lit = np.clip(form(T, L=(-0.2, 1.0, 0.25), k=1.0) - 0.15, 0, 1)
    gl = body_ & np.where(fl_zone, outer, tipf) & (lit > 0.12)
    k_ = (np.floor(np.clip(lit[gl] * 0.62, 0, 0.5) / 0.12) * 0.12)[:, None]
    out[gl] = out[gl] * (1 - k_) + np.where(neck[gl][:, None], hx('#4e7488'), SHEEN) * k_
    # the open wings' undersides a duller grey-black
    wingo = np.isin(part, ['wing_l', 'wing_r'])
    put(out, ok & wingo & (N[..., 1] < -0.2), ramp_hex(['#101014', '#16161c', '#1c1c24', '#23232c', '#2a2a35', '#33333f']), tone * 0.6 + flight * 0.8, 0.45)
    # the bill: black horn, a lit ridge along the culmen, the gape line, the nasal bristles over its base
    bill = tname == 'bill'
    put(out, ok & bill, BILL, form(T, k=1.8) + relief(T, 1.2, 6.0, 0.25, seed=3, low=0.2) - under(T, 0.4), 0.42)
    gape = bill & (np.abs(y - (0.2655 - (z - 0.19) * 0.02)) < 0.0009) & (np.abs(N[..., 1]) < 0.7) & (z < 0.233)
    out[gape] = BILL[0]
    bristle = ok & (bill & (z < 0.2) & (y > 0.276)) | ((part == 'head') & (z > 0.186) & (y > 0.272))
    put(out, bristle, CROW, tone + feath * 0.5 - 0.3, 0.38)
    # legs: black scaly tarsi (scutes across the front), the feathered tibia, the toes' segments, claws
    leg = np.isin(part, ['leg_l', 'leg_r'])
    trous = leg & (y > 0.07)
    put(out, ok & trous, CROW, tone + feath * 0.7, 0.3)
    LEG = ramp_hex(['#070708', '#0e0e10', '#161618', '#1f1f22', '#29292d', '#35353a'])
    scute = np.where((Y_ % 4) == 0, -1.0, np.where((Y_ % 4) == 1, 0.6, 0.0))
    put(out, ok & leg & ~trous, LEG, form(T, k=1.4) + scute - ground(T, 0.03, 0.5), 0.45)
    # the eyes: one small dark round shape each, set just behind the bill base on a plate lined up with its facet
    paint_eye(out, T, tname, E, EYES['crow'], skin=part == 'head')
    return to_u8(out)


def build(view=False):
    M = build_model()
    E = place_eyes(M, dict(x=0.034, y=0.279, z=0.172, axis=(1.0, 0.08, 0.3), w=0.0049, h=0.0047, shape='round'), rise=0.0012, depth=0.0025)
    G = M.build(atlas=(1024, 1024), dens=900)
    tex = paint(G, E)
    J, W = skin(G)
    png = io.BytesIO(); Image.fromarray(tex).save(png, 'PNG', optimize=True)
    write_skinned_glb(os.path.join(OUT, 'crow.glb'), G['P'], G['N'], G['UV'], G['F'], png.getvalue(), J, W, BONES, clips(), name='crow', rough=0.62,
                      extras={'source': 'blocky low-poly build (art/lowpix/animals/blocky_crow.py)', 'tris': int(len(G['F']))})
    print('crow tris', len(G['F']), 'png', png.tell())
    if view: review(G, tex)


def review(G, tex):
    from view3 import render, sheet
    os.makedirs(ART, exist_ok=True)
    keep = ~np.isin(np.array(G['parts'])[G['part'][G['F'][:, 0]]], ['wing_l', 'wing_r'])
    P, F, UV = G['P'], G['F'][keep], G['UV']
    t = tex.astype(np.float32)
    head = P[G['part'] == G['parts'].index('head')]
    fr = (head.min(0) - 0.01, head.max(0) + 0.01)
    tiles = [(render(P, F, UV, t, yaw=0.0, pitch=0.12), 'front'), (render(P, F, UV, t, yaw=np.pi / 2, pitch=0.08), 'side'),
             (render(P, F, UV, t, yaw=0.8, pitch=0.3), '3/4'), (render(P, G['F'], UV, t, yaw=0.3, pitch=0.9), 'open wings (bind pose)'),
             (render(P, F, UV, t, yaw=0.9, pitch=0.1, frame=fr, size=(480, 400)), 'face'), (Image.fromarray(tex).resize((400, 400), Image.NEAREST), 'atlas')]
    sheet(tiles, 3).save(os.path.join(ART, 'crow.png'))


if __name__ == '__main__':
    build(view='--view' in sys.argv)
