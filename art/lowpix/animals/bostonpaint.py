"""Iggy's coat on the Boston terrier sculpt (boston.py, built by lowpix): black brindle (near-black with dark red-brown
brindle streaks that show where the light catches them), the white muzzle band, a blaze that drifts to his right and
widens on the crown, a white throat and forechest with a broken half-collar up the left of the neck, a white belly
strip, odd feet (the left foreleg white to the elbow, a right front sock, a left hind stocking to the hock, three
white toes on the right hind), grey hairs round the eyes and on the chin (he is nine), round dark eyes, a wide black
nose with nostrils, black lips and flews, freckles on the muzzle, the pink skin inside the bat ears, pads and nails.
The lowpix brush strokes stay (the tone inside each colour). The sculpt is drawn on the Shiba's frame and pressed
to a Boston's square build here (z x SQUASH; src/animals/dog.js presses the rig the same way).
Writes public/models/lowpix/animals/dog_iggy.glb (one mesh, smooth-welded normals, the part ids per vertex).
    python3 art/lowpix/animals/boston.py && (cd $LOWPIX && python3 -m lowpix build <repo>/art/lowpix/animals/specs/boston.json
        -o <repo>/node_modules/.cache/lowpix-animals/boston) && python3 art/lowpix/animals/bostonpaint.py
"""
import os, io, sys
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from glbio import write_glb
from coat import raster, surface, hexes, hash2, weld_normals, vnoise3
from dogpaint import load_obj, ramp

ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
CACHE = os.path.join(ROOT, 'node_modules', '.cache', 'lowpix-animals', 'boston')
OUT = os.path.join(ROOT, 'public', 'models', 'lowpix', 'animals')
SQUASH = 0.82          # the Boston's square body: z pressed (keep in step with IGGY_SQUASH in src/animals/dog.js)

BLACK, BRINDLE, WHITE, SKIN = '#2f2a2c', '#46302a', '#e4ded4', '#8a6460'


def paint():
    P, UV, F, part, names = load_obj(os.path.join(CACHE, 'boston_terrier.obj'))
    N = weld_normals(P, F)
    src = np.asarray(Image.open(os.path.join(CACHE, 'boston_terrier_texture.png')).convert('RGB')).astype(np.float32)
    H, W = src.shape[:2]
    tri, bary = raster(P, F, UV, W, H)
    ok, Ps, Ns = surface(P, N, F, tri, bary)
    pid = np.where(tri >= 0, part[F[np.maximum(tri, 0), 0]], -1)
    name = np.array(names)[np.maximum(pid, 0)]
    x, y, z = Ps[..., 0], Ps[..., 1], Ps[..., 2]; ax = np.abs(x)
    lum = src.mean(-1) / 255
    is_ = lambda *k: np.isin(name, k) & ok
    yy, xx = np.mgrid[0:H, 0:W]
    edge = (hash2(xx // 2, yy // 2, 4) - 0.5) * 1.0          # a short-haired, slightly ragged edge on every marking
    body, head, jaw, nose = is_('body'), is_('head'), is_('jaw'), is_('nose')
    ears = is_('ear_l', 'ear_r'); tail = is_('tail')
    legs = is_('fore_l', 'fore_r', 'hind_l', 'hind_r')
    white = np.zeros(lum.shape, bool)
    # the muzzle band: all of the muzzle in front of the stop, round the nose and under the chin
    white |= head & (z > 28.6 + edge * 0.5 + np.maximum(0, y - 45.6) * 0.5)
    white |= jaw
    # the blaze: up from the muzzle between the eyes, drifting to his right, over the crown, widening into a spot
    bx = -0.35 - np.maximum(0, y - 46.0) * 0.22 + np.maximum(0, 26 - z) * 0.12
    bw = 0.75 + np.maximum(0, y - 47.2) * 0.32 + np.maximum(0, 24.5 - z) * 0.25
    white |= head & (np.abs(x - bx) < bw + edge * 0.35) & (z > 21.2) & ((y > 45.5) | (z > 27))
    # throat, forechest, the belly strip; a broken half-collar up the left side of the neck
    white |= body & (z > 13.5) & (y < 41.5 - np.maximum(0, z - 20) * 0.0 + edge) & (ax < 4.6 + np.maximum(0, 40 - y) * 0.14 + edge * 0.6) & (Ns[..., 1] < 0.45)
    white |= body & (z > 19.5) & (Ns[..., 1] < -0.15)
    white |= head & (y < 42.6 + edge * 0.5) & (z > 23.5)
    white |= body & (x > 2.0) & (z > 19.0 + edge) & (z < 22.6 + edge) & (y < 47)
    white |= body & (y < 25.5 + edge) & (ax < 3.2 + edge) & (z > -6) & (z < 12)
    # the feet
    nm = name
    white |= is_('fore_l') & ((y < 21.5 + edge * 1.5) & ((x < 6.6) | (y < 15)))
    white |= is_('fore_r') & (y < 8.5 + edge * 1.2)
    white |= is_('hind_l') & (y < 10.5 + edge * 1.2)
    white |= is_('hind_r') & (y < 3.6 + edge) & (z > -17.4)
    out = src.copy()

    def put(m, rp, mid=0.62, k=6):
        if not m.any(): return
        L = lum[m]; med = np.median(L)
        i = np.clip(np.round(mid * (len(rp) - 1) + (L / max(med, 1e-3) - 1) * k), 0, len(rp) - 1).astype(int)
        out[m] = rp[i]
    blackR = ramp(BLACK, n=10, dark=0.42, light=1.9, cool=(0.92, 0.95, 1.06), warm=(1.0, 0.98, 1.0))
    brinR = ramp(BRINDLE, n=10, dark=0.45, light=1.5)
    whiteR = ramp(WHITE, dark=0.6, light=1.1)
    dark = ok & ~white & ~nose
    # brindle: wavy streaks across the body (running down the ribs), along the legs, fine on the head
    n1 = vnoise3(x * 0.9, y * 0.9, z * 0.9, 3)
    n2 = vnoise3(x * 2.6, y * 2.6, z * 2.6, 7)
    fl = np.where(is_('body', 'tail'), np.sin(z * 3.3 + y * 0.35 + n1 * 2.4 + n2 * 1.1),
                  np.sin(y * 3.0 + z * 0.3 + n1 * 2.2 + n2 * 1.1))
    side = np.clip(1.0 - np.maximum(0, Ns[..., 1]) * 1.25, 0, 1)            # less brindle on the topline
    patchy = vnoise3(x * 0.35, y * 0.35, z * 0.35, 5)                         # the brindle comes and goes in patches
    brin = dark & (fl > 0.78 - side * 0.1 + (0.5 - patchy) * 0.5) & ~ears & ~is_('head') & (hash2(xx // 3, yy, 9) > 0.3)
    put(dark & ~brin, blackR, 0.42, 5)
    put(brin, brinR, 0.38, 5)
    put(ok & white & ~nose, whiteR, 0.68, 4)
    # grey hairs: round the eyes, on the chin and in the black of the muzzle edge
    eyeX, eyeY, eyeZ = 3.45, 46.85, 27.6
    grey = (head & dark & (y < 45.8) & (z > 27.2)) | (jaw & (y < 41.2))
    gmask = grey & (hash2(xx, yy // 2, 11) > 0.8)
    out[gmask] = whiteR[3] * 0.9 + out[gmask] * 0.1
    # inside the ears: pink-grey skin with sparse dark hairs, a black rim
    cx = np.where(name == 'ear_l', 1, -1)
    inner = ears & (Ns[..., 2] > 0.25) & (y < 56.0) & (np.abs(x - cx * (4.0 + (y - 48.4) * 0.37)) < 3.1 - (y - 48.4) * 0.33)
    put(inner, ramp(SKIN, dark=0.55, light=1.15), 0.55, 4)
    hairs = inner & (hash2(xx, yy, 13) > 0.94)
    out[hairs] = blackR[3]
    # pads, nails
    out[legs & (y < 1.0) & (Ns[..., 1] < -0.5)] = hexes(['#262022'])[0]
    toe = legs & (y > 1.0) & (y < 2.6) & (Ns[..., 2] * np.where(np.isin(nm, ['hind_l', 'hind_r']), 1, 1) > 0.55)
    nail = toe & (np.abs(((x * 3.2) % 1.0) - 0.5) < 0.14)
    out[nail & white] = hexes(['#b8aca0'])[0]
    out[nail & ~white] = hexes(['#1a1616'])[0]
    # the nose leather: black, the nostrils and the groove down the middle
    nz = hexes(['#0c0a0a', '#181414', '#262020', '#3a3232'])
    out[nose] = nz[np.clip((lum[nose] / max(np.median(lum[nose]), 1e-3) * 1.5).astype(int), 0, 3)]
    out[nose & (Ns[..., 2] > 0.3) & (np.abs(y - 45.0) < 0.42) & (np.abs(ax - 0.85) < 0.36)] = hexes(['#050404'])[0]
    out[nose & (Ns[..., 2] > 0.3) & (ax < 0.1) & (y < 45.2)] = hexes(['#060505'])[0]
    # eyes: big, round, set wide and square; a black rim, a dark brown iris, the pupil, one catchlight
    hf = head & (z > 25.8) & (Ns[..., 2] > 0.1)
    ex = ax - eyeX; ey = y - eyeY
    q = (ex / 1.18) ** 2 + (ey / 1.08) ** 2
    out[hf & (q < 1.5)] = hexes(['#100c0c'])[0]
    out[hf & (q < 1.0)] = hexes(['#2c1a12'])[0]
    out[hf & (q < 0.62)] = hexes(['#20120c'])[0]
    out[hf & (q < 0.3)] = hexes(['#070505'])[0]
    out[hf & (np.hypot(ex + 0.32, ey - 0.34) < 0.22)] = hexes(['#ece6dc'])[0]
    # the corner of the eye: a sliver of white towards the ear (the dog side-eyes)
    out[hf & (q > 1.0) & (q < 1.32) & (ex > 0.75) & (ey > -0.4) & (ey < 0.35)] = hexes(['#d8cfc4'])[0]
    # the mouth: black lips along the muzzle side, the hanging flews darker underneath; muzzle freckles
    lipY = 42.25 + np.maximum(0, 30.5 - z) * 0.18
    out[head & (z > 27.6) & (ax > 0.5) & (np.abs(y - lipY) < 0.3) & (Ns[..., 1] < 0.3)] = hexes(['#1a1414'])[0]
    out[head & (z > 27.6) & (y < lipY) & (Ns[..., 1] < -0.45)] = hexes(['#2a1c1c'])[0]
    out[jaw & (z > 27.0) & (y > 42.6) & (Ns[..., 1] > -0.1)] = hexes(['#1e1616'])[0]
    for r in range(3):
        for k in range(3):
            if (r + k) % 2: continue
            out[head & (ax > 1.25) & (np.hypot(z - (29.6 + k * 0.75), y - (42.9 + r * 0.42)) < 0.13)] = blackR[2]
    tex = np.clip(out, 0, 255).astype(np.uint8)
    Pq = P.copy(); Pq[:, 2] *= SQUASH
    Nq = weld_normals(Pq, F)
    png = io.BytesIO(); Image.fromarray(tex).save(png, 'PNG', optimize=True)
    os.makedirs(OUT, exist_ok=True)
    write_glb(os.path.join(OUT, 'dog_iggy.glb'), Pq * 0.01, Nq, UV, F, png.getvalue(), name='dog_iggy', rough=0.8,
              extra={'_PART': (part[:, None].astype(np.float32), 'SCALAR')},
              extras={'parts': names, 'squash': SQUASH, 'source': 'lowpix sculpt (art/lowpix/animals/boston.py, bostonpaint.py)'})
    print('iggy verts', len(P), 'tris', len(F), 'png', png.tell())
    return Pq, F, UV, tex


if __name__ == '__main__':
    P, F, UV, tex = paint()
    Image.fromarray(tex).save(os.path.join(CACHE, 'iggy_atlas.png'))
    if len(sys.argv) > 1:   # a quick orthographic review: front, side, a 3/4 turn
        from ortho import render
        th = np.radians(35); R = np.array([[np.cos(th), 0, np.sin(th)], [0, 1, 0], [-np.sin(th), 0, np.cos(th)]])
        ims = [render(P, F, 'front', px=12, grid=0, tex=tex, UV=UV), render(P, F, 'side', px=12, grid=0, tex=tex, UV=UV),
               render(P @ R.T, F, 'front', px=12, grid=0, tex=tex, UV=UV), render(P, F, 'back', px=12, grid=0, tex=tex, UV=UV)]
        hh = max(i.height for i in ims); sheet = Image.new('RGB', (sum(i.width for i in ims) + 30, hh), (60, 60, 60))
        xo = 0
        for i in ims: sheet.paste(i, (xo, 0)); xo += i.width + 10
        sheet.save(sys.argv[1])
