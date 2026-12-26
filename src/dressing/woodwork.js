// The customize screen's joinery, in pixel art (src/dressing/closet.js): every piece of its UI is a hand-shaded wooden
// part, painted texel by texel on a small canvas and shown at a whole number of screen pixels per texel (--u), nearest-
// neighbour. Sawn planks with grain, knots, seams and butt joints, painted boards in strong colours (each category has
// its own), brass screws, real depth (an extruded side under each slab), a two-step bevel lit from the top left, chipped
// paint with the wood showing, an ink keyline and a hard shadow. No gradients, no glow, no pink, no purple.
//   panelArt(w, h, { head, foot, paint }) the big panel: a plank frame, a painted head board, a dark cupboard inside
//   tabArt(w, h, on, paint)            a category's paddle on the panel's left edge, in its colour
//   cardArt(w, h, { state, band, pic, paint }) an item's box: a painted back board in a wooden frame ('' | 'hot' | 'worn' |
//                                      'locked'), a painted batten over it for how rare it is
//   plateArt(w, h, field)              a wooden sign round a field (a paint, or 'ink')
//   buttonArt(w, h, kind, pressed)     a wooden push block ('wood' | a paint)
//   tagArt(w, h, kind)                 the tag under a piece ('price' | 'free' | 'worn' | 'locked' | 'own' | 'buy')
//   barArt(w, f, paint)                the collected bar: a grooved rail filled f (0..1)
//   ruleArt(w), backArt(), thumbArt(h) a batten with a peg at its end; the Back arrow; the scrollbar's thumb
//   shutterArt(h)                      the wooden shutter that covers the change of place
//   PAINT                              each category's colour
// Everything returns { url, w, h } (data URL, texels) and is cached by its arguments.

// ------------------------------------------------------------------------------------------ palette
const INK = '#0c0e12';
export const RAMP = {
  wood: ['#1c0e07', '#371b0d', '#552c14', '#76421e', '#9a5c2b', '#bd7d3e', '#dba25b', '#f3cd8e'],
  dark: ['#120a06', '#1c100a', '#28170e', '#352013', '#432a19', '#553721', '#6b482c', '#845c3a'],
  aqua: ['#06202a', '#0b3a4a', '#115a6e', '#1a7f96', '#2ea5ba', '#5cc8d4', '#98e3e6', '#d0f6f4'],
  blue: ['#07142a', '#0d2547', '#15396a', '#1f5292', '#2f72ba', '#4b97d8', '#7fc0ee', '#bfe4fb'],
  green: ['#0b1d0d', '#163616', '#245222', '#377330', '#53973f', '#7cbb55', '#aad97c', '#d8f2b0'],
  yellow: ['#2c1d05', '#553a0a', '#85600f', '#b98a18', '#e0b02a', '#f6d050', '#fde68a', '#fff6c8'],
  red: ['#2a0807', '#520f0c', '#821a12', '#ab2a19', '#cf4224', '#e8623a', '#f58d55', '#ffc28a'],
  teal: ['#071a1a', '#0e2c2b', '#15423e', '#1d5952', '#28746a', '#3a9282', '#5cb39e', '#94d6bf'],
  brass: ['#281805', '#4a300b', '#755015', '#a37220', '#cb962e', '#e6bc4e', '#f6db86', '#fff2c0'],
  ember: ['#270904', '#521508', '#86280d', '#bc4214', '#e2661c', '#fb942f', '#ffc258', '#ffe8a0'],
  cream: ['#463c2c', '#75684c', '#a39476', '#cbbd9c', '#e3d7ba', '#f2ead2', '#fdf8ea', '#fffdf6'],
};
/** Each category's paint (its paddle, the head board, the boards behind its pieces). */
export const PAINT = { hair: 'teal', hairCol: 'orange', face: 'blue', skin: 'green', body: 'yellow', hats: 'aqua', glasses: 'red', tops: 'blue', bottoms: 'yellow', shoes: 'green', bags: 'teal' };
RAMP.orange = RAMP.ember;
const RGB = new Map();
function rgb(c) {
  let v = RGB.get(c);
  if (!v) { const h = c.slice(1); v = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; RGB.set(c, v); }
  return v;
}
/** A seeded random (mulberry32): the wear is the same every time. */
function rnd(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ------------------------------------------------------------------------------------------ the raster
class Px {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint8ClampedArray(w * h * 4); }
  ok(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  set(x, y, c, a = 255) {
    x = Math.round(x); y = Math.round(y);
    if (!c || !this.ok(x, y)) return;
    const [r, g, b] = rgb(c), i = (y * this.w + x) * 4, d = this.d;
    if (a >= 255 || d[i + 3] === 0) { d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = Math.max(a, d[i + 3]); return; }
    const k = a / 255; d[i] += (r - d[i]) * k; d[i + 1] += (g - d[i + 1]) * k; d[i + 2] += (b - d[i + 2]) * k;
  }
  a(x, y) { return this.ok(x, y) ? this.d[(y * this.w + x) * 4 + 3] : 0; }
  rect(x, y, w, h, c) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c); }
  line(x0, y0, x1, y1, c) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let e = dx + dy;
    for (;;) { this.set(x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
  }
  canvas() { const c = document.createElement('canvas'); c.width = this.w; c.height = this.h; c.getContext('2d').putImageData(new ImageData(this.d, this.w, this.h), 0, 0); return c; }
  /** An ink keyline round everything solid, and a hard shadow (dx, dy) behind it. */
  ink({ shadow = [2, 2], alpha = 120 } = {}) {
    const W = this.w, H = this.h, src = this.d.slice(), solid = (x, y) => x >= 0 && y >= 0 && x < W && y < H && src[(y * W + x) * 4 + 3] > 200;
    const [kr, kg, kb] = rgb(INK);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (solid(x, y)) continue;
      if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) { this.d[i] = kr; this.d[i + 1] = kg; this.d[i + 2] = kb; this.d[i + 3] = 255; }
      else if (shadow && (solid(x - shadow[0], y - shadow[1]) || solid(x - shadow[0] + 1, y - shadow[1]) || solid(x - shadow[0], y - shadow[1] + 1))) { this.d[i] = 10; this.d[i + 1] = 12; this.d[i + 2] = 16; this.d[i + 3] = alpha; }
    }
    return this;
  }
  out() { return { url: this.canvas().toDataURL('image/png'), w: this.w, h: this.h }; }
}

// ------------------------------------------------------------------------------------------ masks
const mask = (w, h) => ({ w, h, m: new Uint8Array(w * h) });
const has = (M, x, y) => x >= 0 && y >= 0 && x < M.w && y < M.h && M.m[y * M.w + x] === 1;
function mPoly(w, h, pts) {
  const M = mask(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const px = x + 0.5, py = y + 0.5;
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
    }
    if (inside) M.m[y * w + x] = 1;
  }
  return M;
}
/** A rectangle with its corners cut at 45 degrees (ch texels). */
function mRect(w, h, x, y, rw, rh, ch = 0) {
  const M = mask(w, h);
  for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) {
    const cx = Math.min(i, rw - 1 - i), cy = Math.min(j, rh - 1 - j);
    if (cx + cy < ch) continue;
    const X = x + i, Y = y + j;
    if (X >= 0 && Y >= 0 && X < w && Y < h) M.m[Y * w + X] = 1;
  }
  return M;
}
function mErode(M, n = 1) {
  let A = M;
  for (let k = 0; k < n; k++) {
    const B = mask(A.w, A.h);
    for (let y = 0; y < A.h; y++) for (let x = 0; x < A.w; x++) if (has(A, x, y) && has(A, x - 1, y) && has(A, x + 1, y) && has(A, x, y - 1) && has(A, x, y + 1)) B.m[y * A.w + x] = 1;
    A = B;
  }
  return A;
}
const mBox = (M) => { let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (has(M, x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 }; };

// ------------------------------------------------------------------------------------------ painting
/** A slab: its side first (depth texels straight down, the lowest row darkest), then its face in bands (fractions of
 *  its height from the top, each a ramp index), then a two-step bevel lit from the top left (inset: lit from below, a
 *  recess). */
function slab(P, M, R, { depth = 3, bands = [[0, 4], [0.32, 3], [0.78, 2]], bevel = 2, inset = false, side = null } = {}) {
  const S = side || R;
  for (let k = depth; k >= 1; k--) for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (has(M, x, y) && !has(M, x, y + k)) P.set(x, y + k, k === depth ? S[0] : k === 1 ? S[2] : S[1]);
  const B = mBox(M);
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) {
    if (!has(M, x, y)) continue;
    const f = (y - B.y0) / Math.max(1, B.h - 1);
    let c = bands[0][1];
    for (const [t, ci] of bands) if (f >= t) c = ci;
    P.set(x, y, R[c]);
  }
  let A = M;
  for (let ring = 0; ring < bevel; ring++) {
    const hi = inset ? (ring ? 2 : 1) : ring ? 5 : 6, lo = inset ? (ring ? 4 : 5) : ring ? 2 : 1;
    for (let y = 0; y < A.h; y++) for (let x = 0; x < A.w; x++) {
      if (!has(A, x, y)) continue;
      const top = !has(A, x, y - 1) || !has(A, x - 1, y), bot = !has(A, x, y + 1) || !has(A, x + 1, y);
      if (top) P.set(x, y, R[hi]); else if (bot) P.set(x, y, R[lo]);
    }
    A = mErode(A);
  }
}
/** A dome-headed brass nail (4 x 4) with its shadow on the wood under it. */
function rivet(P, x, y, R = RAMP.brass, shade = null) {
  const pat = ['.hh.', 'hWms', 'hmsd', '.sd.'], map = { h: R[6], W: R[7], m: R[4], s: R[2], d: R[1] };
  pat.forEach((row, j) => { for (let i = 0; i < 4; i++) if (row[i] !== '.') P.set(x + i, y + j, map[row[i]]); });
  if (shade) { P.set(x + 1, y + 4, shade); P.set(x + 2, y + 4, shade); P.set(x + 4, y + 2, shade); P.set(x + 3, y + 3, shade); }
}
/** A small slotted screw head (3 x 3). */
function screw(P, x, y, R = RAMP.brass) {
  P.set(x, y, R[6]); P.set(x + 1, y, R[5]); P.set(x + 2, y, R[4]);
  P.set(x, y + 1, R[2]); P.set(x + 1, y + 1, R[1]); P.set(x + 2, y + 1, R[2]);
  P.set(x, y + 2, R[4]); P.set(x + 1, y + 2, R[3]); P.set(x + 2, y + 2, R[1]);
}
/** Use: paint knocked off an edge (the bare wood under it showing) and a few scratches. */
function wear(P, M, R, seed, { chips = 4, scratches = 3, bare = RAMP.wood } = {}) {
  const r = rnd(seed), B = mBox(M), inner = mErode(M, 2);
  const edge = [];
  for (let y = B.y0; y <= B.y1; y++) for (let x = B.x0; x <= B.x1; x++) if (has(M, x, y) && !has(inner, x, y)) edge.push([x, y]);
  for (let k = 0; k < chips && edge.length; k++) {
    const [x, y] = edge[Math.floor(r() * edge.length)], w = 2 + Math.floor(r() * 4), h = 1 + Math.floor(r() * 2);
    for (let j = 0; j < h; j++) for (let i = 0; i < w - j; i++) if (has(M, x + i, y + j)) P.set(x + i, y + j, j === 0 && i < 2 ? bare[6] : bare[5]);
    for (let i = 0; i < w; i++) if (has(M, x + i, y + h)) P.set(x + i, y + h, R[1]);
  }
  for (let k = 0; k < scratches; k++) {
    const x = B.x0 + 3 + Math.floor(r() * Math.max(1, B.w - 8)), y = B.y0 + 3 + Math.floor(r() * Math.max(1, B.h - 6)), len = 2 + Math.floor(r() * 3), dir = r() < 0.5 ? 1 : -1;
    for (let i = 0; i < len; i++) if (has(inner, x + i, y + dir * Math.floor(i / 2))) P.set(x + i, y + dir * Math.floor(i / 2), R[5]);
    if (has(inner, x, y + 1)) P.set(x, y + 1, R[2]);
  }
}
/** Wood: long wavering grain lines along the planks, a knot here and there with the grain bending round it, seams between
 *  the planks (a dark gap, a lit lip) and butt joints with two nails. base: the face's ramp index; plank: its width;
 *  up: the planks run up and down; paint: thinner grain, as it shows through a coat of paint. */
function grain(P, M, R, seed, { base = 4, plank = 0, up = false, paint = false, knots = 0.5 } = {}) {
  const B = mBox(M), r = rnd(seed), L = up ? B.h : B.w, D = up ? B.w : B.h, pw = plank || D, np = Math.ceil(D / pw);
  const put = (a, d, c) => { const x = B.x0 + (up ? d : a), y = B.y0 + (up ? a : d); if (has(M, x, y)) P.set(x, y, R[Math.max(0, Math.min(7, c))]); };
  for (let p = 0; p < np; p++) {
    const d0 = p * pw, n = Math.min(pw, D - d0), tone = plank ? [0, 0, -1, 1][Math.floor(r() * 4)] * (paint ? 0 : 1) : 0, ph = r() * 9, f1 = 0.03 + r() * 0.03;
    const K = r() < knots && n >= 7 && L > 34 ? { a: 10 + r() * (L - 20), d: n * (0.35 + r() * 0.3), s: 2 + r() * 1.4 } : null;
    const lines = []; // each grain line: where across the plank, which shade, and its breaks
    for (let k = 0, d = 1 + r() * 2; d < n - 1; k++, d += (paint ? 3.2 : 1.7) + r() * (paint ? 4 : 2.2)) lines.push({ d, c: r() < 0.62 ? -1 : 1, gap: 8 + r() * 26, on: 0.5 + r() * 0.4, o: r() * 40 });
    if (tone) for (let a = 0; a < L; a++) for (let d = 0; d < n; d++) put(a, d0 + d, base + tone);
    for (const g of lines) for (let a = 0; a < L; a++) {
      if (((a + g.o) % g.gap) / g.gap > g.on) continue;
      let d = g.d + Math.sin(a * f1 + ph) * 1.1 + Math.sin(a * f1 * 2.7 + g.o) * 0.5;
      if (K) { const da = a - K.a, dd = g.d - K.d, q = Math.exp(-(da * da) / (K.s * K.s * 9)); d += (dd >= 0 ? 1 : -1) * q * K.s * 1.25; }
      d = Math.round(d);
      if (d >= 0 && d < n) put(a, d0 + d, base + tone + g.c);
    }
    if (K) for (let a = -5; a <= 5; a++) for (let d = -4; d <= 4; d++) {
      const q = Math.hypot(a / 1.5, d) / K.s;
      if (q < 1.05) put(Math.round(K.a) + a, d0 + Math.round(K.d) + d, base + tone - (q < 0.4 ? 3 : q < 0.72 ? 1 : 2));
    }
    if (p) for (let a = 0; a < L; a++) { put(a, d0 - 1, base - 3); if (!paint) put(a, d0, base + 1); }
    if (plank && !paint && L > 90) { // a butt joint
      const a = Math.round(L * (0.2 + r() * 0.6));
      for (let d = 0; d < n - 1; d++) { put(a, d0 + d, base - 3); put(a + 1, d0 + d, base + 1); }
      for (const q of [-4, 5]) { put(a + q, d0 + Math.floor(n / 2), 0); put(a + q, d0 + Math.floor(n / 2) - 1, base + 2); }
    }
  }
}

const memo = new Map();
const cached = (key, fn) => { if (!memo.has(key)) memo.set(key, fn()); return memo.get(key); };

// ------------------------------------------------------------------------------------------ signs
const D = RAMP.dark;
/** A wooden sign, its corners cut, with a recessed field: a painted board, or a dark one ('ink'). */
export function plateArt(w, h, field = 'teal', seed = 1) {
  return cached(`plate${w}x${h}${field}${seed}`, () => {
    const W = w + 4, H = h + 6, P = new Px(W, H), S = RAMP.wood, ink = field === 'ink', F = ink ? D : RAMP[field];
    const M = mRect(W, H, 1, 1, w, h, 3);
    slab(P, M, S, { depth: 3, bands: [[0, 5], [0.72, 4]] });
    grain(P, mErode(M, 2), S, seed * 7 + w, { base: 5, knots: 0 });
    const inset = Math.max(4, Math.min(6, Math.round(h / 5)));
    const FM = mRect(W, H, 1 + inset, inset, w - inset * 2, h - inset * 2 + 1, 2);
    slab(P, FM, F, { depth: 0, bands: ink ? [[0, 2]] : [[0, 4], [0.82, 3]], inset: true });
    grain(P, mErode(FM, 2), F, seed * 13 + h, { base: ink ? 2 : 4, plank: h > 40 ? 13 : 0, paint: !ink, knots: 0.3 });
    if (!ink) wear(P, FM, F, seed * 13 + 5, { chips: Math.round(w / 26), scratches: 1 });
    if (h >= 22) for (const [x, y] of [[3, 3], [w - 5, 3], [3, h - 5], [w - 5, h - 5]]) rivet(P, x, y, RAMP.brass, S[2]);
    else for (const x of [3, w - 5]) rivet(P, x, Math.round(h / 2) - 1, RAMP.brass, S[2]);
    return P.ink().out();
  });
}

// ------------------------------------------------------------------------------------------ the panel
/** The panel: a frame of thick planks pegged at the corners, a head board in the category's paint (head texels tall), the
 *  dark planked cupboard the boxes stand in, a foot plank (foot texels). */
export function panelArt(w, h, { head = 44, foot = 40, paint = 'teal' } = {}) {
  return cached(`panel${w}x${h}x${head}x${foot}${paint}`, () => {
    const P = new Px(w, h), S = RAMP.wood, T = RAMP[paint], Br = RAMP.brass;
    const M = mRect(w, h, 1, 1, w - 4, h - 5, 4), f = 7;
    slab(P, M, S, { depth: 3, bands: [[0, 4]] });
    // the frame: two posts up the sides, rails across the top and the foot
    const post = (x) => { const Q = mRect(w, h, x, 3, f, h - 9, 1); grain(P, Q, S, 31 + x, { base: 4, up: true, knots: 0.9 }); };
    grain(P, mRect(w, h, 3, 3, w - 8, f, 0), S, 11, { base: 5, knots: 0 });
    grain(P, mRect(w, h, 1 + f, h - 5 - foot - 3, w - 4 - f * 2, foot, 0), S, 57, { base: 4, plank: Math.max(12, Math.round(foot / 4)), knots: 0.7 });
    post(3); post(w - 5 - f);
    for (const x of [2 + f, w - 6 - f]) for (let y = 4; y < h - 7; y++) P.set(x, y, S[1]);
    // the head: a painted board let into the frame
    const HM = mRect(w, h, 1 + f, 1 + f, w - 4 - f * 2, head, 2);
    slab(P, HM, T, { depth: 0, bands: [[0, 4], [0.84, 3]], inset: true });
    grain(P, mErode(HM, 2), T, 5, { base: 4, plank: Math.ceil(head / 3), paint: true, knots: 0.6 });
    wear(P, HM, T, 5, { chips: Math.round(w / 13), scratches: 6 });
    // inside: dark planks standing up
    const wy = 1 + f + head + 4, wh = h - 5 - wy - foot - 4, WM = mRect(w, h, 1 + f, wy, w - 4 - f * 2, wh, 2);
    slab(P, WM, D, { depth: 0, bands: [[0, 1], [0.03, 2]], inset: true });
    grain(P, mErode(WM, 2), D, 17, { base: 2, plank: 23, up: true, knots: 0.8 });
    // a carved batten under the head: little teeth in turn, in the paint and in bare wood
    for (let x = 1 + f + 2; x < w - f - 5; x++) { const k = Math.floor((x - f) / 4) % 2; P.set(x, wy - 4, S[6]); P.set(x, wy - 3, k ? T[5] : S[5]); P.set(x, wy - 2, k ? T[3] : S[3]); P.set(x, wy - 1, S[0]); }
    // brass nails along the rails, a wooden peg at each corner
    const along = (len, step) => { const n = Math.max(2, Math.round(len / step)); return Array.from({ length: n - 1 }, (_, i) => (i + 1) / n); };
    for (const k of along(w - 26, 40)) { const x = Math.round(9 + k * (w - 26)); rivet(P, x, 3, Br, S[2]); rivet(P, x, h - 11, Br, S[2]); }
    for (const k of along(h - 40, 44)) { const y = Math.round(14 + k * (h - 44)); for (const x of [4, w - 9]) rivet(P, x, y, Br, S[2]); }
    for (const [x, y] of [[4, 4], [w - 11, 4], [4, h - 14], [w - 11, h - 14]]) { const Q = mRect(w, h, x, y, 6, 6, 1); slab(P, Q, S, { depth: 1, bands: [[0, 6], [0.5, 5]], bevel: 1 }); P.set(x + 2, y + 2, S[3]); P.set(x + 3, y + 3, S[3]); P.set(x + 3, y + 2, S[4]); }
    return P.ink({ shadow: null }).out();
  });
}
/** A category's paddle, in its own paint, standing out of the panel's left edge; the open one is longer, brighter and in
 *  a bare honey-wood rim, and runs on into the panel. */
export function tabArt(w, h, on = false, paint = 'teal') {
  return cached(`tab${w}x${h}${on}${paint}`, () => {
    const P = new Px(w, h), S = RAMP.wood, C = RAMP[paint];
    const M = mPoly(w, h, [[5, 1], [w, 1], [w, h - 3], [5, h - 3], [1, h - 7], [1, 5]]);
    slab(P, M, S, { depth: 2, bands: on ? [[0, 6], [0.6, 5]] : [[0, 4], [0.7, 3]] });
    const I = mPoly(w, h, [[6, 4], [w - (on ? 0 : 3), 4], [w - (on ? 0 : 3), h - 6], [6, h - 6], [4, h - 8], [4, 6]]);
    slab(P, I, C, { depth: 0, bands: on ? [[0, 5]] : [[0, 3]], inset: true, bevel: 1 });
    grain(P, mErode(I, 1), C, h * 3 + paint.length, { base: on ? 5 : 3, paint: true, knots: 0 });
    wear(P, I, C, h * 3 + paint.length + (on ? 1 : 0), { chips: 2, scratches: 0 });
    return P.ink({ shadow: null }).out();
  });
}
/** What a piece's rarity is painted in (the batten over its board). */
export const BAND = { common: RAMP.wood, uncommon: RAMP.green, rare: RAMP.blue, ultra: RAMP.ember, secret: RAMP.yellow };
/** An item's box. pic: { y, h } its board; band: the rarity's batten over the board (null for none). */
export function cardArt(w, h, { state = '', band = null, pic = { y: 12, h: 60 }, paint = 'teal' } = {}) {
  return cached(`card${w}x${h}${state}${band}${pic.y},${pic.h}${paint}`, () => {
    const P = new Px(w, h), S = RAMP.wood, hot = state === 'hot', worn = state === 'worn', lock = state === 'locked', R = hot ? RAMP.yellow : lock ? D : S;
    const M = mRect(w, h, 1, 1, w - 3, h - 5, 3);
    slab(P, M, R, { depth: 3, bands: lock ? [[0, 6], [0.6, 5]] : [[0, 5], [0.7, 4]] });
    if (!hot) grain(P, mErode(M, 2), R, w + pic.y, { base: lock ? 5 : 5, knots: 0 });
    const face = mRect(w, h, 4, 4, w - 9, h - 11, 1);
    slab(P, face, worn ? RAMP[paint] : D, { depth: 0, bands: worn ? [[0, 1]] : [[0, hot ? 4 : 3]], inset: true, bevel: 1 });
    grain(P, mErode(face, 1), worn ? RAMP[paint] : D, w + h, { base: worn ? 1 : hot ? 4 : 3, plank: 11, paint: worn, knots: 0.3 });
    if (band) {
      const B = lock ? D : BAND[band] || S, BM = mRect(w, h, 5, 5, w - 11, pic.y - 5, 1);
      slab(P, BM, B, { depth: 0, bands: band === 'common' ? [[0, lock ? 5 : 4]] : [[0, 5], [0.6, 4]], bevel: 1 });
      grain(P, mErode(BM, 1), B, band.length * 5, { base: band === 'common' ? (lock ? 5 : 4) : 4, paint: band !== 'common', knots: 0 });
    }
    // the board behind the piece, in the page's paint (a locked piece's: bare dark wood), shaded under its top lip, and
    // the shelf the piece stands before
    const W = mRect(w, h, 5, pic.y, w - 11, pic.h, 1), Rw = lock ? D : RAMP[paint], b = lock ? 6 : paint === 'red' ? 6 : 5, sh = pic.y + Math.round(pic.h * 0.86);
    slab(P, W, Rw, { depth: 0, bands: [[0, b - 1], [0.045, b]], inset: true, bevel: 1 });
    grain(P, mRect(w, h, 6, pic.y + 4, w - 13, sh - pic.y - 5), Rw, w * 3 + pic.h, { base: b, plank: Math.ceil((sh - pic.y) / 4), paint: true, knots: 0.35 });
    P.rect(6, sh - 1, w - 13, 1, Rw[b - 2]); P.rect(6, sh, w - 13, 1, S[lock ? 3 : 6]); P.rect(6, sh + 1, w - 13, pic.y + pic.h - sh - 2, S[lock ? 2 : 5]); P.rect(6, pic.y + pic.h - 2, w - 13, 1, S[lock ? 1 : 3]);
    for (const [x, y] of [[2, 2], [w - 7, 2], [2, h - 9], [w - 7, h - 9]]) screw(P, x + 1, y + 1, lock ? D : RAMP.brass);
    return P.ink({ shadow: null }).out();
  });
}
/** A wooden push block, pushed in when pressed. */
export function buttonArt(w, h, kind = 'wood', pressed = false) {
  return cached(`btn${w}x${h}${kind}${pressed}`, () => {
    const P = new Px(w, h), S = RAMP.wood, bare = kind === 'wood', R = bare ? D : RAMP[kind], dy = pressed ? 2 : 0;
    const M = mRect(w, h, 1, 1 + dy, w - 3, h - 6, 3);
    slab(P, M, S, { depth: pressed ? 1 : 3, bands: [[0, 5], [0.7, 4]] });
    const I = mRect(w, h, 4, 4 + dy, w - 9, h - 12, 2);
    slab(P, I, R, { depth: 0, bands: [[0, bare ? 3 : 4]], inset: true, bevel: 1 });
    grain(P, mErode(I, 1), R, w + h, { base: bare ? 3 : 4, paint: !bare, knots: 0 });
    if (!bare) wear(P, I, R, w + h, { chips: 2, scratches: 1 });
    return P.ink({ shadow: null }).out();
  });
}
const TAG = { price: RAMP.yellow, free: RAMP.green, worn: RAMP.teal, locked: D, own: RAMP.wood, buy: RAMP.ember };
/** The tag under a piece: a painted slat on two nails. w x h. */
export function tagArt(w, h, kind = 'price') {
  return cached(`tag${w}x${h}${kind}`, () => {
    const P = new Px(w, h), R = TAG[kind] || RAMP.yellow, b = { locked: 4, own: 3, free: 3, worn: 4 }[kind] ?? 5;
    const M = mRect(w, h, 1, 1, w - 2, h - 4, 2);
    slab(P, M, R, { depth: 2, bands: [[0, b], [0.8, b - 1]], bevel: 1 });
    grain(P, mErode(M, 1), R, w + kind.length, { base: b, paint: true, knots: 0 });
    for (const x of [3, w - 5]) { const y = Math.round((h - 4) / 2); P.set(x, y, R[1]); P.set(x + 1, y, R[1]); P.set(x, y + 1, R[0]); P.set(x + 1, y + 1, R[7]); }
    return P.ink({ shadow: null }).out();
  });
}
/** The collected bar: a groove cut in a wooden rail, painted up to f. w x 11. */
export function barArt(w, f = 0, paint = 'yellow') {
  const n = Math.round(Math.max(0, Math.min(1, f)) * (w - 14));
  return cached(`bar${w}x${n}${paint}`, () => {
    const H = 11, P = new Px(w, H), S = RAMP.wood, E = RAMP[paint];
    for (let x = 6; x < w - 6; x++) [S[1], D[0], D[1], D[1], D[2], S[5]].forEach((c, j) => P.set(x, 2 + j, c));
    for (let x = 0; x < n; x++) [E[6], E[5], E[5], E[4]].forEach((c, j) => P.set(7 + x, 3 + j, (x + j) % 9 === 8 ? E[3] : c));
    for (let x = 16; x < w - 9; x += 10) P.set(x, 7, S[2]);
    for (const x0 of [1, w - 8]) { const M = mRect(w, H, x0, 1, 6, 8, 1); slab(P, M, S, { depth: 1, bands: [[0, 6], [0.5, 5]], bevel: 1 }); }
    return P.ink({ shadow: null }).out();
  });
}
/** A thin batten between sections, a brass peg at its far end. w x 5. */
export function ruleArt(w) {
  return cached(`rule${w}`, () => {
    const P = new Px(w, 5), S = RAMP.wood;
    for (let x = 0; x < w - 6; x++) { P.set(x, 1, S[x % 17 < 3 ? 6 : 5]); P.set(x, 2, S[x % 11 === 0 ? 2 : 4]); P.set(x, 3, D[0]); }
    screw(P, w - 4, 1);
    return P.out();
  });
}
/** The Back arrow, sawn out of a yellow-painted board. 17 x 15. */
export function backArt() {
  return cached('back', () => {
    const W = 17, H = 15, P = new Px(W, H);
    const M = mPoly(W, H, [[1, 6.5], [7, 0.8], [7, 4], [15, 4], [15, 9], [7, 9], [7, 12.2]]);
    slab(P, M, RAMP.yellow, { depth: 1, bands: [[0, 6], [0.45, 5], [0.7, 4]], bevel: 1 });
    return P.ink({ shadow: null }).out();
  });
}
/** The scrollbar's thumb: a turned wooden peg with three grooves. */
export function thumbArt(h) {
  return cached(`thumb${h}`, () => {
    const W = 7, P = new Px(W, h), S = RAMP.wood, M = mRect(W, h, 1, 1, 5, h - 3, 1);
    slab(P, M, S, { depth: 1, bands: [[0, 6], [0.5, 5]], bevel: 1 });
    const c = Math.round(h / 2) - 3;
    for (const y of [c, c + 2, c + 4]) P.rect(2, y, 3, 1, S[2]);
    return P.ink({ shadow: null }).out();
  });
}
/** A wooden storm shutter, h texels tall (tiles sideways, 128 wide): boards standing up, two rails across, a heavy sill. */
export function shutterArt(h) {
  return cached(`shutter${h}`, () => {
    const W = 128, P = new Px(W, h), S = RAMP.wood, all = mRect(W, h, 0, 0, W, h - 14);
    P.rect(0, 0, W, h, S[3]);
    grain(P, all, S, 77, { base: 3, plank: 16, up: true, knots: 1 });
    for (let y = 0; y < h; y++) { P.set(0, y, S[4]); P.set(W - 1, y, S[0]); }
    for (const y of [Math.round(h * 0.24), Math.round(h * 0.68), h - 14]) {
      grain(P, mRect(W, h, 0, y, W, 13), S, y, { base: 4, knots: 0 });
      P.rect(0, y, W, 1, S[6]); P.rect(0, y + 11, W, 1, S[1]); P.rect(0, y + 12, W, 2, S[0]);
      for (let x = 6; x < W; x += 32) rivet(P, x, y + 4, RAMP.brass, S[2]);
    }
    return P.out();
  });
}
