// The dressing room's set: your own room, #102 at Sakura Heights (src/room/build.js and src/places/room/Room.js), as it
// is right now: the tatami, the open oshiire, the futon, the figure shelf, the standing mirror by the partition and the
// kitchen through the opening behind you. It is a copy of the game's own room group (geometry, models and textures are
// shared, nothing is rebuilt), with its interior lamp materials swapped back to plain lit ones so the set gets the game's
// current look from real lights: a bright lilac-shaded afternoon, the soft cel steps of src/gfx/sunMask.js, sun through
// the window behind the camera with soft shadows, the ceiling lamp warm overhead. If the room isn't there (a test page),
// it is built fresh with buildRoom().
//   const set = await buildSet(game);  scene.add(set.group);  set.sun (shadowed DirectionalLight), set.floorY (the tatami's
//   top where you stand), set.dispose()
//   SPOT: where you stand (room-local metres); CAM: where the camera stands back to for the full view
import * as THREE from 'three';
import { buildRoom } from '../room/build.js';
import { lpModel } from '../kit/place.js';
import { preloadAssets } from '../kit/assets.js';

export const SPOT = new THREE.Vector3(-0.42, 0, -1.4); // on the tatami between the futon and the low table, the window behind
export const CAM = new THREE.Vector3(0.32, 0, 1.62); // back in the kitchen, looking through the opening in the partition

// the mirror's spot for the dressing room: at your right hand, in front of the window's right half, angled toward you
const MIRROR = { x: 0.16, z: -1.72, ry: -0.62 };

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
    // the futon's slept-in comforter heap is folded away for company (the made futon stays)
    const messy = twin(src, room, game.places.room.bed?.messy);
    if (messy) messy.visible = false;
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
    const mirror = new THREE.Group();
    mirror.name = 'room-mirror';
    const m = lpModel('standing_mirror', 0, 0, 0);
    m.rotation.x = -0.08;
    mirror.add(m);
    room.add(mirror);
    // (its materials mix fresh ones and the shared voxel / pixel sets: the stage's context going away frees the GPU side)
  }
  const floorY = floorAt(room);
  room.traverse((o) => { if (o.isMesh) { o.raycast = () => {}; o.receiveShadow = true; } });
  group.add(room);
  clearView(room);
  // the standing mirror (src/cosmetics/wardrobe.js) brought over beside you, turned so you can see yourself in it
  const mirror = room.getObjectByName('room-mirror');
  if (mirror) { mirror.position.set(MIRROR.x, 0, MIRROR.z); mirror.rotation.set(0, MIRROR.ry, 0); }

  // ---- light: the game's interior look from real lights
  // a lilac sky fill and a warm floor bounce (the bright shade the owner likes)
  const hemi = new THREE.HemisphereLight(0xe6e2ff, 0xcaa88a, 1.55);
  // the afternoon sun through the window behind the camera: soft shadows (lilac in the shade: src/gfx/sunMask.js)
  const sun = new THREE.DirectionalLight(0xffe2be, 2.1);
  sun.position.set(SPOT.x + 1.6, 3.2, SPOT.z + 2.6);
  sun.target.position.set(SPOT.x, 0.4, SPOT.z - 0.3);
  sun.castShadow = true;
  const sc = sun.shadow.camera;
  sc.left = -2.2; sc.right = 2.2; sc.top = 2.4; sc.bottom = -1.6; sc.near = 0.5; sc.far = 9;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
  sc.updateProjectionMatrix();
  // the window behind you: a warm edge of evening light on your shoulders and hair
  const fill = new THREE.DirectionalLight(0xffd2a8, 0.9);
  fill.position.set(SPOT.x - 0.4, 2.2, SPOT.z - 3);
  fill.target.position.copy(SPOT);
  group.add(fill.target);
  // the ceiling lamp (the room's own lamp shade hangs here), warm, no shadow
  const lamp = new THREE.PointLight(0xffe0b4, 1.6, 6.5, 1);
  lamp.position.set(0, 2.05, -0.85);
  group.add(hemi, sun, sun.target, fill, lamp);

  return {
    group, sun, hemi, fill, lamp, floorY,
    dispose() { for (const m of owned) m.dispose(); owned.clear(); group.clear(); },
  };
}

/** Clear the floor between the camera and you: the small things on it (the low table and its leftovers, a stray toy) are
 *  put away for now, so nothing low stands in front of your feet. Walls, floors and furniture stay. */
function clearView(room) {
  room.updateMatrixWorld(true);
  const a = new THREE.Vector2(SPOT.x, SPOT.z + 0.32), b = new THREE.Vector2(CAM.x, CAM.z);
  const ab = b.clone().sub(a), L2 = ab.lengthSq();
  const box = new THREE.Box3(), c = new THREE.Vector3(), sz = new THREE.Vector3(), p = new THREE.Vector2();
  room.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.visible || !o.geometry) return;
    for (let q = o; q; q = q.parent) if (q.name === 'room-mirror') return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    box.getCenter(c); box.getSize(sz);
    if (box.max.y > 0.95 || Math.max(sz.x, sz.z) > 1.4) return;
    p.set(c.x, c.z);
    const t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / L2));
    if (p.distanceTo(a.clone().addScaledVector(ab, t)) < 0.62 && c.z < 0.4) o.visible = false;
  });
}

/** The copy of `obj` (somewhere under `src`) in `copy`, a clone of src: the same path of child indices. */
function twin(src, copy, obj) {
  if (!obj) return null;
  const path = [];
  for (let o = obj; o && o !== src; o = o.parent) { const p = o.parent; if (!p) return null; path.unshift(p.children.indexOf(o)); }
  let o = copy;
  for (const i of path) { o = o?.children[i]; if (!o) return null; }
  return o;
}

/** The top of the floor where you stand (the tatami's surface): rays straight down round your spot, onto the big flat
 *  surfaces only (the floor, not a stray toy). */
function floorAt(room) {
  room.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), box = new THREE.Box3(), sz = new THREE.Vector3();
  let top = -Infinity;
  for (const [dx, dz] of [[0, 0], [0.14, 0], [-0.14, 0], [0, 0.14], [0, -0.14]]) {
    ray.set(new THREE.Vector3(SPOT.x + dx, 0.6, SPOT.z + dz), down);
    ray.far = 1.2;
    for (const h of ray.intersectObject(room, true)) {
      const o = h.object;
      if (!o.visible || !o.isMesh || o.isInstancedMesh) continue;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).getSize(sz);
      if (Math.min(sz.x, sz.z) < 1.0 || sz.y > 0.3) continue;
      top = Math.max(top, h.point.y);
      break;
    }
  }
  return Number.isFinite(top) ? top : 0;
}
