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
import { archPlace, archReady } from './archModels.js';
import { hasHD, hdMap } from '../gfx/hdtex.js';

export const R = {
  XP: -37.05, XK: -36.6, XDE: -45.2, XDW: -48.6, XS: -53.6, YK: -2.0, XR: -57.3, XR2: -69.0, YW: -2.55, XS2: -72.4, XT2: -77.4,
  Z0: -19.5, Z1: 37.5, TZ0: 6.6, TZ1: 12.6, TH: 3.4, YE: 4.25, WALK: 11.65,
  // the shrine (hall front faces north, toward the road)
  SX: -41.0, HALL: -13.4, HALLF: -8.2, TORII: 2.4,
  // the pond and its arched bridge (crossing east-west)
  PX0: -43.5, PX1: -40.5, PZ0: 18.6, PZ1: 25.6, BX0: -44.6, BX1: -39.4, BZ: 22.1, BW: 0.72, RISE: 0.62,
};
const ZA = -48, ZB = 68; // how far the valley is built along z (past the walkable part, for the view)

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
  if (hasHD('grassFloor')) { grass.map = hdMap('grassFloor'); grass.color.set(0x7c8c5c); } else grass.color.set(0x8a9a64);
  const dirt = t.S('park_ground', 4, { roughness: 1, name: 'rv_dirt' });
  const gravel = t.S('sand', 4, { roughness: 1, name: 'rv_gravel', color: 0xa8a49a });
  const paving = t.S('paving', 4, { roughness: 0.95, name: 'rv_paving', color: 0xb4b0a6 });
  const road = m.road;

  // ---------------- the valley: one ground strip across (inner land, bank, floodplain | far floodplain, bank, top)
  {
    // (columns and rows at the pond's edges: the inner land is cut open there for the water)
    const xsA = [R.XK, -38.5, R.PX1, -41, -43, R.PX0, R.XDE, -46.9, R.XDW, -49.85, -51.1, -52.35, R.XS, -55.4, R.XR];
    const xsB = [R.XR2, -70.7, R.XS2, -73.65, -74.9, -76.15, R.XT2, -79.5, -83, -88];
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
  for (const [z0, z1] of [[ZA, 6.0], [13.2, ZB]]) Bf((z0 + z1) / 2).plane(dirt, 3.0, z1 - z0, -46.9, 0.008, (z0 + z1) / 2, { uv: [0.7, 0.2], tint: 0xd8ccb4 });
  B.plane(dirt, 3.0, 7.2, -46.9, 0.009, 9.6, { uv: [0.7, 0.2], tint: 0xc8bca4 });
  for (const [z0, z1] of [[ZA, -3], [-3, 22], [22, ZB]]) Bf((z0 + z1) / 2).plane(gravel, 1.4, z1 - z0, -55.0, R.YK + 0.008, (z0 + z1) / 2, { uv: [0.2, 0.6], tint: 0xc4bcae });
  // the precinct: raked gravel from the torii back to the hall, a stone-flag sandō down the middle
  BD.plane(gravel, R.XK - R.XDE - 0.4, 22.5, (R.XK + R.XDE) / 2 - 0.2, 0.007, -8.0, { uv: [0.3, 0.1] });
  for (let z = R.TORII + 0.4; z > R.HALLF + 0.2; z -= 0.92) BD.box(paving, 1.5, 0.05, 0.86, R.SX, -0.02, z, { uv: [z * 0.3, 0], tint: 0xd4d0c6 });
  // a low granite kerb round the precinct
  for (const [x0, x1, z0, z1] of [[R.XDE + 0.1, R.XDE + 0.3, -19.2, 3.2], [R.XDE + 0.1, -42.0, 3.0, 3.2], [-40.0, R.XK - 0.05, 3.0, 3.2]]) BD.box(paving, x1 - x0, 0.18, z1 - z0, (x0 + x1) / 2, 0, (z0 + z1) / 2, { uv: [z0 * 0.5, x0 * 0.5], tint: 0xc4c0b4 });
  // the revetments: dressed stone faces down into the water on both banks
  for (const [x, ry] of [[R.XR, -Math.PI / 2], [R.XR2, Math.PI / 2]]) {
    for (const [z0, z1] of [[ZA, -3], [-3, 22], [22, ZB]]) {
      const BB = Bf((z0 + z1) / 2);
      BB.quad(m.kenchi, z1 - z0, 0.95, x, R.YW - 0.4, (z0 + z1) / 2, { ry, k: 0.85 });
      BB.box(m.found, 0.36, 0.1, z1 - z0, x + (ry < 0 ? 0.18 : -0.18), R.YK - 0.1, (z0 + z1) / 2, { tint: 0xa8a49a });
    }
  }
  // the haiden's stone plinth (kidan), faced in fine granite: the imported hall's own plinth texture is too coarse at
  // the offering box (measured: x SX ± 1.894, z HALLF - 0.117 .. - 3.459, top 0.725; this sits 1 cm proud of it)
  BD.box(paving, 3.808, 0.733, 3.362, R.SX, 0, R.HALLF - 1.788, { uv: [0.37, 0.21], tint: 0xd6d0c4 });
  B.build(view); BD.build(deep);

  // ---------------- water: the river (scrolled along the flow) and the pond
  const wmap = riverTexture(), gmap = glintTexture();
  const waterM = new THREE.MeshStandardMaterial({ map: wmap, roughness: 0.78, metalness: 0, envMapIntensity: 0.5, color: 0xffffff }); // (no sun streak: the painted ripples do the shine)
  const glintM = new THREE.MeshStandardMaterial({ map: gmap, roughness: 0.8, alphaTest: 0.5, transparent: false, color: 0xffffff, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const wplane = (w, d, x, y, z, mat) => { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * d); const me = new THREE.Mesh(g, mat); me.position.set(x, y, z); me.updateMatrix(); me.matrixAutoUpdate = false; me.receiveShadow = true; return me; };
  const W = R.XR - R.XR2;
  view.add(wplane(W + 0.2, ZB - ZA + 30, (R.XR + R.XR2) / 2, R.YW, (ZA + ZB) / 2, waterM));
  view.add(wplane(W + 0.2, ZB - ZA + 30, (R.XR + R.XR2) / 2, R.YW + 0.01, (ZA + ZB) / 2, glintM));
  const pondM = new THREE.MeshStandardMaterial({ map: (() => { const p = riverTexture(); p.repeat.set(1 / 3, 1 / 3); return p; })(), roughness: 0.8, envMapIntensity: 0.5, color: 0xb8c8b8 });
  deep.add(wplane(R.PX1 - R.PX0, R.PZ1 - R.PZ0, (R.PX0 + R.PX1) / 2, -0.12, (R.PZ0 + R.PZ1) / 2, pondM));
  // the pond's dark bed edge: a sunken rim so the water sits in the ground, not on it
  {
    const PB = t.batch();
    for (const [w, d, x, z] of [[R.PX1 - R.PX0 + 0.3, 0.2, (R.PX0 + R.PX1) / 2, R.PZ0 - 0.05], [R.PX1 - R.PX0 + 0.3, 0.2, (R.PX0 + R.PX1) / 2, R.PZ1 + 0.05], [0.2, R.PZ1 - R.PZ0, R.PX0 - 0.05, (R.PZ0 + R.PZ1) / 2], [0.2, R.PZ1 - R.PZ0, R.PX1 + 0.05, (R.PZ0 + R.PZ1) / 2]]) PB.box(m.found, w, 0.23, d, x, -0.2, z, { tint: 0x8a867c });
    PB.build(deep);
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
  // bamboo fence behind the precinct and along the grove's lane side, a notice rope at both ends of the levee path
  const fence = new LpInstances();
  for (let z = -18.8; z < -3; z += 1.45) fence.add('bamboo_fence', R.XK - 0.35, 0, z, { ry: Math.PI / 2 });
  for (let x = -44.4; x < -37.2; x += 1.45) fence.add('bamboo_fence', x, 0, -19.3, { ry: 0 });
  for (let z = 14.6; z < 37; z += 1.45) fence.add('bamboo_fence', R.XK - 0.35, 0, z, { ry: Math.PI / 2 });
  // the levee path is closed off past both ends of the riverside (levee works): road barricades across it, a gap at
  // its inner edge that the riverside's people and passers-by use (src/plugins/river.js pedGates)
  for (const z of [R.Z0 - 0.45, R.Z1 + 0.55]) for (const x of [-48.0, -46.75]) fence.add('barricade', x, 0, z, { ry: z > 0 ? Math.PI : 0 });
  fence.build(deep);
  // rocks: the pond's edge, the toe of the revetment, the precinct's garden corner
  const rocks = new LpInstances(), rocksV = new LpInstances();
  let rs = 3;
  const rr = () => { rs = (rs * 16807) % 2147483647; return rs / 2147483647; };
  const rockAt = (x, y, z, s) => (inView(x, z) ? rocksV : rocks).add(['rv_rock_a', 'rv_rock_b', 'rv_rock_c'][Math.floor(rr() * 3)], x, y, z, { ry: rr() * 6.28, s });
  for (let a = 0; a < Math.PI * 2; a += 0.42) {
    const x = (R.PX0 + R.PX1) / 2 + Math.cos(a) * ((R.PX1 - R.PX0) / 2 + 0.25), z = (R.PZ0 + R.PZ1) / 2 + Math.sin(a) * ((R.PZ1 - R.PZ0) / 2 + 0.2);
    if (Math.abs(z - R.BZ) < 1.3) continue;
    rockAt(x, -0.05, z, 0.55 + rr() * 0.4);
  }
  for (let z = ZA + 2; z < ZB - 2; z += 2.2 + rr() * 3) { rockAt(R.XR + 0.35 + rr() * 0.4, R.YK - 0.05, z, 0.5 + rr() * 0.7); if (rr() < 0.5) rockAt(R.XR2 - 0.4, R.YK - 0.05, z + 1, 0.6 + rr() * 0.6); }
  for (const [x, z, s] of [[-44.2, -16.8, 1.2], [-43.4, -17.6, 0.8], [-38.0, -17.9, 1.0], [-44.6, 2.2, 0.7], [-38.2, 13.9, 0.9], [-44.0, 35.6, 1.1]]) rockAt(x, 0, z, s);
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
  for (let a = 0; a < Math.PI * 2; a += 0.3) { const x = (R.PX0 + R.PX1) / 2 + Math.cos(a) * 2.2, z = (R.PZ0 + R.PZ1) / 2 + Math.sin(a) * 4.2; if (Math.abs(z - R.BZ) < 1.4) continue; LD.bush(null, [x, 0.15, z], [0.35, 0.18, 0.35], { kind: 'grass', mix: ['fern', 0.3], size: 0.36, density: 1.1, seed: a * 23 }); }
  for (let i = 0; i < 40; i++) { const x = -44.8 + rr() * 7.6, z = 14.2 + rr() * 22.8; if (x > R.PX0 - 0.6 && x < R.PX1 + 0.6 && z > R.PZ0 - 0.6 && z < R.PZ1 + 0.6) continue; LD.bush(null, [x, 0.1, z], [0.3, 0.12, 0.3], { kind: rr() < 0.3 ? 'pansy' : rr() < 0.5 ? 'moss' : 'weeds', size: 0.26, density: 1.0, seed: i * 29 }); }
  // bamboo thickets closing both ends
  for (const z of [-21.5, 39.6]) for (let x = -38; x > -51; x -= 1.9) if (x > -44.6 || x < -49.0) LD.bush(null, [x, 1.6, z + (rr() - 0.5)], [1.1, 1.8, 0.9], { kind: 'bamboo', mix: ['keyaki', 0.2], size: 0.55, density: 0.9, seed: x * 31 + z });
  LV.build(view, { name: 'river-leaves' }); LD.build(deep, { name: 'river-leaves' });
  // cattails in clumps at the water's edge
  const reeds = new LpInstances(), reedsV = new LpInstances();
  for (let z = ZA + 2; z < ZB; z += 1.4 + rr() * 2.2) for (const x0 of [R.XR + 0.3, R.XR2 - 0.3]) if (rr() < 0.6) (inView(x0, z) ? reedsV : reeds).add('rv_cattail', x0 + (rr() - 0.5) * 0.4, R.YK, z, { ry: rr() * 6.28, s: 0.8 + rr() * 0.45 });
  reeds.build(deep); reedsV.build(view);

  // ---------------- the town across the river: the skyline's own buildings, nearer and smaller
  const lots = [];
  for (let z = -40, i = 0; z < 70; z += 9 + hash(i, 3) * 6, i++) lots.push({ x: -97 - hash(i, 5) * 14, z, ry: Math.PI / 2 + (hash(i, 7) - 0.5) * 0.2, k: Math.floor(hash(i, 9) * 4) % 4, sx: 0.8 + hash(i, 11) * 0.6, sy: 0.45 + hash(i, 13) * 0.45 });
  const kinds = ['sky_mansion', 'sky_office', 'sky_shops', 'sky_works'];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  kinds.forEach((id, k) => {
    const src = t.group.children.find((o) => o.isInstancedMesh && o.name === 'skyline:' + id);
    const L2 = lots.filter((l) => l.k === k);
    if (!src || !L2.length) return;
    const im = new THREE.InstancedMesh(src.geometry, src.material, L2.length);
    L2.forEach((l, i) => im.setMatrixAt(i, m4.compose(V(l.x, l.z), q.setFromAxisAngle(up, l.ry), new THREE.Vector3(l.sx, l.sy, 1))));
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
  ob(R.PX0, R.PX1, R.PZ0, R.BZ - R.BW - 0.02); ob(R.PX0, R.PX1, R.BZ + R.BW + 0.02, R.PZ1);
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
    const x = cam?.position.x ?? 0;
    deep.visible = x < -24;
  };
  update(0, game.camera);
  return { group: root, view, deep, update, anchors: S, obstacles: obs, colliders: cols, trees };
}
