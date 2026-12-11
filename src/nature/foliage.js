// Bushy, hand-pixelled foliage (ported from Hoot Hollow's src/world/foliage.ts): every tree crown, bush and hedge of
// the nature kit.
//
// The leaves are one atlas (public/textures/nature/leaves.webp, painted leaf by leaf by tools/nature/leaves.mjs):
// 4 x 8 cells of 256 px. Rows 0-3: Hoot Hollow's cells (oak, fresh oak, maple, birch; their autumn amber, copper,
// crimson and gold; cherry blossom, fir, pine, fern; elder, boxwood, holly, lilac). Rows 4-7: the lane's trees (keyaki,
// sakura, kaki, black pine), one row per season (summer, autumn, spring, winter). Cards built with a row-4 cell turn
// with the season (seasonRows() in env.js): each crown card by card, each tree a little before or after its neighbours.
// Canopies are many alpha-cut leaf-cluster cards scattered over a set of "puffs" (spheres) with
//   - bent normals: every corner's normal points away from the crown's centre, so the cards light as one rounded,
//     bumpy mass (bright crown tops and sun side, cool undersides) instead of flat blobs,
//   - baked depth: cards deeper in the crown and underneath are darker (vertex colour),
//   - a leafy inner hull per puff (the dense middle of the same leaf cell, alpha-cut) so a crown is never see-through,
//   - sun translucency and a warm rim on the edges, and BUSHED's wind (aWind) for sway, bob and flutter.
// Pixel art: nearest filtering up close (the atlas is 256 px a cell, ~280 px/m on a tree's cards), trilinear mips far
// away with the alpha held up so distant crowns stay full. The black pine (kind 'pine') draws its cells from its own
// sheet at twice the density (public/textures/nature/pine2x.webp: 512 px cells, one column, the season rows 4-7), so
// the pads by the paths stay fine needles at arm's length.
//
// API (geometry in model units, origin on the ground, +Y up):
//   LEAF, leafRect(cell)                  atlas cells and their uv rects
//   leafMaterial(kind?)                   { mat, depth, uniforms } (one per season kind: keyaki | sakura | kaki | pine)
//   canopy(puffs, opts) -> geometry       a broadleaf crown / bush / hedge from puffs {x, y, z, r, sy}
//   conifer(opts), fronds(opts)           needle tiers round a trunk; a clump of arching cards from one root
//   puffsFromPoints(points, opts)         cluster a point cloud into puffs
import * as THREE from 'three';
import { MeshBuilder, v3 } from './bushed/geom.js';
import { bushedDepth, patchBushed } from './bushed/materials.js';
import { Rng } from './bushed/rng.js';
import { seasonRows, state as ENV } from './env.js';

/** Atlas cells (row-major, 4 columns x 8 rows). */
export const LEAF = {
  oak: 0, oakFresh: 1, maple: 2, birch: 3,
  amber: 4, copper: 5, crimson: 6, gold: 7,
  blossom: 8, fir: 9, pine: 10, fern: 11,
  elder: 12, hedge: 13, holly: 14, lilac: 15,
  // the lane's trees (summer row; the shader moves them through the seasons)
  keyaki: 16, sakura: 17, kaki: 18, kuromatsu: 19,
  keyakiAutumn: 20, sakuraAutumn: 21, kakiAutumn: 22, kuromatsuOld: 23,
  keyakiSpring: 24, sakuraBlossom: 25, kakiSpring: 26, kuromatsuCandles: 27,
  keyakiWinter: 28, sakuraWinter: 29, kakiWinter: 30, kuromatsuWinter: 31,
  // column 4 (cells 32 + row): the weeping willow by the river, its four season rows 4-7
  yanagi: 36, yanagiAutumn: 37, yanagiSpring: 38, yanagiWinter: 39,
};
const COLS = 4, ROWS = 8, TW = 1280, TH = 2048, ACOLS = 5; // (cell ids index 4 columns; the sheet has a fifth)

/** uv rect [u0, v0, u1, v1] of a cell (v up), inset by `inset` of the cell on every side */
export function leafRect(cell, inset = 0) {
  const i = typeof cell === 'number' ? cell : LEAF[cell];
  const c = i >= 32 ? 4 : i % COLS, r = i >= 32 ? i - 32 : Math.floor(i / COLS), su = 1 / ACOLS, sv = 1 / ROWS;
  const eu = 0.5 / TW + inset * su, ev = 0.5 / TH + inset * sv;
  return [c * su + eu, 1 - (r + 1) * sv + ev, (c + 1) * su - eu, 1 - r * sv - ev];
}

let texture = null;
/** The leaf atlas: crisp (nearest) up close, trilinear mips far away. */
export function leafTexture() {
  if (texture) return texture;
  const t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}textures/nature/leaves.webp`);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  return (texture = t);
}
let pineTex = null;
/** The black pine's 2x sheet (tools/nature/leaves.mjs): the atlas's kuromatsu column, rows 4-7, at 512 px a cell. */
function pineTexture() {
  if (pineTex) return pineTex;
  const t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}textures/nature/pine2x.webp`);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  return (pineTex = t);
}

// ------------------------------------------------------------------ material
const MATS = new Map();
const FRAG_PARS = '\nuniform float uRim;\nuniform float uNearFade;\nvarying float vLfCam;\n';
function seasonVertex(sh) {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float aCard;\nuniform float uRowA, uRowB, uRowT;\nvarying float vLfCam;')
    .replace('#include <fog_vertex>', '#include <fog_vertex>\nvLfCam = -mvPosition.z;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nif (lfHide > 0.5) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);')
    .replace('#include <uv_vertex>', `#include <uv_vertex>
      float lfHide = 0.0;
      #ifdef USE_MAP
      {
        // the season: cards of the lane's trees (row 4 of the atlas) move down to the autumn, spring or winter row,
        // card by card (aCard) and tree by tree (its position)
        #ifdef USE_INSTANCING
          vec3 lfO = (modelMatrix * instanceMatrix[3]).xyz;
        #else
          vec3 lfO = modelMatrix[3].xyz;
        #endif
        float lfH = fract(sin(dot(floor(lfO.xz * 4.0), vec2(12.9898, 78.233))) * 43758.5453);
        float lfRow = lfH * 0.5 + aCard * 0.5 < uRowT ? uRowB : uRowA;
        if (vMapUv.y > 0.375 && vMapUv.y < 0.5) {
          if (lfRow > 3.5) lfHide = 1.0; // (row 4: no leaves at all, the bare wood)
          else vMapUv.y -= lfRow * 0.125;
        }
      }
      #endif`);
}

/**
 * The foliage material for one season kind (keyaki | sakura | kaki | pine | 'evergreen'): BUSHED's wind and
 * translucency, alpha that holds up in the far mips, a warm sun rim on the edges and the season rows. All kinds share
 * one shader program; only their season uniforms differ.
 */
export function leafMaterial(kind = 'evergreen') {
  if (MATS.has(kind)) return MATS.get(kind);
  const map = leafTexture(), pine = kind === 'pine';
  const uniforms = {
    uWindAmt: { value: 1 }, uRim: { value: 0.38 }, uNearFade: { value: 0.3 },
    uRowA: { value: 0 }, uRowB: { value: 0 }, uRowT: { value: 0 },
  };
  const mat = new THREE.MeshStandardMaterial({ map: pine ? pineTexture() : map, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.82, metalness: 0, envMapIntensity: 0.5 });
  mat.name = 'nature-leaves';
  patchBushed(mat, 'foliage', uniforms, { translucency: 0.6, backTint: new THREE.Color(1.05, 1.1, 0.9) });
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    base.call(mat, sh, r);
    for (const k of ['uRim', 'uNearFade', 'uRowA', 'uRowB', 'uRowT']) sh.uniforms[k] = uniforms[k];
    seasonVertex(sh);
    // the pine: its atlas uv (column 3 of 5, rows 4-7 after the season move) onto its own 2x sheet
    if (pine) sh.vertexShader = sh.vertexShader.replace('vLfCam = -mvPosition.z;', 'vLfCam = -mvPosition.z;\n#ifdef USE_MAP\nvMapUv = vec2((vMapUv.x - 0.6) * 5.0, vMapUv.y * 2.0);\n#endif');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>' + FRAG_PARS)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        {
          // cards right in front of the eye dissolve in a pixel dither (walking through a bush never fills the screen)
          vec2 lfP = floor(gl_FragCoord.xy);
          float lfB = fract(dot(lfP, vec2(0.5, 0.25)) + 0.125 * mod(lfP.x, 2.0));
          if (vLfCam < uNearFade + lfB * 0.4) discard;
          // cards seen edge-on (from below, from the side) thin out in the same dither instead of showing as streaks
          // (the pine's flat pads are seen from below all the time: only its nearly edge-on cards thin, so its needles
          // stay crisp instead of dissolving into a dither)
          vec3 lfF = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
          if (abs(dot(lfF, normalize(vViewPosition))) < ${pine ? '0.05 + lfB * 0.07' : '0.16 + lfB * 0.16'}) discard;
        }`)
      // keep the far mips as full as the near ones: boost alpha by the mip level the texel lands on
      .replace('#include <alphatest_fragment>', `
        #ifdef USE_MAP
        {
          vec2 lfD = vMapUv * vec2(${(pine ? 512 : TW).toFixed(1)}, ${TH.toFixed(1)});
          vec2 lfX = dFdx(lfD), lfY = dFdy(lfD);
          float lfLod = max(0.0, 0.5 * log2(max(dot(lfX, lfX), dot(lfY, lfY))));
          diffuseColor.a *= 1.0 + lfLod * 0.3;
        }
        #endif
        #include <alphatest_fragment>`)
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
        #if NUM_DIR_LIGHTS > 0
        {
          // a warm rim where the crown turns away from the viewer on the sun's side
          float lfRim = pow(1.0 - abs(dot(normal, geometryViewDir)), 3.0);
          float lfSun = max(dot(normal, directLight.direction), 0.0) * 0.6 + 0.4;
          reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * lfRim * lfSun * uRim;
        }
        #endif`);
  };
  mat.customProgramCacheKey = () => (pine ? 'nature-leaves-pine2x' : 'nature-leaves');
  const depth = bushedDepth(uniforms, map);
  const dBase = depth.onBeforeCompile;
  depth.onBeforeCompile = (sh, r) => {
    dBase.call(depth, sh, r);
    for (const k of ['uRowA', 'uRowB', 'uRowT']) sh.uniforms[k] = uniforms[k];
    seasonVertex(sh); // (bare winter crowns cast twig shadows)
  };
  depth.customProgramCacheKey = () => 'nature-leaves-depth';
  const set = { mat, depth, uniforms, kind };
  MATS.set(kind, set);
  updateSeason(set);
  return set;
}

function updateSeason(set) {
  const [a, b, t] = seasonRows(set.kind, ENV.doy);
  set.uniforms.uRowA.value = a; set.uniforms.uRowB.value = b; set.uniforms.uRowT.value = t;
}
/** Re-read the season for every leaf material (the plugin calls it when the day changes). */
export function updateLeafSeasons() { for (const s of MATS.values()) updateSeason(s); }

// ------------------------------------------------------------------ builders
const UP = new THREE.Vector3(0, 1, 0);
const tv = new THREE.Vector3(), tw = new THREE.Vector3();

/** BufferGeometry from a builder, with the per-card random (aCard) the season switch uses. */
export function buildLeafGeo(mb) {
  const g = mb.build({ moss: true });
  g.setAttribute('aCard', g.getAttribute('aMoss'));
  g.deleteAttribute('aMoss');
  return g;
}

/** Push one leaf card (a flat quad) with per-corner bent normals and depth shading. */
function leafCard(mb, p, n, spin, w, h, rect, centre, sy, shade, tint, wind, flip, cardR) {
  const a = Math.abs(n.y) < 0.95 ? UP : new THREE.Vector3(1, 0, 0);
  const s = a.clone().cross(n).normalize(), u = n.clone().cross(s).normalize();
  const cs = Math.cos(spin), sn = Math.sin(spin);
  const ax = s.clone().multiplyScalar(cs).addScaledVector(u, sn), ay = u.clone().multiplyScalar(cs).addScaledVector(s, -sn);
  const [u0, v0, u1, v1] = rect;
  const corners = [[-1, -1, flip ? u1 : u0, v0], [1, -1, flip ? u0 : u1, v0], [1, 1, flip ? u0 : u1, v1], [-1, 1, flip ? u1 : u0, v1]];
  const ids = corners.map(([cx, cy, uu, vv]) => {
    const q = p.clone().addScaledVector(ax, cx * w * 0.5).addScaledVector(ay, cy * h * 0.5);
    const nn = tv.copy(q).sub(centre);
    nn.y /= sy;
    nn.normalize().multiplyScalar(0.85).addScaledVector(n, 0.15).normalize();
    const k = shade(q);
    return mb.vert(q, nn.clone(), uu, vv, [tint[0] * k, tint[1] * k, tint[2] * k], wind(q, cy > 0), cardR);
  });
  mb.quad(ids[0], ids[1], ids[2], ids[3]);
}

/** A low-poly leafy hull (icosahedron, alpha-cut) inside a puff, wearing the dense middle of a leaf cell. */
function hull(mb, pf, rect, centre, sy, k, wind, cardR) {
  const g = new THREE.IcosahedronGeometry(1, 0);
  const pos = g.attributes.position;
  const [u0, v0, u1, v1] = rect;
  const idx = [];
  const ys = pf.sy ?? 1;
  for (let i = 0; i < pos.count; i++) {
    const d = tv.set(pos.getX(i), pos.getY(i), pos.getZ(i));
    const q = v3(pf.x + d.x * pf.r * 0.66, pf.y + d.y * pf.r * 0.66 * ys, pf.z + d.z * pf.r * 0.66);
    const nn = tw.copy(q).sub(centre); nn.y /= sy; nn.normalize();
    const uu = 0.5 + Math.atan2(d.z, d.x) / (Math.PI * 2), vv = 0.5 + Math.asin(Math.max(-1, Math.min(1, d.y))) / Math.PI;
    const cu = u0 + (u1 - u0) * (0.3 + 0.4 * ((uu * 3) % 1)), cv = v0 + (v1 - v0) * (0.3 + 0.4 * vv);
    const sh = k * (0.8 + 0.2 * Math.max(0, d.y));
    idx.push(mb.vert(q, nn.clone(), cu, cv, [sh, sh, sh], wind(q, false), cardR));
  }
  for (let i = 0; i < idx.length; i += 3) mb.tri(idx[i], idx[i + 1], idx[i + 2]);
  g.dispose();
}

/**
 * A broadleaf crown, bush or hedge: leaf cards over the skins of the puffs, bent normals, inner hulls. Options:
 *   seed, cells [cell...], size (card size), cover (cards per area), height, sway, flutter, depthDark, floor (no cards
 *   below), centre, core (false: no hulls), sprigs (false: no poking sprigs), tint [r,g,b]
 */
export function canopy(puffs, o) { return buildLeafGeo(canopyBuilder(puffs, o)); }

export function canopyBuilder(puffs, o, mb = new MeshBuilder()) {
  const rng = new Rng(o.seed * 7919 + 13);
  let wsum = 0;
  const c = v3();
  let top = 0, rad = 0;
  for (const p of puffs) { const w = p.r ** 3; c.x += p.x * w; c.y += p.y * w; c.z += p.z * w; wsum += w; top = Math.max(top, p.y + p.r * (p.sy ?? 1)); }
  c.multiplyScalar(1 / Math.max(1e-6, wsum));
  if (o.centre) c.copy(o.centre);
  for (const p of puffs) rad = Math.max(rad, Math.hypot(p.x - c.x, p.z - c.z) + p.r, (p.y - c.y) + p.r);
  let ext = 0;
  for (const p of puffs) ext = Math.max(ext, Math.abs(p.y - c.y) + p.r * (p.sy ?? 1));
  const sy = Math.max(0.45, Math.min(1.2, ext / Math.max(0.01, rad)));
  const H = o.height ?? top;
  const sway = (o.sway ?? 0.03) * H, flutter = o.flutter ?? 1;
  const dark = o.depthDark ?? 0.5;
  const tint = o.tint ?? [1, 1, 1];
  const phase = rng.next();
  const wind = (q, tip) => {
    const hk = Math.max(0, Math.min(1, q.y / Math.max(0.01, H)));
    return [sway * hk * hk * 1.4, Math.hypot(q.x - c.x, q.z - c.z) * 0.08 + 0.02, tip ? flutter : flutter * 0.2, (phase + q.x * 0.13 + q.z * 0.07) % 1];
  };
  const shade = (q) => {
    tv.copy(q).sub(c); tv.y /= sy;
    const out = Math.min(1, tv.length() / Math.max(0.01, rad));
    const under = Math.max(0, Math.min(1, 0.5 + tv.y / Math.max(0.01, rad) * 0.8));
    return (dark + (1 - dark) * Math.pow(out, 1.6)) * (0.74 + 0.26 * under);
  };
  const inside = (q, self) => puffs.some((p) => p !== self && Math.hypot(q.x - p.x, (q.y - p.y) / (p.sy ?? 1), q.z - p.z) < p.r * 0.72);
  const cover = (o.cover ?? 2.4) * 1.3;
  const unit = () => { const z = rng.range(-1, 1), a = rng.range(0, Math.PI * 2), rr = Math.sqrt(1 - z * z); return v3(rr * Math.cos(a), z, rr * Math.sin(a)); };
  for (const pf of puffs) {
    const ys = pf.sy ?? 1;
    const area = 4 * Math.PI * pf.r * pf.r * (0.6 + 0.4 * ys);
    const n = Math.max(6, Math.round((area / (o.size * o.size)) * cover));
    const cell = () => o.cells[Math.floor(rng.next() * o.cells.length)];
    // no round puffs: every clump gets its own lobes (bulges reaching out, mostly sideways and up) and gaps
    const lobes = Array.from({ length: 3 + Math.floor(rng.next() * 3) }, () => { const d = unit(); d.y = d.y * 0.6 + 0.25; return { d: d.normalize(), a: rng.range(0.14, 0.42) }; });
    const gaps = Array.from({ length: rng.chance(0.6) ? 2 : 1 }, () => unit());
    const reach = (d) => 0.82 + lobes.reduce((acc, l) => acc + l.a * Math.max(0, d.dot(l.d)) ** 3, 0);
    for (let i = 0; i < n; i++) {
      const z = rng.range(-1, 1), a = rng.range(0, Math.PI * 2), rr = Math.sqrt(1 - z * z);
      const d = v3(rr * Math.cos(a), z, rr * Math.sin(a));
      if (d.y < -0.4 && rng.chance(0.5)) continue;
      let depth = rng.chance(0.18) ? rng.range(0.45, 0.75) : rng.range(0.78, 1.02);
      if (depth > 0.78 && gaps.some((g) => d.dot(g) > 0.86) && rng.chance(0.6)) continue;
      depth *= reach(d);
      const p = v3(pf.x + d.x * pf.r * depth, pf.y + d.y * pf.r * depth * ys, pf.z + d.z * pf.r * depth);
      if (o.floor !== undefined && p.y < o.floor + o.size * 0.3) p.y = o.floor + o.size * 0.3 + rng.range(0, 0.1);
      if (inside(p, pf)) continue;
      let nrm, spin = rng.range(0, Math.PI * 2);
      if (o.pads) {
        // cloud-pruned pads: upright needle tufts standing round the pad's rim and over its top, a flat underside
        if (d.y < -0.25) continue;
        const hz = Math.hypot(d.x, d.z) > 0.2 ? v3(d.x, 0, d.z).normalize() : unit().setY(0).normalize();
        nrm = hz.add(v3(rng.range(-0.3, 0.3), rng.range(0.05, 0.4), rng.range(-0.3, 0.3))).normalize();
        spin = rng.range(-0.3, 0.3);
      } else nrm = d.clone().add(v3(rng.range(-0.75, 0.75), rng.range(-0.5, 0.75), rng.range(-0.75, 0.75))).normalize();
      const sz = o.size * rng.range(0.7, 1.3), asp = rng.range(0.85, 1.18);
      const b = rng.range(0.9, 1.1), h = rng.range(-0.05, 0.05);
      leafCard(mb, p, nrm, spin, sz * asp, sz / asp, leafRect(cell()), c, sy, shade, [tint[0] * b * (1 + h), tint[1] * b, tint[2] * b * (1 - h)], wind, rng.chance(0.5), rng.next());
    }
    // sprigs poking out past the clump along its biggest lobes: short chains of smaller cards
    if (o.sprigs !== false) for (const l of lobes) {
      if (l.a < 0.24) continue;
      const k = 2 + Math.floor(rng.next() * 2);
      const dir = l.d.clone().add(v3(rng.range(-0.25, 0.25), rng.range(-0.1, 0.25), rng.range(-0.25, 0.25))).normalize();
      for (let j = 0; j < k; j++) {
        const t = reach(l.d) * (0.95 + (j / k) * 0.4);
        const p = v3(pf.x + dir.x * pf.r * t, pf.y + dir.y * pf.r * t * ys, pf.z + dir.z * pf.r * t);
        if (o.floor !== undefined && p.y < o.floor + o.size * 0.4) break;
        if (inside(p, pf)) continue;
        const nrm = dir.clone().add(v3(rng.range(-0.8, 0.8), rng.range(-0.3, 0.8), rng.range(-0.8, 0.8))).normalize();
        const sz = o.size * rng.range(0.55, 0.8) * (1 - j * 0.12);
        const b = rng.range(0.95, 1.12);
        leafCard(mb, p, nrm, rng.range(0, Math.PI * 2), sz, sz * rng.range(0.9, 1.15), leafRect(cell()), c, sy, shade, [tint[0] * b, tint[1] * b, tint[2] * b], wind, rng.chance(0.5), rng.next());
      }
    }
    if (o.core !== false) hull(mb, pf, leafRect(o.cells[0]), c, sy, dark * 0.95, wind, rng.next());
    // a weeping crown: curtains of hanging strands from the clump's sides and underside down toward the ground,
    // two rings deep, chains of upright cards (the strands hang in the cell), swinging most at their tips
    if (o.weep) {
      const Wp = o.weep, hang = (q, top) => wind(q, !top);
      for (const [k, kr, kn] of [[0.95, 1.0, 1], [0.6, 0.62, 0.4]]) {
        const ring = Math.max(4, Math.round((2 * Math.PI * pf.r * kr * Wp.n * kn) / Wp.w));
        for (let i = 0; i < ring; i++) {
          if (rng.chance(0.18)) continue; // gaps in the curtain: the light comes through
          const a = ((i + rng.range(-0.4, 0.4)) / ring) * Math.PI * 2, rr = pf.r * k * rng.range(0.85, 1.05);
          let x = pf.x + Math.cos(a) * rr, z = pf.z + Math.sin(a) * rr, y = pf.y - pf.r * ys * rng.range(-0.5, 0.2);
          // a ragged hem: some strands short, some sweeping nearly to the ground
          const drop = Math.max(Wp.h * 0.8, (y - Wp.floor) * rng.range(0.3, 0.95));
          const m = Math.max(1, Math.round(drop / (Wp.h * 0.8)));
          const nrm = v3(Math.cos(a), rng.range(-0.04, 0.1), Math.sin(a)).normalize();
          for (let j = 0; j < m; j++) {
            const hh = Wp.h * rng.range(0.9, 1.12), ww = Wp.w * rng.range(0.8, 1.2), b = rng.range(0.92, 1.08);
            leafCard(mb, v3(x, y - hh / 2, z), nrm, rng.range(-0.05, 0.05), ww, hh, leafRect(cell()), c, sy, shade, [tint[0] * b, tint[1] * b, tint[2] * b], hang, rng.chance(0.5), rng.next());
            y -= hh * 0.8; x += Math.cos(a) * 0.04; z += Math.sin(a) * 0.04;
          }
        }
      }
    }
  }
  return mb;
}

/** A clump of arching cards from one root (ferns, leafy herbs): each card rises at an angle and bends outwards. */
export function fronds(o) {
  const rng = new Rng(o.seed * 131 + 7);
  const mb = new MeshBuilder();
  const rect = leafRect(o.cell);
  const [u0, v0, u1, v1] = rect;
  const phase = rng.next();
  for (let i = 0; i < o.n; i++) {
    const a = (i / o.n) * Math.PI * 2 + rng.range(-0.3, 0.3);
    const lift = rng.range(o.lift?.[0] ?? 0.45, o.lift?.[1] ?? 1.05);
    const L = o.len * rng.range(0.75, 1.1), w = L * (o.width ?? 0.42);
    const out = v3(Math.cos(a), 0, Math.sin(a)), side = v3(-out.z, 0, out.x);
    const root = v3(rng.range(-1, 1) * (o.spread ?? 0.05), 0, rng.range(-1, 1) * (o.spread ?? 0.05));
    const segs = 3, cr = rng.next();
    let prev = null;
    const b = rng.range(0.88, 1.1);
    for (let s = 0; s <= segs; s++) {
      const t = s / segs, el = lift - t * t * 1.2;
      const p = root.clone().addScaledVector(out, Math.cos(lift * 0.5 + t * 0.6) * L * t).addScaledVector(UP, Math.sin(el * 0.9 + 0.2) * L * t * 0.8);
      const nrm = UP.clone().multiplyScalar(0.8).addScaledVector(out, 0.5).normalize();
      const k = (0.55 + 0.45 * t) * b;
      const wn = [0, p.y * 0.3, t, phase + i * 0.07];
      const vv = v0 + (v1 - v0) * t;
      const ia = mb.vert(p.clone().addScaledVector(side, -w * 0.5 * (1 - t * 0.3)), nrm, u0, vv, [k, k, k], wn, cr);
      const ib = mb.vert(p.clone().addScaledVector(side, w * 0.5 * (1 - t * 0.3)), nrm, u1, vv, [k, k, k], wn, cr);
      if (prev) mb.quad(prev[0], prev[1], ib, ia);
      prev = [ia, ib];
    }
  }
  return buildLeafGeo(mb);
}

/** Cluster points (e.g. leaf positions from a skeleton) into puffs on a grid of `cell` (model units). */
export function puffsFromPoints(points, o) {
  const bins = new Map();
  for (const p of points) {
    const k = `${Math.floor(p.x / o.cell)},${Math.floor(p.y / o.cell)},${Math.floor(p.z / o.cell)}`;
    let b = bins.get(k);
    if (!b) bins.set(k, (b = []));
    b.push(p);
  }
  let puffs = [];
  for (const list of bins.values()) {
    const c = v3();
    for (const p of list) c.add(p);
    c.multiplyScalar(1 / list.length);
    let spread = 0;
    for (const p of list) spread = Math.max(spread, p.distanceTo(c));
    puffs.push({ x: c.x, y: c.y, z: c.z, r: Math.max(o.minR ?? o.cell * 0.45, Math.min(o.cell * 0.95, spread * 0.8 + o.cell * 0.35)) * (o.grow ?? 1), n: list.length });
  }
  puffs.sort((a, b) => b.n - a.n);
  if (o.max && puffs.length > o.max) puffs = puffs.slice(0, o.max);
  return puffs.map(({ n: _n, ...p }) => p);
}
