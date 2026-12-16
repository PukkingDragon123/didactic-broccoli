"""Mikawa-ya's stock packaging, modelled once per template (art/lowpix/world/made/mk_goods_spec.py TEMPLATES): a pillow
snack bag with crimped seals, a cup noodle with its rolled lip, foil lid and pull tab, a PET bottle (ribbed cap, neck ring,
shoulder, grip ribs, petaloid foot), a drink can (domed base, necked top, rolled rim, lid and tab), a food tin (double
seams, beads, ring pull), a gable-top carton (folded ends, sealed fin), a tuck-end box (thumb notch, the flap behind
it), a tray of ten eggs under its paper band, a gusseted rice sack with a die-cut handle, a laundry jug (moulded
handle, measuring cap), a blister card (euro slot, clear bubble), a magazine and a folded newspaper.
Each glb holds two meshes, LOD0 (material 'lod0') and LOD1 ('lod1'), at the template's nominal size (m), bottom centre
at the origin, front = Blender -y = game +z. Their UVs cover one product label rect (fractions per REGIONS, v down from
the rect's top, flipped for glTF): src/world/mikawayaGoods.js moves them onto each product's rect in the goods atlas
(public/img/print/mkgoods.webp, tools/bake-mkgoods.py) per instance.
    tools/blender.sh art/lowpix/world/made/mk_goods.py -- <out dir> [template ...]"""
import bpy, bmesh, sys, os, math, random
from mathutils import Vector, Matrix
H = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, H)
from mk_goods_spec import TEMPLATES

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = args[0] if args else os.path.join(H, '..', '..', '..', '..', 'public', 'models', 'made')
ONLY = args[1:]
TAU = 2 * math.pi


class Mesh:
    """A bmesh with a UV layer; UVs given as (u, v) fractions of a template region, v down."""
    def __init__(self, t):
        self.t = t; self.bm = bmesh.new(); self.uv = self.bm.loops.layers.uv.new(); self.R = TEMPLATES[t]['regions']
    def V(self, co): return self.bm.verts.new(co)
    def ruv(self, reg, fu, fv):
        x, y, w, h = self.R[reg]
        return (x + min(1, max(0, fu)) * w, 1 - (y + min(1, max(0, fv)) * h))
    def face(self, vs, uvs, smooth=True):
        try: f = self.bm.faces.new(vs)
        except ValueError: return None
        for l, u in zip(f.loops, uvs): l[self.uv].uv = u
        f.smooth = smooth
        return f
    def lathe(self, prof, n, wrap='wrap', disc=None, u0=0.0, u1=1.0, sharp=()):
        """Surface of revolution round z. prof: [(r, z, fv, mode)]: mode 'w' / 's' (the band below wraps the region `wrap`
        at row fv), 'd' (the band below is planar on the `disc` region). Seam at the back (+y), the region's horizontal
        middle on the front (-y)."""
        fd = [j for j, e in enumerate(prof) if e[3] == 'd']
        rmax = max(e[0] for e in prof[fd[0] - 1:]) if fd else 1  # the disc's rim: the ring before its first band
        rings = []
        for r, z, fv, m in prof:
            if r < 1e-6: rings.append([self.V((0, 0, z))])
            else: rings.append([self.V((r * math.cos(math.pi / 2 + TAU * k / n), r * math.sin(math.pi / 2 + TAU * k / n), z)) for k in range(n)])
        def duv(v):
            x, y = v.co.x, v.co.y
            return self.ruv(disc, 0.5 + x / (2 * rmax), 0.5 - y / (2 * rmax))
        for j in range(1, len(prof)):
            A, B = rings[j - 1], rings[j]
            fa, fb = prof[j - 1][2], prof[j][2]
            mode = prof[j][3]
            for k in range(n):
                a0, a1 = A[k % len(A)], A[(k + 1) % len(A)]
                b0, b1 = B[k % len(B)], B[(k + 1) % len(B)]
                ua, ub = u0 + (u1 - u0) * k / n, u0 + (u1 - u0) * (k + 1) / n
                if len(A) == 1:
                    vs = [a0, b1, b0]
                    uvs = [duv(a0), duv(b1), duv(b0)] if mode == 'd' else [self.ruv(wrap, (ua + ub) / 2, fa), self.ruv(wrap, ub, fb), self.ruv(wrap, ua, fb)]
                elif len(B) == 1:
                    vs = [a0, a1, b0]
                    uvs = [duv(a0), duv(a1), duv(b0)] if mode == 'd' else [self.ruv(wrap, ua, fa), self.ruv(wrap, ub, fa), self.ruv(wrap, (ua + ub) / 2, fb)]
                else:
                    vs = [a0, a1, b1, b0]
                    uvs = [duv(a0), duv(a1), duv(b1), duv(b0)] if mode == 'd' else [self.ruv(wrap, ua, fa), self.ruv(wrap, ub, fa), self.ruv(wrap, ub, fb), self.ruv(wrap, ua, fb)]
                self.face(vs, uvs, smooth=mode != 'd')
        self.bm.verts.ensure_lookup_table()
        for j in sharp:  # hard edges round ring j (rims, seams)
            ring = rings[j]
            for k in range(len(ring)):
                e = self.bm.edges.get((ring[k], ring[(k + 1) % len(ring)]))
                if e: e.smooth = False
        return rings
    def quad_uv(self, pts, reg, uvf, smooth=False):
        """A polygon whose UVs come from uvf(co) -> (fu, fv) in region reg."""
        vs = [p if isinstance(p, bmesh.types.BMVert) else self.V(p) for p in pts]
        return self.face(vs, [self.ruv(reg, *uvf(v.co)) for v in vs], smooth)


OUTWARD = {'bag', 'box', 'mag', 'gable'}


def to_object(m, name, mat):
    bmesh.ops.recalc_face_normals(m.bm, faces=m.bm.faces)
    if m.t == 'news':  # (a flat sheet: the recalc can guess its single top quad upside down)
        for f in m.bm.faces:
            if f.calc_center_median().z > 0.004 and f.normal.z < -0.5: f.normal_flip()
    if m.t in OUTWARD:  # (closed, nearly convex packs the recalc turned inside out: every clearly inward face outward;
        # thin fins and crimps, square to the way out, are left as they are)
        c = sum((v.co for v in m.bm.verts), Vector()) / len(m.bm.verts)
        for f in m.bm.faces:
            d = f.calc_center_median() - c
            if d.length > 1e-6 and f.normal.dot(d) < -0.2 * d.length: f.normal_flip()
    me = bpy.data.meshes.new(name); m.bm.to_mesh(me); m.bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    mt = bpy.data.materials.get(mat) or bpy.data.materials.new(mat)
    o.data.materials.append(mt)
    return o


def rbox(m, x0, x1, y0, y1, z0, z1, uvf, smooth=False):
    """An axis box; uvf(face_name, co) -> (region, fu, fv)."""
    P = {
        'front': [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)],
        'back': [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)],
        'right': [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)],
        'left': [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)],
        'top': [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)],
        'bottom': [(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)],
    }
    for k, pts in P.items():
        if uvf(k, None) is None: continue
        vs = [m.V(p) for p in pts]
        m.face(vs, [m.ruv(*uvf(k, Vector(p))) for p in pts], smooth)


# ================================================================== the templates
def bag(lod):
    W, Hh, D = TEMPLATES['bag']['size']
    m = Mesh('bag'); rnd = random.Random(7)
    c = 0.075
    T = [0, c * 0.5, c, c + 0.05, 0.22, 0.38, 0.54, 0.7, 0.84, 1 - c - 0.05, 1 - c, 1 - c * 0.5, 1] if lod == 0 else [0, c, 0.5, 1 - c, 1]
    U = [i / 6 for i in range(7)] if lod == 0 else [0, 0.5, 1]
    def s(t): return 0.0 if t <= c or t >= 1 - c else math.sin(math.pi * (t - c) / (1 - 2 * c)) ** 0.55
    def b(u, t): return (1 - abs(2 * u - 1) ** 3) ** 0.6 * s(t)
    for side in (-1, 1):  # front (-y) and back (+y)
        G = []
        for j, t in enumerate(T):
            row = []
            for i, u in enumerate(U):
                bb = b(u, t)
                x = (u - 0.5) * W * (1 - 0.06 * s(t) * (1 - abs(2 * u - 1)))
                y = side * D / 2 * bb
                z = t * Hh
                if lod == 0 and 0 < i < len(U) - 1 and 0 < j < len(T) - 1:  # wrinkles in the film
                    y += side * rnd.uniform(-1, 1) * 0.0016 * bb; z += rnd.uniform(-1, 1) * 0.002 * s(t)
                    x += rnd.uniform(-1, 1) * 0.0015 * bb
                row.append(m.V((x, y, z)))
            G.append(row)
        reg = 'front' if side < 0 else 'back'
        for j in range(len(T) - 1):
            for i in range(len(U) - 1):
                a, bq, cq, d = G[j][i], G[j][i + 1], G[j + 1][i + 1], G[j + 1][i]
                fu = lambda u: u if side < 0 else 1 - u
                uvs = [m.ruv(reg, fu(U[i]), 1 - T[j]), m.ruv(reg, fu(U[i + 1]), 1 - T[j]), m.ruv(reg, fu(U[i + 1]), 1 - T[j + 1]), m.ruv(reg, fu(U[i]), 1 - T[j + 1])]
                if side < 0: m.face([a, bq, cq, d], uvs)
                else: m.face([d, cq, bq, a], uvs[::-1])
    bmesh.ops.remove_doubles(m.bm, verts=m.bm.verts, dist=1e-5)
    return m


def cup(lod):
    n = 14 if lod == 0 else 8
    m = Mesh('cup')
    if lod == 0:
        prof = [(0, 0.007, 1, 'w'), (0.03, 0.007, 1, 'w'), (0.032, 0.0, 1, 'w'), (0.0345, 0.0015, 0.98, 'w'), (0.035, 0.006, 0.94, 'w'),
                (0.0405, 0.05, 0.52, 'w'), (0.0462, 0.095, 0.1, 'w'), (0.0488, 0.0975, 0.07, 'w'), (0.049, 0.1015, 0.03, 'w'), (0.0472, 0.1035, 0.0, 'w'),
                (0.0468, 0.1037, 0, 's'), (0.03, 0.1048, 0, 'd'), (0, 0.1052, 0, 'd')]
        sharp = (7, 9)
    else:
        prof = [(0, 0.004, 1, 'w'), (0.035, 0.004, 0.94, 'w'), (0.0462, 0.095, 0.1, 'w'), (0.049, 0.101, 0.02, 'w'), (0.0468, 0.1037, 0, 's'), (0, 0.105, 0, 'd')]
        sharp = (3,)
    m.lathe(prof, n, 'wall', 'lid', sharp=sharp)
    # the pull tab folded up over the lip at the front
    ty, tw = -0.0468, 0.011
    pts = [(-tw, ty + 0.004, 0.1039), (tw, ty + 0.004, 0.1039), (tw * 0.85, ty - 0.012, 0.1048), (0, ty - 0.0145, 0.1052), (-tw * 0.85, ty - 0.012, 0.1048)]
    uvf = lambda co: (0.5 + co.x / (2.4 * tw), (ty + 0.004 - co.y) / 0.02)
    m.quad_uv(pts, 'tab', uvf)
    m.quad_uv([(x, y, z - 0.0006) for x, y, z in reversed(pts)], 'tab', uvf)
    return m


def pet(lod):
    n = 12 if lod == 0 else 7
    m = Mesh('pet')
    def fv(z):  # rows: cap 0..0.08, shoulder 0.08..0.24, label 0.24..0.76, lower body 0.76..0.92, foot 0.92..1
        for z0, z1, v0, v1 in ((0.187, 0.2055, 0.08, 0.0), (0.135, 0.187, 0.24, 0.08), (0.055, 0.135, 0.76, 0.24), (0.018, 0.055, 0.92, 0.76), (0.0, 0.018, 1.0, 0.92)):
            if z0 <= z <= z1: return v0 + (v1 - v0) * (z - z0) / (z1 - z0)
        return 1.0
    if lod == 0:
        P = [(0, 0.004), (0.012, 0.0), (0.026, 0.0015), (0.031, 0.008), (0.033, 0.018), (0.033, 0.044), (0.0314, 0.0475), (0.033, 0.051),
             (0.033, 0.095), (0.033, 0.135), (0.0316, 0.1385), (0.033, 0.142), (0.032, 0.152), (0.027, 0.166), (0.019, 0.1765), (0.0135, 0.181),
             (0.0135, 0.1822), (0.0163, 0.1832), (0.0163, 0.1856), (0.0128, 0.1866), (0.0147, 0.1872), (0.0149, 0.2035), (0.0136, 0.2055), (0, 0.2058)]
        sharp = (5, 7, 10, 17, 18, 20, 21)
    else:
        P = [(0, 0.003), (0.031, 0.005), (0.033, 0.018), (0.033, 0.135), (0.03, 0.158), (0.0135, 0.181), (0.0148, 0.187), (0.0148, 0.205), (0, 0.2058)]
        sharp = (6,)
    m.lathe([(r, z, fv(z), 'w') for r, z in P], n, 'wrap', sharp=sharp)
    return m


def can(lod):
    n = 14 if lod == 0 else 7
    m = Mesh('can')
    def fv(z):
        if z >= 0.104: return max(0.0, 0.12 * (0.122 - z) / 0.018)
        if z >= 0.009: return 0.12 + 0.78 * (0.104 - z) / 0.095
        return 0.9 + 0.1 * (0.009 - z) / 0.009
    if lod == 0:
        P = [(0, 0.009, 'w'), (0.018, 0.0035, 'w'), (0.0265, 0.0, 'w'), (0.0312, 0.003, 'w'), (0.033, 0.009, 'w'), (0.033, 0.06, 'w'), (0.033, 0.104, 'w'),
             (0.0305, 0.113, 'w'), (0.0283, 0.1185, 'w'), (0.0288, 0.1205, 'w'), (0.0284, 0.1221, 'w'), (0.0268, 0.1222, 'w'), (0.0261, 0.1185, 'w'),
             (0.0255, 0.118, 's'), (0, 0.118, 'd')]
        sharp = (4, 6, 9, 11, 13)
    else:
        P = [(0, 0.004, 'w'), (0.033, 0.009, 'w'), (0.033, 0.104, 'w'), (0.0283, 0.1185, 'w'), (0.0285, 0.122, 'w'), (0.0255, 0.118, 's'), (0, 0.118, 'd')]
        sharp = (2, 4)
    m.lathe([(r, z, fv(z), md) for r, z, md in P], n, 'wrap', 'lid', sharp=sharp)
    # the tab: a pressed plate over the lid, its rivet, the finger hole end toward the back
    tz = 0.1186
    pts = [(-0.0065, -0.012, tz), (0.0065, -0.012, tz), (0.0072, 0.006, tz + 0.0008), (0.004, 0.0125, tz + 0.001), (-0.004, 0.0125, tz + 0.001), (-0.0072, 0.006, tz + 0.0008)]
    uvf = lambda co: (0.5 + co.x / 0.0552, 0.5 - co.y / 0.0552)
    m.quad_uv(pts, 'lid', uvf)
    m.quad_uv([(x, y, z - 0.0004) for x, y, z in reversed(pts)], 'lid', uvf)
    return m


def tin(lod):
    n = 14 if lod == 0 else 8
    m = Mesh('tin')
    def fv(z):
        if z >= 0.041: return 0.14 * (0.048 - z) / 0.007
        if z >= 0.007: return 0.14 + 0.72 * (0.041 - z) / 0.034
        return 0.86 + 0.14 * (0.007 - z) / 0.007
    if lod == 0:
        P = [(0, 0.003, 'w'), (0.036, 0.003, 'w'), (0.0425, 0.0, 'w'), (0.0436, 0.0022, 'w'), (0.0436, 0.006, 'w'), (0.0425, 0.007, 'w'), (0.0425, 0.016, 'w'),
             (0.0417, 0.018, 'w'), (0.0425, 0.02, 'w'), (0.0425, 0.028, 'w'), (0.0417, 0.03, 'w'), (0.0425, 0.032, 'w'), (0.0425, 0.041, 'w'),
             (0.0436, 0.042, 'w'), (0.0436, 0.0468, 'w'), (0.0421, 0.048, 'w'), (0.0405, 0.0455, 'w'), (0.0392, 0.0452, 's'), (0, 0.0452, 'd')]
        sharp = (3, 4, 13, 14, 15, 17)
    else:
        P = [(0, 0.0, 'w'), (0.0436, 0.002, 'w'), (0.0425, 0.007, 'w'), (0.0425, 0.041, 'w'), (0.0436, 0.047, 'w'), (0.0392, 0.0452, 's'), (0, 0.0452, 'd')]
        sharp = (4,)
    m.lathe([(r, z, fv(z), md) for r, z, md in P], n, 'wrap', 'lid', sharp=sharp)
    if lod == 0:  # the ring pull lying on the lid, hinged on its rivet
        cx, cy, z, R0, R1 = 0.0, -0.016, 0.0458, 0.0085, 0.0058
        ring = [(cx + R * math.cos(TAU * k / 10), cy + R * math.sin(TAU * k / 10)) for R in (R0, R1) for k in range(10)]
        vo = [m.V((x, y, z)) for x, y in ring[:10]]; vi = [m.V((x, y, z + 0.0004)) for x, y in ring[10:]]
        uvf = lambda co: (0.5 + co.x / 0.0784, 0.5 - co.y / 0.0784)
        for k in range(10):
            vs = [vo[k], vo[(k + 1) % 10], vi[(k + 1) % 10], vi[k]]
            m.face(vs, [m.ruv('lid', *uvf(v.co)) for v in vs], False)
        pts = [(-0.004, -0.008, z), (0.004, -0.008, z), (0.0035, 0.002, z), (-0.0035, 0.002, z)]
        m.quad_uv(pts, 'lid', uvf)
    return m


def gable(lod):
    w, Ht, d = TEMPLATES['gable']['size']
    Hb, Hr, fin = 0.19, 0.223, 0.012
    m = Mesh('gable')
    x0, x1, y0, y1 = -w / 2, w / 2, -d / 2, d / 2
    def side(reg, pts, a, b):  # pts on a body face, (a(co), b(co)) -> fractions
        m.quad_uv(pts, reg, lambda co: (a(co), b(co)))
    vz = lambda co: 1 - co.z / Hb
    # the body: on LOD0 in four bands, bellied out by the milk inside (1.3 mm at the middle, square at the base and the folds)
    Z, O = ([0, 0.1 * Hb, 0.45 * Hb, 0.8 * Hb, Hb], [0, 0.0007, 0.0013, 0.0007, 0]) if lod == 0 else ([0, Hb], [0, 0])
    P = lambda sx, sy, z, o: (sx * (w / 2 + o), sy * (d / 2 + o), z)
    for za, zb, oa, ob in zip(Z, Z[1:], O, O[1:]):
        side('front', [P(-1, -1, za, oa), P(1, -1, za, oa), P(1, -1, zb, ob), P(-1, -1, zb, ob)], lambda co: (co.x - x0) / w, vz)
        side('right', [P(1, -1, za, oa), P(1, 1, za, oa), P(1, 1, zb, ob), P(1, -1, zb, ob)], lambda co: (co.y - y0) / d, vz)
        side('back', [P(1, 1, za, oa), P(-1, 1, za, oa), P(-1, 1, zb, ob), P(1, 1, zb, ob)], lambda co: (x1 - co.x) / w, vz)
        side('left', [P(-1, 1, za, oa), P(-1, -1, za, oa), P(-1, -1, zb, ob), P(-1, 1, zb, ob)], lambda co: (y1 - co.y) / d, vz)
    side('base', [(x0, y1, 0), (x1, y1, 0), (x1, y0, 0), (x0, y0, 0)], lambda co: (co.x - x0) / w, lambda co: (co.y - y0) / d)
    rv = lambda co: 1 - (co.z - Hb) / (Hr - Hb)
    side('roof_f', [(x0, y0, Hb), (x1, y0, Hb), (x1, -0.0016, Hr), (x0, -0.0016, Hr)], lambda co: (co.x - x0) / w, rv)
    side('roof_b', [(x1, y1, Hb), (x0, y1, Hb), (x0, 0.0016, Hr), (x1, 0.0016, Hr)], lambda co: (x1 - co.x) / w, rv)
    for sx, reg in ((1, 'end_r'), (-1, 'end_l')):  # the folded-in ends: an inward V under the ridge
        x = sx * w / 2
        A, B, C, M = (x, sx * y0, Hb), (x, sx * y1, Hb), (x, 0.0, Hr), (x - sx * 0.011, 0.0, Hb + 0.013)
        uvf = lambda co, sx=sx: (0.5 + sx * co.y / d, rv(co))
        if lod == 0:
            m.quad_uv([A, M, C], reg, uvf); m.quad_uv([M, B, C], reg, uvf); m.quad_uv([A, B, M], reg, uvf)
        else: m.quad_uv([A, B, C], reg, uvf)
    # the sealed fin along the ridge
    fz0, fz1 = Hr - 0.0005, Hr + fin
    for pts in ([(x0, -0.0016, fz0), (x1, -0.0016, fz0), (x1, -0.0016, fz1), (x0, -0.0016, fz1)], [(x1, 0.0016, fz0), (x0, 0.0016, fz0), (x0, 0.0016, fz1), (x1, 0.0016, fz1)],
                [(x0, -0.0016, fz1), (x1, -0.0016, fz1), (x1, 0.0016, fz1), (x0, 0.0016, fz1)]):
        m.quad_uv(pts, 'fin', lambda co: ((co.x - x0) / w, 1 - (co.z - fz0) / fin))
    return m


def box(lod):
    w, h, d = TEMPLATES['box']['size']
    m = Mesh('box')
    x0, x1, y0, y1 = -w / 2, w / 2, -d / 2, d / 2
    fu, fv = lambda co: (co.x - x0) / w, lambda co: 1 - co.z / h
    if lod == 0:  # the front with its thumb notch (a half-round cut in the top edge), the tuck flap behind it
        nr, nw = 0.009, 0.012
        notch = [(nw * math.cos(math.pi * k / 6), h - nr * math.sin(math.pi * k / 6)) for k in range(7)]
        pts = [(x0, y0, 0), (x1, y0, 0), (x1, y0, h)] + [(x, y0, z) for x, z in notch] + [(x0, y0, h)]
        m.quad_uv(pts, 'front', lambda co: (fu(co), fv(co)))
        fl = [(-nw, y0 + 0.0012, h - nr - 0.002), (nw, y0 + 0.0012, h - nr - 0.002), (nw, y0 + 0.0012, h), (-nw, y0 + 0.0012, h)]
        m.quad_uv(fl, 'flap', lambda co: ((co.x + nw) / (2 * nw), 1 - (co.z - (h - nr - 0.002)) / (nr + 0.002)))
        # the notch's cut edge (the card's thickness)
        for k in range(6):
            (xa, za), (xb, zb) = notch[k], notch[k + 1]
            m.quad_uv([(xb, y0, zb), (xa, y0, za), (xa, y0 + 0.0012, za), (xb, y0 + 0.0012, zb)], 'flap', lambda co: (0.5, 0.95))
    else: m.quad_uv([(x0, y0, 0), (x1, y0, 0), (x1, y0, h), (x0, y0, h)], 'front', lambda co: (fu(co), fv(co)))
    m.quad_uv([(x1, y1, 0), (x0, y1, 0), (x0, y1, h), (x1, y1, h)], 'back', lambda co: (1 - fu(co), fv(co)))
    m.quad_uv([(x1, y0, 0), (x1, y1, 0), (x1, y1, h), (x1, y0, h)], 'right', lambda co: ((co.y - y0) / d, fv(co)))
    m.quad_uv([(x0, y1, 0), (x0, y0, 0), (x0, y0, h), (x0, y1, h)], 'left', lambda co: ((y1 - co.y) / d, fv(co)))
    m.quad_uv([(x0, y1, 0), (x1, y1, 0), (x1, y0, 0), (x0, y0, 0)], 'bottom', lambda co: (fu(co), (co.y - y0) / d))
    if lod == 0:
        # the closure panel hinged at the back, sprung up 2.5 mm at the front where its tab tucks in; the dust flaps'
        # card edges in the two side gaps; the rounded fold down into the tuck along the front
        up = 0.0025
        tv = lambda co: 1 - (co.y - y0) / d
        m.quad_uv([(x0, y0, h + up), (x1, y0, h + up), (x1, y1, h), (x0, y1, h)], 'top', lambda co: (fu(co), tv(co)))
        for x in (x0, x1):
            m.quad_uv([(x, y0, h), (x, y0, h + up), (x, y1, h)], 'flap', lambda co: (0.5, 0.6))
        m.quad_uv([(x0, y0 - 0.0006, h + up * 0.45), (x1, y0 - 0.0006, h + up * 0.45), (x1, y0, h + up), (x0, y0, h + up)], 'top', lambda co: (fu(co), 0.995))
        m.quad_uv([(x0, y0, h), (x1, y0, h), (x1, y0 - 0.0006, h + up * 0.45), (x0, y0 - 0.0006, h + up * 0.45)], 'flap', lambda co: (0.5, 0.9))
        # the glued joint down the back by the right edge: the flap's edge stands 0.6 mm proud of the panel
        ja, jb, t = x1 - 0.016, x1 - 0.002, 0.0006
        m.quad_uv([(jb, y1 + t, 0.002), (ja, y1 + t, 0.002), (ja, y1 + t, h - 0.002), (jb, y1 + t, h - 0.002)], 'back', lambda co: (1 - fu(co), fv(co)))
        m.quad_uv([(ja, y1 + t, 0.002), (ja, y1, 0.002), (ja, y1, h - 0.002), (ja, y1 + t, h - 0.002)], 'back', lambda co: (1 - fu(co), fv(co)))
    else: m.quad_uv([(x0, y0, h), (x1, y0, h), (x1, y1, h), (x0, y1, h)], 'top', lambda co: (fu(co), 1 - (co.y - y0) / d))
    return m


def eggs(lod):
    W, Hh, D = TEMPLATES['eggs']['size']
    m = Mesh('eggs')
    zf = 0.03  # the flange
    # the tray under the flange (clear plastic over the egg bottoms)
    rbox(m, -W / 2 + 0.006, W / 2 - 0.006, -D / 2 + 0.006, D / 2 - 0.006, 0.0, zf - 0.002,
         lambda k, co: None if k == 'top' else ('flange', 0.5 if co is None else (co.x + W / 2) / W, 0.6 if co is None else 0.3 + 0.7 * (1 - co.z / zf) if k != 'bottom' else 0.95))
    rbox(m, -W / 2, W / 2, -D / 2, D / 2, zf - 0.002, zf, lambda k, co: ('flange', 0.5 if co is None else 0.08 + 0.84 * (co.x + W / 2) / W, 0.1 if co is None else 0.1 + 0.15 * (co.y + D / 2) / D))
    # ten eggs standing in two rows, their tops above the flange
    n, rings = (8, [(0.0205, 0.0), (0.0195, 0.012), (0.016, 0.024), (0.009, 0.033), (0, 0.037)]) if lod == 0 else (5, [(0.0205, 0.0), (0.012, 0.028), (0, 0.037)])
    for i in range(5):
        for j in range(2):
            cx, cy = (i - 2) * 0.046, (j - 0.5) * 0.05
            prof = [(r, zf + z, 0.98 - 0.96 * z / 0.037, 'w') for r, z in rings]
            rs = m.lathe(prof, n, 'egg', u0=0.0, u1=1.0)
            for ring in rs:
                for v in ring: v.co.x += cx; v.co.y += cy
    # the paper band over the lid across the middle
    bw, top = 0.032, zf + 0.04
    for pts, f in (([(-bw, -D / 2, zf), (bw, -D / 2, zf), (bw, -D / 2 + 0.006, top), (-bw, -D / 2 + 0.006, top)], lambda co: ((co.x + bw) / (2 * bw), 0.82 + 0.18 * (top - co.z) / (top - zf))),
                   ([(-bw, -D / 2 + 0.006, top), (bw, -D / 2 + 0.006, top), (bw, D / 2 - 0.006, top), (-bw, D / 2 - 0.006, top)], lambda co: ((co.x + bw) / (2 * bw), 0.82 * (D / 2 - 0.006 - co.y) / (D - 0.012))),
                   ([(bw, D / 2, zf), (-bw, D / 2, zf), (-bw, D / 2 - 0.006, top), (bw, D / 2 - 0.006, top)], lambda co: ((co.x + bw) / (2 * bw), 0.0))):
        m.quad_uv(pts, 'band', lambda co, f=f: f(co))
    return m


def rice(lod):
    W, Hh, D = TEMPLATES['rice']['size']
    m = Mesh('rice'); rnd = random.Random(11)
    T = [0, 0.03, 0.12, 0.3, 0.5, 0.66, 0.78, 0.86, 0.9, 0.93, 0.975, 1.0] if lod == 0 else [0, 0.5, 0.86, 0.9, 1.0]
    U = [0, 0.06, 0.2, 0.35, 0.5 - 0.045 / W * 2 / 2, 0.5, 0.5 + 0.045 / W * 2 / 2, 0.65, 0.8, 0.94, 1] if lod == 0 else [0, 0.5, 1]
    U = [0, 0.06, 0.2, 0.34, 0.5 - 0.045 / W, 0.5 + 0.045 / W, 0.66, 0.8, 0.94, 1] if lod == 0 else U
    def g(t):  # depth: full and square at the foot, tapering to the flat seal from 0.86 up
        return 1.0 if t <= 0.03 else max(0.0, math.cos(min(1, max(0, (t - 0.25) / 0.61)) * math.pi / 2) ** 0.7) if t < 0.86 else 0.0
    hole = lambda i, j: lod == 0 and T[j] >= 0.93 and T[j + 1] <= 0.975 and abs(U[i] + U[i + 1] - 1) < 0.01
    G = {}
    for side in (-1, 1):
        rows = []
        for j, t in enumerate(T):
            row = []
            for i, u in enumerate(U):
                bul = g(t) * (0.75 + 0.25 * (1 - abs(2 * u - 1) ** 4))
                x, y, z = (u - 0.5) * W, side * D / 2 * bul, t * Hh
                if lod == 0 and 0 < i < len(U) - 1 and 0 < j < len(T) - 2: y += side * rnd.uniform(-1, 1) * 0.002 * g(t); z += rnd.uniform(-1, 1) * 0.003 * g(t)
                row.append(m.V((x, y, z)))
            rows.append(row)
        G[side] = rows
        reg = 'front' if side < 0 else 'back'
        for j in range(len(T) - 1):
            for i in range(len(U) - 1):
                if hole(i, j): continue
                a, b, c, d = rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]
                f = (lambda u: u) if side < 0 else (lambda u: 1 - u)
                uvs = [m.ruv(reg, f(U[i]), 1 - T[j]), m.ruv(reg, f(U[i + 1]), 1 - T[j]), m.ruv(reg, f(U[i + 1]), 1 - T[j + 1]), m.ruv(reg, f(U[i]), 1 - T[j + 1])]
                if side < 0: m.face([a, b, c, d], uvs)
                else: m.face([d, c, b, a], uvs[::-1])
    # the gussets at the sides and the square foot
    for i, su in ((0, 0), (len(U) - 1, 1)):
        for j in range(len(T) - 1):
            if g(T[j]) <= 0 and g(T[j + 1]) <= 0: continue
            a, b, c, d = G[-1][j][i], G[1][j][i], G[1][j + 1][i], G[-1][j + 1][i]
            uvs = [m.ruv('side', 0, 1 - T[j]), m.ruv('side', 1, 1 - T[j]), m.ruv('side', 1, 1 - T[j + 1]), m.ruv('side', 0, 1 - T[j + 1])]
            if su == 0: m.face([b, a, d, c], [uvs[1], uvs[0], uvs[3], uvs[2]])
            else: m.face([a, b, c, d], uvs)
    for i in range(len(U) - 1):
        a, b, c, d = G[-1][0][i], G[-1][0][i + 1], G[1][0][i + 1], G[1][0][i]
        m.face([d, c, b, a], [m.ruv('side', 0.5, 1)] * 4, False)
    if lod == 0:  # the handle hole's cut edges
        for j in range(len(T) - 1):
            for i in range(len(U) - 1):
                if not hole(i, j): continue
                for (p, q) in ((G[-1][j][i], G[-1][j][i + 1]), (G[-1][j + 1][i + 1], G[-1][j + 1][i]), (G[-1][j][i + 1], G[-1][j + 1][i + 1]), (G[-1][j + 1][i], G[-1][j][i])):
                    pb, qb = m.V(p.co + Vector((0, 0.0012, 0))), m.V(q.co + Vector((0, 0.0012, 0)))
                    m.face([p, q, qb, pb], [m.ruv('side', 0.5, 0.02)] * 4, False)
    bmesh.ops.remove_doubles(m.bm, verts=m.bm.verts, dist=1e-5)
    return m


def deterg(lod):
    W, Hh, D = TEMPLATES['deterg']['size']
    m = Mesh('deterg')
    n = 16 if lod == 0 else 8
    hb = 0.205  # body height (the shoulder above)
    # a rounded-rectangle section: front / back flat, sides rounded
    def section(k, sc=1.0, sy=1.0):
        a = TAU * k / n
        c, s = math.cos(a), math.sin(a)
        e = 0.35  # superellipse exponent: squarish
        x = W / 2 * sc * (abs(c) ** e) * (1 if c >= 0 else -1)
        y = D / 2 * sc * sy * (abs(s) ** e) * (1 if s >= 0 else -1)
        return x, y
    levels = [(0.0, 0.94), (0.008, 1.0), (0.1, 1.0), (hb, 1.0), (hb + 0.025, 0.86), (hb + 0.04, 0.6)] if lod == 0 else [(0.0, 0.96), (hb, 1.0), (hb + 0.04, 0.6)]
    rings = [[m.V((*section(k, s), z)) for k in range(n)] for z, s in levels]
    def uvp(co):
        x, y, z = co
        if z > hb: return ('plastic', 0.5 + x / W, (hb + 0.04 - z) / 0.04 * 0.5)
        fvv = 1 - z / hb
        if abs(y) >= D * 0.3: return ('front' if y < 0 else 'back', (x / W + 0.5) if y < 0 else (0.5 - x / W), fvv)
        return ('side', 0.5 + (y / D) * (1 if x > 0 else -1), fvv)
    for j in range(1, len(rings)):
        A, B = rings[j - 1], rings[j]
        for k in range(n):
            vs = [A[k], A[(k + 1) % n], B[(k + 1) % n], B[k]]
            cen = sum((v.co for v in vs), Vector()) / 4
            reg, _, _ = uvp(cen)
            uvs = []
            for v in vs:
                r2, fu, fvv = uvp(v.co)
                if r2 != reg:  # keep a face on one region
                    fu = 0.0 if fu > 0.5 else 1.0
                uvs.append(m.ruv(reg, fu, fvv))
            m.face(vs, uvs, smooth=True)
    # shoulder top
    top = rings[-1]; zt = levels[-1][0]
    m.face(top, [m.ruv('plastic', 0.5 + v.co.x / W, 0.6 + v.co.y / D * 0.3) for v in top], False)
    base = rings[0]
    m.face(list(reversed(base)), [m.ruv('plastic', 0.5, 0.95)] * n, False)
    # the neck and the measuring cap, toward the front
    cx, cy = -W * 0.18, -D * 0.05
    nc = 12 if lod == 0 else 6
    def capuv(fv): return lambda co: (0.5 + math.atan2(co.y - cy, co.x - cx) / TAU, fv)
    for (r0, z0, r1, z1, f0, f1) in ([(0.017, zt - 0.003, 0.017, zt + 0.012, 0.5, 0.45)] if lod else []) + [(0.017, zt - 0.003, 0.017, zt + 0.012, 0.95, 0.85), (0.026, zt + 0.012, 0.026, zt + 0.05, 0.8, 0.1)]:
        R0 = [m.V((cx + r0 * math.cos(TAU * k / nc), cy + r0 * math.sin(TAU * k / nc), z0)) for k in range(nc)]
        R1 = [m.V((cx + r1 * math.cos(TAU * k / nc), cy + r1 * math.sin(TAU * k / nc), z1)) for k in range(nc)]
        for k in range(nc):
            m.face([R0[k], R0[(k + 1) % nc], R1[(k + 1) % nc], R1[k]], [m.ruv('cap', k / nc, f0), m.ruv('cap', (k + 1) / nc, f0), m.ruv('cap', (k + 1) / nc, f1), m.ruv('cap', k / nc, f1)])
        if z1 == zt + 0.05: m.face(R1, [m.ruv('cap', 0.5, 0.02)] * nc, False)
    # the moulded handle at the back: a bent tube from the shoulder down to the back panel
    hn, hs = (6, 7) if lod == 0 else (4, 4)
    path = [Vector((W * 0.22, D * 0.18, zt - 0.004)), Vector((W * 0.24, D * 0.28, zt + 0.035)), Vector((W * 0.24, D * 0.44, zt + 0.04)),
            Vector((W * 0.24, D * 0.58, zt + 0.02)), Vector((W * 0.24, D * 0.6, zt - 0.02)), Vector((W * 0.24, D * 0.56, zt - 0.06)), Vector((W * 0.24, D * 0.46, zt - 0.075))]
    if lod: path = [path[0], path[2], path[4], path[6]]
    prev = None
    for i, p0 in enumerate(path):
        tdir = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        nx = Vector((1, 0, 0)); ny = tdir.cross(nx).normalized()
        ring = [m.V(p0 + (nx * math.cos(TAU * k / hn) * 0.016 + ny * math.sin(TAU * k / hn) * 0.011)) for k in range(hn)]
        if prev:
            for k in range(hn):
                m.face([prev[k], prev[(k + 1) % hn], ring[(k + 1) % hn], ring[k]], [m.ruv('plastic', k / hn, 0.55 + 0.4 * i / len(path))] * 4)
        prev = ring
    return m


def blister(lod):
    W, Hh, Dp = TEMPLATES['blister']['size']
    m = Mesh('blister')
    t = 0.0008
    xs = [-W / 2, -0.012, 0.012, W / 2]
    zs = [0, Hh - 0.017, Hh - 0.011, Hh]
    uvf = lambda co: ((co.x + W / 2) / W, 1 - co.z / Hh)
    for yy, back in ((-t, False), (t, True)):
        for i in range(3):
            for j in range(3):
                if lod == 0 and i == 1 and j == 1: continue  # the euro slot
                pts = [(xs[i], yy, zs[j]), (xs[i + 1], yy, zs[j]), (xs[i + 1], yy, zs[j + 1]), (xs[i], yy, zs[j + 1])]
                if back: m.quad_uv(pts[::-1], 'back', lambda co: (0.5, 1 - co.z / Hh))
                else: m.quad_uv(pts, 'front', uvf)
    for pts in ([(W / 2, -t, 0), (W / 2, t, 0), (W / 2, t, Hh), (W / 2, -t, Hh)], [(-W / 2, t, 0), (-W / 2, -t, 0), (-W / 2, -t, Hh), (-W / 2, t, Hh)],
                [(-W / 2, -t, Hh), (W / 2, -t, Hh), (W / 2, t, Hh), (-W / 2, t, Hh)], [(-W / 2, t, 0), (W / 2, t, 0), (W / 2, -t, 0), (-W / 2, -t, 0)]):
        m.quad_uv(pts, 'back', lambda co: (0.5, 0.5))
    # the clear bubble: a bevelled dome over the goods, showing the print under it
    bx, bz0, bz1, bd, ins = 0.033, 0.018, 0.112, Dp - 0.002, 0.006
    base = [(-bx, -t, bz0), (bx, -t, bz0), (bx, -t, bz1), (-bx, -t, bz1)]
    top = [(-bx + ins, -t - bd, bz0 + ins), (bx - ins, -t - bd, bz0 + ins), (bx - ins, -t - bd, bz1 - ins), (-bx + ins, -t - bd, bz1 - ins)]
    for k in range(4):
        m.quad_uv([base[k], base[(k + 1) % 4], top[(k + 1) % 4], top[k]], 'front', uvf)
    m.quad_uv(top, 'front', uvf)
    return m


def mag(lod):
    w, h, d = TEMPLATES['mag']['size']
    m = Mesh('mag')
    x0, x1, y0, y1 = -w / 2, w / 2, -d / 2, d / 2
    fv = lambda co: 1 - co.z / h
    if lod == 0:
        r, n, hx, sc = d / 2, 4, x0 + d / 2 + 0.007, 0.0004  # the fold's radius and segments, the hinge score 7 mm in
        fu_ = lambda co: (co.x - x0) / w
        m.quad_uv([(x0 + r, y0, 0), (hx, y0 + sc, 0), (hx, y0 + sc, h), (x0 + r, y0, h)], 'front', lambda co: (fu_(co), fv(co)))
        m.quad_uv([(hx, y0 + sc, 0), (x1 - 0.0012, y0, 0), (x1 - 0.0012, y0, h), (hx, y0 + sc, h)], 'front', lambda co: (fu_(co), fv(co)))
        m.quad_uv([(x1 - 0.0012, y1, 0), (x0 + r, y1, 0), (x0 + r, y1, h), (x1 - 0.0012, y1, h)], 'back', lambda co: ((x1 - co.x) / w, fv(co)))
        arc = [(x0 + r - r * math.sin(math.pi * k / n), -r * math.cos(math.pi * k / n)) for k in range(n + 1)]  # front round to back
        for k in range(n):
            (xa, ya), (xb, yb) = arc[k], arc[k + 1]
            m.quad_uv([(xb, yb, 0), (xa, ya, 0), (xa, ya, h), (xb, yb, h)], 'spine', lambda co: ((y1 - co.y) / d, fv(co)))
        # the fore-edge: the leaves fanned 1.2 mm proud at the middle, and the top and bottom faces round it all
        fe = [(x1 - 0.0012, y0), (x1, 0.0), (x1 - 0.0012, y1)]
        for (xa, ya), (xb, yb) in zip(fe, fe[1:]):
            m.quad_uv([(xa, ya, 0), (xb, yb, 0), (xb, yb, h), (xa, ya, h)], 'pages', lambda co: ((co.y - y0) / d, fv(co)))
        ring = [(x0 + r, y0), (hx, y0 + sc)] + fe + [(x0 + r, y1)] + arc[::-1][1:-1]
        for z, rv in ((h, False), (0, True)):
            c = (sum(p[0] for p in ring) / len(ring), 0.0)
            for (xa, ya), (xb, yb) in zip(ring, ring[1:] + ring[:1]):
                tri = [(c[0], c[1], z), (xa, ya, z), (xb, yb, z)]
                m.quad_uv(tri[::-1] if rv else tri, 'pages', lambda co: ((co.y - y0) / d, (co.x - x0) / w))
        return m
    m.quad_uv([(x0, y0, 0), (x1, y0, 0), (x1, y0, h), (x0, y0, h)], 'front', lambda co: ((co.x - x0) / w, fv(co)))
    m.quad_uv([(x1, y1, 0), (x0, y1, 0), (x0, y1, h), (x1, y1, h)], 'back', lambda co: ((x1 - co.x) / w, fv(co)))
    m.quad_uv([(x0, y1, 0), (x0, y0, 0), (x0, y0, h), (x0, y1, h)], 'spine', lambda co: ((y1 - co.y) / d, fv(co)))
    for pts in ([(x1, y0, 0), (x1, y1, 0), (x1, y1, h), (x1, y0, h)], [(x0, y0, h), (x1, y0, h), (x1, y1, h), (x0, y1, h)], [(x0, y1, 0), (x1, y1, 0), (x1, y0, 0), (x0, y0, 0)]):
        m.quad_uv(pts, 'pages', lambda co: ((co.y - y0) / d, fv(co) if abs(co.x - x1) < 1e-6 else (co.x - x0) / w))
    return m


def news(lod):
    w, t, d = TEMPLATES['news']['size']  # lying flat: w across, d deep, t thick
    m = Mesh('news')
    nx, nz = (4, 5) if lod == 0 else (1, 1)
    X = [-w / 2 + w * i / nx for i in range(nx + 1)]
    Z = [-d / 2 + d * j / nz for j in range(nz + 1)]
    rnd = random.Random(3)
    top = [[m.V((x, z, t * (0.85 + (0.15 * rnd.random() if 0 < i < nx and 0 < j < nz else 0)))) for i, x in enumerate(X)] for j, z in enumerate(Z)]
    for j in range(nz):
        for i in range(nx):
            vs = [top[j][i], top[j][i + 1], top[j + 1][i + 1], top[j + 1][i]]
            m.face(vs, [m.ruv('top', (v.co.x + w / 2) / w, 1 - (v.co.y + d / 2) / d) for v in vs])
    # the fold along the left edge (half round) and the open edge on the right
    r, nf = t / 2, (4 if lod == 0 else 2)
    arc = [[m.V((-w / 2 - r * math.sin(math.pi * k / nf), z, r + r * math.cos(math.pi * k / nf))) for k in range(nf + 1)] for z in (-d / 2, d / 2)]
    for k in range(nf):
        vs = [arc[1][k], arc[1][k + 1], arc[0][k + 1], arc[0][k]]
        m.face(vs, [m.ruv('under', 0.02, 0.5)] * 4)
    m.quad_uv([(-w / 2, -d / 2, 0), (w / 2, -d / 2, 0), (w / 2, d / 2, 0), (-w / 2, d / 2, 0)][::-1], 'under', lambda co: ((co.x + w / 2) / w, (co.y + d / 2) / d))
    for pts in ([(w / 2, -d / 2, 0), (w / 2, d / 2, 0), (w / 2, d / 2, t * 0.85), (w / 2, -d / 2, t * 0.85)],
                [(-w / 2, -d / 2, 0), (w / 2, -d / 2, 0), (w / 2, -d / 2, t * 0.85), (-w / 2, -d / 2, t * 0.85)],
                [(w / 2, d / 2, 0), (-w / 2, d / 2, 0), (-w / 2, d / 2, t * 0.85), (w / 2, d / 2, t * 0.85)]):
        m.quad_uv(pts, 'under', lambda co: (0.97, 1 - co.z / t * 0.9))
    return m


BUILD = dict(bag=bag, cup=cup, pet=pet, can=can, tin=tin, gable=gable, box=box, eggs=eggs, rice=rice, deterg=deterg, blister=blister, mag=mag, news=news)

os.makedirs(OUT, exist_ok=True)
for t in (ONLY or BUILD):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objs = []
    for lod in (0, 1):
        objs.append(to_object(BUILD[t](lod), 'lod%d' % lod, 'lod%d' % lod))
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    path = os.path.join(OUT, 'gd_%s.glb' % t)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True)
    print('ok', t, [len(o.data.polygons) for o in objs], ['%d tris' % sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs])
