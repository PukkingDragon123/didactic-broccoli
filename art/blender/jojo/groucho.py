"""The disguise: novelty glasses with a fake nose and a bushy fake moustache (and the eyebrows that come with them),
worn by the old American tourist in src/jojo/oldman.js, who believes nobody can tell it's him. Thick black plastic
rims (no lenses), a bridge, temples hooked behind the ears, a big pink plastic nose with its nostrils, a droopy brush
of a moustache and two caterpillar brows, all on one painted atlas. Static, about 600 tris.

Modelled in head units (src/staff/looks.js headUnits: 1 = 1/20 of the head's height; chin -4, nose 1.8, eyes 6,
brows 8, crown 16, face plane z ~10.8, x across): Blender x across, z up, -y forward (the glTF export turns that into
the head group's x, y up, +z forward).

    GG_FACET=1 tools/blender.sh art/blender/jojo/groucho.py [--preview]
"""
import math
import os
import sys

os.environ.setdefault('GG_FACET', '1')
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..', 'toys', 'sabaku'), os.path.join(HERE, '..', 'toys', 'lib')]
from _bz import *  # noqa: E402,F401,F403
import numpy as np  # noqa: E402
import facet  # noqa: E402

facet.TRIS = (500, 640, 700)
tk.reset()
F = Fig('jojo', 'groucho', size=512)
B = Build()
EYE_Y = -12.2   # (blender y of the rims: in front of the face plane)


def P(x, y, z):
    """Head units (x across, y up, z forward) -> Blender (x, -z, y)."""
    return (x, -z, y)


def hard(cage, name, region, hi=2, sculpt=None):
    high = tk.copy(cage, name + '_hi')
    tk.subsurf(high, hi)
    if sculpt:
        sculpt(high)
    tk.set_region(high, region)
    tk.triangulate(cage)
    cage.name = name
    cage['facet'] = 1
    return cage, high


def tufts(amp=0.14, f=5.0, seed=1):
    """Brush-hair clumps on a moustache / brow sculpt."""
    rng = np.random.default_rng(seed)
    ph = rng.uniform(0, 6.28, 3)

    def sc(o):
        V = tk.verts(o)
        N = tk.vnormals(o)
        k = amp * (np.sin(V[:, 0] * f + ph[0]) * np.sin(V[:, 2] * f * 1.3 + ph[1]) + 0.5 * np.sin(V[:, 1] * f * 2.1 + ph[2]))
        tk.set_verts(o, V + N * k[:, None])
    return sc


# ------------------------------------------------------------------ the frames
for side, sx in (('l', 1), ('r', -1)):
    c = P(sx * 3.05, 6.0, 12.5)
    loop = [(c[0] + 2.2 * math.cos(t) * (1.0 + 0.04 * math.cos(2 * t)), c[1], c[2] + 2.05 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 14, endpoint=False)]
    rim = tk.tube('rim_' + side, loop, 0.42, n=4, closed=True, squash=0.75)
    B.add('glasses', hard(rim, 'rim_' + side, 'frame'))
    temple = tk.tube('temple_' + side, [P(sx * 5.4, 6.3, 12.2), P(sx * 6.6, 6.5, 10.4), P(sx * 7.0, 6.6, 4.0), P(sx * 6.9, 6.0, 1.0), P(sx * 6.6, 4.8, 0.2)],
                     [0.34, 0.3, 0.28, 0.27, 0.25], n=5, cap0='round', cap1='round')
    B.add('glasses', hard(temple, 'temple_' + side, 'frame', hi=1))
    hinge = tk.rbox('hinge_' + side, (0.9, 0.7, 0.9), P(sx * 5.35, 6.25, 12.15), bevel=0.15, segs=1)
    B.add('glasses', hard(hinge, 'hinge_' + side, 'frame', hi=1))
bridge = tk.tube('bridge', [P(-1.0, 6.35, 12.6), P(0, 6.75, 12.9), P(1.0, 6.35, 12.6)], [0.32, 0.36, 0.32], n=6)
B.add('glasses', hard(bridge, 'bridge', 'frame', hi=1))

# ------------------------------------------------------------------ the nose: a big pink plastic bulb
nose = tk.loft('nose', [
    {'c': P(0, 6.2, 12.6), 'w': 1.5, 'ht': 0.7, 'hb': 0.7},
    {'c': P(0, 4.8, 13.4), 'w': 1.9, 'ht': 0.9, 'hb': 0.9},
    {'c': P(0, 3.5, 14.1), 'w': 2.5, 'ht': 1.2, 'hb': 1.1},
    {'c': P(0, 2.4, 14.6), 'w': 3.4, 'ht': 1.6, 'hb': 1.3},
    {'c': P(0, 1.6, 14.3), 'w': 2.6, 'ht': 1.2, 'hb': 1.0},
], n=10, up=(0, -1, 0), cap0='round', cap1='round')
B.add('glasses', low(nose, 'nose', 80, hi=3, region='nose'))
for side, sx in (('l', 1), ('r', -1)):
    wing = tk.loft('wing_' + side, [{'c': P(sx * 0.9, 2.5, 13.6), 'w': 1.3, 'h': 0.7}, {'c': P(sx * 1.5, 2.1, 13.2), 'w': 1.4, 'h': 0.75},
                                    {'c': P(sx * 1.6, 1.7, 12.7), 'w': 0.9, 'h': 0.5}], n=6, cap0='round', cap1='round')
    B.add('glasses', low(wing, 'wing_' + side, 24, region='nose'))

# ------------------------------------------------------------------ the moustache and the brows
mous = tk.loft('moustache', [
    {'c': P(-4.4, -1.3, 11.2), 'w': 0.8, 'h': 0.55},
    {'c': P(-3.2, -0.4, 12.4), 'w': 1.9, 'ht': 1.0, 'hb': 0.8},
    {'c': P(-1.5, 0.2, 13.3), 'w': 2.5, 'ht': 1.3, 'hb': 0.9},
    {'c': P(0.0, 0.4, 13.7), 'w': 2.3, 'ht': 1.2, 'hb': 0.9},
    {'c': P(1.5, 0.2, 13.3), 'w': 2.5, 'ht': 1.3, 'hb': 0.9},
    {'c': P(3.2, -0.4, 12.4), 'w': 1.9, 'ht': 1.0, 'hb': 0.8},
    {'c': P(4.4, -1.3, 11.2), 'w': 0.8, 'h': 0.55},
], n=8, up=(0, -0.4, 1), cap0='point', cap1='point')
B.add('glasses', low(mous, 'moustache', 100, hi=3, region='fur', sculpt=tufts(0.16, 4.0, 2)))
for side, sx in (('l', 1), ('r', -1)):
    brow = tk.loft('brow_' + side, [
        {'c': P(sx * 1.2, 8.5, 12.5), 'w': 0.7, 'h': 0.45},
        {'c': P(sx * 2.6, 9.15, 12.5), 'w': 1.2, 'ht': 0.75, 'hb': 0.5},
        {'c': P(sx * 4.2, 9.0, 12.0), 'w': 1.1, 'ht': 0.7, 'hb': 0.45},
        {'c': P(sx * 5.4, 8.4, 11.2), 'w': 0.6, 'h': 0.35},
    ], n=6, up=(0, -0.3, 1), cap0='round', cap1='point')
    B.add('glasses', low(brow, 'brow_' + side, 36, hi=3, region='fur', sculpt=tufts(0.1, 5.0, 3 if sx > 0 else 4)))

B.commit(F, kinds={'glasses': 'gloss'})


def make_rig():
    from rig import Rig
    R = Rig()
    R.bone('root', (0, 0, 0))
    for p in F.parts:
        R.attach(p.low, 'root')
    return R


def paint(P_, pt):
    sh = P_.shade(light=0.3, ao=0.8, cav=1.1)
    P_.fill('frame', pt.ramp('#1e1a1e', 6, light=0.42, dark=0.5), tone=sh, base=0.2, brush='gloss')
    P_.fill('nose', pt.ramp('#e7a08c', 7, shift=0.05, light=0.36), tone=sh, base=0.12, brush='gloss')
    P_.fill('fur', pt.ramp('#2a2426', 6, light=0.35, dark=0.5), tone=sh, base=0.1, brush='fur')
    # the nostrils: two dark ovals under the bulb
    X, Y, Z = P_.X, P_.Y, P_.Z
    for sx in (1, -1):
        d = np.sqrt(((X - sx * 0.9) / 0.55) ** 2 + ((Z - 1.7) / 0.32) ** 2)
        P_.flat(P_.region('nose') & (d < 1.0) & (Y > -14.2), '#5a2a26')
    P_.clusters()
    return P_.done()


run(F, make_rig, paint, frames=1, skip=[], cams=[((14, -40, 14), (0, -12, 5)), ((-30, -30, 12), (0, -10, 5))])
