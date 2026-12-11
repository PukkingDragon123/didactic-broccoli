"""Fixtures that replace primitive boxes and bare quads elsewhere in town (our own models, hand-painted photo-bashed
pixel art in mk_tex/, painted by mk_paint.py; shipped `direct` through tools/lowpix-world.mjs). Same helpers and axes
as mk_fixtures.py: front = Blender -y = glTF / game +z, sizes in metres (w x h x d).
    tools/blender.sh art/lowpix/world/made/sweep_fixtures.py -- <out.glb> <name>
stn_fence_bay     2.4 x 1.25 x 0.1  one bay of the embankment fence by the station: a precast concrete post (chamfered,
                  a weathered cap) and three painted steel pipe rails with collars running to the next post (x 0 -> 2.4)
stn_fence_post    0.1 x 1.25 x 0.1  the end post on its own
stn_kerb          1.1 x 0.21 x 0.08 a precast kerbstone with an eased top arris
stn_poster_frame  0.51 x 0.7 x 0.028 an aluminium snap frame (rounded profile, mitred corners, a back plate); the poster
                  print goes in from the game
stn_hanger        0.07 x 0.33       a sign hanger: a ceiling plate, a threaded rod, a turnbuckle and an eye
stn_blade_case    0.15 x 8.33 x 0.98 the Kaikan's vertical blade sign case: a folded steel rim round both faces, a rain
                  cap, bolts; the two sign faces go in from the game
home_cupboard     1.2 x 0.55 x 0.38 room #102's kitchen wall cupboard (吊戸棚): a painted ply carcass, two flush doors with
                  edge lips and bar pulls, a valance
home_kitchen_window 0.68 x 0.49 x 0.07 the kitchen's small aluminium window: frame, two sliding sashes of patterned
                  (kasumi) glass, a crescent lock, a sill board
room_boxes        0.55 x 0.57 x 0.49 four taped shipping cartons stacked (corrugated kraft, hand holes, a label); replaces
                  an untextured flat-colour download under the same id
stn_sign_post     0.64 x 2.54 x 0.15 the taxi stand's sign post: a concrete footing, a cast flange, a 60 mm steel pole, a
                  saddle bracket with gussets and a folded steel frame round both sign faces (the faces, 0.6 x 0.42 at
                  2.09..2.51, 12 mm either side of the centre, go in from the game), a rain cap, bolts
home_fridge       0.66 x 1.42 x 0.69 room #102's (and the garage's) two-door Showa fridge: a pressed-steel cabinet with
                  rounded edges in worn aqua enamel, freezer and fridge doors on rubber gaskets (a dark bead round each
                  door), chrome lever handles with black inserts, chrome hinges and a badge, a kick grille, feet, the
                  condenser grid on the back
mk_register       0.32 x 0.34 x 0.34 Mikawa-ya's mechanical cash register: a walnut till-drawer cabinet (brass drawer front,
                  knob, keyhole), a brass casing with a sloped bank of 24 round celluloid keys on stems in four slotted
                  columns (keeper's side = front), the flag window on top with four number tabs (¥ 1 2 0) shown both
                  ways, side medallions, a crank"""
import bpy, bmesh, math, os, sys
from mathutils import Matrix
H = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, H)
from mk_fixtures import box, bx, cyl, bar, prism, obj, xform, uv_planar, uv_fn, parts, finish, out, what


def torus(R, r, loc, m, n=10, k=6, rot=(0, 0, 0)):
    """A ring round z (major radius R, tube r)."""
    bm = bmesh.new()
    rings = []
    for i in range(n):
        a = 2 * math.pi * i / n
        rings.append([bm.verts.new(((R + r * math.cos(2 * math.pi * j / k)) * math.cos(a), (R + r * math.cos(2 * math.pi * j / k)) * math.sin(a), r * math.sin(2 * math.pi * j / k))) for j in range(k)])
    for i in range(n):
        a, b = rings[i], rings[(i + 1) % n]
        for j in range(k): bm.faces.new((a[j], b[j], b[(j + 1) % k], a[(j + 1) % k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    xform(bm, loc, rot); uv_planar(bm)
    return obj(bm, m)


# ================================================================== the station
def fence_post(x):
    bx(x - 0.05, x + 0.05, -0.05, 0.05, 0, 1.2, 'concrete', 0.008)
    box(0.104, 0.104, 0.05, (x, 0, 1.225), 'concrete', 0.018)                 # the cap, its edges well weathered


def stn_fence_bay():
    fence_post(0)
    for z in (0.47, 0.87, 1.22):
        bar((0.05, 0, z), (2.35, 0, z), 0.02, 'fence_green', 8)
        for x0, x1 in ((0.05, 0.064), (2.336, 2.35)):                          # collars where the rail meets a post
            bar((x0, 0, z), (x1, 0, z), 0.026, 'fence_green', 8)


def stn_fence_post():
    fence_post(0)


def stn_kerb():
    box(1.1, 0.08, 0.21, (0, 0, 0.105), 'concrete', 0.012, seg=2)


def stn_poster_frame():
    W, Hh, D, B = 0.51, 0.70, 0.028, 0.028
    for z0, z1 in ((0, B), (Hh - B, Hh)):                                         # top and bottom rails
        bx(-W / 2, W / 2, -D / 2, D / 2, z0, z1, 'alu', 0.007, seg=2)
    for x0, x1 in ((-W / 2, -W / 2 + B), (W / 2 - B, W / 2)):                     # the stiles between them (mitre line)
        bx(x0, x1, -D / 2, D / 2, B, Hh - B, 'alu', 0.007, seg=2)
    bx(-W / 2 + B, W / 2 - B, D / 2 - 0.004, D / 2, B, Hh - B, 'alu', 0.001)      # the back plate


def stn_hanger():
    cyl(0.032, 0.008, (0, 0, 0.326), 'iron', 12)                                  # the ceiling plate
    for z in (0.318, 0.3):
        cyl(0.007, 0.006, (0, 0, z), 'iron', 6)                                   # its nut and washer
    cyl(0.0045, 0.27, (0, 0, 0.165), 'chrome', 6)                                 # the threaded rod
    box(0.02, 0.012, 0.07, (0, 0, 0.16), 'chrome', 0.003)                         # the turnbuckle body
    torus(0.011, 0.003, (0, 0, 0.016), 'chrome', 10, 6, rot=(math.pi / 2, 0, 0))  # the eye the sign's wire hangs on
    cyl(0.006, 0.012, (0, 0, 0.032), 'chrome', 6)


def stn_blade_case():
    T, D, Hh, R = 0.13, 0.98, 8.3, 0.03
    bx(-T / 2, T / 2, -D / 2, D / 2, 0, R, 'case_grey', 0.006)                    # bottom rim
    bx(-T / 2, T / 2, -D / 2, D / 2, Hh - R, Hh, 'case_grey', 0.006)              # top rim
    for y0, y1 in ((-D / 2, -D / 2 + R), (D / 2 - R, D / 2)):
        bx(-T / 2, T / 2, y0, y1, R, Hh - R, 'case_grey', 0.006)                  # front and back rims
    bx(-0.075, 0.075, -D / 2, D / 2, Hh, Hh + 0.03, 'case_grey', 0.01, seg=2)     # the rain cap
    for s in (-1, 1):                                                             # bolts through the rims, both faces
        for k in range(14):
            z = 0.3 + k * 0.6
            for y in (-D / 2 + R / 2, D / 2 - R / 2):
                cyl(0.007, 0.006, (s * (T / 2 + 0.003), y, z), 'iron', 6, rot=(0, math.pi / 2, 0))


# ================================================================== room #102's kitchen
def home_cupboard():
    W, Hh, D, t = 1.2, 0.55, 0.34, 0.018
    bx(-W / 2, W / 2, -D / 2, D / 2, Hh - t, Hh, 'cupboard', 0.003)              # top
    bx(-W / 2, W / 2, -D / 2, D / 2, 0, t, 'cupboard', 0.003)                     # bottom
    for x0, x1 in ((-W / 2, -W / 2 + t), (W / 2 - t, W / 2)):
        bx(x0, x1, -D / 2, D / 2, t, Hh - t, 'cupboard', 0.003)                   # sides
    bx(-W / 2 + t, W / 2 - t, D / 2 - 0.006, D / 2, t, Hh - t, 'cupboard', 0.001)  # back
    bx(-0.009, 0.009, -D / 2 + 0.01, D / 2 - 0.006, t, Hh - t, 'cupboard', 0.002)  # centre division
    bx(-W / 2 + t, W / 2 - t, -D / 2 + 0.03, D / 2 - 0.006, 0.27, 0.285, 'cupboard', 0.002)  # the shelf inside
    for c in (-0.3, 0.3):                                                         # two flush doors, a gap between
        x0, x1 = c - 0.297, c + 0.297
        bx(x0, x1, -D / 2 - t, -D / 2, 0.008, Hh - 0.008, 'cupboard', 0.004, seg=2)
        bx(x0 + 0.04, x1 - 0.04, -D / 2 - t - 0.003, -D / 2 - t, 0.05, Hh - 0.05, 'cupboard', 0.002)  # the raised field
        px = c + (0.22 if c < 0 else -0.22)                                       # bar pulls near the meeting edges
        for dx in (-0.035, 0.035):
            bx(px + dx - 0.006, px + dx + 0.006, -D / 2 - t - 0.022, -D / 2 - t, 0.06, 0.072, 'chrome', 0.002)
        bx(px - 0.045, px + 0.045, -D / 2 - t - 0.03, -D / 2 - t - 0.018, 0.058, 0.074, 'chrome', 0.004)
    bx(-W / 2, W / 2, -D / 2 - t, -D / 2 + 0.01, -0.04, 0.0, 'cupboard', 0.003)  # the valance under the front


def home_kitchen_window():
    F, D = 0.035, 0.04
    OW, OZ0, OZ1 = 0.275, 0.055, 0.455                                          # the opening (the old glass): 0.55 x 0.4
    bx(-0.34, 0.34, -0.07, 0, 0, 0.02, 'cupboard', 0.004)                         # sill board
    bx(-OW - F, OW + F, -D, 0, OZ1, OZ1 + F, 'alu', 0.004)                        # head
    bx(-OW - F, OW + F, -D, 0, 0.02, OZ0, 'alu', 0.004)                           # cill with its track
    for x0, x1 in ((-OW - F, -OW), (OW, OW + F)):
        bx(x0, x1, -D, 0, OZ0, OZ1, 'alu', 0.004)                                 # jambs
    S = 0.02
    for (x0, x1), (y0, y1), gy in ((((-OW, 0.015)), (-0.036, -0.024), -0.030), (((-0.015, OW)), (-0.022, -0.010), -0.016)):
        bx(x0, x1, y0, y1, OZ0, OZ0 + S, 'alu', 0.002)
        bx(x0, x1, y0, y1, OZ1 - S, OZ1, 'alu', 0.002)
        bx(x0, x0 + S, y0, y1, OZ0 + S, OZ1 - S, 'alu', 0.002)
        bx(x1 - S, x1, y0, y1, OZ0 + S, OZ1 - S, 'alu', 0.002)
        g = bx(x0 + S, x1 - S, gy - 0.0015, gy + 0.0015, OZ0 + S, OZ1 - S, 'glass_pattern', 0)
    bx(-0.004, 0.012, -0.044, -0.036, 0.24, 0.262, 'chrome', 0.002)              # the crescent lock
    box(0.018, 0.004, 0.006, (0.004, -0.046, 0.251), 'chrome', 0.001)


# ================================================================== a stack of cardboard boxes (garage, room #102's closet)
def carton(x0, x1, y0, y1, z0, z1, rz=0.0, holes=False, label=False):
    """A taped shipping carton: the body, a tape strip over the top seam and down both ends, hand holes, a label."""
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    w, d, h = x1 - x0, y1 - y0, z1 - z0
    ps = []
    ps.append(box(w, d, h, (0, 0, h / 2), 'cardboard', 0.006, seg=2))
    ps.append(box(0.05, d + 0.002, 0.0012, (0, 0, h + 0.0006), 'tape', 0))      # tape along the flaps' seam
    for s in (-1, 1):
        ps.append(box(0.05, 0.0012, 0.07, (0, s * (d / 2 + 0.0006), h - 0.035), 'tape', 0))
    if holes:
        for s in (-1, 1):
            ps.append(box(0.0012, 0.085, 0.028, (s * (w / 2 + 0.0006), 0, h - 0.07), 'black', 0))
    if label:
        ps.append(box(0.075, 0.0012, 0.05, (w * 0.18, -(d / 2 + 0.0006), h * 0.55), 'paper', 0))
    T = Matrix.Translation((cx, cy, z0)) @ Matrix.Rotation(rz, 4, 'Z')
    for o in ps: o.data.transform(T)


def room_boxes():
    carton(-0.2765, -0.006, -0.2425, 0.2, 0, 0.25, 0.0, holes=True)
    carton(0.0, 0.2765, -0.215, 0.2425, 0, 0.25, 0.0, holes=True)
    carton(-0.2, 0.2, -0.17, 0.17, 0.25, 0.44, 0.05, label=True)
    carton(-0.11, 0.1, -0.1, 0.1, 0.44, 0.57, -0.1)


# ================================================================== round 2: the taxi stand, room #102's fridge, the till
def stn_sign_post():
    cyl(0.075, 0.04, (0, 0, 0.02), 'concrete', 14)                                 # the footing collar
    cyl(0.042, 0.022, (0, 0, 0.051), 'iron', 12)                                   # the cast flange round the pole
    for a in range(4):                                                             # its four bolt heads
        cyl(0.007, 0.008, (0.033 * math.cos(a * math.pi / 2 + 0.785), 0.033 * math.sin(a * math.pi / 2 + 0.785), 0.065), 'iron', 6)
    cyl(0.03, 2.0, (0, 0, 1.06), 'alu', 14)                                        # the pole, 60 mm (0.06 .. 2.06)
    cyl(0.034, 0.02, (0, 0, 2.052), 'case_grey', 14)                               # the saddle's collar over its top
    bx(-0.13, 0.13, -0.02, 0.02, 2.06, 2.072, 'case_grey', 0.003)                  # the saddle under the frame
    for sx in (-1, 1):                                                             # gussets, pole to saddle ends
        prism([(sx * 0.028, 1.96), (sx * 0.028, 2.061), (sx * 0.12, 2.061)], 0.006, (0, 0, 0), 'case_grey', 'y')
    bx(-0.3, 0.3, -0.008, 0.008, 2.09, 2.51, 'case_grey', 0.0)                     # the backing plate between the faces
    R, T = 0.022, 0.018                                                            # the folded frame: rims over the faces' edges
    bx(-0.318, 0.318, -T, T, 2.072, 2.072 + R, 'case_grey', 0.004)
    bx(-0.318, 0.318, -T, T, 2.528 - R, 2.528, 'case_grey', 0.004)
    for x0 in (-0.318, 0.318 - R):
        bx(x0, x0 + R, -T, T, 2.072 + R, 2.528 - R, 'case_grey', 0.004)
    bx(-0.324, 0.324, -0.023, 0.023, 2.528, 2.538, 'case_grey', 0.004)             # the rain cap
    for sy in (-1, 1):                                                             # rivets on the rims, both faces
        for x in (-0.307, 0.307):
            for z in (2.083, 2.517):
                cyl(0.005, 0.004, (x, sy * (T + 0.0015), z), 'iron', 6, rot=(math.pi / 2, 0, 0))


def home_fridge():
    W, Hh = 0.66, 1.42
    x0, x1 = -W / 2, W / 2
    yf = -0.27                                                                     # the cabinet's front face
    bx(x0, x1, yf, 0.3, 0.03, Hh, 'fridge_enamel', 0.024, seg=3)                   # the pressed-steel cabinet
    for x in (x0 + 0.05, x1 - 0.05):                                               # feet
        for y in (yf + 0.05, 0.25):
            cyl(0.018, 0.03, (x, y, 0.015), 'black', 10)
    bx(x0 + 0.03, x1 - 0.03, yf - 0.012, yf + 0.004, 0.035, 0.1, 'grille', 0.003)  # the kick grille under the doors
    for k, (z0, z1, hz, hl) in enumerate(((0.11, 1.0, 0.64, 0.24), (1.015, 1.405, 1.2, 0.13))):
        bx(x0 + 0.004, x1 - 0.004, yf - 0.048, yf - 0.008, z0, z1, 'fridge_enamel', 0.014, seg=3, off=(0.37 + k * 0.29, 0.11 + k * 0.43))
        g = 0.014                                                                  # the gasket: a rubber bead round the door's back
        for a0, a1, b0, b1 in ((x0 + 0.008, x1 - 0.008, z0 + 0.004, z0 + 0.004 + g), (x0 + 0.008, x1 - 0.008, z1 - 0.004 - g, z1 - 0.004),
                               (x0 + 0.008, x0 + 0.008 + g, z0 + 0.004 + g, z1 - 0.004 - g), (x1 - 0.008 - g, x1 - 0.008, z0 + 0.004 + g, z1 - 0.004 - g)):
            bx(a0, a1, yf - 0.0085, yf + 0.0005, b0, b1, 'gasket', 0.003, seg=2)
        hx, yd = x1 - 0.06, yf - 0.048                                             # the lever handle on two standoffs
        for zz in (hz - hl / 2 + 0.022, hz + hl / 2 - 0.022):
            cyl(0.008, 0.03, (hx, yd - 0.015, zz), 'chrome', 8, rot=(math.pi / 2, 0, 0))
        bx(hx - 0.013, hx + 0.013, yd - 0.042, yd - 0.028, hz - hl / 2, hz + hl / 2, 'chrome', 0.006, seg=2)
        bx(hx - 0.0055, hx + 0.0055, yd - 0.0435, yd - 0.041, hz - hl / 2 + 0.02, hz + hl / 2 - 0.02, 'black', 0.001)
    for zz in (1.411, 1.0075, 0.104):                                              # chrome hinges down the left
        bx(x0 + 0.01, x0 + 0.07, yf - 0.05, yf - 0.006, zz - 0.006, zz + 0.006, 'chrome', 0.003)
    bx(x0 + 0.06, x0 + 0.2, yf - 0.051, yf - 0.047, 1.33, 1.352, 'chrome', 0.002)   # the badge on the freezer door
    for z in (0.14, 1.32):                                                         # the condenser grid on the back
        bx(-0.27, 0.27, 0.3, 0.326, z - 0.01, z + 0.01, 'iron', 0.002)
    for i in range(7):
        bar((-0.24 + i * 0.08, 0.315, 0.15), (-0.24 + i * 0.08, 0.315, 1.31), 0.004, 'iron', 6)
    for i in range(12):
        bar((-0.265, 0.322, 0.2 + i * 0.1), (0.265, 0.322, 0.2 + i * 0.1), 0.003, 'iron', 6)


def mk_register():
    W, D = 0.30, 0.32
    bx(-W / 2 - 0.01, W / 2 + 0.01, -D / 2 - 0.01, D / 2 + 0.01, 0, 0.014, 'wood_dark', 0.004, seg=2)  # plinth
    bx(-W / 2, W / 2, -D / 2, D / 2, 0.014, 0.1, 'wood_case', 0.004)                                  # the till-drawer cabinet
    bx(-W / 2 + 0.012, W / 2 - 0.012, -D / 2 - 0.006, -D / 2 + 0.001, 0.022, 0.092, 'reg_brass', 0.003, seg=2)  # the drawer front
    bx(-W / 2 + 0.026, W / 2 - 0.026, -D / 2 - 0.009, -D / 2 - 0.005, 0.034, 0.08, 'reg_brass', 0.002)     # its raised field
    cyl(0.011, 0.012, (0, -D / 2 - 0.014, 0.057), 'reg_brass', 12, rot=(math.pi / 2, 0, 0), r2=0.007)      # the knob
    bx(0.07, 0.077, -D / 2 - 0.0098, -D / 2 - 0.0088, 0.05, 0.064, 'black', 0)                        # the keyhole
    # the brass casing: a sloped key bank on the keeper's side, a flat top behind it
    y0, z0, y1, z1 = -D / 2 + 0.005, 0.13, 0.02, 0.25
    prism([(-D / 2 + 0.005, 0.1), (D / 2 - 0.005, 0.1), (D / 2 - 0.005, z1), (y1, z1), (y0, z0)], W - 0.004, (0, 0, 0), 'reg_brass', 'x')
    for sx in (-1, 1):                                                             # cast side plates with a medallion
        prism([(-D / 2 + 0.002, 0.098), (D / 2 - 0.002, 0.098), (D / 2 - 0.002, z1 + 0.004), (y1 - 0.002, z1 + 0.004), (y0 - 0.003, z0 + 0.002)], 0.006, (sx * (W / 2 - 0.001), 0, 0), 'reg_brass', 'x')
        cyl(0.036, 0.004, (sx * (W / 2 + 0.003), 0.04, 0.17), 'reg_brass', 16, rot=(0, math.pi / 2, 0))
        cyl(0.024, 0.006, (sx * (W / 2 + 0.004), 0.04, 0.17), 'wood_dark', 14, rot=(0, math.pi / 2, 0))
    L = math.hypot(y1 - y0, z1 - z0); uy, uz = (y1 - y0) / L, (z1 - z0) / L; ang = math.atan2(z1 - z0, y1 - y0)
    for c, x in enumerate((-0.09, -0.03, 0.03, 0.09)):                             # four slotted columns of six keys
        box(0.007, L - 0.02, 0.002, (x, (y0 + y1) / 2 - uz * 0.0004, (z0 + z1) / 2 + uy * 0.0004), 'black', 0, rot=(ang, 0, 0))
        for r in range(6):
            t = 0.024 + r * 0.033
            ky, kz = y0 + uy * t, z0 + uz * t
            top = kz + (0.016 if (c, r) != (2, 1) else 0.008)                      # (one key left pressed down)
            cyl(0.0028, top - kz + 0.006, (x, ky, (kz - 0.006 + top) / 2), 'chrome', 6)
            cyl(0.0125, 0.004, (x, ky, top + 0.002), 'black', 12)                  # the black rim
            cyl(0.0102, 0.004, (x, ky, top + 0.005), 'keycap', 12)                 # the celluloid cap
    # the flag window on top: walls, a roof with a crown, a dark well with the number tabs standing in it, both ways
    bx(-0.13, 0.13, 0.03, 0.15, z1, z1 + 0.006, 'reg_brass', 0.002)
    for xa, xb in ((-0.13, -0.11), (0.11, 0.13)):
        bx(xa, xb, 0.03, 0.15, z1, 0.33, 'reg_brass', 0.003)
    bx(-0.13, 0.13, 0.03, 0.15, 0.31, 0.33, 'reg_brass', 0.003)
    bx(-0.138, 0.138, 0.024, 0.156, 0.33, 0.342, 'reg_brass', 0.004, seg=2)
    cyl(0.012, 0.012, (0, 0.09, 0.348), 'reg_brass', 12, r2=0.004)                       # the finial
    for ya, yb in ((0.03, 0.04), (0.14, 0.15)):
        bx(-0.11, 0.11, ya, yb, z1, 0.264, 'reg_brass', 0.002)                          # the window sills
    bx(-0.11, 0.11, 0.086, 0.094, z1, 0.31, 'black', 0)                             # the well's middle wall
    for side, (ya, yb) in ((-1, (0.05, 0.054)), (1, (0.126, 0.13))):
        for k, xk in enumerate((-0.066, -0.022, 0.022, 0.066)):
            zk = 0.271 + (0.004 if k == 0 else 0.0)
            cyl(0.0018, zk - z1 + 0.002, (xk, (ya + yb) / 2, (z1 + zk) / 2), 'chrome', 6)
            o = bx(xk - 0.015, xk + 0.015, ya, yb, zk, zk + 0.03, 'reg_flags', 0)
            def fn(co, n, k=k, xk=xk, zk=zk, side=side):
                if abs(n.y) > 0.5 and n.y * side > 0:                          # the face looking out of the window
                    u = (co.x - (xk - 0.015)) / 0.03 if side < 0 else ((xk + 0.015) - co.x) / 0.03
                    return ((k if side < 0 else 3 - k) + min(0.999, max(0.0, u))) / 4, (co.z - zk) / 0.03
                return (k + 0.5) / 4, 0.95
            uv_fn(o, fn)
    # the crank on the right
    cyl(0.018, 0.012, (W / 2 + 0.008, -0.055, 0.15), 'reg_brass', 12, rot=(0, math.pi / 2, 0))
    bar((W / 2 + 0.016, -0.055, 0.15), (W / 2 + 0.016, -0.115, 0.118), 0.005, 'iron', 6)
    cyl(0.009, 0.03, (W / 2 + 0.031, -0.115, 0.118), 'wood_dark', 8, rot=(0, math.pi / 2, 0))


globals()[what]()
finish(parts, out, smooth=False)
