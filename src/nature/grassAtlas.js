// The grass and weed atlas of the nature kit, hand-pixelled in code at high resolution: 26 cells of 128 x 128 px
// (a clump card is 0.25-0.5 m, so 250-500 px/m), one-pixel blades tapering from two or three pixels at the root,
// short hue-shifted ramps (dark root, bright tip, a shade edge on one side), no smoothing, no gradients. The cells
// follow Hoot Hollow's forest-floor atlas (Moleforge's, the owner's other project) cell for cell, repainted at 4x the
// resolution with the lane's own weeds: korai-shiba lawn grass, fleabane, dandelions and their clocks, dayflower,
// white clover, henbit, speedwell, mock strawberry, plantain, wood sorrel, shepherd's purse, violets, foxtail grass,
// horsetail, silver grass, moss and fallen leaves.
//   paintGrassAtlas() -> { w, h, d: RGBA bytes, rows top-down };  FG: cell indices;  CELL, NCELL
export const CELL = 128;
export const FG = {
  short: 0, mid: 1, tall: 2, fleabane: 3, dandelion: 4, dayflower: 5, clover: 6, henbit: 7, speedwell: 8,
  mockberry: 9, plantain: 10, trefoil: 11, moss: 12, dry: 13, fern: 14, horsetail: 15, reed: 16, cattail: 17,
  sorrel: 18, clock: 19, purse: 20, violet: 21, foxtail: 22, shade: 23, litter: 24, susuki: 25,
};
export const NCELL = 26;
/** cells that flower (they go over to plain leaves, then seed, as the season turns) */
export const FLOWERS = [FG.fleabane, FG.dandelion, FG.dayflower, FG.clover, FG.henbit, FG.speedwell, FG.mockberry, FG.sorrel, FG.purse, FG.violet];

class PixelCanvas {
  constructor(w, h = w) {
    this.w = w; this.h = h;
    this.canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (this.canvas) { this.canvas.width = w; this.canvas.height = h; }
    this.d = new Uint8ClampedArray(w * h * 4);
  }
  set(x, y, c, a = 255) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    this.d[i] = (c >> 16) & 255; this.d[i + 1] = (c >> 8) & 255; this.d[i + 2] = c & 255; this.d[i + 3] = a;
  }
  get(x, y) { const i = (y * this.w + x) * 4; return this.d[i + 3] ? (this.d[i] << 16) | (this.d[i + 1] << 8) | this.d[i + 2] : -1; }
  commit() {
    if (!this.canvas) return null;
    const ctx = this.canvas.getContext('2d'), img = ctx.createImageData(this.w, this.h);
    img.data.set(this.d); ctx.putImageData(img, 0, 0);
    return this.canvas;
  }
}

function makeRng(seed) {
  let s = seed >>> 0;
  const rng = () => {
    s |= 0; s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.range = (a, b) => a + rng() * (b - a);
  rng.int = (a, b) => Math.floor(a + rng() * (b - a + 1));
  rng.pick = (arr) => arr[Math.floor(rng() * arr.length)];
  rng.chance = (p) => rng() < p;
  return rng;
}
/** A hex colour scaled by f (clamped). */
function sh(c, f) {
  const r = Math.min(255, Math.round(((c >> 16) & 255) * f)), g = Math.min(255, Math.round(((c >> 8) & 255) * f)), b = Math.min(255, Math.round((c & 255) * f));
  return (r << 16) | (g << 8) | b;
}

export function paintGrassAtlas() {
  const C = CELL, pc = new PixelCanvas(C * NCELL, C), rng = makeRng(177);
  const B = C - 1; // the ground row
  // ramps: root -> tip (korai-shiba lawn, lush, straw, deep shade, silver grass)
  const LAWN = [0x26401e, 0x2f5222, 0x3a6428, 0x4a7a2e, 0x5c8c34, 0x74a03c, 0x92b44c];
  const LUSH = [0x203c1e, 0x2a4e24, 0x36622a, 0x447632, 0x56883a, 0x6c9c44, 0x88b056];
  const DRY = [0x5a4a28, 0x6e5c30, 0x86703a, 0x9e8644, 0xb49a52, 0xc8ae64, 0xd8c27a];
  const SHADE = [0x18301e, 0x1e3a22, 0x264628, 0x30542e, 0x3a6236, 0x4a7240, 0x5c8250];
  const STEM = [0x2c4a22, 0x365a28, 0x42682e, 0x4e7634];

  /** a blade from (x0, ground) h px high, leaning by `lean` (px of drift per px of height at the tip), w px at the root */
  const blade = (ox, x0, h, lean, ramp = LAWN, w = 2, y0 = 0) => {
    let px = x0, py = 0;
    const edge = rng.chance(0.5) ? -1 : 1;
    for (let y = 0; y <= h; y++) {
      const t = y / Math.max(1, h);
      const x = x0 + lean * t * t * h;
      const ci = Math.min(ramp.length - 1, Math.floor(t * (ramp.length - 0.01)));
      const wid = Math.max(1, Math.round(w * (1 - t * 0.9)));
      // fill the gap when the blade leans faster than a pixel a row
      const steps = Math.max(1, Math.ceil(Math.abs(x - px)));
      for (let s = 1; s <= steps; s++) {
        const xx = px + (x - px) * (s / steps), yy = py + (y - py) * (s / steps);
        for (let k = 0; k < wid; k++) pc.set(ox + xx + k * edge, B - y0 - yy, k === wid - 1 && wid > 1 ? sh(ramp[ci], 0.78) : ramp[ci]);
      }
      px = x; py = y;
    }
    return { x: x0 + lean * h, y: B - y0 - h };
  };
  const field = (c, n, hMin, hMax, ramp = LAWN, lean = 0.35, w = [1, 3]) => {
    for (let i = 0; i < n; i++) blade(c * C, rng.range(4, C - 5), Math.round(rng.range(hMin, hMax)), rng.range(-lean, lean), ramp, rng.int(w[0], w[1]));
  };
  const stem = (c, x, h, lean = 0, ramp = STEM) => blade(c * C, x, h, lean, ramp, 2);
  const disc = (cx, cy, r, col, rim = -1) => {
    for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++) for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d <= r) pc.set(x, y, rim >= 0 && d > r - 1 ? rim : col);
    }
  };
  /** a leaf: a pointed oval along angle a (radians, 0 = right, -pi/2 = up), len x wid px, two tones and a midrib */
  const leaf = (x0, y0, a, len, wid, light, dark, rib = -1, round = 0.5) => {
    const ca = Math.cos(a), sa = Math.sin(a);
    for (let u = 0; u <= len; u++) {
      const t = u / len, half = wid * 0.5 * Math.pow(Math.sin(Math.PI * Math.min(1, t * (1 - round * 0.3) + round * 0.15)), 0.8);
      for (let v = -Math.ceil(half); v <= Math.ceil(half); v++) {
        if (Math.abs(v) > half) continue;
        const x = x0 + ca * u - sa * v, y = y0 + sa * u + ca * v;
        const outline = Math.abs(v) > half - 1;
        pc.set(x, y, outline ? sh(dark, 0.8) : v < 0 ? light : dark);
      }
      if (rib >= 0 && t > 0.05 && t < 0.85) pc.set(x0 + ca * u, y0 + sa * u, rib);
    }
  };
  /** n thin rays round a centre (daisy-like heads), len px */
  const rays = (cx, cy, n, len, col, col2) => {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + rng.range(-0.1, 0.1);
      for (let r = 1; r <= len; r++) pc.set(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.75, r > len - 1 && col2 != null ? col2 : col);
    }
  };

  // ---------------------------------------------------------------- grasses
  field(FG.short, 120, 12, 34, LAWN, 0.3, [1, 2]);
  field(FG.short, 50, 5, 16, LUSH, 0.4, [1, 2]);
  field(FG.mid, 90, 28, 64, LAWN, 0.35);
  field(FG.mid, 20, 14, 30, LUSH, 0.4, [1, 2]);
  field(FG.tall, 44, 56, 112, LUSH, 0.32);
  for (let i = 0; i < 8; i++) { // seed heads catching the light
    const ox = FG.tall * C, x = rng.range(14, C - 15), h = Math.round(rng.range(96, 118));
    const tip = blade(ox, x, h, rng.range(-0.15, 0.15), [0x3a6a2c, 0x50803a, 0x6a9a3e, 0x8aac4c, 0xa8b858], 2);
    for (let k = 0; k < 9; k++) pc.set(ox + tip.x + (k % 2 ? 1 : -1) * (k > 6 ? 0 : 1), tip.y + k, k < 3 ? 0xe8d890 : k % 2 ? 0xc8b46a : 0xd8c47a);
  }
  field(FG.dry, 56, 26, 84, DRY, 0.45);
  field(FG.dry, 14, 10, 30, LAWN.slice(0, 4), 0.3, [1, 2]);
  field(FG.shade, 60, 22, 64, SHADE, 0.4);

  // ---------------------------------------------------------------- flowers (the lane's weeds)
  { // himejoon (fleabane): branching stems, white thread-petalled daisies with yellow hearts
    const c = FG.fleabane, ox = c * C;
    field(c, 30, 10, 34, LAWN, 0.35, [1, 2]);
    for (let i = 0; i < 4; i++) {
      const x = rng.range(20, C - 20), h = Math.round(rng.range(70, 100)), top = stem(c, x, h, rng.range(-0.1, 0.1));
      for (let j = 0; j < 4; j++) {
        const bx = top.x + rng.range(-16, 16), by = top.y + rng.range(-4, 14);
        for (let t = 0; t <= 1; t += 0.06) pc.set(ox + top.x + (bx - top.x) * t, top.y + 10 + (by - top.y - 10) * t, 0x3e6a2e);
        rays(ox + bx, by, 16, 5, 0xfaf6f0, 0xe8e0ee);
        disc(ox + bx, by, 1.8, 0xf2c838, 0xd8a020);
      }
      for (let j = 0; j < 3; j++) leaf(ox + x, B - h * (0.2 + j * 0.2), rng.chance(0.5) ? -0.4 : -2.7, 12, 4, 0x5c8c3a, 0x3e6a2c);
    }
  }
  { // tanpopo (dandelion): a rosette of toothed leaves, fat yellow heads of many rays
    const c = FG.dandelion, ox = c * C;
    field(c, 22, 8, 26, LAWN, 0.3, [1, 2]);
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + rng.range(-1.35, 1.35), len = rng.range(22, 34), x = C / 2 + rng.range(-20, 20);
      leaf(ox + x, B - 1, a, len, 7, 0x5a9438, 0x3c7028, 0x8cb860, 0.3);
      for (let k = 6; k < len; k += 6) pc.set(ox + x + Math.cos(a) * k + Math.sin(a) * 4, B - 1 + Math.sin(a) * k - Math.cos(a) * 4, 0, 0); // (a notch in the leaf's edge)
    }
    for (let i = 0; i < 4; i++) {
      const x = rng.range(24, C - 24), h = Math.round(rng.range(34, 60)), top = stem(c, x, h, rng.range(-0.12, 0.12), [0x4a6a2c, 0x5a7a34, 0x6a8a3c]);
      disc(ox + top.x, top.y, 6.5, 0xf6c41c, 0xd89a10);
      disc(ox + top.x, top.y, 4.2, 0xfad646);
      disc(ox + top.x, top.y, 1.8, 0xe8a81a);
      rays(ox + top.x, top.y, 18, 7, 0xf6c41c);
    }
  }
  { // tsuyukusa (dayflower): two round blue petals and a small white one, yellow stamens; lance leaves
    const c = FG.dayflower, ox = c * C;
    field(c, 18, 10, 30, LUSH, 0.4, [1, 2]);
    for (let i = 0; i < 6; i++) {
      const x = rng.range(16, C - 16), h = Math.round(rng.range(30, 56)), top = stem(c, x, h, rng.range(-0.3, 0.3));
      leaf(ox + x, B - h * 0.4, rng.chance(0.5) ? -0.5 : -2.6, 20, 6, 0x5a9c40, 0x3a7a2e, 0x7ab456);
      const fx = ox + top.x, fy = top.y - 2;
      disc(fx - 3, fy, 3.4, 0x3a6ae0, 0x2448b0); disc(fx + 3, fy, 3.4, 0x4a7af0, 0x2448b0);
      disc(fx - 3.5, fy - 1, 1.3, 0x7aa0ff); disc(fx + 2.5, fy - 1, 1.3, 0x8ab0ff);
      pc.set(fx, fy + 4, 0xf4f4ff); pc.set(fx + 1, fy + 4, 0xe0e4f8);
      for (const d of [-1, 1]) pc.set(fx + d, fy + 2, 0xf8d430);
    }
  }
  { // shirotsumekusa (white clover): trefoil leaves with a pale chevron, white ball heads
    const c = FG.clover, ox = c * C;
    const tref = (x, y, r) => { for (const a of [-2.3, -0.85, -1.57]) { const lx = x + Math.cos(a) * r, ly = y + Math.sin(a) * r * 0.8; disc(lx, ly, r * 0.75, 0x4e8c36, 0x356a28); pc.set(lx, ly, 0x9cc878); } };
    for (let i = 0; i < 14; i++) { const x = rng.range(8, C - 9), h = Math.round(rng.range(8, 26)), top = stem(c, x, h, rng.range(-0.3, 0.3)); tref(ox + top.x, top.y, rng.range(3.2, 4.4)); }
    for (let i = 0; i < 5; i++) {
      const x = rng.range(14, C - 14), h = Math.round(rng.range(30, 46)), top = stem(c, x, h, rng.range(-0.1, 0.1));
      disc(ox + top.x, top.y, 5, 0xf2f0e6, 0xc8c8b0);
      for (let k = 0; k < 14; k++) pc.set(ox + top.x + rng.int(-4, 4), top.y + rng.int(-3, 4), rng.chance(0.5) ? 0xfffff8 : 0xe0dccc);
      pc.set(ox + top.x, top.y + 4, 0xd8c8b8);
    }
  }
  { // hotokenoza (henbit): stems with paired scalloped leaves, pink-purple hooded flowers on top
    const c = FG.henbit, ox = c * C;
    field(c, 16, 8, 24, LAWN, 0.35, [1, 2]);
    for (let i = 0; i < 7; i++) {
      const x = rng.range(12, C - 12), h = Math.round(rng.range(24, 44)), top = stem(c, x, h, rng.range(-0.2, 0.2));
      for (let j = 1; j <= 2; j++) { const y = B - h * j * 0.38; disc(ox + x - 4, y, 3.2, 0x4a8434, 0x30602a); disc(ox + x + 4, y, 3.2, 0x5a943c, 0x30602a); }
      for (const d of [-4, 0, 4]) { const fx = ox + top.x + d, fy = top.y - (d ? 0 : 4); for (let k = 0; k < 6; k++) pc.set(fx + (d > 0 ? k * 0.4 : -k * 0.4), fy - k, k < 2 ? 0xb04a8a : 0xd86aaa); pc.set(fx, fy - 6, 0xf0a0cc); }
      disc(ox + top.x, top.y + 1, 3.4, 0x5a9a3e, 0x30602a);
    }
  }
  { // inufuguri (speedwell): a low mat of small leaves, sky-blue four-petal flowers with white eyes
    const c = FG.speedwell, ox = c * C;
    for (let i = 0; i < 30; i++) { const x = rng.range(6, C - 7), y = B - rng.range(1, 16); disc(ox + x, y, rng.range(2, 3.2), rng.chance(0.5) ? 0x4e8a36 : 0x3e7430, 0x2e5a26); }
    field(c, 10, 6, 18, LAWN, 0.3, [1, 1]);
    for (let i = 0; i < 12; i++) {
      const x = rng.range(8, C - 9), y = B - rng.range(10, 24);
      for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) disc(ox + x + dx, y + dy, 1.6, 0x5a8ef0, 0x3a62c8);
      pc.set(ox + x, y, 0xffffff); pc.set(ox + x + 1, y, 0xdde8ff);
    }
  }
  { // hebiichigo (mock strawberry): runners, trefoils, little yellow flowers and red berries
    const c = FG.mockberry, ox = c * C;
    for (let i = 0; i < 9; i++) { const x = rng.range(10, C - 10), h = Math.round(rng.range(10, 22)), top = stem(c, x, h, rng.range(-0.3, 0.3)); for (const a of [-2.2, -1.57, -0.9]) leaf(ox + top.x, top.y, a, 8, 6, 0x5a9a3e, 0x3a7a2e, -1, 0.7); }
    for (let i = 0; i < 4; i++) { const x = rng.range(12, C - 12), y = B - rng.range(14, 26); for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * 1.2566; disc(ox + x + Math.cos(a) * 3, y + Math.sin(a) * 3, 1.8, 0xf8d43a, 0xd8a820); } disc(ox + x, y, 1.4, 0xd8b030); }
    for (let i = 0; i < 6; i++) { const x = rng.range(10, C - 10), y = B - rng.range(3, 12); disc(ox + x, y, 3, 0xe03028, 0xa81c1c); pc.set(ox + x - 1, y - 1, 0xff7a64); for (let k = 0; k < 3; k++) pc.set(ox + x + rng.int(-1, 1), y + rng.int(0, 2), 0xf8e090); pc.set(ox + x, y - 3, 0x3a7a2e); }
  }
  { // oobako (plantain): a rosette of broad ribbed leaves, thin flower spikes
    const c = FG.plantain, ox = c * C;
    for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.42 + rng.range(-0.1, 0.1); leaf(ox + C / 2 + rng.range(-6, 6), B, a, rng.range(26, 38), 14, 0x5c9440, 0x3e7430, 0x8ab864, 0.6); }
    for (let i = 0; i < 4; i++) {
      const x = C / 2 + rng.range(-24, 24), h = Math.round(rng.range(54, 84)), top = stem(c, x, h, rng.range(-0.1, 0.1), [0x4a6a30, 0x5a7838]);
      for (let k = 0; k < 18; k++) { pc.set(ox + top.x, top.y + k, k % 3 ? 0x7a7a4a : 0xd8d0b0); pc.set(ox + top.x + 1, top.y + k, k % 2 ? 0x5a6a3a : 0xb8b090); }
    }
  }
  { // trefoils on their own (clover leaves in the lawn)
    const c = FG.trefoil, ox = c * C;
    field(c, 20, 8, 20, LAWN, 0.3, [1, 2]);
    for (let i = 0; i < 18; i++) { const x = rng.range(8, C - 9), h = Math.round(rng.range(6, 22)), top = stem(c, x, h, rng.range(-0.35, 0.35)); for (const a of [-2.3, -0.85, -1.57]) { const lx = ox + top.x + Math.cos(a) * 3.6, ly = top.y + Math.sin(a) * 3; disc(lx, ly, 2.9, 0x4a8a34, 0x2e6226); pc.set(lx, ly, 0x8cc070); } }
  }
  { // katabami (wood sorrel): heart trefoils and small five-petal yellow flowers
    const c = FG.sorrel, ox = c * C;
    for (let i = 0; i < 16; i++) { const x = rng.range(8, C - 9), h = Math.round(rng.range(6, 20)), top = stem(c, x, h, rng.range(-0.3, 0.3)); for (const a of [-2.4, -0.75, -1.57]) leaf(ox + top.x, top.y, a, 5, 6, 0x6aa848, 0x4a8636, -1, 1); }
    for (let i = 0; i < 6; i++) { const x = rng.range(10, C - 10), h = Math.round(rng.range(20, 30)), top = stem(c, x, h, rng.range(-0.15, 0.15)); for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * 1.2566; disc(ox + top.x + Math.cos(a) * 2.4, top.y + Math.sin(a) * 2.4, 1.4, 0xfae04a); } pc.set(ox + top.x, top.y, 0xe8a020); }
  }
  { // nazuna (shepherd's purse): thin stems hung with heart-shaped pods, a tuft of tiny white flowers on top
    const c = FG.purse, ox = c * C;
    field(c, 14, 8, 22, LAWN, 0.3, [1, 2]);
    for (let i = 0; i < 5; i++) {
      const x = rng.range(16, C - 16), h = Math.round(rng.range(70, 104)), top = stem(c, x, h, rng.range(-0.1, 0.1), [0x4a6a30, 0x56783a]);
      for (let k = 8; k < h * 0.6; k += 7) { const d = (k / 7) % 2 ? 1 : -1, px = ox + x + (top.x - x) * (1 - k / h) + d * 5, py = top.y + k; pc.set(px - d * 2, py + 1, 0x5a7a3a); pc.set(px - d, py + 1, 0x5a7a3a); pc.set(px, py, 0x7aa04a); pc.set(px + 1, py, 0x6a9040); pc.set(px, py + 1, 0x6a9040); pc.set(px + 1, py + 1, 0x8ab058); pc.set(px, py - 1, 0x7aa04a); pc.set(px + 2, py - 1, 0x7aa04a); }
      for (let k = 0; k < 8; k++) pc.set(ox + top.x + rng.int(-2, 2), top.y + rng.int(-2, 1), 0xfcfcf4);
      for (let j = 0; j < 4; j++) leaf(ox + x, B - 2, rng.chance(0.5) ? -0.3 : -2.8, 14, 4, 0x5a8a3a, 0x3e6a2c);
    }
  }
  { // sumire (violets): heart leaves, deep violet flowers held just above them
    const c = FG.violet, ox = c * C;
    for (let i = 0; i < 12; i++) { const x = rng.range(10, C - 10), h = Math.round(rng.range(8, 20)), top = stem(c, x, h, rng.range(-0.2, 0.2)); leaf(ox + top.x, top.y + 4, -Math.PI / 2 + rng.range(-0.4, 0.4), 11, 10, 0x4a8a3a, 0x2e6a2c, 0x6aa850, 0.9); }
    for (let i = 0; i < 6; i++) {
      const x = rng.range(14, C - 14), h = Math.round(rng.range(22, 34)), top = stem(c, x, h, 0.2);
      const fx = ox + top.x, fy = top.y;
      disc(fx - 2.5, fy - 2.5, 2.2, 0x7a4ac8); disc(fx + 2.5, fy - 2.5, 2.2, 0x7a4ac8);
      disc(fx - 3, fy + 1, 2, 0x8a5ad8); disc(fx + 3, fy + 1, 2, 0x8a5ad8); disc(fx, fy + 3, 2.4, 0x6a3ab0, 0x4a2a90);
      pc.set(fx, fy + 2, 0xf0f0ff); pc.set(fx, fy + 1, 0xf8d040);
    }
  }
  { // enokorogusa (foxtail grass): blades and nodding fuzzy seed heads
    const c = FG.foxtail, ox = c * C;
    field(c, 34, 18, 60, LAWN, 0.4);
    for (let i = 0; i < 6; i++) {
      const x = rng.range(16, C - 16), h = Math.round(rng.range(72, 110)), lean = rng.range(0.15, 0.35) * (rng.chance(0.5) ? 1 : -1);
      const top = blade(ox, x, h, lean, [0x3a6a2c, 0x4e7c34, 0x6a943c], 2);
      const dir = Math.sign(lean);
      for (let k = 0; k < 22; k++) {
        const t = k / 22, cx = top.x + dir * k * 0.55, cy = top.y + k * 0.75 * t;
        for (let r = -2; r <= 2; r++) pc.set(ox + cx + r * 0.3, cy + r, Math.abs(r) === 2 ? 0xb8c47a : r % 2 ? 0x96a85a : 0x84984c);
        if (k % 2) { pc.set(ox + cx - 3 * dir, cy - 2, 0xd0d898); pc.set(ox + cx + 2, cy + 3, 0xc4cc88); }
      }
    }
  }
  { // susuki (Japanese silver grass): tall arching blades with a pale midrib, silky plumes
    const c = FG.susuki, ox = c * C;
    for (let i = 0; i < 22; i++) {
      const x = C / 2 + rng.range(-18, 18), h = Math.round(rng.range(60, 118)), lean = (i % 2 ? 1 : -1) * rng.range(0.25, 0.75);
      blade(ox, x, h, lean, [0x3a5a2a, 0x4a6e32, 0x5e8240, 0x7a9450, 0x96a868], 3);
    }
    for (let i = 0; i < 4; i++) {
      const x = C / 2 + rng.range(-12, 12), h = Math.round(rng.range(104, 122)), top = stem(c, x, h, rng.range(-0.12, 0.12), [0x6a7a4a, 0x84906a]);
      for (let k = 0; k < 9; k++) { const a = -Math.PI / 2 + (k - 4) * 0.16, L = rng.range(14, 24); for (let r = 0; r < L; r++) pc.set(ox + top.x + Math.cos(a) * r + Math.sin(r * 0.3) * 0.6, top.y + 18 + Math.sin(a) * r * -1 - r * 0.8, r % 3 ? 0xe8e2d4 : 0xc8b8a0); }
    }
  }
  { // dandelion clocks: white seed balls on bare stalks
    const c = FG.clock, ox = c * C;
    field(c, 20, 8, 24, LAWN, 0.3, [1, 2]);
    for (let i = 0; i < 5; i++) {
      const x = rng.range(16, C - 16), h = Math.round(rng.range(46, 74)), top = stem(c, x, h, rng.range(-0.1, 0.1), [0x5a6a3a, 0x6a7a44]);
      for (let k = 0; k < 40; k++) { const a = rng.range(0, Math.PI * 2), r = rng.range(3, 8); pc.set(ox + top.x + Math.cos(a) * r, top.y + Math.sin(a) * r, r > 6.5 ? 0xfcfcf6 : 0xe4e4dc); }
      disc(ox + top.x, top.y, 1.6, 0x9a8a6a);
    }
  }

  // ---------------------------------------------------------------- moss, ferns, horsetail, wetland
  { // moss: domed cushions of tiny fronds, brown sporophytes with pale capsules
    const c = FG.moss, ox = c * C;
    for (let x = 2; x < C - 2; x++) {
      const h = 6 + Math.round(Math.sin(x * 0.11) * 4 + Math.sin(x * 0.37 + 1) * 2 + rng.range(0, 3));
      for (let y = 0; y < h; y++) pc.set(ox + x, B - y, y === h - 1 ? 0x9cbc54 : y > h - 3 ? (x % 2 ? 0x7aa040 : 0x86ac48) : (x + y) % 3 ? 0x4e7a2e : 0x5a8634);
    }
    for (let i = 0; i < 12; i++) { const x = rng.range(6, C - 6), h = Math.round(rng.range(16, 30)); for (let y = 6; y < h; y++) pc.set(ox + x + (y > h - 4 ? 1 : 0), B - y, 0x9a7a34); pc.set(ox + x + 1, B - h, 0xd8b050); pc.set(ox + x + 2, B - h, 0xc89a40); pc.set(ox + x + 1, B - h - 1, 0xe8c870); }
  }
  for (const [c, rib, pin, pin2] of [[FG.fern, 0x2e5a22, 0x4a9038, 0x6ab04c], [FG.horsetail, 0, 0, 0]]) {
    const ox = c * C;
    if (c === FG.fern) { // a small fern clump (inokozuchi-ish shade fern): arching fronds with paired pinnae
      for (let f = 0; f < 9; f++) {
        const a = -Math.PI / 2 + (f - 4) * 0.3 + rng.range(-0.08, 0.08), len = rng.range(48, 66);
        let px = C / 2, py = B;
        for (let s = 0; s < len; s++) {
          const t = s / len, ang = a + Math.sign(a + Math.PI / 2) * t * t * 1.1;
          px += Math.cos(ang); py += Math.sin(ang);
          pc.set(ox + px, py, rib);
          if (s % 3 === 0 && s > 4) {
            const pl = (1 - t) * 11 + 2;
            leaf(ox + px, py, ang - 1.3, pl, 3, pin2, pin, -1, 0.3);
            leaf(ox + px, py, ang + 1.3, pl, 3, pin, sh(pin, 0.8), -1, 0.3);
          }
        }
      }
    } else { // horsetail: green jointed stems with whorls of needle branches, a few brown fertile shoots
      for (let i = 0; i < 7; i++) {
        const x = rng.range(14, C - 14), h = Math.round(rng.range(50, 96));
        const top = stem(c, x, h, rng.range(-0.06, 0.06), [0x3e6a2c, 0x4e7c34, 0x5e8c3c]);
        for (let y = 10; y < h - 6; y += 8) {
          const sx = ox + x + (top.x - x) * (y / h), sy = B - y;
          pc.set(sx, sy, 0x2a3a20); pc.set(sx + 1, sy, 0x2a3a20);
          for (const d of [-1, 1]) for (let k = 1; k < 10 - y / h * 6; k++) pc.set(sx + d * k, sy - k * 0.55, k % 2 ? 0x5a8c3c : 0x6a9c44);
        }
      }
      for (let i = 0; i < 3; i++) { // tsukushi
        const x = rng.range(16, C - 16), h = Math.round(rng.range(24, 40));
        for (let y = 0; y < h; y++) { pc.set(ox + x, B - y, y % 6 === 0 ? 0x5a3a24 : 0xd8c4a0); pc.set(ox + x + 1, B - y, y % 6 === 0 ? 0x5a3a24 : 0xc0a888); }
        for (let y = 0; y < 9; y++) for (let k = -2; k <= 3; k++) pc.set(ox + x + k, B - h - y, (y + k) % 2 ? 0x8a6a48 : 0x6e5236);
      }
    }
  }
  { // reeds (ashi)
    const ox = FG.reed * C;
    const R = [0x2e4e2a, 0x3a6a3a, 0x4e8a44, 0x6aa850, 0x8ab860, 0xb0c878];
    for (let i = 0; i < 30; i++) blade(ox, rng.range(8, C - 9), Math.round(rng.range(64, 124)), rng.range(-0.4, 0.4), R, 3);
  }
  { // cattails (gama)
    const c = FG.cattail, ox = c * C;
    for (let i = 0; i < 18; i++) blade(ox, rng.range(10, C - 11), Math.round(rng.range(40, 100)), rng.range(-0.35, 0.35), [0x2e4e2a, 0x3a6a2a, 0x4e7a34, 0x6a943e, 0x88a850], 3);
    for (let i = 0; i < 4; i++) {
      const x = rng.range(20, C - 20), h = Math.round(rng.range(98, 120));
      const tip = blade(ox, x, h, rng.range(-0.06, 0.06), [0x3a5a2a, 0x4e6a34, 0x6a7a44], 2);
      for (let k = 6; k < 26; k++) for (let r = -2; r <= 2; r++) pc.set(ox + tip.x + r, tip.y + k, Math.abs(r) === 2 ? 0x4a2e1a : r < 0 ? 0x7a4e2e : (k + r) % 3 ? 0x6a4226 : 0x845634);
    }
  }
  { // fallen leaves: keyaki and cherry leaves, a curled brown one, twigs, a sprig of grass coming through
    const c = FG.litter, ox = c * C;
    const L = [[0xc8782c, 0x9a5420], [0xd89a3a, 0xa87028], [0xb04a24, 0x80321a], [0x8a6a3a, 0x6a4e2a], [0xc8a44a, 0x9a7a30], [0x7a5430, 0x5a3c22]];
    for (let i = 0; i < 26; i++) {
      const x = rng.range(8, C - 12), y = B - rng.range(0, 10), [l, d] = rng.pick(L);
      leaf(ox + x, y, rng.range(-0.5, 0.5) + (rng.chance(0.5) ? Math.PI : 0), rng.range(9, 15), rng.range(4, 6), l, d, sh(d, 0.85), 0.4);
    }
    for (let i = 0; i < 4; i++) { const x = rng.range(10, C - 30), L2 = rng.range(16, 28); for (let k = 0; k < L2; k++) pc.set(ox + x + k, B - 2 - k * 0.15 - (i % 2), 0x5a4228); }
    for (let i = 0; i < 6; i++) blade(ox, rng.range(10, C - 10), Math.round(rng.range(10, 26)), rng.range(-0.3, 0.3), LAWN, 2);
  }
  return pc;
}
