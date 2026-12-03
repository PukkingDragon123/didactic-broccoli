// The lane's trees in the nature kit's foliage: each crown of src/data/treeCrowns.json (its clumps, measured off the
// lowpix wood, art/lowpix/world_arch/_src/trees.py) becomes a set of puffs under Hoot Hollow-style leaf cards (fluffy,
// lobed, sprigs poking out, bent normals, a leafy inner hull), in the species' own hand-pixelled cells, turning with
// the seasons. Two levels of detail per kind: near (full cards and sprigs) and far (fewer, bigger cards, no sprigs);
// every tree instance moves between them by its distance from the camera (natureLod, a few times a second).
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
  pine: { cell: LEAF.kuromatsu, size: 0.62, cover: 2.8, dark: 0.5, tint: [1, 1, 1] },
};

const GEO = new Map();
export function crownGeometry(kind, lod = 0) {
  const key = kind + ':' + lod;
  if (GEO.has(key)) return GEO.get(key);
  const c = CROWNS[kind], L = LOOK[kind];
  if (!c || !L) return null;
  const puffs = c.clumps.map(([x, y, z, rx, ry, rz]) => {
    const r = (rx + rz) / 2;
    // the pine's pads: flat, but thick enough to read as a tuft of needles from below
    return { x, y, z, r, sy: kind === 'pine' ? Math.max(0.5, ry / r) : ry / r };
  });
  const far = lod > 0;
  const g = canopy(puffs, {
    seed: kind.length * 31 + 7, cells: [L.cell], size: L.size * (far ? 1.75 : 1), cover: L.cover * (far ? 0.42 : 1),
    depthDark: L.dark, tint: L.tint, sprigs: !far, core: false, sway: 0.02, flutter: kind === 'pine' ? 0.4 : 1,
    floor: kind === 'pine' ? undefined : Math.min(...c.clumps.map((k) => k[1] - k[4] * 0.6)),
  });
  GEO.set(key, g);
  return g;
}

// ------------------------------------------------------------------ instancing + level of detail
const SETS = [];
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
/** how far (m) a crown stays at full detail, by quality preset */
const NEAR = { verylow: 14, low: 20, medium: 30, high: 42, ultra: 56 };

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
      const a = _w.distanceTo(cam.position) - 5 * S.sc[i] < nearD ? 1 : 0;
      if (a !== S.assign[i]) { S.assign[i] = a; changed = true; }
    }
    if (!changed) continue;
    let ni = 0, fi = 0;
    for (let i = 0; i < S.mats.length; i++) if (S.assign[i]) S.near.setMatrixAt(ni++, S.mats[i]); else S.far.setMatrixAt(fi++, S.mats[i]);
    S.near.count = ni; S.far.count = fi;
    S.near.instanceMatrix.needsUpdate = true; S.far.instanceMatrix.needsUpdate = true;
    S.near.visible = ni > 0; S.far.visible = fi > 0;
    S.dirty = false;
  }
});
