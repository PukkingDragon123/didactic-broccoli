"""GACHA GARAGE: your Stand (the bizarre homage, src/jojo/stand.js). An original humanoid spirit of the capsule machine,
built like the people (the blocky "B" humans): real proportions (2.1 m, about eight heads), every mass a chamfered,
faceted prism section by section (torso, limbs, a sculpted angular head with a calm face), never a ball or a stack of
boxes. Its dress is the machine's: red enamel armour (a helmet with a cream capsule-seam band and a low crest, a
cuirass with a cream coin plate, its slot and a little crank, gauntlets, boots), a dark suit between, capsule-shell
shoulder plates and knee plates in the capsules' blue and yellow, a cream belt whose buckle is the coin-return cup, and
prize chutes on the backs of its wrists (a hinged flap over each mouth: the capsules come out there, over the knuckles).
Modelled at a tenth of its size in mm (210 mm = 2.1 m in the game: src/jojo/stand.js scales it), faceted low-poly
(FACET.md) under 10k tris, one painted 2048 atlas. Rigged (parts on bones, no skin), five clips:
    idle     floats, breathes, a slow look (48 frames, loops)
    summon   unfolds from a crouch, arms snapping open (24)
    barrage  alternating straight throws, chute flaps snapping (12, loops)
    throw    one overhand throw from the right chute (18)
    pose     a twisted, leaning stance, one hand across the helmet, the other pointing (40)
Points: pt_chute_l / pt_chute_r (where a capsule leaves each chute).
Parts (the game's hooks): head, dome (the helmet), chest, hips, upper_l / upper_r, fore_l / fore_r (forearm, chute and
hand), flap_l / flap_r, thigh_l / thigh_r, shin_l / shin_r; the first-person fists show upper_r / fore_r / flap_r.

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
UPF = (0, -1, 0)   # (lofts up or down the body: the section's height axis is the front / back depth)


def R(c, w, ft, bk=None, e=3.0, **kw):
    """A ring: centre c, width w (x), half-depths to the front ft and back bk, superellipse e (3+: a chamfered box)."""
    d = {'c': tuple(float(v) for v in c), 'w': w, 'ht': ft, 'hb': ft if bk is None else bk, 'e': e}
    d.update(kw)
    return d


def solid(name, rings, region, part, n=12, up=UPF, cap0='round', cap1='round', hi=1):
    """A faceted mass: the loft's cage is the game mesh (chamfered prisms between the sections, like B's blocks), its
    subdivided copy the sculpt it is baked from."""
    cage = tk.loft(name, rings, n=n, up=up, cap0=cap0, cap1=cap1)
    high = tk.copy(cage, name + '_hi')
    tk.subsurf(high, hi, keep_corners=False)
    tk.set_region(high, region)
    tk.triangulate(cage)
    cage['facet'] = 1
    B.add(part, (cage, high))
    return cage


def mirror_x(fn):
    """Call fn(side, sx) for the left (+x) and right (-x) side."""
    for side, sx in (('l', 1), ('r', -1)):
        fn(side, sx)


def M(p, sx):
    """A left-side point mirrored to side sx."""
    return (p[0] * sx, p[1], p[2])


def hard(cage, name, region, part, hi=2):
    """A small crisp piece of hardware at its game resolution (a slot, a hub, a flap)."""
    high = tk.copy(cage, name + '_hi')
    tk.subsurf(high, hi, keep_corners=True)
    tk.set_region(high, region)
    tk.triangulate(cage)
    cage.name = name
    cage['facet'] = 1
    B.add(part, (cage, high))
    return cage


# ================================================================== head: an angular sculpted head with a calm face
# (rings from the chin up: the jaw set forward, the eyes' band a little in under the brow ridge, the skull behind)
solid('skull', [
    R((0, -3.6, 182.9), 8.0, 3.6, 2.6, 2.2),
    R((0, -3.0, 184.4), 11.0, 5.6, 4.6, 2.4),     # chin
    R((0, -1.6, 186.4), 14.2, 7.8, 7.0, 2.5),     # jaw
    R((0, -0.9, 189.0), 15.6, 9.2, 8.8, 2.6),     # mouth
    R((0, -0.4, 192.0), 17.0, 10.0, 10.0, 2.6),   # cheekbones
    R((0, -0.2, 195.3), 17.4, 9.6, 10.9, 2.6),    # the eyes' band
    R((0, 0.0, 198.4), 17.2, 10.3, 11.4, 2.6),    # brow ridge
    R((0, 0.3, 202.4), 16.2, 9.5, 11.0, 2.5),     # forehead
    R((0, 0.6, 206.4), 13.0, 7.0, 8.6, 2.3),
    R((0, 0.8, 208.8), 7.6, 3.6, 4.8, 2.2),
], 'face', 'head', n=12)
# a modest nose: a faceted wedge from the brow down to the tip, half in the face
solid('nose', [R((0, -9.9, 197.6), 1.6, 0.6, 0.7, 1.6), R((0, -10.8, 194.4), 2.2, 0.9, 1.0, 1.7),
               R((0, -11.5, 191.9), 2.8, 1.1, 1.3, 1.8), R((0, -10.8, 190.6), 2.2, 0.7, 0.9, 1.8)],
      'face', 'head', n=6, up=(0, 0, 1), cap0='point', cap1='round')
# the neck (the suit): from the cuirass up under the jaw
solid('neck', [R((0, 1.0, 171.0), 14.6, 7.0, 7.4, 2.6), R((0, 1.0, 177.0), 13.0, 6.2, 6.8, 2.6),
               R((0, 0.8, 183.6), 12.0, 5.6, 6.4, 2.6)], 'suit', 'chest', n=10)

# ================================================================== the helmet (its own part on the 'dome' bone)
# a red enamel shell over the skull, the face left open: its lower rings sit behind the face, so the cheek guards run
# down in a slant from the brow to the jaw; a cream band round it at the brow (the capsule's seam) and a low crest
solid('helmet', [
    R((0, 4.6, 185.6), 19.4, 4.4, 9.8, 2.6),
    R((0, 3.4, 192.0), 20.4, 6.0, 11.4, 2.7),
    R((0, 2.4, 197.0), 20.6, 8.0, 12.0, 2.8),     # (the temples)
    R((0, 0.6, 200.6), 20.6, 11.6, 12.4, 2.8),    # over the forehead, just above the brows
    R((0, 0.6, 205.0), 19.6, 10.6, 11.8, 2.7),
    R((0, 0.8, 208.6), 16.0, 7.8, 9.6, 2.5),
    R((0, 0.9, 211.2), 9.6, 4.2, 5.8, 2.3),
], 'red', 'dome', n=12, cap0='flat')
solid('helmband', [R((0, 0.6, 200.2), 21.6, 12.1, 12.9, 2.8), R((0, 0.55, 202.8), 21.2, 11.8, 12.7, 2.8)],
      'cream', 'dome', n=12, cap0='flat', cap1='flat')
solid('crest', [R((0, -10.9, 203.6), 2.0, 0.8, 0.8, 2.0), R((0, -7.4, 209.2), 3.6, 1.1, 1.1, 2.4),
                R((0, 0.8, 213.6), 4.2, 1.2, 1.2, 2.4), R((0, 8.8, 210.6), 3.4, 1.0, 1.0, 2.4), R((0, 12.6, 205.4), 1.6, 0.7, 0.7, 2.0)],
      'cream', 'dome', n=6, up=(1, 0, 0), cap0='point', cap1='point')

# ================================================================== torso: the cuirass over the suit
solid('torso', [
    R((0, 0.6, 115.0), 29.6, 9.8, 10.4, 3.0),
    R((0, 0.6, 121.0), 28.6, 9.4, 9.8, 3.0),      # waist
    R((0, 0.6, 128.0), 30.2, 10.0, 10.0, 3.1),
    R((0, 0.4, 136.0), 34.6, 11.4, 10.6, 3.2),    # lower ribs
    R((0, 0.2, 146.0), 39.0, 12.8, 11.4, 3.3),
    R((0, 0.0, 155.0), 43.0, 13.4, 12.0, 3.3),    # chest
    R((0, 0.2, 163.0), 44.0, 12.6, 12.2, 3.3),
    R((0, 0.6, 169.0), 41.0, 10.4, 11.0, 3.0),    # shoulders
    R((0, 0.8, 174.4), 26.0, 8.0, 8.6, 2.6),      # the collar
], 'red', 'chest', n=16)
# the coin plate's slot (upper left) and the crank (centre right), set into the cream plate painted on the chest
hard(tk.rbox('slotplate', (6.4, 1.8, 8.6), (6.6, -13.0, 153.0), bevel=0.6, segs=1), 'slotplate', 'chrome', 'chest')
hard(tk.rbox('coinslot', (1.4, 0.6, 6.0), (6.6, -13.75, 153.0), bevel=0.3, segs=1), 'coinslot', 'dark', 'chest', hi=1)
hub = tk.lathe('crankhub', [(0, -1.2), (4.6, -1.2), (4.6, 0.6), (3.6, 1.6), (1.4, 1.9), (1.4, 3.0), (0, 3.0)], n=12)
tk.transform(hub, __import__('mathutils').Matrix.Rotation(math.radians(90), 4, 'X'))
tk.move(hub, (-5.0, -12.6, 146.0))
hard(hub, 'crankhub', 'chrome', 'chest')
hard(tk.tube('crankarm', [(-5.0, -15.6, 146.0), (-5.0, -15.8, 140.6)], [0.9, 0.8], n=6, cap0='round', cap1='round'), 'crankarm', 'chrome', 'chest', hi=1)
hard(tk.tube('crankknob', [(-5.0, -16.0, 140.2), (-5.0, -18.6, 140.0)], [1.3, 1.1], n=8, cap0='round', cap1='round'), 'crankknob', 'knob', 'chest', hi=1)

# ================================================================== hips: the suit's pelvis, the belt, the coin-return buckle
solid('pelvis', [
    R((0, 1.0, 97.0), 21.0, 6.6, 7.6, 2.8),
    R((0, 0.8, 102.0), 30.6, 9.8, 11.2, 3.0),
    R((0, 0.6, 110.0), 33.8, 10.4, 11.8, 3.0),    # the hips' widest
    R((0, 0.6, 117.0), 29.2, 9.2, 9.8, 3.0),
    R((0, 0.6, 121.0), 25.0, 8.2, 8.6, 3.0),     # (inside the torso)
], 'suit', 'hips', n=16)
solid('belt', [R((0, 0.6, 112.6), 34.8, 11.0, 12.4, 3.0), R((0, 0.6, 118.4), 31.8, 10.4, 11.2, 3.0)], 'cream', 'hips',
      n=16, cap0='flat', cap1='flat')
hard(tk.rbox('buckle', (9.0, 2.4, 6.6), (0, -11.0, 115.4), bevel=0.9, segs=1), 'buckle', 'chrome', 'hips')
hard(tk.rbox('returncup', (5.6, 1.4, 3.0), (0, -12.2, 114.8), bevel=0.5, segs=1), 'returncup', 'dark', 'hips', hi=1)

# ================================================================== arms: suit sleeve, capsule-shell plate, gauntlet, chute, hand
SH = (22.4, 1.0, 167.0)
EL = (27.6, 1.6, 134.0)
WR = (29.0, -0.4, 106.0)


def arm(side, sx):
    up, fo = 'upper_' + side, 'fore_' + side
    # the upper arm: deltoid, biceps, the elbow (the suit)
    solid('upperarm_' + side, [R(M((18.8, 1.0, 172.4), sx), 12.0, 6.4, 6.4), R(M((22.6, 0.8, 166.6), sx), 14.6, 7.4, 7.4),
                               R(M((24.8, 0.8, 158.8), sx), 12.8, 7.0, 6.8), R(M((26.2, 1.0, 150.0), sx), 11.0, 6.4, 5.8),
                               R(M((27.0, 1.4, 141.0), sx), 9.6, 5.4, 5.4), R(M((27.6, 1.6, 135.0), sx), 9.0, 4.9, 5.0)],
          'suit', up, n=10)
    # the shoulder plate: a curved capsule-shell lame over the deltoid (blue), a narrower one under it (yellow)
    def plate(name, c, rad, a0, a1, w, th, n_, region):
        pts = []
        for i in range(n_):
            a = math.radians(a0 + (a1 - a0) * i / (n_ - 1))
            pts.append(R(M((c[0] + 0.9 * math.cos(a) ** 2, c[1] + rad * math.sin(a), c[2] + rad * math.cos(a)), sx),
                         th, w * (0.86 + 0.14 * math.cos(a)), w * (0.86 + 0.14 * math.cos(a)), 3.2))
        solid(name, pts, region, up, n=8, up=(1, 0, 0), cap0='round', cap1='round')
    plate('pauldron_' + side, (24.4, 0.8, 162.6), 9.4, -66, 66, 6.8, 1.1, 9, 'shell_a')
    plate('lame_' + side, (26.6, 0.8, 159.2), 9.8, -48, 48, 4.0, 0.95, 7, 'shell_b')
    # the forearm (the suit) and the red gauntlet over it
    solid('forearm_' + side, [R(M((27.6, 1.6, 137.0), sx), 9.2, 5.0, 5.0), R(M((28.1, 1.2, 128.0), sx), 10.2, 5.4, 5.0),
                              R(M((28.6, 0.4, 119.0), sx), 8.8, 4.8, 4.4), R(M((29.0, -0.4, 109.0), sx), 6.6, 3.8, 3.6),
                              R(M((29.1, -0.6, 105.2), sx), 6.0, 3.6, 3.4)], 'suit', fo, n=10)
    solid('gauntlet_' + side, [R(M((28.2, 1.0, 126.4), sx), 11.8, 6.2, 5.8, 3.2), R(M((28.6, 0.4, 118.0), sx), 10.8, 5.9, 5.4, 3.3),
                               R(M((29.0, -0.3, 109.4), sx), 8.6, 5.0, 4.7, 3.2)], 'red', fo, n=12, cap0='flat', cap1='flat')
    # the prize chute on the back of the wrist: a squared housing, its mouth at the knuckle end, a hinged flap over it
    solid('chute_' + side, [R(M((33.4, -0.3, 121.0), sx), 4.8, 3.4, 3.4, 3.6), R(M((33.7, -0.5, 114.0), sx), 5.2, 3.8, 3.8, 3.8),
                            R(M((33.8, -0.6, 108.6), sx), 5.0, 3.6, 3.6, 3.8)], 'cream', fo, n=8, cap0='round', cap1='flat')
    hard(tk.rbox('mouth_' + side, (3.4, 5.4, 1.0), M((33.8, -0.6, 108.4), sx), bevel=0.3, segs=1), 'mouth_' + side, 'dark', fo, hi=1)
    hard(tk.rbox('flap_' + side, (4.6, 6.2, 0.8), M((33.8, -0.6, 107.6), sx), bevel=0.3, segs=1), 'flap_' + side, 'chrome', 'flap_' + side)
    kit.point('chute_' + side, M((34.0, -0.6, 106.4), sx), fo)
    # the hand (the suit's glove), hanging relaxed, palm in toward the thigh: the palm block, four fingers curling in,
    # the thumb along the front
    solid('palm_' + side, [R(M((29.1, -0.6, 105.6), sx), 4.4, 3.6, 3.6, 3.0), R(M((28.9, -0.9, 101.0), sx), 4.2, 4.4, 4.2, 3.2),
                           R(M((28.4, -1.0, 97.2), sx), 3.6, 4.5, 4.3, 3.2)], 'glove', fo, n=8, cap0='flat', cap1='round')
    for i, (dy, L_) in enumerate(((-3.3, 0.94), (-1.1, 1.0), (1.1, 0.96), (3.2, 0.8))):
        y = -1.0 + dy
        k0 = np.array((28.4, y, 97.8))
        k1 = k0 + np.array((-0.6, 0, -4.6)) * L_
        k2 = k1 + np.array((-1.5, 0, -3.2)) * L_
        k3 = k2 + np.array((-1.9, 0, -1.8)) * L_
        solid(f'finger{i}_{side}', [R(M(k0, sx), 2.3, 0.95, 0.95, 2.8), R(M(k1, sx), 2.1, 0.92, 0.92, 2.8),
                                    R(M(k2, sx), 1.9, 0.86, 0.86, 2.8), R(M(k3, sx), 1.6, 0.74, 0.74, 2.6)],
              'glove', fo, n=6, up=(0, -1, 0), cap0='flat', cap1='round')
    solid('thumb_' + side, [R(M((28.2, -4.0, 103.4), sx), 2.6, 1.2, 1.2, 2.8), R(M((27.4, -5.6, 99.6), sx), 2.4, 1.1, 1.1, 2.8),
                            R(M((26.4, -6.2, 96.8), sx), 2.0, 0.95, 0.95, 2.6)], 'glove', fo, n=6, up=(1, 0, 0), cap0='flat', cap1='round')


mirror_x(arm)

# ================================================================== legs: thigh, knee plate, shin, boot
HP = (10.6, 0.6, 102.0)
KN = (11.5, 0.2, 58.0)
AN = (12.3, 0.8, 11.0)


def leg(side, sx):
    th, sh = 'thigh_' + side, 'shin_' + side
    solid('thighm_' + side, [R(M((10.2, 0.6, 107.0), sx), 16.4, 8.4, 9.2), R(M((10.9, 0.2, 97.0), sx), 17.6, 9.0, 9.0),
                             R(M((11.3, -0.2, 86.0), sx), 16.2, 8.4, 8.0), R(M((11.5, -0.2, 74.0), sx), 14.0, 7.4, 7.0),
                             R(M((11.6, 0.0, 64.0), sx), 11.8, 6.2, 5.8), R(M((11.6, 0.2, 58.4), sx), 11.0, 5.8, 5.6)],
          'red', th, n=12)
    solid('shinm_' + side, [R(M((11.6, 0.2, 60.0), sx), 10.8, 5.6, 5.4), R(M((11.7, 0.6, 52.0), sx), 11.2, 5.2, 6.4),
                            R(M((11.9, 1.0, 44.0), sx), 11.8, 5.0, 7.6), R(M((12.0, 1.0, 32.0), sx), 9.6, 4.4, 5.8),
                            R(M((12.2, 0.8, 21.0), sx), 7.4, 3.8, 4.0), R(M((12.3, 0.8, 14.0), sx), 7.0, 3.6, 3.8)],
          'suit', sh, n=12)
    # the knee plate: a shield over the kneecap (yellow, a blue band painted across)
    solid('kneeplate_' + side, [R(M((11.5, -5.5, 65.0), sx), 8.0, 0.9, 0.9, 3.0), R(M((11.5, -6.5, 59.2), sx), 10.2, 1.3, 1.3, 3.2),
                                R(M((11.5, -6.0, 53.4), sx), 8.2, 1.0, 1.0, 3.0)], 'shell_b', sh, n=8, cap0='round', cap1='round')
    # the boot: its shaft round the ankle and the foot reaching forward (a flat sole on the ground)
    solid('bootshaft_' + side, [R(M((12.3, 1.0, 3.0), sx), 9.8, 5.8, 6.6, 3.2), R(M((12.3, 0.9, 12.0), sx), 9.2, 5.2, 5.8, 3.2),
                                R(M((12.3, 0.8, 22.0), sx), 8.8, 4.8, 5.2, 3.2)], 'red', sh, n=10, cap0='flat', cap1='flat')
    solid('foot_' + side, [R(M((12.3, 6.4, 4.2), sx), 8.4, 4.2, 4.2, 3.2), R(M((12.3, 1.0, 5.6), sx), 9.6, 5.6, 5.6, 3.3),
                           R(M((12.4, -5.0, 4.6), sx), 10.2, 4.6, 4.6, 3.3), R(M((12.5, -10.6, 3.0), sx), 10.4, 3.0, 3.0, 3.2),
                           R(M((12.5, -14.2, 2.4), sx), 8.8, 2.2, 2.4, 2.8)], 'red', sh, n=10, up=(0, 0, 1), cap0='flat', cap1='round')


mirror_x(leg)

B.commit(F, kinds={'dome': 'gloss', 'flap_l': 'gloss', 'flap_r': 'gloss'})


def make_rig():
    from rig import Rig
    R_ = Rig()
    R_.bone('root', (0, 0, 0.5))
    R_.bone('hips', (0, 0.6, 106.0), parent='root')
    R_.bone('chest', (0, 0.6, 120.0), parent='hips')
    R_.bone('head', (0, 1.0, 180.0), parent='chest')
    R_.bone('dome', (0, 0.6, 196.0), parent='head')   # (the helmet's own bone, never keyed)
    for side, sx in (('l', 1), ('r', -1)):
        R_.bone('upper_' + side, M(SH, sx), parent='chest')
        R_.bone('fore_' + side, M(EL, sx), parent='upper_' + side)
        R_.bone('flap_' + side, M((31.5, -0.6, 107.6), sx), parent='fore_' + side)   # (hinged on the mouth's inner edge)
        R_.bone('thigh_' + side, M(HP, sx), parent='hips')
        R_.bone('shin_' + side, M(KN, sx), parent='thigh_' + side)
    for p in F.parts:
        R_.attach(p.low, p.bone)
    k = R_.key
    allb = ['root', 'hips', 'chest', 'head', 'dome'] + [f'{b}_{s}' for b in ('upper', 'fore', 'flap', 'thigh', 'shin') for s in 'lr']
    # (arm rotations about figure axes through the joint: a hanging arm swings forward with -X, out with +sx * Y)
    fwd = lambda deg: ('X', -deg)  # noqa: E731

    with R_.action('idle'):
        for b in allb:
            k(b, 0)
        for f, up in ((12, 1), (24, 0), (36, 1), (48, 0)):
            k('root', f, move=(0, 0, 2.6 if up else 0.0))
            k('chest', f, rot=('X', -2.5 if up else 0), scale=(1.02, 1.0, 1.01) if up else 1.0)
            for s, sx in (('l', 1), ('r', -1)):
                k('upper_' + s, f, rot=[('Y', sx * (8 if up else 5)), fwd(4 if up else 0)])
                k('fore_' + s, f, rot=fwd(14 if up else 10))
                k('thigh_' + s, f, rot=fwd(10 if up else 7))
                k('shin_' + s, f, rot=fwd(-16 if up else -12))
        k('head', 16, rot=('Z', 12))
        k('head', 30, rot=('Z', -10))
        k('head', 48)

    with R_.action('summon'):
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
            k('upper_' + s, 24, rot=[('Y', sx * 6)])
            k('fore_' + s, 24, rot=fwd(10))
            k('thigh_' + s, 24, rot=fwd(7))
            k('shin_' + s, 24, rot=fwd(-12))
            k('flap_' + s, 24)

    with R_.action('barrage'):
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

    with R_.action('throw'):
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

    with R_.action('pose'):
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
    return R_


def paint(P, pt):
    X, Y, Z = P.X, P.Y, P.Z
    sh = P.shade(light=0.3, ao=0.85, cav=1.1)
    RED = pt.ramp('#c0322a', 7, shift=0.06, light=0.34)
    CREAM = pt.ramp('#ece0c2', 6, light=0.3)
    CHROME = pt.ramp('#aab0b8', 7, shift=0.04, light=0.45, dark=0.6)
    SUIT = pt.ramp('#2e2b3c', 6, shift=0.05, light=0.28, dark=0.5)
    DARK = pt.ramp('#221f28', 5, shift=0.05, light=0.25, dark=0.6)
    BLUE = pt.ramp('#3d86c8', 7, shift=0.05, light=0.36)
    YEL = pt.ramp('#efbd3a', 7, shift=0.05, light=0.36)
    FACE = pt.ramp('#e4d6c0', 7, shift=0.05, light=0.3, dark=0.55)
    P.fill('red', RED, tone=sh, base=0.1, brush='lacquer')
    P.fill('cream', CREAM, tone=sh, base=0.12, brush='pvc')
    P.fill('chrome', CHROME, tone=sh, base=0.1, brush='metal')
    P.fill('knob', pt.ramp('#d03a2e', 6, light=0.4), tone=sh, base=0.2, brush='gloss')
    P.fill('dark', DARK, tone=sh, base=0.05, brush='pvc')
    # (the bodysuit: long calm strokes; the toy 'cloth' weave is sized for a 5 cm figure and turns to fur at 2 m)
    SUITB = dict(preset='pvc', p=0.06)
    P.fill('suit', SUIT, tone=sh, base=0.08, brush=SUITB)
    P.fill('glove', SUIT, tone=sh, base=0.14, brush='pvc')
    P.fill('shell_a', BLUE, tone=sh, base=0.12, brush='gloss')
    P.fill('shell_b', YEL, tone=sh, base=0.12, brush='gloss')
    P.fill('face', FACE, tone=sh, base=0.1, brush='pvc')
    red, suit, face = P.region('red'), P.region('suit'), P.region('face')
    # the cuirass covers the chest and back; the suit shows round the waist, ribbed like a bellows
    waist = red & (Z > 113.5) & (Z < 134.5) & (np.abs(X) < 20.0)
    P.fill(waist, SUIT, tone=sh, base=0.08, brush=SUITB)
    P.shift(waist & (np.abs(((Z - 114.0) % 4.0) - 2.0) < 0.35), -1)
    rim = red & (Z >= 134.5) & (Z < 136.0) & (np.abs(X) < 20.0)
    P.fill(rim, CHROME, tone=sh, base=0.15, brush=False)
    # the coin plate: cream enamel, chrome-lined, on the chest's front
    front = red & (Y < -7.0) & (Z > 138.0) & (Z < 162.0)
    xw = 11.0 + 3.0 * np.clip(1 - np.abs(Z - 151.0) / 11.0, 0, 1)
    plate = front & (np.abs(X) < xw)
    P.fill(plate, CHROME, tone=sh, base=0.15, brush=False)
    P.fill(plate & (np.abs(X) <= xw - 1.0) & (Z > 139.0) & (Z < 161.0), CREAM, tone=sh, base=0.12, brush='pvc')
    # the suit's seams down the sleeves and legs (a darker stitched line)
    P.shift(suit & (np.abs(Y + 0.4) < 0.3) & (Z < 172.0) & (np.abs(X) > 16.0), -1)
    # the thigh plates' cuffs and the boots' soles and toe caps
    P.fill(red & (Z < 1.6), DARK, tone=sh, base=0.0, brush=False)
    P.fill(red & (Z >= 1.6) & (Z < 2.6), CREAM, tone=sh, base=0.1, brush=False)
    P.fill(red & (Z > 60.5) & (Z < 63.0) & (np.abs(X) > 4.0) & (np.abs(X) < 20.0), CREAM, tone=sh, base=0.1, brush=False)
    # a cream stripe down the outside of each thigh
    outer = P.on[:, :, 0] * np.sign(X) > 0.6
    P.fill(red & (Z > 64.0) & (Z < 103.0) & (np.abs(X) > 6.0) & outer & (np.abs(Y + 0.1) < 1.05), CREAM, tone=sh, base=0.12, brush=False)
    # the knee plates: a blue band across the yellow (the capsule's two halves)
    knee = P.region('shell_b') & (Z > 50.0) & (Z < 68.0)
    P.fill(knee & (Z > 57.4) & (Z < 60.4), BLUE, tone=sh, base=0.12, brush=False)
    # ---- the face: calm, level eyes under quiet brows, a short straight mouth (painted like the people: hand-painted,
    # a dark lid line, a dark-teal iris with its pupil and one small hard highlight, never a blank dot)
    ink, lid, iris, pup = '#1c1418', '#3a2a26', '#2f6f78', '#0e1416'
    for sx in (1, -1):
        c = (sx * 4.3, -9.4, 195.4)
        U, V, W, a = P.frame(c, (0, -1, 0))
        U = U * sx  # (+U: toward the outer corner)
        on = face & (np.abs(W) < 3.0)
        # the almond: a little lifted at the outer corner
        v0 = V - 0.12 * U
        al = on & ((U / 2.3) ** 2 + (v0 / (0.95 - 0.12 * np.clip(U / 2.3, -1, 1))) ** 2 <= 1.0)
        P.shift(on & ((U / 3.1) ** 2 + ((V + 0.2) / 1.9) ** 2 <= 1.0) & ~al, -1)   # the socket's shade
        P.flat(al, '#ece4d6')                                                  # the white
        ir = al & ((U + 0.15) ** 2 + (V + 0.05) ** 2 <= 0.92 ** 2)
        P.flat(ir, iris)
        P.flat(al & ((U + 0.15) ** 2 + (V - 0.45) ** 2 <= 0.75 ** 2) & ir, '#24565e')   # (the lid's shadow on it)
        P.flat(al & ((U + 0.15) ** 2 + (V + 0.05) ** 2 <= 0.42 ** 2), pup)
        px = 1.0 / max(1e-6, getattr(P, 'ppmm', 5.0))
        P.flat(al & ((U + 0.42) ** 2 + (V - 0.28) ** 2 <= max(0.17, 0.6 * px) ** 2), '#f4efe6')
        # the upper lid: an ink line along the almond's top, heavier toward the outer corner; a faint lower lid
        top = on & ~al & (np.abs(U) < 2.45) & (v0 > 0) & ((U / 2.45) ** 2 + (v0 / (1.25 - 0.1 * np.clip(U / 2.4, -1, 1) + 0.12 * np.clip(U, 0, 3))) ** 2 <= 1.0)
        P.flat(top, ink)
        bot = on & ~al & (np.abs(U) < 2.0) & (v0 < 0) & ((U / 2.1) ** 2 + (v0 / 1.12) ** 2 <= 1.0)
        P.flat(bot, lid)
        # the brow: a tapered stroke, level and calm
        bU = U - 0.2
        bV = V - 2.85 + 0.05 * bU * bU
        brow = on & (bU > -2.6) & (bU < 2.4) & (np.abs(bV) < 0.38 - 0.12 * np.clip((bU + 2.6) / 5.0, 0, 1))
        P.flat(brow, '#4a2a24')
    # the mouth: one short straight line, the lower lip a step lighter under it
    U, V, W, a = P.frame((0, -9.8, 188.8), (0, -1, 0))
    on = face & (np.abs(W) < 3.0)
    P.flat(on & (np.abs(U) < 2.5) & (np.abs(V + 0.02 * U * U) < 0.22), '#5a2e2a')
    P.shift(on & (np.abs(U) < 1.8) & (V < -0.25) & (V > -0.9), +1)
    # painted chrome trim where the red meets its neighbours, the facets' rims and wear
    P.lines(['red'], ['cream', 'chrome', 'suit', 'shell_a', 'shell_b'], step=1)
    P.lines(['shell_a', 'shell_b'], None, step=1)
    P.clusters()
    return P.done()


run(F, make_rig, paint, frames=48, skip=[(a, b) for a in B.p for b in B.p if a < b],
    cams=[(tuple(float(v) for v in os.environ.get('GG_CAM', '260,-330,210,0,0,110').split(','))[:3], tuple(float(v) for v in os.environ.get('GG_CAM', '260,-330,210,0,0,110').split(','))[3:]), ((-240, 300, 200), (0, 0, 110))])
