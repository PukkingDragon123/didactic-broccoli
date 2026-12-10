"""Our own beauty-salon pieces for the Glass Slipper salon (the dressing room, src/dressing/salon.js), modelled to real
sizes with lathed and extruded profiles, chamfered edges and hand-painted pixel textures (salon_tex.py):
  mirror     a Hollywood vanity mirror: a rounded cream-lacquer frame with gold beading, twelve milk-glass globe bulbs
             in chrome cups, the glass (its live reflection is laid over it in the game)
  dresser    the styling station under it: a rosewood vanity on a plinth, two pedestals of three drawers, a centre
             drawer, brass knob pulls, a moulded top
  dryer      a 1960s hood dryer on a stand: weighted chrome foot, a telescoping pole with its collar, a yoke, the mint
             bonnet with a chrome rim and its vent crown
  rug        a round wool rug (1.9 m) with a bevelled edge
  scissors   cutting shears, two halves on a pivot (separate materials, so the game opens and closes them)
  comb       a tortoiseshell cutting comb (fine and coarse teeth)
  brush      a round make-up brush: lacquered handle, brass ferrule, a domed tuft
  bottles    a row of four salon bottles (tonic, shampoo, hair oil, a scent) with lathed shoulders and caps
  sign       the salon's signboard: a moulded plum board in a gold frame (its lettering is drawn live in the game)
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
def mirror():
    cream, gold, chrome, bulb, glass = mat('lacquer_cream', 0.35), mat('gold', 0.35, 0.6), mat('chrome', 0.2, 0.8), mat('bulb', 0.3), mat('glass', 0.05)
    W, Hm, R = 1.30, 1.04, 0.15
    zc = Hm / 2
    def loop(w, h, r, y): return [(x, y, z + zc) for x, z in rrect(w, h, r, 6)]
    # the frame: back, outer side, a gold outer chamfer, the cream face, a gold inner bead, a step down to the glass
    loft([loop(W, Hm, R, 0), loop(W, Hm, R, -0.045)], cream, k=2)
    loft([loop(W, Hm, R, -0.045), loop(W - 0.024, Hm - 0.024, R - 0.012, -0.058)], gold, k=2)
    loft([loop(W - 0.024, Hm - 0.024, R - 0.012, -0.058), loop(1.08, 0.84, 0.08, -0.058)], cream, k=2)
    loft([loop(1.08, 0.84, 0.08, -0.058), loop(1.06, 0.82, 0.07, -0.066), loop(1.04, 0.80, 0.065, -0.05), loop(1.02, 0.78, 0.06, -0.036)], gold, k=2)
    # the glass (planar UVs over its own span)
    bm = bmesh.new()
    vs = [bm.verts.new((x, -0.036, z + zc)) for x, z in rrect(1.02, 0.78, 0.06, 6)]
    bm.faces.new(vs)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    me_o = obj_from_bm(bm, glass, 'box', 1)
    # glass uv: x/z span -> 0..1
    me = me_o.data
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            me.uv_layers[0].data[li].uv = ((co.x + 0.51) / 1.02, (co.z - zc + 0.39) / 0.78)
    # twelve bulbs: six across the top, three down each side
    spots = [(x, Hm - 0.075) for x in [-0.5 + i * 0.2 for i in range(6)]] + [(s * (W / 2 - 0.075), z) for s in (-1, 1) for z in (0.2, 0.45, 0.70)]
    for x, z in spots:
        lathe([(0.026, 0), (0.026, 0.006), (0.022, 0.022), (0.014, 0.03), (0.012, 0.036)], chrome, segs=12, axis='-y', at=(x, -0.058, z), k=8)
        prof = [(0.01, 0.0), (0.016, 0.008), (0.028, 0.02), (0.036, 0.036), (0.038, 0.052), (0.034, 0.066), (0.024, 0.078), (0.0, 0.084)]
        lathe(prof, bulb, segs=12, axis='-y', at=(x, -0.088, z), k=8, cap_top=False)
    finish()

def dresser():
    wood, gold = mat('rosewood', 0.55), mat('gold', 0.35, 0.6)
    W, D, Ht = 1.46, 0.5, 0.80
    k = 0.5  # (the rosewood png is 2 m)
    # plinth and the carcass: two pedestals and a back panel joined by the top
    box(-W / 2 + 0.02, -D / 2 + 0.03, 0.0, -0.18, D / 2, 0.07, wood, k=k)
    box(0.18, -D / 2 + 0.03, 0.0, W / 2 - 0.02, D / 2, 0.07, wood, k=k)
    box(-W / 2 + 0.03, -D / 2 + 0.04, 0.07, -0.2, D / 2 - 0.01, Ht - 0.04, wood, k=k)
    box(0.2, -D / 2 + 0.04, 0.07, W / 2 - 0.03, D / 2 - 0.01, Ht - 0.04, wood, k=k)
    box(-0.2, D / 2 - 0.04, 0.3, 0.2, D / 2 - 0.01, Ht - 0.04, wood, k=k)            # the back in the knee hole
    box(-0.2, -D / 2 + 0.06, Ht - 0.14, 0.2, D / 2 - 0.04, Ht - 0.04, wood, k=k)      # the centre drawer box
    # the moulded top: a rounded slab with a chamfered lip
    def top(w, d, z, r): return [(x, y, z) for x, y in [(p[0], p[1]) for p in rrect(w, d, r, 5)]]
    loft([top(W, D + 0.02, Ht - 0.04, 0.05), top(W + 0.02, D + 0.04, Ht - 0.025, 0.06), top(W + 0.02, D + 0.04, Ht - 0.008, 0.06), top(W, D + 0.02, Ht, 0.05)], wood, k=k, cap_last=True)
    # drawer fronts (proud of the carcass, chamfered) and brass knobs
    fy = -D / 2 + 0.04
    rows = [(0.09, 0.30), (0.31, 0.52), (0.53, Ht - 0.06)]
    for sx in (-1, 1):
        x0, x1 = (-W / 2 + 0.045, -0.215) if sx < 0 else (0.215, W / 2 - 0.045)
        for z0, z1 in rows:
            box(x0, fy - 0.014, z0 + 0.006, x1, fy, z1 - 0.006, wood, bev=0.006, k=k)
            box(x0 + 0.03, fy - 0.019, z0 + 0.03, x1 - 0.03, fy - 0.013, z1 - 0.03, wood, bev=0.003, k=k)  # the raised panel
            lathe([(0.008, 0), (0.008, 0.012), (0.016, 0.02), (0.017, 0.026), (0.012, 0.03), (0.0, 0.031)], gold, segs=10, axis='-y', at=((x0 + x1) / 2, fy - 0.019, (z0 + z1) / 2), k=8)
    box(-0.185, fy - 0.014, Ht - 0.13, 0.185, fy + 0.02, Ht - 0.05, wood, bev=0.005, k=k)
    lathe([(0.007, 0), (0.007, 0.01), (0.014, 0.018), (0.015, 0.024), (0.0, 0.026)], gold, segs=10, axis='-y', at=(0, fy - 0.014, Ht - 0.09), k=8)
    # little turned feet under the plinth corners
    for x in (-W / 2 + 0.06, -0.24, 0.24, W / 2 - 0.06):
        for y in (-D / 2 + 0.07, D / 2 - 0.04):
            pass
    finish()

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

def rug():
    m = mat('rug', 0.95)
    R = 0.95
    bm = bmesh.new(); n = 64
    def ring(r, z): return [bm.verts.new((r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), z)) for i in range(n)]
    c = bm.verts.new((0, 0, 0.012))
    top = ring(R - 0.012, 0.012); edge = ring(R, 0.006); bot = ring(R - 0.006, 0.0)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((c, top[i], top[j]))
        bm.faces.new((top[i], edge[i], edge[j], top[j]))
        bm.faces.new((edge[i], bot[i], bot[j], edge[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = obj_from_bm(bm, m, 'plan', region=(0, 0, 1, 1))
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

def sign():
    face, gold = mat('sign_face', 0.35), mat('gold', 0.3, 0.6)
    W, Hs = 1.2, 0.34
    zc = Hs / 2
    def loop(w, h, r, y): return [(x, y, z + zc) for x, z in rrect(w, h, r, 5)]
    loft([loop(W, Hs, 0.06, 0), loop(W, Hs, 0.06, -0.03), loop(W - 0.02, Hs - 0.02, 0.05, -0.04), loop(W - 0.05, Hs - 0.05, 0.035, -0.04), loop(W - 0.07, Hs - 0.07, 0.03, -0.03)], gold, k=3)
    bm = bmesh.new(); vs = [bm.verts.new(p) for p in loop(W - 0.07, Hs - 0.07, 0.03, -0.03)]; bm.faces.new(vs)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    obj_from_bm(bm, face, 'box', 1)
    finish()

# ------------------------------------------------------------------------------------------------------------- the rooms
# The wardrobe rooms' furniture (src/dressing/rooms.js): the hat wall's shelves and the milliner's head forms the hats sit
# on, the garment rails, the peg rail for bags, the stepped shoe shelf. Rosewood, brass, the linen canvas.

def headform():
    """A milliner's head form: a featureless linen-covered head (the size of a wearer's head: the hats are fitted to it
    in the game's head units, the head-bone origin 0.15 m above the base) on a short turned rosewood stand."""
    linen, wood, gold = mat('linen', 0.9), mat('rosewood', 0.5), mat('gold', 0.35, 0.6)
    O = 0.15
    # head and neck in one lathe (r across, h above O), then made deeper than wide and the face pushed forward
    prof = [(0.034, -0.118), (0.035, -0.09), (0.037, -0.06), (0.045, -0.042), (0.056, -0.028), (0.064, -0.006), (0.07, 0.025),
            (0.074, 0.06), (0.076, 0.095), (0.074, 0.125), (0.068, 0.148), (0.058, 0.166), (0.044, 0.18), (0.026, 0.19), (0.0, 0.194)]
    bm = bmesh.new(); rings = []; segs = 18
    for (r, h) in prof:
        ring = []
        for i in range(segs):
            a = 2 * math.pi * i / segs
            if r <= 1e-6: ring = [bm.verts.new((0, 0, O + h))] * segs; break
            # deeper than wide (1.22), the face (-y) fuller than the back of the head; the neck stays round and set back
            head = max(0.0, min(1.0, (h + 0.05) / 0.06))
            x, y = r * math.cos(a), r * math.sin(a)
            y *= 1.0 + 0.22 * head
            y -= 0.028 * head
            if y < 0: y *= 1.0 + 0.06 * head  # (a little more in front: the brow and the cheeks)
            ring.append(bm.verts.new((x, y, O + h)))
        rings.append(ring)
    for j in range(len(rings) - 1):
        A, B = rings[j], rings[j + 1]
        for i in range(segs):
            vs = []
            for v in (A[i], A[(i + 1) % segs], B[(i + 1) % segs], B[i]):
                if v not in vs: vs.append(v)
            if len(vs) >= 3:
                try: bm.faces.new(vs)
                except ValueError: pass
    bm.faces.new(list(reversed(rings[0])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = obj_from_bm(bm, linen, 'cyl', k=2.2, smooth=True)
    # the collar the neck stands in, the spindle and the turned base
    lathe([(0.044, 0.026), (0.048, 0.03), (0.046, 0.036), (0.038, 0.04), (0.036, 0.034)], gold, segs=16, k=6, cap_bot=False, cap_top=False)
    lathe([(0.074, 0.0), (0.076, 0.006), (0.074, 0.012), (0.064, 0.016), (0.03, 0.019), (0.022, 0.024), (0.024, 0.028), (0.04, 0.029), (0.0, 0.03)], wood, segs=18, k=2)
    finish()

def hatshelf():
    """A rosewood wall shelf for the hat wall, 1.9 m: a moulded board on three brass brackets."""
    wood, gold = mat('rosewood', 0.5), mat('gold', 0.35, 0.6)
    L, D, T = 1.9, 0.3, 0.032
    # the board, its front edge rounded over (a loft of the profile along x)
    prof = [(0.0, 0.0), (-D + 0.012, 0.0), (-D, 0.006), (-D - 0.004, T * 0.5), (-D, T - 0.006), (-D + 0.012, T), (0.0, T)]
    loft([[(-L / 2, y, z) for y, z in prof], [(L / 2, y, z) for y, z in prof]], wood, closed=True, k=0.5, cap_first=True, cap_last=True)
    # a rail at the back (keeps the forms off the wall) and three brackets: a brass knee under the board
    box(-L / 2, -0.03, T, L / 2, 0.0, T + 0.05, wood, bev=0.004, k=0.5)
    for x in (-L / 2 + 0.16, 0.0, L / 2 - 0.16):
        pts = [(0.0, 0.0), (0.0, -0.2), (-0.03, -0.2), (-0.03, -0.12), (-0.2, -0.0)]
        extrude2d([(px_, pz) for px_, pz in [(-p[1], p[0]) for p in pts]], 0.018, gold, y0=0.0, k=6, bev=0.002, plane='xz')
        o = PARTS[-1]
        for v in o.data.vertices:
            v.co = Vector((x + (v.co.y + 0.009), -v.co.x, v.co.z))
    finish()

def rail():
    """A freestanding garment rail: two brass uprights on splayed rosewood feet, the top bar with ball finials, a low
    rosewood stretcher between the feet. 1.7 m across, the bar at 1.66 m."""
    wood, gold, tube = mat('rosewood', 0.5), mat('gold', 0.3, 0.6), mat('gold_tube', 0.3, 0.6)
    L, Hb = 1.7, 1.66
    for sx in (-1, 1):
        x = sx * L / 2
        # the foot: a long rosewood block, chamfered, running front to back, a brass shoe at each end
        box(x - 0.03, -0.24, 0.0, x + 0.03, 0.24, 0.05, wood, bev=0.008, k=0.5)
        for y in (-0.24, 0.24):
            lathe([(0.02, 0.0), (0.024, 0.006), (0.0, 0.012)], gold, segs=10, at=(x, y * 0.96, -0.0), k=8)
        # the upright and its collars
        lathe([(0.03, 0.05), (0.03, 0.07), (0.016, 0.085), (0.014, 0.1)], gold, segs=12, at=(x, 0, 0), k=6, cap_bot=False)
        lathe([(0.0135, 0.1), (0.0135, Hb - 0.02)], tube, segs=10, at=(x, 0, 0), k=1, cap_bot=False, cap_top=False)
        lathe([(0.016, Hb - 0.035), (0.02, Hb - 0.02), (0.02, Hb + 0.02), (0.016, Hb + 0.032), (0.0, Hb + 0.036)], gold, segs=12, at=(x, 0, 0), k=6, cap_bot=False)
    # the bar (lathed along x) with the finials past the uprights
    rot = __import__('mathutils').Matrix.Rotation(math.pi / 2, 3, 'Y')
    lathe([(0.0, -L / 2 - 0.07), (0.018, -L / 2 - 0.066), (0.024, -L / 2 - 0.05), (0.018, -L / 2 - 0.034), (0.012, -L / 2 - 0.02), (0.012, L / 2 + 0.02),
           (0.018, L / 2 + 0.034), (0.024, L / 2 + 0.05), (0.018, L / 2 + 0.066), (0.0, L / 2 + 0.07)], gold, segs=10, rot=rot, at=(0, 0, Hb), k=6)
    # the stretcher between the feet
    box(-L / 2 + 0.03, -0.02, 0.1, L / 2 - 0.03, 0.02, 0.14, wood, bev=0.006, k=0.5)
    finish()

def pegrail():
    """A Shaker peg rail for the bags: a moulded rosewood board, 1.8 m, eight turned pegs with brass tips."""
    wood, gold = mat('rosewood', 0.5), mat('gold', 0.35, 0.6)
    L, Hh = 1.8, 0.11
    prof = [(0.0, 0.0), (-0.012, 0.0), (-0.02, 0.008), (-0.022, Hh * 0.5), (-0.02, Hh - 0.008), (-0.012, Hh), (0.0, Hh)]
    loft([[(-L / 2, y, z) for y, z in prof], [(L / 2, y, z) for y, z in prof]], wood, closed=True, k=0.5, cap_first=True, cap_last=True)
    for i in range(8):
        x = -L / 2 + 0.1125 + i * (L - 0.225) / 7
        lathe([(0.016, 0.0), (0.012, 0.02), (0.011, 0.07), (0.014, 0.085), (0.017, 0.1), (0.0, 0.108)], wood, segs=10, axis='-y', at=(x, -0.02, Hh * 0.5), k=2,
              rot=__import__('mathutils').Matrix.Rotation(-0.25, 3, 'X'))
    finish()

def shoeshelf():
    """A stepped shoe shelf: four slanted rosewood tiers with a brass lip each, on two moulded side frames. 1.5 m wide,
    1.05 m tall, 0.46 m deep."""
    wood, gold = mat('rosewood', 0.5), mat('gold', 0.35, 0.6)
    L = 1.5
    tiers = [(0.12, 0.40), (0.38, 0.30), (0.64, 0.20), (0.9, 0.10)]  # (height at the front edge, depth of the step)
    for sx in (-1, 1):
        x = sx * (L / 2 - 0.015)
        side = [(0.0, 0.0), (0.0, -0.46), (0.1, -0.46), (0.36, -0.36), (0.62, -0.26), (0.9, -0.16), (1.05, -0.06), (1.05, 0.0)]
        extrude2d([(p[1], p[0]) for p in side], 0.03, wood, y0=0.0, k=0.5, bev=0.004, plane='xz')
        o = PARTS[-1]
        for v in o.data.vertices: v.co = Vector((x + v.co.y + 0.015, v.co.x, v.co.z))
    for z, d in tiers:
        y0 = -0.46 + (0.4 - d) + 0.0
        y0 = -(0.46 - (0.40 - d))
        # a slanted board (the front lower) and its brass lip
        loft([[(-L / 2 + 0.03, y0, z), (-L / 2 + 0.03, y0 + d + 0.06, z + 0.06), (-L / 2 + 0.03, y0 + d + 0.06, z + 0.08), (-L / 2 + 0.03, y0, z + 0.02)],
              [(L / 2 - 0.03, y0, z), (L / 2 - 0.03, y0 + d + 0.06, z + 0.06), (L / 2 - 0.03, y0 + d + 0.06, z + 0.08), (L / 2 - 0.03, y0, z + 0.02)]], wood, closed=True, k=0.5, cap_first=True, cap_last=True)
        box(-L / 2 + 0.03, y0 - 0.012, z, L / 2 - 0.03, y0, z + 0.045, gold, bev=0.003, k=4)
    # the back board
    box(-L / 2 + 0.03, -0.012, 0.05, L / 2 - 0.03, 0.0, 1.02, wood, bev=0.004, k=0.5)
    finish()



# ------------------------------------------------------------------------------------------------- phase 2 pieces
from mathutils import Matrix

def tube(pts, rad, m, segs=8, k=6, cap=True):
    """A round tube along a polyline of 3D points (a bent wire, a hook)."""
    bm = bmesh.new(); rings = []
    P = [Vector(p) for p in pts]
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        a = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
        u = t.cross(a).normalized(); v = t.cross(u).normalized()
        rings.append([bm.verts.new(p + (u * math.cos(2 * math.pi * j / segs) + v * math.sin(2 * math.pi * j / segs)) * rad) for j in range(segs)])
    for A, B in zip(rings, rings[1:]):
        for j in range(segs):
            bm.faces.new((A[j], A[(j + 1) % segs], B[(j + 1) % segs], B[j]))
    if cap: bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(bm, m, 'box', k, smooth=True)

def disc_front(cx, cy, cz, r, m, n=32, region=(0, 0, 1, 1)):
    """A flat disc facing the room (-y) with its texture laid flat over it (a dial's face)."""
    bm = bmesh.new()
    vs = [bm.verts.new((r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), 0)) for i in range(n)]
    bm.faces.new(vs)
    o = obj_from_bm(bm, m, 'plan', region=region)
    o.data.transform(Matrix.Rotation(math.pi / 2, 4, 'X'))  # (xy -> xz, facing -y)
    o.data.transform(Matrix.Translation((cx, cy, cz)))
    return o

def lectern():
    """A rosewood book stand (a lectern) for the salon's look books: a turned column on four splayed feet, a slanted
    top with a book ledge. The top's middle sits at 1.0 m, tilted 22 degrees toward you."""
    wood, gold = mat('rosewood', 0.5), mat('gold', 0.35, 0.6)
    for a in (45, 135, 225, 315):
        r = math.radians(a)
        tube([(0.03 * math.cos(r), 0.03 * math.sin(r), 0.09), (0.16 * math.cos(r), 0.16 * math.sin(r), 0.03), (0.21 * math.cos(r), 0.21 * math.sin(r), 0.012)], 0.016, wood, segs=8, k=2)
        lathe([(0.018, 0.0), (0.02, 0.006), (0.0, 0.012)], gold, segs=10, at=(0.21 * math.cos(r), 0.21 * math.sin(r), 0.0), k=8)
    lathe([(0.05, 0.06), (0.055, 0.08), (0.04, 0.11), (0.03, 0.14), (0.026, 0.5), (0.032, 0.54), (0.026, 0.58), (0.024, 0.84),
           (0.034, 0.86), (0.05, 0.9), (0.0, 0.91)], wood, segs=14, k=2)
    # the slanted top: a board with a moulded ledge on its low edge, carried by a block on the column
    T = math.radians(22); W, D, th = 0.6, 0.42, 0.024
    box(-0.06, -0.06, 0.88, 0.06, 0.06, 0.95, wood, bev=0.006, k=2)
    bm_parts = []
    o = box(-W / 2, -D / 2, -th, W / 2, D / 2, 0.0, wood, bev=0.005, k=1)
    o.data.transform(Matrix.Rotation(T, 4, 'X')); o.data.transform(Matrix.Translation((0, 0, 1.0)))
    o = box(-W / 2, -D / 2 - 0.02, -th, W / 2, -D / 2 + 0.005, 0.03, wood, bev=0.005, k=1)
    o.data.transform(Matrix.Rotation(T, 4, 'X')); o.data.transform(Matrix.Translation((0, 0, 1.0)))
    o = box(-W / 2 + 0.02, -D / 2 - 0.022, 0.02, W / 2 - 0.02, -D / 2 - 0.012, 0.03, gold, bev=0.002, k=6)
    o.data.transform(Matrix.Rotation(T, 4, 'X')); o.data.transform(Matrix.Translation((0, 0, 1.0)))
    finish()

def book():
    """An open look book, flat: plum cloth boards, two blocks of cream leaves rising to the gutter, a round spine under
    it. 0.54 x 0.36 m open; the page tops are flat at 0.024 m (the game lays the printed pages just over them)."""
    cloth, paper = mat('cloth_plum', 0.8), mat('paper_block', 0.9)
    W, D = 0.27, 0.36
    for sx in (-1, 1):
        box(min(0, sx * W), -D / 2, 0.0, max(0, sx * W), D / 2, 0.006, cloth, bev=0.002, k=3)
        # the leaves: a block a little smaller than the board, its fore-edge rounded, sloping down a touch to the gutter
        x0, x1 = sx * 0.008, sx * (W - 0.008)
        loops = []
        for (yy) in (-D / 2 + 0.008, D / 2 - 0.008):
            loops.append([(x0, yy, 0.006), (x1, yy, 0.006), (x1 + sx * 0.002, yy, 0.014), (x1, yy, 0.022), (x1 - sx * 0.006, yy, 0.024), (x0 + sx * 0.02, yy, 0.024), (x0, yy, 0.016)])
        o = loft(loops, paper, closed=True, k=6, cap_first=True, cap_last=True)
    # the spine's round back, under the gutter
    lathe([(0.012, -D / 2), (0.012, D / 2)], cloth, segs=10, rot=Matrix.Rotation(math.pi / 2, 3, 'X'), at=(0, 0, 0.004), k=3, cap_top=True, cap_bot=True)
    finish()

def dyerack():
    """A wall rack for the dye bottles: two rosewood shelves with brass gallery rails between scalloped sides, 0.96 m
    across, 0.56 m tall; the shelves' tops at 0.04 and 0.3 m, 0.11 m deep."""
    wood, gold = mat('rosewood', 0.5), mat('gold', 0.35, 0.6)
    L = 0.96
    for sx in (-1, 1):
        x = sx * (L / 2 - 0.009)
        side = [(0.0, 0.0), (-0.13, 0.0), (-0.13, 0.1), (-0.09, 0.2), (-0.13, 0.26), (-0.13, 0.36), (-0.09, 0.46), (-0.05, 0.56), (0.0, 0.56)]
        extrude2d([(p[0], p[1]) for p in side], 0.018, wood, y0=0.0, k=1, bev=0.003, plane='xz')
        o = PARTS[-1]
        for v in o.data.vertices: v.co = Vector((x + (v.co.y + 0.009), v.co.x, v.co.z))
    for z in (0.02, 0.28):
        box(-L / 2 + 0.018, -0.12, z, L / 2 - 0.018, 0.0, z + 0.02, wood, bev=0.003, k=1)
        lathe([(0.004, -L / 2 + 0.02), (0.004, L / 2 - 0.02)], gold, segs=6, rot=Matrix.Rotation(math.pi / 2, 3, 'Y'), at=(0, -0.115, z + 0.075), k=8)
        for x in (-L / 2 + 0.06, -0.16, 0.16, L / 2 - 0.06):
            lathe([(0.003, z + 0.02), (0.003, z + 0.075)], gold, segs=6, at=(x, -0.115, 0), k=8)
    box(-L / 2 + 0.018, -0.01, 0.02, L / 2 - 0.018, 0.0, 0.54, wood, bev=0.0, k=1)
    finish()

def dye():
    """A hair-dye bottle: an apothecary bottle in tinted glass (the game sets the colour), a paper label band, a black
    screw cap. 0.14 m tall."""
    glass, label, cap = mat('dyeglass', 0.15), mat('label_dye', 0.8), mat('dark_inner', 0.4)
    lathe([(0.0, 0.0), (0.024, 0.0), (0.028, 0.004), (0.028, 0.03), (0.028, 0.085), (0.026, 0.096), (0.016, 0.108), (0.011, 0.112), (0.011, 0.118)], glass, segs=16, k=8)
    lathe([(0.0285, 0.036), (0.0285, 0.08)], label, segs=16, region=(0, 0, 1, 1), cap_top=False, cap_bot=False)
    lathe([(0.013, 0.114), (0.0135, 0.118), (0.0135, 0.136), (0.012, 0.14), (0.0, 0.141)], cap, segs=14, k=8)
    finish()

def vial():
    """An eye-colour dropper vial: tinted glass (the game sets the colour), a gold collar, a black rubber bulb. 9 cm."""
    glass, gold, cap = mat('dyeglass', 0.15), mat('gold', 0.35, 0.6), mat('dark_inner', 0.5)
    lathe([(0.0, 0.0), (0.014, 0.0), (0.016, 0.003), (0.016, 0.046), (0.013, 0.052), (0.008, 0.056), (0.008, 0.058)], glass, segs=14, k=10)
    lathe([(0.009, 0.056), (0.0095, 0.058), (0.0095, 0.066), (0.009, 0.068), (0.0, 0.0685)], gold, segs=12, k=10)
    lathe([(0.006, 0.068), (0.0072, 0.072), (0.0075, 0.082), (0.006, 0.088), (0.0, 0.09)], cap, segs=10, k=10)
    finish()

def compact():
    """A powder compact, open: a gold case with the pressed powder pan (tinted in the game), the lid stood up with its
    little mirror. 8 cm across."""
    gold, powder, glass = mat('gold', 0.35, 0.6), mat('powder', 0.95), mat('glass', 0.05)
    lathe([(0.0, 0.0), (0.036, 0.0), (0.04, 0.003), (0.04, 0.012), (0.038, 0.014), (0.034, 0.014), (0.034, 0.011), (0.0, 0.011)], gold, segs=20, k=6)
    bm = bmesh.new()
    vs = [bm.verts.new((0.032 * math.cos(2 * math.pi * i / 20), 0.032 * math.sin(2 * math.pi * i / 20), 0.0115)) for i in range(20)]
    bm.faces.new(vs)
    obj_from_bm(bm, powder, 'plan')
    # the lid, hinged at the back (+y), stood up and leaning back a little; its mirror faces you
    lid = lathe([(0.0, 0.0), (0.038, 0.0), (0.04, 0.002), (0.04, 0.007), (0.0, 0.007)], gold, segs=20, k=6)
    lid.data.transform(Matrix.Translation((0, -0.04, 0))); lid.data.transform(Matrix.Rotation(math.radians(-100), 4, 'X')); lid.data.transform(Matrix.Translation((0, 0.04, 0.012)))
    mir = disc_front(0, 0, 0, 0.032, glass, n=20)
    mir.data.transform(Matrix.Rotation(math.radians(-10), 4, 'X')); mir.data.transform(Matrix.Translation((0, 0.037, 0.052)))
    finish()

def scale():
    """A salon's column scale (the 1960s kind) for standing on in front of the height rule: a mint platform with a
    ribbed rubber mat, a chrome column at its right-hand side on a foot of its own, the round dial head at 1.3 m
    facing the room (cream face, chrome bezel), clear of whoever stands on it. Its needle is a part of its own.
    The dial's middle: (0.36, -0.02, 1.3) here (Blender axes), its face toward -y."""
    mint, rub, chrome, cream, face = mat('plastic_mint', 0.35), mat('rubber', 0.9), mat('chrome', 0.2, 0.8), mat('lacquer_cream', 0.35), mat('dial', 0.4)
    box(-0.2, -0.19, 0.0, 0.2, 0.17, 0.065, mint, bev=0.012, k=2)
    box(-0.175, -0.165, 0.065, 0.175, 0.145, 0.072, rub, bev=0.002, k=2)
    box(0.19, -0.06, 0.0, 0.42, 0.12, 0.05, mint, bev=0.01, k=2)
    lathe([(0.034, 0.05), (0.028, 0.07), (0.022, 0.09), (0.022, 1.15), (0.03, 1.17)], chrome, segs=12, at=(0.36, 0.04, 0), k=4, cap_bot=False)
    rot = Matrix.Rotation(math.pi / 2, 3, 'X')
    lathe([(0.0, -0.05), (0.13, -0.05), (0.14, -0.04), (0.14, 0.03), (0.13, 0.04), (0.0, 0.04)], cream, segs=28, rot=rot, at=(0.36, 0.04, 1.3), k=3)
    lathe([(0.142, 0.03), (0.146, 0.036), (0.142, 0.054), (0.12, 0.058), (0.118, 0.05)], chrome, segs=28, rot=rot, at=(0.36, 0.04, 1.3), k=6, cap_top=False, cap_bot=False)
    disc_front(0.36, 0.04 - 0.05, 1.3, 0.12, face, n=32)
    finish()

def needle():
    """The scale's needle: a red lacquer pointer with a counterweight tail, a chrome hub cap. Origin at the hub, pointing
    up (+z), lying in the dial's plane."""
    red, chrome = mat('lacquer_red', 0.35), mat('chrome', 0.2, 0.8)
    extrude2d([(-0.004, -0.03), (0.004, -0.03), (0.0025, 0.0), (0.0012, 0.115), (0.0, 0.122), (-0.0012, 0.115), (-0.0025, 0.0)], 0.002, red, y0=0.0, k=8)
    lathe([(0.0, -0.004), (0.011, -0.004), (0.012, 0.0), (0.008, 0.005), (0.0, 0.006)], chrome, segs=12, rot=Matrix.Rotation(math.pi / 2, 3, 'X'), at=(0, -0.002, 0), k=8)
    finish()

def stadiometer():
    """A height rule for the wall: a rosewood backboard with the cream enamel scale (0.8 m to 2.0 m), a brass cap, a
    footboard with a rubber mat. Its sliding headpiece is a part of its own."""
    wood, gold, rule, rub = mat('rosewood', 0.5), mat('gold', 0.35, 0.6), mat('rule', 0.4), mat('rubber', 0.9)
    box(-0.08, -0.02, 0.0, 0.08, 0.0, 2.1, wood, bev=0.004, k=1)
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in [(-0.05, -0.0205, 0.8), (0.05, -0.0205, 0.8), (0.05, -0.0205, 2.0), (-0.05, -0.0205, 2.0)]]
    bm.faces.new(vs)
    o = obj_from_bm(bm, rule, 'box', 1)
    uv = o.data.uv_layers[0]
    for poly in o.data.polygons:
        for li in poly.loop_indices:
            co = o.data.vertices[o.data.loops[li].vertex_index].co
            uv.data[li].uv = ((co.x + 0.05) / 0.1, (co.z - 0.8) / 1.2)
    box(-0.09, -0.03, 2.1, 0.09, 0.008, 2.13, gold, bev=0.004, k=6)
    box(-0.24, -0.34, 0.0, 0.24, 0.0, 0.03, wood, bev=0.006, k=1)
    box(-0.21, -0.31, 0.03, 0.21, -0.03, 0.036, rub, bev=0.002, k=2)
    finish()

def stadhead():
    """The height rule's headpiece: a brass carriage round the rule, a rosewood arm reaching out over your head.
    Origin at the carriage's bottom middle, on the rule's face; the arm points at the room (-y)."""
    wood, gold = mat('rosewood', 0.5), mat('gold', 0.35, 0.6)
    box(-0.09, -0.03, 0.0, 0.09, 0.03, 0.06, gold, bev=0.006, k=6)
    box(-0.04, -0.3, 0.012, 0.04, -0.03, 0.036, wood, bev=0.005, k=2)
    lathe([(0.0, 0.0), (0.012, 0.0), (0.014, 0.01), (0.0, 0.02)], gold, segs=10, at=(0.0, -0.32 + 0.016, 0.014), k=8)
    finish()

def coatstand():
    """A bentwood hat and coat stand: three curved legs, a turned pole, six brass hooks in two rings, a ball finial.
    1.82 m."""
    wood, gold = mat('rosewood', 0.5), mat('gold', 0.35, 0.6)
    for a in (90, 210, 330):
        r = math.radians(a); c, s_ = math.cos(r), math.sin(r)
        tube([(0.02 * c, 0.02 * s_, 0.42), (0.1 * c, 0.1 * s_, 0.2), (0.2 * c, 0.2 * s_, 0.06), (0.27 * c, 0.27 * s_, 0.015)], 0.018, wood, segs=8, k=2)
    lathe([(0.03, 0.3), (0.034, 0.36), (0.026, 0.42), (0.022, 1.6), (0.028, 1.64), (0.024, 1.7), (0.022, 1.76), (0.03, 1.79), (0.034, 1.81), (0.0, 1.83)], wood, segs=12, k=2)
    for z, n, off, L in ((1.66, 3, 0, 0.16), (1.46, 3, 60, 0.12)):
        for i in range(n):
            r = math.radians(off + i * 360 / n); c, s_ = math.cos(r), math.sin(r)
            pts = [(0.02 * c, 0.02 * s_, z), (L * 0.5 * c, L * 0.5 * s_, z - 0.03), (L * c, L * s_, z - 0.01), (L * 1.08 * c, L * 1.08 * s_, z + 0.04)]
            tube(pts, 0.007, gold, segs=6, k=8)
            lathe([(0.0, -0.01), (0.012, 0.0), (0.0, 0.012)], gold, segs=8, at=(L * 1.08 * c, L * 1.08 * s_, z + 0.045), k=8)
    finish()

def garmentbag():
    """A garment bag on its hanger: a brass hook, the bag's padded shoulders, its body tapering a little to the hem,
    a zip down the middle. 1.05 m from the hook to the hem, the hook's top at 0."""
    cloth, gold = mat('bagcloth', 0.7), mat('gold', 0.35, 0.6)
    tube([(0.0, 0.0, -0.075), (0.0, 0.0, -0.03), (0.02, 0.0, -0.005), (0.035, 0.0, -0.025), (0.03, 0.0, -0.045)], 0.003, gold, segs=6, k=8, cap=True)
    loops = []
    for z, w, d in ((-0.07, 0.06, 0.02), (-0.1, 0.34, 0.05), (-0.16, 0.5, 0.07), (-0.24, 0.53, 0.08), (-0.6, 0.52, 0.085), (-0.95, 0.5, 0.08), (-1.03, 0.49, 0.06), (-1.05, 0.46, 0.03)):
        loops.append([(x * w / 2, y * d / 2, z) for x, y in rrect(2, 2, 0.6, 3)])
    loft(loops, cloth, closed=True, k=2, cap_first=True, cap_last=True, smooth=True)
    finish()

def shoebox():
    """A shoe box with its lid on: kraft card with a size label, a pink lid with the salon's name. 32 x 20 x 12 cm."""
    box_m, lid_m = mat('shoebox', 0.85), mat('shoebox_lid', 0.8)
    box(-0.155, -0.095, 0.0, 0.155, 0.095, 0.115, box_m, bev=0.002, k=1 / 0.32)
    box(-0.16, -0.1, 0.1, 0.16, 0.1, 0.122, lid_m, bev=0.002, k=1 / 0.34)
    finish()

def cheval():
    """A cheval glass: an oval mirror in a rosewood frame swung between two turned uprights on splayed feet. 1.7 m."""
    wood, gold, glass = mat('rosewood', 0.5), mat('gold', 0.35, 0.6), mat('glass', 0.05)
    for sx in (-1, 1):
        x = sx * 0.36
        box(x - 0.03, -0.24, 0.0, x + 0.03, 0.24, 0.05, wood, bev=0.01, k=1)
        lathe([(0.03, 0.05), (0.024, 0.12), (0.02, 1.25), (0.026, 1.3), (0.02, 1.34), (0.0, 1.36)], wood, segs=12, at=(x, 0, 0), k=2)
        lathe([(0.0, -0.012), (0.018, -0.012), (0.02, 0.0), (0.0, 0.012)], gold, segs=10, rot=Matrix.Rotation(math.pi / 2, 3, 'Y'), at=(x - sx * 0.02, 0, 0.98), k=8)
    box(-0.33, -0.02, 0.16, 0.33, 0.02, 0.2, wood, bev=0.006, k=1)
    T = math.radians(-6)
    def oval(a, b, n=36): return [(a * math.cos(2 * math.pi * i / n), b * math.sin(2 * math.pi * i / n)) for i in range(n)]
    o = ring2d(oval(0.31, 0.74), oval(0.27, 0.7), 0.035, wood, y0=0.0175, k=1)
    o.data.transform(Matrix.Rotation(T, 4, 'X')); o.data.transform(Matrix.Translation((0, 0, 0.98)))
    bm = bmesh.new(); vs = [bm.verts.new((x, 0.0, z)) for x, z in oval(0.272, 0.702)]; bm.faces.new(vs)
    g = obj_from_bm(bm, glass, 'box', 1 / 1.4)
    uv = g.data.uv_layers[0]
    for poly in g.data.polygons:
        for li in poly.loop_indices:
            co = g.data.vertices[g.data.loops[li].vertex_index].co
            uv.data[li].uv = (co.x / 0.6 + 0.5, co.z / 1.45 + 0.5)
    g.data.transform(Matrix.Rotation(T, 4, 'X')); g.data.transform(Matrix.Translation((0, 0, 0.98)))
    finish()

def sconce():
    """A brass wall sconce: a round backplate, a swan-neck arm, a candle cup and a pleated cream linen shade. The wall
    side is y = 0 (the plate's back), the room -y."""
    gold, shade = mat('gold', 0.35, 0.6), mat('linen', 0.8)
    rot = Matrix.Rotation(math.pi / 2, 3, 'X')
    lathe([(0.0, 0.0), (0.05, 0.0), (0.056, 0.006), (0.05, 0.014), (0.03, 0.018), (0.014, 0.024), (0.0, 0.026)], gold, segs=16, rot=rot, k=6)
    tube([(0, -0.02, 0.0), (0, -0.07, -0.006), (0, -0.12, 0.012), (0, -0.15, 0.05), (0, -0.155, 0.085)], 0.007, gold, segs=8, k=6)
    lathe([(0.008, 0.08), (0.02, 0.084), (0.026, 0.1), (0.022, 0.108), (0.009, 0.11), (0.009, 0.17), (0.0, 0.172)], gold, segs=12, at=(0, -0.155, 0.0), k=6)
    # the shade: a pleated drum, wider at the bottom (twelve flutes in and out), open top and bottom
    n = 24
    bm = bmesh.new(); rings = []
    for (r, h) in ((0.1, 0.12), (0.085, 0.2), (0.068, 0.27)):
        rings.append([bm.verts.new(((r * (1.0 if i % 2 == 0 else 0.9)) * math.cos(2 * math.pi * i / n), (r * (1.0 if i % 2 == 0 else 0.9)) * math.sin(2 * math.pi * i / n) - 0.155, h)) for i in range(n)])
    inner = [[bm.verts.new(((v.co.x) * 0.97, (v.co.y + 0.155) * 0.97 - 0.155, v.co.z)) for v in R] for R in rings]
    for A, B in zip(rings, rings[1:]):
        for i in range(n): bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))  # (outward)
    for A, B in zip(inner, inner[1:]):
        for i in range(n): bm.faces.new((A[i], B[i], B[(i + 1) % n], A[(i + 1) % n]))  # (the lining, inward)
    obj_from_bm(bm, shade, 'cyl', 6)
    finish()

{'sconce': sconce, 'lectern': lectern, 'book': book, 'dyerack': dyerack, 'dye': dye, 'vial': vial, 'compact': compact, 'scale': scale, 'needle': needle,
 'stadiometer': stadiometer, 'stadhead': stadhead, 'coatstand': coatstand, 'garmentbag': garmentbag, 'shoebox': shoebox, 'cheval': cheval,
 'mirror': mirror, 'dresser': dresser, 'dryer': dryer, 'rug': rug, 'scissors': scissors, 'comb': comb, 'brush': brush, 'bottles': bottles, 'sign': sign,
 'headform': headform, 'hatshelf': hatshelf, 'rail': rail, 'pegrail': pegrail, 'shoeshelf': shoeshelf}[name]()
