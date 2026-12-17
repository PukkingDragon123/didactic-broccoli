// The tokoya (理容 カブラギ, Kaburagi barbershop): the Shōwa barbershop on the far side of the lane, where the empty
// house for rent (FE5) stood, and the dressing room's set (src/dressing/salon.js). One layout for both, in the shop's
// own frame: x across the front, z from the back wall (-2.45: the mirrors and the counter) to the shop front (+3.05 ..
// +3.3: the lane side), y up, the tiled floor's top at 0.012. On the lane the frame is turned half round onto
// x 18.2, z 18.2 (toWorld). The building and its fittings are our own models (art/lowpix/world/made/tokoya.py:
// 'made/tokoya_ext' the building and the shop front, 'made/tokoya_int' the inside: floor, dado, counter with its two
// basins, mirrors, towel cabinet and steamer, bench, magazine rack, tube fittings); the rest is placed from the lists
// below (our own salon pieces and hand-made CC0 / CC BY models converted by tools/lowpix-world.mjs).
//   await loadTokoya()               the shells and every listed model (call before building)
//   tokoyaShell('int' | 'ext')       an instance of a shell, its materials made real (the HD surfaces on its 'hd:<key>'
//                                    materials, window glass, the mirrors, the lit tubes, the pattern glass, the pole)
//   TK_DECOR, TK_LOOSE               the placed pieces: [id, x, y, z, { ry, rx, rz, s }] (TK_LOOSE: the small things
//                                    the world makes physical: [prop id, model id, x, y, z, ry])
//   tokoyaSpin(dt)                   turns the barber pole's drum
import * as THREE from 'three';
import { preloadAssets, assetNow } from '../kit/assets.js';
import { lpAsset } from '../kit/lowpixWorld.js';
import { inHD, hdMap } from '../gfx/hdtex.js';
import { detailize } from './surfaces.js';

export const TK = {
  x: 18.2, z: 18.2, ry: Math.PI, // the frame on the lane (its front on the far building line, z 14.9)
  XI: 2.45, XO: 2.6, ZB: -2.45, ZBO: -2.6, ZF: 3.05, ZO: 3.3, H: 2.7, floor: 0.012,
  door: [0.57, 1.37], // the clear opening (the two leaves stand slid together to its right)
  chairs: [0, -1.6], chairZ: -1.02,
  // the mirror behind the chair (its glass, shop frame): for the dressing room's live reflection
  mirror: { x: 0, y: 1.57, z: -2.424, w: 1.12, h: 1.1 },
  counterY: 0.8,
};
/** Shop frame -> the lane (the frame is turned half round). */
export const toWorld = (x, z) => [TK.x - x, TK.z - z];

const F = TK.floor, PI = Math.PI;
/** The pieces that stay put (lowpix ids). */
export const TK_DECOR = [
  ['chair_barber', -1.6, F, -1.02, {}],
  ['salon_dryer', 2.05, F, -0.5, { ry: -PI / 2 }], ['chair_green', 1.69, F, -0.5, { ry: -PI / 2 }],
  ['salon_dryer', 2.05, F, 0.62, { ry: -PI / 2 }], ['chair_green', 1.69, F, 0.62, { ry: -PI / 2 }],
  ['tokoya_trolley', 1.25, F, -1.3, { ry: -0.3 }],
  ['pendulum_clock', -2.38, 1.5, 1.45, { ry: PI / 2 }],
  ['hair_dryer', 0.62, 0.8, -2.06, { ry: 0.5 }],
  ['mk_umbrella_stand_set', 2.02, F, 2.72, { ry: 0.5 }],
  ['plant_pot2', -1.72, F, 2.66, { s: 0.72, ry: 1.2 }],
  ['cash_register', 2.12, 0.9, -2.17, { ry: -0.3, s: 0.6 }],
  ['radio_old', 1.4, 1.95, -2.3, { ry: 0.1, s: 0.9 }],
  ['kokeshi', 2.22, 1.95, -2.3, { ry: -0.3 }],
  ['salon_scissors', 1.33, 0.652, -1.24, { ry: 0.4 }],
  // the weeklies leaning in the wall rack (cover out, top against the wall)
  ['tokoya_mag0', -2.37, 0.94, 2.55, { ry: PI / 2, rx: PI / 2 - 0.25 }], ['tokoya_mag2', -2.37, 0.94, 2.82, { ry: PI / 2, rx: PI / 2 - 0.25 }],
  ['tokoya_mag1', -2.37, 1.34, 2.55, { ry: PI / 2, rx: PI / 2 - 0.25 }], ['tokoya_mag3', -2.37, 1.34, 2.82, { ry: PI / 2, rx: PI / 2 - 0.25 }],
];
/** The loose things on the counters, the steamer, the trolley and the bench (physical on the lane). */
export const TK_LOOSE = [
  ['lp_tonic_bottle', 'tokoya_tonic', -0.44, 0.8, -2.3, 0.3], ['lp_oil_bottle', 'tokoya_oil', -0.52, 0.8, -2.2, 0],
  ['lp_steri_jar', 'tokoya_jar', 0.42, 0.8, -2.3, 0], ['lp_talc_tin', 'tokoya_talc', 0.34, 0.8, -2.12, 0.4],
  ['lp_tonic_bottle', 'tokoya_tonic', -2.0, 0.8, -2.3, -0.2], ['lp_talc_tin', 'tokoya_talc', -1.2, 0.8, -2.3, 0.1],
  ['lp_steri_jar', 'tokoya_jar', -1.18, 0.8, -2.12, 0], ['lp_oil_bottle', 'tokoya_oil', -2.08, 0.8, -2.18, 0],
  ['lp_towel_roll', 'tokoya_towel', -0.8, 0.8, -2.22, PI / 2], ['lp_towel_roll', 'tokoya_towel', -0.8, 0.876, -2.22, PI / 2 + 0.08],
  ['lp_towel_roll', 'tokoya_towel', -0.7, 0.8, -2.28, PI / 2 - 0.1],
  ['lp_towel_roll', 'tokoya_towel', 1.2, 1.36, -2.2, PI / 2], ['lp_towel_roll', 'tokoya_towel', 1.3, 1.36, -2.22, PI / 2 + 0.1],
  ['lp_spray_bottle', 'spray_bottle', 0.3, 0.8, -1.98, -0.4],
  ['lp_salon_comb', 'salon_comb', 1.16, 0.652, -1.34, 0.3], ['lp_salon_brush', 'salon_brush', 1.24, 0.652, -1.42, 1.2],
  ['lp_magazine_0', 'tokoya_mag0', -2.18, 0.5, 1.2, 0.3], ['lp_magazine_2', 'tokoya_mag2', -2.14, 0.506, 1.26, -0.25],
];
const SHELLS = ['made/tokoya_int', 'made/tokoya_ext'];
export const TK_MODELS = [...new Set([...TK_DECOR.map((d) => d[0]), ...TK_LOOSE.map((d) => d[1]), 'salon_opchair', 'tokoya_easel'])];

let loading = null;
export function loadTokoya() {
  return (loading ||= preloadAssets([...SHELLS, ...TK_MODELS.map(lpAsset)]));
}

// ------------------------------------------------------------------ the shells' materials
let GLASS = null, MIRROR = null, POLE = null;
export const tokoyaGlass = () => (GLASS ||= new THREE.MeshPhysicalMaterial({ name: 'tk-glass', color: 0xeaf2f0, transparent: true, opacity: 0.18, roughness: 0.05, clearcoat: 1, depthWrite: false }));
const mirrorMat = () => (MIRROR ||= detailize(new THREE.MeshStandardMaterial({ name: 'tk-mirror', color: 0xd6dee2, metalness: 1, roughness: 0.04 }), 'metal')); // (the silvering's fine wear: src/world/surfaces.js)
/** An instance's materials made real: shared materials are changed once (the HD surfaces on 'hd:<key>', the lit tubes,
 *  the pattern glass, the pole), the window glass and the mirrors swapped per instance. */
function prep(inst) {
  for (const m of inst.children) {
    if (!m.isMesh) continue;
    const mat = m.material, n = mat.name || '';
    if (n === 'glass') { m.material = tokoyaGlass(); m.castShadow = false; m.userData.noRim = true; continue; }
    if (n === 'mirror') { m.material = mirrorMat(); m.castShadow = false; continue; }
    if (n === 'tube') m.castShadow = false;
    if (mat.userData.tk) continue;
    mat.userData.tk = true;
    if (n.startsWith('hd:')) {
      const key = n.slice(3);
      if (inHD(key)) {
        mat.map = hdMap(key); mat.color.set(0xffffff); mat.needsUpdate = true;
        // the ceiling boards and the floor are seen edge-on from the chair: full anisotropic filtering keeps their
        // grain and joints at the standard's 256 px/m instead of a smeared low mip (three clamps it to the GPU's max)
        if (key === 'ceilingBoards' || key === 'pTile') mat.map.anisotropy = 16;
      }
    } else if (n === 'tube') { mat.emissive.set(0xf4fbff); mat.emissiveMap = mat.map; mat.emissiveIntensity = 1.3; }
    else if (n === 'frost') { mat.transparent = true; mat.opacity = 0.92; mat.roughness = 0.2; }
    else if (n === 'pole' && mat.map) { mat.map.wrapS = THREE.RepeatWrapping; mat.map.needsUpdate = true; mat.emissive.set(0xffffff); mat.emissiveMap = mat.map; mat.emissiveIntensity = 0.12; POLE = mat; }
  }
  return inst;
}
/** An instance of a shell ('int' | 'ext'), materials prepared; null if it hasn't loaded. */
export function tokoyaShell(kind) {
  const inst = assetNow('made/tokoya_' + kind);
  return inst ? prep(inst) : null;
}
/** Turn the barber pole's drum (its stripes climb). */
export function tokoyaSpin(dt) {
  if (POLE?.map) POLE.map.offset.x = (POLE.map.offset.x - dt * 0.35) % 1;
}

/** A placed piece: [id, x, y, z, o] -> an instance (Euler YXZ: turned, then tipped), or null. */
export function tokoyaPiece(id, x, y, z, { ry = 0, rx = 0, rz = 0, s = 1 } = {}) {
  const o = assetNow(lpAsset(id));
  if (!o) return null;
  // a part left on an HD surface key by its model ('hd:steel': the trolley's frame) gets that texture, as the shells do
  o.traverse((m) => {
    const mat = m.isMesh && m.material, n = mat?.name || '';
    if (!n.startsWith('hd:') || mat.userData.tk) return;
    mat.userData.tk = true;
    if (inHD(n.slice(3))) { mat.map = hdMap(n.slice(3)); mat.color.set(0xffffff); mat.needsUpdate = true; }
  });
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz, 'YXZ');
  if (s !== 1) o.scale.multiplyScalar(s);
  return o;
}
