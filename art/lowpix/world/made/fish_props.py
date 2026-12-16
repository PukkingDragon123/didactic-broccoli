"""The fishing gear (src/fishing/: Pepsi's stall by the river): our own models, hand-painted (fish_tex/, painted by
fish_paint.py), converted by lowpix like every other world model (art/lowpix/world/world.json, src =
art/lowpix/world/made/<name>.glb). Front = Blender -y = glTF / game +z. Sizes in metres (w x h x d).
    tools/blender.sh art/lowpix/world/made/fish_props.py -- <out.glb> <name>
fish_rod_reel  0.09 x 0.13 x 2.1   a 2.1 m spinning rod: a lacquered glass blank (butt at z 0, tip toward +z), a cork grip
               either side of the reel seat, six guides on their wrapped feet and the tip-top, a small spinning reel
               hanging under the seat (body, rotor, spool of pale green line, the bail, the crank and its knob)
uki            0.015 x 0.077 x 0.015 a float (bō-uki): a lacquered stem, the eyelet, the egg-shaped body, the antenna
bait_tin       0.081 x 0.047 x 0.081 a plain galvanised tin of loam and earthworms, one hooking over the rim
crumb_bag      0.13 x 0.24 x 0.08  a kraft paper bag, its top rolled down into a cuff, the bakery's bread crusts sticking up
tin_bucket     0.31 x 0.42 x 0.29  a galvanised bucket: rolled base seam, two pressed ribs, rolled rim, two dents, riveted ears,
               a wire bail with a turned wooden grip
price_board    0.46 x 0.89 x 0.08  two whitewashed planks on cleats and a stake: the stall's price board"""
import bpy, bmesh, sys, os, math, random
from mathutils import Vector, Matrix
H = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, H)
from common import setup, finish
out, what = sys.argv[-2], sys.argv[-1]
TD = os.path.join(H, 'fish_tex')
random.seed(1907); setup()
MS, parts = {}, []
ROUGH = {'blank': 0.3, 'reel': 0.4, 'reel_dark': 0.45, 'wrap': 0.35, 'uki': 0.35, 'tin': 0.55, 'guide': 0.35, 'worm': 0.4, 'galv': 0.5, 'wire': 0.4}
METAL = {'reel': 0.6, 'guide': 0.5, 'tin': 0.5, 'galv': 0.5, 'wire': 0.6}


def M(n):
    if n in MS: return MS[n]
    m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = ROUGH.get(n, 0.8); b.inputs['Metallic'].default_value = METAL.get(n, 0.0)
    i = m.node_tree.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(os.path.join(TD, n + '.png')); i.interpolation = 'Closest'
    m.node_tree.links.new(i.outputs['Color'], b.inputs['Base Color'])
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


def box(sx, sy, sz, loc, m, bev=0.002, rot=(0, 0, 0), scale=1.0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    if bev: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bev, sx / 3, sy / 3, sz / 3), segments=1, profile=0.5, affect='EDGES')
    xform(bm, loc, rot); uv_planar(bm, scale)
    return obj(bm, m)


def cyl(r, h, loc, m, n=12, rot=(0, 0, 0), r2=None, scale=1.0):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for l in f.loops:
            c = l.vert.co
            l[uv].uv = ((math.atan2(c.y, c.x) * r * scale, c.z * scale) if abs(f.normal.z) < 0.5 else (c.x * scale, c.y * scale))
    xform(bm, loc, rot)
    return obj(bm, m)


def lathe(prof, n, loc, m, rot=(0, 0, 0), uvs=1.0, wob=None, caps=True, uv0=0.0):
    """A surface of revolution round z from a (r, z) profile (wob(k, j) -> radius factor for a dent; caps: close an end
    whose radius isn't 0; uv0: offset of v, so a texture's rows can be placed on the height)."""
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
    if caps and prof[0][0] > 0: bm.faces.new(list(reversed(rings[0])))
    if caps and prof[-1][0] > 0: bm.faces.new(rings[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-7)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv = bm.loops.layers.uv.verify()
    rmax = max(r for r, z in prof)
    for f in bm.faces:
        if abs(f.normal.z) < 0.7:
            # round the sides (a face across the seam at +-pi keeps its angles together, not a squeezed copy)
            angs = [math.atan2(l.vert.co.y, l.vert.co.x) for l in f.loops]
            if max(angs) - min(angs) > math.pi: angs = [a + 2 * math.pi if a < 0 else a for a in angs]
            for l, a in zip(f.loops, angs): l[uv].uv = (a * rmax * uvs, l.vert.co.z * uvs + uv0)
        else:
            for l in f.loops: l[uv].uv = (l.vert.co.x * uvs, l.vert.co.y * uvs)
    xform(bm, loc, rot)
    return obj(bm, m)


def tube(pts, r0, r1, m, n=5, uvs=1.0, rr=None):
    """A tapered tube through pts (radius r0 at the first point to r1 at the last, or rr per point), its ends capped."""
    bm = bmesh.new(); pts = [Vector(p) for p in pts]
    rings = []
    ref = None
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        a = (ref - t * ref.dot(t)).normalized() if ref is not None else t.orthogonal().normalized()
        ref = a; b = t.cross(a)
        r = rr[i] if rr else r0 + (r1 - r0) * i / (len(pts) - 1)
        rings.append([bm.verts.new(p + (a * math.cos(2 * math.pi * k / n) + b * math.sin(2 * math.pi * k / n)) * r) for k in range(n)])
    for A, B in zip(rings, rings[1:]):
        for k in range(n): bm.faces.new((A[k], A[(k + 1) % n], B[(k + 1) % n], B[k]))
    bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv = bm.loops.layers.uv.verify(); L = 0.0
    lens = [0.0]
    for i in range(1, len(pts)): L += (pts[i] - pts[i - 1]).length; lens.append(L)
    idx = {}
    for i, ring in enumerate(rings):
        for k, v in enumerate(ring): idx[v] = (i, k)
    for f in bm.faces:
        for l in f.loops:
            i, k = idx[l.vert]
            l[uv].uv = (k / n * 0.06 * uvs, lens[i] * uvs)
    return obj(bm, m)


def bar(p, q, r, m, n=6):
    p, q = Vector(p), Vector(q); d = q - p
    o = cyl(r, d.length, (0, 0, 0), m, n)
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    o.location = (p + q) / 2
    return o


def torus(R, r, loc, m, n=24, k=8, rot=(0, 0, 0)):
    bm = bmesh.new()
    rings = []
    for i in range(n):
        a = 2 * math.pi * i / n
        c = Vector((R * math.cos(a), R * math.sin(a), 0))
        out_ = Vector((math.cos(a), math.sin(a), 0))
        rings.append([bm.verts.new(c + (out_ * math.cos(2 * math.pi * j / k) + Vector((0, 0, 1)) * math.sin(2 * math.pi * j / k)) * r) for j in range(k)])
    for i in range(n):
        A, B = rings[i], rings[(i + 1) % n]
        for j in range(k): bm.faces.new((A[j], B[j], B[(j + 1) % k], A[(j + 1) % k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for l in f.loops:
            c = l.vert.co; l[uv].uv = (math.atan2(c.y, c.x) * R * 4, c.z * 4 + math.hypot(c.x, c.y))
    xform(bm, loc, rot)
    return obj(bm, m)


def rrect(hw, hd, rc, n=6):
    """The outline of a rounded rectangle (half sizes hw, hd, corner radius rc), with each point's outward normal."""
    pts = []
    for cx, cy, a0 in ((hw - rc, hd - rc, 0), (-hw + rc, hd - rc, 90), (-hw + rc, -hd + rc, 180), (hw - rc, -hd + rc, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append(((cx + rc * math.cos(a), cy + rc * math.sin(a)), (math.cos(a), math.sin(a))))
    return pts


def sweep(outline, prof, m, closed=True, cap=None, uvs=4.0, wob=None):
    """A ring of a 2D profile ((out, z) per point) swept round an outline (rrect): walls, cuffs, rolled lips.
    closed: the profile is a closed loop (a solid ring); cap: a z at which the profile's ends are joined by a floor."""
    bm = bmesh.new()
    rows = []
    for i, ((x, y), (nx, ny)) in enumerate(outline):
        f = wob(i) if wob else 0.0
        rows.append([bm.verts.new((x + nx * (o + f), y + ny * (o + f), z)) for o, z in prof])
    N, K = len(rows), len(prof)
    for i in range(N):
        A, B = rows[i], rows[(i + 1) % N]
        for j in range(K if closed else K - 1):
            j2 = (j + 1) % K
            bm.faces.new((A[j], B[j], B[j2], A[j2]))
    if cap is not None:
        bm.faces.new([r[0] for r in rows]); bm.faces.new([r[-1] for r in rows][::-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-7)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for l in f.loops:
            c = l.vert.co
            l[uv].uv = ((c.x + c.y) * uvs, c.z * uvs) if abs(f.normal.z) < 0.7 else (c.x * uvs, c.y * uvs)
    return obj(bm, m)


# ------------------------------------------------------------------------------------------------ the pieces
def fish_rod_reel():
    L, z0 = 2.1, 0.105                     # the rod's length (butt at y 0, tip at y -L) and its axis' height
    Y = lambda d: -d                        # distance from the butt -> Blender y (front = -y = game +z)
    # the blank: tapered glass, lacquered, through the grips to the tip
    n = 12
    pts = [(0, Y(0.01 + (L - 0.012) * i / n), z0) for i in range(n + 1)]
    tube(pts, 0.0072, 0.0013, 'blank', n=8, uvs=1.0, rr=[0.0072 - (0.0072 - 0.0013) * (i / n) ** 0.85 for i in range(n + 1)])
    rot = (math.pi / 2, 0, 0)               # lathe / cyl axis z -> -y
    # the butt cap (rubber), the rear cork grip (swelling a little), the reel seat (a metal sleeve, its locking ring),
    # the fore grip tapering into the blank
    cyl(0.0138, 0.016, (0, Y(0.008), z0), 'reel_dark', 12, rot=rot)
    lathe([(0.0128, 0.016), (0.0136, 0.06), (0.0138, 0.12), (0.0132, 0.19), (0.0126, 0.215)], 12, (0, 0, z0), 'cork', rot=rot, uvs=3)
    lathe([(0.0112, 0.215), (0.0112, 0.325)], 12, (0, 0, z0), 'reel', rot=rot, uvs=6)
    lathe([(0.0134, 0.215), (0.0134, 0.232), (0.0122, 0.236)], 12, (0, 0, z0), 'reel_dark', rot=rot, uvs=6)
    lathe([(0.0122, 0.31), (0.0134, 0.314), (0.0134, 0.33)], 12, (0, 0, z0), 'reel_dark', rot=rot, uvs=6)
    lathe([(0.0126, 0.33), (0.0128, 0.37), (0.0112, 0.42), (0.0086, 0.44)], 12, (0, 0, z0), 'cork', rot=rot, uvs=3)
    # the reel, hanging under the seat: its foot clamped in the seat, the stem down to the body
    yr = Y(0.27)
    box(0.012, 0.05, 0.004, (0, yr, z0 - 0.012), 'reel', bev=0.0012)
    box(0.008, 0.016, 0.03, (0, yr + 0.004, z0 - 0.028), 'reel', bev=0.002, rot=(0.25, 0, 0))
    zb = z0 - 0.058
    # the body: a rounded gearbox, the crank's boss on the right
    lathe([(0.0, -0.022), (0.014, -0.02), (0.019, -0.012), (0.02, 0.0), (0.018, 0.012), (0.012, 0.02), (0.0, 0.022)], 12, (0, yr + 0.006, zb), 'reel_dark',
          rot=(0, math.pi / 2, 0), uvs=6)
    cyl(0.0085, 0.01, (0.025, yr + 0.006, zb), 'reel', 10, rot=(0, math.pi / 2, 0))
    # the rotor and the spool, their axis along the rod, forward of the body
    lathe([(0.012, 0.0), (0.019, 0.006), (0.0205, 0.016), (0.0175, 0.022), (0.009, 0.026)], 14, (0, yr - 0.006, zb), 'reel_dark', rot=rot, uvs=6)
    lathe([(0.009, 0.026), (0.0185, 0.028), (0.0185, 0.031), (0.0158, 0.033)], 14, (0, yr - 0.006, zb), 'reel', rot=rot, uvs=6)
    lathe([(0.0158, 0.033), (0.0158, 0.049)], 14, (0, yr - 0.006, zb), 'mono', rot=rot, uvs=10)
    lathe([(0.0158, 0.049), (0.0188, 0.051), (0.0188, 0.054), (0.012, 0.056), (0.006, 0.059), (0.0, 0.0595)], 14, (0, yr - 0.006, zb), 'reel', rot=rot, uvs=6)
    # the bail: a wire hoop from one rotor arm over the spool to the other, its line roller
    yb = yr - 0.006 - 0.04
    arc = [(math.cos(a) * 0.0235, yb - 0.006 * math.sin(a / 2 + 0.8), zb + math.sin(a) * 0.0235) for a in [math.radians(-110 + 220 * i / 10) for i in range(11)]]
    tube([(arc[0][0], yr - 0.006 - 0.016, arc[0][2])] + arc + [(arc[-1][0], yr - 0.006 - 0.016, arc[-1][2])], 0.0011, 0.0011, 'reel', n=5, uvs=4)
    cyl(0.0024, 0.007, (arc[0][0], yr - 0.006 - 0.02, arc[0][2]), 'reel', 8, rot=rot)
    # the crank: an arm from the boss out and down, the knob turned on its end
    xc = 0.031
    bar((xc, yr + 0.006, zb), (xc + 0.004, yr + 0.006, zb - 0.042), 0.0028, 'reel', 6)
    bar((xc + 0.004, yr + 0.006, zb - 0.042), (xc + 0.02, yr + 0.006, zb - 0.042), 0.0022, 'reel', 6)
    lathe([(0.0, 0.0), (0.0058, 0.001), (0.0068, 0.008), (0.0062, 0.016), (0.0, 0.017)], 10, (xc + 0.021, yr + 0.006, zb - 0.042), 'reel_dark', rot=(0, math.pi / 2, 0), uvs=6)
    # the guides: under the blank (the reel's side), shrinking toward the tip: each a ring in its frame on two legs,
    # the feet bound with silk wraps; the tip-top a small ring on a tube over the blank's tip
    for d, R in ((0.62, 0.012), (0.9, 0.0085), (1.16, 0.0065), (1.42, 0.0052), (1.66, 0.0044), (1.88, 0.0038)):
        rb = 0.0072 - (0.0072 - 0.0013) * ((d - 0.01) / (L - 0.012)) ** 0.85
        zc = z0 - rb - 0.004 - R * 1.6
        torus(R, max(0.0009, R * 0.14), (0, Y(d), zc), 'guide', 14, 5, rot=rot)
        bar((0, Y(d) + 0.022, z0 - rb), (0, Y(d) + 0.001, zc + R * 0.9), 0.0011, 'guide', 5)
        bar((0, Y(d) - 0.01, z0 - rb), (0, Y(d) - 0.001, zc + R * 0.9), 0.0009, 'guide', 5)
        cyl(rb + 0.0011, 0.03, (0, Y(d) + 0.006, z0), 'wrap', 8, rot=rot, scale=1.0)
    cyl(0.0021, 0.012, (0, Y(L - 0.004), z0), 'guide', 8, rot=rot)
    torus(0.0026, 0.0007, (0, Y(L + 0.001), z0 - 0.003), 'guide', 10, 4, rot=rot)


def uki():
    prof = [(0.0, 0.0), (0.0011, 0.0006), (0.0012, 0.016), (0.0024, 0.018), (0.0045, 0.022), (0.0066, 0.027), (0.0074, 0.032),
            (0.0068, 0.038), (0.0051, 0.044), (0.003, 0.0488), (0.0014, 0.0505), (0.0013, 0.0748), (0.0, 0.0758)]
    lathe(prof, 12, (0, 0, 0.0028), 'uki', uvs=12.5)
    torus(0.0016, 0.00045, (0, 0, 0.0014), 'guide', 10, 4, rot=(math.pi / 2, 0, 0))


def bait_tin():
    R, Hh = 0.039, 0.045
    lathe([(0.0, 0.0), (R - 0.002, 0.0), (R, 0.002), (R, Hh - 0.002), (R + 0.0014, Hh - 0.0004), (R + 0.0002, Hh + 0.0012), (R - 0.0014, Hh),
           (R - 0.0014, 0.004), (0.0, 0.004)], 22, (0, 0, 0), 'tin', uvs=5)
    # the loam: heaped a little, lumpy
    random.seed(11)
    lumps = [random.uniform(0.94, 1.04) for _ in range(22)]
    lathe([(R - 0.0016, 0.0042), (R - 0.0016, 0.03), (R * 0.82, 0.034), (R * 0.5, 0.0365), (R * 0.2, 0.0372), (0.0, 0.0368)], 22, (0, 0, 0), 'soil', uvs=6,
          wob=lambda k, j: 1.0 if j < 2 else lumps[k])
    # the worms: lying in loops on the loam, one half buried, one hooking out over the rim
    def worm(c, a0, L, turns, r=0.0021, zz=None):
        pts = []
        for i in range(14):
            t = i / 13; a = a0 + turns * t
            pts.append((c[0] + math.cos(a0) * L * (t - 0.5) + math.sin(a * 2.4) * 0.006, c[1] + math.sin(a0) * L * (t - 0.5) + math.cos(a * 2.1) * 0.005,
                        (zz(t) if zz else 0.0374) + r * 0.6))
        rr = [r * (0.6 + 0.4 * math.sin(math.pi * min(1, (i + 1) / 13 * 1.1))) for i in range(14)]
        tube(pts, r, r, 'worm', n=6, uvs=8, rr=rr)
    worm((0.006, -0.004), 0.4, 0.07, 3.0, r=0.0026)
    worm((-0.01, 0.012), 2.2, 0.06, 2.6, r=0.0024)
    worm((0.004, 0.016), -0.3, 0.05, 2.0, r=0.0022, zz=lambda t: 0.0372 - max(0, t - 0.7) * 0.02)
    # over the rim: up from the loam, over the lip, a little way down the outside
    pts = [(0.012, -0.018, 0.037), (0.022, -0.026, 0.0395), (0.03, -0.0305, 0.044), (0.0355, -0.0335, 0.0478), (0.0405, -0.0352, 0.0462),
           (0.043, -0.0366, 0.04), (0.0428, -0.0368, 0.033), (0.0438, -0.0356, 0.027)]
    tube(pts, 0.0025, 0.0014, 'worm', n=6, uvs=8)


def crumb_bag():
    hw, hd, Hh = 0.058, 0.032, 0.13
    o = rrect(hw, hd, 0.012, 4)
    random.seed(3)
    cr = [random.uniform(-0.0012, 0.0012) for _ in o]
    # the bag: a wall with a little give (bulging at the middle, creased), its floor, the paper's thickness at the top
    sweep(o, [(0.0, 0.0), (0.0012, 0.04), (0.0018, 0.08), (0.0008, Hh - 0.012), (0.0, Hh), (-0.0012, Hh), (-0.0012, 0.003)], 'kraft', closed=False, cap=0.0,
          uvs=4, wob=lambda i: cr[i])
    # the cuff: the top rolled down over itself twice, a thick soft band round the mouth
    sweep(o, [(0.0005, Hh + 0.003), (0.0035, Hh + 0.0035), (0.0058, Hh - 0.001), (0.006, Hh - 0.016), (0.0045, Hh - 0.021), (0.0008, Hh - 0.02)], 'kraft',
          closed=True, uvs=4, wob=lambda i: cr[i] * 0.7)
    # the crusts: long strips of bread crust standing up out of the bag at all angles, a few bent over
    random.seed(9)
    for i in range(9):
        x, y = random.uniform(-hw + 0.014, hw - 0.014), random.uniform(-hd + 0.01, hd - 0.01)
        lean, dirn, L = random.uniform(0.05, 0.32), math.atan2(y, x) + random.uniform(-0.5, 0.5), random.uniform(0.09, 0.12)
        bend = random.uniform(-0.3, 0.5)
        pts = []
        for k in range(5):
            t = k / 4; ang = lean + bend * t * t
            pts.append((x + math.cos(dirn) * math.sin(ang) * L * t, y + math.sin(dirn) * math.sin(ang) * L * t, Hh * 0.45 + math.cos(ang) * L * t))
        tube(pts, 0.0068, 0.0058, 'crust', n=4, uvs=4)


def face_way(o, way):
    """An open shell's faces turned outward from the axis (way 1) or in toward it (-1), judged on its walls."""
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update()
    t = sum(f.normal.dot(Vector((c.x, c.y, 0)).normalized()) for f in bm.faces for c in [f.calc_center_median()] if c.xy.length > 0.05)
    if t * way < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free()
    return o


def tin_bucket():
    """A galvanised tin bucket (the fish bucket, and the garage's): tapered, a rolled seam round the base, two pressed
    ribs, a rolled rim, two dents from years of use, riveted ears and a wire bail with a turned wooden grip."""
    H0, RB, RT = 0.266, 0.113, 0.142
    rw = lambda z: RB + (RT - RB) * z / H0
    # two dents: a soft one in the side, a sharper knock low down by the base
    D = [(0.75, 0.15, 0.06, 0.35, 0.03), (2.9, 0.045, 0.035, 0.22, 0.04)]   # (angle, z, z spread, angle spread, depth)
    n = 36
    def dent(k, z):
        a = 2 * math.pi * k / n; f = 1.0
        for a0, z0, sz, sa, dd in D:
            da = (a - a0 + math.pi) % (2 * math.pi) - math.pi
            f -= dd * math.exp(-(da / sa) ** 2 - ((z - z0) / sz) ** 2)
        return f
    us = 3.0 / (2 * math.pi * RT)    # three repeats round (seamless), the rows up the height
    out_ = [(0.0, 0.007), (0.1, 0.007), (0.106, 0.002), (0.112, 0.0), (0.1175, 0.004), (0.117, 0.01), (rw(0.016), 0.016)]
    for zc in (0.07, 0.196):          # the pressed ribs
        out_ += [(rw(zc - 0.008), zc - 0.008), (rw(zc - 0.004) + 0.0032, zc - 0.004), (rw(zc + 0.004) + 0.0032, zc + 0.004), (rw(zc + 0.008), zc + 0.008)]
    out_ += [(rw(H0), H0)]
    zs = [z for r, z in out_]
    face_way(lathe(out_, n, (0, 0, 0), 'galv', uvs=us, uv0=0.05, caps=False, wob=lambda k, j: dent(k, zs[j]) if out_[j][0] > 0.05 else 1.0), 1)
    inn = [(rw(H0) - 0.0016, H0), (rw(0.2) - 0.0016, 0.2), (rw(0.07) - 0.0016, 0.07), (rw(0.016) - 0.0016, 0.016), (0.1, 0.0105), (0.0, 0.0105)]
    zi = [z for r, z in inn]
    face_way(lathe(inn, n, (0, 0, 0), 'galv_in', uvs=us, uv0=0.05, caps=False, wob=lambda k, j: dent(k, zi[j]) if inn[j][0] > 0.05 else 1.0), -1)
    torus(RT + 0.0012, 0.0048, (0, 0, H0 + 0.001), 'galv', n=n, k=8)
    # the ears: pressed plates riveted on either side under the rim, the bail's ends hooked through them
    zE = 0.228
    for s in (1, -1):
        r = rw(zE) + 0.0022
        box(0.004, 0.03, 0.04, (s * r, 0, zE), 'galv', bev=0.0015, scale=3)
        for dz in (-0.011, 0.011):
            cyl(0.0035, 0.004, (s * (r + 0.002), 0, zE + dz), 'galv', n=8, rot=(0, math.pi / 2, 0), r2=0.0022)
    # the bail: stiff wire standing up off the ears, leaning back a little, hooked through them at the ends
    rb, hb, lean = rw(zE) + 0.008, 0.165, 0.035
    pts = [(rb - 0.009, 0.0, zE - 0.004), (rb - 0.002, 0.0, zE - 0.007), (rb + 0.001, 0.0, zE + 0.002)]
    for i in range(1, 22):
        t = math.pi * i / 22
        pts.append((rb * math.cos(t), lean * math.sin(t), zE + 0.004 + hb * math.sin(t) ** 0.8))
    pts += [(-rb - 0.001, 0.0, zE + 0.002), (-rb + 0.002, 0.0, zE - 0.007), (-rb + 0.009, 0.0, zE - 0.004)]
    tube(pts, 0.0021, 0.0021, 'wire', n=6, uvs=4)
    # the grip: a turned wooden roll on the top of the bail, worn smooth
    gz = zE + 0.004 + hb
    lathe([(0.0062, -0.05), (0.0098, -0.047), (0.0118, -0.036), (0.0126, -0.012), (0.0126, 0.012), (0.0118, 0.036), (0.0098, 0.047), (0.0062, 0.05)],
          12, (0, lean, gz), 'grip', rot=(0, math.pi / 2, 0), uvs=10)


def price_board():
    """Pepsi's price board: two whitewashed cedar planks nailed to two cleats and a stake driven into the bank (the
    prices are printed over the front in the game: src/plugins/fishing.js). The board's front at Blender y -0.008."""
    for z, x, w, a in ((0.81, 0.0, 0.46, 0.0), (0.648, 0.006, 0.452, 0.006)):
        box(w, 0.016, 0.15, (x, 0, z), 'plank', bev=0.0025, rot=(0, a, 0), scale=2.08)
    for sx in (1, -1):
        box(0.032, 0.016, 0.33, (sx * 0.17, 0.016, 0.728), 'stake', bev=0.002, scale=4)
        for z in (0.81, 0.648):
            cyl(0.0034, 0.003, (sx * 0.17, -0.0094, z), 'wire', n=7, rot=(math.pi / 2, 0, 0), scale=60)  # (the heads take a patch of the wire's paint, not one texel)
    box(0.04, 0.04, 0.88, (0, 0.044, 0.44), 'stake', bev=0.004, scale=4)


globals()[what]()
finish(parts, out, smooth=False)
