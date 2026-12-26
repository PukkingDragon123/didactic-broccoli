// Wearable cosmetics as real models: hats, glasses, masks, scarves and bags imported from hand-made CC0 / CC BY models
// (art/lowpix/world/world.json, ids 'wear_*' and a few props worn as hats, converted to the game's pixel-art style by
// tools/lowpix-world.mjs; credits in CREDITS.md). Each piece is fitted onto the wearer once its model is in:
//   wearPiece(fit)  -> THREE.Group  (head units for head pieces, metres for body pieces; empty until the model loads)
//   fit = { m: model id under lowpix/world/, w | h: size (x width | y height, in the anchor's units),
//           y: bottom | cy: centre | yt: top (y), z: centre | zf: front | zb: back (z), x, rx, ry, rz: turn the model first }
// Head units (src/people/cosmetics.js): 1 = a twentieth of the head's height, head bone at the origin, +z = the face,
// crown y 16, hairline 13.2, brows 8, eyes 6, cranium centre z 2.4, face plane z 10.8.
//   wearDress(fit, anchor) / wearPreview(fit, anchor): the { dress, preview } pair a catalogue entry spreads in;
//   anchor: 'head' (on the head group, hair tucked in when the entry has cover) | 'crown' (rides on the hair) | 'eyes'
//   (glasses: y relative to the eye line) | 'side' (a festival mask worn on the side of the head) | 'neck' | 'back'.
//   WEAR_MODELS: every model id, preloaded at boot (src/plugins/wear.js) so thumbnails and the mirror show them at once.
// On a person, a hat set down by its bottom (fit.y) comes to rest on the wearer's own skull (the head's real sections,
// src/people/head.js, the tucked hair's thickness on top): dropped from a little above until it touches, and one too
// small to go down over the head (a cone, a kabuto's bowl) is opened up until it does. A piece that rides on the hair
// ('crown') is dropped onto the hair the same way. (The fit's numbers are where it goes on the display head.)
import * as THREE from 'three';
import { asset, assetNow } from '../kit/assets.js';
import { headShape } from '../people/head.js';

export const WEAR_MODELS = new Set();
/** 'wear_cap' -> 'lowpix/world/wear_cap'; a full asset id ('lowpix/animals/...') is kept. */
const modelId = (m) => (m.includes('/') ? m : 'lowpix/world/' + m);
const _b = new THREE.Box3(), _s = new THREE.Vector3(), _c = new THREE.Vector3();
const noRay = () => {};

// ------------------------------------------------------------------ resting a piece on the head
const SKULL_A = 32;
/** The wearer's skull in head units (see the header): rows from the brows up to the crown, each its centre (z) and
 *  its radius at SKULL_A angles round (0 = the face). Cached on the Human. */
export function skullOf(h) {
  if (!h?.P || !h.spec) return null;
  if (h._skull) return h._skull;
  const P = h.P, J = h.J, hu = P.hu, U = hu / 20, kx = P.hw / (0.335 * hu), kz = P.hd / (0.42 * hu);
  let hs;
  try { hs = headShape(h.spec, P); } catch { return null; }
  const rows = [], y0 = J.head[1], z0 = J.head[2];
  for (let Y = 6; Y <= 16.001; Y += 0.5) {
    const y = y0 + Y * U, r = [];
    const sec = hs.sec(Math.min(P.crown, y)), cz = (sec.cz - z0) / (U * kz);
    for (let k = 0; k < SKULL_A; k++) {
      const a = (k / SKULL_A) * Math.PI * 2, p = hs.at(a, y);
      r.push(Math.hypot(p[0] / (U * kx), (p[2] - z0) / (U * kz) - cz));
    }
    rows.push({ Y, cz, r });
  }
  return (h._skull = { rows, top: (P.crown - y0) / U, key: rows.reduce((hh, R) => R.r.reduce((q, v) => (Math.imul(q, 31) + Math.round(v * 10)) | 0, hh), 7) });
}
/** How far (head units) a point is inside the skull grown by m (> 0: inside). */
function skullDepth(S, x, y, z, m) {
  if (y > S.top + m || y < S.rows[0].Y) return -1;
  const R = S.rows[Math.min(S.rows.length - 1, Math.max(0, Math.round((Math.min(y, S.top) - S.rows[0].Y) / 0.5)))];
  const dz = z - R.cz, d = Math.hypot(x, dz);
  const a = (Math.atan2(x, dz) / (Math.PI * 2) + 1) % 1 * SKULL_A, k0 = Math.floor(a) % SKULL_A, f = a - Math.floor(a);
  const rr = R.r[k0] * (1 - f) + R.r[(k0 + 1) % SKULL_A] * f + m;
  const side = rr - d;
  return y > S.top ? Math.min(side, S.top + m - y) : side;
}
const _m = new THREE.Matrix4(), _p = new THREE.Vector3();
/** Up to n points of the model's surface in its wrap's (the parent's) units. */
function samplePoints(wrap, n = 2400) {
  wrap.updateMatrixWorld(true);
  const meshes = [];
  wrap.traverse((o) => { if (o.isMesh && o.geometry?.attributes?.position) meshes.push(o); });
  const total = meshes.reduce((m, o) => m + o.geometry.attributes.position.count, 0), step = Math.max(1, Math.ceil(total / n)), out = [];
  for (const o of meshes) {
    const pos = o.geometry.attributes.position;
    _m.copy(o.matrixWorld);
    for (let i = 0; i < pos.count; i += step) { _p.fromBufferAttribute(pos, i).applyMatrix4(_m); out.push(_p.x, _p.y, _p.z); }
  }
  return out;
}
/** Rest a placed piece on the skull: the lowest drop from its spot (lo..hi head units) before it touches; a 'head' piece
 *  that can't come down near its spot is opened up (scaled about its bottom middle; deeper front to back first, as
 *  heads are longer than hats are round) until it can. -> { dy, s, sz } */
function restOn(S, pts, ax, ay, az, { lo, hi, grow, m }) {
  const n = pts.length / 3, tol = Math.max(3, Math.round(n * 0.015)); // (a strap tip or a visor edge may graze the skin)
  const hits = (dy, s, sz) => {
    let c = 0;
    for (let i = 0; i < pts.length; i += 3) {
      const x = ax + (pts[i] - ax) * s, y = ay + (pts[i + 1] - ay) * s + dy, z = az + (pts[i + 2] - az) * sz;
      // (only the surface cutting through just under the skull's skin counts: that's what shows; a closed model's
      // bottom cap deep inside the head never does)
      const d = skullDepth(S, x, y, z, m);
      if (d > 0.05 && d < 1.2 && ++c > tol) return true;
    }
    return false;
  };
  const drop = (s, sz) => { if (hits(hi, s, sz)) return null; let dy = hi; while (dy - 0.25 >= lo && !hits(dy - 0.25, s, sz)) dy -= 0.25; return dy; };
  const tries = [[1, 1]];
  if (grow) for (let s = 1; s <= 1.62; s += 0.08) for (const e of [1, 1.12, 1.25, 1.38]) if (s > 1 || e > 1) tries.push([s, s * e]);
  tries.sort((a, b) => a[0] * a[1] - b[0] * b[1]);
  let best = null;
  for (const [s, sz] of tries) {
    const dy = drop(s, sz);
    if (dy == null) continue;
    if (!best || dy < best.dy) best = { dy, s, sz };
    if (dy <= 0.75) break;
  }
  return best || { dy: 0, s: 1, sz: 1 };
}
const RESTS = new Map();

/** A model fitted by `fit` into its parent's units (see the header). fit.rest: 'head' | 'crown' with fit.skull (skullOf):
 *  comes to rest on that wearer's head. */
export function wearPiece(fit) {
  const id = modelId(fit.m);
  WEAR_MODELS.add(id);
  const g = new THREE.Group();
  g.name = 'wear:' + fit.m;
  const place = (t) => {
    const inner = t;
    inner.rotation.set(fit.rx || 0, fit.ry || 0, fit.rz || 0, 'YXZ');
    const wrap = new THREE.Group();
    wrap.add(inner);
    wrap.updateMatrixWorld(true);
    _b.setFromObject(wrap);
    _b.getSize(_s); _b.getCenter(_c);
    const k = fit.w ? fit.w / _s.x : fit.h ? fit.h / _s.y : 1;
    wrap.scale.setScalar(k);
    const ax = _c.x, ay = fit.cy != null ? _c.y : fit.yt != null ? _b.max.y : _b.min.y, az = fit.zf != null ? _b.max.z : fit.zb != null ? _b.min.z : _c.z;
    wrap.position.set((fit.x || 0) - ax * k, (fit.cy ?? fit.yt ?? fit.y ?? 0) - ay * k, (fit.zf ?? fit.zb ?? fit.z ?? 0) - az * k);
    // on a wearer: down onto the skull (by its bottom only: a piece placed by its middle or top is placed on purpose)
    if (fit.rest && fit.skull && fit.cy == null && fit.yt == null) {
      const head = fit.rest === 'head', S = fit.skull, key = `${id}|${fit.rest}|${fit.w ?? fit.h}|${fit.x ?? 0}|${fit.y ?? 0}|${fit.z ?? 0}|${fit.rx ?? 0}|${fit.ry ?? 0}|${fit.rz ?? 0}|${S.key}`;
      let R = RESTS.get(key);
      if (!R) { R = restOn(S, samplePoints(wrap), fit.x || 0, fit.y ?? 0, fit.z ?? 0, head ? { lo: -1.5, hi: 4, grow: true, m: 0.35 } : { lo: -3, hi: 3, grow: false, m: 0.3 }); RESTS.set(key, R); }
      const fx = fit.x || 0, fy = fit.y ?? 0, fz = fit.z ?? 0;
      if (R.s !== 1 || R.sz !== 1) { wrap.scale.set(k * R.s, k * R.s, k * R.sz); wrap.position.set(fx + (wrap.position.x - fx) * R.s, fy + (wrap.position.y - fy) * R.s, fz + (wrap.position.z - fz) * R.sz); }
      wrap.position.y += R.dy;
      if (globalThis.__restLog) globalThis.__restLog.push({ m: fit.m, rest: fit.rest, ...R });
    }
    wrap.traverse((o) => { if (o.isMesh) { o.raycast = noRay; o.castShadow = true; o.receiveShadow = true; } });
    g.add(wrap);
    g.userData.ready = true;
  };
  const now = assetNow(id);
  if (now) place(now);
  else asset(id).then(place).catch((e) => console.warn('wear piece failed:', id, e?.message || e));
  return g;
}

/** Where a head piece goes on a dressed human (ctx from dressHuman) or on the thumbnail's display head. */
function mount(c, anchor) {
  if (anchor === 'crown') return c.crown;
  if (anchor === 'eyes') return c.eyes;
  return c.head;
}

/**
 * The { dress, preview } of a catalogue entry drawn with one or more fitted models.
 *   anchor 'head' | 'crown' | 'eyes' | 'side' | 'neck' | 'back'; fits: one fit or a list (pieces of one look)
 */
export function wearItem(anchor, ...fits) {
  return {
    wear: fits.map((f) => modelId(f.m)),
    dress: (c) => {
      for (const f of fits) {
        if (anchor === 'neck' || anchor === 'back' || anchor === 'torso') { bodyPiece(c, anchor, f); continue; }
        const p = wearPiece(anchor === 'head' || anchor === 'crown' ? { ...f, rest: anchor, skull: skullOf(c.h) } : f);
        if (anchor === 'side') { // a festival mask pushed to the side of the head
          const off = c.hoodOn || c.hat?.cover;
          p.position.set(off ? 2.2 : 0, 0, 0);
          c.head.add(sideWrap(p));
        } else {
          if (anchor === 'eyes' && (c.hoodOn || c.hat?.cover)) p.position.z = 0.6;
          mount(c, anchor).add(p);
        }
      }
    },
    preview: (add, g, lift) => {
      for (const f of fits) {
        if (anchor === 'neck' || anchor === 'back' || anchor === 'torso') continue;
        const p = wearPiece(f);
        if (anchor === 'side') { g.add(sideWrap(p)); continue; }
        if (anchor === 'crown') p.position.y += lift;
        if (anchor === 'eyes') p.position.y += 6;
        g.add(p);
      }
    },
    thumb: anchor === 'back' ? 'back' : undefined,
  };
}
/** A mask turned to the side of the head (it was the kitsune's spot in the voxel days). */
function sideWrap(p) {
  const s = new THREE.Group();
  s.position.set(7.6, 9.6, 1.2);
  s.rotation.set(-0.15, 1.2, 0.32);
  s.add(p);
  return s;
}
/** Scarves (round the neck) and bags (on the back), in metres on the chest bone, sized to the wearer. */
function bodyPiece(c, anchor, f) {
  const P = c.P, J = c.J, k = (P.H || 1.7) / 1.7;
  const fit = { ...f, w: f.w ? f.w * k : undefined, h: f.h ? f.h * k : undefined };
  if (anchor === 'neck') {
    fit.yt = (f.y ?? 0) * k + P.neckBase - J.chest[1] + (f.lift ?? 0.02) * k; // the knot / collar at the base of the neck
    delete fit.y;
    fit.z = (f.z ?? 0.01) * k;
    delete fit.zf; delete fit.zb;
  } else if (anchor === 'torso') { // worn round the body (the cardboard box costume), centred on the chest
    fit.cy = (f.y ?? 0) * k + P.bustY - J.chest[1];
    fit.z = (f.z ?? 0) * k;
    delete fit.y; delete fit.zf; delete fit.zb;
  } else {
    fit.y = (f.y ?? 0) * k + P.bustY - J.chest[1] - 0.12 * k;
    fit.zf = -P.chestZ - 0.01 * k + (f.z ?? 0) * k;
    delete fit.z; delete fit.zb;
  }
  const p = wearPiece(fit);
  c.b.chest.add(p);
  c.rig.parts.push(p);
}
