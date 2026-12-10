"""Fish as blocky low-poly animals (the owner's rule: world animals are blocky low poly like the people; no voxel
assets): the body a chamfered box tube lofted from the tail stalk to the snout (the back arched, the belly full, the
head tapering to the mouth), every fin a thin plate (the dorsal and anal fins lofted along the body, the paired fins
along their length, the tail lofted top to bottom so its trailing edge can fork), small barbels, the eyes as plates
set into the facet they sit on. One hand-painted pixel-art atlas per set: rows of scales with their free edges toward
the tail, each colour patch following the scale rows (the "kiwa" of a koi's pattern), fin rays, the gill cover, a calm
round eye with its ring and a small mouth.
Three sets, each one glb with every species in it (one material, one draw call per species: src/animals/fish.js):
  koi   the museum's koi pond: kohaku (white with red), showa (black with red and white), ogon (metallic gold); 28 cm
  tank  the museum's aquarium: a ryukin goldfish (7 cm, the double tail), medaka (3 cm, himedaka orange), a small
        bronze corydoras catfish (5 cm, armour plates and barbels)
  river what you catch at the river by the shrine (src/fishing/): funa, magoi, ugui, oikawa, namazu, dojo, wild
        kuromedaka, and a red swamp crayfish (zarigani, its own parts: carapace, tail segments, claws, legs)
Each species is authored in its own frame (head toward +z, centred on the body); the glb carries _SWIM (0 at the
snout .. 1 at the tail tip: how far the swimming wave bends it) and each species' index range in its extras.
    python3 art/lowpix/animals/blocky_fish.py [koi] [tank] [river] [--view]
Writes public/models/lowpix/animals/fish_<set>.glb and a review sheet art/lowpix/animals/out/fish_<set>.png.
"""
import io, os, sys
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from blocky import Model, Tube, ring, bsec, mirror, fields, nrm
from blockypaint import ramp, ramp_hex, put, form, spheres_of, ao, under, scales, jag, hx, to_u8, relief, strands
from blockyface import place_eyes, paint_eye, EYES
from coat import vnoise3, hash2
from glbio import write_glb

ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(ROOT, 'public', 'models', 'lowpix', 'animals')
ART = os.path.join(HERE, 'out')
GAP = 0.5            # the species are built side by side up the y axis (so their eyes can be placed and mirrored on x = 0)


# ------------------------------------------------------------------ species (metres; head toward +z)
# stations: (z, centre y, half-width top, half-width bottom, up, down), tail stalk -> snout
KOI_BODY = [(-0.097, 0.000, 0.0052, 0.0052, 0.0092, 0.0084), (-0.08, 0.0, 0.0088, 0.009, 0.0135, 0.0118),
            (-0.055, 0.001, 0.0158, 0.0168, 0.0212, 0.0182), (-0.025, 0.002, 0.0236, 0.0256, 0.0292, 0.0248),
            (0.01, 0.003, 0.0285, 0.0305, 0.0332, 0.0288), (0.04, 0.003, 0.0285, 0.0298, 0.0312, 0.0278),
            (0.067, 0.002, 0.0248, 0.0258, 0.0262, 0.0242), (0.089, 0.0, 0.0192, 0.0192, 0.0196, 0.0192),
            (0.105, -0.002, 0.0125, 0.0122, 0.0128, 0.0122), (0.1155, -0.0035, 0.0062, 0.0064, 0.0066, 0.0064)]
KOI = dict(
    body=KOI_BODY, head=0.0035, dens=1.0,
    tail=dict(kind='fork', ys=[-0.041, -0.032, -0.021, -0.01, 0.0, 0.01, 0.021, 0.032, 0.042],
              zr=[-0.151, -0.121, -0.104, -0.095, -0.093, -0.095, -0.104, -0.121, -0.152],
              zt=[-0.163, -0.162, -0.153, -0.143, -0.136, -0.143, -0.153, -0.162, -0.164], th=0.0013),
    dorsal=[(0.037, 0.003), (0.031, 0.021), (0.016, 0.019), (-0.004, 0.0165), (-0.024, 0.0132), (-0.043, 0.0098), (-0.054, 0.004)], fth=0.0011,
    anal=[(-0.052, 0.003), (-0.058, 0.0115), (-0.07, 0.0085), (-0.077, 0.003)],
    pect=dict(pts=[(0.0215, -0.0175, 0.061), (0.034, -0.025, 0.05), (0.046, -0.031, 0.036), (0.052, -0.034, 0.024), (0.0545, -0.035, 0.017)],
              w=[0.0045, 0.0105, 0.0125, 0.0095, 0.004], up=(0.25, 1, 0.15)),
    pelv=dict(pts=[(0.0135, -0.0245, -0.002), (0.021, -0.031, -0.015), (0.0265, -0.035, -0.027), (0.0285, -0.036, -0.032)],
              w=[0.003, 0.0068, 0.005, 0.002], up=(0.3, 1, 0.1)),
    barbels=[((0.0052, -0.0075, 0.112), (0.0105, -0.0125, 0.1175), 0.0011), ((0.0068, -0.0052, 0.106), (0.0155, -0.0105, 0.1075), 0.0012)],
    eye=dict(x=0.0172, y=0.0045, z=0.0915, axis=(1, 0.2, 0.32), w=0.0049, h=0.0049, shape='round', tilt=0.0),
    iris=0.0064, gill=0.074, mouth=(0.1165, -0.007),
)

GOLD_BODY = [(-0.0215, 0.0012, 0.0032, 0.0032, 0.0046, 0.0042), (-0.0165, 0.0012, 0.0052, 0.0054, 0.0078, 0.0068),
             (-0.0095, 0.002, 0.0094, 0.0098, 0.0148, 0.0128), (-0.001, 0.003, 0.0118, 0.0124, 0.0188, 0.0162),
             (0.008, 0.0035, 0.0122, 0.0126, 0.019, 0.0165), (0.0158, 0.0025, 0.0108, 0.011, 0.0152, 0.0142),
             (0.0215, 0.001, 0.0086, 0.0086, 0.0104, 0.0106), (0.0255, 0.0, 0.0058, 0.0058, 0.0064, 0.0068),
             (0.0278, -0.0006, 0.0032, 0.0032, 0.0034, 0.0036)]
GOLD = dict(
    body=GOLD_BODY, head=0.0016, dens=1.0,
    tail=dict(kind='double', splay=0.42, ys=[-0.019, -0.013, -0.0065, 0.0, 0.0065, 0.013, 0.02],
              zr=[-0.036, -0.029, -0.0225, -0.0205, -0.0225, -0.029, -0.0365],
              zt=[-0.052, -0.054, -0.05, -0.042, -0.05, -0.054, -0.053], th=0.0007, x0=0.0016),
    dorsal=[(0.0095, 0.002), (0.0075, 0.0118), (0.0, 0.0112), (-0.008, 0.0088), (-0.0135, 0.0058), (-0.0165, 0.002)], fth=0.0006,
    anal=[(-0.009, 0.002), (-0.012, 0.0085), (-0.0165, 0.007), (-0.019, 0.002)], anal2=0.0016,
    pect=dict(pts=[(0.0088, -0.0105, 0.0155), (0.0135, -0.0145, 0.0115), (0.0172, -0.018, 0.0065), (0.0182, -0.019, 0.004)],
              w=[0.002, 0.0042, 0.0034, 0.0014], up=(0.3, 1, 0.1)),
    pelv=dict(pts=[(0.0055, -0.0148, 0.0015), (0.0085, -0.0192, -0.0045), (0.0105, -0.0222, -0.0095), (0.011, -0.0228, -0.0115)],
              w=[0.0016, 0.0034, 0.0026, 0.001], up=(0.35, 1, 0.05)),
    barbels=[],
    eye=dict(x=0.0066, y=0.0026, z=0.0218, axis=(1, 0.18, 0.4), w=0.0024, h=0.0024, shape='round', tilt=0.0),
    iris=0.0037, gill=0.0168, mouth=(0.0281, -0.0012),
)

MEDAKA_BODY = [(-0.0102, 0.0003, 0.0011, 0.0011, 0.0021, 0.0019), (-0.0075, 0.0003, 0.0019, 0.0019, 0.0029, 0.0027),
               (-0.003, 0.0002, 0.0026, 0.0027, 0.0036, 0.0036), (0.002, 0.0, 0.003, 0.0031, 0.0038, 0.0039),
               (0.0068, -0.0002, 0.0032, 0.0032, 0.0036, 0.0036), (0.0104, -0.0001, 0.003, 0.0029, 0.0031, 0.003),
               (0.0128, 0.0001, 0.0024, 0.0022, 0.0023, 0.0021), (0.0145, 0.0004, 0.0014, 0.0013, 0.0012, 0.0012)]
MEDAKA = dict(
    body=MEDAKA_BODY, head=0.0009, dens=1.25,
    tail=dict(kind='round', ys=[-0.0042, -0.0028, -0.0014, 0.0, 0.0014, 0.0028, 0.0043],
              zr=[-0.0148, -0.0122, -0.0106, -0.0101, -0.0106, -0.0122, -0.0149],
              zt=[-0.0162, -0.0172, -0.0175, -0.0176, -0.0175, -0.0172, -0.0163], th=0.00035),
    dorsal=[(-0.0045, 0.0006), (-0.0052, 0.0028), (-0.0066, 0.0024), (-0.0074, 0.0006)], fth=0.0003,
    anal=[(0.0028, 0.0006), (0.0022, 0.0026), (-0.002, 0.0027), (-0.0058, 0.0022), (-0.0072, 0.0006)],
    pect=dict(pts=[(0.0027, 0.0006, 0.0088), (0.0042, 0.0003, 0.0068), (0.0052, 0.0001, 0.0052), (0.0055, 0.0, 0.0047)],
              w=[0.0007, 0.0014, 0.0011, 0.0004], up=(0.15, 0.4, 1)),
    pelv=None, barbels=[],
    eye=dict(x=0.0023, y=0.0011, z=0.0118, axis=(1, 0.45, 0.25), w=0.00145, h=0.00145, shape='round', tilt=0.0),
    iris=0.0023, gill=0.0094, mouth=(0.0149, 0.0008),
)

CORY_BODY = [(-0.0188, 0.0012, 0.0022, 0.0024, 0.0038, 0.0034), (-0.0145, 0.0012, 0.0042, 0.0046, 0.0062, 0.0052),
             (-0.0085, 0.0018, 0.0068, 0.0074, 0.0098, 0.0072), (-0.0015, 0.0024, 0.0082, 0.0092, 0.0126, 0.0082),
             (0.0055, 0.0022, 0.0084, 0.0094, 0.0128, 0.0084), (0.0118, 0.0012, 0.0074, 0.0084, 0.0102, 0.008),
             (0.0165, -0.0006, 0.0055, 0.0068, 0.0068, 0.0066), (0.0196, -0.0022, 0.0034, 0.0046, 0.0036, 0.0048),
             (0.0212, -0.0034, 0.0018, 0.0026, 0.0016, 0.0026)]
CORY = dict(
    body=CORY_BODY, head=0.0014, dens=1.0,
    tail=dict(kind='fork', ys=[-0.0098, -0.0072, -0.0046, -0.0022, 0.0006, 0.0034, 0.0062, 0.0088, 0.0112],
              zr=[-0.0262, -0.0228, -0.0205, -0.019, -0.0186, -0.019, -0.0205, -0.0228, -0.0264],
              zt=[-0.0298, -0.0306, -0.0294, -0.0272, -0.0258, -0.0272, -0.0294, -0.0306, -0.03], th=0.0005),
    dorsal=[(0.0072, 0.001), (0.0066, 0.0118), (0.0042, 0.0104), (0.0012, 0.0078), (-0.0008, 0.0046), (-0.0016, 0.001)], fth=0.0006,
    adipose=[(-0.0115, 0.0008), (-0.0128, 0.0026), (-0.0142, 0.0012)],
    anal=[(-0.0098, 0.001), (-0.0104, 0.0042), (-0.0122, 0.0036), (-0.013, 0.001)],
    pect=dict(pts=[(0.0068, -0.0062, 0.0122), (0.0108, -0.0076, 0.0085), (0.0138, -0.0086, 0.0048), (0.0148, -0.0089, 0.0032)],
              w=[0.0016, 0.0034, 0.003, 0.0012], up=(0.1, 1, 0.08)),
    pelv=dict(pts=[(0.0042, -0.0068, -0.0012), (0.0068, -0.0078, -0.0045), (0.0082, -0.0082, -0.0072), (0.0086, -0.0083, -0.0082)],
              w=[0.0012, 0.0024, 0.0019, 0.0008], up=(0.15, 1, 0.05)),
    barbels=[((0.0014, -0.0058, 0.0206), (0.0042, -0.0072, 0.0222), 0.00045), ((0.0022, -0.0056, 0.0196), (0.0058, -0.0068, 0.0204), 0.00045)],
    eye=dict(x=0.0052, y=0.0032, z=0.0142, axis=(1, 0.5, 0.25), w=0.0019, h=0.0019, shape='round', tilt=0.0),
    iris=0.0029, gill=0.0118, mouth=(0.0214, -0.0058),
)

# ------------------------------------------------------------------ the river by the shrine (src/fishing/: what you catch)
def derive(S, kz, ky, kx, **over):
    """A species built on another's sculpt, re-proportioned (kz along the body, ky its depth, kx its width), with its
    own fins, eyes and mouth given in `over` (in the source's units: they are scaled with the rest)."""
    S = {**S, **over}
    sc = lambda p: (p[0] * kx, p[1] * ky, p[2] * kz)
    o = dict(
        body=[(z * kz, yc * ky, wt * kx, wb * kx, up * ky, dn * ky) for z, yc, wt, wb, up, dn in S['body']],
        head=S['head'] * kz, dens=S.get('dens', 1.0),
        tail={**S['tail'], 'ys': [y * ky for y in S['tail']['ys']], 'zr': [z * kz for z in S['tail']['zr']],
              'zt': [z * kz for z in S['tail']['zt']], 'th': S['tail']['th'] * kx, 'x0': S['tail'].get('x0', 0.0) * kx},
        fth=S.get('fth', 0.001) * kx,
        gill=S['gill'] * kz, mouth=(S['mouth'][0] * kz, S['mouth'][1] * ky), iris=S['iris'] * kz,
        barbels=[(sc(a), sc(b), r * kx) for a, b, r in S.get('barbels', [])],
        eye={**S['eye'], 'x': S['eye']['x'] * kx, 'y': S['eye']['y'] * ky, 'z': S['eye']['z'] * kz,
             'w': S['eye']['w'] * kz, 'h': S['eye']['h'] * kz},
    )
    for k in ('dorsal', 'anal', 'adipose'):
        if S.get(k): o[k] = [(z * kz, h * ky) for z, h in S[k]]
    for k in ('pect', 'pelv'):
        if S.get(k): o[k] = {**S[k], 'pts': [sc(p) for p in S[k]['pts']], 'w': [w * kz for w in S[k]['w']]}
        else: o[k] = None
    return o


# funa (crucian carp, ~15 cm): the carp's sculpt, short and deep, a high back; no barbels, a bigger eye
FUNA = derive(KOI, 0.56, 0.56 * 1.24, 0.56 * 0.9, barbels=[],
              eye=dict(KOI['eye'], w=0.0058, h=0.0058, z=0.0905))
# magoi (the wild black carp, ~32 cm): the carp's sculpt drawn out, a touch slimmer than a pond koi
MAGOI = derive(KOI, 1.14, 1.14 * 0.92, 1.14 * 0.94)
# ugui (Japanese dace, ~18 cm): slender and round in section, a short dorsal over the pelvic fins, a deep fork
UGUI = derive(KOI, 0.66, 0.66 * 0.7, 0.66 * 0.8, barbels=[],
              dorsal=[(0.016, 0.003), (0.012, 0.03), (0.0, 0.026), (-0.012, 0.016), (-0.02, 0.004)],
              anal=[(-0.045, 0.003), (-0.05, 0.02), (-0.062, 0.013), (-0.068, 0.003)],
              tail=dict(KOI['tail'], zr=[-0.151, -0.119, -0.104, -0.096, -0.094, -0.096, -0.104, -0.119, -0.152],
                        zt=[-0.18, -0.17, -0.152, -0.135, -0.122, -0.135, -0.152, -0.17, -0.181]),
              eye=dict(KOI['eye'], w=0.0068, h=0.0068, z=0.093, y=0.004))
# oikawa (pale chub, ~13 cm): narrow-sided, a short dorsal, the breeding male's long, sail-like anal fin
OIKAWA = derive(KOI, 0.5, 0.5 * 0.82, 0.5 * 0.68, barbels=[],
                dorsal=[(0.014, 0.003), (0.01, 0.036), (-0.004, 0.032), (-0.016, 0.02), (-0.024, 0.004)],
                anal=[(-0.028, 0.003), (-0.034, 0.04), (-0.05, 0.044), (-0.066, 0.034), (-0.076, 0.004)],
                eye=dict(KOI['eye'], w=0.0075, h=0.0075, z=0.092, y=0.005))
# namazu (Far Eastern catfish, ~38 cm): a broad flat head and a wide mouth, tiny eyes up top, two pairs of barbels (the
# upper ones long), a small dorsal, the anal fin running most of the way to the rounded tail; smooth, scaleless skin
NAMAZU = dict(
    body=[(-0.176, 0.0, 0.006, 0.006, 0.018, 0.016), (-0.14, 0.0, 0.009, 0.0095, 0.022, 0.02), (-0.09, 0.0, 0.0145, 0.016, 0.026, 0.024),
          (-0.04, 0.0, 0.0205, 0.023, 0.0285, 0.0265), (0.01, 0.0, 0.0265, 0.0305, 0.0285, 0.0265), (0.058, -0.002, 0.0325, 0.036, 0.026, 0.024),
          (0.098, -0.004, 0.0365, 0.0385, 0.0205, 0.0205), (0.13, -0.006, 0.0345, 0.0355, 0.0145, 0.0165), (0.154, -0.008, 0.0265, 0.0275, 0.0092, 0.0112),
          (0.167, -0.009, 0.0145, 0.0162, 0.0052, 0.0072)],
    head=0.004, dens=0.9,
    tail=dict(kind='round', ys=[-0.024, -0.016, -0.008, 0.0, 0.008, 0.016, 0.024],
              zr=[-0.181, -0.178, -0.176, -0.176, -0.176, -0.178, -0.181], zt=[-0.205, -0.214, -0.218, -0.216, -0.218, -0.214, -0.205], th=0.0016),
    dorsal=[(0.034, 0.002), (0.03, 0.016), (0.022, 0.013), (0.015, 0.002)], fth=0.0014,
    anal=[(0.004, 0.003), (-0.004, 0.017), (-0.05, 0.021), (-0.1, 0.021), (-0.15, 0.019), (-0.173, 0.004)],
    pect=dict(pts=[(0.03, -0.021, 0.074), (0.045, -0.025, 0.062), (0.057, -0.027, 0.05), (0.063, -0.028, 0.044)], w=[0.004, 0.009, 0.0072, 0.003], up=(0.25, 1, 0.15)),
    pelv=dict(pts=[(0.016, -0.024, 0.004), (0.024, -0.027, -0.008), (0.03, -0.029, -0.018)], w=[0.003, 0.0062, 0.0022], up=(0.3, 1, 0.1)),
    barbels=[((0.022, -0.005, 0.156), (0.07, -0.02, 0.104), 0.0017), ((0.009, -0.016, 0.152), (0.022, -0.031, 0.132), 0.0012)],
    eye=dict(x=0.0215, y=0.004, z=0.124, axis=(1, 0.9, 0.35), w=0.0032, h=0.0032, shape='round', tilt=0.0),
    iris=0.004, gill=0.062, mouth=(0.168, -0.0115), mouthw=4.2, skin=True,
)
# dojo (pond loach, ~12 cm): long and round like a little eel, small rounded fins, three pairs of barbels round the mouth
DOJO = dict(
    body=[(-0.05, 0.0, 0.0022, 0.0022, 0.006, 0.0055), (-0.04, 0.0, 0.0035, 0.0036, 0.0062, 0.0058), (-0.02, 0.0, 0.0052, 0.0055, 0.0062, 0.006),
          (0.0, 0.0, 0.006, 0.0063, 0.0062, 0.006), (0.02, 0.0, 0.0062, 0.0064, 0.006, 0.0058), (0.035, -0.0003, 0.0058, 0.006, 0.0056, 0.0054),
          (0.047, -0.0006, 0.005, 0.0051, 0.0046, 0.0046), (0.055, -0.001, 0.0036, 0.0037, 0.0033, 0.0034), (0.06, -0.0013, 0.0019, 0.002, 0.0018, 0.0019)],
    head=0.0012, dens=1.7,
    tail=dict(kind='round', ys=[-0.0078, -0.0052, -0.0026, 0.0, 0.0026, 0.0052, 0.0078],
              zr=[-0.0515, -0.0508, -0.0505, -0.0505, -0.0505, -0.0508, -0.0515], zt=[-0.0595, -0.0628, -0.0642, -0.0645, -0.0642, -0.0628, -0.0595], th=0.0005),
    dorsal=[(-0.002, 0.0006), (-0.004, 0.0058), (-0.0105, 0.0052), (-0.0145, 0.0006)], fth=0.00045,
    anal=[(-0.022, 0.0006), (-0.024, 0.0042), (-0.03, 0.0036), (-0.0325, 0.0006)],
    pect=dict(pts=[(0.0045, -0.0038, 0.0365), (0.007, -0.0048, 0.032), (0.0085, -0.0053, 0.029)], w=[0.0016, 0.0026, 0.001], up=(0.25, 1, 0.1)),
    pelv=dict(pts=[(0.004, -0.0052, 0.0), (0.006, -0.0058, -0.004), (0.007, -0.006, -0.0065)], w=[0.0012, 0.002, 0.0008], up=(0.3, 1, 0.05)),
    barbels=[((0.0014, -0.0022, 0.0598), (0.0042, -0.0052, 0.0642), 0.0004), ((0.0021, -0.0027, 0.0582), (0.0062, -0.0058, 0.0598), 0.00042),
             ((0.0024, -0.0031, 0.0556), (0.0068, -0.0066, 0.0538), 0.0004)],
    eye=dict(x=0.0041, y=0.0021, z=0.0505, axis=(1, 0.55, 0.3), w=0.0011, h=0.0011, shape='round', tilt=0.0),
    iris=0.0016, gill=0.043, mouth=(0.0605, -0.0021), skin=True,
)
# zarigani (red swamp crayfish, ~10 cm and its claws): built from its own parts (crayfish_tubes); body / tail are only
# for the swim attribute (a crayfish doesn't wave: its swim amplitude is zero)
ZARI = dict(crayfish=True, body=[(-0.062, 0, 0, 0, 0, 0), (0.0, 0, 0, 0, 0, 0), (0.054, 0, 0, 0, 0, 0)], head=0.0,
            tail=dict(zt=[-0.064]), dens=1.0)

SETS = {
    'koi': [('kohaku', KOI), ('showa', KOI), ('ogon', KOI)],
    'tank': [('goldfish', GOLD), ('medaka', MEDAKA), ('catfish', CORY)],
    'river': [('funa', FUNA), ('magoi', MAGOI), ('ugui', UGUI), ('oikawa', OIKAWA), ('namazu', NAMAZU), ('dojo', DOJO),
              ('kuromedaka', dict(MEDAKA, dens=2.4)), ('zarigani', ZARI)],
}
# the river fish's eyes (blockyface.paint_eye): the species' own irises
EYES.update({
    'funa': dict(EYES['koi'], iris=['#4a3a12', '#74581c', '#9a7a28', '#bc9a34', '#d4b444', '#e4c85a'], side='#3a3018'),
    'magoi': dict(EYES['koi'], iris=['#3a2c10', '#5e4818', '#806424', '#a0802e', '#bc9a3a', '#cfae4a'], side='#2a2414'),
    'ugui': dict(EYES['koi'], iris=['#5a5a52', '#7a7a70', '#9a9a8e', '#b8b6a8', '#d0ccbc', '#e2dccc'], side='#4a4a40', pupil_r=0.5),
    'oikawa': dict(EYES['koi'], iris=['#6a2a1a', '#8e3a22', '#a85a3a', '#bca08a', '#d2c8b8', '#e4dccc'], side='#4a3a30', pupil_r=0.5),
    'namazu': dict(EYES['catfish'], iris=['#2a2414', '#3e3420', '#54482c', '#6a5c36', '#7e6e40', '#90804a'], pupil_r=0.6),
    'dojo': dict(EYES['catfish'], iris=['#4a3a14', '#6a5420', '#8a6e2c', '#a48838', '#bc9e44', '#ccb050'], pupil_r=0.56),
    'kuromedaka': dict(EYES['medaka']),
})


def crayfish_tubes(M, kind, oy):
    """The red swamp crayfish: carapace with its rostrum, six tail segments (each stepping under the one before), the tail
    fan (telson and two pairs of uropods), the big claws (merus, carpus, the palm, a fixed and a moving finger), four
    pairs of walking legs, the long antennae and the short antennules, the eyes on their stalks. Head toward +z."""
    o = np.array([0, oy, 0.0])
    P = lambda *p: o + np.array(p, float)
    # the carapace: domed, widest behind the eyes, the cervical groove a waist a third of the way back; the rostrum a beak
    car = [(-0.001, 0.0, 0.0098, 0.0104, 0.0082, 0.0058), (0.008, 0.0004, 0.0118, 0.0124, 0.0098, 0.0064), (0.017, 0.0006, 0.0124, 0.0126, 0.0104, 0.0064),
           (0.0255, 0.0006, 0.0118, 0.0118, 0.0098, 0.006), (0.029, 0.0006, 0.0112, 0.0114, 0.0094, 0.0058), (0.036, 0.0004, 0.0102, 0.0102, 0.0088, 0.0055),
           (0.043, 0.0, 0.0078, 0.0076, 0.0068, 0.0046), (0.048, -0.0002, 0.0048, 0.0046, 0.0044, 0.0032), (0.0525, -0.0002, 0.0022, 0.002, 0.002, 0.0014)]
    M.add(Tube(kind + '.carapace', [ring(P(0, y, z), bsec(wt, wb, up, dn, bev=0.55, ridge=up * 0.06)) for z, y, wt, wb, up, dn in car],
               part=kind, ref=(0, 1, 0), cap0='flat', cap1=('dome', 0.0026), dens=1.1))
    # the tail: six overlapping segments, each a ring stepping in under the back edge of the one in front, curling down
    rs = []
    for i in range(6):
        z0 = -0.0015 - i * 0.0078
        w = 0.0098 - i * 0.00085; up = 0.0068 - i * 0.00045; dn = 0.0034 - i * 0.0002; y = -0.0004 - 0.00032 * i ** 1.6
        rs.append(ring(P(0, y + 0.0004, z0), bsec(w * 1.02, w * 1.0, up * 1.04, dn, bev=0.6)))
        rs.append(ring(P(0, y, z0 - 0.0058), bsec(w * 0.97, w * 0.95, up * 0.98, dn * 0.95, bev=0.6)))
        rs.append(ring(P(0, y - 0.0002, z0 - 0.0076), bsec(w * 0.86, w * 0.84, up * 0.84, dn * 0.9, bev=0.6)))
    M.add(Tube(kind + '.abdomen', rs, part=kind, ref=(0, 1, 0), cap0='flat', cap1='flat', dens=1.1))
    # the tail fan: the telson in the middle and a pair of uropods each side, splayed (thin plates, lofted root to edge)
    yb = -0.0004 - 0.00032 * 5 ** 1.6 - 0.0012
    tel = [ring(P(0, yb, -0.0465), bsec(0.0032, 0.0032, 0.0007, 0.0007, bev=0.45)), ring(P(0, yb - 0.0006, -0.055), bsec(0.0044, 0.0044, 0.0006, 0.0006, bev=0.45)),
           ring(P(0, yb - 0.001, -0.0625), bsec(0.0046, 0.0046, 0.0005, 0.0005, bev=0.45))]
    M.add(Tube(kind + '.telson', tel, part=kind, ref=(0, 1, 0), cap0='flat', cap1=('dome', 0.0012), dens=1.0))
    for j, (ang, ln, wd) in enumerate(((0.42, 0.0155, 0.0036), (0.78, 0.0145, 0.0032))):
        d = np.array([np.sin(ang), -0.06, -np.cos(ang)]); d /= np.linalg.norm(d)
        r0 = P(0.0022 + j * 0.0012, yb, -0.0455)
        u = M.add(Tube(kind + '.uropod%d_l' % j, [ring(r0, bsec(0.0018, 0.0018, 0.0006, 0.0006, bev=0.45)),
                                                    ring(r0 + d * ln * 0.55, bsec(wd, wd, 0.0005, 0.0005, bev=0.45)),
                                                    ring(r0 + d * ln, bsec(wd * 0.9, wd * 0.9, 0.0004, 0.0004, bev=0.45))],
                       part=kind, ref=(0, 1, 0), cap0='flat', cap1=('dome', 0.0012), dens=1.0))
        M.add(mirror(u, kind + '.uropod%d_r' % j, kind))
    # the claws: merus and carpus reaching forward and out from under the carapace, the palm a flattened paddle, the
    # fixed finger running on from it and the moving finger hinged on its outer side, a gap between them
    sec = lambda w, t: bsec(w, w, t, t, bev=0.55)
    arm = [(P(0.0075, -0.0045, 0.036), sec(0.0022, 0.0021)), (P(0.0145, -0.0042, 0.046), sec(0.0026, 0.0024)), (P(0.0205, -0.0036, 0.055), sec(0.0028, 0.0026)),
           (P(0.0228, -0.003, 0.062), sec(0.0032, 0.0028)), (P(0.0242, -0.0026, 0.0675), sec(0.0034, 0.0029))]
    a = M.add(Tube(kind + '.arm_l', [ring(c, s) for c, s in arm], part=kind, ref=(0, 1, 0), cap0='flat', cap1='flat', dens=1.1))
    M.add(mirror(a, kind + '.arm_r', kind))
    palm = [(P(0.0242, -0.0024, 0.0688), bsec(0.0042, 0.0042, 0.0032, 0.003, bev=0.6)), (P(0.0258, -0.0022, 0.075), bsec(0.0062, 0.0062, 0.0036, 0.0034, bev=0.6)),
            (P(0.027, -0.002, 0.083), bsec(0.0068, 0.0068, 0.0035, 0.0033, bev=0.6)), (P(0.0272, -0.002, 0.09), bsec(0.0062, 0.0062, 0.0031, 0.003, bev=0.6))]
    pm = M.add(Tube(kind + '.palm_l', [ring(c, s) for c, s in palm], part=kind, ref=(0, 1, 0), cap0='flat', cap1='flat', dens=1.2))
    M.add(mirror(pm, kind + '.palm_r', kind))
    fx = [(P(0.0252, -0.002, 0.0905), sec(0.0028, 0.0024)), (P(0.0238, -0.0019, 0.098), sec(0.0021, 0.0019)), (P(0.0226, -0.0018, 0.1045), sec(0.0013, 0.0012))]
    f1 = M.add(Tube(kind + '.finger_l', [ring(c, s) for c, s in fx], part=kind, ref=(0, 1, 0), cap0='flat', cap1=('dome', 0.0022), dens=1.2))
    M.add(mirror(f1, kind + '.finger_r', kind))
    dx = [(P(0.0312, -0.002, 0.0895), sec(0.0024, 0.0022)), (P(0.0318, -0.0019, 0.0975), sec(0.0019, 0.0018)), (P(0.0292, -0.0018, 0.1045), sec(0.0012, 0.0011))]
    f2 = M.add(Tube(kind + '.dactyl_l', [ring(c, s) for c, s in dx], part=kind, ref=(0, 1, 0), cap0='flat', cap1=('dome', 0.002), dens=1.2))
    M.add(mirror(f2, kind + '.dactyl_r', kind))
    # four pairs of walking legs: out from under the carapace, up to the knee, down to the tip on the ground
    for i, z in enumerate((0.031, 0.0225, 0.014, 0.0055)):
        sp = 0.9 + 0.06 * i; bz = (i - 1.5) * 0.0045
        pts = [P(0.0085, -0.0048, z), P(0.0175 * sp, 0.0002, z + bz * 0.5), P(0.0255 * sp, -0.0032, z + bz), P(0.0305 * sp, -0.0098, z + bz * 1.4)]
        rr = [0.0011, 0.0010, 0.0008, 0.0004]
        lg = M.add(Tube(kind + '.leg%d_l' % i, [ring(p, sec(r, r)) for p, r in zip(pts, rr)], part=kind, ref=(0, 0, 1), cap0='flat', cap1=('dome', 0.001), dens=1.0))
        M.add(mirror(lg, kind + '.leg%d_r' % i, kind))
    # the antennae: from beside the rostrum, out and back over the shoulders, longer than the body; the antennules short
    ant = [P(0.0035, 0.0006, 0.049), P(0.009, 0.0024, 0.061), P(0.02, 0.004, 0.072), P(0.036, 0.0046, 0.07), P(0.05, 0.004, 0.058), P(0.062, 0.003, 0.04), P(0.07, 0.002, 0.022)]
    ar = [0.0009, 0.0008, 0.0006, 0.0005, 0.0004, 0.0003, 0.0002]
    at = M.add(Tube(kind + '.antenna_l', [ring(p, sec(r, r)) for p, r in zip(ant, ar)], part=kind, ref=(0, 1, 0), cap0='flat', cap1='flat', dens=1.0))
    M.add(mirror(at, kind + '.antenna_r', kind))
    anl = [P(0.0016, 0.001, 0.0515), P(0.004, 0.0032, 0.0585), P(0.0062, 0.0052, 0.065)]
    al = M.add(Tube(kind + '.antennule_l', [ring(p, sec(r, r)) for p, r in zip(anl, (0.0005, 0.0004, 0.0002))], part=kind, ref=(0, 1, 0), cap0='flat', cap1='flat', dens=1.0))
    M.add(mirror(al, kind + '.antennule_r', kind))
    # the eyes on short stalks, either side of the rostrum's base
    es = [(P(0.0028, 0.0026, 0.0455), sec(0.0011, 0.0011)), (P(0.0046, 0.0036, 0.0485), sec(0.0013, 0.0013)), (P(0.0056, 0.0042, 0.0505), sec(0.0014, 0.0014))]
    ey = M.add(Tube(kind + '.stalk_l', [ring(c, s) for c, s in es], part=kind, ref=(0, 1, 0), cap0='flat', cap1=('dome', 0.0012), dens=1.6))
    M.add(mirror(ey, kind + '.stalk_r', kind))
    return None
# species sharing a sculpt get their own build (the koi varieties: one body, three paint jobs)


def profile(st, z):
    """The body's top and bottom (centre line) at z."""
    Z = np.array([s[0] for s in st])
    top = np.array([s[1] + s[4] for s in st]); bot = np.array([s[1] - s[5] for s in st])
    return float(np.interp(z, Z, top)), float(np.interp(z, Z, bot))


def blade(name, pts, w, th, up, part, cap1=('dome', 0.0015), dens=1.0, flip=True):
    """A thin fin plate along pts (half-width w per point, thickness th, the plate's normal ~ up)."""
    rs = [ring(p, bsec(wi, wi * 0.96, th / 2, th / 2, bev=0.45), up=up) for p, wi in zip(pts, w)]
    return Tube(name, rs, part=part, ref=up, cap0='flat', cap1=cap1, dens=dens, flipx=flip)


def fish_tubes(M, kind, S, oy):
    """Add one species' tubes, shifted up y by oy."""
    o = np.array([0, oy, 0.0])
    st = S['body']
    body = [ring(o + (0, yc, z), bsec(wt, wb, up, dn, bev=0.5, bulge=0.0)) for z, yc, wt, wb, up, dn in st]
    M.add(Tube(kind + '.body', body, part=kind, ref=(0, 1, 0), cap0='flat', cap1=('dome', S['head']), dens=1.15 * S['dens']))
    fth = S.get('fth', 0.001)
    # dorsal / anal / adipose fins: lofted along the body, front to back, sunk into the back (belly) at the root
    for nm, key, sg in (('dorsal', 'dorsal', 1), ('anal', 'anal', -1), ('adipose', 'adipose', 1)):
        if not S.get(key): continue
        rs = []
        for z, h in S[key]:
            top, bot = profile(st, z)
            root = (top - 0.0015 * S['dens'] * 0.4 - h * 0.0) if sg > 0 else (bot + 0.0006)
            sink = max(h * 0.25, 0.0008)
            c = o + (0, root + sg * (h - sink) / 2, z)
            th = fth * (1.6 if key == 'adipose' else 1.0)
            rs.append(ring(c, bsec(th / 2, th / 2, (h + sink) / 2, (h + sink) / 2, bev=0.45), up=(0, sg, 0)))
        M.add(Tube(kind + '.' + nm, rs, part=kind, ref=(0, sg, 0), cap0='flat', cap1='flat', dens=S['dens']))
    # the tail: lofted from the bottom lobe up to the top one, each section a thin strip from the root to the
    # trailing edge (so the trailing edge can fork); a goldfish's double tail is two of them splayed apart
    t = S['tail']
    copies = [(0, 0.0)] if t['kind'] != 'double' else [(1, t['splay'])]
    for side, ang in copies:
        rs = []
        d = np.array([np.sin(ang), 0, -np.cos(ang)])        # root -> trailing edge (splayed out for the double tail)
        for y, zr, zt in zip(t['ys'], t['zr'], t['zt']):
            hl = (zr - zt) / 2
            c = np.array([t.get('x0', 0.0) if ang else 0.0, y, zr]) + d * hl
            rs.append(ring(o + c, bsec(hl, hl, t['th'] / 2, t['th'] / 2, bev=0.45), up=(np.cos(ang), 0, np.sin(ang)), t=(0, 1, 0)))
        tb = M.add(Tube(kind + '.tail', rs, part=kind, ref=(1, 0, 0), cap0=('dome', 0.0012 * S['dens']), cap1=('dome', 0.0012 * S['dens']), dens=S['dens'], flipx=False))
        if ang: M.add(mirror(tb, kind + '.tail_r', kind))
    # paired fins
    for nm in ('pect', 'pelv'):
        f = S.get(nm)
        if not f: continue
        b = M.add(blade(kind + '.' + nm + '_l', [o + p for p in f['pts']], f['w'], fth * 1.1, f['up'], kind, dens=S['dens']))
        M.add(mirror(b, kind + '.' + nm + '_r', kind))
    for i, (a, b_, r) in enumerate(S.get('barbels', [])):
        a, b_ = np.array(a) + o, np.array(b_) + o
        m = (a + b_) / 2 + (0, -abs(b_[1] - a[1]) * 0.3, 0)
        bt = M.add(Tube(kind + '.barbel%d_l' % i, [ring(a, bsec(r, r, r, r, bev=0.45)), ring(m, bsec(r * 0.8, r * 0.8, r * 0.8, r * 0.8, bev=0.45)),
                                                     ring(b_, bsec(r * 0.45, r * 0.45, r * 0.45, r * 0.45, bev=0.45))],
                        part=kind, ref=(0, 1, 0), cap0='flat', cap1=('dome', r), dens=S['dens']))
        M.add(mirror(bt, kind + '.barbel%d_r' % i, kind))
    E = dict(S['eye']); E['y'] = E['y'] + oy
    E = place_eyes(M, E, part=kind, rise=E['w'] * 0.18, depth=E['w'] * 0.6)
    # (place_eyes names them eye_l / eye_r: give each species its own)
    for tb in M.tubes[-2:]: tb.name = kind + '.' + tb.name
    return E


# ------------------------------------------------------------------ painting
PAL = {
    'white': ['#8e8c88', '#a8a59f', '#bfbcb5', '#d2cfc8', '#e0ddd5', '#ebe8e0', '#f3f0e8', '#f8f6f0', '#fdfcf8'],
    'hi': ['#5a1410', '#741c14', '#8e2618', '#a8301c', '#bf3a20', '#d04626', '#de5630', '#e86a40', '#ef8256'],
    'sumi': ['#08080a', '#0e0e10', '#141416', '#1b1a1d', '#232226', '#2d2b30', '#38363b', '#45434a', '#545158'],
    'gold': ['#5a3a10', '#755016', '#90661c', '#a87c24', '#c0922e', '#d4a83a', '#e2bc4c', '#ecce66', '#f4e08a', '#faeeb4'],
    'orange': ['#6a1e08', '#86280c', '#a23410', '#ba4214', '#d0521a', '#e06424', '#ea7832', '#f08e48', '#f4a464'],
    'medaka': ['#7a4a1c', '#946024', '#ac7630', '#c08c3e', '#d0a050', '#dcb262', '#e6c276', '#eed08c', '#f4dea4'],
    'bronze': ['#262a1c', '#323624', '#3e432c', '#4b5034', '#595e3e', '#686c48', '#787a54', '#888862', '#989672'],
    'belly': ['#7a6a5e', '#928074', '#a8968a', '#bcaa9e', '#cebcb0', '#dccbc0', '#e6d8ce', '#eee2da'],
    # the river
    'funa': ['#1e2012', '#2a2c18', '#373820', '#46452a', '#575434', '#6a6640', '#7e784e', '#948c5e', '#aaa072', '#bfb488', '#d2c8a0'],
    'magoi': ['#141208', '#1c1a0e', '#262214', '#322c1a', '#3e3620', '#4c4228', '#5c5032', '#6e603c', '#827248', '#968456', '#a89664'],
    'cream': ['#7a7058', '#90866c', '#a69c80', '#bab094', '#ccc2a8', '#dad2ba', '#e6dfca', '#efe9d8'],
    'silver': ['#2c3236', '#3a4046', '#4a5056', '#5c6268', '#70767c', '#868b90', '#9ca0a4', '#b2b5b8', '#c6c8ca', '#d8d9da', '#e8e8e6'],
    'olive': ['#1c1e14', '#26281a', '#303220', '#3c3e28', '#4a4a30', '#58583a', '#686644', '#78744e'],
    'teal': ['#0c2224', '#10302f', '#143e3c', '#1a4e4a', '#225e58', '#2c6e66', '#387e74', '#469082'],
    'pink': ['#5e3a38', '#764846', '#8e5856', '#a46a66', '#b87e78', '#c8928a', '#d6a69c', '#e2b8ae', '#ecc8c0', '#f4d8d2'],
    'finred': ['#4a140c', '#641c10', '#7e2616', '#98321c', '#ae4024', '#c2502e', '#d2643a', '#de7a4c', '#e8905e'],
    'namazu': ['#121109', '#1a180e', '#232014', '#2d291a', '#383220', '#443c28', '#514830', '#5f543a', '#6e6244', '#7c704e'],
    'nbelly': ['#5e5a4c', '#74705e', '#8a8572', '#9e9a86', '#b2ad9a', '#c4c0ae', '#d4d0c0', '#e0ddd0'],
    'dojo': ['#221c0e', '#2e2614', '#3a301a', '#483c22', '#58492a', '#685834', '#7a683e', '#8c784a', '#9e8a58', '#b09c68'],
    'kuro': ['#1a1a14', '#24241c', '#2e2e24', '#3a392e', '#47463a', '#555346', '#646052', '#736e60', '#837e70', '#958f82'],
    'zari': ['#1e0604', '#2e0806', '#420c08', '#58100a', '#6e160c', '#861c10', '#9c2414', '#b02e18', '#c23c20', '#d24e2a', '#de6436'],
    'zariu': ['#5a2416', '#72301c', '#8a3e24', '#a04e2c', '#b46036', '#c47242', '#d28652', '#de9a64', '#e8ae78'],
    'tip': ['#140e0c', '#1e1612', '#2a1e18', '#3a2a20', '#4e3828', '#664834', '#805a40', '#9a6e4e'],
}


# the scale cells per species (texels across the body, along it) at the set's density, and the photo-bash field
SCALE = {'kohaku': (10, 9), 'showa': (10, 9), 'ogon': (10, 9), 'goldfish': (9, 8), 'medaka': (8, 7), 'catfish': (9, 9)}
PHOTO = {'kohaku': 'fish_carp', 'showa': 'fish_carp', 'ogon': 'fish_gold', 'goldfish': 'fish_silver', 'medaka': 'fish_silver', 'catfish': 'fish_carp',
         'funa': 'fish_carp', 'magoi': 'fish_carp', 'ugui': 'fish_silver', 'oikawa': 'fish_silver', 'namazu': 'fish_carp', 'dojo': 'fish_carp',
         'kuromedaka': 'fish_silver'}
# the river fish: scales along the lateral line (the real counts), sized to the atlas density in paint_set
SCALE_N = {'funa': 29, 'magoi': 36, 'ugui': 46, 'oikawa': 43, 'namazu': 44, 'dojo': 60, 'kuromedaka': 30}
_PH = {}


def photo(name):
    """A photo-bash field pair (art/lowpix/animals/photos/make.py: real CC BY photos of fish flanks, credited)."""
    if name not in _PH:
        z = np.load(os.path.join(HERE, 'photos', name + '.npz'))
        _PH[name] = ((z['det'].astype(np.float32) - 128) / 42, (z['mot'].astype(np.float32) - 128) / 42)
    return _PH[name]


def photo_tone(T, name, stride=(1.0, 1.0), off=(0, 0)):
    """The photo's fine detail and its broad sheen, laid along the body (the photo's head-to-tail axis along the tube's
    length: atlas Y), mirror-tiled."""
    det, mot = photo(name)
    n = det.shape[0]
    def mt(i):
        i = np.abs(i) % (2 * n)
        return np.where(i >= n, 2 * n - 1 - i, i)
    yi = mt((T['X'] * stride[1] + off[1]).astype(np.int64))
    xi = mt((T['Y'] * stride[0] + off[0]).astype(np.int64))
    return det[yi, xi], mot[yi, xi]


def fish_scales(T, cw, ch, seed=5, flow=1):
    """Overlapping scales like roof tiles, painted: a staggered lattice of rounded scales (cw texels across the body, ch
    along it), each a little longer than its row so the rows overlap; where two overlap the one nearer the head lies
    on top (atlas +Y runs toward the snout), so each shows its rounded free edge toward the tail. Per scale: its body
    a touch lighter or darker than its neighbours, lighter toward the free edge, the lit crescent just inside that
    edge (catching the light), a thin dark line on the edge itself and the dark pocket in the shadow under the free
    edge of the scale in front. Returns tone, a / b (the texel in its scale: -1..1 across, -1 tail side .. 1 head
    side), the scale's random -0.5..0.5, the masks of the rim and the pocket, and the scale's centre texel."""
    X, Y = T['X'].astype(np.float64), T['Y'].astype(np.float64) * flow
    rx, ry = cw * 0.62, ch * 1.02
    r0 = np.floor(Y / ch)
    best = np.full(X.shape, -np.inf)
    a = np.zeros(X.shape); b = np.zeros(X.shape); cid = np.zeros(X.shape, np.int64); rid = np.zeros(X.shape, np.int64)
    CX = np.zeros(X.shape); CY = np.zeros(X.shape)
    cand = []
    for dr in (-1, 0, 1):
        r = r0 + dr
        ri = r.astype(np.int64)
        sh = (ri & 1) * 0.5 + (hash2(ri & 0xffff, np.zeros_like(ri), seed) - 0.5) * 0.2
        c0 = np.floor(X / cw - sh)
        for dc in (-1, 0, 1, 2):
            c = c0 + dc
            ci = c.astype(np.int64)
            cx = (c + 0.5 + sh) * cw + (hash2(ci & 0xffff, ri & 0xffff, seed + 1) - 0.5) * cw * 0.16
            cy = (r + 0.5) * ch
            dx, dy = (X - cx) / rx, (Y - cy) / ry
            q = np.hypot(dx, dy)
            cand.append((cy, q, dy))
            win = (q < 1) & (cy > best)
            best = np.where(win, cy, best)
            a = np.where(win, dx, a); b = np.where(win, dy, b)
            cid = np.where(win, ci, cid); rid = np.where(win, ri, rid)
            CX = np.where(win, cx, CX); CY = np.where(win, cy, CY)
    q = np.hypot(a, b)
    # the pocket: just behind (tailward of) the free edge of a scale nearer the head than this one
    pocket = np.zeros(X.shape, bool)
    for cy, qq, dy in cand:
        pocket |= (cy > best) & (qq >= 1) & (qq < 1.2) & (dy < 0.2)
    rnd = hash2(cid & 0xffff, rid & 0xffff, seed + 9) - 0.5
    rim = (q > 0.74) & (q < 0.92) & (b < 0.35)
    edge = (q >= 0.92) & (b < 0.5)
    tone = rnd * 0.7 - b * 0.35
    tone = np.where(rim, 0.95 + rnd * 0.4, tone)
    tone = np.where(edge, -0.7, tone)
    tone = np.where(pocket, -1.35, tone)
    return dict(tone=tone, a=a, b=b, rnd=rnd, rim=rim, edge=pocket, Xc=np.round(CX).astype(np.int64), Yc=np.round(CY * flow).astype(np.int64))


def kind_masks(T, G, kinds):
    part = np.array(G['parts'])[T['part']]
    return {k: T['ok'] & (part == k) for k in kinds}


def paint_crayfish(out, T, m, sub, P, tone, k):
    """The red swamp crayfish's shell: deep red, darker along the back, a black wedge down the middle of the tail, the
    cervical groove and the segment edges as dark lines (each segment's lit rim just in front), raised tubercles over the
    claws and the carapace's sides (a lit dot over its shadow), the fingers' tips dark, the joints and the underside a
    paler orange, the eyes black and glossy on their stalks."""
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    ax = np.abs(x)
    R_, U_, K_ = ramp_hex(PAL['zari']), ramp_hex(PAL['zariu']), ramp_hex(PAL['tip'])
    rel = relief(T, 2.2, 2.2, 0.35, seed=51, low=0.3)
    # tubercles: a sparse dot lattice, jittered (a lit dot with its shadow just under it)
    X, Y = T['X'], T['Y']
    cx, cy = X // 5, Y // 5
    h = hash2(cx & 0xffff, cy & 0xffff, 61)
    jx = (hash2(cx & 0xffff, cy & 0xffff, 62) * 3).astype(np.int64) + 1
    jy = (hash2(cx & 0xffff, cy & 0xffff, 63) * 3).astype(np.int64) + 1
    dot = (h > 0.45) & (X % 5 == jx) & (Y % 5 == jy)
    sha = (h > 0.45) & (X % 5 == jx) & (Y % 5 == (jy + 1) % 5)
    up = T['N'][..., 1]
    sh = tone + rel - (up > 0.5) * 0.6 + (up < -0.4) * 0.4
    car, abd = m & (sub == 'carapace'), m & (sub == 'abdomen')
    claw = m & (np.char.startswith(sub, 'palm') | np.char.startswith(sub, 'arm') | np.char.startswith(sub, 'finger') | np.char.startswith(sub, 'dactyl'))
    legs = m & np.char.startswith(sub, 'leg')
    fan = m & (np.char.startswith(sub, 'telson') | np.char.startswith(sub, 'uropod'))
    ant = m & np.char.startswith(sub, 'antenn')
    stalk = m & np.char.startswith(sub, 'stalk')
    put(out, m, R_, sh + 0.2, 0.5)
    # the underside paler
    put(out, m & (up < -0.35) & ~ant, U_, tone + rel * 0.6 + 0.1, 0.5)
    # the carapace: the cervical groove, the areola (two lines down the back, close together), the tubercles on the sides
    put(out, car & (np.abs(z - 0.0285 + ax * 0.12) < 0.0007), R_, sh - 3.0, 0.5)
    put(out, car & (np.abs(ax - 0.0016 - (0.029 - z).clip(0) * 0.05) < 0.00035) & (z < 0.029) & (up > 0.3), R_, sh - 2.2, 0.5)
    put(out, car & (np.abs(ax - 0.0016) < 0.00035) & (z > 0.029) & (z < 0.046) & (up > 0.3), R_, sh - 1.8, 0.5)
    side = (car | claw) & (up < 0.75)
    put(out, side & dot, R_, sh + 2.4, 0.5)
    put(out, side & sha, R_, sh - 1.6, 0.5)
    # the rostrum's edges dark, its tip a little paler
    put(out, car & (z > 0.047) & (up > 0.2), R_, sh - 1.4, 0.5)
    # the tail: each segment's back edge a dark line where it laps the next, a lit rim just in front; the black wedge
    seg = (-0.0015 - z) % 0.0078
    put(out, abd & (seg > 0.0068), R_, sh + 1.4, 0.5)
    put(out, abd & (seg < 0.0008), R_, sh - 2.8, 0.5)
    wedge = abd & (up > 0.45) & (ax < 0.0028 * (1 + (z + 0.047) / 0.05).clip(0.15, 1))
    put(out, wedge, K_, sh * 0.6 - 0.4, 0.4)
    # the tail fan: dark edges, a suture across each uropod
    put(out, fan & (T['vf'] > 0.86), R_, sh - 2.0, 0.5)
    put(out, fan & (np.abs(T['vf'] - 0.62) < 0.04) & np.char.startswith(sub, 'uropod'), R_, sh - 2.2, 0.5)
    # the claws: the fingers dark at the tips, a paler cutting edge
    tipm = (np.char.startswith(sub, 'finger') | np.char.startswith(sub, 'dactyl')) & m & (T['vf'] > 0.62)
    put(out, tipm, K_, sh * 0.6 + 0.6, 0.5)
    put(out, claw & (np.abs(x) > 0.0252) & (np.abs(x) < 0.0298) & (z > 0.088) & (up < 0.4) & (up > -0.4), U_, sh + 0.4, 0.5)
    # the legs: paler at the joints, dark at the tips
    put(out, legs & (np.abs(T['vf'] - 0.34) < 0.06), U_, sh + 0.6, 0.5)
    put(out, legs & (T['vf'] > 0.88), K_, sh * 0.6 + 0.6, 0.5)
    # the antennae red-brown, ringed every few texels
    put(out, ant, R_, sh * 0.6 - 0.4 - (T['Y'] % 4 == 0) * 1.0, 0.5)
    # the eyes: black, glossy, on paler stalks; one hard highlight up and forward
    put(out, stalk, U_, tone + 0.4, 0.5)
    e = stalk & (T['vf'] > 0.66)
    put(out, e, K_, tone * 0.3 - 2.0, 0.4)
    gl = e & (T['N'][..., 1] > 0.55) & (T['N'][..., 2] > 0.2) & (np.abs(T['N'][..., 0]) < 0.6)
    out[gl] = hx('#e8e4dc')


def paint_set(G, set_name, species, eyes):
    T = fields(G)
    H, W = T['H'], T['W']
    out = np.zeros((H, W, 3), np.float32)
    names = np.array([t.name for t in G['tubes']])
    tname = names[T['tube']]
    sub = np.array([n.split('.', 1)[1] if '.' in n else n for n in names])[T['tube']]
    S = spheres_of(G['tubes'])
    ok, N = T['ok'], T['N']
    part = np.array(G['parts'])[T['part']]
    kinds = [k for k, _ in species]
    oys = {k: i * GAP for i, (k, _) in enumerate(species)}
    P = T['P'].copy()
    for k in kinds: P[part == k, 1] -= oys[k]
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    ax = np.abs(x)
    tone = form(T, k=1.2) - 1.1 * ao(T, S) - under(T, 0.5)
    body = ok & (sub == 'body')
    fin = ok & ~body & ~np.char.startswith(sub, 'eye') & ~np.char.startswith(sub, 'barbel')
    # fin rays: from the root to the edge (across the dorsal / anal / adipose strips, along the paired fins and the tail
    # strips' length)
    along = np.char.startswith(sub, 'pect') | np.char.startswith(sub, 'pelv')
    Xr = np.where(along, T['X'], T['Y'])
    tailm = np.char.startswith(sub, 'tail')
    Xr = np.where(tailm, T['Y'], Xr)
    ray = np.where(Xr % 4 == 0, -0.9, np.where(Xr % 4 == 2, 0.35, 0.0))
    for k, Sp in species:
        km = part == k
        if Sp.get('crayfish'):
            paint_crayfish(out, T, km & ok, sub, P, tone, k)
            continue
        st = Sp['body']
        L = st[-1][0] - st[0][0]
        jg = jag(dict(P=P), 260 / L * 0.1, 3 + len(k), 0.01 * L / 0.2)
        if k in SCALE_N:
            ch = max(3.5, (Sp['gill'] - st[0][0]) * G['dens'] * 1.15 * Sp['dens'] / SCALE_N[k]); cw = ch * 1.1
        else:
            cw, ch = SCALE[k]
        SC = fish_scales(T, cw, ch, seed=5 + len(k))
        sc, sb = SC['tone'], SC['b']
        pdet, pmot = photo_tone(T, PHOTO[k], stride=(18.0 / ch / 2.4, 18.0 / cw / 2.4), off=(len(k) * 37, len(k) * 11))
        bm = body & km
        fm = fin & km
        Zs = np.array([s_[0] for s_ in st])
        top = np.interp(z, Zs, [s_[1] + s_[4] for s_ in st]); bot = np.interp(z, Zs, [s_[1] - s_[5] for s_ in st])
        hgt = np.clip((y - bot) / np.maximum(top - bot, 1e-6), 0, 1)       # 0 belly .. 1 back
        zn = (z - st[0][0]) / L                                                 # 0 tail stalk .. 1 snout
        # the scales (painted) over the photo-bash (the photo's fine detail inside them, its broad sheen across the flank)
        scl = sc * 0.8 + pdet * (0.08 if k == 'medaka' else 0.22) + pmot * 0.35
        # the lateral line: a row of scales along the mid flank, each with its dark pore
        ll = 0.47 - 0.05 * np.sin(np.pi * np.clip(zn, 0, 1))
        lat = bm & (np.abs(hgt - ll) < 0.035) & (zn > 0.06) & (zn < 0.8)
        pore = lat & (np.abs(SC['a']) < 0.2) & (sb > -0.45) & (sb < 0.05)
        scl = np.where(lat, scl - 0.35, scl)
        scl = np.where(pore, scl - 1.8, scl)
        # the head has no scales: smooth bone and skin, the photo's sheen only
        headm = bm & (z > Sp['gill'])
        scl = np.where(headm, relief(T, 2.0, 2.0, 0.3, seed=9, low=0.2) + pmot * 0.25, scl)
        if Sp.get('skin'):
            # scaleless (namazu, dojo): smooth slick skin, a soft relief and the photo's sheen; the lateral line a row of pale pores
            scl = relief(T, 3.0, 5.0, 0.35, seed=9 + len(k), low=0.25) + pmot * 0.3
            scl = np.where(lat & (T['Y'] % 7 < 2), scl + 1.2, scl)
        # (the patches' edges are broken scale by scale on the body: each scale takes the colour at its centre, so a
        # patch's edge follows the scale rows, the koi keeper's "kiwa"; smooth on the head)
        Yc, Xc = np.clip(SC['Yc'], 0, H - 1), np.clip(SC['Xc'], 0, W - 1)
        same = ok[Yc, Xc] & (T['tube'][Yc, Xc] == T['tube']) & ~(bm & (z > Sp['gill']))
        Pc = np.where(same[..., None], P[Yc, Xc], P)
        x, y, z = Pc[..., 0], Pc[..., 1], Pc[..., 2]
        topc = np.interp(z, Zs, [s_[1] + s_[4] for s_ in st]); botc = np.interp(z, Zs, [s_[1] - s_[5] for s_ in st])
        hgc = np.clip((y - botc) / np.maximum(topc - botc, 1e-6), 0, 1)
        znc = (z - st[0][0]) / L
        # bold, clean patches: low-frequency fields, broken into steps across the back (the koi keeper's "step" pattern)
        n1 = vnoise3(x / L * 2.6, y / L * 2.6, z / L * 3.4, 11 + len(k))
        n2 = vnoise3(x / L * 3.2 + 5, y / L * 3.2, z / L * 4.0, 17 + len(k))
        n3 = vnoise3(x / L * 6, y / L * 6, z / L * 6, 23 + len(k)) - 0.5
        step = np.mod(znc * 2.1 + n1 * 1.5 + n3 * 0.2 + x / L * 1.2, 1.0)
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        nz = n1
        if k == 'kohaku':
            W_, R_ = ramp_hex(PAL['white']), ramp_hex(PAL['hi'])
            red = bm & (hgc > 0.56 - n2 * 0.34 + n3 * 0.3) & (step < 0.72) & (znc > 0.16) & (znc < 0.86)
            red |= bm & (z > 0.072 + n3 * 0.01) & (z < 0.1 + n3 * 0.006) & (hgt > 0.6) & (ax < 0.0125 + n3 * 0.01)     # the head patch
            put(out, bm & ~red, W_, tone + scl + 0.25, 0.6)
            put(out, red, R_, tone + scl, 0.58)
            put(out, fm, W_, tone * 0.7 + ray * 0.6 + 0.2, 0.62)
        elif k == 'showa':
            W_, R_, K_ = ramp_hex(PAL['white']), ramp_hex(PAL['hi']), ramp_hex(PAL['sumi'])
            red = bm & (hgc > 0.34 - n2 * 0.3 + n3 * 0.12) & (step < 0.55) & (znc > 0.14) & (znc < 0.9)
            white = bm & ~red & (n2 + n3 * 0.3 > 0.56) & (hgc > 0.3) & (znc > 0.1)
            blk = bm & ~red & ~white
            blk |= bm & (z > Sp['gill'] - 0.002) & (z < 0.1) & (ax < 0.01 + jg) & (hgt > 0.5)        # the sumi over the head
            red &= ~blk
            white &= ~blk
            put(out, blk, K_, tone + scl * 0.8 + 0.3, 0.5)
            put(out, red, R_, tone + scl, 0.58)
            put(out, white, W_, tone + scl + 0.25, 0.6)
            put(out, fm, W_, tone * 0.7 + ray * 0.6 + 0.2, 0.62)
            # motoguro: the pectoral fins black at their base
            pb = fm & np.char.startswith(sub, 'pect') & (T['vf'] < 0.45 + jg * 4)
            put(out, pb, K_, tone * 0.6 + ray * 0.4 + 0.4, 0.5)
            tb = fm & tailm & (np.abs(y) < 0.008 + jg * 2) & (z > -0.112)
            put(out, tb, K_, tone * 0.6 + ray * 0.4 + 0.4, 0.5)
        elif k == 'ogon':
            G_ = ramp_hex(PAL['gold'])
            # metallic: each scale's lit tip flashes a step or two brighter, the edges darker
            put(out, bm, G_, tone * 1.3 + scl * 1.2 + SC['rnd'] * 0.9 + 0.9 - (1 - hgt) * 0.4, 0.6)
            put(out, fm, G_, tone * 0.8 + ray * 0.6 + 0.6, 0.6)
        elif k == 'goldfish':
            O_, W_ = ramp_hex(PAL['orange']), ramp_hex(PAL['white'])
            belly = bm & (hgc < 0.3 + jg * 6) & (znc > 0.15) & (znc < 0.85)
            put(out, bm & ~belly, O_, tone + scl + 0.1, 0.58)
            put(out, belly, W_, tone + scl * 0.6 + 0.1, 0.6)
            # fins orange at the root, paling to white at the edges
            fv = np.where(along, T['vf'], np.where(y > 0, np.clip((y - top) / 0.011, 0, 1), np.clip((bot - y) / 0.008, 0, 1)))
            fv = np.where(tailm, np.clip((-z - 0.021) / 0.03, 0, 1), fv)
            put(out, fm & (fv < 0.55 + jg * 8), O_, tone * 0.7 + ray * 0.6 + 0.4, 0.6)
            put(out, fm & (fv >= 0.55 + jg * 8), W_, tone * 0.7 + ray * 0.6 + 0.1, 0.6)
        elif k == 'medaka':
            M_, W_ = ramp_hex(PAL['medaka']), ramp_hex(PAL['white'])
            put(out, bm, M_, tone + scl * 1.0 + 0.15, 0.58)
            belly = bm & (hgc < 0.28 + jg * 6) & (znc > 0.25) & (znc < 0.8)
            put(out, belly, W_, tone + scl * 0.8 + 0.1, 0.6)
            midl = bm & (hgt > 0.9) & (ax < 0.0006) & (zn < 0.7)
            put(out, midl, M_, tone - 2.2, 0.5)
            put(out, fm, M_, tone * 0.6 + ray * 0.5 + 0.9, 0.6)
        elif k == 'catfish':
            B_, Bl = ramp_hex(PAL['bronze']), ramp_hex(PAL['belly'])
            # the armour: two rows of bony plates (scutes) down each flank, meeting in a seam along the side; each plate
            # a tall strip leaning back from the seam (the rows make a chevron pointing to the head), its rear edge
            # lying over the next one (a dark shadow line), its front edge catching the light, the bronze sheen
            # brightest in a band along the upper row; the photo's sheen under it all
            pw = 10.0
            fpl = (T['Y'] + np.abs(hgt - 0.52) * 46.0) / pw
            fr = fpl - np.floor(fpl)
            plate = np.where(fr < 0.13, -1.5, np.where(fr < 0.3, 0.75, -(fr - 0.3) * 0.7))
            mid = bm & (np.abs(hgt - 0.52) < 0.014)
            belly = bm & (hgt < 0.22 + jg * 6)
            sheen = np.clip(1 - np.abs(hgt - 0.66) / 0.2, 0, 1) * 0.8
            put(out, bm & ~belly, B_, tone + plate * 0.75 + sheen + pmot * 0.35 + pdet * 0.15 + 0.15, 0.55)
            put(out, mid, B_, tone - 1.5, 0.5)
            put(out, belly, Bl, tone + 0.2, 0.6)
            put(out, fm, Bl, tone * 0.6 + ray * 0.6 + 0.2, 0.55)
            put(out, fm & (np.char.startswith(sub, 'dorsal')) & (T['Y'] % 5 == 0), B_, tone, 0.4)
        elif k in ('funa', 'magoi'):
            # countershaded: the back dark olive (funa) or bronze-black (magoi), the flanks brassy, the belly cream; each
            # scale's pocket dark so the flank reads as a net of scales
            B_, C_ = ramp_hex(PAL[k]), ramp_hex(PAL['cream'])
            shade = (hgc - 0.55) * -3.2 + n3 * 0.6
            belly = bm & (hgc < 0.17 + jg * 6 + n3 * 0.08) & (znc > 0.14) & (znc < 0.86)
            put(out, bm & ~belly, B_, tone + scl * 1.1 + shade + 0.2 + pdet * 0.1, 0.55)
            put(out, belly, C_, tone + scl * 0.7 - 0.5, 0.5)
            put(out, fm, B_, tone * 0.6 + ray * 0.6 - 0.6, 0.5)
        elif k == 'ugui':
            # olive-brown back, bright silver flanks with a dusky band along the side, a white belly, the fins faintly yellow
            O_, S_, C_ = ramp_hex(PAL['olive']), ramp_hex(PAL['silver']), ramp_hex(PAL['cream'])
            back = bm & (hgc > 0.72 + n3 * 0.1 + jg * 4)
            band = bm & ~back & (np.abs(hgc - 0.58 + n3 * 0.04) < 0.05) & (znc > 0.04) & (znc < 0.76)
            belly = bm & (hgc < 0.2 + jg * 5) & (znc > 0.12)
            put(out, bm & ~back & ~belly, S_, tone + scl * 1.0 + (0.4 - hgc) * 2.4 + 0.3, 0.55)
            put(out, band, S_, tone + scl * 0.8 - 1.6, 0.5)
            put(out, back, O_, tone + scl * 0.9 + 0.2, 0.55)
            put(out, belly, C_, tone + scl * 0.6 + 0.6, 0.6)
            put(out, fm, C_, tone * 0.6 + ray * 0.6 - 1.4, 0.5)
        elif k == 'oikawa':
            # the breeding male: blue-green bars down a pink-silver flank, a dark head with red cheeks, the long anal and
            # the pelvic fins salmon red, the dorsal and tail greenish
            Pk, Tl, Fr, O_ = ramp_hex(PAL['pink']), ramp_hex(PAL['teal']), ramp_hex(PAL['finred']), ramp_hex(PAL['olive'])
            bar = bm & (np.sin(znc * np.pi * 10.5 + n3 * 1.6 + 0.4) > 0.1 - hgc * 0.3) & (hgc > 0.24 + n3 * 0.1) & (znc > 0.1) & (znc < 0.78)
            back = bm & (hgc > 0.84 + jg * 4) & ~headm
            put(out, bm, Pk, tone + scl * 1.0 + (0.45 - hgc) * 1.6 + 0.2, 0.55)
            put(out, bar, Tl, tone + scl * 0.8 + 0.2, 0.55)
            put(out, back, O_, tone + scl * 0.8 + 0.1, 0.55)
            cheek = headm & (hgt < 0.6) & (z < Sp['gill'] + L * 0.1)
            put(out, cheek, Fr, tone + scl * 0.4 + 0.5, 0.55)
            put(out, headm & (hgt >= 0.6), O_, tone - 0.4, 0.5)
            red = fm & (np.char.startswith(sub, 'anal') | np.char.startswith(sub, 'pelv') | np.char.startswith(sub, 'pect'))
            put(out, fm & ~red, Tl, tone * 0.6 + ray * 0.6 + 0.8, 0.55)
            put(out, red, Fr, tone * 0.6 + ray * 0.6 + 0.4, 0.55)
        elif k == 'namazu':
            # olive-brown, mottled with darker blotches (bold and soft-edged on the back and flanks), a pale grey belly
            # and throat, the fins the body's colour with dusky edges
            N_, Nb = ramp_hex(PAL['namazu']), ramp_hex(PAL['nbelly'])
            blot = vnoise3(x / L * 9, y / L * 9, z / L * 7, 31) + vnoise3(x / L * 22, y / L * 22, z / L * 18, 37) * 0.45
            belly = bm & (hgt < 0.22 + jg * 4 + n3 * 0.12)
            put(out, bm & ~belly, N_, tone + scl + (hgt - 0.5) * -1.2 - np.where(blot > 0.82, 1.6, np.where(blot > 0.7, 0.7, 0.0)) + 0.4, 0.55)
            put(out, belly, Nb, tone + scl * 0.6 - 0.6, 0.5)
            fe = np.where(along, T['vf'], np.where(tailm, np.clip((-z - 0.18) / 0.035, 0, 1), np.clip(np.abs(y - (top + bot) / 2) / 0.05, 0, 1)))
            put(out, fm, N_, tone * 0.6 + ray * 0.5 + 0.6 - fe * 1.4 - np.where(blot > 0.8, 1.0, 0.0), 0.55)
        elif k == 'dojo':
            # yellow-olive brown, finely speckled darker (small irregular dots), a dark spot at the tail's root, the belly
            # pale; the fins clear brown with rows of spots on the rays
            D_, C_ = ramp_hex(PAL['dojo']), ramp_hex(PAL['cream'])
            sp_ = vnoise3(x / L * 70, y / L * 70, z / L * 60, 41)
            belly = bm & (hgt < 0.3 + jg * 6)
            put(out, bm & ~belly, D_, tone + scl + (hgt - 0.5) * -1.4 - np.where(sp_ > 0.68, 1.8, 0.0) + 0.3, 0.55)
            put(out, belly, C_, tone + scl * 0.5 + 0.2, 0.6)
            root = bm & (np.hypot(z - st[0][0] - 0.002, (y - 0.002) * 1.3) < 0.0028)
            put(out, root, D_, tone - 3.0, 0.5)
            put(out, fm, D_, tone * 0.6 + ray * 0.5 + 0.9 - np.where((sp_ > 0.6) & (ray < 0), 1.8, 0.0), 0.55)
        elif k == 'kuromedaka':
            # the wild black medaka: olive grey-brown, a dark line down the middle of the back and another along each flank,
            # the belly silvery white, the fins clear grey
            K_, S_ = ramp_hex(PAL['kuro']), ramp_hex(PAL['silver'])
            put(out, bm, K_, tone + scl * 0.9 + (0.5 - hgt) * 1.4 + 0.2, 0.55)
            belly = bm & (hgc < 0.32 + jg * 6) & (znc > 0.2) & (znc < 0.82)
            put(out, belly, S_, tone + scl * 0.6 + 0.9, 0.6)
            put(out, bm & (hgt > 0.9) & (ax < 0.0006) & (zn < 0.7), K_, tone - 2.4, 0.5)
            put(out, bm & (np.abs(hgt - 0.5) < 0.05) & (zn > 0.08) & (zn < 0.62), K_, tone - 1.6, 0.5)
            put(out, fm, K_, tone * 0.6 + ray * 0.5 + 1.2, 0.55)
        # barbels
        bb = ok & km & np.char.startswith(sub, 'barbel')
        BAR = ramp_hex({'catfish': PAL['belly'], 'namazu': PAL['namazu'], 'dojo': PAL['dojo'], 'magoi': PAL['cream']}.get(k, PAL['white']))
        put(out, bb, BAR, tone * 0.6 + 0.1, 0.55)
        # the face: the gill cover's edge, a small mouth, the eye's ring
        gl = Sp['gill']
        gc = bm & (np.abs(z - gl - L * 0.05 * np.cos((hgt - 0.5) * 2.6)) < L * 0.006) & (hgt > 0.12) & (hgt < 0.86)
        out[gc] = out[gc] * 0.72
        mz, my = Sp['mouth']
        mw = Sp.get('mouthw', 1.6)
        mo = km & ok & (np.hypot(ax / mw, y - my) < L * 0.018) & (z > mz - L * 0.025) & (N[..., 2] > 0.3)
        out[mo] = np.minimum(out[mo], hx('#3a2422'))
        mi = km & ok & (np.hypot(ax / (mw * 1.2), y - my) < L * 0.009) & (z > mz - L * 0.02) & (N[..., 2] > 0.3)
        out[mi] = hx('#2a1616')
        e = eyes[k]
        c = np.array(e['c']); c[1] -= oys[k]
        # the orbit: the skin round the eye a step darker (the eye sits in its socket)
        sock = bm & (np.hypot(ax - abs(c[0]), np.hypot(y - c[1], z - c[2])) < e['w'] * (1.45 if set_name == 'koi' else 1.22))
        out[sock] = out[sock] * 0.82
        # the eye: a detailed painted eye on its plate (blockyface.paint_eye: the species' iris, the round pupil, the dark
        # margin, one small hard highlight)
        paint_eye(out, T, tname, e, EYES['koi' if set_name == 'koi' else k], names=(k + '.eye_l', k + '.eye_r'), skin=bm, seed=3 + len(k))
    return to_u8(out)


# ------------------------------------------------------------------ build
def build(set_name, view=False):
    species = SETS[set_name]
    M = Model()
    eyes = {}
    for i, (k, Sp) in enumerate(species):
        eyes[k] = crayfish_tubes(M, k, i * GAP) if Sp.get('crayfish') else fish_tubes(M, k, Sp, i * GAP)
    kinds = [k for k, _ in species]
    dens, atlas = {'koi': (2000, (2048, 1024)), 'tank': (4800, (1024, 1024)), 'river': (3300, (2048, 2048))}[set_name]
    G = M.build(atlas=atlas, dens=dens, parts=kinds)
    tex = paint_set(G, set_name, species, eyes)
    P = G['P'].copy()
    part = G['part']
    swim = np.zeros(len(P), np.float32)
    ranges = {}
    F = G['F']
    order = np.argsort(part[F[:, 0]], kind='stable')
    F = F[order]
    fk = part[F[:, 0]]
    for i, (k, Sp) in enumerate(species):
        m = part == i
        P[m, 1] -= i * GAP
        zh = Sp['body'][-1][0] + Sp['head']
        zt = min(Sp['tail']['zt'])
        swim[m] = 0.0 if Sp.get('crayfish') else np.clip((zh - P[m, 2]) / (zh - zt), 0, 1)
        idx = np.where(fk == i)[0]
        ranges[k] = [int(idx[0]) * 3, int(len(idx)) * 3]
        mn, mx = P[m].min(0), P[m].max(0)
        ranges[k] += [[round(float(a), 4) for a in mn], [round(float(a), 4) for a in mx]]
        print(k, 'tris', len(idx), 'size %.3f x %.3f x %.3f m' % tuple(mx - mn))
    png = io.BytesIO(); Image.fromarray(tex).save(png, 'PNG', optimize=True)
    os.makedirs(OUT, exist_ok=True)
    write_glb(os.path.join(OUT, f'fish_{set_name}.glb'), P, G['N'], G['UV'], F, png.getvalue(), name='fish_' + set_name, rough=0.42,
              extra={'_SWIM': (swim[:, None], 'SCALAR')},
              extras={'species': ranges, 'source': 'blocky low-poly build (art/lowpix/animals/blocky_fish.py)', 'tris': int(len(F))})
    print(set_name, 'tris', len(F), 'png', png.tell())
    if view: review(set_name, G, tex, P, F, species)
    return G, tex


def review(set_name, G, tex, P, F, species):
    from view3 import render, sheet
    os.makedirs(ART, exist_ok=True)
    t = tex.astype(np.float32)
    tiles = []
    part = G['part']
    for i, (k, Sp) in enumerate(species):
        keep = part[F[:, 0]] == i
        Fi = F[keep]
        Pi = P[np.unique(Fi)]
        fr = (Pi.min(0), Pi.max(0))
        tiles.append((render(P, Fi, G['UV'], t, yaw=np.pi / 2, pitch=0.1, frame=fr), k + ' side'))
        tiles.append((render(P, Fi, G['UV'], t, yaw=0.7, pitch=0.6, frame=fr), k + ' 3/4 above'))
    tiles.append((Image.fromarray(tex).resize((400, 400), Image.NEAREST), 'atlas'))
    sheet(tiles, 4).save(os.path.join(ART, f'fish_{set_name}.png'))


if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if not x.startswith('--')] or ['koi', 'tank', 'river']
    for k in a: build(k, view='--view' in sys.argv)
