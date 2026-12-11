// The physical UI kit (owner: "polish all UI, detailed pixel art, never a simple modern UI"): the game's panels and
// buttons are real Shōwa objects in pixel art: a wooden radio cabinet for settings, enamel push-plates for buttons and
// tabs, a tuning scale and brass knob for sliders, bakelite toggle switches, a wooden tool tray with sunken compartments
// for the hotbar, enamel key caps, a tin sign for questions. Every texture is painted texel by texel here (src/menu/pixel.js)
// and handed to CSS as custom properties (--ph-*), shown at whole-number texel sizes (--px, src/ui/scale.js) with nearest
// filtering (src/ui/pixui.css). 9-slice edges are uniform or periodic along their length, so they tile seamlessly at any
// size (border-image ... repeat). Depth is a thick pixel side plus a hard ink shadow that slides with the cursor
// (parallax: --mx / --my on <html>, -1..1); hover lifts, tilts and warms an object, a press pushes it into its side with
// a clack and a puff of pixel dust. Never a white outline, a glow or a gradient.
//   installPhys()            textures, parallax, press feedback, keyboard / gamepad focus for open panels (once)
//   new Spring(k, c)         .x .v .to   step(dt) -> x            (a damped spring for swings and tilts)
//   dust(x, y, { n, s, spread, up })   pixel-art dust puffs and wood chips at a screen point
//   knock(kind, vol)         'wood' | 'press' | 'tin' | 'chain' | 'hover'
//   pointer                  { x, y, vx, vy } (screen px, px/s)
//   artURL(a)                a painted art grid as a data URL (for other UI pieces)
import './phys.css';
import './pixui.css';
import { audio } from '../core/audio.js';
import { art, rng, shade, hex, INK } from '../menu/pixel.js';

const play = (n, o = {}) => { try { audio.init(); audio.play(n, o); } catch { /* audio not ready */ } };

/** The kit's sounds: hollow wood, a pressed plate (click + knock), tin, a chain's rattle, a soft hover tap. */
export function knock(kind = 'wood', vol = 1) {
  if (kind === 'press') { play('uiClick', { vol: 0.5 * vol }); play('capsuleHit', { mat: 'wood', speed: 2.2, vol: 0.45 * vol }); }
  else if (kind === 'wood') play('capsuleHit', { mat: 'wood', speed: 1.2, vol: 0.3 * vol });
  else if (kind === 'tin') play('capsuleHit', { mat: 'metal', speed: 1.1, vol: 0.26 * vol });
  else if (kind === 'chain') { play('coinClink', { v: 0.6 * vol }); setTimeout(() => play('coinClink', { v: 0.4 * vol }), 70); }
  else if (kind === 'hover') play('uiHover', { vol: 0.7 * vol });
}

/** A damped spring (semi-implicit Euler, stable at any frame rate up to 1/20 s). */
export class Spring {
  constructor(k = 90, c = 10, x = 0) { this.k = k; this.c = c; this.x = x; this.v = 0; this.to = x; }
  step(dt) {
    if (!(dt > 0)) return this.x;
    dt = Math.min(dt, 0.05);
    for (let i = 0; i < 2; i++) { this.v += (-(this.x - this.to) * this.k - this.v * this.c) * dt / 2; this.x += this.v * dt / 2; }
    if (!Number.isFinite(this.x) || Math.abs(this.x - this.to) > 400) { this.x = this.to; this.v = 0; }
    return this.x;
  }
  get still() { return Math.abs(this.v) < 0.002 && Math.abs(this.x - this.to) < 0.002; }
}

// ------------------------------------------------------------------ the pointer, and the parallax it drives
export const pointer = { x: innerWidth / 2, y: innerHeight / 2, vx: 0, vy: 0, t: 0 };
let paraQueued = false;
function onPointer(e) {
  const t = performance.now(), dt = Math.max(8, t - pointer.t) / 1000;
  pointer.vx = pointer.vx * 0.5 + ((e.clientX - pointer.x) / dt) * 0.5;
  pointer.vy = pointer.vy * 0.5 + ((e.clientY - pointer.y) / dt) * 0.5;
  pointer.x = e.clientX; pointer.y = e.clientY; pointer.t = t;
  if (paraQueued) return;
  paraQueued = true;
  requestAnimationFrame(() => {
    paraQueued = false;
    const r = document.documentElement.style;
    r.setProperty('--mx', (Math.round((pointer.x / innerWidth * 2 - 1) * 20) / 20).toFixed(2));
    r.setProperty('--my', (Math.round((pointer.y / innerHeight * 2 - 1) * 20) / 20).toFixed(2));
  });
}

// ------------------------------------------------------------------ pixel dust
// 4 frames of 8 x 8 texels, hand-placed: a puff that opens, thins and breaks up ('a' light dust, 'b' its shade)
const PUFF = [
  ['........', '........', '...ab...', '..aaab..', '..aabb..', '...bb...', '........', '........'],
  ['........', '..a.ab..', '.aaa.ab.', '.a....b.', '.ab...b.', '..bb.b..', '...b....', '........'],
  ['.a....b.', '........', 'a......b', '........', '........', 'b......b', '........', '..b..b..'],
  ['a.......', '.......b', '........', '........', '........', '........', 'b.......', '.....b..'],
];
const CHIP = ['........', '........', '...ab...', '...bb...', '........', '........', '........', '........'];
let dustURL = null;
function dustSheet() {
  if (dustURL) return dustURL;
  const a = art(40, 8), C = { a: hex(0xc8b490), b: hex(0x8a7454) };
  [...PUFF, CHIP].forEach((f, k) => f.forEach((row, y) => [...row].forEach((ch, x) => { if (C[ch]) a.px(k * 8 + x, y, C[ch]); })));
  dustURL = artURL(a, true);
  return dustURL;
}
let fxLayer = null;
/** A few dust puffs (and wood chips that drop) around a screen point. */
export function dust(x, y, { n = 4, s = 2, spread = 30, up = 1, chips = 2 } = {}) {
  if (!fxLayer) { fxLayer = document.createElement('div'); fxLayer.id = 'ph-fx'; document.body.appendChild(fxLayer); }
  const url = dustSheet();
  for (let i = 0; i < n + chips; i++) {
    const chip = i >= n, el = document.createElement('i');
    el.className = chip ? 'ph-dust chip' : 'ph-dust';
    const dx = (Math.random() * 2 - 1) * spread, dy = chip ? 20 + Math.random() * 30 : -(6 + Math.random() * 14) * up;
    el.style.cssText = `left:${Math.round(x + (Math.random() * 2 - 1) * spread * 0.4)}px;top:${Math.round(y)}px;--u:${s}px;--dx:${Math.round(dx)}px;--dy:${Math.round(dy)}px;background-image:url(${url});animation-delay:${Math.round(Math.random() * 60)}ms`;
    el.addEventListener('animationend', () => el.remove(), { once: true });
    fxLayer.appendChild(el);
  }
}
const texel = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--px')) || 2;

// ------------------------------------------------------------------ textures
const W = { hi: hex(0xc89058), mid: hex(0xa06a3a), lo: hex(0x7a4a26), deep: hex(0x4e2c16), dark: hex(0x34200f) };
const BRASS = { hi: hex(0xf2d27a), mid: hex(0xc8962e), lo: hex(0x8a5e1c), dk: hex(0x5e3e12) };
const STEEL = { hi: hex(0xd8dce2), mid: hex(0xa2a8b2), lo: hex(0x6a707c), dk: hex(0x4a4e58) };
export const ENAMEL = {
  cream: { base: hex(0xf0e4c4), hi: hex(0xfcf4de), lo: hex(0xcdb88e), side: hex(0x8a7650), pin: hex(0x26346e), chip: hex(0x3a3034) },
  red: { base: hex(0xc0302a), hi: hex(0xd8503e), lo: hex(0x8c1e20), side: hex(0x5e1416), pin: hex(0xf2e2c0), chip: hex(0x2a2428) },
  navy: { base: hex(0x26346e), hi: hex(0x3a4c8e), lo: hex(0x18224e), side: hex(0x0e1430), pin: hex(0xf2e2c0), chip: hex(0x2a2428) },
  green: { base: hex(0x4e8a6c), hi: hex(0x6aa686), lo: hex(0x346650), side: hex(0x1c3a2c), pin: hex(0xf2e2c0), chip: hex(0x2a2428) },
  gold: { base: hex(0xf2c84a), hi: hex(0xffe48a), lo: hex(0xc8962e), side: hex(0x7a5418), pin: hex(0x7a2418), chip: hex(0x5e3e12) },
  // (the salon's lacquers: src/dressing)
  plum: { base: hex(0x4a2346), hi: hex(0x6a3762), lo: hex(0x2e1630), side: hex(0x1e0e1e), pin: hex(0xe8bd4e), chip: hex(0x1a0f16) },
  rose: { base: hex(0xee9ab0), hi: hex(0xffd2dc), lo: hex(0xd0607e), side: hex(0x8a3050), pin: hex(0x4a2346), chip: hex(0x5e2a3a) },
};
const roundIn = (x, y, w, h, r) => {
  const cx = x < r ? r : x > w - 1 - r ? w - 1 - r : x, cy = y < r ? r : y > h - 1 - r ? h - 1 - r : y;
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r + 0.6;
};
/** A painted art grid as a data URL (a canvas, nearest-neighbour: one image pixel a texel). */
export function artURL(a, raw = false) {
  const c = document.createElement('canvas'); c.width = a.w; c.height = a.h;
  c.getContext('2d').putImageData(new ImageData(a.data, a.w, a.h), 0, 0);
  return raw ? c.toDataURL() : `url(${c.toDataURL()})`;
}
const paintRows = (a, rows, P, ox = 0, oy = 0) => rows.forEach((row, y) => [...row].forEach((ch, x) => { if (P[ch]) a.px(ox + x, oy + y, P[ch]); }));
/** A slotted brass screw head (3 x 3), lit from the top left. */
function screw(a, x, y, M = BRASS) {
  a.px(x, y, M.hi); a.px(x + 1, y, M.mid); a.px(x + 2, y, M.lo);
  a.px(x, y + 1, M.mid); a.px(x + 1, y + 1, INK); a.px(x + 2, y + 1, M.lo);
  a.px(x, y + 2, M.lo); a.px(x + 1, y + 2, M.lo); a.px(x + 2, y + 2, M.dk || M.lo);
}
/** Wood grain over a region: hard colour bands along the grain (x or y); the figure repeats every `period` texels along
 *  the grain, so an edge painted with it tiles seamlessly; knots only where `knotOK` says. */
function grainWood(a, x0, y0, w, h, seed, along = 'x', inside = () => true, { tone = W, period = 12, knotOK = () => true } = {}) {
  const r = rng(seed);
  const bands = [], n = along === 'x' ? h : w;
  let v = 0;
  for (let i = 0; i < n; i++) { if (r() < 0.35) v = Math.floor(r() * 4); bands.push(v); }
  const knots = Array.from({ length: Math.max(1, Math.round(w * h / 700)) }, () => [Math.floor(r() * w), Math.floor(r() * h)]).filter(([x, y]) => knotOK(x, y));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!inside(x, y)) continue;
    const u = along === 'x' ? x : y, b = bands[along === 'x' ? y : x], across = along === 'x' ? y : x;
    // the figure: a dark streak on some bands, periodic along the grain
    const wob = Math.sin(((u % period) / period) * Math.PI * 2 + b * 2.3 + across * 0.7) > 0.82;
    let c = [tone.mid, tone.hi, tone.mid, tone.lo][b];
    if (wob) c = tone.lo;
    for (const [kx, ky] of knots) { const d = Math.hypot((x - kx) * (along === 'x' ? 0.5 : 1), (y - ky) * (along === 'x' ? 1 : 0.5)); if (d < 1.6) c = tone.deep; else if (d < 2.6) c = tone.lo; }
    a.px(x0 + x, y0 + y, c);
  }
}

/** The settings cabinet: a 9-slice wooden frame (slice 12; the middle of each edge, 36 texels, is one period of its
 *  grain, so it repeats without a seam), stepped round corners, brass screws, a dark rebate and a lit lip round the opening. */
function cabinet() {
  const S = 60, B = 12, a = art(S, S);
  const inO = (x, y) => roundIn(x, y, S, S, 4);
  const corner = (x, y) => (x < B || x >= S - B) && (y < B || y >= S - B);
  grainWood(a, 0, 0, S, S, 7, 'x', (x, y) => inO(x, y) && (y < B || y >= S - B), { knotOK: corner, period: S - 2 * B });
  grainWood(a, 0, 0, S, S, 9, 'y', (x, y) => inO(x, y) && y >= B && y < S - B && (x < B || x >= S - B), { knotOK: () => false, period: S - 2 * B });
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (!inO(x, y)) { a.clear(x, y); continue; }
    const inner = x >= B && x < S - B && y >= B && y < S - B;
    if (inner) { a.clear(x, y); continue; }
    if (!inO(x - 1, y) || !inO(x + 1, y) || !inO(x, y - 1) || !inO(x, y + 1)) a.px(x, y, INK);
    else if (!inO(x, y - 2) || !inO(x - 2, y)) a.px(x, y, shade(W.hi, 1.08));
    else if (!inO(x, y + 2) || !inO(x + 2, y)) a.px(x, y, W.deep);
    // the opening: an ink line, a dark rebate (top / left: in shadow) and a lit lip (bottom / right)
    if (x >= B - 3 && x < S - B + 3 && y >= B - 3 && y < S - B + 3) {
      const ring = Math.max(B - 1 - x, x - (S - B), B - 1 - y, y - (S - B));
      if (ring === 0) a.px(x, y, INK);
      else if (ring === 1) a.px(x, y, (x < B - 1 || y < B - 1) ? W.dark : shade(W.hi, 1.04));
      else if (ring === 2) a.px(x, y, (x < B - 2 || y < B - 2) ? W.deep : W.lo);
    }
  }
  for (const [x, y] of [[3, 3], [S - 6, 3], [3, S - 6], [S - 6, S - 6]]) screw(a, x, y);
  return a;
}

/** An enamel plate with its thick side baked under it: 16 x 19 texels, 9-slice 5 5 8 5 (src/ui/pixui.css .ph-plate).
 *  The face: an ink rim with stepped corners, a lit top row and left column, a shaded bottom and right, a glint in the
 *  top-left corner, a chip to the iron at the bottom-left, optionally a pin-line 3 texels in. Under it the side: 2 rows
 *  of the enamel's dark edge and an ink foot. Pressed (dn): the face alone, its side gone (the CSS moves the plate down
 *  2 texels, so the face has sunk into where its side was). */
function plate(c, { pin = false, dn = false } = {}) {
  const S = 16, D = 2, a = art(S, S + D + 1), oy = 0;
  const inF = (x, y) => roundIn(x, y, S, S, 2);
  // the side: the face's silhouette dropped D rows, edged in ink, an ink foot under it
  if (!dn) {
    const F = (x, y) => x >= 0 && x < S && y >= 0 && y < S && inF(x, y);
    const drop = (x, y) => { for (let d = 1; d <= D + 1; d++) if (F(x, y - d)) return d; return 0; };
    const E = (x, y) => F(x, y) || drop(x, y) > 0;
    for (let y = S - 3; y < S + D + 1; y++) for (let x = 0; x < S; x++) {
      if (F(x, y)) continue;
      const d = drop(x, y);
      if (!d) continue;
      const edge = d === D + 1 || !E(x - 1, y) || !E(x + 1, y);
      a.px(x, y, edge ? INK : x % 5 === 2 ? shade(c.side, 0.85) : c.side);
    }
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (!inF(x, y)) continue;
    const e = !inF(x - 1, y) || !inF(x + 1, y) || !inF(x, y - 1) || !inF(x, y + 1);
    let k = c.base;
    if (e) k = INK; else if (y === 1) k = c.hi; else if (y >= S - 3) k = c.lo; else if (x === 1) k = c.hi; else if (x === S - 2) k = c.lo;
    if (pin && !e && (x === 3 || y === 3 || x === S - 4 || y === S - 4) && x >= 3 && y >= 3 && x <= S - 4 && y <= S - 4) k = c.pin;
    if (dn && !e && y === 1) k = c.base; // (pressed in: the lit top row falls into shade)
    a.px(x, y + oy, k);
  }
  // a glint (corner only, so the edges stay uniform) and a chip
  if (!dn) { a.px(2, 2, c.hi); a.px(3, 2, c.hi); }
  a.px(1, S - 4 + oy, c.chip); a.px(2, S - 3 + oy, c.chip);
  return a;
}
/** The face of a panel: cream enamel over plywood, brushed in long horizontal strokes (64 x 64, tiles seamlessly). */
function faceTile() {
  const S = 64, a = art(S, S), r = rng(41), base = hex(0xefe3c4);
  const rows = Array.from({ length: S }, () => ({ k: [1, 1, 1, 0.988, 1.01][Math.floor(r() * 5)], ph: r() * S, len: 10 + Math.floor(r() * 30) }));
  for (let y = 0; y < S; y++) {
    const R = rows[y];
    for (let x = 0; x < S; x++) {
      const inStroke = ((x - R.ph + S) % S) < R.len;
      a.px(x, y, shade(base, inStroke ? R.k : 1));
    }
  }
  return a;
}
/** A dark window behind glass: the inside of a box (ink-brown with faint long strokes), tiles at 32. */
function wellTile() {
  const S = 32, a = art(S, S), r = rng(5), base = hex(0x2a2024);
  for (let y = 0; y < S; y++) { const k = [1, 1, 0.94, 1.08][Math.floor(r() * 4)], ph = Math.floor(r() * S), len = 6 + Math.floor(r() * 14); for (let x = 0; x < S; x++) a.px(x, y, shade(base, ((x - ph + S) % S) < len ? k : 1)); }
  return a;
}
/** The tuning scale under a slider: cream strip, an ink frame, ticks every 4 texels, long red ones every 16. */
function dialTrack() {
  const w = 32, h = 10, a = art(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a.px(x, y, y === 0 || y === h - 1 ? INK : y === 1 ? hex(0xfaf2dc) : hex(0xeadcb6));
  for (let x = 0; x < w; x += 4) { const L = x % 16 === 0 ? 5 : 3; for (let y = 2; y < 2 + L; y++) a.px(x, y, x % 16 === 0 ? hex(0xb3262a) : hex(0x5e5046)); }
  for (let x = 0; x < w; x++) a.px(x, h - 2, hex(0xcdb88e));
  return a;
}
/** The slider's knob: a red needle over a knurled brass knob. */
function dialKnob() {
  const rows = [
    '...#r#...',
    '...#r#...',
    '...#r#...',
    '..##r##..',
    '.#YYYYY#.',
    '#YYyYyYy#',
    '#YyYyYyo#',
    '#yYyYyoo#',
    '#yyyyooo#',
    '.#ooooo#.',
    '..#####..',
  ];
  const a = art(9, 11);
  paintRows(a, rows, { '#': INK, r: hex(0xd83a2e), Y: BRASS.hi, y: BRASS.mid, o: BRASS.lo });
  return a;
}
/** A bakelite toggle switch, off (lever left) and on (lever right, the red lamp lit). */
function toggle(on) {
  const rows = on ? [
    '................',
    '.##############.',
    '#vvvvvvvvvvvvvv#',
    '#vs.vvvvvvv###v#',
    '#vvvvvvvvv#YY#v#',
    '#vv#####v#YY#vv#',
    '#v#ccccc#YY##R##',
    '#v#ccccc#y#.#RR#',
    '#vv#####vvvv##v#',
    '#vvvvvvvvvvvvvv#',
    '#ooooooooooooos#',
    '.##############.',
  ] : [
    '................',
    '.##############.',
    '#vvvvvvvvvvvvvv#',
    '#v###vvvvvvv.sv#',
    '#v#YY#vvvvvvvvv#',
    '#vv#YY#v#####vv#',
    '##q##YY#ccccc#v#',
    '#qq#.#y#ccccc#v#',
    '#v##vvvv#####vv#',
    '#vvvvvvvvvvvvvv#',
    '#sooooooooooooo#',
    '.##############.',
  ];
  const a = art(16, 12);
  paintRows(a, rows, { '#': INK, v: hex(0x5a3420), o: hex(0x3a2010), s: hex(0x8a909c), Y: hex(0xe8dcc0), y: hex(0xb8a888), c: on ? hex(0xf0e4c4) : hex(0xb8ac90), R: hex(0xf0503a), q: hex(0x6a2a22) });
  return a;
}
/** The hotbar: a wooden tool tray (9-slice, slice 6, the middle of its edges one 20-texel period of grain) with a brass
 *  guard on each corner. */
function tray() {
  const S = 32, a = art(S, S);
  const corner = (x, y) => (x < 6 || x >= S - 6) && (y < 6 || y >= S - 6);
  grainWood(a, 0, 0, S, S, 21, 'x', (x, y) => roundIn(x, y, S, S, 3), { period: S - 12, knotOK: corner });
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (!roundIn(x, y, S, S, 3)) continue;
    if (!roundIn(x - 1, y, S, S, 3) || !roundIn(x + 1, y, S, S, 3) || !roundIn(x, y - 1, S, S, 3) || !roundIn(x, y + 1, S, S, 3)) a.px(x, y, INK);
    else if (y === 1) a.px(x, y, W.hi);
    else if (y >= S - 3) a.px(x, y, W.deep);
  }
  // brass corner guards
  for (const [cx, cy, fx, fy] of [[1, 1, 1, 1], [S - 2, 1, -1, 1], [1, S - 2, 1, -1], [S - 2, S - 2, -1, -1]]) {
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4 - j; i++) {
      const x = cx + i * fx, y = cy + j * fy;
      if (!roundIn(x, y, S, S, 3) || !roundIn(x - 1, y, S, S, 3) || !roundIn(x + 1, y, S, S, 3) || !roundIn(x, y - 1, S, S, 3) || !roundIn(x, y + 1, S, S, 3)) continue;
      a.px(x, y, i + j === 3 ? BRASS.lo : (i === 0 || j === 0) && fy > 0 ? BRASS.hi : BRASS.mid);
    }
  }
  return a;
}
/** A sunken compartment (slice 4, edges uniform): shadowed top / left walls, a lit bottom / right lip, a quiet floor
 *  with a grain line every 4 texels; picked: a brass rim with lit corners. */
function cell(sel) {
  const S = 16, a = art(S, S);
  const floor = sel ? hex(0x6e4428) : hex(0x46281a), grainC = sel ? hex(0x5e3820) : hex(0x3c2214);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let c = floor;
    if (y % 4 === 1 && (x + 2 * y) % 8 !== 0) c = grainC;
    if (x === 0 || y === 0 || x === S - 1 || y === S - 1) c = sel ? BRASS.mid : INK;
    else if (x === 1 || y === 1) c = sel ? BRASS.lo : hex(0x1e1008);
    else if (x === 2 || y === 2) c = sel ? shade(floor, 0.78) : hex(0x2e180a);
    else if (x === S - 2 || y === S - 2) c = sel ? BRASS.hi : W.lo;
    a.px(x, y, c);
  }
  if (sel) { for (const [x, y] of [[0, 0], [S - 1, 0], [0, S - 1], [S - 1, S - 1]]) a.px(x, y, INK); a.px(1, 1, BRASS.hi); }
  return a;
}
/** Small hand-pixelled glyphs: the close cross, the pick pointer, the select arrow, a tick. */
function glyphs() {
  const out = {};
  const P = { '#': INK, C: hex(0xf8efd8), c: hex(0xcdb88e), Y: hex(0xffd23f), y: hex(0xc8962e), R: hex(0xd83a2e), r: hex(0x8c1e20), G: hex(0x9ce89c), g: hex(0x2f8a48) };
  const make = (rows) => { const a = art(rows[0].length, rows.length); paintRows(a, rows, P); return a; };
  out.x = make([
    '##.....##',
    '#C#...#C#',
    '.#C#.#C#.',
    '..#CCC#..',
    '...#C#...',
    '..#CcC#..',
    '.#Cc#cC#.',
    '#cc#.#cc#',
    '##.....##',
  ]);
  out.arrow = make([
    '##....',
    '#Y#...',
    '#YY#..',
    '#YYY#.',
    '#YYyy#',
    '#Yyy#.',
    '#yy#..',
    '#y#...',
    '##....',
  ]);
  out.down = make([
    '#######',
    '.#RRr#.',
    '..#r#..',
    '...#...',
  ]);
  out.tick = make([
    '......##',
    '.....#G#',
    '##..#Gg#',
    '#G##Gg#.',
    '.#GGg#..',
    '..#g#...',
    '...#....',
  ]);
  return out;
}

// ------------------------------------------------------------------ the object kit (owner: "never a block UI of plain boxes
// with text"): painted tin boxes with rolled rims, stamped beads, domed rivets and chipped paint; a dark enamel face;
// riveted enamel signs; a wooden crate; hanging celluloid tags with a brass eyelet on a twine string; tin tickets with a
// punched edge; rubber stamps; a brass pointing hand. Every 9-slice edge repeats with a period that divides its middle,
// so it tiles without a seam at any size.
export const TIN = {
  teal: { base: hex(0x2c5650), hi: hex(0x4c7c72), lo: hex(0x1c3a36), dk: hex(0x10221f) },
  red: { base: hex(0x962a22), hi: hex(0xbe4a38), lo: hex(0x681a16), dk: hex(0x3e0e0c) },
  navy: { base: hex(0x243060), hi: hex(0x3e5090), lo: hex(0x161e42), dk: hex(0x0c1228) },
  mustard: { base: hex(0xc08a26), hi: hex(0xe6b44a), lo: hex(0x8a5e18), dk: hex(0x4e320c) },
};
const RUST = [hex(0x9a5426), hex(0x6a3214), hex(0x3e1c0c)];
/** A domed rivet, 4 x 4 (lit top-left), with its hard shadow under the right. */
function rivet(a, x, y, M = STEEL) {
  paintRows(a, ['.ab.', 'abbc', 'bbcd', '.cd.'], { a: M.hi, b: M.mid, c: M.lo, d: M.dk || M.lo }, x, y);
  a.px(x + 1, y + 4, INK, 150); a.px(x + 2, y + 4, INK, 150); a.px(x + 4, y + 2, INK, 110);
}
/** Painted tin over steel: the box's rim (9-slice, slice 10; the middle of each edge is 28 texels, one period of the
 *  bead and the brush). Outside in: ink, the rolled lip (lit top / left, dark bottom / right), the flat with a stamped
 *  bead every 4 texels (a raised dot: lit, then its shade), a bevel down into the face and an ink keyline. A domed rivet
 *  in each corner; the paint is chipped to the steel and rust at two corners. Centre clear (the face is the panel's own
 *  background). */
function tinFrame(T, { chips = true } = {}) {
  const S = 48, B = 10, a = art(S, S);
  const inO = (x, y) => roundIn(x, y, S, S, 3);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (!inO(x, y)) continue;
    const ring = Math.min(x, y, S - 1 - x, S - 1 - y);
    if (ring >= B) continue;
    const lit = (y === ring || x === ring) && x + y < S - 1; // the top / left bands catch the light
    const edge = !inO(x - 1, y) || !inO(x + 1, y) || !inO(x, y - 1) || !inO(x, y + 1);
    const u = (y === ring || y === S - 1 - ring) ? x : y; // along the edge
    let c = T.base;
    if (edge || ring === 0) c = INK;
    else if (ring === 1) c = lit ? shade(T.hi, 1.12) : T.dk;
    else if (ring === 2) c = lit ? T.hi : T.lo;
    else if (ring === 5) c = (u % 4 === 1) ? (lit ? shade(T.hi, 1.1) : T.hi) : (u % 4 === 2) ? T.lo : T.base;
    else if (ring === 7) c = lit ? T.lo : T.hi; // the bevel down to the face: in shadow at the top / left
    else if (ring === 8) c = lit ? T.dk : T.base;
    else if (ring === 9) c = INK;
    else if (u % 14 === 3 && ring === 4) c = shade(T.base, 0.92); // brush marks
    a.px(x, y, c);
  }
  for (const [x, y] of [[3, 3], [S - 7, 3], [3, S - 7], [S - 7, S - 7]]) rivet(a, x, y);
  if (chips) { // worn to the steel at the top-right corner and down to rust at the bottom-left
    paintRows(a, ['..ab', '.abb', 'abc.'], { a: STEEL.hi, b: STEEL.mid, c: STEEL.lo }, S - 10, 1);
    paintRows(a, ['ab..', 'bbc.', '.cc.', '..c.'], { a: RUST[0], b: RUST[1], c: RUST[2] }, 1, S - 11);
  }
  return a;
}
/** Dark enamel over steel, brushed in long strokes (64 x 64, tiles seamlessly): the field of tin boxes and signs. */
function enamelFace(base = hex(0x262436)) {
  const S = 64, a = art(S, S), r = rng(77);
  const rows = Array.from({ length: S }, () => ({ k: [1, 1, 1, 0.9, 1.1][Math.floor(r() * 5)], ph: r() * S, len: 8 + Math.floor(r() * 26) }));
  for (let y = 0; y < S; y++) { const R = rows[y]; for (let x = 0; x < S; x++) a.px(x, y, shade(base, ((x - R.ph + S) % S) < R.len ? R.k : 1)); }
  return a;
}
/** An enamel sign with a brass rivet in each corner and a cream pin-line (9-slice 9 9 12 9; its 3-texel side baked
 *  under it). */
function sign(c, { rivets = BRASS } = {}) {
  const S = 32, D = 3, a = art(S, S + D);
  const inF = (x, y) => roundIn(x, y, S, S, 3);
  for (let y = S - 4; y < S + D; y++) for (let x = 0; x < S; x++) {
    if (inF(x, y) && y < S) continue;
    let d = 0; for (let k = 1; k <= D; k++) if (y - k >= 0 && y - k < S && inF(x, y - k)) { d = k; break; }
    if (!d) continue;
    a.px(x, y, d === D || x === 0 || x === S - 1 || !inF(Math.max(1, Math.min(S - 2, x)), y - d) ? INK : (x % 6 === 3 ? shade(c.side, 0.8) : c.side));
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (!inF(x, y)) continue;
    const e = !inF(x - 1, y) || !inF(x + 1, y) || !inF(x, y - 1) || !inF(x, y + 1);
    const ring = Math.min(x, y, S - 1 - x, S - 1 - y);
    let k = c.base;
    if (e) k = INK; else if (ring === 1) k = (y === 1 || x === 1) && x + y < S ? c.hi : c.lo;
    else if (ring === 4) k = c.pin;
    else if (ring === 5) k = shade(c.base, 0.85);
    a.px(x, y, k);
  }
  for (const [x, y] of [[2, 2], [S - 6, 2], [2, S - 6], [S - 6, S - 6]]) rivet(a, x, y, rivets);
  a.px(3, S - 2, c.chip); a.px(4, S - 2, c.chip); a.px(S - 2, 7, c.chip);
  return a;
}
/** A wooden crate's face frame (9-slice, slice 10, middles 28): four boards with their grain along them, end grain on the
 *  corner blocks, a gap line between board and corner, two nail heads a corner and one in the middle of each board. */
function crate() {
  const S = 48, B = 10, a = art(S, S);
  const inO = (x, y) => roundIn(x, y, S, S, 2);
  const corner = (x, y) => (x < B || x >= S - B) && (y < B || y >= S - B);
  grainWood(a, 0, 0, S, S, 31, 'x', (x, y) => inO(x, y) && (y < B || y >= S - B) && !corner(x, y), { period: 28, knotOK: () => false });
  grainWood(a, 0, 0, S, S, 33, 'y', (x, y) => inO(x, y) && (x < B || x >= S - B) && !corner(x, y), { period: 28, knotOK: () => false });
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (!inO(x, y)) continue;
    const ring = Math.min(x, y, S - 1 - x, S - 1 - y);
    if (ring >= B) continue;
    if (corner(x, y)) { // end grain: rings round the block's middle
      const cx = x < B ? 4.5 : S - 5.5, cy = y < B ? 4.5 : S - 5.5, d = Math.hypot(x - cx, y - cy);
      a.px(x, y, Math.floor(d) % 3 === 0 ? W.lo : Math.floor(d) % 3 === 1 ? W.mid : shade(W.mid, 1.08));
      if (x === B - 1 || x === S - B || y === B - 1 || y === S - B) a.px(x, y, W.dark);
    }
    const edge = !inO(x - 1, y) || !inO(x + 1, y) || !inO(x, y - 1) || !inO(x, y + 1);
    if (edge) a.px(x, y, INK);
    else if (ring === 1) a.px(x, y, (y === 1 || x === 1) && x + y < S ? W.hi : W.deep);
    else if (ring === B - 1) a.px(x, y, INK);
    else if (ring === B - 2) a.px(x, y, (y === B - 2 || x === B - 2) && x + y < S ? W.dark : W.hi);
  }
  const nail = (x, y) => { a.px(x, y, STEEL.hi); a.px(x + 1, y, STEEL.mid); a.px(x, y + 1, STEEL.mid); a.px(x + 1, y + 1, STEEL.dk); a.px(x + 2, y + 1, INK, 120); };
  for (const [x, y] of [[3, 3], [5, 6], [S - 6, 3], [S - 8, 6], [3, S - 6], [6, S - 8], [S - 6, S - 6], [S - 8, S - 9]]) nail(x, y);
  for (const [x, y] of [[23, 4], [23, S - 6], [4, 23], [S - 6, 23]]) nail(x, y);
  return a;
}
/** Planks for a crate's back board (64 x 32: two boards of 16, grain along x, an ink gap and a lit edge). */
function planks() {
  const a = art(64, 32);
  grainWood(a, 0, 0, 64, 16, 41, 'x', () => true, { period: 32, tone: { ...W, hi: shade(W.mid, 1.06) } });
  grainWood(a, 0, 16, 64, 16, 43, 'x', () => true, { period: 32, tone: { ...W, hi: shade(W.mid, 1.06) } });
  for (let x = 0; x < 64; x++) { a.px(x, 0, INK); a.px(x, 1, W.hi); a.px(x, 16, INK); a.px(x, 17, W.hi); a.px(x, 15, W.deep); a.px(x, 31, W.deep); }
  return a;
}
/** A hanging tag (celluloid on tin): its top corners clipped, an ink rim, a lit lip, a 2-texel side baked under it
 *  (9-slice 8 5 7 5, middles 10). The eyelet and the string are their own pieces. */
function tag(c) {
  const S = 20, D = 2, a = art(S, S + D);
  const inF = (x, y) => { if (x < 0 || y < 0 || x >= S || y >= S) return false; if (y < 5 && (x < 5 - y || x > S - 6 + y)) return false; return roundIn(x, y, S, S, 2) || y < 5; };
  for (let y = S - 3; y < S + D; y++) for (let x = 0; x < S; x++) {
    if (inF(x, y)) continue;
    let d = 0; for (let k = 1; k <= D; k++) if (inF(x, y - k)) { d = k; break; }
    if (d) a.px(x, y, d === D || !inF(x - 1, y - d) || !inF(x + 1, y - d) ? INK : c.side);
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (!inF(x, y)) continue;
    const e = !inF(x - 1, y) || !inF(x + 1, y) || !inF(x, y - 1) || !inF(x, y + 1);
    let k = c.base;
    if (e) k = INK; else if (!inF(x - 2, y) || !inF(x, y - 2)) k = c.hi; else if (!inF(x + 2, y) || !inF(x, y + 2)) k = c.lo;
    a.px(x, y, k);
  }
  a.px(2, S - 4, c.chip);
  return a;
}
/** A die-cut card tag (the salon's piece tag): the top corners clipped off at 45 degrees, quarter-round notches
 *  punched out of the bottom corners, an ink rim, a lit lip, a sewn stitch line round the inside and a 2-texel side
 *  baked under it (26 x 28, 9-slice 10 8 10 8, middles 8: the stitches repeat every 2). The eyelet and the string are
 *  their own pieces. */
function tagCut(c) {
  const S = 26, D = 2, a = art(S, S + D);
  const inF = (x, y) => {
    if (x < 0 || y < 0 || x >= S || y >= S) return false;
    if (y < 7 && (x < 7 - y || x > S - 8 + y)) return false;
    if (Math.hypot(x + 0.5, S - 0.5 - y) < 5 || Math.hypot(S - 0.5 - x, S - 0.5 - y) < 5) return false;
    return true;
  };
  for (let y = S - 6; y < S + D; y++) for (let x = 0; x < S; x++) {
    if (inF(x, y)) continue;
    let d = 0; for (let k = 1; k <= D; k++) if (inF(x, y - k)) { d = k; break; }
    if (d) a.px(x, y, d === D || !inF(x - 1, y - d) || !inF(x + 1, y - d) ? INK : c.side);
  }
  const edge = (x, y, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (Math.abs(i) + Math.abs(j) <= r && !inF(x + i, y + j)) return true; return false; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (!inF(x, y)) continue;
    let k = c.base;
    if (edge(x, y, 1)) k = INK;
    else if (!inF(x - 2, y) || !inF(x, y - 2) || !inF(x - 1, y - 1)) k = c.hi;
    else if (!inF(x + 2, y) || !inF(x, y + 2) || !inF(x + 1, y + 1)) k = c.lo;
    else if (edge(x, y, 4) && !edge(x, y, 3) && (x + y) % 2 === 0) k = c.hi; // the stitches
    a.px(x, y, k);
  }
  a.px(3, S - 9, c.chip); a.px(S - 5, 9, c.chip);
  return a;
}
/** The tag's brass eyelet (9 x 9, the hole see-through) and a twine string (4 x 8, tiles down). */
function eyelet() {
  const a = art(9, 9);
  paintRows(a, ['..#####..', '.#YYyyo#.', '#YY###oo#', '#Y#...#o#', '#y#...#o#', '#y#...#d#', '#oo###dd#', '.#oddddd#', '..#####..'],
    { '#': INK, Y: BRASS.hi, y: BRASS.mid, o: BRASS.lo, d: BRASS.dk });
  return a;
}
function twine() {
  const a = art(4, 8);
  paintRows(a, ['#LD#', '#LD#', '#DL#', '#DL#', '#LD#', '#LD#', '#DL#', '#DL#'].map((r, i) => (i % 4 === 1 ? r.replace('LD', 'Ld') : r)), { '#': INK, L: hex(0xe2cc94), D: hex(0x9a7a44), d: hex(0xb8965a) });
  return a;
}
/** A tin ticket: punched holes down its left edge and a dashed tear line, its side baked under it (9-slice 5 5 7 8,
 *  middles 12: the holes repeat every 4). */
function ticket(c) {
  const S = 24, D = 2, a = art(S, S + D);
  const hole = (x, y) => x >= 1 && x <= 2 && (y - 5) % 4 >= 1 && (y - 5) % 4 <= 2 && y >= 5 && y < S - 3;
  const inF = (x, y) => x >= 0 && y >= 0 && x < S && y < S && roundIn(x, y, S, S, 1) && !hole(x, y);
  for (let y = S - 2; y < S + D; y++) for (let x = 0; x < S; x++) {
    if (inF(x, y)) continue;
    let d = 0; for (let k = 1; k <= D; k++) if (inF(x, y - k)) { d = k; break; }
    if (d) a.px(x, y, d === D || x === 0 || x === S - 1 ? INK : c.side);
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (!inF(x, y)) continue;
    const e = !inF(x - 1, y) || !inF(x + 1, y) || !inF(x, y - 1) || !inF(x, y + 1);
    let k = c.base;
    if (e) k = INK; else if (y === 1 || x === 1) k = c.hi; else if (y === S - 2 || x === S - 2) k = c.lo;
    else if (x === 5 && y % 2 === 0 && y > 1 && y < S - 2) k = c.lo; // the tear line
    a.px(x, y, k);
  }
  return a;
}
/** A rubber stamp's frame: a double rule, ink-starved in places (9-slice 5, middles 10, transparent inside). */
function stampFrame(col) {
  const S = 20, a = art(S, S);
  const starve = (u, r) => (u * 7 + r * 3) % 10 === 4 || (u * 3 + r) % 10 === 8;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const ring = Math.min(x, y, S - 1 - x, S - 1 - y), u = (y === ring || y === S - 1 - ring) ? x : y;
    if ((x === 0 || x === S - 1) && (y === 0 || y === S - 1)) continue; // notched corners
    if ((ring === 0 || ring === 1 || ring === 3) && !starve(u, ring)) a.px(x, y, col);
  }
  return a;
}
/** A brass pointing hand (a printer's fist), 24 x 13, pointing right (CSS mirrors it for left). */
function hand() {
  const a = art(24, 13);
  paintRows(a, [
    '.....#########..........',
    '.....#YYYYYYY##########.',
    '######YyyyyyyYYYYYYYYYY#',
    '#Ccc##Yyyyyyyyyyyyyyyyy#',
    '#Ccc##Yyyyyyyooooooooo#.',
    '#Ckc##Yyyyyy##########..',
    '#Ccc##Yyyyyo#...........',
    '#Ccc##Y#####o#..........',
    '#Ckc##Yyyyyyo#..........',
    '#Ccc##Y#####o#..........',
    '#Ccc##Yyyyyoo#..........',
    '#####.#ooooo#...........',
    '......#####.............',
  ], { '#': INK, Y: BRASS.hi, y: BRASS.mid, o: BRASS.lo, C: hex(0xfcf4de), c: hex(0xcdb88e), k: INK });
  return a;
}

/** Colour swatches as things (the salon): a wooden thread spool (14 x 18) and a dye bottle (14 x 20). Each is a sprite
 *  with a see-through window plus the window's mask: the colour is painted under the sprite through the mask, so one
 *  sprite serves every colour. The sprite's own shading over the window is ink at part alpha (the turns of thread, the
 *  glass's dark side) and one hard cream glint. */
function spool() {
  const a = art(14, 18), m = art(14, 18);
  const F = { '#': INK, h: W.hi, m: W.mid, l: W.lo, d: W.deep };
  paintRows(a, ['##############', '#hhhhhhhhhhhm#', '#mmmmmmmmmmml#', '##############'], F, 0, 0);
  paintRows(a, ['##############', '#hmmmmmmmmmml#', '#lllllllllldd#', '##############'], F, 0, 14);
  for (let y = 4; y < 14; y++) {
    a.px(1, y, INK); a.px(12, y, INK);
    for (let x = 2; x < 12; x++) {
      m.px(x, y, INK);
      if (x === 2) a.px(x, y, hex(0xfcf4de), 70);
      else if (x >= 10) a.px(x, y, INK, x === 11 ? 120 : 70);
      else if ((x + y * 3) % 4 === 0) a.px(x, y, INK, 40); // the turns of thread
    }
  }
  for (let x = 2; x < 12; x++) a.px(x, 4, INK, 90); // under the top flange
  a.px(3, 5, hex(0xfcf4de), 150); a.px(3, 6, hex(0xfcf4de), 150);
  return { a, m };
}
function bottle() {
  const a = art(14, 20), m = art(14, 20);
  paintRows(a, [
    '....######....',
    '....#yYyo#....',
    '....#oyoo#....',
    '....######....',
    '.....#gg#.....',
    '.....#gg#.....',
    '...##gggg##...',
    '..#gggggggg#..',
    '.#..........#.',
    '.#..........#.',
    '.#..........#.',
    '.#..........#.',
    '.#.CCCCCCCC.#.',
    '.#.CkkkkkCc.#.',
    '.#.CCCCCCCc.#.',
    '.#.Ckkk.CCc.#.',
    '.#.ccccccccc#.',
    '.#..........#.',
    '.#..........#.',
    '..##########..',
  ], { '#': INK, Y: BRASS.hi, y: BRASS.mid, o: BRASS.lo, g: hex(0xb8c8c0), C: hex(0xf4e8cc), c: hex(0xcdb88e), k: hex(0x4a2346) });
  for (let y = 8; y < 19; y++) for (let x = 2; x < 12; x++) {
    if (y >= 12 && y <= 16 && x >= 3 && x <= 11) continue; // the label covers it
    m.px(x, y, INK);
    if (x >= 10) a.px(x, y, INK, x === 11 ? 120 : 60);
    else if (y === 8) a.px(x, y, INK, 80); // the meniscus
  }
  for (let y = 9; y < 12; y++) a.px(3, y, hex(0xfcf4de), 160);
  return { a, m };
}

/** A viewing window for an item's turning render (9-slice 6, middles 12): a brass bezel with four slotted screws, an
 *  ink keyline and a dark glass well shaded down from the top, one hard glint in the top-left corner. */
function win() {
  const S = 24, B = 6, a = art(S, S);
  const glass = hex(0x1c1a26), glassHi = hex(0x2a2838), glassLo = hex(0x141219);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (!roundIn(x, y, S, S, 2)) continue;
    const ring = Math.min(x, y, S - 1 - x, S - 1 - y), lit = (y === ring || x === ring) && x + y < S - 1;
    let c = glass;
    if (ring === 0) c = INK;
    else if (ring === 1) c = lit ? BRASS.hi : BRASS.lo;
    else if (ring === 2 || ring === 3) c = BRASS.mid;
    else if (ring === 4) c = lit ? BRASS.dk : BRASS.hi;
    else if (ring === 5) c = INK;
    else c = y < 9 ? glassHi : y > S - 9 ? glassLo : glass;
    if (!roundIn(x - 1, y, S, S, 2) || !roundIn(x + 1, y, S, S, 2) || !roundIn(x, y - 1, S, S, 2) || !roundIn(x, y + 1, S, S, 2)) c = INK;
    a.px(x, y, c);
  }
  for (const [x, y] of [[1, 1], [S - 4, 1], [1, S - 4], [S - 4, S - 4]]) screw(a, x, y, STEEL);
  a.px(6, 6, hex(0x5a5670)); a.px(7, 6, hex(0x46425a)); a.px(6, 7, hex(0x46425a));
  return a;
}
/** A tool-tray compartment (9-slice 5, middles 10): the wooden dividers' tops, the inner walls (in shadow at the top and
 *  left, lit at the bottom and right) and a green baize floor with a woven nap repeating every 5 texels; picked: the
 *  divider tops brass. */
function bay(sel) {
  const S = 20, a = art(S, S);
  const baize = hex(0x2c5a40), bzLo = hex(0x234a34), bzHi = hex(0x356a4c);
  const top = sel ? BRASS : { hi: W.hi, mid: W.mid, lo: W.lo, dk: W.deep };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const ring = Math.min(x, y, S - 1 - x, S - 1 - y), tl = (y === ring || x === ring) && x + y < S - 1;
    let c;
    if (ring === 0) c = INK;
    else if (ring === 1) c = tl ? top.hi : top.mid;
    else if (ring === 2) c = tl ? top.mid : top.lo;
    else if (ring === 3) c = tl ? hex(0x1e1008) : W.lo;
    else if (ring === 4) c = tl ? hex(0x163222) : bzHi;
    else c = (x + 2 * y) % 5 === 0 ? bzLo : (3 * x + y) % 10 === 7 ? bzHi : baize;
    a.px(x, y, c);
  }
  for (const [x, y] of [[0, 0], [S - 1, 0], [0, S - 1], [S - 1, S - 1]]) a.clear(x, y);
  return a;
}

/** A card-file tab divider (9-slice 5 4 3 4, middles 12 x 8): rounded top corners, an ink rim, a lit top lip, the
 *  card's edge shading down the sides; open at the bottom where it goes down into the file. */
function fileTab(c) {
  const Wd = 20, H = 16, a = art(Wd, H);
  const inF = (x, y) => x >= 0 && x < Wd && y >= 0 && y < H && (y >= 3 || roundIn(x, y, Wd, 8, 3));
  for (let y = 0; y < H; y++) for (let x = 0; x < Wd; x++) {
    if (!inF(x, y)) continue;
    const e = !inF(x - 1, y) || !inF(x + 1, y) || !inF(x, y - 1);
    let k = c.base;
    if (e) k = INK; else if (!inF(x, y - 2) || (!inF(x - 2, y) && y < 4)) k = c.hi; else if (!inF(x + 2, y)) k = c.lo;
    else if (x === 1 || (y > 2 && !inF(x - 2, y))) k = c.hi;
    if (y === H - 1) k = shade(c.lo, 0.85);
    a.px(x, y, k);
  }
  a.px(3, 4, c.chip);
  return a;
}

let installed = false;
function textures() {
  const r = document.documentElement.style;
  const set = (k, a) => r.setProperty(k, artURL(a));
  set('--ph-cab', cabinet());
  set('--ph-face', faceTile());
  set('--ph-well', wellTile());
  for (const k of Object.keys(ENAMEL)) {
    set(`--ph-${k}`, plate(ENAMEL[k]));
    set(`--ph-${k}-dn`, plate(ENAMEL[k], { dn: true }));
    set(`--ph-${k}-pin`, plate(ENAMEL[k], { pin: true }));
  }
  set('--ph-plate', plate(ENAMEL.navy, { pin: true }));
  set('--ph-dial', dialTrack());
  set('--ph-knob', dialKnob());
  set('--ph-tog-off', toggle(false));
  set('--ph-tog-on', toggle(true));
  set('--ph-tray', tray());
  set('--ph-cell', cell(false));
  set('--ph-cell-sel', cell(true));
  const G = glyphs();
  for (const k of Object.keys(G)) set(`--ph-g-${k}`, G[k]);
  // the object kit
  for (const k of Object.keys(TIN)) set(`--ph-tin-${k}`, tinFrame(TIN[k]));
  set('--ph-enamel-dk', enamelFace());
  set('--ph-enamel-wine', enamelFace(hex(0x3a1e26)));
  for (const k of Object.keys(ENAMEL)) set(`--ph-sign-${k}`, sign(ENAMEL[k]));
  set('--ph-crate', crate());
  set('--ph-planks', planks());
  for (const k of Object.keys(ENAMEL)) set(`--ph-tag-${k}`, tag(ENAMEL[k]));
  for (const k of ['plum', 'rose', 'cream']) set(`--ph-tagcut-${k}`, tagCut(ENAMEL[k]));
  for (const k of ['cream', 'red', 'navy', 'green', 'gold']) set(`--ph-ticket-${k}`, ticket(ENAMEL[k]));
  set('--ph-eyelet', eyelet());
  set('--ph-twine', twine());
  set('--ph-stamp-red', stampFrame(hex(0xc0302a)));
  set('--ph-stamp-green', stampFrame(hex(0x2f7a48)));
  set('--ph-stamp-navy', stampFrame(hex(0x26346e)));
  set('--ph-stamp-gold', stampFrame(hex(0xffd23f)));
  set('--ph-hand', hand());
  for (const k of ['cream', 'rose', 'plum', 'navy']) set(`--ph-ftab-${k}`, fileTab(ENAMEL[k]));
  set('--ph-win', win()); set('--ph-bay', bay(false)); set('--ph-bay-sel', bay(true));
  { const S = spool(), B = bottle(); set('--ph-spool', S.a); set('--ph-spool-m', S.m); set('--ph-bottle', B.a); set('--ph-bottle-m', B.m); }
}

// ------------------------------------------------------------------ press feedback (delegated)
const PRESS = '.ph-press, #pause button, #share .panel button, .ui-btn, #daysum button, #hotbar .slot';
function onDown(e) {
  const b = e.target.closest?.(PRESS);
  if (!b || b.disabled) return;
  b.classList.add('ph-down');
  const slot = b.matches('#hotbar .slot');
  knock(slot ? 'wood' : 'press', slot ? 0.6 : 0.8);
  if (!slot) {
    const R = b.getBoundingClientRect();
    dust(R.left + R.width / 2, R.bottom, { n: 3, chips: 1, spread: Math.min(60, R.width / 3), s: texel() });
  }
  const up = () => { b.classList.remove('ph-down'); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); };
  addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
}
let lastHover = null;
function onOver(e) {
  const b = e.target.closest?.('#pause button, #share .panel button, .ui-btn, #daysum button, .ph-press');
  if (b === lastHover) return;
  lastHover = b;
  if (b && e.pointerType !== 'touch') knock('hover', 0.5);
}

// ------------------------------------------------------------------ keyboard / gamepad focus inside open panels
const openPanel = () => ['pause', 'share'].map((id) => document.getElementById(id)).find((el) => el && !el.classList.contains('hidden'))
  || document.querySelector('.ui-modal') || document.querySelector('.tm-credits');
const focusables = (root) => [...root.querySelectorAll('button, input, select, textarea, [tabindex="0"]')].filter((el) => !el.disabled && el.offsetParent !== null && !el.closest('.hidden'));
function moveFocus(d) {
  const P = openPanel();
  if (!P) return false;
  const F = focusables(P);
  if (!F.length) return false;
  const i = F.indexOf(document.activeElement);
  const n = F[i < 0 ? (d > 0 ? 0 : F.length - 1) : (i + d + F.length) % F.length];
  n.focus({ preventScroll: false });
  return true;
}
function onKey(e) {
  if (!openPanel()) return;
  const a = document.activeElement, k = e.key;
  if (k !== 'ArrowDown' && k !== 'ArrowUp') return;
  if (a?.tagName === 'SELECT' || a?.tagName === 'TEXTAREA') return;
  if (moveFocus(k === 'ArrowDown' ? 1 : -1)) e.preventDefault();
}
// a pad: d-pad / left stick = arrow keys, A = Enter (click), B = Escape; only while a menu or panel is up
const pad = { held: {}, t: 0 };
const keyTo = (key) => {
  const t = document.activeElement && document.activeElement !== document.body ? document.activeElement : window;
  const ev = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  t.dispatchEvent(ev);
  if (key === 'Enter' && !ev.defaultPrevented && document.activeElement?.matches?.('button')) document.activeElement.click();
  if ((key === 'ArrowLeft' || key === 'ArrowRight') && document.activeElement?.type === 'range') {
    const r = document.activeElement; r.value = +r.value + (key === 'ArrowRight' ? 1 : -1) * (+r.step || 0.05) * 4; r.dispatchEvent(new Event('input', { bubbles: true }));
  }
};
function pollPad(t) {
  requestAnimationFrame(pollPad);
  const P = navigator.getGamepads?.() || [];
  const g = [...P].find((p) => p && p.connected);
  if (!g) return;
  const title = document.querySelector('#title .tm:not(.off):not(.leaving)') && !document.querySelector('.dr-root, #dressing:not(.hidden)');
  if (!openPanel() && !title) return;
  const ax = g.axes[0] || 0, ay = g.axes[1] || 0, B = (i) => !!g.buttons[i]?.pressed;
  const want = { ArrowUp: B(12) || ay < -0.55, ArrowDown: B(13) || ay > 0.55, ArrowLeft: B(14) || ax < -0.55, ArrowRight: B(15) || ax > 0.55, Enter: B(0), Escape: B(1) };
  for (const [k, on] of Object.entries(want)) {
    const h = pad.held[k];
    if (on && (!h || (k.startsWith('Arrow') && t - h > 340))) {
      pad.held[k] = h ? t - 240 : t; // auto-repeat for the arrows
      if (k.startsWith('Arrow') && openPanel() && (k === 'ArrowUp' || k === 'ArrowDown') && document.activeElement?.tagName !== 'SELECT') moveFocus(k === 'ArrowDown' ? 1 : -1);
      else keyTo(k);
    } else if (!on) delete pad.held[k];
  }
}

// ------------------------------------------------------------------ panels swing shut instead of vanishing
// (#pause / #share are hidden by a class from many places: when it goes on, it's held off for the closing swing)
function closeSwing(id) {
  const el = document.getElementById(id);
  if (!el) return;
  let busy = false;
  new MutationObserver(() => {
    if (busy || !el.classList.contains('hidden') || el.dataset.phWas !== '1') { el.dataset.phWas = el.classList.contains('hidden') ? '0' : '1'; return; }
    busy = true;
    el.classList.remove('hidden'); el.classList.add('ph-closing');
    knock('wood', 0.45);
    setTimeout(() => { el.classList.remove('ph-closing'); el.classList.add('hidden'); el.dataset.phWas = '0'; busy = false; }, 220);
  }).observe(el, { attributes: true, attributeFilter: ['class'] });
  el.dataset.phWas = el.classList.contains('hidden') ? '0' : '1';
}

/** Once: the textures, the parallax, the press feedback and the focus helpers. */
export function installPhys() {
  if (installed) return;
  installed = true;
  textures();
  addEventListener('pointermove', onPointer, { passive: true });
  addEventListener('pointerdown', onDown, true);
  addEventListener('pointerover', onOver, { passive: true });
  addEventListener('keydown', onKey);
  document.body.classList.add('phys-ui');
  closeSwing('pause'); closeSwing('share');
  requestAnimationFrame(pollPad);
}
