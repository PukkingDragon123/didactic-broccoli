// A low-poly human: one rigidly skinned mesh + one painted atlas (1 draw call) and fluid procedural
// animation: speed-driven walk with IK-planted feet, idle breathing / weight shifts / glances, look-at,
// blended gestures (arm IK), painted expressions with blinks, eye darts and talking mouths, and spring-driven
// ponytails, bags and skirts.
import * as THREE from 'three';
import { BONES, BONE_INDEX, buildPlan } from './body.js';
import { buildMesh, ATLAS } from './mesh.js';
import { Pix } from '../gfx/pix.js';
import { FacePainter, exprParams, EXPRESSIONS } from './face.js';
import { paintAtlas, paintAtlasJob, paintAtlasFlat } from './paint.js';
import { GESTURES, FIDGETS, gesturePose } from './gestures.js';
import { resolveBody } from './bodyTypes.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ALIAS = { wow: 'surprised', love: 'happy', annoyed: 'angry', mad: 'angry', joy: 'happy', shock: 'surprised', tired: 'sleepy' };
// gait styles: step length, bounce, arm swing, knee bend, forward lean, hunch, arm spread; sway (the pelvis rocking over
// the stance leg, with the torso), twist (shoulders turning against the hips), pace (preferred walking speed, x: h.pace)
const STYLE = {
  normal: { step: 1, bounce: 1, swing: 1, knee: 0.01, lean: 0.03, hunch: 0, spread: 0.07, sway: 1, twist: 1, pace: 1 },
  brisk: { step: 1.06, bounce: 0.9, swing: 0.9, knee: 0.008, lean: 0.05, hunch: 0, spread: 0.06 },
  dainty: { step: 0.82, bounce: 0.8, swing: 0.6, knee: 0.006, lean: 0.02, hunch: 0, spread: 0.045 },
  young: { step: 1.02, bounce: 1.2, swing: 1.1, knee: 0.008, lean: 0.02, hunch: 0, spread: 0.07 },
  kid: { step: 0.95, bounce: 2.2, swing: 1.5, knee: 0.012, lean: 0.01, hunch: 0, spread: 0.1 },
  elder: { step: 0.7, bounce: 0.5, swing: 0.45, knee: 0.03, lean: 0.06, hunch: 0.2, spread: 0.1 },
  slouch: { step: 0.92, bounce: 0.8, swing: 0.6, knee: 0.014, lean: 0.03, hunch: 0.1, spread: 0.09 },
  heavy: { step: 1, bounce: 0.9, swing: 0.85, knee: 0.016, lean: 0.03, hunch: 0.03, spread: 0.12 },
  // the body types' own gaits (src/people/bodyTypes.js), blended over the preset's walk (initAnim)
  waddle: { step: 0.78, bounce: 0.7, swing: 0.7, knee: 0.02, lean: 0.0, hunch: 0, spread: 0.12, sway: 2.6, twist: 0.8, pace: 0.86 }, // heavy: short rocking steps
  plod: { step: 0.9, bounce: 0.85, swing: 0.85, knee: 0.014, lean: 0.02, hunch: 0.02, spread: 0.09, sway: 1.6, twist: 0.9, pace: 0.95 }, // chubby
  swagger: { step: 1.04, bounce: 0.9, swing: 1.25, knee: 0.01, lean: 0.01, hunch: -0.02, spread: 0.1, sway: 1.1, twist: 2.4, pace: 1 }, // buff: rolling shoulders
  stocky: { step: 0.92, bounce: 0.85, swing: 0.95, knee: 0.016, lean: 0.03, hunch: 0.02, spread: 0.1, sway: 1.3, twist: 1.5, pace: 0.98 },
  lanky: { step: 1.16, bounce: 1.15, swing: 0.9, knee: 0.012, lean: 0.035, hunch: 0.09, spread: 0.06, sway: 0.9, twist: 1, pace: 1.04 }, // long stride, a slight stoop
  quick: { step: 0.82, bounce: 1.1, swing: 1.05, knee: 0.008, lean: 0.03, hunch: 0, spread: 0.06, sway: 0.9, twist: 1, pace: 1 }, // petite: quick little steps
};
const STYLE_KEYS = Object.keys(STYLE.normal);

// body language per expression: head pitch, chest pitch, bounce
const MOOD = { neutral: [0, 0, 0], smile: [0, 0, 0], sad: [0.16, 0.06, 0], sleepy: [0.12, 0.04, 0], surprised: [-0.1, -0.05, 0], angry: [0.06, 0.03, 0], happy: [-0.06, -0.03, 1] };

const PEOPLE_MARK = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a = 0.5;'); };
const LOD_FAR = 11; // metres: beyond this people use their far mesh (about a third of the triangles)

// time-sliced texture painting shared by all humans: ~3 ms of painting per frame in total
const JOBS = new Set();
/** Every person built, weakly held (the cheap presets' contact shadows, src/plugins/contactBlobs.js). */
export const HUMANS = new Set();
let pumpAt = -1;
function pump(budget = 3) {
  const now = performance.now();
  if (now - pumpAt < 6) return; // already pumped this frame
  pumpAt = now;
  for (const h of JOBS) {
    while (performance.now() - now < budget) if (h.stepPaint()) break;
    if (performance.now() - now >= budget) break;
  }
}

// the face update's keys: the expression blend (previous > current, blend step), the eyes and the mouth (the painter
// reads a missing parameter as 0, and so do these)
const exprKeyOf = (prev, cur, k) => prev + '>' + cur + k;
const eyeKeyOf = (E) => (E.blink || 0) * 100 + (E.lookX || 0) * 10 + (E.lookY || 0);
const mouthKeyOf = (E) => (E.open || 0) * 1e4 + (E.round || 0) * 100 + (E.mouthW ?? 1) + (E.teeth || 0) * 1e6;
const NEUTRAL_KEY = exprKeyOf('neutral', 'neutral', 1); // a face painted with exprParams('neutral')

// Bone matrices relative to the mesh, uploaded only when the pose changed (performance). three.js multiplies every bone's
// world matrix into the bone texture and re-uploads it each frame the person is drawn, so someone walking re-uploads it
// even on frames their animation was skipped (Pedestrians animates people far away a few times a second). Here the
// skinning is 'detached' with an identity bind matrix (the mesh is bound at the origin, unparented: see the constructor)
// and the bone texture holds bone-to-mesh matrices, so the vertex shader gives exactly the same positions
// (modelMatrix * boneToMesh = boneWorld); walking and turning move only the mesh's own matrix, and the texture is
// re-uploaded only when a bone actually moved relative to the body.
const _bm = new THREE.Matrix4();
function poseOnlySkinning(mesh) {
  const sk = mesh.skeleton, bones = sk.bones, n = bones.length;
  mesh.bindMode = THREE.DetachedBindMode;
  mesh.bindMatrixInverse.copy(mesh.bindMatrix).invert(); // identity (bound at the origin)
  // each bone's parent index (-1: the mesh); bones are listed parents first
  const parent = bones.map((b) => (b.parent === mesh ? -1 : bones.indexOf(b.parent)));
  if (parent.some((p, i) => p >= i || (p < 0 && bones[i].parent !== mesh))) return; // not a plain hierarchy: leave it
  const rel = bones.map(() => new THREE.Matrix4());
  sk.update = function () {
    const out = this.boneMatrices, inv = this.boneInverses;
    let changed = false;
    for (let i = 0; i < n; i++) {
      const r = rel[i];
      if (parent[i] < 0) r.copy(bones[i].matrix); else r.multiplyMatrices(rel[parent[i]], bones[i].matrix);
      const e = _bm.multiplyMatrices(r, inv[i]).elements, o = i * 16;
      for (let k = 0; k < 16; k++) { const v = Math.fround(e[k]); if (out[o + k] !== v) { out[o + k] = v; changed = true; } }
    }
    if (changed && this.boneTexture) this.boneTexture.needsUpdate = true;
  };
  // raycasts and bounding boxes: three's per-vertex skinning gives world space when the bind matrices are identity;
  // bring it back to the mesh's space like the attached mode did
  const apply = mesh.applyBoneTransform, seen = new THREE.Matrix4(), inv = new THREE.Matrix4();
  mesh.applyBoneTransform = function (index, v) {
    if (!seen.equals(this.matrixWorld)) { seen.copy(this.matrixWorld); inv.copy(seen).invert(); }
    return apply.call(this, index, v).applyMatrix4(inv);
  };
}

// scratch objects (no per-frame allocation)
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4();
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3(), _v5 = new THREE.Vector3();
const _bx = new THREE.Vector3(), _by = new THREE.Vector3(), _bz = new THREE.Vector3();

export class Human {
  constructor(spec, opts = {}) {
    this.spec = spec;
    this.preset = spec.id;
    this.height = spec.H;
    // (opts.built: { plan, mesh } already made by a background build, src/people/prebuild.js)
    const plan = opts.built?.plan || buildPlan(spec);
    this.P = plan.P; this.J = plan.J;
    const m = opts.built?.mesh || buildMesh(plan);
    this.tris = m.tris; this.trisFar = m.trisFar;
    this.faces = m.faces; this.atlas = m.atlas || ATLAS;
    this.pix = new Pix(this.atlas, this.atlas, spec.seed || 1);
    this.face = new FacePainter(spec, this.P, m.block, this.pix);
    this.E = exprParams('neutral');
    this.tex = this.pix.texture();
    if (opts.lazy === false) {
      paintAtlas(spec, this.P, m.faces, this.pix); this.face.paint(this.E); this.pix.flush();
      this.painted();
    } else if (opts.prebuild) {
      // built in the background: no placeholder, whoever builds it steps the whole job (stepPaint) before showing it
      this.job = this.paintJob(m.faces);
    } else {
      // instant flat-coloured placeholder; the detailed atlas is painted over the next frames (time-sliced)
      paintAtlasFlat(spec, this.P, m.faces, this.pix);
      this.face.paintFlat();
      this.pix.flush();
      this.lazyPaint = true;
      this.job = this.paintJob(m.faces);
      JOBS.add(this);
    }
    this.mat = new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.85, metalness: 0, alphaTest: 0.5 });
    // (alpha 0.5 in the frame marks people for the ink outline pass: no crease lines across faces, src/core/renderer.js)
    this.mat.onBeforeCompile = PEOPLE_MARK; this.mat.customProgramCacheKey = () => 'people-mark';
    // skeleton (rest pose = the modelled pose; all bones axis-aligned)
    this.bones = [];
    for (const [name, parent] of BONES) {
      const bn = new THREE.Bone();
      bn.name = name;
      const p = this.J[name], pp = parent ? this.J[parent] : [0, 0, 0];
      bn.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]);
      if (parent) this.bones[BONE_INDEX[parent]].add(bn);
      this.bones.push(bn);
    }
    const b = this.b = Object.fromEntries(this.bones.map((bn) => [bn.name, bn]));
    this.geoNear = m.geometry; this.geoFar = m.geometryFar || null;
    this.mesh = new THREE.SkinnedMesh(m.geometry, this.mat);
    // level of detail: past LOD_FAR metres from the camera the coarser mesh (same atlas) is drawn from the next frame on
    if (this.geoFar) this.mesh.onBeforeRender = (r, sc, cam) => this.lod(cam);
    this.mesh.add(this.bones[0]);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(this.bones));
    poseOnlySkinning(this.mesh);
    this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, spec.H * 0.5, 0), spec.H * 0.8);
    this.mesh.userData.human = this;
    this.root = new THREE.Group();
    this.root.name = 'human:' + spec.id;
    this.root.add(this.mesh);
    this.rest = Object.fromEntries(this.bones.map((bn) => [bn.name, bn.position.clone()]));
    b.prop.scale.setScalar(1e-4); b.box.scale.setScalar(1e-4); // (tiny, not 0: zero-scaled bones give NaN skinned normals, which bloom spreads over the frame)
    this.boxPos = [0, 0.07 * spec.H, this.P.chestZ + 0.2];
    this.hasCam = spec.acc.some((a) => a.kind === 'camera');
    this.initAnim();
    HUMANS.add(this.ref = new WeakRef(this));
  }

  // ------------------------------------------------------------------ public API
  /** Show an expression ('neutral', 'smile', 'happy', 'surprised', 'sad', 'angry', 'sleepy'; aliases wow/love/annoyed). hold 0 = until changed. */
  setExpression(name, hold = 0) {
    if (name === 'blink') { this.blinkT = 0; return; }
    if (name === 'talk') { this.talkHold = Math.max(this.talkHold, hold || 1.5); return; }
    name = ALIAS[name] || name;
    if (!EXPRESSIONS[name]) name = 'neutral';
    if (name !== this.expr) { this.exprPrev = this.expr; this.expr = name; this.exprK = 0; }
    this.exprHold = hold;
  }
  /** Start a gesture (see GESTURES). opts: { dur, hold, at: Vector3 (for 'point') }; 'dance': { bpm, phase, style, ... }
   *  (see dancePose in gestures.js). A dance being replaced finishes its step first. */
  gesture(name, opts = {}) {
    const G = GESTURES[name];
    if (!G) return;
    for (const g of this.gestures) this.endGesture(g);
    const dur = opts.hold ? Infinity : opts.dur ?? G.dur;
    this.gestures.push({ name, t: 0, w: 0, v: 0, dur, out: false, opts, pose: newPose() });
    if (G.legs) this.setExpression(G.expr, 0); // happy for as long as it lasts
    else if (G.expr && this.expr === 'neutral') this.setExpression(G.expr, Math.min(dur, 2.5));
  }
  /** Fade out the current gesture(s); a dance first finishes its step (both feet home), then fades. */
  clearGesture() { for (const g of this.gestures) this.endGesture(g); }
  stopDance() { for (const g of this.gestures) if (g.name === 'dance') this.endGesture(g); }
  endGesture(g) { if (GESTURES[g.name]?.legs) g.stop = true; else g.out = true; }
  /** Sit down on a seat whose top is at height seatY (0 / null: stand up again). Blended over ~0.7 s: the hips lower
   *  and slide back, the thighs come forward, the hands settle on the knees (unless a gesture has them). The caller
   *  puts the root over the seat. */
  sit(seatY) { this.seatY = seatY > 0 ? seatY : 0; if (seatY > 0) this.seatH = seatY; }
  get seated() { return this.sitK > 0.95; }
  /** A small nod (k ~0.5) or a polite little bow of the head (k ~1): a head-only channel that plays over any gesture. */
  nod(k = 0.6) { this.nodT = 0; this.nodK = k; }
  /** A startled flinch (head back, shoulders up) over whatever they are doing. */
  flinch(k = 1) { this.flinchT = 0; this.flinchK = k; }
  get dancing() { return this.gestures.some((g) => g.name === 'dance' && !g.out && !g.stop); }
  get currentGesture() { const g = this.gestures.find((x) => !x.out && x.name[0] !== '_'); return g ? g.name : null; }
  /** World position ~0.25 m above the head (speech bubbles). */
  headTop(out = new THREE.Vector3()) {
    this.b.head.updateWorldMatrix(true, false);
    out.set(0, this.P.crown - this.J.head[1] + 0.05, this.P.hcz - this.J.head[2]).applyMatrix4(this.b.head.matrixWorld);
    out.y += 0.22;
    return out;
  }
  /** Pick the level of detail for this camera (called before the person is drawn; takes effect next frame). */
  lod(cam) {
    const e = this.mesh.matrixWorld.elements, dx = e[12] - cam.matrixWorld.elements[12], dy = e[13] - cam.matrixWorld.elements[13], dz = e[14] - cam.matrixWorld.elements[14];
    const d2 = (dx * dx + dy * dy + dz * dz) / Math.max(0.3, cam.zoom || 1) ** 2;
    const far = this.mesh.geometry === this.geoFar;
    const want = d2 > (far ? LOD_FAR * 0.9 : LOD_FAR) ** 2;
    if (want === far) return;
    const g = want ? this.geoFar : this.geoNear;
    this.mesh.geometry = g;
    // twins that share the body mesh (a depth pre-pass, an outline) follow along
    for (const ch of this.mesh.children) if (ch.isSkinnedMesh && (ch.geometry === this.geoNear || ch.geometry === this.geoFar)) ch.geometry = g;
  }
  /** Advance the detailed paint job a little; returns true when finished. */
  stepPaint() {
    if (!this.job) return true;
    if (!this.job.next().done) return false;
    this.job = null;
    JOBS.delete(this);
    this.tex.needsUpdate = true;
    this.painted();
    return true;
  }
  /** The face now shows this.E (neutral, eyes open and ahead, mouth shut): the face update repaints only what differs
   *  from that, instead of the whole face again on the first frame (and re-uploading the atlas just after a spawn). */
  painted() { this.faceExprKey = NEUTRAL_KEY; this.faceEyeKey = eyeKeyOf(this.E); this.faceMouthKey = mouthKeyOf(this.E); }
  /** The detailed atlas a step at a time: every face of the body, the face caches, the face itself in bands of rows,
   *  then the canvas in bands. The same pixels as painting it in one go, without the long last step that used to
   *  paint the whole face and upload the whole canvas at once (performance). */
  *paintJob(faces) {
    for (const st of paintAtlasJob(this.spec, this.P, faces, this.pix, this.lazyPaint)) {
      if (st === 'coarse') { const pix = this.pix; pix.ctx.putImageData(pix.img, 0, 0); pix.dirty = false; this.tex.needsUpdate = true; }
      yield st;
    }
    yield* this.face.bakeJob();
    const B = this.face.B;
    for (let y = 0; y < B.h; y += 8) { this.face.paint(this.E, [0, y, B.w, Math.min(B.h, y + 8)]); yield; }
    const pix = this.pix;
    for (let y = 0; y < pix.h; y += 64) { pix.ctx.putImageData(pix.img, 0, 0, 0, y, pix.w, 64); yield; }
    pix.dirty = false;
  }
  /** Finish painting the detailed atlas now (e.g. for a close-up right after creation). */
  finishPaint() { while (this.job) this.stepPaint(); return this; }

  dispose() {
    JOBS.delete(this); this.job = null; HUMANS.delete(this.ref);
    this.root.removeFromParent();
    this.geoNear.dispose(); this.geoFar?.dispose(); this.tex.dispose(); this.mat.dispose();
    this.mesh.skeleton.dispose();
  }

  // ------------------------------------------------------------------ animation
  initAnim() {
    const P = this.P, sp = this.spec;
    this.style = { ...STYLE.normal, ...(STYLE[sp.walk?.style] || {}) };
    // the body type's gait over the preset's own walk (a heavy kid still walks like a kid, only rocking)
    const BT = resolveBody(sp), gait = BT.gait && STYLE[BT.gait] && BT.gait !== sp.walk?.style ? BT.gait : null;
    if (gait) {
      const G = { ...STYLE.normal, ...STYLE[gait] }, k = ['kid', 'elder', 'dainty'].includes(sp.walk?.style) ? 0.6 : 0.85;
      for (const key of STYLE_KEYS) this.style[key] = lerp(this.style[key], G[key], key === 'pace' ? 1 : k);
    }
    if (sp.walk?.hunch) this.style.hunch += sp.walk.hunch * 0.15;
    if (BT.stoop) this.style.hunch += BT.stoop * 0.15;
    this.t = Math.random() * 100;
    this.phase = 0.05;
    this.spd = 0; this.walkW = 0; this.walkV = 0;
    this.thighLen = P.hipY - P.kneeY; this.shinLen = P.kneeY - P.ankleY;
    this.hipOff = this.J.hips[1] - P.hipY; // hips bone above the hip joints
    this.hipsY = this.J.hips[1] - this.style.knee * P.H; this.hipsYV = 0;
    this.prevYaw = null; this.yawRate = 0;
    this.prevPos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.acc = new THREE.Vector3(); this.hasPrev = false;
    // idle
    this.shiftT = 2 + Math.random() * 4; this.shift = 0; this.shiftTarget = Math.random() < 0.5 ? -0.6 : 0.6; this.shiftV = 0;
    this.glanceT = 1 + Math.random() * 3; this.glance = [0, 0]; this.glanceTarget = [0, 0];
    this.fidgetT = 5 + Math.random() * 12;
    // look
    this.look = [0, 0]; this.lookV = [0, 0]; this.eyes = [0, 0];
    this.saccT = 1; this.sacc = [0, 0];
    // face
    this.expr = 'neutral'; this.exprPrev = 'neutral'; this.exprK = 1; this.exprHold = 0;
    this.blinkT = 1 + Math.random() * 3;
    this.talkHold = 0; this.mouthT = 0; this.mouth = [0, 0, 1]; this.talkAmt = 0;
    this.Ea = exprParams('neutral'); this.Eb = exprParams('neutral'); this.Ef = exprParams('neutral');
    this.gestures = [];
    this.mood = [0, 0, 0]; // head pitch, chest pitch, bounce (expression body language)
    // secondary motion
    this.tails = [{ x: 0, z: 0, vx: 0, vz: 0 }, { x: 0, z: 0, vx: 0, vz: 0 }];
    this.bagS = { x: 0, z: 0, vx: 0, vz: 0 };
    this.skirtS = { x: 0, s: 1, v: 0 };
    this.feet = [{ x: 0, y: 0, z: 0, p: 0 }, { x: 0, y: 0, z: 0, p: 0 }];
    this.thighFwd = [0, 0];
    // full-body gesture offsets (dance): weight, hips [dx, dy, dz], hips rotation, feet [dx, dz, lift, pitch]
    this.dnc = { w: 0, fw: 0, hips: [0, 0, 0], rot: [0, 0, 0], feet: [[0, 0, 0, 0], [0, 0, 0, 0]] };
    this.hpPrev = null; this.hpV = new THREE.Vector3(); this.hpA = new THREE.Vector3();
    // sitting, nods / flinches, gait modifiers (jog: 0..1 running style, tipsy: 0..1 sway)
    this.seatY = 0; this.seatH = 0.42; this.sitK = 0; this.sitV = 0;
    this.nodT = 9; this.nodK = 0; this.flinchT = 9; this.flinchK = 0;
    this.jog = 0; this.jogK = 0; this.tipsy = 0;
  }

  update(dt, { speed = 0, lookAt = null, talking = false } = {}) {
    dt = Math.min(dt, 0.1);
    if (dt <= 0) return;
    if (JOBS.size) pump();
    this.t += dt;
    const P = this.P, b = this.b, st = this.style, H = P.H, R = this.rest;
    // --- root motion tracking (turn rate, acceleration for the dangly bits)
    const yaw = this.root.rotation.y;
    if (this.prevYaw === null) this.prevYaw = yaw;
    const yr = wrap(yaw - this.prevYaw) / dt; this.prevYaw = yaw;
    this.yawRate = lerp(this.yawRate, yr, 1 - Math.exp(-dt * 8));
    const pos = this.root.position;
    if (this.hasPrev) {
      _v.subVectors(pos, this.prevPos).divideScalar(dt);
      this.acc.subVectors(_v, this.vel).divideScalar(dt).clampLength(0, 30);
      this.vel.lerp(_v, 1 - Math.exp(-dt * 20));
    }
    this.prevPos.copy(pos); this.hasPrev = true;
    // --- idle fidgets: only while standing around with nothing else to do
    const busy = this.gestures.some((g) => !g.out && g.name[0] !== '_');
    if (this.spd < 0.05 && !busy && !talking && !lookAt) {
      this.fidgetT -= dt;
      if (this.fidgetT < 0) {
        this.fidgetT = 7 + Math.random() * 14;
        const f = FIDGETS[Math.floor(Math.random() * FIDGETS.length)];
        if (!(f === '_watch' && this.holdL)) { for (const g of this.gestures) g.out = true; this.gestures.push({ name: f, t: 0, w: 0, v: 0, dur: GESTURES[f].dur, out: false, opts: {}, pose: newPose() }); }
      }
    } else if (this.spd > 0.12 || busy) for (const g of this.gestures) if (g.name[0] === '_') g.out = true;
    // --- gestures (spring weights; finished ones fade out). Full-body ones (dance) also drive the hips and feet.
    let gW = 0;
    const D = this.dnc;
    D.w = D.fw = 0; D.hips.fill(0); D.rot.fill(0); D.feet[0].fill(0); D.feet[1].fill(0);
    for (let i = this.gestures.length - 1; i >= 0; i--) {
      const g = this.gestures[i], G = GESTURES[g.name] || {}, Q = g.pose;
      g.t += dt;
      if (g.t > g.dur) this.endGesture(g);
      if (g.stop && Q.home) g.out = true; // a stopped dance ends once its feet are home
      g.v += (((g.out ? 0 : 1) - g.w) * 110 - g.v * 21) * dt; g.w = clamp(g.w + g.v * dt, 0, 1);
      if (g.out && g.w < 0.01 && g.v <= 0.05 && !(Q.fw > 0)) { this.gestures.splice(i, 1); if (G.legs && this.expr === G.expr) this.setExpression('neutral'); continue; }
      gesturePose(g.name, g.t, this, Q, g.opts);
      if (!G.legs) { gW = Math.max(gW, g.w); continue; }
      // the feet only join in / drop out while the step pattern is home, so they never slide
      if (Q.home) Q.fw = g.out ? 0 : 1;
      const w = smooth(g.w);
      D.w += w; D.fw += Q.fw;
      for (let j = 0; j < 3; j++) { D.hips[j] += Q.hips[j] * w; D.rot[j] += Q.hipsR[j] * w; }
      for (let s = 0; s < 2; s++) for (let j = 0; j < 4; j++) D.feet[s][j] += Q.feet[s][j] * Q.fw;
    }
    if (D.fw > 1) for (const f of D.feet) for (let j = 0; j < 4; j++) f[j] /= D.fw;
    if (D.w > 1) { for (let j = 0; j < 3; j++) { D.hips[j] /= D.w; D.rot[j] /= D.w; } D.w = 1; }
    // --- locomotion: the gait phase advances with the distance travelled
    const turnStep = Math.min(0.32, Math.abs(this.yawRate) * 0.14) * (1 - smooth(speed / 0.4));
    const spd = Math.max(0, speed) + turnStep;
    this.spd = lerp(this.spd, spd, 1 - Math.exp(-dt * 9));
    const wT = smooth((this.spd - 0.04) / 0.3);
    this.walkV += ((wT - this.walkW) * 90 - this.walkV * 19) * dt; this.walkW = clamp(this.walkW + this.walkV * dt, 0, 1);
    const W = this.walkW;
    const legLen = this.thighLen + this.shinLen;
    const inPlace = turnStep > 0.05 && speed < 0.2;
    this.jogK = lerp(this.jogK, this.jog, 1 - Math.exp(-dt * 3));
    const jk = this.jogK;
    const stepLen = clamp(legLen * (0.3 + 0.42 * this.spd), 0.16, legLen * (1.15 + 0.25 * jk)) * st.step * (inPlace ? 0.3 : 1);
    if (this.spd > 0.01) this.phase = (this.phase + this.spd * dt / (2 * stepLen * (inPlace ? 3.3 : 1))) % 1;
    else if (W < 0.02) this.phase = 0.05; // ready to step off with the left foot
    const SS = 0.6, half = SS * stepLen;
    const fl = P.footL, ah = P.ankleY, heel = 0.22 * fl, ball = 0.56 * fl;
    const liftH = (0.04 + 0.03 * this.spd) * (H / 1.7) * (st.bounce > 1.5 ? 1.3 : 1) * (st.hunch > 0.15 ? 0.7 : 1) * (1 + 1.3 * jk);
    // idle weight shift (pelvis moves over one leg; the feet stay planted thanks to the IK)
    this.shiftT -= dt;
    if (this.shiftT < 0) { this.shiftT = 3 + Math.random() * 6; this.shiftTarget = Math.random() < 0.25 ? 0 : (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 0.4); }
    this.shiftV += ((this.shiftTarget - this.shift) * 5 - this.shiftV * 4.2) * dt; this.shift += this.shiftV * dt;
    const idleW = 1 - W, sh = this.shift * idleW * (1 - D.w);
    for (let s = 0; s < 2; s++) {
      const sd = s === 0 ? 1 : -1;
      const q = (this.phase + (s === 0 ? 0 : 0.5)) % 1;
      let fz, pitch = 0, lift = 0;
      if (q < SS) {
        const u = q / SS;
        fz = half * (1 - 2 * u);
        pitch = u < 0.14 ? -0.24 * (1 - smooth(u / 0.14)) : u > 0.6 ? 0.6 * smooth((u - 0.6) / 0.4) : 0;
      } else {
        const u = (q - SS) / (1 - SS);
        fz = lerp(-half, half, smooth(u));
        lift = liftH * Math.sin(Math.PI * Math.pow(u, 0.8));
        pitch = u < 0.4 ? lerp(0.6, 0.12, smooth(u / 0.4)) : lerp(0.12, -0.24, smooth((u - 0.4) / 0.6));
      }
      // ankle from the contact pivot (heel while toe-up, ball of the foot while heel-up): no foot sliding
      let ay = ah, az = fz;
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      if (pitch < 0) { ay = ah * cp - heel * sp; az = fz - heel + heel * cp + ah * sp; }
      else if (pitch > 0) { ay = ah * cp + ball * sp; az = fz + ball - ball * cp + ah * sp; }
      ay += lift;
      // idle stance: feet slightly apart and turned out, one a touch forward
      const ix = sd * P.hipX * 1.05, iz = (sd > 0 ? 0.03 : -0.012) * (H / 1.7);
      const F = this.feet[s];
      F.x = lerp(ix, sd * P.hipX * 0.9, W); F.y = lerp(ah, ay, W); F.z = lerp(iz, az, W); F.p = pitch * W;
      // dance steps on top of the stance: offset, lift, heel / toe raise (pivoting on the ball / heel: no sliding)
      const d = D.feet[s];
      if (d[0] || d[1] || d[2] || d[3]) {
        const p = d[3] * idleW, cp = Math.cos(p), spp = Math.sin(p), lv = p > 0 ? ball : -heel;
        F.x += d[0] * idleW; F.z += d[1] * idleW + (p > 0 ? ball : heel) * (1 - cp) * Math.sign(p) + ah * spp; F.p += p;
        F.y += d[2] * idleW + ah * (cp - 1) + lv * spp;
      }
    }
    // pelvis: sway over the stance leg, rotate with the stride, roll with the swing leg
    const sway = Math.cos(Math.PI * 2 * (this.phase - 0.3)) * W;
    const fwdL = (this.feet[0].z - this.feet[1].z) / Math.max(0.05, 2 * half);
    const hipsYaw = -0.12 * fwdL * W * Math.min(1, 0.3 + this.spd) + D.rot[1];
    const hipsRoll = 0.035 * sway * st.sway + sh * 0.04 + D.rot[2];
    const hipsX = (0.014 * sway * st.sway + sh * 0.024) * (H / 1.7) + D.hips[0];
    const hunch = st.hunch;
    // hip height: the highest that keeps both legs reachable (gives the natural bob) + a style bounce
    let hy = this.J.hips[1] - st.knee * H - hunch * 0.03 * H;
    const Lmax = legLen * 0.992;
    for (let s = 0; s < 2; s++) {
      const F = this.feet[s], sd = s === 0 ? 1 : -1;
      const dx = F.x - (hipsX + sd * P.hipX), dz = F.z;
      hy = Math.min(hy, F.y + Math.sqrt(Math.max(0, Lmax * Lmax - dx * dx - dz * dz)) + this.hipOff);
    }
    if (st.bounce > 1.5) hy += W * 0.01 * H * Math.abs(Math.sin(this.phase * Math.PI * 2)) * (st.bounce - 1);
    hy -= Math.abs(sh) * 0.006 * H;
    this.hipsYV += ((hy - this.hipsY) * 1200 - this.hipsYV * 60) * dt; this.hipsY += this.hipsYV * dt;
    if (Math.abs(this.hipsY - hy) > 0.04) { this.hipsY = hy; this.hipsYV = 0; }
    // --- breathing, idle glances, turning
    const breath = Math.sin(this.t * 1.6) * (1 - W * 0.5);
    this.glanceT -= dt;
    if (this.glanceT < 0) {
      this.glanceT = 1.5 + Math.random() * 4;
      const away = Math.random() < 0.5 * idleW + 0.12;
      this.glanceTarget[0] = away ? (Math.random() * 2 - 1) * (0.7 - W * 0.45) : 0;
      this.glanceTarget[1] = away ? (Math.random() * 2 - 1) * 0.14 - 0.03 : 0;
    }
    this.glance[0] = lerp(this.glance[0], this.glanceTarget[0], 1 - Math.exp(-dt * 2.5));
    this.glance[1] = lerp(this.glance[1], this.glanceTarget[1], 1 - Math.exp(-dt * 2.5));
    // --- look-at (yaw / pitch relative to the body)
    let ly = this.glance[0] * (1 - D.w * 0.5) + clamp(this.yawRate * 0.2, -0.55, 0.55), lp = this.glance[1];
    if (lookAt) {
      this.root.updateWorldMatrix(true, false);
      _v.copy(lookAt);
      this.root.worldToLocal(_v);
      const yaw0 = Math.atan2(_v.x, _v.z), pitch0 = Math.atan2(_v.y - P.eyeY, Math.hypot(_v.x, _v.z));
      if (Math.abs(yaw0) < 2.1) { ly = clamp(yaw0, -1.3, 1.3); lp = clamp(pitch0, -0.6, 0.45); }
    }
    for (let i = 0; i < 2; i++) { this.lookV[i] += (((i ? lp : ly) - this.look[i]) * 42 - this.lookV[i] * 12) * dt; this.look[i] += this.lookV[i] * dt; }
    const lookYaw = this.look[0], lookPitch = this.look[1];
    // --- expression timing + body language
    if (this.exprHold > 0) { this.exprHold -= dt; if (this.exprHold <= 0) { this.exprPrev = this.expr; this.expr = 'neutral'; this.exprK = 0; } }
    this.exprK = Math.min(1, this.exprK + dt / 0.16);
    const ex = this.expr;
    const mt = MOOD[ex] || MOOD.neutral, mk = 1 - Math.exp(-dt * 6);
    for (let i = 0; i < 3; i++) this.mood[i] = lerp(this.mood[i], mt[i] + (ex === 'sleepy' && i === 0 ? Math.sin(this.t * 0.8) * 0.05 : 0), mk);
    const talkNow = !!talking || this.talkHold > 0;
    this.talkHold = Math.max(0, this.talkHold - dt);
    this.talkAmt = lerp(this.talkAmt, talkNow ? 1 : 0, 1 - Math.exp(-dt * 8));
    // ================================================================ pose the bones
    b.hips.position.set(R.hips.x + hipsX, this.hipsY + this.mood[2] * Math.abs(Math.sin(this.t * 9)) * 0.008 * H * (1 - D.w) + D.hips[1], R.hips.z - hunch * 0.02 * H + D.hips[2]);
    const hipsPitch = 0.03 * this.spd * W - hunch * 0.1 + D.rot[0];
    setQ(b.hips, hipsPitch, hipsYaw, hipsRoll);
    // sitting: the hips lower onto the seat and slide back (blended); the legs follow after the IK below
    this.sitV += (((this.seatY > 0 ? 1 : 0) - this.sitK) * 30 - this.sitV * 10) * dt; this.sitK = clamp(this.sitK + this.sitV * dt, 0, 1);
    const sk = smooth(this.sitK);
    if (sk > 0.001) { b.hips.position.y -= Math.max(0, P.hipY - this.seatH) * sk; b.hips.position.z -= 0.1 * H / 1.7 * sk; }
    // jogging bounce, a tipsy sway
    if (jk > 0.01) b.hips.position.y += W * jk * Math.abs(Math.sin(this.phase * Math.PI * 2)) * 0.022 * H;
    const tip = this.tipsy ? this.tipsy * Math.sin(this.t * 1.1) : 0;
    const lean = st.lean * Math.min(1.5, this.spd) * W + 0.1 * jk * W;
    const talkNod = this.talkAmt * Math.sin(this.t * 5.3) * 0.025;
    // big turns are shared with the chest
    const chestYawN = lookYaw * 0.08 + (lookYaw > 0.8 ? lookYaw - 0.8 : lookYaw < -0.8 ? lookYaw + 0.8 : 0) * 0.7;
    // (a waddle rocks the whole torso with the pelvis; a swagger turns and rolls the shoulders against the hips)
    const rk = 1 / Math.max(1, st.sway), tw = 1.15 + 0.5 * (st.twist - 1), roll = (st.twist - 1) * 0.03 * W * Math.sin(Math.PI * 2 * this.phase) * Math.min(1, this.spd);
    setQ(b.spine, 0.02 + lean + hunch * 0.5 + breath * 0.008 + 0.0, -hipsYaw * 0.4 + lookYaw * 0.04, -hipsRoll * 0.55 * rk + tip * 0.07);
    setQ(b.chest, 0.01 + hunch * 0.55 + this.mood[1] - breath * 0.012, -hipsYaw * tw + chestYawN, -hipsRoll * 0.4 * rk - this.yawRate * this.spd * 0.03 + roll);
    // head stabilised against the torso, then turned toward the look target
    const torsoYaw = hipsYaw * (1 - 0.4 - tw) + lookYaw * 0.04 + chestYawN;
    const headYaw = clamp(lookYaw - torsoYaw, -1.0, 1.0);
    const torsoPitch = hipsPitch + 0.03 + lean + hunch * 1.05 + this.mood[1];
    const bob = W * Math.sin(this.phase * Math.PI * 4 + 0.6) * 0.015 * st.bounce;
    // the nod / flinch channel
    this.nodT += dt; this.flinchT += dt;
    const nodA = this.nodT < 0.75 ? this.nodK * (this.nodT < 0.22 ? smooth(this.nodT / 0.22) : 1 - smooth((this.nodT - 0.22) / 0.53)) : 0;
    const flinA = this.flinchT < 0.9 ? this.flinchK * (this.flinchT < 0.08 ? this.flinchT / 0.08 : 1 - smooth((this.flinchT - 0.08) / 0.82)) : 0;
    setQ(b.neck, -torsoPitch * 0.4 + this.mood[0] * 0.4 + nodA * 0.12 - flinA * 0.12, headYaw * 0.35, hipsRoll * 0.3);
    setQ(b.head, -torsoPitch * 0.5 - lookPitch * 0.85 + this.mood[0] * 0.6 + bob + talkNod + nodA * 0.28 - flinA * 0.22, headYaw * 0.65, hipsRoll * 0.3 + Math.sin(this.t * 0.37) * 0.02 * idleW + tip * 0.14);
    this.eyeLead = clamp((ly - lookYaw) * 4 + (lookYaw - torsoYaw - headYaw) * 3, -2.2, 2.2);
    this.eyeLeadY = clamp((lp - lookPitch) * 4 - lookPitch * 1.5, -1, 1.5);
    // --- legs: IK to the planted feet
    for (let s = 0; s < 2; s++) this.legIK(s, hipsPitch);
    if (this.pedal) this.pedalPh = ((this.pedalPh || 0) + this.pedal * dt) % (Math.PI * 2);
    if (sk > 0.001) for (let s = 0; s < 2; s++) {
      const side = s === 0 ? 'L' : 'R', sd = s === 0 ? 1 : -1;
      // on a bicycle the legs go round with the pedals
      const pp = this.pedal !== undefined && this.pedal !== null && this.pedalPh !== undefined ? this.pedalPh + s * Math.PI : null;
      const th = pp !== null ? -1.05 + 0.38 * Math.sin(pp) : -1.42, kn = pp !== null ? 1.15 + 0.42 * Math.sin(pp + 1.3) : 1.36;
      _q.setFromEuler(_e.set(th, sd * 0.05, sd * 0.07, 'ZXY')); b['thigh' + side].quaternion.slerp(_q, sk);
      _q.setFromEuler(_e.set(kn, 0, 0, 'YXZ')); b['shin' + side].quaternion.slerp(_q, sk);
      _q.setFromEuler(_e.set(0.06, sd * 0.1, 0, 'YXZ')); b['foot' + side].quaternion.slerp(_q, sk);
      this.thighFwd[s] = lerp(this.thighFwd[s], 1.42, sk);
    }
    // --- arms: swing with the opposite leg (base pose), then gestures blend over
    for (let s = 0; s < 2; s++) {
      const sd = s === 0 ? 1 : -1, side = s === 0 ? 'L' : 'R';
      const otherFwd = (this.feet[1 - s].z - this.feet[s].z) / Math.max(0.05, 2 * half);
      let swing = st.swing * (0.26 + 0.24 * Math.min(1.6, this.spd)) * W * (1 + 0.4 * jk);
      const hold = side === 'L' ? this.holdL : null;
      if (hold === 'case') swing *= 0.5;
      const fw = otherFwd * swing;
      const abd = st.spread + (hold === 'case' ? 0.1 : 0) + breath * 0.008 + (P.avg ? P.avg.belly : P.belly) * 2 + (P.armOut || 0) - sh * sd * 0.03;
      const elbow = 0.14 + hunch * 0.5 + Math.max(0, fw) * 0.85 + Math.max(0, -fw) * 0.1 + (hold === 'case' ? -0.1 : 0) + jk * W * 1.15;
      setQ(b['arm' + side], -(fw + 0.03 + hunch * 0.3), sd * -0.1 * (1 - W * 0.5), sd * abd, 'ZXY');
      b['arm' + side].position.copy(R['arm' + side]); b['arm' + side].position.y += breath * 0.0015 * H + flinA * 0.03 * H / 1.7;
      setQ(b['fore' + side], -Math.max(0.02, elbow), sd * 0.3, 0);
      setQ(b['hand' + side], 0.08, sd * 0.12, sd * 0.06);
    }
    // gestures (slerp toward the gesture pose)
    b.prop.scale.setScalar(1e-4); b.box.scale.setScalar(1e-4); // (tiny, not 0: zero-scaled bones give NaN skinned normals, which bloom spreads over the frame)
    let lift = 0;
    for (const g of this.gestures) {
      const w = smooth(g.w), G = g.pose;
      if (w <= 0.001) continue;
      if (G.L && (!this.holdL || g.name === 'carry' || g.name === 'dance')) this.armIK('L', G.L, w);
      if (G.R) this.armIK('R', G.R, w);
      addQ(b.spine, G.spine, w); addQ(b.chest, G.chest, w); addQ(b.neck, G.neck, w); addQ(b.head, G.head, w);
      if (!GESTURES[g.name]?.legs) { b.hips.position.y += G.hips[1] * w; b.hips.position.z += G.hips[2] * w; }
      lift += G.lift * w;
      if (G.prop && w > 0.55) { b.prop.scale.setScalar(1); this.propAt = G.prop; }
      if (G.box && w > 0.25) b.box.scale.setScalar(1);
      if (G.eyes) { this.eyes[0] = lerp(this.eyes[0], G.eyes[0], w); this.eyes[1] = lerp(this.eyes[1], G.eyes[1], w); }
    }
    if (lift) { b.armL.position.y += lift; b.armR.position.y += lift; }
    if (sk > 0.3) {
      const k = P.H / 1.72, ky = -(P.waistY - P.hipY) + 0.035 * k, kz = 0.2 * k;
      let busyL = false, busyR = false;
      for (const g of this.gestures) if (g.w > 0.3) { if (g.pose.L) busyL = true; if (g.pose.R) busyR = true; }
      const w = smooth((sk - 0.3) / 0.7);
      if (!busyL && this.holdL !== 'case') this.armIK('L', LAP(P.shX * 0.55, ky, kz, 1), w);
      if (!busyR) this.armIK('R', LAP(-P.shX * 0.55, ky, kz, -1), w);
    }
    if (b.box.scale.x > 0.5) { b.box.position.set(this.boxPos[0], this.boxPos[1], this.boxPos[2]); b.box.quaternion.identity(); }
    if (b.prop.scale.x > 0.5) this.placeProp();
    // the camera on the neck strap is the one in the hands while photographing
    if (this.hasCam) b.bag.scale.setScalar(b.prop.scale.x > 0.5 ? 1e-4 : 1);
    // --- secondary motion: tails, bag, skirt
    this.secondary(dt);
    // --- face
    this.updateFace(dt, talkNow, headYaw, lookYaw, lookPitch, gW);
  }

  /** Put the phone / camera at a chest-space point (upright, screen toward the face) though it hangs off the right hand. */
  placeProp() {
    const b = this.b, p = this.propAt;
    b.hips.updateMatrixWorld(true);
    // chest-space target -> hand-local transform
    _m.copy(b.handR.matrixWorld).invert().multiply(b.chest.matrixWorld);
    _v.set(p[0], p[1], p[2]).applyMatrix4(_m);
    _q.setFromRotationMatrix(_m);
    b.prop.position.copy(_v); b.prop.quaternion.copy(_q);
    b.prop.updateMatrixWorld(true);
  }

  /** Preferred walking-speed factor for this body (heavy people walk a little slower): callers scale their speed. */
  get pace() { return this.style?.pace ?? 1; }
  /** How much wider than average this body is (the crowd's personal space). */
  get girth() { return this.P.girth || 1; }

  get holdL() {
    if (this._holdL === undefined) this._holdL = this.spec.acc.some((a) => ['briefcase', 'handbag', 'ecobag'].includes(a.kind)) ? 'case' : this.spec.acc.some((a) => a.kind === 'cane') ? 'cane' : null;
    return this._holdL;
  }

  /** Two-bone leg IK (in the pelvis frame) + ankle pitch so the foot keeps its planned angle. */
  legIK(s, hipsPitch) {
    const b = this.b, side = s === 0 ? 'L' : 'R', sd = s === 0 ? 1 : -1;
    const F = this.feet[s], hips = b.hips;
    _v.copy(this.rest['thigh' + side]).applyQuaternion(hips.quaternion).add(hips.position); // hip joint
    _v2.set(F.x, F.y, F.z).sub(_v);
    _q.copy(hips.quaternion).invert();
    _v2.applyQuaternion(_q); // hip -> ankle in the pelvis frame
    const a = this.thighLen, c = this.shinLen;
    const l = clamp(_v2.length(), (a + c) * 0.35, (a + c) * 0.9995);
    const abd = Math.atan2(_v2.x, -_v2.y);
    const fwd = Math.atan2(_v2.z, Math.hypot(_v2.y, _v2.x));
    const cosA = clamp((a * a + l * l - c * c) / (2 * a * l), -1, 1);
    const cosK = clamp((a * a + c * c - l * l) / (2 * a * c), -1, 1);
    const thighFwd = fwd + Math.acos(cosA), knee = Math.PI - Math.acos(cosK);
    setQ(b['thigh' + side], -thighFwd, sd * 0.03, abd, 'ZXY');
    setQ(b['shin' + side], knee, 0, 0);
    setQ(b['foot' + side], F.p + thighFwd - knee - hipsPitch, sd * 0.1, -abd * 0.6);
    this.thighFwd[s] = thighFwd;
  }

  /** Two-bone arm IK in chest space. A: { t: wrist target, p: elbow pole, hand: euler }, w: blend weight. */
  armIK(side, A, w) {
    const b = this.b, P = this.P;
    const up = b['arm' + side], fore = b['fore' + side], hand = b['hand' + side];
    const a = P.shoulderY - P.elbowY, c = P.elbowY - P.wristY;
    _v.set(A.t[0], A.t[1], A.t[2]);
    // a deeper chest / belly than the average body the poses are made on: hands in front of the torso clear it
    if (P.fwd && _v.z > -0.02 && Math.abs(_v.x) < P.shX * 1.15 && _v.y > P.hipY - P.waistY - 0.05 && _v.y < P.shoulderY - P.waistY + 0.05) _v.z += P.fwd;
    _v.sub(up.position); // shoulder -> wrist
    const dn = _v2.copy(_v).normalize();
    const l = clamp(_v.length(), (a + c) * 0.25, (a + c) * 0.999);
    const cosA = clamp((a * a + l * l - c * c) / (2 * a * l), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
    const pn = _v3.set(A.p[0], A.p[1], A.p[2]);
    pn.addScaledVector(dn, -pn.dot(dn)).normalize();
    const u1 = _v4.copy(dn).multiplyScalar(cosA).addScaledVector(pn, sinA).normalize(); // upper arm direction
    const u2 = _v.copy(dn).multiplyScalar(l).sub(_v5.copy(u1).multiplyScalar(a)).normalize(); // forearm direction
    const fwd = _bz.copy(u2).addScaledVector(u1, -u2.dot(u1));
    if (fwd.lengthSq() < 1e-6) fwd.copy(pn).negate(); else fwd.normalize();
    _by.copy(u1).negate(); _bx.crossVectors(_by, fwd);
    _m.makeBasis(_bx, _by, fwd);
    _q.setFromRotationMatrix(_m);
    up.quaternion.slerp(_q, w);
    _q2.setFromEuler(_e.set(-Math.acos(clamp(u1.dot(u2), -1, 1)), 0, 0, 'YXZ'));
    fore.quaternion.slerp(_q2, w);
    _q2.setFromEuler(_e.set(A.hand[0], A.hand[1], A.hand[2], 'YXZ'));
    hand.quaternion.slerp(_q2, w);
  }

  secondary(dt) {
    const b = this.b;
    // body-frame acceleration of the root + gait bounce drive damped springs
    const yaw = this.root.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw);
    const ax = this.acc.x * c - this.acc.z * s, az = this.acc.x * s + this.acc.z * c;
    const W = this.walkW, bounce = W * Math.sin(this.phase * Math.PI * 4) * (0.5 + this.spd);
    const sway = W * Math.cos(Math.PI * 2 * (this.phase - 0.3)) * this.spd;
    const spring = (S, fx, fz, k, d) => {
      S.vx += (-S.x * k - S.vx * d + fx) * dt; S.vz += (-S.z * k - S.vz * d + fz) * dt;
      S.x = clamp(S.x + S.vx * dt, -0.9, 0.9); S.z = clamp(S.z + S.vz * dt, -0.7, 0.7);
    };
    const turn = this.yawRate;
    // the hips' own bounce / sway (dancing) shakes them too
    const hp = b.hips.position, hv = _v.set(0, 0, 0);
    if (this.hpPrev) { hv.subVectors(hp, this.hpPrev).divideScalar(dt); this.hpA.subVectors(hv, this.hpV).divideScalar(dt).clampLength(0, 20); this.hpV.copy(hv); }
    else this.hpPrev = new THREE.Vector3();
    this.hpPrev.copy(hp);
    const hay = this.hpA.y * this.dnc.w, hax = this.hpA.x * this.dnc.w;
    for (let i = 0; i < 2; i++) {
      const T = this.tails[i];
      spring(T, az * 0.9 + bounce * 2.5 + hay * 0.8, -ax * 0.8 + sway * 5 + turn * 1.5 - hax * 0.8, 40, 5);
      setQ(i === 0 ? b.tailL : b.tailR, T.x * 0.6 + W * this.spd * 0.18, 0, T.z * 0.6);
    }
    spring(this.bagS, az * 0.6 + bounce * 1.6 + hay * 0.6, -ax * 0.6 + sway * 3 + turn - hax * 0.6, 30, 4.5);
    setQ(b.bag, this.bagS.x * 0.3, 0, this.bagS.z * 0.3);
    // skirt follows the thighs and widens when the legs spread
    const tl = this.thighFwd[0], tr = this.thighFwd[1];
    const S = this.skirtS;
    S.v += (((tl + tr) * 0.25 - S.x) * 120 - S.v * 16) * dt; S.x += S.v * dt;
    S.s = lerp(S.s, 1 + Math.abs(tl - tr) * 0.7, 1 - Math.exp(-dt * 14));
    setQ(b.skirt, -S.x, 0, 0);
    b.skirt.scale.set(1 + Math.abs(tl - tr) * 0.08, 1, S.s);
  }

  updateFace(dt, talking, headYaw, lookYaw, lookPitch, gW) {
    const f = this.face;
    // blink: ~0.16 s, every 2-6.5 s (sometimes a double blink)
    this.blinkT -= dt;
    let blink = 0;
    if (this.blinkT < 0) {
      const u = -this.blinkT / 0.16;
      blink = u < 0.4 ? u / 0.4 : u < 1 ? 1 - (u - 0.4) / 0.6 : 0;
      if (u >= 1) this.blinkT = Math.random() < 0.15 ? 0.22 : 2 + Math.random() * 4.5;
    }
    // eyes lead the head (the part of the look the head hasn't covered yet) + small saccades
    this.saccT -= dt;
    if (this.saccT < 0) { this.saccT = 0.7 + Math.random() * 2.4; this.sacc[0] = Math.random() < 0.55 ? 0 : Math.random() < 0.5 ? -1 : 1; this.sacc[1] = Math.random() < 0.85 ? 0 : 0.5; }
    let ex = clamp(this.eyeLead + this.sacc[0], -2.2, 2.2);
    let ey = this.eyeLeadY + this.sacc[1];
    if (gW > 0.3) { ex = this.eyes[0]; ey = this.eyes[1]; }
    this.eyes[0] = lerp(this.eyes[0], 0, 1 - Math.exp(-dt * 4)); this.eyes[1] = lerp(this.eyes[1], 0, 1 - Math.exp(-dt * 4));
    // talking: syllable mouth shapes with little pauses
    let mo = 0, mr = 0, mw = 1;
    if (talking) {
      this.mouthT -= dt;
      if (this.mouthT < 0) {
        this.mouthT = 0.065 + Math.random() * 0.07;
        const r = Math.random();
        this.mouth = r < 0.16 ? [0, 0, 1] : r < 0.42 ? [1.3, 0, 1] : r < 0.68 ? [2.5, 0.1, 1.04] : r < 0.84 ? [2.1, 0.9, 0.8] : [3.1, 0.3, 1];
        if (Math.random() < 0.07) { this.mouth = [0, 0, 1]; this.mouthT += 0.22; }
      }
      [mo, mr, mw] = this.mouth;
    }
    // previous -> current expression (one in-between frame)
    exprParams(this.exprPrev, this.Ea); exprParams(this.expr, this.Eb);
    const k = this.exprK < 0.5 ? 0.5 : 1;
    const E = this.Ef;
    for (const key in this.Eb) E[key] = lerp(this.Ea[key], this.Eb[key], k);
    if (talking) { E.open = Math.max(E.open * 0.4, mo); E.round = Math.max(E.round * 0.5, mr); E.mouthW *= mw; E.teeth = mo > 2.2 ? 1 : E.teeth; }
    E.blink = blink > 0.7 ? 1 : blink > 0.2 ? 0.55 : 0;
    E.lookX = Math.round(ex);
    E.lookY = Math.round(clamp(ey + (E.lookY || 0), -1, 2) * 2) / 2;
    // repaint only what changed
    const exprKey = exprKeyOf(this.exprPrev, this.expr, k);
    const eyeKey = eyeKeyOf(E);
    const mouthKey = mouthKeyOf(E);
    if (this.job) return;
    if (exprKey !== this.faceExprKey) { this.faceExprKey = exprKey; this.faceEyeKey = eyeKey; this.faceMouthKey = mouthKey; f.paint(E); this.flushFace(null); return; }
    if (eyeKey !== this.faceEyeKey) { this.faceEyeKey = eyeKey; this.flushFace(f.paint(E, f.eyeRect())); }
    if (mouthKey !== this.faceMouthKey) { this.faceMouthKey = mouthKey; this.flushFace(f.paint(E, f.mouthRect())); }
  }

  flushFace(r) {
    const B = this.face.B;
    const [x, y, w, h] = r || [B.x - 1, B.y - 1, B.w + 2, B.h + 2];
    this.pix.ctx.putImageData(this.pix.img, 0, 0, x, y, w, h);
    this.pix.dirty = false;
    this.tex.needsUpdate = true;
  }
}

const _lap = { t: [0, 0, 0], p: [0, 0, 0], hand: [0, 0, 0] };
/** A hand resting on the knee (arm IK target in chest space). */
function LAP(x, y, z, sd) { _lap.t[0] = x; _lap.t[1] = y; _lap.t[2] = z; _lap.p[0] = sd; _lap.p[1] = 0.2; _lap.p[2] = -0.7; _lap.hand[0] = 0.5; _lap.hand[1] = sd * 0.2; _lap.hand[2] = 0; return _lap; }
function setQ(bone, x, y, z, order = 'YXZ') { bone.quaternion.setFromEuler(_e.set(x, y, z, order)); }
function addQ(bone, a, w) {
  if (!a[0] && !a[1] && !a[2]) return;
  _q.setFromEuler(_e.set(a[0] * w, a[1] * w, a[2] * w, 'YXZ'));
  bone.quaternion.multiply(_q);
}
function newPose() { return { L: null, R: null, spine: [0, 0, 0], chest: [0, 0, 0], neck: [0, 0, 0], head: [0, 0, 0], hips: [0, 0, 0], hipsR: [0, 0, 0], feet: [[0, 0, 0, 0], [0, 0, 0, 0]], home: true, fw: 0, lift: 0, prop: false, box: false, eyes: null }; }
