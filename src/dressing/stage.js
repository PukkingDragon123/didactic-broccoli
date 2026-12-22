// The salon's stage: its own canvas, renderer and scene (the game world is never touched), made when the salon opens and
// thrown away when it closes (renderer, targets, materials it made, the GL context itself). The set is Kaburagi, the
// barbershop on the lane (src/dressing/salon.js); you sit in its operating chair facing the room, the big mirrors behind
// you (their glass reflects the shop live, except on the cheapest presets); for the hair and the face the chair reclines
// (you lie back with it, the lamp swings in over your face) and for clothes you stand up and step down in front of it. Haiko's Stand
// (src/dressing/midnight.js) floats beside you and makes the changes.
// The camera has two modes, eased between (or cut, for a snap):
//   framing  you, framed on a part (full, upper, head, legs, feet, back) in the part of the screen the panel leaves free;
//            the framing reads your bones each frame (sitting or standing, whatever you're wearing), so it never guesses
//   shot     a fixed camera (position, look-at, lens, roll): the wide establishing shot, the JoJo-style snaps
// The picture goes through the game's own finish in one pass: the ink outline where depth jumps (people's skin kept
// clean), the gentle grade with cool-lifted darks, Khronos Neutral tone mapping, plus the shop's own touch for the
// dramatic moments: a stepped manga duotone (navy shadows, teal mids, amber and cream lights) that flashes in and fades.
//   const st = new Stage(game, host);  await st.load();  st.layout(freeRectCSS);  st.setLook(look, { pop });  st.frame(dt)
//   st.zoomTo(name), st.shot(name | { pos, look, fov, roll }, { cut }), st.release(), st.sit(), st.standUp(), st.spinChair(turns)
//   st.lieBack(on) (the chair reclines / sits up: only while you're in it), st.reclineK (0..1, where it is now)
//   st.me (your Human), st.stylist (src/dressing/stylist.js), st.stand (the Stand), st.headScreen(human) -> { x, y }, st.dispose()
//   st.preRender = (dt) => ...   called each frame once the camera has moved, just before the scene is drawn
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { createAvatarHuman, normalizeAvatar } from '../people/avatar.js';
import { buildSalon, CHAIR, STAND, ROOM } from './salon.js';
import { Stylist } from './stylist.js';
import { Midnight } from './midnight.js';
import { RECLINE } from './opchair.js';
import { GI } from '../gfx/giShader.js';

const SALON_TINT = [0.1, 0.09, 0.1]; // (what of the key light still reaches its shadows: the warm room's bounce)
const _q = new THREE.Quaternion(), _x = new THREE.Vector3(1, 0, 0);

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
  // the way in: from just inside the door, the whole shop, the mirrors at the back (the hood dryers stay back along
  // the right wall, off the lens)
  wide: { pos: [0.5, 1.68, 2.7], look: [-0.4, 1.0, -1.45], fov: 56, free: true },
  // over the stylist's shoulder, into the mirror
  mirror: { pos: [0.62, 1.38, 0.55], look: [-0.05, 1.22, -2.3], fov: 40, free: true },
  // in through the door: the shop as you step in off the lane
  door: { pos: [1.0, 1.6, 2.95], look: [-0.35, 1.1, -1.3], fov: 58, free: true },
  // from the waiting bench across to the hood dryers, the chair beyond
  dryers: { pos: [-1.45, 1.5, 2.6], look: [1.3, 0.95, -0.7], fov: 48, free: true },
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
    // the dramatic moment: a stepped duotone (four flat bands by brightness), ink lines darker
    if (uBiz > 0.001) {
      float L = dot(outc, vec3(0.299, 0.587, 0.114));
      vec3 duo = L < 0.22 ? uBizA : L < 0.45 ? uBizB : L < 0.72 ? uBizC : uBizD;
      duo = mix(duo, uBizA, e * 0.8);
      outc = mix(outc, duo, uBiz);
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
    // the mirrors: live on High and up; on Medium baked (re-rendered only once the view settles somewhere new, when your
    // look changes, and every few seconds while it's still: live they cost about a third of a Medium frame)
    this.mirrorLive = !this.cheap && q !== 'medium';
    this.bake = { first: true, dirty: true, still: 0, age: 0, prev: new Float32Array(16), pose: new Float32Array(16) };
    this.bakeNow = false;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping; // (the output pass does it)
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x141c24);
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 30);
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.cheap ? 0 : 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.out = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: this.rt.texture }, tDepth: { value: this.rt.depthTexture }, uRes: { value: new THREE.Vector2(4, 4) },
        uNear: { value: this.camera.near }, uFar: { value: this.camera.far }, uWidth: { value: 1 }, uExposure: { value: 1.16 },
        uInk: { value: new THREE.Color(0x14161a) }, uInkK: { value: new THREE.Color(0.22, 0.22, 0.24) }, uLift: { value: new THREE.Color(0.004, 0.005, 0.007) },
        uFade: { value: 1 }, uFadeCol: { value: srgbCol('#141c24') },
        uBiz: { value: 0 }, uBizA: { value: srgbCol('#0e1a2e') }, uBizB: { value: srgbCol('#1f5e70') }, uBizC: { value: srgbCol('#e09a32') }, uBizD: { value: srgbCol('#fff0d0') },
      },
      vertexShader: OUT_VS, fragmentShader: OUT_FS, depthTest: false, depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.out);
    this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene();
    this.quadScene.add(this.quad);
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    // you: standing (a pivot on the floor you turn on) or seated (in the chair's pivot, which spins)
    this.standPivot = new THREE.Group();
    this.standPivot.position.set(STAND.x, 0, STAND.z);
    this.scene.add(this.standPivot);
    this.mode = 'sit'; // 'sit' | 'stand' | 'moving'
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
    this.cradle = this.set.cradle || this.chair; this.cradleAt = this.set.cradleAt || new THREE.Vector3();
    this.opchair = this.set.opchair || null;
    this.reclineOn = false;
    this.seat = this.set.seat;
    // the mirrors' live reflections (shaped like their glass), slightly smoky; the second station's at a lower resolution;
    // a painted glass shows on the cheap presets
    this.reflectors = [];
    for (const m of (this.cheap ? [] : this.set.mirrors || [this.set.mirror])) {
      if (!m.group) continue;
      const G = m.glass, s = new THREE.Shape(), w = G.w / 2, h = G.h / 2, r = G.r;
      s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h);
      s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
      const pr = Math.min(devicePixelRatio || 1, 2) * (m.minor ? 0.5 : 1);
      const rf = new Reflector(new THREE.ShapeGeometry(s, 4), { textureWidth: Math.round(900 * pr), textureHeight: Math.round(880 * pr), color: 0xc4cacc, clipBias: 0.002, multisample: 0 });
      rf.position.set(0, G.y, G.z + 0.0015);
      // baked (Medium): the reflection is only re-rendered on a bake frame; in between the glass keeps the last one
      // (its projection is fixed to the camera it was baked from, so it stays put on the glass)
      if (!this.mirrorLive) { const live = rf.onBeforeRender; rf.onBeforeRender = (...a) => { if (this.bakeNow) live.apply(rf, a); }; }
      m.group.add(rf);
      this.reflectors.push(rf);
    }
    this.reflector = this.reflectors[0] || null;
    this.stylist = new Stylist(this);
    this.scene.add(this.stylist.root);
    this.stylist.goTo('greet', true);
    this.stand = new Midnight(this);
    this.scene.add(this.stand.root);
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
    if (this.bake) this.bake.dirty = true; // (the baked mirrors show the new you)
    return h;
  }

  /** Put you where the mode says: in the chair (its pivot) or on your feet in front of it (the standing pivot). */
  placeMe() {
    const h = this.me;
    if (!h) return;
    if (this.mode === 'sit') {
      this.cradle.add(h.root);
      this.seatLocal(h.root.position);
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

  /** Where you sit, in the chair's cradle (it tilts back with you in it). */
  seatLocal(v) { return v.set(0, -this.cradleAt.y, this.seat.z + 0.1 * this.height / 1.7 - this.cradleAt.z); }

  /** Lie back in the chair (on) or sit up: for the close work on the hair and the face. Only while you're seated. */
  lieBack(on) { this.reclineOn = !!on; }
  get reclineK() { return this.opchair ? this.opchair.k : 0; }

  /** Standing: lift (or lower) you so your lowest point (the soles of whatever shoes, as posed now) rests exactly on
   *  the floor. */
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
    this.soleY = Number.isFinite(low) ? STAND.y - (low - base) : STAND.y;
  }

  /** Stand up out of the chair and step down in front of it (about 0.8 s). */
  standUp() {
    if (this.mode === 'stand' || !this.me) return;
    // (out of a reclined chair: it sits you up first)
    this.reclineOn = false;
    if (this.opchair && this.opchair.k > 0.02) { this.pendingStand = true; return; }
    this.pendingStand = false;
    this.chairGoal = 0; // (face the room first)
    this.transition = { to: 'stand', t: 0, dur: 0.85, from: this.me.root.getWorldPosition(new THREE.Vector3()), yaw0: this.chair.rotation.y };
    this.mode = 'moving';
    this.me.sit(0);
    this.scene.attach(this.me.root);
    this.stylist.goTo('stand');
  }

  /** Back into the chair. */
  sit() {
    this.pendingStand = false;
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
    const seatW = this.cradle.localToWorld(this.seatLocal(this._v));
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
  spinChair(turns = 1, dur = 0.9) { if (this.reclineOn || this.reclineK > 0.02) return; this.chairSpin = { t: 0, dur, from: this.chair.rotation.y, to: Math.round(this.chair.rotation.y / (Math.PI * 2)) * Math.PI * 2 + turns * Math.PI * 2 }; }
  /** Face the chair somewhere (0 = the room, PI = the mirror). */
  turnChair(yaw, instant = false) { this.chairGoal = yaw; if (instant) { this.chair.rotation.y = yaw; this.chairYaw = yaw; } }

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
    // (lying back in the chair, for the hair and the face: looked at from above, over your face, closer)
    const lie = this.mode === 'sit' && (F.part === 'head' || F.part === 'upper') ? smooth(this.reclineK) : 0;
    let c, span;
    if (F.part === 'head') { c = this._v3.copy(P.head); c.y += 0.0 * H / 1.7; span = (0.74 - 0.24 * lie) * H / 1.7; }
    else if (F.part === 'upper') { const top = P.top.y + 0.06, bot = P.hips.y - 0.12; c = this._v3.copy(P.chest); c.y = (top + bot) / 2; span = (top - bot) * F.pad; }
    else if (F.part === 'legs') { const top = P.hips.y + 0.12, bot = P.feet.y - 0.04; c = this._v3.copy(P.hips); c.y = (top + bot) / 2; span = (top - bot) * F.pad; }
    else if (F.part === 'feet') { c = this._v3.copy(P.feet); c.y += 0.1; span = 0.44; }
    else { const top = P.top.y + 0.08, bot = Math.min(P.feet.y, this.mode === 'stand' ? 0 : P.feet.y) - 0.05; c = this._v3.copy(P.hips); c.y = (top + bot) / 2; span = (top - bot) * F.pad; }
    span = Math.max(MIN_SPAN, span * this.zoomK);
    // seated, a two-shot: the framing leans toward Haiko at your right hand, so she's in the picture with you (not
    // lying back for the hair and the face: then it's your head, big, three-quarters on from her side, so she and the
    // Stand behind her are off the edge of the picture)
    if (this.mode === 'sit' && (F.part === 'head' || F.part === 'upper')) c.x -= (F.part === 'head' ? 0.16 : 0.22) * span * (1 - lie);
    // the direction: out toward the room (+z), orbited a little, pitched down
    const az = F.orbit * (1 - lie) - 0.3 * lie, pitch = F.pitch + 0.3 * lie;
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
        if (!this.yawVel && (this.idleT += dt) > 6) this.yaw += wrap(REST_YAW * 0.5 - this.yaw) * Math.min(1, dt * 1.2);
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
    // the chair: reclined while you're in it and the work wants it, the lamp aimed at your face
    if (this.opchair) {
      this.opchair.recline = this.reclineOn && this.mode === 'sit' ? 1 : 0;
      this.opchair.update(dt, h && this.mode !== 'stand' ? this.bodyPoints().head : null);
      if (this.pendingStand && this.opchair.k <= 0.02) this.standUp();
    }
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
      if (this.mode === 'stand') h.root.position.y = hy + (this.soleY ?? 0);
      h.update(Math.min(dt, 0.05), { lookAt: this.lookAtFor(h) });
      this.lieWithChair(h);
    }
    this.stylist?.update(dt);
    this.stand?.update(dt);
    this.set?.update(dt);
    // the duotone eases toward its goal (a flash in, a slower fade out)
    this.biz = lerp(this.biz, this.bizGoal, 1 - Math.exp(-dt * (this.bizGoal > this.biz ? 30 : 5)));
    this.updateCamera(dt);
    this.preRender?.(dt); // (what floats in front of the camera: the salon UI's carousel, src/dressing/carousel.js)
    if (this.reflectors?.length && !this.mirrorLive) this.stepBake(dt);
    if (!this.noRender) this.render();
  }

  /** Medium's baked mirrors: a bake once the camera has held still for a moment somewhere new (or your look changed, or a
   *  few seconds went by), never more than twice a second; the very first frame always bakes. */
  stepBake(dt) {
    const B = this.bake, cam = this.camera;
    cam.updateMatrixWorld();
    const m = cam.matrixWorld.elements;
    const off = (A) => Math.abs(m[12] - A[12]) + Math.abs(m[13] - A[13]) + Math.abs(m[14] - A[14]) + 2 * (Math.abs(m[8] - A[8]) + Math.abs(m[9] - A[9]) + Math.abs(m[10] - A[10]));
    B.still = off(B.prev) > 1e-4 ? 0 : B.still + dt;
    B.prev.set(m);
    B.age += dt;
    const want = B.first || ((B.dirty || off(B.pose) > 0.02 || B.age > 4) && B.still > 0.25 && B.age > 0.5);
    if (!want) return;
    this.bakeNow = true; B.first = false; B.dirty = false; B.age = 0; B.pose.set(m);
  }

  /** Lying back with the chair (after the pose is made: the rig untouched): your back along its back, your arms on the
   *  armrests, your shins up the leg rest, your head tipped up a little off the headrest toward the room. */
  lieWithChair(h) {
    const e = this.mode === 'sit' ? smooth(this.reclineK) : 0;
    if (e < 0.001) return;
    const b = h.b, back = RECLINE.back * e;
    b.spine.quaternion.premultiply(_q.setFromAxisAngle(_x, back * 0.8));
    b.chest.quaternion.premultiply(_q.setFromAxisAngle(_x, back * 0.2));
    b.neck.quaternion.premultiply(_q.setFromAxisAngle(_x, -back * 0.3));
    b.head.quaternion.premultiply(_q.setFromAxisAngle(_x, -back * 0.15));
    for (const s of ['L', 'R']) {
      b['arm' + s].quaternion.premultiply(_q.setFromAxisAngle(_x, -back * 0.9));
      b['shin' + s].quaternion.multiply(_q.setFromAxisAngle(_x, RECLINE.foot * e));
    }
  }

  /** What you look at: the camera mostly (you're checking yourself out), the stylist when she talks. */
  lookAtFor(h) {
    if (this.lookAt === 'stylist' && this.stylist) return this.stylist.headPos();
    return this.camera.position;
  }

  render() {
    const r = this.renderer;
    if (!this.set) { r.setRenderTarget(null); r.setClearColor(0x141c24, 1); r.clear(); return; }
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
    } finally {
      this.bakeNow = false;
      [GI.ggPVOn.value, GI.ggPVTex.value, GI.ggEnvBox.value] = sv; tint.set(tv[0], tv[1], tv[2]);
    }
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
    this.stand?.dispose(); this.stand = null;
    for (const rf of this.reflectors || []) { rf.removeFromParent(); rf.geometry.dispose(); rf.dispose(); }
    this.reflectors = []; this.reflector = null;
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
