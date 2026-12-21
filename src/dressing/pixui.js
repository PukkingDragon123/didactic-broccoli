// Kaburagi's pixel-art kit (src/dressing): every UI piece of the salon is hand-pixelled here; only the things you choose
// from (the pieces, the busts, the category objects, the dye bottles) are real 3D models turning live
// (src/dressing/previews.js). Drawn here: die-cut enamel cards in the shape of what hangs in them (a shirt, trousers,
// a hat, specs, a shoe, a bag, a luggage tag), beech clothes pegs, the cotton line, the walnut wig turntable (drawn
// live as it spins: its grain, sockets and edge turn, the lacquer's sheen stays), the barber's trolley tray the
// categories stand on, the dye trolley's chrome frame and trays, the tin price tags (red enamel; jade for a free piece),
// the OPEN / CLOSED enamel sign, the towel steamer and its gauge (the needle drawn live), the brass service bell, the
// tape measure's case, the steel tape, the Stand's glove (open and closed) and its starry sleeve, the puff burst, the
// try-on glint, a dye drop, a padlock, a brass star. Drawn texel by texel on small canvases, handed to CSS as images
// and shown at a whole number of screen pixels per texel (--u), nearest-neighbour. Hard bevels (light from the top
// left), ink keylines, hard drop shadows, painted chips. No gradients, no glows, no pink, no purple.
//   card(shape, state) -> { url, w, h, box }   rope(ctx, pts)   tray(w, h, cells) -> url   trolley(w, h, tiers) -> { url, shelves }
//   ttGeom(w) -> the turntable's shape   drawTurntable(ctx, geom, ang)   drawGauge(ctx, k)   drop(hex) -> url
//   installPixUI(root): the fixed ones as custom properties (--kb-*)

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
  w0: '#22130a', w1: '#3a2112', w2: '#54301a', w3: '#6e4222', w4: '#8a582e', w5: '#ae7a46', // walnut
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
const RGB = new Map();
/** A palette colour as [r, g, b]. */
function rgbOf(c) {
  let v = RGB.get(c);
  if (!v) { const h = col(c).slice(1); v = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; RGB.set(c, v); }
  return v;
}
const tone = (a, i) => a[Math.max(0, Math.min(a.length - 1, i))];
const CH = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5'], WN = ['w0', 'w1', 'w2', 'w3', 'w4', 'w5'], BR = ['b0', 'b1', 'b2', 'b3', 'b4'], RD = ['r0', 'r1', 'r2', 'r3', 'r4'];
/** Ink a canvas's art: a hard drop shadow (2 texels down right), a 1-texel ink keyline round everything solid. */
function keyline(c, shadow = true) {
  const g = c.getContext('2d'), W = c.width, H = c.height, d = g.getImageData(0, 0, W, H).data, out = g.createImageData(W, H), o = out.data;
  const solid = (x, y) => x >= 0 && y >= 0 && x < W && y < H && d[(y * W + x) * 4 + 3] > 200;
  const [kr, kg, kb] = rgbOf('k');
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    if (solid(x, y)) { o[i] = d[i]; o[i + 1] = d[i + 1]; o[i + 2] = d[i + 2]; o[i + 3] = 255; }
    else if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) { o[i] = kr; o[i + 1] = kg; o[i + 2] = kb; o[i + 3] = 255; }
    else if (shadow && (solid(x - 2, y - 2) || solid(x - 3, y - 2))) { o[i] = 20; o[i + 1] = 22; o[i + 2] = 32; o[i + 3] = 115; }
  }
  g.putImageData(out, 0, 0);
  return c;
}
/** Fill an ellipse texel by texel: fn(x, y, nx, nz) with nx, nz the texel centre in the ellipse's units (-1 .. 1). */
function ellipse(ex, ey, ax, ay, fn) {
  for (let y = Math.floor(ey - ay); y <= Math.ceil(ey + ay); y++) for (let x = Math.floor(ex - ax); x <= Math.ceil(ex + ax); x++) {
    const nx = (x + 0.5 - ex) / ax, nz = (y + 0.5 - ey) / ay;
    if (nx * nx + nz * nz <= 1) fn(x, y, nx, nz);
  }
}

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
/** The chrome trolley the dye bottles (or the rack's pieces) stand on: w x h texels, tiers enamel trays (n things a
 *  tray, cw apart from x 7); returns { url, shelves: [y] } (where a thing's foot stands on each). */
export function trolley(w, h, tiers, cw = 20, n = 3) {
  const c = cv(w, h), g = c.getContext('2d'), R = (cc, x, y, ww = 1, hh = 1) => { g.fillStyle = col(cc); g.fillRect(x, y, ww, hh); };
  const top = 6, bot = h - 10, step = (bot - top) / tiers, shelves = [];
  for (const x of [3, w - 9]) { R('k', x, 2, 6, bot); R('c4', x + 1, 3, 1, bot - 2); R('c5', x + 2, 3, 1, bot - 2); R('c3', x + 3, 3, 1, bot - 2); R('c1', x + 4, 3, 1, bot - 2); }
  R('k', 2, 0, w - 4, 5); R('c5', 3, 1, w - 6, 1); R('c4', 3, 2, w - 6, 1); R('c2', 3, 3, w - 6, 1); // the push bar
  const cells = Array.from({ length: n }, (_, i) => [7 + i * cw + cw / 2, cw * 0.32]);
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

// ------------------------------------------------------------------------------------------ the wig turntable
/** The wig turntable on a canvas w texels wide, seen from a little above: the disc (its centre, radii, edge depth),
 *  the chrome stem and the weighted foot, the canvas height, the socket circle (a fraction of the disc's radius). */
export function ttGeom(W) {
  const rx = Math.floor(W / 2) - 3, ry = Math.round(rx * 0.36), T = Math.max(4, Math.round(rx * 0.075));
  const cx = W / 2, cy = ry + 2, stemTop = cy + ry + T, stemH = Math.max(10, Math.round(rx * 0.3));
  const fy = stemTop + stemH, frx = Math.round(rx * 0.36), fry = Math.max(4, Math.round(frx * 0.38)), fT = 3;
  return { W, H: fy + fry + fT + 5, cx, cy, rx, ry, T, stemTop, fy, frx, fry, fT, R: 0.7, pegs: 8 };
}
/** Draw the turntable turned to ang (radians; a socket at local angle a sits at screen angle a + ang, measured from the
 *  front toward the right): the walnut top's grain, its beech inlay rings and sockets and the chrome edge turn with it,
 *  the lacquer's sheen and the light stay put. Redrawn live while it spins (one ImageData, a few thousand texels). */
export function drawTurntable(g, G, ang) {
  const { W, H, cx, cy, rx, ry, T, stemTop, fy, frx, fry, fT, R, pegs } = G;
  const img = G.img && G.img.width === W && G.img.height === H ? G.img : (G.img = g.createImageData(W, H));
  const d = img.data;
  d.fill(0);
  const put = (x, y, c, a = 255) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const [r, gg, b] = rgbOf(c), i = (y * W + x) * 4;
    d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = a;
  };
  const ic = Math.round(cx), ca = Math.cos(ang), sa = Math.sin(ang);
  // the hard shadow on the floor under the foot
  ellipse(cx + 2, fy + fT + 1, frx + 4, fry + 2, (x, y) => put(x, y, 'k', 96));
  // the foot: a weighted chrome dome, its rim band, the rubber pad
  for (let x = Math.floor(cx - frx); x <= Math.ceil(cx + frx); x++) {
    const nx = (x + 0.5 - cx) / frx;
    if (Math.abs(nx) > 1) continue;
    const yb = Math.floor(fy + fry * Math.sqrt(1 - nx * nx) - 0.5), sh = nx < -0.45 ? 1 : nx > 0.5 ? -1 : 0;
    for (let k = 1; k <= fT; k++) put(x, yb + k, k === fT ? 'k' : tone(CH, 3 - k + sh));
  }
  ellipse(cx, fy, frx, fry, (x, y, nx, nz) => {
    const r = Math.hypot(nx, nz), l = -(nx * 0.6 + nz * 0.8);
    put(x, y, tone(CH, 3 + (l > 0.5 ? 2 : l > 0.15 ? 1 : l < -0.55 ? -1 : 0) - (r > 0.86 ? 1 : 0)));
  });
  // the stem (a polished tube), its foot collar and the bearing collar under the disc
  const cols = ['c1', 'c3', 'c5', 'c4', 'c3', 'c3', 'c2', 'c1'];
  for (let y = stemTop - 2; y <= fy; y++) for (let i = 0; i < 8; i++) put(ic - 4 + i, y, cols[i]);
  ellipse(cx, fy, 7, 2.6, (x, y, nx, nz) => put(x, y, nz < 0 ? (nx < 0.2 ? 'c5' : 'c4') : 'c2'));
  for (let i = 0; i < 16; i++) { const x = ic - 8 + i, sh = i < 4 ? 1 : i > 11 ? -1 : 0; put(x, stemTop, tone(CH, 4 + sh)); put(x, stemTop + 1, tone(CH, 2 + sh)); }
  // the disc's edge: a polished chrome lip over the walnut side (its grain turns), an ink line under it
  for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    const nx = (x + 0.5 - cx) / rx;
    if (Math.abs(nx) > 1) continue;
    const yb = Math.floor(cy + ry * Math.sqrt(1 - nx * nx) - 0.5), sh = nx < -0.4 ? 1 : nx > 0.55 ? -1 : 0;
    const th = Math.asin(nx) - ang, f = ((th / (Math.PI * 2)) * 48) % 1, s = f < 0 ? f + 1 : f;
    for (let k = 1; k <= T; k++) {
      let c;
      if (k === 1) c = tone(CH, 4 + sh);
      else if (k === 2) c = tone(CH, 2 + sh);
      else if (k === T) c = 'k';
      else c = tone(WN, (s < 0.18 ? 1 : s > 0.55 && s < 0.66 ? 3 : 2) + sh - (k === T - 1 ? 1 : 0));
      put(x, yb + k, c);
    }
  }
  // the top: walnut, its grain turning, beech inlay rings, the eight sockets (a beech cup, a chrome pin), a chrome boss
  const S = [];
  for (let i = 0; i < pegs; i++) { const p = (i / pegs) * Math.PI * 2; S.push([R * Math.sin(p), R * Math.cos(p)]); }
  ellipse(cx, cy, rx, ry, (x, y, nx, nz) => {
    const r = Math.hypot(nx, nz), l = -(nx * 0.62 + nz * 0.78); // (the light: from the top left)
    if (r > 0.955) { put(x, y, tone(CH, 3 + (l > 0.35 ? 2 : l > -0.1 ? 1 : l < -0.6 ? -1 : 0))); return; }
    if (r > 0.93) { put(x, y, 'w1'); return; }
    const lx = nx * ca - nz * sa, lz = nz * ca + nx * sa;
    for (const [px, pz] of S) {
      const q = (lx - px) ** 2 + (lz - pz) ** 2;
      if (q > 0.0081) continue;
      put(x, y, q < 0.0006 ? (lx - px + lz - pz < 0 ? 'c5' : 'c3') : q < 0.0022 ? 'h0' : q < 0.0052 ? (l > 0 ? 'h4' : 'h3') : 'h1');
      return;
    }
    if ((r > 0.84 && r < 0.885) || (r > 0.28 && r < 0.315)) { put(x, y, l < -0.35 ? 'h3' : 'h4'); return; }
    if (r < 0.1) { put(x, y, tone(CH, 3 + (lx + lz < -0.04 ? 2 : lx + lz < 0.04 ? 1 : 0))); return; }
    if (r < 0.12) { put(x, y, 'w0'); return; }
    const gr = lz * 7 + 0.16 * Math.sin(lx * 4.3 + lz * 2.1) + 0.05 * Math.sin(lx * 15.7), f = gr - Math.floor(gr);
    let i = 3 + (l > 0.55 ? 1 : l < -0.6 ? -1 : 0);
    if (f < 0.11) i -= 1; else if (f > 0.5 && f < 0.56) i += 1;
    if ((((Math.floor(lx * 46) * 73856093) ^ (Math.floor(lz * 46) * 19349663)) >>> 0) % 41 === 0) i += 1; // (worn flecks)
    const sd = nx * 0.55 + nz * 0.83;
    if (Math.abs(sd + 0.5) < 0.028 || Math.abs(sd + 0.36) < 0.012) i = 5; // the lacquer's sheen
    put(x, y, tone(WN, i));
  });
  // the ink keyline round it all
  const solid = (x, y) => x >= 0 && y >= 0 && x < W && y < H && d[(y * W + x) * 4 + 3] === 255;
  const ink = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) ink.push(x, y);
  for (let i = 0; i < ink.length; i += 2) put(ink[i], ink[i + 1], 'k');
  g.putImageData(img, 0, 0);
}

// ------------------------------------------------------------------------------------------ the tin price tag
/** A tin luggage tag on its cord (16 x 26; it hangs from the cord's top, texel 7.5, 0): a rolled tin edge, an enamel face
 *  (red: for sale; jade: free), a brass eyelet round the punched hole, the cord through it. */
function tinTag(face = 'red') {
  const E = ENAMEL[face], c = cv(16, 26), g = c.getContext('2d'), R = (cc, x, y, w = 1, h = 1) => { g.fillStyle = col(cc); g.fillRect(x, y, w, h); };
  const M = new Mask(12, 16).poly([[3, 0], [9, 0], [12, 3], [12, 16], [0, 16], [0, 3]]);
  M.oval(6, 4, 1.6, 1.6, 0);
  const In = inset(M, 1);
  paintMask(g, M, (i, j) => {
    if (!In.at(i, j)) return (i * 3 + j) % 7 === 0 ? 'c2' : 'c3';
    if (!In.at(i, j - 1) || !In.at(i, j - 2)) return E[4];
    if (!In.at(i + 1, j)) return E[1];
    if (j === 14 && i > 2 && i < 10) return E[2];
    return (i * 5 + j * 3) % 19 === 0 ? E[2] : E[3];
  }, { ox: 1, oy: 7, hi: 'c4', lo: 'c1' });
  // the brass eyelet
  for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
    const q = Math.hypot(i + 0.5 - 0.5, j + 0.5 - 0.5);
    if (q > 1.6 && q < 2.7) R(i + j < 0 ? 'b4' : i + j > 1 ? 'b1' : 'b3', 7 + i, 11 + j);
  }
  // the cord, down through the hole
  R('k', 6, 0, 3, 12); for (let y = 0; y < 12; y++) R(y % 3 === 0 ? 'e1' : 'e3', 7, y);
  return url(c);
}

// ------------------------------------------------------------------------------------------ the OPEN sign
/** The enamel sign that takes you out (46 x 40): a plate on a cord from a nail, a pinstripe border, rivets, chips
 *  (navy: OPEN; red: CLOSED, when it flips). Its lettering floats over it (crisp type, not painted pixels). */
function signPlate(face = 'navy') {
  const E = ENAMEL[face], c = cv(46, 40), g = c.getContext('2d'), R = (cc, x, y, w = 1, h = 1) => { g.fillStyle = col(cc); g.fillRect(x, y, w, h); };
  // the cord from the nail to the two eyelets
  const line = (x0, y0, x1, y1) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let k = 0; k <= n; k++) { const x = Math.round(x0 + ((x1 - x0) * k) / n), y = Math.round(y0 + ((y1 - y0) * k) / n); R('k', x, y - 1, 1, 3); } for (let k = 0; k <= n; k++) { const x = Math.round(x0 + ((x1 - x0) * k) / n), y = Math.round(y0 + ((y1 - y0) * k) / n); R(k % 3 ? 'e2' : 'e1', x, y); } };
  line(23, 3, 9, 15); line(23, 3, 36, 15);
  R('k', 21, 0, 5, 5); R('c4', 22, 1, 3, 2); R('c2', 22, 3, 3, 1); R('c5', 22, 1, 1, 1);
  const M = new Mask(44, 25).rrect(0, 0, 44, 25, 4);
  M.oval(8, 3.5, 1.4, 1.4, 0); M.oval(36, 3.5, 1.4, 1.4, 0);
  const I1 = inset(M, 1), I3 = inset(M, 3), I4 = inset(M, 4);
  paintMask(g, M, (i, j) => {
    if (!I1.at(i, j)) return 'c3';                                              // the steel edge
    if (I3.at(i, j) && !I4.at(i, j)) return 'e3';                               // the pinstripe
    if ((i === 30 && j > 17 && j < 20) || (i === 31 && j === 18) || (i === 4 && j === 19)) return 'c1'; // chips
    if (!I1.at(i, j - 2)) return E[4];
    if (!I1.at(i + 2, j) || !I1.at(i, j + 2)) return E[1];
    return (i * 7 + j * 3) % 29 === 0 ? E[3] : E[2];
  }, { ox: 1, oy: 13, hi: 'c5', lo: 'c1' });
  for (const [x, y] of [[9, 16], [37, 16]]) { R('b1', x - 1, y - 1, 3, 3); R('b4', x - 1, y - 1, 1, 1); R('k', x, y, 1, 1); }
  for (const [x, y] of [[5, 33], [40, 33]]) { R('c2', x, y, 2, 2); R('c5', x, y, 1, 1); }
  return url(c);
}

// ------------------------------------------------------------------------------------------ the towel steamer
/** The hot-towel steamer in the corner (50 x 56): jade enamel, a chrome lid with its handle and vent, rolled towels
 *  behind the glass door, a brass maker's plate, chrome feet; the gauge's face (its needle is drawn live, drawGauge). */
export const GAUGE = { x: 25.5, y: 18.5, r: 5 }; // (its centre on a texel's centre)
function steamer() {
  const c = cv(50, 56), g = c.getContext('2d'), R = (cc, x, y, w = 1, h = 1) => { g.fillStyle = col(cc); g.fillRect(x, y, w, h); };
  // the feet
  for (const x of [6, 39]) { R('c3', x, 47, 5, 5); R('c5', x, 47, 1, 4); R('c1', x + 4, 47, 1, 5); R('c2', x, 51, 5, 1); }
  // the cabinet
  const M = new Mask(44, 36).rrect(0, 0, 44, 36, 3);
  const C = cv(50, 56), cg = C.getContext('2d');
  paintMask(cg, M, (i, j) => (!M.at(i, j - 2) ? 'j3' : !M.at(i + 2, j) ? 'j1' : (i * 5 + j * 7) % 31 === 0 ? 'j3' : 'j2'), { ox: 3, oy: 12, hi: 'j4', lo: 'j0', shadow: false, ink: 'j0' });
  g.drawImage(C, 0, 0);
  // the lid, its vent and handle
  R('c5', 2, 6, 46, 1); R('c4', 2, 7, 46, 2); R('c3', 2, 9, 46, 1); R('c2', 2, 10, 46, 1); R('c1', 2, 11, 46, 1);
  for (let x = 7; x < 16; x += 3) { R('k', x, 8, 2, 1); R('k', x + 28, 8, 2, 1); }
  R('c3', 17, 1, 16, 2); R('c5', 18, 1, 13, 1); for (const x of [17, 31]) { R('c3', x, 2, 2, 4); R('c4', x, 2, 1, 4); }
  // the glass door, the towels rolled up behind it, the light on the glass
  R('c4', 8, 25, 34, 20); R('c2', 9, 26, 33, 19); R('c3', 9, 26, 32, 18); R('g0', 11, 28, 28, 14);
  const towel = (x, y) => ellipse(x, y, 4.6, 4.2, (px, py, nx, nz) => { const q = Math.hypot(nx, nz); g.fillStyle = col(q > 0.82 ? 'e0' : q > 0.55 && q < 0.7 ? 'e1' : q < 0.25 ? 'e1' : nx + nz < -0.3 ? 'e4' : 'e3'); g.fillRect(px, py, 1, 1); });
  for (const [x, y] of [[16, 39], [25, 39], [34, 39], [20.5, 33], [29.5, 33]]) towel(x, y);
  for (let k = 0; k < 9; k++) { R('g4', 12 + k, 40 - k, 1, 1); R('g3', 15 + k, 40 - k, 1, 1); }
  R('c5', 40, 33, 1, 5); R('c2', 41, 33, 1, 5); // the door catch
  // the maker's plate
  R('b1', 19, 45, 12, 3); R('b3', 19, 45, 11, 2); R('b4', 19, 45, 11, 1); R('b2', 21, 46, 3, 1); R('b2', 26, 46, 3, 1);
  // the gauge's bezel and face
  const { x: gx, y: gy, r: gr } = GAUGE;
  ellipse(gx, gy, gr + 1, gr + 1, (x, y, nx, nz) => { const q = Math.hypot(nx, nz) * (gr + 1); g.fillStyle = col(q > gr ? (nx + nz < 0 ? 'c5' : 'c2') : q > gr - 1 ? 'c3' : nx + nz < -0.6 ? 'e4' : 'e3'); g.fillRect(x, y, 1, 1); });
  for (let k = 0; k <= 4; k++) { const a = (-0.75 + 0.375 * k) * Math.PI; R(k === 4 ? 'r2' : 'k', Math.round(gx - 0.5 + Math.sin(a) * (gr - 1.6)), Math.round(gy - 0.5 - Math.cos(a) * (gr - 1.6))); }
  return url(keyline(c));
}
/** The steamer gauge's needle at k (0 .. 1: your collection), on its own little canvas over the face (13 x 13). */
export function drawGauge(g, k) {
  const R = (cc, x, y) => { g.fillStyle = col(cc); g.fillRect(x, y, 1, 1); };
  g.clearRect(0, 0, 13, 13);
  const a = (-0.75 + 1.5 * Math.max(0, Math.min(1, k))) * Math.PI;
  for (let s = 1; s <= 4; s++) R(s > 3 ? 'r2' : 'r1', Math.round(6 + Math.sin(a) * s), Math.round(6 - Math.cos(a) * s));
  R('k', 6, 6); R('c4', 6, 5);
}

// ------------------------------------------------------------------------------------------ the bell, the tape's case
/** The brass service bell on its walnut block (44 x 36): a polished dome with its lip, the chrome plunger. */
function bell() {
  const c = cv(44, 36), g = c.getContext('2d'), P = (cc, x, y) => { g.fillStyle = col(cc); g.fillRect(x, y, 1, 1); };
  // the block: its walnut sides (grain), its top, the felt under it
  for (let x = 3; x <= 39; x++) {
    const nx = (x + 0.5 - 21.5) / 18.5;
    if (Math.abs(nx) > 1) continue;
    const yb = Math.floor(26 + 6 * Math.sqrt(1 - nx * nx) - 0.5), sh = nx < -0.4 ? 1 : nx > 0.55 ? -1 : 0;
    for (let k = 1; k <= 5; k++) P(k === 5 ? 'w0' : tone(WN, (x % 5 === 0 ? 1 : 2) + sh + (k === 1 ? 1 : 0)), x, yb + k);
  }
  ellipse(21.5, 26, 18.5, 6, (x, y, nx, nz) => { const l = -(nx * 0.6 + nz * 0.8); P(tone(WN, 3 + (l > 0.45 ? 1 : l < -0.5 ? -1 : 0) + (Math.hypot(nx, nz) > 0.9 ? -1 : 0)), x, y); });
  // the dome
  ellipse(21.5, 25, 13.5, 17, (x, y, nx, nz) => {
    if (nz > -0.02) return;
    const l = -(nx * 0.72 + nz * 0.5), r = Math.hypot(nx, nz);
    let i = 3 + (l > 0.62 ? 1 : l < 0.05 ? -1 : 0) - (l < -0.3 ? 1 : 0);
    if (Math.abs(nx + 0.42) < 0.06 && nz < -0.25 && nz > -0.85) i = 4; // the window's reflection, a streak
    if (r > 0.94) i = Math.min(i, 2);
    if (nz > -0.14) i = nz > -0.07 ? 1 : 2; // the lip
    P(tone(BR, i), x, y);
  });
  // the plunger and its cap
  for (let y = 3; y <= 8; y++) { P('c2', 20, y); P('c5', 21, y); P('c3', 22, y); }
  for (let x = 17; x <= 25; x++) { P(x < 20 ? 'c5' : 'c4', x, 1); P(x > 23 ? 'c1' : 'c2', x, 3); P('c3', x, 2); }
  return url(keyline(c));
}
/** The tape measure's case (34 x 34): red lacquer, a chrome ring and hub with its screw, the tape's mouth at the top
 *  (the yellow lip showing), a brass lock on the side. */
function tapeCase() {
  const c = cv(34, 34), g = c.getContext('2d'), P = (cc, x, y) => { g.fillStyle = col(cc); g.fillRect(x, y, 1, 1); };
  ellipse(17, 18, 14, 14, (x, y, nx, nz) => {
    const r = Math.hypot(nx, nz), l = -(nx * 0.6 + nz * 0.8);
    let cc;
    if (r < 0.34) cc = tone(CH, 3 + (l > 0.2 ? 2 : l > -0.2 ? 1 : 0));
    else if (r < 0.42) cc = 'c1';
    else if (r > 0.74 && r < 0.84) cc = tone(CH, 3 + (l > 0.3 ? 1 : l < -0.3 ? -1 : 0));
    else cc = tone(RD, 3 + (l > 0.55 ? 1 : l < -0.4 ? -1 : 0) - (r > 0.95 ? 1 : 0));
    P(cc, x, y);
  });
  for (let k = -2; k <= 2; k++) { P('k', 17 + k, 18); P('k', 17, 18 + k); }
  for (let x = 12; x <= 21; x++) { P('k', x, 3); P(x < 14 ? 'y4' : 'y3', x, 4); P('y1', x, 5); }
  for (let y = 15; y <= 21; y++) { P(y === 15 ? 'b4' : y === 21 ? 'b1' : 'b3', 2, y); P('b2', 3, y); }
  return url(keyline(c));
}

// ------------------------------------------------------------------------------------------ the try-on glint
/** The shimmer when you point at a piece and it's on you at once: a small hand-pixelled glint, 4 frames of 11 x 11
 *  (a point, a cross, its arms long with a jade tip, breaking up), each with its ink keyline. */
export const GLINT_FRAMES = 4;
function glint() {
  const S = 11, c = cv(S * GLINT_FRAMES, S), g = c.getContext('2d');
  const F = [
    [[0, 0, 'e4']],
    [[0, 0, 'e4'], [1, 0, 'e3'], [-1, 0, 'e3'], [0, 1, 'e3'], [0, -1, 'e3']],
    [[0, 0, 'e4'], [1, 0, 'e4'], [-1, 0, 'e4'], [0, 1, 'e4'], [0, -1, 'e4'], [2, 0, 'e3'], [-2, 0, 'e3'], [0, 2, 'e3'], [0, -2, 'e3'], [3, 0, 'j4'], [-3, 0, 'j4'], [0, 3, 'j4'], [0, -3, 'j4']],
    [[0, 0, 'e3'], [2, 0, 'j4'], [-2, 0, 'j4'], [0, 2, 'j4'], [0, -2, 'j4'], [3, 0, 'j3'], [-3, 0, 'j3'], [0, 3, 'j3'], [0, -3, 'j3']],
  ];
  F.forEach((px, f) => {
    const C = cv(S, S), cg = C.getContext('2d');
    for (const [x, y, cc] of px) { cg.fillStyle = col(cc); cg.fillRect(5 + x, 5 + y, 1, 1); }
    g.drawImage(keyline(C, false), f * S, 0);
  });
  return url(c);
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

/** The rack's page knobs (15 x 9): a brass arrow with its ink keyline, lit from the top left. */
function knob(up) {
  return sprite(up ? ['.......k.......', '......kBk......', '.....kBbbk.....', '....kBbbbbk....', '...kBbbbbb1k...', '..kBbbbbbbb1k..', '.kBbbbbbbbbb1k.', 'kBbbbbbbbbbbb1k', 'kkkkkkkkkkkkkkk']
    : ['kkkkkkkkkkkkkkk', 'kBBBBBBBBBBBBbk', '.kBbbbbbbbbb1k.', '..kBbbbbbbb1k..', '...kBbbbbb1k...', '....kBbbb1k....', '.....kbb1k.....', '......kbk......', '.......k.......'], { k: 'k', B: 'b4', b: 'b3', 1: 'b1' });
}
/** A brass ring (14 x 5) under the worn dye bottle. */
function ring() {
  return sprite(['...kkkkkkkk...', '.kkBBBBBBBBkk.', 'kBbk......kbBk', '.kkbbbbbbbbkk.', '...kkkkkkkk...'], { k: 'k', B: 'b4', b: 'b2' });
}

// ------------------------------------------------------------------------------------------ install
export const SIZE = { knob: [15, 9], ring: [14, 5], peg: [8, 16], tape: [8, 64], hook: [12, 8], glove: [23, 15], sleeve: [10, 14], puff: [32, 32], lock: [9, 11], star: [9, 9], tag: [16, 26], sign: [46, 40], steamer: [50, 56], bell: [44, 36], tapecase: [34, 34], glint: [11, 11] };
let ART = null;
export function installPixUI(root) {
  ART ||= {
    '--kb-peg': peg(), '--kb-tape': tapeTile(), '--kb-hook': tapeHook(), '--kb-glove': sprite(GLOVE_OPEN, GLOVE_MAP),
    '--kb-fist': sprite(GLOVE_FIST, GLOVE_MAP), '--kb-sleeve': sleeve(), '--kb-puff': puff(), '--kb-lock': lock(), '--kb-star': star(), '--kb-ring': ring(),
    '--kb-tag': tinTag('red'), '--kb-tag-free': tinTag('jade'), '--kb-sign-open': signPlate('navy'), '--kb-sign-closed': signPlate('red'),
    '--kb-steamer': steamer(), '--kb-bell': bell(), '--kb-tapecase': tapeCase(), '--kb-glint': glint(),
    '--kb-up': knob(true), '--kb-down': knob(false),
  };
  for (const [k, v] of Object.entries(ART)) root.style.setProperty(k, `url(${v})`);
}
