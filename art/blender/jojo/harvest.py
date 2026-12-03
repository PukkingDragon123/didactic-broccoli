"""Harvest: one of the Harvest boy's swarm (the bizarre homage, src/jojo/harvest*.js): a 3.5 cm worker creature that
scurries about collecting coins. Original design: a domed, ridged head with a keel crest that forks into two
antenna-like prongs tipped with knobs, round ink eyes low on the face, a short thorax and a four-segment abdomen
banded like a pill bug's, six jointed legs. Honey-amber chitin with umber bands, a cream underside.
Faceted low-poly (FACET.md), well under 600 tris, one painted atlas, rigged with three clips:
    scurry  a 12-frame tripod gait (loops)
    wave    rears up and waves a front leg (36 frames)
    idle    looks about, breathes (48 frames, loops)
A point pt_coin on its back (where it carries its coin).

    GG_FACET=1 tools/blender.sh art/blender/jojo/harvest.py [--preview] [--fast]
Writes art/blender/toys/_build/jojo/harvest.glb (+ .meta.json); art/blender/jojo/pack.mjs packs it for the game.
"""
import math
import os
import sys

os.environ.setdefault('GG_FACET', '1')
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..', 'toys', 'sabaku'), os.path.join(HERE, '..', 'toys', 'lib')]
from _bz import *  # noqa: E402,F401,F403  (tk, Fig, V3, low, Build, limb, blob, run)
import numpy as np  # noqa: E402
import facet  # noqa: E402
import kit  # noqa: E402

facet.TRIS = (480, 590, 600)   # (a swarm creature: well under 600 tris, not a figure's 1100-1700)

tk.reset()
F = Fig('jojo', 'harvest', size=1024)
B = Build()


def ridged(amp=0.22, period=2.1):
    """Transverse ridges across the head's top (the sculpt only)."""
    def sc(o):
        V = tk.verts(o)
        N = tk.vnormals(o)
        up = np.clip((V[:, 2] - 8.0) / 5.0, 0, 1)
        k = amp * up * np.maximum(0, np.cos((V[:, 1] + 30) * 2 * math.pi / period)) ** 3
        tk.set_verts(o, V + N * k[:, None])
    return sc


def banded(y0, y1, amp=0.35):
    """The abdomen's segment lips: each segment's rear edge stands proud (the sculpt only)."""
    def sc(o):
        V = tk.verts(o)
        N = tk.vnormals(o)
        segs = np.linspace(y0, y1, 5)
        k = np.zeros(len(V))
        for a, b in zip(segs, segs[1:]):
            t = np.clip((V[:, 1] - a) / (b - a), 0, 1)
            k += amp * ((V[:, 1] >= a) & (V[:, 1] < b)) * (t ** 2.2)
        k *= np.clip((V[:, 2] - 4.0) / 3.0, 0.15, 1)   # (less on the underside)
        tk.set_verts(o, V + N * k[:, None])
    return sc


def hard(cage, name, region, hi=2, sculpt=None):
    """A thin piece modelled at its game resolution: the cage itself is the faceted game mesh (no collapse, which
    would fold a thin leg to a sliver), its subdivided copy the sculpt it is baked from."""
    high = tk.copy(cage, name + '_hi')
    tk.subsurf(high, hi)
    if sculpt:
        sculpt(high)
    tk.set_region(high, region)
    tk.triangulate(cage)
    cage.name = name
    cage['facet'] = 1
    cage['facet_keep'] = 1
    return cage, high


def tube4(name, pts, radii, n=4, cap0='flat', cap1='point', roll=45.0):
    rings = [{'c': p, 'w': 2 * r, 'h': r, 'e': 2.0, 'roll': roll} for p, r in zip(pts, radii)]
    return tk.loft(name, rings, n=n, cap0=cap0, cap1=cap1)


def gem(name, c, r, n=5, squash=(1, 1, 1)):
    """A small faceted knob (a bipyramid): 2n triangles."""
    o = tk.lathe(name, [(0, -r), (r, 0), (0, r)], n=n)
    tk.scale(o, squash)
    tk.move(o, tuple(c))
    return o


# ------------------------------------------------------------------ head (faces -Y), crest, prongs, mandibles
head = tk.loft('head', [
    {'c': (0, -19.0, 6.6), 'w': 6.0, 'ht': 2.8, 'hb': 2.4, 'e': 2.3},
    {'c': (0, -18.0, 7.3), 'w': 9.8, 'ht': 4.8, 'hb': 3.6, 'e': 2.4},
    {'c': (0, -15.4, 7.9), 'w': 12.0, 'ht': 6.0, 'hb': 4.0, 'e': 2.5},
    {'c': (0, -12.2, 8.0), 'w': 11.2, 'ht': 5.6, 'hb': 3.8, 'e': 2.5},
    {'c': (0, -9.8, 7.4), 'w': 7.6, 'ht': 4.2, 'hb': 3.0, 'e': 2.3},
], n=14, cap0='round', cap1='round')
B.add('head', low(head, 'head_m', 104, hi=3, region='chitin', sculpt=ridged()))
crest = tk.loft('crest', [
    {'c': (0, -17.9, 10.9), 'w': 1.0, 'h': 0.7},
    {'c': (0, -15.8, 13.7), 'w': 1.7, 'ht': 1.9, 'hb': 1.2},
    {'c': (0, -13.0, 14.5), 'w': 1.9, 'ht': 2.0, 'hb': 1.2},
    {'c': (0, -10.9, 13.4), 'w': 1.6, 'ht': 1.3, 'hb': 1.2},
], n=4, cap0='point', cap1='flat')
B.add('head', hard(crest, 'crest', 'horn'))
for nm, sx in (('prong_l', 1), ('prong_r', -1)):
    P_ = [(sx * 0.5, -11.6, 13.8), (sx * 2.0, -9.6, 16.2), (sx * 3.6, -7.2, 17.4)]
    B.add('head', hard(tube4(nm, P_, [0.85, 0.62, 0.5], cap1='flat'), nm, 'horn'))
    B.add('head', hard(gem(nm + '_knob', (sx * 3.9, -6.7, 17.5), 1.05, n=5, squash=(1, 1, 0.9)), nm + '_knob', 'knob'))
for nm, sx in (('mand_l', 1), ('mand_r', -1)):   # the little mandibles under the face
    P_ = [(sx * 1.7, -17.8, 4.7), (sx * 1.9, -19.4, 4.2), (sx * 0.9, -20.3, 3.9)]
    B.add('head', hard(tube4(nm, P_, [0.75, 0.55, 0.32], n=3, roll=90), nm, 'horn'))

# ------------------------------------------------------------------ thorax
thorax = tk.loft('thorax', [
    {'c': (0, -10.2, 6.5), 'w': 6.0, 'ht': 2.9, 'hb': 2.4},
    {'c': (0, -8.0, 6.9), 'w': 9.0, 'ht': 4.1, 'hb': 3.2, 'e': 2.3},
    {'c': (0, -4.2, 6.8), 'w': 9.8, 'ht': 4.4, 'hb': 3.3, 'e': 2.3},
    {'c': (0, -1.2, 6.3), 'w': 8.0, 'ht': 3.7, 'hb': 3.0},
], n=12, cap0='round', cap1='round')
B.add('body', low(thorax, 'thorax', 60, region='chitin'))

# ------------------------------------------------------------------ abdomen: four banded segments
abd = tk.loft('abd', [
    {'c': (0, -2.2, 6.1), 'w': 8.2, 'ht': 3.6, 'hb': 3.0},
    {'c': (0, 0.6, 6.3), 'w': 11.4, 'ht': 4.9, 'hb': 3.8, 'e': 2.2},
    {'c': (0, 4.0, 6.4), 'w': 12.6, 'ht': 5.4, 'hb': 4.0, 'e': 2.2},
    {'c': (0, 7.6, 6.3), 'w': 12.0, 'ht': 5.2, 'hb': 3.9, 'e': 2.2},
    {'c': (0, 10.8, 6.1), 'w': 10.4, 'ht': 4.5, 'hb': 3.4, 'e': 2.2},
    {'c': (0, 13.6, 5.9), 'w': 7.6, 'ht': 3.5, 'hb': 2.7},
    {'c': (0, 15.6, 5.8), 'w': 4.2, 'ht': 2.0, 'hb': 1.6},
], n=14, cap0='round', cap1='round')
B.add('abd', low(abd, 'abdomen', 116, region='chitin', hi=3, sculpt=banded(-1.1, 14.8)))

# ------------------------------------------------------------------ six legs (hip, knee, ankle, foot): short, sturdy
LEGS = {
    1: [(3.4, -7.4, 4.6), (7.0, -9.8, 6.6), (8.8, -11.8, 2.6), (9.2, -12.6, 0.05)],
    2: [(4.0, -4.4, 4.2), (8.0, -4.6, 6.2), (10.0, -4.8, 2.4), (10.4, -5.0, 0.05)],
    3: [(3.8, -1.6, 4.0), (7.4, 0.6, 5.8), (9.2, 2.8, 2.4), (9.6, 3.4, 0.05)],
}
for i, pts in LEGS.items():
    for side, sx in (('l', 1), ('r', -1)):
        P_ = [(sx * x, y, z) for x, y, z in pts]
        B.add(f'leg_{side}{i}', hard(tube4(f'leg_{side}{i}', P_, [1.25, 1.05, 0.8, 0.55]), f'leg_{side}{i}', 'leg'))

B.commit(F)
kit.point('coin', (0, 4.4, 12.0), 'abd')


def make_rig():
    from rig import Rig
    R = Rig()
    R.bone('root', (0, 0, 0.5))
    R.bone('body', (0, -4.2, 6.4), parent='root')
    R.bone('head', (0, -10.2, 7.4), parent='body')
    R.bone('abd', (0, -1.6, 6.3), parent='body')
    for i, pts in LEGS.items():
        for side, sx in (('l', 1), ('r', -1)):
            R.bone(f'leg_{side}{i}', (sx * pts[0][0], pts[0][1], pts[0][2]), parent='body')
    for p in F.parts:
        R.attach(p.low, p.bone)
    k = R.key
    legs = [f'leg_{s}{i}' for i in (1, 2, 3) for s in 'lr']
    allb = ['root', 'body', 'head', 'abd'] + legs
    sx = lambda nm: 1 if nm[4] == 'l' else -1  # noqa: E731
    A = {'leg_l1', 'leg_r2', 'leg_l3'}   # the two tripods

    # scurry: tripod gait, 12 frames a stride (loops); a forward swing is -sx about Z, a lift -sx about Y
    with R.action('scurry'):
        for f in (0, 6, 12):
            ph = (f // 6) % 2
            for nm in legs:
                fw = (nm in A) == (ph == 0)
                k(nm, f, rot=[('Z', -sx(nm) * (16 if fw else -16))], ease='LINEAR')
            k('body', f, move=(0, 0, 0.0), rot=('Y', 2.5 if ph else -2.5))
            k('abd', f, rot=('Z', 4 if ph else -4))
            k('head', f, rot=('Z', -3 if ph else 3))
        for f in (3, 9):   # mid-swing: the swinging tripod lifts, the body rides up
            ph = (f // 6) % 2
            for nm in legs:
                fw = (nm in A) == (ph == 0)
                k(nm, f, rot=[('Z', 0), ('Y', -sx(nm) * 14)] if fw else [('Z', 0)], ease='LINEAR')
            k('body', f, move=(0, 0, 0.45))
            k('abd', f, rot=('Z', 0))
            k('head', f, rot=('Z', 0))
        k('root', 0)
        k('root', 12)

    # wave: rears up on its back legs and waves the front left leg, head cocked, abdomen wagging
    with R.action('wave'):
        for b in allb:
            k(b, 0)
        k('body', 6, rot=('X', 22), move=(0, 1.0, 1.6), ease='BACK')
        k('head', 6, rot=[('X', -12), ('Y', 10)])
        for nm in ('leg_r1',):
            k(nm, 6, rot=[('Y', 20), ('Z', 10)])
        for i, f in enumerate(range(8, 32, 4)):
            k('leg_l1', f, rot=[('Y', -58), ('X', -20), ('Z', -22 if i % 2 else 18)])
            k('abd', f, rot=('Z', 7 if i % 2 else -7))
            k('head', f, rot=[('X', -12), ('Y', 14 if i % 2 else 6)])
        k('leg_l1', 6, rot=[('Y', -40), ('X', -20)])
        for nm in ('leg_l2', 'leg_r2'):
            k(nm, 6, rot=('X', -8))
            k(nm, 30, rot=('X', -8))
        k('body', 30, rot=('X', 22), move=(0, 1.0, 1.6))
        for b in allb:
            k(b, 36)

    # idle: a look round, a breath, a foot shuffle (loops)
    with R.action('idle'):
        for b in allb:
            k(b, 0)
        k('head', 10, rot=('Z', 22))
        k('head', 18, rot=('Z', 22))
        k('head', 28, rot=('Z', -18))
        k('head', 36, rot=('Z', -18))
        k('abd', 12, rot=('X', -3), scale=(1.04, 1.0, 1.05))
        k('abd', 24, rot=('X', 1))
        k('abd', 36, rot=('X', -3), scale=(1.04, 1.0, 1.05))
        k('leg_l2', 20, rot=[('Y', -10), ('Z', -8)])
        k('leg_l2', 24)
        k('leg_r1', 38, rot=[('Y', 10), ('Z', 6)])
        k('leg_r1', 42)
        for b in allb:
            k(b, 48)
    return R


def paint(P, pt):
    X, Y, Z = P.X, P.Y, P.Z
    sh = P.shade(light=0.15, ao=0.85, cav=1.1)
    under = np.clip((4.6 - Z) / 2.2, 0, 1)          # the pale underside
    body = P.region('chitin')
    AMBER = pt.ramp('#cf9a32', 7, shift=0.06, light=0.36)
    CREAM = pt.ramp('#ecd9a6', 6, light=0.3)
    UMBER = pt.ramp('#5a3420', 6, shift=0.05, light=0.3, dark=0.6)
    P.fill(body & (under < 0.5), AMBER, tone=sh, base=0.1, brush='chitin')
    P.fill(body & (under >= 0.5), CREAM, tone=sh, base=0.15, brush='pvc')
    # the abdomen's bands: the front of every segment (tucked under the lip of the one before) in umber
    segs = np.linspace(-1.1, 14.8, 5)
    for a, b in zip(segs, segs[1:]):
        t = (Y - a) / (b - a)
        P.fill(body & (Y > -1.0) & (t >= 0) & (t < 0.24) & (under < 0.6), UMBER, tone=sh, base=0.05, brush='chitin')
    # a darker saddle down the back of the thorax and a mask round the eyes
    P.fill(body & (Y > -9.6) & (Y < -1.8) & (np.abs(X) < 1.8 + 0.25 * (Z - 8.6)) & (Z > 8.8), UMBER, tone=sh, brush='chitin')
    P.fill(body & (Y < -15.6) & (Z > 5.4) & (Z < 8.8) & (np.abs(X) > 1.2), pt.ramp('#a8701e', 6, light=0.3), tone=sh, base=0.05)
    P.fill('horn', UMBER, tone=sh, base=0.1, brush='chitin')
    P.fill('knob', pt.ramp('#e7b847', 6, light=0.4), tone=sh, base=0.2, brush='gloss')
    P.fill('leg', pt.ramp('#6a4024', 6, shift=0.05, light=0.32), tone=sh, base=0.08, brush='chitin')
    # the eyes: solid ink, slightly uneven (low on the face, either side of the snout)
    for sxx, r in ((1, 1.55), (-1, 1.45)):
        c = (sxx * 3.7, -17.5, 7.6)
        ax = np.array([sxx * 0.62, -0.78, 0.05])
        P.eye(c, ax / np.linalg.norm(ax), r, ry=r * 1.18, where=body, scale=1.0, hi=False, bead='#1a1210')
    P.lines(['chitin'], ['horn', 'leg'], step=1)
    P.clusters()
    return P.done()


run(F, make_rig, paint, frames=48, skip=[(a, b) for a in B.p for b in B.p if a < b],
    cams=[((40, -52, 30), (0, -2, 7)), ((-36, 44, 30), (0, 0, 7))])
