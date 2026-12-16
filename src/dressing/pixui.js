// Kaburagi's pixel-art UI kit (src/dressing): the dressing room's UI is the barbershop's own things, drawn here texel by
// texel and handed to CSS as images (custom properties on the room's root): the chrome trolley and its enamel drawer
// fronts (the categories), the open drawer's walnut tray with its baize compartments (the pieces), tin price tags on
// strings, a tortoiseshell hand mirror (the piece you're looking at, big), enamel plates, hairspray cans (the buttons),
// glass dye bottles (the colours), a tortoiseshell comb with a brass band (the camera), a hanging enamel sign (leave)
// and hand-pixelled icons. Nine-slices are drawn at a whole number of screen pixels per art pixel (--px), nearest-
// neighbour, so every texel stays square at any window size. Hard bevels (light from the top left), ink keylines,
// painted chips and wear. No gradients, no glows, no pink, no purple.
//   installPixUI(rootEl)   sets the custom properties (the art is built once per page)
//   ICONS, PAL             the icon names and the palette

export const PAL = {
  k: '#141620', K: '#262a36', // ink
  c0: '#1e242c', c1: '#3a4450', c2: '#66727e', c3: '#9aa8b2', c4: '#ccd6dc', c5: '#eef4f6', // chrome
  w0: '#1a0e08', w1: '#2e1a0e', w2: '#4a2c16', w3: '#6a4222', w4: '#8a5a30', w5: '#a8743e', // walnut
  f0: '#0a2018', f1: '#123426', f2: '#1a4632', f3: '#235a40', // baize
  e0: '#7a6a4c', e1: '#b8a47a', e2: '#e0d2ae', e3: '#f4ecd4', e4: '#fffaec', // cream enamel
  j0: '#0c3430', j1: '#17564c', j2: '#25796a', j3: '#46a48c', j4: '#8ed2bc', // jade enamel
  n0: '#0c1426', n1: '#18284a', n2: '#263e6c', n3: '#3e5e98', n4: '#7894c8', // navy enamel
  b0: '#3e2a0c', b1: '#6e4e18', b2: '#a07a26', b3: '#d4aa40', b4: '#f6dc84', // brass
  r0: '#3a0c0c', r1: '#6e1a16', r2: '#a02a22', r3: '#cc4430', r4: '#ec7a58', // red lacquer
  t0: '#1e0e06', t1: '#40200c', t2: '#6a3a12', t3: '#9a5e1e', t4: '#c88a34', // tortoiseshell
  g0: '#2e3c46', g1: '#4e6472', g2: '#7a94a2', g3: '#a8c0cc', g4: '#d6e8ee', // mirror glass
};
const col = (c) => PAL[c] || c;
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
const R = (g, c, x, y, w = 1, h = 1) => { if (!c) return; g.fillStyle = col(c); g.fillRect(x, y, w, h); };
/** Paint string rows with a char -> colour map ('.' clear) at (x, y). */
function rows(g, art, map, x = 0, y = 0) {
  art.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const ch = row[i]; if (ch !== '.' && map[ch]) R(g, map[ch], x + i, y + j); } });
}
const url = (c) => c.toDataURL('image/png');

// ------------------------------------------------------------------------------------------ materials
/** The baize's twill (a regular weave, period 4). */
const felt = (x, y, d = 0) => ((x + y) % 4 === 0 ? ['f1', 'f0', 'f0'][d] : (x - y + 64) % 4 === 2 ? ['f3', 'f2', 'f1'][d] : ['f2', 'f1', 'f0'][d]);
/** Tortoiseshell mottling: amber clouds in dark brown, banded and stepped (never noise). */
function tort(x, y) {
  const v = Math.sin(x * 0.42 + y * 0.17) + Math.sin(x * 0.13 - y * 0.36 + 1.7) * 0.9 + Math.sin((x + y) * 0.21 + 0.6) * 0.6;
  return v > 1.2 ? 't4' : v > 0.4 ? 't3' : v > -0.5 ? 't2' : 't1';
}
const ENAMEL = {
  cream: ['e0', 'e1', 'e2', 'e3', 'e4'], jade: ['j0', 'j1', 'j2', 'j3', 'j4'], navy: ['n0', 'n1', 'n2', 'n3', 'n4'],
  brass: ['b0', 'b1', 'b2', 'b3', 'b4'], red: ['r0', 'r1', 'r2', 'r3', 'r4'], steel: ['c0', 'c1', 'c2', 'c3', 'c4'],
};

// ------------------------------------------------------------------------------------------ the open drawer (tray)
function tray() {
  const W = 32, c = cv(W, W), g = c.getContext('2d');
  R(g, 'w3', 0, 0, W, W);
  R(g, 'w5', 1, 1, W - 2, 1); R(g, 'w5', 1, 1, 1, W - 2); R(g, 'w4', 2, 2, W - 4, 1); R(g, 'w4', 2, 2, 1, W - 4);
  R(g, 'w1', 1, W - 2, W - 2, 1); R(g, 'w1', W - 2, 1, 1, W - 2); R(g, 'w2', 2, W - 3, W - 4, 1); R(g, 'w2', W - 3, 2, 1, W - 4);
  // the walnut's grain along the rim (a stepped line, every 6)
  for (let i = 4; i < W - 4; i += 6) { R(g, 'w2', i, 3); R(g, 'w2', 3, i); R(g, 'w4', i + 2, W - 4); R(g, 'w4', W - 4, i + 2); }
  // the well: a dark crease, the far wall going down (in shade), the left wall in shade, the right wall lit
  for (let y = 5; y < W - 5; y++) for (let x = 5; x < W - 5; x++) R(g, felt(x, y), x, y);
  R(g, 'w0', 5, 5, W - 10, 1); R(g, 'w0', 5, 5, 1, W - 10); R(g, 'w1', 5, W - 6, W - 10, 1); R(g, 'w1', W - 6, 5, 1, W - 10);
  R(g, 'w2', 6, 6, W - 12, 2); R(g, 'w1', 6, 8, W - 12, 1);
  R(g, 'w1', 6, 6, 1, W - 12); R(g, 'w3', W - 7, 6, 1, W - 12);
  for (let x = 7; x < W - 7; x++) R(g, felt(x, 9, 2), x, 9); // (the far wall's shadow on the baize)
  for (let y = 9; y < W - 6; y++) R(g, felt(7, y, 1), 7, y);
  R(g, 'k', 0, 0, W, 1); R(g, 'k', 0, 0, 1, W); R(g, 'k', 0, W - 1, W, 1); R(g, 'k', W - 1, 0, 1, W);
  return url(c);
}
/** A compartment in the tray: walnut dividers, its own baize. sel: brass corner brackets. */
function cell(sel = false) {
  const W = 18, c = cv(W, W), g = c.getContext('2d');
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) R(g, felt(x, y, 1), x, y);
  R(g, 'w4', 0, 0, W, 1); R(g, 'w2', 0, 1, W, 1); R(g, 'w4', 0, 0, 1, W); R(g, 'w3', 1, 0, 1, W);
  R(g, 'w1', W - 1, 0, 1, W); R(g, 'w2', W - 2, 1, 1, W - 1); R(g, 'w4', 0, W - 1, W, 1); R(g, 'w3', 0, W - 2, W, 1);
  for (let x = 2; x < W - 2; x++) R(g, felt(x, 2, 2), x, 2); // (shadow under the far divider)
  R(g, 'w5', 0, 0, 2, 1);
  if (sel) {
    for (const [x, y, fx, fy] of [[2, 3, 1, 1], [W - 3, 3, -1, 1], [2, W - 3, 1, -1], [W - 3, W - 3, -1, -1]]) {
      R(g, 'b3', x, y); R(g, 'b3', x + fx, y); R(g, 'b2', x + fx * 2, y); R(g, 'b3', x, y + fy); R(g, 'b2', x, y + fy * 2);
    }
  }
  return url(c);
}
/** An enamel plate (slice 4): ink keyline, metal rim, the enamel face with its top light, screws in the corners. */
function plate(kind = 'cream', rim = 'steel') {
  const E = ENAMEL[kind], M = ENAMEL[rim], W = 12, c = cv(W, W), g = c.getContext('2d');
  R(g, 'k', 0, 0, W, W);
  R(g, M[4], 1, 1, W - 2, 1); R(g, M[4], 1, 1, 1, W - 2); R(g, M[1], 1, W - 2, W - 2, 1); R(g, M[1], W - 2, 1, 1, W - 2);
  R(g, E[3], 2, 2, W - 4, W - 4); R(g, E[4], 2, 2, W - 4, 1); R(g, E[2], 2, W - 3, W - 4, 1);
  for (const [x, y] of [[2, 2], [W - 3, 2], [2, W - 3], [W - 3, W - 3]]) R(g, M[3], x, y);
  g.clearRect(0, 0, 1, 1); g.clearRect(W - 1, 0, 1, 1); g.clearRect(0, W - 1, 1, 1); g.clearRect(W - 1, W - 1, 1, 1);
  return url(c);
}
/** The shop's enamel sign plate (slice 6): a wide rim, a chip of enamel off two corners down to the iron. */
function signPlate(kind = 'navy', rimK = 'cream') {
  const E = ENAMEL[kind], F = ENAMEL[rimK], W = 16, c = cv(W, W), g = c.getContext('2d');
  R(g, 'k', 0, 0, W, W);
  R(g, F[3], 1, 1, W - 2, W - 2); R(g, F[4], 1, 1, W - 2, 1); R(g, F[1], 1, W - 2, W - 2, 1);
  R(g, 'k', 3, 3, W - 6, W - 6);
  R(g, E[2], 4, 4, W - 8, W - 8); R(g, E[3], 4, 4, W - 8, 1); R(g, E[1], 4, W - 5, W - 8, 1);
  // chips: the iron showing through
  R(g, 'K', 1, W - 3, 2, 1); R(g, 'k', 1, W - 2, 1, 1); R(g, 'K', W - 3, 1, 1, 2);
  g.clearRect(0, 0, 1, 1); g.clearRect(W - 1, 0, 1, 1); g.clearRect(0, W - 1, 1, 1); g.clearRect(W - 1, W - 1, 1, 1);
  return url(c);
}

// ------------------------------------------------------------------------------------------ tin tags
/** A tin tag (22 x 13: the left end cut to a point with a brass eyelet; slices 3 / 3 / 3 / 9). */
function tag(kind = 'cream') {
  const E = ENAMEL[kind], W = 22, H = 13, c = cv(W, H), g = c.getContext('2d');
  const xl = (y) => Math.max(0, 4 - y, y - 8);
  for (let y = 0; y < H; y++) {
    const a = xl(y);
    R(g, 'k', a, y, W - a, 1);
    if (y === 0 || y === H - 1) continue;
    R(g, y === 1 ? E[4] : y >= H - 3 ? E[2] : E[3], a + 1, y, W - a - 2, 1);
    if (y >= H - 3) R(g, E[1], a + 1, y);
  }
  // (the cut edges' ink steps)
  for (let y = 0; y < H; y++) R(g, 'k', xl(y), y);
  // the eyelet: a brass ring, the hole through it
  R(g, 'b2', 4, 5, 3, 3); R(g, 'b4', 4, 5, 2, 1); g.clearRect(5, 6, 1, 1);
  g.clearRect(W - 1, 0, 1, 1); g.clearRect(W - 1, H - 1, 1, 1);
  return url(c);
}

// ------------------------------------------------------------------------------------------ the trolley
/** A drawer front (slice 6): chrome surround, the enamel face set in, recessed (shadowed under the top lip). */
function front(kind = 'cream', hover = false) {
  const E = ENAMEL[kind], W = 20, c = cv(W, W), g = c.getContext('2d');
  R(g, 'k', 0, 0, W, W);
  R(g, 'c3', 1, 1, W - 2, W - 2);
  R(g, 'c5', 1, 1, W - 2, 1); R(g, 'c4', 1, 2, W - 2, 1); R(g, 'c5', 1, 1, 1, W - 2); R(g, 'c4', 2, 1, 1, W - 2);
  R(g, 'c1', 1, W - 2, W - 2, 1); R(g, 'c2', 1, W - 3, W - 2, 1); R(g, 'c1', W - 2, 1, 1, W - 2); R(g, 'c2', W - 3, 1, 1, W - 2);
  R(g, 'k', 4, 4, W - 8, W - 8);
  R(g, E[hover ? 4 : 3], 5, 5, W - 10, W - 10);
  R(g, E[1], 5, 5, W - 10, 1); R(g, E[2], 5, 6, W - 10, 1); R(g, E[2], 5, 5, 1, W - 10); R(g, E[4], 5, W - 6, W - 10, 1);
  return url(c);
}
/** The drawer's cup pull (14 x 7, chrome). */
function pull() {
  return paint(14, 7, [
    '..kkkkkkkkkk..',
    '.kCCCCCCCCCCk.',
    'kCccccccccccCk',
    'kckkkkkkkkkkck',
    'kck........kck',
    'kkk........kkk',
    '..............',
  ], { k: 'k', C: 'c5', c: 'c3' });
}
/** The trolley's frame (slice 8): chrome tube posts and rails, a jade enamel cabinet between. */
function trolley() {
  const W = 24, c = cv(W, W), g = c.getContext('2d');
  R(g, 'j1', 0, 0, W, W);
  for (let y = 0; y < W; y += 4) R(g, 'j0', 7, y, W - 14, 1); // (the cabinet's panel joints)
  const tube = ['k', 'c2', 'c4', 'c5', 'c3', 'c1', 'k'];
  tube.forEach((t, i) => { R(g, t, i, 0, 1, W); R(g, t, W - 7 + i, 0, 1, W); });
  tube.forEach((t, i) => { R(g, t, 0, i, W, 1); R(g, t, 0, W - 7 + i, W, 1); });
  // the joints where rails meet posts: a chrome boss
  for (const [x, y] of [[0, 0], [W - 7, 0], [0, W - 7], [W - 7, W - 7]]) { R(g, 'k', x, y, 7, 7); R(g, 'c3', x + 1, y + 1, 5, 5); R(g, 'c5', x + 1, y + 1, 4, 1); R(g, 'c5', x + 1, y + 1, 1, 4); R(g, 'c1', x + 1, y + 5, 5, 1); R(g, 'c1', x + 5, y + 1, 1, 5); }
  R(g, 'j0', 7, 7, W - 14, 1); R(g, 'j0', 7, 7, 1, W - 14);
  return url(c);
}
function castor() {
  return paint(14, 14, [
    '....kkkkkk....',
    '....kCCCck....',
    '.....kcck.....',
    '....kCkkck....',
    '...kCk..kck...',
    '..kkkkkkkkkk..',
    '.kKKKKKKKKKKk.',
    'kKKKkkkkkKKKKk',
    'kKKkCCCCckKKKk',
    'kKKkCcccckKKKk',
    'kKKKkkkkkKKKKk',
    '.kKKKKKKKKKKk.',
    '..kkkkkkkkkk..',
    '..............',
  ], { k: 'k', K: 'K', C: 'c5', c: 'c3' });
}

// ------------------------------------------------------------------------------------------ the hand mirror
const MW = 80, MH = 120, MCX = 40, MCY = 41, MRX = 31, MRY = 37;
const inEll = (x, y, rx, ry) => ((x + 0.5 - MCX) / rx) ** 2 + ((y + 0.5 - MCY) / ry) ** 2 <= 1;
function mirrorGlass() {
  const c = cv(MW, MH), g = c.getContext('2d');
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    if (!inEll(x, y, MRX, MRY)) continue;
    const d = x + y, up = y < MCY - 8;
    let k = up ? 'g2' : y < MCY + 14 ? 'g2' : 'g1';
    if (d > 40 && d < 46 && up) k = 'g4'; else if (d > 48 && d < 51 && up) k = 'g3';
    else if ((x - MCX) + (y - MCY) > 52) k = 'g1';
    R(g, k, x, y);
  }
  return url(c);
}
function mirrorFrame() {
  const c = cv(MW, MH), g = c.getContext('2d');
  // the handle (behind the oval): tortoiseshell, a brass ferrule at the neck and a brass cap at the end
  for (let y = 76; y < MH - 1; y++) {
    const t = (y - 76) / (MH - 77), hw = Math.round(6.5 - t * 2.2);
    for (let x = MCX - hw; x < MCX + hw; x++) R(g, x === MCX - hw || x === MCX + hw - 1 ? 'k' : x === MCX - hw + 1 ? 't4' : tort(x, y), x, y);
  }
  for (const [y0, n] of [[80, 6], [MH - 8, 6]]) for (let y = y0; y < y0 + n; y++) {
    const hw = Math.round(6.5 - ((y - 76) / (MH - 77)) * 2.2) + 1;
    for (let x = MCX - hw; x < MCX + hw; x++) R(g, x === MCX - hw || x === MCX + hw - 1 || y === y0 || y === y0 + n - 1 ? 'k' : y === y0 + 1 ? 'b4' : x < MCX - 1 ? 'b3' : 'b2', x, y);
  }
  R(g, 'k', MCX - 4, MH - 1, 8, 1);
  // the oval frame: tortoiseshell between an ink keyline outside and a chrome bezel round the glass
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const o = inEll(x, y, MRX + 7, MRY + 7), i = inEll(x, y, MRX, MRY);
    if (!o || i) continue;
    const edge = !inEll(x, y, MRX + 6, MRY + 6), bez = inEll(x, y, MRX + 1, MRY + 1), bez2 = inEll(x, y, MRX + 2, MRY + 2);
    let k = tort(x, y);
    if (edge) k = 'k';
    else if (bez) k = x + y < MCX + MCY ? 'c5' : 'c2';
    else if (bez2) k = 'k';
    else if (!inEll(x, y, MRX + 5, MRY + 5)) k = x + y < MCX + MCY - 10 ? 't4' : 't1';
    R(g, k, x, y);
  }
  return url(c);
}
export const MIRROR = { w: MW, h: MH, glass: { x: MCX - MRX, y: MCY - MRY, w: MRX * 2, h: MRY * 2 } };

// ------------------------------------------------------------------------------------------ cans, bottles, the comb
/** A hairspray can on its side (20 tall: the bottom rim at the left, the label round its body, shoulder, cap and nozzle
 *  at the right; slices 0 / 16 / 0 / 6). kind: the can's colour. */
function can(kind = 'red', down = false) {
  const E = ENAMEL[kind], W = 26, H = 20, c = cv(W, H), g = c.getContext('2d');
  const L = 6, B = 4; // (left slice, the middle's width)
  // the body (columns 0 .. L + B): can colour bands, the cream label between
  const band = (x) => {
    const lab = x >= 4;
    for (let y = 0; y < H; y++) {
      let k = y === 0 || y === H - 1 ? 'k' : y === 1 ? E[4] : y === 2 ? E[3] : y === H - 2 ? E[0] : y === H - 3 ? E[1] : null;
      if (!k) k = !lab ? E[2] : y === 3 || y === H - 4 ? 'k' : y === 4 ? 'e4' : y >= H - 6 ? 'e2' : 'e3';
      R(g, k, x, y);
    }
  };
  for (let x = 0; x < L + B; x++) band(x);
  // the rounded bottom rim (left)
  R(g, 'k', 0, 0, 1, H); R(g, 'c3', 1, 1, 1, H - 2); R(g, 'c5', 2, 1, 1, H - 2); R(g, 'c2', 3, 1, 1, H - 2);
  g.clearRect(0, 0, 2, 1); g.clearRect(0, H - 1, 2, 1); R(g, 'k', 1, 0); R(g, 'k', 1, H - 1); g.clearRect(0, 0, 1, 2); g.clearRect(0, H - 2, 1, 2);
  // the right end: the label's edge, the shoulder tapering in, the cap, the nozzle
  const x0 = L + B;
  for (let x = x0; x < x0 + 3; x++) band(x);
  R(g, 'k', x0 + 1, 3, 1, H - 6);
  const sh = [[x0 + 3, 1], [x0 + 4, 2], [x0 + 5, 3], [x0 + 6, 4]];
  for (const [x, t] of sh) { R(g, 'k', x, t, 1, H - t * 2); R(g, E[3], x, t + 1, 1, H - t * 2 - 2); R(g, E[4], x, t + 1); R(g, E[1], x, H - t - 2); }
  for (let x = x0 + 7; x < x0 + 13; x++) { R(g, 'k', x, 4, 1, H - 8); R(g, x === x0 + 7 ? 'k' : 'c4', x, 5, 1, H - 10); R(g, 'c5', x, 5); R(g, 'c2', x, H - 6); }
  R(g, 'k', x0 + 12, 4, 1, H - 8);
  R(g, 'k', x0 + 13, 8, 3, 4); R(g, 'c3', x0 + 13, 9, 2, 2); R(g, 'k', x0 + 15, 9, 1, 2);
  if (down) { const d = c.getContext('2d'); d.globalCompositeOperation = 'source-atop'; d.fillStyle = 'rgba(20,22,32,.18)'; d.fillRect(0, 0, W, H); }
  return url(c);
}
/** The spray's mist: four frames of a puff (12 x 10 each, in a strip). */
function mist() {
  const W = 12, H = 10, c = cv(W * 4, H), g = c.getContext('2d');
  const dots = [[1, 5], [3, 4], [3, 6], [5, 3], [5, 5], [5, 7], [7, 2], [7, 5], [7, 8], [9, 3], [9, 6], [10, 1], [10, 8], [11, 4]];
  for (let f = 0; f < 4; f++) dots.forEach(([x, y], i) => {
    if (x > 3 + f * 3 || (f === 3 && i % 2)) return;
    R(g, i % 3 ? 'e4' : 'c4', f * W + x, y); if (f < 3 && i % 4 === 0) R(g, 'c3', f * W + x, y + 1);
  });
  return url(c);
}
/** A dye bottle: the glass and cap (12 x 17; the liquid's colour is a block under it, rows 8 .. 14, columns 2 .. 10). */
const DYE = [
  '....kkkk....',
  '....kBbk....',
  '....kbbk....',
  '...kkkkkk...',
  '....kGgk....',
  '...kGg.gk...',
  '..kGg....gk.',
  '.kGg......gk',
  '.kG.......gk',
  '.kG........k',
  '.kG........k',
  '.kG........k',
  '.kG.......gk',
  '.kG.......gk',
  '.kGg.....ggk',
  '.kggggggggk.',
  '..kkkkkkkk..',
];
function dyeGlass() { return paint(12, 17, DYE, { k: 'k', B: 'b4', b: 'b2', G: 'g4', g: 'g2' }); }
/** The comb: a tortoiseshell spine (12) over its teeth (6); slices 0 / 4 / 0 / 4, the middle 6 (two teeth). */
function comb() {
  const W = 14, H = 18, c = cv(W, H), g = c.getContext('2d');
  for (let x = 0; x < W; x++) {
    for (let y = 1; y < 11; y++) R(g, y === 1 ? 't4' : y === 10 ? 't1' : tort(x * 3, y * 2), x, y);
    R(g, 'k', x, 0); R(g, 'k', x, 11);
    const tooth = (x % 3) !== 2;
    if (tooth) for (let y = 12; y < H - 1; y++) R(g, (x % 3) === 0 ? 't3' : 't1', x, y);
    if (tooth) R(g, 'k', x, H - 1);
    if (!tooth) for (let y = 12; y < H; y++) R(g, 'k', x, y);
  }
  R(g, 'k', 0, 0, 1, 12); R(g, 'k', W - 1, 0, 1, 12);
  g.clearRect(0, 0, 1, 1); g.clearRect(W - 1, 0, 1, 1);
  return url(c);
}
/** The comb's brass band (slice 3 / 3 / 3 / 3): it slides along to the shot you're on. */
function band() {
  const W = 10, H = 16, c = cv(W, H), g = c.getContext('2d');
  R(g, 'k', 0, 0, W, H); R(g, 'b3', 1, 1, W - 2, H - 2); R(g, 'b4', 1, 1, W - 2, 1); R(g, 'b4', 1, 1, 1, H - 2);
  R(g, 'b1', 1, H - 2, W - 2, 1); R(g, 'b2', W - 2, 1, 1, H - 2); R(g, 'b2', 1, H - 3, W - 2, 1);
  for (let x = 3; x < W - 3; x += 2) R(g, 'b2', x, 3, 1, H - 6); // (the band's knurling)
  return url(c);
}
/** The barber pole (8 x 12, repeats down): red, white and blue climbing round a glass drum, shaded at its sides
 *  (the drawer list's scroll bar). */
function pole() {
  const W = 8, H = 12, c = cv(W, H), g = c.getContext('2d');
  const SH = ['k', 'c2', null, null, null, null, 'c2', 'k'];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const b = ((y + x * 1.5) % 12 + 12) % 12;
    let k = b < 4 ? 'r3' : b < 6 ? 'e4' : b < 10 ? 'n3' : 'e4';
    if (x === 2 && k === 'e4') k = '#ffffff';
    if (x === 5) k = { r3: 'r2', e4: 'e2', n3: 'n2', '#ffffff': 'e3' }[k] || k;
    R(g, SH[x] || k, x, y);
  }
  return url(c);
}
/** A chain link pair (4 x 6, repeats down). */
function chain() { return paint(4, 6, ['.kk.', 'kC.k', 'kc.k', '.kk.', '.Ck.', '.ck.'], { k: 'k', C: 'c4', c: 'c2' }); }
/** The trying-on dot, the 'new' rivet. */
function rivet() { return paint(7, 7, ['.kkkkk.', 'kRRrrrk', 'kRrrrrk', 'krrrrrk', 'krrrrrk', 'krrrrrk', '.kkkkk.'], { k: 'k', R: 'r4', r: 'r3' }); }

function paint(w, h, art, map) { const c = cv(w, h), g = c.getContext('2d'); rows(g, art.map((r) => r.slice(0, w)), map); return url(c); }

// ------------------------------------------------------------------------------------------ icons (16 x 16)
const IMAP = { k: 'k', C: 'c5', c: 'c3', s: 'c2', B: 'b4', b: 'b2', R: 'r4', r: 'r2', N: 'n4', n: 'n2', J: 'j3', j: 'j1', E: 'e3', e: 'e1', W: 'w5', w: 'w3', G: 'g4', g: 'g2', T: 't4', t: 't2' };
const ICON_ART = {
  hair: [
    '.kk.........kk..', 'kCCk.......kCCk.', 'kC.Ck.....kC.Ck.', 'kC.Ck.....kC.Ck.', '.kCCkk...kkCCk..', '..kkkCk.kCkkk...',
    '.....kCkCk......', '......kBk.......', '.....kCkCk......', '....kCk.kCk.....', '...kCk...kCk....', '..kCk.....kCk...',
    '.kCk.......kCk..', '.kCk.......kCk..', '.kk.........kk..', '................'],
  hairCol: [
    '......kkkk......', '......kBBk......', '......kbbk......', '.....kkkkkk.....', '.....kGggCk.....', '....kGgggggk....',
    '...kGRRRRRRRk...', '...kGRRRRRRRk...', '...kGrRRRRRrk...', '...kGEEEEEEEk...', '...kGEkkEkEEk...', '...kGEEEEEEEk...',
    '...kGrRRRRRrk...', '...kgrrrrrrrk...', '....kkkkkkkk....', '................'],
  face: [
    '................', '.....kkkkkk.....', '....kEEEEEEk....', '...kEEEEEEEEk...', '...kEEEEEEEEk...', '..kEEkkEEkkEEk..',
    '..kEEEEEEEEEEk..', '..kEEEEeEEEEEk..', '..kEEEEeEEEEEk..', '..kEReEEEEeREk..', '...kEEEkkkEEEk...', '...kEEEEEEEEk...',
    '....kEEEEEEk....', '.....kkkkkk.....', '................', '................'],
  skin: [
    '................', '................', '....kkkkkkkk....', '...kCCCCCCCCk...', '...kccccccccsk..', '...kkkkkkkkkk...',
    '...kJJJJJJJJk...', '...kJEEEEEEjk...', '...kJEkEkEEjk...', '...kJEEEEEEjk...', '...kJjjjjjjjk...', '...kjjjjjjjjk...',
    '....kkkkkkkk....', '................', '................', '................'],
  body: [
    '................', '....kkkkkk......', '...kBBBBBBk.....', '..kBBkkkkBBk....', '..kBkBBBBkBk....', '..kBkBkkBkBk....',
    '..kBkBBBBkBk....', '..kBBkkkkBBk....', '...kBBBBBBkkkkkk', '....kkkkkkEEEEEk', '..........kEkEkk', '...........kkk..',
    '................', '................', '................', '................'],
  hats: [
    '................', '................', '................', '......kkkk......', '.....knnnnk.....', '....knNNNNnk....',
    '....knnnnnnk....', '....krrrrrrk....', '..kkknnnnnnkkk..', '.knnnnnnnnnnnnk.', '..kkkkkkkkkkkk..', '................',
    '................', '................', '................', '................'],
  glasses: [
    '................', '................', '................', '................', '.k............k.', '.kkkkkk..kkkkkk.',
    '.kGGGGk..kGGGGk.', '.kGgGGkkkkGgGGk.', '.kGGgGk..kGGgGk.', '.kGGGGk..kGGGGk.', '..kkkk....kkkk..', '................',
    '................', '................', '................', '................'],
  tops: [
    '................', '....kkk..kkk....', '..kkJJJkkJJJkk..', '.kJJJJJkkJJJJJk.', 'kJJJJJJEEJJJJJJk', 'kkkJJJJEEJJJJkkk',
    '..kJJJJEEJJJJk..', '..kJJJJEEJJJJk..', '..kJJJJEEJJJJk..', '..kjJJJEEJJJjk..', '..kjjjjjjjjjjk..', '...kkkkkkkkkk...',
    '................', '................', '................', '................'],
  bottoms: [
    '....kkkkkkkk....', '....kbbbbbbk....', '....kNNNNNNk....', '....kNNNnNNk....', '....kNNkkNNk....', '...kNNk..kNNk...',
    '...kNNk..kNNk...', '...kNNk..kNNk...', '...kNnk..knNk...', '...kNnk..knNk...', '..kNNnk..knNNk..', '..kkkkk..kkkkk..',
    '................', '................', '................', '................'],
  shoes: [
    '................', '................', '................', '................', '...kkkk.........', '...kWWWk........',
    '...kWwWWkk......', '...kWWWWWWkkk...', '..kWWWWWWWWWWk..', '..kWWWWWWWWWWWk.', '..kwwwwwwwwwwwk.', '..kkkkkkkkkkkkk.',
    '................', '................', '................', '................'],
  bags: [
    '................', '.....kkkkkk.....', '....kk....kk....', '....k......k....', '..kkkkkkkkkkkk..', '..kWWWWWWWWWWk..',
    '..kWWWWBBWWWWk..', '..kWWWWbbWWWWk..', '..kWWWWWWWWWWk..', '..kwwwwwwwwwwk..', '..kkkkkkkkkkkk..', '................',
    '................', '................', '................', '................'],
  lock: ['..kkk..', '.kC.Ck.', '.k...k.', 'kkkkkkk', 'kBBBBBk', 'kBBkBBk', 'kBBkBBk', 'kbbbbbk', 'kkkkkkk'],
  check: ['.......', '......k', '.....kJ', 'k...kJk', 'Jk.kJk.', '.kJJk..', '..kk...'],
};
export const ICONS = Object.keys(ICON_ART);
function icon(name) {
  const a = ICON_ART[name], h = a.length, w = Math.max(...a.map((r) => r.length));
  // (a drop shadow one texel down-right, in the ink: the icon sits on the enamel)
  const c = cv(w + 1, h + 1), g = c.getContext('2d');
  a.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] !== '.') R(g, 'rgba(20,22,32,.35)', i + 1, j + 1); });
  rows(g, a, IMAP);
  return url(c);
}

// ------------------------------------------------------------------------------------------ install
let ART = null;
function build() {
  const A = {
    '--tk-tray': tray(), '--tk-cell': cell(), '--tk-cell-sel': cell(true),
    '--tk-trolley': trolley(), '--tk-castor': castor(), '--tk-pull': pull(),
    '--tk-front': front('cream'), '--tk-front-hi': front('cream', true), '--tk-front-on': front('jade'),
    '--tk-mglass': mirrorGlass(), '--tk-mframe': mirrorFrame(),
    '--tk-sign': signPlate('navy', 'cream'), '--tk-sign-cream': signPlate('cream', 'navy'),
    '--tk-comb': comb(), '--tk-band': band(), '--tk-pole': pole(), '--tk-chain': chain(), '--tk-mist': mist(), '--tk-rivet': rivet(),
    '--tk-dye-glass': dyeGlass(),
  };
  for (const k of ['cream', 'jade', 'navy', 'brass', 'red', 'steel']) { A[`--tk-plate-${k}`] = plate(k, k === 'brass' ? 'brass' : 'steel'); A[`--tk-tag-${k}`] = tag(k); }
  for (const k of ['red', 'jade', 'steel', 'navy']) { A[`--tk-can-${k}`] = can(k); A[`--tk-can-${k}-dn`] = can(k, true); }
  for (const n of ICONS) A[`--tk-ic-${n}`] = icon(n);
  for (const k of Object.keys(A)) A[k] = `url(${A[k]})`;
  return A;
}
export function installPixUI(root) {
  ART ||= build();
  for (const [k, v] of Object.entries(ART)) root.style.setProperty(k, v);
}
