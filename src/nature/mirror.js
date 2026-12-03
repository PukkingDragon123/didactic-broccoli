// Planar reflections for the nature kit's water (q >= medium): the banks, the trees, the bridge and the sky mirrored
// in the river and the pond. A low-resolution mirror pass (a quarter of the screen at medium, a third at high, half at
// ultra; at medium redrawn every other frame), nearest-filtered so it reads as pixel art like the rest of the water,
// rendered from the water material's own onBeforeRender (so only when that water is actually drawn, at most once a
// frame, and only within reach of the camera),
// with the oblique clip plane of three.js's Reflector so nothing under the surface shows. Only the water's own part of
// the world is drawn (the riverside's group: banks, trees, shrine, bridge; lights kept), out to 70 m, without its
// grass fields, undergrowth, drifting petals, stones or birds; no sky either: the water shader puts the sky's colours
// where the mirror is empty, stepped like the rest. One mirror pass a frame at most, the nearest water's (any other
// falls back to the sky and the darkened banks).
//
//   mirrorFor(material, { reach })  -> { uniforms }   attach a mirror to a water material (src/nature/water.js does)
import * as THREE from 'three';
import { onNature, state as ENV } from './env.js';

const SCALE = { verylow: 0, low: 0, medium: 0.25, high: 0.34, ultra: 0.5 };
const RATE = { medium: 2 }; // frames between redraws (1 elsewhere)
// left out of the mirror: grass fields, undergrowth, drift, and the small stuff that costs many triangles for a few
// shivering texels (the stones and rocks, birds, hosta clumps)
const HIDE = /^(nature-grass|nature-ferns|river-leaves|nature-drift|river-giboshi|pigeons|lp:lowpix\/world\/rock_)/;
const FAR = 70; // m: the mirror pass's reach (the fog has most of it by then)
let mainCam = null, frame = 0, clock = 0, active = null;
// one mirror a frame: the nearest water within its reach (the pond's, standing at the pond; the river's on the banks)
const MIRRORS = [];
const _cw = new THREE.Vector3();
onNature((game, dt, cam) => {
  mainCam = cam; frame++; clock += dt;
  active = null;
  if (!cam) return;
  cam.getWorldPosition(_cw);
  let best = Infinity;
  for (const M of MIRRORS) {
    if (!M.box) continue;
    const d = M.box.distanceToPoint(_cw);
    if (d <= M.reach && _cw.y >= M.box.max.y && d < best) { best = d; active = M; }
  }
});

/** What the mirror pass leaves out: every other part of the world (the scene's other children: the town, the sky
 *  dome...; lights, and the branches that hold lights, stay), and inside the water's own part the grass fields,
 *  undergrowth and drift. */
function isolate(object, scene) {
  const out = [], lit = new Set();
  let root = object;
  while (root.parent && root.parent !== scene) root = root.parent;
  // every node that holds a light somewhere below it (one walk of the scene)
  scene.traverse((c) => { if (c.isLight) for (let o = c; o && !lit.has(o); o = o.parent) lit.add(o); });
  const trim = (o) => { for (const c of o.children) { if (c.isLight || !c.visible) continue; if (lit.has(c)) trim(c); else out.push(c); } };
  for (const c of scene.children) {
    if (c === root || c.isLight || !c.visible) continue;
    if (lit.has(c)) trim(c); else out.push(c);
  }
  root.traverse((c) => { if (c !== object && c.visible && HIDE.test(c.name)) out.push(c); });
  return out;
}

const _rp = new THREE.Vector3(), _cp = new THREE.Vector3(), _n = new THREE.Vector3(0, 1, 0), _rot = new THREE.Matrix4();
const _look = new THREE.Vector3(), _view = new THREE.Vector3(), _tgt = new THREE.Vector3(), _q = new THREE.Vector4();
const _plane = new THREE.Plane(), _clip = new THREE.Vector4(), _sz = new THREE.Vector2();

export function mirrorFor(m, { reach = 45 } = {}) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0, depthBuffer: true });
  rt.texture.minFilter = THREE.NearestFilter; rt.texture.magFilter = THREE.NearestFilter; rt.texture.generateMipmaps = false;
  const u = { uRefl: { value: rt.texture }, uReflOn: { value: 0 }, uReflMat: { value: new THREE.Matrix4() } };
  const cam = new THREE.PerspectiveCamera();
  const clear = new THREE.Color();
  let busy = false, last = -1, hidden = [], hiddenAt = -1e9;
  const me = { box: null, reach };
  MIRRORS.push(me);
  const base = m.onBeforeRender;
  m.onBeforeRender = function (renderer, scene, camera, geometry, object) {
    base?.call(this, renderer, scene, camera, geometry, object);
    if (busy || camera !== mainCam || !camera.isPerspectiveCamera) return;
    const k = globalThis.__natNoMirror ? 0 : SCALE[ENV.quality] ?? 0; // (__natNoMirror: a debug switch)
    if (!k) { u.uReflOn.value = 0; return; }
    if (last === frame) return;
    // the water's plane and how near it is
    if (!object.userData.mirrorBox) {
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      object.userData.mirrorBox = geometry.boundingBox.clone().applyMatrix4(object.matrixWorld);
    }
    const box = (me.box = object.userData.mirrorBox);
    camera.getWorldPosition(_cp);
    if (box.distanceToPoint(_cp) > reach || _cp.y < box.max.y || (active && active !== me)) { u.uReflOn.value = 0; return; }
    // at medium the mirror is redrawn every other frame: the last one still fits (its own matrix maps it onto the water)
    if (u.uReflOn.value > 0.5 && frame - last < (RATE[ENV.quality] ?? 1)) return;
    last = frame;
    const h = box.max.y;
    renderer.getDrawingBufferSize(_sz);
    const w = Math.max(16, Math.round(_sz.x * k)), hh = Math.max(16, Math.round(_sz.y * k));
    if (rt.width !== w || rt.height !== hh) rt.setSize(w, hh);
    // the mirrored camera (three.js Reflector, for a horizontal plane at height h)
    _rp.set(_cp.x, h, _cp.z);
    _view.subVectors(_rp, _cp).reflect(_n).negate().add(_rp);
    _rot.extractRotation(camera.matrixWorld);
    _look.set(0, 0, -1).applyMatrix4(_rot).add(_cp);
    _tgt.subVectors(_rp, _look).reflect(_n).negate().add(_rp);
    cam.position.copy(_view);
    cam.up.set(0, 1, 0).applyMatrix4(_rot).reflect(_n);
    cam.lookAt(_tgt);
    cam.near = camera.near; cam.far = Math.min(camera.far, FAR); cam.fov = camera.fov; cam.aspect = camera.aspect; cam.zoom = camera.zoom;
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    cam.layers.mask = camera.layers.mask;
    u.uReflMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // the oblique near plane: clip everything below the water
    _plane.setFromNormalAndCoplanarPoint(_n, _rp).applyMatrix4(cam.matrixWorldInverse);
    _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
    const P = cam.projectionMatrix.elements;
    _q.set((Math.sign(_clip.x) + P[8]) / P[0], (Math.sign(_clip.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
    _clip.multiplyScalar(2 / _clip.dot(_q));
    P[2] = _clip.x; P[6] = _clip.y; P[10] = _clip.z + 1 - 0.003; P[14] = _clip.w;
    // render only the water's own part of the world (no grass or undergrowth), no shadow update, no sky (the shader
    // puts the sky's own colours where nothing was drawn: alpha 0)
    if (clock - hiddenAt > 2) { hidden = isolate(object, scene); hiddenAt = clock; }
    busy = true;
    const vis = hidden.map((o) => o.visible);
    for (const o of hidden) o.visible = false;
    const ov = object.visible; object.visible = false;
    const prevRT = renderer.getRenderTarget(), prevAuto = renderer.shadowMap.autoUpdate, prevXR = renderer.xr.enabled;
    const bg = scene.background, ca = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    renderer.shadowMap.autoUpdate = false; renderer.xr.enabled = false;
    try {
      scene.background = null;
      renderer.setClearColor(0x000000, 0);
      renderer.setRenderTarget(rt);
      renderer.state.buffers.depth.setMask(true);
      renderer.clear();
      renderer.render(scene, cam);
    } finally {
      scene.background = bg;
      renderer.setClearColor(clear, ca);
      renderer.setRenderTarget(prevRT);
      renderer.shadowMap.autoUpdate = prevAuto; renderer.xr.enabled = prevXR;
      object.visible = ov;
      hidden.forEach((o, i) => { o.visible = vis[i]; });
      if (camera.viewport !== undefined) renderer.state.viewport(camera.viewport);
      busy = false;
    }
    u.uReflOn.value = 1;
  };
  return { uniforms: u, target: rt };
}
