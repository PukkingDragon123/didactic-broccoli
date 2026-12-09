// The nature kit's grass field (ported from Hoot Hollow's src/world/grass.ts, itself Moleforge's forest grass): an
// instanced field of crossed pixel-art quads from one hand-pixelled atlas (src/nature/grassAtlas.js, 128 px cells,
// nearest-filtered: crisp high-res pixel art), chunked so off-screen parts are culled. It bends in the wind, parts
// round the player's feet, darkens towards the roots, glows when backlit by a low sun, follows the seasons
// (wildflowers go over and seed, leaves gather in the lawn in late autumn, korai-shiba goes straw in winter) and is
// lit by the game's own lights (a patched MeshLambertMaterial: sun shadows, the sky's hemisphere light, fog).
// Quality: the chunks hold a shuffled full-density field; each preset draws a share of it (q=verylow none) out to its
// own distance, thinning chunk by chunk with distance, where the blades sink into the ground instead of popping.
//
//   makeGrass(items, o) -> Group     items: [{ x, y, z, rot, size, cell, tint }], o: { chunk (m), name }
//   scatterGrass(o) -> items         fill an area: { x0, x1, z0, z1, density (clumps/m2), at(x, z) -> weight 0..1 |
//                                    { w, cell?, size?, y? }, cells: [[cell, weight]...], size: [min, max], seed, y }
import * as THREE from 'three';
import { FG, NCELL, CELL, FLOWERS, paintGrassAtlas } from './grassAtlas.js';
import { NATURE, onNature, state as ENV } from './env.js';

export { FG };

const SHARE = { verylow: 0, low: 0.35, medium: 0.7, high: 1, ultra: 1 };
const FAR = { verylow: 0, low: 18, medium: 30, high: 42, ultra: 55 };
const uFar = { value: 30 };
/** the 3D plants' hand-off distances (src/nature/plants.js): [tall ones, flowers]; their cards sink inside it */
export const uPlantNear = { value: new THREE.Vector2(0, 0) };

let tex = null;
function grassTexture() {
  if (tex) return tex;
  const pc = paintGrassAtlas(), w = pc.w, h = pc.h, src = pc.d, d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) d.set(src.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); // (v up)
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return (tex = t);
}

const BLOOM = FLOWERS.map((c) => `abs(cellI - ${c.toFixed(1)}) < 0.5`).join(' || ');
const IS = (cells) => cells.map((c) => `abs(iData.y - ${c.toFixed(1)}) < 0.5`).join(' || ');
const VERT_PARS = /* glsl */ `
attribute vec4 iPos;    // xyz, rotation
attribute vec3 iData;   // size, cell, tint
uniform float uTime, uFar, uBloom, uLitter;
uniform vec2 uGWind, uPlantNear;
uniform vec4 uPush[4];
varying float vGH;
varying float vGT;
varying vec3 vGW;
`;
const VERT_BEGIN = /* glsl */ `
  float gh = position.y;
  vec3 transformed = position * iData.x;
  float gc = cos(iPos.w), gs = sin(iPos.w);
  transformed.xz = mat2(gc, -gs, gs, gc) * transformed.xz;
  // sink into the ground towards the far edge of the field (no popping)
  float gd = distance(cameraPosition.xz, (modelMatrix * vec4(iPos.xyz, 1.0)).xz);
  float gk = 1.0 - smoothstep(uFar * 0.65, uFar, gd);
  // nearer in, the 3D plants (src/nature/plants.js) take over from the cattail, reed, foxtail and flower cards
  float pn = (${IS([FG.cattail, FG.reed, FG.foxtail])}) ? uPlantNear.x : (${IS(FLOWERS)}) ? uPlantNear.y : 0.0;
  if (pn > 0.0) gk *= smoothstep(pn - 1.0, pn, gd);
  transformed.y *= gk;
  transformed += iPos.xyz;
  // wind: travelling waves across the field, gusts
  float ph = dot(iPos.xz, uGWind) * 0.42 - uTime * 1.7;
  float gust = 0.55 + 0.45 * sin(dot(iPos.xz, vec2(0.07, 0.11)) - uTime * 0.6);
  float sway = (sin(ph) * 0.65 + sin(ph * 2.3 + iPos.x * 3.0) * 0.25 + 0.35) * gust;
  transformed.xz += uGWind * sway * gh * gh * iData.x * 0.22;
  transformed.y -= abs(sway) * gh * gh * iData.x * 0.05;
  // pushed aside round the player's feet
  for (int i = 0; i < 4; i++) {
    vec4 q = uPush[i];
    if (q.z <= 0.0) continue;
    vec2 d = iPos.xz - q.xy;
    float dist = length(d);
    float k = (1.0 - smoothstep(q.z * 0.3, q.z, dist)) * q.w * gh;
    vec2 dir = dist > 0.001 ? d / dist : vec2(0.0, 1.0);
    transformed.xz += dir * k * 0.4 * iData.x;
    transformed.y -= k * 0.35 * iData.x;
  }
  vGH = gh; vGT = iData.z;
  vGW = (modelMatrix * vec4(transformed, 1.0)).xyz;
`;
const UV = /* glsl */ `
  {
    // seasons: wildflowers go over (leaves, then seed) out of season; fallen leaves gather in the short grass
    float cellI = iData.y;
    float hb = fract(sin(dot(iPos.xz, vec2(12.9898, 78.233))) * 43758.5453);
    if ((${BLOOM}) && hb > uBloom) cellI = abs(cellI - ${FG.dandelion.toFixed(1)}) < 0.5 ? ${FG.clock.toFixed(1)} : hb > 0.8 ? ${FG.trefoil.toFixed(1)} : ${FG.mid.toFixed(1)};
    if (cellI < 1.5 && hb < uLitter * 0.45) cellI = ${FG.litter.toFixed(1)};
    vMapUv = vec2((cellI + clamp(uv.x, 0.5 / ${CELL.toFixed(1)}, 1.0 - 0.5 / ${CELL.toFixed(1)})) / ${NCELL.toFixed(1)}, clamp(uv.y, 0.0, 1.0 - 1.0 / ${CELL.toFixed(1)}));
  }
`;

let shared = null;
function grassMaterial() {
  if (shared) return shared;
  const m = new THREE.MeshLambertMaterial({ map: grassTexture(), alphaTest: 0.5, side: THREE.DoubleSide });
  m.name = 'nature-grass';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: NATURE.uTime, uGWind: NATURE.uGWind, uPush: NATURE.uPush, uBloom: NATURE.uBloom, uLitter: NATURE.uLitter, uFar, uPlantNear, uGTint: NATURE.uGTint, uWet: NATURE.uWet });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_PARS)
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n' + UV)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', VERT_BEGIN);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uGTint;\nuniform float uWet;\nvarying float vGH;\nvarying float vGT;\nvarying vec3 vGW;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        // sit into the ground: dark at the roots; white petals and seed heads soft rather than glaring
        diffuseColor.rgb *= mix(0.5, 1.0, smoothstep(0.0, 0.55, vGH)) * vGT * uGTint * (1.0 - uWet * 0.2);
        diffuseColor.rgb *= mix(1.0, 0.85, smoothstep(0.55, 0.85, dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))));`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        {
          // blades glow when the sun is behind them (shadowed like the rest: directLight is the last sun pass)
          float gBack = pow(max(dot(-geometryViewDir, directLight.direction), 0.0), 4.0);
          reflectedLight.directDiffuse += diffuseColor.rgb * directLight.color * gBack * (0.2 + vGH) * 0.7;
        }
        #endif`);
  };
  m.customProgramCacheKey = () => 'nature-grass';
  return (shared = m);
}

const P = [], U = [], I = [];
for (let q = 0; q < 2; q++) {
  const a = q * Math.PI / 2 + 0.3, cx = Math.cos(a) * 0.5, cz = Math.sin(a) * 0.5, o = P.length / 3;
  P.push(-cx, 0, -cz, cx, 0, cz, cx, 1, cz, -cx, 1, -cz);
  U.push(0, 0, 1, 0, 1, 1, 0, 1);
  I.push(o, o + 1, o + 2, o, o + 2, o + 3);
}

export const FIELDS = [];
/** An instanced field of crossed-quad clumps, chunked so off-screen parts are culled. */
export function makeGrass(items, { chunk = 8, name = 'nature-grass' } = {}) {
  const grp = new THREE.Group();
  grp.name = name;
  const mat = grassMaterial();
  const bins = new Map();
  for (const it of items) {
    const key = `${Math.floor(it.x / chunk)},${Math.floor(it.z / chunk)}`;
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key).push(it);
  }
  for (const [key, list] of bins) {
    // shuffle, so any share of the chunk is an even scatter
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(hash(i, list.length) * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(I);
    const n = list.length, pos = new Float32Array(n * 4), dat = new Float32Array(n * 3);
    const box = new THREE.Box3(), v = new THREE.Vector3();
    list.forEach((it, i) => {
      pos.set([it.x, it.y ?? 0, it.z, it.rot ?? 0], i * 4);
      dat.set([it.size, it.cell, it.tint ?? 1], i * 3);
      box.expandByPoint(v.set(it.x, it.y ?? 0, it.z));
    });
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(pos, 4));
    g.setAttribute('iData', new THREE.InstancedBufferAttribute(dat, 3));
    g.instanceCount = n;
    box.expandByScalar(0.8);
    g.boundingBox = box;
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true; m.castShadow = false;
    m.matrixAutoUpdate = false;
    m.userData.noRim = true;
    m.userData.full = n;
    m.userData.items = list; m.userData.key = key; // (in instance order: the 3D plants find their cards by these)
    m.name = name;
    grp.add(m);
  }
  FIELDS.push(grp);
  return grp;
}

// ------------------------------------------------------------------ scattering
function hash(a, b) { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }
function rngOf(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

/** Nothing roots on trodden dirt: bare(x, z) -> 0..1 is the ground's own path / earth mask. Flowers, seed heads and
 *  the stems that turn into 3D plants (src/nature/plants.js) stay where it is under `plant` (off the path and its
 *  frayed rim), plain grass cards where it is under `card` (they may lean in from the edge). Returns the survivors. */
const ROOTED = new Set([...FLOWERS, FG.cattail, FG.reed, FG.foxtail, FG.clock, FG.plantain, FG.horsetail, FG.susuki]);
export function clearBare(items, bare, plant = 0.3, card = 0.6) {
  return items.filter((it) => !(it.size > 0) || bare(it.x, it.z) < (ROOTED.has(it.cell) ? plant : card));
}

/** Keep clumps on the soil side of a kerb at x = edge (side +1: the soil is at x > edge; -1: at x < edge; only clumps
 *  within `near` of it): each card's crossed quads (half-width 0.5 size, turned by rot) must clear it, so a clump near
 *  the stone shrinks, or goes. */
export function clearKerb(items, edge, side, near = 2.5) {
  return items.filter((it) => {
    if (!(it.size > 0) || Math.abs(it.x - edge) > near) return true;
    const th = 0.3 - it.rot, reach = 0.5 * Math.max(Math.abs(Math.cos(th)), Math.abs(Math.sin(th)));
    const room = (it.x - edge) * side;
    if (room >= reach * it.size) return true;
    it.size = room / reach;
    return it.size >= 0.24;
  });
}

/** Fill an area with clumps (jittered grid, thinned by at(x, z)). */
export function scatterGrass(o) {
  const r = rngOf(o.seed ?? 1), out = [];
  const step = 1 / Math.sqrt(o.density ?? 30);
  const cells = o.cells ?? [[FG.short, 6], [FG.mid, 3], [FG.trefoil, 1]];
  const tot = cells.reduce((a, c) => a + c[1], 0);
  const pickCell = () => { let k = r() * tot; for (const [c, w] of cells) if ((k -= w) <= 0) return c; return cells[0][0]; };
  const [s0, s1] = o.size ?? [0.22, 0.34];
  for (let z = o.z0; z < o.z1; z += step) for (let x = o.x0; x < o.x1; x += step) {
    const px = x + (r() - 0.5) * step * 1.4, pz = z + (r() - 0.5) * step * 1.4;
    let w = o.at ? o.at(px, pz) : 1, cell = null, size = null, y = o.y ?? 0;
    if (w && typeof w === 'object') { cell = w.cell ?? null; size = w.size ?? null; y = w.y ?? y; w = w.w ?? 1; }
    if (!(w > 0) || r() > w) continue;
    out.push({ x: px, y, z: pz, rot: r() * Math.PI * 2, size: size ?? (s0 + (s1 - s0) * r()) * (0.75 + 0.25 * w), cell: cell ?? pickCell(), tint: 0.86 + r() * 0.24 });
  }
  return out;
}

// ------------------------------------------------------------------ quality and distance
let cullT = 0;
const _c = new THREE.Vector3();
onNature((game, dt, cam) => {
  if ((cullT -= dt) > 0 || !cam) return;
  cullT = 0.2;
  const q = ENV.quality, share = SHARE[q] ?? 0.7, far = FAR[q] ?? 30;
  uFar.value = far;
  for (let k = FIELDS.length - 1; k >= 0; k--) {
    const f = FIELDS[k];
    if (!f.parent) { FIELDS.splice(k, 1); continue; }
    for (const m of f.children) {
      const g = m.geometry, s = g.boundingSphere;
      _c.copy(s.center).applyMatrix4(m.matrixWorld);
      const d = _c.distanceTo(cam.position), near = share > 0 && d < far + s.radius;
      m.visible = near;
      // thinner with distance (the blades sink there anyway): full within 40% of the reach, down to 40% at its end
      const dk = Math.max(0.4, 1 - Math.max(0, d - s.radius * 0.5 - far * 0.4) / (far * 0.6) * 0.6);
      if (near) g.instanceCount = Math.max(1, Math.round(m.userData.full * share * dk));
    }
  }
});
