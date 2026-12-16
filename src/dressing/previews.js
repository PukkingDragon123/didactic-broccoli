// Spinning 3D previews for the dressing room's pieces: every compartment of the open drawer shows the real thing turning
// slowly on the spot (the hovered one turns faster), drawn live by one small renderer on a transparent canvas laid over
// the list; the piece you're looking at turns big in the hand mirror too (setBig: drawn by the same renderer, copied
// into the mirror's own 2D canvas). Hats,
// glasses and masks are their own models (src/cosmetics/wear.js through cosmeticPreview); clothes, shoes, bags and the
// base look (hair, face, tops, bottoms, build) are you wearing it, framed on the part that changes. Pieces you don't own
// yet turn as a dark ink silhouette. Models are built lazily for the cards in view (people at most one per frame), kept
// while they're used and dropped when the list moves on; dispose() frees everything, the context included.
//   const pv = new Previews(game, panelEl, scrollEl);  pv.setCards([{ uid, item, pic, locked }], look);
//   pv.setBig(canvas2d, item | null, locked);  pv.hover(uid);  pv.frame(dt);  pv.layout();  pv.dispose()
import * as THREE from 'three';
import { cosmeticPreview } from '../people/cosmetics.js';
import { createAvatarHuman, normalizeAvatar } from '../people/avatar.js';
import { hasPrint, printOf, loadPrint } from '../cosmetics/prints.js';
import { assetReady, preloadAssets } from '../kit/assets.js';

const BASE = ['body', 'shape', 'wt', 'ht', 'skin', 'hair', 'hairCol', 'top', 'topCol', 'bottom', 'botCol', 'eyes', 'brows', 'cheeks', 'eyeCol'];
const KEEP = 32; // people kept built (the cards in view and the ones just scrolled past)
const FOV = 26;
// how a piece worn by you is framed: [y0, y1] as fractions of your height, half width, a turn to start from
const CROP = {
  head: { y: [0.79, 1.08], w: 0.17 },
  face: { y: [0.82, 1.0], w: 0.13 },
  torso: { y: [0.45, 0.92], w: 0.27 },
  legs: { y: [0.0, 0.6], w: 0.25 },
  feet: { y: [-0.01, 0.13], w: 0.19, up: 0.55 },
  back: { y: [0.36, 0.96], w: 0.3, turn: Math.PI - 0.4 },
  full: { y: [-0.01, 1.04], w: 0.32 },
};
const CROP_OF = { hair: 'head', hairCol: 'head', eyes: 'face', brows: 'face', cheeks: 'face', eyeCol: 'face', top: 'torso', topCol: 'torso', bottom: 'legs', botCol: 'legs', body: 'full', shape: 'full', skin: 'full', hat: 'head', face: 'head', outfit: 'full', bag: 'back', shoes: 'feet' };
/** A hat / glasses piece painted onto you (no model of its own): shown on you. */
const painted = (c) => typeof c.spec === 'function' && !c.preview && !c.wear;
/** Is this card's picture you (slow to build) rather than a model on its own? */
const isPerson = (it) => !(it.kind === 'cos' && (it.c.slot === 'hat' || it.c.slot === 'face') && !painted(it.c));

export class Previews {
  constructor(game, panel, scroll) {
    this.game = game;
    this.scroll = scroll;
    const cv = this.canvas = document.createElement('canvas');
    cv.className = 'sl-pv-layer';
    cv.setAttribute('aria-hidden', 'true');
    panel.appendChild(cv);
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, stencil: false, premultipliedAlpha: true });
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.12;
    r.setClearColor(0x000000, 0);
    r.autoClear = false;
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.HemisphereLight(0xeef2f4, 0xa8a088, 1.7));
    const key = new THREE.DirectionalLight(0xfff0dc, 2.2); key.position.set(-1.5, 2.2, 2.5);
    const fill = new THREE.DirectionalLight(0xd8e4f0, 0.6); fill.position.set(2, 0.6, 1);
    this.scene.add(key, fill);
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 20);
    this.ink = new THREE.MeshBasicMaterial({ color: 0x24303c });
    this.lights = this.scene.children.filter((o) => o.isLight).map((l) => [l, l.intensity]);
    this.entries = new Map(); // key -> { obj, pivot, c (centre), dist, human, ready, used }
    this.cards = [];
    this.hovered = null;
    this.t = 0;
  }

  /** The cards on the page now (the elements their pictures go in) and the look they're shown against. */
  setCards(cards, look) {
    this.cards = cards;
    this.look = normalizeAvatar(look);
    this.order = null;
  }
  hover(uid) { this.hovered = uid || null; }
  /** The piece shown big (in the hand mirror's 2D canvas), or none. */
  setBig(canvas, item, locked = false) {
    this.big = canvas && item ? { canvas, item, locked, uid: item.uid } : null;
    if (!this.big && canvas?.width) canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
  }

  keyOf(item) {
    const L = this.look;
    if (item.kind === 'cos') {
      const c = item.c;
      if ((c.slot === 'hat' || c.slot === 'face') && !painted(c)) return item.uid;
      return `${item.uid}|${['body', 'shape', 'wt', 'ht', 'skin', 'hair', 'hairCol', 'top', 'topCol', 'bottom', 'botCol'].map((k) => L[k]).join(',')}`;
    }
    return `${item.uid}|${BASE.map((k) => (k === item.key ? '' : L[k] ?? '')).join(',')}`;
  }

  /** Build a card's model (null: not possible yet, try again later). */
  build(item) {
    if (item.kind === 'cos') {
      const c = item.c;
      if (hasPrint(c.id) && !printOf(c.id)) { loadPrint(c.id); return null; }
      if (c.wear && !c.wear.every(assetReady)) { if (!this.loading?.has(c.id)) { (this.loading ||= new Set()).add(c.id); preloadAssets(c.wear).finally(() => this.loading.delete(c.id)); } return null; }
      if ((c.slot === 'hat' || c.slot === 'face') && !painted(c)) return this.modelEntry(c);
      return this.humanEntry({ ...this.look, [c.slot]: c.id }, CROP_OF[c.slot], c);
    }
    if (item.kind === 'base') return this.humanEntry({ ...this.look, [item.key]: item.value, hat: null, face: null, bag: null, outfit: null }, CROP_OF[item.key], null, item.key);
    return null;
  }

  /** A hat / glasses / mask: the model alone (the display head it would sit on is left out), turned about its centre. */
  modelEntry(c) {
    const root = cosmeticPreview(c.id);
    const g = root.children[0];
    if (g?.children[0]?.isMesh) g.children[0].visible = false; // the mannequin head
    root.updateMatrixWorld(true);
    const box = new THREE.Box3();
    root.traverse((o) => { if (o.isMesh && o.visible && o.geometry) { o.geometry.computeBoundingBox?.(); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } });
    if (box.isEmpty()) return null;
    const size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
    const pivot = new THREE.Group();
    root.position.sub(ctr);
    pivot.add(root);
    const rxz = Math.hypot(size.x, size.z) / 2;
    return { obj: pivot, pivot, c: new THREE.Vector3(), dist: this.distFor(size.y / 2, rxz), up: 0.28, turn: 0.5 };
  }

  /** You, wearing it, framed on the part that changes. */
  humanEntry(look, crop = 'full', c = null, key = null) {
    const h = createAvatarHuman(normalizeAvatar(look), { lazy: false });
    if (key === 'eyes' || key === 'brows' || key === 'cheeks') h.setExpression('smile');
    for (let i = 0; i < 3; i++) h.update(1 / 30, {});
    h.root.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    const F = CROP[c?.photoTee ? 'torso' : crop] || CROP.full, H = h.height || 1.65;
    const y0 = F.y[0] * H, y1 = F.y[1] * H;
    return { obj: h.root, pivot: h.root, human: h, c: new THREE.Vector3(0, (y0 + y1) / 2, 0), dist: this.distFor((y1 - y0) / 2, F.w), up: F.up ?? 0.2, turn: (F.turn ?? 0) + 0.4 };
  }

  distFor(halfH, rxz) {
    const t = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    return (Math.max(halfH, rxz) * 1.06) / t + rxz * 0.55;
  }

  layout() {
    const s = this.scroll, w = s.clientWidth, h = s.clientHeight;
    const pr = Math.min(devicePixelRatio || 1, 2);
    if (w === this.w && h === this.h && pr === this.pr) return;
    this.w = w; this.h = h; this.pr = pr;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(Math.max(1, w), Math.max(1, h));
    this.canvas.style.left = `${s.offsetLeft}px`; this.canvas.style.top = `${s.offsetTop}px`;
  }

  frame(dt) {
    this.t += dt;
    const r = this.renderer;
    this.layout();
    this.canvas.style.left = `${this.scroll.offsetLeft}px`; this.canvas.style.top = `${this.scroll.offsetTop}px`;
    r.setRenderTarget(null);
    r.setScissorTest(false);
    r.clear(true, true, true);
    if (this.big) this.drawBig(dt);
    if (!this.cards.length || !this.w) return;
    const base = this.scroll.getBoundingClientRect();
    const now = this.t;
    let built = 0;
    const t0 = performance.now();
    const visible = [];
    for (const card of this.cards) {
      if (!card.pic.isConnected) continue;
      const b = card.pic.getBoundingClientRect();
      if (b.bottom < base.top - 40 || b.top > base.bottom + 40 || b.width < 4) continue;
      visible.push([card, b]);
    }
    for (const [card, b] of visible) {
      const k = this.keyOf(card.item);
      let e = this.entries.get(k);
      // (a picture that failed to build is tried again a little later, and then shown on you: never an empty card)
      if (e?.failed && now >= e.retry && e.tries < 3) { this.entries.delete(k); e = null; }
      if (!e) {
        // (people are slow to build: one per frame, and none once this frame has spent its share)
        const person = isPerson(card.item);
        if (person && (built >= 1 || performance.now() - t0 > 6)) continue;
        if (performance.now() - t0 > 12) continue;
        let made = null;
        const tries = (this.tries ||= new Map()).get(k) || 0;
        try { made = tries >= 1 && card.item.kind === 'cos' ? this.humanEntry({ ...this.look, [card.item.c.slot]: card.item.c.id }, CROP_OF[card.item.c.slot], card.item.c) : this.build(card.item); }
        catch (err) { console.warn('dressing preview', card.item.uid, err); made = { obj: null, failed: true, retry: now + 1.5, tries: tries + 1 }; this.tries.set(k, tries + 1); }
        if (!made) continue;
        if (person) built++;
        e = made;
        this.entries.set(k, e);
        card.pic.classList.add('ready');
      }
      e.used = now;
      if (!e.obj) continue;
      if (!card.pic.classList.contains('ready')) card.pic.classList.add('ready');
      // where the picture is, in the canvas (CSS px, bottom-up for the viewport)
      const x = b.left - base.left, y = b.top - base.top, w = b.width, h = b.height;
      const spin = this.hovered === card.uid ? 1.9 : 0.55;
      e.ang = (e.ang ?? e.turn + (hash(card.uid) - 0.5) * 1.2) + dt * spin;
      e.pivot.rotation.y = e.ang;
      const cam = this.camera;
      cam.aspect = w / h;
      cam.fov = FOV * (w < h ? h / w : 1);
      cam.updateProjectionMatrix();
      cam.position.set(e.c.x, e.c.y + Math.sin(e.up) * e.dist, e.c.z + Math.cos(e.up) * e.dist);
      cam.lookAt(e.c);
      this.scene.add(e.obj);
      // not yours yet: a model on its own turns as an ink silhouette; you wearing it, in dim light (the shape still reads)
      this.scene.overrideMaterial = card.locked && !e.human ? this.ink : null;
      this.dim(card.locked && e.human);
      r.setViewport(x, this.h - y - h, w, h);
      r.render(this.scene, cam);
      this.scene.remove(e.obj);
    }
    this.scene.overrideMaterial = null;
    this.dim(false);
    r.setViewport(0, 0, this.w, this.h);
    this.evict(now);
  }

  /** The big one: rendered in the corner of the layer, copied into the mirror's canvas, the layer cleared again. */
  drawBig(dt) {
    const B = this.big, cv = B.canvas, r = this.renderer;
    const cw = cv.clientWidth, ch = cv.clientHeight;
    if (!cw || !ch || !this.w || !this.h) return;
    const k = Math.min(1, this.w / cw, this.h / ch), w = Math.max(1, Math.floor(cw * k)), h = Math.max(1, Math.floor(ch * k));
    const pr = this.pr || 1, W = Math.round(w * pr), H = Math.round(h * pr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext('2d');
    g.clearRect(0, 0, W, H);
    const key = this.keyOf(B.item);
    let e = this.entries.get(key);
    if (!e) { try { e = this.build(B.item); } catch (err) { console.warn('dressing preview (big)', err); e = null; } if (!e) return; this.entries.set(key, e); }
    e.used = this.t;
    if (!e.obj) return;
    e.bigAng = (e.bigAng ?? e.turn ?? 0) + dt * 0.8;
    e.pivot.rotation.y = e.bigAng;
    const cam = this.camera;
    cam.aspect = w / h; cam.fov = FOV * (w < h ? h / w : 1) * 0.92; cam.updateProjectionMatrix();
    cam.position.set(e.c.x, e.c.y + Math.sin(e.up) * e.dist, e.c.z + Math.cos(e.up) * e.dist);
    cam.lookAt(e.c);
    this.scene.add(e.obj);
    this.scene.overrideMaterial = B.locked && !e.human ? this.ink : null;
    this.dim(B.locked && e.human);
    r.setViewport(0, this.h - h, w, h);
    r.render(this.scene, cam);
    this.scene.remove(e.obj);
    this.scene.overrideMaterial = null; this.dim(false);
    g.drawImage(r.domElement, 0, 0, W, H, 0, 0, W, H);
    r.setViewport(0, 0, this.w, this.h);
    r.clear(true, true, true);
  }

  /** Render one object on its own (transparent background) into a new canvas: a portrait for the salon's posters. */
  snapshot(obj, { w = 160, h = 200, look = new THREE.Vector3(), span = 0.7, up = 0.1 } = {}) {
    this.layout();
    const r = this.renderer, pr = r.getPixelRatio();
    // (the card layer is only as big as the list, and hidden in the 3D rooms: grow its buffer for the shot, then back)
    const grow = Math.floor(this.canvas.width / pr) < w || Math.floor(this.canvas.height / pr) < h;
    if (grow) r.setSize(Math.max(w, Math.floor(this.canvas.width / pr)), Math.max(h, Math.floor(this.canvas.height / pr)), false);
    const cw = this.canvas.width, ch = this.canvas.height;
    const W = Math.min(w, Math.floor(cw / pr)), H = Math.min(h, Math.floor(ch / pr));
    if (W < 16 || H < 16) return null;
    const cam = this.camera;
    cam.aspect = W / H; cam.fov = FOV; cam.updateProjectionMatrix();
    const dist = (span / 2) / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    cam.position.set(look.x, look.y + Math.sin(up) * dist, look.z + Math.cos(up) * dist);
    cam.lookAt(look);
    this.scene.overrideMaterial = null; this.dim(false);
    this.scene.add(obj);
    r.setRenderTarget(null); r.setScissorTest(false);
    r.setViewport(0, 0, W, H);
    r.clear(true, true, true);
    r.render(this.scene, cam);
    this.scene.remove(obj);
    const out = document.createElement('canvas');
    out.width = W; out.height = H;
    out.getContext('2d').drawImage(this.canvas, 0, ch - H * pr, W * pr, H * pr, 0, 0, W, H);
    if (grow) r.setSize(Math.max(1, this.w), Math.max(1, this.h), false);
    r.setViewport(0, 0, this.w, this.h);
    r.clear(true, true, true);
    return out;
  }

  dim(on) {
    if (on === this.dimmed) return;
    this.dimmed = on;
    for (const [l, i] of this.lights) l.intensity = on ? i * 0.5 : i;
    this.renderer.toneMappingExposure = on ? 0.34 : 1.12; // (people's own shading ignores most of the lights)
  }

  /** Drop the people not drawn for a while once too many are built. */
  evict(now) {
    let humans = 0;
    for (const e of this.entries.values()) if (e.human) humans++;
    if (humans <= KEEP) return;
    const old = [...this.entries].filter(([, e]) => e.human && now - e.used > 0.5).sort((a, b) => a[1].used - b[1].used);
    for (const [k, e] of old) {
      if (humans-- <= KEEP) break;
      e.human.dispose();
      this.entries.delete(k);
    }
  }

  /** Forget the people built against an older look (after a change): they're rebuilt as they're drawn. */
  clear() {
    for (const e of this.entries.values()) e.human?.dispose();
    this.entries.clear();
  }

  dispose() {
    this.clear();
    this.ink.dispose();
    this.scene.clear();
    const r = this.renderer;
    r.dispose();
    r.forceContextLoss();
    this.canvas.remove();
  }
}

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}
