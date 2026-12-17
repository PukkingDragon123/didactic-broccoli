"""The tokoya (理容 カブラギ, Kaburagi barbershop): a Shōwa-era 床屋 on the far side of the lane, where the empty house
for rent (FE5) stood, and the dressing room's set (src/world/Tokoya.js, src/dressing/salon.js). Modelled to real sizes
in the shop's own frame: x across the front (-2.6 .. 2.6), Blender +y into the shop (the back wall's inner face at
y 2.45, the shop front at y -3.05 .. -3.3; the game's local z = -y), z up, the floor at 0.
  ext      the building: a 看板建築 front (verdigris copper cladding in staggered plates, corner pilasters, a stepped
           cornice, the upstairs sash window with its curtain), the ground-floor shop front (brown mosaic-tile piers and
           kick wall, the display window, the door frame, two sliding wooden doors of Shōwa pattern glass, a granite
           step), the green-and-cream striped awning on its iron arms with a scalloped valance, the navy enamel
           signboard frame (its face is printed by the game), the barber pole on the right pier (chrome dome and foot,
           the glass, the red-white-blue drum: its own material, the game turns it), mortar side and back walls and a
           tin shed roof behind the parapet
  int      the shop inside: the green-and-cream tiled floor, a pale-blue tiled dado with a wooden cap rail, plaster
           above, a board ceiling with a crown moulding; the long styling counter on the back wall (jade enamel cabinet,
           cream doors with chrome pulls, a white-tiled top with a chrome nosing, two forward-wash porcelain basins with
           gooseneck taps and hand showers), two chrome-framed mirrors with their light boxes, the towel cabinet with
           the towel steamer (rolled towels behind its glass door) and wall shelves of folded towels and bottles, the
           waiting bench (brown vinyl on chrome), the wooden magazine rack, coat hooks, two ceiling tube fittings
  trolley  a chrome two-tier barber's trolley with a drawer, on casters
  tonic / oil / talc / jar / towel / mag    the small props (physics bodies in the game)
Materials named 'hd:<key>' carry no image: the game lays its HD surface <key> (src/gfx/hdtex.js, 256 px/m) on their
metre UVs. 'glass' is the game's window glass, 'mirror' its mirror, 'tube' and 'pole' light up or turn.
Rebuild: tools/blender.sh art/lowpix/world/made/tokoya.py -- <name> <out.glb> <tex dir>; the shells (int, ext) go
straight to public/models/made/tokoya_<name>.glb, then node tools/pack-glb.mjs on them (meshopt, quantized, WebP)"""
import bpy, bmesh, sys, os, math
from mathutils import Vector, Matrix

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

def plain(n, col=(0.8, 0.8, 0.8), rough=0.6, metal=0.0):
    """A material with no image: 'hd:<key>' (the game's HD surface), 'glass', 'mirror'."""
    if n in MATS: return MATS[n]
    m = bpy.data.materials.new(n); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1)
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    MATS[n] = m; return m
def hd(key, rough=0.7): return plain('hd:' + key, (1, 1, 1), rough)

PARTS = []
def obj_from_bm(bm, m, uv='box', k=1.0, region=None, smooth=False):
    """A mesh object from a bmesh with its material and UVs: 'box' = each face projected on its main axis (metres * k),
    'cyl' = around z (u by angle, v by height; into region if given), 'plan' = top view into region."""
    me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('p', me); bpy.context.collection.objects.link(o)
    me.materials.append(m)
    uvl = me.uv_layers.new()
    xs = [v.co.x for v in me.vertices] or [0]; ys = [v.co.y for v in me.vertices] or [0]; zs = [v.co.z for v in me.vertices] or [0]
    x0, x1, y0, y1, z0, z1 = min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)
    ccx, ccy = (x0 + x1) / 2, (y0 + y1) / 2
    for poly in me.polygons:
        n = poly.normal
        cx = sum(me.vertices[i].co.x for i in poly.vertices) / len(poly.vertices) - ccx
        cy = sum(me.vertices[i].co.y for i in poly.vertices) / len(poly.vertices) - ccy
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            if uv == 'box':
                ax = max(range(3), key=lambda i: abs(n[i]))
                u, v = (co.y, co.z) if ax == 0 else (co.x, co.z) if ax == 1 else (co.x, co.y)
                uvl.data[li].uv = (u * k, v * k)
            elif uv == 'cyl':
                a = math.atan2(co.y - ccy, co.x - ccx)
                if a < 0: a += 2 * math.pi
                ac = math.atan2(cy, cx)
                if ac < 0: ac += 2 * math.pi
                if abs(a - ac) > math.pi: a += 2 * math.pi if a < ac else -2 * math.pi
                u = a / (2 * math.pi)
                if region: uvl.data[li].uv = (region[0] + (region[2] - region[0]) * u, region[1] + (region[3] - region[1]) * ((co.z - z0) / max(1e-6, z1 - z0)))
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

def lathe(prof, m, segs=16, at=(0, 0, 0), uv='cyl', k=1.0, region=None, smooth=True, cap_top=True, cap_bot=True, rot=None):
    """Turn a profile [(r, h), ...] (bottom to top) about z, then turn it by rot (a 3x3) and move it to at."""
    bm = bmesh.new(); rings = []
    for (r, h) in prof:
        if r <= 1e-6: rings.append([bm.verts.new((0, 0, h))] * segs); continue
        rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / segs), r * math.sin(2 * math.pi * i / segs), h)) for i in range(segs)])
    for A, B in zip(rings, rings[1:]):
        for i in range(segs):
            vs = []
            for v in (A[i], A[(i + 1) % segs], B[(i + 1) % segs], B[i]):
                if v not in vs: vs.append(v)
            if len(vs) >= 3:
                try: bm.faces.new(vs)
                except ValueError: pass
    if cap_bot and prof[0][0] > 1e-6: bm.faces.new(list(reversed(rings[0])))
    if cap_top and prof[-1][0] > 1e-6: bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if rot is not None: bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=rot)
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(at))
    return obj_from_bm(bm, m, uv if rot is None else 'box', k, region, smooth)

def rrect(w, h, r, n=5):
    pts = []
    for cx, cz, a0 in [(w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)]:
        for i in range(n):
            a = math.radians(a0 + 90 * i / (n - 1))
            pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return pts

def loft(loops, m, closed=True, k=1.0, cap_first=False, cap_last=False, smooth=False, toward=None):
    """Skin consecutive loops of 3D points (same count) into quads. toward: a point the faces should face (a bowl's
    inside), else the normals are made consistent outward."""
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
    if toward is not None:
        P = Vector(toward)
        for f in bm.faces:
            if f.normal.dot(P - f.calc_center_median()) < 0: f.normal_flip()
    return obj_from_bm(bm, m, 'box', k, smooth=smooth)

def quad_slab(p, t, m, k=1.0):
    """A slab of thickness t under the quad p[0..3] (a sloping awning or roof)."""
    bm = bmesh.new()
    top = [bm.verts.new(q) for q in p]; bot = [bm.verts.new((q[0], q[1], q[2] - t)) for q in p]
    bm.faces.new(top); bm.faces.new(list(reversed(bot)))
    for i in range(4): bm.faces.new((bot[i], bot[(i + 1) % 4], top[(i + 1) % 4], top[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(bm, m, 'box', k)

def flat(pts, m, y, depth, k=1.0):
    """An outline in x / z extruded along y by depth (from y to y + depth)."""
    bm = bmesh.new()
    a = [bm.verts.new((x, y, z)) for x, z in pts]; b = [bm.verts.new((x, y + depth, z)) for x, z in pts]
    bm.faces.new(a); bm.faces.new(list(reversed(b)))
    n = len(pts)
    for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    return obj_from_bm(bm, m, 'box', k)

def tube(pts, rad, m, segs=8, k=6, cap=True):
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

def pad(x0, y0, z0, x1, y1, z1, m, r=0.03, k=2.0):
    """An upholstered cushion: a box with well-rounded edges."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector(((x0 + x1) / 2 + v.co.x * (x1 - x0), (y0 + y1) / 2 + v.co.y * (y1 - y0), (z0 + z1) / 2 + v.co.z * (z1 - z0)))
    bevel_all(bm, r, 3)
    o = obj_from_bm(bm, m, 'box', k, smooth=True)
    return o

def finish():
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in PARTS: o.select_set(True)
    bpy.context.view_layer.objects.active = PARTS[0]
    bpy.ops.object.join()
    o = bpy.context.active_object
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_apply=True)
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    print('ok', out, 'tris', tris)

RX = lambda deg: Matrix.Rotation(math.radians(deg), 3, 'X')
RY = lambda deg: Matrix.Rotation(math.radians(deg), 3, 'Y')
RZ = lambda deg: Matrix.Rotation(math.radians(deg), 3, 'Z')

# ------------------------------------------------------------------ the shop's frame
XO, XI = 2.6, 2.45          # outer / inner half width
YB, YBO = 2.45, 2.6         # back wall inner / outer face
YF = -3.05                  # the shop front's inner face
H1 = 2.7                    # the shop's ceiling
DX0, DX1 = 0.55, 2.3        # the door opening (x)
STATIONS = (0.0, -1.6)      # chair centres (x) at y 1.02 (the game's CHAIR.z = -1.02)

def ext():
    cu, wd, mo, sk, gr = mat('copper', 0.45, 0.35), hd('woodDark', 0.6), hd('mortar', 0.9), hd('tileSkirt', 0.45), hd('genkanTile', 0.6)
    glass, frost, steel, chrome, navy, aw = plain('glass', (0.7, 0.8, 0.8), 0.05), mat('frost', 0.2), mat('steel', 0.35, 0.6), mat('chrome', 0.2, 0.85), mat('enamel_navy', 0.35), mat('awning', 0.85)
    # side and back walls (mortar), up past the shed roof
    box(-XO, -3.2, 0, -XI, YBO, 6.0, mo, bev=0)
    box(XI, -3.2, 0, XO, YBO, 6.0, mo, bev=0)
    box(-XI, YB, 0, XI, YBO, 5.75, mo, bev=0)
    # the tin shed roof behind the parapet, falling to the back, with its eave
    quad_slab([(-XI, -3.2, 6.02), (XI, -3.2, 6.02), (XI, YBO + 0.35, 5.62), (-XI, YBO + 0.35, 5.62)], 0.04, hd('roofTile', 0.5))
    # ---- the ground-floor shop front
    for a, b in ((-2.62, -2.36), (2.3, 2.62)):  # brown mosaic piers
        box(a, -3.3, 0, b, -3.05, H1, sk, bev=0.006)
    box(-2.36, -3.22, 0, DX0, -3.06, 0.55, sk, bev=0.004)             # the kick wall under the display window
    box(-2.38, -3.29, 0.55, DX0 + 0.02, -3.03, 0.59, steel, bev=0.004, k=4)  # its sill
    box(-2.36, -3.22, 2.2, DX1, -3.05, 2.32, wd, bev=0.005)           # window and door head
    box(-2.36, -3.22, 2.32, DX1, -3.08, H1, wd, bev=0.004)           # transom board (under the awning)
    for x0, x1 in ((-2.36, -2.30), (-0.93, -0.87), (DX0 - 0.06, DX0 + 0.02)):  # jambs and the mullion
        box(x0, -3.22, 0.59, x1, -3.06, 2.2, wd, bev=0.004)
    box(-2.32, -3.155, 0.59, DX0 - 0.04, -3.145, 2.2, glass, bev=0)  # the display glass
    for x0, x1 in ((-2.30, -0.93), (-0.87, DX0 - 0.06)):  # glazing beads
        for z0, z1 in ((0.59, 0.62), (2.17, 2.2)): box(x0, -3.18, z0, x1, -3.12, z1, wd, bev=0.002)
    box(DX0 - 0.02, -3.26, 0, DX1, -3.05, 0.025, steel, bev=0.003, k=4)  # door track
    box(DX0 - 0.1, -3.8, -0.04, DX1 + 0.1, -3.26, 0.06, gr, bev=0.008)   # the granite step
    # two sliding doors of pattern glass, both run to the right: the outer one shut, the inner one slid behind it
    for (x0, y0) in ((1.4, -3.215), (1.37, -3.16)):
        x1, y1 = x0 + 0.9, y0 + 0.04
        for a, b in ((x0, x0 + 0.06), (x1 - 0.06, x1)): box(a, y0, 0.025, b, y1, 2.19, wd, bev=0.003)  # stiles
        box(x0 + 0.06, y0, 0.025, x1 - 0.06, y1, 0.24, wd, bev=0.003)        # bottom rail / kick panel
        box(x0 + 0.06, y0, 0.98, x1 - 0.06, y1, 1.04, wd, bev=0.003)         # lock rail
        box(x0 + 0.06, y0, 2.13, x1 - 0.06, y1, 2.19, wd, bev=0.003)         # top rail
        for z0, z1 in ((0.24, 0.98), (1.04, 2.13)): box(x0 + 0.06, y0 + 0.016, z0, x1 - 0.06, y0 + 0.024, z1, frost, bev=0, k=2)
        box(x0 + 0.075, y0 - 0.008, 1.0, x0 + 0.095, y0, 1.12, chrome, bev=0.002, k=8)   # the pull
    # ---- the awning: canvas on iron arms, a scalloped valance
    AY0, AZ0, AY1, AZ1 = -3.3, 2.64, -4.2, 2.24
    quad_slab([(-2.5, AY0, AZ0), (2.5, AY0, AZ0), (2.5, AY1, AZ1), (-2.5, AY1, AZ1)], 0.012, aw, k=1)
    sc = []
    n = 20
    for i in range(n + 1):
        x = -2.5 + 5.0 * i / n
        sc.append((x, AZ1 - 0.13))
        if i < n:
            for j in range(1, 6):
                a = math.pi * j / 6
                sc.append((x + 0.125 - 0.125 * math.cos(a), AZ1 - 0.13 - 0.05 * math.sin(a)))
    sc += [(2.5, AZ1), (-2.5, AZ1)]
    flat(list(reversed(sc)), aw, AY1 - 0.006, 0.008)
    for sx in (-2.48, 2.48):
        tube([(sx, AY0, AZ0 - 0.02), (sx, AY1, AZ1 - 0.02)], 0.012, steel, k=4)
        tube([(sx, AY0, 2.05), (sx, AY0 - 0.55, AZ0 - 0.38)], 0.009, steel, k=4)
    tube([(-2.48, AY1, AZ1 - 0.02), (2.48, AY1, AZ1 - 0.02)], 0.012, steel, k=4)
    # ---- the signboard frame (navy enamel, chrome edge); its face is printed by the game
    box(-2.45, -3.44, 2.72, 2.45, -3.3, 3.4, navy, bev=0.01, k=2)
    for z0, z1 in ((2.72, 2.75), (3.37, 3.4)): box(-2.45, -3.46, z0, 2.45, -3.43, z1, chrome, bev=0.004, k=4)
    for x0, x1 in ((-2.45, -2.42), (2.42, 2.45)): box(x0, -3.46, 2.72, x1, -3.43, 3.4, chrome, bev=0.004, k=4)
    # ---- the copper front above: cladding round the upstairs window, corner pilasters, the cornice
    WX, WZ0, WZ1 = 1.25, 3.85, 5.05
    box(-2.62, -3.34, 3.4, 2.62, -3.2, WZ0, cu, bev=0)
    box(-2.62, -3.34, WZ1, 2.62, -3.2, 6.2, cu, bev=0)
    box(-2.62, -3.34, WZ0, -WX, -3.2, WZ1, cu, bev=0)
    box(WX, -3.34, WZ0, 2.62, -3.2, WZ1, cu, bev=0)
    for a, b in ((-2.68, -2.46), (2.46, 2.68)): box(a, -3.42, 3.4, b, -3.18, 6.2, cu, bev=0.008)
    box(-2.7, -3.48, 3.4, 2.7, -3.16, 3.48, cu, bev=0.008)   # the band over the sign
    box(-2.72, -3.5, 6.2, 2.72, -3.14, 6.28, cu, bev=0.008)  # the stepped cornice
    box(-2.76, -3.56, 6.28, 2.76, -3.1, 6.36, cu, bev=0.008)
    box(-2.72, -3.52, 6.36, 2.72, -3.14, 6.42, cu, bev=0.008)
    for x in (-1.9, 1.9):  # two pressed roundels on the cladding (a turned boss each)
        lathe([(0.16, 0), (0.16, 0.02), (0.12, 0.04), (0.06, 0.05), (0, 0.052)], cu, segs=16, rot=RX(90), at=(x, -3.34, 4.45), k=1)
    # the upstairs window: sill, head, jambs, two sashes with glazing bars, the curtain drawn behind
    box(-WX - 0.08, -3.48, WZ0 - 0.07, WX + 0.08, -3.18, WZ0, wd, bev=0.006)
    box(-WX - 0.04, -3.4, WZ1, WX + 0.04, -3.18, WZ1 + 0.08, wd, bev=0.006)
    for a in (-WX, WX - 0.05): box(a, -3.36, WZ0, a + 0.05, -3.18, WZ1, wd, bev=0.004)
    for x in (-0.62, 0.0, 0.62): box(x - 0.02, -3.3, WZ0, x + 0.02, -3.24, WZ1, wd, bev=0.003)
    box(-WX, -3.3, 4.43, WX, -3.24, 4.47, wd, bev=0.003)
    box(-WX, -3.27, WZ0, WX, -3.26, WZ1, glass, bev=0)
    box(-WX, -3.1, WZ0, WX, -3.09, WZ1, hd('curtain', 0.9), bev=0)
    for x in (-1.0, -0.33, 0.33, 1.0):  # a flower-box rail: iron balusters on a rail
        tube([(x, -3.56, WZ0 - 0.06), (x, -3.56, WZ0 + 0.3)], 0.008, steel, k=4)
    tube([(-1.2, -3.56, WZ0 + 0.3), (1.2, -3.56, WZ0 + 0.3)], 0.01, steel, k=4)
    for x in (-1.2, 1.2): tube([(x, -3.2, WZ0 + 0.3), (x, -3.56, WZ0 + 0.3)], 0.01, steel, k=4)
    # ---- the barber pole on the right pier: a chrome foot and dome, navy collars, the glass, the turning drum
    PX, PY, PZ = 2.46, -3.52, 1.12
    lathe([(0.0, 0.0), (0.04, 0.0), (0.085, 0.03), (0.1, 0.07), (0.104, 0.1)], chrome, segs=20, at=(PX, PY, PZ - 0.1), k=4)
    lathe([(0.104, 0.0), (0.104, 0.05)], navy, segs=20, at=(PX, PY, PZ - 0.0), k=2)
    lathe([(0.076, 0), (0.076, 0.9)], mat('pole', 0.4), segs=20, at=(PX, PY, PZ + 0.05), region=(0, 0, 1, 1), cap_top=False, cap_bot=False)
    lathe([(0.09, 0), (0.09, 0.92)], glass, segs=20, at=(PX, PY, PZ + 0.04), cap_top=False, cap_bot=False)
    lathe([(0.104, 0.0), (0.104, 0.05)], navy, segs=20, at=(PX, PY, PZ + 0.96), k=2)
    lathe([(0.104, 0), (0.1, 0.03), (0.08, 0.07), (0.05, 0.1), (0.02, 0.12), (0.0, 0.125)], chrome, segs=20, at=(PX, PY, PZ + 1.01), k=4)
    lathe([(0.015, 0), (0.01, 0.06), (0.018, 0.08), (0.0, 0.1)], chrome, segs=10, at=(PX, PY, PZ + 1.13), k=8)
    for z in (PZ + 0.02, PZ + 0.99):
        tube([(PX, -3.3, z), (PX, PY + 0.09, z)], 0.012, chrome, k=6)
        box(PX - 0.04, -3.32, z - 0.05, PX + 0.04, -3.3, z + 0.05, chrome, bev=0.003, k=6)
    finish()

def interior():
    pt, bt, pl, cb, wd = hd('pTile', 0.35), hd('bathTile', 0.25), hd('plaster', 0.9), hd('ceilingBoards', 0.7), hd('woodDark', 0.55)
    tl, jade, cream, chrome, steel = hd('tile', 0.2), mat('enamel_jade', 0.35), mat('enamel_cream', 0.35), mat('chrome', 0.15, 0.9), mat('steel', 0.3, 0.6)
    porc, mir, tubem, terry, vin = mat('porcelain', 0.15), plain('mirror', (0.86, 0.9, 0.9), 0.04, 1.0), mat('tube', 0.3), mat('terry', 0.95), mat('vinyl_brown', 0.45)
    # floor, ceiling
    box(-XI, YF, -0.02, XI, YB, 0.012, pt, bev=0)
    box(-XI, YF, H1, XI, YB, H1 + 0.03, cb, bev=0)
    # walls: tiled dado to 1.2 m, a wooden cap rail, plaster above; skirting and crown moulding
    for (x0, y0, x1, y1) in ((-XI, YF, -XI + 0.008, YB), (XI - 0.008, YF, XI, YB), (-XI, YB - 0.008, XI, YB)):
        box(x0, y0, 0, x1, y1, 1.2, bt, bev=0)
        box(x0, y0, 1.24, x1, y1, H1, pl, bev=0)
    for (x0, y0, x1, y1) in ((-XI, YF, -XI + 0.035, YB), (XI - 0.035, YF, XI, YB), (-XI, YB - 0.035, XI, YB)):
        box(x0, y0, 1.2, x1, y1, 1.245, wd, bev=0.004)
        box(x0, y0, H1 - 0.06, x1, y1, H1, wd, bev=0.004)
    for (x0, y0, x1, y1) in ((-XI, YF, -XI + 0.02, YB), (XI - 0.02, YF, XI, YB), (-XI, YB - 0.02, XI, YB)):
        box(x0, y0, 0, x1, y1, 0.08, wd, bev=0.003)
    box(-XI, YF, 2.32, XI, YF + 0.02, H1, pl, bev=0)  # the front wall's plaster over the transom
    # ---- the styling counter along the back wall: plinth, jade cabinet, cream doors with chrome pulls
    CX0, CX1, CY0 = -2.42, 0.8, 1.9
    box(CX0 + 0.03, CY0 + 0.06, 0.012, CX1 - 0.02, YB - 0.01, 0.09, wd, bev=0.003)
    box(CX0, CY0 + 0.02, 0.09, CX1, YB - 0.01, 0.76, jade, bev=0.004, k=2)
    bays = [(-2.38, -1.95, 'door'), (-1.95, -1.25, 'doors'), (-1.25, -0.35, 'drawers'), (-0.35, 0.35, 'doors'), (0.35, 0.76, 'door')]
    for x0, x1, kind in bays:
        if kind == 'drawers':
            for z0, z1 in ((0.12, 0.33), (0.36, 0.53), (0.56, 0.73)):
                box(x0 + 0.015, CY0 + 0.005, z0, x1 - 0.015, CY0 + 0.022, z1, cream, bev=0.004, k=2)
                box((x0 + x1) / 2 - 0.07, CY0 - 0.01, (z0 + z1) / 2 - 0.01, (x0 + x1) / 2 + 0.07, CY0 + 0.005, (z0 + z1) / 2 + 0.01, chrome, bev=0.003, k=6)
        else:
            parts = [(x0, x1)] if kind == 'door' else [(x0, (x0 + x1) / 2), ((x0 + x1) / 2, x1)]
            for i, (a, b) in enumerate(parts):
                box(a + 0.015, CY0 + 0.005, 0.12, b - 0.015, CY0 + 0.022, 0.73, cream, bev=0.004, k=2)
                px = b - 0.06 if (kind == 'door' or i == 0) else a + 0.06
                box(px - 0.01, CY0 - 0.01, 0.52, px + 0.01, CY0 + 0.005, 0.66, chrome, bev=0.003, k=6)
    # the white-tiled top with a hole over each basin, a chrome nosing
    TZ0, TZ1 = 0.76, 0.8
    holes = [(cx - 0.3, cx + 0.3) for cx in sorted(STATIONS)]
    xs = [CX0 - 0.02] + [v for h in holes for v in h] + [CX1 + 0.02]
    for i in range(0, len(xs), 2): box(xs[i], CY0 - 0.04, TZ0, xs[i + 1], YB - 0.01, TZ1, tl, bev=0.002)
    for a, b in holes:
        box(a, CY0 - 0.04, TZ0, b, 1.99, TZ1, tl, bev=0.002)
        box(a, 2.33, TZ0, b, YB - 0.01, TZ1, tl, bev=0.002)
    box(CX0 - 0.02, CY0 - 0.05, TZ0 - 0.005, CX1 + 0.02, CY0 - 0.035, TZ1 + 0.005, chrome, bev=0.003, k=6)
    for cx in STATIONS:
        Y = 2.16
        def L(w, d, r, z): return [(cx + x, Y + y, z) for x, y in rrect(w, d, r, 5)]
        # the forward-wash basin: a deep porcelain bowl under a raised rim, a chrome drain
        loft([L(0.6, 0.34, 0.07, TZ1), L(0.58, 0.32, 0.065, TZ1 - 0.02), L(0.5, 0.26, 0.06, 0.7), L(0.36, 0.18, 0.05, 0.645), L(0.2, 0.1, 0.04, 0.625)], porc, k=2, cap_last=True, toward=(cx, Y, 1.2))
        loft([L(0.62, 0.36, 0.075, TZ1), L(0.62, 0.36, 0.075, TZ1 + 0.015), L(0.6, 0.34, 0.07, TZ1 + 0.015), L(0.6, 0.34, 0.07, TZ1)], porc, k=2)
        lathe([(0.03, 0.626), (0.03, 0.629), (0.0, 0.63)], chrome, segs=12, at=(cx, Y, 0), k=8, cap_bot=False)
        # the gooseneck tap and its two cross handles, the hand shower in its cradle with its hose
        tube([(cx, 2.38, TZ1), (cx, 2.38, 0.98), (cx, 2.36, 1.03), (cx, 2.3, 1.045), (cx, 2.24, 1.02), (cx, 2.23, 0.98)], 0.012, chrome, k=6)
        for sx in (-1, 1):
            lathe([(0.018, 0), (0.016, 0.03), (0.0, 0.035)], chrome, segs=10, at=(cx + sx * 0.12, 2.38, TZ1), k=8)
            box(cx + sx * 0.12 - 0.035, 2.375, TZ1 + 0.028, cx + sx * 0.12 + 0.035, 2.385, TZ1 + 0.036, chrome, bev=0.002, k=8)
        lathe([(0.02, 0), (0.024, 0.12), (0.034, 0.16), (0.034, 0.175), (0.0, 0.178)], chrome, segs=10, at=(cx + 0.24, 2.37, TZ1 + 0.02), k=8)
        tube([(cx + 0.24, 2.37, TZ1 + 0.02), (cx + 0.24, 2.4, TZ1 - 0.02)], 0.008, steel, k=6)
        lathe([(0.03, 0), (0.03, 0.03)], chrome, segs=10, at=(cx + 0.24, 2.37, TZ1), k=8)
        # the mirror in a chrome frame, its light box above
        box(cx - 0.56, YB - 0.025, 1.02, cx + 0.56, YB - 0.008, 2.12, mir, bev=0)
        for (x0, z0, x1, z1) in ((cx - 0.6, 0.98, cx + 0.6, 1.02), (cx - 0.6, 2.12, cx + 0.6, 2.16), (cx - 0.6, 1.02, cx - 0.56, 2.12), (cx + 0.56, 1.02, cx + 0.6, 2.12)):
            box(x0, YB - 0.04, z0, x1, YB - 0.008, z1, chrome, bev=0.005, k=6)
        box(cx - 0.58, YB - 0.2, 2.22, cx + 0.58, YB - 0.008, 2.36, cream, bev=0.008, k=2)
        box(cx - 0.54, YB - 0.19, 2.212, cx + 0.54, YB - 0.03, 2.222, tubem, bev=0)
    # ---- the towel cabinet at the right end, the towel steamer on it, shelves of folded towels above
    RX0 = 0.86
    box(RX0 + 0.02, 1.98, 0.012, XI - 0.02, YB - 0.01, 0.09, wd, bev=0.003)
    box(RX0, 1.92, 0.09, XI - 0.01, YB - 0.01, 0.86, jade, bev=0.004, k=2)
    for a, b in ((RX0, 1.38), (1.38, 1.9), (1.9, XI - 0.01)):
        box(a + 0.015, 1.905, 0.12, b - 0.015, 1.922, 0.83, cream, bev=0.004, k=2)
        box(b - 0.07, 1.89, 0.6, b - 0.05, 1.905, 0.74, chrome, bev=0.003, k=6)
    box(RX0 - 0.02, 1.88, 0.86, XI, YB - 0.01, 0.9, wd, bev=0.004)
    SX0, SX1 = 1.02, 1.62
    box(SX0, 2.0, 0.9, SX1, YB - 0.02, 1.36, steel, bev=0.012, k=3)
    box(SX0 + 0.03, 1.985, 0.94, SX1 - 0.03, 2.0, 1.3, chrome, bev=0.004, k=4)
    box(SX0 + 0.06, 1.98, 0.97, SX1 - 0.06, 1.986, 1.27, plain('glass', (0.7, 0.8, 0.8), 0.05), bev=0)
    for row, z in enumerate((0.99, 1.07, 1.15)):
        for i in range(6):
            x = SX0 + 0.1 + i * 0.08 + (0.04 if row % 2 else 0)
            if x > SX1 - 0.08: continue
            lathe([(0.036, 0), (0.036, 0.34)], terry, segs=8, rot=RX(-90), at=(x, 2.03, z), k=4)
    box(SX0 + 0.2, 1.98, 1.3, SX1 - 0.2, 1.995, 1.33, chrome, bev=0.003, k=6)   # the door's handle bar
    lathe([(0.02, 0), (0.02, 0.012), (0.0, 0.014)], mat('enamel_navy', 0.35), segs=10, rot=RX(90), at=(SX1 - 0.07, 2.0, 0.93), k=8)
    for z in (1.55, 1.95):
        box(RX0 + 0.05, 2.2, z - 0.03, XI - 0.02, YB - 0.01, z, wd, bev=0.004)
        for x in (RX0 + 0.12, XI - 0.1): box(x - 0.015, YB - 0.06, z - 0.12, x + 0.015, YB - 0.01, z - 0.03, steel, bev=0.003, k=4)
    for i, (x, n) in enumerate(((1.05, 4), (1.42, 3), (1.78, 5), (2.12, 3))):
        for j in range(n):
            box(x - 0.15 + 0.004 * (j % 2), 2.22, 1.55 + j * 0.052, x + 0.15 - 0.004 * (j % 2), 2.42, 1.55 + j * 0.052 + 0.048, terry, bev=0.012, k=4)
    # ---- ceiling: two tube fittings (cream enamel channels, twin bare tubes)
    for y in (-1.5, 0.6):
        box(-0.68, y - 0.09, H1 - 0.07, 0.68, y + 0.09, H1, cream, bev=0.006, k=2)
        for dy in (-0.045, 0.045):
            lathe([(0.016, 0), (0.016, 1.24)], tubem, segs=8, rot=RY(90), at=(-0.62, y + dy, H1 - 0.09), k=4, cap_top=False, cap_bot=False)
            for x in (-0.64, 0.64): box(x - 0.02, y + dy - 0.02, H1 - 0.11, x + 0.02, y + dy + 0.02, H1 - 0.07, steel, bev=0.002, k=6)
    # ---- the waiting bench on the left wall: chrome tube frame, brown vinyl seat and back
    BY0, BY1 = -2.3, -0.65
    for y in (BY0 + 0.08, BY1 - 0.08):
        tube([(-2.36, y, 0.012), (-2.36, y, 0.41), (-1.98, y, 0.41), (-1.98, y, 0.012)], 0.014, chrome, k=6)
        tube([(-2.4, y, 0.42), (-2.4, y, 0.92)], 0.012, chrome, k=6)
    tube([(-2.36, BY0 + 0.08, 0.06), (-2.36, BY1 - 0.08, 0.06)], 0.01, chrome, k=6)
    tube([(-1.98, BY0 + 0.08, 0.06), (-1.98, BY1 - 0.08, 0.06)], 0.01, chrome, k=6)
    pad(-2.4, BY0, 0.42, -1.94, BY1, 0.5, vin, r=0.03)
    pad(-2.43, BY0 + 0.02, 0.56, -2.35, BY1 - 0.02, 0.9, vin, r=0.025)
    # ---- the wooden magazine rack on the left wall by the window: two slanted ledges with lips
    MY0, MY1 = -2.95, -2.42
    box(-XI + 0.01, MY0, 0.7, -XI + 0.03, MY1, 1.5, wd, bev=0.003)
    for z in (0.78, 1.18):
        box(-XI + 0.03, MY0, z, -2.3, MY1, z + 0.02, wd, bev=0.003)
        box(-2.3, MY0, z, -2.285, MY1, z + 0.12, wd, bev=0.003)
    # ---- coat hooks on the right wall by the door: a board with chrome hooks
    box(XI - 0.03, -2.85, 1.58, XI - 0.008, -1.95, 1.7, wd, bev=0.004)
    for y in (-2.72, -2.5, -2.28, -2.06):
        tube([(XI - 0.03, y, 1.64), (XI - 0.09, y, 1.64), (XI - 0.11, y, 1.68)], 0.008, chrome, k=6)
    finish()

def trolley():
    chrome, cv, steel, rub = mat('chrome', 0.15, 0.9), mat('chrome_v', 0.15, 0.9), mat('steel', 0.3, 0.6), plain('hd:steel', (0.2, 0.2, 0.22), 0.8)
    W, D = 0.46, 0.34
    for sx in (-1, 1):
        for sy in (-1, 1):
            x, y = sx * (W / 2 - 0.02), sy * (D / 2 - 0.02)
            tube([(x, y, 0.07), (x, y, 0.8)], 0.011, cv, k=6)
            lathe([(0.025, 0), (0.028, 0.02), (0.025, 0.04)], rub, segs=10, rot=RX(90), at=(x, y + 0.02, 0.028), k=6)
            box(x - 0.012, y - 0.012, 0.045, x + 0.012, y + 0.012, 0.07, chrome, bev=0.002, k=8)
    for z in (0.18, 0.62):
        def L(w, d, r, zz): return [(x, y, zz) for x, y in rrect(w, d, r, 4)]
        loft([L(W - 0.02, D - 0.02, 0.03, z), L(W, D, 0.035, z + 0.025), L(W + 0.01, D + 0.01, 0.038, z + 0.03), L(W - 0.01, D - 0.01, 0.03, z + 0.03), L(W - 0.02, D - 0.02, 0.028, z + 0.008)], steel, k=4, cap_first=True, cap_last=True)
    box(-W / 2 + 0.03, -D / 2 + 0.03, 0.5, W / 2 - 0.03, D / 2 - 0.03, 0.6, steel, bev=0.006, k=4)   # the drawer box
    box(-W / 2 + 0.035, -D / 2 + 0.02, 0.51, W / 2 - 0.035, -D / 2 + 0.03, 0.59, chrome, bev=0.004, k=4)
    box(-0.06, -D / 2 + 0.005, 0.545, 0.06, -D / 2 + 0.02, 0.56, chrome, bev=0.003, k=8)
    tube([(-W / 2 + 0.02, D / 2 - 0.02, 0.8), (-W / 2 + 0.02, D / 2 + 0.06, 0.86), (W / 2 - 0.02, D / 2 + 0.06, 0.86), (W / 2 - 0.02, D / 2 - 0.02, 0.8)], 0.01, chrome, k=6)
    finish()

# ------------------------------------------------------------------ the small props (bottles atlas: a 128 px column each)
COL = lambda i, v0, v1: (i * 0.25 + 0.004, v0, i * 0.25 + 0.246, v1)
LABEL_V = (1 - 302 / 512, 1 - 192 / 512)  # the atlas rows of the real-photo labels (tokoya_tex.py, tools/bake-print.py)
def label_band(r, z0, i, segs=14):
    """The paper label round a bottle, a hair proud of the glass (as many sides as the bottle: its faces sit parallel
    to the glass, never cut by its corners): wrapped twice (front and back each carry the whole
    128 x 110 panel), its height set so the panel's pixels stay square."""
    h = (math.pi * r) * 110 / 128
    lathe([(r, z0), (r, z0 + h)], mat('bottles', 0.6), segs=segs, cap_top=False, cap_bot=False, region=(0, 0, 1, 1))
    o = PARTS[-1]; me = o.data; uvl = me.uv_layers.active
    u0, u1 = i * 0.25 + 0.002, i * 0.25 + 0.248
    for p in me.polygons:
        c = p.center; half = 0 if math.atan2(c.y, c.x) >= 0 else 1
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            a = math.atan2(co.y, co.x)
            if half == 0: t = a / math.pi if a > -1e-6 else (0.0 if a > -0.5 else 1.0)
            else: t = (a + math.pi) / math.pi if a < 1e-6 else (0.0 if a > 3.0 else 1.0)
            t = min(1.0, max(0.0, t))
            uvl.data[li].uv = (u0 + (u1 - u0) * t, LABEL_V[0] + (LABEL_V[1] - LABEL_V[0]) * ((co.z - z0) / h))
def bottle(i, prof, cap, capcol, label=None):
    lathe(prof, mat('bottles', 0.2), segs=14, region=COL(i, 0.22, 1.0))
    lathe(cap, mat('bottles', 0.2), segs=14, region=COL(capcol, 0.0, 0.2))
    if label: label_band(label[0], label[1], i)
    finish()

def tonic():  # an amber tonic bottle with a brass screw cap (0.2 m)
    h = 0.17
    bottle(0, [(0.0, 0), (0.03, 0.0), (0.032, 0.006), (0.032, 0.11), (0.028, 0.13), (0.016, 0.15), (0.012, 0.16), (0.012, h)], [(0.014, h), (0.015, h + 0.004), (0.015, h + 0.026), (0.0, h + 0.028)], 0, label=(0.0325, 0.014))

def oil():  # a slim green hair-oil bottle with a black cap
    h = 0.19
    bottle(1, [(0.0, 0), (0.024, 0.0), (0.025, 0.006), (0.025, 0.14), (0.02, 0.16), (0.01, 0.172), (0.009, h)], [(0.011, h), (0.012, h + 0.004), (0.012, h + 0.03), (0.0, h + 0.032)], 1, label=(0.0255, 0.04))

def talc():  # a talc tin with a chrome sifter top
    h = 0.13
    bottle(2, [(0.0, 0), (0.033, 0.0), (0.034, 0.004), (0.034, h)], [(0.034, h), (0.035, h + 0.004), (0.03, h + 0.012), (0.0, h + 0.016)], 2, label=(0.0345, 0.022))

def jar():  # the disinfectant jar: tall blue liquid, a chrome lid, three combs standing in it
    lathe([(0.0, 0), (0.05, 0.0), (0.052, 0.006), (0.052, 0.2)], mat('steri', 0.1), segs=16, k=4)
    lathe([(0.054, 0.2), (0.056, 0.205), (0.056, 0.225), (0.04, 0.232), (0.0, 0.234)], mat('chrome', 0.15, 0.9), segs=16, k=4)
    lathe([(0.0, 0.234), (0.012, 0.236), (0.012, 0.248), (0.0, 0.25)], mat('enamel_navy', 0.3), segs=10, k=8)
    label_band(0.0525, 0.03, 3, segs=16)
    finish()

def towel():  # a rolled hot towel
    lathe([(0.0, 0), (0.035, 0.002), (0.038, 0.01), (0.038, 0.29), (0.035, 0.298), (0.0, 0.3)], mat('terry', 0.95), segs=10, rot=RX(90), at=(0, 0.15, 0.038), k=4)
    finish()

def mag(i=0):  # a weekly magazine (0.21 x 0.28 m, 6 mm): cover i of the four on the 'mags' sheet
    m = mat('mags', 0.6)
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector((v.co.x * 0.21, v.co.y * 0.28, (v.co.z + 0.5) * 0.006))
    o = obj_from_bm(bm, m, 'plan', region=(i * 0.25 + 0.002, 0.336, i * 0.25 + 0.248, 0.998))
    finish()

# ------------------------------------------------------------------ the salon's small things: the dressing room's 3D icons
# (src/dressing/previews.js spins them live) and props for the shop: dye / handmirror / scale / hatstand / nosestand /
# trousers / bag / tag / steamer / sign / tape. Blender -y is the front (the game's +z, toward the viewer).
def mat2(n, tex, rough=0.6, metal=0.0):
    """mat() under its own name (the game finds 'liquid' / 'needle' by name to tint or turn it)."""
    if n in MATS: return MATS[n]
    m = bpy.data.materials.new(n); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    i = m.node_tree.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(os.path.join(td, tex + '.png')); i.interpolation = 'Closest'
    m.node_tree.links.new(i.outputs['Color'], b.inputs['Base Color'])
    MATS[n] = m; return m

def printface(o, nrm, region, flip=False, axes='xz', rest=None):
    """Print an image region on the faces of o that face nrm (u, v from the two axes, fitted to those faces' extent);
    rest: a (u, v) the other faces sample (a flat edge colour), else they keep their box UVs."""
    me = o.data; uvl = me.uv_layers.active; N = Vector(nrm)
    ia, ib = {'xz': (0, 2), 'xy': (0, 1), 'yz': (1, 2)}[axes]
    sel = [p for p in me.polygons if p.normal.dot(N) > 0.7]
    vs = [me.vertices[i].co for p in sel for i in p.vertices]
    if not vs: return
    a0, a1 = min(v[ia] for v in vs), max(v[ia] for v in vs); b0, b1 = min(v[ib] for v in vs), max(v[ib] for v in vs)
    for p in me.polygons:
        on = p in sel
        for li in p.loop_indices:
            if not on:
                if rest is not None: uvl.data[li].uv = rest
                continue
            co = me.vertices[me.loops[li].vertex_index].co
            u = (co[ia] - a0) / max(1e-6, a1 - a0); v = (co[ib] - b0) / max(1e-6, b1 - b0)
            if flip: u = 1 - u
            uvl.data[li].uv = (region[0] + (region[2] - region[0]) * u, region[1] + (region[3] - region[1]) * v)

def slab(pts, m, y0, y1, bev=0.004, k=4.0):
    """An outline in x / z extruded along y (y0 .. y1) with its edges bevelled: a soft cut-out (trousers, a frame)."""
    bm = bmesh.new()
    a = [bm.verts.new((x, y0, z)) for x, z in pts]; b = [bm.verts.new((x, y1, z)) for x, z in pts]
    bm.faces.new(list(reversed(a))); bm.faces.new(b)
    n = len(pts)
    for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bev: bevel_all(bm, bev)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    return obj_from_bm(bm, m, 'box', k)

def oval(rx, rz, n=24, cz=0.0):
    return [(rx * math.cos(2 * math.pi * i / n), cz + rz * math.sin(2 * math.pi * i / n)) for i in range(n)]

def finish_keep(keep):
    """finish(), but the objects in keep stay their own nodes (a gauge needle the game turns)."""
    rest = [o for o in PARTS if o not in keep]
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in rest: o.select_set(True)
    bpy.context.view_layer.objects.active = rest[0]
    bpy.ops.object.join()
    o = bpy.context.active_object; o.name = 'body'
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_apply=True)
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons) + sum(sum(len(p.vertices) - 2 for p in q.data.polygons) for q in keep)
    print('ok', out, 'tris', tris)

def dye():  # a hair-dye applicator bottle (0.18 m): a squat body of dye (the game tints 'liquid'), a white collar, a red nozzle
    lathe([(0.0, 0), (0.027, 0.0), (0.031, 0.004), (0.032, 0.012), (0.032, 0.094), (0.03, 0.104), (0.026, 0.108)], mat2('liquid', 'liquid', 0.25), segs=18, k=16)
    lathe([(0.026, 0.106), (0.027, 0.11), (0.025, 0.118), (0.025, 0.124), (0.02, 0.126)], mat('porcelain', 0.3), segs=18, k=4)
    for z in (0.112, 0.118): lathe([(0.0255, z), (0.0262, z + 0.002), (0.0255, z + 0.004)], mat('porcelain', 0.3), segs=18, k=4, cap_top=False, cap_bot=False)
    lathe([(0.021, 0.124), (0.016, 0.134), (0.009, 0.15), (0.0055, 0.168), (0.0035, 0.178), (0.0, 0.181)], mat('enamel_red', 0.3), segs=14, k=4)
    finish()

def handmirror():  # a tortoiseshell hand mirror (0.27 m): an oval frame, the silvered glass, a turned handle with a brass ferrule
    tort, brass = mat('tort', 0.35), mat('brass', 0.3, 0.8)
    slab(oval(0.078, 0.094, 28, 0.17), tort, -0.008, 0.008, bev=0.004, k=4)
    g = slab(oval(0.066, 0.082, 28, 0.17), mat('mirrorglass', 0.05), -0.0105, -0.0075, bev=0.0008, k=8)
    printface(g, (0, -1, 0), (0, 0, 1, 1), rest=(0.5, 0.2))
    lathe([(0.0, 0.0), (0.011, 0.0), (0.013, 0.006), (0.012, 0.02), (0.01, 0.045), (0.011, 0.062), (0.013, 0.07)], tort, segs=12, k=4)
    lathe([(0.013, 0.07), (0.015, 0.072), (0.015, 0.082), (0.012, 0.086), (0.009, 0.088)], brass, segs=12, k=8)
    finish()

def scale():  # a Shōwa bathroom scale (0.3 x 0.28 m): navy enamel skirt, the cream top with its ribbed mat and dial window
    def L(w, d, r, z): return [(x, y, z) for x, y in rrect(w, d, r, 5)]
    loft([L(0.27, 0.29, 0.045, 0.008), L(0.29, 0.31, 0.05, 0.016), L(0.3, 0.32, 0.052, 0.046), L(0.296, 0.316, 0.05, 0.052)], mat('enamel_navy', 0.3), k=4, cap_first=True)
    top = loft([L(0.296, 0.316, 0.05, 0.052), L(0.286, 0.306, 0.046, 0.058), L(0.278, 0.298, 0.042, 0.06)], mat('scaletop', 0.4), k=4, cap_last=True)
    printface(top, (0, 0, 1), (0.03, 0.03, 0.97, 0.97), axes='xy', rest=(0.02, 0.5))
    # (the dial window reads from the front: flip v so its numbers face -y)
    me = top.data; uvl = me.uv_layers.active
    for p in me.polygons:
        if p.normal.z > 0.7:
            for li in p.loop_indices: uvl.data[li].uv = (uvl.data[li].uv[0], 1.0 - uvl.data[li].uv[1])
    for sx in (-1, 1):
        for sy in (-1, 1):
            lathe([(0.0, 0.0), (0.014, 0.0), (0.016, 0.004), (0.014, 0.009), (0.0, 0.01)], mat('rubber', 0.9), segs=10, at=(sx * 0.105, sy * 0.115, 0), k=8)
    finish()

def hatstand():  # a shop hat stand (0.37 m): a chrome foot, a slim pole, a turned beech crown block the hat sits on
    chrome, beech = mat('chrome', 0.15, 0.9), mat('beech', 0.5)
    lathe([(0.0, 0.0), (0.07, 0.0), (0.074, 0.004), (0.072, 0.01), (0.05, 0.018), (0.02, 0.026), (0.012, 0.032)], chrome, segs=20, k=4)
    lathe([(0.0, 0.0), (0.066, 0.0), (0.066, 0.001), (0.0, 0.001)], mat('rubber', 0.9), segs=20, k=8)
    tube([(0, 0, 0.03), (0, 0, 0.3)], 0.0065, mat('chrome_v', 0.15, 0.9), segs=10, k=4)
    lathe([(0.012, 0.29), (0.016, 0.296), (0.016, 0.302)], chrome, segs=12, k=4)
    lathe([(0.0, 0.302), (0.03, 0.303), (0.056, 0.312), (0.07, 0.326), (0.074, 0.342), (0.07, 0.356), (0.058, 0.366), (0.034, 0.372), (0.0, 0.374)], beech, segs=20, k=4)
    finish()

def nosestand():  # an optician's glasses stand (0.14 m): a walnut nose block on a turned base, a brass foot ring
    wal = mat('walnut', 0.45)
    lathe([(0.0, 0.0), (0.056, 0.0), (0.058, 0.004), (0.056, 0.014), (0.05, 0.02), (0.0, 0.021)], wal, segs=20, k=4)
    lathe([(0.0575, 0.002), (0.0595, 0.005), (0.0575, 0.008)], mat('brass', 0.3, 0.8), segs=20, k=8, cap_top=False, cap_bot=False)
    # the nose: a tapering wedge, rounded at the bridge, the temples' rest bar behind it
    slab([(-0.026, 0.02), (0.026, 0.02), (0.012, 0.118), (0.008, 0.128), (0.0, 0.132), (-0.008, 0.128), (-0.012, 0.118)], wal, -0.016, 0.016, bev=0.004, k=4)
    slab([(-0.008, 0.07), (0.008, 0.07), (0.008, 0.12), (-0.008, 0.12)], wal, 0.016, 0.07, bev=0.003, k=4)
    box(-0.07, 0.07, 0.118, 0.07, 0.086, 0.132, wal, bev=0.004, k=4)
    for sx in (-1, 1): lathe([(0.0, 0.0), (0.006, 0.0), (0.007, 0.004), (0.0, 0.006)], mat('brass', 0.3, 0.8), segs=8, rot=RY(90 * sx), at=(sx * 0.07, 0.078, 0.125), k=8)
    finish()

def trousers():  # denim trousers on a chrome clip hanger (1.12 m): waistband, loops, a brass button, the fly, turn-ups
    den, chrome, brass = mat('denim', 0.8), mat('chrome', 0.15, 0.9), mat('brass', 0.3, 0.8)
    slab([(-0.2, 0.93), (0.2, 0.93), (0.215, 0.8), (0.222, 0.68), (0.2, 0.06), (0.032, 0.06), (0.016, 0.56), (0.0, 0.6), (-0.016, 0.56), (-0.032, 0.06), (-0.2, 0.06), (-0.222, 0.68), (-0.215, 0.8)], den, -0.022, 0.022, bev=0.012, k=4)
    slab([(-0.204, 0.93), (0.204, 0.93), (0.204, 0.99), (-0.204, 0.99)], den, -0.027, 0.027, bev=0.008, k=4)
    for x in (-0.17, -0.07, 0.07, 0.17): box(x - 0.008, -0.031, 0.925, x + 0.008, -0.026, 0.995, den, bev=0.002, k=4)
    lathe([(0.0, 0.0), (0.009, 0.0), (0.009, 0.003), (0.006, 0.005), (0.0, 0.006)], brass, segs=10, rot=RX(90), at=(0.0, -0.027, 0.96), k=8)
    box(0.006, -0.026, 0.72, 0.03, -0.022, 0.925, den, bev=0.002, k=4)      # the fly flap
    for sx in (-1, 1):
        slab([(0.0, 0.0), (0.1, 0.0), (0.1, 0.012), (0.0, 0.05)], den, -0.025, -0.021, bev=0.002, k=4).location = (sx * 0.11 - 0.05, 0, 0.84)
        xa, xb = sorted((sx * 0.203, sx * 0.031)); box(xa, -0.026, 0.06, xb, 0.026, 0.11, den, bev=0.006, k=4)   # the turn-up
    for o in PARTS:
        if o.location.length > 0:
            o.data.transform(Matrix.Translation(o.location)); o.location = (0, 0, 0)
    tube([(-0.235, 0, 1.03), (0.235, 0, 1.03)], 0.006, chrome, segs=10, k=4)
    for sx in (-1, 1):
        box(sx * 0.16 - 0.018, -0.03, 0.965, sx * 0.16 + 0.018, 0.03, 1.035, chrome, bev=0.004, k=4)
        box(sx * 0.16 - 0.014, -0.034, 0.97, sx * 0.16 + 0.014, -0.029, 1.0, mat('rubber', 0.9), bev=0.002, k=8)
    tube([(0, 0, 1.03), (0, 0, 1.08), (0.0, 0, 1.11), (0.012, 0, 1.135), (0.034, 0, 1.14), (0.05, 0, 1.125), (0.048, 0, 1.105)], 0.004, chrome, segs=8, k=4)
    finish()

def bag():  # a tan leather doctor's bag (0.3 m): a framed top, brass clasp and corner studs, a rolled handle
    le, brass = mat('leather', 0.55), mat('brass', 0.3, 0.8)
    def L(w, d, r, z): return [(x, y, z) for x, y in rrect(w, d, r, 5)]
    loft([L(0.24, 0.1, 0.03, 0.0), L(0.27, 0.12, 0.04, 0.012), L(0.28, 0.125, 0.045, 0.1), L(0.27, 0.1, 0.035, 0.16), L(0.25, 0.05, 0.018, 0.19), L(0.245, 0.02, 0.008, 0.196)], le, k=4, cap_first=True, cap_last=True)
    tube([(-0.125, 0, 0.192), (0.125, 0, 0.192)], 0.0045, brass, segs=8, k=8)
    box(-0.022, -0.034, 0.15, 0.022, -0.022, 0.19, brass, bev=0.003, k=8)
    lathe([(0.0, 0.0), (0.007, 0.0), (0.007, 0.004), (0.0, 0.006)], brass, segs=10, rot=RX(90), at=(0.0, -0.034, 0.17), k=8)
    for sx in (-1, 1):
        for sy in (-1, 1): lathe([(0.0, 0.0), (0.008, 0.0), (0.008, 0.002), (0.0, 0.006)], brass, segs=8, rot=RX(180), at=(sx * 0.1, sy * 0.035, 0.0), k=8)
        lathe([(0.0, 0.0), (0.009, 0.0), (0.009, 0.006), (0.0, 0.006)], brass, segs=10, at=(sx * 0.07, 0, 0.192), k=8)
    pts = [(-0.07 + 0.14 * t, 0, 0.198 + 0.085 * math.sin(math.pi * t) ** 0.8) for t in [i / 12 for i in range(13)]]
    tube(pts, 0.009, le, segs=10, k=4)
    finish()

def tag():  # a tin price tag (0.07 x 0.035 m) on a cotton string: the price floats beside it in the game
    t = box(-0.035, -0.001, 0.0, 0.035, 0.001, 0.035, mat('tintag', 0.3), bev=0.0006, k=8)
    printface(t, (0, -1, 0), (0, 0, 1, 1)); printface(t, (0, 1, 0), (0, 0, 1, 1), flip=True)
    me = t.data; uvl = me.uv_layers.active
    for p in me.polygons:
        if abs(p.normal.y) < 0.7:
            for li in p.loop_indices: uvl.data[li].uv = (0.5, 0.02)
    ex, ez = -0.035 + 0.07 * 10 / 64, 0.0175
    t.data.transform(Matrix.Translation((ex, 0, ez)) @ Matrix.Rotation(math.radians(24), 4, 'Y') @ Matrix.Translation((-ex, 0, -ez)))
    tube([(ex, 0.0, ez), (ex - 0.0025, -0.0025, ez + 0.004), (ex - 0.001, -0.0015, ez + 0.02), (ex + 0.002, 0, ez + 0.045), (ex + 0.002, 0, ez + 0.06)], 0.0012, mat('terry', 0.9), segs=6, k=8)
    finish()

def steamer():  # the towel steamer (0.4 m): jade enamel cabinet, a chrome-framed door with rolled towels, the gauge and its needle
    jade, chrome, cv = mat('enamel_jade', 0.3), mat('chrome', 0.15, 0.9), mat('chrome_v', 0.15, 0.9)
    W, D, H = 0.34, 0.26, 0.3
    box(-W / 2, -D / 2, 0.03, W / 2, D / 2, 0.03 + H, jade, bev=0.014, k=4)
    box(-W / 2 - 0.004, -D / 2 - 0.004, 0.03 + H - 0.012, W / 2 + 0.004, D / 2 + 0.004, 0.03 + H + 0.002, chrome, bev=0.004, k=4)
    for sx in (-1, 1):
        for sy in (-1, 1): lathe([(0.0, 0.0), (0.014, 0.0), (0.016, 0.01), (0.01, 0.03)], cv, segs=10, at=(sx * (W / 2 - 0.03), sy * (D / 2 - 0.03), 0), k=4)
    # the door: a chrome frame with the towels behind it (the glass is left clear)
    x0, x1, z0, z1, y = -W / 2 + 0.03, 0.06, 0.07, 0.03 + H - 0.04, -D / 2
    box(x0, y - 0.01, z0, x1, y + 0.012, z0 + 0.016, chrome, bev=0.004, k=4); box(x0, y - 0.01, z1 - 0.016, x1, y + 0.012, z1, chrome, bev=0.004, k=4)
    box(x0, y - 0.01, z0, x0 + 0.016, y + 0.012, z1, chrome, bev=0.004, k=4); box(x1 - 0.016, y - 0.01, z0, x1, y + 0.012, z1, chrome, bev=0.004, k=4)
    box(x0 + 0.014, y + 0.012, z0 + 0.014, x1 - 0.014, y + 0.06, z1 - 0.014, mat('steel', 0.4), bev=0.0, k=4)
    tube([(x1 - 0.004, y - 0.01, z0 + 0.05), (x1 + 0.012, y - 0.03, z0 + 0.06), (x1 + 0.012, y - 0.03, z1 - 0.06), (x1 - 0.004, y - 0.01, z1 - 0.05)], 0.005, chrome, segs=8, k=4)
    for i in range(3):
        for j in range(3):
            lathe([(0.0, 0), (0.022, 0.001), (0.024, 0.008), (0.024, 0.04), (0.0, 0.045)], mat('terry', 0.95), segs=10, rot=RX(90), at=(x0 + 0.04 + i * 0.05, y + 0.012, z0 + 0.04 + j * 0.058), k=4)
    # the gauge on the right of the front: a chrome bezel, the face, a needle on its own node (symmetric about the pivot)
    gx, gz = 0.11, 0.03 + H * 0.62
    lathe([(0.0, 0.0), (0.04, 0.0), (0.042, 0.004), (0.04, 0.01), (0.034, 0.012)], chrome, segs=20, rot=RX(90), at=(gx, -D / 2, gz), k=4)
    f = lathe([(0.0, 0.0), (0.034, 0.0), (0.034, 0.002), (0.0, 0.0021)], mat('gauge', 0.4), segs=20, rot=RX(90), at=(gx, -D / 2 - 0.008, gz), k=4)
    printface(f, (0, -1, 0), (0, 0, 1, 1), rest=(0.02, 0.5))
    nd = mat2('needle', 'enamel_red', 0.3)
    bm = bmesh.new()
    P = [(0, 0.028), (0.0035, 0.004), (0.004, -0.004), (0.0025, -0.028), (-0.0025, -0.028), (-0.004, -0.004), (-0.0035, 0.004)]
    a = [bm.verts.new((gx + px, -D / 2 - 0.0125, gz + pz)) for px, pz in P]; b = [bm.verts.new((gx + px, -D / 2 - 0.0105, gz + pz)) for px, pz in P]
    bm.faces.new(list(reversed(a))); bm.faces.new(b)
    for i in range(len(P)): bm.faces.new((a[i], a[(i + 1) % len(P)], b[(i + 1) % len(P)], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    needle = obj_from_bm(bm, nd, 'box', 4)
    cap = lathe([(0.0, 0.0), (0.006, 0.0), (0.006, 0.003), (0.0, 0.0045)], mat('brass', 0.3, 0.8), segs=10, rot=RX(90), at=(gx, -D / 2 - 0.0125, gz), k=8)
    for o in bpy.context.selected_objects: o.select_set(False)
    needle.select_set(True); cap.select_set(True); bpy.context.view_layer.objects.active = needle; bpy.ops.object.join()
    needle = bpy.context.active_object; needle.name = 'needle'; PARTS.remove(cap)
    # the steam vent knob on top
    lathe([(0.0, 0.0), (0.02, 0.0), (0.02, 0.012), (0.012, 0.02), (0.0, 0.024)], chrome, segs=12, at=(0.1, 0.04, 0.03 + H + 0.002), k=4)
    finish_keep([needle])

def sign():  # the OPEN / CLOSED enamel plate (0.28 x 0.21 m) on its cord: OPEN on the front, CLOSED on the back
    t = box(-0.14, -0.004, 0.0, 0.14, 0.004, 0.21, mat('tksign', 0.3), bev=0.003, k=4)
    printface(t, (0, -1, 0), (0.0, 0.25, 0.5, 1.0), rest=(0.25, 0.1))
    printface(t, (0, 1, 0), (0.5, 0.25, 1.0, 1.0), flip=True)
    ex, ez = 0.28 * (0.5 - 14 / 128), 0.21 - 0.21 * 12 / 96
    for sx in (-1, 1):
        lathe([(0.0, 0.0), (0.006, 0.0), (0.006, 0.0102), (0.0, 0.0103)], mat('brass', 0.3, 0.8), segs=10, rot=RX(90), at=(sx * ex, 0.0052, ez), k=8)
        tube([(sx * ex, -0.006, ez), (sx * ex * 0.92, -0.004, ez + 0.03), (sx * ex * 0.55, -0.002, ez + 0.075), (sx * 0.008, 0, ez + 0.112)], 0.0022, mat('terry', 0.9), segs=6, k=8)
    lathe([(0.0, 0.0), (0.009, 0.0), (0.009, 0.006), (0.004, 0.01), (0.0, 0.012)], mat('brass', 0.3, 0.8), segs=10, rot=RX(90), at=(0, -0.002, ez + 0.118), k=8)
    finish()

def tape():  # a tailor's steel tape measure (0.075 m): red enamel case, chrome bosses, the yellow tape out with its hook
    red, chrome = mat('enamel_red', 0.3), mat('chrome', 0.15, 0.9)
    lathe([(0.0, -0.014), (0.03, -0.014), (0.036, -0.012), (0.038, -0.006), (0.038, 0.006), (0.036, 0.012), (0.03, 0.014), (0.0, 0.014)], red, segs=24, rot=RX(90), at=(0, 0, 0.038), k=4)
    for s in (-1, 1): lathe([(0.0, 0.0), (0.012, 0.0), (0.012, 0.002), (0.008, 0.004), (0.0, 0.0045)], chrome, segs=14, rot=RX(-90 * s), at=(0, s * 0.0142, 0.038), k=4)
    t = box(0.02, -0.008, 0.0, 0.11, 0.008, 0.0012, mat('tape', 0.4), bev=0.0, k=4)
    printface(t, (0, 0, 1), (0.0, 0.0, 1.0, 1.0), axes='xy', rest=(0.5, 0.9))
    box(0.106, -0.009, 0.0, 0.112, 0.009, 0.01, chrome, bev=0.0008, k=8)
    box(-0.03, 0.0142, 0.02, 0.03, 0.017, 0.05, mat('steel', 0.4), bev=0.002, k=4)
    finish()

EASEL_LEAN, EASEL_OPEN, EASEL_RAIL, EASEL_LIP = 0.10, (0.352, 0.472), 0.024, 0.0105  # (src/world/Tokoya.js sets the price card in it)
def easel():  # the window price board's easel-back frame (0.4 x 0.52 m, leaning back 0.1 rad on the sill): a mitred walnut
    # moulding (a rounded lip, a cove, a bead round the outside, the rebate the printed card sits in), a plywood back held
    # by four brass turn-buttons, a tapered strut on a brass butt hinge and a brass stay chain. The game prints the price
    # card into the opening, EASEL_LIP behind the lip's face. Origin: the frame's front bottom edge, on the sill.
    wal, brass, ply = mat('walnut', 0.5), mat('brass', 0.3, 0.8), mat('beech', 0.7)
    a = EASEL_LEAN; hx0, hz0 = EASEL_OPEN[0] / 2, EASEL_OPEN[1] / 2; W, D, RB = EASEL_RAIL, 0.02, 0.010
    side, up, back = Vector((1, 0, 0)), Vector((0, math.sin(a), math.cos(a))), Vector((0, math.cos(a), -math.sin(a)))
    lift = D * math.sin(a) + 0.0005
    def at(X, V, d): return Vector((X, 0, lift)) + up * (V + hz0 + W) + back * d   # (V from the opening's centre, d back)
    def rect(w, d): return [at(sx * (hx0 + w), sz * (hz0 + w), d) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    def plate(c, u, v, t, m):   # a thin plate: corner c, edges u and v, thickness along t
        bm = bmesh.new(); q = [c, c + u, c + u + v, c + v]
        f0 = [bm.verts.new(x) for x in q]; f1 = [bm.verts.new(x + t) for x in q]
        bm.faces.new(f0); bm.faces.new(list(reversed(f1)))
        for i in range(4): bm.faces.new((f0[i], f0[(i + 1) % 4], f1[(i + 1) % 4], f1[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return obj_from_bm(bm, m, 'box', 8)
    flat_x = Matrix.Rotation(-math.pi / 2 + a, 3, 'X')   # (a lathe's z turned onto the frame's back normal)
    # the moulding: its profile (w out from the opening's edge, d back from the face), swept round the opening, mitred
    prof = [(0.0, RB), (0.0, 0.004), (0.0015, 0.0012), (0.004, 0.0), (0.009, 0.0), (0.012, 0.0015), (0.0135, 0.004),
            (0.016, 0.0045), (0.0185, 0.003), (0.021, 0.0035), (0.0232, 0.006), (W, 0.009), (W, D), (RB, D), (RB, RB)]
    loops = [rect(w, d) for w, d in prof]
    loft(loops + [loops[0]], wal, closed=True, k=2.0)
    # the plywood back in the rebate (behind the card), flush with the moulding's back; four brass turn-buttons on the
    # moulding hold it, their tabs turned in over it
    S = D - 0.0008
    loft([rect(RB - 0.001, d) for d in (EASEL_LIP + 0.0012, S)], ply, closed=True, k=3.0, cap_first=True, cap_last=True)
    for X, V, ix, iv in ((0, -hz0 - 0.016, 0, 1), (0, hz0 + 0.016, 0, -1), (-hx0 - 0.016, 0, 1, 0), (hx0 + 0.016, 0, -1, 0)):
        c = at(X, V, D); inn = side * ix + up * iv; acr = side * iv + up * -ix
        plate(c - acr * 0.003 + back * 0.0002, acr * 0.006, inn * 0.014, back * 0.0012, brass)
        lathe([(0.0, 0.0), (0.0026, 0.0), (0.0026, 0.0008), (0.0, 0.0012)], brass, segs=8, at=c + back * 0.0014, rot=flat_x, k=8)
    # the strut: hinged on the back high up, tapering to its foot on the sill (sawn level), 8 mm thick
    hv = hz0 * 0.42
    top = at(0, hv, S + 0.0024); foot = Vector((0, 0.10, 0.0))
    ax = (foot - top).normalized(); nrm = ax.cross(side).normalized()
    if nrm.y < 0: nrm = -nrm
    rings = []
    for i in range(6):
        k = i / 5; p = top.lerp(foot, k); hw = 0.019 - 0.006 * k
        r = [p + side * sx * hw + nrm * t for sx, t in ((-1, 0.0), (1, 0.0), (1, 0.008), (-1, 0.008))]
        if i == 5: r = [Vector((q.x, q.y, 0.0)) for q in r]
        rings.append(r)
    loft(rings, wal, closed=True, k=2.0, cap_first=True, cap_last=True)
    # the butt hinge: a leaf on the back (up from the strut's top), a leaf on the strut's face, the knuckle between
    hl = at(0, hv, S)
    plate(hl - side * 0.017, side * 0.034, up * 0.02, back * 0.0012, brass)
    plate(top - side * 0.017 - nrm * 0.0012, side * 0.034, ax * 0.022, nrm * 0.0012, brass)
    kn = hl + back * 0.0022
    for lo, hi, r in ((-0.017, -0.0062, 0.0024), (-0.0058, 0.0058, 0.0024), (0.0062, 0.017, 0.0024)):
        lathe([(r, 0.0), (r, hi - lo)], brass, segs=8, at=kn + side * lo, rot=RY(90), k=8)
    # the stay: a short brass chain from a screw eye in the back to one in the strut, hanging a little slack
    s0 = at(0.012, -hz0 * 0.3, S) + back * 0.0025; s1 = top.lerp(foot, 0.6) + side * 0.008 - nrm * 0.0025
    mid = (s0 + s1) / 2 + Vector((0, 0, -0.01))
    pts = [s0.lerp(mid, t / 3) if t <= 3 else mid.lerp(s1, (t - 3) / 3) for t in range(7)]
    for i in range(6):
        c = pts[i].lerp(pts[i + 1], 0.5); d = pts[i + 1] - pts[i]
        rot = d.to_track_quat('Z', 'Y').to_matrix() @ RZ(90 * (i % 2))
        lathe([(0.0, -0.0042), (0.0014, -0.0036), (0.0017, 0.0), (0.0014, 0.0036), (0.0, 0.0042)], brass, segs=6, at=c, rot=rot, k=8)
    for c, n in ((s0, back), (s1, -nrm)):   # the screw eyes
        tube([c - n * 0.0025, c], 0.0011, brass, segs=6, k=8)
    finish()

TT_PEGS, TT_R, TT_TOP = 8, 0.215, 0.254   # the turntable's bust sockets: how many, their circle, the top's height
def turntable():  # a wig turntable (0.6 m across): a walnut lazy Susan with a beech inlay ring and a chrome edge band, eight
    # turned beech bust sockets with chrome pins round it (the game stands the heads on them), on a bearing hub, a chrome
    # stem with a collar and a weighted chrome foot. The game finds the sockets at TT_R, TT_TOP (src/dressing/salonui.js).
    chrome, cv, wal, beech, steel = mat('chrome', 0.15, 0.9), mat('chrome_v', 0.15, 0.9), mat('walnut', 0.45), mat('beech', 0.5), mat('steel', 0.35, 0.6)
    lathe([(0.0, 0.0), (0.112, 0.0), (0.118, 0.004), (0.116, 0.012), (0.098, 0.02), (0.062, 0.03), (0.03, 0.038), (0.016, 0.046)], chrome, segs=28, k=4)
    lathe([(0.108, -0.001), (0.108, 0.0), (0.0, 0.0)], mat('rubber', 0.9), segs=28, k=8, cap_top=False)
    tube([(0, 0, 0.04), (0, 0, 0.205)], 0.011, cv, segs=12, k=4)
    lathe([(0.011, 0.098), (0.018, 0.104), (0.019, 0.112), (0.018, 0.12), (0.011, 0.126)], chrome, segs=16, k=4, cap_top=False, cap_bot=False)
    lathe([(0.011, 0.19), (0.026, 0.198), (0.046, 0.206), (0.05, 0.212), (0.05, 0.218)], steel, segs=20, k=4, cap_bot=False)
    for i in range(6):  # the hub's screw heads
        a = 2 * math.pi * (i + 0.5) / 6
        lathe([(0.0, 0.0), (0.004, 0.0), (0.004, 0.002), (0.0, 0.003)], chrome, segs=6, rot=RX(180), at=(0.038 * math.cos(a), 0.038 * math.sin(a), 0.2175), k=8)
    # the walnut top: its underside, the rounded edge (the chrome band round it), the flat top, the beech inlay
    lathe([(0.05, 0.218), (0.27, 0.218), (0.29, 0.221), (0.298, 0.228), (0.298, 0.246), (0.293, 0.252), (0.286, TT_TOP)], wal, segs=40, k=3, cap_bot=False, cap_top=False)
    lathe([(0.2985, 0.228), (0.3015, 0.23), (0.3015, 0.244), (0.2985, 0.246)], chrome, segs=40, k=4, cap_top=False, cap_bot=False)
    lathe([(0.286, TT_TOP), (0.0, TT_TOP)], wal, segs=40, uv='box', k=2.2, cap_top=False, cap_bot=False)
    lathe([(0.262, TT_TOP + 0.0012), (0.252, TT_TOP + 0.0012)], beech, segs=40, uv='box', k=3, cap_top=False, cap_bot=False)
    lathe([(0.17, TT_TOP + 0.0012), (0.164, TT_TOP + 0.0012)], beech, segs=40, uv='box', k=3, cap_top=False, cap_bot=False)
    lathe([(0.03, TT_TOP + 0.0004), (0.042, TT_TOP + 0.003), (0.034, TT_TOP + 0.008), (0.0, TT_TOP + 0.01)], chrome, segs=16, k=4, cap_bot=False)
    for i in range(TT_PEGS):  # (peg 0 at the front, -y: the game's +z)
        a = -math.pi / 2 + 2 * math.pi * i / TT_PEGS
        x, y = TT_R * math.cos(a), TT_R * math.sin(a)
        lathe([(0.0, TT_TOP), (0.036, TT_TOP), (0.038, TT_TOP + 0.004), (0.035, TT_TOP + 0.01), (0.028, TT_TOP + 0.015), (0.012, TT_TOP + 0.017), (0.006, TT_TOP + 0.017)], beech, segs=14, at=(x, y, 0), k=4, cap_bot=False, cap_top=False)
        lathe([(0.006, TT_TOP + 0.016), (0.005, TT_TOP + 0.044), (0.0, TT_TOP + 0.047)], cv, segs=8, at=(x, y, 0), k=8, cap_bot=False)
    finish()

{'ext': ext, 'int': interior, 'trolley': trolley, 'tonic': tonic, 'oil': oil, 'talc': talc, 'jar': jar, 'towel': towel, 'mag0': lambda: mag(0), 'mag1': lambda: mag(1), 'mag2': lambda: mag(2), 'mag3': lambda: mag(3), 'dye': dye, 'handmirror': handmirror, 'scale': scale, 'hatstand': hatstand, 'nosestand': nosestand, 'trousers': trousers, 'bag': bag, 'tag': tag, 'steamer': steamer, 'sign': sign, 'tape': tape, 'turntable': turntable, 'easel': easel}[name]()
