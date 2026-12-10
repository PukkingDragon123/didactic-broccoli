// The salon's pixel-art UI kit (src/dressing): every frame, button, ribbon, plate and icon of the Glass Slipper's panels
// is drawn here texel by texel in the salon's palette (rosewood, gilt, plum velvet, rose lacquer, mint enamel) and handed
// to CSS as nine-slice border images (custom properties on the room's root: --pf-panel, --pf-card-rare...). The CSS draws
// them at a whole number of screen pixels per art pixel (--px), nearest-neighbour, so every texel stays square and crisp
// at any window size. Nothing is smooth: hard bevels (light top-left, shade bottom-right), an ink keyline, hand-placed
// corner ornaments and a damask velvet tile. No gradients, no glows.
//   installPixUI(rootEl)   sets the custom properties (cached art, built once per page)
//   icon(name, scale)      a data: URL of one of the small icons (lock, check, arrow, star, pin, scissors, the big arrow)
//   PAL                    the palette (for canvases drawn elsewhere: the posters, the sign)

export const PAL = {
  k: '#1a0f16', // ink
  p: '#2e1630', P: '#4a2346', q: '#6a3762', Q: '#8c4f80', // plum velvet
  r: '#a8405e', R: '#d0607e', s: '#ee9ab0', S: '#ffd2dc', // rose lacquer
  g: '#6e4214', G: '#b98426', y: '#e8bd4e', Y: '#fff0a8', // gilt
  c: '#d9c29c', C: '#f4e8cc', D: '#fffaee', d: '#a08868', // cream
  w: '#2e140e', W: '#5c2818', v: '#8a4426', V: '#b0623a', // rosewood
  m: '#2f6e62', M: '#5aa894', n: '#94d6c0', N: '#d2f4e6', // mint enamel
  b: '#22385e', B: '#3e6aa0', u: '#7aa8dc', U: '#c4e0ff', // steel blue (rare)
  a: '#4a4650', A: '#8a8692', e: '#c2bec6', E: '#f0eef2', // silver (common)
};
// the gilt ramp's stand-ins per rarity (frames are drawn in gilt, then swapped)
const SWAP = {
  common: { g: 'a', G: 'A', y: 'e', Y: 'E' },
  uncommon: { g: 'm', G: 'M', y: 'n', Y: 'N' },
  rare: { g: 'b', G: 'B', y: 'u', Y: 'U' },
  ultra: { g: 'r', G: 'R', y: 's', Y: 'S' },
  secret: {},
};

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
/** Paint string rows ('.' = clear) at (x, y), optionally mirrored, with a palette swap. */
function stamp(g, rows, x, y, { fx = false, fy = false, swap = null } = {}) {
  const H = rows.length, W = rows[0].length;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    let ch = rows[fy ? H - 1 - j : j][fx ? W - 1 - i : i];
    if (ch === '.' || ch === ' ') continue;
    if (swap && swap[ch]) ch = swap[ch];
    g.fillStyle = PAL[ch] || ch;
    g.fillRect(x + i, y + j, 1, 1);
  }
}
const px = (g, ch, x, y, w = 1, h = 1) => { g.fillStyle = PAL[ch] || ch; g.fillRect(x, y, w, h); };

/**
 * A framed nine-slice: rings from the outside in ([top-left colour, bottom-right colour] or one colour), an optional dotted
 * bead on one ring, corner ornaments, and a centre (a colour or a tile drawn by fn(g, x, y, w, h)).
 */
function frame({ slice, center, rings, bead = null, corner = null, fill, swap = null, notch = 0 }) {
  const W = slice * 2 + center, Hh = W;
  const c = canvas(W, Hh), g = c.getContext('2d');
  const S = (ch) => (swap && swap[ch]) || ch;
  // centre
  if (typeof fill === 'function') fill(g, rings.length, rings.length, W - rings.length * 2, Hh - rings.length * 2, S);
  else px(g, S(fill), rings.length, rings.length, W - rings.length * 2, Hh - rings.length * 2);
  rings.forEach((ring, i) => {
    const [tl, br] = Array.isArray(ring) ? ring : [ring, ring];
    const a = S(tl), b = S(br);
    px(g, a, i, i, W - i * 2, 1); px(g, a, i, i, 1, Hh - i * 2); // top, left
    px(g, b, i, Hh - 1 - i, W - i * 2, 1); px(g, b, W - 1 - i, i, 1, Hh - i * 2); // bottom, right
    px(g, a, i, Hh - 1 - i); px(g, b, W - 1 - i, i); // (the two mixed corners: a step)
  });
  if (bead) {
    const { ring: i, every, ch } = bead;
    for (let x = slice; x < W - slice; x += every) { px(g, S(ch), x, i); px(g, S(ch), x, Hh - 1 - i); }
    for (let y = slice; y < Hh - slice; y += every) { px(g, S(ch), i, y); px(g, S(ch), W - 1 - i, y); }
  }
  if (corner) {
    const sw = swap || null;
    stamp(g, corner, 0, 0, { swap: sw });
    stamp(g, corner, W - corner[0].length, 0, { fx: true, swap: sw });
    stamp(g, corner, 0, Hh - corner.length, { fy: true, swap: sw });
    stamp(g, corner, W - corner[0].length, Hh - corner.length, { fx: true, fy: true, swap: sw });
  }
  if (notch) { // cut-out corners (rounded lacquer): clear the outermost texels
    g.clearRect(0, 0, notch, 1); g.clearRect(0, 0, 1, notch);
    g.clearRect(W - notch, 0, notch, 1); g.clearRect(W - 1, 0, 1, notch);
    g.clearRect(0, Hh - 1, notch, 1); g.clearRect(0, Hh - notch, 1, notch);
    g.clearRect(W - notch, Hh - 1, notch, 1); g.clearRect(W - 1, Hh - notch, 1, notch);
  }
  return { url: c.toDataURL(), slice, size: W };
}

// ------------------------------------------------------------------ the velvet: a damask diamond, hand-placed, 16 px tile
const DAMASK = [
  'PPPPPPPqPPPPPPPP',
  'PPPPPPqQqPPPPPPP',
  'PPPPPqPPPqPPPPPP',
  'PPPPqPPqPPqPPPPP',
  'PPPqPPqQqPPqPPPP',
  'PPqPPPPqPPPPqPPP',
  'PqPPPPPPPPPPPqPP',
  'qQPPPpPPPpPPPQqP',
  'PqPPPPPPPPPPPqPP',
  'PPqPPPPqPPPPqPPP',
  'PPPqPPqQqPPqPPPP',
  'PPPPqPPqPPqPPPPP',
  'PPPPPqPPPqPPPPPP',
  'PPPPPPqQqPPPPPPP',
  'PPPPPPPqPPPPPPPP',
  'PPPPPPPPPPPPPPPP',
];
const damask = (g, x, y, w, h) => { for (let j = 0; j < h; j += 16) for (let i = 0; i < w; i += 16) stamp(g, DAMASK, x + i, y + j); };
// a quieter velvet for the cards' backdrops: 8 px, a single dot lattice
const VELVET = ['pppppppp', 'pppppppp', 'pppPpppp', 'pppppppp', 'pppppppp', 'pppppppp', 'pppppppP', 'pppppppp'];
const velvet = (g, x, y, w, h) => { for (let j = 0; j < h; j += 8) for (let i = 0; i < w; i += 8) stamp(g, VELVET, x + i, y + j); };
// brushed brass for the plates: horizontal strokes in two tones
const BRASS = ['GGGGGGGG', 'GGyGGGGG', 'GGGGGGGG', 'GGGGGgGG', 'GGGGGGGG', 'yGGGGGGG', 'GGGGGGGG', 'GGGGGGgG'];
const brass = (g, x, y, w, h, S) => { const rows = BRASS.map((r) => [...r].map((c) => S(c)).join('')); for (let j = 0; j < h; j += 8) for (let i = 0; i < w; i += 8) stamp(g, rows, x + i, y + j); };

// ------------------------------------------------------------------ corner ornaments (top-left; mirrored for the rest)
// the panel: a gilt rosette with a rose jewel sitting on the frame's corner
const ROSETTE = [
  'kkkkkkkk....',
  'kYYYYyyGk...',
  'kYyyyGGgk...',
  'kYyRRsGgk...',
  'kYyRsSGgkkkk',
  'kyGsSRGgGGgk',
  'kyGGGGgyYyGk',
  'kGggggyyyGgk',
  '.kkkkkyGGgk.',
  '....kGyGgk..',
  '....kGGgk...',
  '....kkkk....',
];
// a card: a small gilt bead
const CARD_CORNER = [
  'kkkk..',
  'kYyGk.',
  'kyRgk.',
  'kGggkk',
  '.kkk..',
  '......',
];
// a plate: a slotted brass screw
const SCREW = [
  '........',
  '........',
  '...kk...',
  '..kyGk..',
  '..kggk..',
  '...kk...',
  '........',
  '........',
];

let ART = null;
function build() {
  const panel = frame({
    slice: 12, center: 32, fill: damask, corner: ROSETTE,
    rings: ['k', ['Y', 'g'], ['y', 'G'], 'k', ['V', 'w'], 'W', 'W', ['W', 'v'], 'k', ['y', 'g'], 'k', ['p', 'P']],
    bead: { ring: 6, every: 4, ch: 'y' },
  });
  const cards = {};
  for (const [rar, swap] of Object.entries(SWAP)) {
    cards[rar] = frame({ slice: 6, center: 8, fill: velvet, corner: CARD_CORNER, swap, rings: ['k', ['Y', 'g'], ['y', 'G'], 'k', ['k', 'q']] });
    cards[rar + 'On'] = frame({ slice: 6, center: 8, fill: velvet, corner: CARD_CORNER, swap: { ...swap }, rings: ['k', ['Y', 'y'], ['Y', 'G'], ['y', 'g'], ['k', 'q']] });
  }
  const lacquer = (body, light, shade, deep) => frame({ slice: 5, center: 4, notch: 2, rings: ['k', [light, deep], [light, shade]], fill: body });
  const btn = {
    buy: lacquer('R', 'S', 'r', 'k'), buyDown: lacquer('r', 'r', 'R', 'k'),
    go: lacquer('M', 'N', 'm', 'k'), goDown: lacquer('m', 'm', 'M', 'k'),
    plain: lacquer('C', 'D', 'c', 'k'), plainDown: lacquer('c', 'c', 'C', 'k'),
    off: lacquer('q', 'Q', 'P', 'k'),
  };
  // the ribbons for the categories: a plum ribbon, a rose one when it's the open page (swallowtail drawn by CSS clip)
  const tab = frame({ slice: 4, center: 8, rings: ['k', ['Q', 'p'], ['q', 'P']], fill: 'P', notch: 1 });
  const tabOn = frame({ slice: 4, center: 8, rings: ['k', ['S', 'r'], ['s', 'R']], fill: 'R', notch: 1 });
  const plate = frame({ slice: 8, center: 8, fill: brass, corner: SCREW, rings: ['k', ['Y', 'g'], ['y', 'g'], 'G'] });
  const plateDark = frame({ slice: 8, center: 8, fill: velvet, corner: SCREW, rings: ['k', ['Y', 'g'], ['y', 'g'], ['k', 'k']] });
  const chip = frame({ slice: 4, center: 8, rings: ['k', ['Y', 'g'], ['k', 'k']], fill: 'p' });
  const chipOn = frame({ slice: 4, center: 8, rings: ['k', ['Y', 'Y'], ['y', 'y'], 'k'], fill: 'p' });
  const bar = frame({ slice: 3, center: 6, rings: ['k', ['g', 'y'], 'k'], fill: 'p' });
  const well = frame({ slice: 4, center: 8, rings: ['k', ['k', 'q'], ['p', 'P']], fill: 'p' });
  ART = { panel, cards, btn, tab, tabOn, plate, plateDark, chip, chipOn, bar, well };
  return ART;
}

// ------------------------------------------------------------------ small icons
const ICONS = {
  lock: ['..kkk..', '.kCDCk.', '.kc.ck.', 'kkkkkkk', 'kyYYYyk', 'kGgkgGk', 'kGgkgGk', 'kgGGGgk', 'kkkkkkk'],
  check: ['......k', '.....kM', 'k...kMk', 'kMk.kMk', '.kMkMk.', '..kMk..', '...k...'],
  back: ['...kk', '..kCk', '.kCDk', 'kCDkk', '.kCDk', '..kCk', '...kk'],
  star: ['...k...', '..kyk..', 'kkkYkkk', 'kyYYYyk', '.kyGyk.', '.kGkGk.', 'kGk.kGk', 'kk...kk'],
  pin: ['.kkk.', 'kRSRk', 'kRRRk', '.kRk.', '..k..', '..k..'],
  snip: ['kk...kk', 'kEk.kEk', '.kEkEk.', '..kyk..', '.kAkAk.', 'kAk.kAk', 'kk...kk'],
  arrowR: ['kk...', 'kCk..', 'kDCk.', 'kkDCk', 'kDCk.', 'kCk..', 'kk...'],
  // the big gilt arrowhead on the room arrows (lit along its upper edge, shaded under)
  bigR: ['kk.......', 'kYk......', 'kyYk.....', 'kyyYk....', 'kyyyYk...', 'kGyyyYk..', 'kGGyyyYk.', 'kGGGyyyYk', 'kgGGGyyk.', 'kgGGGyk..', 'kggGGk...', 'kgggk....', 'kggk.....', 'kgk......', 'kk.......'],
};
const iconCache = new Map();
export function icon(name, scale = 1) {
  const key = name + '@' + scale;
  if (iconCache.has(key)) return iconCache.get(key);
  const rows = ICONS[name];
  if (!rows) return '';
  const c = canvas(rows[0].length * scale, rows.length * scale), g = c.getContext('2d');
  g.scale(scale, scale);
  stamp(g, rows, 0, 0);
  const url = c.toDataURL();
  iconCache.set(key, url);
  return url;
}

/** Hand the art to the CSS: custom properties on the room's root. */
export function installPixUI(root) {
  const A = ART || build();
  const set = (k, f) => { root.style.setProperty(`--pf-${k}`, `url(${f.url})`); root.style.setProperty(`--ps-${k}`, String(f.slice)); };
  set('panel', A.panel); set('tab', A.tab); set('tab-on', A.tabOn); set('plate', A.plate); set('plate-dark', A.plateDark);
  set('chip', A.chip); set('chip-on', A.chipOn); set('bar', A.bar); set('well', A.well);
  for (const [k, f] of Object.entries(A.cards)) set('card-' + k, f);
  for (const [k, f] of Object.entries(A.btn)) set('btn-' + k, f);
  for (const k of Object.keys(ICONS)) root.style.setProperty(`--pi-${k}`, `url(${icon(k)})`);
}
