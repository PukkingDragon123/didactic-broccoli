"""The komainu for the riverside shrine: jishtk's hand-sculpted "Komainu (Shishi)" (Sketchfab, CC BY 4.0, a ZBrush
sculpt, gold in the original; sketchfab:e880ae69948443dea864c32b482c5236) prepared for lowpix: joined, decimated from 1.36 M to ~40 k triangles (lowpix takes it
down to the game budget), stood on the origin facing +z (game front), and re-dressed in weathered granite
(river_tex/granite.png, box-projected in metres so the stone grain keeps one density).
    tools/blender.sh art/lowpix/world/made/komainu_prep.py -- <source scene.gltf> <out.glb>"""
import bpy, bmesh, sys, os, math
from mathutils import Vector, Matrix
H = os.path.dirname(os.path.abspath(__file__))
src, out = sys.argv[-2], sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
for o in bpy.context.selected_objects: o.select_set(False)
for o in objs: o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
if len(objs) > 1: bpy.ops.object.join()
o = bpy.context.active_object
o.parent = None
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
md = o.modifiers.new('dec', 'DECIMATE'); md.ratio = 40000 / max(1, len(o.data.polygons))
bpy.ops.object.modifier_apply(modifier='dec')
# stand it on the origin, 0.62 m tall
mn = Vector((1e9,) * 3); mx = Vector((-1e9,) * 3)
for v in o.data.vertices: mn = Vector(map(min, mn, v.co)); mx = Vector(map(max, mx, v.co))
s = 0.62 / (mx.z - mn.z)
c = (mn + mx) / 2
for v in o.data.vertices: v.co = Vector(((v.co.x - c.x) * s, (v.co.y - c.y) * s, (v.co.z - mn.z) * s))
# granite, box-projected in metres (one repeat per 0.5 m)
o.data.materials.clear()
m = bpy.data.materials.new('granite'); m.use_nodes = True
b = m.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = 0.9
i = m.node_tree.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(os.path.join(H, 'river_tex', 'granite.png'))
m.node_tree.links.new(i.outputs['Color'], b.inputs['Base Color'])
o.data.materials.append(m)
bm = bmesh.new(); bm.from_mesh(o.data)
uv = bm.loops.layers.uv.verify()
for f in bm.faces:
    n = f.normal; ax = (0, 2) if abs(n.y) >= max(abs(n.x), abs(n.z)) else (1, 2) if abs(n.x) >= abs(n.z) else (0, 1)
    for l in f.loops: l[uv].uv = (l.vert.co[ax[0]] * 2.0, l.vert.co[ax[1]] * 2.0)
bm.to_mesh(o.data); bm.free()
bpy.ops.object.shade_smooth()
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_apply=True)
print('ok', out, len(o.data.polygons), 'dims', [round((mx[k] - mn[k]) * s, 3) for k in range(3)])
