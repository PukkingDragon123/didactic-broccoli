// The station forecourt's signs (src/world/Station.js, src/world/Roadworks.js): painted enamel, steel and plywood
// boards with their lettering in the game's high-res pixel type (PixelSans for Latin, DotGothic16 for kana and kanji,
// at their native grids or whole multiples), hard pixel rims and offset shadows, a little honest
// weathering (rust weeping from the bolts, grime along the bottom edge, chipped corners). No glows or gradients: a lit
// sign is a light box (its own face as the emissive map), switched with the time of day through town.nightGlow.
// All names are made up for the game.
//   signPlane(w, h, ppm, draw(g, W, H), { glow: [day, night], rough, metal, alpha, name }) -> Mesh (a quad facing +z)
//   lineMap / stationName / platformName / roadworksNotice / roadClosed / kaikanFascia(owned) / kaikanBlade(owned)
//   kaikanBillboard(owned) / windowPaper(kind) / doorPaper(owned) / kioskSign / kissaSign / pharmacySign / taxiSign /
//   busTimetable / carParkSign      (each draws into a canvas; call redrawSigns() after a state change)
// Type (owner, latest: never low-res): Alagard (the font's own pixels, src/gfx/pixfont.js via drawAlagard) for every
// sign name and big line, and for any Latin on a coarse board; PixelSans (src/gfx/pixelSans.js) only for the small
// print on the dense boards (fares, timetables, notices), at its native size; DotGothic16 for kana and kanji, on one
// baseline. A board under 192 texels a metre is painted at 2-4x that (signPlane supersamples: the art keeps its blocks,
// the small type lands on the finer grid).
import * as THREE from 'three';
import { drawPS, psWidth, onGlyphs, PS_CAP, drawAlagard, alagardWidth, ALAGARD_CAP } from '../gfx/pixelSans.js';
import { printImage, printRegions } from '../gfx/printAtlas.js';

const PX_CAP = 11; // a line's band at s = 1: DotGothic16's capitals (the kana and kanji sit at s)
const isCjk = (str) => /[\u2e80-\uffef]/.test(str);
/** The PixelSans multiple for a line asked for at s (s: the old 16 px sign grid): capitals about as tall as the band,
 *  never wider than the old type ran (so every layout still fits), never under the native size. */
const psK = (s) => Math.max(1, Math.round(s * 1.2));
let SK = 1; // the supersampling of the board being painted (signPlane): texels per layout px
/** How txt() sets a line asked for at s: Alagard at a (kana and kanji, every line from s = 2 up, a big name, and any
 *  Latin on a supersampled coarse board, there at its finer grid), else PixelSans at its native size (small print). */
function plan(str, s, big = false) {
  if (s >= 2 || big || (isCjk(str) && !/[A-Za-z0-9]/.test(str))) return { ala: true, a: s };
  if (SK > 1) return { ala: true, a: 1 / SK };
  return { ala: false };
}
/** Width in px of a line as txt() would set it. */
function textWPx(str, s = 1, big = false) { const p = plan(str, s, big); return p.ala ? alagardWidth(str, p.a) : psWidth(str, psK(s), 0, s); }

const LIVE = new Set();
const again = () => { for (const r of LIVE) r(); };
let fontsIn = false;
if (typeof document !== 'undefined' && document.fonts) {
  Promise.all(['16px "DotGothic16"'].map((f) => document.fonts.load(f, '杜王駅前ガチャ会館工事中ご迷惑をおかけします売物件テナント募集喫茶薬局売店のりば時刻表 ABC').catch(() => null)))
    .then(() => { fontsIn = true; for (const r of LIVE) r(); }).catch(() => {});
}
/** Redraw every live sign (fonts arrived, or a state changed). */
export function redrawSigns() { for (const r of LIVE) r(); }
export const signFontsReady = () => fontsIn;

/** A seeded little RNG (the same weathering every time). */
function rng(seed) { let s = (seed * 9301 + 49297) % 233280 || 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

/** A quad facing +z with a canvas face drawn at ppm texels a metre. */
export function signPlane(w, h, ppm, draw, { glow = null, rough = 0.6, metal = 0, alpha = false, name = 'sign', parent = null, nightGlow = null } = {}) {
  const W = Math.max(8, Math.round(w * ppm)), H = Math.max(8, Math.round(h * ppm));
  const k = ppm < 192 ? Math.ceil(192 / ppm) : 1; // a coarse board is painted finer (see the header)
  const c = document.createElement('canvas'); c.width = W * k; c.height = H * k;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: rough, metalness: metal, transparent: false, alphaTest: alpha ? 0.5 : 0, side: THREE.FrontSide });
  if (glow) { mat.emissive = new THREE.Color(0xffffff); mat.emissiveMap = tex; mat.emissiveIntensity = glow[0]; if (nightGlow) nightGlow.push([mat, glow[0], glow[1]]); }
  mat.name = name;
  const redraw = () => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W * k, H * k); g.setTransform(k, 0, 0, k, 0, 0);
    SK = k; try { draw(g, W, H); } finally { SK = 1; g.setTransform(1, 0, 0, 1, 0, 0); }
    tex.needsUpdate = true;
  };
  redraw();
  LIVE.add(redraw);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.name = name; m.userData.redraw = redraw; m.userData.noRim = true;
  m.addEventListener?.('removed', () => {});
  m.dispose = () => { LIVE.delete(redraw); tex.dispose(); mat.dispose(); m.geometry.dispose(); };
  parent?.add(m);
  return m;
}

// ------------------------------------------------------------------ painting helpers (pixel art, hard edges)
const rect = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
/** A board: fill, a 1-texel dark rim, a light top lip, bolts in the corners, weathering. */
function board(g, W, H, { bg, rim = '#1c1c1c', lip = null, bolts = true, seed = 1, wear = 1, inset = 0 }) {
  rect(g, 0, 0, W, H, rim);
  rect(g, 1 + inset, 1 + inset, W - 2 - 2 * inset, H - 2 - 2 * inset, bg);
  if (lip) rect(g, 1 + inset, 1 + inset, W - 2 - 2 * inset, 1, lip);
  if (bolts) for (const [bx, by] of [[4, 4], [W - 6, 4], [4, H - 6], [W - 6, H - 6]]) { rect(g, bx, by, 2, 2, '#4a4844'); rect(g, bx, by, 1, 1, '#a8a49c'); }
  weather(g, W, H, seed, wear);
}
/** Grime along the bottom, rust weeping from the top corners' bolts, a few chips. */
function weather(g, W, H, seed, amt = 1) {
  const r = rng(seed);
  g.save();
  // grime: a broken band of darker clusters along the bottom edge
  g.globalAlpha = 0.18 * amt;
  for (let x = 1; x < W - 1; x += 2 + Math.floor(r() * 3)) { const hh = 1 + Math.floor(r() * Math.min(6, H * 0.12)); rect(g, x, H - 1 - hh, 2 + Math.floor(r() * 3), hh, '#3a3026'); }
  // rust weeping down from the top bolts
  g.globalAlpha = 0.45 * amt;
  for (const bx of [5, W - 5]) { const L = Math.floor(H * (0.12 + r() * 0.25)); for (let y = 7; y < 7 + L; y += 1) if (r() < 0.8) rect(g, bx + Math.round(Math.sin(y * 0.4) * 0.6), y, 1, 1, y % 3 ? '#8a4a22' : '#a8642e'); }
  // chips at the corners and along the edges
  g.globalAlpha = 0.85 * amt;
  for (let i = 0; i < Math.max(3, Math.round((W + H) / 90)); i++) {
    const e = r(), cw = 1 + Math.floor(r() * 3), ch = 1 + Math.floor(r() * 2);
    const x = e < 0.5 ? Math.floor(r() * W) : (r() < 0.5 ? 1 : W - 1 - cw), y = e < 0.5 ? (r() < 0.5 ? 1 : H - 1 - ch) : Math.floor(r() * H);
    rect(g, x, y, cw, ch, '#5a5650');
  }
  g.restore();
}
/** Pixel text with a hard drop shadow (down-right), at whole multiples s of the type's grid: y = the top of the line's
 *  band (PX_CAP * s tall); Latin capitals centre in it, kana and kanji sit on its baseline with the Latin beside them. */
function txt(g, str, x, y, { s = 1, col = '#1a1420', sh = null, align = 'left', max = 0, big = false } = {}) {
  str = String(str);
  if (max) while (s > 1 && textWPx(str, s, big) > max) s--;
  const p = plan(str, s, big);
  if (p.ala) {
    const a = p.a, r = drawAlagard(g, str, x, y + (PX_CAP * s - ALAGARD_CAP * a) / 2, { a, col, align, shadow: sh, sd: a < 1 ? a : Math.max(1, Math.round(a / 2)) });
    return { w: r.w, h: PX_CAP * s, s };
  }
  let k = psK(s);
  if (max) while (k > 1 && psWidth(str, k, 0, s) > max) k--;
  const yy = Math.round(isCjk(str) ? y + PX_CAP * s - PS_CAP * k : y + (PX_CAP * s - PS_CAP * k) / 2);
  const r = drawPS(g, str, x, yy, { s: k, jp: s, col, align, shadow: sh, sd: Math.max(1, Math.round(k / 2)) });
  if (isCjk(str)) onGlyphs(again); // (kana or kanji still on their way: every sign redraws when they land)
  return { w: r.w, h: PX_CAP * s, s };
}
/** Sign type for other canvases (the kiosk's magazine covers, the omikuji slip): PixelSans, kana and kanji in DotGothic16. */
export const drawSignText = (g, str, x, y, o = {}) => txt(g, str, x, y, { s: 1, ...o });
/** Vertical type: one character a row, centred on x. */
function vtxt(g, str, x, y, { s = 1, col = '#1a1420', sh = null, step = 16 } = {}) {
  let yy = y;
  for (const ch of str) { txt(g, ch, x, yy, { s, col, sh, align: 'center', big: true }); yy += step * s; }
  return yy;
}

// ------------------------------------------------------------------ the station
/** The name board along the parapet: 杜王駅 / MORIO STATION, white enamel, a green band (lit at night). */
export function stationName(w = 9, h = 0.7, o = {}) {
  return signPlane(w, h, 128, (g, W, H) => {
    board(g, W, H, { bg: '#ece8de', lip: '#fbf9f2', seed: 11, wear: 0.8 });
    rect(g, 1, H - 16, W - 2, 10, '#2f7a54'); rect(g, 1, H - 16, W - 2, 1, '#4c9a70'); rect(g, 1, H - 7, W - 2, 1, '#1d5238');
    const cx = Math.round(W * 0.36);
    txt(g, '杜王駅', cx, 15, { s: 4, col: '#1a2a24', align: 'center' }); // (its glyphs reach 10 px above the line and 50 below: clear of the rim and the band)
    txt(g, 'MORIO STATION', Math.round(W * 0.76), 22, { s: 2, col: '#1a2a24', align: 'center' });
    txt(g, 'Morio Line', Math.round(W * 0.76), 52, { s: 1, col: '#2f7a54', align: 'center' });
  }, { glow: [0, 0.9], name: 'stn_name', ...o });
}

/** The Morio Line's route map with fares from here (the frame by the entrance). */
export const LINE = [
  ['港町', 'Minatomachi', 210], ['北杜王', 'Kita-Morio', 160], ['杜王', 'Morio', 0], ['上山', 'Kamiyama', 140],
  ['桜台', 'Sakuradai', 160], ['川原', 'Kawara', 190], ['霧沢', 'Kirisawa', 230], ['西霧沢', 'Nishi-Kirisawa', 260],
];
export function lineMap(o = {}) {
  // set like the real board: a header band, the line with every stop named above it (one size, nothing touching),
  // then the fares as a two-column table (name, romaji, fare right-aligned), the notes under a rule
  return signPlane(1.8, 1.1, 256, (g, W, H) => {
    board(g, W, H, { bg: '#f2efe6', lip: '#ffffff', seed: 21, wear: 0.35 });
    rect(g, 1, 1, W - 2, 40, '#2f7a54'); rect(g, 1, 40, W - 2, 2, '#1d5238');
    txt(g, '杜王線 運賃表', 14, 9, { s: 2, col: '#ffffff' });
    txt(g, 'FARES FROM MORIO', W - 14, 15, { s: 1, col: '#e6f2e8', align: 'right' });
    // the line: a stop for each station, its name above in one size; the one you're at in red
    const y = 84, x0 = 34, x1 = W - 34, n = LINE.length, step = (x1 - x0) / (n - 1);
    rect(g, x0, y - 4, x1 - x0, 9, '#1d5238'); rect(g, x0, y - 4, x1 - x0, 7, '#2f7a54'); rect(g, x0, y - 4, x1 - x0, 1, '#5aa67c');
    LINE.forEach(([jp, , fare], i) => {
      const x = Math.round(x0 + step * i), here = fare === 0;
      rect(g, x - 7, y - 7, 15, 15, '#1a1a1a'); rect(g, x - 6, y - 6, 13, 13, here ? '#d8402a' : '#ffffff');
      if (!here) rect(g, x - 3, y - 3, 7, 7, '#e8e4da');
      txt(g, jp, x, y - 30, { s: 1, col: here ? '#b8301e' : '#1a1a1a', align: 'center' });
    });
    txt(g, '現在地  YOU ARE HERE', Math.round(x0 + step * 2), y + 14, { s: 1, col: '#b8301e', align: 'center' });
    // the fares: two columns of name / romaji / fare
    const rows = LINE.filter(([, , f]) => f > 0), cw = 200, ty = 130, rh = 22; // (the right column takes the long names)
    rect(g, 14, ty - 6, W - 28, 1, '#c8c2b4');
    rows.forEach(([jp, en, fare], i) => {
      const cx = 14 + (i < 4 ? 0 : cw + 8), yy = ty + (i % 4) * rh, fx = i < 4 ? 14 + cw - 4 : W - 14;
      txt(g, jp, cx, yy, { s: 1, col: '#1a1a1a' });
      txt(g, en, cx + 56, yy, { s: 1, col: '#4a4a46' });
      txt(g, `¥${fare}`, fx, yy, { s: 1, col: '#1d5238', align: 'right' });
    });
    if (rows.length < 8) rect(g, 14 + cw + 3, ty - 2, 1, 4 * rh - 6, '#c8c2b4'); // (the column rule)
    rect(g, 14, H - 62, W - 28, 1, '#c8c2b4');
    txt(g, 'Children half fare. Tickets from the machines below.', 16, H - 52, { s: 1, col: '#3a3a3a' });
    txt(g, '小児半額　きっぷは下の券売機で', 16, H - 28, { s: 1, col: '#3a3a3a' });
  }, { name: 'stn_linemap', glow: [0, 0.35], ...o });
}

/** The platform's station sign (駅名標), seen from the lane over the embankment. */
export function platformName(o = {}) {
  return signPlane(2.4, 0.86, 128, (g, W, H) => {
    board(g, W, H, { bg: '#f4f2ea', lip: '#ffffff', seed: 31, wear: 0.9 });
    txt(g, 'もりお', W / 2, 10, { s: 2, col: '#1a1a1a', align: 'center' });
    txt(g, '杜王', W / 2, 40, { s: 2, col: '#1a1a1a', align: 'center' });
    rect(g, 1, H - 30, W - 2, 12, '#2f7a54'); rect(g, 1, H - 30, W - 2, 1, '#5aa67c');
    txt(g, 'MORIO', W / 2, H - 15, { s: 1, col: '#1a1a1a', align: 'center' });
    txt(g, '← 北杜王', 8, H - 28, { s: 1, col: '#ffffff' });
    txt(g, '上山 →', W - 8, H - 28, { s: 1, col: '#ffffff', align: 'right' });
  }, { glow: [0, 0.8], name: 'stn_platform_name', ...o });
}

/** The bus stop's timetable plate (a column of departures for the town loop). */
export function busTimetable(o = {}) {
  return signPlane(0.36, 0.5, 512, (g, W, H) => {
    board(g, W, H, { bg: '#f2f0ea', seed: 41, wear: 0.6, bolts: false });
    rect(g, 1, 1, W - 2, 26, '#2a5aa8');
    txt(g, '杜王駅前', W / 2, 6, { s: 1, col: '#ffffff', align: 'center' });
    txt(g, 'MORIO STN.  Loop 3', W / 2, 32, { s: 1, col: '#2a5aa8', align: 'center' });
    let y = 54;
    for (const [h, m] of [[7, '05 25 45'], [8, '05 20 35 50'], [9, '10 40'], [10, '10 40'], [11, '10 40'], [12, '10 40'], [13, '10 40'], [14, '10 40'], [15, '10 40'], [16, '05 25 45'], [17, '05 20 35 50'], [18, '05 25 45'], [19, '10 40'], [20, '10 50']]) {
      rect(g, 6, y - 2, W - 12, 1, '#d4d0c6');
      txt(g, String(h).padStart(2, '0'), 10, y + 1, { s: 1, col: '#1a1a1a' });
      txt(g, m, 44, y + 1, { s: 1, col: '#3a3a3a' });
      y += 16;
    }
  }, { name: 'stn_bus_tt', ...o });
}

/** The taxi rank sign on its pole. */
export function taxiSign(o = {}) {
  return signPlane(0.6, 0.42, 256, (g, W, H) => {
    board(g, W, H, { bg: '#20262e', rim: '#0a0c10', seed: 51, wear: 0.5 });
    txt(g, 'TAXI', W / 2, 12, { s: 3, col: '#f2d23a', sh: '#6a5a10', align: 'center' });
    txt(g, 'タクシーのりば', W / 2, H - 28, { s: 1, col: '#f2f0ea', align: 'center' });
  }, { glow: [0, 0.8], name: 'stn_taxi', ...o });
}

/** The kiosk's sign band: STATION STAND / 駅売店. */
export function kioskSign(o = {}) {
  return signPlane(2.4, 0.34, 256, (g, W, H) => {
    board(g, W, H, { bg: '#c8302a', rim: '#3a0e0a', lip: '#e86a4e', seed: 61, wear: 0.7, bolts: false });
    txt(g, '駅売店', 16, 22, { s: 3, col: '#fff6e0', sh: '#6a160e' });
    txt(g, 'STATION STAND', W - 16, 30, { s: 2, col: '#fff6e0', sh: '#6a160e', align: 'right' });
    txt(g, 'papers  cigarettes  sweets', W - 16, 66, { s: 1, col: '#ffd9c0', align: 'right' });
  }, { glow: [0.05, 0.85], name: 'stn_kiosk', ...o });
}

/** The tin plates on the kiosk's ice-cream chest freezer: ICE CREAM / アイスクリーム (long side), アイス (end). */
export function freezerLabel(small = false, o = {}) {
  const [w, h] = small ? [0.6, 0.2] : [0.9, 0.26];
  return signPlane(w, h, 256, (g, W, H) => {
    board(g, W, H, { bg: '#2462a8', rim: '#0c2240', lip: '#5a92d0', seed: small ? 73 : 71, wear: 0.6, bolts: false });
    if (small) { txt(g, 'アイス', W / 2, 9, { s: 2, col: '#fff8ec', sh: '#0c2a52', align: 'center' }); return; }
    txt(g, 'ICE CREAM', W / 2, 6, { s: 2, col: '#fff8ec', sh: '#0c2a52', align: 'center' });
    txt(g, 'アイスクリーム', W / 2, H - 24, { s: 1, col: '#ffe08a', align: 'center' });
  }, { name: 'stn_freezer_label', rough: 0.5, ...o });
}

/** The kissa across the end of the road (facing -x: the quad is turned by the caller). */
export function kissaSign(o = {}) {
  return signPlane(11.0, 0.66, 96, (g, W, H) => {
    board(g, W, H, { bg: '#f0e6cc', rim: '#2a1c12', lip: '#fff8e6', seed: 71, wear: 1 });
    rect(g, 1, 1, W - 2, 6, '#7a2a1e'); rect(g, 1, H - 7, W - 2, 6, '#7a2a1e');
    txt(g, '喫茶 ホシゾラ', W * 0.3, 15, { s: 3, col: '#4a2416', align: 'center' });
    txt(g, 'KISSA HOSHIZORA', W * 0.7, 18, { s: 2, col: '#4a2416', align: 'center' });
    txt(g, 'coffee  toast  napolitan  since 1962', W * 0.7, 44, { s: 1, col: '#7a4a2a', align: 'center' });
  }, { glow: [0, 0.6], name: 'stn_kissa', ...o });
}
export function pharmacySign(o = {}) {
  return signPlane(8.4, 0.66, 96, (g, W, H) => {
    board(g, W, H, { bg: '#2a6ab0', rim: '#0e2240', lip: '#5a92d0', seed: 81, wear: 1 });
    txt(g, '立花薬局', W * 0.28, 15, { s: 3, col: '#ffffff', sh: '#0e2a50', align: 'center' });
    txt(g, 'TACHIBANA PHARMACY', W * 0.7, 18, { s: 2, col: '#ffffff', sh: '#0e2a50', align: 'center' });
    txt(g, 'medicine  cosmetics  household', W * 0.7, 44, { s: 1, col: '#d6e6f6', align: 'center' });
  }, { glow: [0, 0.7], name: 'stn_pharmacy', ...o });
}

// ------------------------------------------------------------------ the Kaikan (for sale / yours)
/** The fascia over the shop front: an estate agent's banner across the old one, or the GACHA KAIKAN name. */
export function kaikanFascia(state, o = {}) {
  return signPlane(16.0, 1.0, 96, (g, W, H) => {
    if (state.owned) {
      board(g, W, H, { bg: '#f4ecd6', rim: '#2a1810', lip: '#fffaf0', seed: 91, wear: 0.4 });
      rect(g, 1, 1, W - 2, 8, '#c8302a'); rect(g, 1, H - 9, W - 2, 8, '#c8302a');
      txt(g, 'GACHA KAIKAN', W * 0.36, 26, { s: 4, col: '#c8302a', sh: '#5a1610', align: 'center' });
      txt(g, 'ガチャ会館', W * 0.78, 22, { s: 3, col: '#2a1810', align: 'center' });
      txt(g, 'capsule toys ・ 4 floors ・ open 9-21', W * 0.78, 64, { s: 1, col: '#7a3a2a', align: 'center' });
    } else {
      // the old fascia, sun-bleached: GACHA KAIKAN still on it (two letters fallen off, their ghosts left), the agent's
      // banner tied across the left half
      board(g, W, H, { bg: '#e2d8c0', rim: '#3a2a20', lip: '#efe6d2', seed: 92, wear: 1.6 });
      rect(g, 1, 1, W - 2, 8, '#b07060'); rect(g, 1, H - 9, W - 2, 8, '#b07060');
      // (Alagard at 4x, letter by letter with a word space: the letters were screwed on one by one)
      const ox = Math.round(W * 0.73), name = 'GACHA KAIKAN', a = 4, gap = 2, cw = (ch) => (ch === ' ' ? 7 * a : alagardWidth(ch, a));
      const nw = [...name].reduce((t, ch) => t + cw(ch) + gap, -gap);
      let lx = Math.round(ox - nw / 2);
      for (const [i, ch] of [...name].entries()) {
        const gone = i === 4 || i === 10; // (the second A of GACHA and the second A of KAIKAN: the name still reads)
        if (ch !== ' ') drawAlagard(g, ch, lx, 22, { a, col: gone ? '#d4c8ae' : '#b0584a' });
        if (!gone && ch !== ' ') drawAlagard(g, ch, lx, 22, { a, col: 'rgba(240,232,214,0.28)' }); // (faded)
        lx += cw(ch) + gap;
      }
      txt(g, 'ガチャ会館', ox, 74, { s: 1, col: '#8a5a4a', align: 'center' });
      const bx = Math.round(W * 0.04), bw = Math.round(W * 0.46);
      rect(g, bx - 2, 10, bw + 4, H - 20, '#1a1a1a');
      rect(g, bx, 12, bw, H - 24, '#f4f0e4');
      rect(g, bx, 12, bw, 10, '#d8402a');
      txt(g, '売物件', bx + 20, 28, { s: 3, col: '#d8402a' });
      txt(g, 'FOR SALE', bx + 20 + textWPx('売物件', 3) + 28, 32, { s: 3, col: '#1a1a1a' });
      txt(g, 'Ota Real Estate  太田不動産', bx + bw - 20, 30, { s: 1, col: '#1a1a1a', align: 'right' });
      txt(g, 'TEL 0298-41-2260', bx + bw - 20, 50, { s: 1, col: '#d8402a', align: 'right' });
      for (const x of [bx + 3, bx + bw - 5]) for (const y of [14, H - 16]) rect(g, x, y, 2, 2, '#8a8478'); // the grommets
    }
  }, { glow: [0, state.owned ? 0.9 : 0], name: 'kaikan_fascia', ...o });
}
/** One face of the blade sign (vertical): ガチャ会館, or the agent's テナント募集 board. */
export function kaikanBlade(state, o = {}) {
  return signPlane(0.98, 8.3, 64, (g, W, H) => {
    if (state.owned) {
      board(g, W, H, { bg: '#c8302a', rim: '#3a0e0a', lip: '#e86a4e', seed: 93, wear: 0.6 });
      vtxt(g, 'ガチャ会館', W / 2, 40, { s: 2, col: '#fff6e0', sh: '#5a1610', step: 30 });
      rect(g, 4, H - 160, W - 8, 1, '#e86a4e');
      vtxt(g, 'GACHA', W / 2, H - 146, { s: 1, col: '#ffd23f', step: 22 });
    } else {
      board(g, W, H, { bg: '#d4d0c4', rim: '#3a3a36', seed: 94, wear: 1.5 });
      rect(g, 6, 30, W - 12, Math.round(H * 0.55), '#f4f0e4');
      vtxt(g, 'テナント募集', W / 2, 44, { s: 1, col: '#d8402a', step: 22 });
      vtxt(g, '太田不動産', W / 2, 44 + 22 * 7, { s: 1, col: '#1a1a1a', step: 22 });
    }
  }, { glow: [0, state.owned ? 1.0 : 0], name: 'kaikan_blade', ...o });
}
/** The rooftop billboard. */
export function kaikanBillboard(state, o = {}) {
  return signPlane(10.8, 2.8, 48, (g, W, H) => {
    if (state.owned) {
      board(g, W, H, { bg: '#f4ecd6', rim: '#2a1810', lip: '#fffaf0', seed: 95, wear: 0.5 });
      rect(g, 1, 1, W - 2, 10, '#c8302a'); rect(g, 1, H - 11, W - 2, 10, '#c8302a');
      txt(g, 'GACHA KAIKAN', W / 2, 26, { s: 4, col: '#c8302a', sh: '#5a1610', align: 'center' });
      txt(g, 'ガチャ会館  駅前すぐ', W / 2, 88, { s: 2, col: '#2a1810', align: 'center' });
    } else {
      // an old, sun-bleached board nobody has rented in years
      board(g, W, H, { bg: '#d8d0bc', rim: '#4a4236', seed: 96, wear: 2.2 });
      txt(g, '広告募集', W / 2, 30, { s: 3, col: '#a89c84', align: 'center' });
      txt(g, 'THIS SPACE FOR RENT  太田不動産', W / 2, 82, { s: 1, col: '#9a8e76', align: 'center' });
    }
  }, { glow: [0, state.owned ? 0.85 : 0], name: 'kaikan_billboard', ...o });
}
/** A paper taped inside a display window: the agent's notice (for sale) or a list of the floors (yours). */
export function windowPaper(state, kind = 0, o = {}) {
  return signPlane(0.62, 0.86, 256, (g, W, H) => {
    rect(g, 0, 0, W, H, '#e8e2d2'); rect(g, 1, 1, W - 2, H - 2, '#f6f2e6');
    for (const [x, y] of [[4, 2], [W - 22, 2]]) rect(g, x, y, 18, 6, 'rgba(232,220,170,0.9)'); // tape
    if (!state.owned) {
      txt(g, kind ? 'テナント' : '売物件', W / 2, 20, { s: 2, col: '#d8402a', align: 'center' });
      txt(g, kind ? '募集中' : '4F ビル', W / 2, 56, { s: 2, col: '#1a1a1a', align: 'center' });
      txt(g, kind ? 'Tenants wanted' : 'Whole building', W / 2, 100, { s: 1, col: '#3a3a3a', align: 'center' });
      txt(g, 'Ota Real Estate', W / 2, 124, { s: 1, col: '#3a3a3a', align: 'center' });
      txt(g, '0298-41-2260', W / 2, 148, { s: 1, col: '#d8402a', align: 'center' });
      rect(g, 12, H - 22, W - 24, 1, '#c8c2b4');
    } else {
      txt(g, 'FLOOR GUIDE', W / 2, 16, { s: 1, col: '#c8302a', align: 'center' });
      const F = [['4F', 'rare & retro'], ['3F', 'collector corner'], ['2F', 'anime & games'], ['1F', 'new series']];
      F.forEach(([f, t], i) => { txt(g, f, 14, 46 + i * 34, { s: 1, col: '#1a1a1a' }); txt(g, t, 44, 46 + i * 34, { s: 1, col: '#3a3a3a' }); });
      txt(g, 'ガチャ会館', W / 2, H - 34, { s: 1, col: '#c8302a', align: 'center' });
    }
  }, { name: 'kaikan_paper', ...o });
}
/** The paper on the glass door: 準備中 (for sale: the building is shut) or OPEN / 営業中. */
export function doorPaper(state, o = {}) {
  return signPlane(0.42, 0.3, 256, (g, W, H) => {
    rect(g, 0, 0, W, H, state.owned ? '#1a1a1a' : '#e8e2d2'); rect(g, 1, 1, W - 2, H - 2, state.owned ? '#c8302a' : '#f6f2e6');
    if (state.owned) { txt(g, 'OPEN', W / 2, 10, { s: 2, col: '#fff6e0', align: 'center' }); txt(g, '営業中  9-21', W / 2, 46, { s: 1, col: '#fff6e0', align: 'center' }); }
    else { txt(g, '閉館', W / 2, 8, { s: 2, col: '#1a1a1a', align: 'center' }); txt(g, 'CLOSED', W / 2, 46, { s: 1, col: '#d8402a', align: 'center' }); }
  }, { name: 'kaikan_door_paper', ...o });
}

// ------------------------------------------------------------------ the roadworks
/** The big site notice on its plywood board: 工事中, what, who, when, and the apology. */
export function roadworksNotice(info, o = {}) {
  return signPlane(1.06, 0.66, 256, (g, W, H) => {
    rect(g, 0, 0, W, H, '#1a1a1a'); rect(g, 2, 2, W - 4, H - 4, '#f2d23a'); rect(g, 2, 2, W - 4, 1, '#fbe878');
    rect(g, 8, 8, W - 16, 52, '#1a1a1a');
    txt(g, '工事中', W / 2 - 60, 16, { s: 2, col: '#f2d23a', align: 'center' });
    txt(g, 'ROAD WORKS', W / 2 + 78, 22, { s: 2, col: '#f2d23a', align: 'center' });
    txt(g, 'ご迷惑をおかけします', W / 2, 70, { s: 1, col: '#1a1a1a', align: 'center' });
    txt(g, 'Sorry for the trouble. Water main renewal.', W / 2, 90, { s: 1, col: '#1a1a1a', align: 'center' });
    rect(g, 10, 112, W - 20, 1, '#8a7a20');
    const rows = [['期間', info.when || 'until finished'], ['時間', '8:00 - 18:00'], ['施工', 'Okubo Construction 大久保組'], ['TEL', '0298-41-1187']];
    rows.forEach(([k, v], i) => { txt(g, k, 16, 122 + i * 20, { s: 1, col: '#5a4a10' }); txt(g, v, 64, 122 + i * 20, { s: 1, col: '#1a1a1a' }); });
    weather(g, W, H, 101, 1.2);
  }, { name: 'rw_notice', ...o });
}
/** 通行止め / ROAD CLOSED on the barricade in front. */
export function roadClosed(o = {}) {
  return signPlane(0.86, 0.3, 256, (g, W, H) => {
    rect(g, 0, 0, W, H, '#1a1a1a'); rect(g, 2, 2, W - 4, H - 4, '#f4f2ea');
    rect(g, 2, 2, W - 4, 6, '#d8402a'); rect(g, 2, H - 8, W - 4, 6, '#d8402a');
    txt(g, '通行止め', 20, 22, { s: 2, col: '#d8402a' });
    txt(g, 'ROAD CLOSED', W - 18, 28, { s: 1, col: '#1a1a1a', align: 'right' });
    txt(g, 'NO ENTRY', W - 18, 46, { s: 1, col: '#1a1a1a', align: 'right' });
    weather(g, W, H, 111, 0.8);
  }, { name: 'rw_closed', ...o });
}
/** A small sign at the car park that the site yard becomes. */
export function carParkSign(o = {}) {
  return signPlane(0.6, 0.6, 256, (g, W, H) => {
    board(g, W, H, { bg: '#2a5aa8', rim: '#0e2240', lip: '#5a8ad0', seed: 121, wear: 0.6 });
    txt(g, 'P', W / 2, 14, { s: 6, col: '#ffffff', align: 'center' });
    txt(g, '駅前駐車場', W / 2, H - 52, { s: 1, col: '#ffffff', align: 'center' });
    txt(g, '¥100 / 30 min', W / 2, H - 30, { s: 1, col: '#d6e6f6', align: 'center' });
  }, { glow: [0, 0.6], name: 'stn_carpark', ...o });
}

/** 改札口 over the wickets inside the hall: white enamel, a green band, hung from the ceiling (set left to right, each
 *  piece measured, so nothing touches). */
export function kaisatsuSign(o = {}) {
  return signPlane(1.7, 0.34, 192, (g, W, H) => {
    board(g, W, H, { bg: '#f2f0e8', lip: '#ffffff', seed: 141, wear: 0.5, bolts: false });
    rect(g, 1, H - 12, W - 2, 10, '#2f7a54'); rect(g, 1, H - 12, W - 2, 1, '#5aa67c');
    const a = txt(g, '改札口', 16, 14, { s: 2, col: '#1a1a1a' });
    const r = txt(g, '→', 16 + a.w + 12, 14, { s: 2, col: '#2f7a54' });
    txt(g, 'TO THE TRAINS', W - 16, 18, { s: 2, col: '#1a1a1a', align: 'right', max: W - 16 - (16 + a.w + 12 + r.w + 14) });
  }, { glow: [0.15, 0.8], name: 'stn_kaisatsu', ...o });
}
/** The staffed booth's band: 精算所 / Fare adjustment, white on the green band (lit). */
export function boothSign(o = {}) {
  return signPlane(1.6, 0.18, 192, (g, W, H) => {
    rect(g, 0, 0, W, H, '#1d5238'); rect(g, 1, 1, W - 2, H - 2, '#2f7a54'); rect(g, 1, 1, W - 2, 1, '#5aa67c');
    const y = Math.round((H - PX_CAP) / 2);
    txt(g, '精算所', 12, y, { s: 1, col: '#ffffff' });
    txt(g, 'Fare adjustment', W - 12, y, { s: 1, col: '#e6f2e8', align: 'right' });
  }, { glow: [0.2, 0.8], name: 'stn_booth_sign', ...o });
}
/** The sign at the head of the stairs: のりば → / To the platform, the line's colour band under it. */
export function platformWay(o = {}) {
  return signPlane(1.9, 0.42, 192, (g, W, H) => {
    board(g, W, H, { bg: '#f2f0e8', lip: '#ffffff', seed: 151, wear: 0.4, bolts: true });
    rect(g, 1, H - 14, W - 2, 12, '#2f7a54'); rect(g, 1, H - 14, W - 2, 1, '#5aa67c');
    const a = txt(g, 'のりば', 18, 12, { s: 2, col: '#1a1a1a' });
    txt(g, '杜王線', 18 + a.w + 14, 19, { s: 1, col: '#2f7a54' });
    txt(g, 'To the platform', 18, 50, { s: 1, col: '#3a3a3a' });
    txt(g, '→', W - 20, 14, { s: 3, col: '#2f7a54', align: 'right' });
  }, { glow: [0.15, 0.8], name: 'stn_platform_way', ...o });
}
/** The fare machine's button panel: the line colour header, the coin window, lit fare buttons, CHILD and CANCEL. */
export function farePanel(o = {}) {
  return signPlane(0.55, 0.67, 384, (g, W, H) => {
    rect(g, 0, 0, W, H, '#141414'); rect(g, 1, 1, W - 2, H - 2, '#2c2e30'); rect(g, 1, 1, W - 2, 1, '#4a4c4e');
    rect(g, 1, 1, W - 2, 28, '#2f7a54'); rect(g, 1, 29, W - 2, 1, '#1d5238');
    txt(g, 'きっぷ  TICKETS', W / 2, 9, { s: 1, col: '#ffffff', align: 'center' });
    // the coin window
    rect(g, 12, 38, W - 24, 24, '#0a0a0a'); rect(g, 13, 39, W - 26, 22, '#16281c');
    txt(g, '投入金額', 20, 45, { s: 1, col: '#8fd8a0' }); txt(g, '¥0', W - 20, 45, { s: 1, col: '#8fd8a0', align: 'right' });
    // the buttons: two columns, a dark lip under each
    const bw = Math.floor((W - 34) / 2), bh = 30;
    const btn = (i, label, face = '#f4eed8', ink = '#1a1a1a') => {
      const x = 12 + (i % 2) * (bw + 10), y = 72 + Math.floor(i / 2) * (bh + 8);
      rect(g, x, y, bw, bh, '#0a0a0a'); rect(g, x + 1, y + 1, bw - 2, bh - 2, face);
      rect(g, x + 1, y + bh - 3, bw - 2, 2, '#9a9482'); rect(g, x + 1, y + 1, bw - 2, 1, '#ffffff');
      txt(g, label, x + bw / 2, y + Math.round((bh - PX_CAP) / 2) - 1, { s: 1, col: ink, align: 'center' });
    };
    [140, 160, 190, 210, 230, 260].forEach((f, i) => btn(i, `¥${f}`));
    btn(6, 'CHILD', '#bcd8ec', '#16324a'); btn(7, 'CANCEL', '#e8b0a4', '#5a1a12');
    txt(g, 'Coins: 10 50 100', W / 2, H - 26, { s: 1, col: '#b8b4a8', align: 'center' });
  }, { glow: [0.3, 0.85], rough: 0.4, name: 'stn_fare_panel', ...o });
}
/** The phone box's lit band: 公衆電話 / TELEPHONE. */
export function phoneSign(o = {}) {
  return signPlane(0.98, 0.28, 256, (g, W, H) => {
    board(g, W, H, { bg: '#f4f0e2', rim: '#2a3a2a', seed: 151, wear: 0.5, bolts: false });
    rect(g, 1, 1, 10, H - 2, '#3a8a5a'); rect(g, W - 11, 1, 10, H - 2, '#3a8a5a');
    txt(g, '公衆電話', W / 2, 10, { s: 2, col: '#1d5a35', align: 'center' });
    txt(g, 'TELEPHONE', W / 2, 46, { s: 1, col: '#1a1a1a', align: 'center' });
  }, { glow: [0.1, 0.9], name: 'stn_phone', ...o });
}
/** A shophouse fascia: a name in kanji and in English on painted tin (colours per shop). */
export function shopFascia(w, jp, en, sub, { bg = '#e8e0cc', ink = '#2a1c14', band = '#7a2a1e', seed = 161 } = {}, o = {}) {
  return signPlane(w, 0.62, 96, (g, W, H) => {
    board(g, W, H, { bg, rim: '#20160e', seed, wear: 1.2 });
    rect(g, 1, H - 7, W - 2, 6, band);
    txt(g, jp, W * 0.28, 12, { s: 3, col: ink, align: 'center' });
    txt(g, en, W * 0.7, 14, { s: 2, col: ink, align: 'center' });
    if (sub) txt(g, sub, W * 0.7, 38, { s: 1, col: band, align: 'center' });
  }, { name: 'stn_shopfascia', ...o });
}
/** The Kaikan's floor guide on the lobby wall (館内案内): what's on each floor, or empty slots while it's for sale. */
export const KAIKAN_FLOORS = [['4F', 'RARE & RETRO', 'レトロ・限定'], ['3F', 'COLLECTORS', 'コレクター'], ['2F', 'ANIME & GAMES', 'アニメ・ゲーム'], ['1F', 'NEW SERIES', '新作ガチャ']];
export function floorGuide(state, o = {}) {
  return signPlane(0.5, 0.86, 320, (g, W, H) => {
    board(g, W, H, { bg: '#1c2430', rim: '#0a0e14', lip: '#3a4a5c', seed: 171, wear: 0.4 });
    txt(g, '館内案内', W / 2, 10, { s: 1, col: '#f2ead8', align: 'center' });
    txt(g, 'FLOOR GUIDE', W / 2, 30, { s: 1, col: '#f2b13a', align: 'center' });
    rect(g, 8, 48, W - 16, 1, '#5a6a7c');
    KAIKAN_FLOORS.forEach(([f, en, jp], i) => {
      const y = 58 + i * 52;
      rect(g, 8, y, 30, 40, state.owned ? '#c8302a' : '#3a4250');
      txt(g, f, 23, y + 14, { s: 1, col: '#ffffff', align: 'center' });
      rect(g, 44, y, W - 52, 40, state.owned ? '#f2ead8' : '#2a323e');
      if (state.owned) { txt(g, jp, 50, y + 4, { s: 1, col: '#1a1a1a' }); txt(g, en, 50, y + 22, { s: 1, col: '#7a2a1e' }); }
      else txt(g, '空', W / 2 + 18, y + 14, { s: 1, col: '#5a6474', align: 'center' });
    });
    txt(g, state.owned ? 'ガチャ会館' : 'テナント募集', W / 2, H - 26, { s: 1, col: state.owned ? '#f2b13a' : '#d8402a', align: 'center' });
  }, { glow: [0.1, state.owned ? 0.8 : 0], name: 'kaikan_guide', ...o });
}

/** The site office's name board over its door: 大久保組 現場事務所 / OKUBO CONSTRUCTION. */
export function hutBoard(o = {}) {
  return signPlane(1.3, 0.3, 256, (g, W, H) => {
    board(g, W, H, { bg: '#f2efe6', rim: '#1a2a4a', lip: '#ffffff', seed: 181, wear: 0.9 });
    rect(g, 1, 1, 8, H - 2, '#2a4a8a');
    txt(g, '大久保組', 20, 10, { s: 2, col: '#1a2a4a' });
    txt(g, '現場事務所', 20, 46, { s: 1, col: '#3a3a3a' });
    txt(g, 'OKUBO', W - 14, 10, { s: 2, col: '#2a4a8a', align: 'right' });
    txt(g, 'CONSTRUCTION', W - 14, 46, { s: 1, col: '#1a2a4a', align: 'right' });
  }, { name: 'rw_hut_board', ...o });
}
/** The works schedule on the hut wall (工程表): a whiteboard grid of weeks, a bar per job, magnets, a marker line. */
export function scheduleBoard(o = {}) {
  return signPlane(0.9, 0.6, 320, (g, W, H) => {
    rect(g, 0, 0, W, H, '#8a8c8e'); rect(g, 3, 3, W - 6, H - 6, '#f4f4f0');
    txt(g, '工程表', 12, 10, { s: 1, col: '#1a1a1a' });
    txt(g, 'WATER MAIN, STATION RD.', W - 12, 10, { s: 1, col: '#2a4a8a', align: 'right' });
    const x0 = 92, y0 = 46, cw = (W - x0 - 12) / 8, rh = 22;
    for (let k = 0; k <= 8; k++) rect(g, x0 + k * cw, y0, 1, rh * 5, '#c8c8c4');
    for (let k = 0; k < 8; k++) txt(g, String(k + 1), x0 + k * cw + cw / 2, y0 - 14, { s: 1, col: '#6a6a6a', align: 'center' });
    const jobs = [['掘削', 0, 3, '#c8302a'], ['配管', 2, 5, '#2a5aa8'], ['埋戻し', 4, 6, '#2f7a54'], ['舗装', 6, 7, '#1a1a1a'], ['片付け', 7, 8, '#e8a020']];
    jobs.forEach(([j, a, b, c], i) => {
      const y = y0 + i * rh;
      rect(g, 8, y + rh - 1, W - 20, 1, '#dcdcd8');
      txt(g, j, 12, y + 5, { s: 1, col: '#1a1a1a' });
      rect(g, x0 + a * cw + 2, y + 7, (b - a) * cw - 4, 8, c);
    });
    rect(g, Math.round(x0 + 2.4 * cw), y0 - 4, 2, rh * 5 + 8, '#d8402a'); // (today)
    for (const [x, c] of [[24, '#d8402a'], [44, '#2a5aa8'], [64, '#e8a020']]) { rect(g, x, H - 24, 10, 10, c); rect(g, x + 2, H - 22, 3, 3, '#ffffff'); }
    rect(g, 3, H - 9, W - 6, 5, '#b8bab8'); // the pen tray
    rect(g, 140, H - 12, 34, 3, '#1a1a1a'); rect(g, 174, H - 12, 6, 3, '#c8302a'); // a marker in it
  }, { name: 'rw_schedule', rough: 0.3, ...o });
}
/** The hut's wall calendar: a real photograph (cherry blossom, off the shop calendar's sheet), August's grid in pixel type. */
export function wallCalendar(o = {}) {
  const m = signPlane(0.3, 0.45, 640, (g, W, H) => {
    rect(g, 0, 0, W, H, '#f2ece0');
    const img = printImage('misc'), r = printRegions('misc')['shop:calendar'];
    const ph = Math.round(H * 0.46);
    if (img && r) { g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(img, r[0] + 8, r[1] + 8, 240, 182, 4, 4, W - 8, ph - 4); g.imageSmoothingEnabled = false; }
    else rect(g, 4, 4, W - 8, ph - 4, '#c8b8b0');
    txt(g, '8', 10, ph + 8, { s: 3, col: '#c8302a' });
    txt(g, '昭和61年', W - 8, ph + 10, { s: 1, col: '#3a3a3a', align: 'right' });
    txt(g, 'AUGUST', W - 8, ph + 26, { s: 1, col: '#3a3a3a', align: 'right' });
    const gx = 6, gy = ph + 48, cw = (W - 12) / 7;
    [...'日月火水木金土'].forEach((d, c) => txt(g, d, gx + c * cw + cw / 2, gy - 2, { s: 1, col: c === 0 ? '#c8302a' : '#6a6a6a', align: 'center' }));
    rect(g, gx, gy + 14, W - 12, 1, '#c8c0b0');
    let d = 1 - 5; // (the 1st on a Friday)
    for (let rr = 0; rr < 6; rr++) for (let c = 0; c < 7; c++, d++) {
      if (d < 1 || d > 31) continue;
      txt(g, String(d), gx + c * cw + cw / 2, gy + 18 + rr * 14, { s: 1, col: c === 0 ? '#c8302a' : '#2a2a2a', align: 'center' });
    }
  }, { name: 'rw_calendar', rough: 0.8, ...o });
  return m;
}

/** The excavator maker's decal (an original maker: つばめ建機 TSUBAME, model TS-25): black vinyl on the engine cover, scuffed through to the orange. */
export function excavatorDecal(o = {}) {
  return signPlane(0.64, 0.2, 256, (g, W, H) => {
    rect(g, 0, 0, W, H, '#1c1a18'); rect(g, 0, 0, W, 1, '#34302a');
    drawAlagard(g, 'TSUBAME', 6, 8, { a: 1, col: '#f2ead8' }); // (the maker's name: Alagard)
    // a red swallow's tail under the name, forked at the end
    rect(g, 6, 24, W - 22, 3, '#c8302a');
    for (let i = 0; i < 8; i++) { rect(g, W - 16 + i, 24 - (i >> 1), 2, 1, '#c8302a'); rect(g, W - 16 + i, 26 + (i >> 1), 2, 1, '#c8302a'); }
    txt(g, 'つばめ建機', 6, 33, { s: 1, col: '#f2ead8' });
    txt(g, 'TS-25', W - 8, 33, { s: 1, col: '#f2b13a', align: 'right' });
    // scuffs: the orange showing through, a few lighter scratches
    const r = rng(131);
    for (let i = 0; i < 26; i++) { const x = Math.floor(r() * W), y = Math.floor(r() * H); rect(g, x, y, 1 + Math.floor(r() * 3), 1, r() < 0.6 ? '#c8642a' : '#5a5650'); }
    for (const [x, y] of [[0, 0], [W - 3, 0], [0, H - 2], [W - 4, H - 2]]) rect(g, x, y, 3, 2, '#c8642a');
  }, { name: 'exc_decal', rough: 0.45, ...o });
}
/** Its model plate further back on the flank (over the old maker's number): TS25 in orange on black vinyl, 2.5t. */
export function excavatorPlate(o = {}) {
  return signPlane(0.3, 0.22, 256, (g, W, H) => {
    rect(g, 0, 0, W, H, '#1c1a18'); rect(g, 0, 0, W, 1, '#34302a');
    drawAlagard(g, 'TS25', 5, 8, { a: 1, col: '#f2b13a' });
    txt(g, '2.5t', 5, 28, { s: 1, col: '#f2ead8' });
    rect(g, 5, H - 9, W - 10, 2, '#c8302a');
    const r = rng(173);
    for (let i = 0; i < 12; i++) { const x = Math.floor(r() * W), y = Math.floor(r() * H); rect(g, x, y, 1 + Math.floor(r() * 2), 1, r() < 0.6 ? '#c8642a' : '#5a5650'); }
    for (const [x, y] of [[0, H - 2], [W - 3, 0]]) rect(g, x, y, 3, 2, '#c8642a');
  }, { name: 'exc_plate', rough: 0.45, ...o });
}

export const _test = { PX_CAP };

/** The sorting-bin stickers by the river (src/plugins/rivercleanup.js): kind 'burn' | 'nonburn' | 'can' | 'pet'. */
export const BIN_KINDS = {
  burn: { jp: '燃えるゴミ', en: 'BURNABLE', sub: 'kitchen, paper, rubber', bg: '#2f7a46', lip: '#58a06a', rim: '#123a20' },
  nonburn: { jp: '燃えないゴミ', en: 'NON-BURNABLE', sub: 'metal, glass, china', bg: '#3e5e8a', lip: '#6a8ab4', rim: '#16263e' },
  can: { jp: 'カン', en: 'CANS', sub: 'rinse, then crush', bg: '#c89a1c', lip: '#e8c050', rim: '#4a3608' },
  pet: { jp: 'ペットボトル', en: 'PET BOTTLES', sub: 'cap and label off', bg: '#d0662a', lip: '#ec9258', rim: '#4a1e08' },
};
export function binLabel(kind, o = {}) {
  const K = BIN_KINDS[kind] || BIN_KINDS.burn;
  return signPlane(0.3, 0.2, 512, (g, W, H) => {
    board(g, W, H, { bg: '#f2eee2', rim: K.rim, lip: '#fffcf2', seed: 91 + kind.length, wear: 0.7, bolts: false });
    rect(g, 1, 1, W - 2, 34, K.bg); rect(g, 1, 1, W - 2, 1, K.lip); rect(g, 1, 35, W - 2, 1, K.rim);
    txt(g, K.jp, W / 2, 6, { s: 2, col: '#fffaf0', sh: K.rim, align: 'center', max: W - 8 });
    txt(g, K.en, W / 2, 46, { s: 2, col: '#22201c', align: 'center', max: W - 10 });
    txt(g, K.sub, W / 2, 76, { s: 1, col: '#5a5448', align: 'center', max: W - 8 });
  }, { name: 'bin_label_' + kind, rough: 0.55, ...o });
}
