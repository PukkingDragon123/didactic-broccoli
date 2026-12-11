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
// The planting mixes the models' 3D stems, leaves and flowers with alpha-cut cards from the park's ground-cover kit
// (src/nature/bushed: sedge, fine grass, cattails, reeds, ferns, moss cushions, card lily pads and water lilies round
// the pond; hair grass, java fern, java moss and stem-plant leaves in the tank), placed where the build's extras say
// (deco). The air stone's bubbles and the filter's outflow are hand-pixelled 2D sprite frames, stepped.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PROPS } from '../world/props.js';
import { MeshBuilder } from '../nature/bushed/geom.js';
import { grassClump, cattails, crossed, flats, swordFern } from '../nature/bushed/protos.js';
import { vegMaterial } from '../nature/bushed/materials.js';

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
  // the river by the shrine (src/fishing/: what you catch and keep)
  funa: { amp: 0.009, k: 3.4, freq: 1.1, len: 0.16 }, magoi: { amp: 0.018, k: 3.6, freq: 0.8, len: 0.32 }, ugui: { amp: 0.01, k: 3.8, freq: 1.3, len: 0.2 },
  oikawa: { amp: 0.008, k: 3.8, freq: 1.5, len: 0.14 }, namazu: { amp: 0.022, k: 3.0, freq: 0.6, len: 0.39 }, dojo: { amp: 0.009, k: 5.5, freq: 1.8, len: 0.13 },
  kuromedaka: { amp: 0.0022, k: 4.0, freq: 3.2, len: 0.033 }, zarigani: { amp: 0.0, k: 1.0, freq: 0.5, len: 0.17 },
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
  const SC = new THREE.Vector3();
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
        M4.compose(V.set(b[0], b[1], b[2]), Q, f.s ? SC.setScalar(f.s) : ONE);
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
// interleaved gradient noise on the texel grid: an even, scattered dither with no repeating cell
float fwIgn(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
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
        fwD = (fwIgn(fTx) - 0.5) * 0.42 + (fwHash(fTx * 0.37) - 0.5) * 0.14; // (no ordered 4 x 4 pattern: it read as a dot grid)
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

// (front faces only: the far panes would only veil the dark backing a second time)
const glassMat = () => new THREE.MeshPhysicalMaterial({ color: 0xf2fbf8, transparent: true, opacity: 0.12, roughness: 0.03, clearcoat: 1, envMapIntensity: 1.6, depthWrite: false });

/** A small hand-pixelled texture from rows of characters (top row first) and a palette char -> [r, g, b, a]. */
function pixTex(rows, pal) {
  const h = rows.length, w = rows[0].length, data = new Uint8Array(w * h * 4);
  rows.forEach((row, r) => {
    for (let c = 0; c < w; c++) data.set(pal[row[c]] || [0, 0, 0, 0], ((h - 1 - r) * w + c) * 4);
  });
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
}

// ------------------------------------------------------------------ card plants
/** Place a ground-cover builder into vb at p, turned ry and scaled s (its wind sway scaled with it). */
function placeVeg(vb, b, p, ry, s) {
  const m4 = new THREE.Matrix4().makeRotationY(ry).scale(new THREE.Vector3(s, s, s)).setPosition(p[0], p[1], p[2]);
  const n3 = new THREE.Matrix3().setFromMatrix4(m4), v = new THREE.Vector3();
  for (let i = 0; i < b.pos.length; i += 3) {
    v.set(b.pos[i], b.pos[i + 1], b.pos[i + 2]).applyMatrix4(m4); b.pos[i] = v.x; b.pos[i + 1] = v.y; b.pos[i + 2] = v.z;
    v.set(b.nrm[i], b.nrm[i + 1], b.nrm[i + 2]).applyMatrix3(n3).normalize(); b.nrm[i] = v.x; b.nrm[i + 1] = v.y; b.nrm[i + 2] = v.z;
  }
  for (let i = 0; i < b.wind.length; i += 4) { b.wind[i] *= s; b.wind[i + 1] *= s; b.wind[i + 2] *= s; }
  vb.append(b);
}

function vegMesh(vb, sway, name) {
  const veg = vegMaterial();
  veg.u.uWindAmt.value = sway;
  const m = new THREE.Mesh(vb.build({ moss: false }), veg.mat);
  m.customDepthMaterial = veg.depth;
  m.castShadow = true; m.receiveShadow = true;
  m.userData.noRim = true; m.name = name;
  return m;
}

/** The pond's card planting (extras.deco from the build): [x, y, z, turn, scale] each. */
function pondPlants(D) {
  const vb = new MeshBuilder();
  D.sedge.forEach(([x, y, z, ry, s], i) => placeVeg(vb, grassClump(300 + i, ['grass_sedge', 'grass_green', 'grass_lush'], 14, 0.62, 0.16, [0.88, 0.95, 0.82]), [x, y, z], ry, s));
  D.tuft.forEach(([x, y, z, ry, s], i) => placeVeg(vb, grassClump(340 + i, ['grass_fine', 'grass_lush', 'grass_short'], 10, 0.42, 0.1, [0.9, 1, 0.85]), [x, y, z], ry, s));
  D.moss.forEach(([x, y, z, ry, s], i) => placeVeg(vb, crossed(380 + i, 'moss_tuft', 2, 0.045, 0.09, 0.012, 2, [0.82, 0.92, 0.76], 0.04), [x, y, z], ry, s));
  D.cattail.forEach(([x, y, z, ry, s], i) => placeVeg(vb, cattails(400 + i, 16, 3, 0.22), [x, y, z], ry, s));
  D.reed.forEach(([x, y, z, ry, s], i) => placeVeg(vb, crossed(420 + i, 'reed', 4, 0.48, 0.24, 0.05, 2, [0.9, 0.95, 0.85], 0.3), [x, y, z], ry, s));
  D.fern.forEach(([x, y, z, ry, s], i) => placeVeg(vb, swordFern(440 + i, i % 2 ? 'fern_a' : 'fern_b', 8, 0.7), [x, y, z], ry, s));
  D.pad.forEach(([x, y, z, ry, s], i) => placeVeg(vb, flats(460 + i, ['lilypad', 'lilypad', 'lilypad_old'], 3, [0.085, 0.12], 0.07, [0, 0.0018], 0, [0.9, 0.95, 0.88]), [x, y, z], ry, s));
  D.lily.forEach(([x, y, z, ry, s], i) => placeVeg(vb, flats(480 + i, ['water_lily'], 1, [0.06, 0.07], 0, [0, 0], 0.04), [x, y, z], ry, s));
  return vegMesh(vb, 0.3, 'pond-plants');
}

/** The tank's card planting: hair grass, java fern and java moss, the stem plants' leaves round their 3D stems. */
function tankPlants(D) {
  const vb = new MeshBuilder();
  D.carpet.forEach(([x, y, z, ry, s], i) => placeVeg(vb, grassClump(500 + i, ['grass_short', 'grass_lush', 'grass_fine'], 12, 0.4, 0.26, [0.8, 1.05, 0.78]), [x, y, z], ry, s));
  D.fern.forEach(([x, y, z, ry, s], i) => placeVeg(vb, swordFern(520 + i, i % 2 ? 'fern_a' : 'fern_b', 7, 0.7), [x, y, z], ry, s));
  D.moss.forEach(([x, y, z, ry, s], i) => placeVeg(vb, crossed(540 + i, 'moss_tuft', 3, 0.3, 0.6, 0.1, 2, [0.7, 0.88, 0.66], 0.05), [x, y, z], ry, s));
  D.stems.forEach(([x, y, z, h], i) => placeVeg(vb, crossed(560 + i, 'clubmoss', 1, h, h * 0.62, 0, 2, [0.78, 1, 0.72], 0.2), [x, y, z], i * 0.9, 1));
  return vegMesh(vb, 0.12, 'tank-plants');
}

// ------------------------------------------------------------------ bubbles
// hand-pixelled 8 x 8 frames: tiny, small, medium (two wobble frames), big (two wobble frames); ' ' clear, '-' the
// inside, 'o' the lit rim, 'd' the rim's shaded underside, 'h' the highlight
const BUBBLE_FRAMES = [
  ['        ', '        ', '        ', '   ho   ', '   od   ', '        ', '        ', '        '],
  ['        ', '        ', '   oo   ', '  oh-o  ', '  o--d  ', '   dd   ', '        ', '        '],
  ['        ', '  oooo  ', ' oh---o ', ' o----o ', ' o----d ', ' od--dd ', '  dddd  ', '        '],
  ['        ', '        ', '  oooo  ', ' oh---o ', ' o----d ', ' od--dd ', '  dddd  ', '        '],
  ['  oooo  ', ' oh---o ', 'oh-----o', 'o------o', 'o------d', 'o-----dd', ' d---dd ', '  dddd  '],
  ['        ', ' oooooo ', 'oh-----o', 'oh-----o', 'o------d', 'od----dd', ' dddddd ', '        '],
];
const BUBBLE_PAL = { '-': [168, 214, 222, 46], o: [214, 240, 244, 230], d: [112, 158, 170, 205], h: [255, 255, 255, 255] };
let bubbleTex = null;

/**
 * Rising bubbles as camera-facing pixel sprites: emitters = [{ at: [x, y, z], n, rise, drift, period, sizes }]; each
 * bubble loops from its emitter up by rise (and along x by drift), stepped at 12 frames a second, snapped to the
 * sprite's own pixel grid, swelling a size on the way up and wobbling between two frames.
 */
function bubbles(emitters) {
  if (!bubbleTex) bubbleTex = pixTex(BUBBLE_FRAMES[0].map((_, r) => BUBBLE_FRAMES.map((f) => f[r]).join('')), BUBBLE_PAL);
  const N = emitters.reduce((a, e) => a + e.n, 0);
  const A = new Float32Array(N * 4), B = new Float32Array(N * 4);
  let k = 0;
  for (const e of emitters) {
    for (let i = 0; i < e.n; i++, k++) {
      const h = (Math.sin(k * 12.9898) * 43758.5453) % 1, hh = Math.abs(h);
      A.set([e.at[0] + (hh - 0.5) * 0.004, e.at[1], e.at[2] + ((k * 0.37) % 1 - 0.5) * 0.004, e.rise], k * 4);
      B.set([(i / e.n + hh * 0.13) % 1, e.period * (0.85 + 0.3 * ((k * 0.61) % 1)), e.sizes[i % e.sizes.length], e.drift * (0.7 + 0.6 * hh)], k * 4);
    }
  }
  const base = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  g.setAttribute('position', base.attributes.position);
  g.setAttribute('uv', base.attributes.uv);
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4));
  g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4));
  g.instanceCount = N;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uT: uTime, uMap: { value: bubbleTex }, uPx: { value: 0.00125 } },
    vertexShader: /* glsl */ `
      attribute vec4 iA; attribute vec4 iB;
      uniform float uT, uPx;
      varying vec2 vUv; varying float vF; varying float vK;
      void main() {
        float T = floor(uT * 12.0) / 12.0;
        float t = fract(T / iB.y + iB.x);
        float c = min(3.0, iB.z + step(0.55, t) * step(0.5, iB.z));
        float wob = step(0.5, fract(T * 3.0 + iB.x * 7.0));
        vF = c < 0.5 ? 0.0 : (c < 1.5 ? 1.0 : (c < 2.5 ? 2.0 + wob : 4.0 + wob));
        vK = step(t, 0.985);
        vec3 p = iA.xyz + vec3(iB.w * sqrt(t) + sin(T * 5.0 + iB.x * 40.0) * 0.0025 * t, iA.w * t, cos(T * 4.0 + iB.x * 23.0) * 0.0015 * t);
        p = floor(p / uPx + 0.5) * uPx;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        mv.xy += position.xy * 8.0 * uPx * length(modelMatrix[0].xyz);
        gl_Position = projectionMatrix * mv;
        vUv = uv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying vec2 vUv; varying float vF; varying float vK;
      void main() {
        vec4 c = texture2D(uMap, vec2((vF + vUv.x) / 6.0, vUv.y));
        if (c.a < 0.02 || vK < 0.5) discard;
        gl_FragColor = c;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  });
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false; m.renderOrder = 2; m.userData.noRim = true; m.name = 'tank-bubbles';
  m.onBeforeRender = tick;
  return m;
}

// ------------------------------------------------------------------ loading
let SETS = null, PONDM = null, TANKM = null, RIVER = null;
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
// the river's fish (src/fishing/): loaded on their own, so the decor never waits on them
const riverReady = typeof document === 'undefined' ? Promise.resolve() : loadMesh('animals/fish_river.glb').then((m) => {
  const mats = {};
  for (const sp of Object.keys(m.userData.species)) mats[sp] = swimMaterial(m.material.map, SWIM[sp]);
  RIVER = { mesh: m, ranges: m.userData.species, mats };
}).catch((e) => console.warn('river fish failed to load', e));

/** A group that fills in once the models are here (straight away when they already are). */
function slot(build) {
  const g = new THREE.Group();
  if (SETS) build(g); else ready.then(() => { if (SETS) build(g); });
  return g;
}

// ------------------------------------------------------------------ the koi pond
function buildPond(g, { fish = true } = {}) {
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
  // (the empty one is a home for river fish, olive and brown, not bright koi: its water is clearer so they still show)
  const water = new THREE.Mesh(wg, pixelWater({ shallow: '#5e7258', deep: fish ? '#1c3a34' : '#2c4a40', a0: fish ? 0.3 : 0.16, a1: fish ? 0.56 : 0.3, px: 200, refl: '#b8c4bc' }));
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
  if (fish) for (const m of school(SETS.koi, koi, new THREE.Sphere(new THREE.Vector3(0, 0.08, 0), 0.55))) g.add(m);
  if (PONDM.userData.deco) g.add(pondPlants(PONDM.userData.deco));
}

// ------------------------------------------------------------------ the aquarium
function buildTank(g, { fish: own = true } = {}) {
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
  // (the water fills the glass: its tint volume and surface run to the panes' inner faces)
  const wh = T.water - y0, gw = T.w / 2 - 0.0045, gd = T.d / 2 - 0.0045;
  const tint = new THREE.MeshStandardMaterial({ color: 0x9cd4c8, transparent: true, opacity: 0.1, roughness: 0.1, depthWrite: false });
  const vol = new THREE.Mesh(new THREE.BoxGeometry(gw * 2, wh, gd * 2), tint);
  vol.position.set(0, y0 + wh / 2, 0);
  vol.renderOrder = 1; vol.userData.noRim = true;
  g.add(vol);
  const sg = new THREE.PlaneGeometry(gw * 2, gd * 2, 8, 4);
  sg.rotateX(-Math.PI / 2);
  const dep = new Float32Array(sg.attributes.position.count);
  for (let i = 0; i < dep.length; i++) {
    const x = sg.attributes.position.getX(i), z = sg.attributes.position.getZ(i);
    dep[i] = Math.min(1, Math.min(gw - Math.abs(x), gd - Math.abs(z)) / 0.06);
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
  // the hood's LED strip along its front underside: a row of hand-pixelled lit diodes on a dark board
  const led = pixTex(['bbbbbbbb', 'bLwbbLwb', 'bwwbbwwb', 'bbbbbbbb'], { b: [34, 36, 40, 255], L: [255, 255, 255, 255], w: [214, 236, 255, 255] });
  led.wrapS = THREE.RepeatWrapping; led.repeat.set(Math.round((T.w - 0.06) / 0.016), 1);
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(T.w - 0.06, 0.008), new THREE.MeshBasicMaterial({ map: led }));
  strip.rotation.x = Math.PI / 2;
  strip.position.set(0, y1 + T.trim * 0.6 - 0.0025, T.d / 2 - 0.03);
  strip.userData.noRim = true;
  g.add(strip);
  // the water line on the glass: a bright meniscus row over a darker one, a pixel each, round all four panes; the
  // panes' green front edges
  const men = pixTex(['w', 'w', 'd', ' ', ' ', 'l', ' ', ' '], { w: [228, 246, 244, 235], d: [86, 132, 128, 190], l: [200, 232, 228, 70] });
  const menMat = new THREE.MeshBasicMaterial({ map: men, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const mh = 0.008, my = T.water - mh / 2 + 0.0015;
  for (const [sx, sz, ry, len] of [[0, 1, 0, gw * 2], [0, -1, 0, gw * 2], [1, 0, Math.PI / 2, gd * 2], [-1, 0, Math.PI / 2, gd * 2]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, mh), menMat);
    m.position.set(sx * (gw + 0.0008), my, sz * (gd + 0.0008));
    m.rotation.y = ry;
    m.renderOrder = 2; m.userData.noRim = true;
    g.add(m);
  }
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x5f9484, transparent: true, opacity: 0.5, roughness: 0.1, depthWrite: false });
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.PlaneGeometry(0.005, T.h - T.trim * 1.6), edgeMat);
    e.position.set(sx * (T.w / 2 - 0.0055), T.y0 + T.h / 2, T.d / 2 - 0.0028);
    e.renderOrder = 3; e.userData.noRim = true;
    g.add(e);
  }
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
  if (own) for (const m of school(SETS.tank, fish, new THREE.Sphere(new THREE.Vector3(0, 0.75, 0), 0.6))) g.add(m);
  const D = TANKM.userData.deco;
  if (D) {
    g.add(tankPlants(D));
    // the air stone's column (fine bubbles, a few swelling to medium) and the filter's outflow (a spray of fine
    // bubbles carried along under the surface)
    g.add(bubbles([
      { at: D.bubbles, n: 34, rise: T.water - D.bubbles[1] - 0.004, drift: 0.0, period: 2.2, sizes: [0, 1, 0, 1, 2, 0, 1, 0, 3] },
      { at: D.outlet, n: 14, rise: T.water - D.outlet[1] - 0.004, drift: 0.07, period: 0.9, sizes: [0, 0, 1] },
    ]));
  }
}

const own = (id, build) => { if (PROPS[id]) PROPS[id].mesh = () => slot(build); };
own('koi_pond', buildPond);
own('aquarium', buildTank);
// the same pond and tank with no fish of their own: the ones you buy for the shop, for the fish you catch (src/fishing/)
if (PROPS.koi_pond) PROPS.koi_pond_empty = { name: 'Koi Pond', mesh: () => slot((g) => buildPond(g, { fish: false })) };
if (PROPS.aquarium) PROPS.aquarium_empty = { name: 'Aquarium', mesh: () => slot((g) => buildTank(g, { fish: false })) };

export const fishDecorReady = ready;
export const riverFishReady = Promise.all([ready, riverReady]);
export { school };
/** The river fish set (null until it has loaded): { mesh, ranges: { species: [start, count, min, max] }, mats }. */
export const riverFish = () => RIVER;
/** The pond's and the tank's measurements (their glb extras: the pond's outline and water level, the tank's box). */
export const decorDims = () => (PONDM && TANKM ? { pond: PONDM.userData, tank: TANKM.userData } : null);

/** One fish holding still (the viewer's close-ups): species from any set, in its own frame (head toward +z). */
export function fishModel(species) {
  const set = [SETS?.koi, SETS?.tank, RIVER].find((s) => s?.ranges[species]);
  if (!set?.ranges[species]) return new THREE.Group();
  const [m] = school(set, [{ species, at: () => [0, 0, 0] }], new THREE.Sphere(new THREE.Vector3(), 0.3)); // (a still path: it faces +z; a drifting one wandered off its origin as the swim clock ran)
  return m;
}
