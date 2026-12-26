// You, out on the lane in front of the shop, for the customize screen: the real street (no set, no copy: the game keeps
// running and drawing it, at whatever time of day it is), a camera on you framed in the part of the screen the panel
// leaves free, and you in a T-pose the whole time.
//   const st = new StreetStage(game);  st.begin(look, from);  st.layout(freeRectCSS);  st.frame(dt);  st.end()
//   st.setLook(look, { pop })   st.zoomTo('head' | 'full' | 'feet' | ...)   st.zoomBy(k)   st.yaw / yawVel / poseYaw
//   st.pick(x, y)   st.toScreen(v)   st.squash(k) / st.hop(k)
// begin() remembers the player (place, view, camera, HUD, clock) and end() puts every bit of it back. frame() runs right
// before the game draws (src/dressing/index.js), so the camera here has the last word in the game and in the title menu.
import * as THREE from 'three';
import { createAvatarHuman, normalizeAvatar } from '../people/avatar.js';
import { GESTURES, EXTRA_POSES } from '../people/gestures.js';
import { crowdOf } from '../people/crowd.js';
import { Puffs } from './puffs.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Where you stand on the lane, and which way the camera looks at you from (up the lane, the shop front behind you). */
export const SPOT = new THREE.Vector3(0.75, 0, 9.0);
export const CAM_AZ = Math.atan2(-3.8, 1.75);
const FOV = 36, REST = 0;
/** The ground the T-pose takes up: passers-by keep out of it. */
export const KEEP_R = 1.15;

// ------------------------------------------------------------------------------------------ the T-pose
// Arms straight out level, palms down, fingers out, square on: wrist targets at full reach from each shoulder.
GESTURES.tpose = { dur: Infinity };
EXTRA_POSES.tpose = (t, h, g) => {
  const L = (h.P.shoulderY - h.P.wristY) * 1.02;
  for (const [k, s] of [['L', 1], ['R', -1]]) {
    const p = h.rest[`arm${k}`];
    g[k] = { t: [p.x + s * L, p.y, p.z], p: [0, 0, -1], hand: [0, 0, 0] };
  }
  g.hands = { L: [1, 0, 0, 0, -1, 0], R: [-1, 0, 0, 0, -1, 0] };
};

// framings: the height of the middle (fraction of yours), the height and width to fit (m), how far down we look
export const FOCUS = {
  head: { y: 0.875, span: 0.72, pitch: 0.05 },
  upper: { y: 0.755, span: 0.98, pitch: 0.08 },
  full: { y: 0.49, span: 1.98, wide: 1.95, pitch: 0.13 },
  legs: { y: 0.3, span: 1.12, pitch: 0.16 },
  feet: { y: 0.07, span: 0.62, pitch: 0.36 },
  back: { y: 0.72, span: 1.2, pitch: 0.1 },
};

export class StreetStage {
  constructor(game) {
    this.game = game;
    this.t = 0;
    this.focus = 'full'; this.zoomK = 1;
    this.yaw = REST; this.yawVel = 0; this.poseYaw = null; this.poseT = 0; this.idleT = 0; this.dragging = false;
    this.sq = 0; this.sqV = 0; this.y = 0; this.vy = 0;
    this.cur = { y: 1, d: 4, pitch: 0.1, cx: null, cy: null, dolly: 0 };
    this.view = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fovDelta: 0 };
    this._v = new THREE.Vector3(); this._v2 = new THREE.Vector3(); this._look = new THREE.Vector3();
    this._m = new THREE.Matrix4(); this.up = new THREE.Vector3(0, 1, 0);
    this.rect = { x: 0, y: 0, w: innerWidth, h: innerHeight };
  }

  // ------------------------------------------------------------------------------------------ in and out
  begin(look, from = 'menu') {
    const g = this.game, P = g.player, cam = g.camera, pl = g.places;
    this.from = from;
    this.inWorld = from !== 'menu';
    const S = this.saved = {
      pos: P.pos.clone(), yaw: P.yaw, pitch: P.pitch, vel: P.vel.clone(), eye: P.eye, camBlend: P.camBlend, look: P.lookOverride, frozen: P.frozen,
      anchor: g.held?.anchor?.visible, interaction: g.interaction?.enabled, uiOpen: g.uiOpen, uiCine: g.uiCine,
      cam: { pos: cam.position.clone(), quat: cam.quaternion.clone(), fov: cam.fov, far: cam.far }, where: pl?.where ?? null, seat: pl?.seat ?? null, lock: pl?.lock ?? null,
      crowdR: null, cine: document.body.classList.contains('cine'),
    };
    if (this.inWorld) {
      P.frozen = true; g.uiOpen = true; g.uiCine = true;
      if (g.interaction) g.interaction.enabled = false;
      if (g.held?.anchor) g.held.anchor.visible = false;
      g.interaction?.setHint?.(null);
      g.clock?.hold?.('dressing');
      document.body.classList.add('cine');
      // from your room: out of its door for as long as this lasts (the room itself isn't touched)
      if (pl) { pl.seat = null; pl.lock = null; if (S.where) pl.setWhere(null); }
      P.lookOverride = this.view; P.camBlend = 1;
    }
    // passers-by, the level of detail and the lane's sounds all go by where the player is: that's you, on the spot
    this.crowd = crowdOf(g);
    S.crowdR = this.crowd.playerAgent.r;
    this.crowd.playerAgent.r = KEEP_R;
    this.standHere();
    this.puffs = new Puffs(g.scene);
    this.setLook(look);
    this.cur.cx = null;
  }

  standHere() {
    const P = this.game.player;
    P.pos.set(SPOT.x, 0, SPOT.z); P.vel.set(0, 0, 0);
    P.yaw = CAM_AZ + Math.PI; P.pitch = 0;
    if (this.game.needs) this.game.needs.hasPrev = false; // (you didn't walk here)
  }

  end() {
    const g = this.game, P = g.player, S = this.saved, cam = g.camera, pl = g.places;
    if (!S) return;
    this.saved = null;
    this.me?.dispose(); this.me?.root.removeFromParent(); this.me = null;
    this.puffs?.dispose(); this.puffs = null;
    this.crowd.playerAgent.r = S.crowdR;
    cam.clearViewOffset();
    if (this.inWorld) {
      if (pl) { if (S.where) pl.setWhere(S.where); pl.seat = S.seat; pl.lock = S.lock; }
      P.lookOverride = S.look; P.camBlend = S.camBlend;
      P.frozen = S.frozen; g.uiOpen = S.uiOpen || false; g.uiCine = S.uiCine || false;
      if (g.interaction) g.interaction.enabled = S.interaction !== false;
      if (g.held?.anchor) g.held.anchor.visible = S.anchor ?? true;
      g.clock?.release?.('dressing');
      if (!S.cine) document.body.classList.remove('cine');
    }
    P.pos.copy(S.pos); P.vel.copy(S.vel); P.yaw = S.yaw; P.pitch = S.pitch; P.eye = S.eye;
    if (g.needs) g.needs.hasPrev = false;
    cam.position.copy(S.cam.pos); cam.quaternion.copy(S.cam.quat); cam.fov = S.cam.fov; cam.far = S.cam.far;
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }

  // ------------------------------------------------------------------------------------------ you
  setLook(look, { pop = false } = {}) {
    const old = this.me;
    const h = createAvatarHuman(normalizeAvatar(look), { lazy: false });
    h.shiftTarget = 0; h.shiftT = 1e9; h.fidgetT = 1e9;
    h.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
    h.root.position.copy(SPOT);
    h.root.rotation.y = CAM_AZ + this.yaw;
    h.gesture('tpose', { hold: true });
    for (const q of h.gestures) { q.w = 1; q.v = 0; }
    this.me = h;
    this.game.scene.add(h.root);
    if (old) { old.dispose(); old.root.removeFromParent(); }
    for (let i = 0; i < 3; i++) h.update(1 / 30, {});
    this.shoulders(h);
    this.sole();
    if (pop) { this.squash(pop === 'big' ? 0.8 : 0.55); }
    return h;
  }
  get height() { return this.me?.height || 1.68; }

  /** Lift you so the lowest point of whatever shoes you have on rests on the road. */
  sole() {
    const h = this.me, b = new THREE.Box3();
    h.root.position.y = 0; h.root.scale.set(1, 1, 1);
    h.root.updateWorldMatrix(true, true);
    let low = Infinity;
    h.root.traverse((o) => {
      if (!o.isMesh || !o.visible || !o.geometry) return;
      if (o.isSkinnedMesh) o.computeBoundingBox(); else if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.isSkinnedMesh ? o.boundingBox : o.geometry.boundingBox;
      if (!bb || bb.isEmpty()) return;
      low = Math.min(low, b.copy(bb).applyMatrix4(o.matrixWorld).min.y);
    });
    this.soleY = Number.isFinite(low) ? clamp(-low, -0.1, 0.12) : 0;
  }
  /** Arms straight out pull the shoulders in a little (part of the pose, after it's made: the rig is untouched), so a
   *  sleeve meets the body instead of standing off it. */
  shoulders(h) { for (const s of ['L', 'R']) h.b[`arm${s}`].position.x = h.rest[`arm${s}`].x * 0.8; }
  /** A point on you at a fraction of your height (world). */
  at(f, out = new THREE.Vector3()) { return out.set(SPOT.x, this.soleY + this.y + this.height * f, SPOT.z); }
  squash(k = 0.5) { this.sqV -= k * 5.5; }
  hop(k = 1) { if (this.y <= 0.001) this.vy = 1.35 * k; }
  puff(f, rarity = 'common', n = 12, ramp = null) {
    // (sized to the framing: a close-up gets small ones)
    const p = this.at(f), c = this.game.camera.position, k = clamp(this.cur.d / 3.6, 0.42, 1);
    p.x += (c.x - p.x) * 0.06; p.z += (c.z - p.z) * 0.06;
    this.puffs?.burst(p, { n, r: 0.3 * Math.sqrt(k), size: 0.17 * k, up: 0.1, rarity, tint: ramp ? [ramp[5], ramp[6]] : null });
  }

  // ------------------------------------------------------------------------------------------ the camera
  layout(rect) { this.rect = rect; }
  zoomTo(name, cut = false) { if (!FOCUS[name]) return; this.focus = name; this.zoomK = 1; if (cut) this.cur.cx = null; }
  zoomBy(k) { this.zoomK = clamp(this.zoomK * k, 0.34, 1.45); }

  goal() {
    const F = FOCUS[this.focus] || FOCUS.full, H = this.height, s = H / 1.68, r = this.rect, t = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    // zooming in from a wide framing closes in on your face
    const k = F.span > 0.8 && this.focus !== 'legs' ? clamp((1 - this.zoomK) / 0.6, 0, 1) : 0;
    const span = Math.max(0.42, F.span * s * this.zoomK), y = lerp(F.y, FOCUS.head.y, k) * H;
    let d = (span / 2 / t) * (innerHeight / Math.max(80, r.h));
    if (F.wide) d = Math.max(d, ((F.wide * s * this.zoomK) / 2 / t) * (innerHeight / Math.max(80, r.w)));
    return { y, d: clamp(d, 0.7, 6.4), pitch: F.pitch, cx: r.x + r.w / 2, cy: r.y + r.h / 2 };
  }

  aim(dt) {
    const G = this.goal(), c = this.cur, cut = c.cx == null, k = cut ? 1 : 1 - Math.exp(-dt * 5.5);
    for (const q of ['y', 'd', 'pitch', 'cx', 'cy']) c[q] = cut ? G[q] : lerp(c[q], G[q], k);
    const cam = this.game.camera, V = this.view, cp = Math.cos(c.pitch);
    this._look.set(SPOT.x, c.y, SPOT.z);
    V.pos.set(SPOT.x + Math.sin(CAM_AZ) * cp * c.d, c.y + Math.sin(c.pitch) * c.d, SPOT.z + Math.cos(CAM_AZ) * cp * c.d);
    V.quat.setFromRotationMatrix(this._m.lookAt(V.pos, this._look, this.up));
    V.fovDelta = (this.game.player?.baseFov ?? 60) - FOV;
    cam.position.copy(V.pos); cam.quaternion.copy(V.quat); cam.fov = FOV; cam.aspect = innerWidth / innerHeight;
    // the free part of the screen gets you in its middle: the picture is shifted, not turned (no lean at the edge)
    cam.setViewOffset(innerWidth, innerHeight, innerWidth / 2 - c.cx, innerHeight / 2 - c.cy, innerWidth, innerHeight);
    cam.updateMatrixWorld();
  }

  // ------------------------------------------------------------------------------------------ per frame
  frame(dt) {
    const h = this.me;
    if (!h) return;
    this.t += dt;
    if (this.inWorld) { const P = this.game.player; P.lookOverride = this.view; P.camBlend = 1; }
    this.standHere();
    // turning on the spot: a drag, its fling, a pose the page asks for, then back round to face the camera
    if (this.dragging) this.idleT = 0;
    else if (this.poseYaw != null) {
      this.yaw += wrap(this.poseYaw - this.yaw) * Math.min(1, dt * 5);
      if ((this.poseT -= dt) <= 0) { this.poseYaw = null; this.idleT = 0; }
    } else {
      this.yawVel *= Math.exp(-dt * 2.6);
      if (Math.abs(this.yawVel) < 0.02) this.yawVel = 0;
      this.yaw += this.yawVel * dt;
      if (!this.yawVel && (this.idleT += dt) > 5) this.yaw += wrap((this.restYaw ?? REST) - this.yaw) * Math.min(1, dt * 1.6);
    }
    // the hop and the squash as a piece goes on
    this.vy -= 9.8 * dt; this.y += this.vy * dt;
    if (this.y <= 0) { if (this.vy < -0.6) this.sqV -= 1.6; this.y = 0; this.vy = 0; }
    this.sqV += (-this.sq * 210 - this.sqV * 15) * dt; this.sq += this.sqV * dt;
    const q = clamp(this.sq, -0.2, 0.2);
    h.root.position.set(SPOT.x, this.soleY + this.y, SPOT.z);
    h.root.rotation.set(0, CAM_AZ + this.yaw, 0);
    h.root.scale.set(1 - q * 0.5, 1 + q, 1 - q * 0.5);
    this.aim(dt);
    if (!h.currentGesture) h.gesture('tpose', { hold: true });
    h.update(dt, { speed: 0, lookAt: Math.abs(wrap(this.yaw)) < 1.3 ? this.game.camera.position : null });
    this.shoulders(h);
    this.puffs?.update(dt);
  }

  // ------------------------------------------------------------------------------------------ the screen
  toScreen(v) {
    const p = this._v.copy(v).project(this.game.camera);
    return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (1 - (p.y * 0.5 + 0.5)) * innerHeight, behind: p.z > 1 };
  }
  /** Is a screen point (CSS px) on you? */
  pick(x, y) {
    if (!this.me) return false;
    const a = this.toScreen(this.at(1.02)), b = this.toScreen(this.at(0)), w = Math.abs(b.y - a.y) * 0.18;
    return y > a.y && y < b.y && Math.abs(x - a.x) < w;
  }
}
