// The roadworks' mini excavator (src/world/Roadworks.js): a hand-made CC BY model (Mini Excavator by doty_aecom,
// restyled in Blender by art/lowpix/world/made/excavator/exc_build.py: chipped orange paint, mud up the tracks, oil
// streaks, hoses along the boom, a dusty glass cab with its seat and levers inside) loaded with its three parts kept
// apart, so the boom and the stick swing on their pins. The maker's decal (an original maker: つばめ建機 TSUBAME) sits on
// both flanks over the old badge.
//   buildExcavator(x, z, ry) -> { root, pose(boom, stick, rate), update(dt), moving }
//   boom: radians, negative raises it; stick: radians, positive curls the bucket in under the boom; 0, 0 = as parked
//   (bucket on the ground)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { excavatorDecal, excavatorPlate } from './stationSigns.js';

// the pins, in the model's own space (metres; front = +z): the boom's foot on the swing bracket, the stick's at the boom tip
const BOOM = new THREE.Vector3(-0.04, 0.689, -0.374), STICK = new THREE.Vector3(-0.038, 2.395, 1.997);
let load = null;
const glb = () => (load ||= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .loadAsync(new URL(`${import.meta.env.BASE_URL}models/lowpix/world/rw_excavator.glb`, document.baseURI).href));

/** A float copy of a (quantized, normalized) attribute, so the part can be moved onto its pin. */
function floatAttr(a) {
  const n = a.count, k = a.itemSize, out = new Float32Array(n * k);
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) out[i * k + j] = a.getComponent(i, j);
  return new THREE.BufferAttribute(out, k);
}
function tex(t) { if (!t) return; t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true; }
const partOf = (o) => { for (let p = o; p; p = p.parent) { const n = p.name || ''; if (n.startsWith('exc_boom')) return 'boom'; if (n.startsWith('exc_stick')) return 'stick'; if (n.startsWith('exc_body')) return 'body'; } return 'body'; };

export function buildExcavator(x, z, ry = 0) {
  const root = new THREE.Group(); root.name = 'rw-excavator';
  root.position.set(x, 0, z); root.rotation.y = ry;
  const boom = new THREE.Group(); boom.name = 'exc-boom'; boom.position.copy(BOOM); root.add(boom);
  const stick = new THREE.Group(); stick.name = 'exc-stick'; stick.position.copy(STICK).sub(BOOM); boom.add(stick);
  const cur = { b: 0, s: 0 }, goal = { b: 0, s: 0, rate: 0.3 };
  const ex = { root, moving: false };
  glb().then((gltf) => {
    gltf.scene.updateMatrixWorld(true);
    const mats = new Map();
    const matFor = (m) => {
      if (mats.has(m)) return mats.get(m);
      const glass = (m.name || '').startsWith('exc_glass');
      tex(m.map);
      const s = glass
        ? new THREE.MeshStandardMaterial({ name: 'exc_glass', map: m.map, transparent: true, opacity: 0.42, roughness: 0.1, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide })
        : new THREE.MeshStandardMaterial({ name: 'exc_paint', map: m.map, roughness: 0.72, metalness: 0, side: THREE.FrontSide });
      mats.set(m, s);
      return s;
    };
    const meshes = [];
    gltf.scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
    for (const o of meshes) {
      const src = o.geometry, geo = new THREE.BufferGeometry();
      for (const k of ['position', 'normal', 'uv']) if (src.attributes[k]) geo.setAttribute(k, floatAttr(src.attributes[k]));
      if (src.index) geo.setIndex(Array.from(src.index.array));
      geo.applyMatrix4(o.matrixWorld);
      const part = partOf(o);
      if (part === 'boom') geo.translate(-BOOM.x, -BOOM.y, -BOOM.z);
      if (part === 'stick') geo.translate(-STICK.x, -STICK.y, -STICK.z);
      geo.computeBoundingBox(); geo.computeBoundingSphere();
      const mat = matFor(Array.isArray(o.material) ? o.material[0] : o.material);
      const m = new THREE.Mesh(geo, mat);
      m.name = 'exc_' + part + (mat.transparent ? '_glass' : '');
      m.castShadow = !mat.transparent; m.receiveShadow = true;
      if (mat.transparent) m.renderOrder = 2;
      (part === 'boom' ? boom : part === 'stick' ? stick : root).add(m);
    }
    root.dispatchEvent({ type: 'assetloaded' });
  }).catch((e) => console.warn('excavator failed to load:', e?.message || e));
  // the maker's decal on both flanks of the engine cover, over the old badge (a few mm proud of the panel)
  for (const side of [1, -1]) {
    const d = excavatorDecal();
    d.position.set(0.806 * side, 1.12, -1.56); d.rotation.y = side * Math.PI / 2;
    root.add(d);
    const p = excavatorPlate(); // (over the source's own model number)
    p.position.set(0.806 * side, 0.82, -1.79); p.rotation.y = side * Math.PI / 2;
    root.add(p);
  }
  const apply = () => { boom.rotation.x = cur.b; stick.rotation.x = cur.s; };
  /** Drive the arm to a pose at rate (rad / s; 0: at once). */
  ex.pose = (b, s, rate = 0.3) => { goal.b = b; goal.s = s; goal.rate = rate; if (!rate) { cur.b = b; cur.s = s; apply(); } };
  ex.update = (dt) => {
    const db = goal.b - cur.b, ds = goal.s - cur.s;
    ex.moving = Math.abs(db) > 1e-3 || Math.abs(ds) > 1e-3;
    if (!ex.moving) return;
    const k = goal.rate * dt;
    cur.b += Math.sign(db) * Math.min(Math.abs(db), k);
    cur.s += Math.sign(ds) * Math.min(Math.abs(ds), k * 1.4);
    apply();
  };
  return ex;
}
