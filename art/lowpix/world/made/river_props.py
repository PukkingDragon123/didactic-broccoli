"""Our own props for the riverside shrine (hand-painted textures in river_tex/, painted by river_paint.py): the
offering box, the bell rope, the ema rack, the fortune stand, the fortune-tying rack and the komainu pedestals.
Modelled to size and converted by lowpix like every other world model (art/lowpix/world/world.json, src =
art/lowpix/world/made/<name>.glb). Front = Blender -y = glTF / game +z. Sizes in metres (w x h x d).
    tools/blender.sh art/lowpix/world/made/river_props.py -- <out.glb> <name>
saisen_bako     0.9 x 0.62 x 0.5   the offering box: dark oiled keyaki, a slatted V top the coins drop through, brass
                corner caps and bands, a low plinth
suzu_rope       0.3 x 1.95 x 0.3   the bell rope: a brass suzu on an iron hanger under a little cedar block, the thick
                red-and-white rope below it ending in a tassel (bottom at y 0, hang it so the block meets the eave)
ema_kake        2.0 x 1.86 x 0.5   the ema rack: two silvered cedar posts on granite footings, two hanging bars with
                brass hooks, a small gabled shingle roof (bars at 1.02 and 1.38 m, hooks every 0.12 m, face z = +0.03)
omikuji_stand   0.62 x 1.07 x 0.42 the fortune stand: a cedar stand with a sloped top, the hexagonal shaker box resting
                on it, a small slotted coin box beside it
musubi_rack     1.8 x 1.32 x 0.3   the fortune-tying rack: two posts and three ropes thick with tied paper slips
koma_base       0.64 x 0.78 x 0.64 a komainu pedestal: two granite tiers on a footing stone, its top at 0.78 m"""
import bpy, bmesh, sys, os, math, random
from mathutils import Vector, Matrix
H = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, H)
from common import setup, mat, finish
out, what = sys.argv[-2], sys.argv[-1]
TD = os.path.join(H, 'river_tex')
random.seed(1957); setup()
MS, parts = {}, []


def M(n):
    if n not in MS: MS[n] = mat(TD, n, 0.4 if n == 'brass' else 0.8, 0.6 if n in ('brass', 'iron') else 0.0)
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


def box(sx, sy, sz, loc, m, bev=0.004, rot=(0, 0, 0), seg=1):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    if bev: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bev, sx / 3, sy / 3, sz / 3), segments=seg, profile=0.5, affect='EDGES')
    xform(bm, loc, rot); uv_planar(bm)
    return obj(bm, m)


def cyl(r, h, loc, m, n=12, rot=(0, 0, 0), r2=None, uvs=1.0):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
    xform(bm, loc, rot)
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for l in f.loops:
            c = l.vert.co - Vector(loc)
            l[uv].uv = ((math.atan2(c.y, c.x) * r) * uvs, c.z * uvs) if abs(f.normal.z) < 0.5 else (c.x, c.y)
    return obj(bm, m)


def lathe(prof, n, loc, m, rot=(0, 0, 0)):
    bm = bmesh.new()
    rings = [[bm.verts.new((r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n), z)) for k in range(n)] for r, z in prof]
    for a, b in zip(rings, rings[1:]):
        for k in range(n): bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    if prof[0][0] > 0: bm.faces.new(list(reversed(rings[0])))
    if prof[-1][0] > 0: bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    xform(bm, loc, rot); uv_planar(bm)
    return obj(bm, m)


def prism(prof, length, loc, m, rot=(0, 0, 0)):
    """A closed (y, z) profile extruded along x (length), centred on loc."""
    bm = bmesh.new()
    a = [bm.verts.new((-length / 2, y, z)) for y, z in prof]
    b = [bm.verts.new((length / 2, y, z)) for y, z in prof]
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
def saisen_bako():
    W, D, Hh = 0.9, 0.5, 0.62
    box(W + 0.04, D + 0.04, 0.06, (0, 0, 0.03), 'box_wood', 0.008)                         # plinth
    box(W - 0.02, D - 0.02, 0.06, (0, 0, 0.09), 'black', 0.004)                            # recessed kick
    # the four walls (boards with an edge frame), so the V top sits inside them
    t = 0.035
    for sy in (-1, 1): box(W, t, Hh - 0.12, (0, sy * (D / 2 - t / 2), 0.12 + (Hh - 0.12) / 2), 'box_wood', 0.006)
    for sx in (-1, 1): box(t, D - 2 * t, Hh - 0.12, (sx * (W / 2 - t / 2), 0, 0.12 + (Hh - 0.12) / 2), 'box_wood', 0.006)
    box(W - 2 * t, D - 2 * t, 0.03, (0, 0, 0.14), 'box_wood', 0.003)                        # floor inside
    # the top frame
    for sy in (-1, 1): box(W + 0.03, 0.06, 0.04, (0, sy * (D / 2 - 0.02), Hh + 0.02), 'box_wood', 0.008, seg=2)
    for sx in (-1, 1): box(0.06, D + 0.03, 0.04, (sx * (W / 2 - 0.02), 0, Hh + 0.02), 'box_wood', 0.008, seg=2)
    # the slatted V: triangular slats across the box, sloping down to the middle
    n = 9
    for i in range(n):
        y = -D / 2 + t + 0.02 + i * (D - 2 * t - 0.04) / (n - 1)
        z = Hh + 0.0 - (1 - abs(i - (n - 1) / 2) / ((n - 1) / 2)) * 0.06
        prism([(-0.018, 0.0), (0.018, 0.0), (0.0, -0.045)], W - 2 * t - 0.01, (0, y, z), 'box_wood')
    # brass corner caps and a band across the front
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(0.05, 0.05, 0.05, (sx * (W / 2 - 0.005), sy * (D / 2 - 0.005), Hh + 0.02), 'brass', 0.006)
            box(0.012, 0.012, Hh - 0.16, (sx * (W / 2 + 0.002), sy * (D / 2 + 0.002), 0.14 + (Hh - 0.16) / 2), 'brass', 0.003)
    box(W - 0.1, 0.008, 0.03, (0, -D / 2 - 0.004, Hh - 0.1), 'brass', 0.003)
    box(W - 0.1, 0.008, 0.03, (0, -D / 2 - 0.004, 0.2), 'brass', 0.003)
    # the gilt crest plate in the middle of the front
    cyl(0.06, 0.01, (0, -D / 2 - 0.006, 0.38), 'brass', 16, rot=(math.pi / 2, 0, 0))


def suzu_rope():
    # the mounting block (screwed to the eave beam), the iron hanger, the bell
    box(0.2, 0.1, 0.06, (0, 0, 1.92), 'cedar_grey', 0.006)
    bar((0, 0, 1.9), (0, 0, 1.8), 0.008, 'iron', 6)
    lathe([(0.0, 1.78), (0.03, 1.78), (0.06, 1.775), (0.1, 1.75), (0.125, 1.7), (0.13, 1.66), (0.12, 1.62), (0.09, 1.595),
           (0.05, 1.585), (0.0, 1.585)], 20, (0, 0, 0), 'brass')
    box(0.18, 0.01, 0.012, (0, -0.0, 1.592), 'black', 0.002)  # the bell's slit
    # the rope: two twisted strands round each other, then a thick single rope, a binding and a tassel
    steps = 22
    for s in (0, math.pi):
        prev = None
        for i in range(steps + 1):
            z = 1.58 - i * (1.2 / steps); a = s + i * 0.9
            p = (math.cos(a) * 0.018, math.sin(a) * 0.018, z)
            if prev: bar(prev, p, 0.022, 'rope_red', 8)
            prev = p
    cyl(0.04, 0.36, (0, 0, 0.2 + 0.18), 'rope_red', 12)
    cyl(0.046, 0.05, (0, 0, 0.36), 'shide', 12)  # a white binding
    cyl(0.046, 0.05, (0, 0, 0.2), 'shide', 12)
    cyl(0.055, 0.18, (0, 0, 0.09), 'rope_red', 12, r2=0.04)  # tassel, splayed at the end
    cyl(0.03, 0.04, (0, 0, 0.0 + 0.02), 'rope_red', 10, r2=0.055)


def ema_kake():
    W = 2.0
    for sx in (-1, 1):
        x = sx * (W / 2 - 0.06)
        box(0.2, 0.2, 0.12, (x, 0, 0.06), 'granite', 0.02, seg=2)                       # footing stone
        box(0.09, 0.09, 1.66, (x, 0, 0.12 + 0.83), 'cedar_grey', 0.008)                  # post
        box(0.11, 0.4, 0.06, (x, 0, 1.7), 'cedar_grey', 0.006)                            # head beam under the roof
    for z in (1.02, 1.38):
        box(W - 0.1, 0.05, 0.06, (0, 0, z), 'cedar_grey', 0.006)                           # hanging bars
        for i in range(15):
            x = -0.84 + i * 0.12
            bar((x, -0.026, z - 0.01), (x, -0.045, z - 0.03), 0.004, 'brass', 5)          # hooks
    box(W, 0.06, 0.06, (0, 0, 1.76), 'cedar_grey', 0.006)                                  # ridge beam
    # a small gabled shingle roof, ridge along x, a ridge cap
    prism([(-0.36, 1.72), (0.0, 1.86), (0.36, 1.72), (0.36, 1.70), (0.0, 1.835), (-0.36, 1.70)], W + 0.24, (0, 0, 0), 'shingle')
    prism([(-0.05, 1.845), (0.0, 1.875), (0.05, 1.845), (0.05, 1.835), (-0.05, 1.835)], W + 0.26, (0, 0, 0), 'cedar_grey')


def omikuji_stand():
    W, D = 0.62, 0.42
    for sx in (-1, 1):
        for sy in (-1, 1): box(0.05, 0.05, 0.86, (sx * (W / 2 - 0.04), sy * (D / 2 - 0.04), 0.43), 'cedar_grey', 0.006)
    box(W - 0.06, D - 0.06, 0.03, (0, 0, 0.15), 'cedar_grey', 0.004)                       # low shelf
    box(W, D, 0.04, (0, 0, 0.88), 'cedar_grey', 0.008, rot=(-0.12, 0, 0), seg=2)          # sloped top
    box(W, 0.03, 0.06, (0, -D / 2 + 0.01, 0.93), 'cedar_grey', 0.006)                       # front lip that stops the box
    # the hexagonal shaker (mikuji-zutsu) resting on its side, its little hole toward the visitor
    lathe([(0.0, -0.13), (0.07, -0.13), (0.075, -0.12), (0.075, 0.12), (0.07, 0.13), (0.0, 0.13)], 6, (-0.1, -0.02, 0.99), 'bell_wood',
          rot=(0, math.pi / 2, 0.15))
    cyl(0.012, 0.01, (-0.235, -0.04, 0.99), 'black', 8, rot=(0, math.pi / 2, 0))
    for k in (-0.08, 0.08): cyl(0.078, 0.012, (-0.1 + k, -0.02, 0.99), 'black', 6, rot=(0, math.pi / 2, 0.15))  # iron bands
    # the coin box with its slot
    box(0.16, 0.14, 0.12, (0.18, 0.02, 0.98), 'box_wood', 0.006, rot=(-0.12, 0, 0))
    box(0.08, 0.02, 0.006, (0.18, 0.02, 1.042), 'black', 0.002, rot=(-0.12, 0, 0))


def musubi_rack():
    W = 1.8
    for sx in (-1, 1):
        x = sx * (W / 2 - 0.05)
        box(0.16, 0.16, 0.1, (x, 0, 0.05), 'granite', 0.015)
        box(0.08, 0.08, 1.2, (x, 0, 0.1 + 0.6), 'cedar_grey', 0.008)
        box(0.12, 0.12, 0.03, (x, 0, 1.315), 'cedar_grey', 0.006)
    for z in (0.78, 0.98, 1.18):
        bar((-W / 2 + 0.09, 0, z), (W / 2 - 0.09, 0, z), 0.006, 'shide', 6)
        for i in range(random.randint(16, 22)):
            x = random.uniform(-W / 2 + 0.14, W / 2 - 0.14)
            a = random.uniform(-0.5, 0.5)
            # a slip folded long and tied round the rope: a knot with two little tails
            box(0.022, 0.016, 0.016, (x, 0, z), 'slips', 0.003, rot=(0, a, 0))
            box(0.016, 0.004, 0.05, (x + 0.004, -0.008, z - 0.03), 'slips', 0.001, rot=(0, a * 0.5 + 0.2, 0))
            box(0.016, 0.004, 0.044, (x - 0.004, 0.008, z + 0.026), 'slips', 0.001, rot=(0, a * 0.5 - 0.2, 0))


def koma_base():
    box(0.64, 0.64, 0.14, (0, 0, 0.07), 'granite', 0.02, seg=2)
    box(0.54, 0.54, 0.44, (0, 0, 0.14 + 0.22), 'granite', 0.012, seg=2)
    box(0.6, 0.6, 0.06, (0, 0, 0.58 + 0.03), 'granite', 0.012, seg=2)
    box(0.5, 0.5, 0.17, (0, 0, 0.64 + 0.07), 'granite', 0.01, seg=2)


globals()[what]()
finish(parts, out, smooth=False)
