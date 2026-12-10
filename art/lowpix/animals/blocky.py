"""Blocky low-poly world animals (the owner's rule: "world animals = blocky low poly, like the people"), built the way
the people are (src/people/blocky.js, anatomy.js boxSection, head.js, mesh.js): every part is a tube lofted through
authored cross-sections (chamfered box sections with a bevel facet on each corner, or hand-placed half-sections for
heads and muzzles), flat-shaded (one normal per facet, so the planes read as bevelled blocks), one atlas.

  r = ring(c, bsec(...))            a cross-section at c (box half-section; or half=[(x, y), ...] by hand)
  t = Tube('fore_l', rings, ref=(0, 0, 1), cap1=('dome', 0.004))   lofted along the ring centres
  M = Model(); M.add(t); M.add(mirror(t, 'fore_r'))                (author the +x side, mirror the other)
  M.reserve('iris', 256, 64)                                       (a fixed texel block: frames, patches)
  G = M.build(atlas=(1024, 1024), dens=800)  -> arrays: P, N, UV, F, part, attrs (u, v, lx, ly per vertex), rects
  T = fields(G)                                                    per texel: ok, P, N, part, tube, u, v, lx, ly, X, Y

Frames: a ring's tangent T runs along the centres; its section's y axis is the tube's reference direction (ref, or the
ring's own `up`) made perpendicular to T, its x axis = y x T, flipped to point to world +x where it can (so a section
authored for the animal's left side is the left side). A ring's 2D points run from the bottom centre (the seam: under
the belly, behind a leg) up the +x side to the top centre and down the -x side.
UVs: each tube is one island unrolled round its rings (u = arc length from the top centre line, v = length along the
tube, both in metres; texels stay square at the model's density); caps are their own planar islands. Painters get the
rest-pose surface point, its facet normal, the part, and these tube coordinates per texel (fields()), so fur can run
along v and markings can be placed in 3D or along the tube.
"""
import numpy as np

V3 = lambda *a: np.array(a if len(a) == 3 else a[0], float)


def nrm(v):
    v = np.asarray(v, float)
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)


# ------------------------------------------------------------------ sections
def bsec(wt, wb=None, up=0.02, dn=None, bev=0.32, bevB=None, ridge=0.0, keel=0.0, bulge=0.0, ym=None, mid=True, m=3, dx=0.0):
    """A chamfered box half-section (+x side, bottom centre -> top centre): top half-width wt, bottom half-width wb,
    up / dn above / below the ring centre, corners bevelled by bev (bevB: the bottom corners) of the smaller half-size
    with m points each (2: a plain chamfer, 3: a chamfer with a bevel facet each side, like the people's boxes), a ridge
    / keel raising the top / bottom centre, a side midpoint pushed out by bulge at height ym (None: halfway)."""
    wb = wt if wb is None else wb
    dn = up if dn is None else dn
    bevB = bev if bevB is None else bevB
    ct, cb = bev * min(wt, up + dn), bevB * min(wb, up + dn)
    ct, cb = min(ct, wt * 0.95, (up + dn) * 0.45), min(cb, wb * 0.95, (up + dn) * 0.45)
    out = [(0.0, -dn - keel)]

    def corner(cx, cy, c, a0, a1):
        pts = []
        for j in range(m):
            th = a0 + (a1 - a0) * (j / (m - 1) if m > 1 else 0.5)
            rr = 0.93 if 0 < j < m - 1 else 1.0
            pts.append((cx + c * np.cos(th) * rr, cy + c * np.sin(th) * rr))
        return pts
    out += corner(wb - cb, -dn + cb, cb, -np.pi / 2, 0)
    if mid:
        y0, y1 = -dn + cb, up - ct
        out.append(((wb + wt) / 2 + bulge, (y0 + y1) / 2 if ym is None else ym))
    out += corner(wt - ct, up - ct, ct, 0, np.pi / 2)
    out.append((0.0, up + ridge))
    if dx:
        out = [(x + dx * (1 if x > 0 else 0), y) for x, y in out]
    return out


def full(half):
    """Mirror a half-section (bottom centre .. top centre on +x) into the whole loop."""
    h = [tuple(p) for p in half]
    return h + [(-x, y) for x, y in reversed(h[1:-1])]


def scale_sec(half, sx=1.0, sy=1.0):
    return [(x * sx, y * sy) for x, y in half]


class Ring:
    def __init__(self, c, half=None, loop=None, up=None, t=None, tag=None):
        self.c = np.asarray(c, float)
        self.loop = loop if loop is not None else full(half)
        self.up = None if up is None else nrm(up)
        self.t = None if t is None else nrm(t)
        self.tag = tag


def ring(c, half=None, **kw):
    return Ring(c, half, **kw)


# ------------------------------------------------------------------ tubes
class Tube:
    """A lofted part. cap0 / cap1: None (open), 'flat', ('dome', d) (a faceted point d beyond the ring along the
    tube), ('point', [x, y, z]) (a fan to that point). dens: density multiplier for its island (the face: > 1)."""

    def __init__(self, name, rings, part=None, ref=(0, 1, 0), cap0=None, cap1=None, dens=1.0, flipx=True, seam=0):
        self.name, self.part = name, part or name
        self.rings, self.ref = rings, nrm(ref)
        self.cap0, self.cap1, self.dens, self.flipx = cap0, cap1, dens, flipx
        self.mirror_of = None
        self.seam = seam

    def frames(self):
        C = np.array([r.c for r in self.rings])
        n = len(C)
        out = []
        for i, r in enumerate(self.rings):
            if r.t is not None: T = r.t
            elif n == 1: T = np.array([0, 0, 1.0])
            elif i == 0: T = nrm(C[1] - C[0])
            elif i == n - 1: T = nrm(C[-1] - C[-2])
            else: T = nrm(nrm(C[i + 1] - C[i]) + nrm(C[i] - C[i - 1]))
            ref = r.up if r.up is not None else self.ref
            U = ref - T * (ref @ T)
            if np.linalg.norm(U) < 1e-6: U = np.array([0, 0, 1.0]) - T * T[2]
            U = nrm(U)
            S = nrm(np.cross(U, T))
            if self.flipx and S[0] < -0.3: S = -S
            out.append((T, S, U))
        return out

    def points(self):
        """3D ring points [ring][k] and their 2D section coordinates."""
        P, L = [], []
        for r, (T, S, U) in zip(self.rings, self.frames()):
            lp = np.array(r.loop, float)
            if self.seam: lp = np.roll(lp, -self.seam, 0)
            P.append(r.c + lp[:, :1] * S + lp[:, 1:2] * U)
            L.append(lp)
        return P, L


def mirror(t, name=None, part=None):
    m = Tube(name or t.name.replace('_l', '_r').replace('L', 'R'), t.rings, part or (name or t.part.replace('_l', '_r')), t.ref, t.cap0, t.cap1, t.dens, t.flipx, t.seam)
    m.mirror_of = t
    return m


# ------------------------------------------------------------------ meshing
class Geo:
    """Growing arrays of flat-shaded facets: each facet its own vertices (position, normal, island coords)."""

    def __init__(self):
        self.P, self.N, self.I, self.F, self.A = [], [], [], [], []   # I: island-local texel coords (metres)
        self.n = 0

    def facet(self, pts, isl, attrs, tris):
        pts = np.asarray(pts, float)
        n = np.zeros(3)
        for a, b, c in tris: n += np.cross(pts[b] - pts[a], pts[c] - pts[a])
        if np.linalg.norm(n) < 1e-14: return
        n = nrm(n)
        for k in range(len(pts)):
            self.P.append(pts[k]); self.N.append(n); self.I.append(isl[k]); self.A.append(attrs[k])
        for a, b, c in tris: self.F.append((self.n + a, self.n + b, self.n + c))
        self.n += len(pts)


class Island:
    def __init__(self, name, w, h, dens=1.0, fixed=False):
        self.name, self.w, self.h, self.dens, self.fixed = name, w, h, dens, fixed
        self.x = self.y = 0
        self.lo = self.hi = 0       # (vertex range)


def mesh_tube(t, tid, G, partid):
    """Facets of one tube into G; returns its island (size in metres at density 1) and the vertex range."""
    P, L = t.points()
    nR, nK = len(P), len(P[0])
    C = [r.c for r in t.rings]
    arcs = []
    for i in range(nR):
        e = np.linalg.norm(np.roll(P[i], -1, 0) - P[i], axis=1)
        a = np.concatenate([[0], np.cumsum(e)])
        arcs.append(a - a[-1] / 2)      # centred: 0 = halfway round = the top centre line
    vs = [0.0]
    for i in range(nR - 1):
        vs.append(vs[-1] + np.linalg.norm(P[i + 1] - P[i], axis=1).mean())
    W = max(a[-1] - a[0] for a in arcs)
    Vt = max(vs[-1], 1e-9)
    def att(i, k, kk):
        h = max(arcs[i][-1], 1e-9)
        return (arcs[i][k], vs[i], *L[i][kk], arcs[i][k] / h, vs[i] / Vt)
    lo = G.n
    for i in range(nR - 1):
        ax0, ax1 = C[i], C[i + 1]
        # one winding per ring pair (the area-weighted majority vote), so concave sections (cupped ears) stay closed
        vote = 0.0
        for k in range(nK):
            k1 = (k + 1) % nK
            q = [P[i][k], P[i][k1], P[i + 1][k1], P[i + 1][k]]
            d = ax1 - ax0
            qa = np.mean(q, 0)
            s = np.clip((qa - ax0) @ d / (d @ d + 1e-12), 0, 1)
            vote += np.cross(q[2] - q[0], q[3] - q[1]) @ (qa - (ax0 + d * s))
        flip = vote < 0
        for k in range(nK):
            k1 = (k + 1) % nK
            q = [P[i][k], P[i][k1], P[i + 1][k1], P[i + 1][k]]
            uv = [(arcs[i][k], vs[i]), (arcs[i][k + 1], vs[i]), (arcs[i + 1][k + 1], vs[i + 1]), (arcs[i + 1][k], vs[i + 1])]
            at = [att(i, k, k), att(i, k + 1, k1), att(i + 1, k + 1, k1), att(i + 1, k, k)]
            n = np.cross(q[2] - q[0], q[3] - q[1])
            if np.linalg.norm(n) < 1e-12: continue
            if flip:
                q, uv, at = q[::-1], uv[::-1], at[::-1]
            # skip degenerate quads (both rows collapsed), split along the shorter diagonal
            tri = [(0, 1, 2), (0, 2, 3)] if np.linalg.norm(q[0] - q[2]) <= np.linalg.norm(q[1] - q[3]) else [(0, 1, 3), (1, 2, 3)]
            G.facet(q, [(u + W / 2, v) for u, v in uv], at, tri)
    isl = [Island(t.name, W, vs[-1], t.dens)]
    isl[0].lo, isl[0].hi = lo, G.n
    # caps
    fr = t.frames()
    for end, cap in ((0, t.cap0), (nR - 1, t.cap1)):
        if not cap: continue
        T, S, U = fr[end]
        sg = -1 if end == 0 else 1
        ring_p = P[end]
        if cap == 'flat': tip = C[end] + 0 * T
        elif cap[0] == 'dome': tip = C[end] + T * cap[1] * sg
        else: tip = np.asarray(cap[1], float)
        if not isinstance(cap, str) and cap[0] == 'dome' and len(cap) > 2: tip = tip + np.asarray(cap[2], float)
        xy = np.stack([(ring_p - C[end]) @ S, (ring_p - C[end]) @ U], 1)
        txy = np.array([(tip - C[end]) @ S, (tip - C[end]) @ U])
        mn = np.minimum(xy.min(0), txy)
        mx = np.maximum(xy.max(0), txy)
        lo2 = G.n
        for k in range(nK):
            k1 = (k + 1) % nK
            q = [ring_p[k], ring_p[k1], tip]
            if np.linalg.norm(np.cross(q[1] - q[0], q[2] - q[0])) < 1e-12: continue
            n = np.cross(q[1] - q[0], q[2] - q[0])
            ii = [xy[k] - mn, xy[k1] - mn, txy - mn]
            at = [att(end, k, k), att(end, k + 1, k1), (0.0, vs[end], 0.0, 0.0, 0.0, vs[end] / Vt)]
            if n @ (T * sg) < 0: q, ii, at = q[::-1], ii[::-1], at[::-1]
            G.facet(q, ii, at, [(0, 1, 2)])
        c = Island(t.name + ('.cap0' if end == 0 else '.cap1'), mx[0] - mn[0], mx[1] - mn[1], t.dens)
        c.lo, c.hi = lo2, G.n
        isl.append(c)
    return isl


class Model:
    def __init__(self):
        self.tubes, self.extra, self.reserved = [], [], []

    def add(self, *ts):
        for t in ts: self.tubes.append(t)
        return ts[0] if len(ts) == 1 else ts

    def reserve(self, name, w, h):
        """A fixed block of texels in the atlas (iris frames, lid patches): its rect comes back in build()['rects']."""
        self.reserved.append((name, w, h))

    def build(self, atlas=(1024, 1024), dens=800.0, pad=3, parts=None):
        G = Geo()
        islands, tube_of = [], []
        mirrored = []
        parts = list(parts or [])
        for tid, t in enumerate(self.tubes):
            if t.part not in parts: parts.append(t.part)
            src = t.mirror_of or t
            lo = G.n
            isl = mesh_tube(src, tid, G, parts.index(t.part))
            if t.mirror_of is not None:
                mirrored.append((lo, G.n))
                for k in isl: k.name = t.name + k.name[len(src.name):]
            islands += isl
            tube_of += [tid] * (G.n - lo)
        P, N = np.array(G.P), np.array(G.N)
        F = np.array(G.F, np.int64)
        I = np.array(G.I)
        A = np.array(G.A)
        tube_of = np.array(tube_of)
        for lo, hi in mirrored:
            P[lo:hi, 0] *= -1; N[lo:hi, 0] *= -1
        flip = np.zeros(len(F), bool)
        for lo, hi in mirrored: flip |= (F[:, 0] >= lo) & (F[:, 0] < hi)
        F[flip] = F[flip][:, [0, 2, 1]]
        part = np.array([parts.index(self.tubes[t].part) for t in tube_of])
        # pack: islands at density D (texels / metre), shrinking D until everything fits
        Wt, Ht = atlas
        D = dens
        for _ in range(60):
            rects = self._pack(islands, D, pad, Wt, Ht)
            if rects is not None: break
            D *= 0.96
        else:
            raise RuntimeError('atlas too small')
        UV = np.zeros((len(P), 2))
        for isl in islands:
            x, y = isl.x, isl.y
            d = D * isl.dens
            sl = slice(isl.lo, isl.hi)
            UV[sl, 0] = (x + pad + I[sl, 0] * d) / Wt
            UV[sl, 1] = (y + pad + I[sl, 1] * d) / Ht
        print(f'blocky: {len(F)} tris, {len(P)} verts, density {D:.0f} px/m, atlas {Wt}x{Ht}')
        return dict(P=P, N=N, UV=UV, F=F, part=part, parts=parts, tube=tube_of, u=A[:, 0], v=A[:, 1], lx=A[:, 2], ly=A[:, 3],
                    uf=A[:, 4], vf=A[:, 5], rects=rects, W=Wt, H=Ht, dens=D, tubes=self.tubes)

    def _pack(self, islands, D, pad, Wt, Ht):
        items = []
        for isl in islands:
            d = D * isl.dens
            items.append((isl, int(np.ceil(isl.w * d)) + 2 * pad + 1, int(np.ceil(isl.h * d)) + 2 * pad + 1))
        for name, w, h in self.reserved:
            items.append((name, w, h))
        items.sort(key=lambda it: -it[2])
        x = y = rowh = 0
        rects = {}
        for it, w, h in items:
            if w > Wt: return None
            if x + w > Wt: x, y, rowh = 0, y + rowh, 0
            if y + h > Ht: return None
            if isinstance(it, Island): it.x, it.y = x, y
            else: rects[it] = (x, y, w, h)
            x += w; rowh = max(rowh, h)
        return rects


# ------------------------------------------------------------------ per-texel fields
def raster(P, F, UV, W, H, grow=3):
    """Per texel: the triangle covering it and its barycentrics (coverage grown a few texels for mips / seams)."""
    tri = np.full((H, W), -1, np.int32)
    bary = np.zeros((H, W, 3), np.float32)
    U, V = UV[:, 0] * W, UV[:, 1] * H
    for t, (i, j, k) in enumerate(F):
        xs, ys = U[[i, j, k]], V[[i, j, k]]
        x0, x1 = max(0, int(np.floor(xs.min()))), min(W - 1, int(np.ceil(xs.max())))
        y0, y1 = max(0, int(np.floor(ys.min()))), min(H - 1, int(np.ceil(ys.max())))
        if x0 > x1 or y0 > y1: continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        det = (ys[1] - ys[2]) * (xs[0] - xs[2]) + (xs[2] - xs[1]) * (ys[0] - ys[2])
        if abs(det) < 1e-12: continue
        l0 = ((ys[1] - ys[2]) * (gx - xs[2]) + (xs[2] - xs[1]) * (gy - ys[2])) / det
        l1 = ((ys[2] - ys[0]) * (gx - xs[2]) + (xs[0] - xs[2]) * (gy - ys[2])) / det
        l2 = 1 - l0 - l1
        e = -1e-4
        m = (l0 >= e) & (l1 >= e) & (l2 >= e)
        sub = tri[y0:y1 + 1, x0:x1 + 1]
        sub[m] = t
        bary[y0:y1 + 1, x0:x1 + 1][m] = np.stack([l0, l1, l2], -1)[m]
    core = tri >= 0
    for _ in range(grow):
        empty = tri < 0
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            sh = np.roll(np.roll(tri, dy, 0), dx, 1)
            shb = np.roll(np.roll(bary, dy, 0), dx, 1)
            take = empty & (sh >= 0) & (tri < 0)
            tri[take] = sh[take]; bary[take] = shb[take]
    return tri, bary, core


def fields(G):
    """Per-texel data for the painters: ok (covered), core (inside a facet), P (rest position), N (facet normal), part,
    tube, u / v (metres round / along the tube), lx / ly (the section's 2D coordinates), X / Y (texel indices)."""
    W, H = G['W'], G['H']
    tri, bary, core = raster(G['P'], G['F'], G['UV'], W, H)
    ok = tri >= 0
    t = np.where(ok, tri, 0)
    idx = G['F'][t]
    b = bary[..., None]
    f = lambda A: (A[idx] * b).sum(2) if A.ndim == 2 else (A[idx] * bary).sum(2)
    out = dict(ok=ok, core=core, tri=tri, P=f(G['P']), N=G['N'][idx[..., 0]], part=G['part'][idx[..., 0]], tube=G['tube'][idx[..., 0]],
               u=f(G['u']), v=f(G['v']), lx=f(G['lx']), ly=f(G['ly']), uf=f(G['uf']), vf=f(G['vf']))
    out['Y'], out['X'] = np.mgrid[0:H, 0:W]
    out['W'], out['H'] = W, H
    return out


# ------------------------------------------------------------------ joints helpers
def lerp3(a, b, t):
    a, b = np.asarray(a, float), np.asarray(b, float)
    return a + (b - a) * t


def tris(G):
    return len(G['F'])


def raycast(P, F, o, d):
    """The nearest hit of the ray o + t d (t > 0) on the triangles: (t, point, triangle) or None."""
    o, d = np.asarray(o, float), nrm(d)
    A, B, C = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]
    e1, e2 = B - A, C - A
    h = np.cross(d, e2); a = (e1 * h).sum(1); ok = np.abs(a) > 1e-12
    f = np.where(ok, 1 / np.where(ok, a, 1), 0); s = o - A
    u = f * (s * h).sum(1); q = np.cross(s, e1); v = f * (q @ d); t = f * (e2 * q).sum(1)
    hit = ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (t > 1e-9)
    if not hit.any(): return None
    k = np.where(hit)[0][np.argmin(t[hit])]
    return t[k], o + d * t[k], k
