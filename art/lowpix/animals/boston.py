"""Iggy, Mr. Okubo's Boston terrier, as a lowpix sculpt on the dogs' rig (src/animals/dog.js DOG_BONES, with his own
joints: BREED.iggy). Measured off photos of real Boston terriers (photos/ in art/lowpix/animals, credited) and scaled
to a 36 cm shoulder, a little lower and much stockier than Pochi the Shiba: a short, square, level back; a broad,
deep, barrelled chest down to the elbows, a prominent forechest and a slight tuck-up; a short, thick, arched neck;
short, straight, sturdy forelegs set wide; muscular thighs, well-bent stifles and short hocks; small round cat feet.
The head is big and square: a flat-topped skull, flat cheeks, a steep stop, a short square muzzle (a third of the
head) as deep as it is wide, hanging flews and a slightly undershot jaw, a wide black nose; wide-set round eyes in
the corners of the front of the skull (modelled with lids by bostonpaint.py); bat ears, upright, on the corners of
the skull; a short screw tail set low. Units: centimetres, final size (no squash), +z forward, y up.
The coat (black brindle with the white blaze, muzzle, chest and feet) is painted by bostonpaint.py.
    python3 art/lowpix/animals/boston.py  ->  art/lowpix/animals/specs/boston.json
"""
import json, os


def ring(z, y, w, up, dn, x=0.0):
    # an egg section of half-width w, up / dn above and below the spine point -> lowpix ring
    return {"at": [round(x, 2), round(y + (up - dn) / 2, 2), round(z, 2)], "size": [round(2 * w, 2), round(up + dn, 2)]}


# a short, smooth, glossy coat: short strands lying flat, a sheen on top, muscle shading in big soft patches
COAT = {"ramp": "coat", "tone": 5.0, "layers": [
    {"id": "under", "op": "gradient", "axis": "y", "amount": 1.4},
    {"id": "muscle", "op": "patches", "scale": 2.4, "threshold": 0.6, "shift": -0.6},
    {"id": "sheen", "op": "patches", "scale": 1.8, "threshold": 0.7, "shift": 0.6, "faces": ["top", "sides"]},
    {"id": "hair", "op": "stripes", "axis": "path", "period": 0.35, "width": 0.2, "shift": -0.45, "wobble": 0.35},
    {"id": "gloss", "op": "stripes", "axis": "path", "period": 0.9, "width": 0.14, "phase": 0.3, "shift": 0.7, "wobble": 0.4, "min_light": 0.3}]}

# the joints the sculpt is built round (cm); src/animals/dog.js BREED.iggy carries the same in metres
SHOULDER, ELBOW, WRIST = (4.8, 27.0, 11.0), (5.4, 17.5, 7.5), (5.0, 4.2, 9.0)
HIP, STIFLE, HOCK = (5.0, 27.5, -12.5), (5.8, 17.5, -8.5), (5.2, 7.0, -16.5)


def spec():
    parts = []
    S = ring
    # trunk: the rump (rounding down to the low tail set) -> broad hips -> a short loin with a slight tuck -> the deep,
    # barrelled ribs down to the elbows -> the forechest -> the short, thick neck rising into the back of the skull
    parts.append({"id": "body", "shape": "loft", "style": "coat", "profile": {"sides": 16, "round": 2.25}, "subdiv": 1, "caps": [True, False],
                  "rings": [S(-18.4, 29.2, 3.6, 3.2, 3.8), S(-17.4, 29.6, 5.9, 5.0, 6.4), S(-15.0, 29.9, 6.6, 5.6, 7.1),
                            S(-11.0, 30.1, 6.3, 5.6, 6.9), S(-6.5, 30.3, 6.1, 5.6, 7.6), S(-2.0, 30.5, 7.0, 5.7, 10.2),
                            S(2.5, 30.7, 7.8, 5.6, 12.6), S(6.5, 30.8, 8.0, 5.5, 13.4), S(10.0, 31.2, 7.6, 5.0, 12.0),
                            S(12.6, 32.6, 6.8, 4.4, 8.8), S(14.0, 35.0, 5.9, 3.8, 5.4), S(15.0, 37.6, 5.5, 3.5, 4.4),
                            S(15.8, 40.0, 5.2, 3.2, 3.6)]})
    # head: square and flat-topped, widest across the cheeks, the steep stop under the brow, then the short, deep,
    # square muzzle with the flews hanging either side
    parts.append({"id": "head", "shape": "loft", "style": "coat", "profile": {"sides": 16, "round": 3.0}, "subdiv": 1, "caps": [True, True],
                  "rings": [S(13.6, 41.2, 4.0, 2.6, 3.2), S(14.8, 41.1, 5.4, 3.6, 5.2), S(16.6, 40.8, 6.0, 4.1, 6.0),
                            S(18.8, 40.8, 6.1, 4.1, 5.9), S(20.6, 40.8, 5.8, 3.9, 5.4), S(21.9, 40.5, 5.1, 2.8, 5.0),
                            S(22.9, 39.4, 4.1, 1.5, 4.4), S(24.8, 39.0, 3.9, 1.5, 4.2), S(26.4, 38.9, 3.6, 1.4, 3.8),
                            S(27.3, 39.1, 2.9, 1.0, 2.9)]})
    # the lower jaw: broad and short, inside the flews, the chin a touch in front of the upper lip (undershot)
    parts.append({"id": "jaw", "shape": "loft", "style": "coat", "profile": {"sides": 12, "round": 2.6}, "subdiv": 1, "caps": [True, True],
                  "rings": [S(19.2, 35.9, 3.4, 1.2, 1.3), S(22.6, 35.5, 3.0, 1.1, 1.25), S(25.4, 35.4, 2.6, 1.0, 1.05), S(27.1, 35.7, 2.0, 0.8, 0.75)]})
    parts.append({"id": "nose", "shape": "loft", "style": "nose", "profile": {"sides": 12, "round": 2.6}, "subdiv": 0, "caps": [True, True],
                  "rings": [S(26.75, 39.9, 1.85, 1.1, 1.15), S(27.5, 40.0, 1.7, 1.0, 1.05)]})
    # bat ears: upright, on the corners of the skull, a little flared, the openings facing forward and out
    for s, n in ((1, "ear_l"), (-1, "ear_r")):
        parts.append({"id": n, "shape": "loft", "style": "coat", "profile": {"sides": 8, "round": 2.0}, "subdiv": 1, "caps": [True, True], "up": [0, 0, 1],
                      "rings": [{"at": [s * 4.6, 44.0, 16.6], "size": [3.7, 1.35], "roll": -22 * s}, {"at": [s * 5.2, 45.9, 16.5], "size": [3.5, 1.0], "roll": -24 * s},
                                {"at": [s * 5.75, 47.6, 16.3], "size": [2.6, 0.78], "roll": -26 * s}, {"at": [s * 6.2, 49.0, 16.1], "size": [1.5, 0.58], "roll": -26 * s},
                                {"at": [s * 6.5, 49.9, 16.0], "size": [0.45, 0.32], "roll": -26 * s}]})
    # legs: straight, sturdy forelegs set wide under the chest, short upright pasterns, small round feet; muscular
    # thighs, well-bent stifles, short hocks
    for s, n in ((1, "l"), (-1, "r")):
        parts.append({"id": "fore_" + n, "shape": "loft", "style": "coat", "profile": {"sides": 10, "round": 2.1}, "subdiv": 1, "caps": [False, True],
                      "rings": [{"at": [s * 4.6, 30.0, 11.5], "size": [8.0, 11.0]}, {"at": [s * 5.2, 24.5, 10.0], "size": [7.8, 9.8]},
                                {"at": [s * 5.4, 19.0, 8.0], "size": [5.9, 6.9]}, {"at": [s * 5.3, 14.0, 8.3], "size": [4.6, 5.0]},
                                {"at": [s * 5.1, 8.5, 8.7], "size": [4.0, 4.2]}, {"at": [s * 5.0, 4.8, 9.0], "size": [3.7, 3.7]},
                                {"at": [s * 5.0, 2.8, 9.9], "size": [4.1, 4.0]}, {"at": [s * 5.0, 1.75, 11.2], "size": [4.4, 3.4]},
                                {"at": [s * 5.0, 1.25, 12.4], "size": [3.2, 1.9]}]})
        parts.append({"id": "hind_" + n, "shape": "loft", "style": "coat", "profile": {"sides": 10, "round": 2.1}, "subdiv": 1, "caps": [False, True],
                      "rings": [{"at": [s * 4.4, 31.0, -13.5], "size": [8.4, 11.4]}, {"at": [s * 5.6, 26.0, -14.0], "size": [9.8, 13.8]},
                                {"at": [s * 6.0, 21.0, -11.5], "size": [8.2, 11.2]}, {"at": [s * 5.8, 16.5, -9.5], "size": [5.6, 6.8]},
                                {"at": [s * 5.4, 12.0, -12.6], "size": [4.5, 5.3]}, {"at": [s * 5.2, 7.0, -16.3], "size": [3.8, 4.2]},
                                {"at": [s * 5.2, 4.2, -15.0], "size": [3.4, 3.4]}, {"at": [s * 5.2, 2.6, -13.6], "size": [4.1, 3.8]},
                                {"at": [s * 5.2, 1.9, -12.4], "size": [4.4, 3.2]}, {"at": [s * 5.2, 1.4, -11.3], "size": [3.2, 1.9]}]})
    # the screw tail: short, set low on the croup, kinked down and to one side, tapering to a fine point
    parts.append({"id": "tail", "shape": "loft", "style": "coat", "profile": {"sides": 8, "round": 2.0}, "subdiv": 1, "caps": [False, True],
                  "rings": [{"at": [0, 31.8, -17.4], "size": [2.8, 2.8]}, {"at": [0, 31.2, -19.4], "size": [2.5, 2.5]},
                            {"at": [0.8, 30.0, -20.4], "size": [2.0, 2.0]}, {"at": [0.5, 28.8, -20.9], "size": [1.5, 1.5]},
                            {"at": [-0.4, 28.0, -20.6], "size": [1.0, 1.0]}, {"at": [-0.7, 27.4, -20.0], "size": [0.3, 0.3]}]})
    return {
        "name": "Boston Terrier", "description": "Iggy, a black-brindle Boston terrier for the lane (src/animals/dog.js), sculpted from photo reference.",
        "author": "Gacha Garage", "license": "CC0-1.0", "density": 8,
        "budget": {"tris": 7000, "colors": 64},
        "light": {"dir": [-0.45, 1.0, 0.6], "strength": 0.5, "gradient": 0.5, "ao": 0.9, "ao_height": 12.0},
        "brush": {"flow": "path", "length": 1.0, "width": 0.45, "rough": 0.35, "overshoot": 0.15, "textures": {"coat": "fur"}},
        "palette": {"ramps": {"coat": ["#141012", "#1d181a", "#272022", "#31292a", "#3b3132", "#463a3a", "#524443", "#5f4f4c", "#6d5b56", "#7c6862", "#8c776f", "#9d877e"],
                              "nose": ["#0c0a0a", "#171313", "#241e1e", "#332b2b"]}},
        "styles": {"coat": COAT, "nose": {"ramp": "nose", "tone": 1.2, "brush": {"off": True}}},
        "render": {"background": "#2a2622", "hero": [-38, 18], "shadow": 0.5},
        "parts": parts,
    }


if __name__ == '__main__':
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'specs', 'boston.json')
    json.dump(spec(), open(out, 'w'), indent=1)
    print(out)
