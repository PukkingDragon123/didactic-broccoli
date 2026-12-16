// Kaburagi's pixel-art kit (src/dressing): the hand-pixelled bits the salon's 3D things sit on and fly through. The icons
// themselves are real 3D models turning live (src/dressing/previews.js: the scissors, the dye bottles, the bell, the tin
// tag, the steamer, the sign, the tape measure, the pieces); what's drawn here is what holds them and the fx: die-cut
// enamel cards in the shape of what hangs in them (a shirt, trousers, a hat, specs, a shoe, a bag, a luggage tag),
// beech clothes pegs, the cotton line, the barber's trolley tray the categories stand on, the dye trolley's chrome
// frame and its trays, the steel tape, the Stand's glove (open and closed) and its starry sleeve, the puff burst, a dye
// drop, a padlock, a brass star (the wig turntable is a real 3D model, tokoya_turntable). Drawn texel by texel on small
// canvases, handed to CSS as images and shown at a whole number of screen pixels per texel (--u), nearest-neighbour.
// Hard bevels (light from the top left), ink keylines, painted chips. No gradients, no glows, no pink, no purple.
//   card(shape, state) -> { url, w, h, box }   rope(ctx, pts)   tray(w, h, cells) -> url   trolley(w, h, tiers) -> { url, shelves }
//   drop(hex) -> url   installPixUI(root): the fixed ones as custom properties (--kb-*)

export const PAL = {
  k: '#141620', K: '#262a36', // ink
  c0: '#1e242c', c1: '#3a4450', c2: '#66727e', c3: '#9aa8b2', c4: '#ccd6dc', c5: '#eef4f6', // chrome
  h0: '#5a3a1a', h1: '#8a5e30', h2: '#b08048', h3: '#cca064', h4: '#e0bc84', h5: '#f2d8a8', // beech
  e0: '#7a6a4c', e1: '#b8a47a', e2: '#e0d2ae', e3: '#f4ecd4', e4: '#fffaec', // cream enamel
  j0: '#0c3430', j1: '#17564c', j2: '#25796a', j3: '#46a48c', j4: '#8ed2bc', // jade enamel
  n0: '#0c1426', n1: '#18284a', n2: '#263e6c', n3: '#3e5e98', n4: '#7894c8', // navy enamel
  b0: '#3e2a0c', b1: '#6e4e18', b2: '#a07a26', b3: '#d4aa40', b4: '#f6dc84', // brass
  r0: '#3a0c0c', r1: '#6e1a16', r2: '#a02a22', r3: '#cc4430', r4: '#ec7a58', // red lacquer
  g0: '#2e3c46', g1: '#4e6472', g2: '#7a94a2', g3: '#a8c0cc', g4: '#d6e8ee', // glass
  y0: '#5a4408', y1: '#9a7612', y2: '#c89e22', y3: '#e8c440', y4: '#f8e488', // steel tape
  s0: '#8a6e5e', s1: '#c4a48e', s2: '#e2c8b0', s3: '#f2dcc6', s4: '#fff0e0', // the Stand's porcelain glove
};
const ENAMEL = {
  cream: ['e0', 'e1', 'e2', 'e3', 'e4'], jade: ['j0', 'j1', 'j2', 'j3', 'j4'], navy: ['n0', 'n1', 'n2', 'n3', 'n4'],
  brass: ['b0', 'b1', 'b2', 'b3', 'b4'], red: ['r0', 'r1', 'r2', 'r3', 'r4'], steel: ['c0', 'c1', 'c2', 'c3', 'c4'],
};
/** The rim a card wears for its state: yours (jade), worn (brass), for sale (red), not yet yours (steel), free (navy). */
export const RIM = { free: 'navy', owned: 'jade', worn: 'brass', shop: 'red', locked: 'steel' };
const col = (c) => PAL[c] || c;
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
const url = (c) => c.toDataURL('image/png');

/** A texel grid with an inside mask (shapes are unions of rects, ovals, polygons; v = 0 cuts). */
class Mask {
  constructor(w, h) { this.w = w; this.h = h; this.m = new Uint8Array(w * h); }
  set(x, y, v = 1) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.m[y * this.w + x] = v; }
  at(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.m[y * this.w + x] : 0; }
  rect(x, y, w, h, v = 1) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, v); return this; }
  oval(cx, cy, rx, ry, v = 1) {
    for (let j = Math.floor(cy - ry); j <= Math.ceil(cy + ry); j++) for (let i = Math.floor(cx - rx); i <= Math.ceil(cx + rx); i++) {
      const dx = (i + 0.5 - cx) / rx, dy = (j + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) this.set(i, j, v);
    }
    return this;
  }
  rrect(x, y, w, h, r, v = 1) {
    this.rect(x + r, y, w - 2 * r, h, v); this.rect(x, y + r, w, h - 2 * r, v);
    for (const [cx, cy] of [[x + r, y + r], [x + w - r, y + r], [x + r, y + h - r], [x + w - r, y + h - r]]) this.oval(cx, cy, r, r, v);
    return this;
  }
  poly(P, v = 1) { // even-odd scanline fill at texel centres
    for (let j = 0; j < this.h; j++) {
      const y = j + 0.5, xs = [];
      for (let i = 0; i < P.length; i++) {
        const [x0, y0] = P[i], [x1, y1] = P[(i + 1) % P.length];
        if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) xs.push(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.ceil(xs[k] - 0.5); i < Math.ceil(xs[k + 1] - 0.5); i++) this.set(i, j, v);
    }
    return this;
  }
}

/** Paint a mask as a bevelled object: a hard drop shadow, the ink keyline, a light top-left edge, a dark bottom-right
 *  edge, the face from fn(i, j). */
function paintMask(g, M, face, { ox = 0, oy = 0, hi, lo, ink = 'k', shadow = true } = {}) {
  if (shadow) { g.fillStyle = 'rgba(20,22,32,0.45)'; for (let j = 0; j < M.h; j++) for (let i = 0; i < M.w; i++) if (M.at(i, j)) g.fillRect(ox + i + 2, oy + j + 2, 1, 1); }
  for (let j = -1; j <= M.h; j++) for (let i = -1; i <= M.w; i++) {
    if (M.at(i, j)) continue;
    if (M.at(i - 1, j) || M.at(i + 1, j) || M.at(i, j - 1) || M.at(i, j + 1)) { g.fillStyle = col(ink); g.fillRect(ox + i, oy + j, 1, 1); }
  }
  for (let j = 0; j < M.h; j++) for (let i = 0; i < M.w; i++) {
    if (!M.at(i, j)) continue;
    let c = face(i, j);
    if (hi && (!M.at(i - 1, j) || !M.at(i, j - 1))) c = hi;
    else if (lo && (!M.at(i + 1, j) || !M.at(i, j + 1))) c = lo;
    if (c) { g.fillStyle = col(c); g.fillRect(ox + i, oy + j, 1, 1); }
  }
}
/** Shrink a mask by n texels (the rim's inner edge). */
function inset(M, n = 1) {
  const O = new Mask(M.w, M.h);
  for (let j = 0; j < M.h; j++) for (let i = 0; i < M.w; i++) {
    let ok = M.at(i, j);
    for (let d = 1; ok && d <= n; d++) ok = M.at(i - d, j) && M.at(i + d, j) && M.at(i, j - d) && M.at(i, j + d) && M.at(i - d, j - d) && M.at(i + d, j + d) && M.at(i - d, j + d) && M.at(i + d, j - d);
    if (ok) O.set(i, j);
  }
  return O;
}

// ------------------------------------------------------------------------------------------ die-cut cards
// Each shape: its size (texels, keyline and shadow included), the outline, and the box the 3D piece is drawn in
// (fractions of the card). The peg's hole is punched at the top centre.
const SHAPES = {
  shirt: { w: 44, h: 46, box: [0.1, 0.12, 0.8, 0.84], make: (M) => M.poly([[13, 3], [17, 3], [19, 6], [25, 6], [27, 3], [31, 3], [41, 12], [36, 21], [33, 18], [33, 43], [11, 43], [11, 18], [8, 21], [3, 12]]) },
  trousers: { w: 36, h: 50, box: [0.06, 0.08, 0.88, 0.86], make: (M) => M.poly([[6, 3], [30, 3], [32, 47], [20, 47], [18, 18], [16, 47], [4, 47]]) },
  hat: { w: 46, h: 38, box: [0.1, 0.06, 0.8, 0.86], make: (M) => { M.rrect(10, 3, 26, 26, 8); M.oval(23, 28, 21, 7); } },
  specs: { w: 48, h: 30, box: [0.04, 0.04, 0.92, 0.9], make: (M) => { M.oval(13, 15, 11, 11); M.oval(35, 15, 11, 11); M.rect(13, 8, 22, 9); } },
  shoe: { w: 46, h: 32, box: [0.04, 0.04, 0.92, 0.9], make: (M) => { M.poly([[4, 10], [16, 4], [26, 4], [30, 12], [40, 16], [43, 22], [43, 28], [4, 28]]); M.oval(38, 22, 5, 6); } },
  bag: { w: 40, h: 42, box: [0.08, 0.1, 0.84, 0.86], make: (M) => { M.rrect(3, 12, 34, 28, 5); M.oval(20, 12, 10, 9); M.oval(20, 12, 6, 5, 0); M.rect(14, 12, 12, 4); } },
  tag: { w: 36, h: 46, box: [0.06, 0.12, 0.88, 0.82], make: (M) => M.poly([[10, 3], [26, 3], [33, 10], [33, 43], [3, 43], [3, 10]]) },
};
/** Which card each category's pieces hang in. */
export const SHAPE_OF = { tops: 'shirt', bottoms: 'trousers', hats: 'hat', glasses: 'specs', shoes: 'shoe', bags: 'bag', body: 'tag' };
const cards = new Map();
export function card(shape = 'tag', state = 'owned') {
  const key = shape + ':' + state;
  if (cards.has(key)) return cards.get(key);
  const S = SHAPES[shape] || SHAPES.tag, W = S.w, H = S.h;
  const M = new Mask(W - 3, H - 3);
  S.make(M);
  if (shape !== 'specs' && shape !== 'bag') M.oval((W - 3) / 2, 6.5, 1.6, 1.6, 0); // the peg's hole
  const In = inset(M, 2);
  const c = cv(W, H), g = c.getContext('2d');
  const R = ENAMEL[RIM[state] || 'navy'], F = state === 'locked' ? ['c1', 'c2', 'c2', 'c3', 'c3'] : ['e1', 'e2', 'e3', 'e3', 'e4'];
  paintMask(g, M, (i, j) => {
    if (!In.at(i, j)) return (i * 5 + j * 3) % 17 === 0 ? R[2] : R[3]; // the enamel rim, a few worn flecks
    // the face: cream enamel, a hard light band under the top edge, a tone down the right (stepped)
    if (!In.at(i, j - 2)) return F[4];
    if (!In.at(i + 3, j)) return F[1];
    return (i * 3 + j * 5) % 23 === 0 ? F[2] : F[3];
  }, { ox: 1, oy: 1, hi: R[4], lo: R[1] });
  const out = { url: url(c), w: W, h: H, box: S.box };
  cards.set(key, out);
  return out;
}

// ------------------------------------------------------------------------------------------ the line and its pegs
/** A beech clothes peg (8 x 16): two legs, the steel spring, painted wear. */
function peg() {
  const c = cv(8, 16), g = c.getContext('2d');
  const M = new Mask(6, 15).rect(0, 0, 6, 15);
  M.set(0, 0, 0); M.set(5, 0, 0); M.set(0, 14, 0); M.set(5, 14, 0); M.rect(2, 10, 2, 5, 0);
  paintMask(g, M, (i, j) => (i === 2 || i === 3 ? 'h1' : j % 5 === 2 ? 'h2' : 'h3'), { ox: 1, oy: 0, hi: 'h5', lo: 'h0', shadow: false });
  g.fillStyle = col('c4'); g.fillRect(1, 5, 6, 1); g.fillStyle = col('c2'); g.fillRect(1, 6, 6, 1);
  return url(c);
}
/** Draw the cotton line through points (texels) on a texel canvas: a twisted two-tone cord with its keyline. */
export function rope(g, pts) {
  for (let k = 0; k + 1 < pts.length; k++) {
    const [x0, y0] = pts[k], [x1, y1] = pts[k + 1];
    for (let x = Math.round(x0); x <= Math.round(x1); x++) {
      const t = x1 === x0 ? 0 : (x - x0) / (x1 - x0), y = Math.round(y0 + (y1 - y0) * t);
      g.fillStyle = PAL.k; g.fillRect(x, y - 1, 1, 4);
      g.fillStyle = col(x % 4 < 2 ? 'e4' : 'e2'); g.fillRect(x, y, 1, 1);
      g.fillStyle = col(x % 4 < 2 ? 'e1' : 'e3'); g.fillRect(x, y + 1, 1, 1);
    }
  }
}

// ------------------------------------------------------------------------------------------ the trolley tray
/** A tray's top and front seen from a little above, x0 .. x1 at row y (17 rows): the chrome gallery rail at the back,
 *  the jade enamel top (a hard contact shadow under each thing standing on it, at cells: [x centre, half width]), the
 *  rolled chrome nosing with its screw heads, the ink keylines, a hard shadow under it. */
function trayRows(R, x0, x1, y, cells = [], plate = true) {
  const w = x1 - x0;
  R('k', x0, y, w, 4); R('c5', x0 + 1, y + 1, w - 2, 1); R('c3', x0 + 1, y + 2, w - 2, 1);           // the gallery rail
  R('k', x0, y + 4, w, 6); R('j4', x0 + 1, y + 4, w - 2, 1); R('j3', x0 + 1, y + 5, w - 2, 4); R('j2', x0 + 1, y + 8, w - 2, 1);
  for (let x = x0 + 5; x < x1 - 4; x += 13) R(((x * 7) % 3) ? 'j2' : 'j4', x, y + 6 + (x % 2), (x % 5) ? 1 : 2, 1); // worn flecks
  for (const [cx, hw] of cells) { const a = Math.round(cx - hw), b = Math.round(cx + hw); R('j1', a + 2, y + 6, b - a - 4, 1); R('j1', a, y + 7, b - a, 2); R('j0', a + 3, y + 8, b - a - 6, 1); }
  R('k', x0, y + 10, w, 7); R('c5', x0 + 1, y + 10, w - 2, 1); R('c4', x0 + 1, y + 11, w - 2, 1); R('c3', x0 + 1, y + 12, w - 2, 2); R('c2', x0 + 1, y + 14, w - 2, 1); R('c1', x0 + 1, y + 15, w - 2, 1);
  for (let x = x0 + 9; x < x1 - 9; x += 40) { R('c1', x, y + 12, 2, 2); R('c5', x, y + 12, 1, 1); }  // screw heads
  if (plate && w > 90) { const px = Math.round(x0 + w / 2 - 13); R('k', px - 1, y + 10, 28, 7); R('b3', px, y + 11, 26, 5); R('b4', px, y + 11, 26, 1); R('b1', px, y + 15, 26, 1); R('b2', px + 4, y + 13, 7, 1); R('b2', px + 15, y + 13, 7, 1); R('b4', px + 1, y + 12, 1, 3); }
  R('rgba(20,22,32,0.45)', x0 + 2, y + 17, w - 4, 2);
}
/** The barber's trolley tray the categories stand on (w x h): the tray, its two chrome posts running down off the screen. */
export function tray(w, h, cells = []) {
  const c = cv(w, h), g = c.getContext('2d'), R = (cc, x, y, ww = 1, hh = 1) => { g.fillStyle = col(cc); g.fillRect(x, y, ww, hh); };
  for (const x of [6, w - 12]) { R('k', x, 12, 6, h - 12); R('c4', x + 1, 12, 1, h - 12); R('c5', x + 2, 12, 1, h - 12); R('c3', x + 3, 12, 1, h - 12); R('c1', x + 4, 12, 1, h - 12); }
  trayRows(R, 0, w, 0, cells);
  for (const x of [5, w - 13]) { R('k', x, 17, 8, 3); R('c3', x + 1, 17, 6, 1); R('c2', x + 1, 18, 6, 1); } // the post collars
  return url(c);
}

// ------------------------------------------------------------------------------------------ the dye trolley
/** The chrome trolley the dye bottles stand on: w x h texels, tiers enamel trays (three bottles a tray, cw apart from
 *  x 7); returns { url, shelves: [y] } (where a bottle's foot stands on each). */
export function trolley(w, h, tiers, cw = 20) {
  const c = cv(w, h), g = c.getContext('2d'), R = (cc, x, y, ww = 1, hh = 1) => { g.fillStyle = col(cc); g.fillRect(x, y, ww, hh); };
  const top = 6, bot = h - 10, step = (bot - top) / tiers, shelves = [];
  for (const x of [3, w - 9]) { R('k', x, 2, 6, bot); R('c4', x + 1, 3, 1, bot - 2); R('c5', x + 2, 3, 1, bot - 2); R('c3', x + 3, 3, 1, bot - 2); R('c1', x + 4, 3, 1, bot - 2); }
  R('k', 2, 0, w - 4, 5); R('c5', 3, 1, w - 6, 1); R('c4', 3, 2, w - 6, 1); R('c2', 3, 3, w - 6, 1); // the push bar
  const cells = [0, 1, 2].map((i) => [7 + i * cw + cw / 2, cw * 0.32]);
  for (let i = 1; i <= tiers; i++) {
    const y = Math.round(top + step * i) - 14;
    shelves.push(y + 7);
    trayRows(R, 1, w - 1, y, cells, false);
  }
  for (const x of [1, w - 9]) { // castors
    R('k', x + 2, bot + 2, 4, 2); R('c3', x + 3, bot + 2, 2, 1);
    R('k', x, bot + 4, 8, 6); R('c0', x + 1, bot + 5, 6, 4); R('c2', x + 2, bot + 5, 4, 1); R('c3', x + 3, bot + 6, 2, 2);
  }
  return { url: url(c), shelves };
}

// ------------------------------------------------------------------------------------------ the tape
/** A tile of the steel tape (8 x 64, vertical: it runs up the screen): yellow, ink ticks every 2, a long one every 8. */
function tapeTile() {
  const c = cv(8, 64), g = c.getContext('2d'), R = (cc, x, y, w = 1, hh = 1) => { g.fillStyle = col(cc); g.fillRect(x, y, w, hh); };
  R('k', 0, 0, 8, 64); R('y3', 1, 0, 6, 64); R('y4', 1, 0, 1, 64); R('y1', 6, 0, 1, 64);
  for (let y = 0; y < 64; y += 2) R('k', 1, y, y % 8 ? 2 : 4, 1);
  for (let y = 0; y < 64; y += 16) R('r2', 4, y + 4, 2, 3);
  return url(c);
}
/** The tape's brass end hook (12 x 8): it slides to the mark you're looking at. */
function tapeHook() {
  return sprite(['kkkkkkkkkkk.', 'kBBBBBBBBBbk', 'kBbbbbbbbbbk', 'kkkkkkkkbbbk', '.......kbbbk', '.......kbbbk', '.......kb1bk', '.......kkkkk'], { k: 'k', B: 'b4', b: 'b3', 1: 'b1' });
}

// ------------------------------------------------------------------------------------------ the Stand's hand
const GLOVE_OPEN = [
  '......kkk..kkk........',
  '.....kSsk.kSsk..kk....',
  '.kk..kSsk.kSsk.kSsk...',
  'kSsk.kSsk.kSsk.kSsk...',
  'kSsk.kSsk.kSsk.kSsk...',
  'kSsk.kSskkkSskkkSsk...',
  'kSskkkSsssssssssSssk..',
  'kSsssssssssssssssssk.k',
  '.kSssssssssssssssssskSk',
  '.kSsssssssssssssssssSk.',
  '..kSssssssssssssssssk..',
  '..kSsssssssssssssssk...',
  '...kssssssssssssssk....',
  '....kddddddddddddk.....',
  '.....kkkkkkkkkkkk......',
];
const GLOVE_FIST = [
  '......................',
  '......................',
  '....kkkkkkkkkkkk......',
  '...kSsSssSssSssSk.....',
  '..kSsskSsskSsskSsk....',
  '..kSsssssssssssssskk..',
  '..kSssssssssssssssSsk.',
  '..kSsssssssssssssssSk.',
  '..kSsssssssssssssssk..',
  '..kSssssssssssssssk...',
  '...kssssssssssssssk...',
  '...kssssssssssssssk...',
  '....kddddddddddddk....',
  '.....kkkkkkkkkkkk.....',
  '......................',
];
function sprite(rows, map) {
  const w = Math.max(...rows.map((r) => r.length)), c = cv(w, rows.length), g = c.getContext('2d');
  rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const ch = row[i]; if (ch !== '.' && map[ch]) { g.fillStyle = col(map[ch]); g.fillRect(i, j, 1, 1); } } });
  return url(c);
}
const GLOVE_MAP = { k: 'k', S: 's4', s: 's2', d: 's1' };
/** The navy sleeve with its gold stars (10 x 14, tiles along the arm). */
function sleeve() {
  return sprite(['kkkkkkkkkk', 'kNnNnNnNnk', 'knnnnnnnnk', 'knnbnnnnnk', 'knbBbnnnnk', 'knnbnnnnnk', 'knnnnnnnnk',
    'knnnnnnbnk', 'knnnnnbBbk', 'knnnnnnbnk', 'knnnnnnnnk', 'kmmmmmmmmk', 'kmmmmmmmmk', 'kkkkkkkkkk'], { k: 'k', N: 'n3', n: 'n1', b: 'b3', B: 'b4', m: 'n0' });
}

// ------------------------------------------------------------------------------------------ fx
/** The Stand's puff burst: 6 frames of 32 x 32 side by side, hand-pixelled. A tight knot of cloud lumps bursts out
 *  into a ring, tears into separate wisps and thins to specks. Each lump is its own little cloud (drawn back to front,
 *  its slate rim showing where it sits on the one behind), cream with a stepped blue-grey underside and a hard cream
 *  top-left catch; flecks fly off ahead of it. No glow, no soft edge, no gradient. */
export const PUFF_FRAMES = 6;
function puff() {
  const S = 32, c = cv(S * PUFF_FRAMES, S), g = c.getContext('2d');
  // per frame: the lumps [angle (turns), distance, radius] round the centre, then the flecks [angle, distance, size]
  const F = [
    { lumps: [[0, 0, 5.5], [0.1, 4, 4.5], [0.43, 4, 4.5], [0.76, 4, 4]], flecks: [[0.2, 9, 1], [0.6, 9, 1], [0.9, 8, 1]] },
    { lumps: [[0.05, 6, 5.5], [0.22, 6.5, 5], [0.4, 6, 5.5], [0.58, 6.5, 5], [0.76, 6, 5.5], [0.92, 6, 4.5], [0, 0, 5]], flecks: [[0.14, 12, 2], [0.5, 12, 1], [0.68, 13, 2], [0.84, 12, 1], [0.32, 13, 1]] },
    { lumps: [[0.03, 9, 5], [0.19, 9.5, 4.5], [0.35, 9, 5], [0.52, 9.5, 4.5], [0.69, 9, 5], [0.86, 9.5, 4.5], [0.3, 2, 2.5]], flecks: [[0.11, 14, 2], [0.44, 14, 2], [0.61, 15, 1], [0.78, 14, 2], [0.95, 15, 1]] },
    { lumps: [[0.02, 11, 4], [0.18, 11.5, 3.5], [0.34, 11, 4], [0.51, 11.5, 3.5], [0.68, 11, 4], [0.85, 11.5, 3.5]], flecks: [[0.1, 15, 1], [0.27, 15, 1], [0.6, 15, 1], [0.77, 15, 1]] },
    { lumps: [[0.0, 12.5, 2.5], [0.17, 13, 2], [0.33, 12.5, 2.5], [0.5, 13, 2], [0.67, 12.5, 2.5], [0.84, 13, 2]], flecks: [[0.25, 15, 1], [0.92, 15, 1]] },
    { lumps: [[0.01, 13.5, 1.5], [0.34, 13.5, 1.5], [0.68, 13.5, 1.5]], flecks: [[0.17, 14.5, 1], [0.5, 14.5, 1], [0.84, 14.5, 1]] },
  ];
  // (clipped to its own frame: x is in sheet pixels, so the frame's left edge is OX)
  let OX = 0;
  const put = (x, y, cc) => { if (x >= OX && y >= 0 && x < OX + S && y < S) { g.fillStyle = col(cc); g.fillRect(x, y, 1, 1); } };
  F.forEach((fr, f) => {
    const ox = (OX = f * S), cx = S / 2, cy = S / 2;
    const at = ([a, d]) => [cx + Math.cos(a * Math.PI * 2) * d, cy + Math.sin(a * Math.PI * 2) * d * 0.9];
    // back to front: the lumps higher up first, the low ones over them
    const lumps = fr.lumps.map((L) => { const [x, y] = at(L); return [x, y, L[2]]; }).sort((p, q) => p[1] - q[1]);
    for (const [x, y, r] of lumps) {
      for (let j = Math.floor(y - r - 1); j <= Math.ceil(y + r + 1); j++) for (let i = Math.floor(x - r - 1); i <= Math.ceil(x + r + 1); i++) {
        const dx = i + 0.5 - x, dy = j + 0.5 - y, q = Math.hypot(dx, dy);
        if (q > r + 0.9) continue;
        let cc;
        if (q > r - 0.1) cc = 'g1';                                        // the slate rim
        else if (dx * 0.55 + dy * 0.85 > r * 0.62) cc = 'g2';              // the underside, stepped: deep
        else if (dx * 0.55 + dy * 0.85 > r * 0.25) cc = 'g3';              // and mid
        else if (-dx * 0.6 - dy * 0.8 > r * 0.45 && r > 2) cc = 'e4';     // the catch, top left
        else cc = 'e3';
        put(ox + i, j, cc);
      }
    }
    for (const [a, d, sz] of fr.flecks) {
      const [x, y] = at([a, d]), i = Math.round(x), j = Math.round(y);
      if (sz > 1) { put(ox + i, j, 'e4'); put(ox + i + 1, j, 'e3'); put(ox + i, j + 1, 'g3'); put(ox + i + 1, j + 1, 'g2'); }
      else put(ox + i, j, 'e4');
    }
  });
  return url(c);
}
const drops = new Map();
/** A dye drop (5 x 7) in a colour. */
export function drop(hex) {
  const h = '#' + (hex ?? 0x888888).toString(16).padStart(6, '0');
  if (drops.has(h)) return drops.get(h);
  const c = cv(5, 7), g = c.getContext('2d');
  ['..k..', '.kck.', '.kck.', 'kccck', 'kccck', 'kcHck', '.kkk.'].forEach((row, j) => { for (let i = 0; i < 5; i++) { const ch = row[i]; if (ch === '.') continue; g.fillStyle = ch === 'k' ? PAL.k : ch === 'H' ? '#ffffff' : h; g.fillRect(i, j, 1, 1); } });
  const u = url(c);
  drops.set(h, u);
  return u;
}
/** A steel padlock (9 x 11). */
function lock() {
  return sprite(['..kkkkk..', '.kCcccck.', '.kc...ck.', '.kc...ck.', 'kkkkkkkkk', 'kCCCCCCck', 'kCccKccck', 'kCccKccck', 'kCcccccck', 'kcccccc1k', 'kkkkkkkkk'], { k: 'k', C: 'c4', c: 'c3', K: 'k', 1: 'c1' });
}
/** A brass star (9 x 9): a new piece. */
function star() {
  return sprite(['....k....', '...kBk...', 'kkkkBkkkk', 'kBBBbbbbk', '.kBbbbbk.', '..kbbbk..', '.kbbkbbk.', '.kbk.kbk.', '.kk...kk.'], { k: 'k', B: 'b4', b: 'b3' });
}

/** A brass ring (14 x 5) under the worn dye bottle. */
function ring() {
  return sprite(['...kkkkkkkk...', '.kkBBBBBBBBkk.', 'kBbk......kbBk', '.kkbbbbbbbbkk.', '...kkkkkkkk...'], { k: 'k', B: 'b4', b: 'b2' });
}

// ------------------------------------------------------------------------------------------ install
export const SIZE = { ring: [14, 5], peg: [8, 16], tape: [8, 64], hook: [12, 8], glove: [23, 15], sleeve: [10, 14], puff: [32, 32], lock: [9, 11], star: [9, 9] };
let ART = null;
export function installPixUI(root) {
  ART ||= {
    '--kb-peg': peg(), '--kb-tape': tapeTile(), '--kb-hook': tapeHook(), '--kb-glove': sprite(GLOVE_OPEN, GLOVE_MAP),
    '--kb-fist': sprite(GLOVE_FIST, GLOVE_MAP), '--kb-sleeve': sleeve(), '--kb-puff': puff(), '--kb-lock': lock(), '--kb-star': star(), '--kb-ring': ring(),
  };
  for (const [k, v] of Object.entries(ART)) root.style.setProperty(k, `url(${v})`);
}
