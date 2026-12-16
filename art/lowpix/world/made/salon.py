"""Our own salon pieces for the tokoya (src/world/Tokoya.js; the dressing room's set, src/dressing/salon.js), modelled
to real sizes with lathed and extruded profiles, chamfered edges and hand-painted pixel textures (salon_tex.py); the
shop itself and its fittings are tokoya.py:
  dryer      a 1960s hood dryer on a stand: weighted chrome foot, a telescoping pole with its collar, a yoke, the mint
             bonnet with a chrome rim and its vent crown
  scissors   cutting shears, two halves on a pivot (separate materials, so the game opens and closes them)
  comb       a tortoiseshell cutting comb (fine and coarse teeth)
  brush      a round make-up brush: lacquered handle, brass ferrule, a domed tuft
  bottles    a row of four salon bottles (tonic, shampoo, hair oil, a scent) with lathed shoulders and caps
  opchair    the styling chair, a 1960s hydraulic operating chair: a cream-enamel cast base with a chrome band, the
             column shroud, rubber bellows and the chrome piston, a pump pedal; a swivel hub under an enamel seat pan
             with a domed brown vinyl cushion and chrome trim; chrome tube armrests with padded tops; a reclining
             back of four channel-tufted rolls on an enamel shell, a headrest on chrome bars; a hinged leg rest (two
             rolls on chrome rails, a chrome footplate with a rubber tread). Beside it, on its own weighted base, the
             operating lamp: a chrome post, a parallel arm with its spring housing, a yoke and an oval enamel reflector
             with a chrome rim and a prismatic lens, side handles; and the instrument tray on a swing arm. The parts
             that move in the game are kept apart by material tag (name@base / @seat / @back / @foot / @post / @arm /
             @yoke / @head / @tray: src/dressing/opchair.js hinges them); about 8k triangles.
Front = Blender -y (glTF +z), up = +z. Rebuild: tools/blender.sh art/lowpix/world/made/salon.py -- <name> <out.glb> <tex dir>"""
import bpy, bmesh, sys, os, math
from mathutils import Vector

name, out, td = sys.argv[-3], sys.argv[-2], sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
MATS = {}
def mat(n, rough=0.6, metal=0.0):
    if n in MATS: return MATS[n]
    m = bpy.data.materials.new(n); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    i = m.node_tree.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(os.path.join(td, n + '.png')); i.interpolation = 'Closest'
    m.node_tree.links.new(i.outputs['Color'], b.inputs['Base Color'])
    MATS[n] = m; return m

def mtag(n, tag, rough=0.6, metal=0.0):
    """A material for a part that moves on its own in the game: its texture n, named n@tag (one image shared)."""
    key = n + '@' + tag
    if key in MATS: return MATS[key]
    m = bpy.data.materials.new(key); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    i = m.node_tree.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(os.path.join(td, n + '.png'), check_existing=True); i.interpolation = 'Closest'
    m.node_tree.links.new(i.outputs['Color'], b.inputs['Base Color'])
    MATS[key] = m; return m

PARTS = []
def obj_from_bm(bm, m, uv='box', k=1.0, region=None, smooth=False):
    """A mesh object from a bmesh, with its material and UVs: 'box' = each face projected on its main axis (metres * k,
    so a 1 m texture tiles once a metre at k = 1), 'cyl' = around z (u by angle, v by height), 'plan' = top view into
    region (u0, v0, u1, v1) over the object's own x / y span."""
    me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('p', me); bpy.context.collection.objects.link(o)
    me.materials.append(m)
    uvl = me.uv_layers.new()
    xs = [v.co.x for v in me.vertices] or [0]; ys = [v.co.y for v in me.vertices] or [0]; zs = [v.co.z for v in me.vertices] or [0]
    x0, x1, y0, y1, z0, z1 = min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)
    for poly in me.polygons:
        n = poly.normal
        cx = sum(me.vertices[i].co.x for i in poly.vertices) / len(poly.vertices)
        cy = sum(me.vertices[i].co.y for i in poly.vertices) / len(poly.vertices)
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            if uv == 'box':
                ax = max(range(3), key=lambda i: abs(n[i]))
                u, v = (co.y, co.z) if ax == 0 else (co.x, co.z) if ax == 1 else (co.x, co.y)
                uvl.data[li].uv = (u * k, v * k)
            elif uv == 'cyl':
                a = math.atan2(co.y, co.x)
                if a < 0: a += 2 * math.pi
                ac = math.atan2(cy, cx)
                if ac < 0: ac += 2 * math.pi
                if abs(a - ac) > math.pi: a += 2 * math.pi if a < ac else -2 * math.pi
                u = a / (2 * math.pi)
                if region: uvl.data[li].uv = (region[0] + (region[2] - region[0]) * (u % 1.0001), region[1] + (region[3] - region[1]) * ((co.z - z0) / max(1e-6, z1 - z0)))
                else: uvl.data[li].uv = (u * k, co.z * k)
            elif uv == 'plan':
                r = region or (0, 0, 1, 1)
                uvl.data[li].uv = (r[0] + (r[2] - r[0]) * (co.x - x0) / max(1e-6, x1 - x0), r[1] + (r[3] - r[1]) * (co.y - y0) / max(1e-6, y1 - y0))
    for p in me.polygons: p.use_smooth = smooth
    PARTS.append(o); return o

def bevel_all(bm, w=0.004, seg=1):
    bmesh.ops.bevel(bm, geom=list(bm.edges) + list(bm.verts), offset=w, segments=seg, affect='EDGES', profile=0.5, clamp_overlap=True)

def box(x0, y0, z0, x1, y1, z1, m, bev=0.004, k=1.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector(((x0 + x1) / 2 + v.co.x * (x1 - x0), (y0 + y1) / 2 + v.co.y * (y1 - y0), (z0 + z1) / 2 + v.co.z * (z1 - z0)))
    if bev: bevel_all(bm, bev)
    return obj_from_bm(bm, m, 'box', k)

def lathe(prof, m, segs=16, axis='z', at=(0, 0, 0), uv='cyl', k=1.0, region=None, smooth=True, cap_top=True, cap_bot=True, rot=None):
    """Turn a profile [(r, h), ...] (bottom to top) about z; h along the axis. axis 'z' upright, '-y' pointing at the room."""
    bm = bmesh.new(); rings = []
    for (r, h) in prof:
        ring = []
        for i in range(segs):
            a = 2 * math.pi * i / segs
            ring.append(bm.verts.new((r * math.cos(a), r * math.sin(a), h)) if r > 1e-6 else None)
        if r <= 1e-6: ring = [bm.verts.new((0, 0, h))] * segs
        rings.append(ring)
    for j in range(len(rings) - 1):
        A, B = rings[j], rings[j + 1]
        for i in range(segs):
            a0, a1, b0, b1 = A[i], A[(i + 1) % segs], B[i], B[(i + 1) % segs]
            vs = []
            for v in (a0, a1, b1, b0):
                if v not in vs: vs.append(v)
            if len(vs) >= 3:
                try: bm.faces.new(vs)
                except ValueError: pass
    if cap_bot and prof[0][0] > 1e-6: bm.faces.new(list(reversed(rings[0])))
    if cap_top and prof[-1][0] > 1e-6: bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if axis == '-y': bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=__import__('mathutils').Matrix.Rotation(math.pi / 2, 3, 'X'))
    if rot is not None: bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=rot)
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(at))
    return obj_from_bm(bm, m, uv if axis == 'z' and rot is None else 'box', k, region, smooth)

def rrect(w, h, r, n=5):
    """A rounded rectangle's outline (counter-clockwise, x across, z up, centred), n points per corner."""
    pts = []
    for cx, cz, a0 in [(w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)]:
        for i in range(n):
            a = math.radians(a0 + 90 * i / (n - 1))
            pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return pts

def loft(loops, m, closed=True, k=1.0, cap_first=False, cap_last=False, smooth=False):
    """Skin consecutive loops of 3D points (same count) into quads."""
    bm = bmesh.new()
    V = [[bm.verts.new(p) for p in L] for L in loops]
    n = len(loops[0])
    for j in range(len(V) - 1):
        for i in range(n if closed else n - 1):
            try: bm.faces.new((V[j][i], V[j][(i + 1) % n], V[j + 1][(i + 1) % n], V[j + 1][i]))
            except ValueError: pass
    if cap_first: bm.faces.new(list(reversed(V[0])))
    if cap_last: bm.faces.new(V[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(bm, m, 'box', k, smooth=smooth)

def extrude2d(pts, depth, m, y0=0.0, k=1.0, bev=0.0, plane='xz', holes=()):
    """A flat shape (outline in x/z, or x/y for 'xy') extruded by depth along -y (or +z)."""
    bm = bmesh.new()
    def P(x, z, d): return (x, y0 - d, z) if plane == 'xz' else (x, z, y0 + d)
    front = [bm.verts.new(P(x, z, depth)) for x, z in pts]
    back = [bm.verts.new(P(x, z, 0)) for x, z in pts]
    bm.faces.new(front); bm.faces.new(list(reversed(back)))
    n = len(pts)
    for i in range(n):
        bm.faces.new((back[i], back[(i + 1) % n], front[(i + 1) % n], front[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bev: bevel_all(bm, bev)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    return obj_from_bm(bm, m, 'box', k)

def ring2d(outer, inner, depth, m, y0=0.0, k=1.0, plane='xz'):
    """A flat ring (a frame) between two outlines of the same point count, extruded."""
    def P(x, z, d): return (x, y0 - d, z) if plane == 'xz' else (x, z, y0 + d)
    loops = [[P(x, z, 0) for x, z in outer], [P(x, z, depth) for x, z in outer], [P(x, z, depth) for x, z in inner], [P(x, z, 0) for x, z in inner]]
    return loft(loops + [loops[0]], m, k=k)

def finish(smooth_names=()):
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in PARTS: o.select_set(True)
    bpy.context.view_layer.objects.active = PARTS[0]
    bpy.ops.object.join()
    o = bpy.context.active_object
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_apply=True)
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    print('ok', out, 'tris', tris)

# ------------------------------------------------------------------------------------------------------------- models
def dryer():
    chrome, mint, inner, gold = mat('chrome', 0.2, 0.8), mat('plastic_mint', 0.4), mat('dark_inner', 0.8), mat('gold', 0.3, 0.6)
    # the weighted foot and the pole with its height collar
    lathe([(0.235, 0), (0.235, 0.014), (0.22, 0.03), (0.16, 0.05), (0.06, 0.066), (0.03, 0.09), (0.03, 0.1)], chrome, segs=24, k=4, cap_bot=False)
    lathe([(0.016, 0.1), (0.016, 0.72)], chrome, segs=10, k=4, cap_bot=False, cap_top=False)
    lathe([(0.026, 0.70), (0.03, 0.71), (0.03, 0.76), (0.024, 0.78), (0.012, 0.79)], chrome, segs=12, k=4, cap_bot=False)
    lathe([(0.012, 0.76), (0.012, 1.0)], chrome, segs=10, k=4, cap_bot=False, cap_top=False)
    # a knob on the collar
    lathe([(0.012, 0), (0.012, 0.03), (0.02, 0.035), (0.02, 0.05), (0.0, 0.052)], mint, segs=10, axis='-y', rot=__import__('mathutils').Matrix.Rotation(math.pi, 3, 'Z'), at=(0, 0.03, 0.735), k=6)
    # the yoke: a curved arm from the pole top to the bonnet's two pivots (tubes swept along curves)
    def tube(pts, rad, m):
        cu = bpy.data.curves.new('t', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = rad; cu.bevel_resolution = 1; cu.resolution_u = 4
        sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
        for i, p in enumerate(pts): sp.points[i].co = (p[0], p[1], p[2], 1)
        o = bpy.data.objects.new('t', cu); bpy.context.collection.objects.link(o)
        bpy.context.view_layer.objects.active = o; o.select_set(True)
        bpy.ops.object.convert(target='MESH'); o.select_set(False)
        bm = bmesh.new(); bm.from_mesh(o.data); bpy.data.objects.remove(o)
        return obj_from_bm(bm, m, 'box', 4, smooth=True)
    hc = Vector((0, -0.12, 1.2))  # the bonnet's centre
    tube([(0, 0, 0.99), (0, -0.02, 1.03), (0, -0.05, 1.05), (0.12, -0.07, 1.06), (0.25, -0.1, 1.12), (0.255, -0.12, 1.2)], 0.011, chrome)
    tube([(0.12, -0.07, 1.06), (-0.12, -0.07, 1.06), (-0.25, -0.1, 1.12), (-0.255, -0.12, 1.2)], 0.011, chrome)
    for s in (-1, 1):
        lathe([(0.022, 0), (0.022, 0.016), (0.0, 0.018)], gold, segs=10, axis='-y', rot=__import__('mathutils').Matrix.Rotation(s * math.pi / 2, 3, 'Z'), at=(s * 0.238, -0.12, 1.2), k=6)
    # the bonnet: a domed shell tilted forward, its mouth facing down toward the seat in front
    tilt = __import__('mathutils').Matrix.Rotation(math.radians(-38), 3, 'X')
    shell = [(0.225, 0.0), (0.232, 0.03), (0.236, 0.08), (0.232, 0.14), (0.218, 0.2), (0.19, 0.26), (0.15, 0.30), (0.10, 0.33), (0.05, 0.345), (0.0, 0.35)]
    def place(prof, m, cap_t=False, cap_b=False, segs=24, flip=False):
        o = lathe([(r, h - 0.17) for r, h in prof], m, segs=segs, rot=tilt, at=tuple(hc), k=3, cap_top=cap_t, cap_bot=cap_b)
        if flip:
            for p in o.data.polygons: p.flip()
        return o
    place(shell, mint)
    place([(r - 0.012, h) for r, h in shell[:-1]] + [(0.0, 0.338)], inner, flip=True)
    place([(0.214, -0.004), (0.24, -0.004), (0.244, 0.012), (0.24, 0.04), (0.236, 0.05)], chrome)  # the rim band
    place([(0.11, 0.33), (0.13, 0.325), (0.12, 0.345), (0.07, 0.362), (0.0, 0.368)], chrome)        # the vent crown
    finish()

def scissors():
    s1, s2, gold = mat('steel', 0.25, 0.8), mat('steel2', 0.25, 0.8), mat('gold', 0.3, 0.6)
    # one half in the x/y plane (lying flat, the pivot at the origin): a long tapered blade forward (+x) and the shank
    # back to a finger ring; the other half is its mirror, a sheet's thickness above
    blade = [(0.0, -0.006), (0.03, -0.007), (0.07, -0.0055), (0.098, -0.0025), (0.105, 0.0), (0.09, 0.0015), (0.05, 0.003), (0.012, 0.004), (0.0, 0.0065), (-0.016, 0.007), (-0.03, 0.01), (-0.04, 0.012), (-0.04, 0.005), (-0.02, -0.004)]
    def half(sign, m, z0):
        pts = [(x, y * sign) for x, y in blade]
        if sign < 0: pts = list(reversed(pts))
        extrude2d(pts, 0.0028, m, y0=z0, plane='xy', bev=0.0006, k=40)
        # the finger ring (an oval ring) at the end of the shank
        cx, cy = -0.058, 0.02 * sign
        outer = [(cx + 0.02 * math.cos(a), cy + 0.016 * math.sin(a)) for a in [2 * math.pi * i / 14 for i in range(14)]]
        inner = [(cx + 0.013 * math.cos(a), cy + 0.009 * math.sin(a)) for a in [2 * math.pi * i / 14 for i in range(14)]]
        ring2d(outer, inner, 0.0034, m, y0=z0 - 0.0003, plane='xy', k=40)
        extrude2d([(-0.042, 0.004 * sign), (-0.036, 0.013 * sign), (-0.045, 0.016 * sign), (-0.05, 0.008 * sign)][:: 1 if sign > 0 else -1], 0.0028, m, y0=z0, plane='xy', k=40)
    half(1, s1, 0.0)
    half(-1, s2, 0.003)
    lathe([(0.0045, -0.0004), (0.0045, 0.0062), (0.0035, 0.0068), (0.0, 0.007)], gold, segs=10, k=60)
    finish()

def comb():
    m = mat('tortoise', 0.4)
    L, Hb = 0.18, 0.012
    pts = [(-L / 2, 0.0), (-L / 2 - 0.002, Hb), (-L / 2 + 0.004, Hb + 0.012)]
    # the spine across the top, the teeth hanging below (coarse on the left half, fine on the right)
    top = [(L / 2 - 0.004, Hb + 0.012), (L / 2 + 0.002, Hb), (L / 2, 0.0)]
    teeth = []
    x = L / 2 - 0.002
    while x > -L / 2 + 0.004:
        fine = x > 0
        w, gap = (0.0016, 0.0016) if fine else (0.0028, 0.0026)
        ln = 0.022 if fine else 0.028
        teeth += [(x, 0.0), (x, -ln + 0.002), (x - w / 2, -ln), (x - w, -ln + 0.002), (x - w, 0.0)]
        x -= w + gap
    outline = [(-L / 2 + 0.004, Hb + 0.012)] + top[:-1] + teeth + [(-L / 2, 0.0), (-L / 2 - 0.002, Hb)]
    extrude2d(outline, 0.003, m, y0=0.0015, k=30)
    finish()

def brush():
    red, gold, bristle = mat('lacquer_red', 0.3), mat('gold', 0.3, 0.6), mat('bristle', 0.9)
    lathe([(0.0, 0.0), (0.004, 0.002), (0.0055, 0.02), (0.0065, 0.07), (0.0075, 0.1), (0.0085, 0.112)], red, segs=10, k=12, cap_bot=False)
    lathe([(0.0085, 0.11), (0.0095, 0.114), (0.0105, 0.13), (0.0115, 0.142), (0.012, 0.146)], gold, segs=12, k=12, cap_bot=False, cap_top=False)
    lathe([(0.0115, 0.145), (0.016, 0.152), (0.019, 0.162), (0.0195, 0.172), (0.017, 0.18), (0.011, 0.186), (0.0, 0.188)], bristle, segs=12, region=(0, 0, 1, 1), cap_bot=True)
    finish()

def bottles():
    m = mat('bottles', 0.25)
    # four bottles in a row, each lathed (body in its atlas column, cap in the strip at the bottom of the atlas)
    specs = [  # x, body profile (r, h), cap profile, column
        (-0.12, [(0.026, 0), (0.028, 0.01), (0.028, 0.12), (0.022, 0.14), (0.01, 0.155), (0.009, 0.165)], [(0.011, 0.165), (0.011, 0.19), (0.0, 0.192)], 0),
        (-0.045, [(0.03, 0), (0.033, 0.012), (0.033, 0.1), (0.028, 0.115), (0.014, 0.122)], [(0.016, 0.122), (0.017, 0.14), (0.012, 0.15), (0.0, 0.151)], 1),
        (0.03, [(0.022, 0), (0.024, 0.01), (0.024, 0.1), (0.018, 0.13), (0.008, 0.15), (0.007, 0.16)], [(0.009, 0.16), (0.009, 0.178), (0.0, 0.18)], 2),
        (0.1, [(0.032, 0), (0.036, 0.008), (0.036, 0.06), (0.03, 0.075), (0.01, 0.082), (0.008, 0.09)], [(0.012, 0.09), (0.014, 0.1), (0.018, 0.112), (0.014, 0.126), (0.0, 0.13)], 3),
    ]
    for x, body, cap, col in specs:
        u0, u1 = col / 4 + 0.004, (col + 1) / 4 - 0.004
        lathe(body, m, segs=14, at=(x, 0, 0), region=(u0, 0.23, u1, 1.0), cap_top=False)
        lathe(cap, m, segs=14, at=(x, 0, 0), region=((col % 4) / 4 + 0.004, 0.0, (col % 4 + 1) / 4 - 0.004, 0.2))
    finish()

def tube(pts, rad, m, segs=8, k=6, cap=True):
    """A round tube along a polyline of 3D points (a bent rod)."""
    bm = bmesh.new(); rings = []
    P = [Vector(p) for p in pts]
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        a = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
        u = t.cross(a).normalized(); v = t.cross(u).normalized()
        rings.append([bm.verts.new(p + (u * math.cos(2 * math.pi * j / segs) + v * math.sin(2 * math.pi * j / segs)) * rad) for j in range(segs)])
    for A, B in zip(rings, rings[1:]):
        for j in range(segs): bm.faces.new((A[j], A[(j + 1) % segs], B[(j + 1) % segs], B[j]))
    if cap: bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(bm, m, 'box', k, smooth=True)

def pad(cx, cy, w, d, z0, h, r, m, b=0.012, crown=0.012, k=2.0, n=4):
    """An upholstered pad lying flat (w across x, d along y, h thick from z0 up): a rounded-rectangle cushion with a
    rolled lower edge, straight sides, a rolled top edge and a domed crown."""
    def L(ww, dd, rr, z): return [(cx + x, cy + y, z) for x, y in rrect(ww, dd, max(0.004, rr), n)]
    loops = [L(w - 2 * b, d - 2 * b, r - b, z0), L(w, d, r, z0 + b), L(w, d, r, z0 + h - b), L(w - 1.6 * b, d - 1.6 * b, r - b, z0 + h), L(w - 5 * b, d - 5 * b, r - 2.5 * b, z0 + h + crown)]
    return loft(loops, m, k=k, cap_first=True, cap_last=True, smooth=True)

def xf(objs, M):
    """Move / turn finished parts (their UVs were laid out before, so the texture rides along)."""
    for o in objs: o.data.transform(M)

def opchair():
    from mathutils import Matrix
    R = lambda deg, ax: Matrix.Rotation(math.radians(deg), 4, ax)
    T = lambda x, y, z: Matrix.Translation((x, y, z))
    about = lambda M, x, y, z: T(x, y, z) @ M @ T(-x, -y, -z)
    def mats(tag):
        return dict(vin=mtag('vinyl', tag, 0.45), cream=mtag('lacquer_cream', tag, 0.35), chrome=mtag('chrome', tag, 0.2, 0.8), chromev=mtag('chrome_v', tag, 0.2, 0.8),
                    rub=mtag('rubber', tag, 0.9), steel=mtag('steel', tag, 0.3, 0.6), lens=mtag('lens', tag, 0.1))
    def since(i): return PARTS[i:]
    # ---------------------------------------------------------------- the base (stays put): cast plate, shroud, bellows, piston, pedal
    M = mats('base')
    lathe([(0.302, 0.0), (0.304, 0.004), (0.304, 0.014), (0.298, 0.018)], M['chrome'], segs=32, k=4, cap_top=False)
    lathe([(0.298, 0.018), (0.29, 0.028), (0.262, 0.042), (0.2, 0.054), (0.13, 0.06), (0.118, 0.064)], M['cream'], segs=32, k=2, cap_bot=False, cap_top=False)
    lathe([(0.118, 0.064), (0.116, 0.078), (0.1, 0.092), (0.092, 0.27), (0.097, 0.278), (0.097, 0.29), (0.086, 0.296)], M['cream'], segs=24, k=2, cap_bot=False)
    bell = []
    for i in range(10): bell.append((0.08 if i % 2 == 0 else 0.066, 0.294 + i * 0.0115))
    lathe(bell, M['rub'], segs=20, k=4, cap_bot=False, cap_top=False)
    lathe([(0.052, 0.396), (0.052, 0.404), (0.043, 0.41), (0.043, 0.458), (0.0, 0.459)], M['chrome'], segs=16, k=4, cap_bot=False)
    # the pump pedal on her side: a chrome lever out of the shroud's foot, a rubber pad on its end
    lathe([(0.024, 0.0), (0.024, 0.05), (0.0, 0.052)], M['chrome'], segs=10, rot=R(90, 'Y').to_3x3() @ R(35, 'Z').to_3x3(), at=(-0.1, -0.07, 0.07), k=6)
    tube([(-0.11, -0.08, 0.07), (-0.2, -0.15, 0.075), (-0.27, -0.2, 0.085)], 0.011, M['chrome'], k=6)
    i0 = len(PARTS)
    box(-0.05, -0.04, -0.012, 0.05, 0.04, 0.012, M['rub'], bev=0.004, k=4)
    xf(since(i0), about(R(-35, 'Z'), 0, 0, 0) @ T(0, 0, 0)); xf(since(i0), T(-0.285, -0.215, 0.092))
    # ---------------------------------------------------------------- the seat (turns, tilts): hub, frame, pan, cushion, arms
    M = mats('seat')
    lathe([(0.1, 0.458), (0.1, 0.466), (0.092, 0.474), (0.06, 0.478)], M['chrome'], segs=24, k=4, cap_bot=True, cap_top=False)
    box(-0.16, -0.14, 0.474, 0.16, 0.18, 0.505, M['chrome'], bev=0.006, k=4)
    def loopxy(w, d, r, z, cy=0.02): return [(x, y + cy, z) for x, y in rrect(w, d, r, 5)]
    loft([loopxy(0.38, 0.4, 0.05, 0.503), loopxy(0.49, 0.5, 0.07, 0.52), loopxy(0.53, 0.53, 0.08, 0.545), loopxy(0.525, 0.525, 0.078, 0.556)], M['cream'], k=2, cap_first=True, cap_last=True)
    loft([loopxy(0.527, 0.527, 0.079, 0.553), loopxy(0.531, 0.531, 0.081, 0.557), loopxy(0.531, 0.531, 0.081, 0.562), loopxy(0.524, 0.524, 0.078, 0.566)], M['chrome'], k=4)
    pad(0, 0.02, 0.5, 0.5, 0.558, 0.06, 0.07, M['vin'], b=0.014, crown=0.012)
    for sx in (-1, 1):
        tube([(sx * 0.15, 0.15, 0.49), (sx * 0.27, 0.15, 0.52), (sx * 0.31, 0.13, 0.62), (sx * 0.315, 0.1, 0.76)], 0.012, M['chromev'], k=6)
        tube([(sx * 0.15, -0.12, 0.49), (sx * 0.27, -0.14, 0.52), (sx * 0.31, -0.17, 0.64), (sx * 0.315, -0.18, 0.76)], 0.012, M['chromev'], k=6)
        box(sx * 0.315 - 0.034, -0.23, 0.758, sx * 0.315 + 0.034, 0.16, 0.776, M['cream'], bev=0.005, k=2)
        pad(sx * 0.315, -0.035, 0.074, 0.4, 0.776, 0.036, 0.03, M['vin'], b=0.008, crown=0.006)
    # ---------------------------------------------------------------- the back (reclines about its hinge at the seat's back edge)
    M = mats('back')
    i0 = len(PARTS)
    for i in range(4):
        j = len(PARTS)
        pad(-0.18 + 0.12 * i, 0, 0.118, 0.6, 0, 0.07, 0.045, M['vin'], b=0.012, crown=0.012)
        xf(since(j), R(90, 'X')); xf(since(j), T(0, 0.35, 0.94))
    def loopxz(w, h, r, y, cz): return [(x, y, z + cz) for x, z in rrect(w, h, r, 5)]
    loft([loopxz(0.5, 0.62, 0.06, 0.348, 0.94), loopxz(0.524, 0.644, 0.07, 0.358, 0.94), loopxz(0.524, 0.644, 0.07, 0.374, 0.94), loopxz(0.49, 0.61, 0.055, 0.39, 0.94)], M['cream'], k=2, cap_last=True)
    loft([loopxz(0.53, 0.65, 0.072, 0.352, 0.94), loopxz(0.534, 0.654, 0.074, 0.357, 0.94), loopxz(0.53, 0.65, 0.072, 0.362, 0.94)], M['chrome'], k=4)
    for sx in (-1, 1):
        tube([(sx * 0.07, 0.392, 1.06), (sx * 0.07, 0.395, 1.2), (sx * 0.07, 0.39, 1.33)], 0.011, M['chromev'], k=6)
        lathe([(0.022, -0.035), (0.022, 0.035)], M['chrome'], segs=10, rot=R(90, 'Y').to_3x3(), at=(sx * 0.235, 0.3, 0.6), k=6)
        box(sx * 0.235 - 0.02, 0.29, 0.6, sx * 0.235 + 0.02, 0.36, 0.7, M['chrome'], bev=0.004, k=4)
    box(-0.11, 0.385, 1.18, 0.11, 0.405, 1.22, M['chrome'], bev=0.005, k=4)
    loft([loopxz(0.28, 0.13, 0.05, 0.384, 1.37), loopxz(0.3, 0.15, 0.055, 0.392, 1.37), loopxz(0.29, 0.14, 0.05, 0.402, 1.37)], M['cream'], k=2, cap_last=True)
    j = len(PARTS)
    pad(0, 0, 0.3, 0.16, 0, 0.07, 0.06, M['vin'], b=0.012, crown=0.014)
    xf(since(j), R(90, 'X')); xf(since(j), T(0, 0.384, 1.37))
    xf(since(i0), about(R(-12, 'X'), 0, 0.27, 0.6))
    # ---------------------------------------------------------------- the leg rest (swings up on its hinge under the seat's front)
    M = mats('foot')
    i0 = len(PARTS)
    for sx in (-1, 1):
        j = len(PARTS)
        pad(sx * 0.101, 0, 0.2, 0.34, 0, 0.055, 0.045, M['vin'], b=0.011, crown=0.01)
        xf(since(j), R(90, 'X')); xf(since(j), T(0, -0.14, 0.36))
        tube([(sx * 0.215, -0.17, 0.545), (sx * 0.222, -0.15, 0.4), (sx * 0.222, -0.15, 0.16), (sx * 0.215, -0.17, 0.11)], 0.011, M['chromev'], k=6)
        lathe([(0.02, -0.03), (0.02, 0.03)], M['chrome'], segs=10, rot=R(90, 'Y').to_3x3(), at=(sx * 0.215, -0.17, 0.545), k=6)
    loft([loopxz(0.38, 0.32, 0.04, -0.132, 0.36), loopxz(0.4, 0.34, 0.045, -0.124, 0.36), loopxz(0.38, 0.32, 0.04, -0.112, 0.36)], M['cream'], k=2, cap_last=True)
    box(-0.215, -0.42, 0.082, 0.215, -0.13, 0.1, M['chrome'], bev=0.006, k=4)
    box(-0.2, -0.405, 0.1, 0.2, -0.15, 0.106, M['rub'], bev=0.002, k=4)
    box(-0.215, -0.43, 0.082, 0.215, -0.415, 0.122, M['chrome'], bev=0.005, k=4)  # (the toe lip)
    xf(since(i0), about(R(-9, 'X'), 0, -0.19, 0.545))
    # ---------------------------------------------------------------- the operating lamp and the tray, on their own base beside the chair (+x, a little behind)
    LX, LY = 0.66, 0.3
    M = mats('post')
    lathe([(0.2, 0.0), (0.202, 0.004), (0.202, 0.014), (0.196, 0.018)], M['chrome'], segs=24, k=4, cap_top=False, at=(LX, LY, 0))
    lathe([(0.196, 0.018), (0.186, 0.03), (0.13, 0.05), (0.06, 0.064), (0.034, 0.072)], M['cream'], segs=24, k=2, cap_bot=False, cap_top=False, at=(LX, LY, 0))
    lathe([(0.02, 0.07), (0.02, 1.6)], M['chromev'], segs=12, k=4, cap_bot=False, cap_top=False, at=(LX, LY, 0))
    lathe([(0.03, 0.93), (0.034, 0.94), (0.034, 0.975), (0.03, 0.985)], M['chrome'], segs=12, k=4, at=(LX, LY, 0))
    lathe([(0.028, 1.58), (0.034, 1.59), (0.034, 1.665), (0.026, 1.675), (0.0, 1.677)], M['cream'], segs=12, k=2, at=(LX, LY, 0))
    M = mats('arm')
    tube([(LX - 0.02, LY, 1.662), (0.1, LY, 1.642)], 0.0095, M['chrome'], k=6)
    tube([(LX - 0.02, LY, 1.592), (0.1, LY, 1.576)], 0.0095, M['chrome'], k=6)
    lathe([(0.016, 0.0), (0.02, 0.01), (0.02, 0.24), (0.016, 0.25)], M['cream'], segs=12, rot=R(-90, 'Y').to_3x3(), at=(0.52, LY, 1.62), k=2)
    lathe([(0.03, 1.57), (0.034, 1.58), (0.034, 1.67), (0.028, 1.68), (0.0, 1.682)], M['chrome'], segs=12, k=4, at=(0.08, LY, 0))
    M = mats('yoke')
    tube([(0.08, LY, 1.572), (0.08, LY, 1.535)], 0.011, M['chrome'], k=6)
    tube([(0.08 - 0.215, LY, 1.43), (0.08 - 0.215, LY, 1.53), (0.08 + 0.215, LY, 1.53), (0.08 + 0.215, LY, 1.43)], 0.0095, M['chromev'], k=6)
    M = mats('head')
    i0 = len(PARTS)
    lathe([(0.15, -0.045), (0.152, -0.03), (0.146, -0.005), (0.128, 0.022), (0.096, 0.04), (0.05, 0.05), (0.0, 0.052)], M['cream'], segs=24, k=2, cap_bot=False)
    lathe([(0.142, -0.06), (0.156, -0.058), (0.158, -0.045), (0.15, -0.042)], M['chrome'], segs=24, k=4, cap_top=False)
    lathe([(0.14, -0.054), (0.0, -0.058)], M['lens'], segs=24, uv='plan', region=(0, 0, 1, 1), cap_bot=False, cap_top=False)
    for sx in (-1, 1):
        lathe([(0.018, -0.035), (0.018, 0.035)], M['chrome'], segs=8, rot=R(90, 'Y').to_3x3(), at=(sx * 0.185, 0, 0), k=6)
        tube([(sx * 0.2, 0, -0.03), (sx * 0.25, 0, -0.06), (sx * 0.25, 0, -0.1), (sx * 0.2, 0, -0.12)], 0.009, M['chrome'], k=6)
    xf(since(i0), T(0.08, LY, 1.43))
    M = mats('tray')
    tube([(LX, LY - 0.03, 0.958), (LX, LY - 0.2, 0.958), (LX - 0.02, LY - 0.34, 0.958)], 0.011, M['chrome'], k=6)
    box(LX - 0.06, LY - 0.4, 0.95, LX + 0.02, LY - 0.33, 0.975, M['chrome'], bev=0.005, k=4)
    def loopt(w, d, r, z): return [(x + LX - 0.04, y + LY - 0.4, z) for x, y in rrect(w, d, r, 4)]
    loft([loopt(0.3, 0.22, 0.025, 0.975), loopt(0.33, 0.25, 0.03, 0.998), loopt(0.34, 0.26, 0.034, 1.0), loopt(0.322, 0.242, 0.028, 0.998), loopt(0.3, 0.22, 0.024, 0.982)], M['steel'], k=4, cap_first=True, cap_last=True)
    # (the bounds, the hinges: printed for src/dressing/opchair.js)
    xs = [v[0] for o in PARTS for v in [o.matrix_world @ vv.co for vv in o.data.vertices]]
    ys = [v[1] for o in PARTS for v in [o.matrix_world @ vv.co for vv in o.data.vertices]]
    zs = [v[2] for o in PARTS for v in [o.matrix_world @ vv.co for vv in o.data.vertices]]
    print('bounds', round(min(xs), 4), round(max(xs), 4), round(min(ys), 4), round(max(ys), 4), round(min(zs), 4), round(max(zs), 4))
    finish()

{'opchair': opchair, 'dryer': dryer, 'scissors': scissors, 'comb': comb, 'brush': brush, 'bottles': bottles}[name]()
