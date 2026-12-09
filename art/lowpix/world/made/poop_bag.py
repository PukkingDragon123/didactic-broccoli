"""Our own tied dog-waste bag (the full poop bag you carry to a bin): a thin green bag, its bottom slumped round the
lumpy contents, the empty plastic above gathered into twisted pleats up to the neck, a lumpy overhand knot with a
band of plastic wrapped round it, and the two handle ears sticking up out of the knot, crumpled.
The texture is painted onto the model itself: every texel of the 256 px atlas (smart-UV islands, ~1100 px/m) is
rasterised back to its 3D point and normal, and painted there in numpy on ramps (no gradients): the contents dark
olive through the plastic, the empty plastic light, pleat ridges lit and valleys shaded, a ridged-noise network of
crinkle lines with lit crests, a few glints where the crinkles face up, a little road grime at the bottom.
Rebuild: tools/blender.sh art/lowpix/world/made/poop_bag.py -- <out.glb> <tex dir>
         (writes <tex dir>/poop_bag.png and the glb; world.json `poop_bag_own` is `direct`)"""
import bpy, bmesh, sys, os, math
import numpy as np
from mathutils import Vector, noise, Matrix

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[-2:]
out, td = args[0], args[1]
os.makedirs(td, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)

HB, RB, RN = 0.084, 0.040, 0.0085     # body height to the neck top, belly radius, neck radius
NA, NH = 36, 22                       # around, up
FOLDS = 9
KC = Vector((0.0, 0.0, HB + 0.006))   # knot centre
TEX = 256


def sstep(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def pleat(th, h):
    """Folds round the gathered top: a triangle wave (0 valley .. 1 ridge), twisting into the neck, a little uneven."""
    tw = 0.55 * sstep(0.6, 1.0, h)
    ph = FOLDS * th / (2 * math.pi) + tw + 0.18 * noise.noise(Vector((math.cos(th) * 2, math.sin(th) * 2, 7.3)))
    f = 1 - 2 * abs((ph % 1.0) - 0.5)
    return f ** 1.4


def pleat_amp(h):
    return sstep(0.32, 0.72, h)


def body_r(th, h):
    if h < 0.5:
        q = (0.5 - h) / 0.5
        r = RB * max(0.0, 1 - q ** 2.6) ** (1 / 2.6)
    elif h < 0.84:
        t = (h - 0.5) / 0.34
        r = RN + (RB - RN) * math.cos(t * math.pi / 2) ** 1.35
    else:
        r = RN * (1 - 0.18 * (h - 0.84) / 0.16)
    lump = (1 - sstep(0.4, 0.62, h)) * 0.085 * noise.noise(Vector((math.cos(th) * 1.6, math.sin(th) * 1.6, h * 2.6 + 3.1)))
    r *= 1 + lump
    a = pleat_amp(h)
    r *= 1 + a * 0.32 * (pleat(th, h) - 0.55)
    return r


def body():
    bm = bmesh.new()
    rows = []
    for i in range(NH):
        h = 0.03 + 0.97 * i / (NH - 1)
        ring = []
        for k in range(NA):
            th = 2 * math.pi * k / NA
            r = body_r(th, h)
            sag = 0.004 * (1 - sstep(0.0, 0.6, h))          # the contents slumped a little to one side
            ring.append(bm.verts.new((r * math.cos(th) + sag, r * math.sin(th) * 0.92, h * HB)))
        rows.append(ring)
    for i in range(NH - 1):
        for k in range(NA):
            bm.faces.new((rows[i][k], rows[i][(k + 1) % NA], rows[i + 1][(k + 1) % NA], rows[i + 1][k]))
    c = bm.verts.new((0.004, 0.0, 0.0))
    for k in range(NA):
        bm.faces.new((rows[0][(k + 1) % NA], rows[0][k], c))
    me = bpy.data.meshes.new('body'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('body', me); bpy.context.collection.objects.link(o)
    return o


def knot():
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.011, location=KC)
    o = bpy.context.active_object; o.name = 'knot'
    for v in o.data.vertices:
        p = v.co.copy()
        d = 1 + 0.22 * noise.noise(p * 260 + Vector((1.7, 0.3, 5.1)))
        v.co = Vector((p.x * 1.2 * d, p.y * 1.0 * d, p.z * 0.8 * d))
    bpy.ops.mesh.primitive_torus_add(major_radius=0.0098, minor_radius=0.0034, major_segments=12, minor_segments=6,
                                     location=KC + Vector((0, 0, -0.002)), rotation=(math.radians(24), math.radians(-8), 0))
    t = bpy.context.active_object; t.name = 'band'
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    for v in t.data.vertices:
        v.co *= 1 + 0.12 * noise.noise(v.co * 300)
    return [o, t]


def ear(side):
    """A handle ear: a flattened doubled strip out of the knot, crumpled, wider in the middle, a round tip."""
    bm = bmesh.new()
    NS, NW = 9, 4
    tilt = math.radians(40) * side
    d = Vector((math.sin(tilt), 0.12 * side, math.cos(tilt))).normalized()
    acr = Vector((0, 1, 0)) - d * d.y; acr.normalize()
    acr = Matrix.Rotation(0.5 * side, 3, d) @ acr
    nrm = d.cross(acr).normalized()
    base = KC + Vector((0.004 * side, 0, 0.006))
    L = 0.03 + 0.004 * side
    grid = []
    for i in range(NS):
        s = i / (NS - 1)
        wid = 0.003 + 0.0072 * math.sin(min(1.0, s * 1.25) * math.pi * 0.5)
        if s > 0.78:
            wid *= math.sqrt(max(0.05, 1 - ((s - 0.78) / 0.22) ** 2))
        cen = base + d * (L * s) + Vector((side, 0, 0)) * (0.007 * s * s) + nrm * (0.004 * s * s)
        row = []
        for j in range(NW + 1):
            w = j / NW * 2 - 1
            p = cen + acr * (w * wid) + nrm * (0.0022 * (1 - abs(w)) * min(1.0, s * 3))
            p += nrm * 0.0024 * noise.noise(p * 300 + Vector((side * 3.0, 0, 0)))
            row.append(bm.verts.new(p))
        grid.append(row)
    for i in range(NS - 1):
        for j in range(NW):
            bm.faces.new((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))
    me = bpy.data.meshes.new('ear'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('ear', me); bpy.context.collection.objects.link(o)
    return o


parts = [body()] + knot() + [ear(1), ear(-1)]
for o in bpy.context.selected_objects: o.select_set(False)
for o in parts: o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
obj = bpy.context.active_object
bpy.ops.object.shade_smooth()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.03, scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')
me = obj.data

# ------------------------------------------------------------------ rasterise texels back onto the model
me.calc_loop_triangles()
uvd = me.uv_layers.active.data
P = np.zeros((TEX, TEX, 3)); N = np.zeros((TEX, TEX, 3)); M = np.zeros((TEX, TEX), bool)
for lt in me.loop_triangles:
    uv = np.array([uvd[l].uv[:] for l in lt.loops]) * TEX
    vs = np.array([me.vertices[v].co[:] for v in lt.vertices])
    ns = np.array([me.vertices[v].normal[:] for v in lt.vertices])
    x0, y0 = np.floor(uv.min(0)).astype(int) - 1; x1, y1 = np.ceil(uv.max(0)).astype(int) + 1
    xs, ys = np.meshgrid(np.arange(max(0, x0), min(TEX, x1)), np.arange(max(0, y0), min(TEX, y1)))
    if xs.size == 0: continue
    px, py = xs + 0.5, ys + 0.5
    (ax, ay), (bx, by), (cx, cy) = uv
    den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(den) < 1e-12: continue
    l0 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / den
    l1 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / den
    l2 = 1 - l0 - l1
    inside = (l0 >= -0.02) & (l1 >= -0.02) & (l2 >= -0.02)
    if not inside.any(): continue
    L = np.stack([l0, l1, l2], -1)[inside]
    X, Y = xs[inside], ys[inside]
    P[Y, X] = L @ vs; n = L @ ns; N[Y, X] = n / np.maximum(1e-9, np.linalg.norm(n, axis=1))[:, None]; M[Y, X] = True

# ------------------------------------------------------------------ paint
def hexs(*c):
    return np.array([[int(h[i:i + 2], 16) for i in (1, 3, 5)] for h in c], float)


GREEN = hexs('#14301c', '#1c4226', '#265631', '#316b3c', '#3e8248', '#4f9a56', '#64b066', '#80c67e', '#a6dc9c', '#d2f0c6')
FULL = hexs('#12180b', '#1a2210', '#232d15', '#2d391b', '#384622', '#44542a', '#526434')
GRIME = np.array([96.0, 84.0, 66.0])
iy, ix = np.nonzero(M)
pos, nor = P[iy, ix], N[iy, ix]
z = pos[:, 2]; h = np.clip(z / HB, 0, 1); th = np.arctan2(pos[:, 1] / 0.92, pos[:, 0])
kd = np.linalg.norm(pos - np.array(KC[:]), axis=1)
is_body = z < HB - 0.002
is_knot = (~is_body) & (kd < 0.0145)
is_ear = (~is_body) & (~is_knot)


def nz(p, f, off=(0.0, 0.0, 0.0)):
    o = Vector(off)
    return np.array([noise.noise(Vector(q) * f + o) for q in p])


# ridged noise: crinkle lines along its zeros, stretched up the pleats on the empty plastic (they run to the neck)
crink = np.abs(nz(pos * np.where(is_body[:, None] & (h[:, None] > 0.4), [1.0, 1.0, 0.35], [1.0, 1.0, 1.0]), 150, (4.1, 1.3, 0.7)))
crink2 = np.abs(nz(pos, 330, (9.7, 2.2, 3.3)))
pl = np.array([pleat(t, hh) for t, hh in zip(th, h)]); pa = np.array([pleat_amp(hh) for hh in h])
fill = 0.45 + 0.09 * nz(pos * np.array([1, 1, 0]), 45, (2.0, 5.0, 1.0)) + 0.05 * pl * pa  # the contents line, uneven, up the folds
full = is_body & (h < fill)
lumps = nz(pos, 90, (7.0, 3.0, 2.0))

tone = np.full(len(pos), 5.0)
# empty plastic: pleats, crinkles, glints
tone += np.where(is_body, pa * 2.2 * (pl - 0.5), 0)
tone += np.where(crink < 0.045, 2.0, np.where(crink < 0.09, -1.0, 0))
tone += np.where((crink < 0.03) & (nor[:, 2] > 0.3), 1.5, 0)          # glints where a crease faces up
tone -= np.clip(-nor[:, 2], 0, 1) * 1.8                             # undersides in the bag's own shade
tone += np.clip(nor[:, 2], 0, 1) * 0.6
tone = np.where(is_knot, tone - 1.4 + np.where(crink2 < 0.07, 1.8, np.where(crink2 < 0.14, -0.8, 0)), tone)
tone = np.where(is_ear, tone + 0.8, tone)
rgb = GREEN[np.clip(np.round(tone), 0, len(GREEN) - 1).astype(int)]
# the contents through the plastic: dark olive, lumpy, the plastic's own crinkle sheen still over it
ft = 3.6 + 1.2 * lumps - np.clip(-nor[:, 2], 0, 1) * 1.6 + np.clip(nor[:, 2], 0, 1) * 0.8
ft += np.where(crink < 0.045, 1.6, np.where(crink < 0.09, -0.8, 0))
frgb = FULL[np.clip(np.round(ft), 0, len(FULL) - 1).astype(int)]
glint = full & (crink < 0.035) & (nor[:, 2] > 0.35)
frgb[glint] = GREEN[6]
edge = is_body & (np.abs(h - fill) < 0.035)                         # where the plastic lifts off the contents
rgb = np.where(full[:, None], frgb, rgb)
rgb[edge & ~full] = GREEN[3]
# a little grime round the bottom
gr = is_body & (h < 0.16) & (nz(pos, 500, (1.0, 8.0, 2.0)) > 0.28)
rgb[gr] = rgb[gr] * 0.6 + GRIME * 0.4

img = np.zeros((TEX, TEX, 3)); img[iy, ix] = rgb
# bleed the islands' colours out into the margins (mip / filtering safety)
filled = M.copy()
for _ in range(6):
    acc = np.zeros_like(img); cnt = np.zeros((TEX, TEX))
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        sm = np.roll(filled, (dy, dx), (0, 1)); si = np.roll(img, (dy, dx), (0, 1))
        acc += si * sm[..., None]; cnt += sm
    new = (~filled) & (cnt > 0)
    img[new] = acc[new] / cnt[new][:, None]; filled |= new
img[~filled] = GREEN[3]

im = bpy.data.images.new('poop_bag', TEX, TEX, alpha=False)
im.colorspace_settings.name = 'sRGB'
flat = np.ones((TEX, TEX, 4)); flat[..., :3] = img / 255.0   # a byte sRGB image: display values; row 0 is v = 0, the bottom row, as Blender stores it
im.pixels.foreach_set(flat.reshape(-1).astype(np.float32))
png = os.path.join(td, 'poop_bag.png')
im.filepath_raw = png; im.file_format = 'PNG'; im.save()

m = bpy.data.materials.new('poop_bag'); m.use_nodes = True
b = m.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = 0.38; b.inputs['Metallic'].default_value = 0.0
t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(png); t.interpolation = 'Closest'
m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
m.use_backface_culling = False
me.materials.clear(); me.materials.append(m)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_apply=True)
bb = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
print('ok', out, len(me.loop_triangles), 'tris; height %.4f' % (max(c.z for c in bb) - min(c.z for c in bb)))
