"""Our own okamochi (岡持ち, Ramen Yamada's delivery box): a folded aluminium box, 34 x 25 x 36 cm, open at the front,
with a fold-down shelf inside, a front flange either side and a sill the sliding front runs in, a rolled lip round the
top, riveted seam strips up the back corners, and the carrying handle: a grip bar with a worn sleeve, held in two
stamped brackets (an eye round the bar, a tapered upright, a foot plate riveted to the top). The sliding front is its
own model (okamochi_lid) so it can slide up in the game. Front = -y (glTF +z).
One pixel-art atlas per model, painted by okamochi_paint.py (okamochi_tex/okamochi.png, okamochi_lid.png); every part's
UVs are projected in metres into its region of the atlas, so the texel density is the same everywhere (1280 px/m
outside). The textures are final pixel art: world.json `direct` (no lowpix conversion), with metal set on the material.
Rebuild: python3 art/lowpix/world/made/okamochi_paint.py &&
         tools/blender.sh art/lowpix/world/made/okamochi.py -- <out.glb> <tex dir> [lid]"""
import bpy, bmesh, sys, os, math
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import setup, finish
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[-2:]
out, td = args[0], args[1]
LID = len(args) > 2 and args[2] == 'lid'
setup()
W, D, HT, T = 0.34, 0.25, 0.36, 0.005  # outer width, depth, body height, sheet thickness
A = 512 if LID else 1024  # atlas size (the sliding front has its own 512 px texture)
# atlas regions in pixels (x, y, w, h; y down) and the metres each spans: (region, metres across its width)
R = {'out': ((0, 0, 640, 640), 0.5), 'in': ((640, 0, 384, 384), 0.5), 'grip': ((640, 384, 384, 128), 0.16),
     'bracket': ((640, 512, 384, 128), 0.12), 'dark': ((640, 640, 384, 128), 0.25), 'rivet': ((0, 640, 256, 128), 0.04),
     'lid': ((0, 0, 512, 512), 0.34)}


def material(name, tex):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = 0.42; b.inputs['Metallic'].default_value = 0.65
    i = m.node_tree.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(os.path.join(td, tex)); i.interpolation = 'Closest'
    m.node_tree.links.new(i.outputs['Color'], b.inputs['Base Color']); return m


MAT = material('okamochi_lid' if LID else 'okamochi', 'okamochi_lid.png' if LID else 'okamochi.png')
parts = []


def project(o, region, axis=None, origin=(0.0, 0.0, 0.0)):
    """Planar UVs per face (by its main axis), in metres, into the atlas region: u along the face, v up it."""
    (rx, ry, rw, rh), span = R[region]
    bm = bmesh.new(); bm.from_mesh(o.data)
    uvl = bm.loops.layers.uv.verify()
    mw = o.matrix_world
    for f in bm.faces:
        n = (mw.to_3x3() @ f.normal).normalized()
        ax = axis or max(range(3), key=lambda k: abs(n[k]))
        for lp in f.loops:
            p = mw @ lp.vert.co - Vector(origin)
            if ax == 0: u, v = p.y * (1 if n.x > 0 else -1), p.z
            elif ax == 1: u, v = p.x * (-1 if n.y > 0 else 1), p.z
            else: u, v = p.x, p.y
            px = rx + ((u / span) % 1.0 if region not in ('out', 'lid') else (u / span + 0.5)) * rw
            py = ry + rh - (v / (span * rh / rw)) * rh if region in ('out', 'lid') else ry + rh - ((v / (span * rh / rw)) % 1.0) * rh
            lp[uvl].uv = (min(max(px, rx + 0.5), rx + rw - 0.5) / A, 1 - min(max(py, ry + 0.5), ry + rh - 0.5) / A)
    bm.to_mesh(o.data); bm.free()


def add(o, region, **kw):
    o.data.materials.clear(); o.data.materials.append(MAT)
    bpy.context.view_layer.update()
    project(o, region, **kw); parts.append(o); return o


def box(name, region, sx, sy, sz, at, bevel=0.0015, seg=1, **kw):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    o = bpy.context.active_object; o.name = name; o.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        b = o.modifiers.new('bv', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'
        bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='bv')
    return add(o, region, **kw)


def rivet(at, normal, r=0.0032):
    """A domed rivet head sitting on the sheet, facing `normal`."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=4, radius=r, location=at)
    o = bpy.context.active_object; o.scale = (1, 1, 0.45)
    o.rotation_euler = Vector((0, 0, 1)).rotation_difference(Vector(normal)).to_euler()
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return add(o, 'rivet', axis=2)


def tube(name, pts, r, region, closed=False, res=6):
    """A round tube along a polyline (a curve with a round bevel, made a mesh)."""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 1; cu.use_fill_caps = True
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts): sp.points[i].co = (p[0], p[1], p[2], 1)
    sp.use_cyclic_u = closed
    o = bpy.data.objects.new(name, cu); bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    for x in bpy.context.selected_objects: x.select_set(False)
    o.select_set(True); bpy.ops.object.convert(target='MESH'); o.select_set(False)
    return add(o, region)


if LID:
    # the sliding front: a stiff sheet with turned edges, a pressed pull at the top, a rib low down; the name painted on
    y0 = -(D / 2) + 0.012
    box('front', 'lid', 0.316, 0.006, 0.322, (0, y0, 0.02 + 0.161), bevel=0.0025, origin=(0, 0, 0.02))
    box('pull', 'lid', 0.08, 0.006, 0.014, (0, y0 - 0.0035, 0.318), bevel=0.002, origin=(0, 0, 0.02))
    box('rib', 'lid', 0.29, 0.004, 0.008, (0, y0 - 0.004, 0.06), bevel=0.0015, origin=(0, 0, 0.02))
    for o2 in parts: o2.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    finish(parts, out, smooth=False)
    ob = bpy.context.active_object
    print('lid bbox', [round(min(v.co[i] for v in ob.data.vertices), 4) for i in range(3)], [round(max(v.co[i] for v in ob.data.vertices), 4) for i in range(3)])
    sys.exit(0)

# --- the shell: a box with its front open, folded sheet (solidified inwards), rounded folds; inside faces on 'in'
bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1)
bmesh.ops.scale(bm, vec=(W, D, HT), verts=bm.verts)
bmesh.ops.translate(bm, vec=(0, 0, HT / 2), verts=bm.verts)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.y < -0.9], context='FACES')
me = bpy.data.meshes.new('shell'); bm.to_mesh(me); bm.free()
o = bpy.data.objects.new('shell', me); bpy.context.collection.objects.link(o)
bpy.context.view_layer.objects.active = o; o.select_set(True)
bv = o.modifiers.new('bv', 'BEVEL'); bv.width = 0.012; bv.segments = 3; bv.limit_method = 'ANGLE'
so = o.modifiers.new('so', 'SOLIDIFY'); so.thickness = T; so.offset = -1
for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
o.select_set(False)
# split the inner skin off (its normals point inwards: faces whose centre is inside the outer box by more than T/2)
bm = bmesh.new(); bm.from_mesh(o.data)
inner = [f for f in bm.faces if abs(f.calc_center_median().x) < W / 2 - T * 0.6 and abs(f.calc_center_median().y) < D / 2 - T * 0.6 + (1 if f.calc_center_median().y < 0 else 0) and T * 0.6 < f.calc_center_median().z < HT - T * 0.6]
ret = bmesh.ops.split(bm, geom=inner)
me2 = bpy.data.meshes.new('shell_in'); bm2 = bmesh.new()
geo = [g for g in ret['geom'] if isinstance(g, bmesh.types.BMFace)]
for f in geo: f.select = True
bm.to_mesh(o.data); bm.free()
bpy.context.view_layer.objects.active = o; o.select_set(True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.separate(type='SELECTED'); bpy.ops.object.mode_set(mode='OBJECT')
sh_in = [x for x in bpy.context.selected_objects if x is not o][0]
o.select_set(False); sh_in.select_set(False)
add(o, 'out'); add(sh_in, 'in')

# --- the rolled lip: the top edge of the sheet rolled into a bead all round (round the folds' radius)
rr, lip = 0.012, []
for cx, cy, a0 in ((W / 2 - rr, D / 2 - rr, 0), (-W / 2 + rr, D / 2 - rr, 90), (-W / 2 + rr, -D / 2 + rr, 180), (W / 2 - rr, -D / 2 + rr, 270)):
    for k in range(4):
        a = math.radians(a0 + k * 30)
        lip.append((cx + math.cos(a) * (rr + 0.001), cy + math.sin(a) * (rr + 0.001), HT - 0.001))
tube('lip', lip, 0.0042, 'out', closed=True)
# --- the front: flanges either side (the front slides behind them), the sill along the bottom, a lip along the top
for sx in (-1, 1):
    box('flange', 'out', 0.016, 0.004, HT - 0.012, (sx * (W / 2 - 0.008), -D / 2 - 0.002, HT / 2), bevel=0.0015)
    box('groove', 'dark', 0.004, 0.006, HT - 0.03, (sx * (W / 2 - 0.0135), -D / 2 + 0.0215, HT / 2 + 0.004), bevel=0.001)
    for k in range(6): rivet((sx * (W / 2 - 0.008), -D / 2 - 0.0042, 0.03 + k * 0.06), (0, -1, 0))
box('sill', 'out', W - 0.01, 0.02, 0.014, (0, -D / 2 + 0.006, 0.009), bevel=0.003, seg=2)
box('header', 'out', W - 0.01, 0.016, 0.012, (0, -D / 2 + 0.004, HT - 0.008), bevel=0.003, seg=2)
# --- riveted seam strips up the back corners (the sheet's folded joint, lapped and riveted)
for sx in (-1, 1):
    box('seam', 'out', 0.0025, 0.022, HT - 0.02, (sx * (W / 2 + 0.0012), D / 2 - 0.024, HT / 2), bevel=0.0008)
    for k in range(7): rivet((sx * (W / 2 + 0.0026), D / 2 - 0.024, 0.03 + k * 0.05), (sx, 0, 0), r=0.0028)
    box('seam_b', 'out', 0.022, 0.0025, HT - 0.02, (sx * (W / 2 - 0.024), D / 2 + 0.0012, HT / 2), bevel=0.0008)
    for k in range(7): rivet((sx * (W / 2 - 0.024), D / 2 + 0.0026, 0.03 + k * 0.05), (0, 1, 0), r=0.0028)
# --- the shelf inside: a plate with its front edge folded down, on two angle rails riveted to the sides
box('shelf', 'in', W - 2 * T - 0.004, D - 0.03, 0.004, (0, 0.006, 0.188), bevel=0.001)
box('shelf_lip', 'in', W - 2 * T - 0.004, 0.004, 0.016, (0, -D / 2 + 0.024, 0.181), bevel=0.001)
for sx in (-1, 1):
    box('rail', 'in', 0.012, D - 0.04, 0.012, (sx * (W / 2 - T - 0.006), 0.01, 0.18), bevel=0.001)
    for k in range(3): rivet((sx * (W / 2 + 0.0004), -0.07 + k * 0.08, 0.18), (sx, 0, 0), r=0.0026)
# --- feet: a low skirt under the base (it never sits on its folds)
for sx in (-1, 1):
    for sy in (-1, 1): box('foot', 'dark', 0.03, 0.03, 0.008, (sx * (W / 2 - 0.03), sy * (D / 2 - 0.03), -0.004), bevel=0.002)
# --- the handle: a bar with a worn grip sleeve in two stamped brackets riveted to the top
BZ = HT + 0.108
for sx in (-1, 1):
    x = sx * 0.062
    box('foot_plate', 'bracket', 0.034, 0.05, 0.003, (x, 0, HT + 0.0015), bevel=0.001)
    for ry in (-0.016, 0.016): rivet((x, ry, HT + 0.003), (0, 0, 1))
    # the upright: a tapered strap with its edges turned (stiff), wider at the foot
    bm = bmesh.new()
    prof = [(-0.019, 0.0), (0.019, 0.0), (0.009, BZ - HT - 0.012), (-0.009, BZ - HT - 0.012)]
    vs = [bm.verts.new((x - 0.0022, p[0], HT + 0.003 + p[1])) for p in prof] + [bm.verts.new((x + 0.0022, p[0], HT + 0.003 + p[1])) for p in prof]
    for f in ((0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)): bm.faces.new([vs[i] for i in f])
    me = bpy.data.meshes.new('upright'); bm.to_mesh(me); bm.free()
    ou = bpy.data.objects.new('upright', me); bpy.context.collection.objects.link(ou); add(ou, 'bracket')
    # the eye: the strap wrapped round the bar
    bpy.ops.mesh.primitive_torus_add(major_radius=0.0148, minor_radius=0.0028, major_segments=14, minor_segments=5, location=(x, 0, BZ), rotation=(0, math.pi / 2, 0))
    o = bpy.context.active_object; o.scale = (1, 1, 2.2); bpy.ops.object.transform_apply(location=False, rotation=True, scale=True); add(o, 'bracket')
bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.0075, depth=0.15, location=(0, 0, BZ), rotation=(0, math.pi / 2, 0))
add(bpy.context.active_object, 'bracket', axis=0)
bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=0.0115, depth=0.098, location=(0, 0, BZ), rotation=(0, math.pi / 2, 0))
o = bpy.context.active_object
b = o.modifiers.new('bv', 'BEVEL'); b.width = 0.002; b.segments = 2; b.limit_method = 'ANGLE'
bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='bv'); add(o, 'grip', axis=0)
# --- steam vents: three pressed louvres high on each side
for sx in (-1, 1):
    for k in range(3):
        box('louvre', 'dark', 0.003, 0.05, 0.006, (sx * (W / 2 + 0.001), 0.03, HT - 0.05 - k * 0.016), bevel=0.001)
finish(parts, out, smooth=False)
ob = bpy.context.active_object
print('body bbox', [round(min(v.co[i] for v in ob.data.vertices), 4) for i in range(3)], [round(max(v.co[i] for v in ob.data.vertices), 4) for i in range(3)], 'tris', sum(len(p.vertices) - 2 for p in ob.data.polygons))
