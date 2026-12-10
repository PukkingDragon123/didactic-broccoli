"""Our own round-7 props (hand-painted textures in r7_tex/, painted by r7_paint.py, plus river_tex/ and r6_tex/): the
shrine chores, the river clean-up and the lost property (src/plugins/shrinechores.js, rivercleanup.js, lostfound.js).
Modelled to size and converted by lowpix like every other world model (art/lowpix/world/world.json, src =
art/lowpix/world/made/<name>.glb). Front = Blender -y = glTF / game +z. Sizes in metres (w x h x d).
    tools/blender.sh art/lowpix/world/made/r7_props.py -- <out.glb> <name>
take_houki      0.54 x 1.56 x 0.12 a bamboo broom (takebōki): a cane with its nodes, a fan of dried bamboo twigs (cut-out
                cards of painted twigs and real twigs through them) bound to its foot with two cord lashings (the tips at y 0)
mikuji_slips    0.08 x 0.035 x 0.07 a bundle of folded fortune slips in a red-printed paper band (the refill)
mikuji_bako     0.18 x 0.1 x 0.14  the fortune stand's slip box: hinoki walls round an open well, brass hinge leaves at
                the back; mikuji_bako_lid 0.186 x 0.02 x 0.146 its lid (hinge along the back edge, a coin slot, a turned knob);
                mikuji_fill 0.15 x 0.04 x 0.11 the folded slips heaped in the well
tamo_net        0.42 x 1.72 x 0.3  a landing net: a corded aluminium handle, the hoop, the pale green mesh bag (cut-out)
pet_bottle      0.066 x 0.22 x 0.06 a dented 500 ml PET bottle, a sun-bleached label, its cap
bike_wheel      0.66 x 0.66 x 0.05 a 26-inch bicycle wheel out of the river: perished tyre, rusted rim a little
                buckled, hub, spokes (a few snapped)
furoshiki_bento 0.2 x 0.13 x 0.13  a two-tier bento wrapped in a karakusa furoshiki, the knot and its two ears on top,
                a lacquered chopstick case tucked under the knot
school_cap      0.26 x 0.11 x 0.26 a primary-school pupil's yellow safety cap: six-panel crown, a short brim all round,
                a name tag sewn on, the elastic chin strap
gomi_bin_round / gomi_bin_slot 0.44 x 0.8 x 0.4  a public sorting bin: a moulded body (label recess on the front at
                0.4..0.62 m), a lid with a round hole (cans, bottles) or a wide slot (burnable, non-burnable); the label
                and its colour are the game's
sanbo           0.24 x 0.2 x 0.24  a sanbō offering stand: a rimmed hinoki tray on a stand with three cut-outs
maru_mochi      0.06 x 0.024 x 0.06 one round rice cake (the offering)
magazine_soggy  0.21 x 0.07 x 0.28 a waterlogged fishing magazine (its own atlas, magazine_paint.py; direct)
gomu_boot       0.34 x 0.13 x 0.3  one black-green gumboot, muddy, lying on its side"""
import bpy, bmesh, sys, os, math, random
from mathutils import Vector, Matrix
H = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, H)
from common import setup, finish
out, what = sys.argv[-2], sys.argv[-1]
TDS = [os.path.join(H, d) for d in ('r7_tex', 'river_tex', 'r6_tex')]
random.seed(77); setup()
MS, parts = {}, []
ROUGH = {'alu': 0.45, 'nt_alu': 0.45, 'rim_rust': 0.5, 'pet': 0.25, 'pet_cap': 0.5, 'lacquer': 0.3, 'brass': 0.4, 'mochi': 0.7}
METAL = {'alu': 0.5, 'nt_alu': 0.5, 'rim_rust': 0.4, 'brass': 0.6, 'spoke': 0.3}


def M(n):
    if n in MS: return MS[n]
    path = next(os.path.join(d, n + '.png') for d in TDS if os.path.exists(os.path.join(d, n + '.png')))
    m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = ROUGH.get(n, 0.8); b.inputs['Metallic'].default_value = METAL.get(n, 0.0)
    i = m.node_tree.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(path); i.interpolation = 'Closest'
    m.node_tree.links.new(i.outputs['Color'], b.inputs['Base Color'])
    if n in ('netting', 'nt_mesh', 'hk_card'):
        m.node_tree.links.new(i.outputs['Alpha'], b.inputs['Alpha'])
        m.blend_method = 'CLIP' if hasattr(m, 'blend_method') else None
    MS[n] = m; return m


def obj(bm, m):
    me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('p', me); bpy.context.collection.objects.link(o)
    o.data.materials.append(M(m)); parts.append(o); return o


def uv_planar(bm, scale=1.0):
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal; ax = (0, 2) if abs(n.y) >= max(abs(n.x), abs(n.z)) else (1, 2) if abs(n.x) >= abs(n.z) else (0, 1)
        for l in f.loops: l[uv].uv = (l.vert.co[ax[0]] * scale, l.vert.co[ax[1]] * scale)


def xform(bm, loc=(0, 0, 0), rot=(0, 0, 0)):
    R = Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X')
    bmesh.ops.transform(bm, matrix=Matrix.Translation(loc) @ R, verts=bm.verts)


def box(sx, sy, sz, loc, m, bev=0.004, rot=(0, 0, 0), seg=1):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    if bev: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bev, sx / 3, sy / 3, sz / 3), segments=seg, profile=0.5, affect='EDGES')
    xform(bm, loc, rot); uv_planar(bm)
    return obj(bm, m)


def cyl(r, h, loc, m, n=12, rot=(0, 0, 0), r2=None, scale=1.0):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
    xform(bm, loc, rot)
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for l in f.loops:
            c = l.vert.co - Vector(loc)
            l[uv].uv = ((math.atan2(c.y, c.x) * r * scale, c.z * scale) if abs(f.normal.z) < 0.5 else (c.x * scale, c.y * scale))
    return obj(bm, m)


def lathe(prof, n, loc, m, rot=(0, 0, 0), uvs=1.0, wob=None):
    """A surface of revolution round z from a (r, z) profile (wob(k, j) -> radius factor for a dent)."""
    bm = bmesh.new()
    rings = []
    for j, (r, z) in enumerate(prof):
        ring = []
        for k in range(n):
            a = 2 * math.pi * k / n; f = wob(k, j) if wob else 1.0
            ring.append(bm.verts.new((r * f * math.cos(a), r * f * math.sin(a), z)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for k in range(n): bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    if prof[0][0] > 0: bm.faces.new(list(reversed(rings[0])))
    if prof[-1][0] > 0: bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # cylindrical UVs (u round, v up), metres
    uv = bm.loops.layers.uv.verify()
    rmax = max(r for r, z in prof)
    for f in bm.faces:
        for l in f.loops:
            c = l.vert.co
            l[uv].uv = (math.atan2(c.y, c.x) * rmax * uvs, c.z * uvs) if abs(f.normal.z) < 0.7 else (c.x * uvs, c.y * uvs)
    xform(bm, loc, rot)
    return obj(bm, m)


def tube(pts, r0, r1, m, n=5, uvs=1.0):
    """A tapered tube through pts (radius r0 at the first point to r1 at the last), its ends capped."""
    bm = bmesh.new(); pts = [Vector(p) for p in pts]
    rings = []
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        a = t.orthogonal().normalized(); b = t.cross(a)
        r = r0 + (r1 - r0) * i / (len(pts) - 1)
        rings.append([bm.verts.new(p + (a * math.cos(2 * math.pi * k / n) + b * math.sin(2 * math.pi * k / n)) * r) for k in range(n)])
    for A, B in zip(rings, rings[1:]):
        for k in range(n): bm.faces.new((A[k], A[(k + 1) % n], B[(k + 1) % n], B[k]))
    bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv = bm.loops.layers.uv.verify(); L = 0.0
    lens = [0.0]
    for i in range(1, len(pts)): L += (pts[i] - pts[i - 1]).length; lens.append(L)
    for f in bm.faces:
        for l in f.loops:
            i = min(range(len(pts)), key=lambda j: (pts[j] - l.vert.co).length)
            k = [kk for kk, rr in enumerate(rings[i]) if rr == l.vert]
            l[uv].uv = ((k[0] if k else 0) / n * 0.03 * uvs + random.random() * 0.0, lens[i] * uvs)
    return obj(bm, m)


def bar(p, q, r, m, n=8):
    p, q = Vector(p), Vector(q); d = q - p
    o = cyl(r, d.length, (0, 0, 0), m, n)
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    o.location = (p + q) / 2
    return o


def torus(R, r, loc, m, n=24, k=8, rot=(0, 0, 0), wob=None):
    bm = bmesh.new()
    rings = []
    for i in range(n):
        a = 2 * math.pi * i / n; f = wob(a) if wob else 0.0
        c = Vector((R * math.cos(a), R * math.sin(a), f))
        out = Vector((math.cos(a), math.sin(a), 0))
        rings.append([bm.verts.new(c + (out * math.cos(2 * math.pi * j / k) + Vector((0, 0, 1)) * math.sin(2 * math.pi * j / k)) * r) for j in range(k)])
    for i in range(n):
        A, B = rings[i], rings[(i + 1) % n]
        for j in range(k): bm.faces.new((A[j], B[j], B[(j + 1) % k], A[(j + 1) % k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for l in f.loops:
            c = l.vert.co; l[uv].uv = (math.atan2(c.y, c.x) * R, c.z + math.hypot(c.x, c.y) * 0.3)
    xform(bm, loc, rot)
    return obj(bm, m)


def plate_hole(w, d, t, hole, z, m, n=24):
    """A w x d plate t thick (its top at z) with a hole through it: hole(a) -> (x, y) on the hole's rim for angle a."""
    bm = bmesh.new()
    def outer(a):
        c, s = math.cos(a), math.sin(a)
        k = min(w / 2 / max(abs(c), 1e-6), d / 2 / max(abs(s), 1e-6))
        return (c * k, s * k)
    lay = []
    for zz in (z, z - t):
        lay.append(([bm.verts.new((*outer(2 * math.pi * i / n), zz)) for i in range(n)], [bm.verts.new((*hole(2 * math.pi * i / n), zz)) for i in range(n)]))
    (to, ti), (bo, bi) = lay
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((to[i], to[j], ti[j], ti[i]))
        bm.faces.new((bo[j], bo[i], bi[i], bi[j]))
        bm.faces.new((bo[i], bo[j], to[j], to[i]))
        bm.faces.new((ti[i], ti[j], bi[j], bi[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv_planar(bm)
    return obj(bm, m)


# ------------------------------------------------------------------------------------------------ the pieces
def take_houki():
    # the cane: 1.2 m of bamboo, a node every 0.3 m (a raised ring with the sheath scar)
    z0, z1, r = 0.34, 1.55, 0.0135
    cyl(r, z1 - z0, (0, 0, (z0 + z1) / 2), 'hk_cane', 10)
    for z in (0.52, 0.82, 1.12, 1.42):
        cyl(r * 1.18, 0.012, (0, 0, z), 'hk_cane', 10)
        cyl(r * 1.08, 0.006, (0, 0, z + 0.01), 'hk_twig', 10)
    cyl(r * 0.9, 0.01, (0, 0, z1 + 0.004), 'hk_twig', 10)   # the cut end
    # the head: four cut-out cards of painted twigs (hk_card) fanned one behind another, bowed forward a little, the
    # tips ragged; real twigs through them for the silhouette and the depth
    for j, (dy, rz, w) in enumerate(((-0.026, 0.07, 0.5), (-0.008, -0.04, 0.54), (0.01, 0.05, 0.52), (0.028, -0.06, 0.46))):
        bm = bmesh.new(); uv = bm.loops.layers.uv.verify(); rows = []
        for k, (t, z) in enumerate(((0.0, 0.56), (0.35, 0.36), (0.7, 0.17), (1.0, -0.01))):
            ww = 0.075 + (w - 0.075) * t ** 0.9
            row = []
            for q in (-1, -0.5, 0, 0.5, 1):
                x = q * ww / 2
                y = dy + 0.03 * (1 - q * q) * t + 0.012 * t * (j - 1.5)
                row.append(bm.verts.new((x * math.cos(rz) - y * math.sin(rz), x * math.sin(rz) + y * math.cos(rz), z)))
            rows.append(row)
        for k in range(3):
            for q in range(4):
                f = bm.faces.new([rows[k][q], rows[k][q + 1], rows[k + 1][q + 1], rows[k + 1][q]])
                for l in f.loops:
                    kk = next(i for i in range(4) if l.vert in rows[i]); qq = rows[kk].index(l.vert)
                    t = (0.0, 0.35, 0.7, 1.0)[kk]; ww = 0.075 + (w - 0.075) * t ** 0.9
                    l[uv].uv = (0.5 + (qq / 4 - 0.5) * ww / 0.5 * 0.98, 1 - t)
        obj(bm, 'hk_card')
    for i in range(60):
        u = (i + random.uniform(-0.3, 0.3)) / 59 - 0.5
        side = 1 if i % 2 else -1
        x0, y0 = u * 0.07, side * random.uniform(0.004, 0.02)
        x1 = u * 0.5 + random.uniform(-0.015, 0.015)
        y1 = side * random.uniform(0.01, 0.05) + 0.03 * (1 - (2 * u) ** 2)   # the fan bows forward a little
        z1t = random.uniform(0.0, 0.03) + 0.04 * abs(u) ** 2
        pts = []
        for k in range(5):
            t = k / 4
            bend = math.sin(math.pi * t) * random.uniform(-0.012, 0.012)
            pts.append((x0 + (x1 - x0) * t ** 0.9 + bend, y0 + (y1 - y0) * t, 0.5 - (0.5 - z1t) * t))
        tube(pts, 0.0042, 0.0016, 'hk_twig', 4)
        if random.random() < 0.45:   # a side shoot
            p = Vector(pts[2]); q = p + Vector((random.uniform(-0.06, 0.06), random.uniform(-0.01, 0.01), -random.uniform(0.08, 0.14)))
            tube([p, (p + q) / 2 + Vector((0.006, 0, 0)), q], 0.0022, 0.001, 'hk_twig', 3)
    # the binding: the twigs gathered round the foot of the cane, two cord lashings, a split-bamboo clamp
    lathe([(0.0, 0.34), (0.03, 0.34), (0.047, 0.4), (0.047, 0.5), (0.032, 0.57), (0.0, 0.57)], 12, (0, 0, 0), 'hk_twig', uvs=3)
    for z in (0.4, 0.5):
        torus(0.049, 0.006, (0, 0, z), 'hk_cord', 14, 5)
    box(0.012, 0.006, 0.2, (0, -0.049, 0.45), 'hk_cane', 0.002)
    box(0.012, 0.006, 0.2, (0, 0.049, 0.45), 'hk_cane', 0.002)


def mikuji_slips():
    # forty slips folded long, laid in five rows of eight, a little uneven; the paper band round the middle
    for row in range(5):
        for lay in range(8):
            box(0.074 + random.uniform(-0.002, 0.002), 0.0125, 0.0038, (random.uniform(-0.002, 0.002), -0.028 + row * 0.014, 0.003 + lay * 0.0041),
                'slips', 0.0012, rot=(random.uniform(-0.04, 0.04), 0, random.uniform(-0.04, 0.04)))
    box(0.028, 0.074, 0.0365, (0, 0, 0.0182), 'band', 0.0015)


def mikuji_bako():
    W, D, Hh, t = 0.18, 0.14, 0.1, 0.012
    box(W, D, 0.014, (0, 0, 0.007), 'hinoki', 0.003)
    box(W, t, Hh, (0, -D / 2 + t / 2, Hh / 2), 'hinoki', 0.003)
    box(W, t, Hh, (0, D / 2 - t / 2, Hh / 2), 'hinoki', 0.003)
    for sx in (-1, 1): box(t, D - 2 * t, Hh, (sx * (W / 2 - t / 2), 0, Hh / 2), 'hinoki', 0.003)
    box(W - 2 * t, D - 2 * t, 0.004, (0, 0, 0.016), 'black', 0.001)          # the dark floor of the well
    box(0.1, 0.004, 0.05, (0, -D / 2 - 0.001, 0.05), 'box_wood', 0.002)       # the front plaque
    for sx in (-1, 1): box(0.03, 0.004, 0.022, (sx * 0.05, D / 2 + 0.001, Hh - 0.012), 'brass', 0.001)  # hinge leaves


def mikuji_bako_lid():
    W, D = 0.186, 0.146
    box(W, D, 0.016, (0, 0, 0.008), 'hinoki', 0.004, seg=2)
    box(W - 0.03, D - 0.03, 0.004, (0, 0, 0.017), 'hinoki', 0.002)
    box(0.064, 0.008, 0.0016, (0, 0.025, 0.0195), 'black', 0.0006)                            # the coin slot
    lathe([(0.0, 0.019), (0.009, 0.019), (0.011, 0.024), (0.008, 0.03), (0.0, 0.031)], 10, (0, -D / 2 + 0.03, 0), 'box_wood')
    for sx in (-1, 1): box(0.03, 0.004, 0.012, (sx * 0.05, D / 2 + 0.002, 0.008), 'brass', 0.001)


def mikuji_fill():
    for i in range(34):
        x, y = random.uniform(-0.06, 0.06), random.uniform(-0.04, 0.04)
        z = 0.004 + random.uniform(0, 0.03) * (1 - (abs(x) / 0.07) ** 2) * (1 - (abs(y) / 0.05) ** 2)
        box(0.07, 0.0125, 0.0035, (x, y, z), 'slips', 0.001, rot=(random.uniform(-0.25, 0.25), random.uniform(-0.25, 0.25), random.uniform(-0.6, 0.6)))


def tamo_net():
    # the handle: aluminium tube, the grip wrapped in cord, an end cap; the yoke that holds the hoop
    cyl(0.013, 1.3, (0, 0, 0.65), 'nt_alu', 10)
    cyl(0.0155, 0.28, (0, 0, 0.16), 'nt_cord', 10)
    cyl(0.016, 0.02, (0, 0, 0.01), 'black', 10)
    cyl(0.017, 0.05, (0, 0, 1.3), 'black', 10)
    # the hoop: in the plane of the handle, 0.4 across, a little pear-shaped toward the yoke
    R = 0.2
    torus(R, 0.0065, (0, 0, 1.32 + R), 'nt_alu', 28, 6, rot=(math.pi / 2, 0, 0), wob=None)
    # the bag: knotted mesh hanging off the hoop toward -y, rounded at the bottom
    prof = [(R, 0.0), (R * 0.97, -0.08), (R * 0.85, -0.17), (R * 0.62, -0.25), (R * 0.32, -0.3), (0.0, -0.315)]
    lathe(prof, 20, (0, 0, 1.32 + R), 'nt_mesh', rot=(-math.pi / 2, 0, 0), uvs=1.6)


def pet_bottle():
    prof = [(0.0, 0.0), (0.024, 0.0), (0.031, 0.006), (0.033, 0.018), (0.033, 0.05), (0.0315, 0.056), (0.033, 0.062),
            (0.033, 0.128), (0.0315, 0.134), (0.033, 0.14), (0.032, 0.152), (0.026, 0.172), (0.017, 0.19), (0.0135, 0.196), (0.0135, 0.2)]
    dent = lambda k, j: 1.0 - (0.22 if (k in (3, 4, 5) and 4 <= j <= 9) else 0.08 if k in (2, 6) and 4 <= j <= 9 else 0.0)
    lathe(prof, 16, (0, 0, 0), 'pet', uvs=2, wob=dent)
    lathe([(0.0335, 0.064), (0.0335, 0.126)], 16, (0, 0, 0), 'pet_label', uvs=3, wob=lambda k, j: dent(k, 6) + 0.012)
    cyl(0.0155, 0.02, (0, 0, 0.21), 'pet_cap', 12)
    cyl(0.017, 0.004, (0, 0, 0.198), 'pet_cap', 12)


def bike_wheel():
    R = 0.3
    buck = lambda a: 0.022 * math.sin(2 * a + 0.4)          # buckled ("taco'd") a little
    torus(R + 0.012, 0.021, (0, 0, 0), 'tyre', 32, 8, wob=buck)
    torus(R - 0.008, 0.009, (0, 0, 0), 'rim_rust', 32, 4, wob=buck)
    cyl(0.018, 0.1, (0, 0, 0), 'rim_rust', 10)
    for s in (-1, 1): cyl(0.028, 0.006, (0, 0, s * 0.03), 'rim_rust', 12)
    cyl(0.005, 0.16, (0, 0, 0), 'spoke', 6)                   # the axle
    for i in range(32):
        if i in (5, 6, 19, 27): continue                       # snapped spokes: a stub left at the rim
        a = 2 * math.pi * i / 32
        s = 1 if i % 2 else -1
        p = (0.026 * math.cos(a + s * 0.3), 0.026 * math.sin(a + s * 0.3), s * 0.03)
        q = ((R - 0.012) * math.cos(a), (R - 0.012) * math.sin(a), buck(a))
        bar(p, q, 0.0022, 'spoke', 4)
    for i in (5, 19):
        a = 2 * math.pi * i / 32
        bar(((R - 0.012) * math.cos(a), (R - 0.012) * math.sin(a), buck(a)), ((R - 0.07) * math.cos(a), (R - 0.07) * math.sin(a), buck(a) + 0.01), 0.0022, 'spoke', 4)
    bpy.context.view_layer.update()
    for o in parts: o.matrix_world = Matrix.Rotation(math.pi / 2, 4, 'X') @ o.matrix_world   # stood up: the axle along y


def furoshiki_bento():
    # the wrapped box: a soft, rounded block (the cloth pulled taut over the two tiers), a fold line round it
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(0.19, 0.12, 0.09), verts=bm.verts)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.022, segments=3, profile=0.6, affect='EDGES')
    for v in bm.verts:
        if v.co.z > 0.03: v.co.x *= 0.97; v.co.y *= 0.96                    # gathered toward the knot
        v.co.z += 0.045
    uv_planar(bm); obj(bm, 'furoshiki')
    # the diagonal folds pulled up from the corners
    for sx in (-1, 1):
        for sy in (-1, 1):
            tube([(sx * 0.085, sy * 0.05, 0.088), (sx * 0.05, sy * 0.03, 0.095), (sx * 0.02, sy * 0.01, 0.102)], 0.006, 0.004, 'furoshiki', 5)
    # the knot: a lumpy square knot, its two ears standing up and out, the other two corners tucked under it
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.026)
    for v in bm.verts: v.co.x *= 1.35; v.co.z *= 0.75; v.co.y *= 0.95; v.co.z += 0.11 + 0.003 * math.sin(v.co.x * 160)
    uv_planar(bm); obj(bm, 'furoshiki')
    for sx in (-1, 1):
        bm = bmesh.new()
        pts = [(0.0, -0.016, 0.0), (0.0, 0.016, 0.0), (0.06, 0.012, 0.035), (0.075, 0.0, 0.05), (0.06, -0.012, 0.035)]
        vs = [bm.verts.new(p) for p in pts]; f = bm.faces.new(vs)
        r = bmesh.ops.extrude_face_region(bm, geom=[f]); ev = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
        bmesh.ops.translate(bm, vec=(0, 0, 0.006), verts=ev)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        xform(bm, (sx * 0.02, 0, 0.115), (0.25, 0, 0 if sx > 0 else math.pi))
        uv_planar(bm); obj(bm, 'furoshiki')
    # the chopstick case slid under the knot
    box(0.17, 0.022, 0.014, (0.0, 0.03, 0.1), 'lacquer', 0.005, rot=(0.1, 0, 0.05))


def school_cap():
    # a soft crown in six panels (seams as shallow grooves), a short brim all round, a little wavy
    n = 24
    prof = [(0.0, 0.11), (0.03, 0.108), (0.055, 0.1), (0.075, 0.085), (0.088, 0.06), (0.093, 0.03), (0.094, 0.012)]
    seam = lambda k, j: 1.0 - (0.025 if k % 4 == 0 and 0 < j < len(prof) - 1 else 0.0)
    lathe(prof, n, (0, 0, 0), 'cap_yellow', uvs=2, wob=seam)
    bm = bmesh.new()
    rings = []
    for r, z in ((0.093, 0.012), (0.128, 0.0), (0.128, -0.006), (0.093, 0.006)):
        rings.append([bm.verts.new((r * math.cos(2 * math.pi * k / 32), r * math.sin(2 * math.pi * k / 32), z + (0.006 * math.sin(3 * 2 * math.pi * k / 32) if r > 0.1 else 0))) for k in range(32)])
    for A, B in zip(rings, rings[1:] + rings[:1]):
        for k in range(32): bm.faces.new((A[k], A[(k + 1) % 32], B[(k + 1) % 32], B[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); uv_planar(bm); obj(bm, 'cap_yellow')
    lathe([(0.004, 0.11), (0.012, 0.11), (0.012, 0.116), (0.0, 0.118)], 8, (0, 0, 0), 'cap_yellow')       # the button
    # the name tag on the side (white cotton, sewn on), the black elastic hanging under the brim
    box(0.05, 0.004, 0.026, (0.0, -0.092, 0.045), 'cap_tag', 0.002, rot=(-0.12, 0, 0))
    a0, a1 = math.radians(160), math.radians(380)
    pts = [(0.09 * math.cos(a), 0.09 * math.sin(a), 0.012 - 0.06 * math.sin(math.pi * (a - a0) / (a1 - a0))) for a in [a0 + (a1 - a0) * t / 8 for t in range(9)]]
    tube(pts, 0.003, 0.003, 'elastic', 4)


def gomi_bin(round_hole):
    W, D, Hh = 0.42, 0.38, 0.74
    # the moulded body: a tapered shell (wider at the top), a rolled top edge, ribbed corners, the label recess
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(W, D, Hh), verts=bm.verts)
    for v in bm.verts:
        if v.co.z < 0: v.co.x *= 0.92; v.co.y *= 0.9
        v.co.z += Hh / 2
    bmesh.ops.bevel(bm, geom=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 0.1], offset=0.03, segments=2, affect='EDGES')
    top = [f for f in bm.faces if f.normal.z > 0.9]
    bmesh.ops.delete(bm, geom=top, context='FACES')
    uv_planar(bm); obj(bm, 'bin_plastic')
    # the inside (dark, a liner bag's sheen), the floor a little up
    box(W - 0.05, D - 0.05, 0.01, (0, 0, 0.3), 'bin_dark', 0.002)
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(W - 0.04, D - 0.04, Hh - 0.32), verts=bm.verts)
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
    xform(bm, (0, 0, 0.3 + (Hh - 0.32) / 2)); uv_planar(bm); obj(bm, 'bin_dark')
    box(0.32, 0.006, 0.22, (0, -D / 2 - 0.002, 0.51), 'bin_plastic', 0.004)                  # the label recess frame
    for sx in (-1, 1): box(0.012, 0.03, Hh - 0.1, (sx * (W / 2 - 0.02), -D / 2 + 0.01, Hh / 2), 'bin_plastic', 0.004)
    box(W * 0.94, D * 0.92, 0.04, (0, 0, 0.02), 'bin_dark', 0.006)                          # the foot
    # the lid: a dark rim, the top with its opening
    box(W + 0.02, D + 0.02, 0.03, (0, 0, Hh + 0.015), 'bin_dark', 0.008)
    if round_hole:
        hole = lambda a: (0.07 * math.cos(a), 0.07 * math.sin(a) - 0.02)
    else:
        hole = lambda a: (min(0.15, max(-0.15, 0.17 * math.cos(a))), min(0.05, max(-0.05, 0.09 * math.sin(a))) - 0.03)
    plate_hole(W - 0.01, D - 0.01, 0.025, hole, Hh + 0.055, 'bin_plastic', 28)
    # a lip round the opening
    bm = bmesh.new(); n = 28
    r0 = [bm.verts.new((*hole(2 * math.pi * i / n), Hh + 0.056)) for i in range(n)]
    r1 = [bm.verts.new((hole(2 * math.pi * i / n)[0] * 1.08, hole(2 * math.pi * i / n)[1] * 1.08 - 0.0016, Hh + 0.062)) for i in range(n)]
    for i in range(n): bm.faces.new((r0[i], r0[(i + 1) % n], r1[(i + 1) % n], r1[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); uv_planar(bm); obj(bm, 'bin_dark')


def gomi_bin_round(): gomi_bin(True)


def gomi_bin_slot(): gomi_bin(False)


def sanbo():
    # the tray (oshiki): a hinoki floor with a raised bent-wood rim, on the stand: a square-ish box with three
    # kurigata cut-outs (shown as deep recesses) and the seam at the back
    box(0.24, 0.24, 0.012, (0, 0, 0.13), 'hinoki', 0.003)
    for sx in (-1, 1):
        box(0.008, 0.24, 0.035, (sx * 0.116, 0, 0.152), 'hinoki', 0.002)
        box(0.24, 0.008, 0.035, (0, sx * 0.116, 0.152), 'hinoki', 0.002)
    box(0.17, 0.17, 0.124, (0, 0, 0.062), 'hinoki', 0.004)
    for side in range(3):
        a = side * math.pi / 2
        c, s = math.cos(a), math.sin(a)
        # a cut-out: dark inside, a hinoki edge round it
        bm = bmesh.new(); vs = []
        for k in range(14):
            t = math.pi * k / 13
            vs.append((math.cos(t) * 0.045, 0.0, 0.035 + math.sin(t) * 0.045 * 0.9))
        vs = [(x, y, z) for x, y, z in vs] + [(-0.045, 0.0, 0.035), (-0.045, 0, 0.02), (0.045, 0, 0.02)]
        f = bm.faces.new([bm.verts.new(p) for p in vs[:14] + [(-0.045, 0, 0.02), (0.045, 0, 0.02)]])
        xform(bm, (0, 0, 0), (0, 0, 0))
        bmesh.ops.transform(bm, matrix=Matrix.Translation((s * 0.0862, -c * 0.0862, 0)) @ Matrix.Rotation(a, 4, 'Z'), verts=bm.verts)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if f.normal.dot(Vector((s, -c, 0))) < 0: bmesh.ops.reverse_faces(bm, faces=[f])
        uv_planar(bm); obj(bm, 'black')


def maru_mochi():
    prof = [(0.0, 0.0), (0.022, 0.0), (0.028, 0.004), (0.03, 0.01), (0.028, 0.017), (0.02, 0.022), (0.0, 0.024)]
    lathe(prof, 14, (0, 0, 0), 'mochi', uvs=2, wob=lambda k, j: 1.0 + 0.04 * math.sin(k * 1.7))


def magazine_soggy():
    """0.21 x 0.28, ~8 mm: the swollen magazine, cover up, warped in waves with one corner curled; its own atlas
    (magazine_paint.py): the cover on top, the back cover underneath, the page block round the edges."""
    W, D, T, nx, ny = 0.21, 0.28, 0.008, 10, 12
    def warp(x, y):
        z = 0.006 * math.sin(x * 31 + 0.5) * math.cos(y * 17) + 0.004 * math.sin(y * 40 + x * 9)
        cx, cy = (x + W / 2) / W, (y + D / 2) / D
        c = max(0.0, cx + cy - 1.45) / 0.55                     # the far right corner curls up
        return z + 0.05 * c * c + 0.012
    bm = bmesh.new(); uv = bm.loops.layers.uv.verify()
    G = {}
    for side, dz in (('t', T / 2), ('b', -T / 2)):
        for i in range(nx + 1):
            for j in range(ny + 1):
                x, y = -W / 2 + W * i / nx, -D / 2 + D * j / ny
                th = 1 + 0.5 * math.sin(i * 1.3 + j * 0.7) ** 2   # swollen unevenly
                G[side, i, j] = bm.verts.new((x, y, warp(x, y) + dz * th))
    def face(vs, uvs):
        f = bm.faces.new(vs)
        for l, u in zip(f.loops, uvs): l[uv].uv = u
    for i in range(nx):
        for j in range(ny):
            q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            face([G['t', a, b] for a, b in q], [((a / nx) * 0.75, b / ny) for a, b in q])
            qb = q[::-1]
            face([G['b', a, b] for a, b in qb], [(0.75 + (1 - a / nx) * 0.25, 0.668 + (b / ny) * 0.332) for a, b in qb])
    edge = [(i, 0) for i in range(nx)] + [(nx, j) for j in range(ny)] + [(i, ny) for i in range(nx, 0, -1)] + [(0, j) for j in range(ny, 0, -1)]
    for k, (a, b) in enumerate(edge):
        c, d = edge[(k + 1) % len(edge)]
        face([G['b', a, b], G['b', c, d], G['t', c, d], G['t', a, b]], [(0.76, k / len(edge) * 0.6), (0.76, (k + 1) / len(edge) * 0.6), (0.99, (k + 1) / len(edge) * 0.6), (0.99, k / len(edge) * 0.6)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('mag'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('mag', me); bpy.context.collection.objects.link(o)
    m = bpy.data.materials.new('magazine'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = 0.6
    i = m.node_tree.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(os.path.join(H, 'r7_tex', 'magazine.png')); i.interpolation = 'Closest'
    m.node_tree.links.new(i.outputs['Color'], b.inputs['Base Color'])
    me.materials.append(m); parts.append(o)


def gomu_boot():
    """0.3 x 0.13 x 0.34 (lying on its side): one black-green gumboot out of the river, the shaft a little folded."""
    # stood up first: the foot (a rounded last, toe toward -y) and the shaft above the heel, then laid down
    n = 16
    def foot_ring(y, w, h):
        return [(w * math.copysign(abs(math.cos(a)) ** 0.6, math.cos(a)), y, h * (0.5 + 0.5 * math.copysign(abs(math.sin(a)) ** 0.7, math.sin(a)))) for a in [2 * math.pi * k / n for k in range(n)]]
    bm = bmesh.new(); rings = []
    for y, w, h in ((-0.15, 0.01, 0.03), (-0.14, 0.038, 0.07), (-0.1, 0.048, 0.09), (-0.04, 0.05, 0.1), (0.02, 0.046, 0.13), (0.06, 0.044, 0.15)):
        rings.append([bm.verts.new(p) for p in foot_ring(y, w, h)])
    for A, B in zip(rings, rings[1:]):
        for k in range(n): bm.faces.new((A[k], A[(k + 1) % n], B[(k + 1) % n], B[k]))
    bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); uv_planar(bm, 2); obj(bm, 'boot')
    # the shaft: an oval tube from the ankle to the open top, its rim rolled, a pull loop at the back
    prof = [(0.0, 0.06), (0.05, 0.06), (0.052, 0.12), (0.055, 0.22), (0.06, 0.3), (0.064, 0.34), (0.058, 0.342), (0.052, 0.3)]
    lathe(prof, 16, (0, 0.035, 0), 'boot', uvs=2, wob=lambda k, j: 1.0 + 0.12 * math.cos(2 * math.pi * k / 16) * (1 if j > 1 else 0.3))
    box(0.11, 0.3, 0.012, (0, -0.04, 0.006), 'tyre', 0.004)                                  # the cleated sole
    for i in range(7): box(0.1, 0.012, 0.008, (0, -0.16 + i * 0.045, -0.002), 'tyre', 0.002)
    torus(0.016, 0.004, (0, 0.1, 0.33), 'boot', 10, 4, rot=(0, math.pi / 2, 0))
    bpy.context.view_layer.update()
    for o in parts: o.matrix_world = Matrix.Translation((0, 0, 0.06)) @ Matrix.Rotation(math.pi / 2 - 0.12, 4, 'Y') @ o.matrix_world  # lying on its side


def ribbon(pts, side, w, t, m, vs=1 / 0.048):
    """A paper strip w wide and t thick along pts, its width along side(i) (u across 0..1, v along: vs a metre)."""
    bm = bmesh.new(); uv = bm.loops.layers.uv.verify()
    P = [Vector(p) for p in pts]; n = len(P); L = [0.0]
    for i in range(1, n): L.append(L[-1] + (P[i] - P[i - 1]).length)
    rings, at = [], {}
    for i, p in enumerate(P):
        T = (P[min(i + 1, n - 1)] - P[max(i - 1, 0)]).normalized()
        S = Vector(side(i)); S = (S - T * S.dot(T)).normalized(); N = T.cross(S)
        ring = []
        for k, (a, b) in enumerate(((-1, 1), (1, 1), (1, -1), (-1, -1))):
            v = bm.verts.new(p + S * a * w / 2 + N * b * t / 2); at[v] = (i, k); ring.append(v)
        rings.append(ring)
    U = {0: (0.0, 1.0), 1: (0.98, 0.98), 2: (1.0, 0.0), 3: (0.02, 0.02)}   # top, edge, underside, edge
    for i in range(n - 1):
        A, B = rings[i], rings[i + 1]
        for k in range(4):
            f = bm.faces.new((A[k], A[(k + 1) % 4], B[(k + 1) % 4], B[k]))
            for l in f.loops:
                ii, kk = at[l.vert]; u0, u1 = U[k]
                l[uv].uv = (u0 if kk == k else u1, L[ii] * vs)
    for ring, ii in ((list(reversed(rings[0])), 0), (rings[-1], n - 1)):
        f = bm.faces.new(ring)
        for j, l in enumerate(f.loops): l[uv].uv = (0.1 + 0.8 * (j in (1, 2)), L[ii] * vs)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj(bm, m)


def mikuji_knot():
    # a fortune slip folded long (1.2 cm) and tied round a rope (along x, 6 mm thick, through the origin): one tail
    # hanging in front, a wrap and a bit round the rope, the end tucked through into a little knot in front, the other
    # tail out and down to the side (front is -y)
    W, Tk = 0.012, 0.0011
    tail_a = [(-0.0062, -0.0102, -0.049), (-0.0058, -0.0089, -0.036), (-0.0053, -0.0066, -0.022), (-0.0049, -0.0042, -0.0125)]
    wrap = []
    a0, a1, N = -1.2, 2 * math.pi + 0.5, 30
    for j in range(N + 1):
        k = j / N; a = a0 + (a1 - a0) * k; r = 0.0074 + 0.0018 * k
        wrap.append((-0.0045 + 0.009 * k, -r * math.cos(a), r * math.sin(a)))
    knot = [(0.0052, -0.0128, 0.0052), (0.0055, -0.0158, 0.0005), (0.0057, -0.0160, -0.0052), (0.0058, -0.0134, -0.0092)]
    tail_b = [(0.0068, -0.0138, -0.0145), (0.0092, -0.0146, -0.0255), (0.0122, -0.0152, -0.0365), (0.0148, -0.0156, -0.0455)]
    pts = tail_a + wrap + knot + tail_b
    na, nw = len(tail_a), len(wrap)
    def side(i):
        if i < na + nw + len(knot): return (1, 0, 0)
        k = (i - na - nw - len(knot) + 1) / len(tail_b); return (math.cos(0.32 * k), 0, -math.sin(0.32 * k))
    ribbon(pts, side, W, Tk, 'mk_knot')


globals()[what]()
finish(parts, out, smooth=what in ('maru_mochi', 'furoshiki_bento', 'school_cap', 'pet_bottle'))
