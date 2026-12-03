// The lane's trees in the nature kit's foliage: each crown of src/data/treeCrowns.json (its clumps, measured off the
// lowpix wood, art/lowpix/world_arch/_src/trees.py) becomes a set of puffs under Hoot Hollow-style leaf cards (fluffy,
// lobed, sprigs poking out, bent normals, a leafy inner hull), in the species' own hand-pixelled cells, turning with
// the seasons. Two levels of detail per kind: near (full cards and sprigs) and far (fewer, bigger cards, no sprigs);
// every tree instance moves between them by its distance from the camera (a few times a second), and crowns past
// the fog are not drawn at all.
//
//   crownGeometry(kind, lod)              -> BufferGeometry | null (cached; model units = metres at s = 1)
//   crownInstances(kind, parent, list, o) -> [near?, far] InstancedMeshes (o: { cast, lod: 1 = far only })
import * as THREE from 'three';
import CROWNS from '../data/treeCrowns.json';
import { canopy, leafMaterial, LEAF } from './foliage.js';
import { onNature, state as ENV } from './env.js';

// per kind: the season cell, card size, cover, crown shading; the pine's pads are flat cloud-pruned sprays
const LOOK = {
  keyaki: { cell: LEAF.keyaki, size: 0.68, cover: 2.6, dark: 0.55, tint: [1, 1, 0.98] },
  sakura: { cell: LEAF.sakura, size: 0.56, cover: 3.1, dark: 0.55, tint: [1, 1, 1] },
  kaki: { cell: LEAF.kaki, size: 0.6, cover: 2.6, dark: 0.55, tint: [1, 1, 1] },
  // black pine: flat cloud-pruned pads of upright needle tufts with sky between the tiers
  pine: { cell: LEAF.kuromatsu, size: 0.36, cover: 2.0, dark: 0.68, tint: [1.08, 1.12, 1], pads: true },
  // weeping willow (on the sakura's wood: a short stout trunk, wide limbs): a light dome with curtains of strands
  yanagi: { cell: LEAF.yanagi, size: 0.6, cover: 1.1, dark: 0.72, tint: [1.2, 1.22, 0.9], crown: 'sakura', weep: { w: 0.62, h: 1.05, n: 0.8, floor: 0.75 } },
};
/** the lowpix wood each kind stands on (a kind without its own wood borrows one) */
export const WOOD = { yanagi: 'sakura' };

const GEO = new Map();
export function crownGeometry(kind, lod = 0) {
  const key = kind + ':' + lod;
  if (GEO.has(key)) return GEO.get(key);
  const L = LOOK[kind], c = L && CROWNS[L.crown ?? kind];
  if (!c || !L) return null;
  const puffs = c.clumps.map(([x, y, z, rx, ry, rz]) => {
    const r = (rx + rz) / 2;
    // the pine's pads: flat discs, a little smaller than the wood's clumps so sky shows between the tiers; the
    // willow's dome sits a little higher and narrower (the curtains make the width)
    if (L.pads) return { x, y: y + 0.05, z, r: r * 0.86, sy: 0.3 };
    if (L.weep) return { x: x * 0.85, y: y + 0.35, z: z * 0.85, r: r * 0.8, sy: ry / r };
    return { x, y, z, r, sy: ry / r };
  });
  const far = lod > 0;
  const g = canopy(puffs, {
    seed: kind.length * 31 + 7, cells: [L.cell], size: L.size * (far ? 1.75 : 1), cover: L.cover * (far ? 0.42 : 1),
    depthDark: L.dark, tint: L.tint, sprigs: !far && !L.pads, core: false, sway: 0.02, flutter: L.pads ? 0.4 : L.weep ? 1.6 : 1,
    floor: L.pads ? undefined : Math.min(...c.clumps.map((k) => k[1] - k[4] * 0.6)), pads: L.pads,
    weep: L.weep && (far ? { ...L.weep, w: L.weep.w * 1.6, h: L.weep.h * 1.5, n: 0.7 } : L.weep),
  });
  GEO.set(key, g);
  return g;
}

// ------------------------------------------------------------------ instancing + level of detail
const SETS = [];
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
/** how far (m) a crown stays at full detail, by quality preset */
const NEAR = { verylow: 14, low: 20, medium: 30, high: 42, ultra: 56 };
/** past this (m) a crown is not drawn at all: the scene's fog has swallowed it (Game.js: fog 25 .. 110 m) */
const CULL = 118;

function makeIM(kind, lod, list, cast) {
  const geo = crownGeometry(kind, lod);
  const set = leafMaterial(kind);
  const im = new THREE.InstancedMesh(geo, set.mat, list.length);
  im.customDepthMaterial = set.depth;
  im.castShadow = cast; im.receiveShadow = true;
  im.matrixAutoUpdate = false;
  im.userData.noRim = true;
  im.name = `leaves:${kind}${lod ? ':far' : ''}`;
  return im;
}

export function crownInstances(kind, parent, list, { cast = false, lod = 0 } = {}) {
  if (!crownGeometry(kind, 1)) return [];
  const mats = list.map((it) => new THREE.Matrix4().compose(_p.set(it.x, it.y ?? 0, it.z), _q.setFromAxisAngle(UP, it.ry ?? 0), _s.setScalar(it.s ?? 1)));
  const far = makeIM(kind, 1, list, cast);
  const near = lod ? null : makeIM(kind, 0, list, cast);
  for (const im of [near, far]) {
    if (!im) continue;
    mats.forEach((m, i) => im.setMatrixAt(i, m));
    im.computeBoundingSphere();
    parent.add(im);
  }
  if (near) {
    // start with everything far; the first LOD pass sorts them
    near.count = 0; near.visible = false;
    SETS.push({ near, far, mats, parent, world: mats.map(() => new THREE.Vector3()), dirty: true, sc: list.map((it) => it.s ?? 1) });
  }
  return near ? [near, far] : [far];
}

let lodT = 0;
const _w = new THREE.Vector3();
onNature((game, dt, cam) => {
  if ((lodT -= dt) > 0 || !cam) return;
  lodT = 0.25;
  const nearD = NEAR[ENV.quality] ?? 30;
  for (let k = SETS.length - 1; k >= 0; k--) {
    const S = SETS[k];
    if (!S.far.parent) { SETS.splice(k, 1); continue; } // removed from the scene
    if (!S.parent.visible) continue;
    // world positions (the parent may move: the museum's display, the river's groups)
    S.parent.updateWorldMatrix(true, false);
    S.assign ||= new Uint8Array(S.mats.length);
    let changed = S.dirty;
    for (let i = 0; i < S.mats.length; i++) {
      _w.setFromMatrixPosition(S.mats[i]).applyMatrix4(S.parent.matrixWorld);
      const d = _w.distanceTo(cam.position) - 5 * S.sc[i];
      const a = d < nearD ? 1 : d < CULL ? 0 : 2; // (2: past the fog, not drawn at all)
      if (a !== S.assign[i]) { S.assign[i] = a; changed = true; }
    }
    if (!changed) continue;
    let ni = 0, fi = 0;
    for (let i = 0; i < S.mats.length; i++) if (S.assign[i] === 1) S.near.setMatrixAt(ni++, S.mats[i]); else if (S.assign[i] === 0) S.far.setMatrixAt(fi++, S.mats[i]);
    S.near.count = ni; S.far.count = fi;
    S.near.instanceMatrix.needsUpdate = true; S.far.instanceMatrix.needsUpdate = true;
    S.near.visible = ni > 0; S.far.visible = fi > 0;
    S.dirty = false;
  }
});
