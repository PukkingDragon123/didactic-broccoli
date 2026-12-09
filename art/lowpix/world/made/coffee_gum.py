"""Our own pack of coffee chewing gum (Mikawa-ya's till, Iggy's favourite): a paper-wrapped stick-gum pack, 74 x 21 x 10
mm, lying flat, its printed wrapper on every face (label: coffee_gum_label.py, a real CC BY photo of coffee beans and
pixel type), the red tear strip round one end; tucked wrapper ends and paper-rolled (bevelled) edges. The label is final pixel art (2400 px/m), so the pack goes to the game
step directly (world.json `direct`).
Rebuild: python3 art/lowpix/world/made/coffee_gum_label.py && tools/blender.sh art/lowpix/world/made/coffee_gum.py -- <out.glb> <tex dir>"""
import bpy, bmesh, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import setup, finish
args = sys.argv[sys.argv.index('--') + 1:]
out, td = args[0], args[1]
setup()
m = bpy.data.materials.new('gum_label'); m.use_nodes = True
b = m.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = 0.55
i = m.node_tree.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(os.path.join(td, 'gum_label.png')); i.interpolation = 'Closest'
m.node_tree.links.new(i.outputs['Color'], b.inputs['Base Color'])
L, Wd, T = 0.074, 0.021, 0.010
AW, AH = 256, 128
# atlas regions in pixels (x, y, w, h), y down: the front (top face), the back, the long sides, the ends
R = {'top': (0, 0, 178, 50), 'bottom': (0, 52, 178, 50), 'side': (0, 104, 178, 24), 'end': (180, 0, 50, 24)}
bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1)
bmesh.ops.scale(bm, vec=(L, Wd, T), verts=bm.verts)
bmesh.ops.translate(bm, vec=(0, 0, T / 2), verts=bm.verts)
uvl = bm.loops.layers.uv.new()
for f in bm.faces:
    n = f.normal
    if n.z > 0.9: key, ax = 'top', ('x', 'y', 1, 1)
    elif n.z < -0.9: key, ax = 'bottom', ('x', 'y', 1, -1)
    elif abs(n.y) > 0.9: key, ax = 'side', ('x', 'z', 1 if n.y < 0 else -1, 1)
    else: key, ax = 'end', ('y', 'z', 1 if n.x > 0 else -1, 1)
    rx, ry, rw, rh = R[key]
    for lp in f.loops:
        co = lp.vert.co
        u = getattr(co, ax[0]); v = getattr(co, ax[1])
        ext = {'x': L, 'y': Wd, 'z': T}
        su = (u / ext[ax[0]] * ax[2]) + 0.5
        sv = (v - (T / 2 if ax[1] == 'z' else 0)) / ext[ax[1]] * ax[3] + 0.5
        lp[uvl].uv = ((rx + su * rw) / AW, 1 - (ry + (1 - sv) * rh) / AH)
# the paper wrapper: the ends folded in (a shallow tuck inset on each end) and every edge softened by the paper's
# roll (a one-segment bevel; the UVs are carried across, so the print wraps round the edges)
ends = [f for f in bm.faces if abs(f.normal.x) > 0.9]
bmesh.ops.inset_individual(bm, faces=ends, thickness=0.0016, depth=-0.0005)
bmesh.ops.bevel(bm, geom=[e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 1.2], offset=0.0007, segments=1,
                affect='EDGES', profile=0.5)
for f in bm.faces:  # (the bevel carries UVs a hair past the atlas edge at the top-left region)
    for lp in f.loops: lp[uvl].uv = (min(1, max(0, lp[uvl].uv.x)), min(1, max(0, lp[uvl].uv.y)))
me = bpy.data.meshes.new('gum'); bm.to_mesh(me); bm.free()
o = bpy.data.objects.new('coffee_gum_pack', me); bpy.context.collection.objects.link(o); o.data.materials.append(m)
o.select_set(True); bpy.context.view_layer.objects.active = o
finish([o], out, smooth=False)
