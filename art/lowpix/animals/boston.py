"""Iggy, Mr. Okubo's Boston terrier, as a lowpix sculpt on the dogs' rig (src/animals/dog.js DOG_BONES), from photo
reference of Boston terriers (shoulder 40 cm, 9 kg): a short square back, a deep and broad chest with the elbows set
wide, a slight tuck-up, muscular well-bent hindquarters, small round cat feet; a square flat-topped skull with flat
cheeks, a steep stop, a short deep square muzzle with hanging flews and a slightly undershot jaw, a wide black nose,
big bat ears set on the corners of the skull, and a short low-set screw tail. Units: centimetres, +z forward, y up.
The short black-brindle coat with the white blaze, muzzle band, chest and feet is painted by bostonpaint.py.
    python3 art/lowpix/animals/boston.py  ->  art/lowpix/animals/specs/boston.json
"""
import json, os


def ring(z, y, w, up, dn, x=0.0):
    # an egg section of half-width w, up / dn above and below the spine point -> lowpix ring
    return {"at": [round(x, 2), round(y + (up - dn) / 2, 2), round(z, 2)], "size": [round(2 * w, 2), round(up + dn, 2)]}


# a short, smooth, glossy coat: short strands lying flat, a sheen on top, muscle shading in big soft patches
COAT = {"ramp": "coat", "tone": 5.0, "layers": [
    {"id": "under", "op": "gradient", "axis": "y", "amount": 1.4},
    {"id": "muscle", "op": "patches", "scale": 3.0, "threshold": 0.62, "shift": -0.6},
    {"id": "sheen", "op": "patches", "scale": 2.2, "threshold": 0.72, "shift": 0.6, "faces": ["top", "sides"]},
    {"id": "hair", "op": "stripes", "axis": "path", "period": 0.45, "width": 0.2, "shift": -0.45, "wobble": 0.35},
    {"id": "gloss", "op": "stripes", "axis": "path", "period": 1.1, "width": 0.14, "phase": 0.3, "shift": 0.7, "wobble": 0.4, "min_light": 0.3}]}


def spec():
    S = lambda z, y, w, u, d: ring(z, y * 100, w * 100, u * 100, d * 100)
    parts = []
    # trunk: rump (the croup rounding down to a low tail) -> hips -> short loin with a slight tuck -> deep, broad ribs
    # -> the prominent forechest -> a short, thick, arched neck
    parts.append({"id": "body", "shape": "loft", "style": "coat", "profile": {"sides": 14, "round": 2.15}, "subdiv": 1, "caps": [True, False],
                  "rings": [S(-21.0, .352, .046, .036, .046), S(-19.2, .350, .070, .050, .068), S(-15.5, .350, .078, .052, .070),
                            S(-10.5, .348, .078, .052, .070), S(-5.5, .346, .078, .054, .080), S(0.0, .344, .086, .057, .116),
                            S(5.5, .344, .092, .060, .136), S(10.5, .350, .090, .058, .134), S(14.6, .366, .080, .055, .112),
                            S(18.0, .392, .063, .052, .072), S(21.0, .418, .056, .048, .056), S(23.6, .440, .050, .042, .046)]})
    # head: a square, flat-topped skull (widest across the cheeks), a steep stop under the brow, a short deep muzzle
    H = lambda z, y, w, u, d: ring(z, y, w, u, d)
    parts.append({"id": "head", "shape": "loft", "style": "coat", "profile": {"sides": 12, "round": 2.75}, "subdiv": 1, "caps": [True, True],
                  "rings": [H(19.2, 46.3, 3.0, 2.8, 2.4), H(20.6, 46.6, 5.4, 3.7, 4.0), H(22.6, 46.8, 6.7, 3.7, 4.9),
                            H(25.0, 46.8, 6.9, 3.6, 5.0), H(27.0, 46.6, 6.2, 3.1, 4.7), H(28.1, 45.7, 4.9, 1.9, 3.9),
                            H(29.4, 45.1, 4.4, 1.35, 3.5), H(30.9, 44.9, 4.0, 1.2, 3.2), H(32.0, 45.0, 3.4, 1.0, 2.6)]})
    # the lower jaw: broad and short, the chin pushed forward past the upper lip (undershot)
    parts.append({"id": "jaw", "shape": "loft", "style": "coat", "profile": {"sides": 10, "round": 2.5}, "subdiv": 1, "caps": [True, True],
                  "rings": [H(26.6, 42.4, 3.4, 1.0, 2.0), H(29.0, 42.0, 3.4, 0.9, 1.7), H(31.2, 42.1, 3.0, 0.8, 1.35), H(32.7, 42.5, 2.3, 0.7, 0.95)]})
    parts.append({"id": "nose", "shape": "loft", "style": "nose", "profile": {"sides": 10, "round": 2.6}, "subdiv": 0, "caps": [True, True],
                  "rings": [H(31.9, 45.2, 1.6, 1.0, 0.9), H(32.8, 45.3, 1.45, 0.9, 0.8)]})
    # bat ears: big, erect, set on the corners of the skull, flaring out; the opening faces forward
    for s, n in ((1, "ear_l"), (-1, "ear_r")):
        parts.append({"id": n, "shape": "loft", "style": "coat", "profile": {"sides": 6, "round": 2.0}, "subdiv": 1, "caps": [True, True],
                      "rings": [{"at": [s * 4.0, 48.4, 23.3], "size": [2.0, 7.6]}, {"at": [s * 4.9, 50.9, 23.4], "size": [1.5, 7.4]},
                                {"at": [s * 5.8, 53.3, 23.3], "size": [1.1, 6.2]}, {"at": [s * 6.6, 55.4, 23.1], "size": [0.8, 4.4]},
                                {"at": [s * 7.1, 56.9, 22.9], "size": [0.5, 2.0]}]})
    # legs (through the dog.js joints): straight, sturdy forelegs set wide under the chest, short pasterns, small
    # round feet; muscular thighs, well-bent stifles, short hocks
    for s, n in ((1, "l"), (-1, "r")):
        parts.append({"id": "fore_" + n, "shape": "loft", "style": "coat", "profile": {"sides": 8, "round": 2.1}, "subdiv": 1, "caps": [False, True],
                      "rings": [{"at": [s * 4.6, 34.0, 12.6], "size": [8.4, 12.0]}, {"at": [s * 5.4, 29.5, 13.4], "size": [8.8, 11.6]},
                                {"at": [s * 5.6, 21.0, 11.2], "size": [6.2, 7.0]}, {"at": [s * 5.3, 14.0, 11.6], "size": [4.8, 4.8]},
                                {"at": [s * 5.0, 9.0, 12.3], "size": [4.1, 4.0]}, {"at": [s * 4.8, 5.5, 13.0], "size": [3.9, 3.8]},
                                {"at": [s * 4.8, 3.0, 14.0], "size": [4.4, 4.0]}, {"at": [s * 4.8, 1.8, 15.3], "size": [4.6, 3.2]},
                                {"at": [s * 4.8, 1.4, 16.4], "size": [3.2, 2.0]}]})
        parts.append({"id": "hind_" + n, "shape": "loft", "style": "coat", "profile": {"sides": 8, "round": 2.1}, "subdiv": 1, "caps": [False, True],
                      "rings": [{"at": [s * 4.4, 36.0, -15.2], "size": [8.6, 13.4]}, {"at": [s * 6.0, 30.5, -16.6], "size": [10.2, 15.6]},
                                {"at": [s * 6.4, 25.0, -14.0], "size": [8.6, 12.4]}, {"at": [s * 6.2, 20.5, -12.0], "size": [6.0, 7.2]},
                                {"at": [s * 5.7, 15.0, -17.0], "size": [4.8, 5.4]}, {"at": [s * 5.2, 9.5, -22.0], "size": [4.2, 4.6]},
                                {"at": [s * 5.1, 5.0, -20.2], "size": [3.9, 3.8]}, {"at": [s * 5.1, 2.4, -18.0], "size": [4.4, 4.0]},
                                {"at": [s * 5.1, 1.6, -16.8], "size": [4.6, 3.0]}, {"at": [s * 5.1, 1.3, -15.8], "size": [3.2, 2.0]}]})
    # the screw tail: short, set low on the croup, kinked down and to one side, tapering to a fine point
    parts.append({"id": "tail", "shape": "loft", "style": "coat", "profile": {"sides": 7, "round": 2.0}, "subdiv": 1, "caps": [False, True],
                  "rings": [{"at": [0, 36.2, -19.6], "size": [3.4, 3.4]}, {"at": [0, 35.6, -22.0], "size": [3.0, 3.0]},
                            {"at": [0.9, 34.4, -23.6], "size": [2.4, 2.4]}, {"at": [0.5, 32.9, -24.5], "size": [1.8, 1.8]},
                            {"at": [-0.5, 31.9, -24.2], "size": [1.2, 1.2]}, {"at": [-0.8, 31.2, -23.5], "size": [0.4, 0.4]}]})
    return {
        "name": "Boston Terrier", "description": "Iggy, a black-brindle Boston terrier for the lane (src/animals/dog.js), sculpted from photo reference.",
        "author": "Gacha Garage", "license": "CC0-1.0", "density": 7,
        "budget": {"tris": 3600, "colors": 64},
        "light": {"dir": [-0.45, 1.0, 0.6], "strength": 0.55, "gradient": 0.5, "ao": 0.9, "ao_height": 14.0},
        "brush": {"flow": "path", "length": 1.1, "width": 0.45, "rough": 0.35, "overshoot": 0.15, "textures": {"coat": "fur"}},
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
