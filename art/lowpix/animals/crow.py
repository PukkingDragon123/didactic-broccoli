"""The jungle crows at the riverside shrine (src/animals/crow.js): zixisun51's hand-made "Crow" (Sketchfab, CC BY 4.0,
modelled and painted by the artist over 32 hours in 2020, see SOURCES.json), made game-ready here:
  - scaled to a jungle crow (0.5 m beak to tail, 0.3 m standing), feet on the ground, beak toward game +z;
  - the painted feathers kept, the red eye patches and the grey legs and beak repainted crow-black (dark brown eye,
    black bill and legs), the normal map's feather relief baked into the colour (a fixed light, cavities darkened),
    box-filtered to 512 px and posterised a little so it reads as crisp pixel art next to the world props;
  - a 10-bone skeleton (root, body, neck, head, tail, both wings with a hand bone, both legs) weighted by the model's
    own parts (each feather group / leg / toe is a separate shell), smoothed where the neck and wing roots meet the body;
  - four clips: idle (breathing, a twitchy look round), hop (a two-footed bounce), peck (dip and stab twice),
    fly (wings out from the fold and a flap cycle, legs tucked). Exported as a skinned glTF with its clips.
Rebuild: tools/blender.sh art/lowpix/animals/crow.py -- <source glb> public/models/lowpix/animals/crow.glb
         (source: node_modules/.cache/lowpix-animals/_dl/crow/crow.glb, the Sketchfab download of
          45a169ef98804f06a9b7a4af1a04d6f9)"""
import bpy, bmesh, sys, math
import numpy as np
from mathutils import Vector, Matrix, Quaternion, Euler

args = sys.argv[sys.argv.index('--') + 1:]
src, out = args[0], args[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
for o in bpy.context.selected_objects: o.select_set(False)
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.join()
body = bpy.context.active_object
body.name = 'crow'
for o in list(bpy.data.objects):
    if o is not body and o.type != 'MESH': bpy.data.objects.remove(o)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
# into metres: 2 units beak to tail -> 0.5 m, feet on the ground (head toward Blender -y = game +z)
S = 0.25
me = body.data
for v in me.vertices: v.co = Vector((v.co.x * S, v.co.y * S, v.co.z * S + 0.606 * S))

# ------------------------------------------------------------------ the texture
mat = me.materials[0]
nodes = {n.image.name: n for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE'}
def arr(img):
    w, h = img.size
    a = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
    return a
base = arr(bpy.data.images['Image_0'])[..., :3]
nrm = arr(bpy.data.images['Image_2'])[..., :3] * 2 - 1
r, g, b = base[..., 0], base[..., 1], base[..., 2]
mx, mn = base.max(-1), base.min(-1)
# the red eye patches -> a dark brown eye (the black pupil stays)
red = (r > 0.12) & (r > g * 2.2) & (r > b * 2.2)
base[red] = base[red] * 0 + np.array([0.075, 0.052, 0.042]) * (0.6 + 2.5 * r[red, None])
# the grey legs, toes and bill -> crow black (the scale and bill painting kept as value only)
grey = (mx - mn < 0.07) & (mx > 0.16) & ~red
base[grey] = base[grey] * 0.42 + np.array([0.012, 0.012, 0.016])
# the feather relief: a fixed light from up and to the left in the painting's own space, cavities darker
L = np.array([-0.35, 0.45, 0.82]); L /= np.linalg.norm(L)
lam = (nrm @ L) / L[2]
cav = np.clip(nrm[..., 2], 0, 1) ** 2
shade = np.clip(0.72 + 0.28 * lam, 0.55, 1.22) * (0.7 + 0.3 * cav)
col = np.clip(base * shade[..., None] * 1.32, 0, 1)
# 1024 -> 512 (box), posterised to 40 levels a channel
h, w = col.shape[:2]
col = col.reshape(h // 2, 2, w // 2, 2, 3).mean((1, 3))
col = np.round(col * 40) / 40
tex = bpy.data.images.new('crow_px', w // 2, h // 2, alpha=False)
px = np.ones((h // 2, w // 2, 4), dtype=np.float32); px[..., :3] = col
tex.pixels[:] = px.ravel()
tex.filepath_raw = '//crow_px.png'; tex.file_format = 'PNG'
tex.pack()
# a plain material: the new colour (nearest), a fixed sheen
for n in list(mat.node_tree.nodes):
    if n.type == 'TEX_IMAGE' or n.type in ('NORMAL_MAP', 'SEPARATE_COLOR'): mat.node_tree.nodes.remove(n)
bsdf = mat.node_tree.nodes['Principled BSDF']
ti = mat.node_tree.nodes.new('ShaderNodeTexImage'); ti.image = tex; ti.interpolation = 'Closest'
mat.node_tree.links.new(ti.outputs['Color'], bsdf.inputs['Base Color'])
bsdf.inputs['Roughness'].default_value = 0.55
bsdf.inputs['Metallic'].default_value = 0.0
for img in [i for i in bpy.data.images if i.name.startswith('Image_')]: bpy.data.images.remove(img)

# ------------------------------------------------------------------ the parts (each shell of the model)
bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
part = [-1] * len(bm.verts); shells = []
for v in bm.verts:
    if part[v.index] >= 0: continue
    st, comp = [v], []
    part[v.index] = len(shells)
    while st:
        a = st.pop(); comp.append(a.index)
        for e in a.link_edges:
            o = e.other_vert(a)
            if part[o.index] < 0: part[o.index] = len(shells); st.append(o)
    shells.append(comp)
bm.free()
P = np.array([v.co[:] for v in me.vertices])
def kind(c):
    Q = P[c]; lo, hi = Q.min(0), Q.max(0)
    if hi[2] < 0.03: return 'toe'
    if hi[2] < 0.08 and lo[2] < 0.01: return 'leg'
    if lo[1] > 0.1 and hi[2] < 0.1: return 'tail'
    if hi[1] < -0.1 and lo[2] > 0.04: return 'head'        # the head shell and both eyes
    if hi[0] - lo[0] > 0.12 and hi[1] > 0.23: return 'wings'
    return 'body'
kinds = [kind(c) for c in shells]
print('shells', sorted(((k, len(c)) for k, c in zip(kinds, shells)), key=lambda t: -t[1]))
NV0 = len(P)

# ------------------------------------------------------------------ the open wings (for flight)
# The model's wings are sculpted folded over the back, so the flying wings are built here: per side a modelled arm (the
# leading edge with its coverts: a rounded wedge 1.6 cm thick at the front, thinning to the coverts' scalloped trailing
# edge), ten secondaries and seven fingered primaries as separate, overlapping feather cards (layered, cambered, the
# primaries' tips curling up), UV'd onto the artist's own painted flight feathers. They grow out of the shoulder (bone
# scale) only in flight.
SH = (0.058, -0.095, 0.2)          # the shoulder
def camber(v): return -0.018 * math.sin(math.pi * min(1, max(0, (v + 0.04) / 0.26)))
def wz(u, v): return SH[2] + 0.06 * u + camber(v)
def wuv(u, v): return ((70 + u / 0.47 * 250) / 1024, 1 - (230 + (v + 0.04) / 0.26 * 380) / 1024)
def wing_parts(side):
    s = 1 if side == 'L' else -1
    bw = bmesh.new(); uvl = bw.loops.layers.uv.verify()
    def vert(u, v, dz): return bw.verts.new((s * (SH[0] + u), SH[1] + v, wz(u, v) + dz))
    def face(vs):
        f = bw.faces.new(vs if s > 0 else vs[::-1])
        for l in f.loops:
            l[uvl].uv = wuv(abs(l.vert.co.x) - SH[0], l.vert.co.y - SH[1])
        return f
    # the arm: a rounded wedge along the leading edge, shoulder to the hand (cross-sections across the chord)
    ST = [0.0, 0.04, 0.08, 0.12, 0.16, 0.2, 0.24, 0.28, 0.31]
    rings = []
    for i, u in enumerate(ST):
        le = -0.04 + 0.012 * (u / 0.31) ** 2                          # the leading edge swept back a touch at the hand
        tr = 0.075 - 0.05 * (u / 0.31) + (0.006 if i % 2 else -0.004)  # the coverts' trailing edge, scalloped
        th = 0.016 * (1 - 0.55 * u / 0.31)                            # thinner toward the hand
        sec = [(le, 0.0), (le + 0.008, th * 0.65), (le + 0.03, th), ((le + tr) / 2 + 0.01, th * 0.55), (tr, 0.0025),
               (tr - 0.004, -0.001), ((le + tr) / 2, -th * 0.3), (le + 0.012, -th * 0.4)]
        rings.append([vert(u, v, dz) for v, dz in sec])
    n = len(rings[0])
    for a, b in zip(rings, rings[1:]):
        for k in range(n): face([a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]]).smooth = True
    face(rings[-1][::-1])
    # a feather card from root (u, v) to tip, widths at root / middle / near the tip, lifted dz, its tip curling up
    def card(r, t, w0, w1, w2, dz, curl):
        du, dv = t[0] - r[0], t[1] - r[1]; L = math.hypot(du, dv); pu, pv = -dv / L, du / L
        rows = []
        for k, (tt, w) in enumerate(((0.0, w0), (0.4, w1), (0.78, w1 * 0.8 + w2 * 0.2), (0.93, w2))):
            cu, cv = r[0] + du * tt, r[1] + dv * tt
            rows.append([vert(cu - pu * w / 2, cv - pv * w / 2, dz + curl * tt * tt), vert(cu + pu * w / 2, cv + pv * w / 2, dz + curl * tt * tt)])
        tip = vert(t[0], t[1], dz + curl)
        for a, b in zip(rows, rows[1:]): face([a[0], a[1], b[1], b[0]])
        face([rows[-1][0], rows[-1][1], tip])
    # ten secondaries hanging off the arm, each overlapping the next (inner ones lowest), the trailing edge scalloped
    for i in range(10):
        u = 0.015 + i * 0.021
        card((u, 0.03), (u + 0.006 + 0.002 * i, 0.208 - 0.004 * i + (0.004 if i % 2 else 0.0)), 0.03, 0.044, 0.034, -0.0035 + 0.0005 * i, -0.004)
    # seven primaries fanning out of the hand: the outer ones longest and narrowest at the tip (the crow's fingers),
    # stacked outer-over-inner, the tips curled up
    FING = [(0.465, 0.0), (0.47, 0.045), (0.455, 0.092), (0.43, 0.137), (0.395, 0.178), (0.35, 0.205), (0.3, 0.215)]
    for i, (u, v) in enumerate(FING):
        root = (0.255 - 0.012 * i, 0.0 + 0.026 * i)
        card(root, (u, v), 0.032, 0.036, 0.016 if i < 5 else 0.026, 0.0035 * (len(FING) - i) - 0.006, 0.014 if i < 5 else 0.004)
    m2 = bpy.data.meshes.new('w' + side); bw.to_mesh(m2); bw.free()
    o = bpy.data.objects.new('w' + side, m2); bpy.context.collection.objects.link(o); m2.materials.append(mat)
    return o
sheets = [wing_parts('L'), wing_parts('R')]
for o in bpy.context.selected_objects: o.select_set(False)
for o in sheets + [body]: o.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.join()
me = body.data
P = np.array([v.co[:] for v in me.vertices])

# ------------------------------------------------------------------ the skeleton
bpy.ops.object.armature_add(enter_editmode=True, location=(0, 0, 0))
arm = bpy.context.active_object; arm.name = 'crow_rig'
A = arm.data; A.name = 'crow_rig'
eb = A.edit_bones
eb.remove(eb[0])
J = {
    'root': ((0, 0, 0), (0, 0, 0.05), None),
    'body': ((0, 0.02, 0.1), (0, -0.1, 0.17), 'root'),
    'neck': ((0, -0.1, 0.17), (0, -0.14, 0.215), 'body'),
    'head': ((0, -0.14, 0.215), (0, -0.25, 0.25), 'neck'),
    'tail': ((0, 0.1, 0.11), (0, 0.25, 0.05), 'body'),
    'wing.L': (SH, (SH[0] + 0.2, SH[1] - 0.03, SH[2] + 0.012), 'body'),
    'hand.L': ((SH[0] + 0.2, SH[1] - 0.03, SH[2] + 0.012), (SH[0] + 0.46, SH[1] + 0.05, SH[2] + 0.028), 'wing.L'),
    'wing.R': ((-SH[0], SH[1], SH[2]), (-SH[0] - 0.2, SH[1] - 0.03, SH[2] + 0.012), 'body'),
    'hand.R': ((-SH[0] - 0.2, SH[1] - 0.03, SH[2] + 0.012), (-SH[0] - 0.46, SH[1] + 0.05, SH[2] + 0.028), 'wing.R'),
    'leg.L': ((0.028, -0.06, 0.095), (0.03, -0.07, 0.015), 'body'),
    'leg.R': ((-0.028, -0.06, 0.095), (-0.03, -0.07, 0.015), 'body'),
}
for n, (h, t, p) in J.items():
    e = eb.new(n); e.head = h; e.tail = t
    if p: e.parent = eb[p]; e.use_connect = False
bpy.ops.object.mode_set(mode='OBJECT')

# weights: each shell by what it is, blended where shells overlap (the neck), the open wings arm / hand
G = {n: body.vertex_groups.new(name=n) for n in J if n != 'root'}
def sm(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
W = {n: np.zeros(len(P)) for n in G}
NECK = lambda Q: sm(-0.07, -0.115, Q[:, 1]) * sm(0.125, 0.165, Q[:, 2])
for k, c in zip(kinds, shells):
    c = np.array(c); Q = P[c]
    if k in ('leg', 'toe'):
        W['leg.L' if Q[:, 0].mean() > 0 else 'leg.R'][c] = 1
    elif k == 'head':
        hd = sm(-0.115, -0.15, Q[:, 1]); W['head'][c] = hd; W['neck'][c] = 1 - hd
    elif k == 'tail':
        t = sm(0.1, 0.16, Q[:, 1]); W['tail'][c] = t; W['body'][c] = 1 - t
    else:                                                       # body and the folded wings lying on it
        nk = NECK(Q); tl = sm(0.13, 0.18, Q[:, 1]) * (1 - sm(0.1, 0.15, Q[:, 2])) * (0 if k == 'wings' else 1)
        W['neck'][c] = nk; W['tail'][c] = tl; W['body'][c] = 1 - nk - tl
sheet = np.arange(NV0, len(P)); Q = P[sheet]
hand = sm(0.16, 0.26, np.abs(Q[:, 0]) - SH[0])
for s, m in (('L', Q[:, 0] > 0), ('R', Q[:, 0] < 0)):
    W['wing.' + s][sheet[m]] = 1 - hand[m]; W['hand.' + s][sheet[m]] = hand[m]
for n, w in W.items():
    for i in np.nonzero(w > 1e-3)[0]: G[n].add([int(i)], float(w[i]), 'REPLACE')
body.parent = arm
mod = body.modifiers.new('arm', 'ARMATURE'); mod.object = arm

# ------------------------------------------------------------------ the clips
FPS = 24
bpy.context.scene.render.fps = FPS
PB = arm.pose.bones
for pb in PB: pb.rotation_mode = 'QUATERNION'
def world_rot(name, axis, ang):
    """A rotation of `ang` round the armature-space `axis`, as the bone's local pose quaternion."""
    b = A.bones[name]
    R = b.matrix_local.to_3x3().inverted() @ Matrix.Rotation(ang, 3, Vector(axis)) @ b.matrix_local.to_3x3()
    return R.to_quaternion()
def qmul(*qs):
    q = Quaternion()
    for x in qs: q = q @ x
    return q
FOLD = Vector((0.01, 0.01, 0.01))   # the open wings tucked away inside the shoulder
def apply(pose):
    for pb in PB:
        v = pose.get(pb.name)
        q, loc = (v if isinstance(v, tuple) else (v, None)) if v is not None else (Quaternion(), None)
        pb.rotation_quaternion = q
        pb.location = loc if loc is not None else Vector()
        pb.scale = pose.get('_wings', FOLD) if pb.name.startswith('wing.') else Vector((1, 1, 1))
def key(f, pose):
    apply(pose)
    for pb in PB:
        pb.keyframe_insert('rotation_quaternion', frame=f)
        pb.keyframe_insert('location', frame=f)
        pb.keyframe_insert('scale', frame=f)
def root_loc(x, y, z):
    """Armature-space offset -> the root bone's local location (its rest points up +z)."""
    b = A.bones['root']
    return b.matrix_local.to_3x3().inverted() @ Vector((x, y, z))
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
arm.animation_data_create()
actions = []
def clip(name, frames, fn, cyclic=True):
    act = bpy.data.actions.new(name)
    arm.animation_data.action = act
    for f in range(frames + 1): key(f, fn(f / frames))
    act.use_fake_user = True
    act.use_frame_range = True; act.frame_start = 0; act.frame_end = frames
    act.use_cyclic = cyclic
    actions.append(act)
    tr = arm.animation_data.nla_tracks.new(); tr.name = name
    tr.strips.new(name, 0, act); tr.mute = True
    arm.animation_data.action = None
TAU = math.pi * 2
bump = lambda t, a, d: math.sin(math.pi * float(np.clip((t - a) / d, 0, 1)))

# (a positive turn round x tips the head down and the tail up)
def idle(t):
    br = math.sin(t * TAU * 2) * 0.03                  # breathing
    look = 0.5 * (sm(0.18, 0.24, t) - sm(0.45, 0.5, t)) - 0.6 * (sm(0.6, 0.66, t) - sm(0.86, 0.92, t))
    tilt = 0.25 * (sm(0.3, 0.34, t) - sm(0.42, 0.46, t))
    return {'body': world_rot('body', X, br * 0.5), 'neck': world_rot('neck', X, -br),
            'head': qmul(world_rot('head', Z, float(look)), world_rot('head', Y, float(tilt))),
            'tail': world_rot('tail', X, math.sin(t * TAU * 2 + 1) * 0.06)}
def hop(t):
    # crouch, spring (0.22..0.72 in the air), land and settle
    air = bump(t, 0.22, 0.5)
    crouch = bump(t, 0, 0.25) * 0.7 + bump(t, 0.72, 0.28) * 0.5
    up = air * 0.06 - crouch * 0.01
    pitch = 0.22 * crouch - 0.1 * air
    return {'root': (Quaternion(), root_loc(0, 0, up)), 'body': world_rot('body', X, pitch), 'neck': world_rot('neck', X, -pitch * 0.8),
            'leg.L': world_rot('leg.L', X, 0.35 * air - 0.25 * crouch), 'leg.R': world_rot('leg.R', X, 0.35 * air - 0.25 * crouch),
            'tail': world_rot('tail', X, -0.2 * air + 0.15 * crouch)}
def peck(t):
    down = sm(0.0, 0.25, t) * (1 - sm(0.8, 1.0, t))
    stab = 0.3 * (bump(t, 0.25, 0.2) + bump(t, 0.52, 0.2))
    return {'body': world_rot('body', X, 0.5 * down), 'neck': world_rot('neck', X, 0.35 * down + stab),
            'head': world_rot('head', X, 0.25 * down + stab * 0.5), 'tail': world_rot('tail', X, -0.3 * down)}
def fly(t):
    flap = 0.62 * math.cos(t * TAU)                    # (+: down) the downstroke the long one
    out = {}
    for s, sg in (('L', 1), ('R', -1)):
        out['wing.' + s] = world_rot('wing.' + s, Y, sg * flap)
        out['hand.' + s] = qmul(world_rot('hand.' + s, Y, sg * 0.45 * flap), world_rot('hand.' + s, Z, -sg * 0.18 * max(0, -flap)))
    bob = math.cos(t * TAU) * 0.012
    out.update({'root': (Quaternion(), root_loc(0, 0, 0.06 + bob)), 'body': world_rot('body', X, 0.3), 'neck': world_rot('neck', X, -0.25),
                'head': world_rot('head', X, -0.1), 'tail': world_rot('tail', X, -0.3),
                'leg.L': world_rot('leg.L', X, 1.25), 'leg.R': world_rot('leg.R', X, 1.25), '_wings': Vector((1, 1, 1))})
    return out

clip('idle', 72, idle)
clip('hop', 12, hop, False)
clip('peck', 18, peck, False)
clip('fly', 8, fly)
bpy.context.scene.frame_set(0)
apply({})

if len(args) > 2:  # review renders of a clip pose: <dir>
    import os
    d = args[2]; os.makedirs(d, exist_ok=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 8; sc.cycles.device = 'CPU'
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.75, 0.78, 1); wd.node_tree.nodes['Background'].inputs[1].default_value = 1.6
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3; sun.rotation_euler = (0.6, 0.3, 0.8); sc.collection.objects.link(sun)
    sc.render.resolution_x, sc.render.resolution_y = 420, 320
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.lens = 50
    for nm, fn, t in (('idle', idle, 0.3), ('hop', hop, 0.45), ('peck', peck, 0.35), ('fly_up', fly, 0.5), ('fly_down', fly, 0.0)):
        apply(fn(t))
        bpy.context.view_layer.update()
        views = (('side', (1.6, -0.05, 0.3), (math.radians(85), 0, math.radians(90))), ('front', (0.8, -1.5, 1.0), (math.radians(58), 0, math.radians(28))))
        if nm.startswith('fly'): views = (('top', (0.0, 0.05, 2.6), (0, 0, 0)), ('front', (0.0, -2.3, 1.35), (math.radians(60), 0, 0)), ('close', (0.75, -0.55, 0.62), (math.radians(64), 0, math.radians(52))))
        for vn, loc, rot in views:
            cam.location = loc; cam.rotation_euler = rot
            sc.render.filepath = os.path.join(d, f'{nm}_{vn}.png'); bpy.ops.render.render(write_still=True)
    apply({})

for o in bpy.context.selected_objects: o.select_set(False)
body.select_set(True); arm.select_set(True)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_animations=True,
                          export_animation_mode='ACTIONS', export_force_sampling=True, export_frame_range=False,
                          export_skins=True, export_all_influences=False, export_image_format='AUTO')
print('ok', out, len(me.polygons), 'tris', sum(len(p.vertices) - 2 for p in me.polygons), [a.name for a in actions])
