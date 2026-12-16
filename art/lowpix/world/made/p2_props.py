"""Map pass 2: our own models for what was still squeezed into an old voxel box or a stretched stand-in (hand-painted
photo-bashed pixel-art tiles from mk_tex/, painted by mk_paint.py / mk_paint2.py; one baked atlas per model through
mk_fixtures2.bake_atlas). Front = Blender -y = glTF / game +z. Sizes in metres (w x h x d).
    tools/blender.sh art/lowpix/world/made/p2_props.py -- <out.glb> <name>
room_shelf_showa 0.91 x 0.91 x 0.27 room 102's cubby shelf: a Showa varnished-cedar open shelf of three by three cubbies
                 (cubby centres at x -0.295 / 0 / 0.295, board tops at 0.035 / 0.335 / 0.635, the top at 0.91), a top
                 board with a rounded nosing proud of the carcass, vertical-grain sides and dividers, a recessed kick
                 strip, a back of dark tongue-and-groove boards, iron nail heads at the joints
gk_workbench     1.25 x 0.8 x 0.56  Grandpa's workbench: a top of three thick oiled planks (top at 0.8), square legs, aprons
                 deep enough to clear the tool chest under it (0.66), low end stretchers, a drawer with a brass pull, a
                 green cast-iron bench vice on the front-left with its screw, guide rods and tommy bar
car_stop_post    0.16 x 0.86 x 0.16 a removable car-stop pole (ポール型車止め) for a narrow park exit: a white enamelled steel
                 pole with two red reflective bands and a domed cap with a chain eye, in a square iron ground plate
kitchen_unit     1.9 x 1.17 x 0.62  the flats' sink unit (was r6_props.py's, same parts and sizes): cream-painted cupboards
                 with framed doors and bar handles on a black plinth, now a real Showa nagashi top: hairline-brushed
                 stainless with dried water spots (mk_tex/nagashi.png, p2_paint.py; its own metal material), the pressed
                 basin, the splash upstand, a chrome tap with its red handle"""
import bpy, sys, os, math, random
H = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, H)
import mk_fixtures as F
from mk_fixtures import bx, box, cyl, lathe, bar
import mk_fixtures2 as F2  # (bake_atlas; its own build runs only as __main__)
from common import finish
out, what = sys.argv[-2], sys.argv[-1]
random.seed(2026)


def room_shelf_showa():
    W, Ht, D = 0.91, 0.91, 0.27
    xo, yf, yb = W / 2, -D / 2, D / 2
    ts, tb, td = 0.022, 0.018, 0.018                       # side, board, divider thickness
    xi = xo - ts
    # the top: proud of the carcass at the front and the sides, its front and side edges rounded (two bevel segments)
    bx(-xo - 0.006, xo + 0.006, yf - 0.008, yb, Ht - 0.024, Ht, 'wood_case', 0.007, seg=2)
    for sx in (-1, 1):
        bx(sx * xi if sx > 0 else -xo, xo if sx > 0 else -xi, yf, yb, 0.0, Ht - 0.024, 'wood_case_v', 0.003)
    # the kick strip (recessed) and the bottom board on it; the two shelves
    bx(-xi, xi, yf + 0.018, yf + 0.034, 0.0, 0.017, 'wood_dark', 0.002)
    for z in (0.035, 0.335, 0.635):
        bx(-xi, xi, yf + 0.003, yb - 0.012, z - tb, z, 'wood_case', 0.0025, off=(z * 3.1, z * 1.7))
    # the dividers in each tier (cubbies 0.277 wide: centres at -0.295 / 0 / 0.295)
    cw = (2 * xi - 2 * td) / 3
    for x in (-xi + cw + td / 2, xi - cw - td / 2):
        for z0, z1 in ((0.035, 0.335 - tb), (0.335, 0.635 - tb), (0.635, Ht - 0.024)):
            bx(x - td / 2, x + td / 2, yf + 0.003, yb - 0.012, z0, z1, 'wood_case_v', 0.002, off=(x * 2.3 + z0, z0 * 1.3))
    # the back: six dark tongue-and-groove boards with their V joints
    n = 6; bw = 2 * xi / n
    for i in range(n):
        x0 = -xi + i * bw
        bx(x0 + 0.0012, x0 + bw - 0.0012, yb - 0.012, yb - 0.002, 0.017, Ht - 0.024, 'wood_dark', 0.0015, off=(i * 0.37, 0))
    # iron nail heads where the boards are nailed through the sides (two a board, both sides)
    for sx in (-1, 1):
        for z in (0.026, 0.326, 0.626, Ht - 0.012):
            for y in (yf + 0.05, yb - 0.06):
                cyl(0.0032, 0.0016, (sx * (xo + 0.0004), y, z), 'iron', 6, rot=(0, math.pi / 2, 0))


def gk_workbench():
    W, Ht, D = 1.25, 0.8, 0.56
    xo, yf, yb = W / 2, -D / 2, D / 2
    # the top: three thick planks, oiled and scarred, a hair apart
    edges = (yf, yf + 0.19, yf + 0.375, yb)
    for i in range(3):
        bx(-xo, xo, edges[i] + (0.0012 if i else 0), edges[i + 1] - (0.0012 if i < 2 else 0), Ht - 0.05, Ht, 'wood_top', 0.004, seg=2, off=(i * 0.41, i * 0.23))
    # the legs, the aprons, the low end stretchers
    lx, ly, L = xo - 0.075, D / 2 - 0.065, 0.07
    for sx in (-1, 1):
        for sy in (-1, 1):
            bx(sx * lx - L / 2, sx * lx + L / 2, sy * ly - L / 2, sy * ly + L / 2, 0.0, Ht - 0.05, 'oak', 0.004, off=(sx * 0.3 + sy * 0.11, 0))
    for sy in (-1, 1):
        bx(-lx + L / 2, lx - L / 2, sy * ly - 0.011, sy * ly + 0.011, 0.66, Ht - 0.05, 'oak', 0.003)
    for sx in (-1, 1):
        bx(sx * lx - 0.011, sx * lx + 0.011, -ly + L / 2, ly - L / 2, 0.66, Ht - 0.05, 'oak', 0.003)
        bx(sx * lx - 0.016, sx * lx + 0.016, -ly + L / 2, ly - L / 2, 0.09, 0.14, 'oak', 0.003)
    # a drawer at the right end of the front apron (proud of it), a brass pull
    dx0, dx1 = 0.12, 0.5
    bx(dx0, dx1, -ly - 0.016, -ly - 0.011, 0.672, 0.738, 'wood_case', 0.003)
    bar(((dx0 + dx1) / 2 - 0.045, -ly - 0.03, 0.705), ((dx0 + dx1) / 2 + 0.045, -ly - 0.03, 0.705), 0.005, 'brass', 6)
    for sx in (-1, 1): bar(((dx0 + dx1) / 2 + sx * 0.04, -ly - 0.016, 0.705), ((dx0 + dx1) / 2 + sx * 0.04, -ly - 0.03, 0.705), 0.004, 'brass', 6)
    # the bench vice, bolted under the top's front-left: the fixed jaw, the sliding jaw a little open, its screw, the two
    # guide rods and the tommy bar through the screw's head
    vx = -xo + 0.2
    bx(vx - 0.09, vx + 0.09, yf + 0.005, yf + 0.09, Ht - 0.15, Ht - 0.05, 'rack_green', 0.006)       # the body under the top
    bx(vx - 0.09, vx + 0.09, yf - 0.012, yf + 0.005, Ht - 0.15, Ht + 0.006, 'rack_green', 0.004)     # the fixed jaw
    bx(vx - 0.09, vx + 0.09, yf - 0.072, yf - 0.042, Ht - 0.15, Ht + 0.006, 'rack_green', 0.004)     # the sliding jaw
    for x in (vx - 0.06, vx + 0.06): bar((x, yf - 0.042, Ht - 0.12), (x, yf + 0.08, Ht - 0.12), 0.007, 'chrome', 8)
    bar((vx, yf - 0.1, Ht - 0.095), (vx, yf + 0.08, Ht - 0.095), 0.0085, 'iron', 8)                  # the screw
    cyl(0.017, 0.028, (vx, yf - 0.086, Ht - 0.095), 'rack_green', 12, rot=(math.pi / 2, 0, 0))      # its boss
    bar((vx - 0.13, yf - 0.092, Ht - 0.095), (vx + 0.11, yf - 0.092, Ht - 0.095), 0.0055, 'chrome', 8)  # the tommy bar
    for x in (vx - 0.135, vx + 0.115): cyl(0.009, 0.014, (x, yf - 0.092, Ht - 0.095), 'chrome', 8, rot=(0, math.pi / 2, 0))
    for x in (vx - 0.075, vx + 0.075): cyl(0.007, 0.004, (x, yf + 0.06, Ht + 0.002), 'iron', 8)         # the bolt heads on the top


def car_stop_post():
    # the iron ground plate the pole's sleeve is set in (worn bright where feet go), its lock lid
    bx(-0.08, 0.08, -0.08, 0.08, 0.0, 0.012, 'iron', 0.003)
    bx(-0.025, 0.025, -0.065, -0.047, 0.012, 0.016, 'iron', 0.001)
    # the pole, its two red reflective bands, the cap and the chain eye
    r = 0.038
    lathe([(0.0, 0.012), (r + 0.004, 0.012), (r + 0.004, 0.03), (r, 0.034), (r, 0.82), (r * 0.96, 0.836), (r * 0.78, 0.85), (r * 0.42, 0.858), (0.0, 0.861)], 16, (0, 0, 0), 'enamel_white')
    for z in (0.64, 0.74): cyl(r + 0.0012, 0.05, (0, 0, z), 'enamel_red', 16)
    bar((-0.012, 0, 0.868), (0.012, 0, 0.868), 0.004, 'chrome', 6)
    for sx in (-1, 1): bar((sx * 0.012, 0, 0.868), (sx * 0.01, 0, 0.852), 0.004, 'chrome', 6)


def door_panel(w, h, loc, m='cupboard', handle='chrome', hx=0.0):
    """A cupboard door: a frame round a recessed panel, a bar handle (as r6_props.py's)."""
    x, y, z = loc
    box(w, 0.018, h, (x, y, z), m, 0.004)
    box(w - 0.08, 0.01, h - 0.08, (x, y - 0.006, z), m, 0.006)
    if handle: bar((x + hx - 0.05, y - 0.03, z + h / 2 - 0.08), (x + hx + 0.05, y - 0.03, z + h / 2 - 0.08), 0.007, handle, 6)


def kitchen_unit():
    w, h, d = 1.9, 0.82, 0.6
    box(w, d - 0.02, h - 0.1, (0, 0.01, 0.1 + (h - 0.1) / 2), 'cupboard', 0.004)
    box(w - 0.04, d - 0.08, 0.1, (0, 0.04, 0.05), 'black', 0.003)
    for i in range(4): door_panel(0.46, 0.68, (-w / 2 + 0.24 + i * 0.474, -d / 2 + 0.005, 0.12 + 0.36), hx=(0.15 if i % 2 else -0.15))
    t = 0.04  # the stainless top round the sink (a frame of four pieces), the basin, the tap
    sx0, sx1 = -0.65, -0.15
    box(sx0 + w / 2, d + 0.02, t, ((-w / 2 + sx0) / 2, 0, h + t / 2), 'nagashi', 0.005)
    box(w / 2 - sx1, d + 0.02, t, ((sx1 + w / 2) / 2, 0, h + t / 2), 'nagashi', 0.005)
    box(sx1 - sx0, 0.14, t, ((sx0 + sx1) / 2, -d / 2 + 0.06, h + t / 2), 'nagashi', 0.005)
    box(sx1 - sx0, 0.12, t, ((sx0 + sx1) / 2, d / 2 - 0.05, h + t / 2), 'nagashi', 0.005)
    box(sx1 - sx0 - 0.01, 0.37, 0.16, ((sx0 + sx1) / 2, 0.0, h - 0.06), 'nagashi', 0.01)
    box(sx1 - sx0 - 0.03, 0.34, 0.01, ((sx0 + sx1) / 2, 0.0, h + 0.025), 'nagashi', 0.002, off=(0.37, 0.21))  # the basin floor
    cyl(0.03, 0.004, ((sx0 + sx1) / 2 + 0.12, 0.07, h + 0.031), 'chrome', 12)                                    # its drain
    box(w, 0.02, 0.12, (0, d / 2 + 0.0, h + t + 0.06), 'nagashi', 0.004)  # splash upstand
    cyl(0.018, 0.04, (-0.4, d / 2 - 0.06, h + t + 0.02), 'chrome', 10)
    bar((-0.4, d / 2 - 0.06, h + t + 0.04), (-0.4, d / 2 - 0.06, h + t + 0.3), 0.012, 'chrome', 8)
    bar((-0.4, d / 2 - 0.06, h + t + 0.3), (-0.4, d / 2 - 0.25, h + t + 0.26), 0.01, 'chrome', 8)
    box(0.07, 0.03, 0.02, (-0.4, d / 2 - 0.06, h + t + 0.2), 'enamel_red', 0.004)


ATLAS = {'room_shelf_showa': ((), 330), 'gk_workbench': (('chrome',), 420), 'car_stop_post': (('chrome',), 640), 'kitchen_unit': (('nagashi', 'chrome'), 220)}

if __name__ == '__main__':
    globals()[what]()
    if what in ATLAS and '--no-atlas' not in sys.argv: F2.bake_atlas(what, *ATLAS[what])
    finish(F.parts, out, smooth=False)
