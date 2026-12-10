"""The stray cat as a blocky low-poly animal (the owner's rule: world animals are blocky low poly like the people): a
chamfered box trunk lofted from the rump to the neck, an angular faceted skull with flat cheek planes, the eyes set in
flat facets, a separate muzzle and lower jaw, cupped ear plates, legs as box tubes through the rig's joints (elbow,
forearm, wrist; thigh, stifle, gaskin, hock, the long metatarsus) on blocky paws, a ringed tail; one hand-painted
pixel-art atlas (a brown-grey mackerel tabby and white, painted over the relief fur of blockypaint).
Built on CatRig's skeleton exactly: the joints, the eyes and the tongue are Mikan's (src/world/catBody.js takes every
bone from her model), so the stray keeps CatRig's modelled face: glossy eyeballs mapped to swappable pupil frames, lids
that close over them, the jaw, the open-mouth lens and the tongue (art/lowpix/animals/eyes.py, face.py).
Mikan the calico (a queen: narrower jowls, a fuller belly, bigger ears) is the same build in her own coat.
    python3 art/lowpix/animals/blocky_cat.py [stray] [mikan] [--view]
Writes public/models/lowpix/animals/<kind>.glb and a review sheet art/lowpix/animals/out/<kind>.png.
"""
import io, os, sys
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from blocky import Model, Tube, ring, bsec, mirror, fields, nrm, raycast
from blockypaint import ramp_hex, put, form, spheres_of, ao, ground, under, jag, hx, to_u8, relief
from blockyface import nostrils
from blocky_dog import R, L, ear_sec, grow
from coat import vnoise3
from glbio import write_glb, read_glb
from coat import hash2
from eyes import eyeball, lid, lid_texels, closest_uv, frame_basis, paint_iris
from face import mouth_bowl, mouth_lens, paint_open_mouth

ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(ROOT, 'public', 'models', 'lowpix', 'animals')
ART = os.path.join(HERE, 'out')

# the eyes (the owner, latest: detailed and realistic): the iris in the cat's colour (Mikan amber, the stray tabby
# green-gold) painted as pixel art in each of CatRig's pupil frames (round, normal, narrow, slit: a vertical slit
# pupil, eyes.paint_iris): a dark limbal ring, fibres, lighter round the pupil, the upper lid's shadow, one small hard
# highlight; the lids give the shape
EYE_DARK = '#18130c'
IRIS = {
    'mikan': dict(ball='#2a1c0c', outer='#9a6418', mid='#c48a26', inner='#dcaa3a', fibre_l='#ecc65a', fibre_d='#7a4c14',
                  limbus='#3a2408', shadow='#4a300e', pupil='#080605', glint='#f4f0e4', size=0.86),
    'stray': dict(ball='#1e2410', outer='#5e7a26', mid='#8a9e30', inner='#bcae3c', fibre_l='#d0c45a', fibre_d='#4a5e1c',
                  limbus='#1e2a0c', shadow='#2e3a12', pupil='#060706', glint='#f2f0e4', size=0.86),
}
PUPILS = {'round': (0.34, 0.4), 'normal': (0.26, 0.66), 'narrow': (0.13, 0.76), 'slit': (0.05, 0.8)}
MOUTH = dict(lip='#2a1a1a', inside='#5c2226', throat='#2e0f12', ridge='#7a3439', tongue='#c27a7c', tongueD='#9a5658', tooth='#ece6d8')
PART = {'eyeL': 2, 'eyeR': 3, 'lidUL': 4, 'lidDL': 5, 'lidUR': 6, 'lidDR': 7, 'tongue': 8, 'mouth': 9}
OPEN = (0.74, -0.66)          # the lids' edges with the eye open (CatRig EYE_POSE.open)


def mikan_rig():
    """CatRig's joints, eyes and tongue, as fitted to Mikan's first model (cat_rig.json): catBody.js builds the skeleton
    from mikan.glb's extras, so every cat build writes these unchanged."""
    import json
    x = json.load(open(os.path.join(HERE, 'cat_rig.json')))
    return {k: np.array(v, float) for k, v in x['joints'].items()}, x['eyes'], x['tongue']


def lerp(a, b, t):
    return np.asarray(a, float) + (np.asarray(b, float) - np.asarray(a, float)) * t


def paw(name, part, foot, length=0.03, w=0.0118, h=0.019, back=0.6):
    """A blocky cat paw round its floor contact point: a heel block rising into the leg, the toe block, rounded toes."""
    x, y0, z = foot[0], foot[1] - 0.003, foot[2]
    zb = z - length * back
    rings = [R(zb, y0 + h, y0, w * 0.72, w * 0.8, x=x, bev=0.4),
             R(zb + length * 0.25, y0 + h * 0.95, y0, w * 0.95, w, x=x, bevB=0.16),
             R(zb + length * 0.6, y0 + h * 0.72, y0, w, w * 1.02, x=x, bevB=0.16),
             R(zb + length * 0.85, y0 + h * 0.48, y0, w * 0.88, w * 0.92, x=x, bevB=0.18)]
    return Tube(name, rings, part=part, cap0='flat', cap1=('dome', 0.005, (0, -0.003, 0)))


def build_model(J, kind='stray'):
    M = Model()
    queen = kind == 'mikan'        # Mikan: a queen, narrower in the jowls than the tom, a little fuller in the belly
    # trunk: under the tail -> haunches -> loin (the loose belly flap low) -> ribs -> chest -> withers -> forechest -> neck
    body = [
        R(-0.136, 0.236, 0.182, 0.022, 0.024, bev=0.45),
        R(-0.125, 0.245, 0.155, 0.039, 0.043, bulge=0.005),
        R(-0.105, 0.25, 0.135, 0.046, 0.048, bulge=0.006),
        R(-0.076, 0.251, 0.127, 0.044, 0.045, bulge=0.006),
        R(-0.043, 0.249, 0.122, 0.042, 0.044, bulge=0.006, bevB=0.5),
        R(-0.007, 0.248, 0.126, 0.044, 0.043, bulge=0.008),
        R(0.029, 0.249, 0.129, 0.046, 0.042, bulge=0.01, ym=0.0),
        R(0.061, 0.251, 0.132, 0.044, 0.039, bulge=0.009, keel=0.002),
        R(0.088, 0.255, 0.139, 0.04, 0.036, bulge=0.007, keel=0.003),
        R(0.108, 0.255, 0.15, 0.035, 0.034, keel=0.004),
        ring((0, 0.214, 0.133), bsec(0.032, 0.031, 0.036, 0.042, bulge=0.003), t=(0, 0.3, 0.95)),
        ring((0, 0.232, 0.153), bsec(0.029, 0.028, 0.029, 0.03), t=(0, 0.2, 0.98)),
    ]
    if queen:
        for r in body[3:7]: grow(r, sx=1.03, dn=0.004)
    M.add(Tube('body', body, cap0=('dome', 0.008), cap1='flat'))
    # the skull: a broad, flat-topped cranium, wide cheeks (a tom's jowls), the flat eye planes, a short muzzle with
    # whisker pads, the nose leather at the front
    head = [
        R(0.141, 0.275, 0.22, 0.025, 0.024, bev=0.45),
        R(0.153, 0.288, 0.207, 0.036, 0.034, bulge=0.004),
        R(0.169, 0.292, 0.2, 0.041, 0.042, bulge=0.005),
        R(0.185, 0.289, 0.2, 0.041, 0.04, bulge=0.004),
        R(0.197, 0.28, 0.206, 0.036, 0.033, bulge=0.003),
        R(0.207, 0.269, 0.216, 0.0275, 0.0245, bev=0.36),
        R(0.215, 0.259, 0.223, 0.0205, 0.0205, bev=0.36),
        R(0.223, 0.252, 0.228, 0.0168, 0.0174, bev=0.4),
        R(0.2285, 0.2475, 0.2305, 0.0095, 0.0115, bev=0.42),
    ]
    if queen:
        for r in head[1:4]: grow(r, sx=0.93)
    M.add(Tube('head', head, cap0=('dome', 0.004), cap1=('dome', 0.0012), dens=1.7))
    # the nose: one small clean block, wide at the top and narrow below (the nose leather's triangle), a flat front
    M.add(Tube('nose', [R(0.2245, 0.2498, 0.2402, 0.0062, 0.003, bev=0.3), R(0.2296, 0.2494, 0.2405, 0.0059, 0.0028, bev=0.35),
                        R(0.2311, 0.249, 0.2409, 0.005, 0.0023, bev=0.4)], part='head', cap1='flat', dens=1.7))
    M.add(Tube('jaw', [R(0.183, 0.225, 0.203, 0.023, 0.019, bev=0.4), R(0.199, 0.2275, 0.207, 0.0195, 0.0158), R(0.211, 0.229, 0.212, 0.0145, 0.0115),
                       R(0.2215, 0.2295, 0.2175, 0.0105, 0.0085, bev=0.42)], cap0='flat', cap1=('dome', 0.0018), dens=1.7))
    # ears: wide-based, upright, the openings forward and a little out; cupped plates with a thick back
    up = (0.3, 0, 1)
    ear = [ring((0.021, 0.277, 0.18), ear_sec(0.0126, 0.0026, 0.0078, cup=0.5), up=up),
           ring((0.0245, 0.2875, 0.1795), ear_sec(0.0122, 0.0025, 0.0068, cup=0.55), up=up),
           ring((0.028, 0.2955, 0.178), ear_sec(0.0092, 0.0021, 0.0052, cup=0.55), up=up),
           ring((0.031, 0.3015, 0.1767), ear_sec(0.0052, 0.0016, 0.0034, cup=0.45), up=up),
           ring((0.0325, 0.3052, 0.176), ear_sec(0.0017, 0.0009, 0.0012), up=up)]
    if queen:
        for r in ear: r.loop = [(px * 1.07, py * 1.05) for px, py in r.loop]
    e = M.add(Tube('ear_l', ear, ref=up, cap1=('dome', 0.001), dens=1.5)); M.add(mirror(e, 'ear_r', 'ear_r'))
    # forelegs (the rig's rest pose is mid-stride, so each leg follows its own joints): the upper arm inside the chest,
    # the elbow with its point behind, the forearm, the wrist, the pastern, a paw
    for s, k in ((1, 'L'), (-1, 'R')):
        a, m, p, f = J['legF' + k], J['armF' + k], J['pawF' + k], J['_footF' + k]
        wr = lerp(p, f, 0.0) + [0, 0.011, -0.005]
        rings = [L((s * 0.022, 0.19, a[2] - 0.006), 0.016, 0.022, 0.026, bev=0.5), L(lerp((s * 0.022, 0.19, a[2] - 0.006), a, 0.55) + [s * 0.002, 0, 0], 0.0168, 0.023, 0.026, bulge=0.002, bev=0.5),
                 L(a, 0.0172, 0.019, 0.025, bulge=0.002), L(lerp(a, m, 0.45), 0.0166, 0.0166, 0.0168), L(m, 0.0152, 0.0146, 0.0142),
                 L(lerp(m, wr, 0.6), 0.014, 0.013, 0.0124), L(wr, 0.0134, 0.0122, 0.0118), L(p, 0.0134, 0.0114, 0.0116)]
        M.add(Tube('leg_f' + k.lower(), rings, ref=(0, 0, 1), cap0=('dome', 0.004)))
        M.add(paw('leg_f%s.paw' % k.lower(), 'leg_f' + k.lower(), f, w=0.0148, h=0.021))
    # hind legs: the thigh's big muscle from the hip, the stifle, the gaskin, the point of the hock, the metatarsus
    for s, k in ((1, 'L'), (-1, 'R')):
        hip, kn, hk, f = J['legB' + k], J['shinB' + k], J['pawB' + k], J['_footB' + k]
        meta = lerp(hk, f + [0, 0.012, -0.01], 0.6)
        rings = [L((s * 0.019, 0.214, hip[2] - 0.004), 0.019, 0.028, 0.032, bev=0.5), L(lerp(hip, kn, 0.12) + [-s * 0.002, 0, 0.002], 0.021, 0.032, 0.035, bulge=0.003, bev=0.5),
                 L(lerp(hip, kn, 0.6), 0.02, 0.028, 0.028, bulge=0.003, bev=0.45), L(kn, 0.0184, 0.019, 0.022),
                 L(lerp(kn, hk, 0.45), 0.0166, 0.0146, 0.0215), L(hk, 0.0126, 0.0114, 0.0138), L(meta, 0.012, 0.0106, 0.0102),
                 L(f + [0, 0.012, -0.01], 0.0122, 0.0108, 0.0104)]
        M.add(Tube('leg_b' + k.lower(), rings, ref=(0, 0, 1), cap0=('dome', 0.004)))
        M.add(paw('leg_b%s.paw' % k.lower(), 'leg_b' + k.lower(), f, length=0.032, w=0.014, h=0.021, back=0.55))
    # the tail: thick at the root, a long even taper, through the rig's tail joints
    tq = lambda c, w: ring(c, bsec(w, w, w * 0.92, w * 0.92, bev=0.45))
    end = lerp(J['tail4'], J['_tailTip'], 0.3)
    pts = [lerp(J['tail0'], J['body'], -0.08) + [0, 0.004, 0.012], J['tail0'], J['tail1'], J['tail2'] + [0, 0.001, 0], J['tail3'] + [0, 0.004, -0.002],
           J['tail4'] + [0, 0.011, -0.004], end + [0, 0.022, -0.004]]
    ws = [0.0128, 0.0114, 0.0102, 0.0094, 0.0087, 0.0078, 0.0056]
    tail = []
    for i in range(len(pts) - 1):
        tail.append(tq(pts[i], ws[i]))
        if i > 0: tail.append(tq(lerp(pts[i], pts[i + 1], 0.5), (ws[i] + ws[i + 1]) / 2))
    tail.append(tq(pts[-1], ws[-1]))
    M.add(Tube('tail', tail, ref=(1, 0, 0), cap1=('dome', 0.004)))
    return M


def eye_planes(G, eyes, part_ids):
    """Each eye sits in a flat facet: the skin round it is pressed into the plane through the socket rim (normal = the
    eye's axis), so the eyeball's front shows as a low dome in a flat plane, the lids tuck under it, and no facet of the
    skull crosses in front of the eye."""
    P = G['P']
    sel = np.isin(G['part'], part_ids)
    for s, e in eyes.items():
        c, ax, r = np.array(e['c']), nrm(np.array(e['ax'])), e['r']
        S = c + ax * r * 0.62
        d = P - S
        h = d @ ax
        rad = np.linalg.norm(d - h[:, None] * ax, axis=1)
        m = sel & ((rad < r * 1.5) | ((rad < r * 2.4) & (h > 0)))
        P[m] -= h[m, None] * ax
    # facet normals again
    F = G['F']
    n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    N = np.zeros_like(P)
    for k in range(3): np.add.at(N, F[:, k], n)
    G['N'] = nrm(N)
    G['P'] = P


def check_eyes(G, eyes):
    """Rays from the visible cap of each eyeball, out along its axis: count the skin facets that cross in front of it."""
    bad = 0
    for s, e in eyes.items():
        c, ax, r = np.array(e['c']), nrm(np.array(e['ax'])), e['r']
        up = nrm(np.array([0, 1.0, 0]) - ax * ax[1]); sd = np.cross(up, ax)
        for a in np.linspace(0, 2 * np.pi, 12, endpoint=False):
            for th in (0.0, 0.35, 0.6):
                d = ax * np.cos(th) + (sd * np.cos(a) + up * np.sin(a)) * np.sin(th)
                hit = raycast(G['P'], G['F'], c + d * r * 1.001, ax)
                if hit and hit[0] < 0.03: bad += 1
    return bad


def paint(G, eyes, kind='stray'):
    T = fields(G)
    H, W = T['H'], T['W']
    out = np.zeros((H, W, 3), np.float32)
    S = spheres_of(G['tubes'])
    P, N, ok = T['P'], T['N'], T['ok']
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    ax = np.abs(x)
    part = np.array(G['parts'])[T['part']]
    head, jaw, body = part == 'head', part == 'jaw', part == 'body'
    ears = np.char.startswith(part.astype(str), 'ear')
    legs = np.char.startswith(part.astype(str), 'leg')
    fore = np.char.startswith(part.astype(str), 'leg_f')
    tail = part == 'tail'
    jg = jag(T, 90, 5, 0.01)
    jg2 = jag(T, 40, 9, 0.01)
    tone = form(T) * 0.9 - 1.5 * ao(T, S) - ground(T, 0.07, 0.9) - under(T, 0.65)
    tone += relief(T, 2.0, 6.5, 0.95, seed=12, low=0.55)
    # a brown-grey mackerel tabby: warm agouti ground, near-black stripes; white below
    TAB = ramp_hex(['#1d1916', '#26211d', '#302a25', '#3b342e', '#473f37', '#554b42', '#62574c', '#706457', '#7f7263', '#8f816f'])
    STR = ramp_hex(['#100e0d', '#161312', '#1c1916', '#23201c', '#2b2722', '#35302a'])
    WHT = ramp_hex(['#6c6760', '#857f77', '#9d978e', '#b2ada3', '#c4bfb6', '#d3cfc7', '#dfdcd5', '#e9e7e1', '#f2f0eb'])
    # the white: chin, throat, chest, belly, the inner thighs; front legs from the elbow down, hind legs from the stifle
    # down at the front and the feet; the muzzle and a narrow inverted V up the nose
    uf = np.abs(T['uf'])
    white = body & (uf > 0.62 + jg * 5 - np.clip(z - 0.06, 0, 0.1) * 2.5) & (z > -0.13)
    white |= body & (z > 0.1) & (y < 0.215 + jg * 2) & (N[..., 2] > -0.3)
    white |= fore & (y < 0.125 + jg * 2.5)
    white |= legs & ~fore & ((y < 0.055 + jg * 2) | ((y < 0.13 + jg * 2) & (N[..., 2] > 0.15) & (P[..., 0] * np.sign(P[..., 0]) < 0.03)))
    white |= jaw
    muzzle = head & (z > 0.209 + jg * 0.3) & (y < 0.247 - np.clip(ax - 0.006, 0, 1) * 0.35 + jg * 0.3)
    white |= muzzle | (head & (y < 0.226 + jg * 0.4))
    vblaze = head & (ax < 0.0035 - (y - 0.245) * 0.25 + jg * 0.15) & (y > 0.244) & (y < 0.262) & (z > 0.212)
    white |= vblaze
    # stripes, in 3D: mackerel bars down the flanks (raked back a little toward the belly, wavy), a dark line down the
    # spine; bars round the upper legs; rings down the tail and a dark tip; the forehead M, the lines over the crown and
    # down the neck; the cheek lines from the outer corner of each eye
    wav = np.sin(y * 260 + x * 90) * 0.0025 + jg2 * 0.5
    ph = (z - (0.25 - y) * 0.35 + wav) / 0.0215
    bars = body & ((ph % 1) < 0.34 - np.clip(0.21 - y, 0, 0.1) * 1.8) & (z < 0.1) & (z > -0.14)
    spine = body & (np.abs(T['u']) < 0.0036 + jg * 0.25) & (z < 0.085)
    neck = body & (z > 0.09) & (((z * 0 + ax + jg * 0.3) % 0.0105) < 0.0034) & (y > 0.228)
    legb = legs & (((y + wav * 0.6) % 0.019) < 0.0065)
    tl = T['v'] * (part == 'tail')
    tailr = tail & (((tl + jg * 0.4) % 0.026) < 0.0095)
    tip = tail & (tl > tl.max() - 0.03)
    crown = head & (y > 0.262) & (((ax + jg * 0.25) % 0.0062) < 0.0021) & (ax < 0.016) & (N[..., 1] > -0.2) & ~vblaze
    cheek = head & (np.abs(y - 0.2535 + (0.204 - z) * 0.18) < 0.0011 + jg * 0.1) & (ax > 0.024) & (z < 0.2) & (z > 0.168)
    cheek |= head & (np.abs(y - 0.244 + (0.204 - z) * 0.55) < 0.001 + jg * 0.1) & (ax > 0.022) & (z < 0.198) & (z > 0.175)
    ear_back = ears & (T['ly'] < -0.001)
    dark = (bars | spine | neck | legb | tailr | tip | crown | cheek) & ~white
    if kind == 'mikan':
        # Mikan the calico: mostly white (the belly, chest, legs, the muzzle and a broad blaze), with big clean-edged
        # patches of orange and black over the back, the flanks and the crown; one side of the face black round the
        # eye and ear, the other orange; the tail banded orange and black; faint tabby bars inside the orange
        ORG = ramp_hex(['#3a1c0c', '#4e2610', '#643214', '#7a3e18', '#904c1e', '#a85c26', '#bc6c30', '#cc7c3c', '#d88e4e', '#e2a264'])
        BLK = ramp_hex(['#0c0a0a', '#121010', '#181514', '#1f1b19', '#27221f', '#302a26', '#3b3430', '#48403b'])
        white = body & (uf > 0.5 + jg * 6 - np.clip(z - 0.06, 0, 0.1) * 2.5)
        white |= body & (z > 0.085) & (y < 0.228 + jg * 2) & (N[..., 2] > -0.3)
        white |= legs & (y < 0.15 + jg * 3)
        white |= legs & np.char.startswith(part.astype(str), 'leg_f') & (T['ly'] > 0.0)
        white |= jaw | muzzle | (head & (y < 0.232 + jg * 0.5))
        blaze = head & (ax < 0.0068 - (y - 0.245) * 0.3 + jg * 0.2) & (y > 0.236) & (y < 0.268) & (z > 0.19)
        white |= blaze
        Pq = P * 24.0
        pn = vnoise3(Pq[..., 0], Pq[..., 1], Pq[..., 2], 21) * 0.75 + vnoise3(Pq[..., 0] * 2.6, Pq[..., 1] * 2.6, Pq[..., 2] * 2.6, 22) * 0.25
        cn = vnoise3(P[..., 0] * 17, P[..., 1] * 17, P[..., 2] * 17 + 3.0, 23) + jg * 4
        isblack = cn > 0.5
        hb = head | ears
        isblack = np.where(hb, x > 0.002 + jg * 0.6, isblack)                      # the face: her left side black
        tl = T['v'] * tail
        isblack = np.where(tail, ((tl + jg * 0.5) % 0.05) < 0.022, isblack)
        white |= body & (pn < 0.38) & (uf > 0.34)                               # white breaks between the patches
        col = ok & ~white
        org = col & ~isblack
        blk = col & isblack
        put(out, org, ORG, tone + 0.1 - 0.5 * (bars | legb | crown | tailr) * (pn > 0.5), 0.55)
        put(out, blk, BLK, tone * 0.75 + 0.1, 0.5)
        put(out, ok & white, WHT, tone * 0.85 + 0.3, 0.62)
    else:
        tab = ok & ~white
        put(out, tab, TAB, tone + 0.15, 0.55)
        put(out, tab & dark, STR, tone * 0.6 + 0.2, 0.45)
        put(out, ok & white, WHT, tone * 0.85 + 0.25, 0.62)
        # the tabby's pale ear thumbprint on the back of each ear
        thumb = ear_back & (np.abs(T['lx']) < 0.0055) & (y > 0.284) & (y < 0.296)
        out[thumb] = out[thumb] * 0.55 + WHT[4] * 0.45
    # the pink inner ear with pale furnishings fanning up
    inner = ears & (T['ly'] > -0.0004) & (np.abs(T['lx']) < 0.0115 - (y - 0.272) * 0.32)
    IE = ramp_hex(['#5e403c', '#7a5650', '#946a62', '#a87c72', '#b88e82', '#c8a294'])
    k = np.clip(np.round(2.4 + (np.abs(T['lx']) - 0.004) * 150 - (y - 0.285) * 60 + relief(T, 1.4, 5.0, 1.0, seed=4, low=0.3)), 0, 5).astype(int)
    out[inner] = IE[k[inner]]
    fur = inner & (y < 0.283) & ((hash2(T['X'], T['Y'] // 3, 6) < 0.45))
    out[fur] = WHT[6]
    # under each eyeball (hidden by it) the skin is dark, so no fur shows round its edge
    for s, e in eyes.items():
        c, a_, r = np.array(e['c']), nrm(np.array(e['ax'])), e['r']
        d = P - c
        hh = d @ a_
        rad = np.linalg.norm(d - hh[..., None] * a_, axis=-1)
        out[head & (hh > -r) & (rad < r * 0.93)] = hx(EYE_DARK)
    # the nose: one small brick-pink block, each facet one tone by its slope, two nostrils on its front; the mouth one
    # line out to the corners
    NOSE = ramp_hex(['#5a2c2a', '#7a3c3a', '#965048', '#a8605a', '#b87068'])
    tube = np.array([t.name for t in G['tubes']])[T['tube']]
    nl = ok & (tube == 'nose')
    nt = np.clip(np.round(1.9 + N[..., 1] * 1.4 + N[..., 2] * 0.3), 0, 4).astype(int)
    out[nl] = NOSE[nt[nl]]
    nostrils(out, nl & (N[..., 2] > 0.8), P, 0.0021, 0.2434, 0.0012, 0.0007, hx('#3a1c1a'), tilt=-0.5)
    lipl = (head | jaw) & (np.abs(y - (0.2302 - (ax / 0.015) ** 2 * 0.0036)) < 0.0007) & (ax < 0.0145) & (z > 0.206) & (N[..., 2] > -0.1)
    out[lipl] = hx('#2e2220')
    # pads under the paws
    pads = ok & legs & (N[..., 1] < -0.6) & (y < 0.045)
    out[pads] = hx('#5a4644')
    toes = ok & legs & (y < 0.045) & (N[..., 2] > 0.3) & (np.abs((ax % 0.0068) - 0.0034) < 0.0005)
    out[toes] = out[toes] * 0.72
    return to_u8(out), T


def build(kind='stray', view=False):
    J, eyes, tongue = mikan_rig()
    M = build_model(J, kind)
    # texel blocks for the face's moving parts: four iris frames, four lids, the open mouth, the tongue
    M.reserve('frames', 256, 64)
    for k in ('lidUL', 'lidDL', 'lidUR', 'lidDR'): M.reserve(k, 64, 24)
    M.reserve('mouth', 48, 24)
    M.reserve('tongue', 16, 16)
    G = M.build(atlas=(1024, 1024), dens=1050)
    part_ids = [G['parts'].index(p) for p in ('head', 'jaw', 'body')]
    eye_planes(G, eyes, part_ids)
    print('eyes clear:', 'yes' if check_eyes(G, eyes) == 0 else 'blocked rays %d' % check_eyes(G, eyes))
    tex, T = paint(G, eyes, kind)
    Wt, Ht = G['W'], G['H']
    rc = G['rects']
    # iris frames
    fx, fy = rc['frames'][:2]
    fuv = {}
    for k, (name, pup) in enumerate(PUPILS.items()):
        tex[fy:fy + 64, fx + k * 64:fx + (k + 1) * 64] = paint_iris(64, IRIS[kind], pup, seed=3 + k)
        fuv[name] = (round((fx + k * 64) / Wt, 6), round(fy / Ht, 6), round(64 / Wt, 6), round(64 / Ht, 6))
    # the tongue patch and the open mouth
    tx, ty = rc['tongue'][:2]
    tex[ty:ty + 16, tx:tx + 16] = hx(MOUTH['tongue']).astype(np.uint8)
    tex[ty:ty + 16, tx + 7:tx + 9] = hx(MOUTH['tongueD']).astype(np.uint8)
    tuv = ((tx + 8) / Wt, (ty + 8) / Ht)
    mx, my = rc['mouth'][:2]
    paint_open_mouth(tex, (mx, my, 48, 24), MOUTH)
    # the coat geometry
    P, Nn, UV, F = G['P'], G['N'], G['UV'], G['F']
    jawv = (G['part'] == G['parts'].index('jaw')).astype(np.float32)
    pos, nrm_, uv, tri, part, jw = [P], [Nn], [UV], [F], [np.zeros(len(P))], [jawv]
    n = len(P)

    def add(p, nn, t, tr, pid, j):
        nonlocal n
        pos.append(p); nrm_.append(nn); uv.append(t); tri.append(np.asarray(tr) + n); part.append(np.full(len(p), float(pid))); jw.append(np.asarray(j, np.float32)); n += len(p)
    # the tongue on the floor of the mouth (Mikan's: CatRig slides it out along its bone)
    sc, sh = 0.0102, np.array([0, 0, -3.0])
    src = lambda q: np.asarray(q, float) / sc - sh
    tb = np.array(tongue['base'])
    bp, buv, bt, bj, tmask, tbase, tdir = mouth_bowl(src(tb + [0, 0.0005, 0.002]), 1.3, 0.6, 2.0, tuv, tuv, tuv, src(tb), tongue['dir'], 1.5)
    idx = np.where(tmask)[0]; remap = -np.ones(len(bp), int); remap[idx] = np.arange(len(idx))
    bt = remap[bt[np.all(tmask[bt], axis=1)]]
    bp = (bp[idx] + sh) * sc
    add(bp, np.tile([0, 1.0, 0], (len(bp), 1)), np.tile(tuv, (len(bp), 1)), bt, PART['tongue'], np.ones(len(bp)))
    # eyelids: shells over each eyeball, their fur sampled from the painted face round the eye
    region = np.isin(G['part'], part_ids)
    region_t = region[F[:, 0]]
    cuv = closest_uv(P, F, UV, region_t)
    def colour_at(p):
        u, v = cuv(p)
        return tex[min(Ht - 1, int(v * Ht)), min(Wt - 1, int(u * Wt))]
    balls = []
    for s, e in eyes.items():
        c, axv, r, tilt = np.array(e['c']), np.array(e['ax']), e['r'], e['tilt']
        for up in (True, False):
            key = 'lid' + ('U' if up else 'D') + s
            lx, ly = rc[key][:2]
            lid_texels(tex, (lx, ly, 64, 24), c, axv, r * 1.02, up, tilt, colour_at, [hx('#120d0b').astype(np.uint8), hx('#2e2620').astype(np.uint8)], seed=3 + (s == 'L') * 3 + up)
            lp, ln, luv, lt = lid(c, axv, r * 1.02, up, tilt, (lx / Wt, ly / Ht, 64 / Wt, 24 / Ht), az=1.5, rim=0.1)
            add(lp, ln, luv, lt, PART[key], np.zeros(len(lp)))
        balls.append((s, eyeball(c, axv, r, fuv['normal'])))
    eye_start = sum(len(t) for t in tri)
    for s, (bp_, bn_, buv_, bt_) in balls:
        add(bp_, bn_, buv_, bt_, PART['eye' + s], np.zeros(len(bp_)))
    mouth_start = sum(len(t) for t in tri)
    # the open mouth: a lens along the lip line that opens with the jaw
    def surf_z(xx, yy):
        hit = raycast(P, F, (xx, yy, 0.4), (0, 0, -1.0))
        return hit[1][2] if hit else 0.22
    lip_y = lambda X: 0.2302 - (np.asarray(X) / 0.015) ** 2 * 0.0036
    xs = np.linspace(-0.0145, 0.0145, 9)
    lp, luv, lt, lj = mouth_lens(xs, lip_y, surf_z, (mx / Wt, my / Ht, 48 / Wt, 24 / Ht), out=0.0003)
    add(lp, np.tile([0, 0, 1.0], (len(lp), 1)), luv, lt, PART['mouth'], lj)
    pos, nrm_, uv = np.concatenate(pos), np.concatenate(nrm_), np.concatenate(uv)
    tri = np.concatenate([np.asarray(t, np.int64).reshape(-1, 3) for t in tri])
    part, jw = np.concatenate(part).astype(np.float32), np.concatenate(jw).astype(np.float32)
    r5 = lambda v: np.round(np.asarray(v, float), 5).tolist()
    extras = {
        'joints': {k: r5(v) for k, v in J.items()}, 'eyes': eyes, 'tongue': tongue, 'frames': fuv,
        'eyeTris': [int(eye_start), int(mouth_start)], 'mouthTris': [int(mouth_start), int(len(tri))], 'parts': PART,
        'source': {'title': 'blocky low-poly build (art/lowpix/animals/blocky_cat.py)', 'author': 'Gacha Garage', 'licence': 'own work',
                   'rig': 'fitted to "3d modelling my cat: Fripouille" by guillaume bolis (CC BY 4.0)'},
        'tris': int(len(tri)),
    }
    png = io.BytesIO(); Image.fromarray(tex).save(png, 'PNG', optimize=True)
    write_glb(os.path.join(OUT, kind + '.glb'), pos, nrm_, uv, tri, png.getvalue(), name=kind, rough=0.9,
              extra={'_PART': (part[:, None], 'SCALAR'), '_JAW': (jw[:, None], 'SCALAR')}, extras=extras)
    print(kind, 'tris', len(tri), '(coat %d)' % len(F), 'png', png.tell())
    if view: review(pos, tri, uv, tex, P[G['part'] == G['parts'].index('head')], kind)


def review(P, F, UV, tex, head, kind='stray'):
    from view3 import render, sheet
    os.makedirs(ART, exist_ok=True)
    t = tex.astype(np.float32)
    fr = (head.min(0) - 0.006, head.max(0) + 0.006)
    tiles = [(render(P, F, UV, t, yaw=0.0, pitch=0.12), 'front'), (render(P, F, UV, t, yaw=np.pi / 2, pitch=0.08), 'side'),
             (render(P, F, UV, t, yaw=0.8, pitch=0.3), '3/4'), (render(P, F, UV, t, yaw=-2.4, pitch=0.35), 'back 3/4'),
             (render(P, F, UV, t, yaw=0.35, pitch=0.1, frame=fr, size=(480, 400)), 'face'), (Image.fromarray(tex).resize((400, 400), Image.NEAREST), 'atlas')]
    sheet(tiles, 3).save(os.path.join(ART, kind + '.png'))


if __name__ == '__main__':
    for k in [a for a in sys.argv[1:] if not a.startswith('--')] or ['stray', 'mikan']: build(k, view='--view' in sys.argv)
