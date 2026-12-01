// The dressing room's stage: its own canvas, renderer and scene (the game world is never touched), made when the room
// opens and thrown away when it closes (renderer, targets, materials it made, the context itself). The set is your room
// #102 (src/dressing/room.js); you stand on the tatami by the mirror. Drag to turn you; let go and you coast to a stop,
// and after a while settle back three-quarters on. The camera stands back toward the window and eases between framings
// (your whole body, your upper body, your head, your legs, your feet) with a little orbit for each, and the picture goes
// through the game's own finish: the ink outline where depth jumps (people's skin kept clean), the pastel grade with
// lilac-lifted darks, Khronos Neutral tone mapping. Light, shadows and the soft cel steps are the game's (src/gfx).
//   const st = new Stage(game, host);  await st.load();  st.layout(freeRectCSS);  st.setLook(look, { pop });  st.frame(dt)
//   st.zoomTo('full' | 'upper' | 'head' | 'legs' | 'feet' | 'back'), st.spinBy(rad), st.pose(yaw), st.react(kind), st.hop()
//   st.me (the Human), st.headScreen() -> { x, y } CSS px, st.dispose()
import * as THREE from 'three';
import { createAvatarHuman, normalizeAvatar } from '../people/avatar.js';
import { buildSet, SPOT, CAM } from './room.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// framings, as fractions of your height: the height looked at, how much of you fills the picture, a little orbit
export const FOCUS = {
  full: { y: 0.5, span: 1.2, orbit: 0 },
  upper: { y: 0.71, span: 0.64, orbit: 0.12 },
  head: { y: 0.915, span: 0.46, orbit: 0.2 },
  legs: { y: 0.3, span: 0.76, orbit: -0.1 },
  feet: { y: 0.08, span: 0.42, orbit: -0.22 },
  back: { y: 0.66, span: 0.74, orbit: 0.3 },
};
const MIN_SPAN = 0.26, MAX_SPAN = 1.25, FOV = 36;
export const REST_YAW = 0.3; // three-quarters on: where you settle when left alone
/** How far the camera looks down: well down at your feet, level at your face, a little down for the full view. */
function pitchFor(fy, span) {
  const close = fy < 0.15 ? 0.4 : fy < 0.42 ? 0.24 : fy < 0.78 ? 0.1 : 0.03;
  return lerp(close, 0.1, clamp((span - 0.7) / 0.5, 0, 1));
}

const OUT_VS = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
// the game's finish in one pass (src/core/renderer.js OutlineShader + GradeShader + Neutral tone mapping + sRGB)
const OUT_FS = /* glsl */`
  uniform sampler2D tScene, tDepth;
  uniform vec2 uRes; uniform float uNear, uFar, uWidth, uFade, uExposure;
  uniform vec3 uInk, uInkK, uLift, uFadeCol;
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
    // the grade: pastel saturation, a soft log contrast, lilac in the darks, a hint of warmth, a light vignette
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(l), c, 0.88);
    c = 0.18 * pow(max(c, vec3(0.0)) / 0.18, vec3(0.9));
    c += uLift * (0.05 / (0.05 + l));
    c += vec3(0.004, 0.0018, -0.0012) * smoothstep(0.15, 1.2, l);
    vec2 v = vUv - 0.5;
    c *= 1.0 - 0.12 * smoothstep(0.08, 0.55, dot(v, v) * 1.6);
    vec3 outc = srgb(neutral(c));
    gl_FragColor = vec4(mix(uFadeCol, outc, uFade), 1.0);
  }`;

export class Stage {
  constructor(game, host) {
    this.game = game;
    const cv = this.canvas = document.createElement('canvas');
    cv.className = 'dr-canvas';
    host.appendChild(cv);
    const q = game.renderer?.qualityName || 'medium';
    this.cheap = q === 'verylow' || q === 'low';
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping; // (the output pass does it)
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap; // (soft: the light's shadow.radius)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x2e2030);
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 24);
    // you turn on the spot; the squash-and-stretch pivot and the hop live inside
    this.spin = new THREE.Group();
    this.spin.position.copy(SPOT);
    this.scene.add(this.spin);
    this.pivot = new THREE.Group();
    this.spin.add(this.pivot);
    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.8, 0.5), new THREE.MeshBasicMaterial({ visible: false }));
    this.proxy.position.y = 0.9;
    this.spin.add(this.proxy);
    // facing the camera = turned toward the window
    this.toCam = new THREE.Vector3().subVectors(CAM, SPOT).setY(0);
    this.maxDist = this.toCam.length();
    this.toCam.normalize();
    this.baseYaw = Math.atan2(this.toCam.x, this.toCam.z);
    // the scene pass (multisampled, with depth for the outline) and the output pass
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.cheap ? 0 : 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }); // (24-bit: a 16-bit depth lost the contact shadow to the floor)
    this.out = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: this.rt.texture }, tDepth: { value: this.rt.depthTexture }, uRes: { value: new THREE.Vector2(4, 4) },
        uNear: { value: this.camera.near }, uFar: { value: this.camera.far }, uWidth: { value: 1 }, uExposure: { value: 1.2 },
        uInk: { value: new THREE.Color(0x1c1016) }, uInkK: { value: new THREE.Color(0.24, 0.2, 0.28) }, uLift: { value: new THREE.Color(0.006, 0.005, 0.009) },
        uFade: { value: 1 }, uFadeCol: { value: new THREE.Color().setRGB(0x2e / 255, 0x20 / 255, 0x30 / 255, THREE.SRGBColorSpace).convertLinearToSRGB() },
      },
      vertexShader: OUT_VS, fragmentShader: OUT_FS, depthTest: false, depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.out);
    this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene();
    this.quadScene.add(this.quad);
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    // view state
    this.yaw = REST_YAW; this.yawVel = 0; this.idleT = 0;
    this.poseYaw = null; this.poseT = 0;
    this.focus = 'full'; this.goal = { ...FOCUS.full }; this.cam = { ...FOCUS.full, pitch: 0.1 };
    this.squashT = 1; this.hopT = 1; this.t = 0; this.fade = 1; // (fade: 0 = the plum the page fades up from)
    this.rectCSS = { x: 0, y: 0, w: innerWidth, h: innerHeight };
    this.me = null;
  }

  /** The set (your room): copied from the game's, its shaders compiled off the main thread where the GPU allows. */
  async load() {
    this.set = await buildSet(this.game);
    if (this.disposed) { this.set.dispose(); return; }
    const sh = this.set.sun.shadow;
    sh.mapSize.setScalar(this.cheap ? 1024 : 2048);
    this.scene.add(this.set.group);
    this.floorY = this.set.floorY;
    this.ground();
    this.updateCamera(1);
    const r = this.renderer;
    try {
      if (r.extensions.has('KHR_parallel_shader_compile')) await r.compileAsync(this.scene, this.camera);
      else r.compile(this.scene, this.camera);
    } catch { /* compiled on first draw instead */ }
  }

  get height() { return this.me?.height || 1.65; }

  /** Build (or rebuild) you in a look. opts.pop: a little squash as the new piece goes on. */
  setLook(look, opts = {}) {
    const old = this.me;
    const h = createAvatarHuman(normalizeAvatar(look), { lazy: false });
    h.shiftTarget = 0.6; h.shiftT = 1e9;
    h.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; o.renderOrder = 2; } });
    this.pivot.add(h.root);
    if (old) { old.dispose(); old.root.removeFromParent(); }
    this.me = h;
    for (let i = 0; i < 3; i++) h.update(1 / 30, {});
    this.ground();
    if (opts.pop) this.squash(opts.pop === 'big' ? 0.8 : 0.55);
    return h;
  }

  /** Stand you on the floor: the lowest point of you as dressed (soles of whatever shoes, in the pose you're in) goes
   *  exactly onto the tatami's top, and the soft contact shadow lies on it under your feet. */
  ground() {
    const h = this.me;
    if (!h) return;
    const floor = this.floorY ?? 0;
    h.root.position.y = 0;
    this.spin.position.y = 0;
    const sy = this.pivot.scale.y, py = this.pivot.position.y;
    this.pivot.scale.set(1, 1, 1); this.pivot.position.y = 0;
    this.spin.updateMatrixWorld(true);
    let low = Infinity;
    const b = new THREE.Box3();
    h.root.traverse((o) => {
      if (!o.isMesh || !o.visible || !o.geometry) return;
      if (o.isSkinnedMesh) o.computeBoundingBox(); // (posed: the bones as they stand now)
      else if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.isSkinnedMesh ? o.boundingBox : o.geometry.boundingBox;
      if (!bb || bb.isEmpty()) return;
      b.copy(bb).applyMatrix4(o.matrixWorld);
      low = Math.min(low, b.min.y);
    });
    this.pivot.scale.set(this.pivot.scale.x, sy, this.pivot.scale.z); this.pivot.position.y = py;
    if (!Number.isFinite(low)) low = 0;
    this.spin.position.y = floor;
    h.root.position.y = -low; // (low was measured with you standing at y 0)
    this.lowest = low;
    this.trackSoles?.();
    if (!this.blob) {
      // soft contact shadows: a wide faint one under you and a dark one under each sole (they follow your feet)
      const mat = (o) => new THREE.ShaderMaterial({
        uniforms: { uOpacity: { value: o }, uCol: { value: new THREE.Color(0x1c1020) } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform float uOpacity; uniform vec3 uCol; varying vec2 vUv; void main() { float r = length((vUv - 0.5) * 2.0); float a = 1.0 - smoothstep(0.45, 1.0, r); a = a * (0.75 + 0.25 * a); gl_FragColor = vec4(uCol, a * uOpacity); }',
        // (drawn in the opaque pass right after the room and before you, blended, no depth test: the tatami's depth
        // won over a decal lying on it, and nothing stands between the camera and your feet)
        transparent: false, depthWrite: false, depthTest: false, blending: THREE.CustomBlending,
        blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      });
      const plane = (w, l, m) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, l), m); p.rotation.x = -Math.PI / 2; p.position.y = 0.002; p.renderOrder = 1; this.spin.add(p); return p; };
      this.blob = plane(0.66, 0.54, mat(0.55));
      const soleM = mat(0.85);
      this.soles = [plane(0.24, 0.42, soleM), plane(0.24, 0.42, soleM)];
    }
  }

  /** The sole shadows under your feet as they are now (a lifted foot's shadow grows fainter). */
  trackSoles() {
    const h = this.me, S = this.soles;
    if (!h || !S || !h.b?.footL) return;
    this.spin.updateMatrixWorld(true);
    const v = this._fv || (this._fv = new THREE.Vector3());
    ['footL', 'footR'].forEach((k, i) => {
      h.b[k].getWorldPosition(v);
      this.spin.worldToLocal(v);
      const lift = Math.max(0, v.y - (h.P?.ankleY ?? 0.08));
      S[i].position.x = v.x; S[i].position.z = v.z + 0.04;
      S[i].scale.setScalar(1 + lift * 2);
      S[i].visible = lift < 0.25;
    });
  }

  /** Squash and stretch. */
  squash(k = 1) { this.squashT = 0; this.squashK = k; }
  /** A little hop on the spot. */
  hop(k = 1) { this.hopT = 0; this.hopK = k; }

  /** A little reaction: a gesture and an expression. */
  react(kind = 'pose') {
    const h = this.me;
    if (!h) return;
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    if (kind === 'spin') h.gesture?.('spin');
    else if (kind === 'wave') h.gesture?.('wave');
    else if (kind !== 'look') h.gesture?.(pick(['peace', 'pose_point', 'pose_lean', 'pose_cross', 'cheer']));
    h.setExpression?.(kind === 'sad' ? 'sad' : 'happy', 1.6);
  }

  // ------------------------------------------------------------------------------------------ framing + layout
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

  /** Frame a preset; instant = cut instead of easing. */
  zoomTo(name, instant = false) {
    const f = FOCUS[name];
    if (!f) return;
    this.focus = name;
    this.goal = { y: f.y, span: f.span, orbit: f.orbit };
    if (instant) Object.assign(this.cam, this.goal, { pitch: pitchFor(f.y, f.span) });
  }

  /** Zoom by a factor (< 1 = closer) about a point on the screen (CSS px): what's under it stays put. */
  zoomAt(clientX, clientY, factor) {
    const g = this.goal, rc = this.rectCSS;
    const span = clamp(g.span * factor, MIN_SPAN, MAX_SPAN);
    const cy = rc.y + rc.h * 0.5;
    const at = g.y + ((cy - clientY) / rc.h) * g.span; // height (fraction of you) under the pointer
    g.y = at + (g.y - at) * (span / g.span);
    g.span = span;
    this.clampGoal();
    this.focus = 'free';
  }

  /** Pan up / down your body (CSS px dragged), when zoomed in. */
  panBy(dyCSS) {
    const g = this.goal;
    if (g.span > 1.0) return;
    g.y += (dyCSS / this.rectCSS.h) * g.span;
    this.clampGoal();
    this.focus = 'free';
  }

  clampGoal() {
    const g = this.goal;
    const k = clamp((g.span - 0.95) / (MAX_SPAN - 0.95), 0, 1);
    g.y = clamp(g.y, 0.05, 0.95);
    g.y = lerp(g.y, FOCUS.full.y, k);
  }

  /** Turn to show off a side (0 = facing you, PI = your back) and hold it for a while. */
  pose(yaw = REST_YAW, hold = 2.6) { this.poseYaw = yaw; this.poseT = hold; this.idleT = 0; }
  spinBy(rad) { this.yaw += rad; this.poseYaw = null; this.poseT = 0; this.idleT = 0; }
  /** Drag velocity (rad/s) handed over on release: it slows to a stop. */
  fling(v) { this.yawVel = clamp(v, -8, 8); this.poseYaw = null; this.idleT = 0; }

  updateCamera(dt) {
    const H = this.height, g = this.goal, c = this.cam;
    const k = 1 - Math.exp(-dt * 4.2);
    c.y = lerp(c.y, g.y, k); c.span = lerp(c.span, g.span, k); c.orbit = lerp(c.orbit ?? 0, g.orbit ?? 0, k);
    c.pitch = lerp(c.pitch, pitchFor(g.y, g.span), k);
    const half = THREE.MathUtils.degToRad(FOV / 2), want = (c.span * H) / 2;
    // stand back as far as the framing needs, up to the window; past that, a wider lens
    let dist = want / Math.tan(half);
    const flat = Math.cos(c.pitch), maxD = (this.maxDist - Math.abs(c.orbit) * 0.35) / flat;
    let tanHalf = Math.tan(half);
    if (dist > maxD) { dist = maxD; tanHalf = want / dist; }
    const cam = this.camera, ty = (this.floorY ?? 0) + c.y * H;
    const dir = this.toCam.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, c.orbit);
    cam.position.set(SPOT.x + dir.x * dist * flat, ty + Math.sin(c.pitch) * dist, SPOT.z + dir.z * dist * flat);
    cam.lookAt(SPOT.x, ty, SPOT.z);
    cam.updateMatrixWorld();
    // projection: the free part of the screen gets the view, centred in it (not the whole canvas)
    const W = this.W || innerWidth, Hh = this.H || innerHeight, ra = this.rectCSS;
    const P = cam.projectionMatrix, e = P.elements, n = cam.near, f = cam.far, t = 1 / tanHalf;
    P.makePerspective(-1, 1, 1, -1, n, f);
    e[0] = (ra.h / W) * t; e[5] = (ra.h / Hh) * t;
    e[8] = -(((ra.x + ra.w / 2) / W) * 2 - 1); e[9] = -(1 - ((ra.y + ra.h * 0.5) / Hh) * 2);
    cam.projectionMatrixInverse.copy(P).invert();
  }

  // ------------------------------------------------------------------------------------------ per frame
  frame(dt) {
    this.t += dt;
    const h = this.me;
    if (this.dragging) this.idleT = 0;
    else if (this.poseYaw != null) {
      const d = wrap(this.poseYaw - this.yaw);
      this.yaw += d * Math.min(1, dt * 4);
      if ((this.poseT -= dt) <= 0) { this.poseYaw = null; this.idleT = 0; }
    } else {
      this.yawVel *= Math.exp(-dt * 2.6);
      if (Math.abs(this.yawVel) < 0.02) this.yawVel = 0;
      this.yaw += this.yawVel * dt;
      if (!this.yawVel && (this.idleT += dt) > 6) this.yaw += wrap(REST_YAW - this.yaw) * Math.min(1, dt * 1.2);
    }
    this.spin.rotation.y = this.baseYaw + this.yaw;
    let sy = 1, hy = 0;
    if (this.squashT < 1) {
      this.squashT = Math.min(1, this.squashT + dt / 0.42);
      const s = this.squashT, K = this.squashK || 1;
      sy = 1 + K * Math.sin(s * Math.PI * 2.5) * (1 - s) * 0.1;
    }
    if (this.hopT < 1) {
      this.hopT = Math.min(1, this.hopT + dt / 0.36);
      hy = Math.sin(this.hopT * Math.PI) * 0.05 * (this.hopK || 1);
    }
    this.pivot.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
    this.pivot.position.y = hy;
    if (this.blob) { this.blob.material.uniforms.uOpacity.value = 0.55 * (1 - hy * 8); this.soles[0].material.uniforms.uOpacity.value = 0.85 * (1 - hy * 12); this.blob.scale.setScalar(1 - hy * 3); }
    if (h) h.update(Math.min(dt, 0.05), {});
    this.trackSoles();
    this.updateCamera(dt);
    if (!this.noRender) this.render();
  }

  render() {
    const r = this.renderer;
    if (!this.set) { r.setRenderTarget(null); r.setClearColor(0x2e2030, 1); r.clear(); return; }
    this.out.uniforms.uFade.value = this.fade;
    r.setRenderTarget(this.rt);
    r.render(this.scene, this.camera);
    r.setRenderTarget(null);
    r.render(this.quadScene, this.quadCam);
  }

  /** World position -> CSS px on the screen. */
  toScreen(v) {
    const p = v.clone().project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (1 - (p.y * 0.5 + 0.5)) * innerHeight };
  }
  headScreen() { return this.toScreen(new THREE.Vector3(SPOT.x, (this.floorY ?? 0) + this.height * 1.04 + this.pivot.position.y, SPOT.z)); }

  pick(clientX, clientY) {
    const ray = this._ray || (this._ray = new THREE.Raycaster());
    ray.setFromCamera({ x: (clientX / innerWidth) * 2 - 1, y: -(clientY / innerHeight) * 2 + 1 }, this.camera);
    this.spin.updateMatrixWorld(true);
    return ray.intersectObject(this.proxy, false).length > 0;
  }

  dispose() {
    this.disposed = true;
    this.me?.dispose(); this.me?.root.removeFromParent(); this.me = null;
    this.set?.dispose(); this.set = null;
    this.proxy.geometry.dispose(); this.proxy.material.dispose();
    if (this.blob) for (const m of [this.blob, ...this.soles]) { m.geometry.dispose(); m.material.dispose(); }
    this.quad.geometry.dispose(); this.out.dispose();
    this.rt.depthTexture?.dispose(); this.rt.dispose();
    this.scene.clear();
    const r = this.renderer;
    r.dispose();
    r.forceContextLoss();
    this.canvas.remove();
  }
}
