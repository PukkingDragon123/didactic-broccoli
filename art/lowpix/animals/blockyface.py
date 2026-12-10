"""Calm, stylised faces for the blocky world animals (the owner: no uncanny eyes; the people's faces are the bar): each
eye is one dark shape, a thin plate set into the head and lined up with the facet it sits on (its front is one flat plane,
so the shape never slides across a facet edge), mirrored so both sides match; no iris rings, no white, no lid rims. The
nose is one clean faceted block with two painted nostrils, the mouth one painted line (in the scripts).
    E = place_eyes(M, E)       (after the head is final: finds the facet under each eye, adds eye_l / eye_r plates)
    paint_eyes(out, T, tube, E, col)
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


def place_eyes(M, E, part='head', rise=0.0015, depth=0.003):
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
    tb = Tube('eye_l', [ring(c - n * depth, half, t=n, up=up), ring(c + n * rise, half, t=n, up=up)], part=part, cap1='flat', dens=1.8)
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
