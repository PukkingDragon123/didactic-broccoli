"""Review renders for the animal builds (no browser): a perspective, textured, flat-lit view of a mesh, nearest texel
lookup, a z-buffer. sheet(views) tiles them with labels.
    img = render(P, F, UV, tex, yaw=0.6, pitch=0.25, size=(480, 400), frame=None)
"""
import numpy as np
from PIL import Image, ImageDraw


def render(P, F, UV, tex, yaw=0.6, pitch=0.25, size=(480, 400), frame=None, fov=30, bg=(58, 52, 46), light=(-0.4, 0.8, 0.6), amb=0.55, N=None):
    W, H = size
    P = np.asarray(P, float)
    lo, hi = (P.min(0), P.max(0)) if frame is None else frame
    c = (np.asarray(lo) + np.asarray(hi)) / 2
    rad = np.linalg.norm(np.asarray(hi) - np.asarray(lo)) / 2
    # camera on a sphere round c, looking at it (yaw 0: from the front, +z)
    d = np.array([np.sin(yaw) * np.cos(pitch), np.sin(pitch), np.cos(yaw) * np.cos(pitch)])
    dist = rad / np.tan(np.radians(fov / 2)) * 1.08
    eye = c + d * dist
    f = -d; r = np.cross(f, [0, 1, 0]); r /= np.linalg.norm(r); u = np.cross(r, f)
    Q = P - eye
    x, y, z = Q @ r, Q @ u, Q @ f
    k = (H / 2) / np.tan(np.radians(fov / 2))
    sx = W / 2 + x / z * k; sy = H / 2 - y / z * k
    img = np.zeros((H, W, 3)); img[:] = bg
    zb = np.full((H, W), 1e9)
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
    L = np.asarray(light, float); L /= np.linalg.norm(L)
    sh = amb + (1 - amb) * np.clip(fn @ L, 0, 1)
    th, tw = tex.shape[:2]
    for t, (i, j, kk) in enumerate(F):
        if (fn[t] @ (P[i] - eye)) > 0: continue
        xs, ys = sx[[i, j, kk]], sy[[i, j, kk]]
        x0, x1 = max(0, int(xs.min())), min(W - 1, int(xs.max()) + 1)
        y0, y1 = max(0, int(ys.min())), min(H - 1, int(ys.max()) + 1)
        if x0 > x1 or y0 > y1: continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        det = (ys[1] - ys[2]) * (xs[0] - xs[2]) + (xs[2] - xs[1]) * (ys[0] - ys[2])
        if abs(det) < 1e-9: continue
        l0 = ((ys[1] - ys[2]) * (gx - xs[2]) + (xs[2] - xs[1]) * (gy - ys[2])) / det
        l1 = ((ys[2] - ys[0]) * (gx - xs[2]) + (xs[0] - xs[2]) * (gy - ys[2])) / det
        l2 = 1 - l0 - l1
        m = (l0 >= 0) & (l1 >= 0) & (l2 >= 0)
        if not m.any(): continue
        # perspective-correct barycentrics
        iz = l0 / z[i] + l1 / z[j] + l2 / z[kk]
        zz = 1 / iz
        sub = zb[y0:y1 + 1, x0:x1 + 1]
        w = m & (zz < sub)
        if not w.any(): continue
        sub[w] = zz[w]
        b0, b1, b2 = l0 / z[i] * zz, l1 / z[j] * zz, l2 / z[kk] * zz
        uu = b0 * UV[i, 0] + b1 * UV[j, 0] + b2 * UV[kk, 0]
        vv = b0 * UV[i, 1] + b1 * UV[j, 1] + b2 * UV[kk, 1]
        col = tex[np.clip((vv * th).astype(int), 0, th - 1), np.clip((uu * tw).astype(int), 0, tw - 1)][..., :3] * sh[t]
        img[y0:y1 + 1, x0:x1 + 1][w] = col[w]
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))


def sheet(tiles, cols=3, label_h=18):
    """tiles: [(PIL image, label)] -> one image."""
    w = max(t.width for t, _ in tiles); h = max(t.height for t, _ in tiles) + label_h
    rows = (len(tiles) + cols - 1) // cols
    out = Image.new('RGB', (w * cols, h * rows), (30, 28, 26))
    dr = ImageDraw.Draw(out)
    for n, (t, lab) in enumerate(tiles):
        x, y = (n % cols) * w, (n // cols) * h
        out.paste(t, (x, y))
        dr.text((x + 6, y + t.height + 3), lab, fill=(230, 220, 200))
    return out
