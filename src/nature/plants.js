// The nature kit's 3D plants: near the camera the grass field's cattails, reeds, foxtails and wildflowers (cards of
// src/nature/grass.js) become little models built from angled pixel-art planes and prisms (parts atlas:
// src/nature/plantAtlas.js): bent leaf blades, three-sided stems, a six-sided velvet cattail head with its pollen
// spike, crossed plumes and foxtail heads, petal rings round a centre, trefoils, pods. One instanced draw per species,
// fed every 0.2 s with the plants near the camera (the cards stand in past the hand-off distance, which shrinks if a
// preset's budget would be exceeded). Wind as on the cards; each near plant is also a spring that bends away from the
// player, people, animals and thrown or dropped physics props, then springs back with a wobble; fast hits shudder it.
// A plant in reach can be picked (src/plugins/wildPlants.js): one stem snaps off (a flower comes up whole), the clump keeps a stub until the
// next day.
//
//   SPECIES                 the species names (index = species id)
//   pickRay(ray, far)       -> { rec, distance, point } the nearest pickable plant along a ray
//   pickPlant(rec, day)     mark a plant picked (stub) on a day; regrow(today) lets older picks grow back
//   usePicked(map)          the save's { id: day } of picked plants (applied as fields are indexed)
//   bunchGeometry(sp)       a picked stem or posy (lying along +x, base at x = 0, natural size), for the carried prop
//   plantTexture()          the parts atlas texture
//   setPlants3D(on)         debug: the 3D plants on / off (cards everywhere)
//   plantStats()            debug counters
import * as THREE from 'three';
import { FG } from './grassAtlas.js';
import { PA, paintPlantAtlas } from './plantAtlas.js';
import { NATURE, onNature, state as ENV } from './env.js';
import { FIELDS, uPlantNear } from './grass.js';

export const SPECIES = ['cattail', 'reed', 'foxtail', 'fleabane', 'dandelion', 'dayflower', 'clover', 'henbit', 'speedwell', 'mockberry', 'sorrel', 'purse', 'violet'];
const NTALL = 3; // species below this are the tall waterside ones (their own hand-off distance and budget)
const CELL_SP = {
  [FG.cattail]: 0, [FG.reed]: 1, [FG.foxtail]: 2, [FG.fleabane]: 3, [FG.dandelion]: 4, [FG.dayflower]: 5, [FG.clover]: 6,
  [FG.henbit]: 7, [FG.speedwell]: 8, [FG.mockberry]: 9, [FG.sorrel]: 10, [FG.purse]: 11, [FG.violet]: 12,
};
/** hand-off distance (m) and instance budget per preset: [tall, flowers] */
const NEAR = { verylow: [0, 0], low: [9, 5], medium: [15, 10], high: [18, 13], ultra: [22, 16] };
const CAP = { verylow: [0, 0], low: [200, 200], medium: [900, 1100], high: [1300, 1600], ultra: [1800, 2200] };
const MAXCAP = [1800, 2200];

// ------------------------------------------------------------------ the atlas
let tex = null;
export function plantTexture() {
  if (tex) return tex;
  const pc = paintPlantAtlas(), w = pc.w, h = pc.h, src = pc.d, d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) d.set(src.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); // (v up)
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return (tex = t);
}
// the opaque columns of each tall strip (fractions of its 32 px width): stems and blades are mapped onto these only
const COL = {
  catLeaf: [0.3125, 0.6875], reedLeaf: [0.28, 0.72], blade: [0.39, 0.61], stem: [0.4375, 0.5625], catStem: [0.406, 0.594],
  reedStem: [0.406, 0.594], catSpike: [0.42, 0.58], foxHead: [0.1, 0.9], danLeaf: [0.08, 0.92], lance: [0.17, 0.83],
};

// ------------------------------------------------------------------ modelling
// Models are built in card units (1 = the card's size, which scales each instance), base at the origin, y up.
// Per vertex aPlant = (flex: 0 root .. 1 top, part, thr: the stem shows when the instance's hash >= thr, phase).
const BASAL = 0, BLOOM = 1, SEED = 2, LEAF = 3, STEM = 4, HEAD = 5;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const _a = V(), _b = V();
const dirAt = (a) => V(Math.cos(a), 0, Math.sin(a));
function bez(p0, c, p1, t) { return V().addScaledVector(p0, (1 - t) ** 2).addScaledVector(c, 2 * (1 - t) * t).addScaledVector(p1, t * t); }
function bezT(p0, c, p1, t) { return V().subVectors(c, p0).multiplyScalar(2 * (1 - t)).addScaledVector(_b.subVectors(p1, c), 2 * t); }
/** two unit vectors across a direction */
function across(tg) {
  const s0 = Math.abs(tg.y) < 0.95 ? V().crossVectors(tg, UP).normalize() : V().crossVectors(tg, V(1, 0, 0)).normalize();
  return [s0, V().crossVectors(s0, tg).normalize()];
}

class Build {
  constructor() { this.P = []; this.N = []; this.UV = []; this.A = []; this.S = []; this.I = []; }
  vert(p, n, u, v, o) {
    this.P.push(p.x, p.y, p.z); this.N.push(n.x, n.y, n.z); this.UV.push(u, v);
    this.A.push(0, o.part, o.thr ?? 0, o.ph ?? 0); this.S.push(o.stem ?? -1);
    return this.P.length / 3 - 1;
  }
  /** quads through rows { c: centre, w: half-width vector, n: normal, t: 0..1 along the texture }; uA..uB across */
  strip(rows, tex, o, uA, uB) {
    const [u0, v0, u1, v1] = PA[tex], [ca, cb] = COL[tex] ?? [0, 1];
    const fa = uA ?? ca, fb = uB ?? cb, ua = u0 + (u1 - u0) * fa, ub = u0 + (u1 - u0) * fb;
    let prev = -1;
    for (const r of rows) {
      const vv = v0 + (v1 - v0) * r.t;
      const i = this.vert(_a.copy(r.c).sub(r.w), r.n, ua, vv, o);
      this.vert(_a.copy(r.c).add(r.w), r.n, ub, vv, o);
      if (prev >= 0) this.I.push(prev, prev + 1, i + 1, prev, i + 1, i);
      prev = i;
    }
  }
}

/** a leaf blade from a base, leaning out towards ang and arching (droop: its tip hangs) */
function blade(b, o) {
  const d = dirAt(o.ang), segs = o.segs ?? 2, dr = o.droop ?? 0;
  const p0 = o.base, p1 = o.base.clone().addScaledVector(d, o.lean).add(V(0, o.h * (1 - dr), 0));
  const c = o.base.clone().addScaledVector(d, o.lean * (dr ? 0.55 : 0.12)).add(V(0, o.h * (dr ? 1.05 : 0.62), 0));
  const rows = [];
  for (let k = 0; k <= segs; k++) {
    const t = k / segs, tg = bezT(p0, c, p1, t).normalize(), tw = (o.twist ?? 0) * t;
    const wd = V(-Math.sin(o.ang + tw), 0, Math.cos(o.ang + tw));
    rows.push({ c: bez(p0, c, p1, t), w: wd.clone().multiplyScalar(o.w / 2 * (1 - (o.taper ?? 0) * t)), n: V().crossVectors(tg, wd).normalize(), t });
  }
  b.strip(rows, o.tex, o);
}
/** a stalk or head: a prism of `sides` faces along a curve (wrap: the texture goes once round) */
function prism(b, o) {
  const segs = o.segs ?? 2, S = o.sides ?? 3, c = o.c ?? V().lerpVectors(o.p0, o.p1, 0.5);
  const rings = [];
  for (let k = 0; k <= segs; k++) {
    const t = k / segs, tg = bezT(o.p0, c, o.p1, t).normalize(), [s0, s1] = across(tg);
    rings.push({ p: bez(o.p0, c, o.p1, t), s0, s1, tg, r: o.r1 != null ? o.r + (o.r1 - o.r) * t : o.r, t });
  }
  const [ca, cb] = COL[o.tex] ?? [0, 1], a0 = o.a0 ?? 0;
  const ring = (R, a) => R.s0.clone().multiplyScalar(Math.cos(a) * R.r).addScaledVector(R.s1, Math.sin(a) * R.r);
  for (let j = 0; j < S; j++) {
    const aa = a0 + (j / S) * Math.PI * 2, ab = a0 + ((j + 1) / S) * Math.PI * 2, am = (aa + ab) / 2;
    const rows = rings.map((R) => {
      const e0 = ring(R, aa), e1 = ring(R, ab);
      return { c: e0.clone().add(e1).multiplyScalar(0.5).add(R.p), w: e1.clone().sub(e0).multiplyScalar(0.5), n: R.s0.clone().multiplyScalar(Math.cos(am)).addScaledVector(R.s1, Math.sin(am)), t: R.t };
    });
    const fa = o.wrap ? ca + (cb - ca) * j / S : ca, fb = o.wrap ? ca + (cb - ca) * (j + 1) / S : cb;
    b.strip(rows, o.tex, o, fa, fb);
  }
  // caps: a low dome over the ends (the velvet's dark ends)
  for (const end of o.cap === 2 ? [0, segs] : o.cap ? [segs] : []) {
    const R = rings[end], sgn = end ? 1 : -1, [u0, v0, u1, v1] = PA[o.tex];
    const vv = end ? v1 - (v1 - v0) * 0.04 : v0 + (v1 - v0) * 0.04, n = R.tg.clone().multiplyScalar(sgn);
    const ci = b.vert(R.p.clone().addScaledVector(n, R.r * 0.5), n, (u0 + u1) / 2, vv, o);
    const first = b.P.length / 3;
    for (let j = 0; j < S; j++) b.vert(R.p.clone().add(ring(R, a0 + (j / S) * Math.PI * 2)), n, u0 + (u1 - u0) * (j / S), vv, o);
    for (let j = 0; j < S; j++) b.I.push(ci, first + j, first + (j + 1) % S);
  }
}
/** crossed planes along a curve (plumes, nodding heads, seed balls, twigs) */
function cross(b, o) {
  const segs = o.segs ?? 1, n = o.planes ?? 2, c = o.c ?? V().lerpVectors(o.p0, o.p1, 0.5);
  for (let q = 0; q < n; q++) {
    const a = (o.rot ?? 0) + q * Math.PI / n, rows = [];
    for (let k = 0; k <= segs; k++) {
      const t = k / segs, tg = bezT(o.p0, c, o.p1, t).normalize(), [s0, s1] = across(tg);
      const w = s0.clone().multiplyScalar(Math.cos(a)).addScaledVector(s1, Math.sin(a));
      rows.push({ c: bez(o.p0, c, o.p1, t), w: w.clone().multiplyScalar(o.w / 2 * (o.wf ? o.wf(t) : 1)), n: V().crossVectors(tg, w).normalize(), t });
    }
    b.strip(rows, o.tex, o);
  }
}
/** a petal or leaf from a base out towards horizontal d, tilted up by tilt (cup: the tip turns further) */
function petal(b, o) {
  const d = o.d.clone().setY(0).normalize(), side = V(-d.z, 0, d.x), segs = o.cup ? 2 : 1, rows = [];
  let p = o.base.clone();
  for (let k = 0; k <= segs; k++) {
    const t = k / segs, ang = o.tilt + (o.cup ?? 0) * t, dir = d.clone().multiplyScalar(Math.cos(ang)).addScaledVector(UP, Math.sin(ang));
    if (k) p = p.clone().addScaledVector(dir, o.len / segs);
    const nn = V().crossVectors(side, dir).normalize();
    rows.push({ c: p, w: side.clone().multiplyScalar(o.w / 2), n: nn.y < 0 ? nn.negate() : nn, t });
  }
  b.strip(rows, o.tex, o);
}
/** a petal along any direction dir, its face towards nrm */
function petalV(b, o) {
  const dir = o.dir.clone().normalize(), w = V().crossVectors(o.nrm, dir).normalize();
  b.strip([{ c: o.base.clone(), w: w.clone().multiplyScalar(o.w / 2), n: o.nrm, t: 0 }, { c: o.base.clone().addScaledVector(dir, o.len), w: w.clone().multiplyScalar(o.w / 2), n: o.nrm, t: 1 }], o.tex, o);
}
/** n petals round a centre */
function ring(b, R, o) {
  for (let k = 0; k < o.n; k++) petal(b, { ...o, d: dirAt((o.a0 ?? 0) + (k / o.n) * Math.PI * 2 + R.r(-0.12, 0.12)), len: o.len * R.r(0.88, 1.08) });
}
/** a small square facing nrm (flower centres, faces) */
function face(b, o) {
  const [s0, s1] = across(o.nrm.clone().normalize()), h = o.size / 2;
  b.strip([{ c: o.c.clone().addScaledVector(s1, -h), w: s0.clone().multiplyScalar(h), n: o.nrm, t: 0 }, { c: o.c.clone().addScaledVector(s1, h), w: s0.clone().multiplyScalar(h), n: o.nrm, t: 1 }], o.tex, o);
}
const jit = (R, r) => V(R.r(-r, r), 0, R.r(-r, r));
function tuft(b, R, n, h0, h1, thr = 0) {
  for (let k = 0; k < n; k++) blade(b, { base: jit(R, 0.07), ang: R.r(0, 6.28), h: R.r(h0, h1), lean: R.r(0.05, 0.15), w: 0.026, tex: 'blade', segs: 2, twist: R.r(-0.6, 0.6), part: BASAL, thr: k ? thr : 0, ph: k * 0.9 });
}
/** a three-leaflet leaf on its stalk */
function trefoil(b, R, o) {
  const d = dirAt(R.r(0, 6.28)), top = o.base.clone().addScaledVector(d, R.r(0.01, 0.04)).add(V(0, o.h, 0));
  cross(b, { p0: o.base, p1: top, w: 0.008, tex: 'stem', planes: 2, rot: R.r(0, 3), ...o.o });
  const a0 = R.r(0, 6.28);
  for (let k = 0; k < 3; k++) petal(b, { base: top, d: dirAt(a0 + k * 2.094), len: o.size, w: o.size * 0.95, tilt: R.r(0.04, 0.3), tex: o.tex, ...o.o });
}
/** a stalk as a quadratic curve from base, height h, leaning lean towards la: { p0, c, p1, at(t) } */
function stalk(base, h, la, lean, bow = 0.2) {
  const d = dirAt(la), p1 = base.clone().addScaledVector(d, lean).add(V(0, h, 0)), c = base.clone().addScaledVector(d, lean * bow).add(V(0, h * 0.55, 0));
  return { p0: base, c, p1, d, at: (t) => bez(base, c, p1, t), tg: (t) => bezT(base, c, p1, t).normalize() };
}

const BUILD = {
  cattail(b, R) {
    for (let k = 0; k < 6; k++) blade(b, { base: jit(R, 0.04), ang: k * 1.05 + R.r(0, 0.6), h: R.r(0.5, 0.95), lean: R.r(0.1, 0.34), w: 0.042, tex: 'catLeaf', segs: 3, twist: R.r(-0.7, 0.7), taper: 0.25, part: BASAL, thr: k < 3 ? 0 : 0.15 + (k - 3) * 0.25, ph: k * 0.7 });
    const H = [0.97, 0.9, 0.83, 0.77];
    for (let s = 0; s < 4; s++) {
      const a = R.r(0, 6.28), off = s ? R.r(0.05, 0.1) : 0.015, base = dirAt(a).multiplyScalar(off);
      const h = H[s] + R.r(-0.03, 0.03), S = stalk(base, h, a + R.r(-0.5, 0.5), R.r(0.015, 0.05) + off * 0.3, 0.45);
      const o = { thr: [0, 0.15, 0.4, 0.65][s], ph: s * 1.9 + 0.4, stem: s }, at = (y) => S.at(y / h);
      prism(b, { p0: base, c: at(0.4 * h), p1: at(h - 0.2), r: 0.011, sides: 3, segs: 2, tex: 'catStem', part: STEM, ...o });
      prism(b, { p0: at(h - 0.205), p1: at(h - 0.04), r: 0.025, r1: 0.022, sides: 6, segs: 1, tex: 'catHead', wrap: true, cap: 1, part: HEAD, ...o });
      cross(b, { p0: at(h - 0.045), p1: at(h - 0.045).addScaledVector(S.tg(1), 0.11), w: 0.02, tex: 'catSpike', planes: 2, rot: a, part: HEAD, ...o });
    }
  },
  reed(b, R) {
    for (let k = 0; k < 3; k++) blade(b, { base: jit(R, 0.05), ang: k * 2.1 + R.r(0, 0.6), h: R.r(0.3, 0.5), lean: R.r(0.12, 0.25), w: 0.036, tex: 'reedLeaf', segs: 2, twist: R.r(-0.5, 0.5), part: BASAL, thr: k ? 0.4 : 0, ph: k });
    const H = [1.0, 0.9, 0.8];
    for (let s = 0; s < 3; s++) {
      const a = R.r(0, 6.28), off = s ? R.r(0.04, 0.09) : 0.01, base = dirAt(a).multiplyScalar(off), la = a + R.r(-0.4, 0.4);
      const h = H[s] + R.r(-0.04, 0.04), S = stalk(base, h, la, R.r(0.03, 0.08), 0.3);
      const o = { thr: [0, 0.35, 0.7][s], ph: s * 1.7 + 0.2, stem: s };
      prism(b, { p0: S.p0, c: S.c, p1: S.p1, r: 0.009, sides: 3, segs: 2, tex: 'reedStem', part: STEM, ...o });
      for (let j = 0; j < 3; j++) {
        blade(b, { base: S.at(0.28 + j * 0.2), ang: la + (j % 2 ? Math.PI : 0) + R.r(-0.7, 0.7), h: R.r(0.14, 0.22), lean: R.r(0.18, 0.28), w: 0.034, tex: 'reedLeaf', segs: 2, droop: 0.45, twist: R.r(-0.4, 0.4), part: LEAF, ...o });
      }
      const tp = S.p1, d = dirAt(la + 0.5);
      cross(b, { p0: tp.clone().add(V(0, -0.02, 0)), c: tp.clone().add(V(0, 0.08, 0)).addScaledVector(d, 0.02), p1: tp.clone().add(V(0, 0.13, 0)).addScaledVector(d, 0.08), w: 0.11, tex: 'plume', planes: 2, segs: 2, rot: la, wf: (t) => 0.55 + 0.45 * Math.sin(Math.min(1, t * 1.2) * Math.PI * 0.9), part: HEAD, ...o });
    }
  },
  foxtail(b, R) {
    for (let k = 0; k < 4; k++) blade(b, { base: jit(R, 0.05), ang: k * 1.6 + R.r(0, 0.8), h: R.r(0.28, 0.5), lean: R.r(0.12, 0.26), w: 0.03, tex: 'blade', segs: 2, twist: R.r(-0.6, 0.6), part: BASAL, thr: k < 2 ? 0 : 0.3 + k * 0.15, ph: k });
    for (let s = 0; s < 3; s++) {
      const a = R.r(0, 6.28), off = s ? R.r(0.03, 0.08) : 0.01, base = dirAt(a).multiplyScalar(off), la = a + R.r(-0.4, 0.4);
      const h = [0.8, 0.72, 0.64][s] + R.r(-0.04, 0.04), S = stalk(base, h, la, R.r(0.1, 0.2), 0.12);
      const o = { thr: [0, 0.35, 0.7][s], ph: s * 2.1 + 0.6, stem: s };
      prism(b, { p0: S.p0, c: S.c, p1: S.p1, r: 0.0065, sides: 3, segs: 3, tex: 'stem', part: STEM, ...o });
      const tg = S.tg(1), hc = S.p1.clone().addScaledVector(tg, 0.09), he = hc.clone().addScaledVector(S.d, 0.06).add(V(0, -0.035, 0));
      cross(b, { p0: S.p1, c: hc, p1: he, w: 0.07, tex: 'foxHead', planes: 3, segs: 2, rot: la, wf: (t) => 0.75 + 0.25 * Math.sin(t * Math.PI), part: HEAD, ...o });
      blade(b, { base: S.at(0.3), ang: la + Math.PI + R.r(-0.8, 0.8), h: 0.12, lean: 0.16, w: 0.026, tex: 'blade', segs: 2, droop: 0.3, part: LEAF, ...o });
    }
  },
  fleabane(b, R) {
    tuft(b, R, 3, 0.2, 0.4, 0.5);
    for (let k = 0; k < 2; k++) petal(b, { base: V(0, 0.004, 0), d: dirAt(k * 3 + R.r(0, 1)), len: 0.14, w: 0.05, tilt: 0.55, cup: -0.5, tex: 'lance', part: BASAL });
    for (let s = 0; s < 3; s++) {
      const a = R.r(0, 6.28), base = dirAt(a).multiplyScalar(s ? 0.03 + 0.02 * s : 0.01), la = a + R.r(-0.5, 0.5);
      const h = [0.7, 0.6, 0.52][s] + R.r(-0.05, 0.05), S = stalk(base, h, la, R.r(0.03, 0.08));
      const o = { thr: [0, 0.3, 0.6][s], ph: s * 2.3, stem: s };
      prism(b, { p0: S.p0, c: S.c, p1: S.p1, r: 0.008, sides: 3, segs: 2, tex: 'stem', part: STEM, ...o });
      for (let j = 0; j < 2; j++) petal(b, { base: S.at(0.3 + j * 0.22), d: dirAt(la + j * Math.PI + R.r(-0.5, 0.5)), len: 0.09, w: 0.036, tilt: 0.55, cup: -0.3, tex: 'lance', part: LEAF, ...o });
      for (let j = 0; j < 2; j++) {
        const hd = S.p1.clone().add(dirAt(la + j * 2.6 + R.r(-0.4, 0.4)).multiplyScalar(R.r(0.035, 0.06))).add(V(0, R.r(0.0, 0.04), 0));
        cross(b, { p0: S.at(0.93), p1: hd, w: 0.009, tex: 'stem', planes: 2, rot: R.r(0, 3), part: STEM, ...o });
        ring(b, R, { base: hd, n: 7, len: 0.052, w: 0.024, tilt: 0.14, tex: 'rayW', part: BLOOM, a0: R.r(0, 1), ...o });
        face(b, { c: hd.clone().add(V(0, 0.005, 0)), nrm: UP, size: 0.036, tex: 'fleaCentre', part: BLOOM, ...o });
      }
    }
  },
  dandelion(b, R) {
    // the basal rosette: toothed leaves radiating from the crown and lying on the ground (the crown sits a touch up, so
    // a path's dirt never buries it), the flower stalks rising out of its middle
    const n = 9, crown = V(0, 0.022, 0);
    for (let k = 0; k < n; k++) petal(b, { base: crown, d: dirAt(k * 6.283 / n + R.r(-0.2, 0.2)), len: R.r(0.17, 0.26), w: R.r(0.07, 0.09), tilt: R.r(0.03, 0.14), cup: -0.12, tex: 'danLeaf', part: BASAL, thr: k < 6 ? 0 : 0.35, ph: k * 0.5 });
    for (let s = 0; s < 3; s++) {
      const a = R.r(0, 6.28), base = dirAt(a).multiplyScalar(0.006 + s * 0.005).add(crown), la = a + R.r(-0.5, 0.5);
      const h = [0.42, 0.34, 0.27][s] + R.r(-0.04, 0.04), S = stalk(base, h, la, R.r(0.03, 0.08), 0.15);
      const o = { thr: [0, 0.3, 0.6][s], ph: s * 2.6, stem: s }, top = S.p1;
      prism(b, { p0: S.p0, c: S.c, p1: S.p1, r: 0.0085, sides: 3, segs: 2, tex: 'stem', part: STEM, ...o });
      ring(b, R, { base: top, n: 9, len: 0.064, w: 0.036, tilt: 0.12, tex: 'rayY', part: BLOOM, a0: R.r(0, 1), ...o });
      ring(b, R, { base: top.clone().add(V(0, 0.005, 0)), n: 5, len: 0.044, w: 0.034, tilt: 0.75, tex: 'rayY', part: BLOOM, a0: R.r(0, 1), ...o });
      face(b, { c: top.clone().add(V(0, 0.014, 0)), nrm: UP, size: 0.055, tex: 'danCentre', part: BLOOM, ...o });
      // gone to seed: the clock
      cross(b, { p0: top.clone().add(V(0, -0.055, 0)), p1: top.clone().add(V(0, 0.06, 0)), w: 0.115, tex: 'clover', planes: 3, part: SEED, ...o });
    }
  },
  dayflower(b, R) {
    tuft(b, R, 2, 0.14, 0.28, 0.4);
    for (let s = 0; s < 3; s++) {
      const a = R.r(0, 6.28), base = dirAt(a).multiplyScalar(s ? 0.03 + 0.02 * s : 0.01), la = a + R.r(-0.5, 0.5);
      const h = [0.38, 0.3, 0.25][s] + R.r(-0.04, 0.04), S = stalk(base, h, la, R.r(0.06, 0.12), 0.1);
      const o = { thr: [0, 0.3, 0.6][s], ph: s * 2.2, stem: s }, top = S.p1, f = S.d.clone(), side = V(-f.z, 0, f.x);
      prism(b, { p0: S.p0, c: S.c, p1: S.p1, r: 0.0075, sides: 3, segs: 2, tex: 'stem', part: STEM, ...o });
      for (let j = 0; j < 2; j++) petal(b, { base: S.at(0.35 + j * 0.28), d: dirAt(la + (j ? 2.4 : -0.9) + R.r(-0.4, 0.4)), len: 0.12, w: 0.05, tilt: 0.4, cup: -0.35, tex: 'lance', part: LEAF, ...o });
      // two big blue petals held up like ears, a small white one below, yellow stamens
      for (const sg of [-1, 1]) petalV(b, { base: top, dir: f.clone().multiplyScalar(0.35).addScaledVector(side, sg * 0.6).addScaledVector(UP, 0.75), nrm: f.clone().addScaledVector(UP, 0.3).normalize(), len: 0.066, w: 0.07, tex: 'blue', part: BLOOM, ...o });
      petalV(b, { base: top, dir: f.clone().multiplyScalar(0.7).addScaledVector(UP, -0.45), nrm: f.clone().addScaledVector(UP, 0.6).normalize(), len: 0.038, w: 0.038, tex: 'blueLow', part: BLOOM, ...o });
      face(b, { c: top.clone().addScaledVector(f, 0.012).add(V(0, 0.01, 0)), nrm: f.clone().addScaledVector(UP, 0.8).normalize(), size: 0.026, tex: 'centre', part: BLOOM, ...o });
    }
  },
  clover(b, R) {
    for (let k = 0; k < 5; k++) trefoil(b, R, { base: jit(R, 0.1), h: R.r(0.06, 0.16), tex: 'clovLeaf', size: 0.045, o: { part: BASAL, thr: k < 3 ? 0 : 0.3 + k * 0.1, ph: k * 0.7 } });
    for (let s = 0; s < 3; s++) {
      const a = R.r(0, 6.28), base = dirAt(a).multiplyScalar(s ? 0.04 + 0.025 * s : 0.01), la = a + R.r(-0.5, 0.5);
      const h = [0.32, 0.25, 0.21][s] + R.r(-0.03, 0.03), S = stalk(base, h, la, R.r(0.02, 0.05));
      const o = { thr: [0, 0.3, 0.6][s], ph: s * 2.4, stem: s }, top = S.p1;
      prism(b, { p0: S.p0, c: S.c, p1: S.p1, r: 0.0065, sides: 3, segs: 2, tex: 'stem', part: STEM, ...o });
      cross(b, { p0: top.clone().add(V(0, -0.042, 0)), p1: top.clone().add(V(0, 0.055, 0)), w: 0.095, tex: 'clover', planes: 3, rot: R.r(0, 3), part: BLOOM, ...o });
    }
  },
  henbit(b, R) {
    for (let s = 0; s < 3; s++) {
      const a = R.r(0, 6.28), base = dirAt(a).multiplyScalar(s ? R.r(0.04, 0.08) : 0.01), la = a + R.r(-0.5, 0.5);
      const h = [0.3, 0.26, 0.22][s] + R.r(-0.03, 0.03), S = stalk(base, h, la, R.r(0.02, 0.05));
      const o = { thr: [0, 0.3, 0.65][s], ph: s * 1.8, stem: s }, top = S.p1, r0 = R.r(0, 3);
      prism(b, { p0: S.p0, c: S.c, p1: S.p1, r: 0.007, sides: 3, segs: 2, tex: 'stem', part: STEM, ...o });
      for (let j = 0; j < 2; j++) for (const sg of [0, Math.PI]) petal(b, { base: S.at(0.38 + j * 0.3), d: dirAt(r0 + j * 1.57 + sg), len: 0.05, w: 0.055, tilt: 0.12, cup: 0.25, tex: 'round', part: LEAF, ...o });
      for (const sg of [0, Math.PI]) petal(b, { base: S.at(0.96), d: dirAt(r0 + 0.8 + sg), len: 0.045, w: 0.05, tilt: 0.2, cup: 0.3, tex: 'round', part: LEAF, ...o });
      for (let k = 0; k < 4; k++) petal(b, { base: top.clone().add(V(0, 0.004, 0)), d: dirAt(r0 + k * 1.57 + 0.4), len: 0.074, w: 0.044, tilt: 0.9, tex: 'pink', part: BLOOM, ...o });
    }
  },
  speedwell(b, R) {
    for (let k = 0; k < 6; k++) petal(b, { base: jit(R, 0.08).add(V(0, 0.016, 0)), d: dirAt(R.r(0, 6.28)), len: 0.045, w: 0.045, tilt: R.r(0.2, 0.5), tex: 'round', part: BASAL, thr: k < 4 ? 0 : 0.5, ph: k });
    tuft(b, R, 2, 0.1, 0.2, 0.3);
    for (let s = 0; s < 3; s++) {
      const base = jit(R, 0.07), la = R.r(0, 6.28), S = stalk(base, R.r(0.09, 0.15), la, R.r(0.01, 0.04));
      const o = { thr: [0, 0.3, 0.6][s], ph: s * 1.3, stem: s };
      cross(b, { p0: S.p0, p1: S.p1, w: 0.008, tex: 'stem', planes: 2, rot: la, part: STEM, ...o });
      face(b, { c: S.p1.clone().add(V(0, 0.01, 0)), nrm: S.d.clone().multiplyScalar(0.6).addScaledVector(UP, 0.8).normalize(), size: 0.055, tex: 'speed', part: BLOOM, ...o });
    }
  },
  mockberry(b, R) {
    for (let k = 0; k < 3; k++) trefoil(b, R, { base: jit(R, 0.09), h: R.r(0.06, 0.13), tex: 'round', size: 0.042, o: { part: BASAL, thr: k ? 0.25 * k : 0, ph: k } });
    {
      const S = stalk(V(0.01, 0, 0), 0.12, R.r(0, 6.28), 0.03), o = { thr: 0, ph: 0.5, stem: 0 };
      cross(b, { p0: S.p0, c: S.c, p1: S.p1, w: 0.008, tex: 'stem', planes: 2, segs: 2, part: STEM, ...o });
      ring(b, R, { base: S.p1, n: 5, len: 0.034, w: 0.038, tilt: 0.2, tex: 'yellow', part: BLOOM, ...o });
      face(b, { c: S.p1.clone().add(V(0, 0.004, 0)), nrm: UP, size: 0.026, tex: 'centre', part: BLOOM, ...o });
    }
    {
      const la = R.r(0, 6.28), S = stalk(dirAt(la).multiplyScalar(0.04), 0.06, la, 0.05, 0.6), o = { thr: 0.3, ph: 1.7, stem: 1 };
      cross(b, { p0: S.p0, c: S.c, p1: S.p1, w: 0.008, tex: 'stem', planes: 2, segs: 2, part: STEM, ...o });
      cross(b, { p0: S.p1.clone().add(V(0, -0.012, 0)), p1: S.p1.clone().add(V(0, 0.03, 0)), w: 0.05, tex: 'berry', planes: 2, rot: la, part: BLOOM, ...o });
      face(b, { c: S.p1.clone().add(V(0, 0.026, 0)), nrm: UP, size: 0.03, tex: 'sepal', part: BLOOM, ...o });
    }
  },
  sorrel(b, R) {
    for (let k = 0; k < 4; k++) trefoil(b, R, { base: jit(R, 0.08), h: R.r(0.07, 0.15), tex: 'heart', size: 0.04, o: { part: BASAL, thr: k < 2 ? 0 : 0.35 * (k - 1), ph: k } });
    for (let s = 0; s < 2; s++) {
      const S = stalk(jit(R, 0.05), [0.2, 0.16][s], R.r(0, 6.28), R.r(0.01, 0.04)), o = { thr: s ? 0.5 : 0, ph: s * 2, stem: s };
      cross(b, { p0: S.p0, c: S.c, p1: S.p1, w: 0.008, tex: 'stem', planes: 2, segs: 2, part: STEM, ...o });
      ring(b, R, { base: S.p1, n: 5, len: 0.034, w: 0.034, tilt: 0.55, tex: 'yellow', part: BLOOM, ...o });
      face(b, { c: S.p1.clone().add(V(0, 0.007, 0)), nrm: UP, size: 0.018, tex: 'centre', part: BLOOM, ...o });
    }
  },
  purse(b, R) {
    for (let k = 0; k < 7; k++) petal(b, { base: V(0, 0.02, 0), d: dirAt(k * 0.898 + R.r(-0.2, 0.2)), len: R.r(0.12, 0.17), w: 0.05, tilt: R.r(0.04, 0.16), cup: -0.12, tex: 'danLeaf', part: BASAL, thr: k < 5 ? 0 : 0.4 });
    for (let s = 0; s < 2; s++) {
      const a = R.r(0, 6.28), base = dirAt(a).multiplyScalar(s ? 0.05 : 0.01), la = a + R.r(-0.5, 0.5);
      const h = [0.75, 0.62][s] + R.r(-0.05, 0.05), S = stalk(base, h, la, R.r(0.03, 0.07));
      const o = { thr: s ? 0.45 : 0, ph: s * 2.5, stem: s };
      prism(b, { p0: S.p0, c: S.c, p1: S.p1, r: 0.006, sides: 3, segs: 3, tex: 'stem', part: STEM, ...o });
      for (let j = 0; j < 4; j++) petal(b, { base: S.at(0.5 + j * 0.11), d: dirAt(la + j * 2.4), len: 0.05, w: 0.042, tilt: 0.55, tex: 'pod', part: LEAF, ...o });
      cross(b, { p0: S.p1.clone().add(V(0, -0.025, 0)), p1: S.p1.clone().add(V(0, 0.05, 0)), w: 0.072, tex: 'purse', planes: 2, rot: la, part: BLOOM, ...o });
    }
  },
  violet(b, R) {
    for (let k = 0; k < 4; k++) {
      const la = k * 1.57 + R.r(-0.4, 0.4), S = stalk(jit(R, 0.04), R.r(0.07, 0.14), la, R.r(0.03, 0.06), 0.3), o = { part: BASAL, thr: k < 3 ? 0 : 0.5, ph: k };
      cross(b, { p0: S.p0, c: S.c, p1: S.p1, w: 0.008, tex: 'stem', planes: 2, ...o });
      petal(b, { base: S.p1, d: S.d, len: 0.075, w: 0.072, tilt: 0.85, cup: -0.35, tex: 'violLeaf', ...o });
    }
    for (let s = 0; s < 2; s++) {
      const la = R.r(0, 6.28), base = dirAt(la).multiplyScalar(0.02), d = dirAt(la);
      const top = base.clone().add(V(0, [0.21, 0.17][s], 0)).addScaledVector(d, 0.05), o = { thr: s ? 0.5 : 0, ph: s * 2.2, stem: s };
      cross(b, { p0: base, c: base.clone().add(V(0, [0.22, 0.18][s], 0)), p1: top, w: 0.008, tex: 'stem', planes: 2, segs: 2, part: STEM, ...o });
      // the face looks out sideways: two petals up, two to the sides, the lip below
      const f = d.clone().addScaledVector(UP, 0.3).normalize(), e1 = V(-d.z, 0, d.x), e2 = V().crossVectors(f, e1).normalize().negate();
      if (e2.y < 0) e2.negate();
      for (const [ang, len] of [[1.15, 0.045], [1.99, 0.045], [0.2, 0.042], [2.94, 0.042], [-1.57, 0.055]]) {
        petalV(b, { base: top, dir: e1.clone().multiplyScalar(Math.cos(ang)).addScaledVector(e2, Math.sin(ang)), nrm: f, len, w: 0.043, tex: 'purple', part: BLOOM, ...o });
      }
    }
  },
};

function rngOf(seed) {
  let s = seed >>> 0 || 1;
  const r = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  r.r = (a, b) => a + (b - a) * r();
  return r;
}

const MODELS = [];
// a flower patch is never one species alone: each carries a flowering stem of two neighbours, at their own natural
// size, round its edge. They show by the clump's hash like its own stems, stay when the patch is picked (phase >= 100
// marks them) and never come up with the picked bunch (no stem id).
const COMPANION = {
  fleabane: ['dayflower', 'dandelion'], dandelion: ['clover', 'speedwell'], dayflower: ['fleabane', 'henbit'], clover: ['dandelion', 'henbit'],
  henbit: ['speedwell', 'dandelion'], speedwell: ['henbit', 'violet'], mockberry: ['violet', 'sorrel'], sorrel: ['speedwell', 'clover'],
  purse: ['dandelion', 'fleabane'], violet: ['speedwell', 'sorrel'],
};
function companions(b, sp, R) {
  const host = SPECIES[sp], list = COMPANION[host];
  if (!list) return;
  list.forEach((name, k) => {
    const c = new Build();
    BUILD[name](c, rngOf(377 + sp * 53 + k * 17));
    const sc = BUNCH_SIZE[name] / BUNCH_SIZE[host], rot = R.r(0, 6.28), cr = Math.cos(rot), sr = Math.sin(rot);
    const off = dirAt(R.r(0, 6.28) + k * 2.6).multiplyScalar(R.r(0.09, 0.15)), thr = [0.1, 0.4][k], map = new Map();
    const keepV = (i) => c.S[i] === 0 && c.A[i * 4 + 1] !== BASAL && c.A[i * 4 + 1] !== LEAF;
    for (let t = 0; t < c.I.length; t += 3) {
      const tri = [c.I[t], c.I[t + 1], c.I[t + 2]];
      if (!tri.every(keepV)) continue;
      for (const i of tri) {
        if (!map.has(i)) {
          const x = c.P[i * 3] * sc, y = c.P[i * 3 + 1] * sc, z = c.P[i * 3 + 2] * sc, nx = c.N[i * 3], nz = c.N[i * 3 + 2];
          b.P.push(x * cr - z * sr + off.x, y, x * sr + z * cr + off.z); b.N.push(nx * cr - nz * sr, c.N[i * 3 + 1], nx * sr + nz * cr);
          b.UV.push(c.UV[i * 2], c.UV[i * 2 + 1]);
          b.A.push(0, c.A[i * 4 + 1], Math.max(thr, c.A[i * 4 + 2]), 100 + k * 1.7 + c.A[i * 4 + 3]); b.S.push(-1);
          map.set(i, b.P.length / 3 - 1);
        }
        b.I.push(map.get(i));
      }
    }
  });
}

function model(sp) {
  if (MODELS[sp]) return MODELS[sp];
  const b = new Build();
  BUILD[SPECIES[sp]](b, rngOf(911 + sp * 131));
  companions(b, sp, rngOf(53 + sp * 29));
  let H = 0;
  for (let i = 1; i < b.P.length; i += 3) H = Math.max(H, b.P[i]);
  for (let i = 0, n = b.P.length / 3; i < n; i++) b.A[i * 4] = Math.max(0, Math.min(1, b.P[i * 3 + 1] / H));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(b.N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(b.UV, 2));
  g.setAttribute('aPlant', new THREE.Float32BufferAttribute(b.A, 4));
  g.setIndex(b.I);
  return (MODELS[sp] = { g, H, b, tris: b.I.length / 3 });
}

/** natural size (m) of a picked stem of each species, and its bunch geometry (lying along +x, base at x = 0) */
const BUNCH_SIZE = { cattail: 0.78, reed: 0.85, foxtail: 0.5, fleabane: 0.44, dandelion: 0.42, dayflower: 0.4, clover: 0.34, henbit: 0.34, speedwell: 0.3, mockberry: 0.3, sorrel: 0.3, purse: 0.5, violet: 0.32 };
const bunches = {};
export function bunchGeometry(name) {
  if (bunches[name]) return bunches[name];
  const sp = SPECIES.indexOf(name), M = model(sp), b = M.b, s = BUNCH_SIZE[name] ?? 0.4;
  // the tall ones snap off half-way up the stalk, one stem; a flower comes up whole, its stems gathered at the base
  const tall = sp < NTALL, cut = tall ? 0.42 * M.H : 0;
  const P = [], N = [], UV = [], map = new Map(), I = [];
  const keep = (i) => (tall ? b.S[i] === 0 : b.S[i] >= 0) && b.A[i * 4 + 1] !== BASAL && b.A[i * 4 + 1] !== SEED;
  // a picked flower's heads read a little bigger in the hand (each stem's flowers grown about their middle)
  const isHead = (i) => !tall && (b.A[i * 4 + 1] === BLOOM || b.A[i * 4 + 1] === HEAD), mid = new Map();
  for (let i = 0; i < b.S.length; i++) {
    if (!isHead(i) || !keep(i)) continue;
    const c = mid.get(b.S[i]) || mid.set(b.S[i], [0, 0, 0, 0]).get(b.S[i]);
    c[0] += b.P[i * 3]; c[1] += b.P[i * 3 + 1]; c[2] += b.P[i * 3 + 2]; c[3]++;
  }
  const at = (i) => {
    if (map.has(i)) return map.get(i);
    let x0 = b.P[i * 3], y0 = b.P[i * 3 + 1], z0 = b.P[i * 3 + 2];
    if (isHead(i)) { const c = mid.get(b.S[i]), k = 1.45; x0 = c[0] / c[3] + (x0 - c[0] / c[3]) * k; y0 = c[1] / c[3] + (y0 - c[1] / c[3]) * k; z0 = c[2] / c[3] + (z0 - c[2] / c[3]) * k; }
    const y = Math.max(y0, cut) - cut, gather = tall ? 1 : 0.3 + 0.7 * Math.min(1, y / (0.45 * M.H));
    const x = x0 * gather, z = z0 * gather;
    P.push(y * s, -x * s, z * s); N.push(b.N[i * 3 + 1], -b.N[i * 3], b.N[i * 3 + 2]); UV.push(b.UV[i * 2], b.UV[i * 2 + 1]);
    map.set(i, P.length / 3 - 1);
    return P.length / 3 - 1;
  };
  for (let t = 0; t < b.I.length; t += 3) {
    const [i0, i1, i2] = [b.I[t], b.I[t + 1], b.I[t + 2]];
    if (keep(i0) && keep(i1) && keep(i2) && Math.max(b.P[i0 * 3 + 1], b.P[i1 * 3 + 1], b.P[i2 * 3 + 1]) > cut) I.push(at(i0), at(i1), at(i2));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.setIndex(I);
  g.computeBoundingBox(); g.computeBoundingSphere();
  return (bunches[name] = g);
}

// ------------------------------------------------------------------ the instanced material
const VERT_PARS = /* glsl */ `
attribute vec4 iPos;   // world xyz, rotation
attribute vec4 iData;  // size, tint, picked, whole (a flower is picked whole: every stem)
attribute vec2 iLoc;   // the card's own (field-local) x, z: the same wind and season hash as the card
attribute vec3 iBend;  // spring bend x, z (sin of the lean), shudder
attribute vec4 aPlant; // flex, part, stem threshold, phase
uniform float uTime, uBloom, uNear;
uniform vec2 uGWind;
varying float vGH;
varying float vGT;
`;
const VERT_NORMAL = /* glsl */ `
  float pc = cos(iPos.w), ps = sin(iPos.w);
  vec3 objectNormal = normal;
  objectNormal.xz = mat2(pc, -ps, ps, pc) * objectNormal.xz;
  objectNormal = normalize(objectNormal * 0.55 + vec3(0.0, 0.6, 0.0));
`;
const VERT_BEGIN = /* glsl */ `
  vec3 transformed = position;
  float flex = aPlant.x, part = aPlant.y, sc = iData.x;
  // which stems this clump has (its own hash), in bloom or gone over (the card's hash: they agree)
  float hb = fract(sin(dot(iLoc, vec2(12.9898, 78.233))) * 43758.5453);
  float hs = fract(sin(dot(iLoc, vec2(39.346, 11.135))) * 24634.6345);
  float bloom = step(hb, uBloom), keep = step(aPlant.z, hs);
  if (part > 0.5 && part < 1.5) keep *= bloom;
  else if (part > 1.5 && part < 2.5) keep *= 1.0 - bloom;
  // picked: the first stem snaps off (a flower: all its stems, a little posy), a stub left in the clump
  if (iData.z > 0.5 && (aPlant.z < 0.001 || iData.w > 0.5) && part > 0.5 && aPlant.w < 50.0) {
    if (part > 3.5 && part < 4.5) { float st = 0.06 / sc; if (transformed.y > st) transformed *= vec3(st / transformed.y); }
    else keep = 0.0;
  }
  transformed *= keep * sc;
  transformed.xz = mat2(pc, -ps, ps, pc) * transformed.xz;
  // the spring: the whole plant turns rigidly about its root (no stretch, no shear), at most ~38 degrees; a shudder is
  // a quick small turn of each stem about the same root
  vec2 bv = (iBend.xy + vec2(sin(uTime * 38.0 + aPlant.w * 5.0), cos(uTime * 33.0 + aPlant.w * 3.0)) * iBend.z * 0.14)
    * ((part > 0.5 || iData.w < 0.5) ? 1.0 : 0.0); // (a flower's rosette stays flat on the ground)
  float bl = length(bv);
  if (bl > 0.001) {
    vec2 bd = bv / bl;
    float th = asin(min(bl, 0.62)), bc = cos(th), bs = sin(th), al = dot(transformed.xz, bd);
    transformed.xz += bd * (al * bc + transformed.y * bs - al);
    transformed.y = -al * bs + transformed.y * bc;
  }
  // wind, as on the cards (a little out of step stem by stem)
  float ph = dot(iLoc, uGWind) * 0.42 - uTime * 1.7 + aPlant.w * 0.35;
  float gust = 0.55 + 0.45 * sin(dot(iLoc, vec2(0.07, 0.11)) - uTime * 0.6);
  float sway = (sin(ph) * 0.65 + sin(ph * 2.3 + iLoc.x * 3.0) * 0.25 + 0.35) * gust;
  transformed.xz += uGWind * sway * flex * flex * sc * 0.22;
  transformed.y -= abs(sway) * flex * flex * sc * 0.05;
  // rise out of the ground as the card sinks into it (the hand-off)
  transformed.y *= 1.0 - smoothstep(uNear - 1.0, uNear, distance(cameraPosition.xz, iPos.xz));
  transformed += iPos.xyz;
  vGH = flex; vGT = iData.y;
`;

function plantMaterial(near) {
  const m = new THREE.MeshLambertMaterial({ map: plantTexture(), alphaTest: 0.5, side: THREE.DoubleSide });
  m.name = 'nature-grass:plants';
  m.userData.uNear = near;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: NATURE.uTime, uGWind: NATURE.uGWind, uBloom: NATURE.uBloom, uNear: near, uGTint: NATURE.uGTint, uWet: NATURE.uWet });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_PARS)
      .replace('#include <beginnormal_vertex>', VERT_NORMAL)
      .replace('#include <begin_vertex>', VERT_BEGIN);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uGTint;\nuniform float uWet;\nvarying float vGH;\nvarying float vGT;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal *= faceDirection; // (both sides of a leaf lit alike, like the cards)')
      .replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(0.0, 0.5, vGH)) * vGT * uGTint * (1.0 - uWet * 0.2);
        diffuseColor.rgb *= mix(1.0, 0.85, smoothstep(0.55, 0.85, dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))));`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        {
          float gBack = pow(max(dot(-geometryViewDir, directLight.direction), 0.0), 4.0);
          reflectedLight.directDiffuse += diffuseColor.rgb * directLight.color * gBack * (0.2 + vGH) * 0.6;
        }
        #endif`);
  };
  m.customProgramCacheKey = () => 'nature-plants';
  return m;
}

// ------------------------------------------------------------------ the plants of the fields
// rec: { id, sp, m (card chunk), i (its index there), wx, wy, wz, lx, lz, rot, size, tint, H (m), reach (m), picked,
//        slot (index in its species' instances, -1 when not drawn in 3D), bx, bz, vx, vz, sh (spring), hitT }
const HCELL = 4, HASH = new Map(), BYID = new Map();
const hkey = (ix, iz) => ix * 73856093 ^ iz * 19349663;
const indexed = new WeakSet();
let PICKED = {};
const pickedRecs = new Set();
function indexFields() {
  for (const f of FIELDS) {
    if (indexed.has(f)) continue;
    let o = f;
    while (o.parent) o = o.parent;
    if (!o.isScene) continue;
    indexed.add(f);
    f.updateWorldMatrix(true, true);
    const fname = f.name.replace('nature-grass:', '');
    for (const m of f.children) {
      const items = m.userData.items;
      if (!items) continue;
      for (let i = 0; i < items.length; i++) {
        const it = items[i], sp = CELL_SP[it.cell];
        if (sp === undefined || !(it.size > 0)) continue;
        _a.set(it.x, it.y ?? 0, it.z).applyMatrix4(m.matrixWorld);
        const id = `${fname}|${m.userData.key}|${i}`, M = model(sp);
        const rec = { id, sp, m, i, wx: _a.x, wy: _a.y, wz: _a.z, lx: it.x, lz: it.z, rot: it.rot ?? 0, size: it.size, tint: it.tint ?? 1, H: M.H * it.size, reach: 0.05 + 0.22 * it.size, picked: PICKED[id] || 0, slot: -1, bx: 0, bz: 0, vx: 0, vz: 0, sh: 0, hitT: -9, tracked: false };
        if (rec.picked) pickedRecs.add(rec);
        const k = hkey(Math.floor(rec.wx / HCELL), Math.floor(rec.wz / HCELL));
        let l = HASH.get(k);
        if (!l) HASH.set(k, (l = []));
        l.push(rec);
        BYID.set(id, rec);
      }
    }
  }
}
function forNear(x, z, r, fn) {
  const x0 = Math.floor((x - r) / HCELL), x1 = Math.floor((x + r) / HCELL), z0 = Math.floor((z - r) / HCELL), z1 = Math.floor((z + r) / HCELL);
  for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
    const l = HASH.get(hkey(ix, iz));
    if (l) for (const rec of l) fn(rec);
  }
}

// ------------------------------------------------------------------ the draws
const uNearT = { value: 0 }, uNearF = { value: 0 };
let draws = null, enabled = true, sceneRef = null;
function makeDraws(scene) {
  const matT = plantMaterial(uNearT), matF = plantMaterial(uNearF);
  draws = SPECIES.map((name, sp) => {
    const M = model(sp), cap = MAXCAP[sp < NTALL ? 0 : 1], g = new THREE.InstancedBufferGeometry();
    for (const k of ['position', 'normal', 'uv', 'aPlant']) g.setAttribute(k, M.g.getAttribute(k));
    g.setIndex(M.g.getIndex());
    const A = {
      iPos: new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4),
      iData: new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4),
      iLoc: new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2),
      iBend: new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3),
    };
    for (const [k, a] of Object.entries(A)) { a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); }
    g.instanceCount = 0;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    const mesh = new THREE.Mesh(g, sp < NTALL ? matT : matF);
    mesh.name = 'nature-grass:plants:' + name;
    mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
    mesh.receiveShadow = true; mesh.castShadow = false;
    mesh.userData.noRim = true;
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, g, A, cap, recs: [], bendDirty: false };
  });
}

const visCache = new Map();
function chunkVisible(m) {
  let v = visCache.get(m);
  if (v !== undefined) return v;
  v = true;
  for (let o = m; o; o = o.parent) if (!o.visible) { v = false; break; }
  visCache.set(m, v);
  return v;
}

const cand = [[], []];
let lastQ = '', stats = { tall: 0, flowers: 0, nearT: 0, nearF: 0, tracked: 0, tris: 0 };
function rebuild(cam) {
  const q = ENV.quality, [nT, nF] = enabled ? NEAR[q] ?? NEAR.medium : [0, 0], [cT, cF] = CAP[q] ?? CAP.medium;
  for (const D of draws) for (const r of D.recs) r.slot = -1;
  if (!nT && !nF) {
    for (const D of draws) { D.recs.length = 0; D.g.instanceCount = 0; D.mesh.visible = false; }
    uPlantNear.value.set(0, 0); uNearT.value = uNearF.value = 0;
    stats = { ...stats, tall: 0, flowers: 0, nearT: 0, nearF: 0, tris: 0 };
    return;
  }
  const cx = cam.position.x, cz = cam.position.z, R = Math.max(nT, nF) + 2.5;
  cand[0].length = cand[1].length = 0;
  visCache.clear();
  forNear(cx, cz, R, (rec) => {
    const t = rec.sp < NTALL ? 0 : 1, N = t ? nF : nT;
    if (!N) return;
    const dx = rec.wx - cx, dz = rec.wz - cz, d2 = dx * dx + dz * dz;
    if (d2 > (N + 2.5) * (N + 2.5) || rec.i >= rec.m.geometry.instanceCount || !chunkVisible(rec.m)) return;
    rec.d2 = d2;
    cand[t].push(rec);
  });
  // over the preset's budget: keep the nearest, and pull the hand-off in to match
  const eff = [nT, nF], caps = [cT, cF];
  for (let t = 0; t < 2; t++) {
    const L = cand[t];
    if (L.length > caps[t]) {
      L.sort((a, b) => a.d2 - b.d2);
      eff[t] = Math.max(2.5, Math.sqrt(L[caps[t]].d2) - 2.5);
      L.length = caps[t];
    }
  }
  uNearT.value = eff[0]; uNearF.value = eff[1];
  uPlantNear.value.set(eff[0], eff[1]);
  for (const D of draws) D.recs.length = 0;
  for (const L of cand) for (const rec of L) { const D = draws[rec.sp]; if (D.recs.length < D.cap) D.recs.push(rec); }
  let tris = 0;
  draws.forEach((D, sp) => {
    const n = D.recs.length, P = D.A.iPos.array, Dt = D.A.iData.array, Lc = D.A.iLoc.array, B = D.A.iBend.array;
    for (let i = 0; i < n; i++) {
      const r = D.recs[i];
      r.slot = i;
      P[i * 4] = r.wx; P[i * 4 + 1] = r.wy; P[i * 4 + 2] = r.wz; P[i * 4 + 3] = r.rot;
      Dt[i * 4] = r.size; Dt[i * 4 + 1] = r.tint; Dt[i * 4 + 2] = r.picked ? 1 : 0; Dt[i * 4 + 3] = r.sp >= NTALL ? 1 : 0;
      Lc[i * 2] = r.lx; Lc[i * 2 + 1] = r.lz;
      B[i * 3] = r.bx; B[i * 3 + 1] = r.bz; B[i * 3 + 2] = r.sh;
    }
    for (const a of Object.values(D.A)) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, n) * a.itemSize); a.needsUpdate = true; }
    D.g.instanceCount = n;
    D.mesh.visible = n > 0;
    tris += n * model(sp).tris;
  });
  stats = { ...stats, tall: cand[0].length, flowers: cand[1].length, nearT: eff[0], nearF: eff[1], tris };
}

// ------------------------------------------------------------------ springs
const K = 95, DAMP = 3.6, MAXT = 256;
const tracked = new Set(), pushers = [];
let trackT = 0;
function addPusher(x, y0, y1, z, r, vx, vz, sp, ref) { pushers.push({ x, y0, y1, z, r, vx, vz, sp, ref }); }
function gatherPushers(game, cam, R) {
  pushers.length = 0;
  const cx = cam.position.x, cz = cam.position.z, near = (x, z) => (x - cx) * (x - cx) + (z - cz) * (z - cz) < R * R;
  const pl = game.player;
  if (pl?.pos) addPusher(pl.pos.x, pl.pos.y - 0.1, pl.pos.y + 1.7, pl.pos.z, 0.34, pl.vel?.x ?? 0, pl.vel?.z ?? 0, 0, pl);
  const cr = game.crowd;
  if (cr) {
    for (const a of cr.agents) {
      if (a.active === false || a.hidden || !a.pos || !near(a.pos.x, a.pos.z)) continue;
      const tall = a.kind === 'cat' || a.kind === 'dog' ? 0.5 : 1.6;
      addPusher(a.pos.x, a.pos.y - 0.1, a.pos.y + tall, a.pos.z, Math.max(0.18, a.r ?? 0.24), a.vel?.x ?? 0, a.vel?.z ?? 0, 0, a);
    }
    for (const f of cr.foreign) if (f && near(f.x, f.z)) addPusher(f.x, (f.y ?? 0) - 0.1, (f.y ?? 0) + 1.6, f.z, 0.26, 0, 0, 0, f);
  }
  const ph = game.physics;
  if (ph) {
    for (const b of ph.bodies) if (!b.sleeping && !b.frozen && near(b.pos.x, b.pos.z)) addPusher(b.pos.x, b.pos.y - b.radius, b.pos.y + b.radius, b.pos.z, b.radius + 0.04, b.vel.x, b.vel.z, b.vel.length(), b);
    for (const b of ph.boxes) if (!b.sleeping && !b.frozen && near(b.pos.x, b.pos.z)) { const r = Math.min(0.35, b.radius); addPusher(b.pos.x, b.pos.y - r, b.pos.y + r, b.pos.z, r, b.vel.x, b.vel.z, b.vel.length(), b); }
  }
}
function track(rec) { if (rec.tracked || tracked.size >= MAXT) return; rec.tracked = true; tracked.add(rec); }
function springs(game, dt, cam) {
  const now = ENV.t;
  if ((trackT -= dt) <= 0) {
    trackT = 0.05;
    for (const p of pushers) forNear(p.x, p.z, p.r + 0.4, (rec) => {
      if (rec.slot < 0 || p.y0 > rec.wy + rec.H || p.y1 < rec.wy) return;
      const dx = rec.wx - p.x, dz = rec.wz - p.z, rr = p.r + rec.reach;
      if (dx * dx + dz * dz < rr * rr) track(rec);
    });
  }
  const h = Math.min(dt, 1 / 30);
  for (const r of tracked) {
    let tx = 0, tz = 0, touch = false;
    for (const p of pushers) {
      if (p.y0 > r.wy + r.H || p.y1 < r.wy) continue;
      const dx = r.wx - p.x, dz = r.wz - p.z, rr = p.r + r.reach, d2 = dx * dx + dz * dz;
      if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2), k = 1 - d / rr, nx = d > 1e-3 ? dx / d : 1, nz = d > 1e-3 ? dz / d : 0;
      // pushed away from whatever is in it, and dragged a little along with it
      tx += nx * k * 2.0 + p.vx * k * 0.08; tz += nz * k * 2.0 + p.vz * k * 0.08;
      touch = true;
      if (p.sp > 2.2 && now - r.hitT > 0.35) {
        // a fast hit (something thrown): a kick and a shudder
        r.hitT = now;
        const s = Math.min(p.sp, 8);
        r.vx += (nx * 0.5 + p.vx / Math.max(p.sp, 0.01)) * s * 0.9; r.vz += (nz * 0.5 + p.vz / Math.max(p.sp, 0.01)) * s * 0.9;
        r.sh = Math.min(1, r.sh + s / 6);
      }
    }
    const tl = Math.hypot(tx, tz);
    if (tl > 0.56) { tx *= 0.56 / tl; tz *= 0.56 / tl; } // ~34 degrees: bent aside, never flattened
    r.vx += (K * (tx - r.bx) - DAMP * r.vx) * h; r.vz += (K * (tz - r.bz) - DAMP * r.vz) * h;
    r.bx += r.vx * h; r.bz += r.vz * h;
    const bl = Math.hypot(r.bx, r.bz);
    if (bl > 0.66) { r.bx *= 0.66 / bl; r.bz *= 0.66 / bl; }
    r.sh *= Math.exp(-3.2 * dt);
    if (!touch && bl < 0.003 && Math.abs(r.vx) + Math.abs(r.vz) < 0.02 && r.sh < 0.01) {
      r.bx = r.bz = r.vx = r.vz = r.sh = 0;
      r.tracked = false;
      tracked.delete(r);
    }
    if (r.slot >= 0) {
      const D = draws[r.sp], B = D.A.iBend.array;
      B[r.slot * 3] = r.bx; B[r.slot * 3 + 1] = r.bz; B[r.slot * 3 + 2] = r.sh;
      D.bendDirty = true;
    }
  }
  for (const D of draws) if (D.bendDirty) {
    D.bendDirty = false;
    const a = D.A.iBend;
    a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, D.recs.length) * 3); a.needsUpdate = true;
  }
  stats.tracked = tracked.size;
}
/** shudder the plants round a point (a pick, a landing) */
export function shudder(x, z, r = 0.6, amount = 0.6) {
  forNear(x, z, r, (rec) => {
    const dx = rec.wx - x, dz = rec.wz - z, d = Math.hypot(dx, dz);
    if (d > r || rec.slot < 0) return;
    const k = 1 - d / r;
    rec.sh = Math.min(1, rec.sh + amount * k);
    rec.vx += (dx / (d || 1)) * k * 1.5; rec.vz += (dz / (d || 1)) * k * 1.5;
    track(rec);
  });
}

// ------------------------------------------------------------------ the tick
let rebuildT = 0;
const _lastCam = V(1e9, 0, 0);
onNature((game, dt, cam) => {
  if (!cam || !game.scene) return;
  if (!draws) { sceneRef = game.scene; makeDraws(game.scene); }
  indexFields();
  rebuildT -= dt;
  if (ENV.quality !== lastQ || rebuildT <= 0 || _lastCam.distanceToSquared(cam.position) > 1.5) {
    lastQ = ENV.quality; rebuildT = 0.2; _lastCam.copy(cam.position);
    rebuild(cam);
  }
  gatherPushers(game, cam, Math.max(uNearT.value, uNearF.value) + 3);
  springs(game, dt, cam);
});

// ------------------------------------------------------------------ picking
const _p0 = V(), _p1 = V(), _pr = V(), _ps = V();
/** the nearest pickable 3D plant along a ray within far: { rec, distance, point } */
export function pickRay(ray, far = 2.3) {
  if (!draws) return null;
  let best = null;
  forNear(ray.origin.x, ray.origin.z, far + 0.5, (rec) => {
    if (rec.slot < 0 || rec.picked) return;
    const nearV = rec.sp < NTALL ? uNearT.value : uNearF.value;
    const dx = rec.wx - ray.origin.x, dz = rec.wz - ray.origin.z;
    if (dx * dx + dz * dz > (nearV - 1) * (nearV - 1)) return;
    const lo = rec.sp < NTALL ? 0.45 : 0.25;
    _p0.set(rec.wx + rec.bx * rec.H * 0.5, rec.wy + rec.H * lo, rec.wz + rec.bz * rec.H * 0.5);
    _p1.set(rec.wx + rec.bx * rec.H, rec.wy + rec.H * (1 - 0.3 * (rec.bx * rec.bx + rec.bz * rec.bz)), rec.wz + rec.bz * rec.H);
    const d2 = ray.distanceSqToSegment(_p0, _p1, _pr, _ps), rad = Math.max(0.07, 0.16 * rec.size);
    if (d2 > rad * rad) return;
    const t = _pr.distanceTo(ray.origin);
    if (t > far || (best && t >= best.distance)) return;
    best = { rec, distance: t, point: _pr.clone() };
  });
  return best;
}
export function speciesOf(rec) { return SPECIES[rec.sp]; }
/** the picked map from the save ({ id: day }); picks already indexed follow it */
export function usePicked(map) {
  PICKED = map || {};
  for (const rec of pickedRecs) rec.picked = 0;
  pickedRecs.clear();
  for (const [id, day] of Object.entries(PICKED)) { const rec = BYID.get(id); if (rec) { rec.picked = day; pickedRecs.add(rec); } }
  rebuildT = 0;
}
export function pickPlant(rec, day) {
  rec.picked = day || 1;
  PICKED[rec.id] = rec.picked;
  pickedRecs.add(rec);
  if (rec.slot >= 0) {
    const a = draws[rec.sp].A.iData;
    a.array[rec.slot * 4 + 2] = 1;
    a.clearUpdateRanges(); a.addUpdateRange(rec.slot * 4, 4); a.needsUpdate = true;
  }
  shudder(rec.wx, rec.wz, 0.55, 0.7);
}
/** picks from before `today` grow back */
export function regrow(today) {
  let n = 0;
  for (const [id, day] of Object.entries(PICKED)) if (day < today) { delete PICKED[id]; n++; }
  for (const rec of [...pickedRecs]) if (rec.picked < today) { rec.picked = 0; pickedRecs.delete(rec); }
  if (n) rebuildT = 0;
  return n;
}
export function setPlants3D(on) { enabled = !!on; rebuildT = 0; lastQ = ''; }
export function plantStats() {
  return { ...stats, indexed: BYID.size, picked: pickedRecs.size, models: SPECIES.map((n, i) => `${n}:${model(i).tris}`).join(' ') };
}
/** debug: the plant recs near a point */
export function plantsNear(x, z, r) { const out = []; forNear(x, z, r, (rec) => { if (Math.hypot(rec.wx - x, rec.wz - z) < r) out.push(rec); }); return out; }
void sceneRef;
/** debug: each species' model as a plain mesh (in bloom), in a row along x, 1 m apart, at card size 0.6 */
export function plantGallery() {
  const grp = new THREE.Group(), mat = new THREE.MeshLambertMaterial({ map: plantTexture(), alphaTest: 0.5, side: THREE.DoubleSide });
  SPECIES.forEach((name, sp) => {
    const M = model(sp), g = new THREE.BufferGeometry(), A = M.b.A, I = [];
    for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, M.g.getAttribute(k));
    for (let t = 0; t < M.b.I.length; t += 3) if ([0, 1, 2].every((j) => A[M.b.I[t + j] * 4 + 1] !== SEED)) I.push(M.b.I[t], M.b.I[t + 1], M.b.I[t + 2]);
    g.setIndex(I);
    const m = new THREE.Mesh(g, mat);
    m.name = 'plant-gallery:' + name;
    m.scale.setScalar(0.6);
    m.position.x = sp;
    grp.add(m);
  });
  return grp;
}
