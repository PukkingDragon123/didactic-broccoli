// The salon's carousel (src/dressing/salonui.js drives it): a category's pieces as real 3D models floating in the salon
// itself (in the stage's scene, lit by its lamps and windows, inked by its outline pass, seen in its mirrors), in an arc
// in front of you, below your face: the chosen one big in the middle, slowly turning; two either side, smaller and
// further back, bobbing out of step. It turns round like a ring (drag it and it carries on, then springs to the nearest
// piece; the arrows, the wheel and the keys step it). Only the pieces near the front are built (about seven); the
// rest are dropped as they go round the back. Under the one in front a gear-and-rune ring turns in the room, tipped
// toward the camera, the piece standing in it (pixel art: a nearest-filtered texture, turned in steps).
// Hats float on their own (the display head left out); "none" floats as the empty hat stand. (A piece you can't get
// yet floats in its own paint: the UI hangs a padlock on it.)
//   const C = new Carousel(stage);  C.set(items, start, statusOf);  C.update(dt)  (the spin)
//   C.place(geo)   each frame after the camera moves, before the scene is drawn (stage.preRender): geo = the slot
//                  layout in CSS px { cx, cy, S, X, rise }
//   C.step(d), C.goTo(i), C.drag(dItems), C.release(vel), C.index (the piece in front), C.at(i) -> screen info
//   C.pick(x, y) -> index | -1;  C.clear();  C.dispose()
import * as THREE from 'three';
import { cosmeticPreview } from '../people/cosmetics.js';
import { hasPrint, printOf, loadPrint } from '../cosmetics/prints.js';
import { assetReady, assetNow, preloadAssets } from '../kit/assets.js';
import { lpAsset } from '../kit/lowpixWorld.js';
import { ringTop } from './ironworks.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrapTo = (d, n) => ((((d % n) + n * 1.5) % n) - n / 2);
const KEEP = 3.6; // built while this close to the front (pieces); dropped past KEEP + 1
const SHOW = 2.55; // drawn while this close
const NONE_MODEL = { hat: ['tokoya_hatstand'], face: ['tokoya_nosestand'] };
const painted = (c) => typeof c.spec === 'function' && !c.preview && !c.wear;

/** How big a piece is drawn d places from the front (1 in front). */
export function sizeAt(d) {
  const a = Math.abs(d);
  return clamp(1 - 0.42 * Math.min(a, 1) - 0.22 * clamp(a - 1, 0, 1) - 0.36 * clamp((a - 2) / 0.55, 0, 1), 0, 1);
}

export class Carousel {
  constructor(stage, { popAt } = {}) {
    this.stage = stage;
    this.popAt = popAt || ((dir, t) => (dir > 0 ? (t > 0 ? [1, 1] : [0, 0]) : t > 0 ? [0, 0] : [1, 1]));
    this.group = new THREE.Group();
    this.group.name = 'salon-carousel';
    stage.scene.add(this.group);
    this.items = [];
    this.spin = 0; this.vel = 0; this.goal = 0; this.dragging = false;
    this.t = 0; this.shake = 0;
    this.appear = { dir: 1, t: 0, held: true };
    // the ring: a pixel-art disc (its texture nearest-filtered, no mipmaps), unlit
    const tex = this.ringTex = new THREE.CanvasTexture(ringTop());
    tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
    this.ringMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, depthWrite: true });
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.ringMat);
    this.ring.frustumCulled = false; this.ring.renderOrder = 1;
    this.group.add(this.ring);
    this.ringAng = 0; this.ringKick = 0;
    this._v = new THREE.Vector3(); this._d = new THREE.Vector3(); this._f = new THREE.Vector3(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler();
  }

  get n() { return this.items.length; }
  get loops() { return this.items.length >= 5; } // (fewer: a row that stops at its ends)
  /** The piece nearest the front. */
  get index() { const n = this.n; if (!n) return -1; const i = Math.round(this.spin); return this.loops ? ((i % n) + n) % n : clamp(i, 0, n - 1); }
  /** How far piece i is from the front (pieces; + to the right). */
  dOf(i) { return this.loops ? wrapTo(i - this.spin, this.n) : i - this.spin; }
  /** Settled on a piece (not moving, square in front). */
  get settled() { return !this.dragging && this.goal != null && Math.abs(this.goal - this.spin) < 0.02 && Math.abs(this.vel) < 0.05; }

  /** The pieces to show (items: catalogue items; start: the one in front; statusOf(it): 'owned' | 'free' | 'shop' |
   *  'locked'). */
  set(items, start = 0, statusOf = () => 'owned') {
    this.clear();
    this.statusOf = statusOf;
    this.items = items.map((it, i) => ({ it, i, model: null, pivot: null, ang: 0.5 + i * 0.7, phase: i * 1.37, bump: 0, hov: 0, scr: null, locked: statusOf(it) === 'locked' }));
    this.spin = this.goal = clamp(start, 0, Math.max(0, items.length - 1)); this.vel = 0;
  }
  /** A piece's status changed (bought, taken, unlocked). */
  refresh() { for (const I of this.items) I.locked = this.statusOf(I.it) === 'locked'; }
  clear() {
    for (const I of this.items) this.drop(I);
    this.items = [];
  }

  // ------------------------------------------------------------------------------------------ turning
  step(d) {
    if (!this.n) return;
    const from = this.goal ?? Math.round(this.spin);
    let g = Math.round(from + d);
    if (!this.loops) g = clamp(g, 0, this.n - 1);
    this.goal = g;
  }
  /** Turn the shortest way round to piece i. */
  goTo(i) {
    if (!this.n) return;
    const from = this.goal ?? this.spin;
    this.goal = this.loops ? Math.round(from + wrapTo(i - from, this.n)) : clamp(i, 0, this.n - 1);
  }
  /** Dragged by dItems pieces (held). */
  drag(dItems, dt) {
    this.dragging = true; this.goal = null;
    this.spin += dItems;
    if (!this.loops) this.spin = clamp(this.spin, -0.35, this.n - 0.65);
    this.vel = clamp(this.vel * 0.4 + (dItems / Math.max(0.004, dt)) * 0.6, -16, 16);
  }
  /** Let go: it carries on (flung), slows, and springs to a piece. */
  release(still = false) {
    this.dragging = false;
    if (still) this.vel *= 0.15;
    this.goal = null;
  }
  /** A fling (the wheel): pieces a second. */
  push(v) { this.goal = null; this.vel = clamp(this.vel + v, -16, 16); }

  update(dt) {
    this.t += dt;
    // the ring turns (faster while the pieces swing, a kick when one locks in), in whole steps: pixel art doesn't glide
    this.ringKick = Math.max(0, this.ringKick - dt * 1.8);
    this.ringAng += dt * (0.35 + Math.abs(this.vel) * 0.6 + this.ringKick * 3);
    this.shake = Math.max(0, this.shake - dt * 2.2);
    if (!this.appear.held) this.appear.t += dt;
    if (!this.n) return;
    if (this.goal != null) {
      this.vel += ((this.goal - this.spin) * 110 - this.vel * 15) * dt;
      if (Math.abs(this.goal - this.spin) < 0.002 && Math.abs(this.vel) < 0.02) { this.spin = this.goal; this.vel = 0; }
    } else if (!this.dragging) {
      this.vel *= Math.exp(-dt * 2.2);
      if (Math.abs(this.vel) < 2.2) { let g = Math.round(this.spin + this.vel * 0.16); if (!this.loops) g = clamp(g, 0, this.n - 1); this.goal = g; }
    }
    if (!this.dragging) this.spin += this.vel * dt;
    // (a ring: keep the spin near 0..n, so it never grows without end)
    if (this.loops && this.goal != null && Math.abs(this.spin) > this.n * 4) { const k = Math.round(this.spin / this.n) * this.n; this.spin -= k; this.goal -= k; }
    for (const I of this.items) {
      const d = this.dOf(I.i), a = Math.abs(d);
      if (a < KEEP && !I.model) this.build(I);
      else if (a > KEEP + 1 && I.model) this.drop(I);
      I.bump = Math.max(0, I.bump - dt * 3);
      // the one in front turns slowly; the rest turn back toward three-quarters on, facing in
      if (a < 0.5) I.ang += dt * (0.75 + Math.abs(this.vel) * 0.4);
      else { const rest = 0.55 - Math.sign(d) * 0.35 + Math.sin(this.t * 0.6 + I.phase) * 0.25; I.ang += (wrapTo(rest - I.ang, Math.PI * 2)) * Math.min(1, dt * 1.6) + this.vel * dt * 0.3; }
    }
  }

  // ------------------------------------------------------------------------------------------ the models
  build(I) {
    const it = I.it;
    let root = null;
    if (it.kind === 'cos') {
      const c = it.c;
      if (hasPrint(c.id) && !printOf(c.id)) { loadPrint(c.id); return; }
      if (c.wear && !c.wear.every(assetReady)) { if (!I.loading) { I.loading = true; preloadAssets(c.wear).finally(() => { I.loading = false; }); } return; }
      root = cosmeticPreview(c.id);
      const g = root.children[0];
      if (g?.children[0]?.isMesh && !painted(c)) g.children[0].visible = false; // (the display head)
    } else if (it.kind === 'none') {
      const ids = (NONE_MODEL[it.key] || ['tokoya_hatstand']).map(lpAsset);
      if (!ids.every(assetReady)) { if (!I.loading) { I.loading = true; preloadAssets(ids).finally(() => { I.loading = false; }); } return; }
      root = new THREE.Group();
      for (const id of ids) { const p = assetNow(id, { cast: false, receive: false }); if (p) root.add(p); }
    }
    if (!root) return;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3(), tmp = new THREE.Box3();
    root.traverse((o) => {
      if (!o.isMesh || !o.visible || !o.geometry) return;
      o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.union(tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
    });
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
    const pivot = new THREE.Group(), spinner = new THREE.Group();
    root.position.sub(ctr);
    spinner.add(root); pivot.add(spinner);
    I.model = root; I.pivot = pivot; I.spinner = spinner;
    I.unit = 1 / Math.max(size.x, size.y, size.z, 1e-3);
    pivot.visible = false;
    this.group.add(pivot);
  }
  drop(I) {
    if (!I.pivot) return;
    I.pivot.removeFromParent();
    // (the models' geometry and materials are shared caches: only the instance goes)
    I.model = I.pivot = I.spinner = null; I.scr = null;
  }

  // ------------------------------------------------------------------------------------------ placing
  /** Lay the pieces out round the arc and stand each in the scene on its slot's line of sight, at a depth between the
   *  camera and you (the one in front nearest), sized so it covers its slot on screen. geo in CSS px. */
  place(geo) {
    const st = this.stage, cam = st.camera;
    this.geo = geo;
    if (!geo || !this.n) { this.group.visible = false; return; }
    cam.updateMatrixWorld();
    const W = innerWidth, H = innerHeight, e5 = cam.projectionMatrix.elements[5];
    // the depth of the one in front: a little over halfway from the camera to you (never inside you)
    const head = st.bodyPoints().head, dist = cam.position.distanceTo(head);
    const z0 = clamp(dist * 0.5, 0.28, 2.2), fwd = this._f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    // (in a fixed shot, the JoJo snaps: they step aside)
    const shot = !!st.shotGoal;
    const pdt = clamp(this.t - (this.placedT ?? this.t), 0, 0.1); this.placedT = this.t;
    this.hideK = clamp((this.hideK ?? 0) + (shot ? 1 : -1) * pdt * 4, 0, 1);
    const ap = this.appear, show = this.n && (ap.dir > 0 || ap.t < 0.5);
    this.group.visible = !!show && this.hideK < 0.99;
    // the ring: under the slot in front, around the piece's foot, tipped 24 degrees toward the camera
    {
      const ry = geo.cy + geo.S * 0.36, z = z0 * 1.02;
      const p = this._v.set((geo.cx / W) * 2 - 1, 1 - (ry / H) * 2, 0.5).unproject(cam), dir = this._d.copy(p).sub(cam.position).normalize();
      const R = this.ring, [qx] = ap.held ? [0] : this.popAt(ap.dir, ap.t), k = (1 - this.hideK) * qx * (1 + 0.08 * Math.sin(this.ringKick * Math.PI));
      R.position.copy(cam.position).addScaledVector(dir, z / Math.max(0.2, dir.dot(fwd)));
      const s = ((geo.S * 1.3 * z) / (e5 * H * 0.5)) * k;
      R.scale.set(s, s, 1);
      // (faced along the line of sight to it, then laid back: seen at the same slant wherever it is on screen)
      R.up.set(0, 1, 0).applyQuaternion(cam.quaternion);
      R.lookAt(cam.position);
      const step = (Math.PI * 2) / 160;
      R.rotateX(-Math.PI / 2 + 0.42);
      R.rotateZ(Math.round(this.ringAng / step) * step);
      R.visible = k > 0.02;
    }
    for (const I of this.items) {
      const d = this.dOf(I.i), a = Math.abs(d), th = d * 0.62;
      const delay = Math.min(0.2, a * 0.05), [psx, psy] = ap.held ? [0, 0] : this.popAt(ap.dir, ap.t - (ap.dir > 0 ? delay : 0));
      const k = sizeAt(d) * (1 - this.hideK);
      const vis = a < SHOW && k > 0.03 && psx > 0.01;
      // its slot on screen
      const bob = Math.sin(this.t * 1.7 + I.phase) * geo.S * (a < 0.5 ? 0.025 : 0.05);
      const sx = geo.cx + geo.X * Math.sin(th) + (a < 0.5 ? Math.sin(this.t * 40) * this.shake * geo.S * 0.06 : 0);
      const sy = geo.cy - geo.rise * (1 - Math.cos(th)) + bob - I.hov * geo.S * 0.08 - Math.sin(I.bump * Math.PI) * geo.S * 0.12;
      const px = geo.S * k * (1 + 0.12 * Math.sin(I.bump * Math.PI));
      I.scr = vis ? { x: sx, y: sy, r: px / 2, d, k, built: !!I.pivot } : null;
      if (!I.pivot) continue;
      I.pivot.visible = vis;
      if (!vis) continue;
      // the line of sight through the slot, out to the piece's depth (further back round the sides)
      const z = z0 * (1 + 0.42 * (1 - Math.cos(th)));
      const p = this._v.set((sx / W) * 2 - 1, 1 - (sy / H) * 2, 0.5).unproject(cam), dir = this._d.copy(p).sub(cam.position).normalize();
      I.pivot.position.copy(cam.position).addScaledVector(dir, z / Math.max(0.2, dir.dot(fwd)));
      // its size: px on screen at that depth (world units per px there: z / (e5 * H / 2))
      const s = ((px * z) / (e5 * H * 0.5)) * I.unit;
      I.pivot.scale.set(s * psx, s * psy, s * psx);
      // facing the camera, tipped a little toward it (the crown shows), turning on its own up
      I.pivot.quaternion.copy(cam.quaternion);
      I.spinner.rotation.set(0.22, I.ang, 0);
    }
  }

  /** Screen info for piece i (CSS px: centre, radius, distance from the front), or null when it's not showing. */
  at(i) { return this.items[i]?.scr || null; }
  /** The piece under a screen point (the nearest the front first), or -1. */
  pick(x, y) {
    let best = -1, bd = 1e9;
    for (const I of this.items) {
      const s = I.scr;
      if (!s) continue;
      const q = Math.hypot(x - s.x, y - s.y);
      if (q < s.r * 1.05 && Math.abs(s.d) < bd) { bd = Math.abs(s.d); best = I.i; }
    }
    return best;
  }

  dispose() {
    this.clear();
    this.group.removeFromParent();
    this.ring.geometry.dispose(); this.ringMat.dispose(); this.ringTex.dispose();
  }
}
