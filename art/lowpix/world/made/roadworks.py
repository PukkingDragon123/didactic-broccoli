"""Our own roadworks props for the station road (hand-painted textures in rw_tex/, painted by roadworks_paint.py). Modelled
to size and converted by lowpix like every other world model (art/lowpix/world/world.json, src =
art/lowpix/world/made/<name>.glb). Front = Blender -y = glTF / game +z. Sizes in metres (w x h x d).
    tools/blender.sh art/lowpix/world/made/roadworks.py -- <out.glb> <name>
rw_breaker  0.62 x 1.0 x 0.2   a pneumatic breaker (jackhammer) standing on its moil point: the octagonal point and its
                               retainer, a ribbed cast barrel with two side tie bolts, the red top housing, the T handle
                               with rubber grips and the throttle lever, the swivel air inlet with its claw coupling
rw_tube     0.72 x 0.1 x 0.1   the foreman's drawing tube (図面ケース): two telescoping ribbed black sections, end caps,
                               the seam collar, a webbing carry strap on two clips along the top
rw_flag     0.4 x 0.56 x 0.04  a flagman's hand flag (手旗): a pine stick, red cotton with a sewn sleeve, a soft wave
rw_plate    1.5 x 0.022 x 3.0  a steel road plate (敷鉄板), bevelled edges, lifting holes at the corners
rw_fence    3.6 x 2.0 x 1.0    a section of the site fence (仮囲い): white corrugated steel sheet with a green foot band on
                               scaffold tubes, base plates, raking braces to concrete weights behind
rw_hut      3.6 x 2.62 x 2.6   the prefab site hut (現場事務所, a purehabu): ribbed steel wall panels (rust weeping, dents)
                               with batten joints, a sliding door (open), an aluminium sash window with a net curtain, a
                               low sloped roof with eaves, on concrete blocks, steel steps up to the door; inside a
                               proper bench along the back wall with a folded futon mat (Gen-san's nap), a coat rail
                               with hooks by the door, a pair of rubber boots (the game adds the desk, phone, helmets,
                               kettle, calendar and the schedule board)"""
import bpy, bmesh, sys, os, math, random
from mathutils import Vector, Matrix
H = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, H)
from common import setup, mat, finish
out, what = sys.argv[-2], sys.argv[-1]
TD = os.path.join(H, 'rw_tex')
random.seed(7); setup()
MS, parts = {}, []
METAL = ('steel_worn', 'galv', 'cast_grey', 'alu', 'plate')


def M(n):
    if n not in MS: MS[n] = mat(TD, n, 0.4 if n in METAL else 0.75, 0.5 if n in METAL else 0.0)
    return MS[n]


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


def box(sx, sy, sz, loc, m, bev=0.004, rot=(0, 0, 0)):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    if bev: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bev, sx / 3, sy / 3, sz / 3), segments=1, profile=0.5, affect='EDGES')
    xform(bm, loc, rot); uv_planar(bm)
    return obj(bm, m)


def cyl(r, h, loc, m, n=12, rot=(0, 0, 0), r2=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
    xform(bm, loc, rot)
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for l in f.loops:
            c = l.vert.co - Vector(loc)
            l[uv].uv = (math.atan2(c.y, c.x) * max(r, 0.03), c.z) if abs(f.normal.z) < 0.5 else (c.x, c.y)
    return obj(bm, m)


def lathe(prof, n, loc, m, rot=(0, 0, 0)):
    """A surface of revolution round z from an (r, z) profile; rot turns it afterwards."""
    bm = bmesh.new()
    rings = [[bm.verts.new((r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n), z)) for k in range(n)] if r > 0 else [bm.verts.new((0, 0, z))] for r, z in prof]
    for a, b in zip(rings, rings[1:]):
        if len(a) == 1 and len(b) == 1: continue
        if len(a) == 1:
            for k in range(n): bm.faces.new((a[0], b[(k + 1) % n], b[k]))
        elif len(b) == 1:
            for k in range(n): bm.faces.new((a[k], a[(k + 1) % n], b[0]))
        else:
            for k in range(n): bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    if len(rings[0]) > 1: bm.faces.new(list(reversed(rings[0])))
    if len(rings[-1]) > 1: bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for l in f.loops:
            c = l.vert.co
            l[uv].uv = (math.atan2(c.y, c.x) * 0.06, c.z) if abs(f.normal.z) < 0.7 else (c.x, c.y)
    xform(bm, loc, rot)
    return obj(bm, m)


def prism(prof, length, loc, m, rot=(0, 0, 0)):
    """A closed (x, y) profile extruded along z (length), centred on loc."""
    bm = bmesh.new()
    a = [bm.verts.new((x, y, -length / 2)) for x, y in prof]
    b = [bm.verts.new((x, y, length / 2)) for x, y in prof]
    n = len(prof)
    bm.faces.new(a[::-1]); bm.faces.new(b)
    for k in range(n): bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    xform(bm, loc, rot); uv_planar(bm)
    return obj(bm, m)


def bar(p, q, r, m, n=8):
    p, q = Vector(p), Vector(q); d = q - p
    o = cyl(r, d.length, (0, 0, 0), m, n)
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    o.location = (p + q) / 2
    return o


# ------------------------------------------------------------------------------------------------ the pieces
def rw_breaker():
    # the moil point (octagonal, ground to a point) and its collar
    lathe([(0, 0.0), (0.005, 0.012), (0.013, 0.06), (0.016, 0.1), (0.016, 0.29), (0.024, 0.3), (0.024, 0.315), (0, 0.316)], 8, (0, 0, 0), 'steel_worn')
    # the front head: the spring retainer (coils as rings) round the chuck
    lathe([(0.03, 0.3), (0.046, 0.31), (0.046, 0.33), (0.04, 0.335), (0.046, 0.34), (0.046, 0.355), (0.04, 0.36), (0.046, 0.365),
           (0.046, 0.38), (0.05, 0.39), (0.05, 0.42), (0.03, 0.425)], 14, (0, 0, 0), 'cast_grey')
    # the ribbed barrel
    prof = [(0.03, 0.42), (0.052, 0.42)]
    for k in range(5):
        z = 0.44 + k * 0.055
        prof += [(0.052, z), (0.058, z + 0.01), (0.058, z + 0.02), (0.052, z + 0.03)]
    prof += [(0.054, 0.74), (0.064, 0.76), (0.064, 0.8), (0.03, 0.8)]
    lathe(prof, 16, (0, 0, 0), 'cast_grey')
    for sx in (-1, 1):  # the two tie bolts down the sides, nuts top and bottom
        bar((sx * 0.07, 0, 0.39), (sx * 0.07, 0, 0.83), 0.008, 'steel_worn', 6)
        for z in (0.39, 0.83): cyl(0.013, 0.016, (sx * 0.07, 0, z), 'steel_worn', 6)
        box(0.03, 0.03, 0.02, (sx * 0.06, 0, 0.405), 'cast_grey', 0.003)
    # the top housing (red), the handle stem and the T handle with its grips
    box(0.2, 0.13, 0.12, (0, 0, 0.86), 'breaker_red', 0.012)
    box(0.22, 0.14, 0.02, (0, 0, 0.8), 'cast_grey', 0.004)
    box(0.07, 0.06, 0.06, (0, 0, 0.94), 'cast_grey', 0.006)
    bar((-0.27, 0, 0.955), (0.27, 0, 0.955), 0.013, 'steel_worn', 8)
    for sx in (-1, 1):
        lathe([(0.012, 0), (0.019, 0.004), (0.02, 0.02), (0.017, 0.035), (0.02, 0.05), (0.017, 0.065), (0.02, 0.08), (0.02, 0.1), (0.015, 0.11), (0, 0.112)],
              10, (sx * 0.19, 0, 0.955), 'rubber', rot=(0, sx * math.pi / 2, 0))
    # the throttle lever under the right grip, on its pivot
    box(0.11, 0.014, 0.012, (0.2, 0.0, 0.925), 'steel_worn', 0.003, rot=(0, 0.12, 0))
    cyl(0.01, 0.03, (0.13, 0, 0.93), 'steel_worn', 6, rot=(math.pi / 2, 0, 0))
    # the swivel air inlet at the back and its claw coupling
    bar((0, 0.065, 0.87), (0, 0.11, 0.87), 0.014, 'steel_worn', 8)
    bar((0, 0.11, 0.87), (0, 0.13, 0.80), 0.014, 'steel_worn', 8)
    lathe([(0, 0), (0.024, 0.0), (0.026, 0.02), (0.02, 0.03), (0.022, 0.05), (0, 0.05)], 8, (0, 0.13, 0.80), 'cast_grey', rot=(math.pi, 0, 0))
    for sx in (-1, 1): box(0.012, 0.02, 0.025, (sx * 0.026, 0.13, 0.76), 'cast_grey', 0.003)


def rw_tube():
    L = 0.7
    # two telescoping sections along x, the seam collar, the end caps
    lathe([(0, -L / 2), (0.043, -L / 2), (0.043, 0.02), (0, 0.02)], 14, (0, 0, 0.05), 'tube_black', rot=(0, math.pi / 2, 0))
    lathe([(0, -0.02), (0.046, -0.02), (0.046, L / 2), (0, L / 2)], 14, (0, 0, 0.05), 'tube_black', rot=(0, math.pi / 2, 0))
    lathe([(0.046, -0.03), (0.049, -0.025), (0.049, 0.005), (0.046, 0.01)], 14, (0, 0, 0.05), 'rubber', rot=(0, math.pi / 2, 0))
    for sx in (-1, 1):
        lathe([(0, 0), (0.048, 0), (0.05, 0.008), (0.05, 0.045), (0.046, 0.05), (0, 0.052)], 14, (sx * (L / 2 - 0.035), 0, 0.05), 'rubber',
              rot=(0, sx * math.pi / 2, 0))
    # the carry strap: two clips on the caps, the webbing along the top with a little slack
    for sx in (-1, 1): box(0.03, 0.03, 0.02, (sx * 0.29, 0, 0.1), 'steel_worn', 0.004)
    pts = [(-0.29 + 0.58 * k / 10, 0.108 + 0.035 * math.sin(math.pi * k / 10)) for k in range(11)]
    bm = bmesh.new(); w, t = 0.025, 0.003
    rows = [[bm.verts.new((x, -w / 2, z)), bm.verts.new((x, w / 2, z)), bm.verts.new((x, w / 2, z + t)), bm.verts.new((x, -w / 2, z + t))] for x, z in pts]
    for a, b in zip(rows, rows[1:]):
        for k in range(4): bm.faces.new((a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]))
    bm.faces.new(rows[0][::-1]); bm.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); uv_planar(bm, 2.0)
    obj(bm, 'webbing')


def rw_flag():
    bar((0, 0, 0), (0, 0, 0.56), 0.009, 'pine', 8)
    lathe([(0.0, 0), (0.011, 0.002), (0.011, 0.012), (0, 0.014)], 8, (0, 0, 0.552), 'pine')
    cyl(0.012, 0.25, (0, 0, 0.415), 'flag_red', 8)  # the sewn sleeve
    # the cloth: a gently waving sheet off the stick, solidified a little
    bm = bmesh.new(); nx, nz = 8, 4; W, Hh = 0.34, 0.25
    vs = [[bm.verts.new((0.01 + W * i / nx, 0.012 * math.sin(i / nx * 5.2) * (i / nx) + 0.004 * math.sin(j * 1.3), 0.29 + Hh * j / nz - 0.01 * (i / nx) ** 2))
           for j in range(nz + 1)] for i in range(nx + 1)]
    for i in range(nx):
        for j in range(nz): bm.faces.new((vs[i][j], vs[i + 1][j], vs[i + 1][j + 1], vs[i][j + 1]))
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for l in f.loops: l[uv].uv = (l.vert.co.x * 1.5, l.vert.co.z * 1.5)
    o = obj(bm, 'flag_red')
    s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = 0.003


def rw_plate():
    box(1.5, 3.0, 0.022, (0, 0, 0.011), 'plate', 0.004)


def rw_fence():
    # the corrugated sheet (trapezoid ribs every 0.15 m), closed with its thickness, facing -y
    xs, prof = [], []
    x = -1.8
    while x < 1.8 - 1e-6:
        for dx, dy in ((0, 0), (0.03, -0.018), (0.075, -0.018), (0.105, 0)):
            if x + dx <= 1.8 + 1e-6: prof.append((x + dx, dy))
        x += 0.15
    prof.append((1.8, 0))
    back = [(px, py + 0.003) for px, py in reversed(prof)]
    bm = bmesh.new()
    loop = prof + back
    a = [bm.verts.new((px, py, 0.05)) for px, py in loop]
    b = [bm.verts.new((px, py, 2.0)) for px, py in loop]
    n = len(loop)
    bm.faces.new(a[::-1]); bm.faces.new(b)
    for k in range(n): bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for l in f.loops: l[uv].uv = ((l.vert.co.x + 1.8) / 1.2 * 1.0, l.vert.co.z / 2.0)
    obj(bm, 'fence_white')
    # scaffold tubes behind: two rails, three posts with base plates, raking braces to weights
    for z in (0.35, 1.75): bar((-1.8, 0.03, z), (1.8, 0.03, z), 0.024, 'galv', 8)
    for x in (-1.75, 0, 1.75):
        bar((x, 0.058, 0.0), (x, 0.058, 2.02), 0.024, 'galv', 8)
        box(0.14, 0.14, 0.008, (x, 0.058, 0.004), 'galv', 0.002)
        for z in (0.35, 1.75): box(0.07, 0.08, 0.07, (x, 0.045, z), 'steel_worn', 0.006)
        bar((x, 0.07, 1.6), (x, 0.92, 0.12), 0.022, 'galv', 8)
        box(0.4, 0.2, 0.15, (x, 0.95, 0.075), 'conc_block', 0.012)


def rw_hut():
    W, D, Z0, Hh = 3.6, 2.4, 0.32, 2.3
    y0, y1 = -D / 2, D / 2
    for x in (-1.6, -0.55, 0.55, 1.6):  # concrete blocks under the frame
        for y in (y0 + 0.2, y1 - 0.2): box(0.39, 0.19, 0.2, (x, y, 0.1), 'conc_block', 0.01)
    box(W, D, 0.12, (0, 0, 0.26), 'prefab_grey', 0.01)
    box(W - 0.12, D - 0.12, 0.01, (0, 0, Z0 + 0.005), 'vinyl', 0)
    t, top = 0.05, Z0 + Hh
    # the front wall round the door (x -1.15..-0.35, 1.9 high) and the window (x 0.25..1.45, z 1.0..1.95 above the floor)
    dx0, dx1, wx0, wx1, wz0, wz1 = -1.15, -0.35, 0.25, 1.45, Z0 + 0.95, Z0 + 1.9
    fy = y0 + t / 2
    box(dx0 + W / 2, t, Hh, ((-W / 2 + dx0) / 2, fy, Z0 + Hh / 2), 'prefab_rib', 0.008)
    box(dx1 - dx0, t, top - (Z0 + 1.9), ((dx0 + dx1) / 2, fy, (Z0 + 1.9 + top) / 2), 'prefab_rib', 0.008)
    box(wx0 - dx1, t, Hh, ((dx1 + wx0) / 2, fy, Z0 + Hh / 2), 'prefab_rib', 0.008)
    box(wx1 - wx0, t, wz0 - Z0, ((wx0 + wx1) / 2, fy, (Z0 + wz0) / 2), 'prefab_rib', 0.008)
    box(wx1 - wx0, t, top - wz1, ((wx0 + wx1) / 2, fy, (wz1 + top) / 2), 'prefab_rib', 0.008)
    box(W / 2 - wx1, t, Hh, ((wx1 + W / 2) / 2, fy, Z0 + Hh / 2), 'prefab_rib', 0.008)
    box(W, t, Hh, (0, y1 - t / 2, Z0 + Hh / 2), 'prefab_rib', 0.008)
    for sx in (-1, 1): box(t, D - 2 * t, Hh, (sx * (W / 2 - t / 2), 0, Z0 + Hh / 2), 'prefab_rib', 0.008)
    # the inside lining: plywood panels just inside each wall (the inner faces)
    box(W - 2 * t, 0.012, Hh - 0.02, (0, y1 - t - 0.006, Z0 + Hh / 2), 'plywood', 0)
    for sx in (-1, 1): box(0.012, D - 2 * t - 0.03, Hh - 0.02, (sx * (W / 2 - t - 0.006), 0, Z0 + Hh / 2), 'plywood', 0)
    # the ribs: a pressed rib every 30 cm up each outside face (front ones skip the door and the window)
    def ribs(xs, y, sy):
        for x in xs:
            if dx0 - 0.06 < x < dx1 + 0.06: continue
            lo = Z0 + (wz1 + 0.02 - Z0 if wx0 - 0.04 < x < wx1 + 0.04 and sy < 0 else 0)
            hi = Z0 + Hh if not (wx0 - 0.04 < x < wx1 + 0.04 and sy < 0) else top
            if wx0 - 0.04 < x < wx1 + 0.04 and sy < 0:  # under and over the window
                box(0.03, 0.012, wz0 - 0.03 - Z0, (x, y + sy * 0.006, (Z0 + wz0 - 0.03) / 2), 'prefab_rib', 0)
                box(0.03, 0.012, top - wz1 - 0.03, (x, y + sy * 0.006, (wz1 + 0.03 + top) / 2), 'prefab_rib', 0)
                continue
            box(0.03, 0.012, hi - lo, (x, y + sy * 0.006, (lo + hi) / 2), 'prefab_rib', 0)
    xs = [-W / 2 + 0.15 + 0.3 * k for k in range(12)]
    ribs(xs, y0, -1); ribs(xs, y1, 1)
    for sx in (-1, 1):
        for k in range(8):
            yy = -D / 2 + 0.15 + 0.3 * k
            box(0.012, 0.03, Hh, (sx * (W / 2 + 0.006), yy, Z0 + Hh / 2), 'prefab_rib', 0)
    # batten joints on the outside (every panel), the corner trims
    for x in (-1.5, -0.6, 0.6, 1.5):
        if dx0 - 0.03 < x < dx1 + 0.03 or wx0 - 0.03 < x < wx1 + 0.03: continue
        box(0.045, 0.014, Hh, (x, y0 - 0.007, Z0 + Hh / 2), 'prefab_grey', 0.003)
    for y in (-0.4, 0.4):
        for sx in (-1, 1): box(0.014, 0.045, Hh, (sx * (W / 2 + 0.007), y, Z0 + Hh / 2), 'prefab_grey', 0.003)
    for sx in (-1, 1):
        for sy in (-1, 1): box(0.06, 0.06, Hh + 0.02, (sx * (W / 2 - 0.01), sy * (D / 2 - 0.01), Z0 + Hh / 2), 'prefab_grey', 0.004)
    # the window: aluminium frame, two dark panes and the meeting rails
    for x in (wx0, wx1): box(0.04, 0.07, wz1 - wz0, (x, fy, (wz0 + wz1) / 2), 'alu', 0.003)
    for z in (wz0, wz1): box(wx1 - wx0 + 0.04, 0.07, 0.04, ((wx0 + wx1) / 2, fy, z), 'alu', 0.003)
    box(0.04, 0.05, wz1 - wz0, ((wx0 + wx1) / 2, fy - 0.012, (wz0 + wz1) / 2), 'alu', 0.003)
    for k, x in enumerate((wx0 + (wx1 - wx0) * 0.25, wx0 + (wx1 - wx0) * 0.75)):
        box((wx1 - wx0) / 2 - 0.04, 0.006, wz1 - wz0 - 0.04, (x, fy - 0.01 + k * 0.02, (wz0 + wz1) / 2), 'glass_net', 0)
    box(wx1 - wx0 + 0.1, 0.1, 0.03, ((wx0 + wx1) / 2, fy - 0.06, wz0 - 0.035), 'alu', 0.004)  # the sill
    # the door: its frame in the opening and the sliding leaf pushed open over the wall to the left
    for x in (dx0, dx1): box(0.04, 0.07, 1.9, (x, fy, Z0 + 0.95), 'alu', 0.003)
    box(dx1 - dx0 + 0.04, 0.07, 0.04, ((dx0 + dx1) / 2, fy, Z0 + 1.9), 'alu', 0.003)
    lx0, lx1, ly = dx0 - 0.82, dx0 + 0.02, y0 - 0.04
    for x in (lx0, lx1): box(0.045, 0.03, 1.88, (x, ly, Z0 + 0.95), 'alu', 0.003)
    for z in (Z0 + 0.03, Z0 + 1.0, Z0 + 1.87): box(lx1 - lx0, 0.03, 0.045, ((lx0 + lx1) / 2, ly, z), 'alu', 0.003)
    box(lx1 - lx0 - 0.04, 0.01, 0.84, ((lx0 + lx1) / 2, ly, Z0 + 1.44), 'glass_dark', 0)
    box(lx1 - lx0 - 0.04, 0.012, 0.94, ((lx0 + lx1) / 2, ly, Z0 + 0.52), 'prefab_cream', 0.003)
    box(1.7, 0.03, 0.03, ((dx0 + dx1) / 2 - 0.4, ly, Z0 + 1.93), 'alu', 0.003)  # the top track
    # the roof: a low slope (falls to the back), eave trims all round, the gutter at the back
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(W + 0.3, D + 0.3, 0.08), verts=bm.verts)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.01, segments=1, profile=0.5, affect='EDGES')
    xform(bm, (0, 0, top + 0.1), (-0.05, 0, 0)); uv_planar(bm); obj(bm, 'prefab_grey')
    bar((-W / 2 - 0.15, y1 + 0.2, top - 0.02), (W / 2 + 0.15, y1 + 0.2, top - 0.02), 0.04, 'prefab_grey', 8)
    # the step at the door, the bench inside along the back wall (Gen-san's nap)
    cx = (dx0 + dx1) / 2
    for k, (yy, zz) in enumerate(((y0 - 0.33, 0.11), (y0 - 0.15, 0.22))):  # two checker-plate treads
        box(0.86, 0.17, 0.025, (cx, yy, zz), 'galv', 0.003)
        box(0.86, 0.012, 0.06, (cx, yy - 0.085, zz - 0.02), 'galv', 0.002)  # its nosing
    for sx in (-1, 1):
        box(0.025, 0.5, 0.07, (cx + sx * 0.44, y0 - 0.2, 0.17), 'galv', 0.003, rot=(0.6, 0, 0))  # the stringer
    # the bench along the back wall: a thick pine top on two trestle ends with a stretcher, a back board on the wall,
    # the folded futon mat on it (Gen-san's nap)
    bx0, bx1, by = -1.55, 0.15, y1 - 0.29
    box(bx1 - bx0, 0.4, 0.045, ((bx0 + bx1) / 2, by, Z0 + 0.4), 'plywood', 0.008)
    for x in (bx0 + 0.12, bx1 - 0.12):
        for yy in (by - 0.15, by + 0.15): box(0.05, 0.05, 0.38, (x, yy, Z0 + 0.19), 'plywood', 0.005)
        box(0.05, 0.36, 0.05, (x, by, Z0 + 0.1), 'plywood', 0.005)
    box(bx1 - bx0 - 0.24, 0.04, 0.05, ((bx0 + bx1) / 2, by, Z0 + 0.1), 'plywood', 0.005)
    box(bx1 - bx0, 0.025, 0.22, ((bx0 + bx1) / 2, y1 - t - 0.025, Z0 + 0.62), 'plywood', 0.005)
    box(0.62, 0.36, 0.05, (bx1 - 0.36, by, Z0 + 0.4475), 'mat_indigo', 0.018)  # the mat, folded in three: a pillow
    box(0.6, 0.35, 0.045, (bx1 - 0.37, by + 0.005, Z0 + 0.495), 'mat_indigo', 0.018)
    box(0.58, 0.34, 0.04, (bx1 - 0.375, by + 0.01, Z0 + 0.5375), 'mat_indigo', 0.016)
    # the coat rail by the door (the game hangs the helmets on its hooks), the boots under it
    box(0.52, 0.02, 0.07, (-1.46, y0 + t + 0.01, Z0 + 1.62), 'plywood', 0.004)
    for x in (-1.6, -1.32):
        bar((x, y0 + t + 0.02, Z0 + 1.62), (x, y0 + t + 0.1, Z0 + 1.66), 0.008, 'steel_worn', 6)
        bar((x, y0 + t + 0.1, Z0 + 1.66), (x, y0 + t + 0.1, Z0 + 1.71), 0.008, 'steel_worn', 6)
    for k, x in enumerate((-1.62, -1.48)):  # a pair of rubber boots: a tapered shaft on a rounded foot
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(0.1, 0.27, 0.085), verts=bm.verts)
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.035, segments=2, profile=0.5, affect='EDGES')
        xform(bm, (x, y0 + t + 0.17 + k * 0.03, Z0 + 0.0425), (0, 0, 0.06 * (k * 2 - 1))); uv_planar(bm, 2.0); obj(bm, 'boots_rubber')
        cyl(0.052, 0.3, (x, y0 + t + 0.1 + k * 0.03, Z0 + 0.08 + 0.15), 'boots_rubber', n=10, r2=0.058)
        cyl(0.06, 0.025, (x, y0 + t + 0.1 + k * 0.03, Z0 + 0.39), 'boots_rubber', n=10)


{'rw_breaker': rw_breaker, 'rw_tube': rw_tube, 'rw_flag': rw_flag, 'rw_plate': rw_plate, 'rw_fence': rw_fence, 'rw_hut': rw_hut}[what]()
finish(parts, out, smooth=False, apply_mods=True)
