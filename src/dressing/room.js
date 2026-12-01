// The dressing room's set: your own room, #102 at Sakura Heights (src/room/build.js and src/places/room/Room.js), as it
// is right now: the tatami, the open oshiire, the futon, the figure shelf, the standing mirror by the partition and the
// kitchen through the opening behind you. It is a copy of the game's own room group (geometry, models and textures are
// shared, nothing is rebuilt), with its interior lamp materials swapped back to plain lit ones so the set gets the game's
// current look from real lights: a bright lilac-shaded afternoon, the soft cel steps of src/gfx/sunMask.js, sun through
// the window behind the camera with soft shadows, the ceiling lamp warm overhead. If the room isn't there (a test page),
// it is built fresh with buildRoom().
//   const set = await buildSet(game);  scene.add(set.group);  set.sun (shadowed DirectionalLight)  set.dispose()
//   SPOT: where you stand (room-local metres); CAM: where the camera stands back to for the full view
import * as THREE from 'three';
import { buildRoom } from '../room/build.js';
import { lpModel } from '../kit/place.js';
import { preloadAssets } from '../kit/assets.js';

export const SPOT = new THREE.Vector3(-0.5, 0, -0.08); // on the tatami, the mirror at your left shoulder, the kitchen behind
export const CAM = new THREE.Vector3(-0.24, 0, -2.08); // just inside the window, between the curtains

const isInterior = (m) => Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') && String(m.customProgramCacheKey?.() || '').startsWith('interior:');

/** The game's room (or a fresh one), ready to drop into the stage's scene. */
export async function buildSet(game) {
  const group = new THREE.Group();
  group.name = 'dressing-set';
  const owned = new Set(); // materials made here (disposed on close); everything else is the game's and stays
  const src = game.places?.room?.group;
  let room;
  if (src) {
    // the models in it load lazily: wait (briefly) for any still on their way, so the copy has them
    const ids = [];
    src.traverse((o) => { if (o.name?.startsWith('slot:') && !o.children.some((c) => c.isMesh || c.children.length)) ids.push(o.name.slice(5)); });
    if (ids.length) await Promise.race([preloadAssets(ids), new Promise((r) => setTimeout(r, 1500))]);
    room = src.clone(true);
    room.position.set(0, 0, 0);
    room.visible = true;
    // interior variants (lit by a fake lamp term, no direct light) back to plain lit materials
    const swap = new Map();
    const plain = (m) => {
      if (!m || !isInterior(m)) return m;
      if (!swap.has(m)) { const c = m.clone(); owned.add(c); swap.set(m, c); }
      return swap.get(m);
    };
    room.traverse((o) => {
      if (o.isLight) { o.visible = false; return; }
      if (!o.isMesh) return;
      if (o.material?.visible === false) { o.visible = false; return; } // hit boxes and ray blockers
      o.material = Array.isArray(o.material) ? o.material.map(plain) : plain(o.material);
    });
  } else {
    room = new THREE.Group();
    buildRoom(game, room);
    const mirror = lpModel('standing_mirror', -0.89, 0, 0.33, { ry: Math.PI });
    mirror.rotation.x = -0.08;
    room.add(mirror);
    // (its materials mix fresh ones and the shared voxel / pixel sets: the stage's context going away frees the GPU side)
  }
  room.traverse((o) => { if (o.isMesh) { o.raycast = () => {}; o.receiveShadow = true; } });
  group.add(room);

  // ---- light: the game's interior look from real lights
  // a lilac sky fill and a warm floor bounce (the bright shade the owner likes)
  const hemi = new THREE.HemisphereLight(0xe6e2ff, 0xcaa88a, 1.55);
  // the afternoon sun through the window behind the camera: soft shadows (lilac in the shade: src/gfx/sunMask.js)
  const sun = new THREE.DirectionalLight(0xffe2be, 2.1);
  sun.position.set(-0.1, 2.9, -3.6);
  sun.target.position.set(SPOT.x - 0.1, 0.6, SPOT.z + 0.4);
  sun.castShadow = true;
  const sc = sun.shadow.camera;
  sc.left = -2.2; sc.right = 2.2; sc.top = 2.4; sc.bottom = -1.6; sc.near = 0.5; sc.far = 9;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
  // a cool fill from the kitchen side, so nothing goes flat on the shadow side
  const fill = new THREE.DirectionalLight(0xdcdcff, 0.55);
  fill.position.set(2.0, 1.8, 1.2);
  // the ceiling lamp (the room's own lamp shade hangs here), warm, no shadow
  const lamp = new THREE.PointLight(0xffe0b4, 1.6, 6.5, 1);
  lamp.position.set(0, 2.05, -0.85);
  group.add(hemi, sun, sun.target, fill, lamp);

  return {
    group, sun, hemi, fill, lamp,
    dispose() { for (const m of owned) m.dispose(); owned.clear(); group.clear(); },
  };
}
