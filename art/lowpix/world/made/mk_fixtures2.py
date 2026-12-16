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
                and a tray of skewers"""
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


if __name__ == '__main__':
    globals()[what]()
    finish(F.parts, out, smooth=False)
