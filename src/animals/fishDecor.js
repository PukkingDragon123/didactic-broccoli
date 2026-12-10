// The museum's water decor (prop ids koi_pond and aquarium, src/data/props/decor_nature.js / decor_fun.js) as our own
// models instead of their voxel builds: PROPS[id].mesh hands propMesh() a finished group (the museum places it, the shop
// renders its icon). The solid parts are blocky low-poly builds (art/lowpix/animals/blocky_fishtank.py: the pond's
// earth-and-moss bank, granite rim stones, river pebbles, lily pads, a lotus and irises; the tank's wooden stand, black
// trims and hood, river gravel, stones, driftwood, eelgrass, an anubias and a marimo); the water, the glass and the
// lamp are real materials made here: a pixel-art water surface (world-snapped texels, stepped depth tint, ripple bands,
// see-through), a glass box, a tinted water volume.
// The fish are blocky low-poly fish (art/lowpix/animals/blocky_fish.py: kohaku, showa and ogon koi; a ryukin goldfish,
// medaka, a small corydoras catfish), one InstancedMesh per species per prop (one draw call each), swimming on smooth
// closed paths: the body bends in a travelling wave toward the tail and curves round its turn in the vertex shader
// (_swim: 0 snout .. 1 tail tip; aCurve: the turn's curvature per fish), no skinning, no per-fish objects.
// Imported for its side effect by src/animals/props.js; the models load in the background (a placed prop fills in
// when they arrive).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PROPS } from '../world/props.js';

const BASE = `${import.meta.env?.BASE_URL ?? '/'}models/lowpix/`;
const uTime = { value: 0 };
const tick = () => { uTime.value = performance.now() / 1000; };

function prepMap(map) {
  map.magFilter = THREE.NearestFilter; map.minFilter = THREE.LinearMipmapLinearFilter; map.generateMipmaps = true;
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.needsUpdate = true;
}
async function loadMesh(path) {
  const g = await new GLTFLoader().loadAsync(BASE + path);
  let m = null; g.scene.traverse((o) => { if (o.isMesh && !m) m = o; });
  prepMap(m.material.map);
  return m;
}

// ------------------------------------------------------------------ fish
/** The swimming patch: a travelling wave down the body (stronger toward the tail), the body curved round its turn. */
function swimMaterial(map, { amp, k, freq, len }) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.42, metalness: 0.0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uSwimT: uTime, uSwimA: { value: amp }, uSwimK: { value: k }, uSwimF: { value: freq }, uSwimL: { value: len } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float _swim;
        attribute float aCurve;
        uniform float uSwimT, uSwimA, uSwimK, uSwimF, uSwimL;
        float swX, swAng;`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        {
          float id = float(gl_InstanceID);
          float ph = uSwimT * uSwimF * (1.0 + fract(id * 0.37) * 0.25) * 6.2832 + id * 2.17;
          float a = uSwimA * (0.1 + _swim * _swim);
          float w = ph - _swim * uSwimK;
          // the wave, and the turn: x = kappa z^2 / 2 (head and tail both toward the inside of the turn)
          swX = a * sin(w) + 0.5 * aCurve * position.z * position.z;
          swAng = -(2.0 * uSwimA * _swim * sin(w) - a * uSwimK * cos(w)) / uSwimL + aCurve * position.z;
          float c = cos(swAng), s = sin(swAng);
          objectNormal = vec3(c * objectNormal.x + s * objectNormal.z, objectNormal.y, -s * objectNormal.x + c * objectNormal.z);
        }`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x += swX;');
  };
  m.customProgramCacheKey = () => 'fish-swim1';
  return m;
}

// per set: the swim (wave amplitude and number along the body, tail beats per second, body length)
const SWIM = {
  kohaku: { amp: 0.016, k: 3.6, freq: 0.9, len: 0.28 }, showa: { amp: 0.016, k: 3.6, freq: 0.85, len: 0.28 }, ogon: { amp: 0.016, k: 3.6, freq: 0.95, len: 0.28 },
  goldfish: { amp: 0.0045, k: 3.2, freq: 1.6, len: 0.08 }, medaka: { amp: 0.0022, k: 4.0, freq: 3.2, len: 0.033 }, catfish: { amp: 0.0025, k: 3.4, freq: 1.4, len: 0.053 },
};

/** One shallow copy of a set's geometry per species (its own draw range) with a per-fish curvature attribute. */
function speciesGeometry(base, range, n) {
  const g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(base.attributes)) g.setAttribute(k, a);
  g.setIndex(base.index);
  g.setDrawRange(range[0], range[1]);
  g.setAttribute('aCurve', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
  g.boundingBox = new THREE.Box3(new THREE.Vector3(...range[2]), new THREE.Vector3(...range[3]));
  g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  return g;
}

/**
 * A school of fish in a prop: paths = [{ species, at(t) -> [x, y, z] }] (each fish's own path, in the prop's frame);
 * returns the instanced meshes (one per species) with their per-frame update hooked to their own render.
 */
function school(set, paths, bounds) {
  const out = [];
  const bySp = new Map();
  for (const p of paths) { if (!bySp.has(p.species)) bySp.set(p.species, []); bySp.get(p.species).push(p); }
  const meshes = [];
  for (const [sp, list] of bySp) {
    const geo = speciesGeometry(set.mesh.geometry, set.ranges[sp], list.length);
    const im = new THREE.InstancedMesh(geo, set.mats[sp], list.length);
    im.castShadow = false; im.receiveShadow = true;
    im.boundingSphere = bounds.clone();
    im.userData.noRim = true;
    meshes.push({ im, list });
    out.push(im);
  }
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
  let last = -1;
  const update = () => {
    tick();
    const t = uTime.value;
    if (t - last < 0.004) return;          // (once per frame for all the species in this prop)
    last = t;
    for (const { im, list } of meshes) {
      const curve = im.geometry.attributes.aCurve;
      list.forEach((f, i) => {
        const dt = 0.05;
        const a = f.at(t - dt), b = f.at(t), c = f.at(t + dt);
        const dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2];
        const yaw = Math.atan2(dx, dz), h = Math.hypot(dx, dz);
        const yaw0 = Math.atan2(b[0] - a[0], b[2] - a[2]), yaw1 = Math.atan2(c[0] - b[0], c[2] - b[2]);
        let dyaw = yaw1 - yaw0; dyaw = ((dyaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
        curve.array[i] = THREE.MathUtils.clamp(dyaw / Math.max(h * 0.5, 1e-4), -6, 6);
        E.set(-Math.atan2(dy, Math.max(h, 1e-5)) * 0.6, yaw, 0);
        Q.setFromEuler(E);
        M4.compose(V.set(b[0], b[1], b[2]), Q, ONE);
        im.setMatrixAt(i, M4);
      });
      im.instanceMatrix.needsUpdate = true;
      curve.needsUpdate = true;
    }
  };
  for (const im of out) im.onBeforeRender = update;
  update();
  return out;
}

// ------------------------------------------------------------------ water and glass
const WATER_GLSL = /* glsl */ `
float fwHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float fwNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fwHash(i), fwHash(i + vec2(1.0, 0.0)), f.x), mix(fwHash(i + vec2(0.0, 1.0)), fwHash(i + vec2(1.0, 1.0)), f.x), f.y); }
float fwB2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float fwBayer(vec2 p) { return fwB2(0.5 * p) * 0.25 + fwB2(p); }
`;
/**
 * Pixel-art water you can see into: texels snapped to a world grid (px per metre), ripple bands from crossing wave
 * trains quantised to a few steps with an ordered dither, a stepped tint from the clear shallows (aDepth 0) to the
 * deep middle (1), ripple lines lapping round the edge, broken crests, and a stepped reflection of the room toward
 * grazing angles. Lit by the scene like everything else.
 */
function pixelWater({ shallow, deep, a0 = 0.32, a1 = 0.62, px = 64, refl = '#c8d4d0' }) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 0.25, side: THREE.DoubleSide });
  const u = { uWT: uTime, uWPx: { value: px }, uWS: { value: new THREE.Color(shallow) }, uWD: { value: new THREE.Color(deep) }, uWA: { value: new THREE.Vector2(a0, a1) }, uWR: { value: new THREE.Color(refl) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aDepth;\nvarying float vFd;\nvarying vec3 vFw;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvFd = aDepth;\nvFw = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vFd; varying vec3 vFw;
        uniform float uWT, uWPx; uniform vec3 uWS, uWD, uWR; uniform vec2 uWA;
        float fwBand, fwDp, fwD;
        ${WATER_GLSL}`)
      .replace('#include <map_fragment>', `
        vec2 fTx = floor(vFw.xz * uWPx);
        vec2 fq = (fTx + 0.5) / uWPx;
        fwD = (fwBayer(fTx) - 0.5) * 0.36 + (fwHash(fTx * 0.37) - 0.5) * 0.2;
        float fn = sin(fq.x * 9.0 + uWT * 0.8) * sin(fq.y * 11.0 - uWT * 0.6) * 0.5 + 0.35 * sin((fq.x + fq.y) * 17.0 + uWT * 1.2)
          + (fwNoise(fq * 6.0 + uWT * 0.12) - 0.5) * 0.8;
        fwBand = floor((fn * 0.3 + 0.5) * 4.0 + fwD * 0.6) / 4.0;
        fwDp = floor(clamp(vFd, 0.0, 1.0) * 4.0 + fwD * 0.8 + 0.5) / 4.0;
        vec3 fc = mix(uWS, uWD, fwDp) * (0.94 + fwBand * 0.12);
        float fCr = step(0.88, fract(dot(fq, vec2(1.3, 2.1)) * 2.4 + fwNoise(fq * 5.0 + uWT * 0.2) * 1.6)) * step(0.55, fwNoise(fq * 3.0 + vec2(uWT * 0.08, 0.0)) + fwD * 0.1);
        float fSh = step(0.84, fract(vFd * 9.0 - uWT * 0.35 + fwNoise(fq * 4.0) * 0.6)) * clamp(1.0 - vFd * 3.0, 0.0, 1.0);
        fc = mix(fc, fc * 1.3 + 0.04, max(fCr * 0.5, fSh * 0.55));
        diffuseColor.rgb = fc;
        diffuseColor.a = mix(uWA.x, uWA.y, fwDp) + fwBand * 0.06 + max(fCr * 0.18, fSh * 0.2);
      `)
      .replace('#include <opaque_fragment>', `
        {
          vec3 fV = normalize(vFw - cameraPosition);
          float fFr = 0.06 + 0.6 * pow(1.0 - clamp(-fV.y, 0.0, 1.0), 3.0) + fwBand * 0.05;
          fFr = floor(fFr * 6.0 + fwD + 0.5) / 6.0;
          outgoingLight = mix(outgoingLight, uWR * (0.5 + 0.5 * fwBand), fFr);
          diffuseColor.a = clamp(diffuseColor.a + fFr * 0.4, 0.0, 0.95);
        }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'fish-water1';
  m.onBeforeRender = tick;
  return m;
}

const glassMat = () => new THREE.MeshPhysicalMaterial({ color: 0xf2fbf8, transparent: true, opacity: 0.12, roughness: 0.03, clearcoat: 1, envMapIntensity: 1.6, depthWrite: false, side: THREE.DoubleSide });

// ------------------------------------------------------------------ loading
let SETS = null, PONDM = null, TANKM = null;
const ready = typeof document === 'undefined' ? Promise.resolve() : Promise.all([
  loadMesh('animals/fish_koi.glb'), loadMesh('animals/fish_tank.glb'), loadMesh('decor/koi_pond.glb'), loadMesh('decor/aquarium.glb'),
]).then(([koi, tank, pond, aq]) => {
  const set = (m) => {
    const ranges = m.userData.species;
    const mats = {};
    for (const sp of Object.keys(ranges)) mats[sp] = swimMaterial(m.material.map, SWIM[sp]);
    return { mesh: m, ranges, mats };
  };
  SETS = { koi: set(koi), tank: set(tank) };
  for (const m of [pond, aq]) { m.material.roughness = 0.86; m.castShadow = true; m.receiveShadow = true; }
  PONDM = pond; TANKM = aq;
}).catch((e) => console.warn('fish decor failed to load', e));

/** A group that fills in once the models are here (straight away when they already are). */
function slot(build) {
  const g = new THREE.Group();
  if (SETS) build(g); else ready.then(() => { if (SETS) build(g); });
  return g;
}

// ------------------------------------------------------------------ the koi pond
function buildPond(g) {
  const solid = new THREE.Mesh(PONDM.geometry, PONDM.material);
  solid.castShadow = solid.receiveShadow = true;
  g.add(solid);
  const P = PONDM.userData.pond;
  const R = (a) => P.r0 + P.a2 * Math.sin(2 * a + P.p2) + P.a3 * Math.sin(3 * a + P.p3);
  // the water: a fan over the outline (tucked under the bank's lip), aDepth 0 at the edge .. 1 in the middle
  const n = 72, pos = [0, P.water, 0], dep = [1], idx = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, r = R(a) - 0.025;
    pos.push(Math.cos(a) * r, P.water, Math.sin(a) * r); dep.push(0);
  }
  // an inner ring so the depth steps follow the outline
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, r = (R(a) - 0.025) * 0.6;
    pos.push(Math.cos(a) * r, P.water, Math.sin(a) * r); dep.push(0.75);
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, o = 1 + n, e = 1;
    idx.push(0, o + j, o + i);
    idx.push(o + i, o + j, e + j, o + i, e + j, e + i);
  }
  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  wg.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  wg.setAttribute('aDepth', new THREE.Float32BufferAttribute(dep, 1));
  wg.setIndex(idx);
  wg.computeBoundingSphere();
  const water = new THREE.Mesh(wg, pixelWater({ shallow: '#5e7258', deep: '#1c3a34', a0: 0.3, a1: 0.56, px: 200, refl: '#b8c4bc' }));
  water.renderOrder = 2; water.userData.noRim = true;
  g.add(water);
  // the koi: an outer lane of three going one way, an inner lane of two going the other, just under the surface
  const lane = (rx, rz, w, ph, y, dir) => (t) => {
    const a = dir * w * t + ph;
    return [Math.cos(a) * rx + 0.025 * Math.sin(a * 3 + ph), y + 0.006 * Math.sin(t * 0.7 + ph * 2), Math.sin(a) * rz + 0.02 * Math.cos(a * 2 + ph)];
  };
  const koi = [
    { species: 'kohaku', at: lane(0.3, 0.26, 0.32, 0.0, 0.082, 1) }, { species: 'showa', at: lane(0.3, 0.26, 0.32, 2.1, 0.084, 1) },
    { species: 'ogon', at: lane(0.3, 0.26, 0.32, 4.2, 0.08, 1) },
    { species: 'kohaku', at: lane(0.18, 0.15, 0.42, 1.0, 0.078, -1) }, { species: 'showa', at: lane(0.18, 0.15, 0.42, 1.0 + Math.PI, 0.08, -1) },
  ];
  for (const m of school(SETS.koi, koi, new THREE.Sphere(new THREE.Vector3(0, 0.08, 0), 0.55))) g.add(m);
}

// ------------------------------------------------------------------ the aquarium
function buildTank(g) {
  const solid = new THREE.Mesh(TANKM.geometry, TANKM.material);
  solid.castShadow = solid.receiveShadow = true;
  g.add(solid);
  const T = TANKM.userData.tank, [iw, id] = TANKM.userData.inner;
  const y0 = T.y0 + T.trim * 0.4, y1 = T.y0 + T.h - T.trim * 0.6;
  // the glass box between the trims
  const glass = new THREE.Mesh(new THREE.BoxGeometry(T.w - 0.006, T.h - T.trim * 0.6, T.d - 0.006), glassMat());
  glass.position.set(0, T.y0 + T.trim * 0.3 + (T.h - T.trim * 0.6) / 2, 0);
  glass.renderOrder = 3; glass.userData.noRim = true;
  g.add(glass);
  // the water: a faint tint on its front and sides, the rippling surface a little below the top trim
  const wh = T.water - y0;
  const tint = new THREE.MeshStandardMaterial({ color: 0x9cd4c8, transparent: true, opacity: 0.1, roughness: 0.1, depthWrite: false, side: THREE.DoubleSide });
  const vol = new THREE.Mesh(new THREE.BoxGeometry(iw * 2, wh, id * 2), tint);
  vol.position.set(0, y0 + wh / 2, 0);
  vol.renderOrder = 1; vol.userData.noRim = true;
  g.add(vol);
  const sg = new THREE.PlaneGeometry(iw * 2, id * 2, 8, 4);
  sg.rotateX(-Math.PI / 2);
  const dep = new Float32Array(sg.attributes.position.count);
  for (let i = 0; i < dep.length; i++) {
    const x = sg.attributes.position.getX(i), z = sg.attributes.position.getZ(i);
    dep[i] = Math.min(1, Math.min(iw - Math.abs(x), id - Math.abs(z)) / 0.06);
  }
  sg.setAttribute('aDepth', new THREE.BufferAttribute(dep, 1));
  const surf = new THREE.Mesh(sg, pixelWater({ shallow: '#8cc8c0', deep: '#4a9a98', a0: 0.22, a1: 0.38, px: 256, refl: '#e4f0ee' }));
  surf.position.y = T.water;
  surf.renderOrder = 2; surf.userData.noRim = true;
  g.add(surf);
  // the lamp's diffuser under the hood
  const lamp = new THREE.Mesh(new THREE.PlaneGeometry(T.w - 0.06, 0.1), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xeaf6ff).multiplyScalar(1.4) }));
  lamp.rotation.x = Math.PI / 2;
  lamp.position.set(0, y1 + T.trim * 0.6 - 0.002, -0.045);
  g.add(lamp);
  // the fish: two goldfish on a figure of eight, a school of medaka near the surface, the catfish on the gravel
  const gy = TANKM.userData.gravelY;
  const fig = (cx, ax, az, w, ph, y, by) => (t) => {
    const a = w * t + ph;
    return [cx + ax * Math.sin(a), y + by * Math.sin(t * 0.6 + ph), az * Math.sin(2 * a)];
  };
  const fish = [
    { species: 'goldfish', at: fig(0.1, 0.27, 0.075, 0.34, 0, 0.775, 0.004) }, { species: 'goldfish', at: fig(0.1, 0.27, 0.075, 0.34, Math.PI / 2, 0.805, 0.004) },
  ];
  for (let i = 0; i < 5; i++) {
    const lag = i * 0.17, off = [(i % 2 ? 1 : -1) * 0.012 * (i > 0), ((i * 7) % 3 - 1) * 0.006];
    fish.push({ species: 'medaka', at: (t) => { const a = 0.45 * t - lag + 1.3; return [0.12 + 0.28 * Math.sin(a), 0.895 + off[1], 0.05 * Math.sin(2 * a) + off[0]]; } });
  }
  const cyF = T.y0 + T.trim * 0.4 + gy[0] + 0.011;
  fish.push({ species: 'catfish', at: (t) => { const a = 0.22 * t + 0.25 * Math.sin(0.45 * t); return [0.1 + 0.24 * Math.sin(a), cyF + 0.003 * Math.sin(a * 3), 0.135 + 0.008 * Math.sin(2 * a)]; } });
  for (const m of school(SETS.tank, fish, new THREE.Sphere(new THREE.Vector3(0, 0.75, 0), 0.6))) g.add(m);
}

const own = (id, build) => { if (PROPS[id]) PROPS[id].mesh = () => slot(build); };
own('koi_pond', buildPond);
own('aquarium', buildTank);

export const fishDecorReady = ready;

/** One fish holding still (the viewer's close-ups): species from either set, in its own frame (head toward +z). */
export function fishModel(species) {
  const set = SETS && (SETS.koi.ranges[species] ? SETS.koi : SETS.tank);
  if (!set?.ranges[species]) return new THREE.Group();
  const [m] = school(set, [{ species, at: (t) => [0, 0, t * 1e-4] }], new THREE.Sphere(new THREE.Vector3(), 0.3));
  return m;
}
