"""Our own okamochi (岡持ち, Ramen Yamada's delivery box): a folded aluminium box, 34 x 25 x 36 cm, open at the front,
with a fold-down shelf inside, a front flange either side and a sill the sliding front runs in, a top lip, and the
carrying handle on two riveted straps (a round grip bar). The sliding front is its own model (okamochi_lid) so it can
slide up in the game. Front = -y (glTF +z). Hand-painted textures in okamochi_tex/ (okamochi_paint.py).
Rebuild: tools/blender.sh art/lowpix/world/made/okamochi.py -- <out.glb> <tex dir> [lid]"""
import bpy, bmesh, sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import setup, mat, finish
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[-2:]
out, td = args[0], args[1]
LID = len(args) > 2 and args[2] == 'lid'
setup()
M = {'alu': mat(td, 'alu', 0.45, 0.6), 'alu_in': mat(td, 'alu_in', 0.55, 0.5), 'lid': mat(td, 'lid', 0.45, 0.6), 'grip': mat(td, 'grip', 0.4, 0.6)}
W, D, HT, T = 0.34, 0.25, 0.36, 0.005  # outer width, depth, body height, sheet thickness
parts = []


def uv(o, size=0.5):
    bpy.context.view_layer.objects.active = o
    for x in bpy.context.selected_objects: x.select_set(False)
    o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.cube_project(cube_size=size); bpy.ops.object.mode_set(mode='OBJECT')
    o.select_set(False)


def box(name, m, sx, sy, sz, at, bevel=0.0015, seg=1, size=0.5):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    o = bpy.context.active_object; o.name = name; o.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        b = o.modifiers.new('bv', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'
        bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='bv')
    o.data.materials.append(M[m]); uv(o, size); parts.append(o); return o


if LID:
    # the sliding front: a stiff sheet with turned edges, a pressed pull at the top, a rib low down
    box('front', 'lid', 0.316, 0.006, 0.322, (0, 0, 0.02 + 0.161), bevel=0.0025, size=0.4)
    box('pull', 'lid', 0.08, 0.006, 0.014, (0, -0.0035, 0.318), bevel=0.002)
    box('rib', 'lid', 0.29, 0.004, 0.008, (0, -0.004, 0.06), bevel=0.0015)
    for o2 in parts: o2.location.y += -(D / 2) + 0.012  # in its grooves, just behind the front flanges
    for o2 in parts: o2.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    finish(parts, out, smooth=False)
    ob = bpy.context.active_object
    print('lid bbox', [round(min(v.co[i] for v in ob.data.vertices), 4) for i in range(3)], [round(max(v.co[i] for v in ob.data.vertices), 4) for i in range(3)])
    sys.exit(0)

# --- the shell: a box with its front open, folded sheet (solidified inwards), rounded folds
bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1)
bmesh.ops.scale(bm, vec=(W, D, HT), verts=bm.verts)
bmesh.ops.translate(bm, vec=(0, 0, HT / 2), verts=bm.verts)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.y < -0.9], context='FACES')
me = bpy.data.meshes.new('shell'); bm.to_mesh(me); bm.free()
o = bpy.data.objects.new('shell', me); bpy.context.collection.objects.link(o)
o.data.materials.append(M['alu']); o.data.materials.append(M['alu_in'])
bpy.context.view_layer.objects.active = o; o.select_set(True)
bv = o.modifiers.new('bv', 'BEVEL'); bv.width = 0.012; bv.segments = 3; bv.limit_method = 'ANGLE'
so = o.modifiers.new('so', 'SOLIDIFY'); so.thickness = T; so.offset = -1; so.material_offset = 1; so.material_offset_rim = 0
for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
o.select_set(False)
uv(o, 0.45); parts.append(o)

# --- the front: flanges either side (the front slides behind them), the sill along the bottom, a lip along the top
for sx in (-1, 1):
    box('flange', 'alu', 0.016, 0.004, HT - 0.012, (sx * (W / 2 - 0.008), -D / 2 - 0.002, HT / 2), bevel=0.0015)
    box('groove', 'alu_in', 0.004, 0.006, HT - 0.03, (sx * (W / 2 - 0.0135), -D / 2 + 0.0215, HT / 2 + 0.004), bevel=0.001)
box('sill', 'alu', W - 0.01, 0.02, 0.014, (0, -D / 2 + 0.006, 0.009), bevel=0.003, seg=2)
box('lip', 'alu', W - 0.01, 0.016, 0.012, (0, -D / 2 + 0.004, HT - 0.008), bevel=0.003, seg=2)
# --- the shelf inside: a plate with its front edge folded down, on two angle rails riveted to the sides
box('shelf', 'alu_in', W - 2 * T - 0.004, D - 0.03, 0.004, (0, 0.006, 0.188), bevel=0.001)
box('shelf_lip', 'alu_in', W - 2 * T - 0.004, 0.004, 0.016, (0, -D / 2 + 0.024, 0.181), bevel=0.001)
for sx in (-1, 1): box('rail', 'alu_in', 0.012, D - 0.04, 0.012, (sx * (W / 2 - T - 0.006), 0.01, 0.18), bevel=0.001)
# --- feet: a low skirt under the base (it never sits on its folds)
for sx in (-1, 1):
    for sy in (-1, 1): box('foot', 'alu_in', 0.03, 0.03, 0.008, (sx * (W / 2 - 0.03), sy * (D / 2 - 0.03), -0.004), bevel=0.002)
# --- the handle: two straps riveted to the top, bent up, and a round grip bar between them
for sx in (-1, 1):
    box('plate', 'alu', 0.04, 0.034, 0.003, (sx * 0.062, 0, HT + 0.0015), bevel=0.001)
    box('strap', 'alu', 0.024, 0.004, 0.105, (sx * 0.062, 0, HT + 0.055), bevel=0.0012)
    for ry in (-0.009, 0.009):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=4, radius=0.0035, location=(sx * 0.062, ry, HT + 0.003))
        o = bpy.context.active_object; o.scale = (1, 1, 0.5); o.data.materials.append(M['alu']); uv(o, 0.1); parts.append(o)
bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.011, depth=0.156, location=(0, 0, HT + 0.108), rotation=(0, math.pi / 2, 0))
o = bpy.context.active_object; o.data.materials.append(M['grip']); uv(o, 0.2); parts.append(o)
for sx in (-1, 1):  # the bar's end caps where the straps wrap round it
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.0135, depth=0.028, location=(sx * 0.062, 0, HT + 0.108), rotation=(0, math.pi / 2, 0))
    o = bpy.context.active_object; o.data.materials.append(M['alu']); uv(o, 0.2); parts.append(o)
# --- steam vents: three pressed louvres high on each side
for sx in (-1, 1):
    for k in range(3):
        box('louvre', 'alu_in', 0.003, 0.05, 0.006, (sx * (W / 2 + 0.001), 0.03, HT - 0.05 - k * 0.016), bevel=0.001)
finish(parts, out, smooth=False)
ob = bpy.context.active_object
print('body bbox', [round(min(v.co[i] for v in ob.data.vertices), 4) for i in range(3)], [round(max(v.co[i] for v in ob.data.vertices), 4) for i in range(3)], 'tris', sum(len(p.vertices) - 2 for p in ob.data.polygons))
