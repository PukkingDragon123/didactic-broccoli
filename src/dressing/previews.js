// The customize screen's 3D pictures (src/dressing/closet.js): the item in every card and the object on every category tag
// are renders of the real models, drawn by one small renderer on a transparent canvas over the panel. Hats, glasses and
// masks are their own models (src/cosmetics/wear.js through cosmeticPreview); clothes, shoes
// and bags are the garment alone, hair, faces and skin a head, dyes a bottle, builds a small figure on the scale
// (src/dressing/pieces.js). Pieces you can't get yet show as an ink silhouette (a painted-on mask: you, in dim light).
// Every picture is inked: a black outline round the item, thinner ink lines where one part passes in front of another,
// and a hard shadow on the board behind it (drawn at twice the size off screen, then inked and laid on the canvas).
// A slot is drawn in its element's box, clipped to a box if it has one, in z order; models load lazily, people are built
// at most one a frame and dropped when not drawn for a while; dispose() frees everything, the GL context included.
//   const pv = new Previews(game, hostEl);  pv.setLook(look);
//   const s = pv.add({ el | rect, clip, z, item, locked } | { ids: [lowpix world ids], arrange(parts), tint: { liquid: hex } })
//   s.ang / spin / turn / up / zoom / hide / pad / floor (stand it on the box's bottom edge: that fraction above it)
//   pv.remove(s);  pv.removeTag(tag);  pv.frame(dt);  pv.missing (slots in view still waiting for their model);  pv.dispose()
import * as THREE from 'three';
import { cosmeticPreview } from '../people/cosmetics.js';
import { createAvatarHuman, normalizeAvatar } from '../people/avatar.js';
import { hasPrint, printOf, loadPrint } from '../cosmetics/prints.js';
import { pieceFor, pieceKind, releasePiece, stepPieces, clearPieces } from './pieces.js';
import { assetReady, assetNow, preloadAssets } from '../kit/assets.js';
import { lpAsset } from '../kit/lowpixWorld.js';

const BASE = ['body', 'shape', 'wt', 'ht', 'skin', 'hair', 'hairCol', 'top', 'topCol', 'bottom', 'botCol', 'eyes', 'brows', 'cheeks', 'eyeCol'];
const FACE = new Set(['eyes', 'eyeCol', 'brows', 'cheeks']);
const KEEP = 24; // garments, heads and people kept built
const FOV = 26;
// a painted-on hat or mask is shown on you: [y0, y1] as fractions of your height, half width
const CROP = { y: [0.8, 1.06], w: 0.14 };
/** A hat / glasses piece painted onto you (no model of its own): shown on you. */
const painted = (c) => typeof c.spec === 'function' && !c.preview && !c.wear;
/** Is this piece's picture you (slow to build) rather than a model on its own? */
export const isPerson = (it) => it.kind === 'cos' && (it.c.slot === 'hat' || it.c.slot === 'face') && painted(it.c);
/** What stands in a card for "none": an empty hat stand, an empty nose stand, an empty hanger. */
const NONE_MODEL = { hat: ['tokoya_hatstand'], face: ['tokoya_nosestand'], bag: ['hanger_wood'], outfit: ['hanger_wood'] };

export class Previews {
  constructor(game, host) {
    this.game = game;
    const cv = this.canvas = document.createElement('canvas');
    cv.className = 'cz-icons';
    cv.setAttribute('aria-hidden', 'true');
    host.appendChild(cv);
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, stencil: false, premultipliedAlpha: true });
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.12;
    r.setClearColor(0x000000, 0);
    r.autoClear = false;
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.HemisphereLight(0xeaf2ff, 0x8a6a4a, 1.0));
    const key = new THREE.DirectionalLight(0xfff0dc, 2.8); key.position.set(-2.2, 2.4, 2.0);
    const fill = new THREE.DirectionalLight(0xd8e4f0, 0.6); fill.position.set(2, 0.6, 1);
    const rim = new THREE.DirectionalLight(0xbfe4ff, 2.4); rim.position.set(2.2, 1.6, -2.2); // (a cool edge from behind)
    this.scene.add(key, fill, rim);
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 30);
    this.ink = new THREE.MeshBasicMaterial({ color: 0x24303c });
    this.lights = this.scene.children.filter((o) => o.isLight).map((l) => [l, l.intensity]);
    this.inkPass();
    this.entries = new Map(); // item key -> { obj, pivot, c, dist, human, used }
    this.slots = [];
    this.t = 0;
    this.line = 2; // the outline's width (CSS px; closet.js sets it to a texel)
    this.look = normalizeAvatar({});
    this.low = /low/.test(game.renderer?.qualityName || game.renderer?.quality || '');
  }

  /** The off-screen picture and the pass that inks it. */
  inkPass() {
    const depth = new THREE.DepthTexture(4, 4);
    depth.type = THREE.UnsignedIntType;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: depth, generateMipmaps: false });
    const U = this.inkU = { map: { value: this.rt.texture }, dep: { value: depth }, size: { value: new THREE.Vector2() }, full: { value: new THREE.Vector2() }, line: { value: 2 }, near: { value: 0.01 }, far: { value: 30 }, step0: { value: 0.05 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: U, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      // size: the picture (texels, twice the screen's), full: the target it sits in; line: the outline's width (texels)
      fragmentShader: `
        varying vec2 vUv;
        uniform sampler2D map; uniform sampler2D dep; uniform vec2 size, full; uniform float line, near, far, step0;
        vec4 px(vec2 p) { return any(lessThan(p, vec2(0.0))) || any(greaterThanEqual(p, size)) ? vec4(0.0) : texture2D(map, (floor(p) + 0.5) / full); }
        float solid(vec2 p) { return step(0.1, px(p).a); }
        float dist(vec2 p) { float d = texture2D(dep, (floor(clamp(p, vec2(0.0), size - 1.0)) + 0.5) / full).x; return near * far / (far - d * (far - near)); }
        float ring(vec2 p, float r) {
          float m = 0.0;
          for (int i = 0; i < 16; i++) { float a = float(i) * 0.3926991; vec2 d = vec2(cos(a), sin(a)); m = max(m, max(solid(p + d * r), solid(p + d * r * 0.5))); }
          return m;
        }
        void main() {
          vec2 p = floor(vUv * size * 0.5) * 2.0;
          vec3 c = vec3(0.0); float n = 0.0;
          for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) { vec4 t = px(p + vec2(i, j)); if (t.a > 0.1) { c += t.rgb; n += 1.0; } }
          float a = 1.0;
          if (n > 0.0) {
            // a part behind another: ink along its edge
            float d = dist(p), e = 0.0, w = line * 0.5;
            for (int i = 0; i < 8; i++) { float k = float(i) * 0.7853982; vec2 q = p + vec2(cos(k), sin(k)) * w; if (solid(q) > 0.5) e = max(e, d - dist(q)); }
            c = c / n * (n / 4.0);
            if (e > step0) c *= 0.12;
          } else if (ring(p, line) < 0.5) {
            a = ring(p + vec2(-1.6, 1.6) * line, line) * 0.36; // the hard shadow
          }
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor = vec4(gl_FragColor.rgb * a, a);
        }`,
    });
    this.inkScene = new THREE.Scene();
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false;
    this.inkScene.add(quad);
    this.inkCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  /** Draw the scene off screen for a w x h box (CSS px), then ink it onto the canvas there. */
  inked(cam, x, y, w, h, sx0, sy0, sx1, sy1, dist, line) {
    const r = this.renderer, rt = this.rt, W = Math.max(2, Math.round(w * this.pr) * 2), H = Math.max(2, Math.round(h * this.pr) * 2);
    if (rt.width < W || rt.height < H) rt.setSize(Math.max(rt.width, W), Math.max(rt.height, H));
    rt.viewport.set(0, 0, W, H); rt.scissor.set(0, 0, W, H); rt.scissorTest = true;
    r.setRenderTarget(rt);
    r.clear(true, true, false);
    r.render(this.scene, cam);
    r.setRenderTarget(null);
    r.setViewport(x, this.h - y - h, w, h);
    r.setScissor(sx0, this.h - sy1, sx1 - sx0, sy1 - sy0);
    const U = this.inkU;
    U.size.value.set(W, H); U.full.value.set(rt.width, rt.height); U.line.value = line * this.pr * 2; U.near.value = cam.near; U.far.value = cam.far; U.step0.value = dist * 0.028;
    r.render(this.inkScene, this.inkCam);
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

  keyOf(item) {
    const L = this.look;
    if (item.kind === 'cos') {
      const c = item.c;
      if ((c.slot === 'hat' || c.slot === 'face') && !painted(c)) return item.uid;
      return `${item.uid}|${['body', 'shape', 'wt', 'ht', 'skin', 'hair', 'hairCol', 'top', 'topCol', 'bottom', 'botCol'].map((k) => L[k]).join(',')}`;
    }
    if (item.kind === 'none' && item.key !== 'shoes') return item.uid;
    return `${item.uid}|${BASE.map((k) => (k === item.key ? '' : L[k] ?? '')).join(',')}`;
  }

  /** Build a piece's model (null: not possible yet, try again later). */
  build(item) {
    const L = this.look;
    if (item.kind === 'cos') {
      const c = item.c;
      if (hasPrint(c.id) && !printOf(c.id)) { loadPrint(c.id); return null; }
      if (c.wear && !c.wear.every(assetReady)) { if (!this.loading?.has(c.id)) { (this.loading ||= new Set()).add(c.id); preloadAssets(c.wear).finally(() => this.loading.delete(c.id)); } return null; }
      if ((c.slot === 'hat' || c.slot === 'face') && !painted(c)) return this.modelEntry(c);
      if (painted(c) && (c.slot === 'hat' || c.slot === 'face')) return this.humanEntry({ ...L, [c.slot]: c.id });
    }
    if (pieceKind(item)) return this.pieceEntry(item);
    if (item.kind === 'none') {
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

  /** The garment (or the head, the bottle, the figure) by itself: null until it's painted. */
  pieceEntry(item) {
    const o = pieceFor(item, this.look, this.slots.findIndex((s) => s.item === item));
    if (!o) return null;
    const e = this.framed(o, { up: { shoes: 0.5, bag: 0.2, top: 0.42, outfit: 0.3, bottom: 0.3, dye: 0.2 }[pieceKind(item)] ?? 0.1, turn: { bag: Math.PI - 0.5, shoes: 0.6 }[pieceKind(item)] ?? 0.3 });
    if (!e) { releasePiece(o); return null; }
    // (eyes, brows, cheeks: close on the face, nearly square on)
    if (FACE.has(item.key)) { e.dist *= 0.6; e.c.y = -e.hy * 0.1; e.turn = 0.16; e.up = 0.02; }
    if (pieceKind(item) === 'outfit') e.dist *= 0.88;
    e.piece = o;
    return e;
  }

  /** Centre an object on a pivot and work out how far back the camera sits to fit it. */
  framed(root, { up = 0.25, turn = 0.4, pad = 1.06 } = {}) {
    root.updateMatrixWorld(true);
    const box = new THREE.Box3();
    root.traverse((o) => { if (o.isMesh && o.visible && o.geometry && o.geometry.index?.count !== 0) { o.geometry.computeBoundingBox?.(); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } });
    if (box.isEmpty()) return null;
    const size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
    const pivot = new THREE.Group();
    root.position.sub(ctr);
    pivot.add(root);
    const rxz = Math.hypot(size.x, size.z) / 2;
    return { obj: pivot, pivot, c: new THREE.Vector3(), dist: this.distFor(size.y / 2, rxz) * pad, up, turn, hy: size.y / 2, rxz };
  }

  /** You, wearing it: your head. */
  humanEntry(look) {
    const h = createAvatarHuman(normalizeAvatar(look), { lazy: false });
    for (let i = 0; i < 3; i++) h.update(1 / 30, {});
    h.root.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    const H = h.height || 1.65, y0 = CROP.y[0] * H, y1 = CROP.y[1] * H;
    return { obj: h.root, pivot: h.root, human: h, c: new THREE.Vector3(0, (y0 + y1) / 2, 0), dist: this.distFor((y1 - y0) / 2, CROP.w), up: 0.2, turn: 0.4 };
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

  /** A model slot's own entry: built once its models load (tinted). */
  ownEntry(s) {
    const own = this.compose(s.ids, s.arrange);
    if (!own) return null;
    own.root.traverse((o) => {
      if (!o.isMesh) return;
      const n = o.name.split(':').pop();
      if (s.tint && s.tint[n] != null) { o.material = o.material.clone(); o.material.color.setHex(s.tint[n]); own.mats.push(o.material); }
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
    this.missing = 0;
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
        if (!e) { this.missing++; continue; }
      } else if (s.item) {
        const key = this.keyOf(s.item);
        e = this.entries.get(key);
        if (e?.failed && now >= e.retry && e.tries < 3) { this.entries.delete(key); e = null; }
        if (!e) {
          const person = isPerson(s.item);
          if ((person && built >= 1) || (!owed && performance.now() - t0 > (person ? 6 : 12))) {
            // (not its turn yet: the picture it had, you in your last look, stays up until then)
            this.owed = true; this.missing++;
            e = this.entries.get(s.last);
            if (!e) continue;
          } else {
            const tries = (this.tries ||= new Map()).get(key) || 0;
            let made = null;
            try { made = this.build(s.item); }
            catch (err) { console.warn('dressing preview', s.item.uid, err); made = { obj: null, failed: true, retry: now + 1.5, tries: tries + 1 }; this.tries.set(key, tries + 1); }
            owed = false;
            if (!made) {
              // (still being painted: what the card showed before stays up)
              this.missing++;
              made = this.entries.get(s.last);
              if (!made) continue;
            } else { this.entries.set(key, made); s.last = key; }
            if (person) built++;
            e = made;
          }
        } else s.last = key;
        e.used = now;
        if (!e.obj) continue;
      } else continue;
      // turn it, pose it
      s.ang = (s.ang ?? (s.turn ?? e.turn ?? 0.4) + (s.item && !e.piece ? (hash(s.item.uid) - 0.5) * 1.2 : 0)) + dt * s.spin;
      const cam = this.aim(s, e, w, h);
      this.scene.add(e.obj);
      this.scene.overrideMaterial = s.locked && !e.human ? this.ink : null;
      this.dim(!!(s.locked && e.human), s.light ?? 1);
      this.inked(cam, x, y, w, h, sx0, sy0, sx1, sy1, e.dist, this.line * (s.ids ? 0.75 : 1));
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

  /** Dim the lights for a locked person (on), or set them k times as bright (a slot's own light, s.light). */
  dim(on, k = 1) {
    const key = on ? 'dim' : k;
    if (key === this.dimmed) return;
    this.dimmed = key;
    for (const [l, i] of this.lights) l.intensity = on ? i * 0.5 : i * k;
    this.renderer.toneMappingExposure = on ? 0.34 : 1.12; // (people's own shading ignores most of the lights)
  }

  /** Drop the people not drawn for a while once too many are built. */
  evict(now) {
    let humans = 0;
    for (const e of this.entries.values()) if (e.human || e.piece) humans++;
    if (humans <= KEEP) return;
    const old = [...this.entries].filter(([, e]) => (e.human || e.piece) && now - e.used > 0.5).sort((a, b) => a[1].used - b[1].used);
    for (const [k, e] of old) {
      if (humans-- <= KEEP) break;
      e.human?.dispose(); if (e.piece) releasePiece(e.piece);
      this.entries.delete(k);
    }
  }

  /** Forget the people built against an older look (after a change): they're rebuilt as they're drawn. */
  clear() {
    for (const e of this.entries.values()) { e.human?.dispose(); if (e.piece) releasePiece(e.piece); }
    this.entries.clear();
  }

  /** Every screen frame: paint a little more of the pieces the cards are waiting for (a slow frame gets more done). */
  work(dt) { if (this.missing) stepPieces(Math.max(5, Math.min(120, dt * 300))); }

  dispose() {
    this.clear();
    clearPieces();
    for (const s of this.slots) if (s.own) disposeOwn(s.own);
    this.slots = [];
    this.ink.dispose();
    const q = this.inkScene.children[0];
    q.geometry.dispose(); q.material.dispose(); this.rt.depthTexture.dispose(); this.rt.dispose();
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
