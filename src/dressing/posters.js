// The barbershop's printed things, made when it opens: three style posters on the walls. Each poster
// is a different layout built only from real things: a real photograph for the backdrop (CC0 / CC BY prints already
// shipped and credited, public/img/photos/prints), a render of one of our own in-game people modelling the style (drawn
// by the cards' preview renderer, src/dressing/previews.js snapshot), and English text set in PixelSans on its pixel grid
// (thresholded to hard pixels, ink outlines and hard offset shadows; no glow, no gradient). Nearest filtering, so the
// print reads as crisp pixel art up close.
//   const art = await salonArt(previews, set)   puts the posters on the set's walls
//   art.dispose()
import * as THREE from 'three';
import { createAvatarHuman, normalizeAvatar } from '../people/avatar.js';
import { drawPS, psWidth } from '../gfx/pixelSans.js';

const BASE = (import.meta.env?.BASE_URL ?? '/') + 'img/photos/prints/';
const INK = '#141620';

function img(src) {
  return new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
}
const fontReady = () => Promise.resolve(); // (the type is PixelSans's own pixels: nothing to wait for)

/** A headline on the pixel grid in Alagard (src/gfx/pixelSans.js drawPS ala: the owner's big-text face) at the biggest
 *  whole multiple near size that fits the canvas, inked (hard outline) and shadowed (hard offset). y = the top of the
 *  capitals. Returns the width. */
function pixText(g, text, x, y, { size = 16, fill = '#f4e8cc', outline = INK, shadow = null, sx = 1, sy = 1, align = 'left' } = {}) {
  const W = g.canvas.width, room = align === 'center' ? 2 * Math.min(x, W - x) - 6 : align === 'right' ? x - 3 : W - x - 3;
  let k = Math.max(1, Math.round(size * 1.25 / 11));
  while (k > 1 && psWidth(text, k, 0, 0, true) > room) k--;
  if (shadow) for (const [ox, oy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) drawPS(g, text, x + sx * 2 + ox, y + sy * 2 + oy, { s: k, ala: true, col: shadow, align });
  drawPS(g, text, x, y, { s: k, ala: true, col: fill, align, outline: outline || undefined, ow: 1 });
  return psWidth(text, k, 0, 0, true);
}
/** A photo drawn to cover a box (cropped to fit), at the canvas's own resolution. */
function cover(g, im, x, y, w, h, fx = 0.5, fy = 0.5) {
  if (!im) { g.fillStyle = '#2a3a52'; g.fillRect(x, y, w, h); return; }
  const k = Math.max(w / im.width, h / im.height), sw = w / k, sh = h / k;
  g.imageSmoothingEnabled = true;
  g.drawImage(im, (im.width - sw) * fx, (im.height - sh) * fy, sw, sh, x, y, w, h);
  g.imageSmoothingEnabled = false;
}
const band = (g, x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };

function texOf(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = 4;
  return t;
}

// the three posters (a barbershop's style cards): who models the style, the photo behind them, the words, a layout each
const NAVY = '#1c2a48', RED = '#b8322a', CREAM = '#f4ecd8', GOLD = '#e8b440';
const POSTERS = [
  {
    id: 'cut', photo: 'bamboo_forest.jpg', look: { body: 'm', hair: 'sidepart', hairCol: 'black', skin: 'light', top: 'flannel', topCol: 'navy', eyes: 'sharp', brows: 'straight', seed: 12 }, turn: -0.4,
    draw(g, W, H, ph, who) {
      const y0 = Math.round(H * 0.62);
      cover(g, ph, 0, 0, W, y0, 0.5, 0.55);
      band(g, 0, y0, W, H, CREAM);
      band(g, 0, y0, W, 3, INK);
      if (who) g.drawImage(who, W - who.width + 6, y0 - who.height + 40);
      pixText(g, 'THE', 12, y0 + 14, { size: 16, fill: RED, outline: null });
      pixText(g, 'CLEAN', 12, y0 + 32, { size: 32, fill: NAVY, outline: null, shadow: GOLD });
      pixText(g, 'CUT', 12, y0 + 64, { size: 32, fill: NAVY, outline: null, shadow: GOLD });
      pixText(g, 'Wash, cut, a hot towel', 12, H - 26, { size: 16, fill: '#3a2a1c', outline: null });
      band(g, 10, 10, 64, 26, NAVY);
      pixText(g, '¥600', 42, 15, { size: 16, fill: GOLD, align: 'center', outline: null });
    },
  },
  {
    id: 'shave', photo: 'frozen_lake.jpg', look: { body: 'm', hair: 'short', hairCol: 'brown', skin: 'warm', top: 'knit', topCol: 'charcoal', eyes: 'sleepy', brows: 'thick', seed: 64 }, turn: 0.3,
    draw(g, W, H, ph, who) {
      cover(g, ph, 0, 0, W, H, 0.5, 0.45);
      band(g, 0, 0, W, 62, 'rgba(18,24,40,.74)');
      pixText(g, 'HOT TOWEL', W / 2, 8, { size: 32, fill: CREAM, shadow: RED, align: 'center' });
      pixText(g, 'SHAVE', W / 2, 40, { size: 16, fill: GOLD, align: 'center' });
      if (who) g.drawImage(who, Math.round((W - who.width) / 2), H - who.height - 34);
      band(g, 0, H - 40, W, 40, NAVY); band(g, 0, H - 40, W, 2, GOLD);
      pixText(g, 'Razor, lather, tonic', 10, H - 30, { size: 16, fill: CREAM });
      band(g, W - 78, H - 56, 70, 30, RED); band(g, W - 78, H - 56, 70, 2, '#f0a890');
      pixText(g, '¥400', W - 43, H - 50, { size: 16, fill: '#fffaee', align: 'center' });
    },
  },
  {
    id: 'perm', photo: 'sunset_peak.jpg', look: { body: 'f', hair: 'perm', hairCol: 'chapatsu', skin: 'fair', top: 'knit', topCol: 'mustard', eyes: 'almond', brows: 'arched', seed: 31 }, turn: 0.15,
    draw(g, W, H, ph, who) {
      cover(g, ph, 0, 0, W, H, 0.5, 0.5);
      // a navy and gold frame line, inset
      for (const [c, o] of [[INK, 6], [GOLD, 7], [INK, 9]]) { g.strokeStyle = c; g.lineWidth = 1; g.strokeRect(o + 0.5, o + 0.5, W - o * 2 - 1, H - o * 2 - 1); }
      if (who) g.drawImage(who, 12, H - who.height - 12);
      pixText(g, 'PERM', W - 14, 22, { size: 32, fill: CREAM, shadow: NAVY, align: 'right' });
      pixText(g, '& SET', W - 14, 56, { size: 32, fill: CREAM, shadow: NAVY, align: 'right' });
      pixText(g, 'Curls that last', W - 14, 96, { size: 16, fill: '#fff0a8', align: 'right' });
      pixText(g, 'the whole season.', W - 14, 114, { size: 16, fill: '#fff0a8', align: 'right' });
    },
  },
];

/** A head-and-shoulders render of a person in a look (from the preview renderer), as a canvas. */
function portrait(previews, look, turn, w, h) {
  const human = createAvatarHuman(normalizeAvatar(look), { lazy: false });
  try {
    human.setExpression('smile');
    for (let i = 0; i < 4; i++) human.update(1 / 30, {});
    human.root.rotation.y = turn;
    const H = human.height;
    return previews.snapshot(human.root, { w, h, look: new THREE.Vector3(0, H * 0.83, 0), span: H * 0.42, up: 0.08 });
  } finally { human.dispose(); }
}

/** Make the posters and put them on the set's walls. */
export async function salonArt(previews, set) {
  const made = [];
  await fontReady();
  const W = 256, H = 360;
  const photos = await Promise.all(POSTERS.map((p) => img(BASE + p.photo)));
  const mats = [];
  // the posters: two on the left wall either side of the clock, one on the right wall between the hood dryers
  const spots = [
    { x: set.room.x0 + 0.012, y: 1.64, z: -0.4, ry: Math.PI / 2 },
    { x: set.room.x0 + 0.012, y: 1.64, z: 0.6, ry: Math.PI / 2 },
    { x: set.room.x1 - 0.012, y: 1.86, z: 0.06, ry: -Math.PI / 2 },
  ];
  POSTERS.forEach((P, i) => {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    let who = null;
    try { who = previews ? portrait(previews, P.look, P.turn, 150, 190) : null; } catch (e) { console.warn('salon poster', e); }
    P.draw(g, W, H, photos[i], who);
    const t = texOf(c);
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, metalness: 0 });
    const geo = new THREE.PlaneGeometry(0.5, 0.5 * H / W);
    const mesh = new THREE.Mesh(geo, m);
    const S = spots[i];
    mesh.position.set(S.x, S.y, S.z); mesh.rotation.y = S.ry;
    mesh.receiveShadow = true;
    set.group.add(mesh);
    made.push(t, m, geo); mats.push(mesh);
  });
  return { dispose() { for (const x of made) x.dispose(); made.length = 0; for (const m of mats) m.removeFromParent(); } };
}
