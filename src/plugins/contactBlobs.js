// Contact shadows for the cheap presets (Very Low, Low: no ambient occlusion pass, quality.blobs): a small stepped
// shadow on the ground under every person near you and under loose props resting on something, so feet and capsules
// sit on the floor instead of floating. Pixel art like the rest of the game: a hand-stepped ellipse (three hard levels,
// an ordered dither between them), nearest filtered; never a soft round blob. One instanced draw, no lights, no shadow
// map. The other presets have real ambient occlusion and the room lamp's soft shadow, so it hides itself there.
import * as THREE from 'three';
import { Game } from '../game/Game.js';
import { HUMANS } from '../people/Human.js';

const MAX = 48, NEAR = 22, NEAR_PROP = 12;
const _p = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _x = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _up = new THREE.Vector3(0, 1, 0);

/** The shadow's pixels: 32 x 32, darkest under the feet, three hard steps out to the rim, a 4 x 4 Bayer between them. */
function blobTexture() {
  const N = 32, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const cx = cv.getContext('2d'), img = cx.createImageData(N, N), d = img.data;
  const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x + 0.5) / N * 2 - 1, v = (y + 0.5) / N * 2 - 1, r = Math.sqrt(u * u + v * v);
    const t = (B[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
    // (levels: 0.5 inside r 0.45, 0.32 to 0.72, 0.16 to 0.95; the ring edges dithered over ~0.08)
    const a = r + (t - 0.5) * 0.08 < 0.45 ? 0.5 : r + (t - 0.5) * 0.08 < 0.72 ? 0.32 : r + (t - 0.5) * 0.08 < 0.95 ? 0.16 : 0;
    const i = (y * N + x) * 4;
    d[i] = d[i + 1] = d[i + 2] = 0; d[i + 3] = Math.round(a * 255);
  }
  cx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** Is it drawn (in the scene, itself and every parent visible)? */
function shown(o, scene) {
  for (; o; o = o.parent) { if (!o.visible) return false; if (o === scene) return true; }
  return false;
}

export function install(game) {
  const R = game.renderer, scene = game.scene;
  if (!R || !scene) return;
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const mesh = new THREE.InstancedMesh(geo, mat, MAX);
  mesh.name = 'contact-blobs';
  mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false;
  mesh.renderOrder = 5; // (after the floor decals: a drain cover, puddles; one object at the origin would sort first)
  mesh.count = 0;
  scene.add(mesh);
  const put = (n, x, y, z, w, d, yaw) => {
    _q.setFromAxisAngle(_up, yaw);
    _m.compose(_p.set(x, y + 0.012, z), _q, _s.set(w, 1, d));
    mesh.setMatrixAt(n, _m);
  };
  Game.updaters.push((g) => {
    const on = !!R.quality?.blobs;
    mesh.visible = on;
    if (!on) return;
    const cam = g.camera.position;
    let n = 0;
    // people: on the floor under the feet (between the two ankles, down by the ankle's height: a kerb, a step, a seat
    // with the feet on the floor all work), turned with the body
    for (const ref of HUMANS) {
      if (n >= MAX) break;
      const h = ref.deref();
      if (!h) { HUMANS.delete(ref); continue; }
      const root = h.root, fl = h.b?.footL, fr = h.b?.footR;
      if (!root?.parent || !fl || !fr) continue;
      root.getWorldPosition(_p);
      if (_p.distanceToSquared(cam) > NEAR * NEAR || !shown(root, scene)) continue;
      fl.getWorldPosition(_a); fr.getWorldPosition(_b);
      _x.set(1, 0, 0).transformDirection(root.matrixWorld);
      const H = h.height || 1.7, y = Math.min(_a.y, _b.y) - (h.J?.footL?.[1] ?? 0.07);
      put(n++, (_a.x + _b.x) / 2, y, (_a.z + _b.z) / 2, 0.36 * H, 0.26 * H, Math.atan2(-_x.z, _x.x));
    }
    // loose props (capsules, toys, tools) resting on something
    for (const b of g.physics?.bodies || []) {
      if (n >= MAX) break;
      if (!(b.contact || b.sleeping) || !b.object || !(b.radius > 0.01)) continue;
      if (b.pos.distanceToSquared(cam) > NEAR_PROP * NEAR_PROP || !shown(b.object, scene)) continue;
      const w = b.radius * 2.6;
      put(n++, b.pos.x, b.pos.y - b.radius, b.pos.z, w, w, 0);
    }
    mesh.count = n;
    if (n) mesh.instanceMatrix.needsUpdate = true;
  });
}
