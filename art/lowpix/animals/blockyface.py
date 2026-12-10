"""Calm faces for the blocky world animals (the owner: no uncanny eyes; the people's faces are the bar). Each eye is a
thin plate set into the head and lined up with the facet it sits on (its front is one flat plane, so the eye never
slides across a facet edge), mirrored so both sides match, at a high texel density (dens 3.2: the eye reads at 1-2 m).
The owner's latest: realistic, detailed eyes, never a flat dark dot: paint_eye() paints the plate as pixel art, the
iris in the species' colour (a dark limbal ring, fibres, the collarette round the pupil, lit from below and shaded by
the upper lid), the right pupil, the dark lid margin all round (the upper lid heavier) and one small hard highlight in
the same place on both eyes; round the plate on the head, the dark eye-rim, the lid crease and (dogs) the lower lid.
No white sclera ring. The nose is one clean faceted block with two painted nostrils, the mouth one painted line.
    E = place_eyes(M, E)       (after the head is final: finds the facet under each eye, adds eye_l / eye_r plates)
    paint_eye(out, T, tube, E, EYES['shiba'], skin=head_mask)
"""
import numpy as np
from blocky import Tube, ring, mirror, nrm, raycast


def eye_half(w, h, shape='round'):
    """Half an eye outline (+x side, bottom centre -> top centre): 'round' / 'oval' (a 12-gon), 'almond' (a fuller lower
    lid, a straighter upper one, pointed corners)."""
    if shape == 'almond':
        return [(0.0, -h * 0.86), (w * 0.42, -h * 0.76), (w * 0.8, -h * 0.4), (w, 0.02 * h), (w * 0.74, h * 0.5), (w * 0.36, h * 0.86), (0.0, h)]
    return [(0.0, -h)] + [(w * np.sin(a), -h * np.cos(a)) for a in np.radians([30, 60, 90, 120, 150])] + [(0.0, h)]


def _mesh(M):
    G = M.build(atlas=(2048, 2048), dens=50)
    return G['P'], G['F'], G['N']


def place_eyes(M, E, part='head', rise=0.0015, depth=0.003, dens=3.2):
    """Find the facet under the left eye (a ray along the eye's axis onto the head), set a plate there with its front
    parallel to that facet, `rise` proud of it, and mirror it. E: x, y, z (a point near the eye), axis (the gaze), w, h,
    shape, tilt (the outer corner up). Returns E with c (the eye centre on the face) and n (the plate's axis)."""
    P, F, N = _mesh(M)
    ax = nrm(np.array(E['axis'], float))
    o = np.array([E['x'], E['y'], E['z']], float) + ax * 0.08
    hit = raycast(P, F, o, -ax)
    if hit is None: raise RuntimeError('eye: no face under the eye')
    c, n = hit[1], N[F[hit[2], 0]]
    if n @ ax < 0: n = -n
    # the outline's up: world up flattened onto the plate, turned by the tilt (the outer corner, toward +x, up)
    u0 = nrm(np.array([0, 1.0, 0]) - n * n[1])
    s0 = nrm(np.cross(u0, n))
    if s0[0] < 0: s0 = -s0
    t = E.get('tilt', 0.0)
    up = u0 * np.cos(t) - s0 * np.sin(t)
    half = eye_half(E['w'], E['h'], E.get('shape', 'round'))
    # the plate must lie in one facet: the face under its outline may not fall away (or rise) by more than the plate's rise
    s0 = nrm(np.cross(up, n))
    gap = 0.0
    for px, py in half + [(-a, b) for a, b in half]:
        h2 = raycast(P, F, c + s0 * px + up * py + n * 0.02, -n)
        gap = max(gap, abs(h2[0] - 0.02) if h2 else 1.0)
    print('eye plate: largest gap to the facet %.1f mm (rise %.1f mm)%s' % (gap * 1000, rise * 1000, '' if gap <= rise else '  << crosses a facet edge'))
    tb = Tube('eye_l', [ring(c - n * depth, half, t=n, up=up), ring(c + n * rise, half, t=n, up=up)], part=part, cap1='flat', dens=dens)
    M.add(tb); M.add(mirror(tb, 'eye_r', part))
    E = dict(E, c=c, n=n, up=up)
    return E


def paint_eyes(out, T, tube, col, side=None):
    """The plates: the front (one flat plane) the eye's colour, the thin sides a darker step of it."""
    m = T['ok'] & np.isin(tube, ['eye_l', 'eye_r'])
    out[m] = side if side is not None else np.asarray(col, float) * 0.7
    front = m & (T['v'] > T['v'][m].max() - 1e-6) if m.any() else m
    # (the cap's texels all sit at the tube's far end, v = its length)
    out[front] = col
    return m


def nostrils(out, mask, P, cx, cy, rx, ry, col, tilt=0.35):
    """Two clean nostrils on the nose block's front: tilted ovals, mirrored (ax = |x|)."""
    ax = np.abs(P[..., 0])
    dx, dy = ax - cx, P[..., 1] - cy
    a = dx * np.cos(tilt) + dy * np.sin(tilt)
    b = -dx * np.sin(tilt) + dy * np.cos(tilt)
    m = mask & ((a / rx) ** 2 + (b / ry) ** 2 < 1)
    out[m] = col
    return m


# ------------------------------------------------------------------ detailed eyes
# iris: 6 steps dark -> light (the limbal ring, the body, the collarette round the pupil); pupil 'round' | 'slit';
# iris_r / pupil_r: fractions of the eye's half-height / of the iris; rim: the lid margin; around: what is painted on
# the skin round the plate ('dog': the black eye-rim, lid crease, lower lid; 'ring': a bird's bare eye ring; 'rim':
# just the dark margin; None: nothing).
EYES = {
    'shiba': dict(iris=['#170c06', '#2a160b', '#3c2010', '#522c16', '#673a1e', '#7c4a28'], pupil='#060403', rim='#100906',
                  iris_r=0.96, pupil_r=0.44, around='dog', glint='#f3eee2'),
    'kishu': dict(iris=['#160c07', '#28160c', '#3a2112', '#4e2d18', '#623a20', '#76482a'], pupil='#060403', rim='#1a110c',
                  iris_r=0.96, pupil_r=0.44, around='dog', glint='#f3eee2'),
    'mutt': dict(iris=['#1a0e07', '#2e190c', '#452712', '#5e3619', '#764622', '#8c582e'], pupil='#060403', rim='#140c08',
                 iris_r=0.94, pupil_r=0.42, around='dog', glint='#f3eee2'),
    'boston': dict(iris=['#140a06', '#24130a', '#341c0f', '#462614', '#58321a', '#6a3e22'], pupil='#050303', rim='#0c0706',
                   iris_r=0.86, pupil_r=0.5, around='dog', glint='#f3eee2'),
    'crow': dict(iris=['#08070a', '#0f0d10', '#171416', '#1f1a1b', '#282122', '#30282a'], pupil='#030303', rim='#050506',
                 iris_r=0.9, pupil_r=0.56, around='rim', glint='#e8e6e2'),
    'pigeon': dict(iris=['#5a1a08', '#8a2a0c', '#b03a10', '#cc5016', '#de6a1e', '#e88a30'], pupil='#070404', rim='#3a2c2c',
                   iris_r=0.88, pupil_r=0.42, around='ring', ring=['#4e4446', '#6a5e60', '#847878', '#9a8e8e'], glint='#f4efe6'),
    'koi': dict(rimk=0.5, limbus=0.92, side='#3a2e18', iris=['#4a3a14', '#7a6020', '#a8862e', '#c8a43c', '#dcbc52', '#e8d070'], pupil='#060505', rim='#1e1a14',
                iris_r=0.94, pupil_r=0.52, around='rim', glint='#f6f2e8'),
    'goldfish': dict(rimk=0.5, limbus=0.92, side='#6a3a18', iris=['#5a3c10', '#8a6018', '#b48424', '#d0a232', '#e2ba46', '#eed062'], pupil='#060505', rim='#2a1a10',
                     iris_r=0.94, pupil_r=0.52, around='rim', glint='#f6f2e8'),
    'medaka': dict(rimk=0.5, limbus=0.92, side='#5a4a2a', iris=['#3a4248', '#56626a', '#76848a', '#98a6aa', '#b8c4c4', '#d4dcd8'], pupil='#050607', rim='#24282a',
                   iris_r=0.95, pupil_r=0.5, around='rim', glint='#f6f4ee'),
    'catfish': dict(rimk=0.5, limbus=0.92, side='#2e3022', iris=['#3a2c10', '#5a4618', '#7a6020', '#98782a', '#b49036', '#c8a648'], pupil='#060505', rim='#1a1810',
                    iris_r=0.92, pupil_r=0.56, around='rim', glint='#f2eee4'),
}


def _hexs(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32)


def _poly_dist(px, py, poly):
    """Signed distance from points to a closed polygon (negative inside)."""
    P = np.asarray(poly, float)
    A, B = P, np.roll(P, -1, axis=0)
    d = np.full(px.shape, np.inf)
    inside = np.zeros(px.shape, bool)
    for (ax, ay), (bx, by) in zip(A, B):
        ex, ey = bx - ax, by - ay
        t = np.clip(((px - ax) * ex + (py - ay) * ey) / max(ex * ex + ey * ey, 1e-12), 0, 1)
        d = np.minimum(d, np.hypot(px - ax - t * ex, py - ay - t * ey))
        cross = ((ay > py) != (by > py)) & (px < (bx - ax) * (py - ay) / ((by - ay) + 1e-12) + ax)
        inside ^= cross
    return np.where(inside, -d, d)


def eye_local(T, E, mask):
    """Plate-local coordinates of the texels in mask: u toward the eye's outer corner, v up the eye (metres); both eyes
    in the left eye's frame (the right one mirrored), plus the side (+1 left, -1 right)."""
    P = T['P'][mask].astype(np.float64)
    side = np.where(P[:, 0] >= 0, 1.0, -1.0)
    Pm = P.copy(); Pm[:, 0] = np.abs(Pm[:, 0])
    n, up = np.asarray(E['n'], float), np.asarray(E['up'], float)
    s = np.cross(up, n); s /= np.linalg.norm(s)
    if s[0] < 0: s = -s
    d = Pm - np.asarray(E['c'], float)
    return d @ s, d @ up, d @ n, side


def paint_eye(out, T, tube, E, sp, names=('eye_l', 'eye_r'), skin=None, seed=5):
    """A detailed, realistic eye on each plate (see the module notes), and the lids round it on the `skin` texels."""
    w, h = E['w'], E['h']
    half = eye_half(w, h, E.get('shape', 'round'))
    poly = half + [(-a, b) for a, b in half[::-1][1:-1]]
    m = T['ok'] & np.isin(tube, list(names))
    if not m.any(): return m
    front = m & (T['v'] > T['v'][m].max() - 1e-6)
    out[m & ~front] = _hexs(sp['side']) if sp.get('side') else _hexs(sp['rim']) * 0.8
    u, v, _, side = eye_local(T, E, front)
    IR = np.array([_hexs(c) for c in sp['iris']])
    tx = T['X'][front]; ty = T['Y'][front]
    # the iris: a disc a touch above the middle, the limbal ring, fibres (spokes, every other one a step lighter or
    # darker), the collarette round the pupil, the lower iris lit, the upper third in the lid's shadow
    R = sp['iris_r'] * h
    cu, cv = 0.0, 0.03 * h
    du, dv = u - cu, v - cv
    rr = np.hypot(du, dv) / R
    ang = np.arctan2(dv, du * side)
    nsp = 26
    rng = np.random.default_rng(seed)
    edges = np.sort(rng.random(nsp)) * 2 * np.pi
    sid = np.searchsorted(edges, (ang + np.pi) % (2 * np.pi)) % nsp
    jag = rng.random(nsp)[sid] * 0.1
    pr = sp['pupil_r']
    k = np.where(rr > sp.get('limbus', 0.86) + jag * 0.4, 0, np.where(rr < pr + 0.2 + jag, 4, 2)).astype(float)
    fib = (rr > pr + 0.05) & (rr < 0.86)
    k += np.where(fib & (sid % 3 == 0), 1, np.where(fib & (sid % 3 == 1), -1, 0))
    k += np.where(dv < -0.25 * R, 1, 0) - np.where(dv > 0.42 * R, 2, np.where(dv > 0.2 * R, 1, 0))
    col = IR[np.clip(k, 0, len(IR) - 1).astype(int)]
    # outside the iris (the corners): the dark of the lids' inner margin, never white
    col = np.where((rr > 1.0)[:, None], IR[0] * 0.8, col)
    # the pupil: round, or a cat's slit; a one-step darker ring of iris round it
    if sp.get('pupil') and sp.get('slit'):
        pk = np.hypot(du / (R * sp['slit'][0]), dv / (R * sp['slit'][1]))
    else:
        pk = np.hypot(du, dv) / (R * pr)
    col = np.where(((pk >= 1) & (pk < 1.18) & (rr <= 1.0))[:, None], np.minimum(col, IR[1]), col)
    col = np.where((pk < 1)[:, None], _hexs(sp['pupil']), col)
    # the lid margin: dark all round, heavier along the upper lid
    dd = _poly_dist(u, v, poly)
    rimw = np.where(v > 0, 0.2 * h, 0.11 * h) * (1 + 0.25 * (np.abs(u) / w) ** 2) * sp.get('rimk', 1.0)
    col = np.where((dd > -rimw)[:, None], _hexs(sp['rim']), col)
    # one small hard highlight: up and toward the animal's left on both eyes (one light), a few texels square
    hu, hv = 0.34 * R * side, 0.36 * R
    gs = 0.11 * R
    g = (np.abs(u - hu) < gs) & (np.abs(v - cv - hv) < gs * 0.9) & (dd < -rimw)
    col = np.where(g[:, None], _hexs(sp['glint']), col)
    out[front] = col
    # round the plate on the skin
    if skin is not None and sp.get('around'):
        near = skin & T['ok'] & ~m
        P = T['P']
        c = np.asarray(E['c'], float)
        reach = max(w, h) * 2.2
        Pm = P.copy(); Pm[..., 0] = np.abs(Pm[..., 0])
        near &= np.linalg.norm(Pm - c, axis=-1) < reach
        near &= (T['N'] * np.where(P[..., 0:1] >= 0, 1, -1) * np.array([1, 0, 0]) + T['N'] * np.array([0, 1, 1])) @ np.asarray(E['n'], float) > 0.1
        if near.any():
            su, sv, sn, _ = eye_local(T, E, near)
            sd = _poly_dist(su, sv, poly)
            base = out[near].copy()
            a = sp['around']
            if a == 'dog':
                rim = sd < 0.16 * h + np.where(sv > 0, 0.05 * h, 0) + np.where(su > 0.7 * w, 0.06 * h, 0)
                crease = (~rim) & (sv > 0.25 * h) & (sd < 0.52 * h) & (np.abs(su) < 0.92 * w)
                lower = (~rim) & (sv < -0.1 * h) & (sd < 0.3 * h) & (np.abs(su) < 0.8 * w)
                base = np.where(crease[:, None], base * 0.72, base)
                base = np.where(lower[:, None], np.minimum(base * 1.1 + 6, 255), base)
                base = np.where(rim[:, None], _hexs(sp['rim']), base)
            elif a == 'ring':
                RG = np.array([_hexs(c_) for c_ in sp['ring']])
                ring_ = sd < 0.42 * h
                kk = np.clip(np.round(1.6 + sv / h * 1.2), 0, len(RG) - 1).astype(int)
                base = np.where(ring_[:, None], RG[kk], base)
                base = np.where((sd < 0.08 * h)[:, None], _hexs(sp['rim']), base)
            else:
                base = np.where((sd < 0.1 * h * sp.get('rimk', 1.0))[:, None], _hexs(sp['rim']), base)
            out[near] = base
    return m
