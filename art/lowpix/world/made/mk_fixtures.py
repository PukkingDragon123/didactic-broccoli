"""Mikawa-ya's fixtures and counter things, modelled to size (our own models, hand-painted photo-bashed pixel art in
mk_tex/, painted by mk_paint.py; shipped `direct` through tools/lowpix-world.mjs like the other made props).
Front = Blender -y = glTF / game +z. Sizes in metres (w x h x d). The heights the shop's stock stands on are kept
(src/world/CornerShop.js, src/places/mikawaya/Mikawaya.js).
    tools/blender.sh art/lowpix/world/made/mk_fixtures.py -- <out.glb> <name>
mk_shelf      1.36 x 2.12 x 0.47  a painted steel wall gondola bay (スチール棚, Showa mint enamel): end panels with a rolled
              front edge and a slot column, a pegboard back, a bottom deck and five folded shelves (tops at 0.06 / 0.46 /
              0.84 / 1.22 / 1.6 / 2.0) each with a front lip, a clip-on price rail with its price cards, a back upstand and
              two gusset brackets, levelling feet, a capped top
mk_counter    1.64 x 0.96 x 0.6   the till counter: a thick scrubbed top with an eased nosing (top at 0.96), a frame-and-
              panel front (raised panels either side of a glazed sweets window with a shelf inside), a recessed kick
              plinth, panelled ends; on the keeper's side two cash drawers with brass pulls over an open shelf
mk_sweets_case 1.0 x 1.22 x 0.5   a glass-front sweets case (駄菓子のガラスケース): a wood base with two sliding panel doors
              and a plinth, the glass case on top (corner posts, a top frame, a stepped riser inside: floor at 0.66, step
              at 0.86), sliding glass frames with finger pulls and a brass lock; the panes go in from the game (glass)
mk_island     1.34 x 0.87 x 0.66  the dagashi island: a table with a rimmed top tray (floor at 0.63), a rimmed riser at the
              back (top at 0.85), a gathered striped cotton skirt hung all round in real pleats
mk_dairy_case 0.9 x 1.72 x 0.58   an open-front milk case: cream enamel body and sides, chrome trim, a lit header (its sign
              face at the front, 1.5..1.72), a cold interior with a louvred back, two chrome-railed shelves (tops at 0.8
              and 1.16), the display well (0.6), a compressor grille and kick plate, chrome feet
mk_jar_shelf  0.96 x 0.42 x 0.22  a wooden wall shelf on two cast-iron scroll brackets, a moulded front edge and a plate
              groove, four glass sweet jars on it (tin and red lids)
mk_cig_rack   0.66 x 0.64 x 0.13  a hanging tobacco rack: back board, stepped cheeks, four sloped tiers of packs (32 packs,
              eight original makes) behind chrome rails, a red enamel header, two hanging rods with hooks
mk_spike      0.09 x 0.2 x 0.09   a receipt spike: cast-iron base, a steel spike, a wad of receipts speared on it
mk_calc       0.12 x 0.035 x 0.16 a desk calculator: a cream case with a sloped top, an LCD window, raised keys
mk_bandball   0.07 x 0.068 x 0.07 a ball of rubber bands
mk_tissue     0.24 x 0.12 x 0.12  a tissue box with a sheet pulled up through the slot
mk_soroban    0.3 x 0.05 x 0.075  a soroban (abacus): a dark frame, the beam, 13 rods with 1 + 4 beads each"""
import bpy, bmesh, sys, os, math, random
from mathutils import Vector, Matrix
H = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, H)
from common import setup, finish
out, what = sys.argv[-2], sys.argv[-1]
TD = os.path.join(H, 'mk_tex')
random.seed(1958); setup()
MS, parts = {}, []


def M(n):
    if n in MS: return MS[n]
    m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = 0.7; b.inputs['Metallic'].default_value = 0.0
    i = m.node_tree.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(os.path.join(TD, n + '.png')); i.interpolation = 'Closest'
    m.node_tree.links.new(i.outputs['Color'], b.inputs['Base Color'])
    MS[n] = m; return m


def obj(bm, m):
    me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('p', me); bpy.context.collection.objects.link(o)
    o.data.materials.append(M(m)); parts.append(o); return o


def uv_planar(bm, scale=1.0, off=(0.0, 0.0)):
    """Planar UVs in metres per face (the texel density stays even whatever the part's size)."""
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal; ax = (0, 2) if abs(n.y) >= max(abs(n.x), abs(n.z)) else (1, 2) if abs(n.x) >= abs(n.z) else (0, 1)
        for l in f.loops: l[uv].uv = (l.vert.co[ax[0]] * scale + off[0], l.vert.co[ax[1]] * scale + off[1])


def uv_fn(o, fn):
    """Re-map a finished part's UVs: fn(co, normal) -> (u, v) per loop (world-space metres)."""
    me = o.data; uvl = me.uv_layers.active.data
    for p in me.polygons:
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uvl[li].uv = fn(co, p.normal)


def xform(bm, loc=(0, 0, 0), rot=(0, 0, 0)):
    R = Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X')
    bmesh.ops.transform(bm, matrix=Matrix.Translation(loc) @ R, verts=bm.verts)


def box(sx, sy, sz, loc, m, bev=0.003, rot=(0, 0, 0), seg=1, off=(0.0, 0.0)):
    """A bevelled box (sx along x, sy deep along y, sz high), centred on loc."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    if bev: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bev, sx / 3, sy / 3, sz / 3), segments=seg, profile=0.5, affect='EDGES')
    xform(bm, loc, rot); uv_planar(bm, 1.0, off)
    return obj(bm, m)


def bx(x0, x1, y0, y1, z0, z1, m, bev=0.003, seg=1, off=(0.0, 0.0)):
    """A bevelled box by its extents."""
    return box(x1 - x0, y1 - y0, z1 - z0, ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), m, bev, seg=seg, off=off)


def cyl(r, h, loc, m, n=12, rot=(0, 0, 0), r2=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for l in f.loops:
            c = l.vert.co
            l[uv].uv = (math.atan2(c.y, c.x) * r, c.z) if abs(f.normal.z) < 0.5 else (c.x, c.y)
    xform(bm, loc, rot)
    return obj(bm, m)


def lathe(prof, n, loc, m, uvs=1.0):
    """A surface of revolution round z from a (r, z) profile; UVs wrap round (u = arc length) and run up (v = z)."""
    bm = bmesh.new()
    rings = [[bm.verts.new((r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n), z)) for k in range(n)] for r, z in prof]
    for a, b in zip(rings, rings[1:]):
        for k in range(n): bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    if prof[0][0] > 0: bm.faces.new(list(reversed(rings[0])))
    if prof[-1][0] > 0: bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv = bm.loops.layers.uv.verify(); rmax = max(r for r, z in prof)
    for f in bm.faces:
        cx = sum(l.vert.co.x for l in f.loops) / len(f.loops); cy = sum(l.vert.co.y for l in f.loops) / len(f.loops)
        ac = math.atan2(cy, cx)
        for l in f.loops:
            c = l.vert.co
            if abs(f.normal.z) < 0.7:
                a = math.atan2(c.y, c.x)
                if a - ac > math.pi: a -= 2 * math.pi
                if ac - a > math.pi: a += 2 * math.pi
                l[uv].uv = (a * rmax * uvs, c.z * uvs)
            else: l[uv].uv = (c.x * uvs, c.y * uvs)
    xform(bm, loc)
    return obj(bm, m)


def prism(prof, length, loc, m, axis='x', rot=(0, 0, 0)):
    """A closed (a, b) profile extruded `length` along an axis, centred on loc. axis x: profile in (y, z); axis y: (x, z);
    axis z: (x, y)."""
    bm = bmesh.new()
    def P(a, b, t):
        return (t, a, b) if axis == 'x' else (a, t, b) if axis == 'y' else (a, b, t)
    A = [bm.verts.new(P(a, b, -length / 2)) for a, b in prof]
    B = [bm.verts.new(P(a, b, length / 2)) for a, b in prof]
    n = len(prof)
    bm.faces.new(A[::-1]); bm.faces.new(B)
    for k in range(n): bm.faces.new((A[k], A[(k + 1) % n], B[(k + 1) % n], B[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    xform(bm, loc, rot); uv_planar(bm)
    return obj(bm, m)


def bar(p, q, r, m, n=8):
    p, q = Vector(p), Vector(q); d = q - p
    o = cyl(r, d.length, (0, 0, 0), m, n)
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    o.location = (p + q) / 2
    return o


# ================================================================== the steel wall gondola
def price_rail(x0, x1, y, z0, z1, uoff):
    """A clip-on price rail (a grey plastic channel with a clear cover, price cards inside): its face maps the rail strip."""
    o = bx(x0, x1, y - 0.006, y + 0.006, z0, z1, 'rail', 0.002)
    uv_fn(o, lambda c, n: (((c.x - x0) / 2.0 + uoff), (c.z - z0) / (z1 - z0)) if n.y < -0.5 else (0.3 + uoff, 0.97))
    return o


def mk_shelf():
    W, D, T = 1.36, 0.47, 0.022
    xi = W / 2 - T  # the panels' inner faces
    # end panels: 22 mm steel, the front edge rolled (two-segment bevel), raised 12 mm on levelling feet, a slot column
    for sx in (-1, 1):
        x = sx * (W / 2 - T / 2)
        bx(x - T / 2, x + T / 2, -D / 2, D / 2, 0.012, 2.12, 'steel_mint', 0.008, seg=2)
        for y in (-D / 2 + 0.04, D / 2 - 0.04):
            cyl(0.016, 0.012, (x, y, 0.006), 'rubber', 10)
        # the upright's slot strip on the inner face, front and back (shelf brackets hook in here)
        for y in (-D / 2 + 0.035, D / 2 - 0.05):
            xs = sx * (xi - 0.001)
            o = bx(xs - 0.0015, xs + 0.0015, y - 0.016, y + 0.016, 0.03, 2.08, 'upright', 0.0)
            uv_fn(o, lambda c, n, y=y: ((c.y - (y - 0.016)) / 0.032 * (64 / 64), c.z * 1.0))
        # a cap on top (pressed, rounded)
        bx(x - T / 2 - 0.003, x + T / 2 + 0.003, -D / 2 - 0.003, D / 2 + 0.003, 2.12 - 0.006, 2.124, 'steel_mint', 0.003, seg=2)
    # the pegboard back, 10 mm in from the back edge, and a top back rail
    bx(-xi, xi, D / 2 - 0.016, D / 2 - 0.008, 0.07, 2.0, 'pegboard', 0.0)
    bx(-xi, xi, D / 2 - 0.03, D / 2 - 0.008, 2.0, 2.06, 'steel_mint', 0.004)
    # the bottom deck: a plate on a recessed kick plate
    bx(-xi, xi, -D / 2 + 0.02, D / 2 - 0.016, 0.012, 0.04, 'steel_dark', 0.002)  # kick / base frame
    for i, Z in enumerate((0.06, 0.46, 0.84, 1.22, 1.6, 2.0)):
        # the shelf: a folded plate (top at Z), the front lip folded down, a back upstand
        bx(-xi + 0.004, xi - 0.004, -D / 2 + 0.006, D / 2 - 0.018, Z - 0.018, Z, 'steel_mint', 0.004, seg=2, off=(i * 0.31, i * 0.17))
        bx(-xi + 0.004, xi - 0.004, -D / 2 + 0.002, -D / 2 + 0.01, Z - 0.05, Z - 0.004, 'steel_mint', 0.003, off=(i * 0.21, 0))
        if i: bx(-xi + 0.004, xi - 0.004, D / 2 - 0.03, D / 2 - 0.018, Z, Z + 0.022, 'steel_mint', 0.003)
        # the price rail clipped on the lip (3 cm face)
        price_rail(-xi + 0.006, xi - 0.006, -D / 2 - 0.004, Z - 0.044 if i else 0.016, Z - 0.012 if i else 0.048, i * 0.37)
        if i:
            # gusset brackets under the shelf against the panels (hooked into the back slots)
            for sx in (-1, 1):
                x = sx * (xi - 0.0065)
                prism([(D / 2 - 0.03, Z - 0.018), (-D / 2 + 0.05, Z - 0.018), (D / 2 - 0.03, Z - 0.15)], 0.004, (x, 0, 0), 'steel_mint', 'x')
                # the bracket's rolled edge (a thin bar along its slope)
                bar((x, -D / 2 + 0.05, Z - 0.02), (x, D / 2 - 0.03, Z - 0.148), 0.003, 'steel_mint', 6)


# ================================================================== the till counter
def panel_field(x0, x1, z0, z1, y, m='wood_case_v'):
    """A raised panel in a frame opening: the recessed board and the raised field with its bevelled edges."""
    bx(x0, x1, y, y + 0.012, z0, z1, m, 0.002)
    # the raised field: a frustum (bevelled edges) standing 8 mm proud
    bm = bmesh.new()
    a, b, c = 0.03, 0.05, 0.008
    base = [(x0 + a, z0 + a), (x1 - a, z0 + a), (x1 - a, z1 - a), (x0 + a, z1 - a)]
    top = [(x0 + b, z0 + b), (x1 - b, z0 + b), (x1 - b, z1 - b), (x0 + b, z1 - b)]
    vb = [bm.verts.new((u, y, v)) for u, v in base]; vt = [bm.verts.new((u, y - c, v)) for u, v in top]
    bm.faces.new(vt[::-1])
    for k in range(4): bm.faces.new((vb[k], vb[(k + 1) % 4], vt[(k + 1) % 4], vt[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        if f.normal.y > 0.9: f.normal_flip()
    uv_planar(bm)
    obj(bm, m)


def mk_counter():
    W, D, Ht = 1.64, 0.6, 0.96
    xo, yf, yb = 0.78, -0.26, 0.26   # the carcass: half width, front face, back face
    # the top: a 40 mm scrubbed slab, the nosing eased round (two segments), overhanging 40 mm all round
    bx(-W / 2, W / 2, -D / 2, D / 2, Ht - 0.04, Ht, 'wood_top', 0.012, seg=3)
    # under the top: a moulded apron rail all round
    bx(-xo - 0.01, xo + 0.01, yf - 0.012, yb + 0.012, Ht - 0.07, Ht - 0.04, 'wood_dark', 0.006, seg=2)
    # the recessed kick plinth
    bx(-xo + 0.03, xo - 0.03, yf + 0.03, yb - 0.03, 0.0, 0.085, 'wood_dark', 0.004)
    # ---- the front (customer side): frame and panels
    xe = xo - 0.015  # (the end panels' inner faces: rails and stiles butt against them)
    bx(-xe, xe, yf - 0.006, yf + 0.03, 0.085, 0.17, 'wood_case', 0.004)            # bottom rail
    bx(-xe, xe, yf - 0.006, yf + 0.03, 0.8, Ht - 0.07, 'wood_case', 0.004)         # top rail
    for a, b in ((-xe, -xo + 0.08), (-0.31, -0.23), (0.23, 0.31), (xo - 0.08, xe)):
        bx(a, b, yf - 0.006, yf + 0.03, 0.17, 0.8, 'wood_case_v', 0.004)              # stiles
    # side bays: raised panels
    for x0, x1 in ((-xo + 0.08, -0.31), (0.31, xo - 0.08)):
        panel_field(x0, x1, 0.17, 0.8, yf + 0.018)
    # the centre bay: a glazed sweets window (the pane goes in from the game), a moulding round it, the cavity behind
    gx = 0.23
    for (a, b, c, d) in ((-gx - 0.012, gx + 0.012, 0.17, 0.185), (-gx - 0.012, gx + 0.012, 0.785, 0.8), (-gx - 0.012, -gx + 0.004, 0.17, 0.8), (gx - 0.004, gx + 0.012, 0.17, 0.8)):
        bx(a, b, yf - 0.012, yf + 0.004, c, d, 'wood_dark', 0.003)  # glazing bead
    cy0, cy1 = yf + 0.03, 0.06
    bx(-gx, gx, cy1, cy1 + 0.012, 0.17, 0.8, 'pine')                       # cavity back
    for sx in (-1, 1): bx(sx * gx - 0.006, sx * gx + 0.006, cy0, cy1, 0.17, 0.8, 'pine')
    bx(-gx, gx, cy0, cy1, 0.17, 0.19, 'cloth_green')                              # the floor, green baize
    bx(-gx, gx, cy0, cy1, 0.47, 0.485, 'glass_tint', 0.002)                       # a glass shelf
    bx(-gx, gx, cy0, cy1, 0.785, 0.8, 'pine')
    # ---- the ends: framed, a recessed field
    for sx in (-1, 1):
        x = sx * xo
        bx(x - 0.015, x + 0.015, yf - 0.006, yb + 0.006, 0.085, Ht - 0.07, 'wood_case_v', 0.004)
        bx(x + sx * 0.012 - 0.004, x + sx * 0.012 + 0.004, yf + 0.06, yb - 0.06, 0.17, 0.8, 'wood_case_v', 0.003)  # the field
        for z in (0.17, 0.8):
            bx(x + sx * 0.012 - 0.008, x + sx * 0.012 + 0.008, yf + 0.04, yb - 0.04, z - 0.012, z + 0.012, 'wood_dark', 0.003)
    # ---- the keeper's side: two cash drawers under the top, an open shelf below with paper bags and a cash box
    bx(-xe, xe, yb - 0.03, yb + 0.006, 0.66, 0.68, 'wood_case', 0.003)  # the rail under the drawers
    for sx in (-1, 1):
        x = sx * 0.39
        bx(x - 0.37, x + 0.37, yb - 0.01, yb + 0.012, 0.69, 0.88, 'wood_case', 0.006, seg=2)
        # brass cup pull
        bx(x - 0.05, x + 0.05, yb + 0.012, yb + 0.022, 0.775, 0.8, 'brass', 0.004, seg=2)
        bx(x - 0.008, x + 0.008, yb + 0.012, yb + 0.016, 0.81, 0.83, 'brass', 0.002)   # the key escutcheon
    bx(-xe, xe, 0.06, yb, 0.085, 0.1, 'pine')                                        # the shelf floor
    bx(-xe, xe, 0.072, 0.082, 0.1, 0.66, 'wood_case_v')                              # the divider (behind the window's cavity)
    bx(-xe, xe, 0.082, yb - 0.03, 0.38, 0.395, 'pine')                               # the shelf
    bx(-xe, -xe + 0.03, yb - 0.03, yb, 0.1, 0.66, 'wood_case_v'); bx(xe - 0.03, xe, yb - 0.03, yb, 0.1, 0.66, 'wood_case_v')
    bx(-0.015, 0.015, yb - 0.03, yb, 0.1, 0.66, 'wood_case_v')                     # the centre post
    # the things kept under there: a stack of paper bags, a roll of wrapping paper, a cash box, string
    for k in range(6): bx(-0.7 + k * 0.004, -0.38 + k * 0.004, 0.09, 0.24, 0.1 + k * 0.006, 0.106 + k * 0.006, 'kraft', 0.001)
    bar((-0.32, 0.17, 0.135), (0.02, 0.17, 0.135), 0.035, 'kraft', 10)
    bx(0.12, 0.42, 0.09, 0.25, 0.1, 0.19, 'enamel_red', 0.006, seg=2)
    bx(0.25, 0.29, 0.085, 0.092, 0.15, 0.165, 'chrome', 0.002)
    bx(-0.6, -0.3, 0.1, 0.24, 0.395, 0.43, 'kraft', 0.004)
    cyl(0.045, 0.06, (0.5, 0.16, 0.425), 'paper', 12)


# ================================================================== the glass-front sweets case (on the east wall)
def mk_sweets_case():
    W, D = 1.0, 0.5
    xo, yf, yb = W / 2, -D / 2, D / 2
    # ---- the base cabinet: plinth, carcass, two sliding panel doors on a track
    bx(-xo + 0.02, xo - 0.02, yf + 0.03, yb, 0.0, 0.07, 'wood_dark', 0.004)
    for sx in (-1, 1): bx(xo - 0.02 if sx > 0 else -xo, xo if sx > 0 else -xo + 0.02, yf, yb, 0.0, 0.62, 'wood_case_v', 0.005, seg=2)
    bx(-xo + 0.02, xo - 0.02, yb - 0.015, yb, 0.07, 0.62, 'wood_case')
    bx(-xo + 0.02, xo - 0.02, yf, yb, 0.07, 0.09, 'wood_case', 0.003)          # the bottom track
    bx(-xo + 0.02, xo - 0.02, yf, yf + 0.03, 0.57, 0.62, 'wood_case', 0.004)   # the top rail
    for i, sx in enumerate((-1, 1)):
        x0, x1 = (-xo + 0.02, 0.012) if sx < 0 else (-0.012, xo - 0.02)
        y = yf + 0.012 + i * 0.016
        bx(x0, x1, y - 0.008, y + 0.008, 0.09, 0.57, 'wood_case_v', 0.004)
        panel_field(x0 + 0.01, x1 - 0.01, 0.12, 0.54, y - 0.008)
        bx((x1 - 0.06 if sx < 0 else x0 + 0.04) - 0.01, (x1 - 0.06 if sx < 0 else x0 + 0.04) + 0.01, y - 0.014, y - 0.008, 0.3, 0.36, 'brass', 0.002)  # finger pull
    # the deck: a thick board the case stands on, a little proud
    bx(-xo - 0.01, xo + 0.01, yf - 0.012, yb, 0.62, 0.65, 'wood_dark', 0.008, seg=2)
    # ---- the glass case: posts, the top frame, the riser inside, the sliding glass frames
    for sx in (-1, 1):
        for sy in (-1, 1): bx(xo - 0.022 if sx > 0 else -xo, xo if sx > 0 else -xo + 0.022, yb - 0.022 if sy > 0 else yf, yb if sy > 0 else yf + 0.022, 0.65, 1.18, 'wood_dark', 0.004)
    bx(-xo, xo, yf, yb, 1.18, 1.22, 'wood_dark', 0.008, seg=2)                 # the top frame (glass top goes in from the game)
    bx(-xo + 0.02, xo - 0.02, yb - 0.012, yb, 0.65, 1.18, 'wood_case')         # the back board
    bx(-xo + 0.02, xo - 0.02, yf + 0.02, yb - 0.012, 0.65, 0.66, 'cloth_green')  # floor: green baize
    # the stepped riser (step top at 0.86, from y = 0 back), its front faced with a moulding
    bx(-xo + 0.02, xo - 0.02, 0.0, yb - 0.012, 0.66, 0.86, 'pine', 0.004)
    bx(-xo + 0.02, xo - 0.02, -0.006, 0.006, 0.84, 0.87, 'wood_dark', 0.004)
    # the sliding glass frames' rails (top and bottom) and the meeting stiles, finger pulls, a brass lock
    bx(-xo + 0.02, xo - 0.02, yf + 0.0, yf + 0.03, 0.65, 0.67, 'wood_dark', 0.003)
    bx(-xo + 0.02, xo - 0.02, yf + 0.0, yf + 0.03, 1.16, 1.18, 'wood_dark', 0.003)
    for k, x in enumerate((-0.012, 0.012)):
        y = yf + 0.008 + k * 0.014
        bx(x - 0.012, x + 0.012, y - 0.004, y + 0.004, 0.67, 1.16, 'wood_dark', 0.002)
    bx(-0.03, 0.03, yf - 0.006, yf + 0.0, 0.69, 0.71, 'brass', 0.002)
    cyl(0.006, 0.006, (0.0, yf - 0.006, 0.70), 'iron', 8, rot=(math.pi / 2, 0, 0))


# ================================================================== the dagashi island
def mk_island():
    w, d = 1.3, 0.6
    # the table: four legs and stretchers (behind the skirt), the top tray with a rim, the riser at the back
    for sx in (-1, 1):
        for sy in (-1, 1): bx(sx * (w / 2 - 0.03) - 0.025, sx * (w / 2 - 0.03) + 0.025, sy * (d / 2 - 0.03) - 0.025, sy * (d / 2 - 0.03) + 0.025, 0.0, 0.6, 'wood_case_v', 0.004)
    bx(-w / 2 - 0.02, w / 2 + 0.02, -d / 2 - 0.02, d / 2 + 0.02, 0.6, 0.63, 'wood_case', 0.006, seg=2)   # the top (floor of the tray)
    # the tray rim: front and the two ends (2 cm up), a moulded edge
    bx(-w / 2 - 0.02, w / 2 + 0.02, -d / 2 - 0.02, -d / 2 - 0.004, 0.63, 0.655, 'wood_dark', 0.004, seg=2)
    for sx in (-1, 1): bx(sx * (w / 2 + 0.02) - 0.016 * (sx > 0), sx * (w / 2 + 0.02) + 0.016 * (sx < 0), -d / 2 - 0.02, d / 2 + 0.02, 0.63, 0.655, 'wood_dark', 0.004, seg=2)
    # divider strips in the tray (seven sweets bins)
    for i in (0, 2, 3, 4, 5):  # between the sweets slots (src/world/CornerShop.js: x = -0.58 + i * 0.165; the puff box sits in 1-2)
        x = -0.58 + (i + 0.5) * 0.165
        bx(x - 0.004, x + 0.004, -d / 2, 0.02, 0.63, 0.645, 'wood_case', 0.002)
    # the riser: a box on the back half, a moulded top with a front lip, a front face board
    bx(-w / 2, w / 2, 0.02, d / 2, 0.63, 0.83, 'wood_case', 0.004)
    bx(-w / 2 - 0.01, w / 2 + 0.01, 0.01, d / 2 + 0.01, 0.83, 0.85, 'wood_dark', 0.006, seg=2)
    bx(-w / 2 - 0.01, w / 2 + 0.01, 0.008, 0.022, 0.85, 0.866, 'wood_dark', 0.004)
    # ---- the skirt: one gathered cotton surface round all four sides, pleats every 4 cm, a slight flare at the hem
    per = []
    corners = [(-w / 2 - 0.03, -d / 2 - 0.03), (w / 2 + 0.03, -d / 2 - 0.03), (w / 2 + 0.03, d / 2 + 0.03), (-w / 2 - 0.03, d / 2 + 0.03)]
    for k in range(4):
        (ax, ay), (bxx, byy) = corners[k], corners[(k + 1) % 4]
        L = math.hypot(bxx - ax, byy - ay); n = max(4, int(L / 0.02))
        nx, ny = (byy - ay) / L, -(bxx - ax) / L  # outward normal
        for i in range(n):
            t = i / n; o = 0.011 if i % 2 else -0.004
            per.append((ax + (bxx - ax) * t + nx * o, ay + (byy - ay) * t + ny * o, nx, ny))
    bm = bmesh.new()
    top = [bm.verts.new((x, y, 0.6)) for x, y, nx, ny in per]
    hem = [bm.verts.new((x + nx * 0.018, y + ny * 0.018, 0.025)) for x, y, nx, ny in per]
    n = len(per)
    for k in range(n): bm.faces.new((hem[k], hem[(k + 1) % n], top[(k + 1) % n], top[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # face the normals outward
    for f in bm.faces:
        c = f.calc_center_median()
        if f.normal.x * c.x / (w / 2) + f.normal.y * c.y / (d / 2) < 0: f.normal_flip()
    uv = bm.loops.layers.uv.verify()
    # u runs along the perimeter (metres), v up the height
    acc = [0.0]
    for k in range(1, n + 1): acc.append(acc[-1] + math.hypot(per[k % n][0] - per[k - 1][0], per[k % n][1] - per[k - 1][1]))
    idx = {v: i for i, v in enumerate(top)}; idx.update({v: i for i, v in enumerate(hem)})
    for f in bm.faces:
        ks = [idx[l.vert] for l in f.loops]
        wrap = max(ks) - min(ks) > n / 2
        for l in f.loops:
            i = idx[l.vert]; u = acc[i] + (acc[n] if wrap and i < n / 2 else 0)
            l[uv].uv = (u, l.vert.co.z)
    obj(bm, 'skirt')
    # the skirt's binding tape along the top edge (a band under the tray edge)
    bx(-w / 2 - 0.045, w / 2 + 0.045, -d / 2 - 0.045, d / 2 + 0.045, 0.575, 0.6, 'enamel_red', 0.004)


# ================================================================== the open milk case
def mk_dairy_case():
    W, D, Ht = 0.9, 0.58, 1.72
    xo, yf, yb = W / 2, -D / 2, D / 2
    # sides: cream enamel, a chrome trim strip down the front edge
    for sx in (-1, 1):
        x = sx * (xo - 0.015)
        bx(x - 0.015, x + 0.015, yf, yb, 0.04, Ht, 'steel_cream', 0.008, seg=2)
        bx(x - 0.017, x + 0.017, yf - 0.004, yf + 0.006, 0.6, 1.5, 'chrome', 0.003)
        for y in (yf + 0.05, yb - 0.05): cyl(0.018, 0.04, (x, y, 0.02), 'chrome', 10)       # feet
    xi = xo - 0.03
    # the base: compressor grille, a kick plate, the well's front lip (the display well at 0.6)
    bx(-xi, xi, yf + 0.02, yb - 0.02, 0.04, 0.12, 'steel_dark', 0.003)
    o = bx(-xi, xi, yf + 0.012, yf + 0.024, 0.12, 0.42, 'grille', 0.002)
    bx(-xi, xi, yf + 0.0, yf + 0.03, 0.42, 0.6, 'steel_cream', 0.006, seg=2)
    bx(-xi, xi, yf - 0.004, yf + 0.004, 0.585, 0.615, 'chrome', 0.003)                  # the well's chrome lip
    bx(-xi, xi, yf + 0.03, yb - 0.02, 0.56, 0.6, 'cold_back', 0.002)                   # the well floor
    bx(-xi, xi, yb - 0.04, yb, 0.04, Ht, 'steel_cream', 0.004)                           # the back
    bx(-xi, xi, yb - 0.05, yb - 0.04, 0.6, 1.48, 'cold_back')                            # the louvred cold back
    # the shelves (tops at 0.8 and 1.16): chrome-railed, a price rail, brackets
    for i, Z in enumerate((0.8, 1.16)):
        bx(-xi, xi, -0.215, yb - 0.05, Z - 0.014, Z, 'cold_back', 0.003)
        bar((-xi, -0.215, Z + 0.025), (xi, -0.215, Z + 0.025), 0.004, 'chrome', 8)    # the fence rail
        for x in (-xi + 0.1, 0.0, xi - 0.1): bar((x, -0.215, Z), (x, -0.215, Z + 0.025), 0.003, 'chrome', 6)
        price_rail(-xi + 0.004, xi - 0.004, -0.22, Z - 0.044, Z - 0.012, 0.4 + i * 0.23)
        for sx in (-1, 1): prism([(yb - 0.05, Z - 0.014), (-0.12, Z - 0.014), (yb - 0.05, Z - 0.12)], 0.004, (sx * (xi - 0.004), 0, 0), 'chrome', 'x')
    # the header: a lit sign box over the opening (its face 1.5..1.72 at the front), the canopy's chrome edge
    bx(-xi, xi, yf, yb - 0.04, 1.48, Ht, 'steel_cream', 0.006, seg=2)
    bx(-xi, xi, yf - 0.006, yf + 0.004, 1.48, 1.5, 'chrome', 0.003)
    bx(-xi, xi, yf - 0.006, yf + 0.004, Ht - 0.016, Ht, 'chrome', 0.003)
    bx(-xi + 0.04, xi - 0.04, yf + 0.03, 0.2, 1.45, 1.48, 'paper', 0.002)                # the tube's diffuser under it
    bx(-xi, xi, yf + 0.02, yf + 0.03, 1.36, 1.48, 'steel_cream', 0.003)                  # the air-curtain lip
    bx(-xi, xi, yf + 0.015, yf + 0.025, 1.36, 1.37, 'grille', 0.0)


# ================================================================== the jar shelf (east wall)
def scroll_bracket(x, yw, zt, depth=0.2, drop=0.22, t=0.012):
    """A cast-iron shelf bracket under a board: the wall at y = yw, the arm running to the front (-y) under z = zt, an L of
    flat bar with a strut and a scroll curling in the corner (a flat outline, extruded)."""
    P = lambda a, b: (yw - a, zt + b)  # (a: out from the wall, b: down from the board)
    prof = [P(0.0, 0.0), P(0.016, 0.0), P(0.016, -drop), P(0.0, -drop)] 
    prism(prof, t, (x, 0, 0), 'iron', 'x')
    prism([P(0.016, 0.0), P(depth, 0.0), P(depth, -0.014), P(0.016, -0.014)], t, (x, 0, 0), 'iron', 'x')
    cx, cz, r = 0.07, -0.07, 0.045
    pts = [P(cx + r * math.cos(a) * (0.5 + 0.5 * a / 6.5), cz + r * math.sin(a) * (0.5 + 0.5 * a / 6.5)) for a in [k * 0.5 for k in range(14)]]
    for (y1, z1), (y2, z2) in zip(pts, pts[1:]): bar((x, y1, z1), (x, y2, z2), 0.0045, 'iron', 6)
    (y1, z1), (y2, z2) = P(0.018, -drop + 0.012), P(depth - 0.012, -0.016)
    bar((x, y1, z1), (x, y2, z2), 0.0055, 'iron', 6)  # the diagonal strut
    cyl(0.006, 0.004, (x, yw - 0.002, zt - drop + 0.03), 'iron', 8, rot=(math.pi / 2, 0, 0))  # screw heads
    cyl(0.006, 0.004, (x, yw - 0.002, zt - 0.03), 'iron', 8, rot=(math.pi / 2, 0, 0))


def jar(x, y, z, r, h, lid, n=12):
    prof = [(0.0, 0.0), (r * 0.92, 0.0), (r, 0.01), (r, h * 0.78), (r * 0.9, h * 0.86), (r * 0.72, h * 0.9), (r * 0.72, h * 0.93)]
    lathe(prof, n, (x, y, z), 'jar_candy', uvs=1.0)
    lathe([(r * 0.76, h * 0.92), (r * 0.78, h * 0.94), (r * 0.78, h * 0.995), (r * 0.7, h), (0.0, h)], n, (x, y, z), lid)


def mk_jar_shelf():
    W, D = 0.96, 0.22
    # the shelf board on its brackets (board top at 0.2 above the model's bottom: brackets drop 0.2 below)
    zt = 0.2
    bx(-W / 2, W / 2, -D / 2, D / 2, zt - 0.03, zt, 'wood_case', 0.008, seg=2)
    bx(-W / 2 - 0.005, W / 2 + 0.005, -D / 2 - 0.008, -D / 2 + 0.006, zt - 0.045, zt - 0.006, 'wood_dark', 0.004, seg=2)  # the moulded front
    bx(-W / 2, W / 2, D / 2 - 0.02, D / 2, zt, zt + 0.05, 'wood_case', 0.004)  # the back rail
    for x in (-W / 2 + 0.12, W / 2 - 0.12): scroll_bracket(x, D / 2, zt - 0.03, D - 0.02, zt - 0.03, 0.012)
    # the jars on it
    for k, (x, r, h, lid) in enumerate(((-0.33, 0.065, 0.24, 'chrome'), (-0.12, 0.06, 0.2, 'enamel_red'), (0.1, 0.065, 0.24, 'chrome'), (0.32, 0.055, 0.18, 'enamel_red'))):
        jar(x, -0.02, zt, r, h, lid)


# ================================================================== the hanging tobacco rack
def mk_cig_rack():
    W = 0.66
    # back board, a red enamel header, stepped cheeks; the hanging rods with their hooks
    bx(-W / 2, W / 2, 0.05, 0.065, 0.0, 0.56, 'wood_dark', 0.004)
    bx(-W / 2, W / 2, -0.01, 0.065, 0.48, 0.56, 'enamel_red', 0.006, seg=2)
    bx(-W / 2 - 0.004, W / 2 + 0.004, -0.016, -0.006, 0.474, 0.484, 'chrome', 0.002)  # the header's chrome edge
    step = [(0.065, 0.0), (-0.065, 0.0), (-0.065, 0.06), (-0.03, 0.12), (-0.03, 0.18), (0.0, 0.24), (0.0, 0.3), (0.02, 0.36), (0.02, 0.48), (0.065, 0.48)]
    for sx in (-1, 1): prism(step, 0.014, (sx * (W / 2 - 0.007), 0, 0), 'wood_case', 'x')
    for sx in (-1, 1):
        bar((sx * 0.26, 0.057, 0.56), (sx * 0.26, 0.057, 0.64), 0.0035, 'chrome', 6)
        bar((sx * 0.26, 0.057, 0.64), (sx * 0.26, 0.085, 0.64), 0.0035, 'chrome', 6)
    # four tiers of packs leaning on the step behind them, each behind a chrome rail
    tiers = [(-0.06, 0.012), (-0.026, 0.13), (0.004, 0.25), (0.024, 0.37)]
    for t, (yf, z) in enumerate(tiers):
        bx(-W / 2 + 0.014, W / 2 - 0.014, yf, 0.05, z - 0.012, z, 'wood_case', 0.002)
        bar((-W / 2 + 0.014, yf - 0.002, z + 0.03), (W / 2 - 0.014, yf - 0.002, z + 0.03), 0.003, 'chrome', 6)
        for k in range(8):
            i = (k * 3 + t * 5) % 8
            x = -W / 2 + 0.05 + k * 0.08
            o = box(0.056, 0.022, 0.088, (x, yf + 0.016, z + 0.046), 'packs', 0.0015, rot=(-0.12, 0, 0))
            uv_fn(o, lambda c, n, i=i, x=x, z=z: ((i * 64 + 4 + (c.x - x + 0.028) / 0.056 * 56) / 512, (c.z - z - 0.002) / 0.09 * 0.9 + 0.05) if n.y < -0.5 else ((i * 64 + 32) / 512, 0.5))


# ================================================================== small things on the counter
def mk_spike():
    lathe([(0.0, 0.0), (0.042, 0.0), (0.045, 0.006), (0.04, 0.014), (0.012, 0.02), (0.008, 0.026), (0.0, 0.028)], 16, (0, 0, 0), 'iron')
    cyl(0.0022, 0.17, (0, 0, 0.11), 'chrome', 6, r2=0.0004)
    # a wad of receipts speared on it, each a little turned and curled
    for k in range(7):
        z = 0.032 + k * 0.0045 + random.uniform(0, 0.002)
        a = random.uniform(-0.6, 0.6); w, l = 0.058, random.uniform(0.07, 0.1)
        o = box(w, l, 0.0008, (random.uniform(-0.006, 0.006), random.uniform(-0.01, 0.01), z), 'receipt', 0.0, rot=(random.uniform(-0.05, 0.05), random.uniform(-0.05, 0.05), a))
        col = k % 4
        uv_fn(o, lambda c, n, col=col: (col * 0.25 + 0.01 + (c.x + 0.05) * 2.2 * 0.22, 0.5 + c.y * 4.5))


def mk_calc():
    w, d = 0.12, 0.16
    prof = [(-d / 2, 0.0), (d / 2, 0.0), (d / 2, 0.034), (-d / 2, 0.016)]
    o = prism(prof, w, (0, 0, 0), 'calc', 'x')
    # the top face takes the whole key sheet (LCD at the back), the sides the case colour
    uv_fn(o, lambda c, n: ((c.x + w / 2) / w, (c.y + d / 2) / d) if n.z > 0.5 else (0.02, 0.02))
    # raised keys (the sheet's key faces come through on their tops)
    slope = (0.034 - 0.016) / d
    for i in range(20):
        col, row = i % 4, i // 4
        u0, v0 = (22 + col * 54) / 256, 1 - (80 + row * 34 + 26) / 256
        u1, v1 = (22 + col * 54 + 44) / 256, 1 - (80 + row * 34) / 256
        x = -w / 2 + (u0 + u1) / 2 * w; y = -d / 2 + (v0 + v1) / 2 * d
        z = 0.016 + (y + d / 2) * slope
        kw, kd = (u1 - u0) * w * 0.92, (v1 - v0) * d * 0.9
        k = box(kw, kd, 0.006, (x, y, z + 0.002), 'calc', 0.0012, rot=(math.atan(slope), 0, 0))
        uv_fn(k, lambda c, n, u0=u0, u1=u1, v0=v0, v1=v1, x=x, y=y, kw=kw, kd=kd: (u0 + (c.x - x + kw / 2) / kw * (u1 - u0), v0 + (c.y - y + kd / 2) / kd * (v1 - v0)) if n.z > 0.5 else (u0 + 0.004, v0 + 0.004))
    for x in (-w / 2 + 0.012, w / 2 - 0.012):
        for y in (-d / 2 + 0.012, d / 2 - 0.012): cyl(0.006, 0.003, (x, y, -0.0015), 'rubber', 8)


def mk_bandball():
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=0.034)
    for v in bm.verts: v.co *= 1 + random.uniform(-0.05, 0.05)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        cx = sum(l.vert.co.x for l in f.loops); cy = sum(l.vert.co.y for l in f.loops); ac = math.atan2(cy, cx)
        for l in f.loops:
            c = l.vert.co; a = math.atan2(c.y, c.x)
            if a - ac > math.pi: a -= 2 * math.pi
            if ac - a > math.pi: a += 2 * math.pi
            l[uv].uv = (a / (2 * math.pi) * 2, 0.5 + math.asin(max(-1, min(1, c.z / 0.036))) / math.pi)
    xform(bm, (0, 0, 0.034)); obj(bm, 'bands')


def mk_tissue():
    w, d, h = 0.24, 0.12, 0.09
    o = bx(-w / 2, w / 2, -d / 2, d / 2, 0.0, h, 'tissue_box', 0.004)
    uv_fn(o, lambda c, n: ((c.x + w / 2) / w, (c.z / h) * 0.75 + 0.12) if abs(n.y) > 0.5 else ((c.y + d / 2) / d * 0.3, 0.9) if abs(n.x) > 0.5 else ((c.x + w / 2) / w, 0.92))
    # the slot (a shallow dark recess) and the sheet pulled up through it: a crumpled strip, pinched at the slot
    bx(-0.07, 0.07, -0.012, 0.012, h - 0.002, h + 0.0005, 'black', 0.003)
    bm = bmesh.new(); rows = []
    for j in range(5):
        z = h + j * 0.016; s = 0.03 + 0.012 * math.sin(j * 1.3); ww = 0.03 + j * 0.012
        rows.append([bm.verts.new((x * ww + random.uniform(-0.004, 0.004), math.sin(x * 3 + j) * 0.012 + random.uniform(-0.003, 0.003), z + abs(x) * 0.012 * (j > 0))) for x in (-1, -0.5, 0, 0.5, 1)])
    for a, b in zip(rows, rows[1:]):
        for k in range(4): bm.faces.new((a[k], a[k + 1], b[k + 1], b[k]))
    # give it a back side (thin)
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.001)
    uv_planar(bm); obj(bm, 'tissue')


def mk_soroban():
    w, h = 0.3, 0.075
    # the frame: four bars, a beam a third of the way up
    bx(-w / 2, w / 2, -0.014, 0.014, 0.0, 0.01, 'wood_dark', 0.003)
    bx(-w / 2, w / 2, -0.014, 0.014, h - 0.01, h, 'wood_dark', 0.003)
    for sx in (-1, 1): bx(sx * w / 2 - 0.006, sx * w / 2 + 0.006, -0.014, 0.014, 0.0, h, 'wood_dark', 0.003)
    zb = h - 0.026
    bx(-w / 2 + 0.006, w / 2 - 0.006, -0.012, 0.012, zb - 0.003, zb + 0.003, 'wood_case', 0.001)
    for k in range(13):
        x = -w / 2 + 0.018 + k * (w - 0.036) / 12
        bar((x, 0, 0.01), (x, 0, h - 0.01), 0.0012, 'chrome', 4)
        if k % 3 == 1: box(0.002, 0.0005, 0.002, (x, -0.0125, zb), 'paper', 0.0)  # the unit dots on the beam
        # beads: one heaven bead, four earth beads (some pushed to the beam: a number is set)
        up = random.random() < 0.3; nE = random.randint(0, 4)
        zs = [(zb + 0.0042 + 0.004) if up else (h - 0.01 - 0.0042)]
        for e in range(4):
            if e < nE: zs.append(zb - 0.003 - 0.0042 - e * 0.0084)
            else: zs.append(0.01 + 0.0042 + (3 - e) * 0.0084)
        for z in zs:
            lathe([(0.0016, -0.0042), (0.0105, 0.0), (0.0016, 0.0042)], 8, (x, 0, z), 'wood_dark')


if __name__ == '__main__':  # (sweep_fixtures.py imports the helpers above)
    globals()[what]()
    finish(parts, out, smooth=False)
