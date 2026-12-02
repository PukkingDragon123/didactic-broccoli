// No paper UI (owner: "never ever have a paper UI"), and no flat modern UI either ("detailed pixel art, never non-pixel").
// Many panels around the game still name the old paper kit's CSS properties (--pp-grain-*, --pp-edge-*, tape, hanko,
// pencil lines...). They are defined here once as pixel art that isn't paper: each "stock" is a painted enamel / tin
// surface (48 x 48 texels, quiet horizontal brush strokes, tiling at the 96 px those panels use: 2 px a texel), no torn
// or zig-zag edges, no tape, pins, stamps or coffee rings, a hard 2-texel rule for the old pencil underline, and
// hand-pixelled marks for the box / tick / cross. So every one of those panels turns into a pixel-art enamel card without
// each system having to change. (Paper that really is a thing in the 3D world is painted into its own textures elsewhere.)
//   installPaper()   once, at boot (src/plugins/paper.js)
import { art, rng, shade, hex } from '../menu/pixel.js';

const url = (a) => {
  const c = document.createElement('canvas'); c.width = a.w; c.height = a.h;
  c.getContext('2d').putImageData(new ImageData(a.data, a.w, a.h), 0, 0);
  return `url(${c.toDataURL()})`;
};
/** A 48 x 48 enamel surface: the base colour brushed in long horizontal strokes of a shade either side (tiles seamlessly). */
function enamel(base, seed) {
  const S = 48, a = art(S, S), r = rng(seed), c = hex(base);
  for (let y = 0; y < S; y++) {
    const k = [1, 1, 0.985, 1.012][Math.floor(r() * 4)], ph = Math.floor(r() * S), len = 8 + Math.floor(r() * 22);
    for (let x = 0; x < S; x++) a.px(x, y, shade(c, ((x - ph + S) % S) < len ? k : 1));
  }
  return a;
}
/** A hand-pixelled mark (12 x 12): '#' ink, letters from the palette. */
function mark(rows) {
  const P = { '#': hex(0x1d181b), Y: hex(0xffd23f), y: hex(0xc8962e), C: hex(0xfcf4de), c: hex(0xcdb88e), G: hex(0x2f8a48) };
  const a = art(12, 12);
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (P[ch]) a.px(x, y, P[ch]); }));
  return a;
}

let done = false;
export function installPaper() {
  if (done) return;
  done = true;
  const r = document.documentElement.style;
  const set = (k, v) => r.setProperty(k, v);
  // ink
  set('--pp-ink', '#1d181b'); set('--pp-ink2', '#6b5e52'); set('--pp-red', '#b3262a'); set('--pp-blue', '#26346e');
  set('--pp-shadow', 'drop-shadow(4px 5px 0 rgba(14, 8, 10, .45))');
  // surfaces: enamels (cream, a warmer note yellow, kraft tan, pink, manila, a cool white for the old receipt stock)
  const stock = { cream: 0xefe3c4, note: 0xf2e2a8, kraft: 0xd8b888, pink: 0xf2d0c8, manila: 0xeed8a4, graph: 0xe8e4d8, bag: 0xd8c098, receipt: 0xf2efe6 };
  Object.entries(stock).forEach(([k, c], i) => set(`--pp-grain-${k}`, url(enamel(c, 11 + i * 7))));
  // no edges: torn, zig-zag, dog-eared, spiral and airmail rims all go
  for (const k of ['cream', 'note', 'receipt', 'kraft', 'pink', 'manila', 'bag']) set(`--pp-edge-${k}`, 'none');
  for (const k of ['receipt', 'pink']) set(`--pp-zig-${k}`, 'none');
  for (const k of ['cream', 'receipt', 'note']) set(`--pp-dog-${k}`, 'none');
  for (const k of ['--pp-edge-spiral', '--pp-edge-spiral-note', '--pp-airmail', '--pp-ring']) set(k, 'none');
  // no stationery: tape, clips, staples, pins, stamps, coffee rings
  for (const k of ['tape', 'clip', 'staple', 'pin', 'pin-blue', 'pin-yellow', 'coffee', 'hanko', 'hanko-sumi', 'hanko-mi', 'hanko-en', 'hanko-in']) set(`--pp-${k}`, 'none');
  // the pencil underline becomes a hard 2 px rule at the bottom of its 6 px band; the scribble a hard strike
  set('--pp-pencil', 'linear-gradient(to bottom, transparent 4px, #b3262a 4px)');
  set('--pp-pencil-red', 'linear-gradient(to bottom, transparent 4px, #b3262a 4px)');
  set('--pp-pencil-blue', 'linear-gradient(to bottom, transparent 4px, #26346e 4px)');
  set('--pp-scribble', 'linear-gradient(to bottom, transparent 3px, #1d181b 3px 5px, transparent 5px)');
  // marks: an enamel box, the box ticked, a cross (hand-pixelled, shown at whole multiples)
  set('--pp-box', url(mark([
    '............',
    '.##########.',
    '#CCCCCCCCCC#',
    '#CccccccccC#',
    '#Cc......cC#',
    '#Cc......cC#',
    '#Cc......cC#',
    '#Cc......cC#',
    '#Cc......cC#',
    '#CccccccccC#',
    '#CCCCCCCCCC#',
    '.##########.',
  ])));
  set('--pp-tick', url(mark([
    '..........##',
    '.########G#.',
    '#YYYYYYY#G#.',
    '#YyyyyyGG#y#',
    '#Yy##y#GG#y#',
    '#Y#GG#GG#yy#',
    '#Y##GGGG#yy#',
    '#Yyy#GG#yyy#',
    '#Yyyy##yyyy#',
    '#Yyyyyyyyyy#',
    '#yyyyyyyyyy#',
    '.##########.',
  ])));
  set('--pp-x', url(mark([
    '............',
    '.##......##.',
    '#cc#....#cc#',
    '.#cc#..#cc#.',
    '..#cc##cc#..',
    '...#cccc#...',
    '...#cccc#...',
    '..#cc##cc#..',
    '.#cc#..#cc#.',
    '#cc#....#cc#',
    '.##......##.',
    '............',
  ])));
}
