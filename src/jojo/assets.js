// The bizarre homage's own Blender models (art/blender/jojo/*.py -> art/blender/jojo/pack.mjs -> public/models/jojo):
// the Harvest critter, the Stand GACHA GARAGE and the old tourist's disguise glasses. Faceted, hand-painted like the toys
// (one atlas each, nearest-filtered), parts parented to bones (no skin), so a plain AnimationMixer plays their clips.
//   await loadJojo(id) -> { scene, clips, info }       (cached; info: public/models/jojo/<id>.json, sizes in mm)
//   const r = rigOf(asset)   a clone: r.root, r.play(name, { loop, fade, speed }), r.update(dt), r.point(name, out)
//   ditherStand(root, U)     the Stand's materials fade in and out as a 4x4 ordered dither (never a glow): U.fade 0..1,
//                            U.edge (how much of the silhouette's rim dissolves), U.time
//   swarmFrames(asset, clip, n) -> [{ geometry, material }] the critter baked in n poses of a clip (for the instanced swarm)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const base = () => `${import.meta.env?.BASE_URL ?? '/'}models/jojo/`;
const cache = new Map();

function tidy(t) {
  if (!t) return;
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
}

/** Load (once) a model and its info. */
export function loadJojo(id) {
  if (cache.has(id)) return cache.get(id);
  const p = (async () => {
    const [gltf, info] = await Promise.all([
      loader.loadAsync(base() + id + '.glb'),
      fetch(base() + id + '.json').then((r) => r.json()).catch(() => ({})),
    ]);
    const scene = gltf.scene;
    scene.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        tidy(m.map);
        // (faceted: a soft sheen; the shine is painted)
        if (m.roughness !== undefined && m.roughness < 0.55) m.roughness = 0.55;
        if (m.metalness > 0.6) m.metalness = 0.6;
        if (!m.transparent) m.alphaTest = 0.5;
      }
    });
    return { id, scene, clips: gltf.animations || [], info };
  })();
  cache.set(id, p);
  return p;
}

/** A playable clone of a loaded model. */
export function rigOf(asset) {
  const root = asset.scene.clone(true);
  const mixer = new THREE.AnimationMixer(root);
  const actions = new Map();
  let cur = null;
  const R = {
    root, mixer, cur: null,
    clip(name) { return asset.clips.find((c) => c.name === name) || null; },
    play(name, { loop = true, fade = 0.15, speed = 1, reset = true } = {}) {
      const c = R.clip(name);
      if (!c) return null;
      let a = actions.get(name);
      if (!a) { a = mixer.clipAction(c); actions.set(name, a); }
      a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
      a.clampWhenFinished = !loop;
      a.timeScale = speed;
      if (reset) a.reset();
      a.enabled = true;
      a.play();
      if (cur && cur !== a) { cur.crossFadeTo(a, fade, false); }
      else a.fadeIn(fade);
      cur = a; R.cur = name;
      return a;
    },
    /** Seconds left of a one-shot clip (0 when it's done or looping). */
    left() { if (!cur || cur.loop === THREE.LoopRepeat) return 0; return Math.max(0, cur.getClip().duration - cur.time); },
    update(dt) { mixer.update(dt); },
    point(name, out = new THREE.Vector3()) {
      const n = asset.info?.pts?.[name] || name;
      const o = root.getObjectByName(n);
      if (!o) return root.getWorldPosition(out);
      return o.getWorldPosition(out);
    },
    dispose() { mixer.stopAllAction(); root.removeFromParent(); },
  };
  return R;
}

// ------------------------------------------------------------------ the Stand's dither
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Ordered-dither transparency for every material under root (cloned, so the cached model stays solid). */
export function ditherStand(root, U = { fade: { value: 1 }, edge: { value: 0.65 }, time: { value: 0 } }) {
  const done = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const arr = Array.isArray(o.material) ? o.material : [o.material];
    const out = arr.map((m) => {
      if (done.has(m)) return done.get(m);
      const c = m.clone();
      c.transparent = false; c.alphaTest = 0;
      c.onBeforeCompile = (sh) => {
        sh.uniforms.uFade = U.fade; sh.uniforms.uEdge = U.edge; sh.uniforms.uTimeD = U.time;
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', `#include <common>
uniform float uFade; uniform float uEdge; uniform float uTimeD;
float jjBayer(vec2 p) { int x = int(mod(p.x, 4.0)), y = int(mod(p.y, 4.0)); int i = x + y * 4;
  ${BAYER.map((v, i) => `if (i == ${i}) return ${(v + 0.5).toFixed(1)} / 16.0;`).join(' ')} return 0.5; }`)
          .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
{ vec3 vd = normalize(vViewPosition); float rim = 1.0 - abs(dot(normalize(vNormal), vd));
  float k = uFade * (1.0 - uEdge * smoothstep(0.35, 0.95, rim));
  // the pixel grid of the dither, two screen pixels to a cell, crawling a step now and then
  vec2 cell = floor(gl_FragCoord.xy / 2.0) + vec2(floor(uTimeD * 6.0), 0.0);
  if (k < jjBayer(cell)) discard; }`);
      };
      c.customProgramCacheKey = () => 'jj-dither';
      done.set(m, c);
      return c;
    });
    o.material = Array.isArray(o.material) ? out : out[0];
    o.castShadow = false;
  });
  return U;
}

// ------------------------------------------------------------------ the swarm's flipbook
/** The critter baked into n poses of a clip: one merged geometry per pose (all parts share the one atlas material). */
export function swarmFrames(asset, clipName = 'scurry', n = 4) {
  const R = rigOf(asset);
  const clip = R.clip(clipName);
  const out = [];
  const a = clip ? R.mixer.clipAction(clip) : null;
  a?.play();
  let mat = null;
  for (let i = 0; i < n; i++) {
    if (a) { a.time = (clip.duration * i) / n; R.mixer.update(0); }
    R.root.updateMatrixWorld(true);
    const geos = [];
    R.root.traverse((o) => {
      if (!o.isMesh) return;
      mat = mat || (Array.isArray(o.material) ? o.material[0] : o.material);
      const g = o.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      // quantized attributes (meshopt / KHR_mesh_quantization) to plain floats before merging
      for (const k of ['position', 'normal', 'uv']) {
        const at = g.attributes[k];
        if (at && (at.normalized || at.isInterleavedBufferAttribute || !(at.array instanceof Float32Array))) {
          const get = [at.getX, at.getY, at.getZ, at.getW];
          const f = new Float32Array(at.count * at.itemSize);
          for (let j = 0; j < at.count; j++) for (let c = 0; c < at.itemSize; c++) f[j * at.itemSize + c] = get[c].call(at, j);
          g.setAttribute(k, new THREE.BufferAttribute(f, at.itemSize));
        }
      }
      g.applyMatrix4(o.matrixWorld);
      geos.push(g.index ? g.toNonIndexed() : g);
    });
    out.push({ geometry: mergeGeometries(geos, false), material: mat });
  }
  R.dispose();
  return out;
}
