// The salon's look books (the hair book, the face book, the build book): real books open on rosewood lecterns, a page
// a style. Every page is printed like a 1960s salon look book, only from real things: a real photograph for the
// backdrop (the CC0 / CC BY prints already shipped and credited, public/img/photos/prints), a render of you wearing
// that style (the preview renderer, src/dressing/previews.js snapshot) and English type in Alagard and PixelSans on its
// pixel grid (hard outlines, hard offset shadows; nothing soft). A page still being printed shows a plain loading
// page (stepped dots) until its render lands. Turning the page is a real leaf: a bent, two-sided sheet that lifts at
// the gutter and swings over.
//   drawPage(item, { photo, portrait, worn, kicker, no, of }) -> canvas      loadingPage(t) -> canvas (shared, redrawn)
//   pageLook(item, look) -> the look the page's render wears                  pagePortrait(previews, item, look) -> canvas
//   new Leaf(book, side, frontTex, backTex)  leaf.set(k 0..1)  leaf.dispose()
import * as THREE from 'three';
import { createAvatarHuman, normalizeAvatar } from '../people/avatar.js';
import { drawAlagard, alagardWidth, drawPS, psWidth } from '../gfx/pixelSans.js';

const BASE = (import.meta.env?.BASE_URL ?? '/') + 'img/photos/prints/';
const INK = '#1a0f16', CREAM = '#f4e8cc', PLUM = '#2e1630', ROSE = '#d0607e', GOLD = '#e8bd4e';
/** The page's print (texels) and its size on the book (m). */
export const PAGE_W = 256, PAGE_H = 364, PAGE_M = [0.236, 0.335];
// soft, bright backdrops (flowers, water, light), a different one for each page
const PHOTOS = ['camellia', 'tulips', 'wisteria', 'sakura_branch', 'sunflowers', 'lake_islands', 'atoll', 'snow_apple', 'waterfall', 'bamboo_forest', 'frozen_lake', 'sunset_peak'];
const photos = new Map();
/** The backdrops (loaded once; a page waits for its own). */
export function loadPhotos() {
  for (const p of PHOTOS) if (!photos.has(p)) {
    photos.set(p, null);
    const i = new Image();
    i.onload = () => photos.set(p, i);
    i.onerror = () => photos.set(p, false);
    i.src = BASE + p + '.jpg';
  }
}
/** The n-th page's photo (undefined: still loading; false: missing). */
export const photoFor = (n) => photos.get(PHOTOS[((n % PHOTOS.length) + PHOTOS.length) % PHOTOS.length]);

function cover(g, im, x, y, w, h, fx = 0.5, fy = 0.5) {
  if (!im) { g.fillStyle = '#5a2a50'; g.fillRect(x, y, w, h); return; }
  const k = Math.max(w / im.width, h / im.height), sw = w / k, sh = h / k;
  g.imageSmoothingEnabled = true;
  g.drawImage(im, (im.width - sw) * fx, (im.height - sh) * fy, sw, sh, x, y, w, h);
  g.imageSmoothingEnabled = false;
}
const band = (g, x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
/** Alagard at the biggest whole multiple up to a that fits max px. */
function ala(g, text, x, y, { a = 2, max = PAGE_W - 20, col = CREAM, outline = INK, shadow = null, align = 'left' } = {}) {
  while (a > 1 && alagardWidth(text, a) > max) a--;
  return drawAlagard(g, text, x, y, { a, col, outline: outline || undefined, shadow: shadow || undefined, align });
}

/** The look a page's render wears: you, in that style (hat and glasses off for the hair and face pages). */
export function pageLook(item, look) {
  const L = { ...normalizeAvatar(look), [item.key]: item.value };
  if (item.key === 'hair' || item.key === 'hairCol') L.hat = null;
  if (['eyes', 'brows', 'cheeks', 'eyeCol'].includes(item.key)) { L.hat = null; L.face = null; }
  return L;
}
// how a page frames you: [look-at height, span] as fractions of your height, a turn, the render's size
const FRAME = {
  hair: { y: 0.86, span: 0.34, turn: 0.42, w: 214, h: 224 },
  face: { y: 0.905, span: 0.17, turn: 0.12, w: 214, h: 224 },
  body: { y: 0.5, span: 1.08, turn: 0.38, w: 170, h: 236 },
};
const frameOf = (key) => (key === 'body' || key === 'shape' ? FRAME.body : ['eyes', 'brows', 'cheeks', 'eyeCol'].includes(key) ? FRAME.face : FRAME.hair);
/** A render of you wearing the page's style (a person made for it, then thrown away). */
export function pagePortrait(previews, item, look) {
  const F = frameOf(item.key);
  const human = createAvatarHuman(normalizeAvatar(pageLook(item, look)), { lazy: false });
  try {
    human.setExpression?.(item.key === 'brows' ? 'smug' : 'smile');
    for (let i = 0; i < 4; i++) human.update(1 / 30, {});
    human.root.rotation.y = F.turn;
    const H = human.height;
    return previews.snapshot(human.root, { w: F.w, h: F.h, look: new THREE.Vector3(0, H * F.y, 0), span: H * F.span, up: item.key === 'body' || item.key === 'shape' ? 0.12 : 0.06 });
  } finally { human.dispose(); }
}

/** A printed page: its photo, you in the style, the name, its number, a stamp when it's the one you have. */
export function drawPage(item, { photo, portrait, worn = false, kicker = '', no = 1, of = 1 } = {}) {
  const c = document.createElement('canvas'); c.width = PAGE_W; c.height = PAGE_H;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const W = PAGE_W, H = PAGE_H, foot = 86;
  band(g, 0, 0, W, H, CREAM);
  // the photo, inset with a thin ink rule (the printer's margin left cream)
  const px = 10, py = 10, pw = W - 20, ph = H - foot - 14;
  cover(g, photo || null, px, py, pw, ph, 0.5, 0.45);
  if (portrait) g.drawImage(portrait, Math.round(px + (pw - portrait.width) / 2), Math.round(py + ph - portrait.height));
  g.strokeStyle = INK; g.lineWidth = 1; g.strokeRect(px - 0.5, py - 0.5, pw + 1, ph + 1);
  // the number tab, top left
  const tag = `No. ${no}`;
  const tw = psWidth(tag, 1) + 10;
  band(g, px, py, tw, 15, PLUM); band(g, px, py + 15, tw, 1, GOLD);
  drawPS(g, tag, px + 5, py + 4, { s: 1, col: CREAM });
  // the name and its kicker
  const fy = H - foot + 6;
  if (kicker) drawPS(g, kicker.toUpperCase(), 12, fy, { s: 1, col: ROSE });
  ala(g, item.name, 12, fy + 16, { a: 2, col: PLUM, outline: null, shadow: GOLD, max: W - 24 });
  band(g, 12, H - 22, W - 24, 1, '#c8b08a');
  drawPS(g, `${no} of ${of}`, W - 12, H - 16, { s: 1, col: '#7a5a48', align: 'right' });
  drawPS(g, 'Glass Slipper look book', 12, H - 16, { s: 1, col: '#7a5a48' });
  if (worn) {
    // a rubber stamp, slightly crooked: the one you have
    const sw = alagardWidth('YOURS', 1) + 14, sx = W - sw - 16, sy = py + ph - 30;
    g.save(); g.translate(sx + sw / 2, sy + 10); g.rotate(-0.08); g.translate(-(sx + sw / 2), -(sy + 10));
    band(g, sx - 2, sy - 2, sw + 4, 24, INK); band(g, sx, sy, sw, 20, ROSE);
    drawAlagard(g, 'YOURS', sx + 7, sy + 5, { a: 1, col: '#fffaee' });
    g.restore();
  }
  return c;
}

/** The page still printing: cream paper, the name if known, three stepped dots (redrawn as t moves). */
let loadC = null, loadT = -1;
export function loadingPage(t = 0) {
  if (!loadC) { loadC = document.createElement('canvas'); loadC.width = PAGE_W; loadC.height = PAGE_H; }
  const step = Math.floor(t * 3) % 4;
  if (step === loadT) return loadC;
  loadT = step;
  const g = loadC.getContext('2d'), W = PAGE_W, H = PAGE_H;
  band(g, 0, 0, W, H, CREAM);
  g.strokeStyle = '#c8b08a'; g.lineWidth = 1; g.strokeRect(9.5, 9.5, W - 19, H - 105);
  ala(g, 'Printing', W / 2, H / 2 - 40, { a: 2, col: PLUM, outline: null, shadow: GOLD, align: 'center' });
  for (let i = 0; i < 3; i++) band(g, W / 2 - 18 + i * 14, H / 2 + 4, 8, 8, i < step ? PLUM : '#e2d2b0');
  drawPS(g, 'Glass Slipper look book', 12, H - 16, { s: 1, col: '#7a5a48' });
  return loadC;
}

/** A canvas as a page's texture (nearest: the print reads as crisp pixels up close). */
export function pageTex(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = 4;
  return t;
}
/** A page lying on the book (its holder's middle), as a mesh. */
export function pageMesh(tex) {
  const geo = new THREE.PlaneGeometry(...PAGE_M);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82, metalness: 0 });
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  return m;
}

/**
 * A turning leaf: hinged at the gutter, bent as it swings over (the outer edge trails, then catches up). side: the
 * page it lifts from (+1 the right page turning left, -1 the left turning right). front: that page's print, back: the
 * print on its other side (the new page it lands as).
 */
export class Leaf {
  constructor(book, side, front, back) {
    this.side = side;
    const N = this.N = 12;
    const mk = (flipU) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 1) * 2 * 3), 3));
      const uv = [], idx = [];
      for (let i = 0; i <= N; i++) {
        let u = i / N;
        if (side < 0) u = 1 - u; // (the left page: its outer edge is u = 0)
        if (flipU) u = 1 - u;
        uv.push(u, 0, u, 1);
      }
      for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      return g;
    };
    this.gf = mk(false); this.gb = mk(true);
    this.mf = new THREE.MeshStandardMaterial({ map: front, roughness: 0.82, side: side > 0 ? THREE.FrontSide : THREE.BackSide });
    this.mb = new THREE.MeshStandardMaterial({ map: back, roughness: 0.82, side: side > 0 ? THREE.BackSide : THREE.FrontSide });
    this.front = new THREE.Mesh(this.gf, this.mf); this.back = new THREE.Mesh(this.gb, this.mb);
    for (const m of [this.front, this.back]) { m.castShadow = true; m.frustumCulled = false; book.add(m); }
    this.set(0);
  }
  /** k: 0 flat where it started .. 1 flat on the other side. */
  set(k) {
    const N = this.N, W = PAGE_M[0], D = PAGE_M[1] / 2, x0 = 0.022, y0 = 0.0336;
    const th = Math.PI * (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
    const lag = Math.sin(th) * 0.9; // (the bend: the outer edge trails behind the gutter's swing)
    const inner = x0 * Math.cos(th); // (the inner edge rolls over the gutter)
    for (const g of [this.gf, this.gb]) {
      const p = g.attributes.position.array;
      let x = 0, y = 0;
      for (let i = 0; i <= N; i++) {
        const f = i / N;
        if (i > 0) { const a = th - lag * f; x += Math.cos(a) * (W / N); y += Math.sin(a) * (W / N); }
        const X = this.side * (inner + x), Y = y0 + y + 0.0012 * Math.sin(Math.PI * k);
        p.set([X, Y, D, X, Y, -D], i * 6);
      }
      g.attributes.position.needsUpdate = true;
      g.computeVertexNormals();
      g.computeBoundingSphere();
    }
  }
  dispose() {
    this.front.removeFromParent(); this.back.removeFromParent();
    this.gf.dispose(); this.gb.dispose(); this.mf.dispose(); this.mb.dispose();
  }
}
