"""Hand-painted pixel-art coats for the blocky animals (blocky.py), painted per texel from the rest-pose surface
(blocky.fields): a tone field (painted form light, soft painted occlusion in creases and under the body, fur clumps and
strands that run along each tube, feather rows) quantised into hue-shifted ramps, so every surface is a few clean
colour steps with crisp clusters (no speckle, no gradients, no flat single colours).

  R = ramp('#b46a38')                      a 9-step ramp, cool darks to warm lights (or ramp_hex([...]))
  tone = form(T) - 1.6 * ao(T, spheres) + fur(T, ...)    then  put(out, mask, R, tone, mid)
"""
import numpy as np
from coat import hash2, vnoise3


def hx(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32)


def ramp(base, n=9, dark=0.34, light=1.3, cool=(0.86, 0.93, 1.12), warm=(1.07, 1.0, 0.88)):
    b = hx(base) if isinstance(base, str) else np.asarray(base, np.float32)
    out = []
    for k in range(n):
        t = k / (n - 1)
        f = dark + (light - dark) * t
        tint = np.array(cool) * (1 - t) + np.array(warm) * t
        out.append(np.clip(b * f * tint, 0, 255))
    return np.array(out, np.float32)


def ramp_hex(lst):
    return np.array([hx(h) for h in lst], np.float32)


BAYER = (np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) + 0.5) / 16 - 0.5


def put(out, mask, R, tone, mid=0.55, dither=0.0, T=None):
    """Quantise tone (ramp steps from the ramp's mid point) into R on mask."""
    if not mask.any(): return
    t = tone[mask] + mid * (len(R) - 1)
    if dither and T is not None:
        t = t + BAYER[T['Y'][mask] % 4, T['X'][mask] % 4] * dither
    k = np.clip(np.round(t), 0, len(R) - 1).astype(int)
    out[mask] = R[k]


# ------------------------------------------------------------------ tone fields
def form(T, L=(-0.3, 1.0, 0.45), k=1.1, top=0.0):
    """Painted light on the facets (soft: the game lights the facets too), plus an optional lift with height."""
    L = np.asarray(L, float); L = L / np.linalg.norm(L)
    return (T['N'] @ L) * k + top * T['P'][..., 1]


def spheres_of(tubes, shrink=0.9, skip=()):
    """Occluder spheres from every tube's rings: (centre, radius, tube index)."""
    S = []
    for ti, t in enumerate(tubes):
        if t.part in skip or t.name in skip: continue
        src = t.mirror_of or t
        sg = -1 if t.mirror_of is not None else 1
        for r in src.rings:
            lp = np.array(r.loop)
            rad = 0.5 * (np.ptp(lp[:, 0]) * 0.5 + np.ptp(lp[:, 1]) * 0.5) * shrink
            c = r.c.copy(); c[0] *= sg
            S.append((c, rad, ti))
    return S


def ao(T, S, own=False, reach=2.5):
    """Occlusion from occluder spheres (a sphere of radius r at distance d covers ~ (r / d)^2 of the sky, weighted by
    how much it faces the surface); the surface's own tube is skipped unless own."""
    P, N, tube = T['P'], T['N'], T['tube']
    occ = np.zeros(P.shape[:2], np.float32)
    for c, r, ti in S:
        d = c - P
        dist = np.linalg.norm(d, axis=-1) + 1e-6
        m = T['ok'] & (dist < r * reach * 3) & (own | (tube != ti))
        if not m.any(): continue
        cos = np.clip((N[m] * d[m]).sum(-1) / dist[m], 0, 1)
        k = np.clip((r / np.maximum(dist[m], r * 1.05)) ** 2, 0, 1) * (cos ** 0.8)
        occ[m] += k
    return np.clip(occ, 0, 1.5)


def ground(T, h=0.1, k=1.0):
    """Darker toward the floor, most under things."""
    y = T['P'][..., 1]
    return k * np.clip(1 - y / h, 0, 1) ** 2 * np.clip(0.4 - T['N'][..., 1], 0, 1.4)


def under(T, k=1.0):
    return k * np.clip(-T['N'][..., 1] - 0.1, 0, 1)


def clumps(T, sx=5.0, sy=12.0, seed=1, flow=1):
    """Fur clumps: blobs stretched along the tube (texel space), each lit at its tip, dark in the partings."""
    X, Y = T['X'].astype(np.float64), T['Y'].astype(np.float64) * flow
    n = vnoise3(X / sx, Y / sy, T['tube'] * 7.0, seed)
    n2 = vnoise3(X / (sx * 0.5), Y / (sy * 0.5), T['tube'] * 7.0 + 3, seed + 1)
    return (n - 0.5) * 2.0 + (n2 - 0.5) * 0.8


def strands(T, L=(4, 8), p_dark=0.22, p_light=0.16, dark=1.0, light=0.7, seed=3, flow=1, w=1):
    """Hair strands one texel wide (w: columns per strand) running along the tube (texel Y), a dark root fading out
    and lit tips, staggered per column."""
    X, Y = T['X'] // w, T['Y'] * flow
    La = L[0] + (hash2(X, np.zeros_like(X), seed + 9) * (L[1] - L[0] + 1)).astype(int)
    ph = (hash2(X, np.zeros_like(X), seed) * 97).astype(int)
    s = Y + ph
    seg = np.floor_divide(s, La)
    k = (s - seg * La) / np.maximum(La - 1, 1)
    r = hash2(X, seg & 0xffff, seed + 1)
    out = np.where(r < p_dark, -dark * (1 - k) - 0.15, 0.0)
    out = np.where(r > 1 - p_light, light * k, out)
    return out


def strokes(T, p, L=(6, 12), seed=3, flow=1, w=1, gap=2):
    """Directional brush strokes of tipped hair along the tube (texel Y): per column of w texels, runs of L texels, each
    drawn with probability p (a per-texel array or a number); returns 0 off a stroke, else 0..1 from its root to its
    dark tip (gap texels left bare between strokes in a column, so a stroke never reads as a dot or a solid bar)."""
    X, Y = T['X'] // w, T['Y'] * flow
    La = L[0] + (hash2(X, np.zeros_like(X), seed + 9) * (L[1] - L[0] + 1)).astype(int)
    ph = (hash2(X, np.zeros_like(X), seed) * 97).astype(int)
    s = Y + ph
    seg = np.floor_divide(s, La)
    k = s - seg * La
    r = hash2(X, seg & 0xffff, seed + 1)
    on = (r < p) & (k < La - gap)
    return np.where(on, (k + 1) / np.maximum(La - gap, 1), 0.0)


def scales(T, cw=6.0, ch=5.0, seed=5, flow=1, lit=0.8, gap=-1.0):
    """Overlapping rows of feathers / scales: staggered rounded tips pointing along -flow (down the tube), each lit
    toward its tip, a dark edge where it overlaps the next row."""
    X, Y = T['X'].astype(np.float64), T['Y'].astype(np.float64) * flow
    row = np.floor(Y / ch)
    jit = hash2(row.astype(np.int64) & 0xffff, np.zeros_like(row, np.int64), seed) * cw
    off = (row % 2) * cw * 0.5 + jit
    col = np.floor((X + off) / cw)
    a = ((X + off) / cw - col) - 0.5             # -0.5 .. 0.5 across the feather
    b = Y / ch - row                             # 0 .. 1 along it (1 = its free tip)
    edge = (b - (1 - 1.6 * a * a)) > -0.18        # the rounded tip of the feather above overlaps here
    tone = (b - 0.5) * lit
    return np.where(edge, gap, tone), a, b, col


def jag(T, f=60.0, seed=7, a=1.0):
    """A ragged offset for marking edges (3D noise in metres x f), -a..a."""
    P = T['P']
    n = vnoise3(P[..., 0] * f, P[..., 1] * f, P[..., 2] * f, seed) - 0.5
    n2 = vnoise3(P[..., 0] * f * 3, P[..., 1] * f * 3, P[..., 2] * f * 3, seed + 5) - 0.5
    return (n * 1.4 + n2 * 0.6) * a


# ------------------------------------------------------------------ faces
def eye_frame(axis, up=(0, 1, 0)):
    f = np.asarray(axis, float); f /= np.linalg.norm(f)
    u = np.asarray(up, float); u = u - f * (u @ f); u /= np.linalg.norm(u)
    s = np.cross(u, f)
    return f, u, s


def local2(T, c, axis, up=(0, 1, 0), reach=0.03, facing=0.05):
    """Surface texels near c, as 2D coordinates on the plane across `axis` (s right as seen from the front, u up)."""
    f, u, s = eye_frame(axis, up)
    d = T['P'] - np.asarray(c, float)
    near = T['ok'] & (np.linalg.norm(d, axis=-1) < reach) & ((T['N'] @ f) > facing)
    return near, d @ s, d @ u


def paint_eye(out, T, c, axis, w, h, cols, shape='almond', tilt=0.0, side=1, iris_r=0.62, lid=1.0, glint=True, up=(0, 1, 0)):
    """One painted animal eye, calm and well placed (the people's hand: a dark lid line all round, an iris that fills
    the opening, a darker pupil, the upper lid's shadow over the top of the iris, one small dull catchlight; no white).
    shape: 'almond' (outer corner up by tilt) | 'round' | 'oval'. cols: rim, iris, iris_d, pupil, lidline, glint."""
    near, a, b = local2(T, c, axis, up, reach=max(w, h) * 2.2)
    a = a * side                                   # + toward the outer corner
    b = b - a * tilt
    x, y = a / w, b / h
    if shape == 'almond':
        top = 1 - 0.55 * (x + 0.15) ** 2 - 0.35 * np.clip(-x, 0, 1)
        bot = -(1 - 0.75 * (x - 0.05) ** 2) * 0.85
        inside = (np.abs(x) < 1) & (y < top) & (y > bot)
        rimd = np.minimum(top - y, y - bot)
    else:
        rr = np.hypot(x, y * (1.0 if shape == 'round' else 1.25))
        inside = rr < 1
        rimd = 1 - rr
    m = near & inside
    iris = np.hypot(x - 0.04 * side, y + 0.02) < iris_r * 1.25
    out[m] = cols['iris_d']
    out[m & iris] = cols['iris']
    lower = m & iris & (y < -0.15)
    out[lower] = cols.get('iris_l', cols['iris'])
    pup = m & (np.hypot(x, y * 0.95) < iris_r * 0.55)
    out[pup] = cols['pupil']
    shadow = m & (y > 0.38 * lid)
    out[shadow] = np.minimum(out[shadow], cols['iris_d'] * 0.7)
    rim = near & (inside & (rimd < 0.16 * (1.1 if shape != 'almond' else 1.0)) | ((~inside) & _ring(x, y, shape) ))
    out[rim] = cols['rim']
    if glint:
        g = m & (np.abs(x + 0.28 * side) < 0.13) & (np.abs(y - 0.3) < 0.13)
        out[g] = cols['glint']
    return m


def _ring(x, y, shape):
    if shape == 'almond':
        top = 1 - 0.55 * (x + 0.15) ** 2 - 0.35 * np.clip(-x, 0, 1)
        bot = -(1 - 0.75 * (x - 0.05) ** 2) * 0.85
        return (np.abs(x) < 1.1) & (y < top + 0.22) & (y > bot - 0.2)
    rr = np.hypot(x, y * (1.0 if shape == 'round' else 1.25))
    return rr < 1.18


def to_u8(out):
    return np.clip(out, 0, 255).astype(np.uint8)


def tufts(T, cw=5, ch=11, seed=11, flow=1, lit=0.55, part_=-0.9, jitter=0.45):
    """Pixel-art fur clumps: staggered flame-shaped locks (cw texels wide, ch long) pointing along the flow, each lit on
    one side and toward its tip, dark partings between them; every lock a little different (size, offset)."""
    X = T['X'].astype(np.int64)
    Y = (T['Y'] * flow).astype(np.int64) + 4096
    best = np.full(X.shape, -9.0)
    out = np.zeros(X.shape)
    for dr in (0, 1):                      # this row's lock and the tip of the one above reaching into it
        row = Y // ch - dr
        jx = (hash2(row & 0xffff, np.zeros_like(row), seed) * cw).astype(np.int64)
        xx = X + jx + (row % 2) * (cw // 2)
        col = xx // cw
        h = hash2(col & 0xffff, row & 0xffff, seed + 1)
        L = ch * (1.25 + 0.5 * h)                      # this lock's length (overlaps the next row)
        b = (Y - row * ch) / L                        # 0 root .. 1 tip
        a = (xx - col * cw + 0.5) / cw - 0.5 + (hash2(col & 0xffff, row & 0xffff, seed + 2) - 0.5) * jitter * 0.5
        wprof = 0.5 * (1 - b ** 1.6) + 0.06
        inside = (b >= 0) & (b < 1) & (np.abs(a) < wprof)
        t = -a * 2 * lit + (b - 0.35) * 0.5 + (h - 0.5) * 0.5
        take = inside & (b > best)                    # the lock on top: the one whose tip reaches here
        out = np.where(take, t, out)
        best = np.where(take, b, best)
    return np.where(best > -9, out, part_)


def relief(T, sx=2.6, sy=9.0, k=1.2, seed=3, low=0.8, light=(1, 1)):
    """Fur relief: a heightfield of locks stretched along the tube (texel space, value noise in two octaves) shaded by an
    emboss (light from one side and up the tube), plus broad low patches: painted clumps, no per-texel noise."""
    X, Y = T['X'].astype(np.float64), T['Y'].astype(np.float64)
    z = T['tube'] * 7.0
    h = vnoise3(X / sx, Y / sy, z, seed) * 3 + vnoise3(X / (sx * 2.3), Y / (sy * 2), z + 2, seed + 1) * 2
    dy, dx = light
    e = np.roll(np.roll(h, dy, 0), dx, 1) - np.roll(np.roll(h, -dy, 0), -dx, 1)
    lo = (vnoise3(X / (sx * 5.5), Y / (sy * 3.3), z + 5, seed + 2) - 0.5) * 2 * low
    return e * k + lo
