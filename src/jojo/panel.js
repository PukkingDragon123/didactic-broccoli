// The graphic layer of the bizarre moments, all pixel art on one overlay canvas at a whole number of screen pixels per
// art pixel (nearest filtering, stepped animation, flat colours, hard edges; no glow, gradient, halftone or dither):
//   lines   manga focus lines: tapered ink wedges bursting from the subject inside a spiky ink frame (radial), or
//           streaks raking across the panel between two hard colour slabs (side / diag); re-inked every other frame,
//           they slam in and retract in three steps
//   aura    a Stand's aura: hand-shaped pixel flame tongues licking up round a figure (a world object projected to the
//           screen), six stepped frames, rising and falling in by steps
//   plate   a name slammed in on an enamel plate: Alagard on dark enamel in a brass-lipped steel rim with rivets, chips and
//           a hard drop shadow; two sizes up, one, settle, a shake; it slides out in steps
//   shake   a stepped shake of the whole layer
//   const L = new Panel({ camera: () => cam, host, z, before });  L.lines({ at, kind, dur, ink, light, clear })
//   L.aura({ target, pal, dur })  L.plate({ name, sub, at, dur, pal })  L.shake(px, dur)  L.update(dt)  L.clear()
//   every call returns { stop() }; at: [x, y] screen fractions (y down) or a Vector3 in the world
import * as THREE from 'three';
import { drawPx, textWPx } from '../gfx/pixfont.js';
import { audio } from '../core/audio.js';

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const u32 = (h) => { const [r, g, b] = hex(h); return (255 << 24) | (b << 16) | (g << 8) | r; };
const rnd = (s) => { s = Math.sin(s * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const _v = new THREE.Vector3(), _b = new THREE.Box3();

// ---------------------------------------------------------------------------------------------- the flame tongues
// Six frames of one tongue, 11 x 22, set by hand as row spans from the base up (left, right of the outer flame; the
// core inside it is the same shape two texels in), with a loose flick that breaks off the tip on some frames.
const FLAME = [
  { rows: [[2, 8], [1, 9], [1, 9], [1, 9], [2, 9], [2, 9], [2, 8], [3, 8], [3, 8], [3, 7], [4, 7], [4, 7], [4, 6], [5, 6], [5, 6], [5, 5]], flick: null },
  { rows: [[2, 8], [1, 9], [1, 9], [1, 9], [1, 9], [2, 9], [2, 9], [3, 9], [3, 8], [4, 8], [4, 8], [5, 8], [5, 7], [6, 7], [6, 7], [6, 7], [7, 7]], flick: [8, 19] },
  { rows: [[2, 8], [1, 9], [1, 9], [1, 9], [1, 8], [1, 8], [2, 8], [2, 8], [2, 7], [2, 7], [3, 7], [3, 6], [3, 6], [3, 5], [4, 5], [4, 5], [4, 4], [4, 4]], flick: [3, 20] },
  { rows: [[2, 8], [1, 9], [1, 9], [1, 9], [2, 9], [2, 9], [2, 9], [3, 8], [3, 8], [3, 8], [4, 7], [4, 7], [4, 6], [5, 6], [5, 6]], flick: [6, 18] },
  { rows: [[2, 8], [1, 9], [1, 9], [1, 9], [1, 9], [1, 8], [2, 8], [2, 8], [2, 8], [3, 7], [3, 7], [2, 6], [2, 6], [2, 5], [3, 5], [3, 4], [3, 4], [3, 3], [2, 3]], flick: null },
  { rows: [[2, 8], [1, 9], [1, 9], [1, 9], [2, 9], [2, 9], [3, 9], [3, 9], [3, 9], [4, 9], [4, 8], [5, 8], [5, 8], [6, 8], [6, 7], [7, 7]], flick: [5, 20] },
];
const FW = 11, FH = 23;
const FCACHE = new Map();
/** One flame frame in a palette [ink, outer, inner, core] as a canvas (FW x FH). */
function flame(f, pal) {
  const key = f + pal.join();
  if (FCACHE.has(key)) return FCACHE.get(key);
  const F = FLAME[f], m = new Uint8Array(FW * FH);
  F.rows.forEach(([a, b], i) => { const y = FH - 2 - i; for (let x = a; x <= b; x++) m[y * FW + x] = 1; });
  if (F.flick) { const [x, y0] = F.flick, y = FH - 2 - y0; for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1], [0, -1]]) if (y + dy >= 1) m[(y + dy) * FW + x + dx] = 1; }
  const M = (x, y) => x >= 0 && y >= 0 && x < FW && y < FH && m[y * FW + x];
  const c = document.createElement('canvas'); c.width = FW; c.height = FH;
  const g = c.getContext('2d'), img = g.createImageData(FW, FH), d = img.data;
  const C = pal.map(hex);
  const set = (x, y, k) => { const i = (y * FW + x) * 4; d[i] = C[k][0]; d[i + 1] = C[k][1]; d[i + 2] = C[k][2]; d[i + 3] = 255; };
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
    if (M(x, y)) {
      // the core two texels in from the edge (and a hot heart lower down), the outer flame round it
      const in2 = M(x - 2, y) && M(x + 2, y) && M(x, y - 2) && M(x, y + 1);
      const in3 = in2 && M(x - 3, y) && M(x + 3, y) && M(x, y - 4) && y > FH * 0.55;
      set(x, y, in3 ? 3 : in2 ? 2 : 1);
    } else if (M(x - 1, y) || M(x + 1, y) || M(x, y - 1) || M(x, y + 1)) set(x, y, 0);
  }
  g.putImageData(img, 0, 0);
  FCACHE.set(key, c);
  return c;
}

// ---------------------------------------------------------------------------------------------- the enamel plate
const PLATE = {
  navy: { face: '#25244a', face2: '#2e2d58', lip: '#4a4a80', dk: '#16152e', txt: '#f2c44a', sub: '#efe2c2' },
  teal: { face: '#103a3e', face2: '#16484c', lip: '#2a6a6a', dk: '#08201f', txt: '#e8ff8a', sub: '#e6f2dc' },
  plum: { face: '#3a1436', face2: '#481a44', lip: '#7a2a72', dk: '#200a1e', txt: '#ffd8a0', sub: '#f6e2ea' },
};
const INK = '#120c12', STEEL = ['#d8d2c4', '#a8a49a', '#6c6860'];
const PCACHE = new Map();
/** The plate as a canvas (art pixels): { c, w, h }. */
export function plateArt(name, sub = '', pal = 'navy', kicker = 'STAND') {
  const key = [name, sub, pal, kicker].join('|');
  if (PCACHE.has(key)) return PCACHE.get(key);
  const P = PLATE[pal] || PLATE.navy;
  const nw = textWPx(name, 2), sw = sub ? textWPx(sub, 1) : 0, kw = kicker ? textWPx(kicker, 1) : 0;
  const w = Math.max(nw + 36, sw + 36, kw + 60, 120), h = 22 + 22 + (sub ? 16 : 0) + 6;
  const W = w + 5, H = h + 5;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const R = (x, y, ww, hh, col) => { g.fillStyle = col; g.fillRect(x, y, ww, hh); };
  R(5, 5, w, h, 'rgba(8,4,10,0.55)'); // the hard drop shadow
  R(0, 0, w, h, INK);
  // the steel rim with a lit top-left lip and a dark bottom-right one
  R(1, 1, w - 2, h - 2, STEEL[1]); R(1, 1, w - 2, 1, STEEL[0]); R(1, 1, 1, h - 2, STEEL[0]); R(1, h - 2, w - 2, 1, STEEL[2]); R(w - 2, 1, 1, h - 2, STEEL[2]);
  R(5, 5, w - 10, h - 10, INK);
  // the enamel: a flat face, a fine pressed weave, a lip of light inside the top and left
  R(6, 6, w - 12, h - 12, P.face);
  for (let y = 8; y < h - 8; y += 2) for (let x = 8 + ((y >> 1) % 2) * 3; x < w - 8; x += 6) R(x, y, 1, 1, P.face2);
  R(6, 6, w - 12, 1, P.lip); R(6, 6, 1, h - 12, P.lip); R(6, h - 7, w - 12, 1, P.dk); R(w - 7, 6, 1, h - 12, P.dk);
  // chips knocked out of the enamel to the dark iron (set by hand along the edges)
  for (const [x, y, ww, hh] of [[9, h - 9, 3, 1], [10, h - 10, 1, 1], [w - 16, 7, 2, 1], [w - 9, 14, 1, 2], [7, 15, 1, 2], [Math.round(w * 0.55), h - 8, 2, 1]]) R(x, y, ww, hh, '#2a2228');
  // four rivets
  for (const [x, y] of [[2, 2], [w - 5, 2], [2, h - 5], [w - 5, h - 5]]) { R(x, y, 3, 3, STEEL[2]); R(x, y, 2, 2, STEEL[0]); R(x + 1, y + 1, 1, 1, INK); }
  // the kicker (a little STAND tab), the name in Alagard (inked round, a hard shadow), the line under it
  let y = 9;
  if (kicker) { R(10, y - 1, kw + 6, 13, INK); R(11, y, kw + 4, 11, '#d8402e'); drawPx(g, kicker, 13, y, { s: 1, col: '#fff0d8' }); }
  y += 15;
  const nx = Math.round((w - nw) / 2);
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1], [2, 2], [3, 3], [2, 3], [3, 2]]) drawPx(g, name, nx + dx, y + dy, { s: 2, col: INK });
  drawPx(g, name, nx, y, { s: 2, col: P.txt });
  y += 26;
  R(nx, y - 2, nw, 1, P.lip);
  if (sub) drawPx(g, sub, Math.round((w - sw) / 2), y + 2, { s: 1, col: P.sub });
  const r = { c, w: W, h: H };
  if (document.fonts?.check?.('16px "Alagard"') !== false) PCACHE.set(key, r); // (redrawn until the face is in)
  return r;
}

// ---------------------------------------------------------------------------------------------- the layer
export class Panel {
  /** opts: camera (() => camera), host (element; default body), z (z-index), before (insert before this element). */
  constructor({ camera, host = document.body, z = 6, before = null, cls = '' } = {}) {
    this.cam = camera;
    this.items = [];
    const c = this.canvas = document.createElement('canvas');
    c.className = 'jj-panel' + (cls ? ' ' + cls : '');
    c.style.cssText = `position:${host === document.body ? 'fixed' : 'absolute'};inset:0;width:100%;height:100%;pointer-events:none;z-index:${z};image-rendering:pixelated;display:none`;
    if (before && before.parentNode === host) host.insertBefore(c, before); else host.appendChild(c);
    this.g = c.getContext('2d');
    this.buf = document.createElement('canvas');
    this.bg = this.buf.getContext('2d', { willReadFrequently: true });
    this.sh = null;
    this.dirty = false;
  }

  /** Where a target is on the screen (device px), or null. */
  screenOf(at, W, H) {
    if (Array.isArray(at)) return [at[0] * W, at[1] * H];
    const cam = this.cam?.();
    if (at?.isVector3 && cam) { _v.copy(at).project(cam); if (_v.z < 1) return [(_v.x * 0.5 + 0.5) * W, (0.5 - _v.y * 0.5) * H]; }
    return [W * 0.5, H * 0.45];
  }

  add(it, delay = 0) {
    it.t -= delay;
    this.items.push(it);
    this.canvas.style.display = 'block';
    return { stop: () => { if (it.t < it.dur - 0.15) it.t = it.dur - 0.15; }, item: it };
  }

  clear() { this.items.length = 0; this.sh = null; }

  /** Focus lines. opts: at, kind 'radial' | 'side' | 'diag', dur, ink, light (hex colours), clear (calm radius,
   *  fraction of the short side), dir (+1 / -1: which way side streaks run), frame (true: the spiky ink frame). */
  lines(o = {}) {
    return this.add({ type: 'lines', t: 0, dur: o.dur ?? 0.8, kind: o.kind || 'radial', at: o.at ?? [0.5, 0.45], ink: u32(o.ink || '#120818'), light: u32(o.light || '#fff4d8'), clear: o.clear ?? 0.18, dir: o.dir ?? 1, frame: o.frame !== false, seed: Math.random() * 50, step: -1 });
  }

  /** A Stand's aura round a world object (or a Human / an Npc). opts: target, pal [ink, outer, inner, core], dur,
   *  scale (x the size it picks from the figure's height on screen). */
  aura(o = {}) {
    return this.add({ type: 'aura', t: 0, dur: o.dur ?? 3, target: o.target, pal: o.pal || ['#1a0828', '#8a3ad8', '#e070ff', '#fff0ff'], scale: o.scale ?? 1, rect: null, rt: 99 }, o.delay);
  }

  /** A name slammed in on an enamel plate. opts: name, sub, kicker ('STAND'), at, dur, pal ('navy' | 'teal' | 'plum'),
   *  delay, sound (a ドン as it lands). */
  plate(o = {}) {
    const art = plateArt(o.name || '', o.sub || '', o.pal || 'navy', o.kicker ?? 'STAND');
    return this.add({ type: 'plate', t: 0, dur: o.dur ?? 2.6, at: o.at ?? [0.5, 0.2], art, shook: false, sound: o.sound !== false }, o.delay);
  }

  /** A stepped shake of the whole layer (px: art pixels). */
  shake(px = 2, dur = 0.25) { this.sh = { t: 0, dur, px }; }

  update(dt) {
    const c = this.canvas, g = this.g;
    if (!this.items.length) {
      if (this.dirty) { g.clearRect(0, 0, c.width, c.height); this.dirty = false; c.style.display = 'none'; }
      return;
    }
    const host = c.parentNode === document.body ? null : c.parentNode;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round((host?.clientWidth || innerWidth) * dpr), H = Math.round((host?.clientHeight || innerHeight) * dpr);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const S = this.S = Math.max(2, Math.round(H / 360)); // screen pixels per art pixel
    g.clearRect(0, 0, W, H);
    g.imageSmoothingEnabled = false;
    this.dirty = true;
    let ox = 0, oy = 0;
    if (this.sh) {
      const s = this.sh; s.t += dt;
      if (s.t >= s.dur) this.sh = null;
      else { const k = Math.floor(s.t / 0.05); ox = (k % 2 ? 1 : -1) * s.px * S; oy = (k % 3 === 1 ? s.px : 0) * S; }
    }
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      it.t += dt;
      if (it.t >= it.dur) { this.items.splice(i--, 1); continue; }
      if (it.t < 0) continue;
      if (it.type === 'lines') this.drawLines(it, W, H, S, ox, oy);
      else if (it.type === 'aura') this.drawAura(it, W, H, S, dt);
      else if (it.type === 'plate') this.drawPlate(it, W, H, S, ox, oy);
    }
  }

  // ---- focus lines: painted on the art grid (W / S x H / S), then drawn up by S
  drawLines(it, W, H, S, ox, oy) {
    const bw = Math.ceil(W / S), bh = Math.ceil(H / S);
    // slam in (a step of full-length wedges), hold, retract in three steps at the end
    const left = it.dur - it.t;
    const out = left < 0.15 ? 3 - Math.floor(left / 0.05) : 0; // 1..3 while retracting
    const step = Math.floor(it.t / 0.07) * 4 + out; // re-inked every 0.07 s (and on each retract step)
    if (step !== it.step || !it.img || it.img.width !== bw || it.img.height !== bh) {
      it.step = step;
      if (!it.img || it.img.width !== bw || it.img.height !== bh) { it.img = new ImageData(bw, bh); it.f = null; }
      const px = new Uint32Array(it.img.data.buffer);
      px.fill(0);
      const [fx, fy] = this.screenOf(it.at, bw, bh);
      if (it.kind === 'radial') this.radial(it, px, bw, bh, fx, fy, out, Math.floor(it.t / 0.07));
      else this.streaks(it, px, bw, bh, out, Math.floor(it.t / 0.07));
    }
    if (this.buf.width !== bw || this.buf.height !== bh) { this.buf.width = bw; this.buf.height = bh; }
    this.bg.putImageData(it.img, 0, 0);
    this.g.drawImage(this.buf, ox, oy, bw * S, bh * S);
  }

  radial(it, px, bw, bh, fx, fy, out, ink) {
    const NB = 720, TAU = Math.PI * 2;
    // per pixel: its angle bin and its distance (kept while the focus and the size hold)
    const fkey = `${bw}x${bh}@${Math.round(fx)},${Math.round(fy)}`;
    if (it.fkey !== fkey) {
      it.fkey = fkey; it.bin = new Uint16Array(bw * bh); it.r = new Float32Array(bw * bh); it.rn = new Float32Array(bw * bh);
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
        const dx = x + 0.5 - fx, dy = y + 0.5 - fy, i = y * bw + x;
        it.bin[i] = Math.floor(((Math.atan2(dy, dx) / TAU) + 0.5) * NB) % NB;
        it.r[i] = Math.hypot(dx, dy);
        it.rn[i] = Math.hypot(dx / (bw * 0.5), dy / (bh * 0.5)); // (the frame follows the panel's own shape)
      }
    }
    const Rmax = Math.hypot(Math.max(fx, bw - fx), Math.max(fy, bh - fy));
    const minD = Math.min(bw, bh);
    // the wedges: each a bin range at the rim narrowing to a point at its inner end; per bin keep the one that
    // reaches furthest in
    const rin = new Float32Array(NB).fill(1e9), cen = new Float32Array(NB), hw = new Float32Array(NB), col = new Uint8Array(NB);
    const n = 96;
    for (let k = 0; k < n; k++) {
      const s = it.seed + k * 1.7 + ink * 0.37 * (k % 3 === 0 ? 1 : 0); // (a third of the wedges re-ink each step)
      const c0 = rnd(s) * NB, w = 1.5 + rnd(s + 3.1) * 4.5;
      let r0 = it.clear * minD + rnd(s + 7.7) ** 2 * 0.5 * Rmax;
      r0 += out * 0.22 * Rmax;
      for (let b = Math.floor(c0 - w); b <= Math.ceil(c0 + w); b++) {
        const bb = ((b % NB) + NB) % NB;
        if (r0 < rin[bb]) { rin[bb] = r0; cen[bb] = c0; hw[bb] = w; col[bb] = rnd(s + 11.3) < 0.1 ? 1 : 0; }
      }
    }
    // the frame: a ring of ink spikes round the panel's edge (26 teeth, long and short by turns)
    const T = 26, fr = 1.08;
    for (let i = 0; i < bw * bh; i++) {
      const b = it.bin[i], r = it.r[i];
      if (it.frame) {
        const a = b / NB * T, tooth = 1 - Math.abs((a - Math.floor(a)) * 2 - 1), long = Math.floor(a) % 2 ? 0.07 : 0.12;
        const edge = fr + 0.06 * out + 0.12 - tooth * long;
        const rn = it.rn[i];
        if (rn > edge) { px[i] = it.ink; continue; }
        if (rn > edge - 0.012) { px[i] = it.light; continue; }
      }
      const r0 = rin[b];
      if (r0 > 1e8 || r <= r0) continue;
      let d = Math.abs(b - cen[b]); if (d > NB / 2) d = NB - d;
      if (d <= hw[b] * Math.min(1, (r - r0) / Math.max(1, Rmax - r0))) px[i] = col[b] ? it.light : it.ink;
    }
  }

  streaks(it, px, bw, bh, out, ink) {
    const ang = it.kind === 'diag' ? -0.42 : -0.08, ca = Math.cos(ang), sa = Math.sin(ang), dir = it.dir >= 0 ? 1 : -1;
    const diag = Math.hypot(bw, bh);
    // the slabs: a hard band of the light colour across two corners, inked on its inner edge
    const vs = [0, -bw * sa, bh * ca, -bw * sa + bh * ca], vLo = Math.min(...vs), vHi = Math.max(...vs);
    const slab = (bh * 0.11) * (1 - out / 3);
    // the streaks: rows of the rotated grid, each with a run along it (tapered over its thickness)
    const rows = Math.ceil(vHi - vLo) + 2, runs = new Map();
    for (let r = 0; r < rows; r += 1) {
      const s = it.seed + r * 3.3;
      if (rnd(s) > 0.2) continue;
      const th = 1 + Math.floor(rnd(s + 1) * 3), len = (0.25 + rnd(s + 2) * 0.5) * diag * (1 - out * 0.3);
      const shift = ((ink * 0.09 * diag * (0.6 + rnd(s + 5))) % diag);
      const u0 = (rnd(s + 4) * diag + shift * dir) % diag - diag * 0.25;
      for (let j = 0; j < th; j++) {
        const taper = Math.abs(j - (th - 1) / 2) * 6;
        runs.set(r + j, [u0 + taper, u0 + len - taper, rnd(s + 9) < 0.25 ? 1 : 0]);
      }
    }
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const u = x * ca + y * sa, v = -x * sa + y * ca, i = y * bw + x;
      const fromTop = v - vLo, fromBot = vHi - v;
      if (fromTop < slab || fromBot < slab) { px[i] = (fromTop < slab - 2 && fromBot >= slab) || (fromBot < slab - 2 && fromTop >= slab) ? it.light : it.ink; continue; }
      const run = runs.get(Math.floor(fromTop));
      if (!run) continue;
      const uu = dir > 0 ? u : diag - u;
      if (uu > run[0] && uu < run[1]) px[i] = run[2] ? it.light : it.ink;
    }
  }

  // ---- the aura
  rectOf(it) {
    const cam = this.cam?.(), T = it.target;
    if (!cam || !T) return null;
    const obj = T.root?.isObject3D ? T.root : T.h?.root?.isObject3D ? T.h.root : T.isObject3D ? T : null;
    if (!obj || !obj.visible) return null;
    _b.setFromObject(obj, false);
    if (_b.isEmpty()) return null;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, behind = true;
    for (let i = 0; i < 8; i++) {
      _v.set(i & 1 ? _b.max.x : _b.min.x, i & 2 ? _b.max.y : _b.min.y, i & 4 ? _b.max.z : _b.min.z).project(cam);
      if (_v.z < 1) behind = false;
      x0 = Math.min(x0, _v.x); x1 = Math.max(x1, _v.x); y0 = Math.min(y0, _v.y); y1 = Math.max(y1, _v.y);
    }
    return behind ? null : { x0: (x0 * 0.5 + 0.5), x1: (x1 * 0.5 + 0.5), y0: (0.5 - y1 * 0.5), y1: (0.5 - y0 * 0.5) };
  }

  drawAura(it, W, H, S, dt) {
    it.rt += dt;
    if (it.rt > 0.1) { it.rt = 0; it.rect = this.rectOf(it); } // (the figure's box, ten times a second)
    const r = it.rect;
    if (!r) return;
    const x0 = Math.max(-0.2, r.x0) * W, x1 = Math.min(1.2, r.x1) * W, y0 = Math.max(-0.2, r.y0) * H, y1 = Math.min(1.2, r.y1) * H;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    // the tongues grow in (and die down) in three steps; the size follows the figure's height on screen
    const left = it.dur - it.t, grow = it.t < 0.15 ? Math.floor(it.t / 0.05) + 1 : left < 0.15 ? Math.max(0, Math.floor(left / 0.05)) : 3;
    // tongues a third of the figure's height (never under one art pixel), packed so they overlap into one mantle
    const fs = Math.max(S, Math.min(4 * S, Math.round(((y1 - y0) / 3 / FH) * it.scale))) * grow / 3;
    const sc = Math.max(1, Math.round(fs));
    // the ring stands off the body by half a tongue, so the flames frame the figure instead of covering it
    const a = (x1 - x0) * 0.5 + FW * sc * 0.45 + 2 * S, b = (y1 - y0) * 0.5 + FW * sc * 0.2 + 2 * S;
    const A0 = Math.PI * 0.6, A1 = Math.PI * 2.4, per = (A1 - A0) * Math.sqrt((a * a + b * b) / 2);
    const n = Math.min(64, Math.max(16, Math.ceil(per / (FW * sc * 0.62))));
    for (let i = 0; i < n; i++) {
      // from the feet up one side, over the head and down the other (not under the feet), every tongue standing up
      const u = i / (n - 1), ang = A0 + u * (A1 - A0) + (i % 2 ? 0.03 : -0.03);
      const bx = cx + Math.cos(ang) * a, by = cy + Math.sin(ang) * b * (Math.sin(ang) < 0 ? 1.04 : 0.92);
      const f = (Math.floor(it.t * 12) + i * 5) % FLAME.length;
      const hk = [1, 0.8, 1, 0.9, 0.75, 1, 0.85][i % 7] * (i % 3 === 0 ? 1.15 : 0.9) * (Math.sin(ang) < -0.5 ? 1.2 : 1);
      const s2 = Math.max(1, Math.round(sc * hk));
      const lift = (Math.floor(it.t * 12 + i * 3) % 4) * Math.max(1, s2 >> 1); // a little hop per frame
      this.g.drawImage(flame(f, it.pal), Math.round(bx - (FW / 2) * s2), Math.round(by - FH * s2 + s2 * 3 - lift), FW * s2, FH * s2);
    }
  }

  // ---- the plate
  drawPlate(it, W, H, S, ox, oy) {
    const A = it.art, base = Math.max(1, Math.round(H / 300));
    const left = it.dur - it.t;
    let s = base;
    if (it.t < 0.05) s = base + 2; else if (it.t < 0.1) s = base + 1;
    if (!it.shook && it.t >= 0.1) {
      it.shook = true; this.shake(2, 0.22);
      if (it.sound) try { audio.play('menace', { kind: 'don' }); } catch { /* audio not ready */ }
    }
    const [x, y] = this.screenOf(it.at, W, H);
    let dx = 0;
    if (left < 0.2) dx = -[0, 0.08, 0.3, 0.8][Math.min(3, Math.floor((0.2 - left) / 0.05) + 1)] * W;
    this.g.drawImage(A.c, Math.round(x - (A.w * s) / 2 + dx + ox), Math.round(y - (A.h * s) / 2 + oy), A.w * s, A.h * s);
  }
}
