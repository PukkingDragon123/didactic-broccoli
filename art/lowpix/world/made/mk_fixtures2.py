"""Mikawa-ya's second set of fixtures, modelled to size (our own models; hand-painted pixel-art textures in mk_tex/ by
mk_paint.py and mk_paint2.py; shipped `direct` through tools/lowpix-world.mjs). Front = Blender -y = game +z, metres
(w x h x d). The heights the stock stands on are kept in src/world/CornerShop.js.
    tools/blender.sh art/lowpix/world/made/mk_fixtures2.py -- <out.glb> <name>
mk_drink_fridge 0.9 x 1.95 x 0.62  an upright glass-door drinks cooler (Showa cream enamel): a lit header with the maker's
                name, a chrome-framed door (glass from the game) on two hinges with a long handle and a lock, the gasket, a
                cold white interior with four wire shelves (tops at 0.2 / 0.55 / 0.9 / 1.25) and their price rails, the
                tube's diffuser, a louvred compressor grille, a kick plate and chrome feet
mk_mag_rack     1.1 x 0.95 x 0.48  a stepped oak magazine stand: three flat tiers (0.42 / 0.62 / 0.82) with front lips, stepped
                side cheeks, a back board, a plinth
mk_news_rack    0.52 x 0.98 x 0.4  a green-painted steel newspaper rack: tubular legs, two trays with rails (0.45 / 0.75) and a
                top tray (0.96), a cross brace, rubber feet
mk_pegboard     0.72 x 0.92 x 0.14 a pegboard in a wooden frame with 12 chrome peg hooks (rows at 0.21 / 0.48 / 0.75), each
                with its little label plate
mk_shop_basket  0.46 x 0.22 x 0.33 a red plastic shopping basket: tapered moulded walls with slots, a thick rim, a ribbed
                floor, two folded wire handles (mk_shop_basket_b: blue; mk_basket_stack: four nested, 0.34 high)
mk_oden         0.56 x 0.98 x 0.42 an oden pot on its stand: a stainless steel stand with a shelf, a rectangular pot split into
                four wells, the simmering broth with daikon, eggs, konnyaku and chikuwa, the lid leaning at the back, a ladle
                and a tray of skewers
mk_ice_chest    1.2 x 0.88 x 0.66  an ice-cream chest freezer (Showa white enamel): a rounded tub with rolled top and bottom
                edges, a frosted well with the ices heaped in it, two sliding glass lids on chrome rails (one pushed over
                the other; the glass is the game's), the maker's enamel panel on both long sides, a louvred end grille, the
                thermostat, a kick plinth on castors, the cord
mk_door_mat     1.2 x 0.02 x 0.55  a coir door mat on a rubber back with rounded corners, one corner curling up
mk_kuji_stand   0.66 x 1.75 x 0.45 the kuji stand out front: a panelled cabinet with a drawer, an oak counter, the prize
                board leaning on its easel, two posts carrying the enamel header and a rail of prizes hanging under it, a
                coin tin and the pulled tabs on the counter
mk_umbrella_stand 0.32 x 0.55 x 0.32 the galvanised umbrella stand by the door: a tapered tin drum with a rolled foot, two
                pressed hoops and a rolled rim painted green, dented, rusting at the foot and the hoops, two drop handles
                on riveted lugs (the umbrellas in it are loose props: mk_umbrella_a / _b)
mk_umbrella_a   0.07 x 0.79 x 0.07 a furled long umbrella: eight pleated gores wrapped a little spirally round the shaft and
                buttoned with a strap, a steel ferrule, the top notch, a bent cane J-handle (_a navy, _b wine)"""
import bpy, sys, os, math, random
H = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, H)
import mk_fixtures as F
from mk_fixtures import bx, box, cyl, lathe, prism, bar, uv_fn, price_rail
from common import finish
out, what = sys.argv[-2], sys.argv[-1]
random.seed(1964)


def mk_drink_fridge():
    W, D, Ht = 0.9, 0.6, 1.95
    xo, yf, yb = W / 2, -D / 2, D / 2
    # the carcass: sides, top, back, the base with its grille and kick plate
    for sx in (-1, 1):
        x = sx * (xo - 0.02)
        bx(x - 0.02, x + 0.02, yf, yb, 0.05, Ht, 'steel_cream', 0.01, seg=2)
        for y in (yf + 0.06, yb - 0.06): cyl(0.02, 0.05, (sx * (xo - 0.06), y, 0.025), 'chrome', 10)  # feet
    xi = xo - 0.04
    bx(-xi, xi, yb - 0.03, yb, 0.05, Ht, 'steel_cream', 0.004)                     # back
    bx(-xi, xi, yf + 0.02, yb - 0.03, 0.05, 0.16, 'steel_dark', 0.003)             # base box
    o = bx(-xi + 0.02, xi - 0.02, yf + 0.012, yf + 0.024, 0.06, 0.15, 'grille', 0.002)   # the louvred grille
    bx(-xi, xi, yf + 0.0, yf + 0.03, 0.05, 0.065, 'stainless', 0.003)              # the kick plate
    # the cold interior: liner, floor, the four wire shelves with their front bars and price rails
    bx(-xi, xi, yb - 0.05, yb - 0.03, 0.16, 1.7, 'cold_back')
    for sx in (-1, 1): bx(sx * xi - 0.01 * (sx > 0), sx * xi + 0.01 * (sx < 0), yf + 0.04, yb - 0.03, 0.16, 1.7, 'cold_back')
    bx(-xi, xi, yf + 0.04, yb - 0.03, 0.16, 0.2, 'cold_back', 0.003)               # the floor (top at 0.2)
    for i, Z in enumerate((0.55, 0.9, 1.25)):
        bx(-xi + 0.01, xi - 0.01, yf + 0.06, yb - 0.06, Z - 0.012, Z, 'chrome', 0.002)
        bar((-xi + 0.01, yf + 0.06, Z + 0.02), (xi - 0.01, yf + 0.06, Z + 0.02), 0.0035, 'chrome', 8)   # the front fence wire
        for x in (-xi + 0.08, 0.0, xi - 0.08): bar((x, yf + 0.06, Z), (x, yf + 0.06, Z + 0.02), 0.003, 'chrome', 6)
        price_rail(-xi + 0.012, xi - 0.012, yf + 0.055, Z - 0.04, Z - 0.012, 0.1 + i * 0.27)
        for sx in (-1, 1): bx(sx * (xi - 0.015) - 0.005, sx * (xi - 0.015) + 0.005, yf + 0.06, yb - 0.06, Z - 0.03, Z - 0.012, 'chrome', 0.002)  # side ledges
    price_rail(-xi + 0.012, xi - 0.012, yf + 0.034, 0.165, 0.195, 0.8)
    # the light: a diffuser under the top, the header box over the door
    bx(-xi + 0.03, xi - 0.03, yf + 0.06, yb - 0.1, 1.66, 1.7, 'paper', 0.003)
    bx(-xi, xi, yf, yb - 0.03, 1.7, Ht, 'steel_cream', 0.006, seg=2)
    sw = 0.38                                                                       # the sign face keeps the art's 4:1
    o = bx(-sw, sw, yf - 0.008, yf + 0.002, 1.73, 1.92, 'fridge_sign', 0.002)
    uv_fn(o, lambda c, n: ((c.x + sw) / (2 * sw), (c.z - 1.73) / 0.19) if n.y < -0.5 else (0.5, 0.97))
    for z in (1.722, 1.928): bx(-sw - 0.012, sw + 0.012, yf - 0.011, yf + 0.002, z - 0.006, z + 0.006, 'chrome', 0.002)
    for x in (-sw - 0.006, sw + 0.006): bx(x - 0.006, x + 0.006, yf - 0.011, yf + 0.002, 1.716, 1.934, 'chrome', 0.002)
    # the door: a chrome frame round the glass (from the game), the gasket behind it, hinges, the handle and the lock
    yd0, yd1 = yf - 0.04, yf - 0.002
    z0, z1, x0, x1 = 0.17, 1.69, -xo + 0.005, xo - 0.005
    fw = 0.05
    for a, b, c, d in ((x0, x1, z0, z0 + fw + 0.03), (x0, x1, z1 - fw, z1), (x0, x0 + fw, z0, z1), (x1 - fw, x1, z0, z1)):
        bx(a, b, yd0, yd1, c, d, 'chrome', 0.006, seg=2)
    for a, b, c, d in ((x0 + fw, x1 - fw, z0 + fw + 0.02, z0 + fw + 0.03), (x0 + fw, x1 - fw, z1 - fw - 0.01, z1 - fw),
                       (x0 + fw - 0.01, x0 + fw, z0 + fw + 0.02, z1 - fw), (x1 - fw, x1 - fw + 0.01, z0 + fw + 0.02, z1 - fw)):
        bx(a, b, yd0 + 0.004, yd1 - 0.004, c, d, 'gasket', 0.0)
    for a, b, c, d in ((x0, x1, z0, z0 + 0.02), (x0, x1, z1 - 0.02, z1), (x0, x0 + 0.02, z0, z1), (x1 - 0.02, x1, z0, z1)):
        bx(a, b, yd1, yf, c, d, 'gasket', 0.002)                                                       # the door seal
    for z in (z0 + 0.12, z1 - 0.12): cyl(0.009, 0.08, (x0 - 0.004, yd0 + 0.01, z), 'chrome', 8)     # hinges (left)
    hx = x1 - 0.025
    bar((hx, yd0 - 0.035, 0.62), (hx, yd0 - 0.035, 1.24), 0.012, 'chrome', 10)                         # the handle
    for z in (0.66, 1.2): bar((hx, yd0, z), (hx, yd0 - 0.035, z), 0.008, 'chrome', 8)
    cyl(0.011, 0.012, (hx, yd0 - 0.004, 0.5), 'brass', 10, rot=(math.pi / 2, 0, 0))                    # the lock
    cyl(0.026, 0.006, (-xi + 0.09, yb - 0.053, 1.56), 'paper', 14, rot=(math.pi / 2, 0, 0))             # the thermometer
    cyl(0.03, 0.004, (-xi + 0.09, yb - 0.051, 1.56), 'chrome', 14, rot=(math.pi / 2, 0, 0))


def mk_mag_rack():
    W, D = 1.1, 0.48
    xo, yf, yb = W / 2, -D / 2, D / 2
    tiers = [(0.42, yf, yf + 0.16), (0.62, yf + 0.16, yf + 0.32), (0.82, yf + 0.32, yb - 0.02)]
    # the stepped cheeks: an L-stepped profile in (y, z) extruded 2 cm
    prof = [(yf, 0.0), (yb, 0.0), (yb, 0.95), (yf + 0.32, 0.95), (yf + 0.32, 0.72), (yf + 0.16, 0.72), (yf + 0.16, 0.5), (yf, 0.5)]
    for sx in (-1, 1): prism(prof, 0.02, (sx * (xo - 0.01), 0, 0), 'oak', 'x')
    bx(-xo + 0.02, xo - 0.02, yb - 0.02, yb, 0.06, 0.95, 'oak', 0.004)                   # back board
    bx(-xo + 0.02, xo - 0.02, yf + 0.02, yb - 0.02, 0.0, 0.06, 'wood_dark', 0.004)       # plinth
    for z, y0, y1 in tiers:
        bx(-xo + 0.02, xo - 0.02, y0, y1, z - 0.02, z, 'oak', 0.004, off=(z, 0))
        bx(-xo + 0.02, xo - 0.02, y0 - 0.012, y0, z - 0.06, z + 0.025, 'wood_dark', 0.004)  # the lip (2.5 cm up)
        if z == 0.42: bx(-xo + 0.02, xo - 0.02, y0, y1, 0.06, z - 0.02, 'wood_case_v', 0.003)          # the closed base
    for z, (zz, y0, y1) in zip((0.62, 0.82), tiers[1:]): bx(-xo + 0.02, xo - 0.02, y0, y0 + 0.012, 0.06, zz - 0.06, 'oak', 0.003)  # risers


def mk_news_rack():
    W, D = 0.52, 0.4
    xo, yo = W / 2, D / 2
    for sx in (-1, 1):            # the rubber feet first (the joined part keeps the first part's origin: keep it at 0)
        for sy in (-1, 1): cyl(0.016, 0.02, (sx * (xo - 0.02), sy * (yo - 0.02), 0.01), 'rubber', 8)
    for sx in (-1, 1):
        for sy in (-1, 1): bar((sx * (xo - 0.02), sy * (yo - 0.02), 0.02), (sx * (xo - 0.02), sy * (yo - 0.02), 0.98), 0.011, 'rack_green', 8)
    for z in (0.45, 0.75, 0.96):
        bx(-xo + 0.01, xo - 0.01, -yo + 0.01, yo - 0.01, z - 0.012, z, 'rack_green', 0.003)
        for sy in (-1, 1): bar((-xo + 0.02, sy * (yo - 0.01), z + 0.03), (xo - 0.02, sy * (yo - 0.01), z + 0.03), 0.005, 'rack_green', 6)   # rails
        for sx in (-1, 1): bar((sx * (xo - 0.01), -yo + 0.02, z + 0.03), (sx * (xo - 0.01), yo - 0.02, z + 0.03), 0.005, 'rack_green', 6)
        for sx in (-1, 1):
            for sy in (-1, 1): bar((sx * (xo - 0.02), sy * (yo - 0.01), z), (sx * (xo - 0.02), sy * (yo - 0.01), z + 0.03), 0.004, 'rack_green', 6)
    bar((-xo + 0.02, yo - 0.02, 0.12), (xo - 0.02, yo - 0.02, 0.42), 0.007, 'rack_green', 6)   # the cross brace at the back
    bar((xo - 0.02, yo - 0.02, 0.12), (-xo + 0.02, yo - 0.02, 0.42), 0.007, 'rack_green', 6)


def mk_pegboard():
    W, Ht = 0.72, 0.92
    xo = W / 2
    bx(-xo, xo, 0.0, 0.02, 0.0, Ht, 'wood_dark', 0.006, seg=2)                             # the frame (back)
    o = bx(-xo + 0.03, xo - 0.03, -0.006, 0.0, 0.03, Ht - 0.03, 'pegboard', 0.0)
    for a, b, c, d in ((-xo, xo, 0.0, 0.03), (-xo, xo, Ht - 0.03, Ht), (-xo, -xo + 0.03, 0.0, Ht), (xo - 0.03, xo, 0.0, Ht)):
        bx(a, b, -0.014, 0.0, c, d, 'wood_dark', 0.004)
    for z in (0.21, 0.48, 0.75):
        for i in range(4):
            x = -xo + 0.11 + i * (W - 0.22) / 3
            bar((x, -0.006, z), (x, -0.13, z + 0.012), 0.0028, 'chrome', 6)                # the peg, a little upturned
            bar((x, -0.13, z + 0.012), (x, -0.136, z + 0.026), 0.0028, 'chrome', 6)
            bx(x - 0.016, x + 0.016, -0.132, -0.128, z + 0.016, z + 0.034, 'paper', 0.001)    # its label plate
            cyl(0.006, 0.008, (x, -0.004, z), 'chrome', 8, rot=(math.pi / 2, 0, 0))           # the peg's foot plate


def mk_shop_basket(col='basket_red', rim='enamel_red'):
    Wt, Dt, Wb, Db, Ht = 0.46, 0.33, 0.4, 0.27, 0.22
    # the walls: a tapered tube, open top (inside and outside faces), the rim on top
    bm = __import__('bmesh').new()
    def ring(w, d, z): return [bm.verts.new(p) for p in ((-w / 2, -d / 2, z), (w / 2, -d / 2, z), (w / 2, d / 2, z), (-w / 2, d / 2, z))]
    t = 0.005
    out_b, out_t = ring(Wb, Db, 0.01), ring(Wt, Dt, Ht)
    in_b, in_t = ring(Wb - 2 * t, Db - 2 * t, 0.018), ring(Wt - 2 * t, Dt - 2 * t, Ht)
    for k in range(4):
        bm.faces.new((out_b[k], out_b[(k + 1) % 4], out_t[(k + 1) % 4], out_t[k]))
        bm.faces.new((in_b[(k + 1) % 4], in_b[k], in_t[k], in_t[(k + 1) % 4]))
    bm.faces.new(list(reversed(out_b))); bm.faces.new(in_b)
    F.xform(bm); F.uv_planar(bm)
    F.obj(bm, col)
    # the rim and a moulded band at mid height, the foot ring
    for (w, d, z0, z1) in ((Wt + 0.012, Dt + 0.012, Ht - 0.02, Ht), (Wb + 0.006, Db + 0.006, 0.0, 0.016)):
        for a, b, c, dd in ((-w / 2, w / 2, -d / 2, -d / 2 + 0.008), (-w / 2, w / 2, d / 2 - 0.008, d / 2), (-w / 2, -w / 2 + 0.008, -d / 2, d / 2), (w / 2 - 0.008, w / 2, -d / 2, d / 2)):
            bx(a, b, c, dd, z0, z1, rim, 0.003)
    # the two handles folded down outside the long sides: a wire bail with grips
    for sy in (-1, 1):
        y = sy * (Dt / 2 + 0.012)
        bar((-0.19, y, Ht - 0.01), (-0.17, y, Ht - 0.1), 0.004, 'chrome', 6)
        bar((0.19, y, Ht - 0.01), (0.17, y, Ht - 0.1), 0.004, 'chrome', 6)
        bar((-0.17, y, Ht - 0.1), (0.17, y, Ht - 0.1), 0.004, 'chrome', 6)
        bar((-0.08, y + sy * 0.004, Ht - 0.1), (0.08, y + sy * 0.004, Ht - 0.1), 0.009, 'black', 8)   # the grip


def mk_oden():
    W, D = 0.56, 0.42
    xo, yo = W / 2, D / 2
    # the stand: four square legs, a shelf, the top frame
    for sx in (-1, 1):
        for sy in (-1, 1): bx(sx * (xo - 0.02) - 0.015, sx * (xo - 0.02) + 0.015, sy * (yo - 0.02) - 0.015, sy * (yo - 0.02) + 0.015, 0.0, 0.76, 'stainless', 0.003)
    bx(-xo + 0.01, xo - 0.01, -yo + 0.01, yo - 0.01, 0.2, 0.215, 'stainless', 0.003)          # the shelf
    bx(-xo, xo, -yo, yo, 0.74, 0.76, 'stainless', 0.004)                                      # the top
    # the pot: a rectangular well (0.48 x 0.3 x 0.17), a rolled rim, four wells split by dividers, the broth
    px, py, z0, z1 = 0.24, 0.15, 0.76, 0.93
    for a, b, c, d in ((-px, px, -py, -py + 0.008), (-px, px, py - 0.008, py), (-px, -px + 0.008, -py, py), (px - 0.008, px, -py, py)):
        bx(a, b, c, d, z0, z1, 'stainless', 0.002)
    for a, b, c, d in ((-px - 0.01, px + 0.01, -py - 0.01, -py + 0.004), (-px - 0.01, px + 0.01, py - 0.004, py + 0.01), (-px - 0.01, -px + 0.004, -py, py), (px - 0.004, px + 0.01, -py, py)):
        bx(a, b, c, d, z1 - 0.012, z1 + 0.004, 'stainless', 0.004)                          # the rim
    bx(-px, px, -py, py, z0, z0 + 0.01, 'stainless', 0.0)
    zb = z1 - 0.035
    bx(-px + 0.008, px - 0.008, -py + 0.008, py - 0.008, zb - 0.004, zb, 'broth', 0.0)       # the broth surface
    bx(-0.004, 0.004, -py, py, zb - 0.02, z1 - 0.01, 'stainless', 0.0)                       # dividers
    bx(-px, px, -0.004, 0.004, zb - 0.02, z1 - 0.01, 'stainless', 0.0)
    # what simmers: daikon discs, eggs, konnyaku triangles, chikuwa tubes, half sunk in the broth
    for i in range(3):  # daikon (front left well)
        cyl(0.03, 0.026, (-0.17 + i * 0.055, -0.08 + (i % 2) * 0.03, zb + 0.004), 'daikon', 12, rot=(0.2 * (i - 1), 0.15, 0))
    for i in range(4):  # eggs (front right)
        lathe([(0.003, -0.019), (0.014, -0.014), (0.018, 0.0), (0.014, 0.016), (0.003, 0.022)], 10, (0.06 + (i % 2) * 0.05, -0.1 + (i // 2) * 0.05, zb + 0.004), 'oden_egg')
    for i in range(4):  # konnyaku (back left)
        prism([(-0.025, -0.012), (0.025, -0.012), (0.0, 0.03)], 0.018, (-0.17 + i * 0.04, 0.07 + (i % 2) * 0.02, zb + 0.004), 'konnyaku', 'y', rot=(1.2, 0, 0.4 * i))
    for i in range(3):  # chikuwa (back right)
        bar((0.04, 0.03 + i * 0.035, zb + 0.008), (0.2, 0.05 + i * 0.03, zb + 0.004), 0.011, 'chikuwa', 10)
    # the lid leaning against the back of the pot, a ladle across the rim, a tray of skewers and mustard on the shelf
    box(0.5, 0.008, 0.32, (0.0, py + 0.03, z1 + 0.1), 'stainless', 0.004, rot=(-0.35, 0, 0))
    bar((0.0, py + 0.03, z1 + 0.26), (0.0, py + 0.015, z1 + 0.29), 0.008, 'black', 8)        # the lid's knob
    bar((0.18, -0.04, z1 + 0.06), (0.3, -0.02, z1 + 0.012), 0.005, 'stainless', 6)          # the ladle's handle
    lathe([(0.0, -0.02), (0.03, -0.014), (0.036, 0.0)], 12, (0.14, -0.05, z1 - 0.01), 'stainless')
    bx(-0.2, 0.0, -0.12, 0.04, 0.215, 0.235, 'oak', 0.003)                                    # the skewer tray
    for i in range(8): bar((-0.19, -0.1 + i * 0.018, 0.24), (-0.01, -0.1 + i * 0.018, 0.24), 0.0018, 'pine', 4)
    lathe([(0.025, 0.0), (0.025, 0.07), (0.012, 0.09), (0.008, 0.1)], 10, (0.12, 0.0, 0.215), 'enamel_red')  # the mustard


def mk_shop_basket_b(): mk_shop_basket('basket_blue', 'basket_blue')


def mk_basket_stack():
    """Four baskets nested by the door (each 4 cm up the one below: the taper lets the walls clear the rim under them)."""
    for i, c in enumerate(('basket_red', 'basket_red', 'basket_blue', 'basket_red')):
        n0 = len(F.parts)
        mk_shop_basket(c, 'enamel_red' if c == 'basket_red' else 'basket_blue')
        for o in F.parts[n0:]: o.location.z += i * 0.04


# ================================================================== the ice-cream chest freezer
def rr_loop(w, d, r, n=4):
    """A rounded rectangle's outline (centred, w along x, d along y, corner radius r, n segments per corner), CCW."""
    pts = []
    for cx, cy, a0 in ((w / 2 - r, d / 2 - r, 0.0), (-w / 2 + r, d / 2 - r, 0.5 * math.pi), (-w / 2 + r, -d / 2 + r, math.pi), (w / 2 - r, -d / 2 + r, 1.5 * math.pi)):
        for k in range(n + 1):
            a = a0 + 0.5 * math.pi * k / n
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def shell(rings, m, cap_bottom=False, cap_top=False, uvs=1.0):
    """Loft a stack of rings [(w, d, r, z)] into a tube (faces outward when the rings run up a convex outline)."""
    bm = __import__('bmesh').new()
    L = [[bm.verts.new((x, y, z)) for x, y in rr_loop(w, d, r)] for w, d, r, z in rings]
    n = len(L[0])
    for a, b in zip(L, L[1:]):
        for k in range(n): bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    if cap_bottom: bm.faces.new(list(reversed(L[0])))
    if cap_top: bm.faces.new(L[-1])
    __import__('bmesh').ops.recalc_face_normals(bm, faces=bm.faces)
    F.uv_planar(bm, uvs)
    return F.obj(bm, m)


def mk_ice_chest():
    W, D, Ht = 1.2, 0.66, 0.86
    import bmesh
    # the plinth first (the joined part keeps the first part's origin: keep it at 0), castors at its corners
    bx(-W / 2 + 0.03, W / 2 - 0.03, -D / 2 + 0.03, D / 2 - 0.03, 0.03, 0.08, 'steel_dark', 0.006)
    for sx in (-1, 1):
        for sy in (-1, 1):
            cyl(0.022, 0.022, (sx * (W / 2 - 0.08), sy * (D / 2 - 0.08), 0.022), 'rubber', 10, rot=(math.pi / 2, 0, 0))
            bx(sx * (W / 2 - 0.08) - 0.018, sx * (W / 2 - 0.08) + 0.018, sy * (D / 2 - 0.08) - 0.018, sy * (D / 2 - 0.08) + 0.018, 0.036, 0.042, 'chrome', 0.002)
    # the cabinet: a rounded tub with rolled bottom and top edges, open on top; the top deck round the opening
    R = 0.06
    shell([(W - 0.03, D - 0.03, R - 0.015, 0.075), (W - 0.008, D - 0.008, R - 0.004, 0.09), (W, D, R, 0.11),
           (W, D, R, Ht - 0.05), (W - 0.008, D - 0.008, R - 0.004, Ht - 0.025), (W - 0.026, D - 0.026, R - 0.013, Ht - 0.008)], 'enamel_white', cap_bottom=True)
    # (the deck: a ring between the rolled edge and the well's mouth)
    bm = bmesh.new()
    o_ = [bm.verts.new((x, y, Ht - 0.008)) for x, y in rr_loop(W - 0.026, D - 0.026, R - 0.013)]
    i_ = [bm.verts.new((x, y, Ht - 0.008)) for x, y in rr_loop(W - 0.14, D - 0.14, 0.03)]
    n = len(o_)
    for k in range(n): bm.faces.new((o_[k], o_[(k + 1) % n], i_[(k + 1) % n], i_[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        if f.normal.z < 0: f.normal_flip()
    F.uv_planar(bm); F.obj(bm, 'enamel_white')
    # the well: frost-lined walls down to its floor at 0.5 (faces inward; kept full, the stock heaped to the lids)
    zf = 0.64
    o = shell([(W - 0.14, D - 0.14, 0.03, zf), (W - 0.14, D - 0.14, 0.03, Ht - 0.008)], 'frost')
    for p in o.data.polygons: p.flip()
    bx(-W / 2 + 0.07, W / 2 - 0.07, -D / 2 + 0.07, D / 2 - 0.07, zf - 0.02, zf, 'frost', 0.0)
    # the rails each side of the mouth, the lids' chrome frames (the near one pushed over the far one), their grips
    for sy in (-1, 1):
        bx(-W / 2 + 0.05, W / 2 - 0.05, sy * (D / 2 - 0.07) - 0.012, sy * (D / 2 - 0.07) + 0.012, Ht - 0.008, Ht + 0.004, 'chrome', 0.002)
    for sx in (-1, 1): bx(sx * (W / 2 - 0.07) - 0.012, sx * (W / 2 - 0.07) + 0.012, -D / 2 + 0.06, D / 2 - 0.06, Ht - 0.008, Ht + 0.004, 'chrome', 0.002)
    lids = [(0.0, 0.53, Ht + 0.006), (-0.25, 0.3, Ht + 0.024)]  # (x0, x1, z): the left lid slid right over the other one
    y0, y1 = -D / 2 + 0.065, D / 2 - 0.065
    for x0, x1, z in lids:
        for a, b, c, d in ((x0, x1, y0, y0 + 0.022), (x0, x1, y1 - 0.022, y1), (x0, x0 + 0.022, y0, y1), (x1 - 0.022, x1, y0, y1)):
            bx(a, b, c, d, z, z + 0.016, 'chrome', 0.003)
        bx(x1 - 0.06, x1 - 0.022, -0.06, 0.06, z + 0.016, z + 0.026, 'black', 0.003)        # the finger grip
    # the maker's enamel panel on both long sides, framed in chrome
    for sy in (-1, 1):
        y = sy * (D / 2)
        a, b = sorted((y - sy * 0.002, y + sy * 0.004))
        o = bx(-0.38, 0.38, a, b, 0.48, 0.67, 'ice_panel', 0.002)
        uv_fn(o, lambda c, n, sy=sy: (((c.x + 0.38) / 0.76) if sy < 0 else ((0.38 - c.x) / 0.76), (c.z - 0.48) / 0.19) if abs(n.y) > 0.5 else (0.5, 0.97))
        a, b = sorted((y - sy * 0.002, y + sy * 0.007))
        for z in (0.474, 0.676): bx(-0.388, 0.388, a, b, z - 0.006, z + 0.006, 'chrome', 0.002)
    # one end: the louvred compressor grille, the thermostat, the maker's badge; the cord out of the back
    bx(W / 2 - 0.004, W / 2 + 0.008, -0.2, 0.2, 0.14, 0.36, 'grille', 0.002)
    cyl(0.026, 0.02, (W / 2 + 0.008, 0.2, 0.66), 'chrome', 14, rot=(0, math.pi / 2, 0))
    cyl(0.016, 0.02, (W / 2 + 0.02, 0.2, 0.66), 'black', 10, rot=(0, math.pi / 2, 0))
    bar((W / 2 - 0.12, D / 2 + 0.004, 0.16), (W / 2 - 0.2, D / 2 + 0.06, 0.012), 0.005, 'black', 6)
    # the ices: square monaka sandwiches and paper cups, heaped two or three deep in the well (faces from ice_stock)
    rn = random.Random(7)
    def cell(i): u0 = (i % 4) * 0.25; v1 = 1 - (i // 4) * 0.5; return u0, v1 - 0.5, u0 + 0.25, v1
    def ice_box(x, y, z, a, i, tilt=(0.0, 0.0)):
        s, h = 0.085, 0.028
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0); bmesh.ops.scale(bm, vec=(s, s, h), verts=bm.verts)
        uv = bm.loops.layers.uv.verify(); u0, v0, u1, v1 = cell(i)
        for f in bm.faces:
            for l in f.loops:
                c = l.vert.co
                if f.normal.z > 0.5: l[uv].uv = (u0 + (c.x / s + 0.5) * (u1 - u0), v0 + (c.y / s + 0.5) * (v1 - v0))
                else: l[uv].uv = (u0 + 0.02, v1 - 0.02)
        F.xform(bm, (x, y, z), (tilt[0], tilt[1], a)); F.obj(bm, 'ice_stock')
    def ice_cup(x, y, z, i):
        r, h = 0.038, 0.05
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=10, radius1=r * 0.82, radius2=r, depth=h)
        uv = bm.loops.layers.uv.verify(); u0, v0, u1, v1 = cell(i)
        for f in bm.faces:
            for l in f.loops:
                c = l.vert.co
                if f.normal.z > 0.5: l[uv].uv = (u0 + (c.x / (2.4 * r) + 0.5) * (u1 - u0), v0 + (c.y / (2.4 * r) + 0.5) * (v1 - v0))
                else: l[uv].uv = (u0 + 0.03 + (math.atan2(c.y, c.x) / math.pi + 1) * 0.1, v1 - 0.03 - 0.02 * (c.z / h + 0.5))
        F.xform(bm, (x, y, z + h / 2)); F.obj(bm, 'ice_stock')
    xs = [-0.47 + k * 0.094 for k in range(11)]
    for j, y in enumerate((-0.19, -0.095, 0.0, 0.095, 0.19)):
        for k, x in enumerate(xs):
            i = rn.randrange(8)
            if (k + j) % 4 == 0: ice_cup(x + rn.uniform(-0.01, 0.01), y + rn.uniform(-0.01, 0.01), zf, i)
            else: ice_box(x + rn.uniform(-0.008, 0.008), y + rn.uniform(-0.008, 0.008), zf + 0.014, rn.uniform(-0.25, 0.25), i)
    for _ in range(34):  # the second layer, heaped toward the middle, tipped on the ones below
        x, y = rn.uniform(-0.44, 0.44), rn.uniform(-0.17, 0.17)
        ice_box(x, y, zf + 0.045 + rn.uniform(0.0, 0.02) + 0.03 * (1 - abs(x) / 0.5), rn.uniform(-3.1, 3.1), rn.randrange(8), (rn.uniform(-0.25, 0.25), rn.uniform(-0.25, 0.25)))


# ================================================================== the door mat
def mk_door_mat():
    import bmesh
    W, D = 1.2, 0.55
    def curl(o):  # the near right corner lifts a little where it has been kicked
        for v in o.data.vertices:
            d = max(0.0, (v.co.x - 0.36) / 0.24) * max(0.0, (-v.co.y - 0.1) / 0.175)
            v.co.z += 0.03 * d * d
    def slab(w, d, r, z0, z1, m, nx, ny, top_uv):
        bm = bmesh.new()
        ring = rr_loop(w, d, r, 3)
        # top as a grid clipped to the rounded outline: a fan from a grid would be messy, so: the outline + inner grid via
        # a triangle fill (beauty), then the sides
        top = [bm.verts.new((x, y, z1)) for x, y in ring]
        bot = [bm.verts.new((x, y, z0)) for x, y in ring]
        n = len(top)
        for k in range(n): bm.faces.new((bot[k], bot[(k + 1) % n], top[(k + 1) % n], top[k]))
        bm.faces.new(list(reversed(bot)))
        ft = bm.faces.new(top)
        # subdivide the top so it can bend: inset rings
        bmesh.ops.inset_region(bm, faces=[ft], thickness=0.06, depth=0.0)
        bmesh.ops.inset_region(bm, faces=[ft], thickness=0.06, depth=0.0)
        bmesh.ops.triangulate(bm, faces=[ft])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        uv = bm.loops.layers.uv.verify()
        for f in bm.faces:
            for l in f.loops:
                c = l.vert.co
                l[uv].uv = ((c.x / w + 0.5), (c.y / d + 0.5)) if (top_uv and f.normal.z > 0.5) else (c.x + c.z * 3, c.y + c.z * 3)
        return F.obj(bm, m)
    a = slab(W, D, 0.035, 0.0, 0.007, 'mat_rubber', 0, 0, False)
    b = slab(W - 0.06, D - 0.06, 0.02, 0.006, 0.018, 'coir', 0, 0, True)
    for o in (a, b): curl(o)


# ================================================================== the kuji stand
def mk_kuji_stand():
    import bmesh
    W, D = 0.62, 0.42
    xo, yf, yb = W / 2, -D / 2, D / 2
    bx(-xo + 0.02, xo - 0.02, yf + 0.03, yb - 0.02, 0.0, 0.06, 'wood_dark', 0.004)                 # the plinth
    bx(-xo, xo, yf, yb, 0.06, 0.78, 'wood_case', 0.004)                                            # the cabinet
    for a, b, c, d in ((-xo, xo, 0.06, 0.1), (-xo, xo, 0.74, 0.78), (-xo, -xo + 0.05, 0.06, 0.78), (xo - 0.05, xo, 0.06, 0.78), (-0.02, 0.02, 0.1, 0.56)):
        bx(a, b, yf - 0.012, yf, c, d, 'wood_dark', 0.003)                                          # stiles and rails
    bx(-xo + 0.05, xo - 0.05, yf - 0.014, yf, 0.56, 0.6, 'wood_dark', 0.003)
    bx(-xo + 0.06, xo - 0.06, yf - 0.02, yf, 0.61, 0.73, 'wood_case_v', 0.004)                     # the drawer front
    cyl(0.012, 0.02, (0.0, yf - 0.03, 0.67), 'brass', 10, rot=(math.pi / 2, 0, 0))
    bx(-xo - 0.02, xo + 0.02, yf - 0.03, yb + 0.01, 0.78, 0.81, 'oak', 0.005)                       # the counter
    # the prize board on its easel, leaning back at the rear of the counter
    t = 0.26
    ca, sa = math.cos(t), math.sin(t)
    by, bz = 0.06, 0.81
    o = box(0.52, 0.012, 0.52, (0.0, by + 0.26 * sa + 0.01, bz + 0.26 * ca + 0.02), 'oak', 0.003, rot=(-t, 0, 0))
    o = box(0.48, 0.004, 0.48, (0.0, by + 0.26 * sa + 0.002, bz + 0.26 * ca + 0.02), 'kuji_board', 0.0, rot=(-t, 0, 0))
    uv_fn(o, lambda c, n: ((c.x + 0.24) / 0.48, ((c.z - bz - 0.02) / ca - 0.02) / 0.48) if n.y < -0.5 else (0.5, 0.97))
    for x in (-0.2, 0.2): bar((x, 0.2, bz + 0.004), (x, by + 0.3 * sa + 0.014, bz + 0.02 + 0.3 * ca), 0.007, 'wood_dark', 6)  # the easel's back props
    bx(-0.27, 0.27, by - 0.025, by + 0.005, bz, bz + 0.025, 'oak', 0.003)                          # the ledge it stands on
    # the posts, the enamel header, the rail with the prizes hanging under it
    for sx in (-1, 1): bx(sx * (xo - 0.02) - 0.02, sx * (xo - 0.02) + 0.02, yb - 0.05, yb - 0.01, 0.81, 1.75, 'wood_dark', 0.004)
    o = bx(-xo, xo, yb - 0.065, yb - 0.05, 1.62, 1.74, 'kuji_sign', 0.002)
    uv_fn(o, lambda c, n: ((c.x + xo) / W, (c.z - 1.62) / 0.12) if n.y < -0.5 else (0.5, 0.97))
    for z in (1.616, 1.744): bx(-xo - 0.004, xo + 0.004, yb - 0.068, yb - 0.05, z - 0.004, z + 0.004, 'chrome', 0.002)
    bar((-xo + 0.01, yb - 0.08, 1.58), (xo - 0.01, yb - 0.08, 1.58), 0.005, 'chrome', 8)
    for i in range(4):
        x = -0.21 + i * 0.14
        bar((x, yb - 0.08, 1.58), (x, yb - 0.08, 1.555), 0.0025, 'chrome', 6)
        o = bx(x - 0.055, x + 0.055, yb - 0.086, yb - 0.074, 1.43, 1.55, 'kuji_prize', 0.002)
        uv_fn(o, lambda c, n, i=i, x=x: ((i * 128 + 4 + (c.x - x + 0.055) / 0.11 * 120) / 512, (c.z - 1.43) / 0.12) if abs(n.y) > 0.5 else ((i * 128 + 64) / 512, 0.3))
    # on the counter: the coin tin with its slot, and the tabs already pulled (curled paper)
    bx(-0.26, -0.14, yf + 0.01, yf + 0.11, 0.81, 0.88, 'enamel_red', 0.004)
    bx(-0.225, -0.175, yf + 0.055, yf + 0.065, 0.879, 0.882, 'black', 0.0)
    rn = random.Random(5)
    for k in range(7):
        box(0.034, 0.024, 0.002, (rn.uniform(0.02, 0.26), rn.uniform(yf + 0.02, yf + 0.13), 0.812 + k * 0.0005), 'paper', 0.0, rot=(rn.uniform(-0.2, 0.2), rn.uniform(-0.3, 0.3), rn.uniform(-3, 3)))


def smooth(o, deg=40):
    """Round parts shade smooth, their creases (rims, hoops, ends) stay sharp."""
    o.data.shade_smooth(); o.data.set_sharp_from_angle(angle=math.radians(deg))


def tube(path, r, m, n=8):
    """A round tube swept along a polyline (rings kept square to the path, the joints mitred), its ends capped."""
    import bmesh
    from mathutils import Vector
    P = [Vector(p) for p in path]
    T = []
    for i in range(len(P)):
        a = (P[i] - P[i - 1]).normalized() if i else None; b = (P[i + 1] - P[i]).normalized() if i < len(P) - 1 else None
        T.append(((a or b) + (b or a)).normalized())
    up = Vector((0, 0, 1)) if abs(T[0].z) < 0.9 else Vector((1, 0, 0))
    bm = bmesh.new(); rings = []; uv = []
    u = up
    for i, p in enumerate(P):
        t = T[i]; x = (u - t * u.dot(t)).normalized(); y = t.cross(x); u = x
        k = 1.0
        if 0 < i < len(P) - 1: k = 1.0 / max(0.5, math.cos(0.5 * (P[i] - P[i - 1]).normalized().angle(P[i + 1] - P[i], 0.0)))
        rings.append([bm.verts.new(p + (x * math.cos(2 * math.pi * j / n) + y * math.sin(2 * math.pi * j / n)) * r * k) for j in range(n)])
    L = [0.0]
    for i in range(1, len(P)): L.append(L[-1] + (P[i] - P[i - 1]).length)
    uvl = bm.loops.layers.uv.verify()
    for i, (a, b) in enumerate(zip(rings, rings[1:])):
        for j in range(n):
            f = bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
            for l, (uu, vv) in zip(f.loops, ((j, L[i]), (j + 1, L[i]), (j + 1, L[i + 1]), (j, L[i + 1]))): l[uvl].uv = (uu * 2 * math.pi * r / n, vv)
    for ring in (rings[0], rings[-1][::-1]):
        f = bm.faces.new(ring[::-1] if ring is rings[0] else ring)
        for l in f.loops: l[uvl].uv = (l.vert.co.x, l.vert.co.y)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return F.obj(bm, m)


def mk_umbrella_stand(n=40):
    """The galvanised umbrella stand: one lathed shell (outside, the rolled rim, inside, the floor), dented, the rim's
    faces in the green paint and the inside in the shadowed tin; two drop handles on riveted lugs."""
    R0, R1, Hh, T = 0.126, 0.142, 0.52, 0.006       # the radius at the foot and under the rim, the rim's height, the wall
    ro = lambda z: R0 + (R1 - R0) * z / Hh
    HOOPS = (0.13, 0.40)
    out = [(0.112, 0.0), (0.124, 0.002), (0.13, 0.008), (0.131, 0.016), (0.127, 0.024), (ro(0.034), 0.034)]   # the rolled foot
    zs = [0.06, 0.09]
    for zh in HOOPS: zs += [zh - 0.016, zh - 0.007, zh, zh + 0.007, zh + 0.016]
    zs += [0.2, 0.27, 0.33, 0.46, 0.5]
    zs = sorted(set(zs))
    bump = lambda z: max([0.0] + [0.006 * math.cos(math.pi / 2 * min(1.0, abs(z - zh) / 0.016)) ** 2 for zh in HOOPS if abs(z - zh) < 0.016])
    wall = [(ro(z) + bump(z), z) for z in zs]
    rim = [(R1 + 0.004, Hh - 0.004), (R1 + 0.01, Hh + 0.003), (R1 + 0.011, Hh + 0.012), (R1 + 0.006, Hh + 0.019),
           (R1 - 0.001, Hh + 0.02), (R1 - 0.006, Hh + 0.014), (R1 - T, Hh + 0.004)]
    inner = [(r - T, z) for r, z in reversed(wall)] + [(ro(0.05) - T, 0.05), (ro(0.034) - T - 0.002, 0.038)]
    prof = out + wall + rim + inner
    o = F.lathe(prof, n, (0, 0, 0), 'galv_tin', uvs=1.0 / (2 * math.pi * (R1 + 0.011)))
    o.data.materials.append(F.M('galv_paint')); o.data.materials.append(F.M('galv_in'))
    me = o.data
    for p in me.polygons:
        c = p.center; r = math.hypot(c.x, c.y)
        radial = (c.x / max(r, 1e-6), c.y / max(r, 1e-6))
        if c.z > Hh - 0.006 and r > R1 - T - 0.002: p.material_index = 1                    # the painted rim
        elif c.z > 0.03 and (p.normal.x * radial[0] + p.normal.y * radial[1] < -0.2 or (p.normal.z > 0.7 and r < R0)): p.material_index = 2  # inside
    # the dents: a kick low on the front, a knock on the side, a soft one under the rim at the back (wall and lining together)
    DENTS = [(-math.pi / 2 + 0.35, 0.16, 0.05, 0.007), (0.4, 0.3, 0.04, 0.005), (math.pi * 0.8, 0.44, 0.06, 0.004), (-math.pi / 2 - 0.6, 0.06, 0.03, 0.004)]
    for v in me.vertices:
        c = v.co; r = math.hypot(c.x, c.y)
        if r < 0.05: continue
        a = math.atan2(c.y, c.x); k = 0.0
        for a0, z0, rr, dd in DENTS:
            da = (a - a0 + math.pi) % (2 * math.pi) - math.pi
            dist = math.hypot(da * r, (c.z - z0) * 0.8)
            if dist < rr: k += dd * (0.5 + 0.5 * math.cos(math.pi * dist / rr))
        if k: s = (r - k) / r; c.x *= s; c.y *= s
    smooth(o, 38)
    # the drop handles (left and right): a riveted lug, a wire bail hanging flat against the drum
    for sx in (-1, 1):
        zl = 0.455; rl = ro(zl) + 0.0
        lug = F.box(0.008, 0.05, 0.034, (sx * (rl + 0.003), 0.0, zl), 'galv_paint', 0.002)
        for y in (-0.016, 0.016): F.cyl(0.0035, 0.004, (sx * (rl + 0.008), y, zl - 0.006), 'galv_tin', 8, rot=(0, math.pi / 2, 0))   # rivets
        w = rl + 0.011
        bail = tube([(sx * w, -0.022, zl + 0.004), (sx * (w + 0.002), -0.03, zl - 0.03), (sx * (w + 0.004), -0.03, zl - 0.06),
                     (sx * (w + 0.004), 0.03, zl - 0.06), (sx * (w + 0.002), 0.03, zl - 0.03), (sx * w, 0.022, zl + 0.004)], 0.0028, 'galv_paint', 6)


def mk_umbrella(cloth='umb_navy'):
    """A furled umbrella, the tip at the origin, up z: the gores pleated (the ribs out, the cloth tucked between) and
    wrapped a little spirally, the strap buttoned round it, a steel ferrule and top notch, a bent cane J-handle."""
    n = 16
    prof = [(0.0042, 0.05), (0.009, 0.066), (0.017, 0.11), (0.024, 0.18), (0.029, 0.26), (0.032, 0.34), (0.033, 0.42),
            (0.031, 0.48), (0.026, 0.54), (0.018, 0.6), (0.0105, 0.64), (0.0075, 0.655)]
    o = F.lathe(prof, n, (0, 0, 0), cloth, uvs=1.0)
    for i, v in enumerate(o.data.vertices):
        c = v.co; r = math.hypot(c.x, c.y)
        if r < 1e-5: continue
        a = math.atan2(c.y, c.x) + 1.1 * (c.z - 0.05)                                         # the wrap
        rr = r * (0.8 if (i % n) % 2 else 1.0) if 0.06 < c.z < 0.645 else r                 # the pleats
        c.x, c.y = rr * math.cos(a), rr * math.sin(a)
    smooth(o, 50)
    # the strap round the waist, its press stud
    F.lathe([(0.03, 0.395), (0.0342, 0.398), (0.0346, 0.418), (0.0305, 0.421)], n, (0, 0, 0), cloth, uvs=1.0)
    F.cyl(0.0042, 0.003, (0.0, -0.0358, 0.408), 'chrome', 8, rot=(math.pi / 2, 0, 0))
    # the ferrule (steel, a black rubber cap), the top notch and shaft, the cane J-handle
    F.cyl(0.0032, 0.052, (0, 0, 0.034), 'chrome', 8)
    F.cyl(0.0048, 0.012, (0, 0, 0.006), 'black', 8)
    F.cyl(0.0085, 0.014, (0, 0, 0.66), 'black', 10)
    F.cyl(0.0048, 0.05, (0, 0, 0.69), 'chrome', 8)
    path = [(0, 0, 0.712), (0, 0, 0.74)]
    R = 0.03
    for k in range(1, 10):
        a = math.pi * k / 9
        path.append((R - R * math.cos(a), 0, 0.74 + R * math.sin(a)))
    path.append((2 * R + 0.002, 0, 0.728))
    tube(path, 0.0085, 'wood_dark', 10)


def mk_umbrella_stand_set():
    """The stand with its umbrellas merged into one static model (the houses' porches, the garage, the tokoya, the home
    room): the drum a little coarser (32 sides) so the set stays a small prop; the umbrellas stand where the loose ones
    in Mikawa-ya's stand come to rest (CornerShop.js UMB: foot, lean, hook turn; game +z = Blender -y)."""
    from mathutils import Matrix, Vector
    mk_umbrella_stand(32)
    for cloth, fx, fz, lx, lz, tilt, hook in (('umb_navy', 0.035, 0.03, 0.55, -0.83, 0.18, 0.9), ('umb_wine', -0.035, 0.025, -0.7, -0.7, 0.16, -2.2)):
        k = len(F.parts)
        mk_umbrella(cloth)
        M = Matrix.Translation((fx, -fz, 0.05)) @ Matrix.Rotation(tilt, 4, Vector((lz, lx, 0)).normalized()) @ Matrix.Rotation(hook, 4, 'Z')
        for o in F.parts[k:]: o.matrix_world = M @ o.matrix_world


def mk_umbrella_a(): mk_umbrella('umb_navy')
def mk_umbrella_b(): mk_umbrella('umb_wine')


# ================================================================== one texture per model (draw calls)
ATLAS = {  # model: (materials kept as they are: printed type and the metal ones), texels per metre for the rest
    'mk_drink_fridge': (('fridge_sign', 'rail'), 320), 'mk_oden': (('stainless',), 400), 'mk_mag_rack': ((), 250),
    'mk_news_rack': ((), 320), 'mk_pegboard': ((), 400), 'mk_shop_basket': ((), 400), 'mk_shop_basket_b': ((), 400),
    'mk_basket_stack': ((), 320), 'mk_ice_chest': (('ice_panel', 'ice_stock'), 280), 'mk_kuji_stand': (('kuji_board', 'kuji_sign', 'kuji_prize'), 360),
    'mk_door_mat': (('coir',), 320), 'mk_cig_rack': (('packs',), 400),  # (mk_cig_rack: mk_fixtures.py's, built through here)
    'mk_umbrella_stand': (('galv_tin',), 420), 'mk_umbrella_stand_set': (('galv_tin',), 480), 'mk_umbrella_a': ((), 640), 'mk_umbrella_b': ((), 640),
}


def bake_atlas(model, keep=(), ppm=320):
    """Bake every part whose material isn't in `keep` into one texture: a fresh UV layout (smart project), Cycles' diffuse
    colour sampled nearest from the hand-painted tiles (one sample a texel, 2x the close-surface density of docs/ART.md),
    so the model draws in 1 + len(keep) calls instead of one per material. Printed type and the metals stay their own."""
    import bmesh
    for o in F.parts:
        bpy.context.view_layer.objects.active = o
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in F.parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = F.parts[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    base = [o for o in F.parts if o.data.materials[0].name not in keep]
    rest = [o for o in F.parts if o.data.materials[0].name in keep]
    if len({o.data.materials[0].name for o in base}) < 2: return
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in base: o.select_set(True)
    bpy.context.view_layer.objects.active = base[0]
    bpy.ops.object.join()
    J = bpy.context.active_object
    area = sum(p.area for p in J.data.polygons)
    size = 256
    while size < 2048 and size * size < area * ppm * ppm / 0.62: size *= 2
    src = J.data.uv_layers[0].name
    uvA = J.data.uv_layers.new(name='atlas'); J.data.uv_layers.active = uvA
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=2.5 / size, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    img = bpy.data.images.new(model + '_atlas', size, size, alpha=False)
    for m in J.data.materials:
        nt = m.node_tree
        for n in list(nt.nodes):
            if n.type == 'TEX_IMAGE':
                uvn = nt.nodes.new('ShaderNodeUVMap'); uvn.uv_map = src
                nt.links.new(uvn.outputs['UV'], n.inputs['Vector'])
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = img
        for n in nt.nodes: n.select = False
        t.select = True; nt.nodes.active = t
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 1; sc.cycles.filter_width = 0.01
    sc.render.bake.use_pass_direct = False; sc.render.bake.use_pass_indirect = False; sc.render.bake.use_pass_color = True
    sc.render.bake.margin = 6; sc.render.bake.use_clear = True
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'}, margin=6, use_clear=True)
    img.pack()
    mat = bpy.data.materials.new(model + '_atlas'); mat.use_nodes = True
    b = mat.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = 0.7
    i = mat.node_tree.nodes.new('ShaderNodeTexImage'); i.image = img; i.interpolation = 'Closest'
    mat.node_tree.links.new(i.outputs['Color'], b.inputs['Base Color'])
    J.data.materials.clear(); J.data.materials.append(mat)
    for p in J.data.polygons: p.material_index = 0
    J.data.uv_layers.remove(J.data.uv_layers[src])
    for o in [J] + rest:  # (one layer each, under one name, so the join below keeps a single set)
        while len(o.data.uv_layers) > 1: o.data.uv_layers.remove(o.data.uv_layers[-1])
        o.data.uv_layers[0].name = 'UVMap'
    F.parts[:] = [J] + rest
    print('atlas', model, size, 'px', round(area, 2), 'm2', len(base), 'parts baked;', len(rest), 'kept')


if __name__ == '__main__':
    (globals().get(what) or getattr(F, what))()
    if what in ATLAS and '--no-atlas' not in sys.argv: bake_atlas(what, *ATLAS[what])
    finish(F.parts, out, smooth=False)
