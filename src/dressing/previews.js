// The salon's live 3D icons: icons in the dressing room are real models turning on the spot, drawn each frame by one
// small renderer on a transparent canvas over the whole room (under the floating text): the category objects on the
// pipe along the bottom (scissors, a dye bottle, a hand mirror, a tonic bottle, a bathroom scale, a hat on its stand,
// specs on a nose stand, a shirt on its hanger, trousers on a clip hanger, a shoe, a bag), and for the categories not yet
// on the carousel (src/dressing/carousel.js floats those pieces in the salon's own scene) the dye bottles (their dye
// tinted to the colour), the wig busts, and the pieces in their cards (hats, glasses and masks are their own models,
// src/cosmetics/wear.js through cosmeticPreview; clothes, shoes, bags and the base look are you wearing it, framed on
// the part that changes). Pieces you don't own yet turn as an ink silhouette (people: in dim light).
// A slot is drawn in its element's box (or a box the UI moves itself), clipped to a box if it has one, in z order;
// models load lazily, people are built at most one a frame and dropped when not drawn for a while; dispose() frees
// everything, the GL context included.
//   const pv = new Previews(game, hostEl);  pv.setLook(look);
//   const s = pv.add({ el | rect, clip, z, item, locked } | { ids: [lowpix world ids], arrange(parts), tint: { liquid: hex } })
//   s.ang / spin / turn / up / roll / tip / sx / sy / dx / dy / zoom / hide / needle / pad / floor (stand it on the box's
//   bottom edge) / over (a look over yours: the wig busts wear a plain white top) / crop (your framing by name: 'bust')
//   pv.remove(s);  pv.frame(dt);  pv.dispose()
//   pv.project(s, [[x, y, z], ...]) -> [{ x, y, d }]: where points on a model slot's model land on screen (CSS px) as it's
//   posed now, d their distance from its camera; null until loaded
// (The salon's panels round them, the rack, the dock, the turntable, the bell, are plain CSS: src/dressing/salon.css.)
import * as THREE from 'three';
import { cosmeticPreview } from '../people/cosmetics.js';
import { createAvatarHuman, normalizeAvatar } from '../people/avatar.js';
import { hasPrint, printOf, loadPrint } from '../cosmetics/prints.js';
import { assetReady, assetNow, preloadAssets } from '../kit/assets.js';
import { lpAsset } from '../kit/lowpixWorld.js';

const BASE = ['body', 'shape', 'wt', 'ht', 'skin', 'hair', 'hairCol', 'top', 'topCol', 'bottom', 'botCol', 'eyes', 'brows', 'cheeks', 'eyeCol'];
const KEEP = 36; // people kept built
const FOV = 26;
// how a piece worn by you is framed: [y0, y1] as fractions of your height, half width, a turn to start from
const CROP = {
  head: { y: [0.79, 1.08], w: 0.17 },
  bust: { y: [0.848, 1.085], w: 0.15 }, // (a wig head: the head and the neck, standing on its socket)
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
/** Is this piece's picture you (slow to build) rather than a model on its own? */
export const isPerson = (it) => !(it.kind === 'cos' && (it.c.slot === 'hat' || it.c.slot === 'face') && !painted(it.c)) && !(it.kind === 'none' && it.key !== 'shoes');
/** What stands in a card for "none": an empty hat stand, an empty nose stand, an empty hanger. */
const NONE_MODEL = { hat: ['tokoya_hatstand'], face: ['tokoya_nosestand'], bag: ['hanger_wood'], outfit: ['hanger_wood'] };

export class Previews {
  constructor(game, host) {
    this.game = game;
    const cv = this.canvas = document.createElement('canvas');
    cv.className = 'sl-icons';
    cv.setAttribute('aria-hidden', 'true');
    host.appendChild(cv);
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
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 30);
    this.ink = new THREE.MeshBasicMaterial({ color: 0x24303c });
    this.lights = this.scene.children.filter((o) => o.isLight).map((l) => [l, l.intensity]);
    // people write alpha 0.5 (a mark for the stage's ink pass, src/people/Human.js): on this see-through canvas that
    // would let the room show through them, so after a person is drawn its box's alpha is doubled (0.5 -> 1; colour,
    // empty and solid pixels untouched)
    this.fixScene = new THREE.Scene();
    this.fixScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({
      color: 0x000000, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.DstAlphaFactor, blendDstAlpha: THREE.OneFactor,
    })));
    this.fixCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.entries = new Map(); // item key -> { obj, pivot, c, dist, human, used }
    this.slots = [];
    this.t = 0;
    this.look = normalizeAvatar({});
    this.low = /low/.test(game.renderer?.qualityName || game.renderer?.quality || '');
  }

  setLook(look) { this.look = normalizeAvatar(look); }

  /** A new icon slot (see the header). */
  add(spec) {
    const s = { ang: null, spin: 0.55, turn: 0.4, up: null, roll: 0, tip: 0, sx: 1, sy: 1, dx: 0, dy: 0, zoom: 1, z: 0, hide: false, ...spec };
    if (s.ids) preloadAssets(s.ids.map(lpAsset));
    this.slots.push(s);
    this.sorted = false;
    return s;
  }
  remove(s) {
    if (!s) return;
    const i = this.slots.indexOf(s);
    if (i >= 0) this.slots.splice(i, 1);
    if (s.own) disposeOwn(s.own);
  }
  /** Drop every slot made with this tag (a page of pieces). */
  removeTag(tag) { for (const s of this.slots.filter((x) => x.tag === tag)) this.remove(s); }

  keyOf(item, over = null, crop = null) {
    if (crop) return `${this.keyOf(item, over)}|${crop}`;
    const L = over ? { ...this.look, ...over } : this.look;
    if (item.kind === 'cos') {
      const c = item.c;
      if ((c.slot === 'hat' || c.slot === 'face') && !painted(c)) return item.uid;
      return `${item.uid}|${['body', 'shape', 'wt', 'ht', 'skin', 'hair', 'hairCol', 'top', 'topCol', 'bottom', 'botCol'].map((k) => L[k]).join(',')}`;
    }
    if (item.kind === 'none' && item.key !== 'shoes') return item.uid;
    return `${item.uid}|${BASE.map((k) => (k === item.key ? '' : L[k] ?? '')).join(',')}`;
  }

  /** Build a piece's model (null: not possible yet, try again later). */
  build(item, over = null, crop = null) {
    const L = over ? normalizeAvatar({ ...this.look, ...over }) : this.look;
    if (item.kind === 'cos') {
      const c = item.c;
      if (hasPrint(c.id) && !printOf(c.id)) { loadPrint(c.id); return null; }
      if (c.wear && !c.wear.every(assetReady)) { if (!this.loading?.has(c.id)) { (this.loading ||= new Set()).add(c.id); preloadAssets(c.wear).finally(() => this.loading.delete(c.id)); } return null; }
      if ((c.slot === 'hat' || c.slot === 'face') && !painted(c)) return this.modelEntry(c);
      return this.humanEntry({ ...L, [c.slot]: c.id }, CROP_OF[c.slot], c);
    }
    if (item.kind === 'base') return this.humanEntry({ ...L, [item.key]: item.value, hat: null, face: null, bag: null, outfit: null }, crop || CROP_OF[item.key], null, item.key);
    if (item.kind === 'none') {
      if (item.key === 'shoes') return this.humanEntry({ ...L, shoes: null }, 'feet');
      const ids = NONE_MODEL[item.key] || ['hanger_wood'];
      const own = this.compose(ids);
      return own ? this.framed(own.root, { up: 0.25, turn: 0.5 }) : null;
    }
    return null;
  }

  /** A hat / glasses / mask: the model alone (the display head it would sit on is left out), turned about its centre. */
  modelEntry(c) {
    const root = cosmeticPreview(c.id);
    const g = root.children[0];
    if (g?.children[0]?.isMesh) g.children[0].visible = false; // the mannequin head
    return this.framed(root, { up: 0.28, turn: 0.5 });
  }

  /** Centre an object on a pivot and work out how far back the camera sits to fit it. */
  framed(root, { up = 0.25, turn = 0.4, pad = 1.06 } = {}) {
    root.updateMatrixWorld(true);
    const box = new THREE.Box3();
    root.traverse((o) => { if (o.isMesh && o.visible && o.geometry) { o.geometry.computeBoundingBox?.(); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } });
    if (box.isEmpty()) return null;
    const size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
    const pivot = new THREE.Group();
    root.position.sub(ctr);
    pivot.add(root);
    const rxz = Math.hypot(size.x, size.z) / 2;
    return { obj: pivot, pivot, c: new THREE.Vector3(), dist: this.distFor(size.y / 2, rxz) * pad, up, turn, hy: size.y / 2, rxz };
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

  /** Our own models put together (a hat on its stand): null until they've all loaded. */
  compose(ids, arrange) {
    const all = ids.map(lpAsset);
    if (!all.every(assetReady)) { preloadAssets(all); return null; }
    const root = new THREE.Group(), parts = all.map((id) => assetNow(id, { cast: false, receive: false }));
    for (const p of parts) root.add(p);
    arrange?.(parts, root);
    return { root, parts, mats: [] };
  }

  distFor(halfH, rxz) {
    const t = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    return (Math.max(halfH, rxz) * 1.06) / t + rxz * 0.55;
  }

  /** A model slot's own entry: built once its models load (tinted, the needle found and centred on its pivot). */
  ownEntry(s) {
    const own = this.compose(s.ids, s.arrange);
    if (!own) return null;
    own.root.traverse((o) => {
      if (!o.isMesh) return;
      const n = o.name.split(':').pop();
      if (s.tint && s.tint[n] != null) { o.material = o.material.clone(); o.material.color.setHex(s.tint[n]); own.mats.push(o.material); }
      if (n === 'needle') {
        const g = o.geometry.clone(); g.computeBoundingBox();
        const c = g.boundingBox.getCenter(new THREE.Vector3());
        g.translate(-c.x, -c.y, -c.z); o.geometry = g; o.position.add(c); own.geos = [...(own.geos || []), g];
        s.needleMesh = o;
      }
    });
    const e = this.framed(own.root, { up: s.up ?? 0.22, turn: s.turn ?? 0.4, pad: s.pad ?? 1.06 });
    if (!e) return null;
    s.own = own;
    return e;
  }

  layout() {
    const w = innerWidth, h = innerHeight;
    const pr = Math.min(devicePixelRatio || 1, this.low ? 1 : 2);
    if (w === this.w && h === this.h && pr === this.pr) return;
    this.w = w; this.h = h; this.pr = pr;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(Math.max(1, w), Math.max(1, h));
  }

  frame(dt) {
    this.t += dt;
    const r = this.renderer, now = this.t;
    this.layout();
    r.setRenderTarget(null);
    r.setScissorTest(false);
    r.setViewport(0, 0, this.w, this.h);
    r.clear(true, true, true);
    if (!this.sorted) { this.slots.sort((a, b) => a.z - b.z); this.sorted = true; }
    const t0 = performance.now();
    let built = 0;
    // (a slot drawn late in the order mustn't starve: one skipped for time last frame gets built this frame whatever)
    let owed = this.owed;
    this.owed = false;
    const clipCache = new Map();
    r.setScissorTest(true);
    for (const s of this.slots) {
      if (s.hide) continue;
      let b = s.rect;
      if (!b) {
        if (!s.el?.isConnected) continue;
        const q = s.el.getBoundingClientRect();
        b = { x: q.left, y: q.top, w: q.width, h: q.height };
      }
      if (!(b.w > 2 && b.h > 2)) continue;
      // the box, moved and scaled about its centre
      const k = s.zoom, cx = b.x + b.w / 2 + s.dx, cy = b.y + b.h / 2 + s.dy, w = b.w * k, h = b.h * k, x = cx - w / 2, y = cy - h / 2;
      let sx0 = Math.max(0, x), sy0 = Math.max(0, y), sx1 = Math.min(this.w, x + w), sy1 = Math.min(this.h, y + h);
      if (s.clip) {
        let c = clipCache.get(s.clip);
        if (!c) { c = s.clip.getBoundingClientRect ? s.clip.getBoundingClientRect() : { left: s.clip.x, top: s.clip.y, right: s.clip.x + s.clip.w, bottom: s.clip.y + s.clip.h }; clipCache.set(s.clip, c); }
        sx0 = Math.max(sx0, c.left); sy0 = Math.max(sy0, c.top); sx1 = Math.min(sx1, c.right); sy1 = Math.min(sy1, c.bottom);
      }
      if (sx1 - sx0 < 1 || sy1 - sy0 < 1) continue;
      // its model
      let e;
      if (s.ids) {
        e = s.entry || (s.entry = this.ownEntry(s));
        if (!e) continue;
      } else if (s.item) {
        const key = this.keyOf(s.item, s.over, s.crop);
        e = this.entries.get(key);
        if (e?.failed && now >= e.retry && e.tries < 3) { this.entries.delete(key); e = null; }
        if (!e) {
          const person = isPerson(s.item);
          const late = !owed && performance.now() - t0 > (person ? 6 : 12);
          if ((person && built >= 1) || late) { this.owed = true; continue; }
          const tries = (this.tries ||= new Map()).get(key) || 0;
          let made = null;
          try { made = tries >= 1 && s.item.kind === 'cos' ? this.humanEntry({ ...this.look, ...s.over, [s.item.c.slot]: s.item.c.id }, CROP_OF[s.item.c.slot], s.item.c) : this.build(s.item, s.over, s.crop); }
          catch (err) { console.warn('dressing preview', s.item.uid, err); made = { obj: null, failed: true, retry: now + 1.5, tries: tries + 1 }; this.tries.set(key, tries + 1); }
          owed = false;
          if (!made) continue;
          if (person) built++;
          e = made;
          this.entries.set(key, e);
        }
        e.used = now;
        if (!e.obj) continue;
      } else continue;
      // turn it, pose it
      s.ang = (s.ang ?? (s.turn ?? e.turn ?? 0.4) + (s.item ? (hash(s.item.uid) - 0.5) * 1.2 : 0)) + dt * s.spin;
      if (s.needleMesh && s.needle != null) s.needleMesh.rotation.z = (0.5 - Math.max(0, Math.min(1, s.needle))) * Math.PI * 1.5;
      const cam = this.aim(s, e, w, h);
      this.scene.add(e.obj);
      this.scene.overrideMaterial = s.locked && !e.human ? this.ink : null;
      this.dim(!!(s.locked && e.human));
      r.setViewport(x, this.h - y - h, w, h);
      r.setScissor(sx0, this.h - sy1, sx1 - sx0, sy1 - sy0);
      r.clearDepth();
      r.render(this.scene, cam);
      if (e.human) r.render(this.fixScene, this.fixCam);
      this.scene.remove(e.obj);
    }
    r.setScissorTest(false);
    this.scene.overrideMaterial = null;
    this.dim(false);
    r.setViewport(0, 0, this.w, this.h);
    this.evict(now);
  }

  /** Pose a slot's model and its camera for a w x h box. */
  aim(s, e, w, h) {
    e.pivot.rotation.set(s.tilt || 0, s.ang ?? 0, s.tip || 0);
    e.pivot.scale.set(s.sx, s.sy, s.sx);
    const cam = this.camera, up = s.up ?? e.up ?? 0.2;
    cam.aspect = w / h;
    cam.fov = FOV * (w < h ? h / w : 1);
    cam.updateProjectionMatrix();
    // floor: stand the model on the box's bottom edge (that fraction of the box above it) instead of centring it
    let lift = 0;
    if (s.floor != null && e.hy != null) {
      const half = e.dist * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), low = e.hy * Math.cos(up) + e.rxz * Math.sin(up);
      lift = Math.max(0, half * (1 - s.floor) - low) / Math.max(0.3, Math.cos(up));
    }
    const at = (this.at3 ||= new THREE.Vector3()).set(e.c.x, e.c.y + lift, e.c.z);
    cam.position.set(at.x, at.y + Math.sin(up) * e.dist, at.z + Math.cos(up) * e.dist);
    cam.lookAt(at);
    if (s.roll) cam.rotateZ(s.roll);
    return cam;
  }

  /** Where points on a model slot's model (its own coordinates) land on screen, posed as it is now (see the header). */
  project(s, pts) {
    const b = s.rect;
    if (!s.ids || !b || !(b.w > 2 && b.h > 2)) return null;
    const e = s.entry || (s.entry = this.ownEntry(s));
    if (!e || !s.own) return null;
    const k = s.zoom, w = b.w * k, h = b.h * k, cx = b.x + b.w / 2 + s.dx, cy = b.y + b.h / 2 + s.dy;
    const cam = this.aim(s, e, w, h);
    cam.updateMatrixWorld();
    e.pivot.updateMatrixWorld(true);
    const v = this.pv3 || (this.pv3 = new THREE.Vector3());
    return pts.map(([px, py, pz]) => {
      s.own.root.localToWorld(v.set(px, py, pz));
      const d = v.distanceTo(cam.position);
      v.project(cam);
      return { x: cx + (v.x * w) / 2, y: cy - (v.y * h) / 2, d };
    });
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
    for (const s of this.slots) if (s.own) disposeOwn(s.own);
    this.slots = [];
    this.ink.dispose();
    const fix = this.fixScene.children[0];
    fix.geometry.dispose(); fix.material.dispose();
    this.scene.clear();
    const r = this.renderer;
    r.dispose();
    r.forceContextLoss();
    this.canvas.remove();
  }
}

function disposeOwn(own) {
  for (const m of own.mats || []) m.dispose();
  for (const g of own.geos || []) g.dispose();
  own.mats = []; own.geos = [];
}

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}
