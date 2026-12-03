"""GACHA GARAGE: your Stand (the bizarre homage, src/jojo/stand.js). An original humanoid spirit built like a capsule
machine: its head a mechanical face (lens eyes, a vent grille for a mouth, crank-knob ears) sealed in a clear capsule
dome that sits in a coloured capsule cup; a coin slot and a hand crank set in a cream enamel plate on its chest;
capsule-shell shoulder and knee pads (two-tone halves with their seam); forearms that end in prize chutes, each with a
hinged flap, a thumb and three stubby fingers round the mouth (the capsules come out of there); a belt whose buckle is
the coin-return cup; boots like a machine's square foot. Red enamel, cream, painted chrome, blue / yellow capsules.
Modelled at a tenth of its size in mm (210 mm = 2.1 m in the game: src/jojo/stand.js scales it), faceted low-poly
(FACET.md) under 10k tris, one painted 2048 atlas. Rigged, five clips:
    idle     floats, breathes, a slow look (48 frames, loops)
    summon   unfolds from a crouch, arms snapping open (24)
    barrage  alternating straight throws, chute flaps snapping (12, loops)
    throw    one overhand throw from the right chute (18)
    pose     a twisted, leaning stance, one hand across the dome, the other pointing (40)
Points: pt_chute_l / pt_chute_r (where a capsule leaves each hand).

    GG_FACET=1 tools/blender.sh art/blender/jojo/stand.py [--preview] [--fast]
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
import kit  # noqa: E402

facet.TRIS = (8000, 9600, 9900)   # (a 2 m Stand, not a 5 cm figure)
tk.reset()
F = Fig('jojo', 'stand', size=2048)
B = Build()
UPF = (0, -1, 0)   # (vertical lofts: the section's height axis is the front / back depth)


def vloft(name, rings, n=16, cap0='round', cap1='round'):
    """A loft up the z axis: rings (z, w, depth front, depth back, e, x, y)."""
    R_ = []
    for r in rings:
        z, w, df, db = r[:4]
        e = r[4] if len(r) > 4 else 2.4
        x = r[5] if len(r) > 5 else 0.0
        y = r[6] if len(r) > 6 else 0.0
        R_.append({'c': (x, y, z), 'w': w, 'ht': df, 'hb': db, 'e': e})
    return tk.loft(name, R_, n=n, up=UPF, cap0=cap0, cap1=cap1)


def mirror_x(fn):
    """Call fn(side, sx) for the left (+x) and right (-x) side."""
    for side, sx in (('l', 1), ('r', -1)):
        fn(side, sx)


def hard(cage, name, region, hi=2, sculpt=None):
    """A crisp mechanical piece at its game resolution: the cage is the faceted game mesh, its subdivided copy the
    sculpt it is baked from (no collapse)."""
    high = tk.copy(cage, name + '_hi')
    tk.subsurf(high, hi, keep_corners=True)
    if sculpt:
        sculpt(high)
    tk.set_region(high, region)
    tk.triangulate(cage)
    cage.name = name
    cage['facet'] = 1
    return cage, high


def ring(name, c, r, th, h, n=20, axis=(0, 0, 1)):
    """A flat ring band (a capsule seam, a lens bezel): a short tube of radius r, thickness th, height h about axis."""
    o = tk.lathe(name, [(r - th * 0.5, -h / 2), (r + th * 0.5, -h / 2), (r + th * 0.5, h / 2), (r - th * 0.5, h / 2)], n=n)
    orient(o, axis)
    tk.move(o, tuple(c))
    return o


def orient(o, axis):
    from mathutils import Vector
    a = Vector(axis).normalized()
    q = Vector((0, 0, 1)).rotation_difference(a)
    tk.transform(o, q.to_matrix().to_4x4())


def dome(name, c, r, axis=(0, 0, 1), n=16, rows=4, lip=0.0, squash=1.0):
    """A hemispherical shell cap (a capsule half) on axis, from its equator (lip: a short straight band below it)."""
    prof = []
    if lip:
        prof.append((r, -lip))
    for i in range(rows + 1):
        a = math.pi / 2 * i / rows
        prof.append((max(r * math.cos(a), 0) if i < rows else 0, r * math.sin(a) * squash))
    o = tk.lathe(name, prof, n=n)
    orient(o, axis)
    tk.move(o, tuple(c))
    return o


# ================================================================== head: capsule cup, mechanical face, clear dome
HC = np.array((0.0, -1.0, 190.0))   # the capsule's centre (equator)
cup = dome('cup', tuple(HC), 17.5, axis=(0, 0, -1), n=20, rows=4, lip=1.2, squash=0.82)
B.add('head', hard(cup, 'cup', 'cupred', hi=2))
B.add('head', hard(ring('seam', tuple(HC + (0, 0, 0.4)), 17.9, 1.4, 2.2, n=20), 'seam', 'cream'))
# the face inside: a rounded box, lens eyes, a brow visor, a grille, crank-knob ears, a little coin slot on the brow
face = vloft('face', [(178.0, 15, 6.5, 7.5, 3.0), (182.0, 20, 9.5, 9.5, 3.2), (190.0, 22, 11.0, 10.0, 3.4),
                      (198.0, 21, 10.5, 9.5, 3.2), (203.5, 15, 7.0, 7.0, 2.8)], n=16, cap0='flat', cap1='round')
B.add('head', low(face, 'face', 300, lo=1, hi=3, region='ivory'))
visor = vloft('visor', [(194.6, 21.4, 11.6, 2.0, 3.6, 0, -1.0), (197.4, 21.0, 11.4, 2.0, 3.6, 0, -0.6)], n=12, cap0='flat', cap1='flat')
B.add('head', hard(visor, 'visor', 'dark', hi=1))


def eye(side, sx):
    c = np.array((sx * 5.2, -11.2, 191.2))
    lens = tk.lathe('lens_' + side, [(0, -1.6), (3.4, -1.6), (3.4, 0.6), (2.6, 1.2), (0, 1.0)], n=12)
    orient(lens, (0, -1, 0))
    tk.move(lens, tuple(c))
    B.add('head', hard(lens, 'lens_' + side, 'lens'))
    B.add('head', hard(ring('bezel_' + side, tuple(c + (0, -0.6, 0)), 3.6, 1.1, 1.8, n=12, axis=(0, -1, 0)), 'bezel_' + side, 'chrome'))
    knob = tk.lathe('ear_' + side, [(0, -2.0), (3.0, -2.0), (3.0, 0.6), (1.5, 1.4), (1.5, 3.2), (2.4, 3.6), (2.4, 4.6), (0, 4.8)], n=10)
    orient(knob, (sx, 0, 0))
    tk.move(knob, (sx * 10.2, 0.0, 190.0))
    B.add('head', hard(knob, 'ear_' + side, 'chrome'))


mirror_x(eye)
grille = tk.rbox('grille', (9.0, 2.2, 4.4), (0, -10.6, 183.6), bevel=0.6, segs=1)
B.add('head', hard(grille, 'grille', 'chrome'))
for i, z in enumerate((182.4, 183.6, 184.8)):   # the grille's slots
    sl = tk.rbox(f'slot{i}', (7.0, 1.2, 0.5), (0, -11.3, z), bevel=0.15, segs=1)
    B.add('head', hard(sl, f'slot{i}', 'dark', hi=1))
coin = tk.rbox('browslot', (1.2, 1.6, 4.6), (0, -9.6, 200.4), bevel=0.3, segs=1)
B.add('head', hard(coin, 'browslot', 'dark', hi=1))
# the clear dome (its own part: glass in the game), a little proud of the cup's seam
glass = dome('dome', tuple(HC + (0, 0, 0.9)), 17.6, axis=(0, 0, 1), n=20, rows=5, lip=0.6, squash=1.04)
tk.drop_faces(glass, lambda C, N: N[:, 2] < -0.9)   # (open underneath: a shell, nothing across the face inside it)
B.add('dome', hard(glass, 'dome_m', 'glass'))

# ================================================================== neck, torso, chest plate, crank, coin slot
neck = vloft('neck', [(168.0, 13, 6, 6.5), (172.0, 11, 5.4, 5.6), (176.0, 11, 5.4, 5.6), (179.5, 12, 6, 6)], n=12)
B.add('chest', low(neck, 'neck', 60, region='chrome'))
for i, z in enumerate((171.0, 174.0, 177.0)):   # ribbed like a crank shaft
    B.add('chest', hard(ring(f'neckrib{i}', (0, 0.2, z), 6.4, 1.2, 1.2, n=12), f'neckrib{i}', 'chrome'))
torso = vloft('torso', [
    (114.0, 27, 9.5, 10.5, 2.6), (120.0, 30, 10.5, 11.0, 2.6), (130.0, 42, 13.4, 12.2, 2.8), (142.0, 54, 15.4, 13.4, 3.0),
    (154.0, 61, 16.0, 13.8, 3.0), (162.0, 58, 14.0, 12.8, 2.8), (168.0, 38, 9.4, 9.8, 2.4)], n=20, cap0='round', cap1='round')
B.add('chest', low(torso, 'torso', 720, lo=1, hi=3, region='red'))
# the chest plate (painted on: cream enamel, chrome-lined) with the coin slot (upper left) and the crank (centre)
slotp = tk.rbox('slotplate', (9.0, 2.4, 12.0), (9.0, -15.9, 150.0), bevel=0.8, segs=2)
B.add('chest', hard(slotp, 'slotplate', 'chrome'))
slot = tk.rbox('coinslot', (1.8, 1.6, 7.0), (9.0, -16.8, 150.0), bevel=0.3, segs=1)
B.add('chest', hard(slot, 'coinslot', 'dark', hi=1))
hub = tk.lathe('crankhub', [(0, -1.5), (8.2, -1.5), (8.2, 0.8), (6.6, 2.2), (2.4, 2.6), (2.4, 4.0), (0, 4.0)], n=20)
orient(hub, (0, -1, 0))
tk.move(hub, (-2.0, -15.6, 140.0))
B.add('chest', hard(hub, 'crankhub', 'chrome'))
arm_ = tk.tube('crankarm', [(-2.0, -19.4, 140.0), (-2.0, -19.6, 132.2)], [1.4, 1.2], n=6, cap0='round', cap1='round')
B.add('chest', hard(arm_, 'crankarm', 'chrome', hi=1))
knob_ = tk.lathe('crankknob', [(0, 0), (1.8, 0.2), (2.2, 2.0), (1.8, 4.6), (0, 4.8)], n=10)
orient(knob_, (0, -1, 0))
tk.move(knob_, (-2.0, -19.6, 131.4))
B.add('chest', hard(knob_, 'crankknob', 'knob'))

# ================================================================== hips: pelvis, belt, coin-return buckle
pelvis = vloft('pelvis', [(92.0, 32, 11.0, 11.5, 2.4), (100.0, 38, 12.5, 13.0, 2.6), (108.0, 35, 11.6, 12.0, 2.6),
                          (116.0, 28, 10.0, 10.8, 2.6)], n=18, cap0='round', cap1='round')
B.add('hips', low(pelvis, 'pelvis', 300, region='dark'))
belt = vloft('belt', [(106.0, 36.6, 12.0, 12.4, 2.7), (111.0, 33.6, 11.4, 11.8, 2.7)], n=18, cap0=None, cap1=None)
tk.fix_normals(belt)
B.add('hips', hard(belt, 'belt', 'cream'))
buckle = tk.rbox('buckle', (11.0, 4.0, 8.0), (0, -12.6, 109.5), bevel=1.2, segs=2)
B.add('hips', hard(buckle, 'buckle', 'chrome'))
cupr = tk.rbox('returncup', (7.0, 2.0, 4.0), (0, -14.4, 108.6), bevel=0.6, segs=1)
B.add('hips', hard(cupr, 'returncup', 'dark', hi=1))

# ================================================================== arms: capsule pads, upper arm, forearm, chute hand
SH = {'l': np.array((32.5, 0.5, 163.0)), 'r': np.array((-32.5, 0.5, 163.0))}
EL = {'l': np.array((39.0, 2.0, 129.0)), 'r': np.array((-39.0, 2.0, 129.0))}
WR = {'l': np.array((41.5, -1.0, 101.0)), 'r': np.array((-41.5, -1.0, 101.0))}


def arm(side, sx):
    s, e, w = SH[side], EL[side], WR[side]
    up = tk.tube('upper_' + side, [tuple(s + (0, 0, 2)), tuple(s + (sx * 1.2, 0, -8)), tuple((s + e) / 2 + (sx * 0.8, 0, 0)), tuple(e + (0, 0, 3))],
                 [10.2, 9.8, 8.6, 7.2], n=12, e=2.2)
    B.add('upper_' + side, low(up, 'upper_' + side, 200, region='red'))
    elbow = tk.lathe('elbow_' + side, [(0, -7.0), (5.6, -5.8), (7.3, 0), (5.6, 5.8), (0, 7.0)], n=10)
    tk.move(elbow, tuple(e))
    B.add('upper_' + side, hard(elbow, 'elbow_' + side, 'chrome'))
    # the capsule-shell pad: a two-tone half capsule over the shoulder (outer half blue, inner yellow) with its seam
    ax = np.array((sx * 0.72, 0, 0.69))
    pc = s + (sx * 2.0, 0, 3.0)
    pad = dome('pad_' + side, tuple(pc), 14.4, axis=tuple(ax), n=16, rows=4, lip=0.0, squash=0.9)
    B.add('upper_' + side, hard(pad, 'pad_' + side, 'shell_a'))
    B.add('upper_' + side, hard(ring('padseam_' + side, tuple(pc - ax * 0.6), 14.7, 1.2, 1.6, n=16, axis=tuple(ax)), 'padseam_' + side, 'cream'))
    B.add('upper_' + side, hard(ring('padlip_' + side, tuple(pc - ax * 2.6), 14.3, 1.4, 2.8, n=16, axis=tuple(ax)), 'padlip_' + side, 'shell_b'))
    # the forearm swelling into the chute housing
    fa = tk.tube('fore_' + side, [tuple(e + (0, 0, -2)), tuple(e + (w - e) * 0.45 + (sx * 0.6, 0, 0)), tuple(w + (0, 0, 2))],
                 [7.6, 8.6, 7.6], n=12, e=2.3)
    B.add('fore_' + side, low(fa, 'fore_' + side, 170, region='red'))
    cuff = ring('cuff_' + side, tuple(w + (0, 0, 2.6)), 8.0, 1.6, 3.2, n=12, axis=tuple((e - w) / np.linalg.norm(e - w)))
    B.add('fore_' + side, hard(cuff, 'cuff_' + side, 'cream'))
    # the chute: a squared housing below the wrist, its mouth on the palm side (facing in, toward the body's midline
    # when the arm hangs; forward once the arm swings out to throw)
    hc = w + (0, -0.8, -8.6)
    house = tk.rbox('chute_' + side, (13.6, 14.6, 16.0), tuple(hc), bevel=2.4, segs=2)
    B.add('fore_' + side, hard(house, 'chute_' + side, 'cream'))
    mouth = tk.rbox('mouth_' + side, (2.0, 10.0, 9.6), tuple(hc + (-sx * 6.3, -0.6, -1.6)), bevel=0.6, segs=1)
    B.add('fore_' + side, hard(mouth, 'mouth_' + side, 'dark', hi=1))
    # three stubby fingers curling round the mouth's lower lip, and a thumb at the front
    for i, dy in enumerate((-3.6, 0.0, 3.6)):
        base = hc + (-sx * 4.4, dy * 1.2 - 0.6, -7.4)
        fg = tk.tube(f'finger{i}_{side}', [tuple(base), tuple(base + (-sx * 1.6, 0, -3.4)), tuple(base + (-sx * 4.0, 0, -5.0))],
                     [2.1, 1.9, 1.5], n=6, cap1='round')
        B.add('fore_' + side, hard(fg, f'finger{i}_{side}', 'red', hi=1))
    tb = hc + (-sx * 3.4, -7.0, -1.2)
    th = tk.tube('thumb_' + side, [tuple(tb), tuple(tb + (-sx * 1.4, -1.6, -3.0)), tuple(tb + (-sx * 3.6, -1.6, -4.6))], [2.4, 2.0, 1.6], n=6)
    B.add('fore_' + side, hard(th, 'thumb_' + side, 'red', hi=1))
    # the hinged flap over the mouth (its own bone: it snaps open as a capsule leaves)
    flap = tk.rbox('flap_' + side, (1.2, 11.0, 5.2), tuple(hc + (-sx * 7.6, -0.6, 1.8)), bevel=0.4, segs=1)
    B.add('flap_' + side, hard(flap, 'flap_' + side, 'chrome'))
    kit.point('chute_' + side, tuple(hc + (-sx * 8.4, -0.6, -1.6)), 'fore_' + side)


mirror_x(arm)

# ================================================================== legs: thigh, capsule knee pad, shin, machine-foot boot
HP = {'l': np.array((13.5, 0.5, 100.0)), 'r': np.array((-13.5, 0.5, 100.0))}
KN = {'l': np.array((15.5, 0.0, 56.0)), 'r': np.array((-15.5, 0.0, 56.0))}
AN = {'l': np.array((16.5, 1.0, 13.0)), 'r': np.array((-16.5, 1.0, 13.0))}


def leg(side, sx):
    h, k_, a = HP[side], KN[side], AN[side]
    th = tk.tube('thigh_' + side, [tuple(h + (0, 0, 4)), tuple(h + (sx * 0.8, -0.6, -14)), tuple((h + k_) / 2 + (sx * 0.6, -0.4, -4)), tuple(k_ + (0, 0, 3))],
                 [12.4, 12.0, 10.2, 8.6], n=12, e=2.2)
    B.add('thigh_' + side, low(th, 'thigh_' + side, 210, region='red'))
    kp = dome('knee_' + side, tuple(k_ + (0, -6.6, 0)), 8.4, axis=(0, -1, 0.15), n=12, rows=3, lip=1.6, squash=0.8)
    B.add('shin_' + side, hard(kp, 'knee_' + side, 'shell_b'))
    sh = tk.tube('shin_' + side, [tuple(k_ + (0, 0, 2)), tuple(k_ + (a - k_) * 0.4 + (sx * 0.4, -0.6, 0)), tuple(a + (0, 0, 2))],
                 [8.8, 9.2, 7.4], n=12, e=2.3)
    B.add('shin_' + side, low(sh, 'shin_' + side, 190, region='dark'))
    boot = vloft('boot_' + side, [(0.0, 21, 18, 12.5, 3.6, a[0], a[1] - 3.0), (6.0, 20, 17, 12, 3.6, a[0], a[1] - 2.6),
                                  (12.0, 16, 10.6, 9.4, 3.0, a[0], a[1] - 0.6), (18.0, 14.4, 8.2, 8.2, 2.6, a[0], a[1])],
                 n=16, cap0='flat', cap1='round')
    B.add('shin_' + side, low(boot, 'boot_' + side, 200, region='cream'))
    sole = vloft('sole_' + side, [(-0.0, 22.2, 18.8, 13.3, 3.8, a[0], a[1] - 3.0), (2.4, 22.2, 18.8, 13.3, 3.8, a[0], a[1] - 3.0)],
                 n=16, cap0='flat', cap1='flat')
    B.add('shin_' + side, hard(sole, 'sole_' + side, 'dark', hi=1))


mirror_x(leg)

B.commit(F, kinds={'dome': 'glass', 'flap_l': 'gloss', 'flap_r': 'gloss'})


def make_rig():
    from rig import Rig
    R = Rig()
    R.bone('root', (0, 0, 0.5))
    R.bone('hips', (0, 0.5, 104.0), parent='root')
    R.bone('chest', (0, 0.5, 118.0), parent='hips')
    R.bone('head', (0, 0.0, 176.0), parent='chest')
    R.bone('dome', (0, 0.0, 190.0), parent='head')   # (its own bone, never keyed: the face's AO is baked without it)
    for side in 'lr':
        R.bone('upper_' + side, tuple(SH[side]), parent='chest')
        R.bone('fore_' + side, tuple(EL[side]), parent='upper_' + side)
        sx = 1 if side == 'l' else -1
        R.bone('flap_' + side, tuple(WR[side] + (-sx * 7.6, -1.4, -4.2)), parent='fore_' + side)
        R.bone('thigh_' + side, tuple(HP[side]), parent='hips')
        R.bone('shin_' + side, tuple(KN[side]), parent='thigh_' + side)
    for p in F.parts:
        R.attach(p.low, p.bone)
    k = R.key
    allb = ['root', 'hips', 'chest', 'head', 'dome'] + [f'{b}_{s}' for b in ('upper', 'fore', 'flap', 'thigh', 'shin') for s in 'lr']
    # (arm rotations about figure axes through the joint: a hanging arm swings forward with -X, out with +sx * Y)
    fwd = lambda deg: ('X', -deg)  # noqa: E731

    with R.action('idle'):
        for b in allb:
            k(b, 0)
        for f, up in ((12, 1), (24, 0), (36, 1), (48, 0)):
            k('root', f, move=(0, 0, 2.6 if up else 0.0))
            k('chest', f, rot=('X', -2.5 if up else 0), scale=(1.02, 1.0, 1.01) if up else 1.0)
            for s, sx in (('l', 1), ('r', -1)):
                k('upper_' + s, f, rot=[('Y', sx * (9 if up else 6)), fwd(4 if up else 0)])
                k('fore_' + s, f, rot=fwd(14 if up else 10))
                k('thigh_' + s, f, rot=fwd(10 if up else 7))
                k('shin_' + s, f, rot=fwd(-16 if up else -12))
        k('head', 16, rot=('Z', 12))
        k('head', 30, rot=('Z', -10))
        k('head', 48)

    with R.action('summon'):
        k('root', 0, scale=0.35, move=(0, 12, -30))
        k('chest', 0, rot=('X', 30))
        k('head', 0, rot=('X', 25))
        for s, sx in (('l', 1), ('r', -1)):
            k('upper_' + s, 0, rot=[fwd(70), ('Z', -sx * 40)])
            k('fore_' + s, 0, rot=[fwd(110)])
            k('thigh_' + s, 0, rot=fwd(60))
            k('shin_' + s, 0, rot=fwd(-90))
        k('root', 10, scale=1.05, move=(0, 0, 4), ease='BACK')
        k('chest', 10, rot=('X', -10), ease='BACK')
        k('head', 10, rot=('X', -12), ease='BACK')
        for s, sx in (('l', 1), ('r', -1)):
            k('upper_' + s, 10, rot=[('Y', sx * 62), fwd(10)], ease='BACK')
            k('fore_' + s, 10, rot=fwd(30), ease='BACK')
            k('thigh_' + s, 10, rot=[fwd(12), ('Y', sx * 6)])
            k('shin_' + s, 10, rot=fwd(-18))
            k('flap_' + s, 10, rot=('Y', sx * 70))
        k('root', 24, move=(0, 0, 1.0))
        k('chest', 24)
        k('head', 24)
        for s, sx in (('l', 1), ('r', -1)):
            k('upper_' + s, 24, rot=[('Y', sx * 7)])
            k('fore_' + s, 24, rot=fwd(10))
            k('thigh_' + s, 24, rot=fwd(7))
            k('shin_' + s, 24, rot=fwd(-12))
            k('flap_' + s, 24)

    with R.action('barrage'):
        def out(s, sx, f, ease=None):
            k('upper_' + s, f, rot=[fwd(86), ('Z', -sx * 12)], ease=ease)
            k('fore_' + s, f, rot=fwd(4), ease=ease)
            k('flap_' + s, f, rot=('Y', sx * 80))

        def back(s, sx, f, ease=None):
            k('upper_' + s, f, rot=[fwd(30), ('Y', sx * 12)], ease=ease)
            k('fore_' + s, f, rot=fwd(96), ease=ease)
            k('flap_' + s, f)
        for b in ('root', 'hips', 'head', 'thigh_l', 'thigh_r', 'shin_l', 'shin_r'):
            k(b, 0, rot=fwd(8) if b.startswith('thigh') else (fwd(-14) if b.startswith('shin') else None))
            k(b, 12, rot=fwd(8) if b.startswith('thigh') else (fwd(-14) if b.startswith('shin') else None))
        back('r', -1, 0, 'LINEAR')
        out('l', 1, 0)
        out('r', -1, 3)
        k('chest', 0, rot=('Z', -14))
        k('chest', 3, rot=('Z', 14))
        back('r', -1, 6, 'LINEAR')
        back('l', 1, 6, 'LINEAR')
        out('l', 1, 9)
        k('chest', 9, rot=('Z', -14))
        k('chest', 12, rot=('Z', -14))
        back('r', -1, 12, 'LINEAR')
        out('l', 1, 12)

    with R.action('throw'):
        for b in allb:
            k(b, 0)
        k('chest', 6, rot=[('Z', 24), ('X', 6)])
        k('upper_r', 6, rot=[fwd(-50), ('Y', -40)])
        k('fore_r', 6, rot=fwd(80))
        k('upper_l', 6, rot=[fwd(60), ('Y', 10)])
        k('chest', 10, rot=[('Z', -20), ('X', -8)], ease='BACK')
        k('upper_r', 10, rot=[fwd(120), ('Z', 18)], ease='BACK')
        k('fore_r', 10, rot=fwd(-4))
        k('flap_r', 9)
        k('flap_r', 10, rot=('Y', -80))
        k('upper_l', 10, rot=[fwd(20), ('Y', 20)])
        k('flap_r', 16, rot=('Y', -80))
        for b in allb:
            k(b, 18)

    with R.action('pose'):
        for b in allb:
            k(b, 0)
        P_ = dict(
            hips=[('Z', -24), ('Y', 6)], chest=[('Z', 38), ('X', 12), ('Y', -6)], head=[('Z', -26), ('Y', 14), ('X', 6)],
            upper_l=[fwd(150), ('Z', -50), ('Y', 10)], fore_l=[fwd(95), ('Z', -30)],
            upper_r=[('Y', -70), fwd(-14)], fore_r=[fwd(16)],
            thigh_l=[fwd(18), ('Y', 8)], shin_l=[fwd(-30)], thigh_r=[fwd(-12), ('Y', -10)], shin_r=[fwd(-6)])
        for b, r in P_.items():
            k(b, 8, rot=r, ease='BACK')
            k(b, 40, rot=r)
        k('flap_r', 8, rot=('Y', -60))
        k('flap_r', 40, rot=('Y', -60))
        k('root', 8, move=(0, 0, 3))
        k('root', 40, move=(0, 0, 3))
    return R


def paint(P, pt):
    X, Y, Z = P.X, P.Y, P.Z
    sh = P.shade(light=0.25, ao=0.85, cav=1.1)
    RED = pt.ramp('#c33229', 7, shift=0.06, light=0.34)
    CREAM = pt.ramp('#efe4c8', 6, light=0.3)
    CHROME = pt.ramp('#aab0b8', 7, shift=0.04, light=0.45, dark=0.6)
    DARK = pt.ramp('#2c2834', 6, shift=0.05, light=0.3, dark=0.6)
    BLUE = pt.ramp('#3d86c8', 7, shift=0.05, light=0.36)
    YEL = pt.ramp('#f0bf3a', 7, shift=0.05, light=0.36)
    P.fill('red', RED, tone=sh, base=0.1, brush='lacquer')
    P.fill('cupred', RED, tone=sh, base=0.15, brush='gloss')
    P.fill('cream', CREAM, tone=sh, base=0.12, brush='pvc')
    P.fill('chrome', CHROME, tone=sh, base=0.1, brush='metal')
    P.fill('knob', pt.ramp('#d03a2e', 6, light=0.4), tone=sh, base=0.2, brush='gloss')
    P.fill('dark', DARK, tone=sh, base=0.05, brush='pvc')
    P.fill('ivory', pt.ramp('#ddd6c6', 6, light=0.3), tone=sh, base=0.1, brush='pvc')
    P.fill('lens', pt.ramp('#1e2a3a', 6, light=0.5, dark=0.5), tone=sh, base=0.2, brush='gloss')
    P.fill('shell_a', BLUE, tone=sh, base=0.12, brush='gloss')
    P.fill('shell_b', YEL, tone=sh, base=0.12, brush='gloss')
    P.fill('glass', pt.ramp('#d6ecf2', 5, light=0.5), tone=sh, base=0.25, brush=False)
    red = P.region('red')
    # the chest plate: cream enamel, painted on the chest's front, chrome-lined
    front = red & (Y < -6.0) & (Z > 127.0) & (Z < 159.0)
    xw = 15.0 + 4.0 * np.clip(1 - np.abs(Z - 141.0) / 13.0, 0, 1)
    plate = front & (np.abs(X) < xw)
    P.fill(plate & (np.abs(X) > xw - 1.1), CHROME, tone=sh, base=0.15, brush=False)
    P.fill(plate & (np.abs(X) <= xw - 1.1) & (Z > 128.0) & (Z < 158.0), CREAM, tone=sh, base=0.12, brush='pvc')
    P.fill(front & (np.abs(X) < xw) & ((Z <= 128.0) | (Z >= 158.0)) & (Z > 126.8) & (Z < 159.2), CHROME, tone=sh, base=0.15, brush=False)
    # the belly window: little capsules painted behind its glass (blue, yellow, pink tops on cream halves)
    win = red & (Y < -6.0) & (Z > 115.5) & (Z < 126.0) & (np.abs(X) < 10.0 + 0.2 * (Z - 116.0))
    P.fill(win, pt.ramp('#30404a', 5, light=0.3), tone=sh, base=0.0, brush=False)
    cols = ['#3d86c8', '#f0bf3a', '#e4708e', '#64b87a', '#f0bf3a', '#3d86c8']
    for i, (cx, cz) in enumerate(((-6.5, 119.5), (0.0, 119.0), (6.5, 119.6), (-3.4, 123.2), (3.4, 123.0), (8.8, 123.4))):
        d = np.sqrt((X - cx) ** 2 + (Z - cz) ** 2)
        top = win & (d < 2.6) & (Z >= cz)
        bot = win & (d < 2.6) & (Z < cz)
        P.fill(top, pt.ramp(cols[i], 5, light=0.45), tone=sh, base=0.2, brush=False)
        P.fill(bot, CREAM, tone=sh, base=0.1, brush=False)
    # painted chrome trim lines on the red: the edges of the chest plate, a stripe down each thigh
    P.lines(['red', 'cupred'], ['cream', 'chrome', 'dark', 'shell_a', 'shell_b'], step=1)
    P.clusters()
    return P.done()


run(F, make_rig, paint, frames=48, skip=[(a, b) for a in B.p for b in B.p if a < b],
    cams=[(tuple(float(v) for v in os.environ.get('GG_CAM', '260,-330,210,0,0,110').split(','))[:3], tuple(float(v) for v in os.environ.get('GG_CAM', '260,-330,210,0,0,110').split(','))[3:]), ((-240, 300, 200), (0, 0, 110))])
