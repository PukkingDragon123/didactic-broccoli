// Menacing manga onomatopoeia as pixel-art sprites (an affectionate homage to a certain bizarre manga's lettering, all
// original): ゴゴゴ rumbling up beside a tense customer, ドドド thumping over a rival, a big ドン! on an impact, a バーン!
// slam card on a reveal. ゴ, ド, ン, バ, ー and ! are hand-pixelled on a 24 px grid (src/jojo/glyphs.js; anything else
// falls back to DotGothic16 at its own grid, doubled); each is baked once per colour and lean with a two-texel ink
// outline, a chunky four-texel extruded side (lit right face, darker bottom face, its own ink edge), a hard offset
// shadow and a lighter face in flat bands with a one-texel highlight. They are drawn on one overlay canvas at a whole
// number of screen pixels per art pixel, anchored to points in the world (a head, a capsule, a machine) or the screen.
// Motion is stepped, like the anime: the glyphs step in from just beside their spot in staggered steps and land with
// a thump (a sound per glyph), stack up a diagonal (each pair a size bigger), pulse a size up on the beat, rock between
// two baked leans (never resampled), ゴ trembles and ド stomps; they step back out at the end. No smoothing, no glows,
// no dithered dissolves. Kept light (owner): three glyphs a column, four up at once at most (a word counts as one),
// small, and gone within about two seconds.
//   const K = new Kana(game);   K.spawn({ kind: 'go' | 'do' | 'don' | 'ban' | 'bam' | 'zun' | 'gyu' | 'ka', at, n, dur, side, size })
//   at: Vector3 | Human (h.headTop) | Npc (n.h) | () => Vector3 | null (screen: [x, y] as 0..1 fractions; px: screen
//   pixels per art pixel there), text: a word instead of the kind's own
//   K.update(dt)  (Game.updaters)   K.clear()
import * as THREE from 'three';
import { audio } from '../core/audio.js';
import { GLYPHS } from './glyphs.js';
import { maskPx } from '../gfx/pixfont.js';

// palettes: ink outline, side (bottom face), side (right face), face dark band, face base, face light band, highlight
const PAL = {
  go: ['#12061c', '#2a0e48', '#4a1c7c', '#6e2cb0', '#9a4ce4', '#c88cff', '#f4e4ff'],
  gom: ['#1c0614', '#480c32', '#7a1450', '#b01e6c', '#e83a8e', '#ff8ec2', '#fff0f6'],
  do: ['#1c0614', '#480c32', '#7a1450', '#b01e6c', '#ec3c8c', '#ff9cc8', '#fff0f6'],
  don: ['#1e1004', '#5a3004', '#8a5408', '#c07e10', '#f0b628', '#ffe27a', '#fffbe0'],
  ban: ['#1e0606', '#4e0c08', '#801a10', '#b42a18', '#ec4a26', '#ffa070', '#fff0e2'],
  zun: ['#06141a', '#0a2e36', '#145a62', '#1a868e', '#28b0b0', '#8ae8d8', '#eafffa'],
  ink: ['#f4ead6', '#8a7a68', '#b0a08c', '#241a1e', '#3a2c30', '#5a4a4a', '#7a6a66'], // ink lettering, paper outline
};
// a column alternates two colours glyph by glyph (purple and magenta for ゴ, magenta and purple for ド)
const ALT = { go: 'gom', gom: 'go', do: 'go' };
/** What each kind writes: a repeated glyph rising in a column, or one word read left to right. */
const KINDS = {
  go: { ch: 'ゴ', col: true, n: 3, h: 0.42, jit: 1, s: 1 },
  do: { ch: 'ド', col: true, n: 3, h: 0.42, jit: 0, stomp: true, s: 1 },
  don: { word: 'ドン!', h: 0.42, jit: 0, pal: 'don', s: 1.3, slam: true },
  ban: { word: 'バーン!', h: 0.36, jit: 0, pal: 'ban', s: 1.2, slam: true },
  bam: { word: 'バーン!', h: 0.4, jit: 0, pal: 'ban', s: 1, slam: true, card: 'BAM!' },
  zun: { word: 'ズン', h: 0.34, jit: 1, pal: 'zun', s: 1 },
  gyu: { word: 'ギュッ', h: 0.3, jit: 1, pal: 'do', s: 1 },
  ka: { word: 'カッ!', h: 0.36, jit: 0, pal: 'don', s: 1.1, slam: true },
};
const LEANS = [-0.12, 0, 0.12]; // radians, baked (index 0 / 1 / 2)
const BEAT = 0.36; // s: the pulse, matched to the menace rumble
const MARCH = [1, 0.42, 0.14, 0]; // the march in, step by step (a fraction of the way from the edge)
const STEP = 0.045; // s a march step
const EXT = 4, OUT = 2, SHADOW = 3; // extrude depth, outline width, shadow offset beyond the extrude (texels)

let fontReady = false;
try {
  document.fonts?.load('16px "DotGothic16"', 'ゴドンバーズギュッカ!').then(() => { fontReady = true; for (const k in CACHE) if (!k.startsWith('#')) delete CACHE[k]; }, () => {});
} catch { /* no font loading API */ }
void fontReady;
const CACHE = {};

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/** A glyph's mask on its grid: the hand-pixelled one, or DotGothic16 at 16 px doubled (2x2 texels a font pixel). */
function maskOf(ch, hand) {
  if (hand && GLYPHS[ch]) {
    const rows = GLYPHS[ch], h = rows.length, w = rows[0].length, m = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y * w + x] = rows[y][x] === '#' ? 1 : 0;
    return { m, w, h, adv: w + 2 };
  }
  const src = document.createElement('canvas');
  src.width = 20; src.height = 22;
  const sg = src.getContext('2d', { willReadFrequently: true });
  sg.font = '16px "DotGothic16"'; sg.textBaseline = 'alphabetic'; sg.fillStyle = '#000';
  sg.fillText(ch, 2, 17);
  const a = sg.getImageData(0, 0, 20, 22).data;
  const w = 40, h = 44, m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y * w + x] = a[((y >> 1) * 20 + (x >> 1)) * 4 + 3] > 96 ? 1 : 0;
  return { m, w, h, adv: 34 };
}

/**
 * Bake one glyph in one palette at one lean: { c, w, h, ox, oy, adv } (ox / oy: where the glyph's own grid sits in the
 * sprite). The mask is leant (nearest sampling on the art grid), slanted a texel every eight rows, then shaded and
 * outlined, extruded and shadowed as in the header.
 */
export function bake(ch, palName, lean = 1, hand = true) {
  const key = (hand && GLYPHS[ch] ? '#' : '') + ch + '|' + palName + '|' + lean;
  if (CACHE[key]) return CACHE[key];
  const g0 = maskOf(ch, hand);
  const P = OUT + 1, SL = Math.ceil(g0.h / 8);
  const W = g0.w + SL + P * 2 + EXT + SHADOW + 2, H = g0.h + P * 2 + EXT + SHADOW + 2;
  const m = new Uint8Array(W * H);
  const a = LEANS[lean] || 0, ca = Math.cos(a), sa = Math.sin(a), cx = g0.w / 2, cy = g0.h / 2;
  let y0 = H, y1 = 0;
  for (let y = 0; y < g0.h; y++) for (let x = 0; x < g0.w; x++) {
    // (inverse lean: which source texel lands here)
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
    const sx = Math.floor(cx + dx * ca + dy * sa), sy = Math.floor(cy - dx * sa + dy * ca);
    if (sx < 0 || sy < 0 || sx >= g0.w || sy >= g0.h || !g0.m[sy * g0.w + sx]) continue;
    const X = x + P + Math.floor((g0.h - y) / 8), Y = y + P;
    m[Y * W + X] = 1; y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
  }
  const M = (x, y) => x >= 0 && y >= 0 && x < W && y < H && m[y * W + x] === 1;
  // the body: the letter and its outline (a rounded two-texel dilation)
  const body = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let on = 0;
    for (let j = -OUT; j <= OUT && !on; j++) for (let i = -OUT; i <= OUT; i++) if (Math.abs(i) + Math.abs(j) <= OUT + 1 && M(x + i, y + j)) { on = 1; break; }
    body[y * W + x] = on;
  }
  const B = (x, y) => x >= 0 && y >= 0 && x < W && y < H && body[y * W + x] === 1;
  const ext = new Uint8Array(W * H); // the extruded side: the body pushed down-right one to EXT texels
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (B(x, y)) continue;
    for (let d = 1; d <= EXT; d++) if (B(x - d, y - d)) { ext[y * W + x] = d; break; }
  }
  const E = (x, y) => x >= 0 && y >= 0 && x < W && y < H && (ext[y * W + x] > 0 || body[y * W + x] === 1);
  const C = (PAL[palName] || PAL.go).map(hex);
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const og = out.getContext('2d');
  const img = og.createImageData(W, H), d = img.data;
  const set = (x, y, c, al = 255) => { const i = (y * W + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = al; };
  // the hard shadow: the whole block (body and side) SHADOW texels further down-right, ink at part alpha
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!E(x, y) && E(x - SHADOW, y - SHADOW)) set(x, y, C[0], 120);
  // the side: ink round its edge; under a horizontal stroke the darker bottom face, beside a vertical one the lit side
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = ext[y * W + x];
    if (!k) continue;
    const edge = !E(x + 1, y) || !E(x, y + 1) || !E(x + 1, y + 1) || k === EXT;
    let up = 99, lf = 99;
    for (let j = 1; j <= EXT + 1; j++) if (B(x, y - j)) { up = j; break; }
    for (let i = 1; i <= EXT + 1; i++) if (B(x - i, y)) { lf = i; break; }
    set(x, y, edge ? C[0] : up <= lf ? C[1] : C[2]);
  }
  // the outline
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (B(x, y) && !M(x, y)) set(x, y, C[0]);
  // the face: flat bands (light top, base middle, dark foot), a highlight along the top and left edges, a dark texel
  // under every overhang
  const span = Math.max(1, y1 - y0);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!M(x, y)) continue;
    const k = (y - y0) / span;
    let c = k < 0.4 ? C[5] : k < 0.74 ? C[4] : C[3];
    if (!M(x, y - 1)) c = C[6];
    else if (!M(x, y + 1)) c = C[3];
    else if (!M(x - 1, y)) c = k < 0.74 ? C[6] : C[5];
    else if (!M(x + 1, y)) c = k < 0.4 ? C[4] : C[3];
    set(x, y, c);
  }
  og.putImageData(img, 0, 0);
  const r = { c: out, w: W, h: H, ox: P, oy: P, adv: g0.adv, gh: g0.h };
  CACHE[key] = r;
  return r;
}

/** The slam card behind a word (バーン! BAM!): a spiky burst with an ink rim and a hard shadow, the kicker in Alagard. */
function bakeCard(w, h, sub, palName) {
  const key = 'card|' + w + 'x' + h + '|' + sub + '|' + palName;
  if (CACHE[key]) return CACHE[key];
  const W = w + 14, H = h + 14, cx = w / 2, cy = h / 2;
  const C = (PAL[palName] || PAL.ban).map(hex), yel = hex('#ffd23f'), yel2 = hex('#fff2a8'), red = hex('#e8402a');
  // 14 spikes, long and short by turns, each a hand-set length (so the silhouette reads designed, not random)
  const SP = [1, 0.78, 0.94, 0.72, 1, 0.8, 0.9, 0.74, 0.98, 0.76, 0.92, 0.7, 1, 0.8];
  const R = (ang, sc) => {
    const n = SP.length, f = ((ang / (Math.PI * 2)) % 1 + 1) % 1 * n, i = Math.floor(f), u = f - i;
    const tip = (j) => SP[j % n];
    // a star: the radius dips to the inner ring halfway between tips
    const dip = 0.66;
    const r = u < 0.5 ? tip(i) + (dip - tip(i)) * (u / 0.5) : dip + (tip(i + 1) - dip) * ((u - 0.5) / 0.5);
    return r * sc;
  };
  const inS = (x, y, sc) => { const dx = (x + 0.5 - cx) / (w / 2), dy = (y + 0.5 - cy) / (h / 2); return Math.hypot(dx, dy) <= R(Math.atan2(dy, dx) + Math.PI, sc); };
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d'), img = g.createImageData(W, H), d = img.data;
  const set = (x, y, col, al = 255) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = al; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inS(x, y, 1)) set(x + 6, y + 6, C[0], 130);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!inS(x, y, 1)) continue;
    const rim = !inS(x - 2, y, 1) || !inS(x + 2, y, 1) || !inS(x, y - 2, 1) || !inS(x, y + 2, 1);
    set(x + 2, y + 2, rim ? C[0] : inS(x, y, 0.8) ? (inS(x, y, 0.62) ? yel2 : yel) : red);
  }
  // the kicker under the word, Alagard at its own grid, inked round
  if (sub) {
    const px = maskPx(sub);
    const tw = px.reduce((m, p) => Math.max(m, p[0] + 1), 0), ox = Math.round(2 + cx - tw / 2), oy = Math.round(2 + h * 0.74 - 5);
    for (const [x, y] of px) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) set(ox + x + i, oy + y + j, C[0]);
    for (const [x, y] of px) set(ox + x, oy + y, hex('#fffbe8'));
  }
  g.putImageData(img, 0, 0);
  const r = { c, w: W, h: H };
  CACHE[key] = r;
  return r;
}

const _v = new THREE.Vector3();
let SEQ = 1;
const rnd = (s) => { s = Math.sin(s * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

export class Kana {
  constructor(game) {
    this.game = game;
    this.items = [];
    const c = this.canvas = document.createElement('canvas');
    c.id = 'kana-fx';
    c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:6;image-rendering:pixelated;display:none';
    document.body.appendChild(c);
    this.g = c.getContext('2d');
    this.dirty = false;
  }

  /**
   * Spawn a burst of lettering. opts: kind, at (see header), screen [x, y] (0..1), n (glyphs in a column), dur (s),
   * side (+1 right of the anchor, -1 left; default random), size (x the kind's world height), sound (true), lift (m
   * above the anchor), delay (s). Returns a handle { stop() }.
   */
  spawn(o = {}) {
    const K = KINDS[o.kind] || KINDS.go;
    const pal = o.pal || K.pal || o.kind || 'go';
    // kept light (owner): three glyphs a column at most, smaller, shorter
    const glyphs = K.col && !o.text ? Array.from({ length: Math.max(1, Math.min(3, o.n ?? K.n)) }, () => K.ch) : [...(o.text || K.word || K.ch)];
    const it = {
      id: SEQ++, kind: o.kind || 'go', K, pal, glyphs, col: !!K.col && !o.text,
      at: o.at || null, screen: o.screen || null, t: -(o.delay || 0), dur: Math.min(2.2, o.dur ?? 1.8),
      side: o.side ?? (Math.random() < 0.5 ? -1 : 1), size: (o.size ?? 1) * 0.72, lift: o.lift ?? 0, seed: Math.random() * 100,
      offset: o.offset || null, px: o.px || 0, sound: o.sound !== false, landed: 0,
      hand: glyphs.every((ch) => GLYPHS[ch]), // (a word is all hand-pixelled or all font: never two sizes mixed)
    };
    if (!it.at && !it.screen) it.screen = [it.side > 0 ? 0.8 : 0.12, 0.62];
    // never a swarm: the same lettering at nearly the same spot within a beat is one burst, and at most four glyphs
    // are up at once (a word counts as one; the oldest bursts give way)
    const twin = this.items.find((o) => o.kind === it.kind && o.t < 0.4 && ((o.screen && it.screen && Math.hypot(o.screen[0] - it.screen[0], o.screen[1] - it.screen[1]) < 0.12) || (o.at && o.at === it.at)));
    if (twin) return { stop: () => {} };
    const cost = (x) => (x.col ? x.glyphs.length : 1), up = () => this.items.reduce((n, x) => n + cost(x), 0);
    if (it.col && 4 - up() >= 2) it.glyphs.length = Math.min(it.glyphs.length, 4 - up()); // (a column shortens to fit)
    while (this.items.length && up() + cost(it) > 4) this.items.shift();
    this.items.push(it);
    this.canvas.style.display = 'block';
    return { stop: () => { it.t = Math.max(it.t, it.dur - 0.3); } };
  }

  clear() { this.items.length = 0; }

  /** Where an anchor is in the world now (null: none / gone). */
  anchorPos(at, out) {
    if (!at) return null;
    if (typeof at === 'function') { const p = at(out); return p ? out.copy(p) : null; }
    if (at.isVector3) return out.copy(at);
    const h = at.headTop ? at : at.h?.headTop ? at.h : null;
    if (h) { if (h.root && !h.root.visible && !h.root.parent) return null; h.headTop(out); out.y -= 0.5; return out; } // (shoulder height: the column rises past the head)
    if (at.isObject3D) return at.getWorldPosition(out);
    return null;
  }

  update(dt) {
    const c = this.canvas, g = this.g;
    if (!this.items.length) {
      if (this.dirty) { g.clearRect(0, 0, c.width, c.height); this.dirty = false; c.style.display = 'none'; }
      return;
    }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    g.clearRect(0, 0, W, H);
    g.imageSmoothingEnabled = false;
    this.dirty = true;
    this.W = W; this.H = H;
    const cam = this.game.camera;
    const tanF = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;
      if (it.t >= it.dur + 0.09 * it.glyphs.length + 0.3) { this.items.splice(i, 1); continue; }
      if (it.t < 0) continue;
      // where on the screen, and how many screen pixels per art pixel
      let sx, sy, S;
      if (it.screen) {
        sx = it.screen[0] * W; sy = it.screen[1] * H;
        S = it.px ? Math.max(1, Math.round(it.px * 0.75)) : Math.max(2, Math.round((H / 360) * it.size * it.K.s));
      } else {
        const p = this.anchorPos(it.at, _v);
        if (!p) { this.items.splice(i, 1); continue; }
        p.y += it.lift;
        const dist = p.distanceTo(cam.position);
        p.project(cam);
        if (p.z > 1 || Math.abs(p.x) > 1.4 || Math.abs(p.y) > 1.4) continue;
        sx = (p.x * 0.5 + 0.5) * W; sy = (0.5 - p.y * 0.5) * H;
        const px = (it.K.h * it.size) / (Math.max(0.3, dist) * 2 * tanF) * H; // the glyph's height on screen
        S = Math.max(1, Math.min(Math.round(3 * dpr), Math.round(px / 26)));
        // beside the head, not over the face
        sx += it.side * 16 * S;
      }
      if (!it.hand) S = Math.max(1, Math.round(S * 0.6)); // (the font's glyphs are baked on a finer, doubled grid)
      if (it.offset) { sx += it.offset[0] * S; sy += it.offset[1] * S; }
      this.drawItem(it, sx, sy, S);
    }
  }

  drawItem(it, sx, sy, S) {
    const g = this.g, n = it.glyphs.length, K = it.K, W = this.W;
    const rise = Math.floor(it.t / 0.3); // one texel up every 0.3 s
    // the word kinds slam in as one block (2 sizes up, 1 up, settle) and shake for a beat; a card behind
    let block = 0, shx = 0, shy = 0;
    if (!it.col) {
      block = it.t < 0.05 ? 2 : it.t < 0.1 ? 1 : 0;
      if (K.slam && it.t < 0.3) { const k = Math.floor(it.t / 0.05); shx = (k % 2 ? 2 : -2) * S; shy = (k % 3 === 1 ? 1 : 0) * S; }
      if (block === 0 && it.t >= 0.1 && !(it.landed & 1)) { it.landed |= 1; if (it.sound) this.thump(K.slam ? 'don' : 'go'); }
    }
    const stagger = it.col ? 0.09 : 0.05;
    let wordW = 0;
    if (!it.col) for (const ch of it.glyphs) wordW += bake(ch, it.pal, 1, it.hand).adv;
    if (K.card && !it.col) {
      const left = it.dur - it.t;
      if (left > -0.12) {
        const sc = S + block;
        const cw = wordW + 30, ch = (it.hand ? 24 : 44) + 34;
        const card = bakeCard(cw, ch, K.card, it.pal);
        const gone = left < 0 ? Math.min(2, Math.floor(-left / 0.06) + 1) : 0;
        const cs = Math.max(1, sc - gone);
        g.drawImage(card.c, Math.round(sx - (cw / 2 + 2) * cs + shx), Math.round(sy - (ch * 0.42 + 2) * cs + shy), card.w * cs, card.h * cs);
      }
    }
    let pen = -wordW / 2;
    for (let k = 0; k < n; k++) {
      const t = it.t - k * stagger;
      if (t < 0) continue;
      const left = it.dur - t;
      const out = left < 0 ? Math.floor(-left / STEP) : -1; // the march out, step by step
      if (out >= 4) continue;
      // the beat: each glyph a size bigger for a moment, rippling up the column; the leans rock on the beat
      const bt = it.t - k * 0.06, beat = Math.floor(bt / BEAT), onBeat = bt - beat * BEAT < 0.07 && t > MARCH.length * STEP;
      const lean = K.jit || K.stomp ? ((beat + k) % 2 ? 2 : 0) : 1;
      const pal = it.col && k % 2 && ALT[it.pal] ? ALT[it.pal] : it.pal;
      const gl = bake(it.glyphs[k], pal, out >= 0 ? 1 : lean, it.hand);
      let sc = S + (it.col ? Math.floor(k / 2) : 0) + block + (onBeat && it.col ? 1 : 0);
      if (out >= 2) sc = Math.max(1, sc - (out - 1));
      // the march: a short step in from the column's side (a word drops in a little from above)
      const step = Math.min(MARCH.length - 1, Math.floor(t / STEP));
      if (step === MARCH.length - 1 && !(it.landed & (2 << k))) { it.landed |= 2 << k; if (it.sound && it.col) this.thump(it.kind === 'do' ? 'do' : 'go', k); }
      const m = out >= 0 ? [0, 0.1, 0.32, 0.7][out] : MARCH[step];
      // tremble (ゴ: a one-texel shake ten times a second) or stomp (ド: down two texels on the beat)
      const st = Math.floor((it.t + it.seed) * 10);
      const jx = K.jit ? Math.round((rnd(st * 3.1 + k * 7 + it.seed) - 0.5) * 2 * K.jit) : 0;
      const jy = K.jit ? Math.round((rnd(st * 5.3 + k * 11 + it.seed) - 0.5) * 2 * K.jit) : K.stomp && onBeat ? 2 : 0;
      let x, y;
      if (it.col) {
        // a column stacks up a diagonal away from the anchor, each glyph overlapping the last like a manga panel
        const side = it.side >= 0 ? 1 : -1;
        const ax = sx + side * k * 16 * S, ay = sy - k * 22 * S; // (a corner overlapping: each glyph still reads whole)
        const edge = Math.min(36 * S, side > 0 ? W - ax + 40 * S : ax + gl.w * sc + 40 * S); // (a short step in from beside its spot)
        x = ax + side * edge * m - (side < 0 ? (gl.ox + 24) * sc : gl.ox * sc);
        y = ay - (gl.oy + gl.gh) * sc;
      } else {
        const cx = sx + (pen + gl.adv / 2) * (S + block);
        x = cx - (gl.ox + (gl.adv - 2) / 2) * sc;
        y = sy - (gl.oy + gl.gh * 0.5) * sc - 30 * S * m + (k % 2 ? 2 * S : 0); // (dropped in a short way)
        pen += gl.adv;
      }
      g.drawImage(gl.c, Math.round(x + (jx * 2 * S) + shx), Math.round(y + (jy - rise) * S + shy), gl.w * sc, gl.h * sc);
    }
  }

  /** One thump as a glyph lands (the menace rumble, one beat of it). */
  thump(kind, k = 0) {
    try { void k; if (audio.canPlay?.('kana', 0.06) !== false) audio.play('menace', { kind, n: 1, vol: 0.8 }); } catch { /* audio not ready */ }
  }
}
