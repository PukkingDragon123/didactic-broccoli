"""Iggy's coat on the Boston terrier sculpt (boston.py, built by lowpix), painted realistically as pixel art:
the lowpix short-coat brushwork (the light and the hair strokes) carried into his colours, over a photo-bash of real
Boston terriers (photos/*.npz from CC BY photos, credited; photos/make.py): the brindle streaks are the real brindle
of one dog's flank (red-brown in the black where it catches the light), the sheen and the lie of the hair on the black
from another's, the white chest's texture from its chest. Markings with soft, hairy borders (the hairs of the two
colours interleave along the edge): the white muzzle, a narrow blaze between the eyes widening over the crown, the
throat and forechest, a broken half-collar up the left of the neck, a belly strip, odd feet (the left fore white to
the elbow, a right front sock, a left hind stocking to the hock, three white toes on the right hind); grey hairs on
the chin (he is nine); pink-grey skin inside the bat ears with a black rim; a wet black nose with nostrils and its
groove; black lips and flews; nails and pads.
The eyes are modelled (eyes.py): big, round, set wide in the corners of the front of the skull, dark brown irises that
fill the opening (no white showing), a small catchlight, black-rimmed lids over them, sockets carved to fit.
Writes public/models/lowpix/animals/dog_iggy.glb (one mesh, smooth-welded normals, the part ids per vertex).
    python3 art/lowpix/animals/boston.py && (cd $LOWPIX && python3 -m lowpix build <repo>/art/lowpix/animals/specs/boston.json
        -o <repo>/node_modules/.cache/lowpix-animals/boston) && python3 art/lowpix/animals/bostonpaint.py [review.png]
"""
import os, io, sys
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from glbio import write_glb
from coat import raster, surface, hexes, hash2, weld_normals, vnoise3
from dogpaint import load_obj, ramp
from eyes import eyeball, lid, lid_texels, closest_uv, paint_iris, frame_basis
from face import carve_eye2

ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
CACHE = os.path.join(ROOT, 'node_modules', '.cache', 'lowpix-animals', 'boston')
OUT = os.path.join(ROOT, 'public', 'models', 'lowpix', 'animals')
SQUASH = 1.0           # sculpted at his own proportions (src/animals/dog.js IGGY_SQUASH)

BLACK, BRINDLE, WHITE, SKIN = '#2c2729', '#5a3a2a', '#e6e0d6', '#9a7470'
EYE_X, EYE_Y, EYE_R = 3.65, 41.75, 1.16        # cm: wide-set, in the corners of the front of the skull
OPEN = (0.82, -0.7)                          # the lids' edges: a round, wide-open eye
IRIS = dict(ball='#140c0a', outer='#2a1810', mid='#3a2216', inner='#4c2e1c', fibre_l='#5a3a26', fibre_d='#1c100c',
            limbus='#0e0808', shadow='#0a0606', pupil='#050404', glint='#e6dfd4', glint2='#6e5e54', size=0.97)


def field(name):
    z = np.load(os.path.join(HERE, 'photos', name + '.npz'))
    return (z['det'].astype(np.float32) - 128) / 42, (z['mot'].astype(np.float32) - 128) / 42


def triplanar(F, Ps, Ns, scale):
    """Sample a photo field (mirror-tiled) on the surface: each axis plane weighted by the normal (sharp blend)."""
    n = F.shape[0]
    def at(a, b):
        i = np.floor(a * scale).astype(int) % (2 * n); j = np.floor(b * scale).astype(int) % (2 * n)
        i = np.where(i >= n, 2 * n - 1 - i, i); j = np.where(j >= n, 2 * n - 1 - j, j)
        return F[(n - 1) - j, i]
    w = np.abs(Ns) ** 4; w /= w.sum(-1, keepdims=True) + 1e-9
    x, y, z = Ps[..., 0], Ps[..., 1], Ps[..., 2]
    return at(z, y) * w[..., 0] + at(x, z) * w[..., 1] + at(x, y) * w[..., 2]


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
    body, head, jaw, nose = is_('body'), is_('head'), is_('jaw'), is_('nose')
    ears = is_('ear_l', 'ear_r'); tail = is_('tail')
    legs = is_('fore_l', 'fore_r', 'hind_l', 'hind_r')
    # a ragged, hairy edge on every marking: coarse wander plus single hairs crossing the line (along the hair: y)
    edge = (vnoise3(x * 0.8, y * 0.8, z * 0.8, 21) - 0.5) * 1.6 + (hash2(xx, yy // 3, 4) - 0.5) * 0.9
    white = np.zeros(lum.shape, bool)
    # the muzzle: everything in front of the stop below the muzzle top, round the nose, the chin and under the jaw
    white |= head & ((z > 23.3 + edge * 0.3 + np.maximum(0, y - 40.4) * 0.8) | ((z > 21.6) & (y < 40.0 + edge * 0.3)))
    white |= jaw
    # the blaze: up from the muzzle between the eyes (narrow there), drifting a little to his right, widening over
    # the crown into a broad spot that stops short of the occiput
    bx = -0.25 - np.maximum(0, y - 41.0) * 0.12 + np.maximum(0, 21.5 - z) * 0.08
    bw = 0.7 + np.maximum(0, y - 42.4) * 0.55 + np.maximum(0, 21.0 - z) * 0.32
    white |= head & (np.abs(x - bx) < bw + edge * 0.3) & (z > 16.2 + edge * 0.6) & ((y > 40.4) | (z > 22.4))
    # throat, forechest, a belly strip; a broken half-collar up the left of the neck
    front = body & (z > 9.0) & (Ns[..., 2] > 0.05)
    white |= front & (ax < 3.4 + np.maximum(0, 34 - y) * 0.22 + edge * 0.6) & (y < 37.5 + edge)
    white |= body & (z > 6.0) & (Ns[..., 1] < -0.35) & (ax < 4.0 + edge * 0.5)
    white |= head & (y < 37.4 + edge * 0.4) & (z > 18.0)
    white |= body & (x > 2.2) & (z > 13.0 + edge * 0.5) & (y > 33.0 + edge * 0.6) & (y < 37.0 + edge * 0.6)
    white |= body & (y < 20.5 + edge) & (ax < 2.6 + edge * 0.6) & (z > -5) & (z < 9)
    # the feet
    white |= is_('fore_l') & (y < 17.0 + edge * 1.2) & ((Ns[..., 0] < 0.6) | (y < 12))
    white |= is_('fore_r') & (y < 5.8 + edge * 0.9)
    white |= is_('hind_l') & (y < 7.6 + edge * 0.9)
    white |= is_('hind_r') & (y < 2.6 + edge * 0.6) & (z > -13.0)
    out = src.copy()
    # the lowpix painting's light and hair strokes, as a tone offset round each part's median
    tone0 = np.zeros(lum.shape, np.float32)
    for k in set(name[ok]):
        m = (name == k) & ok
        tone0[m] = (lum[m] / max(np.median(lum[m]), 1e-3) - 1) * 4.2
    # the photo-bash: real brindle, real sheen, real white hair (fields in sigma units)
    bd, bm = field('boston_brindle'); kd, km = field('boston_black'); wd, wm = field('boston_white')
    brin_m = triplanar(bm, Ps, Ns, 18.0)
    brin_d = triplanar(bd, Ps, Ns, 9.0)
    blk_m, blk_d = triplanar(km, Ps, Ns, 17.0), triplanar(kd, Ps, Ns, 8.5)
    wht_m, wht_d = triplanar(wm, Ps, Ns, 24.0), triplanar(wd, Ps, Ns, 12.0)
    blackR = ramp(BLACK, n=12, dark=0.36, light=2.3, cool=(0.9, 0.94, 1.08), warm=(1.02, 1.0, 0.98))
    brinR = ramp(BRINDLE, n=10, dark=0.38, light=1.45, cool=(0.95, 0.95, 1.0), warm=(1.06, 1.0, 0.9))
    whiteR = ramp(WHITE, n=10, dark=0.58, light=1.1, cool=(0.94, 0.96, 1.02), warm=(1.02, 1.0, 0.97))
    skinR = ramp(SKIN, n=8, dark=0.5, light=1.2)
    dark = ok & ~white & ~nose
    # brindle: where the real brindle field runs light, more of it on the flanks and quarters than on the topline,
    # little on the head and legs
    side = np.clip(1.0 - np.maximum(0, Ns[..., 1]) * 1.1, 0.1, 1)
    amount = np.where(body | tail, 1.0, np.where(legs, 0.55, 0.25)) * side
    # (the field's light streaks, thinned by its fine detail: narrow red-brown hairs running down the ribs)
    brin = dark & ~ears & (brin_m * amount > 0.62) & (brin_d > -0.1) & (hash2(xx // 2, yy, 19) > 0.25)
    def put(m, rp, mid, t):
        if not m.any(): return
        i = np.clip(np.round(mid * (len(rp) - 1) + t[m]), 0, len(rp) - 1).astype(int)
        out[m] = rp[i]
    put(dark & ~brin, blackR, 0.3, tone0 + blk_m * 0.7 + blk_d * 0.45 + brin_m * 0.25)
    put(brin, brinR, 0.26, tone0 * 0.8 + brin_d * 0.4 + (brin_m - 0.75) * 0.6)
    put(ok & white & ~nose, whiteR, 0.66, tone0 * 0.7 + wht_m * 0.55 + wht_d * 0.55)
    # grey hairs on the chin and round the lips (he is nine)
    grey = (jaw & (y < 35.0)) | (head & dark & (z > 21.5) & (y < 39.0))
    g = grey & (hash2(xx, yy // 2, 11) > 0.84)
    out[g] = whiteR[4] * 0.85 + out[g] * 0.15
    # inside the ears: pink-grey skin, sparse dark hairs, darker down in the cup; a black rim round the edge
    cx = np.where(name == 'ear_l', 1, -1)
    ex = (x - cx * (4.6 + (y - 44.0) * 0.32)) * cx
    inner = ears & (Ns[..., 2] > 0.2) & (y > 44.2) & (y < 49.2) & (np.abs(ex) < 1.4 - (y - 44.2) * 0.24)
    put(inner, skinR, 0.58, tone0 * 0.6 + wht_d * 0.4 - np.clip(50 - y, 0, 6) * 0.12)
    hairs = inner & (hash2(xx, yy // 2, 13) > 0.965)
    out[hairs] = blackR[3]
    # pads, nails
    out[legs & (y < 1.0) & (Ns[..., 1] < -0.5)] = hexes(['#262022'])[0]
    toe = legs & (y > 0.9) & (y < 2.6) & (np.abs(Ns[..., 2]) > 0.55)
    nail = toe & (np.abs(((x * 3.0) % 1.0) - 0.5) < 0.14)
    out[nail & white] = hexes(['#b8aca0'])[0]
    out[nail & ~white] = hexes(['#1a1616'])[0]
    # the nose leather: black and wet (a lit top, a few highlight pixels), the nostrils, the groove down the middle
    nz = hexes(['#0a0808', '#141010', '#201a1a', '#302828', '#4a4040'])
    nt = np.clip(1.6 + tone0 * 1.6 + np.maximum(0, Ns[..., 1]) * 1.2, 0, 4).astype(int)
    out[nose] = nz[nt[nose]]
    out[nose & (Ns[..., 1] > 0.5) & (hash2(xx, yy, 17) > 0.86)] = nz[4]
    nos = nose & (Ns[..., 2] > 0.35) & (((ax - 0.9) / 0.34) ** 2 + ((y - 39.8 + (ax - 0.9) * 0.6) / 0.24) ** 2 < 1)
    out[nos] = hexes(['#030202'])[0]
    out[nose & (Ns[..., 2] > 0.3) & (ax < 0.12) & (y < 39.7)] = hexes(['#050404'])[0]
    # lips: the black edge of the flews (their lowest half centimetre) and the lower lip along the top of the chin
    # (the flews' lower edge is at y 34.8-35.2 along the muzzle, boston.py; the line rises a little to the corners)
    lip = head & (z > 22.6) & (y < 35.3 + np.maximum(0, 24.2 - z) * 0.35) & (Ns[..., 1] < 0.3)
    out[lip] = np.where(hash2(xx, yy, 23)[lip][:, None] > 0.8, hexes(['#2a2222'])[0], hexes(['#141010'])[0])
    out[jaw & (y > 36.25) & (z > 25.5) & (Ns[..., 2] > 0.1)] = hexes(['#1a1414'])[0]
    # whisker dots on the muzzle sides
    for r in range(3):
        for k in range(4):
            if (r + k) % 2: continue
            out[head & (ax > 2.4) & (np.hypot(z - (24.2 + k * 0.7), y - (37.2 + r * 0.5)) < 0.14)] = blackR[2]
    return P, N, F, UV, part, names, np.clip(out, 0, 255).astype(np.uint8)


def eyes(P, N, F, UV, tex):
    """Model the eyes: carve the sockets, an eyeball each with its iris frame, upper and lower lids, on a strip of
    texture below the coat (iris frames and lid patches)."""
    H0, W = tex.shape[:2]; H = H0 + 96
    t = np.zeros((H, W, 3), np.uint8); t[:H0] = tex; t[H0:] = hexes([IRIS['ball']])[0]
    vs = H0 / H
    UVs = UV * [1, vs]
    t[H0 + 16:H0 + 80, 0:64] = paint_iris(64, IRIS, (0.36, 0.38), seed=5)
    fuv = (0 / W, (H0 + 16) / H, 64 / W, 64 / H)
    def ray_z(x, y):
        A, B, C = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]
        o, d = np.array([x, y, 60.0]), np.array([0, 0, -1.0])
        e1, e2 = B - A, C - A
        h = np.cross(d, e2); a = (e1 * h).sum(1); okk = np.abs(a) > 1e-9
        f = np.where(okk, 1 / np.where(okk, a, 1), 0); s = o - A
        u = f * (s * h).sum(1); q = np.cross(s, e1); v = f * (q @ d); tt = f * (e2 * q).sum(1)
        hit = okk & (u >= 0) & (v >= 0) & (u + v <= 1) & (tt > 0)
        return 60 - tt[hit].min()
    region = (P[F].mean(1)[:, 2] > 19.0) & (np.abs(P[F].mean(1)[:, 1] - EYE_Y) < 2.4) & (np.abs(P[F].mean(1)[:, 0]) > 1.2)
    surf_uv = closest_uv(P, F, UVs, region)
    def colour_at(p):
        # (the lids carry the black round his eyes, never the white of the blaze or muzzle beside them)
        u, v = surf_uv(p)
        c = t[min(H - 1, int(v * H)), min(W - 1, int(u * W))]
        return c if c.mean() < 110 else hexes([BLACK])[0]
    Pc, parts = P.copy(), []
    for sx in (1, -1):
        S = np.array([sx * EYE_X, EYE_Y, ray_z(sx * EYE_X, EYE_Y)])
        axv = np.array([0.34 * sx, 0.04, 1.0]); axv /= np.linalg.norm(axv)
        c = S - axv * (EYE_R * 0.62)
        tilt = 0.06 * sx
        fb = frame_basis(axv, tilt)
        Pc = carve_eye2(Pc, c, fb[0], fb[1], fb[2], EYE_R, OPEN[0], OPEN[1], push=1.06)
        bp, bn, buv, bt = eyeball(c, axv, EYE_R, fuv)
        parts.append(('eye_' + ('l' if sx > 0 else 'r'), bp, bn, buv, bt))
        for k, up in enumerate((True, False)):
            rx = 80 + (0 if sx > 0 else 150) + k * 72
            rect = (rx, H0 + 40, 64, 24)
            lid_texels(t, rect, c, axv, EYE_R * 1.03, up, tilt, colour_at, hexes(['#0c0909', '#241c1c']), seed=k + 3 * (sx > 0))
            # the lids open to the round eye's edges (rotated about the corner axis to OPEN)
            lp, ln, luv, lt = lid(c, axv, EYE_R * 1.03, up, tilt, (rx / W, (H0 + 40) / H, 64 / W, 24 / H), az=1.55, rim=0.1)
            ang = OPEN[0] if up else -OPEN[1]
            s_ax = fb[2]; sg = 1 if up else -1
            def rot(v, a):
                return v * np.cos(a) + np.cross(s_ax, v) * np.sin(a) + np.outer(v @ s_ax, s_ax) * (1 - np.cos(a))
            lp = c + rot(lp - c, sg * -ang); ln = rot(ln, sg * -ang)
            parts.append(('lid_' + ('l' if sx > 0 else 'r'), lp, ln, luv, lt))
    return Pc, UVs, t, parts


def build():
    P, N, F, UV, part, names, tex = paint()
    Pc, UVs, tex2, eparts = eyes(P, N, F, UV, tex)
    pos, nrm, uv, tri, pid = [Pc], [weld_normals(Pc, F)], [UVs], [F], [part]
    names = list(names); n = len(Pc)
    for nm, p, nn, tt, tr in eparts:
        if nm not in names: names.append(nm)
        pos.append(p); nrm.append(nn); uv.append(tt); tri.append(np.asarray(tr) + n); pid.append(np.full(len(p), names.index(nm))); n += len(p)
    P2, N2, UV2 = np.concatenate(pos), np.concatenate(nrm), np.concatenate(uv)
    F2 = np.concatenate([np.asarray(t, np.int64).reshape(-1, 3) for t in tri]); part2 = np.concatenate(pid)
    png = io.BytesIO(); Image.fromarray(tex2).save(png, 'PNG', optimize=True)
    os.makedirs(OUT, exist_ok=True)
    write_glb(os.path.join(OUT, 'dog_iggy.glb'), P2 * 0.01, N2, UV2, F2, png.getvalue(), name='dog_iggy', rough=0.8,
              extra={'_PART': (part2[:, None].astype(np.float32), 'SCALAR')},
              extras={'parts': names, 'squash': SQUASH, 'source': 'lowpix sculpt (art/lowpix/animals/boston.py, bostonpaint.py), photo-bash art/lowpix/animals/photos'})
    print('iggy verts', len(P2), 'tris', len(F2), 'png', png.tell(), 'atlas', tex2.shape)
    return P2, F2, UV2, tex2


if __name__ == '__main__':
    P, F, UV, tex = build()
    Image.fromarray(tex).save(os.path.join(CACHE, 'iggy_atlas.png'))
    if len(sys.argv) > 1:   # a quick orthographic review: front, side, a 3/4 turn, the face close
        from ortho import render
        th = np.radians(35); R = np.array([[np.cos(th), 0, np.sin(th)], [0, 1, 0], [-np.sin(th), 0, np.cos(th)]])
        Pm = P; tex = tex.astype(np.float32)
        ims = [render(Pm, F, 'side', (-26, 30, -1, 56), px=10, grid=0, tex=tex, UV=UV), render(Pm, F, 'front', (-14, 14, -1, 56), px=10, grid=0, tex=tex, UV=UV),
               render(Pm @ R.T, F, 'front', (-26, 26, -1, 56), px=10, grid=0, tex=tex, UV=UV),
               render(Pm, F, 'front', (-8, 8, 33, 52), px=34, grid=0, tex=tex, UV=UV)]
        hh = max(i.height for i in ims); sheet = Image.new('RGB', (sum(i.width for i in ims) + 30, hh), (60, 60, 60))
        xo = 0
        for i in ims: sheet.paste(i, (xo, 0)); xo += i.width + 10
        sheet.save(sys.argv[1])
