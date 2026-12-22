// The salon's ironwork, in pixel art (src/dressing/salonui.js): every piece of its UI is a hand-shaded machine part,
// painted texel by texel on a small canvas and shown at a whole number of screen pixels per texel (--u), nearest-
// neighbour. Riveted steel, brass, teal and ember enamel, with real depth (an extruded side under each slab), a two-step
// bevel lit from the top left, rivets, seams, chipped enamel, scratches, rust runs, an ink keyline and a hard shadow.
// No gradients, no glow, no pink, no purple.
//   arrowArt(dir 'l' | 'r', pressed)   the big swipe arrows: a cast arrow on a riveted bracket, its lamp lit when pressed
//   plateArt(w, h, field)              a riveted steel plate round an enamel field ('teal' | 'ember' | 'ink')
//   tagArt(w, kind)                    the status tag hung under the nameplate ('price' | 'free' | 'worn' | 'locked')
//   railArt(w, n, cw, x0)              the category pipe: saddles, brass flanges, legs, a valve body and an elbow
//   clampArt(), wheelArt()             the brass clamp on the active category; the valve's handwheel (4 frames)
//   bellArt(armed), gaugeArt()         the counter bell; the money gauge's dial (its needle: drawNeedle(canvas, v, mark))
//   ringTop(), lockArt()               the gear-and-rune ring under the chosen piece (a canvas, for a texture the
//                                      carousel lays in the room), the padlock hung on a piece you can't get yet
//   SPARK, burstSheet(), shockSheet()  the magic: sparks, the lock-in burst, the buy shock ring (frame strips:
//                                      { url, fw, fh, n })
// Everything returns { url, w, h } (data URL, texels) and is cached by its arguments.

// ------------------------------------------------------------------------------------------ palette
const INK = '#0c0e12';
export const RAMP = {
  steel: ['#11161a', '#1c242a', '#2a343c', '#3b4851', '#4f5f69', '#6a7c85', '#90a1a7', '#bccaca'],
  teal: ['#071a1a', '#0e2c2b', '#15423e', '#1d5952', '#28746a', '#3a9282', '#5cb39e', '#94d6bf'],
  brass: ['#281805', '#4a300b', '#755015', '#a37220', '#cb962e', '#e6bc4e', '#f6db86', '#fff2c0'],
  ember: ['#270904', '#521508', '#86280d', '#bc4214', '#e2661c', '#fb942f', '#ffc258', '#ffe8a0'],
  cream: ['#463c2c', '#75684c', '#a39476', '#cbbd9c', '#e3d7ba', '#f2ead2', '#fdf8ea', '#fffdf6'],
  rust: ['#341609', '#58260f', '#7c3a18', '#9c5424'],
};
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
function mEll(w, h, cx, cy, rx, ry) {
  const M = mask(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry; if (u * u + v * v <= 1) M.m[y * w + x] = 1; }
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
const mSub = (A, B) => { const C = mask(A.w, A.h); for (let i = 0; i < A.m.length; i++) C.m[i] = A.m[i] && !B.m[i] ? 1 : 0; return C; };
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
/** A dome rivet (4 x 4) with its shadow on the plate under it. */
function rivet(P, x, y, R = RAMP.steel, shade = null) {
  const pat = ['.hh.', 'hWms', 'hmsd', '.sd.'], map = { h: R[6], W: R[7], m: R[4], s: R[2], d: R[1] };
  pat.forEach((row, j) => { for (let i = 0; i < 4; i++) if (row[i] !== '.') P.set(x + i, y + j, map[row[i]]); });
  if (shade) { P.set(x + 1, y + 4, shade); P.set(x + 2, y + 4, shade); P.set(x + 4, y + 2, shade); P.set(x + 3, y + 3, shade); }
}
/** A small slotted screw head (3 x 3). */
function screw(P, x, y, R = RAMP.steel) {
  P.set(x, y, R[6]); P.set(x + 1, y, R[5]); P.set(x + 2, y, R[4]);
  P.set(x, y + 1, R[2]); P.set(x + 1, y + 1, R[1]); P.set(x + 2, y + 1, R[2]);
  P.set(x, y + 2, R[4]); P.set(x + 1, y + 2, R[3]); P.set(x + 2, y + 2, R[1]);
}
/** Use: chips knocked out of an enamel's edge (the steel under it showing), scratches, and a rust run or two. */
function wear(P, M, R, seed, { chips = 4, scratches = 3, rust = 0, metal = RAMP.steel } = {}) {
  const r = rnd(seed), B = mBox(M), inner = mErode(M, 2);
  const edge = [];
  for (let y = B.y0; y <= B.y1; y++) for (let x = B.x0; x <= B.x1; x++) if (has(M, x, y) && !has(inner, x, y)) edge.push([x, y]);
  for (let k = 0; k < chips && edge.length; k++) {
    const [x, y] = edge[Math.floor(r() * edge.length)], w = 2 + Math.floor(r() * 2), h = 1 + Math.floor(r() * 2);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (has(M, x + i, y + j)) P.set(x + i, y + j, j === 0 && i === 0 ? metal[5] : metal[3]);
    if (has(M, x, y + h)) P.set(x, y + h, R[1]);
    if (has(M, x + w, y)) P.set(x + w, y, R[1]);
  }
  for (let k = 0; k < scratches; k++) {
    const x = B.x0 + 3 + Math.floor(r() * Math.max(1, B.w - 8)), y = B.y0 + 3 + Math.floor(r() * Math.max(1, B.h - 6)), len = 2 + Math.floor(r() * 3), dir = r() < 0.5 ? 1 : -1;
    for (let i = 0; i < len; i++) if (has(inner, x + i, y + dir * Math.floor(i / 2))) P.set(x + i, y + dir * Math.floor(i / 2), R[5]);
    if (has(inner, x, y + 1)) P.set(x, y + 1, R[2]);
  }
  for (let k = 0; k < rust; k++) {
    const x = B.x0 + 2 + Math.floor(r() * Math.max(1, B.w - 4)), y = B.y1 - 1 - Math.floor(r() * 3), len = 2 + Math.floor(r() * 3);
    for (let i = 0; i < len; i++) if (has(M, x, y - i)) P.set(x, y - i, RAMP.rust[i === 0 ? 1 : 2]);
  }
}

const memo = new Map();
const cached = (key, fn) => { if (!memo.has(key)) memo.set(key, fn()); return memo.get(key); };

// ------------------------------------------------------------------------------------------ the swipe arrows
/** A cast arrow (teal enamel in a brass rim, an engraved chevron, two brass rivets) on a riveted steel bracket with a
 *  pilot lamp. Pressed, the arrow is pushed in (its side all but gone) and the lamp glows ember. 56 x 62. */
export function arrowArt(dir = 'l', pressed = false) {
  return cached(`arrow${dir}${pressed}`, () => {
    const W = 56, H = 62, P = new Px(W, H), fx = (x) => (dir === 'l' ? x : W - x);
    const S = RAMP.steel, T = RAMP.teal, Br = RAMP.brass;
    // the bracket
    const bx = dir === 'l' ? 21 : W - 21 - 29, BM = mRect(W, H, bx, 6, 29, 48, 4);
    slab(P, BM, S, { depth: 3, bands: [[0, 4], [0.28, 3], [0.82, 2]] });
    // (a seam across it, a slot cast in it)
    for (let x = bx + 2; x < bx + 27; x++) { if (has(BM, x, 13)) P.set(x, 13, S[1]); if (has(BM, x, 14)) P.set(x, 14, S[5]); }
    for (const [x, y] of [[bx + 3, 8], [bx + 22, 8], [bx + 3, 47], [bx + 22, 47]]) rivet(P, x, y, S, S[1]);
    wear(P, BM, S, dir === 'l' ? 11 : 12, { chips: 0, scratches: 4, rust: 2 });
    // the lamp: a steel bezel, its lens dark, or lit
    const lx = dir === 'l' ? bx + 20 : bx + 5, ly = 40;
    const L = pressed ? [RAMP.ember[7], RAMP.ember[6], RAMP.ember[5], RAMP.ember[4]] : [RAMP.ember[3], RAMP.ember[2], RAMP.ember[1], RAMP.ember[1]];
    P.rect(lx - 1, ly - 1, 6, 6, S[1]); P.rect(lx - 1, ly - 1, 6, 1, S[5]); P.rect(lx - 1, ly - 1, 1, 6, S[5]);
    ['.ab.', 'abcc', 'bccd', '.cd.'].forEach((row, j) => { for (let i = 0; i < 4; i++) if (row[i] !== '.') P.set(lx + i, ly + j, L['abcd'.indexOf(row[i])]); });
    // the arrow: pushed in when pressed (less side, its face lower)
    const dy = pressed ? 3 : 0, dx = pressed ? (dir === 'l' ? 1 : -1) : 0, depth = pressed ? 1 : 4;
    const pts = [[2, 30], [26, 6], [26, 19], [47, 19], [47, 41], [26, 41], [26, 54]].map(([x, y]) => [fx(x) + dx, y + dy]);
    const AM = mPoly(W, H, pts);
    slab(P, AM, Br, { depth, bands: [[0, 5], [0.4, 4], [0.8, 3]], side: Br });
    const IN = mErode(AM, 3);
    slab(P, IN, T, { depth: 0, bands: [[0, 4], [0.35, 3], [0.75, 3]], inset: true });
    // the engraved chevron inside the head
    const ex = (x) => fx(x) + dx;
    for (let i = 0; i <= 9; i++) {
      P.set(ex(13 + i), 30 + dy - i, T[1]); P.set(ex(13 + i), 31 + dy - i, T[6]);
      P.set(ex(13 + i), 30 + dy + i, T[1]); P.set(ex(13 + i), 31 + dy + i, T[6]);
    }
    rivet(P, ex(dir === 'l' ? 37 : 40), 23 + dy, Br, T[1]);
    rivet(P, ex(dir === 'l' ? 37 : 40), 33 + dy, Br, T[1]);
    wear(P, IN, T, dir === 'l' ? 21 : 22, { chips: 5, scratches: 2, metal: Br });
    return P.ink().out();
  });
}

// ------------------------------------------------------------------------------------------ plates
const FIELD = { teal: RAMP.teal, ember: RAMP.ember, ink: RAMP.steel };
/** A riveted steel plate, chamfered, with a recessed enamel field (teal, ember, or a black counter window). */
export function plateArt(w, h, field = 'teal', seed = 1) {
  return cached(`plate${w}x${h}${field}${seed}`, () => {
    const W = w + 4, H = h + 6, P = new Px(W, H), S = RAMP.steel, F = FIELD[field];
    const M = mRect(W, H, 1, 1, w, h, 3);
    slab(P, M, S, { depth: 3, bands: [[0, 5], [0.3, 4], [0.75, 3]] });
    wear(P, M, S, seed * 7 + 3, { chips: 0, scratches: Math.round(w / 30), rust: Math.max(1, Math.round(w / 60)) });
    const inset = Math.max(4, Math.min(6, Math.round(h / 5)));
    const FM = mRect(W, H, 1 + inset, 1 + inset - 1, w - inset * 2, h - inset * 2 + 1, 2);
    if (field === 'ink') slab(P, FM, ['#06080a', '#0b0e11', '#10151a', '#151b21', '#1a2229', '#202a32', '#2c3943', '#3a4a55'], { depth: 0, bands: [[0, 2], [0.5, 3]], inset: true });
    else {
      slab(P, FM, F, { depth: 0, bands: [[0, 4], [0.3, 3], [0.8, 2]], inset: true });
      wear(P, FM, F, seed * 13 + 5, { chips: Math.round(w / 22), scratches: Math.round(w / 40) });
    }
    // rivets in the frame's corners (when it's tall enough), else a pair at the ends
    if (h >= 22) for (const [x, y] of [[3, 3], [w - 5, 3], [3, h - 5], [w - 5, h - 5]]) rivet(P, x, y, S, S[2]);
    else for (const x of [3, w - 5]) rivet(P, x, Math.round(h / 2) - 1, S, S[2]);
    return P.ink().out();
  });
}
const TAG = { price: RAMP.brass, free: RAMP.teal, worn: RAMP.steel, locked: RAMP.ember };
/** The status tag hung from the nameplate on two little chains: brass (a price), teal (free), steel (worn), ember
 *  (locked, a padlock stamped at its left). w x 22 (the chains are the top 6). */
export function tagArt(w, kind = 'price') {
  return cached(`tag${w}${kind}`, () => {
    const W = w + 4, H = 24, P = new Px(W, H), R = TAG[kind] || RAMP.brass, S = RAMP.steel;
    // the chains: two links each
    for (const x of [6, w - 5]) { P.set(x, 0, S[5]); P.set(x, 1, S[3]); P.set(x - 1, 2, S[5]); P.set(x + 1, 2, S[2]); P.set(x, 3, S[4]); P.set(x, 4, S[5]); P.set(x - 1, 5, S[4]); P.set(x + 1, 5, S[2]); }
    const M = mRect(W, H, 1, 6, w, 15, 3);
    slab(P, M, R, { depth: 2, bands: [[0, 5], [0.35, 4], [0.8, 3]] });
    for (const x of [5, w - 6]) { P.set(x, 8, R[1]); P.set(x + 1, 8, R[1]); P.set(x, 9, R[1]); P.set(x + 1, 9, R[2]); } // the holes the chains go through
    wear(P, M, R, w + kind.length, { chips: kind === 'price' ? 0 : 2, scratches: 2, metal: S });
    if (kind === 'locked') {
      // a padlock stamped in, at the left
      const x = 9, y = 10;
      ['.kkk.', 'k...k', 'k...k', 'kkkkk', 'kk.kk', 'kk.kk', 'kkkkk'].forEach((row, j) => { for (let i = 0; i < 5; i++) if (row[i] === 'k') P.set(x + i, y + j - 1, j < 3 ? R[1] : R[0]); });
    }
    if (kind === 'worn') {
      // a tick punched in, at the left
      [[9, 13], [10, 14], [11, 15], [12, 14], [13, 13], [14, 12], [15, 11]].forEach(([x, y]) => { P.set(x, y, RAMP.teal[6]); P.set(x, y + 1, RAMP.teal[2]); });
    }
    return P.ink({ shadow: [1, 2] }).out();
  });
}

// ------------------------------------------------------------------------------------------ the category pipe
const PIPE = (S) => [INK, S[7], S[6], S[5], S[4], S[4], S[3], S[3], S[2], S[1], INK]; // its rows, top to bottom
/** The pipe the categories sit on: a steel pipe (rows 23..33), a saddle on two posts for each of n slots cw wide from
 *  x0, brass flanges with steel bolts between them, a leg to the floor every other one, a brass valve body at the left
 *  end and an elbow turning down at the right. w x 44. */
export function railArt(w, n, cw, x0) {
  return cached(`rail${w}x${n}x${cw}x${x0}`, () => {
    const H = 44, P = new Px(w, H), S = RAMP.steel, Br = RAMP.brass, r = rnd(n * 31 + cw);
    const top = 23, rows = PIPE(S), xEnd = w - 10;
    // the legs first (behind the pipe): straps down to the floor
    for (let i = 0; i <= n; i += 2) {
      const x = x0 + i * cw - 2, M = mRect(w, H, x, top + 6, 5, H - top - 8, 0);
      slab(P, M, S, { depth: 0, bands: [[0, 3], [0.5, 2]], bevel: 1 });
      const F = mRect(w, H, x - 2, H - 5, 9, 3, 1);
      slab(P, F, S, { depth: 1, bands: [[0, 4]], bevel: 1 });
    }
    // the pipe
    for (let x = x0 - 4; x < xEnd; x++) rows.forEach((c, j) => P.set(x, top - 1 + j, c));
    // (scratches and rust spots along it)
    for (let k = 0; k < Math.round(w / 40); k++) { const x = x0 + Math.floor(r() * (xEnd - x0 - 6)); P.set(x, top + 3, S[6]); P.set(x + 1, top + 3, S[6]); P.set(x + 2, top + 4, S[5]); }
    for (let k = 0; k < Math.round(w / 70); k++) { const x = x0 + Math.floor(r() * (xEnd - x0 - 6)); P.set(x, top + 8, RAMP.rust[2]); P.set(x + 1, top + 8, RAMP.rust[1]); P.set(x, top + 7, RAMP.rust[3]); }
    // the saddles: a plate on two posts over the pipe
    for (let i = 0; i < n; i++) {
      const cx = x0 + i * cw + Math.floor(cw / 2), hw = Math.min(11, Math.floor(cw / 2) - 3);
      for (const px of [cx - hw + 3, cx + hw - 4]) { P.rect(px, 20, 2, 3, S[3]); P.set(px, 20, S[5]); P.set(px + 1, 22, S[1]); }
      const M = mRect(w, H, cx - hw, 17, hw * 2, 4, 1);
      slab(P, M, S, { depth: 1, bands: [[0, 5], [0.5, 4]], bevel: 1 });
    }
    // the flanges between them: brass, two bolts each
    for (let i = 1; i < n; i++) {
      const x = x0 + i * cw - 3, M = mRect(w, H, x, top - 4, 6, 19, 1);
      slab(P, M, Br, { depth: 1, bands: [[0, 5], [0.3, 4], [0.75, 3]], bevel: 1 });
      screw(P, x + 2, top - 2, S); screw(P, x + 2, top + 9, S);
      if (r() < 0.5) { P.set(x + 3, top + 13, RAMP.rust[2]); P.set(x + 3, top + 14, RAMP.rust[1]); }
    }
    // the valve body at the left end (the handwheel goes over it)
    { const M = mRect(w, H, 0, top - 6, x0 - 2, 23, 3); slab(P, M, Br, { depth: 2, bands: [[0, 5], [0.3, 4], [0.7, 3]] }); for (const y of [top - 4, top + 12]) screw(P, 2, y, S); }
    // the elbow at the right end, turning down to the floor
    {
      const M = mRect(w, H, xEnd - 1, top - 1, 11, 11, 0), D = mRect(w, H, xEnd, top + 6, 10, H - top - 6, 0);
      for (let y = top - 1; y < H; y++) for (let x = xEnd - 1; x < w; x++) {
        if (!has(M, x, y) && !has(D, x, y)) continue;
        const k = x - (xEnd - 1);
        const c = y < top + 2 && x < w - 2 ? rows[Math.max(0, Math.min(10, y - top + 1))] : [INK, S[6], S[5], S[4], S[4], S[3], S[3], S[2], S[1], S[1], INK][Math.min(10, k)];
        P.set(x, y, c);
      }
      const F = mRect(w, H, xEnd - 2, top - 3, 4, 15, 1);
      slab(P, F, Br, { depth: 0, bands: [[0, 5], [0.5, 4]], bevel: 1 });
    }
    return P.ink({ shadow: [0, 2], alpha: 90 }).out();
  });
}
/** The brass C-clamp that marks the active category: its jaws on the pipe, its screw under it, an ember T-handle.
 *  24 x 26; row 0 lines up with the rail's row 18. */
export function clampArt() {
  return cached('clamp', () => {
    const W = 24, H = 26, P = new Px(W, H), Br = RAMP.brass, S = RAMP.steel, E = RAMP.ember;
    const spine = mRect(W, H, 18, 2, 4, 19, 1), topJ = mRect(W, H, 3, 2, 19, 3, 1), botJ = mRect(W, H, 7, 18, 15, 3, 1);
    for (const M of [spine, topJ, botJ]) slab(P, M, Br, { depth: 1, bands: [[0, 5], [0.5, 4]], bevel: 1 });
    // the screw: threads up to the pipe
    for (let y = 15; y < 24; y++) { P.set(10, y, y % 2 ? S[5] : S[3]); P.set(11, y, y % 2 ? S[4] : S[2]); P.set(12, y, S[1]); }
    P.rect(9, 15, 5, 1, S[6]);
    // the T-handle
    const T = mRect(W, H, 4, 22, 15, 2, 0);
    slab(P, T, E, { depth: 1, bands: [[0, 5], [0.5, 3]], bevel: 1 });
    P.set(4, 22, Br[6]); P.set(18, 22, Br[4]);
    rivet(P, 18, 7, Br, Br[1]);
    return P.ink({ shadow: [1, 2] }).out();
  });
}
export const WHEEL_FRAMES = 4;
/** The valve's handwheel, face on: an ember-painted rim on five spokes, a steel hub. 4 frames of 24 x 24 (a fifth of a
 *  turn between them, so it loops). */
export function wheelArt() {
  return cached('wheel', () => {
    const S = 24, N = WHEEL_FRAMES, P = new Px(S * N, S), E = RAMP.ember, St = RAMP.steel, c = 11.5;
    for (let f = 0; f < N; f++) {
      const ph = (f / N) * ((Math.PI * 2) / 5), ox = f * S;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const dx = x + 0.5 - c - 0.5, dy = y + 0.5 - c - 0.5, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
        const lit = (-dx - dy) / Math.max(1, r); // top left
        let col = null;
        if (r <= 10.5 && r > 7.6) col = E[lit > 0.55 ? 6 : lit > 0.1 ? 5 : lit > -0.45 ? 4 : 3];
        else if (r <= 3.2) col = St[r < 1.5 ? 6 : lit > 0 ? 5 : 3];
        else if (r <= 7.6) {
          const sp = (((a - ph) % ((Math.PI * 2) / 5)) + (Math.PI * 2) / 5) % ((Math.PI * 2) / 5), off = Math.min(sp, (Math.PI * 2) / 5 - sp) * r;
          if (off < 1.1) col = E[off < 0.5 ? 4 : 3];
        }
        if (col) P.set(ox + x, y, col);
      }
    }
    // (an ink keyline per frame)
    const out = new Px(S * N, S);
    out.d.set(P.d);
    out.ink({ shadow: null });
    return { ...out.out(), fw: S, fh: S, n: N };
  });
}

// ------------------------------------------------------------------------------------------ the till
/** The counter bell: a brass dome (lit from the top left, a hard streak of light, a darker rim), its steel plunger and
 *  knob, on a riveted steel base with a pilot lamp (lit ember when the bell is armed). 46 x 44. */
export function bellArt(armed = false) {
  return cached(`bell${armed}`, () => {
    const W = 46, H = 44, P = new Px(W, H), Br = RAMP.brass, S = RAMP.steel;
    // the base
    const BM = mRect(W, H, 2, 30, 41, 9, 2);
    slab(P, BM, S, { depth: 2, bands: [[0, 5], [0.4, 4], [0.8, 3]] });
    rivet(P, 5, 32, S, S[2]); rivet(P, 36, 32, S, S[2]);
    const L = armed ? [RAMP.ember[7], RAMP.ember[6], RAMP.ember[5]] : [RAMP.ember[3], RAMP.ember[2], RAMP.ember[1]];
    P.rect(20, 33, 4, 3, L[1]); P.set(20, 33, L[0]); P.set(23, 35, L[2]); P.set(21, 33, L[0]);
    // the dome
    const cx = 22.5, cy = 30.5, rx = 15.5, ry = 17;
    for (let y = 12; y <= 30; y++) for (let x = 6; x <= 39; x++) {
      const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
      if (nx * nx + ny * ny > 1) continue;
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)), l = -0.55 * nx - 0.6 * ny + 0.58 * nz;
      let c = l > 0.86 ? 6 : l > 0.66 ? 5 : l > 0.42 ? 4 : l > 0.18 ? 3 : 2;
      if (nx > -0.62 && nx < -0.44 && ny < -0.25 && ny > -0.92) c = 7; // the streak of light
      if (y >= 28) c = y === 28 ? 5 : 2; // the rim
      P.set(x, y, Br[c]);
    }
    for (let x = 7; x <= 38; x++) P.set(x, 29, Br[3]);
    // the plunger and its knob
    P.rect(21, 9, 3, 5, S[4]); P.set(21, 9, S[6]); P.set(23, 12, S[2]);
    const K = mEll(W, H, 22.5, 8, 4.5, 2.6);
    slab(P, K, S, { depth: 1, bands: [[0, 6], [0.5, 4]], bevel: 1 });
    return P.ink().out();
  });
}
/** The money gauge's dial: a brass bezel with four screws, a cream face, ticks round 270 degrees (an ember band at the
 *  low end, teal at the high), a hard glint on the glass. 52 x 52; the needle is drawn by drawNeedle(). */
export const GAUGE = 52;
const gaugeAng = (v) => ((225 - 270 * Math.max(0, Math.min(1, v))) * Math.PI) / 180;
export function gaugeArt() {
  return cached('gauge', () => {
    const W = GAUGE, P = new Px(W, W), Br = RAMP.brass, C = RAMP.cream, c = W / 2;
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const dx = x + 0.5 - c, dy = y + 0.5 - c, r = Math.hypot(dx, dy), lit = (-dx - dy) / Math.max(1, r);
      if (r > 24.6) continue;
      if (r > 21.4) P.set(x, y, Br[r > 23.6 ? (lit > 0.3 ? 5 : lit > -0.3 ? 4 : 2) : lit > 0.4 ? 6 : lit > -0.2 ? 4 : 3]);
      else if (r > 20.4) P.set(x, y, Br[lit > 0 ? 1 : 3]); // (the bezel's inner lip: in shadow at the top left)
      else P.set(x, y, C[r > 17 && lit < -0.45 ? 4 : 5]);
    }
    // the zones and the ticks
    for (let k = 0; k <= 200; k++) {
      const v = k / 200, a = gaugeAng(v), cs = Math.cos(a), sn = -Math.sin(a);
      if (v < 0.18) for (const r of [18.2, 19.1]) P.set(c - 0.5 + cs * r, c - 0.5 + sn * r, RAMP.ember[4]);
      if (v > 0.82) for (const r of [18.2, 19.1]) P.set(c - 0.5 + cs * r, c - 0.5 + sn * r, RAMP.teal[4]);
    }
    for (let k = 0; k <= 20; k++) {
      const a = gaugeAng(k / 20), cs = Math.cos(a), sn = -Math.sin(a), major = k % 5 === 0;
      for (let r = major ? 13.5 : 16; r <= 19.5; r += 0.5) P.set(c - 0.5 + cs * r, c - 0.5 + sn * r, major ? INK : C[1]);
    }
    // the glint on the glass (top left), the screws in the bezel
    for (let k = 0; k <= 14; k++) { const a = ((118 + k * 2.2) * Math.PI) / 180; P.set(c - 0.5 + Math.cos(a) * 15.5, c - 0.5 - Math.sin(a) * 15.5, C[7]); }
    for (const d of [45, 135, 225, 315]) { const a = (d * Math.PI) / 180; screw(P, Math.round(c - 1.5 + Math.cos(a) * 23), Math.round(c - 1.5 - Math.sin(a) * 23), RAMP.steel); }
    return P.ink({ shadow: [2, 2] }).out();
  });
}
/** Draw the gauge's needle on its own canvas (GAUGE x GAUGE): money v (0..1 round the dial), and a marker at a price
 *  (teal if you can pay it, ember if not; null for none). */
export function drawNeedle(cvs, v, mark = null, ok = true) {
  const W = GAUGE, P = new Px(W, W), c = W / 2 - 0.5, a = gaugeAng(v), cs = Math.cos(a), sn = -Math.sin(a), E = RAMP.ember, S = RAMP.steel, Br = RAMP.brass;
  if (mark != null) {
    const m = gaugeAng(mark), mc = Math.cos(m), ms = -Math.sin(m), col = ok ? RAMP.teal : E;
    for (let r = 14; r <= 19; r++) for (let o = -1; o <= 1; o++) if (r > 16 || o === 0) P.set(c + mc * r - ms * o * (r > 16 ? 1 : 0), c + ms * r + mc * o * (r > 16 ? 1 : 0), col[r > 17 ? 5 : 3]);
  }
  // the needle: two texels wide, lit on one side; its tail in steel
  for (let r = -5; r <= 17; r += 0.5) {
    const x = c + cs * r, y = c + sn * r, tail = r < 0;
    P.set(x, y, tail ? S[4] : E[r > 13 ? 6 : 4]);
    P.set(x - sn * 0.9, y + cs * 0.9, tail ? S[2] : E[2]);
  }
  const hub = mEll(W, W, W / 2, W / 2, 3.2, 3.2);
  slab(P, hub, Br, { depth: 0, bands: [[0, 5], [0.5, 3]], bevel: 1 });
  P.ink({ shadow: [1, 1], alpha: 90 });
  cvs.width = W; cvs.height = W;
  cvs.getContext('2d').putImageData(new ImageData(P.d, W, W), 0, 0);
}

/** A brass padlock hung on a piece you can't get yet: a steel shackle, a keyhole. 13 x 16. */
export function lockArt() {
  return cached('lock', () => {
    const W = 13, H = 16, P = new Px(W, H), Br = RAMP.brass, S = RAMP.steel;
    for (let y = 1; y <= 7; y++) for (let x = 2; x <= 10; x++) {
      const dx = x - 6, dy = y - 6, r = Math.hypot(dx, dy);
      if (y <= 6 ? r >= 2.6 && r <= 4.4 : (x <= 3 || x >= 9)) P.set(x, y, x < 6 ? S[6] : x > 6 ? S[3] : S[5]);
    }
    const B = mRect(W, H, 1, 7, 11, 8, 1);
    slab(P, B, Br, { depth: 1, bands: [[0, 5], [0.4, 4], [0.8, 3]], bevel: 1 });
    P.set(6, 9, Br[0]); P.set(6, 10, Br[0]); P.set(5, 11, Br[0]); P.set(6, 11, Br[0]); P.set(7, 11, Br[0]); P.set(7, 9, Br[2]);
    return P.ink({ shadow: [1, 1] }).out();
  });
}

// ------------------------------------------------------------------------------------------ the magic
const RUNES = [['x.x', '.x.', 'x.x', '.x.', 'xxx'], ['xxx', 'x..', 'xx.', 'x..', 'xxx'], ['.x.', 'xxx', '.x.', 'x.x', 'x.x'], ['x..', 'xxx', '..x', 'xxx', '..x'], ['xxx', 'x.x', '.x.', 'x.x', 'xxx'], ['.xx', 'x..', '.x.', '..x', 'xx.']];
/** The ring that turns under the chosen piece, seen from straight above (the carousel lays it in the room, tipped toward
 *  the camera): a brass gear with 40 teeth, a riveted band, a ring of teal runes, a thin teal ring inside, the middle
 *  open. A 128 x 128 canvas, for a nearest-filtered texture. */
export function ringTop() {
  return cached('ringTop', () => {
    const S = 128, P = new Px(S, S), Br = RAMP.brass, T = RAMP.teal, c = S / 2, teeth = 40, runes = 12;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = x + 0.5 - c, dy = y + 0.5 - c, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx), lit = (-dx - dy) / Math.max(1, r);
      const tooth = ((((a * teeth) / (Math.PI * 2)) % 1) + 1) % 1 < 0.46;
      let col = null;
      if (r > 58 && r <= 62.5 && tooth) col = Br[r > 61.4 ? 3 : lit > 0.3 ? 5 : 4];
      else if (r > 49 && r <= 58) col = Br[r > 56.8 ? 2 : r < 50.2 ? 6 : lit > 0.45 ? 6 : lit > -0.35 ? 5 : 4];
      else if (r > 34 && r <= 49) {
        // (a rune a cell, gaps between: 5 rows of 2.2 texels, 3 columns of 2.6 texels, read outward)
        const cells = runes, k = Math.round((a / (Math.PI * 2)) * cells), da = a - (k * Math.PI * 2) / cells, s2 = (da * r) / 2.6, row = Math.floor((47 - r) / 2.2);
        const gl = RUNES[((k % RUNES.length) + RUNES.length) % RUNES.length], col5 = Math.floor(s2 + 1.5);
        if (r > 47.6 || r < 35.4) col = T[r > 47.6 ? 4 : 2];
        else if (Math.abs(s2) < 1.5 && row >= 0 && row < 5 && gl[row]?.[col5] === 'x') col = T[7];
        else col = T[r > 45.5 || r < 37 ? 2 : 1];
      } else if (r > 29 && r <= 31.5) col = T[5];
      if (col) P.set(x, y, col);
    }
    // rivets round the band
    for (let k = 0; k < 20; k++) { const a = (k / 20) * Math.PI * 2 + 0.08; const x = Math.round(c + Math.cos(a) * 53.5) - 1, y = Math.round(c + Math.sin(a) * 53.5) - 1; P.set(x, y, Br[7]); P.set(x + 1, y, Br[5]); P.set(x, y + 1, Br[5]); P.set(x + 1, y + 1, Br[2]); }
    P.ink({ shadow: null });
    return P.canvas();
  });
}
export const SPARK_FRAMES = 4;
/** A spark: a plus with a hot core that shrinks to a point (4 frames of 7 x 7), in ember, teal or brass. */
export const SPARK = {};
for (const k of ['ember', 'teal', 'brass']) {
  Object.defineProperty(SPARK, k, {
    enumerable: true,
    get: () => cached(`spark${k}`, () => {
      const R = RAMP[k], P = new Px(7 * SPARK_FRAMES, 7);
      const F = [[[0, 0, 7], [1, 0, 5], [-1, 0, 5], [0, 1, 5], [0, -1, 5], [2, 0, 3], [-2, 0, 3], [0, 2, 3], [0, -2, 3]], [[0, 0, 6], [1, 0, 4], [-1, 0, 4], [0, 1, 4], [0, -1, 4]], [[0, 0, 5], [1, 0, 3], [0, 1, 3], [1, 1, 3]], [[0, 0, 4]]];
      F.forEach((px, f) => { for (const [x, y, c] of px) P.set(f * 7 + 3 + x, 3 + y, R[c]); });
      return { ...P.out(), fw: 7, fh: 7, n: SPARK_FRAMES };
    }),
  });
}
export const BURST_FRAMES = 7;
/** The lock-in burst: a star, eight rays shooting out with a teal ring, the rays breaking into dashes, then dots.
 *  7 frames of 64 x 64, keylined. */
export function burstSheet() {
  return cached('burst', () => {
    const S = 64, N = BURST_FRAMES, Br = RAMP.brass, E = RAMP.ember, T = RAMP.teal, out = new Px(S * N, S);
    const frames = [
      { rays: [[0, 5, Br[7]]], diag: [[0, 3, Br[6]]] },
      { rays: [[2, 11, Br[6]], [11, 13, E[5]]], diag: [[2, 7, Br[5]]], ring: [9, T[6]] },
      { rays: [[6, 18, Br[6]], [18, 21, E[5]]], diag: [[5, 13, Br[5]], [13, 15, E[4]]], ring: [13, T[6], 2] },
      { rays: [[13, 19, Br[5]], [22, 26, E[5]]], diag: [[10, 15, Br[4]], [17, 19, E[4]]], ring: [18, T[5], 3] },
      { rays: [[20, 23, E[5]], [26, 28, E[4]]], diag: [[16, 18, E[4]]], ring: [22, T[4], 4] },
      { dots: [[27, E[4]], [21, T[5]]] },
      { dots: [[29, T[4]]] },
    ];
    frames.forEach((F, f) => {
      const P = new Px(S, S), c = 31.5;
      for (const [r0, r1, col] of F.rays || []) for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2; for (let r = r0; r <= r1; r++) { P.set(c + Math.cos(a) * r, c + Math.sin(a) * r, col); P.set(c + Math.cos(a) * r + Math.abs(Math.sin(a)), c + Math.sin(a) * r + Math.abs(Math.cos(a)), col); } }
      for (const [r0, r1, col] of F.diag || []) for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + (k * Math.PI) / 2; for (let r = r0; r <= r1; r++) P.set(c + Math.cos(a) * r, c + Math.sin(a) * r, col); }
      if (F.ring) { const [rr, col, gap = 0] = F.ring; for (let k = 0; k < 96; k++) { if (gap && k % 8 < gap) continue; const a = (k / 96) * Math.PI * 2; P.set(c + Math.cos(a) * rr, c + Math.sin(a) * rr, col); } }
      for (const [rr, col] of F.dots || []) for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + (rr % 2) * 0.39; P.set(c + Math.cos(a) * rr, c + Math.sin(a) * rr, col); P.set(c + Math.cos(a) * rr + 1, c + Math.sin(a) * rr, col); }
      P.ink({ shadow: null });
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4; if (P.d[i + 3]) out.d.set(P.d.subarray(i, i + 4), (y * S * N + f * S + x) * 4); }
    });
    return { ...out.out(), fw: S, fh: S, n: N };
  });
}
export const SHOCK_FRAMES = 7;
/** The bought hit: a thick brass shock ring racing out, going ember as it thins and breaks up, sixteen rays inside it.
 *  7 frames of 112 x 112, keylined. */
export function shockSheet() {
  return cached('shock', () => {
    const S = 112, N = SHOCK_FRAMES, Br = RAMP.brass, E = RAMP.ember, out = new Px(S * N, S);
    const F = [[10, 3, Br[7], 0], [20, 4, Br[6], 0], [31, 4, Br[5], 0], [40, 3, E[5], 2], [47, 2, E[4], 3], [51, 2, E[3], 5], [53, 1, E[2], 6]];
    F.forEach(([R, t, col, gap], f) => {
      const P = new Px(S, S), c = 55.5;
      for (let k = 0; k < 160; k++) {
        if (gap && k % 10 < gap) continue;
        const a = (k / 160) * Math.PI * 2;
        for (let d = 0; d < t; d++) P.set(c + Math.cos(a) * (R - d), c + Math.sin(a) * (R - d), d === 0 ? col : Br[4]);
      }
      if (f < 4) for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2 + 0.1, r0 = R * 0.45, r1 = R * 0.8; for (let r = r0; r <= r1; r++) P.set(c + Math.cos(a) * r, c + Math.sin(a) * r, k % 2 ? E[5] : Br[6]); }
      P.ink({ shadow: null });
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4; if (P.d[i + 3]) out.d.set(P.d.subarray(i, i + 4), (y * S * N + f * S + x) * 4); }
    });
    return { ...out.out(), fw: S, fh: S, n: N };
  });
}
