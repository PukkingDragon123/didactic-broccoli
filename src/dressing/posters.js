// The salon's printed things, made when it opens: the signboard's lettering and three posters on the walls. Each poster
// is a different layout built only from real things: a real photograph for the backdrop (CC0 / CC BY prints already
// shipped and credited, public/img/photos/prints), a render of one of our own in-game people modelling the style (drawn
// by the cards' preview renderer, src/dressing/previews.js snapshot), and English text set in Alagard on its pixel grid
// (thresholded to hard pixels, ink outlines and hard offset shadows; no glow, no gradient). Nearest filtering, so the
// print reads as crisp pixel art up close.
//   const art = await salonArt(previews, set)   puts the textures on the set's sign and poster planes
//   art.dispose()
import * as THREE from 'three';
import { createAvatarHuman, normalizeAvatar } from '../people/avatar.js';

const BASE = (import.meta.env?.BASE_URL ?? '/') + 'img/photos/prints/';
const INK = '#1a0f16';

function img(src) {
  return new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
}
const fontReady = () => (document.fonts?.load ? Promise.all([document.fonts.load('16px "Alagard"'), document.fonts.load('32px "Alagard"'), document.fonts.load('48px "Alagard"')]).catch(() => {}) : Promise.resolve());

/** Text on the pixel grid: drawn, thresholded to hard pixels, then inked (outline) and shadowed (hard offset). */
function pixText(g, text, x, y, { size = 16, fill = '#f4e8cc', outline = INK, shadow = null, sx = 1, sy = 1, align = 'left' } = {}) {
  const c = document.createElement('canvas'), m = c.getContext('2d', { willReadFrequently: true });
  m.font = `${size}px "Alagard", "Pixelify Sans"`;
  const w = Math.ceil(m.measureText(text).width) + 8, h = Math.ceil(size * 1.4) + 8;
  c.width = w; c.height = h;
  m.font = `${size}px "Alagard", "Pixelify Sans"`;
  m.textBaseline = 'top'; m.fillStyle = '#fff';
  m.fillText(text, 4, 4);
  const d = m.getImageData(0, 0, w, h);
  for (let i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i] >= 110 ? 255 : 0;
  m.putImageData(d, 0, 0);
  const tint = (col) => { const t = document.createElement('canvas'); t.width = w; t.height = h; const q = t.getContext('2d'); q.drawImage(c, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = col; q.fillRect(0, 0, w, h); return t; };
  const x0 = Math.round(align === 'center' ? x - (w - 8) / 2 : align === 'right' ? x - (w - 8) : x) - 4, y0 = Math.round(y) - 4;
  if (shadow) { const s = tint(shadow); g.drawImage(s, x0 + sx * 2, y0 + sy * 2); for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.drawImage(s, x0 + sx * 2 + ox, y0 + sy * 2 + oy); }
  if (outline) { const o = tint(outline); for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) g.drawImage(o, x0 + ox, y0 + oy); }
  g.drawImage(tint(fill), x0, y0);
  return w - 8;
}
/** A photo drawn to cover a box (cropped to fit), at the canvas's own resolution. */
function cover(g, im, x, y, w, h, fx = 0.5, fy = 0.5) {
  if (!im) { g.fillStyle = '#5a2a50'; g.fillRect(x, y, w, h); return; }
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

// the three posters: who models the style, the photo behind them, the words, and a layout of their own
const POSTERS = [
  {
    id: 'perm', photo: 'camellia.jpg', look: { body: 'f', hair: 'perm', hairCol: 'lilac', skin: 'fair', top: 'knit', topCol: 'plum', eyes: 'almond', brows: 'arched', cheeks: 'blush', seed: 31 }, turn: 0.35,
    draw(g, W, H, ph, who) {
      cover(g, ph, 0, 0, W, H, 0.5, 0.4);
      band(g, 0, 0, W, 62, 'rgba(26,15,22,.72)');
      pixText(g, 'PERM WEEK', W / 2, 8, { size: 32, fill: '#ffe2e8', shadow: '#a8405e', align: 'center' });
      pixText(g, 'soft sets · cold waves', W / 2, 42, { size: 16, fill: '#f2d070', align: 'center' });
      if (who) g.drawImage(who, Math.round((W - who.width) / 2), H - who.height - 34);
      band(g, 0, H - 40, W, 40, '#2e1630'); band(g, 0, H - 40, W, 2, '#e8bd4e');
      pixText(g, 'Book at the desk', 10, H - 30, { size: 16, fill: '#f4e8cc' });
      band(g, W - 78, H - 56, 70, 30, '#d0607e'); band(g, W - 78, H - 56, 70, 2, '#ffd2dc');
      pixText(g, '¥800', W - 43, H - 50, { size: 16, fill: '#fffaee', align: 'center' });
    },
  },
  {
    id: 'cut', photo: 'tulips.jpg', look: { body: 'm', hair: 'sidepart', hairCol: 'black', skin: 'light', top: 'flannel', topCol: 'navy', eyes: 'sharp', brows: 'straight', seed: 12 }, turn: -0.4,
    draw(g, W, H, ph, who) {
      cover(g, ph, 0, 0, W, Math.round(H * 0.62), 0.5, 0.55);
      band(g, 0, Math.round(H * 0.62), W, H, '#f4e8cc');
      band(g, 0, Math.round(H * 0.62), W, 3, INK);
      if (who) g.drawImage(who, W - who.width + 6, Math.round(H * 0.62) - who.height + 40);
      pixText(g, 'THE', 12, Math.round(H * 0.62) + 14, { size: 16, fill: '#a8405e', outline: null });
      pixText(g, 'CLEAN', 12, Math.round(H * 0.62) + 32, { size: 32, fill: '#2e1630', outline: null, shadow: '#e8bd4e' });
      pixText(g, 'CUT', 12, Math.round(H * 0.62) + 64, { size: 32, fill: '#2e1630', outline: null, shadow: '#e8bd4e' });
      pixText(g, 'Wash, cut, a hot towel', 12, H - 26, { size: 16, fill: '#5c2818', outline: null });
      band(g, 10, 10, 64, 26, '#2e1630');
      pixText(g, '¥600', 42, 15, { size: 16, fill: '#f2d070', align: 'center', outline: null });
    },
  },
  {
    id: 'colour', photo: 'wisteria.jpg', look: { body: 'f', hair: 'long', hairCol: 'pink', skin: 'light', top: 'tee', topCol: 'white', eyes: 'sparkly', brows: 'soft', cheeks: 'blush', seed: 47 }, turn: 0.15,
    draw(g, W, H, ph, who) {
      cover(g, ph, 0, 0, W, H, 0.5, 0.5);
      // a rose frame line, inset
      for (const [c, o] of [[INK, 6], ['#e8bd4e', 7], [INK, 9]]) { g.strokeStyle = c; g.lineWidth = 1; g.strokeRect(o + 0.5, o + 0.5, W - o * 2 - 1, H - o * 2 - 1); }
      if (who) g.drawImage(who, 12, H - who.height - 12);
      pixText(g, 'TINT', W - 14, 22, { size: 32, fill: '#ffe2e8', shadow: '#7a2a78', align: 'right' });
      pixText(g, '& GLOSS', W - 14, 56, { size: 32, fill: '#ffe2e8', shadow: '#7a2a78', align: 'right' });
      pixText(g, 'Eleven shades.', W - 14, 96, { size: 16, fill: '#fff0a8', align: 'right' });
      pixText(g, 'One sitting.', W - 14, 114, { size: 16, fill: '#fff0a8', align: 'right' });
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

/** Make the sign's lettering and the posters, and put them on the set. */
export async function salonArt(previews, set) {
  const made = [];
  await fontReady();
  const W = 256, H = 360;
  const photos = await Promise.all(POSTERS.map((p) => img(BASE + p.photo)));
  const mats = [];
  // the posters: on the back wall either side of the mirror, and over the sofa
  const spots = [
    { x: -1.42, y: 1.58, z: set.room.z0 + 0.012, ry: 0 },
    { x: 1.4, y: 1.58, z: set.room.z0 + 0.012, ry: 0 },
    { x: set.room.x0 + 0.012, y: 1.62, z: 1.55, ry: Math.PI / 2 },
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
  // the signboard's lettering: gilt on the plum lacquer
  const sign = set.sign;
  if (sign) {
    const c = document.createElement('canvas'); c.width = 448; c.height = 104;
    const g = c.getContext('2d');
    pixText(g, 'Glass Slipper', 224, 14, { size: 48, fill: '#f0c85a', shadow: '#4a2346', align: 'center' });
    pixText(g, 'BEAUTY SALON  ·  CUTS  ·  COLOUR', 224, 74, { size: 16, fill: '#f4e8cc', align: 'center' });
    const t = texOf(c);
    const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.5, roughness: 0.4, emissive: new THREE.Color(0xffffff), emissiveMap: t, emissiveIntensity: 0.18 });
    const geo = new THREE.PlaneGeometry(1.12, 1.12 * 104 / 448);
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(0, 0.17, 0.032);
    sign.add(mesh);
    made.push(t, m, geo);
  }
  return { dispose() { for (const x of made) x.dispose(); made.length = 0; for (const m of mats) m.removeFromParent(); } };
}
