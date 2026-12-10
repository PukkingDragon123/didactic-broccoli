// PixelSans (SpicyGame Studios, CC0, pixel-forge.com; src/assets/fonts/PixelSans.ttf): the owner's face for every
// in-world sign and label, all paper text and the gacha cards and posters (menus, HUD, dialogue and subtitles stay
// Alagard; kana and kanji DotGothic16). Its native grid is an 11 px em: 7 px caps, 5 px x-height, 3 px descenders,
// most letters 5 px of ink on a 6 px advance. The glyphs are the font's own pixels (src/gfx/pixelSansGlyphs.js,
// generated from the TTF by tools/fonts/pixel_sans.py), drawn as whole s x s blocks: always the native size or a clean
// integer multiple, pixel-snapped, never anti-aliased, never waiting on a web font. Characters PixelSans lacks (kana,
// kanji, ★, ♪...) are set in DotGothic16 at its own 16 px grid (thresholded), on the same baseline.
//   psWidth(str, s = 1, track = 0)       ink width in px of one line at scale s (track: extra font px between letters)
//   drawPS(g, str, x, y, o)              o: { s, col, align: 'left'|'center'|'right', track, lh (gap between lines in px),
//                                        max (steps s down to fit, never below 1), outline (colour), ow (its width, px),
//                                        shadow (colour), sd (its offset, px), jp (DotGothic16 scale) }; y = the top of the
//                                        capitals; '\n' breaks lines. Returns { w, h, s }.
//   psMask(str, s = 1) -> [[x, y]...]    the lit pixels of one line, relative to its cap top-left
//   psScale(px)                          the whole multiple for type asked for at about px (an em size): never under 1
//   psHas(ch), PS_CAP, PS_LINE, PS_EM, PS_DESC, PS_FONT (the CSS family, src/ui/fonts.css), psReady()
//   drawPx / textWPx / maskPx / PX_CAP / PX_LINE   the same, under the old canvas-type helper's names (see the end)
//   Owner, latest: never low-res type. PixelSans is small print only, at its native size or 2x; drawPS / psWidth set
//   anything bigger (s > PS_MAX), and any line drawn with o.ala (sign names, headlines, call-outs), in Alagard
//   (src/gfx/pixfont.js) at the whole multiple nearest the same cap height (alaScale), caps centred on the same line.
import { PS_GLYPHS } from './pixelSansGlyphs.js';
import { textWPx as alaWidth, maskPx as alaMask, PX_CAP as ALA_CAP, PX_LINE as ALA_LINE } from './pixfont.js';

export const PS_EM = 11, PS_CAP = 7, PS_XH = 5, PS_ASC = 10, PS_DESC = 3, PS_LINE = 11;
export const PS_FONT = '"PixelSans"';
const TOP = PS_ASC - PS_CAP; // the cap line's row in a glyph
const ALIAS = { '’': '\'', '‘': '\'', '“': '"', '”': '"', '–': '-', '—': '-', '…': '...', 'é': 'e', 'É': 'E', 'ō': 'o', 'ū': 'u', 'Ō': 'O', 'Ū': 'U', '×': 'x', '　': ' ', '·': '・', '°': 'º', 'è': 'e', 'ê': 'e', 'ü': 'u', 'ö': 'o', 'ó': 'o', 'í': 'i', 'ñ': 'n' };

/** The whole multiple of the 11 px em for type asked for at about px (16 -> 1, 22 -> 2, 32 -> 3, 48 -> 4...). */
export const psScale = (px) => Math.max(1, Math.floor((px + 3) / PS_EM));
export const psHas = (ch) => !!PS_GLYPHS[ALIAS[ch] ?? ch];
/** The web font is registered too (src/ui/fonts.css) for HTML paper; the canvases never wait on it. */
export const psReady = () => (typeof document !== 'undefined' && document.fonts?.load ? document.fonts.load(`${PS_EM}px ${PS_FONT}`, 'ABC abc 123').catch(() => null) : Promise.resolve());

// ---------------------------------------------------------------- the glyphs: PixelSans bitmaps, DotGothic16 fallback
const cache = new Map();
function ps(ch) {
  let gl = cache.get(ch);
  if (gl) return gl;
  const e = PS_GLYPHS[ch] || PS_GLYPHS['?'], px = [];
  let r1 = 0;
  e[1].forEach((bits, row) => { for (let i = 0; bits >> i; i++) if ((bits >> i) & 1) { px.push([i, row - TOP]); r1 = Math.max(r1, i + 1); } });
  gl = { w: e[0], ink: ch === ' ' ? e[0] : r1, px, jp: false };
  cache.set(ch, gl);
  return gl;
}
// DotGothic16 (kana, kanji, symbols PixelSans lacks) at its native 16 px, thresholded; cached once the face is in
const DG = '16px "DotGothic16"', DG_BASE = 14;
const dgCache = new Map(), dgTried = new Set(), waiting = new Set();
let cv = null, cx = null, want = '', timer = 0;
function dg(ch) {
  let gl = dgCache.get(ch);
  if (gl) return gl;
  if (typeof document === 'undefined') return { w: 16, ink: 16, px: [], jp: true };
  if (!cv) { cv = document.createElement('canvas'); cv.width = cv.height = 48; cx = cv.getContext('2d', { willReadFrequently: true }); }
  const ok = document.fonts?.check?.(DG, ch) !== false;
  if (!ok && !dgTried.has(ch)) { // fetch the missing subset, then let the painters that asked redraw
    dgTried.add(ch); want += ch;
    if (!timer) timer = setTimeout(() => { const w = want; want = ''; timer = 0; document.fonts.load(DG, w).then(() => { const L = [...waiting]; waiting.clear(); for (const f of L) f(); }).catch(() => {}); }, 0);
  }
  cx.clearRect(0, 0, 48, 48); cx.font = DG; cx.textBaseline = 'alphabetic'; cx.fillStyle = '#fff';
  cx.fillText(ch, 4, 4 + DG_BASE);
  const d = cx.getImageData(0, 0, 48, 48).data, px = [];
  let r1 = 0;
  for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) if (d[(y * 48 + x) * 4 + 3] > 110) { px.push([x - 4, y - 4 - DG_BASE]); r1 = Math.max(r1, x - 3); }
  const w = Math.round(cx.measureText(ch).width);
  gl = { w, ink: Math.min(w, r1), px, jp: true }; // px rows relative to the baseline
  if (ok) dgCache.set(ch, gl);
  return gl;
}
/** Call f once when DotGothic16 glyphs that were missing have arrived (a painter redraws itself). */
export function onGlyphs(f) { waiting.add(f); }

const norm = (str) => [...String(str)].flatMap((c) => { const a = ALIAS[c] ?? c; return a.length > 1 ? [...a] : [a]; });
const glyphOf = (ch) => (PS_GLYPHS[ch] ? ps(ch) : ch.codePointAt(0) < 0x2000 && !/\s/.test(ch) && ch.codePointAt(0) < 0x100 ? ps('?') : dg(ch));
/** The DotGothic16 scale that sits with PixelSans at s (kanji a little taller than the capitals, like real print). */
const jpScale = (s) => (s < 1 ? s : Math.max(1, Math.round(s * 2 / 3)));

/** Each glyph of a line placed: [{ gl, x }] in px at scale s, plus the ink width. */
function layout(str, s, track, k) {
  const out = []; let x = 0, ink = 0;
  const cs = norm(str);
  cs.forEach((ch, i) => {
    const gl = glyphOf(ch), m = gl.jp ? k : s;
    out.push({ gl, x, m });
    if (ch !== ' ') ink = x + gl.ink * m;
    x += gl.w * m + (i < cs.length - 1 ? track * s : 0);
  });
  return { out, w: ink, adv: x };
}

/** PixelSans is set at 1x or 2x only; bigger is Alagard (see the header). */
export const PS_MAX = 2;
/** The Alagard multiple whose 11 px caps come nearest PixelSans' 7 px caps at s. */
export const alaScale = (s) => Math.max(1, Math.round(s * PS_CAP / ALA_CAP));
const isAla = (s, o) => s >= 1 && (!!o.ala || s > PS_MAX);

/** Ink width in px of one line at scale s (Alagard's advance when s is past PixelSans' 2x, or ala). */
export function psWidth(str, s = 1, track = 0, jp = 0, ala = false) {
  if (isAla(s, { ala })) return alaWidth(str, alaScale(s));
  return layout(str, s, track, jp || jpScale(s)).w;
}

/** Big type: Alagard at alaScale(s) (or o.a), its caps centred where the PixelSans caps would sit. */
function drawAla(g, lines, x, y, s, o) {
  const a = o.a || alaScale(s);
  return drawAlagard(g, lines.join('\n'), x, Math.round(y + (PS_CAP * s - ALA_CAP * a) / 2), { ...o, a });
}

/** Alagard in the world's painters: o.a its multiple (a < 1 only in a context scaled up by 1 / a, so the type lands
 *  on whole texels), o.max steps a down to fit (never under 1), y = the top of the capitals; shadow / outline / align
 *  as drawPS. Kana and kanji come out in DotGothic16 at the same multiple (src/gfx/pixfont.js). Returns { w, h, a }. */
export function drawAlagard(g, str, x, y, o = {}) {
  const lines = String(str).split('\n');
  let a = o.a || 1;
  if (a >= 1) a = Math.max(1, Math.round(a));
  if (o.max) while (a > 1 && Math.max(...lines.map((l) => alaWidth(l, a))) > o.max) a--;
  const snap = (v) => (a < 1 ? Math.round(v / a) * a : Math.round(v));
  const ow = o.ow ?? Math.max(1, a < 1 ? a : 1), sd = o.sd ?? a;
  const gap = o.lh ?? (ALA_LINE - ALA_CAP) * a;
  const y0 = snap(y);
  let yy = y0, wmax = 0;
  g.save();
  for (const line of lines) {
    const w = alaWidth(line, a), m = alaMask(line);
    wmax = Math.max(wmax, w);
    const x0 = snap(o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x);
    const paint = (dx, dy, col) => { g.fillStyle = col; for (const [px, py] of m) g.fillRect(x0 + px * a + dx, yy + py * a + dy, a, a); };
    if (o.shadow) paint(sd, sd, o.shadow);
    if (o.outline) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) paint(dx * ow, dy * ow, o.outline);
    paint(0, 0, o.col || '#1a1420');
    yy += ALA_CAP * a + gap;
  }
  g.restore();
  return { w: wmax, h: yy - y0 - gap, s: o.s ?? a, a };
}
/** Width in px of one line of Alagard at multiple a. */
export const alagardWidth = (str, a = 1) => alaWidth(str, a);
export const ALAGARD_CAP = ALA_CAP;

/** Draw PixelSans text (see the header). */
export function drawPS(g, str, x, y, o = {}) {
  const lines = String(str).split('\n'), track = o.track || 0;
  let s = o.s || 1; // s < 1 only in a context scaled up by 1 / s (the type then lands on whole texels)
  if (s >= 1) s = Math.max(1, Math.round(s));
  if (o.max) while (s > 1 && Math.max(...lines.map((l) => psWidth(l, s, track, o.jp, o.ala))) > o.max) s--;
  if (isAla(s, o)) return drawAla(g, lines, x, y, s, o);
  const snap = (v) => (s < 1 ? Math.round(v / s) * s : Math.round(v));
  const k = o.jp || jpScale(s);
  const gap = o.lh ?? (PS_LINE - PS_CAP) * s;
  const ow = o.ow ?? 1, sd = o.sd ?? s;
  let yy = snap(y), wmax = 0;
  g.save();
  for (const line of lines) {
    const L = layout(line, s, track, k);
    wmax = Math.max(wmax, L.w);
    const x0 = snap(o.align === 'center' ? x - L.w / 2 : o.align === 'right' ? x - L.w : x);
    const base = yy + PS_CAP * s; // the baseline row (the first row under it)
    const paint = (dx, dy, col) => {
      g.fillStyle = col;
      for (const { gl, x: gx, m } of L.out) {
        if (gl.jp) for (const [px, py] of gl.px) g.fillRect(x0 + gx + px * m + dx, base + py * m + dy, m, m);
        else for (const [px, py] of gl.px) g.fillRect(x0 + gx + px * m + dx, yy + py * m + dy, m, m);
      }
    };
    if (o.shadow) paint(sd, sd, o.shadow);
    if (o.outline) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) paint(dx * ow, dy * ow, o.outline);
    paint(0, 0, o.col || '#1a1420');
    yy += PS_CAP * s + gap;
  }
  g.restore();
  return { w: wmax, h: yy - snap(y) - gap, s };
}

/** The lit pixels of one line at scale s (whole blocks), relative to its cap top-left (Alagard past 2x). */
export function psMask(str, s = 1, track = 0) {
  if (isAla(s, {})) { const a = alaScale(s), out = []; for (const [px, py] of alaMask(str)) for (let j = 0; j < a; j++) for (let i = 0; i < a; i++) out.push([px * a + i, py * a + j]); return out; }
  const L = layout(str, s, track, jpScale(s)), out = [];
  for (const { gl, x, m } of L.out) {
    for (const [px, py] of gl.px) {
      const X = x + px * m, Y = gl.jp ? PS_CAP * s + py * m : py * m;
      for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) out.push([X + i, Y + j]);
    }
  }
  return out;
}

// ---------------------------------------------------------------- the world's painters (the old canvas-type API)
// Signs, labels, screens on machines, tickets, receipts and flyers import these in place of src/gfx/pixfont.js
// (which stays Alagard for the menus, the PC's screens and the HUD): the same calls, set in PixelSans at the same s.
export const PX_CAP = PS_CAP, PX_LINE = PS_LINE;
/** Width in px of one line at scale s (its ink). */
export const textWPx = (str, s = 1, ala = false) => psWidth(str, s, 0, 0, ala);
/** drawPS with the old helper's options ({ s, col, align, lh, max }); y = the top of the capitals. */
export const drawPx = (g, str, x, y, o = {}) => drawPS(g, str, x, y, o);
/** The lit pixels of one line at scale 1, relative to its cap top-left. */
export const maskPx = (str) => psMask(str, 1);
