// Spinning item icons (owner: "item icon is a spinning 3D model"): the real 3D model of an item, rendered once all the way
// round into a sheet of frames and played back by CSS, so a turning icon costs nothing per frame. One shared offscreen
// render target on the game's own renderer and its thumbnail studio (src/gfx/thumbs.js: lights, environment), one item a
// frame, read back asynchronously (no GPU stall). Sheets are cached by key as blob URLs.
//   const spin = spinIcons(game);
//   spin.apply(el, key, () => object3D | { obj, keep, fit }, { fallback })  // el gets the sheet (.spin-ico.spin) once it's ready
//   (fit(box3): trims the framing box, in the object's own space, before the camera is placed;
//    solid: every drawn texel opaque, for alpha-tested figures whose texture alpha would read as see-through)
//   spin.get(key) -> { url, cols, rows } | null
// The object can be a live one (an item in your hands): it is borrowed for the render inside one call and put back
// exactly where it was (parent, transform, visibility) before the frame is drawn.
import * as THREE from 'three';

const COLS = 8, ROWS = 6, N = COLS * ROWS; // 48 frames, a full turn
const SIZE = 96; // px a frame (icons show at 44..90 css px)
// (a turn takes --dur, 8 s by default: src/ui/pixui.css)
const SS = 2; // rendered at twice the size and scaled down on a canvas (antialiasing without a multisampled target: three
// resolves and then discards an MSAA target's colour after every render, which would lose the cells drawn before)

let inst = null;
export function spinIcons(game) { return inst || (inst = new SpinIcons(game)); }

class SpinIcons {
  constructor(game) {
    this.game = game;
    this.cache = new Map(); // key -> { url, cols, rows } | 'pending' | 'fail'
    this.queue = [];
    this.waiting = new Map(); // key -> Set of elements
    this.busy = false;
    this.cam = new THREE.PerspectiveCamera(24, 1, 0.001, 20);
    this.pivot = new THREE.Group();
    this.box = new THREE.Box3();
    game.constructor.updaters?.push(() => this.tick());
    // the title screen and the computer don't run the game's updaters: a light timer keeps the queue moving there too
    this.timer = setInterval(() => { if (this.queue.length && performance.now() - (this.lastTick || 0) > 250) this.tick(); }, 300);
  }

  get(key) { const c = this.cache.get(key); return c && typeof c === 'object' ? c : null; }

  /** Give el the spinning sheet for key (now if cached, else when rendered); fallback: a still image URL meanwhile. */
  apply(el, key, build, { fallback = '' } = {}) {
    el.classList.add('spin-ico');
    el.dataset.spin = key;
    const c = this.get(key);
    if (c) { set(el, c); return true; }
    unset(el, fallback);
    if (!build) return false;
    let w = this.waiting.get(key);
    if (!w) this.waiting.set(key, (w = new Set()));
    w.add(el);
    if (!this.cache.has(key) && !this.queue.some((q) => q.key === key)) this.queue.push({ key, build });
    return false;
  }

  /** Forget a key (its model changed: a figure finished loading), so the next apply renders it again. */
  drop(key) { const c = this.cache.get(key); if (c?.url) URL.revokeObjectURL(c.url); this.cache.delete(key); }

  tick() {
    this.lastTick = performance.now();
    if (this.busy || !this.queue.length) return;
    const job = this.queue.shift();
    let got;
    try { got = job.build(); } catch (e) { console.warn('spin icon', job.key, e); this.cache.set(job.key, 'fail'); return; }
    const obj = got?.isObject3D ? got : got?.obj;
    if (!obj) return; // (gone before its turn: rendered when it's asked for again)
    // a figure still streaming in: try again a little later
    if (obj.userData?.pending || obj.userData?.vpending) { setTimeout(() => this.queue.push(job), 800); return; }
    this.busy = true;
    this.cache.set(job.key, 'pending');
    let rt;
    try { rt = this.shoot(obj, got?.fit); } catch (e) { console.warn('spin icon', job.key, e); this.busy = false; this.cache.set(job.key, 'fail'); return; }
    const r = this.game.thumbs.renderer, W = COLS * SIZE * SS, H = ROWS * SIZE * SS, px = new Uint8Array(W * H * 4);
    const read = r.readRenderTargetPixelsAsync ? r.readRenderTargetPixelsAsync(rt, 0, 0, W, H, px) : Promise.resolve(r.readRenderTargetPixels(rt, 0, 0, W, H, px));
    read.then(() => this.finish(job.key, px, W, H, !!got?.solid))
      .catch((e) => { console.warn('spin icon read', e); this.cache.delete(job.key); })
      .finally(() => { this.busy = false; });
  }

  /** Render the object turning, frame by frame, into the sheet (scissored viewports on one target). */
  shoot(obj, fit = null) {
    const T = this.game.thumbs, r = T.renderer, S = SIZE * SS, W = COLS * S, H = ROWS * S;
    if (!this.rt) { this.rt = new THREE.WebGLRenderTarget(W, H); this.rt.texture.colorSpace = THREE.SRGBColorSpace; }
    const rt = this.rt;
    // borrow it
    const parent = obj.parent, pos = obj.position.clone(), quat = obj.quaternion.clone(), scl = obj.scale.clone(), vis = obj.visible;
    const P = this.pivot;
    P.rotation.set(0, 0, 0); P.position.set(0, 0, 0);
    T.scene.add(P);
    P.add(obj);
    obj.position.set(0, 0, 0); obj.quaternion.identity(); obj.scale.setScalar(1); obj.visible = true;
    P.updateMatrixWorld(true);
    const box = this.box.setFromObject(obj, true);
    if (fit) fit(box); // (a crop: e.g. a person from the knees up)
    const c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
    obj.position.sub(c);
    // framed so the widest turn fits: the radius round the vertical axis, and the height
    const rad = Math.max(Math.hypot(sz.x, sz.z) * 0.5, sz.y * 0.5, 1e-3);
    const fov = THREE.MathUtils.degToRad(this.cam.fov);
    const dist = rad / Math.sin(fov / 2) * 1.02;
    this.cam.position.set(0, dist * 0.32, dist * 0.95);
    this.cam.lookAt(0, 0, 0);
    this.cam.near = dist * 0.05; this.cam.far = dist * 4;
    this.cam.updateProjectionMatrix();
    const prevRT = r.getRenderTarget(), prevClear = r.getClearColor(new THREE.Color()), prevAlpha = r.getClearAlpha(), prevTM = r.toneMapping;
    r.setClearColor(0x000000, 0);
    rt.scissorTest = false; rt.viewport.set(0, 0, W, H);
    r.setRenderTarget(rt); r.clear();
    rt.scissorTest = true;
    for (let k = 0; k < N; k++) {
      const x = (k % COLS) * S, y = H - S - Math.floor(k / COLS) * S; // first row at the top of the sheet
      P.rotation.y = 0.55 + (k / N) * Math.PI * 2;
      P.updateMatrixWorld(true);
      rt.viewport.set(x, y, S, S); rt.scissor.set(x, y, S, S);
      r.setRenderTarget(rt);
      r.render(T.scene, this.cam);
    }
    rt.scissorTest = false; rt.viewport.set(0, 0, W, H);
    r.setRenderTarget(prevRT); r.setClearColor(prevClear, prevAlpha); r.toneMapping = prevTM;
    // put it back
    P.remove(obj);
    T.scene.remove(P);
    if (parent) parent.add(obj);
    obj.position.copy(pos); obj.quaternion.copy(quat); obj.scale.copy(scl); obj.visible = vis;
    obj.updateMatrixWorld(true);
    return rt;
  }

  finish(key, px, W, H, solid = false) {
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), img = g.createImageData(W, H), d = img.data;
    for (let y = 0; y < H; y++) {
      const src = (H - 1 - y) * W * 4, dst = y * W * 4;
      for (let x = 0; x < W * 4; x += 4) {
        const a = px[src + x + 3];
        const k = a > 0 && a < 255 ? 255 / a : 1; // un-premultiply the antialiased rim
        d[dst + x] = Math.min(255, px[src + x] * k); d[dst + x + 1] = Math.min(255, px[src + x + 1] * k); d[dst + x + 2] = Math.min(255, px[src + x + 2] * k);
        d[dst + x + 3] = solid && a ? 255 : a; // (solid: cut-out textures write their alpha too)
      }
    }
    g.putImageData(img, 0, 0);
    const out = document.createElement('canvas');
    out.width = W / SS; out.height = H / SS;
    const o = out.getContext('2d');
    o.imageSmoothingEnabled = true; o.imageSmoothingQuality = 'high';
    o.drawImage(cv, 0, 0, out.width, out.height);
    out.toBlob((b) => {
      if (!b) { this.cache.delete(key); return; }
      const c = { url: URL.createObjectURL(b), cols: COLS, rows: ROWS };
      this.cache.set(key, c);
      for (const el of this.waiting.get(key) || []) if (el.dataset.spin === key) set(el, c);
      this.waiting.delete(key);
    }, 'image/png');
  }
}

function set(el, c) {
  el.style.backgroundImage = `url(${c.url})`;
  el.style.setProperty('--c', c.cols); el.style.setProperty('--r', c.rows);
  el.classList.add('spin');
}
function unset(el, fallback) {
  el.classList.remove('spin');
  el.style.backgroundImage = fallback ? `url(${fallback})` : '';
}
