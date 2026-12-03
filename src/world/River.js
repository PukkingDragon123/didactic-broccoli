// NATURE PORT MAP (for the Hoot Hollow port: grass, trees, ground and water are to be swapped; layout and colliders
// stay as they are). Everything is built in buildRiver() into two groups: `view` ('river-view', seen from the lane
// through the underpass) and `deep` ('river-deep', shown once you are past x -24); inView(x, z) picks between them.
//   grass / ground  'river-ground' meshes, material `grass` (t.S('park_ground'), name 'rv_grass', + lawnShader()):
//                   the two valley strips (xsA: inner land to the near waterline, xsB: far waterline to x -128, with a
//                   rectangular hole PX0..PX1 x PZ0..PZ1 for the pond), and the pond's surround (that rectangle minus
//                   the POND outline). Heights: profile(x) / groundAt(x, z). Vertex colours = the low-frequency tint.
//   dirt            material `dirt` ('rv_dirt'): the levee path planes (x -46.78, in batches B / BD) and the pond's mud
//                   bank ring (batch PB, from the POND outline down to y -0.3)
//   trees           treeInstances(kind, view|deep, list) at the end of the trees section (`trees` is also returned);
//                   kinds keyaki / sakura / pine, the far bank's woods at x -78 .. -91
//   undergrowth     Leaves LV (view) / LD (deep), both named 'river-leaves' (grass, weeds, ferns, moss, bamboo);
//                   cattails: LpInstances 'rv_cattail' (`reeds`, `reedsV`) along both waterlines and round the pond
//   river water     'river-water' (material `waterM` = waterMaterial(riverTexture()), custom strip between XR and XR2
//                   at y R.YW with an aDepth attribute) + the glint plane (`glintM`, polygon-offset, in `view`);
//                   per-frame offsets and sky colours in update()
//   pond water      'river-pond' (material `pondM` = waterMaterial(...), waterSurface() over POND.pts at y -0.12,
//                   aDepth 0 at the shore .. 1 in the middle); lily pads 'river-lilies' sit at y -0.112 on top of it
//   pond edge       POND (exported: outline points, centre, extents); granite edging stones (LpInstances 'rock_zen'
//                   in `rocks` / `rocksV`); the bridge 'rv_bridge' + its giboshi ('river-giboshi') cross it at R.BZ
//   revetments      the kenchi slabs, coping and steps on both banks (batches B / BD, material m.kenchi / paving)
//
// The riverside past the west underpass (owner: "a riverside shrine, have more trees and nature"): part of the same
// sunlit world (one sky, clock and weather), reached on foot through the west underpass, which now comes out into the
// light instead of ending in a black panel (src/world/Town.js skips the panel for s < 0; src/world/tunnelDark.js lets
// the dark fall off from both mouths).
//
// Layout (world metres, x grows toward the lane; everything walkable is at y = 0 except the riverbank):
//   x ∈ [-37.05, -36]       the far end of the underpass: its own portal (the lane-side underpass_portal model, turned
//                           round) set 0.45 m proud of the embankment's riverside retaining wall (kenchi, face -36.6)
//   x ∈ [-45.2, -36.6]      the inner land: the tunnel road comes out onto a small asphalt apron at z ∈ [6, 13.2];
//                           the shrine precinct to the south (z ∈ [-19.5, 4]: torii, sandō, komainu, lanterns, the
//                           hall with its offering box and bell, the ema rack, the fortune stand and tying rack), the
//                           grove to the north (z ∈ [14, 37.5]: a pond with a red arched bridge, a bench, a hokora)
//   x ∈ [-48.6, -45.2]      the levee path (dote) along the top of the bank, sakura along its river side
//   x ∈ [-53.6, -48.6]      the grass bank down to the floodplain (y 0 -> -2), walkable (Player.groundAt)
//   x ∈ [-57.3, -53.6]      the floodplain (kasenjiki, y -2) with a gravel path and reeds; a stone revetment at -57.3
//   x ∈ [-69, -57.3]        the river (flowing water at y -2.55); the far bank mirrors this side up to x -77.4, with
//                           its own trees, fence and town beyond (not walkable)
//   z ∈ [-19.5, 37.5]       walkable; past both ends the levee path runs on into thickets (closed off with road
//                           barricades), the hidden ways in and out for passers-by (game.pedGates.west)
// exports: R (the layout), groundAt(x, z), buildRiver(game) -> { group, update(dt), spots, anchors, bounds... }
import * as THREE from 'three';
import { treeInstances, Leaves } from './foliage.js';
import { lpModel, LpInstances } from '../kit/place.js';
import { kitMat, lathe } from '../people/wornKit.js';
import { archPlace, archReady } from './archModels.js';
import { hasHD, hdMap } from '../gfx/hdtex.js';

export const R = {
  XP: -37.05, XK: -36.6, XDE: -45.2, XDW: -48.6, XS: -53.6, YK: -2.0, XR: -57.3, XR2: -69.0, YW: -2.55, XS2: -72.4, XT2: -77.4,
  Z0: -19.5, Z1: 37.5, TZ0: 6.6, TZ1: 12.6, TH: 3.4, YE: 4.25, WALK: 11.65,
  // the shrine (hall front faces north, toward the road)
  SX: -41.0, HALL: -13.4, HALLF: -8.2, TORII: 2.4,
  // the pond and its arched bridge (crossing east-west)
  PX0: -44.7, PX1: -39.3, PZ0: 17.0, PZ1: 27.2, // (PX / PZ: the cut in the lawn round the pond's outline, POND)
  BX0: -44.6, BX1: -39.4, BZ: 22.1, BW: 0.72, RISE: 0.62,
};
const ZA = -48, ZB = 68; // how far the valley is built along z (past the walkable part, for the view)
/** The pond's outline [[x, z], ...]: an irregular, natural shore (a rounded oblong with soft bays), centre and extents. */
export const POND = (() => {
  const c = [-42.0, 22.1], pts = [], N = 40, sp = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.8); // (a rounded oblong: full ends)
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const k = 1 + 0.08 * Math.sin(3 * a + 0.7) + 0.05 * Math.sin(5 * a + 2.1) + 0.025 * Math.sin(8 * a + 0.4);
    pts.push([c[0] + sp(Math.cos(a)) * 1.85 * k, c[1] + sp(Math.sin(a)) * 3.55 * k]);
  }
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
  return { pts, c, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
})();
const inPond = (x, z) => { let ins = false; const P = POND.pts; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins; } return ins; };

/** Ground height across the valley (constant along z). */
export function profile(x) {
  if (x >= R.XDW) return 0;
  if (x >= R.XS) return R.YK * ((R.XDW - x) / (R.XDW - R.XS));
  if (x >= R.XR) return R.YK;
  if (x > R.XR2) return R.YW - 0.7;
  if (x >= R.XS2) return R.YK;
  if (x >= R.XT2) return R.YK * ((x - R.XT2) / (R.XS2 - R.XT2));
  return 0;
}
/** Where feet stand at (x, z): the bank, the floodplain, the arched bridge over the pond. */
export function groundAt(x, z) {
  if (x > R.XK + 0.2) return 0;
  if (x >= R.BX0 && x <= R.BX1 && Math.abs(z - R.BZ) <= R.BW + 0.05) {
    const u = (x - (R.BX0 + R.BX1) / 2) / ((R.BX1 - R.BX0) / 2);
    return R.RISE * Math.max(0, 1 - u * u);
  }
  return profile(x);
}
/** Is (x, z) on the riverside (where you can stand)? */
export function inRiver(p) { return p.x < R.XP + 0.05 && p.x > R.XR && p.z > R.Z0 && p.z < R.Z1; }

const V = (x, z, y = 0) => new THREE.Vector3(x, y, z);
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function smoothNoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi;
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}
const _c = new THREE.Color();

// ------------------------------------------------------------------ painted water (pixel art, scrolled along the flow)
function riverTexture() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d');
  const P = ['#2e4a46', '#355450', '#3c5d57', '#46685f', '#527468', '#6a8a7c', '#8fae9e'];
  x.fillStyle = P[1]; x.fillRect(0, 0, S, S);
  let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  // long current bands along v (the flow), in 3 tones, each a run of short hard-edged strokes
  for (let i = 0; i < 900; i++) {
    const u = Math.floor(r() * S), v = Math.floor(r() * S), len = 20 + Math.floor(r() * 90), w = 2 + Math.floor(r() * 4);
    x.fillStyle = P[Math.floor(r() * 4)];
    for (let k = 0; k < len; k += 2) x.fillRect((u + Math.round(Math.sin((v + k) / 37) * 3) + S) % S, (v + k) % S, w, 2);
  }
  // ripple crests: short light dashes across the flow, darker troughs under them
  for (let i = 0; i < 520; i++) {
    const u = Math.floor(r() * S), v = Math.floor(r() * S), w = 6 + Math.floor(r() * 22);
    x.fillStyle = P[0]; x.fillRect(u, (v + 2) % S, w, 2);
    x.fillStyle = r() < 0.7 ? P[4] : P[5]; x.fillRect(u + 2, v, w - 4, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
  t.repeat.set(1 / 4, 1 / 4);
  return t;
}
function glintTexture() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d');
  let s = 11; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 260; i++) {
    const u = Math.floor(r() * S), v = Math.floor(r() * S), w = 4 + Math.floor(r() * 14);
    x.fillStyle = r() < 0.5 ? '#d8e8ec' : '#b0ccd0'; x.fillRect(u, v, w, 2);
    if (r() < 0.3) { x.fillStyle = '#f2f6f2'; x.fillRect(u + 2, v, Math.max(2, w >> 2), 2); }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.repeat.set(1 / 3, 1 / 3);
  return t;
}

// ------------------------------------------------------------------ shader patches (pixel-snapped, world-space)
const GLSL_NOISE = `
  float rvHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float rvNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(rvHash(i), rvHash(i + vec2(1.0, 0.0)), f.x), mix(rvHash(i + vec2(0.0, 1.0)), rvHash(i + vec2(1.0, 1.0)), f.x), f.y); }
  float rvBayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
  float rvBayer(vec2 p) { return rvBayer2(0.5 * p) * 0.25 + rvBayer2(p); } // 4 x 4 ordered dither, 0..1
`;
function worldVarying(sh) {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRvW;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvRvW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRvW;' + GLSL_NOISE);
}
/**
 * The riverside lawn: the HD grass (src/gfx/hdtex.js grassFloor, 256 px/m) with its 2 m repeat broken up (each texel
 * takes either the plain sample or one turned and rescaled, chosen by a coarse noise with a dithered edge, so no seam
 * lines up), toned down to a believable lawn, and varied in pixel-stepped patches: drier, yellower grass in the open,
 * darker lush clumps. Everything is decided per world texel, so it stays crisp.
 */
function lawnShader(m) {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => {
    base?.call(m, sh, r);
    worldVarying(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
      #ifdef USE_MAP
        vec2 wq = vRvW.xz, tx = floor(wq * 256.0);
        float dth = rvBayer(tx) - 0.5;
        vec4 sA = texture2D(map, vMapUv);
        vec4 sB = texture2D(map, mat2(0.8, -0.6, 0.6, 0.8) * wq * 0.37 + vec2(0.31, 0.57));
        vec4 sC = texture2D(map, mat2(-0.6, 0.8, -0.8, -0.6) * wq * 0.61 + vec2(0.73, 0.19));
        float n1 = rvNoise(wq * 0.45 + 3.1) + dth * 0.08, n2 = rvNoise(wq * 0.31 + 17.0) + dth * 0.08;
        vec3 c = n1 < 0.42 ? sB.rgb : n2 < 0.4 ? sC.rgb : sA.rgb;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, 0.5);
        float dry = floor(clamp((rvNoise(wq * 0.16 + 41.0) - 0.42) * 3.2, 0.0, 1.0) * 3.0 + dth * 0.9 + 0.5) / 3.0;
        c = mix(c, c * vec3(1.22, 1.06, 0.66), dry * 0.55);
        float lush = floor(clamp((rvNoise(wq * 0.9 + 5.0) - 0.55) * 4.0, 0.0, 1.0) * 2.0 + dth * 0.9 + 0.5) / 2.0;
        c *= 1.0 - 0.2 * lush;
        diffuseColor *= vec4(c, sA.a);
      #endif
    `);
  };
  m.customProgramCacheKey = () => (key ? key.call(m) : '') + '-rvlawn';
  m.needsUpdate = true;
}

/**
 * Water (the river and the pond): the painted ripples in two layers crossing at an angle and drifting at their own
 * speeds (the flow), a depth tint from the geometry's aDepth (0 at the bank: clear and brownish over the stones; 1: deep,
 * dark green), and the sky mirrored at glancing angles (the dome's own colours, set per frame by update()), darker where
 * the banks and their trees would mirror. Stepped and dithered per world texel, so it stays pixel art.
 */
function waterMaterial(map, { rep2 = 0.21, base = '#355450' } = {}) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.82, metalness: 0, envMapIntensity: 0.25, color: 0xffffff });
  const u = m.userData.water = {
    uSkyUp: { value: new THREE.Color(0x8fb4d8) }, uSkyHor: { value: new THREE.Color(0xdcdccc) }, uSkyK: { value: 0.9 },
    uOff2: { value: new THREE.Vector2() }, uRep2: { value: rep2 }, uBase: { value: new THREE.Color(base) },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    worldVarying(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aDepth; varying float vDepth;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvDepth = aDepth;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDepth; uniform vec3 uSkyUp, uSkyHor, uBase; uniform float uSkyK, uRep2; uniform vec2 uOff2;')
      .replace('#include <map_fragment>', `
        vec2 wq = vRvW.xz; float dth = rvBayer(floor(wq * 256.0)) - 0.5;
        vec3 w1 = texture2D(map, vMapUv).rgb;
        vec3 w2 = texture2D(map, mat2(0.96, -0.28, 0.28, 0.96) * wq * uRep2 + uOff2).rgb;
        vec3 wc = max(w1 + (w2 - uBase) * 0.8, vec3(0.0)); // both layers' crests and troughs
        float dpt = floor(clamp(vDepth, 0.0, 1.0) * 4.0 + dth + 0.5) / 4.0;
        wc *= mix(vec3(1.12, 1.04, 0.86), vec3(0.5, 0.6, 0.56), dpt);
        diffuseColor.rgb *= wc;
      `)
      .replace('#include <opaque_fragment>', `
        {
          vec3 vd = normalize(vRvW - cameraPosition);
          float cv = clamp(-vd.y, 0.0, 1.0);
          float fr = 0.08 + 0.62 * pow(1.0 - cv, 3.0);
          fr = floor(fr * 6.0 + dth + 0.5) / 6.0;
          vec3 sky = mix(uSkyHor, uSkyUp, clamp(cv * 2.2, 0.0, 1.0));
          float bank = floor(clamp(1.0 - vDepth * 2.2, 0.0, 1.0) * 3.0 + dth + 0.5) / 3.0; // the banks mirrored dark
          sky = mix(sky, sky * vec3(0.32, 0.38, 0.3), bank * 0.85);
          outgoingLight = mix(outgoingLight, sky * uSkyK, fr);
        }
        #include <opaque_fragment>
      `);
  };
  m.customProgramCacheKey = () => 'rv-water';
  return m;
}
/** A flat water surface at height y over the polygon rings (outer first): each ring [[x, z], ...] with its depth. */
function waterSurface(rings, depths, y, mat, uvK = 1) {
  const pos = [], uv = [], dep = [], idx = [], n = rings[0].length;
  rings.forEach((ring, r) => ring.forEach(([x, z]) => { pos.push(x, y, z); uv.push(x * uvK, z * uvK); dep.push(depths[r]); }));
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) {
    const a = r * n + i, b = r * n + (i + 1) % n, c = (r + 1) * n + i, d = (r + 1) * n + (i + 1) % n;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aDepth', new THREE.Float32BufferAttribute(dep, 1));
  g.setIndex(idx); g.computeVertexNormals();
  // (all faces up: flip any that the ring order turned over)
  const nrm = g.attributes.normal; let down = 0; for (let i = 0; i < nrm.count; i++) if (nrm.getY(i) < 0) down++;
  if (down > nrm.count / 2) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t2 = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t2; } g.computeVertexNormals(); }
  g.computeBoundingSphere();
  const me = new THREE.Mesh(g, mat); me.receiveShadow = true; me.matrixAutoUpdate = false;
  return me;
}

/** The pads' atlas (256 px, 2 x 2 tiles of 128 px at 256 px/m): three water-lily pads (fresh, older with
 *  yellowing, a reddish young one) and the flower's petal / stamen tile, hand-pixelled by rule: a ramp per pad,
 *  veins from the notch's centre, a darker lip, worn and chewed patches in clusters, never single-pixel noise. */
function lilyTexture() {
  const S = 256, T = 128, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d'), im = ctx.createImageData(S, S), d = im.data;
  const hsh = (x, y, k) => { let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vn = (x, y, k) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = hsh(xi, yi, k), b = hsh(xi + 1, yi, k), c = hsh(xi, yi + 1, k), e = hsh(xi + 1, yi + 1, k); return a + (b - a) * sx + (c - a) * sy + (a - b - c + e) * sx * sy; };
  const RAMPS = [
    [[36, 58, 30], [52, 80, 38], [70, 102, 46], [92, 124, 56], [120, 146, 70]],
    [[42, 60, 30], [62, 84, 38], [86, 108, 48], [110, 126, 58], [136, 142, 70]],
    [[60, 42, 34], [82, 62, 40], [96, 90, 46], [114, 112, 58], [140, 132, 72]],
  ];
  const put = (x, y, c) => { const i = (y * S + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; };
  for (let v = 0; v < 4; v++) {
    const ox = (v % 2) * T, oy = Math.floor(v / 2) * T;
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const px = (x + 0.5) / T * 2 - 1, py = (y + 0.5) / T * 2 - 1, r = Math.hypot(px, py), a = Math.atan2(py, px);
      if (v < 3) {
        const R = RAMPS[v];
        // body: a slow light-to-shade across the pad, clustered blotches, the veins and the lip
        let k = 2 + (vn(x / 18, y / 18, v + 3) - 0.5) * 2.4 + (px - py) * 0.35;
        const vein = Math.abs(Math.sin(a * 9 + 0.3 + vn(x / 30, y / 30, v) * 0.6));
        if (r > 0.12 && vein < 0.09 + r * 0.05) k += 1;
        else if (r > 0.12 && vein < 0.2 + r * 0.06) k -= 0.6;
        if (Math.abs(r - 0.04) < 0.035) k += 0.8; // (the stalk's point)
        if (r > 0.9) k -= 1.6; else if (r > 0.84) k -= 0.7;
        if (v === 1 && vn(x / 14, y / 14, 11) > 0.72) k += 0.8; // yellowing
        if (v === 2 && vn(x / 16, y / 16, 7) > 0.6) k -= 1.0; // the young pad's red blush
        let c = R[Math.max(0, Math.min(4, Math.round(k)))];
        if (vn(x / 9, y / 9, v * 5 + 2) > 0.8 && r > 0.5) c = R[0]; // chewed / rotting bits
        put(ox + x, oy + y, r <= 1.02 ? c : R[0]);
      } else {
        // the flower tile: the left half a petal (base pink to a white tip, a crease down it), the right half stamens
        let c;
        if (x < T / 2) {
          const u = y / T, w = Math.abs(x - T / 4) / (T / 4);
          let k = u * 3.2 + (vn(x / 6, y / 10, 21) - 0.5) * 0.9 - w * 0.6;
          if (w < 0.09 && u > 0.15) k -= 0.8;
          const P = [[176, 92, 120], [208, 128, 152], [228, 170, 186], [242, 214, 218], [250, 240, 236]];
          c = P[Math.max(0, Math.min(4, Math.round(k)))];
        } else {
          const k = vn(x / 5, y / 5, 31) * 3 + (y / T) * 0.8;
          const P = [[150, 104, 34], [204, 156, 46], [236, 196, 70], [250, 226, 120]];
          c = P[Math.max(0, Math.min(3, Math.floor(k)))];
        }
        put(ox + x, oy + y, c);
      }
    }
  }
  ctx.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
  return t;
}
/** Lily pads in three clusters on the pond (y just over the water) and a few flowers: one static mesh. */
function lilyPads(P, c, y = -0.112) {
  let s = 41; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const edgeD = (x, z) => { let m = 1e9; for (let i = 0, n = P.length; i < n; i++) { const [ax, az] = P[i], [bx, bz] = P[(i + 1) % n];
    const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); m = Math.min(m, Math.hypot(x - ax - t * dx, z - az - t * dz)); } return m; };
  const pos = [], uv = [], nrm = [], idx = [], pads = [];
  const vtx = (x, yy, z, u, v, nx = 0, ny = 1, nz = 0) => { pos.push(x, yy, z); uv.push(u, v); nrm.push(nx, ny, nz); return pos.length / 3 - 1; };
  // clusters: near the far end's bay, along the west side, by the near end
  for (const [cx, cz, n] of [[c[0] + 0.2, c[1] + 2.3, 6], [c[0] - 0.8, c[1] - 1.9, 4], [c[0] + 0.7, c[1] - 2.6, 3]]) {
    for (let i = 0, tries = 0; i < n && tries < 80; tries++) {
      const r = 0.17 + rnd() * 0.12, x = cx + (rnd() - 0.5) * 1.1, z = cz + (rnd() - 0.5) * 1.3;
      if (!inPond(x, z) || edgeD(x, z) < r + 0.2 || Math.abs(z - R.BZ) < R.BW + r + 0.15) continue;
      if (pads.some((p) => Math.hypot(p.x - x, p.z - z) < (p.r + r) * 0.92)) continue;
      pads.push({ x, z, r }); i++;
    }
  }
  pads.forEach((p, i) => {
    const v = i % 3, u0 = (v % 2) * 0.5, v0 = Math.floor(v / 2) * 0.5, notch = 0.34, rot = rnd() * 6.28, N = 18;
    const yy = y + i * 0.0012 + (pads.some((q, j) => j < i && Math.hypot(q.x - p.x, q.z - p.z) < q.r + p.r) ? 0.002 : 0);
    const ce = vtx(p.x, yy, p.z, u0 + 0.25, 1 - (v0 + 0.25));
    for (let k = 0; k <= N; k++) {
      const a = notch / 2 + (k / N) * (Math.PI * 2 - notch), ca = Math.cos(a), sa = Math.sin(a), wob = 1 + Math.sin(a * 3 + i) * 0.03;
      vtx(p.x + Math.cos(a + rot) * p.r * wob, yy + 0.006, p.z + Math.sin(a + rot) * p.r * wob, u0 + 0.25 + ca * 0.245, 1 - (v0 + 0.25 + sa * 0.245));
      if (k) idx.push(ce, ce + k + 1, ce + k);
    }
  });
  // flowers: two rings of cupped petals and the stamens, on a few pads' edges
  pads.filter((_, i) => i % 4 === 1).forEach((p, i) => {
    const fx = p.x + 0.04, fz = p.z - 0.05, fy = y + 0.03;
    for (const [ring, L, W, tilt, off] of [[0, 0.075, 0.034, 0.55, 0], [1, 0.058, 0.03, 1.05, 0.39]]) {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + off + i, ca = Math.cos(a), sa = Math.sin(a);
        const tx = ca * Math.cos(tilt), ty = Math.sin(tilt), tz = sa * Math.cos(tilt), wx = -sa * W / 2, wz = ca * W / 2;
        const r0 = ring ? 0.006 : 0.012, y0 = fy + ring * 0.006;
        const a0 = vtx(fx + ca * r0 - wx * 0.5, y0, fz + sa * r0 - wz * 0.5, 0.6, 0.49, -ty * ca, Math.cos(tilt), -ty * sa);
        const a1 = vtx(fx + ca * r0 + wx * 0.5, y0, fz + sa * r0 + wz * 0.5, 0.65, 0.49, -ty * ca, Math.cos(tilt), -ty * sa);
        const m0 = vtx(fx + ca * r0 + tx * L * 0.55 - wx, y0 + ty * L * 0.55, fz + sa * r0 + tz * L * 0.55 - wz, 0.51, 0.225, -ty * ca, Math.cos(tilt), -ty * sa);
        const m1 = vtx(fx + ca * r0 + tx * L * 0.55 + wx, y0 + ty * L * 0.55, fz + sa * r0 + tz * L * 0.55 + wz, 0.74, 0.225, -ty * ca, Math.cos(tilt), -ty * sa);
        const tp = vtx(fx + ca * r0 + tx * L, y0 + ty * L, fz + sa * r0 + tz * L, 0.625, 0.005, -ty * ca, Math.cos(tilt), -ty * sa);
        idx.push(a0, m0, a1, a1, m0, m1, m0, tp, m1);
      }
    }
    const N = 7, base = vtx(fx, fy + 0.016, fz, 0.875, 0.25);
    for (let k = 0; k <= N; k++) { const a = (k / N) * Math.PI * 2; vtx(fx + Math.cos(a) * 0.018, fy + 0.01, fz + Math.sin(a) * 0.018, 0.875 + Math.cos(a) * 0.1, 0.25 + Math.sin(a) * 0.1); if (k) idx.push(base, base + k + 1, base + k); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setIndex(idx); g.computeBoundingSphere();
  const mat = new THREE.MeshStandardMaterial({ map: lilyTexture(), roughness: 0.55, metalness: 0, side: THREE.DoubleSide });
  const me = new THREE.Mesh(g, mat); me.name = 'river-lilies'; me.receiveShadow = true; me.matrixAutoUpdate = false;
  return me;
}

// ------------------------------------------------------------------ the build
export function buildRiver(game) {
  const t = game.garage?.town;
  if (!t) return null;
  const root = new THREE.Group(); root.name = 'riverside';
  const view = new THREE.Group(); view.name = 'river-view'; // seen from the lane through the underpass
  const deep = new THREE.Group(); deep.name = 'river-deep'; // only once you're at the west end
  root.add(view, deep);
  game.scene.add(root);
  const m = t.m;
  const inView = (x, z) => z > -3 && z < 22 && x > -86;
  const into = (x, z) => (inView(x, z) ? view : deep);

  // ---------------- materials (the town's own: world-metre UVs, vertex tint)
  const grass = t.S('park_ground', 4, { roughness: 1, name: 'rv_grass' });
  if (hasHD('grassFloor')) { grass.map = hdMap('grassFloor'); grass.color.set(0xa4a88c); } else grass.color.set(0x8a9a64);
  lawnShader(grass);
  const dirt = t.S('park_ground', 4, { roughness: 1, name: 'rv_dirt' });
  const gravel = t.S('sand', 4, { roughness: 1, name: 'rv_gravel', color: 0xa8a49a });
  const paving = t.S('paving', 4, { roughness: 0.95, name: 'rv_paving', color: 0xb4b0a6 });
  const road = m.road;

  // ---------------- the valley: one ground strip across (inner land, bank, floodplain | far floodplain, bank, top)
  {
    // (columns and rows at the pond's edges: the inner land is cut open there for the water)
    const xsA = [R.XK, -38.5, R.PX1, -41, -43, R.PX0, R.XDE, -46.9, R.XDW, -49.85, -51.1, -52.35, R.XS, -55.4, R.XR];
    const xsB = [R.XR2, -70.7, R.XS2, -73.65, -74.9, -76.15, R.XT2, -79.5, -83, -88, -96, -110, -128]; // (on under the far woods and the town)
    const zs0 = []; for (let z = ZA; z <= ZB + 0.01; z += 2) zs0.push(z);
    const pond = (x, z) => x > R.PX0 && x < R.PX1 && z > R.PZ0 && z < R.PZ1;
    for (const xs of [xsA, xsB]) {
      const zs = xs === xsA ? [...zs0, R.PZ0, R.PZ1].sort((a, b) => a - b) : zs0;
      const pos = [], uv = [], col = [], idx = [];
      // across-the-slope distance for the v of the UVs (no stretching on the bank)
      const acc = [0]; for (let i = 1; i < xs.length; i++) acc.push(acc[i - 1] + Math.hypot(xs[i] - xs[i - 1], profile(xs[i]) - profile(xs[i - 1])));
      for (let j = 0; j < zs.length; j++) {
        for (let i = 0; i < xs.length; i++) {
          const x = xs[i], z = zs[j], y = profile(x);
          pos.push(x, y, z); uv.push(z, -acc[i]);
          // low-frequency tint so the grass never reads as one repeat; damper and darker toward the water
          const n = smoothNoise(x * 0.23, z * 0.19) * 0.7 + smoothNoise(x * 0.07 + 9, z * 0.05) * 0.3;
          const wet = Math.max(0, 1 - Math.abs(x - (xs === xsA ? R.XR : R.XR2)) / 3.5);
          const k = 0.86 + n * 0.26 - wet * 0.14;
          _c.setRGB(k * (0.96 + n * 0.08), k, k * (0.92 + (1 - n) * 0.1));
          col.push(_c.r, _c.g, _c.b);
        }
      }
      const W = xs.length;
      for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < W - 1; i++) {
        const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
        if (pond((xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2)) continue;
        idx.push(a, b, c, b, d, c); // (x falls along each row: this winding faces up)
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, grass); mesh.receiveShadow = true; mesh.name = 'river-ground'; mesh.matrixAutoUpdate = false;
      view.add(mesh);
    }
  }

  const B = t.batch(), BD = t.batch(); // view / deep batches
  const Bf = (z) => (z > -3 && z < 22 ? B : BD);
  // ---------------- the embankment's riverside face, the far portal and the bit of tunnel between
  for (const [za, zb] of [[ZA, R.TZ0 - 1.4], [R.TZ1 + 1.4, ZB]]) {
    B.box(m.kenchi, 1.0, R.YE - 0.25, zb - za, R.XK + 0.5, 0, (za + zb) / 2, { uv: [za * 0.37, 0], ao: 0.15 });
    B.box(m.found, 1.1, 0.25, zb - za, R.XK + 0.45, R.YE - 0.25, (za + zb) / 2, { uv: [za, 0] });
  }
  // the fence along the top of the embankment on this side too
  for (let z = ZA; z < ZB; z += 2.4) B.box(m.pv, 0.1, 1.25, 0.1, R.XK + 0.25, R.YE, z, { tint: 0x8a9a8a });
  for (const y of [0.45, 0.85, 1.2]) B.box(m.metal, 0.04, 0.04, ZB - ZA, R.XK + 0.25, R.YE + y, (ZA + ZB) / 2, { tint: 0x5a6a5a });
  const I = (k) => t.indoor(k);
  B.plane(road, 1.12, R.TZ1 - R.TZ0 + 0.4, -36.5, 0.001, (R.TZ0 + R.TZ1) / 2, { uv: [1.3, 0.2] });
  for (const z of [R.TZ0 - 0.3, R.TZ1 + 0.3]) B.box(I(m.brick), 0.6, R.TH, 0.6, -36.2, 0, z, { uv: [0.3, 0], ao: 0.25 });
  B.box(I(m.girder), 0.62, R.YE - R.TH - 0.3, R.TZ1 - R.TZ0 + 1.2, -36.3, R.TH, (R.TZ0 + R.TZ1) / 2, { k: 0.8 });
  B.box(I(m.found), 1.1, 0.2, R.TZ1 - R.WALK, -36.55, 0, (R.WALK + R.TZ1) / 2, { uv: [0, 0] });
  B.box(I(m.pv), 1.1, 0.21, 0.08, -36.55, 0, R.WALK + 0.04, { tint: 0xc8c4b8 });
  let portal = null;
  if (archReady('underpass_portal')) {
    const g = new THREE.Group();
    g.position.x = -62.6; // the lane-side model (x 25.55..26.16, facing -x) moved to the far mouth: face at -37.05
    portal = archPlace('underpass_portal', g, { cast: false });
    g.updateMatrixWorld(true); g.matrixAutoUpdate = false;
    view.add(g);
  }
  if (!portal) for (const [za, zb] of [[R.TZ0 - 1.45, R.TZ0], [R.TZ1, R.TZ1 + 1.45]]) {
    B.box(m.brick, 0.6, R.TH + 0.6, zb - za, -36.75, 0, (za + zb) / 2, { uv: [za, 0], ao: 0.2 });
    B.box(m.found, 0.66, 0.22, zb - za + 0.12, -36.75, R.TH + 0.6, (za + zb) / 2, { tint: 0xd0c8b8 });
  }

  // ---------------- grounds: the apron out of the tunnel, the levee path, the floodplain path, the precinct gravel
  B.plane(road, R.XP - R.XDE, 7.2, (R.XP + R.XDE) / 2, 0.006, 9.6, { uv: [0.4, 0.3], tint: 0xe8e4dc });
  B.box(m.found, R.XP - R.XDE, 0.12, 0.16, (R.XP + R.XDE) / 2, -0.06, 6.0, { tint: 0xc8c4b8 });
  B.box(m.found, R.XP - R.XDE, 0.12, 0.16, (R.XP + R.XDE) / 2, -0.06, 13.2, { tint: 0xc8c4b8 });
  // (the levee path runs right up to the precinct kerb: no thin strip of lawn between them)
  for (const [z0, z1] of [[ZA, 6.0], [13.2, ZB]]) Bf((z0 + z1) / 2).plane(dirt, 3.55, z1 - z0, -46.78, 0.008, (z0 + z1) / 2, { uv: [0.7, 0.2], tint: 0xd8ccb4 });
  B.plane(dirt, 3.55, 7.2, -46.78, 0.009, 9.6, { uv: [0.7, 0.2], tint: 0xc8bca4 });
  for (const [z0, z1] of [[ZA, -3], [-3, 22], [22, ZB]]) Bf((z0 + z1) / 2).plane(gravel, 1.4, z1 - z0, -55.0, R.YK + 0.008, (z0 + z1) / 2, { uv: [0.2, 0.6], tint: 0xc4bcae });
  // the precinct: raked gravel from the torii back to the hall, a stone-flag sandō down the middle
  BD.plane(gravel, R.XK - R.XDE - 0.4, 22.5, (R.XK + R.XDE) / 2 - 0.2, 0.007, -8.0, { uv: [0.3, 0.1] });
  for (let z = R.TORII + 0.4; z > R.HALLF + 0.2; z -= 0.92) BD.box(paving, 1.5, 0.05, 0.86, R.SX, -0.02, z, { uv: [z * 0.3, 0], tint: 0xd4d0c6 });
  // a low granite kerb round the precinct
  for (const [x0, x1, z0, z1] of [[R.XDE + 0.1, R.XDE + 0.3, -19.2, 3.2], [R.XDE + 0.1, -42.0, 3.0, 3.2], [-40.0, R.XK - 0.05, 3.0, 3.2]]) BD.box(paving, x1 - x0, 0.18, z1 - z0, (x0 + x1) / 2, 0, (z0 + z1) / 2, { uv: [z0 * 0.5, x0 * 0.5], tint: 0xc4c0b4 });
  // the revetments: kenchi-block slopes (about 42 degrees) from the floodplain down into the water on both banks, a
  // concrete coping along the top, a wet, greener band at the waterline, and concrete steps down to the water
  {
    const run = 1.0, drop = 0.9, th = 0.28, ang = Math.atan2(drop, run), len = Math.hypot(run, drop);
    const yWet = R.YW + 0.17, kWet = (R.YK - yWet) / drop; // (the dry part's share of the slope)
    for (const [x0, sd] of [[R.XR, -1], [R.XR2, 1]]) { // sd: the way down the slope (toward the river)
      const nx = -Math.sin(ang) * -sd, ny = Math.cos(ang); // the slab's outward normal
      const slab = (t0, t1, tint, z0, z1) => {
        const l = (t1 - t0) * len, mx = x0 + sd * run * (t0 + t1) / 2, my = R.YK - drop * (t0 + t1) / 2;
        Bf((z0 + z1) / 2).box(m.kenchi, l, th, z1 - z0, mx - nx * th / 2, my - ny * th / 2 - th / 2, (z0 + z1) / 2, { rz: -sd * ang, uv: [z0 * 0.37, 0], tint });
      };
      for (const [z0, z1] of [[ZA, -3], [-3, 22], [22, ZB]]) {
        slab(0, kWet, 0xd4d0c4, z0, z1);
        slab(kWet, 1.25, 0x7c8676, z0, z1); // (down under the water)
        Bf((z0 + z1) / 2).box(m.found, 0.36, 0.12, z1 - z0, x0 - sd * 0.16, R.YK - 0.06, (z0 + z1) / 2, { tint: 0xb4b0a4 });
      }
      // steps down to the water: three treads proud of the slope and a landing just above the waterline
      for (const zc of sd < 0 ? [-6.5, 27.5] : [3.0, 33.0]) {
        const BB = Bf(zc), W2 = 1.5;
        for (let i = 0; i < 3; i++) {
          const xa = x0 + sd * 0.3 * i, top = R.YK + 0.06 - i * 0.2;
          BB.box(paving, 0.3, top - (R.YW - 0.5), W2, xa + sd * 0.15, R.YW - 0.5, zc, { tint: 0xdcd8cc, uv: [zc, i * 0.2] });
        }
        BB.box(paving, 0.5, R.YW + 0.06 - (R.YW - 0.5), W2, x0 + sd * 1.15, R.YW - 0.5, zc, { tint: 0xa4a294 });
        for (const sz of [-1, 1]) BB.box(paving, 1.45, 0.1, 0.12, x0 + sd * 0.68, R.YK - 0.05 - 0.38, zc + sz * (W2 / 2 + 0.06), { rz: -sd * ang, tint: 0xd0ccc0 }); // the cheek walls
      }
    }
  }
  // the haiden's stone plinth (kidan), faced in fine granite: the imported hall's own plinth texture is too coarse at
  // the offering box (measured: x SX ± 1.894, z HALLF - 0.117 .. - 3.459, top 0.725; this sits 1 cm proud of it)
  BD.box(paving, 3.808, 0.733, 3.362, R.SX, 0, R.HALLF - 1.788, { uv: [0.37, 0.21], tint: 0xd6d0c4 });
  B.build(view); BD.build(deep);

  // ---------------- water: the river (scrolled along the flow) and the pond
  const wmap = riverTexture(), gmap = glintTexture();
  const waterM = waterMaterial(wmap);
  const glintM = new THREE.MeshStandardMaterial({ map: gmap, roughness: 0.8, alphaTest: 0.5, transparent: false, color: 0xffffff, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const wplane = (w, d, x, y, z, mat) => { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * d); const me = new THREE.Mesh(g, mat); me.position.set(x, y, z); me.updateMatrix(); me.matrixAutoUpdate = false; me.receiveShadow = true; return me; };
  const W = R.XR - R.XR2;
  {
    // columns across the river (depth: 0 at each revetment, deepest mid-channel), rows only at the ends
    const xs = [R.XR - 0.2, R.XR - 0.9, R.XR - 1.8, R.XR - 3.0, (R.XR + R.XR2) / 2, R.XR2 + 3.0, R.XR2 + 1.8, R.XR2 + 0.9, R.XR2 + 0.2];
    const za = ZA - 15, zb = ZB + 15, pos = [], uv = [], dep = [], idx = [];
    for (const z of [za, zb]) for (const x of xs) { const d = Math.min(x - R.XR2, R.XR - x); pos.push(x, R.YW, z); uv.push(x, z); dep.push(Math.min(1, Math.max(0, (d - 0.4) / 3.6))); }
    const n = xs.length;
    for (let i = 0; i < n - 1; i++) idx.push(i, i + 1, n + i, i + 1, n + i + 1, n + i);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aDepth', new THREE.Float32BufferAttribute(dep, 1));
    g.setIndex(idx); g.computeVertexNormals();
    if (g.attributes.normal.getY(0) < 0) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t2 = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t2; } g.computeVertexNormals(); }
    g.computeBoundingSphere();
    const me = new THREE.Mesh(g, waterM); me.receiveShadow = true; me.matrixAutoUpdate = false; me.name = 'river-water';
    view.add(me);
  }
  view.add(wplane(W + 0.2, ZB - ZA + 30, (R.XR + R.XR2) / 2, R.YW + 0.01, (ZA + ZB) / 2, glintM));
  // the pond: the lawn round the cut (with the outline as its hole), a muddy bank sloping in under the water, the water
  // with its own depth (shallow at the shore), lily pads and a few flowers; the stones and reeds go round it below
  const pondMap = riverTexture(); pondMap.repeat.set(1 / 3, 1 / 3);
  const pondM = waterMaterial(pondMap, { rep2: 0.27 });
  {
    const P = POND.pts, c = POND.c, PB = t.batch();
    // the lawn between the cut's rectangle and the shore (UVs and tint as the valley strip's, so it joins up)
    const sh = new THREE.Shape([[R.PX0, -R.PZ0], [R.PX1, -R.PZ0], [R.PX1, -R.PZ1], [R.PX0, -R.PZ1]].map(([x, y]) => new THREE.Vector2(x, y)));
    sh.holes.push(new THREE.Path(P.map(([x, z]) => new THREE.Vector2(x, -z))));
    const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position, uv = g.attributes.uv, col = [];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      uv.setXY(i, z, x - R.XK);
      const n = smoothNoise(x * 0.23, z * 0.19) * 0.7 + smoothNoise(x * 0.07 + 9, z * 0.05) * 0.3;
      const k = (0.86 + n * 0.26) * (inPond(x, z) ? 0.8 : 1);
      _c.setRGB(k * (0.96 + n * 0.08), k, k * (0.92 + (1 - n) * 0.1)); col.push(_c.r, _c.g, _c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals(); g.computeBoundingSphere();
    const lawn = new THREE.Mesh(g, grass); lawn.receiveShadow = true; lawn.matrixAutoUpdate = false; lawn.name = 'river-ground'; deep.add(lawn);
    // the bank: a ring of mud from the shore down under the water
    const inner = P.map(([x, z]) => { const dx = x - c[0], dz = z - c[1], l = Math.hypot(dx, dz); return [x - dx / l * 0.32, z - dz / l * 0.32]; });
    const bp = [], bi = [], bu = [];
    P.forEach(([x, z], i) => { bp.push(x, 0.005, z, inner[i][0], -0.3, inner[i][1]); bu.push(i * 0.4, 0, i * 0.4, 0.45); });
    for (let i = 0, n = P.length; i < n; i++) { const a = i * 2, b = ((i + 1) % n) * 2; bi.push(a, b, a + 1, b, b + 1, a + 1); }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(bu, 2));
    bg.setIndex(bi); bg.computeVertexNormals();
    if (bg.attributes.normal.getY(0) < 0) { const a = bg.index.array; for (let i = 0; i < a.length; i += 3) { const t2 = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t2; } bg.computeVertexNormals(); }
    PB.geo(dirt, bg, { tint: 0x7a6e5a });
    PB.build(deep);
    // the water: shore, a ring in, the middle
    const mid = P.map(([x, z]) => [c[0] + (x - c[0]) * 0.55, c[1] + (z - c[1]) * 0.55]), ctr = P.map(() => [c[0], c[1]]);
    const pw = waterSurface([P, mid, ctr], [0, 0.7, 1], -0.12, pondM); pw.name = 'river-pond'; deep.add(pw);
    deep.add(lilyPads(P, c));
  }

  // ---------------- the shrine and its things
  const S = {}; // anchors for the interactions and the people
  const deepAdd = (o) => { deep.add(o); return o; };
  S.hall = deepAdd(lpModel('rv_shrine', R.SX, 0, R.HALL, { ry: Math.PI, cast: false }));
  S.torii = deepAdd(lpModel('rv_torii', R.SX, 0, R.TORII, { ry: Math.PI / 2, cast: false }));
  S.saisen = V(R.SX, R.HALLF + 0.75); deepAdd(lpModel('rv_saisen', S.saisen.x, 0, S.saisen.z, { ry: 0, cast: false }));
  // the bell rope hangs from the eave beam over the steps (its underside measured at y 2.98, z HALLF - 0.2)
  S.bell = V(R.SX + 0.02, R.HALLF - 0.22); deepAdd(lpModel('rv_suzu', S.bell.x, 0.86, S.bell.z, { ry: 0, size: [0.26, 2.13, 0.26], fit: 'stretch', cast: false }));
  for (const sx of [-1, 1]) {
    const x = R.SX + sx * 1.9, z = -1.2;
    deepAdd(lpModel('rv_koma_base', x, 0, z, { ry: 0, cast: false }));
    const k = deepAdd(lpModel('rv_komainu', x, 0.795, z, { ry: -sx * 0.45, cast: false }));
    if (sx > 0) k.scale.x = -1; // the pair, mirrored
    deepAdd(lpModel('rv_lantern', R.SX + sx * 2.0, 0, -4.6, { ry: 0, cast: false }));
    deepAdd(lpModel('rv_lantern', R.SX + sx * 2.3, 0, 1.4, { ry: 0, cast: false }));
  }
  S.ema = V(-44.35, -5.0); deepAdd(lpModel('rv_ema_rack', S.ema.x, 0, S.ema.z, { ry: Math.PI / 2, cast: false }));
  S.omikuji = V(-37.55, -4.2); deepAdd(lpModel('rv_omikuji', S.omikuji.x, 0, S.omikuji.z, { ry: -Math.PI / 2, cast: false }));
  S.musubi = V(-37.6, -1.2); deepAdd(lpModel('rv_musubi', S.musubi.x, 0, S.musubi.z, { ry: -Math.PI / 2, cast: false }));
  // the hokora in the grove, a jizō by the levee steps, the bench under the cherry, the bridge over the pond
  S.hokora = V(-43.9, 33.6); deepAdd(lpModel('rv_hokora', S.hokora.x, 0, S.hokora.z, { ry: Math.PI / 2, cast: false }));
  deepAdd(lpModel('jizo_shrine', -38.2, 0, 34.6, { ry: -Math.PI / 2, cast: false }));
  S.bench = V(-45.75, 18.6); deepAdd(lpModel('bench_jp', S.bench.x, 0, S.bench.z, { ry: -Math.PI / 2, cast: false }));
  view.add(lpModel('bench_jp', -45.75, 0, -0.6, { ry: -Math.PI / 2, cast: false }));
  S.bridge = deepAdd(lpModel('rv_bridge', (R.BX0 + R.BX1) / 2, 0, R.BZ, { ry: 0, cast: false }));
  // giboshi: cast-bronze onion caps on the bridge's ten posts (post tops measured on rv_bridge, in its own frame),
  // dark bronze with verdigris run down from the bulbs and the bulbs rubbed bright where hands go
  {
    const BR = [[58, 44, 30], [80, 62, 40], [106, 82, 50], [138, 106, 62], [176, 140, 84]], VG = [[64, 102, 86], [88, 132, 110], [122, 160, 132]];
    const gm = kitMat('rv-giboshi', 256, 128, (u, v) => {
      const a = u * Math.PI * 2, st = 0.5 + 0.22 * Math.sin(7 * a + 1.3) + 0.16 * Math.sin(13 * a + 0.4) + 0.1 * Math.sin(23 * a + 2.1);
      const bulb = v > 0.4 && v < 0.66, rub = bulb && Math.sin(a * 2 + 0.6) > 0.35;
      let k = 1.6 + (v > 0.12 && v < 0.2 ? 1.2 : 0) + (bulb ? 0.9 : 0) + (v > 0.85 ? 1 : 0) + (smoothNoise(u * 70, v * 30) - 0.5) * 0.8 + (rub ? 1.2 : 0);
      const green = st * (1.15 - v) + (smoothNoise(u * 48 + 3, v * 14) - 0.5) * 0.35;
      if (!rub && green > 0.62) return VG[Math.min(2, Math.floor((green - 0.62) * 9))];
      return BR[Math.max(0, Math.min(4, Math.round(k)))];
    }, { rough: 0.5, metal: 0.35 });
    const prof = [[0.128, -0.05], [0.132, -0.035], [0.132, -0.01], [0.124, 0], [0.135, 0.012], [0.118, 0.028], [0.085, 0.04], [0.092, 0.055], [0.125, 0.09],
      [0.142, 0.125], [0.138, 0.155], [0.115, 0.19], [0.08, 0.22], [0.045, 0.245], [0.022, 0.265], [0.012, 0.29], [0.007, 0.315], [0, 0.335]];
    const geo = lathe(prof, gm, { N: 16, key: 'rv-giboshi' }).geometry;
    const posts = [[-2.517, 1.271], [-1.423, 1.573], [-0.004, 1.9], [1.485, 1.573], [2.517, 1.272]];
    const im = new THREE.InstancedMesh(geo, gm, posts.length * 2), m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    posts.forEach(([px, py], i) => [-0.897, 0.897].forEach((pz, j) => im.setMatrixAt(i * 2 + j, m4.compose(V((R.BX0 + R.BX1) / 2 + px, R.BZ + pz, py), qq.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i + j * 2.1), one))));
    im.computeBoundingSphere(); im.matrixAutoUpdate = false; im.name = 'river-giboshi'; im.castShadow = false; im.receiveShadow = true;
    deep.add(im);
  }
  // bamboo fence behind the precinct and along the grove's lane side, a notice rope at both ends of the levee path
  const fence = new LpInstances();
  for (let z = -18.8; z < -3; z += 1.45) fence.add('bamboo_fence', R.XK - 0.35, 0, z, { ry: Math.PI / 2 });
  for (let x = -44.4; x < -37.2; x += 1.45) fence.add('bamboo_fence', x, 0, -19.3, { ry: 0 });
  for (let z = 14.6; z < 37; z += 1.45) fence.add('bamboo_fence', R.XK - 0.35, 0, z, { ry: Math.PI / 2 });
  // the levee path is closed off past both ends of the riverside (levee works): road barricades across it, a gap at
  // its inner edge that the riverside's people and passers-by use (src/plugins/river.js pedGates)
  for (const z of [R.Z0 - 0.45, R.Z1 + 0.55]) for (const x of [-48.0, -46.75]) fence.add('barricade', x, 0, z, { ry: z > 0 ? Math.PI : 0 });
  fence.build(deep);
  // stones: granite edging round the pond (Poly Haven's stone_01, toned grey), weathered garden stones in the precinct and
  // a few mossy groups (rock_moss_set_01) in its corners
  const rocks = new LpInstances(), rocksV = new LpInstances();
  let rs = 3;
  const rr = () => { rs = (rs * 16807) % 2147483647; return rs / 2147483647; };
  const GRANITE = new THREE.Color().setRGB(0.47, 0.9, 1.42); // (linear: turns stone_01's red sandstone (~0.22, 0.11, 0.06) to a grey granite)
  const zen = (x, y, z, s) => (inView(x, z) ? rocksV : rocks).add('rock_zen', x, y, z, { ry: rr() * 6.28, s, color: GRANITE });
  // the pond's edging: a ring of stones bedded half into the bank, long side along the shore, a few big ones in the bays
  {
    const P = POND.pts, n = P.length;
    for (let i = 0; i < n; i++) {
      const [ax, az] = P[i], [bx, bz] = P[(i + 1) % n], L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L;
      for (let d = 0; d < L; d += 0.27 + rr() * 0.08) {
        const x = ax + tx * d + tz * 0.03, z = az + tz * d - tx * 0.03; // (nudged out of the water: for this ring's winding (tz, -tx) points away from the middle)
        if (Math.abs(z - R.BZ) < R.BW + 0.25) continue;
        const sc = 0.13 + rr() * 0.08;
        (inView(x, z) ? rocksV : rocks).add('rock_zen', x, -0.055 - rr() * 0.04, z, { ry: Math.atan2(-tz, tx) + (rr() - 0.5) * 0.5, s: [sc * (0.9 + rr() * 0.3), sc * (0.8 + rr() * 0.4), sc], color: GRANITE });
      }
    }
    for (const j of [2, 11, 19, 26, 34]) { const [px, pz] = P[j], dx = px - POND.c[0], dz = pz - POND.c[1], l = Math.hypot(dx, dz); zen(px + dx / l * 0.28, -0.1, pz + dz / l * 0.28, 0.3 + rr() * 0.1); }
  }
  for (const [x, z, s] of [[-44.2, -16.8, 1.2], [-43.4, -17.6, 0.8], [-38.0, -17.9, 1.0], [-44.6, 2.2, 0.7], [-38.2, 13.9, 0.9], [-44.0, 35.6, 1.1]]) zen(x, -0.08, z, s * 0.42);
  for (const [x, z, s] of [[-43.6, -16.9, 0.7], [-38.6, -17.2, 0.6], [-44.2, 34.8, 0.6]]) rocks.add('rock_moss', x, -0.04, z, { ry: rr() * 6.28, s });
  rocks.build(deep); rocksV.build(view);

  // ---------------- trees: sakura along the levee, pines and zelkovas round the shrine, the grove, the far bank
  const trees = { keyaki: [[], []], sakura: [[], []], pine: [[], []] };
  const tree = (kind, x, z, s = 1, ry = rr() * 6.28) => trees[kind][inView(x, z) ? 0 : 1].push({ x, y: groundAt(x, z) - 0.05, z, ry, s });
  for (const z of [-17, -9.5, -2, 15.5, 23, 30.5, 38.5, 46, -25, -32]) tree('sakura', -49.3 + (rr() - 0.5) * 0.4, z, 0.78 + rr() * 0.2);
  tree('pine', -44.3, -11.8, 1.15); tree('pine', -37.9, -15.6, 1.05); tree('pine', -44.4, -0.8, 0.9); tree('pine', -37.6, 2.0, 0.85);
  tree('keyaki', -38.4, -9.4, 0.95); tree('keyaki', -43.9, -17.6, 1.05);
  tree('keyaki', -44.0, 16.2, 0.9); tree('sakura', -38.6, 17.0, 0.85); tree('sakura', -38.9, 29.0, 0.8); tree('pine', -41.2, 35.9, 1.0); tree('keyaki', -38.4, 24.0, 0.75);
  tree('pine', -55.8, -14, 0.8); tree('pine', -56.0, 30, 0.75); tree('sakura', -55.6, 8.5, 0.7);
  // the closures: thick stands of trees across both ends of the walkable part
  for (const [z, d] of [[-22.5, -1], [40.5, 1]]) for (let x = -38.5; x > -57; x -= 2.6 + rr() * 1.5) { if (x < -44.6 && x > -49.0) continue; // (the levee path runs on through)
    tree(rr() < 0.5 ? 'keyaki' : 'pine', x, z + d * rr() * 3, 0.8 + rr() * 0.35); if (rr() < 0.6) tree('pine', x - 1.2, z + d * (2.5 + rr() * 3), 0.7 + rr() * 0.3); }
  for (let z = ZA + 3; z < ZB; z += 6 + rr() * 3) { tree('sakura', -78.2 + (rr() - 0.5) * 0.6, z, 0.75 + rr() * 0.2); if (rr() < 0.7) tree(rr() < 0.5 ? 'keyaki' : 'pine', -82 - rr() * 3, z + 2, 0.8 + rr() * 0.4); }
  // the far bank's own woods: two staggered rows of big zelkovas and pines along the top, the town behind them
  for (let z = ZA + 1, i = 0; z < ZB + 4; z += 3.4 + rr() * 1.6, i++) {
    tree(rr() < 0.65 ? 'keyaki' : 'pine', -84.5 - rr() * 1.5, z, 1.25 + rr() * 0.35);
    tree(rr() < 0.55 ? 'keyaki' : 'pine', -89 - rr() * 2, z + 1.8, 1.35 + rr() * 0.4);
  }
  for (const kind of Object.keys(trees)) { treeInstances(kind, view, trees[kind][0], { cast: false }); treeInstances(kind, deep, trees[kind][1], { cast: false }); }

  // ---------------- ground cover: long grass and reeds by the water, weeds on the bank, wild flowers, moss and ferns
  const LV = new Leaves(17), LD = new Leaves(23);
  const L = (x, z) => (inView(x, z) ? LV : LD);
  for (let z = ZA + 1; z < ZB; z += 0.9 + rr() * 0.8) {
    // reeds along both waterlines
    for (const [x0, side] of [[R.XR + 0.25, 1], [R.XR2 - 0.25, -1]]) {
      const x = x0 + side * rr() * 1.0;
      L(x, z).bush(null, [x, R.YK + 0.45, z], [0.32, 0.5, 0.45], { kind: 'grass', mix: ['weeds', 0.2], size: 0.48, density: 1.3, seed: z * 3 + x });
    }
    // long grass tufts down the bank and over the floodplain (not on the paths)
    const xb = R.XS + rr() * (R.XDW - R.XS - 0.2);
    L(xb, z).bush(null, [xb, groundAt(xb, z) + 0.16, z + rr()], [0.4, 0.2, 0.5], { kind: 'grass', mix: ['weeds', 0.35], size: 0.34, density: 1.0, seed: z * 7 });
    if (rr() < 0.55) { const xf = R.XR + 0.9 + rr() * 1.3; L(xf, z).bush(null, [xf, R.YK + 0.14, z], [0.45, 0.16, 0.4], { kind: 'weeds', mix: ['grass', 0.5], size: 0.3, density: 0.9, seed: z * 11 }); }
    if (rr() < 0.22) { const xw = R.XS + 0.4 + rr() * 4.0; L(xw, z).bush(null, [xw, groundAt(xw, z) + 0.1, z], [0.25, 0.1, 0.25], { kind: 'pansy', mix: ['weeds', 0.4], size: 0.2, density: 1.0, seed: z * 13 }); }
    // the far bank
    const xo = R.XT2 + rr() * (R.XS2 - R.XT2);
    L(xo, z).bush(null, [xo, groundAt(xo, z) + 0.16, z], [0.5, 0.2, 0.6], { kind: 'grass', mix: ['weeds', 0.4], size: 0.36, density: 0.9, seed: z * 5 });
  }
  // the inner land: weeds along the kenchi wall and the fence, moss and ferns behind the hall, grass round the pond
  for (let z = -18.5; z < 36; z += 1.4 + rr()) { if (z > 5.5 && z < 13.6) continue; const x = R.XK - 0.3 - rr() * 0.5; L(x, z).bush(null, [x, 0.14, z], [0.35, 0.16, 0.5], { kind: 'weeds', mix: ['grass', 0.4], size: 0.3, density: 1.0, seed: z * 17 }); }
  for (let i = 0; i < 26; i++) { const x = -44.6 + rr() * 7.2, z = -19 + rr() * 3.6; LD.bush(null, [x, 0.08, z], [0.45, 0.1, 0.4], { kind: rr() < 0.5 ? 'fern' : 'moss', mix: ['moss', 0.3], size: 0.3, density: 1.0, seed: i * 19 }); }
  POND.pts.forEach(([px, pz], i) => { if (i % 2 || Math.abs(pz - R.BZ) < 1.4) return; const dx = px - POND.c[0], dz = pz - POND.c[1], l = Math.hypot(dx, dz), o = 0.75 + rr() * 0.4, x = px + dx / l * o, z = pz + dz / l * o; LD.bush(null, [x, 0.14, z], [0.32, 0.17, 0.32], { kind: 'grass', mix: ['fern', 0.3], size: 0.34, density: 1.1, seed: i * 23 }); });
  for (let i = 0; i < 40; i++) { const x = -44.8 + rr() * 7.6, z = 14.2 + rr() * 22.8; if (x > POND.x0 - 0.9 && x < POND.x1 + 0.9 && z > POND.z0 - 0.9 && z < POND.z1 + 0.9) continue; LD.bush(null, [x, 0.1, z], [0.3, 0.12, 0.3], { kind: rr() < 0.3 ? 'pansy' : rr() < 0.5 ? 'moss' : 'weeds', size: 0.26, density: 1.0, seed: i * 29 }); }
  // bamboo thickets closing both ends
  for (const z of [-21.5, 39.6]) for (let x = -38; x > -51; x -= 1.9) if (x > -44.6 || x < -49.0) LD.bush(null, [x, 1.6, z + (rr() - 0.5)], [1.1, 1.8, 0.9], { kind: 'bamboo', mix: ['keyaki', 0.2], size: 0.55, density: 0.9, seed: x * 31 + z });
  LV.build(view, { name: 'river-leaves' }); LD.build(deep, { name: 'river-leaves' });
  // cattails in clumps at the water's edge
  const reeds = new LpInstances(), reedsV = new LpInstances();
  for (let z = ZA + 2; z < ZB; z += 1.4 + rr() * 2.2) for (const x0 of [R.XR + 0.3, R.XR2 - 0.3]) if (rr() < 0.6) (inView(x0, z) ? reedsV : reeds).add('rv_cattail', x0 + (rr() - 0.5) * 0.4, R.YK, z, { ry: rr() * 6.28, s: 0.8 + rr() * 0.45 });
  for (const j of [3, 9, 15, 22, 29, 33]) { const [px, pz] = POND.pts[j]; if (Math.abs(pz - R.BZ) < R.BW + 0.6) continue;
    const dx = px - POND.c[0], dz = pz - POND.c[1], l = Math.hypot(dx, dz);
    for (let k = 0; k < 3; k++) reeds.add('rv_cattail', px - dx / l * (0.12 + rr() * 0.2) + (rr() - 0.5) * 0.3, -0.12, pz - dz / l * 0.1 + (rr() - 0.5) * 0.45, { ry: rr() * 6.28, s: 0.7 + rr() * 0.35 }); }
  reeds.build(deep); reedsV.build(view);

  // ---------------- the town across the river: the skyline's own buildings, low behind the far bank's woods (only
  // their tops show over the trees, as from a real riverbank)
  const lots = [];
  for (let z = -40, i = 0; z < 70; z += 9 + hash(i, 3) * 6, i++) lots.push({ x: -108 - hash(i, 5) * 14, z, ry: Math.PI / 2 + (hash(i, 7) - 0.5) * 0.2, k: Math.floor(hash(i, 9) * 4) % 4, sx: 0.8 + hash(i, 11) * 0.6, sy: 0.4 + hash(i, 13) * 0.35 });
  const kinds = ['sky_mansion', 'sky_office', 'sky_shops', 'sky_works'];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  kinds.forEach((id, k) => {
    const src = t.group.children.find((o) => o.isInstancedMesh && o.name === 'skyline:' + id);
    const L2 = lots.filter((l) => l.k === k);
    if (!src || !L2.length) return;
    const im = new THREE.InstancedMesh(src.geometry, src.material, L2.length);
    L2.forEach((l, i) => im.setMatrixAt(i, m4.compose(V(l.x, l.z, -4.5), q.setFromAxisAngle(up, l.ry), new THREE.Vector3(l.sx, l.sy, 1)))); // (sunk: only the upper floors show, over the woods)
    im.computeBoundingSphere(); im.matrixAutoUpdate = false; im.name = 'river-skyline:' + id;
    view.add(im);
  });

  // ---------------- bounds: the old lane end goes, the riverside's edges come in
  const P = game.player, obs = [];
  const ob = (a, b, c, d) => obs.push(P.addObstacle(Math.min(a, b), Math.max(a, b), Math.min(c, d), Math.max(c, d), 'river'));
  for (const o of P.obstacles.slice()) if (o.minX <= -89 && Math.abs(o.maxX + 28.5) < 0.01) P.removeObstacle(o); // (the lane's west end wall)
  ob(-36.6, -29.5, -60, R.TZ0); ob(-36.6, -29.5, R.TZ1, 60); // the underpass walls, all the way through
  ob(R.XP, -36.6, 5.0, R.TZ0); ob(R.XP, -36.6, R.TZ1, 14.2); // the far portal's abutments
  ob(-35.95, -29.5, R.WALK, R.WALK + 0.12); // the walkway rail
  ob(-90, R.XR + 0.05, -60, 80); // the river
  ob(-90, -36.6, -60, R.Z0); ob(-90, -36.6, R.Z1, 80); // the thickets at both ends
  // the shrine and its things
  ob(R.SX - 2.85, R.SX + 2.85, R.HALL - 5.3, R.HALLF - 0.1);
  for (const sx of [-1, 1]) {
    ob(R.SX + sx * 1.55 - 0.16, R.SX + sx * 1.55 + 0.16, R.TORII - 0.16, R.TORII + 0.16); // torii posts
    ob(R.SX + sx * 1.9 - 0.33, R.SX + sx * 1.9 + 0.33, -1.53, -0.87); // komainu
    for (const [lx, lz] of [[R.SX + sx * 2.0, -4.6], [R.SX + sx * 2.3, 1.4]]) ob(lx - 0.3, lx + 0.3, lz - 0.3, lz + 0.3);
  }
  ob(S.saisen.x - 0.47, S.saisen.x + 0.47, S.saisen.z - 0.27, S.saisen.z + 0.27);
  ob(S.ema.x - 0.28, S.ema.x + 0.28, S.ema.z - 1.02, S.ema.z + 1.02);
  ob(S.omikuji.x - 0.24, S.omikuji.x + 0.24, S.omikuji.z - 0.33, S.omikuji.z + 0.33);
  ob(S.musubi.x - 0.18, S.musubi.x + 0.18, S.musubi.z - 0.92, S.musubi.z + 0.92);
  ob(-36.6 - 0.5, -36.6, -19.2, -3.0); ob(-36.6 - 0.5, -36.6, 14.4, 37.5); // bamboo fences
  ob(-44.8, -37.0, R.Z0, R.Z0 + 0.25);
  ob(S.hokora.x - 0.55, S.hokora.x + 0.55, S.hokora.z - 0.6, S.hokora.z + 0.6);
  ob(-38.75, -37.0, 33.8, 35.5);
  // the pond, crossed by the bridge (its rails keep you on it)
  ob(POND.x0 + 0.15, POND.x1 - 0.15, POND.z0 + 0.15, R.BZ - R.BW - 0.02); ob(POND.x0 + 0.15, POND.x1 - 0.15, R.BZ + R.BW + 0.02, POND.z1 - 0.15);
  ob(R.BX0 + 0.5, R.BX1 - 0.5, R.BZ - R.BW - 0.1, R.BZ - R.BW); ob(R.BX0 + 0.5, R.BX1 - 0.5, R.BZ + R.BW, R.BZ + R.BW + 0.1);
  // tree trunks
  for (const k of Object.keys(trees)) for (const L3 of trees[k]) for (const tr of L3) if (tr.z > R.Z0 - 0.5 && tr.z < R.Z1 + 0.5 && tr.x > R.XR) ob(tr.x - 0.22 * tr.s, tr.x + 0.22 * tr.s, tr.z - 0.22 * tr.s, tr.z + 0.22 * tr.s);
  // thrown things: the old wall across the west end goes, a floor for the riverside, the bank as a slope
  const ph = game.physics, cols = [];
  if (ph) {
    for (const c of ph.colliders.slice()) if (Math.abs(c.center?.x + 28.8) < 0.05 && Math.abs(c.center?.z - 9.6) < 0.05) ph.removeCollider(c);
    cols.push(ph.addBox({ center: new THREE.Vector3(-42.2, -0.5, 9), half: new THREE.Vector3(6.4, 0.5, 32), material: 'concrete' }));
    const ang = Math.atan2(-R.YK, R.XDW - R.XS), len = Math.hypot(R.XDW - R.XS, R.YK);
    cols.push(ph.addBox({ center: new THREE.Vector3((R.XDW + R.XS) / 2 + Math.sin(ang) * 0.5, R.YK / 2 - Math.cos(ang) * 0.5, 9), half: new THREE.Vector3(len / 2, 0.5, 32), quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), ang), material: 'grass' }));
    cols.push(ph.addBox({ center: new THREE.Vector3((R.XS + R.XR) / 2, R.YK - 0.5, 9), half: new THREE.Vector3((R.XS - R.XR) / 2, 0.5, 32), material: 'grass' }));
    cols.push(ph.addBox({ center: new THREE.Vector3(R.XR - 0.3, R.YK + 1, 9), half: new THREE.Vector3(0.3, 3, 32), material: 'concrete' }));
    for (const z of [R.Z0 - 0.3, R.Z1 + 0.3]) cols.push(ph.addBox({ center: new THREE.Vector3(-47, 0, z), half: new THREE.Vector3(10.5, 3, 0.3), material: 'wood' }));
  }

  // ---------------- per frame: the flow, and only what you can see
  let flow = 0;
  const update = (dt, cam) => {
    flow += dt;
    wmap.offset.set(Math.sin(flow * 0.13) * 0.02, -flow * 0.055);
    gmap.offset.set(Math.sin(flow * 0.31) * 0.03, -flow * 0.12);
    pondM.map.offset.set(Math.sin(flow * 0.05) * 0.03, flow * 0.004);
    waterM.userData.water.uOff2.value.set(Math.sin(flow * 0.07) * 0.05, -flow * 0.034);
    pondM.userData.water.uOff2.value.set(flow * 0.003, Math.cos(flow * 0.04) * 0.04);
    const su = t.skyMat?.uniforms;
    if (su) for (const wm of [waterM, pondM]) { wm.userData.water.uSkyUp.value.copy(su.uUp.value); wm.userData.water.uSkyHor.value.copy(su.uHor.value).lerp(su.uMid.value, 0.4); wm.userData.water.uSkyK.value = 0.9 * (1 - 0.45 * (su.uNight?.value ?? 0)); }
    const x = cam?.position.x ?? 0;
    deep.visible = x < -24;
  };
  update(0, game.camera);
  return { group: root, view, deep, update, anchors: S, obstacles: obs, colliders: cols, trees };
}
