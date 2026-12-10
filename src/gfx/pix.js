// Pixel-art painter on a canvas: per-pixel ops + crisp (alpha-thresholded) pixel-font text.
import * as THREE from 'three';
import { rng } from '../core/util.js';
import { textWPx as alaWidth, maskPx as alaMask, PX_CAP as ALA_CAP } from './pixfont.js';
import { PS_GLYPHS } from './pixelSansGlyphs.js';
import { psScale, psWidth, psMask, PS_CAP, PS_MAX, alaScale } from './pixelSans.js';

// In-world type (signs, labels, packs, notices, posters): PixelSans (src/gfx/pixelSans.js, the owner's face; the font's
// own pixels at its native 11 px em or whole multiples) for Latin, DotGothic16 for kana and kanji (as before: drawn at
// the asked size, thresholded), on one baseline. text() and measure() pick the PixelSans multiple for the asked size
// (psScale: 16 -> 1, 22 -> 2). Owner, latest: never low-res type, so PixelSans is small print only (1x / 2x): a size
// that would need it at 3x or more, and FONT_DISPLAY (sign names, headlines, big call-outs) at any size, is set in
// Alagard (the font's own pixels via src/gfx/pixfont.js, at the whole multiple nearest the same caps, caps centred on
// the same line). FONT_UI (Alagard, src/ui/fonts.css) is for the few UI screens painted into canvases (the PC's
// wallpaper): crisp at 16 / 32 / 48 / 64 px, snapped to those (src/gfx/pixfont.js).
export const FONT_JP = '"DotGothic16"';
export const FONT_EN = '"PixelSans", "DotGothic16"';
export const FONT_DISPLAY = '"Alagard", "DotGothic16", fantasy'; // (its own string: text() sets it as world type)
export const FONT_KEY = FONT_EN;
export const FONT_UI = '"Alagard", "DotGothic16"';
const ALAGARD = /Alagard/;
/** Alagard's crisp size for a requested size (never under its native 16 px); other faces as asked. */
export function crispSize(size, font) {
  if (!ALAGARD.test(font)) return size;
  return 16 * Math.max(1, Math.round((size - 1) / 16));
}
const isLatin = (ch) => !!PS_GLYPHS[ch] || ch.codePointAt(0) < 0x100 || '’‘“”–—…'.includes(ch);
/** A line split into runs: PixelSans (Latin) and DotGothic16 (the rest). */
function runs(str) {
  const out = [];
  for (const ch of String(str)) {
    const l = isLatin(ch), last = out[out.length - 1];
    if (last && last.l === l) last.t += ch; else out.push({ l, t: ch });
  }
  return out;
}
let mcv = null;
const mctx = () => (mcv ||= document.createElement('canvas').getContext('2d', { willReadFrequently: true }));
/** Plan one line of in-world type at T texels: [{ r: run, x, w }], total width, the PixelSans scale, the baseline. */
function plan(str, T, D = T, weight = '') {
  const s = psScale(T), R = runs(str), g = mctx();
  g.font = `${weight || ''} ${D}px "DotGothic16"`;
  let x = 0;
  const parts = R.map((r, i) => {
    const w = !r.l ? Math.round(g.measureText(r.t).width) : i < R.length - 1 ? psWidth(r.t + 'I', s) - psWidth('I', s) : psWidth(r.t, s);
    const p = { r, x, w }; x += w; return p;
  });
  const jp = R.some((r) => !r.l);
  const capTop = Math.round(T * 0.42 - PS_CAP * s / 2) + 1; // the caps centred where the old face's caps sat
  const base = jp ? Math.round(D * 0.875) : capTop + PS_CAP * s; // a mixed line sits on DotGothic16's baseline
  return { parts, w: x, s, base, T };
}

const toRGB = (c) => (Array.isArray(c) ? c : [(c >> 16) & 255, (c >> 8) & 255, c & 255]);

export class Pix {
  /** w x h logical pixels; k: texels per logical pixel (k = 2 gives the pixel type room to sit at its native size
   *  in a small sign: the art keeps its k x k blocks, the type is set on the finer grid). */
  constructor(w, h, seed = 1, k = 1) {
    this.w = w; this.h = h; this.k = k; this.W = w * k; this.H = h * k;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.W; this.canvas.height = this.H;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.ctx.imageSmoothingEnabled = false;
    this.img = this.ctx.getImageData(0, 0, this.W, this.H);
    this.d = this.img.data;
    this.dirty = false; // pixel buffer newer than canvas
    this.r = rng(seed);
  }

  // keep canvas and pixel buffer in sync when mixing APIs
  flush() { if (this.dirty) { this.ctx.putImageData(this.img, 0, 0); this.dirty = false; } return this; }
  pull() { this.img = this.ctx.getImageData(0, 0, this.W, this.H); this.d = this.img.data; return this; }

  px(x, y, c, a = 255) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this;
    if (this.k === 1) return this.pp(x, y, c, a);
    for (let j = 0; j < this.k; j++) for (let i = 0; i < this.k; i++) this.pp(x * this.k + i, y * this.k + j, c, a);
    return this;
  }
  /** One texel (physical pixel), for the type. */
  pp(x, y, c, a = 255) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.W || y >= this.H) return this;
    const [r, g, b] = toRGB(c);
    const i = (y * this.W + x) * 4;
    if (a >= 255) { this.d[i] = r; this.d[i + 1] = g; this.d[i + 2] = b; this.d[i + 3] = 255; }
    else {
      const k = a / 255;
      this.d[i] = this.d[i] * (1 - k) + r * k; this.d[i + 1] = this.d[i + 1] * (1 - k) + g * k; this.d[i + 2] = this.d[i + 2] * (1 - k) + b * k;
      this.d[i + 3] = Math.max(this.d[i + 3], a);
    }
    this.dirty = true;
    return this;
  }
  get(x, y) {
    x = ((x % this.w) + this.w) % this.w; y = ((y % this.h) + this.h) % this.h;
    const i = (y * this.k * this.W + x * this.k) * 4;
    return [this.d[i], this.d[i + 1], this.d[i + 2]];
  }
  fill(c) { return this.rect(0, 0, this.w, this.h, c); }
  rect(x, y, w, h, c, a = 255) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.px(i, j, c, a);
    return this;
  }
  frame(x, y, w, h, c) {
    for (let i = x; i < x + w; i++) { this.px(i, y, c); this.px(i, y + h - 1, c); }
    for (let j = y; j < y + h; j++) { this.px(x, j, c); this.px(x + w - 1, j, c); }
    return this;
  }
  line(x0, y0, x1, y1, c, a = 255) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.px(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), c, a);
    return this;
  }
  circle(cx, cy, r, c, a = 255) {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) this.px(cx + x, cy + y, c, a);
    return this;
  }
  /** Multiply every pixel's brightness by 1 ± amt (noise). */
  noise(amt = 0.08, x = 0, y = 0, w = this.w, h = this.h) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
      const k = 1 + (this.r() * 2 - 1) * amt;
      for (let b = 0; b < this.k; b++) for (let a = 0; a < this.k; a++) {
        const p = ((j * this.k + b) * this.W + i * this.k + a) * 4;
        this.d[p] = Math.min(255, this.d[p] * k); this.d[p + 1] = Math.min(255, this.d[p + 1] * k); this.d[p + 2] = Math.min(255, this.d[p + 2] * k);
      }
    }
    this.dirty = true;
    return this;
  }
  /** Scatter single pixels of the given colours. */
  speckle(density, colors, a = 255, x = 0, y = 0, w = this.w, h = this.h) {
    const n = Math.round(w * h * density);
    for (let k = 0; k < n; k++) this.px(x + Math.floor(this.r() * w), y + Math.floor(this.r() * h), colors[Math.floor(this.r() * colors.length)], a);
    return this;
  }
  /** Soft blotch (stain) of colour with falloff. */
  blotch(cx, cy, rad, c, strength = 0.4) {
    for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) {
      const d = Math.sqrt(x * x + y * y) / rad;
      if (d > 1) continue;
      if (this.r() > 1 - d * 0.6) continue; // dithered edge
      this.px(cx + x, cy + y, c, 255 * strength * (1 - d * d));
    }
    return this;
  }
  /** Bayer-dithered vertical gradient. */
  gradient(x, y, w, h, c1, c2) {
    const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    const a = toRGB(c1), b = toRGB(c2);
    for (let j = 0; j < h; j++) {
      const t = j / Math.max(1, h - 1);
      for (let i = 0; i < w; i++) {
        const th = (B[(j % 4) * 4 + (i % 4)] + 0.5) / 16;
        const steps = 6;
        const q = Math.floor(t * steps + th) / steps;
        this.px(x + i, y + j, [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, a[2] + (b[2] - a[2]) * q]);
      }
    }
    return this;
  }
  /** Draw a sprite from string rows with a legend. */
  sprite(rows, legend, x, y, scale = 1) {
    rows.forEach((row, j) => [...row].forEach((ch, i) => {
      const c = legend[ch];
      if (c === undefined || ch === '.' || ch === ' ') return;
      this.rect(x + i * scale, y + j * scale, scale, scale, c);
    }));
    return this;
  }
  /**
   * Crisp text. In-world type (any font but FONT_UI): PixelSans for Latin at the whole multiple of its 11 px em for the
   * asked size, DotGothic16 for kana / kanji (drawn at the asked size and alpha-thresholded), on one baseline. FONT_UI:
   * Alagard at its crisp sizes, thresholded. opts: size, color, font, align('left'|'center'|'right'), outline (colour),
   * shadow (colour), weight. y is the top of the line box (the caps sit where the old face's did). Returns the width.
   */
  text(str, x, y, opts = {}) {
    this.flush();
    const font = opts.font || FONT_JP, K = this.k;
    if (this.bigType(opts.size || 16, font)) return this.alaText(str, x, y, opts);
    if (ALAGARD.test(font)) return this.uiText(str, x, y, opts, font);
    // on a finer grid (k > 1) the type is set at twice the asked size in texels, never more (a k = 4 retry keeps that
    // size and so gains room); DotGothic16 then snaps to its 16 px grid
    const T = (opts.size || 16) * (K > 1 ? 2 : 1), D = K > 1 ? 16 * Math.max(1, Math.round((T - 1) / 16)) : T;
    const P = plan(str, T, D, opts.weight);
    const mask = [];
    for (const { r, x: px, w } of P.parts) {
      if (r.l) { const top = P.base - PS_CAP * P.s; for (const [i, j] of psMask(r.t, P.s)) mask.push([px + i, top + j]); continue; }
      const tmp = document.createElement('canvas'), tw = w + 8, th = Math.ceil(D * 1.5) + 8;
      tmp.width = tw; tmp.height = th;
      const tctx = tmp.getContext('2d', { willReadFrequently: true });
      tctx.font = `${opts.weight || ''} ${D}px "DotGothic16"`; tctx.textBaseline = 'alphabetic'; tctx.fillStyle = '#fff';
      tctx.fillText(r.t, 2, 2 + P.base);
      const td = tctx.getImageData(0, 0, tw, th).data;
      for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) if (td[(j * tw + i) * 4 + 3] > 110) mask.push([px + i - 2, j - 2]);
    }
    let ox = Math.round(x * K);
    if (opts.align === 'center') ox -= Math.round(P.w / 2);
    else if (opts.align === 'right') ox -= P.w;
    const oy = Math.round(y * K);
    if (ox < 0 || ox + P.w > this.W + 1 || oy < -1 || oy + T > this.H + 2) this.overflow = true; // the caller may retry with a finer grid (k)
    this.putMask(mask, ox, oy, opts);
    return P.w / K;
  }
  /** True when world type at this size / font is set in Alagard (FONT_DISPLAY, or PixelSans past 2x). */
  bigType(size, font) {
    if (font === FONT_DISPLAY) return true;
    if (ALAGARD.test(font)) return false;
    return psScale(size * (this.k > 1 ? 2 : 1)) > PS_MAX;
  }
  /** The Alagard multiple for world type asked for at size (texels T). */
  alaFor(size) { const T = size * (this.k > 1 ? 2 : 1); return { T, a: alaScale(psScale(T)) }; }
  /** Big world type in Alagard: whole a x a blocks of the font's own pixels, caps centred where text() puts them. */
  alaText(str, x, y, opts) {
    const K = this.k, { T, a } = this.alaFor(opts.size || 16), w = alaWidth(str, a), mask = [];
    for (const [i, j] of alaMask(str)) for (let v = 0; v < a; v++) for (let u = 0; u < a; u++) mask.push([i * a + u, j * a + v]);
    let ox = Math.round(x * K);
    if (opts.align === 'center') ox -= Math.round(w / 2);
    else if (opts.align === 'right') ox -= w;
    const oy = Math.round(y * K) + Math.round(T * 0.42 + 1 - ALA_CAP * a / 2);
    if (ox < 0 || ox + w > this.W + 1 || oy < -1 || oy + ALA_CAP * a > this.H + 2) this.overflow = true;
    this.putMask(mask, ox, oy, opts);
    return w / K;
  }
  /** Alagard text for UI screens painted into canvases (FONT_UI), thresholded at its crisp sizes. */
  uiText(str, x, y, opts, font) {
    const K = this.k, size = crispSize((opts.size || 16) * (K > 1 ? 2 : 1), font);
    const tmp = document.createElement('canvas');
    const tctx = tmp.getContext('2d', { willReadFrequently: true });
    tctx.font = `${opts.weight || ''} ${size}px ${font}`;
    const m = tctx.measureText(str);
    const tw = Math.ceil(m.width) + 4, th = Math.ceil(size * 1.4) + 4;
    tmp.width = tw; tmp.height = th;
    tctx.font = `${opts.weight || ''} ${size}px ${font}`;
    tctx.textBaseline = 'top';
    tctx.fillStyle = '#fff';
    tctx.fillText(str, 2, 2);
    const td = tctx.getImageData(0, 0, tw, th).data;
    let ox = Math.round(x * K);
    if (opts.align === 'center') ox -= Math.round(m.width / 2);
    else if (opts.align === 'right') ox -= Math.round(m.width);
    const oy = Math.round(y * K);
    if (ox < 0 || ox + m.width > this.W + 1 || oy < -1 || oy + size > this.H + 2) this.overflow = true;
    const mask = [];
    for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) if (td[(j * tw + i) * 4 + 3] > 110) mask.push([i - 2, j - 2]);
    this.putMask(mask, ox, oy, opts);
    return m.width / K;
  }
  /** Lay a text mask (texel offsets) at (ox, oy) with its hard 1-texel outline / drop shadow. */
  putMask(mask, ox, oy, opts) {
    const put = (dx, dy, c) => { for (const [i, j] of mask) this.pp(ox + i + dx, oy + j + dy, c); };
    if (opts.outline !== undefined) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) put(dx, dy, opts.outline);
    if (opts.shadow !== undefined) put(1, 1, opts.shadow);
    put(0, 0, toRGB(opts.color ?? 0xffffff));
    this.flush();
  }
  /** Where text() puts a line's capitals: { off (from y down to the cap top), h (the cap height) } in logical px;
   *  null for FONT_UI (measure that face in CSS). */
  capBox(size = 16, font = FONT_JP) {
    if (this.bigType(size, font)) { const { T, a } = this.alaFor(size); return { off: Math.round(T * 0.42 + 1 - ALA_CAP * a / 2) / this.k, h: ALA_CAP * a / this.k }; }
    if (ALAGARD.test(font)) return null;
    const K = this.k, T = size * (K > 1 ? 2 : 1), s = psScale(T);
    return { off: (Math.round(T * 0.42 - PS_CAP * s / 2) + 1) / K, h: PS_CAP * s / K };
  }
  /** Width of a line in logical pixels (as text() would set it). */
  measure(str, size = 16, font = FONT_JP) {
    const K = this.k, T = size * (K > 1 ? 2 : 1);
    if (this.bigType(size, font)) return alaWidth(str, this.alaFor(size).a) / K;
    if (ALAGARD.test(font)) { this.ctx.font = `${crispSize(T, font)}px ${font}`; return this.ctx.measureText(str).width / K; }
    return plan(str, T, K > 1 ? 16 * Math.max(1, Math.round((T - 1) / 16)) : T).w / K;
  }

  /** Small labels in PixelSans at its native size (one font pixel = one texel; same options as text(); y = the top of
   *  the old label's caps: the 7 px caps are centred in that band). FONT_UI canvases: opts.ui = true keeps Alagard. */
  tinyText(str, x, y, opts = {}) {
    const K = this.k, ui = !!opts.ui;
    const w = ui ? alaWidth(str) : psWidth(str), mask = ui ? alaMask(str) : psMask(str);
    const X = Math.round(x * K), ox = opts.align === 'center' ? X - Math.round(w / 2) : opts.align === 'right' ? X - w : X, oy = Math.round(y * K) + (ui ? 1 : 3);
    if (ox < 0 || ox + w > this.W + 1) this.overflow = true;
    this.putMask(mask, ox, oy, opts);
    return w / K;
  }

  texture({ repeat = null, nearest = true, srgb = true } = {}) {
    this.flush();
    const t = new THREE.CanvasTexture(this.canvas);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (nearest) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; }
    t.anisotropy = 4;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
    return t;
  }
}

/** Grey-scale height map from a Pix (for bumpMap). */
export function bumpFrom(pix, invert = false) {
  pix.flush();
  const b = new Pix(pix.w, pix.h, 1, pix.k);
  for (let i = 0; i < pix.d.length; i += 4) {
    let l = (pix.d[i] * 0.3 + pix.d[i + 1] * 0.59 + pix.d[i + 2] * 0.11);
    if (invert) l = 255 - l;
    b.d[i] = b.d[i + 1] = b.d[i + 2] = l; b.d[i + 3] = 255;
  }
  b.dirty = true;
  return b.texture({ srgb: false });
}
