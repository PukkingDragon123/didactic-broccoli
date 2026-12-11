// The salon's stage: its own canvas, renderer and scene (the game world is never touched), made when the salon opens and
// thrown away when it closes (renderer, targets, materials it made, the GL context itself). The set is the Glass Slipper
// (src/dressing/salon.js); you sit in the barber chair facing the room, the big bulb mirror glowing behind you (its glass
// reflects the salon live, except on the cheapest presets), and for clothes you stand up and step onto the rug.
// The salon is a hall of rooms side by side (src/dressing/hall.js, src/dressing/rooms.js): you walk between them along
// the aisle in front (st.walkTo: out of the chair, along the aisle, to your spot; a longer way is a quick cut), Haiko
// follows, the lights follow the room in view and the rooms out of sight are hidden.
// The camera has three modes, eased between (or cut, for a snap):
//   framing  you, framed on a part (full, upper, head, legs, feet, back) in the part of the screen the panel leaves free;
//            the framing reads your bones each frame (sitting or standing, whatever you're wearing), so it never guesses
//   view     a box in a room (the whole room, a display and you beside it) fitted to the screen whatever its shape
//   shot     a fixed camera (position, look-at, lens, roll): the wide establishing shot, the JoJo-style snaps
// The picture goes through the game's own finish in one pass: the ink outline where depth jumps (people's skin kept
// clean), the pastel grade with lilac-lifted darks, Khronos Neutral tone mapping, plus the salon's own touch for the
// dramatic moments: a stepped manga duotone (plum shadows, rose mids, cream lights) that flashes in and fades.
//   const st = new Stage(game, host);  await st.load();  st.layout(freeRectCSS);  st.setLook(look, { pop });  st.frame(dt)
//   st.zoomTo(name), st.shot(name | { pos, look, fov, roll }, { cut }), st.release(), st.sit(), st.standUp(), st.spinChair(turns)
//   st.walkTo({ x, z, ry }, { sit, cut }) -> Promise, st.setView(box3, dir) / st.setView(null), st.pickPart(x, y)
//   st.me (your Human), st.stylist (src/dressing/stylist.js), st.headScreen(human) -> { x, y }, st.dispose()
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { createAvatarHuman, normalizeAvatar } from '../people/avatar.js';
import { buildSalon, CHAIR, STAND, ROOM } from './salon.js';
import { HALL, BAY_X, BAY_W, BAYS } from './hall.js';
import { BONES } from '../people/body.js';
import { Stylist } from './stylist.js';
import { GI } from '../gfx/giShader.js';

const SALON_TINT = [0.1, 0.09, 0.1]; // (what of the key light still reaches its shadows: the warm room's bounce)

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// framings: which part of you, how much room around it, a little orbit (radians round you) and how far down we look
export const FOCUS = {
  full: { part: 'full', pad: 1.16, orbit: 0.16, pitch: 0.12 },
  upper: { part: 'upper', pad: 1.2, orbit: 0.2, pitch: 0.08 },
  head: { part: 'head', pad: 1, orbit: 0.24, pitch: 0.03 },
  legs: { part: 'legs', pad: 1.15, orbit: 0.1, pitch: 0.2 },
  feet: { part: 'feet', pad: 1, orbit: -0.18, pitch: 0.42 },
  back: { part: 'upper', pad: 1.2, orbit: 0.2, pitch: 0.1 },
};
export const SHOTS = {
  // the way in: from the front corner by the counter, the whole salon, the mirror glowing at the back
  wide: { pos: [2.05, 1.62, 2.45], look: [-0.45, 1.05, -1.35], fov: 54, free: true },
  // over the stylist's shoulder, into the mirror
  mirror: { pos: [0.62, 1.38, 0.55], look: [-0.05, 1.22, -2.3], fov: 40, free: true },
  // the waiting area (dryers and sofa), looking back toward the chair
  dryers: { pos: [-0.8, 1.5, 2.6], look: [-1.6, 0.9, -0.8], fov: 48, free: true },
};
const FOV = 34, MIN_SPAN = 0.3;
export const REST_YAW = 0.32; // three-quarters on: where you (or the chair) settle when left alone

const OUT_VS = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const OUT_FS = /* glsl */`
  uniform sampler2D tScene, tDepth;
  uniform vec2 uRes; uniform float uNear, uFar, uWidth, uFade, uExposure, uBiz;
  uniform vec3 uInk, uInkK, uLift, uFadeCol, uBizA, uBizB, uBizC, uBizD;
  varying vec2 vUv;
  float lin(vec2 uv) { float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear)); }
  vec3 neutral(vec3 c) {
    const float S = 0.76; const float D = 0.15;
    c *= uExposure;
    float x = min(c.r, min(c.g, c.b)); float off = x < 0.08 ? x - 6.25 * x * x : 0.04; c -= off;
    float peak = max(c.r, max(c.g, c.b)); if (peak < S) return c;
    float d = 1.0 - S; float np = 1.0 - d * d / (peak + d - S); c *= np / peak;
    float g = 1.0 - 1.0 / (D * (peak - np) + 1.0); return mix(c, vec3(np), g);
  }
  vec3 srgb(vec3 c) { c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
  void main() {
    vec4 col = texture2D(tScene, vUv);
    if (any(isnan(col.rgb)) || any(isinf(col.rgb))) col.rgb = vec3(0.0);
    col.rgb = min(col.rgb, vec3(64.0));
    vec2 o = uWidth / uRes;
    float d = lin(vUv);
    float dl = lin(vUv - vec2(o.x, 0.0)), dr = lin(vUv + vec2(o.x, 0.0));
    float du = lin(vUv + vec2(0.0, o.y)), dd = lin(vUv - vec2(0.0, o.y));
    float lap = abs(dl + dr + du + dd - 4.0 * d) / d;
    float jump = max(max(abs(dl - d), abs(dr - d)), max(abs(du - d), abs(dd - d))) / d;
    float skin = step(col.a, 0.75) * step(0.25, col.a);
    float e = max(smoothstep(0.05, 0.12, lap) * (1.0 - skin), smoothstep(0.08, 0.16, jump) * (1.0 - 0.5 * skin));
    vec3 c = mix(col.rgb, col.rgb * uInkK + uInk * 0.4, e * 0.4);
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(l), c, 0.9);
    c = 0.18 * pow(max(c, vec3(0.0)) / 0.18, vec3(0.9));
    c += uLift * (0.05 / (0.05 + l));
    c += vec3(0.004, 0.0018, -0.0012) * smoothstep(0.15, 1.2, l);
    vec2 v = vUv - 0.5;
    c *= 1.0 - 0.14 * smoothstep(0.08, 0.55, dot(v, v) * 1.6);
    vec3 outc = srgb(neutral(c));
    // the dramatic moment: the anime's colour-shifted frame (src/jojo/impact.js): three flat bands read from a softened
    // copy (four taps three pixels out, so texture detail never speckles the bands), the deepest shadows and every
    // depth edge in solid ink; in and out as a three-step diagonal wipe (uBiz 0..1 is stepped, never a cross-fade)
    float bz = floor(uBiz * 3.0 + 0.5) / 3.0;
    if (bz > 0.01) {
      vec2 q = gl_FragCoord.xy / uRes;
      float w = q.x * 0.62 + (1.0 - q.y) * 0.38 + fract(gl_FragCoord.y / (uRes.y * 0.05)) * 0.05;
      if (w < bz * 1.06) {
        vec2 b = 3.0 * uWidth / uRes;
        vec3 s4 = texture2D(tScene, vUv + vec2(b.x, b.y)).rgb + texture2D(tScene, vUv - vec2(b.x, b.y)).rgb + texture2D(tScene, vUv + vec2(b.x, -b.y)).rgb + texture2D(tScene, vUv + vec2(-b.x, b.y)).rgb;
        float L = dot(srgb(neutral(min(s4 * 0.25, vec3(64.0)))), vec3(0.299, 0.587, 0.114));
        vec3 duo = L < 0.3 ? uBizB : L < 0.6 ? uBizC : uBizD;
        if (L < 0.08 || e > 0.5) duo = uBizA;
        outc = duo;
      }
    }
    gl_FragColor = vec4(mix(uFadeCol, outc, uFade), 1.0);
  }`;
const srgbCol = (h) => new THREE.Color().setStyle(h, THREE.SRGBColorSpace).convertLinearToSRGB();

export class Stage {
  constructor(game, host) {
    this.game = game;
    const cv = this.canvas = document.createElement('canvas');
    cv.className = 'sl-canvas';
    host.appendChild(cv);
    const q = game.renderer?.qualityName || 'medium';
    this.cheap = q === 'verylow' || q === 'low';
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping; // (the output pass does it)
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x2a1828);
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 30);
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.cheap ? 0 : 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.out = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: this.rt.texture }, tDepth: { value: this.rt.depthTexture }, uRes: { value: new THREE.Vector2(4, 4) },
        uNear: { value: this.camera.near }, uFar: { value: this.camera.far }, uWidth: { value: 1 }, uExposure: { value: 1.16 },
        uInk: { value: new THREE.Color(0x1c1016) }, uInkK: { value: new THREE.Color(0.24, 0.2, 0.28) }, uLift: { value: new THREE.Color(0.006, 0.004, 0.009) },
        uFade: { value: 1 }, uFadeCol: { value: srgbCol('#2a1828') },
        uBiz: { value: 0 }, uBizA: { value: srgbCol('#1c0616') }, uBizB: { value: srgbCol('#5a1650') }, uBizC: { value: srgbCol('#ff5a9a') }, uBizD: { value: srgbCol('#ffe6a8') },
      },
      vertexShader: OUT_VS, fragmentShader: OUT_FS, depthTest: false, depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.out);
    this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene();
    this.quadScene.add(this.quad);
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    // you: standing (a pivot on the rug you turn on) or seated (in the chair's pivot, which spins)
    this.standPivot = new THREE.Group();
    this.standPivot.position.set(STAND.x, 0, STAND.z);
    this.scene.add(this.standPivot);
    this.mode = 'sit'; // 'sit' | 'stand' | 'moving' | 'walk'
    this.restYaw = REST_YAW * 0.5; // (standing, left alone: where you settle)
    this.route = []; this.cut = null; this.viewBox = null; this.viewDir = new THREE.Vector3(0, 0.2, 1);
    this.yaw = REST_YAW; this.yawVel = 0; this.idleT = 0; this.poseYaw = null; this.poseT = 0;
    this.chairYaw = 0; this.chairGoal = 0; this.chairSpin = null;
    this.focus = 'upper'; this.zoomK = 1;
    this.cam = { pos: new THREE.Vector3(0, 1.4, 2), look: new THREE.Vector3(0, 1, -1), fov: FOV, roll: 0 };
    this.goal = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: FOV, roll: 0 };
    this.shotGoal = null; this.camRate = 4.2;
    this.squashT = 1; this.hopT = 1; this.t = 0; this.fade = 1; this.biz = 0; this.bizGoal = 0;
    this.rectCSS = { x: 0, y: 0, w: innerWidth, h: innerHeight };
    this.me = null;
    this._v = new THREE.Vector3(); this._v2 = new THREE.Vector3(); this._v3 = new THREE.Vector3();
  }

  /** The set, the stylist, the mirror's reflection; shaders compiled off the main thread where the GPU allows. */
  async load() {
    this.set = await buildSalon(this.game, { cheap: this.cheap });
    if (this.disposed) { this.set.dispose(); return; }
    this.scene.add(this.set.group);
    this.chair = this.set.chair;
    this.seat = this.set.seat;
    // the mirror's live reflection (rounded like its glass), slightly smoky; a painted glass shows on the cheap presets
    const m = this.set.mirror;
    if (m.group && !this.cheap) {
      const G = m.glass, s = new THREE.Shape(), w = G.w / 2, h = G.h / 2, r = G.r;
      s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h);
      s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
      const pr = Math.min(devicePixelRatio || 1, 2);
      this.reflector = new Reflector(new THREE.ShapeGeometry(s, 4), { textureWidth: Math.round(900 * pr), textureHeight: Math.round(690 * pr), color: 0xc8c2c4, clipBias: 0.002, multisample: 0 });
      this.reflector.position.set(0, G.y, G.z + 0.0015);
      m.group.add(this.reflector);
    }
    this.stylist = new Stylist(this);
    this.scene.add(this.stylist.root);
    this.stylist.goTo('greet', true);
    this.updateCamera(1, true);
    const r = this.renderer;
    try {
      if (r.extensions.has('KHR_parallel_shader_compile')) await r.compileAsync(this.scene, this.camera);
      else r.compile(this.scene, this.camera);
    } catch { /* compiled on first draw instead */ }
  }

  get height() { return this.me?.height || 1.65; }

  // ------------------------------------------------------------------------------------------ you
  /** Build (or rebuild) you in a look. opts.pop: a little squash as the new piece goes on. */
  setLook(look, opts = {}) {
    const old = this.me;
    const h = createAvatarHuman(normalizeAvatar(look), { lazy: false });
    h.shiftTarget = 0.6; h.shiftT = 1e9; h.fidgetT = 1e9;
    h.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
    this.me = h;
    if (old) {
      // the new you takes over exactly where the old one was (seat, pose, gesture are re-made)
      h.root.position.copy(old.root.position); h.root.rotation.copy(old.root.rotation);
      old.root.parent?.add(h.root);
      old.dispose(); old.root.removeFromParent();
    } else this.placeMe();
    if (this.mode === 'sit') { h.sit(this.seat.y); h.sitK = 1; h.sitV = 0; }
    for (let i = 0; i < 3; i++) h.update(1 / 30, {});
    this.measureSole();
    if (opts.pop) this.squash(opts.pop === 'big' ? 0.8 : 0.55);
    return h;
  }

  /** Put you where the mode says: in the chair (its pivot) or on the rug (the standing pivot). */
  placeMe() {
    const h = this.me;
    if (!h) return;
    if (this.mode === 'sit') {
      this.chair.add(h.root);
      h.root.position.set(0, 0, this.seat.z + 0.1 * h.height / 1.7);
      h.root.rotation.set(0, 0, 0);
      h.sit(this.seat.y); h.sitK = 1; h.sitV = 0;
    } else {
      this.standPivot.add(h.root);
      h.root.position.set(0, 0, 0); h.root.rotation.set(0, 0, 0);
      h.sit(0); h.sitK = 0; h.sitV = 0;
      this.measureSole();
      h.root.position.y = this.soleY;
    }
  }

  /** Standing: lift (or lower) you so your lowest point (the soles of whatever shoes, as posed now) rests exactly on
   *  the rug's top. */
  measureSole() {
    const h = this.me;
    if (!h || this.mode !== 'stand') return;
    const y0 = h.root.position.y;
    h.root.position.y = 0;
    h.root.updateWorldMatrix(true, true);
    const base = h.root.getWorldPosition(this._v).y;
    let low = Infinity;
    const b = new THREE.Box3();
    h.root.traverse((o) => {
      if (!o.isMesh || !o.visible || !o.geometry) return;
      if (o.isSkinnedMesh) o.computeBoundingBox(); else if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.isSkinnedMesh ? o.boundingBox : o.geometry.boundingBox;
      if (!bb || bb.isEmpty()) return;
      b.copy(bb).applyMatrix4(o.matrixWorld);
      low = Math.min(low, b.min.y);
    });
    h.root.position.y = y0;
    const fy = this.floorAt(this.standPivot.position.x, this.standPivot.position.z);
    this.soleY = Number.isFinite(low) ? fy - (low - base) : fy;
    this.soleOff = this.soleY - fy; // (how far your root sits over the floor: kept as you walk over a platform's edge)
  }

  /** The floor's height under a point: the rug round the chair is a little proud of the tiles. */
  floorAt(x, z) {
    // (the scale's platform and the height rule's footboard, src/dressing/rooms.js floors)
    for (const f of this.set?.extra?.floors || []) if (Math.abs(x - f.x) < f.hw && Math.abs(z - f.z) < f.hd) return f.y;
    return Math.abs(x - CHAIR.x) < 0.92 && Math.abs(z - (CHAIR.z + 0.15)) < 0.92 ? STAND.y : 0;
  }

  /** Stand up out of the chair and step onto the rug (about 0.8 s). */
  standUp() {
    if (this.mode === 'stand' || !this.me) return;
    this.chairGoal = 0; // (face the room first)
    this.standPivot.position.set(STAND.x, 0, STAND.z);
    this.transition = { to: 'stand', t: 0, dur: 0.85, from: this.me.root.getWorldPosition(new THREE.Vector3()), yaw0: this.chair.rotation.y };
    this.mode = 'moving';
    this.me.sit(0);
    this.scene.attach(this.me.root);
    if (!this.route.length) this.stylist.goTo('stand');
  }

  /** Back into the chair. */
  sit() {
    if (this.mode === 'sit' || !this.me) return;
    this.transition = { to: 'sit', t: 0, dur: 0.85, from: this.me.root.getWorldPosition(new THREE.Vector3()), yaw0: this.me.root.getWorldQuaternion(new THREE.Quaternion()) };
    this.mode = 'moving';
    this.scene.attach(this.me.root);
    this.me.sit(this.seat.y);
    this.chairGoal = 0;
    this.stylist.goTo('work');
  }

  stepTransition(dt) {
    const T = this.transition, h = this.me;
    if (!T || !h) return;
    T.t += dt;
    const k = smooth(T.t / T.dur);
    const seatW = this.chair.localToWorld(this._v.set(0, 0, this.seat.z + 0.1 * h.height / 1.7));
    const to = T.to === 'stand' ? this._v2.copy(STAND) : this._v2.copy(seatW);
    // a little arc (lift the feet off the footrest) on the way
    h.root.position.lerpVectors(T.from, to, k);
    h.root.rotation.set(0, lerp(this.chair.rotation.y, T.to === 'stand' ? this.standPivot.rotation.y : this.chair.rotation.y, k), 0);
    if (T.t >= T.dur) {
      this.transition = null;
      this.mode = T.to;
      this.placeMe();
    }
  }

  /** Spin the chair (with you in it): turns, over dur seconds, ending facing the room. */
  spinChair(turns = 1, dur = 0.9) { this.chairSpin = { t: 0, dur, from: this.chair.rotation.y, to: Math.round(this.chair.rotation.y / (Math.PI * 2)) * Math.PI * 2 + turns * Math.PI * 2 }; }
  /** Face the chair somewhere (0 = the room, PI = the mirror). */
  turnChair(yaw, instant = false) { this.chairGoal = yaw; if (instant) { this.chair.rotation.y = yaw; this.chairYaw = yaw; } }

  // ------------------------------------------------------------------------------------------ getting about
  /**
   * Walk to a spot { x, z, ry } (world): out of the chair first if you're in it, back along the aisle in front of the
   * rooms if it's in another bay, into the chair at the end (opts.sit). A long way (more than a room over) is a quick
   * cut instead (opts.cut forces one, opts.instant puts you there now). Haiko walks along too (opts.her: her spot).
   * Resolves when you're there.
   */
  walkTo(spot, { sit = false, cut = null, instant = false, her = null } = {}) {
    if (!this.me) return Promise.resolve();
    this.route.forEach((r) => r.done?.()); this.route = [];
    const from = this.whereAmI();
    const far = Math.abs(spot.x - from.x) > BAY_W * 1.4;
    const steps = [];
    if (instant || (cut ?? far)) {
      steps.push({ kind: 'cut', spot, sit, her, instant });
    } else {
      if (this.mode === 'sit' || (this.mode === 'moving' && this.transition?.to === 'sit')) steps.push({ kind: 'stand' });
      const pts = [];
      const lane = HALL.lane, other = Math.abs(spot.x - from.x) > BAY_W * 0.5;
      if (other) { pts.push(new THREE.Vector3(from.x + (spot.x > from.x ? 0.35 : -0.35), 0, lane)); pts.push(new THREE.Vector3(spot.x + (spot.x > from.x ? -0.35 : 0.35), 0, lane)); }
      const end = sit ? new THREE.Vector3(STAND.x, 0, STAND.z) : new THREE.Vector3(spot.x, 0, spot.z);
      pts.push(end);
      steps.push({ kind: 'walk', pts, ry: sit ? 0 : spot.ry });
      if (sit) steps.push({ kind: 'sit' });
      if (her) this.stylist?.goTo(her, false, { follow: true });
    }
    return new Promise((res) => { steps[steps.length - 1].done = res; this.route = steps; });
  }
  /** Where you are on the floor now (world x, z). */
  whereAmI() {
    const v = this._wa || (this._wa = new THREE.Vector3());
    if (this.me) this.me.root.getWorldPosition(v); else v.set(0, 0, 0);
    return v;
  }
  /** Follow the route a step. */
  stepRoute(dt) {
    const R = this.route[0];
    if (!R) return;
    const fin = () => { this.route.shift(); R.done?.(); };
    if (R.kind === 'stand') {
      if (!R.started) { R.started = true; if (this.mode === 'sit') this.standUp(); }
      if (this.mode === 'stand') fin();
      return;
    }
    if (R.kind === 'sit') {
      if (!R.started) { R.started = true; this.yaw = 0; this.sit(); }
      if (this.mode === 'sit') fin();
      return;
    }
    if (R.kind === 'cut') {
      // a quick dip to the salon's plum and back, you (and Haiko) already there
      if (!R.started) { R.started = true; R.t = 0; R.swapped = false; this.cut = R; }
      R.t += dt;
      const D = R.instant ? 0 : 0.2;
      if (!R.swapped && R.t >= D) {
        R.swapped = true;
        this.transition = null; this.chairSpin = null;
        if (R.sit) { this.mode = 'sit'; this.chairGoal = 0; this.chair.rotation.y = 0; this.placeMe(); this.stylist?.goTo('work', true); }
        else {
          this.mode = 'stand';
          this.standPivot.position.set(R.spot.x, 0, R.spot.z);
          this.yaw = R.spot.ry ?? 0; this.restYaw = this.yaw; this.poseYaw = null; this.yawVel = 0;
          this.standPivot.rotation.y = this.yaw;
          this.placeMe();
          if (R.her) this.stylist?.goTo(R.her, true);
        }
        this.updateCamera(1, true);
      }
      const k = R.t < D ? R.t / D : (R.t - D) / 0.28;
      this.fade = R.instant ? 1 : R.t < D ? 1 - Math.floor(k * 4) / 4 : Math.min(1, Math.floor(k * 4 + 1) / 4);
      if (R.t >= D + 0.28 || R.instant) { this.fade = 1; this.cut = null; fin(); }
      return;
    }
    // walk: the standing pivot carries you along the points, turning to the way you go; your legs keep step
    if (this.mode === 'moving') return; // (still getting up)
    if (this.mode !== 'walk') {
      if (this.mode === 'sit') { this.route.unshift({ kind: 'stand' }); return; }
      this.mode = 'walk';
      this.me.root.position.y = this.soleY ?? 0;
    }
    const p = this.standPivot.position, goal = R.pts[0];
    const d = this._v.set(goal.x - p.x, 0, goal.z - p.z), dist = d.length();
    const last = R.pts.length === 1;
    const top = last ? 1.5 : 2.6, sp = Math.min(top, (R.v || 0.6) + dt * 4);
    R.v = sp;
    const v = Math.min(dist, sp * dt * (last ? Math.min(1, dist * 2.4 + 0.25) : 1));
    if (dist > 1e-4) {
      p.addScaledVector(d.normalize(), v);
      const want = Math.atan2(d.x, d.z);
      this.yaw += wrap(want - this.yaw) * Math.min(1, dt * 9);
      this.standPivot.rotation.y = this.yaw;
      if (this.soleOff != null) this.soleY = this.soleOff + this.floorAt(p.x, p.z);
    }
    this.walkSpeed = v / Math.max(1e-4, dt);
    if (dist - v < (last ? 0.01 : 0.12)) {
      R.pts.shift();
      if (!R.pts.length) {
        this.mode = 'stand'; this.walkSpeed = 0;
        this.restYaw = R.ry ?? 0; this.poseYaw = this.restYaw; this.poseT = 1.2; this.idleT = 0; this.yawVel = 0;
        this.measureSole();
        fin();
      }
    }
  }

  /** The camera frames a box (world Box3) in the room, from about dir; null: back to framing you. */
  setView(box, dir = null, cut = false) {
    this.viewBox = box ? box.clone() : null;
    if (dir) this.viewDir.set(...(dir.isVector3 ? dir.toArray() : dir)).normalize(); else this.viewDir.set(0, 0.2, 1).normalize();
    if (cut) this.updateCamera(1, true);
  }

  /** The view's camera: back from the box along dir as far as the front wall allows, the lens fitted so all of the
   *  box shows in the free part of the screen (whatever its shape). */
  viewGoal() {
    const B = this.viewBox, g = this.goal, ra = this.rectCSS, a = Math.max(0.3, ra.w / Math.max(1, ra.h));
    const c = B.getCenter(this._v3), sz = B.getSize(this._v2);
    const dir = this.viewDir;
    const base = THREE.MathUtils.degToRad(40) / 2;
    const fitH = Math.max(sz.y / 2, (sz.x / 2) / a);
    let dist = fitH / Math.tan(base) + sz.z / 2;
    const pos = g.pos.copy(c).addScaledVector(dir, dist);
    // (inside the hall: short of the windows, under the ceiling, between its ends)
    pos.z = Math.min(pos.z, ROOM.z1 - 0.14); pos.y = clamp(pos.y, 0.6, ROOM.h - 0.2); pos.x = clamp(pos.x, HALL.x0 + 0.25, HALL.x1 - 0.25);
    g.look.copy(c);
    // the lens: every corner of the box inside the frame (and clear of the side arrows: padX of the width each side)
    const f = this._f || (this._f = new THREE.Vector3()), r = this._r || (this._r = new THREE.Vector3()), u = this._u || (this._u = new THREE.Vector3());
    f.subVectors(c, pos).normalize(); r.crossVectors(f, this._up || (this._up = new THREE.Vector3(0, 1, 0))).normalize(); u.crossVectors(r, f);
    let need = 0.05;
    const q = this._q || (this._q = new THREE.Vector3());
    for (let i = 0; i < 8; i++) {
      q.set(i & 1 ? B.max.x : B.min.x, i & 2 ? B.max.y : B.min.y, i & 4 ? B.max.z : B.min.z).sub(pos);
      const z = Math.max(0.2, q.dot(f));
      need = Math.max(need, Math.abs(q.dot(u)) / z, Math.abs(q.dot(r)) / (z * a * (1 - 2 * (this.padX || 0))));
    }
    g.fov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan(need * 1.04)), 22, 74);
    g.roll = 0;
  }

  /** Show the rooms near the camera, hide the rest; the lights follow the room in view. */
  stepRooms() {
    const set = this.set;
    if (!set?.bays) return;
    const c = this.cam, x0 = Math.min(c.pos.x, c.look.x) - 3.4, x1 = Math.max(c.pos.x, c.look.x) + 3.4;
    for (const id of BAYS) { const bx = BAY_X[id]; set.bays[id].visible = bx + BAY_W / 2 > x0 && bx - BAY_W / 2 < x1; }
    const lx = clamp(c.look.x, HALL.x0 + BAY_W / 2, HALL.x1 - BAY_W / 2);
    if (Math.abs(lx - (this.lightX ?? 1e9)) > 0.01) { this.lightX = lx; set.lightAt(lx); }
  }

  /** Which part of you is under a screen point (CSS px): 'head' | 'face' | 'glasses' | 'top' | 'bottom' | 'shoes' | 'bag',
   *  and where (world); null if it's not you. */
  pickPart(clientX, clientY) {
    const h = this.me;
    if (!h) return null;
    const ray = this._ray || (this._ray = new THREE.Raycaster());
    ray.setFromCamera({ x: (clientX / innerWidth) * 2 - 1, y: -(clientY / innerHeight) * 2 + 1 }, this.camera);
    h.root.updateMatrixWorld(true);
    let hits = [];
    try { hits = ray.intersectObject(h.root, true); } catch { hits = []; }
    const hit = hits.find((x) => x.object.visible !== false && x.object.isMesh);
    if (!hit) {
      // (between the legs, past an arm: near enough is you, the part by height where the ray crosses your middle)
      if (!this.pick(clientX, clientY)) return null;
      const P = this.bodyPoints(), n = this._v.subVectors(this.camera.position, P.hips).setY(0).normalize();
      const pt = ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, P.hips), new THREE.Vector3());
      if (!pt) return null;
      const y = pt.y, H = this.height / 1.7;
      const part = y > P.head.y + 0.05 * H ? 'head' : y > P.head.y - 0.1 * H ? 'face' : y > P.hips.y - 0.02 ? 'top' : y > P.feet.y + 0.12 * H ? 'bottom' : 'shoes';
      return { part, point: pt, bone: null };
    }
    let bone = null;
    if (hit.object.isSkinnedMesh && hit.face) {
      const g = hit.object.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
      const tally = {};
      for (const i of [hit.face.a, hit.face.b, hit.face.c]) for (let k = 0; k < 4; k++) { const b = si.getComponent(i, k), w = sw.getComponent(i, k); tally[b] = (tally[b] || 0) + w; }
      const best = Object.entries(tally).sort((a, b) => b[1] - a[1])[0];
      bone = best ? BONES[+best[0]]?.[0] : null;
    } else {
      for (let o = hit.object; o && o !== h.root; o = o.parent) { if (o.isBone) { bone = o.name; break; } }
    }
    const P = this.bodyPoints(), y = hit.point.y, H = this.height;
    let part = 'top';
    if (bone === 'head' || bone === 'neck' || bone === 'tailL' || bone === 'tailR') {
      const eye = h.root.localToWorld(this._v.set(0, h.P.eyeY, 0)).y;
      if (!hit.object.isSkinnedMesh && y < eye + 0.035 * H / 1.7 && y > eye - 0.06 * H / 1.7) part = 'glasses';
      else if (y > eye + 0.045 * H / 1.7 || bone === 'tailL' || bone === 'tailR') part = 'head';
      else part = bone === 'neck' ? 'top' : 'face';
    } else if (bone === 'bag' || bone === 'box') part = 'bag';
    else if (bone === 'footL' || bone === 'footR') part = 'shoes';
    else if (bone === 'hips' || bone === 'skirt' || /^thigh|^shin/.test(bone || '')) part = y < P.feet.y + 0.1 * H / 1.7 ? 'shoes' : 'bottom';
    else if (/^hand/.test(bone || '') && !hit.object.isSkinnedMesh) part = 'bag';
    return { part, point: hit.point.clone(), bone };
  }

  squash(k = 1) { this.squashT = 0; this.squashK = k; }
  hop(k = 1) { this.hopT = 0; this.hopK = k; }

  /** A little reaction: a gesture and an expression. Seated: arms only. */
  react(kind = 'pose') {
    const h = this.me;
    if (!h) return;
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    const seated = this.mode !== 'stand';
    if (kind === 'wave') h.gesture('wave');
    else if (kind === 'pose') h.gesture(seated ? pick(['pose_point', 'pose_lean', 'pose_cross', 'peace']) : pick(['pose_tower', 'pose_frame', 'pose_coil', 'pose_point', 'pose_cross']));
    h.setExpression(kind === 'sad' ? 'sad' : 'happy', 1.6);
  }

  // ------------------------------------------------------------------------------------------ the camera
  /** The part of the screen the panel leaves free (CSS px): you're framed in it. */
  layout(rect) {
    const r = this.renderer;
    const pr = this.game.renderer?.pixelRatioFor?.() ?? Math.min(devicePixelRatio || 1, 2);
    const W = innerWidth, H = innerHeight;
    if (W !== this.W || H !== this.H || pr !== this.pr) {
      this.W = W; this.H = H; this.pr = pr;
      r.setPixelRatio(pr);
      r.setSize(W, H);
      const w = Math.max(1, Math.round(W * pr)), h = Math.max(1, Math.round(H * pr));
      this.rt.setSize(w, h);
      this.out.uniforms.uRes.value.set(w, h);
      this.out.uniforms.uWidth.value = Math.max(1, pr);
    }
    this.rectCSS = rect;
  }

  /** Frame a part of you; instant = cut. */
  zoomTo(name, instant = false) {
    if (!FOCUS[name]) return;
    this.focus = name; this.zoomK = 1; this.shotGoal = null;
    if (instant) this.updateCamera(1, true);
  }
  /** Zoom by a factor (< 1 = closer) on the current framing. */
  zoomBy(f) { this.zoomK = clamp(this.zoomK * f, 0.45, 1.6); this.shotGoal = null; }

  /** A fixed shot (a name in SHOTS or { pos, look, fov, roll }); cut = no easing. rate: how fast it eases. */
  shot(s, { cut = false, rate = 4.2 } = {}) {
    const S = typeof s === 'string' ? SHOTS[s] : s;
    if (!S) return;
    this.shotGoal = { pos: new THREE.Vector3(...(S.pos.isVector3 ? S.pos.toArray() : S.pos)), look: new THREE.Vector3(...(S.look.isVector3 ? S.look.toArray() : S.look)), fov: S.fov ?? FOV, roll: S.roll ?? 0, free: !!S.free };
    this.camRate = rate;
    if (cut) this.updateCamera(1, true);
  }
  /** Back to framing you. */
  release(rate = 4.2) { this.shotGoal = null; this.camRate = rate; }

  /** Where your parts are now (world): head, the top of your head, your hips, your soles. */
  bodyPoints() {
    const h = this.me, V = this.bp || (this.bp = { head: new THREE.Vector3(), top: new THREE.Vector3(), hips: new THREE.Vector3(), feet: new THREE.Vector3(), chest: new THREE.Vector3() });
    if (!h) { V.head.set(0, 1.5, CHAIR.z); V.top.set(0, 1.62, CHAIR.z); V.hips.set(0, 0.7, CHAIR.z); V.feet.set(0, 0.05, CHAIR.z + 0.4); V.chest.set(0, 1.1, CHAIR.z); return V; }
    h.root.updateWorldMatrix(true, true);
    const b = h.b, H = h.height;
    b.head.getWorldPosition(V.head);
    V.top.copy(V.head); V.top.y += 0.14 * H / 1.7;
    b.hips.getWorldPosition(V.hips);
    b.chest.getWorldPosition(V.chest);
    b.footL.getWorldPosition(this._v); b.footR.getWorldPosition(this._v2);
    V.feet.addVectors(this._v, this._v2).multiplyScalar(0.5); V.feet.y = Math.min(this._v.y, this._v2.y) - 0.07 * H / 1.7;
    return V;
  }

  /** The framing's camera goal: a centre, the height to fit, a direction out toward the room. */
  framingGoal() {
    const F = FOCUS[this.focus] || FOCUS.full, P = this.bodyPoints(), H = this.height;
    let c, span;
    if (F.part === 'head') { c = this._v3.copy(P.head); c.y += 0.0 * H / 1.7; span = 0.74 * H / 1.7; }
    else if (F.part === 'upper') { const top = P.top.y + 0.06, bot = P.hips.y - 0.12; c = this._v3.copy(P.chest); c.y = (top + bot) / 2; span = (top - bot) * F.pad; }
    else if (F.part === 'legs') { const top = P.hips.y + 0.12, bot = P.feet.y - 0.04; c = this._v3.copy(P.hips); c.y = (top + bot) / 2; span = (top - bot) * F.pad; }
    else if (F.part === 'feet') { c = this._v3.copy(P.feet); c.y += 0.1; span = 0.44; }
    else { const top = P.top.y + 0.08, bot = Math.min(P.feet.y, this.mode === 'stand' ? 0 : P.feet.y) - 0.05; c = this._v3.copy(P.hips); c.y = (top + bot) / 2; span = (top - bot) * F.pad; }
    span = Math.max(MIN_SPAN, span * this.zoomK);
    // seated, a two-shot: the framing leans toward Haiko at your right hand, so she's in the picture with you
    if (this.mode === 'sit' && (F.part === 'head' || F.part === 'upper')) c.x -= (F.part === 'head' ? 0.16 : 0.22) * span;
    // the direction: out toward the room (+z), orbited a little, pitched down
    const az = F.orbit, pitch = F.pitch + (this.zoomK < 0.8 ? 0 : 0);
    const dir = this._v2.set(Math.sin(az) * Math.cos(pitch), Math.sin(pitch), Math.cos(az) * Math.cos(pitch));
    const half = THREE.MathUtils.degToRad(FOV / 2);
    let dist = (span / 2) / Math.tan(half), fov = FOV;
    // stand back as far as the room allows (the front wall), past that a wider lens
    const maxD = Math.max(0.6, (ROOM.z1 - 0.25 - c.z) / Math.max(0.2, dir.z));
    if (dist > maxD) { fov = THREE.MathUtils.radToDeg(2 * Math.atan((span / 2) / maxD)); dist = maxD; }
    this.goal.look.copy(c);
    this.goal.pos.copy(c).addScaledVector(dir, dist);
    this.goal.fov = fov; this.goal.roll = 0;
  }

  updateCamera(dt, cut = false) {
    if (this.shotGoal) { const S = this.shotGoal; this.goal.pos.copy(S.pos); this.goal.look.copy(S.look); this.goal.fov = S.fov; this.goal.roll = S.roll; }
    else if (this.viewBox) this.viewGoal();
    else this.framingGoal();
    const c = this.cam, g = this.goal, k = cut ? 1 : 1 - Math.exp(-dt * this.camRate);
    c.pos.lerp(g.pos, k); c.look.lerp(g.look, k); c.fov = lerp(c.fov, g.fov, k); c.roll = lerp(c.roll, g.roll, k);
    const cam = this.camera;
    cam.position.copy(c.pos);
    cam.up.set(0, 1, 0);
    cam.lookAt(c.look);
    if (c.roll) cam.rotateZ(c.roll);
    cam.updateMatrixWorld();
    // projection: the free part of the screen gets the view, centred in it (a shot uses the whole screen when free)
    const W = this.W || innerWidth, Hh = this.H || innerHeight, want = this.shotGoal?.free ? { x: 0, y: 0, w: W, h: Hh } : this.rectCSS;
    const ra = this.projRect || (this.projRect = { ...want });
    for (const key of ['x', 'y', 'w', 'h']) ra[key] = cut ? want[key] : lerp(ra[key], want[key], k);
    const P = cam.projectionMatrix, e = P.elements, t = 1 / Math.tan(THREE.MathUtils.degToRad(c.fov / 2));
    P.makePerspective(-1, 1, 1, -1, cam.near, cam.far);
    e[0] = (ra.h / W) * t; e[5] = (ra.h / Hh) * t;
    e[8] = -(((ra.x + ra.w / 2) / W) * 2 - 1); e[9] = -(1 - ((ra.y + ra.h * 0.5) / Hh) * 2);
    cam.projectionMatrixInverse.copy(P).invert();
    cam.fov = c.fov;
  }

  // ------------------------------------------------------------------------------------------ per frame
  frame(dt) {
    this.t += dt;
    const h = this.me;
    // turning: standing, you turn on the spot; seated, the chair turns (drag, fling, a pose, settle back)
    if (this.mode === 'stand') {
      if (this.dragging) this.idleT = 0;
      else if (this.poseYaw != null) {
        this.yaw += wrap(this.poseYaw - this.yaw) * Math.min(1, dt * 4);
        if ((this.poseT -= dt) <= 0) { this.poseYaw = null; this.idleT = 0; }
      } else {
        this.yawVel *= Math.exp(-dt * 2.6);
        if (Math.abs(this.yawVel) < 0.02) this.yawVel = 0;
        this.yaw += this.yawVel * dt;
        if (!this.yawVel && (this.idleT += dt) > 6) this.yaw += wrap(this.restYaw - this.yaw) * Math.min(1, dt * 1.2);
      }
      this.standPivot.rotation.y = this.yaw;
    }
    if (this.chair) {
      if (this.chairSpin) {
        const S = this.chairSpin; S.t += dt;
        const k = S.t / S.dur, e = k < 1 ? 1 - Math.pow(1 - k, 3) : 1;
        this.chair.rotation.y = lerp(S.from, S.to, e);
        if (k >= 1) { this.chairSpin = null; this.chair.rotation.y = wrap(this.chair.rotation.y); this.chairYaw = this.chair.rotation.y; }
      } else if (this.mode !== 'stand' && this.dragging) { /* the drag sets it */ } else {
        if (this.mode !== 'stand' && this.chairVel) {
          this.chairVel *= Math.exp(-dt * 2.4);
          if (Math.abs(this.chairVel) < 0.03) this.chairVel = 0;
          this.chair.rotation.y += this.chairVel * dt;
          this.chairIdle = 0;
        } else {
          this.chairIdle = (this.chairIdle || 0) + dt;
          const goal = this.poseYaw != null && this.mode === 'sit' ? this.poseYaw : this.chairGoal;
          if (this.mode === 'sit' && this.poseYaw != null && (this.poseT -= dt) <= 0) this.poseYaw = null;
          if (this.chairIdle > (this.poseYaw != null ? 0 : 3.5) || this.mode !== 'sit') this.chair.rotation.y += wrap(goal - this.chair.rotation.y) * Math.min(1, dt * 3);
        }
      }
    }
    this.stepTransition(dt);
    this.stepRoute(dt);
    // squash, hop (on the you inside the pivot)
    let sy = 1, hy = 0;
    if (this.squashT < 1) {
      this.squashT = Math.min(1, this.squashT + dt / 0.42);
      const s = this.squashT, K = this.squashK || 1;
      sy = 1 + K * Math.sin(s * Math.PI * 2.5) * (1 - s) * 0.08;
    }
    if (this.hopT < 1 && this.mode === 'stand') {
      this.hopT = Math.min(1, this.hopT + dt / 0.36);
      hy = Math.sin(this.hopT * Math.PI) * 0.05 * (this.hopK || 1);
    }
    if (h) {
      h.root.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
      if (this.mode === 'stand' || this.mode === 'walk') h.root.position.y = hy + (this.soleY ?? 0);
      h.update(Math.min(dt, 0.05), { speed: this.mode === 'walk' ? this.walkSpeed || 0 : 0, lookAt: this.mode === 'walk' ? null : this.lookAtFor(h) });
    }
    this.stylist?.update(dt);
    this.set?.update(dt);
    // the colour-shifted frame steps toward its goal, a third every 0.05 s (a wipe in, a wipe out)
    this.bizT = (this.bizT || 0) + dt;
    if (this.bizT >= 0.05) { this.bizT = 0; this.biz = this.bizGoal > this.biz ? Math.min(this.bizGoal, this.biz + 1 / 3) : Math.max(this.bizGoal, this.biz - 1 / 3); }
    this.updateCamera(dt);
    this.stepRooms();
    this.fx?.update(dt);
    if (!this.noRender) this.render();
  }

  /** What you look at: the camera mostly (you're checking yourself out), the stylist when she talks. */
  lookAtFor(h) {
    if (this.lookAt === 'stylist' && this.stylist) return this.stylist.headPos();
    return this.camera.position;
  }

  render() {
    const r = this.renderer;
    if (!this.set) { r.setRenderTarget(null); r.setClearColor(0x2a1828, 1); r.clear(); return; }
    this.out.uniforms.uFade.value = this.fade;
    this.out.uniforms.uBiz.value = this.biz;
    // (the game's room light uniforms are shared by every lit material: none of the game's rooms, its probe volume or its
    // sky-tinted shade reach the salon, which has its own renderer and lights)
    const sv = [GI.ggPVOn.value, GI.ggPVTex.value, GI.ggEnvBox.value], tint = GI.ggShadowTint.value, st = SALON_TINT;
    const tv = [tint.x, tint.y, tint.z];
    GI.ggPVOn.value = 0; GI.ggPVTex.value = null; GI.ggEnvBox.value = 0; tint.set(st[0], st[1], st[2]);
    try {
      r.setRenderTarget(this.rt);
      r.render(this.scene, this.camera);
    } finally { [GI.ggPVOn.value, GI.ggPVTex.value, GI.ggEnvBox.value] = sv; tint.set(tv[0], tv[1], tv[2]); }
    r.setRenderTarget(null);
    r.render(this.quadScene, this.quadCam);
  }

  /** World position -> CSS px on the screen. */
  toScreen(v) {
    const p = this._sv || (this._sv = new THREE.Vector3());
    p.copy(v).project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (1 - (p.y * 0.5 + 0.5)) * innerHeight, behind: p.z > 1 };
  }
  headScreen(h = this.me) { if (!h) return { x: innerWidth / 2, y: innerHeight / 3 }; return this.toScreen(h.headTop(this._v)); }

  /** Is a screen point (CSS px) on you? */
  pick(clientX, clientY) {
    if (!this.me) return false;
    const ray = this._ray || (this._ray = new THREE.Raycaster());
    ray.setFromCamera({ x: (clientX / innerWidth) * 2 - 1, y: -(clientY / innerHeight) * 2 + 1 }, this.camera);
    const P = this.bodyPoints();
    const box = new THREE.Box3().setFromCenterAndSize(this._v.copy(P.hips).setY((P.top.y + P.feet.y) / 2), this._v2.set(0.7, P.top.y - P.feet.y + 0.1, 0.7));
    return ray.ray.intersectsBox(box);
  }

  dispose() {
    this.disposed = true;
    this.me?.dispose(); this.me?.root.removeFromParent(); this.me = null;
    this.stylist?.dispose(); this.stylist = null;
    if (this.reflector) { this.reflector.removeFromParent(); this.reflector.geometry.dispose(); this.reflector.dispose(); this.reflector = null; }
    this.set?.dispose(); this.set = null;
    this.quad.geometry.dispose(); this.out.dispose();
    this.rt.depthTexture?.dispose(); this.rt.dispose();
    this.scene.clear();
    const r = this.renderer;
    r.dispose();
    r.forceContextLoss();
    this.canvas.remove();
  }
}
