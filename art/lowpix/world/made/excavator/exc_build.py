"""Mini excavator for the roadworks: 'Mini Excavator' by doty_aecom (CC BY 4.0, Sketchfab ff658f6d9c05...), restyled:
brand decals painted over, decimated to the prop budget, our own painted texture baked from the model's own parts
(chipped orange paint, mud on the tracks and blade, oil streaks, dust on top faces, rust on bare steel, AO), split into
three nodes (exc_body, exc_boom, exc_stick) so the game can move the arm.
    tools/blender.sh exc_build.py -- <src.glb> <out.glb> <out_tex.png> [res]"""
import bpy, bmesh, sys, math
from mathutils import Vector
SRC, OUT, TEX = sys.argv[-4], sys.argv[-3], sys.argv[-2]
RES = int(sys.argv[-1])
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
bpy.ops.import_scene.gltf(filepath=SRC)
S = bpy.context.scene

def part(o):
    p = o
    while p:
        if p.name.startswith('Front'): return 'stick'
        if p.name.startswith('Middle'): return 'boom'
        p = p.parent
    return 'body'

CLS = {'0038_Orange': 'paint', 'Color_D01': 'paint', 'Color_D06': 'paint', 'material': 'paint', 'Color_A06': 'paint', 'Color_G11': 'paint',
       'Color_M09': 'paint', 'bobcat_orange': 'stripe', '0020_Red': 'beacon', 'material_24': 'red',
       'Charcoal': 'iron', '0136_Charcoal': 'iron', '0135_DarkGray4': 'iron', 'Color_0074': 'iron', '0135_DarkGray': 'track',
       '969696': 'steel', 'material_0': 'steel', 'Metal_Corrogated_Shiny4': 'steel', 'Metal_Aluminum_Anodized1': 'steel', 'Dots Stroke': 'steel', 'Material': 'steel',
       'Color_007': 'rubber', 'Color_008': 'rubber', 'black': 'rubber',
       'Color_000': 'chrome', 'Metal_Corrogated_Shiny': 'chrome', 'Color_E02': 'chrome',
       'Translucent_Glass_Gray': 'glass', 'Translucent_Glass_Gold': 'glass'}
DECAL = {'Object_55', 'Object_65', 'Object_69', 'Object_75', 'Object_81'}  # the maker's logo plates: painted over
def lin(c): return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)
COL = {'paint': (0.86, 0.36, 0.08), 'stripe': (0.16, 0.15, 0.14), 'beacon': (0.95, 0.30, 0.08), 'red': (0.62, 0.14, 0.10),
       'iron': (0.20, 0.19, 0.18), 'track': (0.15, 0.145, 0.14), 'steel': (0.42, 0.42, 0.41), 'rubber': (0.11, 0.105, 0.10),
       'chrome': (0.72, 0.73, 0.73), 'glass': (0.30, 0.36, 0.38)}
COL = {'paint': (0.89, 0.42, 0.10), 'stripe': (0.20, 0.19, 0.18), 'beacon': (0.96, 0.42, 0.10), 'red': (0.70, 0.18, 0.12),
       'iron': (0.25, 0.24, 0.23), 'track': (0.21, 0.20, 0.19), 'steel': (0.34, 0.345, 0.335), 'rubber': (0.13, 0.125, 0.12),
       'chrome': (0.80, 0.81, 0.81), 'glass': (0.36, 0.43, 0.46)}
L_ = lin

meshes = [o for o in S.objects if o.type == 'MESH']
for o in meshes:
    o['part'] = part(o)
    o.parent and None
# bake the hierarchy away (world transforms on the meshes)
for o in meshes:
    mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
bpy.ops.object.select_all(action='DESELECT')
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in list(S.objects):
    if o.type != 'MESH': bpy.data.objects.remove(o)

# class per face (from the source material), decimate, then one material per class
cmats = {}
def cmat(c):
    if c not in cmats:
        m = bpy.data.materials.new('exc_' + c); m['cls'] = c; cmats[c] = m
    return cmats[c]
tot = 0
for o in meshes:
    me = o.data
    cl = []
    for sl in me.materials:
        n = sl.name.split('.')[0] if sl else 'Material'
        cl.append('paint' if o.name.split('.')[0] in DECAL else CLS.get(n, 'steel'))
    me.materials.clear()
    uniq = sorted(set(cl))
    for c in uniq: me.materials.append(cmat(c))
    # faces keep their class
    bm = bmesh.new(); bm.from_mesh(me)
    for f in bm.faces:
        f.material_index = uniq.index(cl[f.material_index]) if f.material_index < len(cl) else 0
    bm.to_mesh(me); bm.free()
    me.calc_loop_triangles(); n = len(me.loop_triangles)
    r = 0.28 if n > 3000 else 0.42 if n > 1000 else 0.6 if n > 300 else 1.0
    if r < 1:
        bpy.context.view_layer.objects.active = o
        md = o.modifiers.new('dec', 'DECIMATE'); md.ratio = r; md.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier='dec')
    me.calc_loop_triangles(); tot += len(me.loop_triangles)
print('TRIS after decimate', tot)

# hydraulic hoses along the top of the boom (two rubber lines in clips), part of the boom
bvs = [o.matrix_world @ v.co for o in meshes if o['part'] == 'boom' for v in o.data.vertices]
def hose(dx):
    pts = []
    for i in range(19):
        y = 5.42 - i * (5.42 - 3.32) / 18
        sl = [v.z for v in bvs if abs(v.y - y) < 0.05 and abs(v.x - 5.65) < 0.1]
        if sl: pts.append(Vector((5.65 + dx, y, max(sl) + 0.016)))
    # ends tucked down onto the boom
    pts.insert(0, pts[0] + Vector((0, 0.06, -0.05))); pts.append(pts[-1] + Vector((0, -0.05, -0.05)))
    cu = bpy.data.curves.new('hose', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.014; cu.bevel_resolution = 1; cu.resolution_u = 2
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for k, p in enumerate(pts): sp.points[k].co = (*p, 1)
    co = bpy.data.objects.new('hose', cu); S.collection.objects.link(co)
    bpy.ops.object.select_all(action='DESELECT'); co.select_set(True); bpy.context.view_layer.objects.active = co
    bpy.ops.object.convert(target='MESH')
    co = bpy.context.view_layer.objects.active
    co.data.materials.clear(); co.data.materials.append(cmat('rubber')); co['part'] = 'boom'
    meshes.append(co)
hose(-0.045); hose(0.045)
# the maker's logo plates: where they sit (for the game's own decal on top)
for o in meshes:
    if o.name.split('.')[0] not in DECAL: continue
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
    seen = set()
    for v in bm.verts:
        if v.index in seen: continue
        stack = [v]; isl = []
        while stack:
            a = stack.pop()
            if a.index in seen: continue
            seen.add(a.index); isl.append(a)
            for e in a.link_edges: stack.append(e.other_vert(a))
        mn = Vector(map(min, *[a.co for a in isl])) if len(isl) > 1 else isl[0].co; mx = Vector(map(max, *[a.co for a in isl])) if len(isl) > 1 else isl[0].co
        if len(isl) > 8: print('DECAL', o.name, len(isl), tuple(round(c, 3) for c in mn), tuple(round(c, 3) for c in mx))
    bm.free()
# join per part, keep a face attribute for the split later
parts = {}
for o in meshes: parts.setdefault(o['part'], []).append(o)
joined = []
for k, objs in parts.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    J = bpy.context.view_layer.objects.active; J.name = 'exc_' + k
    joined.append(J)
pid = {'body': 0, 'boom': 1, 'stick': 2}
for J in joined:
    a = J.data.attributes.new('pid', 'INT', 'FACE')
    for i in range(len(J.data.polygons)): a.data[i].value = pid[J.name[4:]]
# pivots: the boom's foot pin and the stick's pin at the boom's tip (from the geometry)
def verts(J): return [J.matrix_world @ v.co for v in J.data.vertices]
B = [j for j in joined if j.name == 'exc_boom'][0]; T = [j for j in joined if j.name == 'exc_stick'][0]
bv = verts(B); tv = verts(T)
ymax = max(v.y for v in bv); foot = [v for v in bv if v.y > ymax - 0.18]
zmax = max(v.z for v in tv); tip = [v for v in tv if v.z > zmax - 0.16]
cen = lambda L: sum(L, Vector()) / len(L)
print('PIVOT boom', tuple(round(c, 3) for c in cen(foot)), 'stick', tuple(round(c, 3) for c in cen(tip)))
# one object: unwrap all parts into one atlas
bpy.ops.object.select_all(action='DESELECT')
for J in joined: J.select_set(True)
bpy.context.view_layer.objects.active = joined[0]
bpy.ops.object.join()
J = bpy.context.view_layer.objects.active
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=0.0005)
bpy.ops.uv.smart_project(angle_limit=math.radians(55), island_margin=0.002, area_weight=0.0, scale_to_bounds=False)
# repack tighter (concave shapes, rotated): about twice the texels per metre of the plain smart-project packing, so the
# cab and the small parts hold their painted wear up close
bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=0.0016, shape_method='CONCAVE')
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.shade_smooth_by_angle(angle=math.radians(34))
bm_all = J.data
bm_all.calc_loop_triangles(); print('TRIS total', len(bm_all.loop_triangles))
mn = Vector(map(min, *[v.co for v in J.data.vertices])); mx = Vector(map(max, *[v.co for v in J.data.vertices]))
print('BOUNDS', tuple(round(c, 3) for c in mn), tuple(round(c, 3) for c in mx))

# the bake: every class material gets the same wear tree (an emission shader) and the shared image as its target
img = bpy.data.images.new('exc_atlas', RES, RES, alpha=False)
def tree(m):
    c = m['cls']; m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links
    for n in list(N): N.remove(n)
    out = N.new('ShaderNodeOutputMaterial'); em = N.new('ShaderNodeEmission'); L.new(em.outputs[0], out.inputs['Surface'])
    tx = N.new('ShaderNodeTexImage'); tx.image = img; N.active = tx
    geo = N.new('ShaderNodeNewGeometry'); tc = N.new('ShaderNodeTexCoord')
    def mix(a, b, f, blend='MIX'):
        n = N.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = blend
        L.new(f if not isinstance(f, (int, float)) else None, n.inputs['Factor']) if not isinstance(f, (int, float)) else None
        if isinstance(f, (int, float)): n.inputs['Factor'].default_value = f
        for i, v in ((6, a), (7, b)):
            if isinstance(v, tuple): n.inputs[i].default_value = (*v, 1)
            else: L.new(v, n.inputs[i])
        return n.outputs[2]
    def noise(scale, detail=3.0, rough=0.6, vec=None, dim='3D'):
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough
        if vec is not None: L.new(vec, n.inputs['Vector'])
        else: L.new(tc.outputs['Object'], n.inputs['Vector'])
        return n.outputs['Fac']
    def ramp(f, a, b):  # smoothstep-ish threshold a..b
        n = N.new('ShaderNodeMapRange'); n.inputs['From Min'].default_value = a; n.inputs['From Max'].default_value = b
        L.new(f, n.inputs['Value']); return n.outputs['Result']
    def math_(op, a, b=None):
        n = N.new('ShaderNodeMath'); n.operation = op; n.use_clamp = True
        for i, v in enumerate((a, b)):
            if v is None: continue
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: L.new(v, n.inputs[i])
        return n.outputs[0]
    base = lin(COL[c])
    # paint lightness variation (brush mottle) and fine scratches
    col = mix(tuple(x * 0.88 for x in base), tuple(min(1, x * 1.1) for x in base), noise(7.0, 4, 0.55))
    # edges: chips on paint, bright worn edges on steel
    bev = N.new('ShaderNodeBevel'); bev.inputs['Radius'].default_value = 0.012; bev.samples = 6
    dp = N.new('ShaderNodeVectorMath'); dp.operation = 'DOT_PRODUCT'; L.new(bev.outputs[0], dp.inputs[0]); L.new(geo.outputs['Normal'], dp.inputs[1])
    edge = ramp(math_('SUBTRACT', 1.0, dp.outputs['Value']), 0.02, 0.12)
    if c in ('paint', 'stripe', 'beacon', 'red'):
        chipn = ramp(noise(38.0, 2, 0.5), 0.45, 0.62)
        chip = math_('MULTIPLY', edge, chipn)
        chip2 = math_('MULTIPLY', ramp(noise(55.0, 3, 0.7), 0.66, 0.7), ramp(noise(3.0, 1, 0.5), 0.5, 0.62))  # scattered chips on flats
        col = mix(col, L_((0.30, 0.28, 0.26)), math_('MAXIMUM', chip, chip2))
        col = mix(col, L_((0.48, 0.24, 0.12)), math_('MULTIPLY', chip, ramp(noise(90.0), 0.55, 0.7)))  # rust in some chips
        # oil streaks running down from seams (stretched noise), only in patches
        sc = N.new('ShaderNodeMapping'); sc.inputs['Scale'].default_value = (30, 30, 2.2); L.new(tc.outputs['Object'], sc.inputs['Vector'])
        streak = math_('MULTIPLY', ramp(noise(1.0, 2, 0.5, vec=sc.outputs[0]), 0.58, 0.72), ramp(noise(1.6, 1, 0.5), 0.52, 0.64))
        col = mix(col, L_((0.12, 0.09, 0.06)), math_('MULTIPLY', streak, 0.55))
    elif c == 'steel':  # the cab frame, the steps and the guards: charcoal enamel worn to bare metal on the edges, scuffed
        chip = math_('MULTIPLY', edge, ramp(noise(30.0, 2, 0.5), 0.38, 0.56))
        chip2 = math_('MULTIPLY', ramp(noise(48.0, 3, 0.7), 0.63, 0.68), ramp(noise(2.5, 1, 0.5), 0.45, 0.6))  # knocks on flats
        col = mix(col, L_((0.58, 0.57, 0.55)), math_('MAXIMUM', chip, chip2))
        col = mix(col, L_((0.42, 0.23, 0.12)), math_('MULTIPLY', chip, ramp(noise(80.0), 0.52, 0.68)))  # rust in some chips
        for sc_, k_ in (((3.0, 90.0, 90.0), 0.5), ((90.0, 90.0, 3.0), 0.35)):  # scratches across and runs down
            mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = sc_; L.new(tc.outputs['Object'], mp.inputs['Vector'])
            scr = math_('MULTIPLY', ramp(noise(1.0, 2, 0.5, vec=mp.outputs[0]), 0.66, 0.74), ramp(noise(4.0, 1, 0.5), 0.5, 0.62))
            col = mix(col, L_((0.50, 0.49, 0.47)) if k_ > 0.4 else L_((0.16, 0.14, 0.12)), math_('MULTIPLY', scr, k_))
        rust = ramp(noise(9.0, 4, 0.65), 0.6, 0.72)
        col = mix(col, L_((0.36, 0.19, 0.10)), math_('MULTIPLY', rust, 0.3))
    elif c in ('chrome', 'iron', 'track'):
        col = mix(col, tuple(min(1, x * 1.6 + 0.08) for x in base), math_('MULTIPLY', edge, 0.7))
        rust = ramp(noise(9.0, 4, 0.65), 0.56, 0.7)
        col = mix(col, L_((0.36, 0.19, 0.10)), math_('MULTIPLY', rust, 0.8 if c in ('iron', 'track') else 0.35))
    # dust on top faces
    sep = N.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Normal'], sep.inputs[0])
    top = ramp(sep.outputs['Z'], 0.55, 0.9)
    col = mix(col, L_((0.56, 0.50, 0.42)), math_('MULTIPLY', top, math_('MULTIPLY', ramp(noise(5.0), 0.35, 0.7), 0.45)))
    # mud: thick low down (tracks, blade, bucket), splashes higher up
    ps = N.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Position'], ps.inputs[0])
    low = ramp(ps.outputs['Z'], 0.62, 0.12)
    mudn = ramp(noise(6.0, 5, 0.7), 0.32, 0.6)
    mud = math_('MULTIPLY', low, mudn)
    splash = math_('MULTIPLY', ramp(ps.outputs['Z'], 1.1, 0.4), ramp(noise(28.0, 2, 0.5), 0.64, 0.7))
    if c == 'glass': mud = math_('MULTIPLY', mud, 0.4)
    col = mix(col, L_((0.33, 0.26, 0.19)), math_('MAXIMUM', mud, splash))
    col = mix(col, L_((0.47, 0.40, 0.31)), math_('MULTIPLY', mud, ramp(noise(14.0, 3, 0.6), 0.5, 0.7)))  # dried crust
    if c == 'glass':  # dirty glass: dust film thicker at the bottom, rain streaks
        sg = N.new('ShaderNodeMapping'); sg.inputs['Scale'].default_value = (40, 40, 3); L.new(tc.outputs['Object'], sg.inputs['Vector'])
        col = mix(col, L_((0.52, 0.50, 0.46)), math_('MULTIPLY', ramp(noise(1.0, 2, 0.5, vec=sg.outputs[0]), 0.5, 0.75), 0.5))
    # ambient occlusion in the crevices
    ao = N.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = 0.25; ao.samples = 12
    aof = ramp(ao.outputs['AO'], 0.0, 1.0)
    shade = mix((0.42, 0.40, 0.38), (1, 1, 1), aof)
    col = mix(col, shade, 1.0, 'MULTIPLY')
    L.new(col, em.inputs['Color'])
for m in cmats.values(): tree(m)
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = 24; S.cycles.use_denoising = False
S.render.bake.margin = 3; S.render.bake.use_clear = True
bpy.ops.object.select_all(action='DESELECT'); J.select_set(True); bpy.context.view_layer.objects.active = J
bpy.ops.object.bake(type='EMIT')
img.filepath_raw = TEX; img.file_format = 'PNG'; img.save()
print('BAKED', TEX)

# export: a plain textured material per look (paint / glass), three nodes
glass = bpy.data.materials.new('exc_glass'); opaque = bpy.data.materials.new('exc_paint')
for m in (glass, opaque):
    m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = img; t.interpolation = 'Closest'
    m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.2 if m is glass else 0.7
cls = [m['cls'] for m in J.data.materials]
me = J.data
gi = [i for i, c in enumerate(cls) if c == 'glass']
isg = [p.material_index in gi for p in me.polygons]
me.materials.clear(); me.materials.append(opaque); me.materials.append(glass)  # (clear() resets the face indices: set them after)
for p, g_ in zip(me.polygons, isg): p.material_index = 1 if g_ else 0
print('GLASS faces', sum(isg))
# split back into the three parts
bm = bmesh.new(); bm.from_mesh(me)
lay = bm.faces.layers.int.get('pid')
objs = {}
for k, v in pid.items():
    b2 = bm.copy(); l2 = b2.faces.layers.int.get('pid')
    bmesh.ops.delete(b2, geom=[f for f in b2.faces if f[l2] != v], context='FACES')
    m2 = bpy.data.meshes.new('exc_' + k); b2.to_mesh(m2); b2.free()
    m2.materials.append(opaque); m2.materials.append(glass)
    o2 = bpy.data.objects.new('exc_' + k, m2); S.collection.objects.link(o2); objs[k] = o2
    for p in m2.polygons: p.use_smooth = True
bm.free(); bpy.data.objects.remove(J)
for o2 in objs.values():
    bpy.ops.object.select_all(action='DESELECT'); o2.select_set(True); bpy.context.view_layer.objects.active = o2
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(34))
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=True)
print('EXPORTED', OUT)
