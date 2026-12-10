"""The lane's dogs as blocky low-poly animals (the owner's rule: world animals are blocky low poly like the people):
the body a chamfered box tube lofted along the spine (rump, croup, loin with its tuck-up, the barrel of the ribs, the deep
chest, the withers, the neck rising into the skull), legs as box tubes through the rig's joints with a ring at each
joint (shoulder blade, point of shoulder, elbow with its olecranon, forearm, wrist, pastern; thigh, stifle, gaskin, the
point of the hock, the metatarsus) and blocky cat-feet, an angular faceted skull with a separate muzzle wedge, lower jaw
and nose leather, ears and tails as shaped plates and blocks. Flat-shaded, one hand-painted pixel-art atlas.
Built on src/animals/dog.js's rig: DOG_BONES (Pochi the Shiba) and BREED.iggy (Iggy the Boston terrier); the parts carry
the same names (dog.js skins them part by part), so the dogs' behaviour code is unchanged.
    python3 art/lowpix/animals/blocky_dog.py [pochi] [kuro] [goma] [shiro] [chibi] [ghost] [iggy] [--view]
Writes public/models/lowpix/animals/dog_<kind>.glb and a review sheet art/lowpix/animals/out/dog_<kind>.png.
"""
import io, os, sys
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from blocky import Model, Tube, ring, bsec, mirror, fields, nrm, raycast
from blockypaint import ramp, ramp_hex, put, form, spheres_of, ao, ground, under, clumps, strands, strokes, jag, hx, to_u8, relief
from blockyface import place_eyes, paint_eye, nostrils, EYES
from glbio import write_glb
from coat import hash2, vnoise3

ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(ROOT, 'public', 'models', 'lowpix', 'animals')
ART = os.path.join(HERE, 'out')


def R(z, top, bot, wt, wb=None, x=0.0, **kw):
    """A trunk / head ring across z: top and bottom heights, top / bottom half-widths (a box section)."""
    h = (top - bot) / 2
    kw.setdefault('bev', 0.42)
    return ring((x, (top + bot) / 2, z), bsec(wt, wb if wb is not None else wt, h, h, **kw))


def L(c, w, f, b, wb=None, **kw):
    """A limb ring (frame: y = forward): half-width w (wb at the back), f in front of the bone line, b behind."""
    return ring(c, bsec(w, wb if wb is not None else w, f, b, **kw))


def ear_sec(w, f, b, cup=0.35):
    """An ear's section (y = forward): a thick back, the front cupped in."""
    return [(0.0, -b), (w * 0.62, -b * 0.85), (w, -b * 0.1), (w * 0.86, f * 0.6), (w * 0.4, f), (0.0, f - (f + b) * cup)]


def ruff_sec(w, wb, up, dn, j=0.005, bev=0.4):
    """A furry half-section: a chamfered box outline with every other point pushed out (tufts), so a ruff reads as
    chunky faceted locks of fur."""
    base = bsec(w, wb, up, dn, bev=bev, m=3)
    out = []
    for i, (x, y) in enumerate(base):
        if 0 < i < len(base) - 1 and i % 2 == 1:
            r = np.hypot(x, y) + 1e-9
            x, y = x * (1 + j / r), y * (1 + j / r)
        out.append((x, y))
    return out


# ------------------------------------------------------------------ Pochi, the red Shiba (DOG_BONES: 38-40 cm), and the
# lane's other dogs on the same rig: Kuro (black-and-tan Shiba) and Goma (sesame Shiba) share her build; Shiro is a white
# Kishu (heavier, deeper-chested, a longer wedge muzzle, small forward-tilted ears, a sickle tail); Chibi a small brown
# mutt with ears folded over at the tips and a loose curl of a tail; the ghost girl's dog a lean white mutt with soft
# drop ears hanging by the cheeks and a thin sickle tail
V = {
    'pochi': dict(),
    'kuro': dict(),
    'goma': dict(),
    'shiro': dict(muzzle=0.009, deep=0.007, wide=1.05, neck=1.05, legs=1.06, ears='kishu', tail='sickle', tw=1.0),
    'chibi': dict(muzzle=0.004, deep=0.002, wide=1.0, skull=0.95, legs=0.95, ears='fold', tail='loose', tw=0.82),
    'ghost': dict(muzzle=0.007, deep=-0.002, wide=0.93, skull=0.96, legs=0.93, ears='drop', tail='sickle', tw=0.72),
}


def grow(r, sx=1.0, up=0.0, dn=0.0):
    """Reshape a ring's section in place: widen by sx, push its top up by up and its bottom down by dn (metres, at the
    extreme point, fading to 0 at the centre line)."""
    lp = np.array(r.loop, float)
    y0, y1 = min(lp[:, 1].min(), -1e-9), max(lp[:, 1].max(), 1e-9)
    lp[:, 0] *= sx
    lp[:, 1] = np.where(lp[:, 1] < 0, lp[:, 1] - dn * lp[:, 1] / y0, lp[:, 1] + up * lp[:, 1] / y1)
    r.loop = [tuple(q) for q in lp]


def _tube_tris(t):
    """A tube's side surface as triangles (for fitting parts onto it)."""
    P, _ = t.points()
    Q, nK, F = np.concatenate(P), len(P[0]), []
    for i in range(len(P) - 1):
        for j in range(nK):
            a, b, c, d = i * nK + j, i * nK + (j + 1) % nK, (i + 1) * nK + (j + 1) % nK, (i + 1) * nK + j
            F += [(a, b, c), (a, c, d)]
    return Q, np.array(F)


def drop_ear(head):
    """A drop ear's rings (left side), each section's inner face laid on the skull under it: (centre guess, outward
    normal of the leather, half-width, thickness, gap off the skull). Below the widest point of the cheek the ear hangs
    free, nearly plumb, keeping the curve of the section above it."""
    Q, F = _tube_tris(head)
    spec = [((0.033, 0.501, 0.240), (0.35, 1, 0), 0.0185, 0.008, -0.0025),     # the root, sunk into the skull
            ((0.043, 0.501, 0.240), (0.75, 1, 0), 0.0215, 0.0085, 0.0016),     # the fold, standing a little off the skull
            ((0.052, 0.493, 0.241), (1, 0.6, 0), 0.0235, 0.0078, 0.0012),     # turning over the corner
            ((0.056, 0.486, 0.242), (1, 0.22, 0), 0.0245, 0.0072, 0.0009),
            ((0.060, 0.471, 0.243), (1, 0.08, 0), 0.025, 0.0064, 0.0007),
            ((0.064, 0.456, 0.244), (1, 0.02, 0), 0.0242, 0.0058, 0.0007),
            ((0.064, 0.442, 0.246), (1, -0.03, 0), 0.0215, 0.0052, 0.0007),
            ((0.063, 0.430, 0.248), (1, -0.05, 0), 0.0165, 0.0045, 0.0007),
            ((0.0615, 0.4215, 0.2495), (1, -0.06, 0), 0.0095, 0.0036, 0.0006)]
    fr = [0.0, 0.3, 0.6, 0.85, 0.97]
    rings, prof, prev_x = [], None, None
    for i, (c, u, w, th, gap) in enumerate(spec):
        c = np.array(c, float)
        nxt = np.array(spec[min(i + 1, len(spec) - 1)][0]) - np.array(spec[max(i - 1, 0)][0])
        T = nrm(nxt)
        U = nrm(np.array(u, float)); U = nrm(U - T * (U @ T))
        S = nrm(np.cross(U, T))
        def surf(sv):
            h = raycast(Q, F, c + S * sv + U * 0.05, -U)
            return None if h is None else 0.05 - h[0]
        ss = np.array([f * w for f in fr])
        su = [surf(sv) for sv in list(ss) + list(-ss[1:])]
        if any(v is None for v in su) or (prev_x is not None and c[1] < 0.452):
            # hanging free below the cheek: plumb under the ring above (a little in), the same curve, never in the cheek
            hang = np.array(prof)
            s0 = surf(0.0)
            base = max(prev_x - (spec[i - 1][0][1] - c[1]) * 0.12 - c[0], (s0 if s0 is not None else -1) + gap)
            inner = base + hang
        else:
            su = np.array(su)
            p = np.clip(su - su[0], -0.0065, 0.0015)
            inner = su[0] + gap + p
            prof = p * 0.85
        ctr = inner[0] + th / 2                       # the ring centre: mid-thickness on the centre line
        cc = c + U * ctr
        prev_x = (c + U * inner[0])[0]               # (x of the inner face on the centre line)
        i_in = inner - ctr
        thk = th * (1 - 0.45 * np.array(fr + fr[1:]) ** 2)
        n = len(fr)
        pos = [(ss[k], i_in[k]) for k in range(n)]                       # inner face, +s
        neg = [(-ss[k], i_in[n - 1 + k]) for k in range(1, n)]           # inner face, -s
        out_pos = [(ss[k], i_in[k] + thk[k]) for k in range(n)]
        out_neg = [(-ss[k], i_in[n - 1 + k] + thk[n - 1 + k]) for k in range(1, n)]
        edge = lambda sg, a, b: (sg * w, (a + b) / 2)
        loop = (pos + [edge(1, pos[-1][1], out_pos[-1][1])] + out_pos[::-1] + out_neg
                + [edge(-1, neg[-1][1], out_neg[-1][1])] + neg[::-1])
        rings.append(ring(cc, loop=loop, up=U, t=T))
    return rings


def pochi():
    return shiba('pochi')


def shiba(kind):
    v = V[kind]
    M = Model()
    # compact and muscular: rump -> croup -> hips -> loin (tucked) -> a deep barrel -> deep chest -> withers -> forechest,
    # a thick neck (kept inside the collar at its line) under a faceted cheek-and-throat ruff
    body = [
        R(-0.232, 0.376, 0.318, 0.026, 0.028, bev=0.4),
        R(-0.218, 0.393, 0.288, 0.048, 0.05, bulge=0.005),
        R(-0.188, 0.4, 0.27, 0.056, 0.056, bulge=0.008, ridge=0.002),
        R(-0.145, 0.397, 0.262, 0.053, 0.05, bulge=0.006),
        R(-0.1, 0.393, 0.256, 0.051, 0.045, bulge=0.005, bevB=0.45),
        R(-0.05, 0.394, 0.224, 0.062, 0.053, bulge=0.012),
        R(0.01, 0.397, 0.198, 0.068, 0.054, bulge=0.017, ym=0.0),
        R(0.07, 0.401, 0.19, 0.07, 0.05, bulge=0.015, ym=0.01, keel=0.004),
        R(0.118, 0.406, 0.2, 0.064, 0.054, bulge=0.012, ym=0.02, keel=0.006),
        R(0.155, 0.407, 0.242, 0.051, 0.054, bulge=0.006, keel=0.008),
        ring((0, 0.358, 0.184), bsec(0.047, 0.051, 0.05, 0.058, bulge=0.005), t=(0, 0.5, 0.86)),
        ring((0, 0.39, 0.205), bsec(0.042, 0.044, 0.04, 0.049, bulge=0.003), t=(0, 0.655, 0.756)),
        ring((0, 0.414, 0.213), ruff_sec(0.068, 0.072, 0.047, 0.064, j=0.008), t=(0, 0.72, 0.69)),
        ring((0, 0.432, 0.228), ruff_sec(0.05, 0.054, 0.036, 0.05, j=0.006), t=(0, 0.74, 0.67)),
        ring((0, 0.447, 0.238), bsec(0.03, 0.032, 0.03, 0.034), t=(0, 0.75, 0.66)),
    ]
    for r in body[1:10]:
        z = r.c[2]
        # the chest (deeper for the Kishu, shallower for the mutts) fading out toward the loin
        grow(r, sx=v.get('wide', 1.0), dn=v.get('deep', 0.0) * float(np.clip((z + 0.08) / 0.14, 0, 1)))
    for r in body[10:]: grow(r, sx=v.get('neck', 1.0), up=0.0)
    M.add(Tube('body', body, cap0=('dome', 0.01), cap1='flat'))
    # the head: a broad skull, full cheeks, the brow, a short stop and a short, broad wedge muzzle; the jaw and nose apart
    head = [
        R(0.2, 0.486, 0.44, 0.022, 0.022, bev=0.45),
        R(0.212, 0.5, 0.42, 0.043, 0.04, bulge=0.006),
        R(0.233, 0.507, 0.407, 0.05, 0.052, bulge=0.017, ym=-0.008, ridge=0.002),
        R(0.255, 0.503, 0.407, 0.05, 0.05, bulge=0.016, ym=-0.01),
        R(0.273, 0.49, 0.41, 0.043, 0.041, bulge=0.01, ym=-0.006),
        R(0.287, 0.469, 0.413, 0.031, 0.033, bulge=0.003),
        R(0.309, 0.457, 0.415, 0.025, 0.026),
        R(0.329, 0.45, 0.418, 0.018, 0.019, bev=0.4),
    ]
    mz = v.get('muzzle', 0.0)
    stretch = lambda z: z + mz * float(np.clip((z - 0.27) / 0.059, 0, 1.0))
    for r in head:
        r.c = np.array([r.c[0], r.c[1], stretch(r.c[2])])
        if r.c[2] < 0.29: grow(r, sx=v.get('skull', 1.0))
        else: grow(r, sx=1.0 - (1.0 - v.get('skull', 1.0)) * 0.5)
    ht = M.add(Tube('head', head, cap0=('dome', 0.008), cap1=('dome', 0.004), dens=1.7))
    nose = [R(0.324 + mz, 0.453, 0.431, 0.0128, 0.0138, bev=0.4), R(0.339 + mz, 0.4515, 0.4325, 0.0122, 0.0128, bev=0.42),
            R(0.3435 + mz, 0.4503, 0.4337, 0.0104, 0.011, bev=0.45)]
    M.add(Tube('nose', nose, cap1='flat', dens=1.7))
    M.add(Tube('jaw', [R(0.262, 0.424, 0.403, 0.027, 0.023), R(stretch(0.295), 0.421, 0.406, 0.021, 0.017), R(0.326 + mz, 0.42, 0.41, 0.0128, 0.011)], cap0='flat', cap1=('dome', 0.004), dens=1.7))
    # prick ears: small, thick triangles on the corners of the skull, tipped a little forward
    up = (0.3, 0, 1)
    ek = v.get('ears', 'prick')
    if ek == 'drop':
        # soft drop ears: the leather rises off the top corner of the skull, folds over at its base and hangs flat
        # against the cheek (each section's inner face fitted to the skull under it), thick at the fold, thinner and
        # rounder toward the tip, which hangs a little forward by the back of the jaw
        e = M.add(Tube('ear_l', drop_ear(ht), ref=(1, 0, 0), cap0='flat', cap1=('dome', 0.003), dens=1.4))
    elif ek == 'fold':
        # ears that stand up and fold over forward at the top third (the tip flap hangs over the front, its back up)
        dn = (0.1, -1, 0.35)
        ear = [ring((0.029, 0.486, 0.236), ear_sec(0.022, 0.0065, 0.011, cup=0.3), up=up),
               ring((0.032, 0.5, 0.239), ear_sec(0.0205, 0.006, 0.0105, cup=0.32), up=up),
               ring((0.035, 0.511, 0.243), ear_sec(0.017, 0.005, 0.009, cup=0.28), up=(0.25, -0.2, 1)),
               ring((0.037, 0.515, 0.252), ear_sec(0.0135, 0.0038, 0.0065, cup=0.2), up=(0.2, -0.75, 0.8)),
               ring((0.038, 0.511, 0.262), ear_sec(0.009, 0.0028, 0.0045, cup=0.15), up=dn),
               ring((0.0385, 0.503, 0.268), ear_sec(0.003, 0.0012, 0.0018), up=dn)]
        e = M.add(Tube('ear_l', ear, ref=up, cap1=('dome', 0.002), dens=1.4))
    else:
        k = 0.9 if ek == 'kishu' else 1.0
        lean = 0.006 if ek == 'kishu' else 0.0       # the Kishu's smaller ears lean forward
        ear = [ring((0.029, 0.486, 0.236), ear_sec(0.022 * k, 0.0065, 0.011, cup=0.3), up=up),
               ring((0.032, 0.5 - 0.001 * (1 - k) * 10, 0.239 + lean * 0.3), ear_sec(0.0205 * k, 0.006, 0.0105, cup=0.32), up=up),
               ring((0.036, 0.515 - 0.002 * (1 - k) * 10, 0.244 + lean * 0.6), ear_sec(0.0145 * k, 0.0045, 0.008, cup=0.3), up=up),
               ring((0.039, 0.527 - 0.003 * (1 - k) * 10, 0.249 + lean * 0.85), ear_sec(0.0075 * k, 0.003, 0.0045), up=up),
               ring((0.041, 0.534 - 0.004 * (1 - k) * 10, 0.252 + lean), ear_sec(0.0025, 0.0012, 0.0018), up=up)]
        e = M.add(Tube('ear_l', ear, ref=up, cap1=('dome', 0.003), dens=1.4))
    M.add(mirror(e, 'ear_r', 'ear_r'))
    # forelegs (left; mirrored): the shoulder mass over the blade, the point of the shoulder, a thick upper arm tapering
    # to the elbow and its point, a sturdy forearm, wrist, pastern; a cat foot
    fore = [L((0.032, 0.384, 0.124), 0.014, 0.03, 0.03, bev=0.5), L((0.045, 0.342, 0.133), 0.023, 0.038, 0.038, bulge=0.003, bev=0.5),
            L((0.053, 0.298, 0.138), 0.029, 0.039, 0.037, bulge=0.004), L((0.057, 0.252, 0.123), 0.028, 0.033, 0.037, bulge=0.003),
            L((0.059, 0.206, 0.108), 0.026, 0.026, 0.034), L((0.058, 0.163, 0.112), 0.026, 0.025, 0.023),
            L((0.055, 0.108, 0.121), 0.0238, 0.0228, 0.0208), L((0.053, 0.062, 0.128), 0.0218, 0.021, 0.019), L((0.053, 0.036, 0.134), 0.022, 0.0208, 0.019)]
    for r in fore: grow(r, sx=v.get('legs', 1.0)); r.loop = [(px, py * v.get('legs', 1.0)) for px, py in r.loop]
    f = M.add(Tube('fore_l', fore, ref=(0, 0, 1), cap0=('dome', 0.004)))
    fp = M.add(Tube('fore_l.paw', [R(0.117, 0.036, 0.0, 0.018, 0.019), R(0.131, 0.039, 0.0, 0.0228, 0.0238, bevB=0.15), R(0.153, 0.031, 0.0, 0.0238, 0.0248, bevB=0.15),
                                   R(0.17, 0.02, 0.0, 0.0195, 0.0215, bevB=0.15)], part='fore_l', cap0='flat', cap1=('dome', 0.007, (0, -0.004, 0))))
    for r in fp.rings: r.c[0] = 0.052
    M.add(mirror(f, 'fore_r', 'fore_r')); M.add(mirror(fp, 'fore_r.paw', 'fore_r'))
    # hind legs: the haunch and broad thigh blending off the croup, stifle, the gaskin, the point of the hock, metatarsus
    hind = [L((0.034, 0.386, -0.172), 0.018, 0.042, 0.046, bev=0.5), L((0.046, 0.33, -0.17), 0.027, 0.052, 0.056, bulge=0.005, bev=0.48),
            L((0.054, 0.275, -0.152), 0.03, 0.048, 0.05, bulge=0.006), L((0.059, 0.236, -0.132), 0.027, 0.034, 0.04, bulge=0.004),
            L((0.062, 0.205, -0.122), 0.027, 0.024, 0.034), L((0.062, 0.162, -0.152), 0.025, 0.02, 0.031),
            L((0.058, 0.122, -0.192), 0.021, 0.016, 0.023), L((0.055, 0.094, -0.221), 0.018, 0.015, 0.021),
            L((0.054, 0.062, -0.211), 0.0168, 0.0152, 0.015), L((0.054, 0.034, -0.2), 0.0178, 0.0152, 0.015)]
    for r in hind[:6]: grow(r, sx=v.get('legs', 1.0)); r.loop = [(px, py * v.get('legs', 1.0)) for px, py in r.loop]
    h = M.add(Tube('hind_l', hind, ref=(0, 0, 1), cap0=('dome', 0.004)))
    hp = M.add(Tube('hind_l.paw', [R(-0.213, 0.033, 0.0, 0.0168, 0.0178), R(-0.198, 0.037, 0.0, 0.021, 0.022, bevB=0.15), R(-0.178, 0.03, 0.0, 0.0225, 0.0235, bevB=0.15),
                                   R(-0.161, 0.019, 0.0, 0.0185, 0.0205, bevB=0.15)], part='hind_l', cap0='flat', cap1=('dome', 0.007, (0, -0.004, 0))))
    for r in hp.rings: r.c[0] = 0.054
    M.add(mirror(h, 'hind_r', 'hind_r')); M.add(mirror(hp, 'hind_r.paw', 'hind_r'))
    # the tail: thick and plush, up from the croup and curled forward to lie over the back, a little to one side
    tq = lambda c, w, wb=None: ring(c, bsec(w, wb or w, w * 0.95, w * 0.95, bev=0.4))
    tk, tw = v.get('tail', 'curl'), v.get('tw', 1.0)
    if tk == 'sickle':
        # carried up over the back in an open sickle, the tip short of the back (along the rig's tail chain)
        tail = [tq((0, 0.372, -0.214), 0.018 * tw), tq((0, 0.398, -0.228), 0.022 * tw), tq((0, 0.428, -0.236), 0.025 * tw), tq((0.002, 0.458, -0.229), 0.026 * tw),
                tq((0.005, 0.481, -0.21), 0.025 * tw), tq((0.01, 0.492, -0.185), 0.022 * tw), tq((0.016, 0.491, -0.161), 0.018 * tw), tq((0.021, 0.484, -0.142), 0.013 * tw),
                tq((0.024, 0.477, -0.131), 0.0075 * tw), tq((0.025, 0.473, -0.126), 0.003)]
    elif tk == 'loose':
        # a looser, thinner curl than the Shiba's, held higher off the back
        tail = [tq((0, 0.372, -0.214), 0.018 * tw), tq((0, 0.397, -0.229), 0.022 * tw), tq((0, 0.426, -0.235), 0.026 * tw), tq((0.002, 0.452, -0.224), 0.027 * tw),
                tq((0.006, 0.469, -0.201), 0.026 * tw), tq((0.012, 0.47, -0.175), 0.024 * tw), tq((0.019, 0.459, -0.155), 0.02 * tw), tq((0.025, 0.444, -0.144), 0.016 * tw),
                tq((0.028, 0.433, -0.139), 0.011 * tw), tq((0.029, 0.427, -0.137), 0.005)]
    else:
        tail = [tq((0, 0.372, -0.214), 0.018), tq((0, 0.395, -0.229), 0.023), tq((0, 0.422, -0.234), 0.028), tq((0.002, 0.446, -0.222), 0.031),
                tq((0.006, 0.459, -0.199), 0.031), tq((0.012, 0.456, -0.174), 0.029), tq((0.019, 0.443, -0.156), 0.025), tq((0.025, 0.428, -0.145), 0.02),
                tq((0.028, 0.418, -0.138), 0.0135), tq((0.029, 0.412, -0.135), 0.006)]
    M.add(Tube('tail', tail, ref=(1, 0, 0), cap1=('dome', 0.005)))
    eyes = dict(x=0.027 * (1 - (1 - v.get('skull', 1.0)) * 0.6), y=0.47, z=0.3 + v.get('muzzle', 0.0) * 0.25, axis=(0.5, 0.12, 0.86), w=0.0076, h=0.0052, shape='almond', tilt=0.32)
    if kind in ('chibi', 'ghost'): eyes.update(h=0.0058, tilt=0.18)          # the mutts' rounder, softer eyes
    scale_head(M, eyes, POCHI_HEAD)
    return M, eyes


# ------------------------------------------------------------------ Iggy, the Boston terrier (BREED.iggy: 36 cm)
def iggy():
    M = Model()
    # compact and square (body length about the height at the withers), a short level back, the barrel deep and wide
    # down past the elbows, a broad, prominent forechest, a short, thick, arched neck into the back of the big head
    body = [
        R(-0.182, 0.33, 0.264, 0.03, 0.032, bev=0.42),
        R(-0.17, 0.35, 0.236, 0.056, 0.058, bulge=0.006),
        R(-0.146, 0.358, 0.228, 0.064, 0.062, bulge=0.008, ridge=0.002),
        R(-0.11, 0.36, 0.234, 0.062, 0.056, bulge=0.006),
        R(-0.07, 0.361, 0.222, 0.064, 0.056, bulge=0.01, bevB=0.45),
        R(-0.026, 0.364, 0.186, 0.074, 0.06, bulge=0.016, ym=0.0),
        R(0.018, 0.366, 0.162, 0.08, 0.058, bulge=0.018, ym=0.0, keel=0.004),
        R(0.058, 0.368, 0.154, 0.081, 0.056, bulge=0.016, ym=0.01, keel=0.006),
        R(0.096, 0.368, 0.168, 0.075, 0.062, bulge=0.012, ym=0.02, keel=0.008),
        R(0.128, 0.364, 0.208, 0.067, 0.068, bulge=0.007, keel=0.01),
        ring((0, 0.33, 0.145), bsec(0.061, 0.066, 0.046, 0.072, bulge=0.006), t=(0, 0.6, 0.8)),
        ring((0, 0.366, 0.144), bsec(0.049, 0.052, 0.037, 0.05, bulge=0.003), t=(0, 0.92, 0.39)),
        ring((0, 0.398, 0.149), bsec(0.05, 0.052, 0.036, 0.046), t=(0, 0.96, 0.28)),
        ring((0, 0.425, 0.153), bsec(0.046, 0.048, 0.032, 0.04), t=(0, 0.97, 0.24)),
    ]
    M.add(Tube('body', body, cap0=('dome', 0.01), cap1='flat'))
    # the head: big and square, a flat-topped skull, flat cheeks, a steep stop and a short, blunt, flat muzzle (a third of
    # the skull's length) with square flews; the jaw and nose leather apart
    head = [
        R(0.138, 0.444, 0.392, 0.038, 0.036, bev=0.42),
        R(0.148, 0.458, 0.37, 0.057, 0.055, bulge=0.003),
        R(0.167, 0.463, 0.356, 0.065, 0.063, bulge=0.004, ym=-0.004, bev=0.26),
        R(0.19, 0.463, 0.354, 0.066, 0.063, bulge=0.005, ym=-0.008, bev=0.26),
        R(0.208, 0.457, 0.356, 0.062, 0.058, bulge=0.004, ym=-0.01, bev=0.28),
        R(0.222, 0.442, 0.356, 0.055, 0.051, bulge=0.002, ym=-0.012, bev=0.3),
        R(0.229, 0.413, 0.35, 0.044, 0.046, bev=0.3),
        R(0.241, 0.41, 0.348, 0.043, 0.045, bev=0.3),
        R(0.251, 0.406, 0.351, 0.038, 0.039, bev=0.34),
        R(0.256, 0.401, 0.358, 0.031, 0.03, bev=0.38),
    ]
    M.add(Tube('head', head, cap0=('dome', 0.006), cap1=('dome', 0.002), dens=1.6))
    M.add(Tube('nose', [R(0.247, 0.415, 0.389, 0.0175, 0.0195, bev=0.4), R(0.259, 0.413, 0.391, 0.0165, 0.0185, bev=0.42),
                        R(0.2618, 0.4115, 0.3925, 0.0145, 0.0163, bev=0.45)], cap1='flat', dens=1.6))
    M.add(Tube('jaw', [R(0.19, 0.368, 0.344, 0.034, 0.032), R(0.222, 0.362, 0.343, 0.032, 0.029), R(0.243, 0.36, 0.344, 0.027, 0.024), R(0.254, 0.361, 0.348, 0.021, 0.018)],
               cap0='flat', cap1=('dome', 0.003), dens=1.6))
    # big, dark, wide-set eyes, a little prominent: plates set in the front plane of the skull at its corners (build())
    eyes = dict(x=0.0282, y=0.4345, z=0.224, axis=(0.25, 0.5, 1.0), w=0.0092, h=0.0088, shape='round', tilt=0.0)
    # bat ears: large and erect, wide at the base and round at the tip, set on the corners of the skull and flaring
    # out, the openings forward
    up = (0.42, 0, 1)
    ear = [ring((0.053, 0.452, 0.172), ear_sec(0.03, 0.0055, 0.0095, cup=0.5), up=up),
           ring((0.058, 0.466, 0.171), ear_sec(0.034, 0.0055, 0.0085, cup=0.6), up=up),
           ring((0.064, 0.485, 0.17), ear_sec(0.033, 0.005, 0.007, cup=0.62), up=up),
           ring((0.07, 0.502, 0.169), ear_sec(0.029, 0.0045, 0.006, cup=0.6), up=up),
           ring((0.075, 0.515, 0.168), ear_sec(0.023, 0.0037, 0.005, cup=0.52), up=up),
           ring((0.079, 0.525, 0.167), ear_sec(0.015, 0.0026, 0.0036, cup=0.38), up=up),
           ring((0.081, 0.53, 0.167), ear_sec(0.006, 0.0013, 0.0019), up=up)]
    e = M.add(Tube('ear_l', ear, ref=up, cap1=('dome', 0.002), dens=1.4)); M.add(mirror(e, 'ear_r', 'ear_r'))
    # forelegs: straight, sturdy and thick, set wide under the chest: the shoulder mass, the point of the shoulder, a
    # heavy upper arm tapering to the elbow, a thick forearm, wrist and pastern, a round compact foot
    fore = [L((0.044, 0.35, 0.1), 0.013, 0.03, 0.03, bev=0.5), L((0.051, 0.312, 0.108), 0.023, 0.038, 0.036, bulge=0.003, bev=0.5),
            L((0.058, 0.27, 0.112), 0.028, 0.04, 0.036, bulge=0.004), L((0.062, 0.222, 0.096), 0.028, 0.034, 0.036, bulge=0.003),
            L((0.063, 0.178, 0.078), 0.026, 0.027, 0.034), L((0.062, 0.135, 0.08), 0.025, 0.026, 0.024),
            L((0.06, 0.09, 0.085), 0.0235, 0.0235, 0.0215), L((0.059, 0.052, 0.09), 0.0222, 0.022, 0.0198), L((0.059, 0.03, 0.094), 0.0226, 0.0218, 0.019)]
    f = M.add(Tube('fore_l', fore, ref=(0, 0, 1), cap0=('dome', 0.004)))
    fp = M.add(Tube('fore_l.paw', [R(0.075, 0.032, 0.0, 0.021, 0.022), R(0.089, 0.036, 0.0, 0.0245, 0.0255, bevB=0.15), R(0.107, 0.03, 0.0, 0.0255, 0.0265, bevB=0.15),
                                   R(0.122, 0.019, 0.0, 0.021, 0.023, bevB=0.15)], part='fore_l', cap0='flat', cap1=('dome', 0.006, (0, -0.004, 0))))
    for r in fp.rings: r.c[0] = 0.059
    M.add(mirror(f, 'fore_r', 'fore_r')); M.add(mirror(fp, 'fore_r.paw', 'fore_r'))
    # hind legs: heavy haunches blending off the croup, muscular thighs, well-bent stifles, a thick gaskin, short hocks
    hind = [L((0.036, 0.345, -0.14), 0.016, 0.04, 0.044, bev=0.5), L((0.048, 0.305, -0.136), 0.026, 0.05, 0.054, bulge=0.005, bev=0.48),
            L((0.056, 0.255, -0.12), 0.03, 0.05, 0.05, bulge=0.006), L((0.06, 0.212, -0.1), 0.028, 0.04, 0.042, bulge=0.004),
            L((0.062, 0.175, -0.088), 0.026, 0.025, 0.035), L((0.062, 0.135, -0.115), 0.024, 0.02, 0.032),
            L((0.059, 0.097, -0.143), 0.0205, 0.017, 0.024), L((0.057, 0.07, -0.162), 0.019, 0.016, 0.021),
            L((0.057, 0.045, -0.152), 0.019, 0.017, 0.0172), L((0.057, 0.026, -0.144), 0.0198, 0.0172, 0.017)]
    h = M.add(Tube('hind_l', hind, ref=(0, 0, 1), cap0=('dome', 0.004)))
    hp = M.add(Tube('hind_l.paw', [R(-0.157, 0.031, 0.0, 0.019, 0.02), R(-0.146, 0.034, 0.0, 0.0228, 0.0238, bevB=0.15), R(-0.128, 0.028, 0.0, 0.0238, 0.0248, bevB=0.15),
                                   R(-0.114, 0.018, 0.0, 0.0195, 0.0215, bevB=0.15)], part='hind_l', cap0='flat', cap1=('dome', 0.006, (0, -0.004, 0))))
    for r in hp.rings: r.c[0] = 0.057
    M.add(mirror(h, 'hind_r', 'hind_r')); M.add(mirror(hp, 'hind_r.paw', 'hind_r'))
    # the screw tail: a short, thick stub, set low, kinked down and to one side
    tq = lambda c, w: ring(c, bsec(w, w, w * 0.9, w * 0.9, bev=0.4))
    tail = [tq((0, 0.327, -0.174), 0.0125), tq((0.003, 0.321, -0.187), 0.0118), tq((0.008, 0.311, -0.194), 0.0102), tq((0.007, 0.301, -0.196), 0.0082),
            tq((0.002, 0.295, -0.192), 0.0055)]
    M.add(Tube('tail', tail, ref=(1, 0, 0), cap1=('dome', 0.003)))
    scale_head(M, eyes, IGGY_HEAD)       # the big head
    return M, eyes


# the heads are authored at 1/k and scaled up round the head joint (the rig's joints stay where they are); the painters
# place the head's markings in the authored (unscaled) frame
POCHI_HEAD = (1.08, np.array([0, 0.445, 0.235]))
IGGY_HEAD = (1.1, np.array([0, 0.4, 0.15]))
HEAD_PARTS = ('head', 'nose', 'jaw', 'ear_l', 'ear_r')


def scale_head(M, eyes, kc):
    k, c0 = kc
    for t in M.tubes:
        if t.part in HEAD_PARTS and t.mirror_of is None:
            for r in t.rings:
                r.c = c0 + (r.c - c0) * k
                r.loop = [(px * k, py * k) for px, py in r.loop]
            for cap in ('cap0', 'cap1'):
                cp = getattr(t, cap)
                if isinstance(cp, tuple) and cp[0] == 'dome': setattr(t, cap, ('dome', cp[1] * k) + tuple(cp[2:]))
    e3 = c0 + (np.array([eyes['x'], eyes['y'], eyes['z']]) - c0) * k
    eyes.update(x=e3[0], y=e3[1], z=e3[2], w=eyes['w'] * k, h=eyes['h'] * k)


def unscaled(P, part, kc):
    k, c0 = kc
    return np.where(np.isin(part, HEAD_PARTS)[..., None], c0 + (P - c0) / k, P)


# ------------------------------------------------------------------ painting
def flowsign(name):
    # fur runs: down the body toward the tail (the body tube runs tail -> head), back over the head, down the legs,
    # out along the ears and tail
    return -1 if name in ('body', 'head', 'jaw', 'nose') else 1


def base_tone(T, G, S, k_ao=1.6, fur=1.0, sx=2.6, sy=9.0):
    tone = form(T) * 0.9 - k_ao * ao(T, S) - ground(T, 0.09, 0.9) - under(T, 0.6)
    return tone + relief(T, sx, sy, 1.15 * fur, low=0.7 * fur)


# the coats of the Shiba-family dogs: base and back (the darker saddle) ramps, the cream underside
COAT = {
    'pochi': dict(base='#b8652e', back='#8e4b25', cream='#e6d3b4', brow=True),
    'kuro': dict(base='#2a2321', back='#141010', cream='#e4d4b8', tan='#a2643a', brow='soft', browc='#b48a5e', dark=0.42, light=1.9),
    'goma': dict(base='#bc7e46', back='#2a1f1a', cream='#eadabe', brow='soft', browc='#d8b48a', sesame=True),
    'shiro': dict(base='#e8e0d0', back='#d8c8aa', cream='#efe9de', brow=False, dark=0.5, light=1.12, saddle=0.3),
    'chibi': dict(base='#8e5e36', back='#5e3e24', cream='#dcc8a6', brow=False, bib=True),
    'ghost': dict(base='#ebe5da', back='#dcd3c4', cream='#f1ece3', brow=False, dark=0.5, light=1.1, saddle=0.2,
                  ear='#86817a', sock='#a8a399'),
}


def paint_pochi(G, E, kind='pochi'):
    C = COAT[kind]
    T = fields(G)
    H, W = T['H'], T['W']
    out = np.zeros((H, W, 3), np.float32)
    names = [t.name for t in G['tubes']]
    flows = np.array([flowsign(n.split('.')[0]) for n in names])
    S = spheres_of(G['tubes'])
    P, N, ok = T['P'], T['N'], T['ok']
    part = np.array(G['parts'])[T['part']]
    P = unscaled(P, part, POCHI_HEAD)
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    ax = np.abs(x)
    tube = np.array(names)[T['tube']]
    jg = jag(T, 70, 3, 0.012)
    RED = ramp(C['base'], n=10, dark=C.get('dark', 0.3), light=C.get('light', 1.32))
    BACK = ramp(C['back'], n=10, dark=C.get('dark', 0.3), light=C.get('light', 1.25))
    CREAM = ramp(C['cream'], n=9, dark=0.42, light=1.12, cool=(0.9, 0.95, 1.06), warm=(1.03, 1.0, 0.94))
    tone = base_tone(T, G, S, sx=2.8, sy=10.0)
    # urajiro (the cream underside): belly, chest and throat, inner legs and their backs, cheeks and muzzle, under the tail
    body = part == 'body'
    uf = np.abs(T['uf'])
    cream = body & (uf > 0.62 + jg * 6 - np.clip((z - 0.05) * 1.8, 0, 0.32))
    cream |= body & (z > 0.15) & (uf > 0.42 + jg * 5)
    leg = np.isin(part, ['fore_l', 'fore_r', 'hind_l', 'hind_r'])
    inner = T['lx'] < -0.008 + jg * 0.4
    back_of = T['ly'] < -0.006 + jg * 0.4
    fl = np.char.startswith(part.astype(str), 'fore')
    cream |= leg & inner & (y < 0.3)
    cream |= leg & fl & back_of & (y < 0.14)
    cream |= leg & (y < 0.062 + jg * 1.5)                       # light feet
    cream |= leg & ~fl & back_of & (y < 0.12) & (y > 0.05)
    head = part == 'head'
    # the head: cream cheeks below the eye line behind the muzzle, the muzzle's sides and chin, the eyebrow spots
    cheek = head & (y < 0.459 + jg * 1.2 - np.clip(0.262 - z, 0, 1) * 0.9) & (z > 0.222)
    cheek &= ~((ax < 0.014) & (y > 0.44) & (z > 0.284))           # the bridge of the nose stays red
    if C.get('bib'):
        # the mutt: no urajiro mask on the face, just a paler muzzle and chin, and a cream bib down the chest
        cheek &= (z > 0.282 + jg * 1.5)
        cream &= ~(body & (z < 0.0) & (uf < 0.8))
    cream |= cheek | (part == 'jaw')
    cream |= head & (N[..., 1] < -0.4)
    tl = part == 'tail'
    curlc = np.array([0.012, 0.425, -0.18])
    tocurl = ((curlc - P) * N).sum(-1)
    cream |= tl & (tocurl > 0.003)
    ears = np.isin(part, ['ear_l', 'ear_r'])
    inner_ear = ears & (T['ly'] > -0.0005) & (np.abs(T['lx']) < 0.0145 - (y - 0.486) * 0.28)
    # the coat: red with darker, longer-tipped hair along the back and the top of the tail ("sashige"), cream below
    dk = np.clip(1 - uf / 0.42 + jg * 8, 0, 1) * body + tl * ~cream * 0.8 + head * np.clip((y - 0.47) / 0.03, 0, 1) * (z < 0.28)
    if C.get('sesame'):
        # the sesame's crown: thickest along the top of the skull, thinning down the sides, a widow's peak running down
        # between the eyes toward the stop
        dk = np.where(head, np.clip((y - 0.474 + jg * 1.5) / 0.034, 0, 1) * np.clip((0.29 - z) / 0.02, 0, 1)
                      + np.clip(1 - ax / 0.011, 0, 1) * np.clip((y - 0.462) / 0.02, 0, 1) * np.clip((0.31 - z) / 0.03, 0, 1) * 0.7, dk)
    dk = dk * C.get('saddle', 1.0)
    red = ok & ~cream & ~(part == 'nose')
    if 'tan' in C:
        # black and tan: the black coat gives way to tan (rust) in a band round the cream, on the cheeks, the fronts of
        # the lower legs and under the tail; the black saddle itself is cool and glossy
        TAN = ramp(C['tan'], n=9, dark=0.34, light=1.3)
        cream2 = body & (uf > 0.5 + jg * 7 - np.clip((z - 0.05) * 1.8, 0, 0.32))
        cream2 |= body & (z > 0.15) & (uf > 0.3 + jg * 5)
        cream2 |= head & (y < 0.467 + jg * 1.4 - np.clip(0.262 - z, 0, 1) * 0.9) & (z > 0.214) & ~((ax < 0.012) & (y > 0.445) & (z > 0.29))
        cream2 |= leg & (y < 0.2 + jg * 2) & ~(back_of & ~fl)
        cream2 |= tl & (tocurl > -0.004)
        tan = red & cream2
        red &= ~tan
        put(out, red, RED, tone * 0.7 - dk * 0.4, 0.4)
        put(out, tan, TAN, tone * 0.8, 0.5)
    elif C.get('sesame'):
        # sesame: black-tipped hairs over the red, sparse on the flanks, thick along the spine, the top of the head
        # (a widow's peak between the ears) and the top of the tail
        # (directional strokes of black-tipped hair along the fur, no dots: sparse thin strokes on the flanks, closer and
        # a texel wider toward the spine, the crown and the tail; each a dark tip fading back into the red at its root)
        put(out, red, RED, tone - dk * 0.45 - np.clip(dk - 0.6, 0, 1) * 0.8, 0.56)
        hd = np.where(head, 0.7, 1.0)
        thin = strokes(T, np.clip(dk * 0.5 * hd - leg * 0.25, 0, 0.55), L=(6, 12), seed=13)
        wide = strokes(T, np.clip((dk - 0.5) * 0.8 * hd, 0, 0.4), L=(7, 14), seed=17, w=2)
        st = np.maximum(thin, wide)
        root = red & (st > 0) & (st <= 0.4)
        tips = red & (st > 0.4)
        put(out, root, RED, tone - dk * 0.45 - 1.6, 0.56)
        put(out, tips, BACK, tone * 0.7 + 1.0 - st * 2.0, 0.42)
    else:
        put(out, red, RED, tone - dk * 1.1, 0.56)
        # the black-tipped guard hairs along the back and the top of the tail: the darker locks go a step darker still
        tips = red & (dk > 0.35) & (relief(T, 2.8, 10.0, 1.0, seed=9, low=0) < -0.9)
        put(out, tips, BACK, tone - dk * 1.2 - 0.6, 0.5)
    put(out, ok & cream, CREAM, tone * 0.75 + 0.35, 0.56)
    if 'sock' in C:
        # the ghost dog: grey socks, grey drop ears
        SOCK = ramp(C['sock'], n=9, dark=0.4, light=1.2)
        sock = ok & leg & (y < 0.105 + jg * 1.5)
        put(out, sock, SOCK, tone * 0.8, 0.55)
        EAR = ramp(C['ear'], n=9, dark=0.36, light=1.3)
        put(out, ok & ears, EAR, tone * 0.85 - 0.6 * (T['ly'] < 0) + strands(T, flow=1, L=(3, 6), p_dark=0.3, p_light=0.25) * 0.6, 0.55)
        inner_ear &= False
    # inner ear: cream fur fanning up out of a darker hollow
    IE = ramp_hex(['#5a3a2a', '#7a5238', '#a07a58', '#c8ab88', '#dccab0'])
    if C.get('dark', 0.3) >= 0.5: IE = ramp_hex(['#8a6c62', '#a8887c', '#c6a89a', '#dcc6b8', '#ece0d4'])     # white dogs: pink-cream
    k = np.clip(np.round(2.2 + (np.abs(T['lx']) - 0.004) * 160 + strands(T, flow=1, L=(3, 5), p_dark=0.3, p_light=0.3) * 1.2), 0, 4).astype(int)
    out[inner_ear] = IE[k[inner_ear]]
    # the nose: one clean black block, each facet one tone by its slope (lit top, darker sides), two nostrils on its front
    NOSE = ramp_hex(['#0c0a0a', '#161212', '#221c1b', '#2f2726', '#3d3332'])
    nose = ok & (part == 'nose')
    nt = np.clip(np.round(1.6 + N[..., 1] * 1.6 + N[..., 2] * 0.5), 0, 4).astype(int)
    out[nose] = NOSE[nt[nose]]
    nostrils(out, nose & (N[..., 2] > 0.85), P, 0.0052, 0.4408, 0.0027, 0.0015, NOSE[0], tilt=-0.45)
    # the mouth: one dark line along the lower edge of the muzzle (the inside of the mouth only shows when it opens)
    lip = head & (np.abs(y - 0.4185 - np.clip(0.3 - z, 0, 1) * 0.06) < 0.0011) & (z > 0.288) & (N[..., 1] < 0.3) & (N[..., 1] > -0.5)
    out[lip] = hx('#241a18')
    jaw = part == 'jaw'
    inm = jaw & (N[..., 1] > 0.5) & (ax < 0.013 - (z - 0.26) * 0.1) & (z < 0.322)
    out[inm] = hx('#7a3438')
    out[inm & (ax < 0.006) & (z < 0.33)] = hx('#c8686c')
    roof = head & (N[..., 1] < -0.7) & (z > 0.285) & (z < 0.322) & (ax < 0.016 - (z - 0.285) * 0.2)     # (hidden by the jaw when shut)
    out[roof] = hx('#6a2c30')
    # the eyebrow marks
    if C['brow'] == 'soft':
        # small tan-cream spots just above and inside the eyes, brushed: a lighter core, a stepped rim broken along the fur
        d = np.hypot((ax - 0.0195) / 1.25, y - 0.4805) / 0.0031 - strands(T, flow=-1, L=(2, 4), p_dark=0.35, p_light=0.35, seed=21) * 0.22
        brow = head & (d < 1.0) & (z > 0.262) & (N[..., 2] > 0.2)
        BROW = ramp(C['browc'], n=7, dark=0.55, light=1.12)
        put(out, brow, BROW, tone * 0.5 + (0.75 - d) * 3.2, 0.42)
    else:
        brow = head & (np.hypot((ax - 0.022) / 1.4, y - 0.4815) < 0.0042) & (z > 0.262) & (N[..., 2] > 0.2)
        if C['brow']: out[brow] = CREAM[6]
    # eyes: a detailed dark-brown almond eye on each plate (lined up with its facet), the black eye-rim, lid crease and
    # lower lid round it on the head
    paint_eye(out, T, tube, E, EYES['kishu' if kind == 'shiro' else ('mutt' if kind in ('chibi', 'ghost') else 'shiba')], skin=part == 'head')
    # pads
    pads = ok & leg & (N[..., 1] < -0.6) & (y < 0.004)
    out[pads] = hx('#2a2220')
    toes = ok & leg & (y < 0.03) & (N[..., 2] * np.sign(np.where(fl, 1, -1)) > 0.3) & (np.abs((ax - np.where(fl, 0.052, 0.054)) % 0.011 - 0.0055) < 0.0008)
    out[toes] = out[toes] * 0.72
    return to_u8(out)


def paint_iggy(G, E):
    T = fields(G)
    H, W = T['H'], T['W']
    out = np.zeros((H, W, 3), np.float32)
    names = [t.name for t in G['tubes']]
    S = spheres_of(G['tubes'])
    P, N, ok = T['P'], T['N'], T['ok']
    part = np.array(G['parts'])[T['part']]
    tube = np.array(names)[T['tube']]
    # the head was authored at 1/1.1 and scaled up round the head joint (iggy()): its markings are placed unscaled
    Pu = unscaled(P, part, IGGY_HEAD)
    x, y, z = Pu[..., 0], Pu[..., 1], Pu[..., 2]
    ax = np.abs(x)
    jg = jag(T, 80, 5, 0.01)
    # the black brindle: near-black with a cool sheen on top, warm brindle streaks in the flanks (the photo-bash's
    # mottling band, art/lowpix/animals/photos: real Boston terrier photos, credited), white tuxedo markings
    BLK = ramp_hex(['#0d0b0c', '#141112', '#1b1718', '#231e1f', '#2c2627', '#373031', '#453c3c', '#564b4a', '#6a5e5c', '#80736f'])
    BRN = ramp_hex(['#150e0c', '#1e1410', '#2a1b14', '#382419', '#47301f', '#573c27', '#694a32'])
    WHT = ramp_hex(['#6e6862', '#8a837b', '#a39b92', '#bab3a9', '#cdc6bc', '#dbd5cb', '#e6e1d8', '#efebe4', '#f6f3ee'])
    mot = np.load(os.path.join(HERE, 'photos', 'boston_brindle.npz'))['mot'].astype(np.float32)
    det = np.load(os.path.join(HERE, 'photos', 'boston_black.npz'))['det'].astype(np.float32)
    mo = (mot[(T['X'] * 2) % 256, (T['Y'] * 1) % 256] - 128) / 64      # (transposed: the streaks run round the body)
    de = (det[T['Y'] % 256, T['X'] % 256] - 128) / 64
    tone = form(T) * 1.0 - 1.5 * ao(T, S) - ground(T, 0.08, 0.9) - under(T, 0.7)
    tone += relief(T, 2.0, 6.0, 0.8, seed=8, low=0.5) + np.clip(de, -1.5, 1.5) * 0.2
    body = part == 'body'
    eye = np.isin(tube, ['eye_l', 'eye_r'])
    head = (part == 'head') & ~eye
    leg = np.isin(part, ['fore_l', 'fore_r', 'hind_l', 'hind_r'])
    fl_ = np.char.startswith(part.astype(str), 'fore')
    uf = np.abs(T['uf'])
    # white, a tuxedo: the muzzle all round, wrapping the jaw and the underside of the head, down the throat and the
    # front of the neck, the forechest and the chest between the forelegs; a narrow blaze up between the eyes; the feet
    white = body & (z > 0.07 + jg * 3) & (uf > 0.55 + jg * 6 - np.clip((z - 0.11) * 4, 0, 0.4))
    white |= body & (z > 0.13) & (y < 0.36 + jg * 2) & (N[..., 2] > -0.2) & (uf > 0.32 + jg * 5)
    white |= body & (y > 0.33) & (z > 0.13) & (uf > 0.6 + jg * 4)                      # the throat, up under the jaw
    white |= leg & fl_ & ((y < 0.085 + jg * 3) | ((T['lx'] < -0.008 + jg) & (y < 0.15 + jg * 2)))
    white |= leg & ~fl_ & (y < 0.048 + jg * 2)
    white |= part == 'jaw'
    muzzle = head & (z > 0.2275 + jg * 0.4) & (y < 0.4145 + jg * 0.5)
    blaze = head & (ax < 0.0042 + np.clip(y - 0.44, 0, 0.03) * 0.22 + jg * 0.25) & (N[..., 1] > -0.3) & (z > 0.16) & (y > 0.4)
    under_head = head & (((N[..., 1] < -0.45) & (z > 0.165)) | ((y < 0.368 + jg) & (z > 0.205)))
    white |= muzzle | blaze | under_head
    nose = part == 'nose'
    blk = ok & ~white & ~nose
    put(out, blk, BLK, tone + np.clip(mo, -1.2, 1.2) * 0.25, 0.3)
    brindle = blk & (mo > 0.45 + jg * 25) & (N[..., 1] < 0.75) & (body | leg)
    put(out, brindle, BRN, tone * 0.7 + (mo - 0.45) * 1.2, 0.35)
    put(out, ok & white, WHT, tone * 0.85 + 0.2, 0.62)
    # the mouth: one dark line along the flews' lower edge (the inside of the mouth only shows when it opens)
    flew = head & (np.abs(y - 0.3525 - np.clip(0.236 - z, 0, 1) * 0.12) < 0.0012) & (z > 0.231) & (N[..., 1] < 0.3) & (N[..., 1] > -0.5)
    out[flew] = hx('#2a2020')
    jaw = part == 'jaw'
    inm = jaw & (N[..., 1] > 0.5) & (ax < 0.021 - (z - 0.19) * 0.1) & (z < 0.25)
    out[inm] = hx('#7a3438')
    out[inm & (ax < 0.009) & (z < 0.252)] = hx('#c8686c')
    roof = head & (N[..., 1] < -0.7) & (z > 0.229) & (z < 0.25) & (ax < 0.019 - (z - 0.229) * 0.3)     # (hidden by the jaw when shut)
    out[roof] = hx('#6a2c30')
    # the nose: one wide, clean black block, each facet one tone by its slope, two big nostrils on its front
    NOSE = ramp_hex(['#0b0909', '#151111', '#201a1a', '#2c2424', '#3a3030'])
    nm = ok & nose
    nt = np.clip(np.round(1.5 + N[..., 1] * 1.6 + N[..., 2] * 0.5), 0, 4).astype(int)
    out[nm] = NOSE[nt[nm]]
    nostrils(out, nm & (N[..., 2] > 0.85), Pu, 0.0074, 0.4013, 0.0038, 0.002, NOSE[0], tilt=-0.4)
    # ears: black outside, the inside pinkish-grey skin with sparse hair, a dark rim
    ears = np.isin(part, ['ear_l', 'ear_r'])
    inner_ear = ears & (T['ly'] > -0.0008) & (np.abs(T['lx']) < 0.022 - (y - 0.452) * 0.2)
    IE = ramp_hex(['#3a2a2a', '#5a3e3c', '#7a5652', '#946a64', '#a87c74', '#b88c82'])
    k = np.clip(np.round(2.6 + (np.abs(T['lx']) - 0.007) * 110 - (y - 0.47) * 36 + strands(T, flow=1, L=(3, 5), p_dark=0.25, p_light=0.2) * 1.2), 0, 5).astype(int)
    out[inner_ear] = IE[k[inner_ear]]
    # eyes: big, round and dark, set wide in the corners of the skull, on slightly proud plates: a detailed dark-brown
    # eye with the eye-rim and lids round it
    paint_eye(out, T, tube, E, EYES['boston'], skin=part == 'head')
    pads = ok & leg & (N[..., 1] < -0.6) & (y < 0.004)
    out[pads] = hx('#3a2e2c')
    toes = ok & leg & (y < 0.026) & (N[..., 2] * np.where(fl_, 1, -1) > 0.3) & (np.abs((ax - np.where(fl_, 0.059, 0.057)) % 0.0118 - 0.0059) < 0.0008)
    out[toes] = out[toes] * 0.75
    return to_u8(out)


# ------------------------------------------------------------------ build
def build(kind, view=False):
    M, E = iggy() if kind == 'iggy' else shiba(kind)
    E = place_eyes(M, E, rise=0.0012, depth=0.003)
    parts = ['body', 'head', 'nose', 'jaw', 'ear_l', 'ear_r', 'fore_l', 'fore_r', 'hind_l', 'hind_r', 'tail']
    G = M.build(atlas=(1024, 1024), dens=900, parts=parts)
    tex = paint_iggy(G, E) if kind == 'iggy' else paint_pochi(G, E, kind)
    png = io.BytesIO(); Image.fromarray(tex).save(png, 'PNG', optimize=True)
    os.makedirs(OUT, exist_ok=True)
    write_glb(os.path.join(OUT, f'dog_{kind}.glb'), G['P'], G['N'], G['UV'], G['F'], png.getvalue(), name='dog_' + kind, rough=0.88,
              extra={'_PART': (G['part'][:, None].astype(np.float32), 'SCALAR')},
              extras={'parts': G['parts'], 'source': 'blocky low-poly build (art/lowpix/animals/blocky_dog.py)', 'tris': int(len(G['F']))})
    print(kind, 'tris', len(G['F']), 'png', png.tell())
    if view:
        review(kind, G, tex)
    return G, tex


def review(kind, G, tex):
    from view3 import render, sheet
    os.makedirs(ART, exist_ok=True)
    P, F, UV = G['P'], G['F'], G['UV']
    t = tex.astype(np.float32)
    head = P[G['part'] == G['parts'].index('head')]
    fr = (head.min(0) - 0.01, head.max(0) + 0.01)
    tiles = [(render(P, F, UV, t, yaw=0.0, pitch=0.12), 'front'), (render(P, F, UV, t, yaw=np.pi / 2, pitch=0.08), 'side'),
             (render(P, F, UV, t, yaw=0.8, pitch=0.3), '3/4'), (render(P, F, UV, t, yaw=-2.4, pitch=0.35), 'back 3/4'),
             (render(P, F, UV, t, yaw=0.35, pitch=0.1, frame=fr, size=(480, 400)), 'face'), (Image.fromarray(tex).resize((400, 400), Image.NEAREST), 'atlas')]
    sheet(tiles, 3).save(os.path.join(ART, f'dog_{kind}.png'))


if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if not x.startswith('--')] or ['pochi', 'iggy']
    for k in a: build(k, view='--view' in sys.argv)
