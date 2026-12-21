// The salon's effects in pixel art (src/dressing): the Stand's glove (open and closed) and its starry sleeve, the puff
// burst, the try-on glint and a dye drop. Everything else in the salon UI is clean modern CSS (src/dressing/salon.css);
// these stay hand-pixelled because they are particles (and the Stand's hand), drawn texel by texel on small canvases,
// handed to CSS as images and shown at a whole number of screen pixels per texel (--u), nearest-neighbour.
//   drop(hex) -> url   installPixUI(root): the sprites as custom properties (--kb-*)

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

// ------------------------------------------------------------------------------------------ install
let ART = null;
export function installPixUI(root) {
  ART ||= {
    '--kb-glove': sprite(GLOVE_OPEN, GLOVE_MAP), '--kb-fist': sprite(GLOVE_FIST, GLOVE_MAP), '--kb-sleeve': sleeve(),
    '--kb-puff': puff(), '--kb-glint': glint(),
  };
  for (const [k, v] of Object.entries(ART)) root.style.setProperty(k, `url(${v})`);
}
