// The station forecourt's signs (src/world/Station.js, src/world/Roadworks.js): painted enamel, steel and plywood
// boards with their lettering in the game's high-res pixel type (src/gfx/pixfont.js: Alagard for Latin, DotGothic16 for
// kana and kanji, at their native 16 px grid or whole multiples), hard pixel rims and offset shadows, a little honest
// weathering (rust weeping from the bolts, grime along the bottom edge, chipped corners). No glows or gradients: a lit
// sign is a light box (its own face as the emissive map), switched with the time of day through town.nightGlow.
// All names are made up for the game.
//   signPlane(w, h, ppm, draw(g, W, H), { glow: [day, night], rough, metal, alpha, name }) -> Mesh (a quad facing +z)
//   lineMap / stationName / platformName / roadworksNotice / roadClosed / kaikanFascia(owned) / kaikanBlade(owned)
//   kaikanBillboard(owned) / windowPaper(kind) / doorPaper(owned) / kioskSign / kissaSign / pharmacySign / taxiSign /
//   busTimetable / carParkSign      (each draws into a canvas; call redrawSigns() after a state change)
import * as THREE from 'three';
import { drawPx, textWPx, PX_CAP } from '../gfx/pixfont.js';

const LIVE = new Set();
let fontsIn = false;
if (typeof document !== 'undefined' && document.fonts) {
  Promise.all(['16px "Alagard"', '16px "DotGothic16"'].map((f) => document.fonts.load(f, '杜王駅前ガチャ会館工事中ご迷惑をおかけします売物件テナント募集喫茶薬局売店のりば時刻表 ABC').catch(() => null)))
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
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: rough, metalness: metal, transparent: false, alphaTest: alpha ? 0.5 : 0, side: THREE.FrontSide });
  if (glow) { mat.emissive = new THREE.Color(0xffffff); mat.emissiveMap = tex; mat.emissiveIntensity = glow[0]; if (nightGlow) nightGlow.push([mat, glow[0], glow[1]]); }
  mat.name = name;
  const redraw = () => { g.clearRect(0, 0, W, H); draw(g, W, H); tex.needsUpdate = true; };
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
/** Pixel text with a hard 1-texel drop shadow (down-right), at whole multiples s of the font's grid. */
function txt(g, str, x, y, { s = 1, col = '#1a1420', sh = null, align = 'left', max = 0 } = {}) {
  if (sh) drawPx(g, str, x + s, y + s, { s, col: sh, align, max });
  return drawPx(g, str, x, y, { s, col, align, max });
}
/** Vertical type: one character a row, centred on x. */
function vtxt(g, str, x, y, { s = 1, col = '#1a1420', sh = null, step = 16 } = {}) {
  let yy = y;
  for (const ch of str) { txt(g, ch, x, yy, { s, col, sh, align: 'center' }); yy += step * s; }
  return yy;
}

// ------------------------------------------------------------------ the station
/** The name board along the parapet: 杜王駅 / MORIO STATION, white enamel, a green band (lit at night). */
export function stationName(w = 9, h = 0.7, o = {}) {
  return signPlane(w, h, 128, (g, W, H) => {
    board(g, W, H, { bg: '#ece8de', lip: '#fbf9f2', seed: 11, wear: 0.8 });
    rect(g, 1, H - 16, W - 2, 10, '#2f7a54'); rect(g, 1, H - 16, W - 2, 1, '#4c9a70'); rect(g, 1, H - 7, W - 2, 1, '#1d5238');
    const cx = Math.round(W * 0.36);
    txt(g, '杜王駅', cx, 12, { s: 4, col: '#1a2a24', align: 'center' });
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
  return signPlane(1.8, 1.1, 256, (g, W, H) => {
    board(g, W, H, { bg: '#f2efe6', lip: '#ffffff', seed: 21, wear: 0.5 });
    rect(g, 1, 1, W - 2, 40, '#2f7a54'); rect(g, 1, 40, W - 2, 2, '#1d5238');
    txt(g, '杜王線  運賃表', 16, 10, { s: 2, col: '#ffffff' });
    txt(g, 'MORIO LINE  FARES FROM MORIO', W - 16, 15, { s: 1, col: '#e6f2e8', align: 'right' });
    // the line: a thick green bar, a station stop each, the one you're at boxed in red
    const y = Math.round(H * 0.46), x0 = 46, x1 = W - 46, n = LINE.length;
    rect(g, x0, y - 4, x1 - x0, 9, '#1d5238'); rect(g, x0, y - 4, x1 - x0, 7, '#2f7a54'); rect(g, x0, y - 4, x1 - x0, 1, '#5aa67c');
    LINE.forEach(([jp, en, fare], i) => {
      const x = Math.round(x0 + (x1 - x0) * i / (n - 1));
      const here = fare === 0;
      rect(g, x - 7, y - 7, 15, 15, '#1a1a1a'); rect(g, x - 6, y - 6, 13, 13, here ? '#d8402a' : '#ffffff');
      if (!here) rect(g, x - 3, y - 3, 7, 7, '#e8e4da');
      // name above (kanji) / below (romaji), alternating rows so the longer ones never touch
      txt(g, jp, x, y - 44, { s: here ? 2 : 1, col: here ? '#b8301e' : '#1a1a1a', align: 'center' });
      txt(g, en, x, y + 18 + (i % 2) * 18, { s: 1, col: '#3a3a3a', align: 'center' });
      txt(g, here ? 'HERE' : `¥${fare}`, x, y + 66 + (i % 2) * 18, { s: 1, col: here ? '#b8301e' : '#1d5238', align: 'center' });
    });
    rect(g, 16, H - 70, W - 32, 1, '#c8c2b4');
    txt(g, 'Children half fare.  Tickets from the machines on your left.', 18, H - 58, { s: 1, col: '#3a3a3a' });
    txt(g, '小児半額  きっぷは左の券売機で', 18, H - 34, { s: 1, col: '#3a3a3a' });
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
    txt(g, '◀ 北杜王', 8, H - 28, { s: 1, col: '#ffffff' });
    txt(g, '上山 ▶', W - 8, H - 28, { s: 1, col: '#ffffff', align: 'right' });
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
      txt(g, 'capsule toys  ·  4 floors  ·  open 9-21', W * 0.78, 64, { s: 1, col: '#7a3a2a', align: 'center' });
    } else {
      // the old fascia painted over in grey, the agent's banner tied across it
      board(g, W, H, { bg: '#b8b4aa', rim: '#3a3a36', seed: 92, wear: 1.4 });
      const bx = Math.round(W * 0.18), bw = Math.round(W * 0.64);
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

export const _test = { PX_CAP };
