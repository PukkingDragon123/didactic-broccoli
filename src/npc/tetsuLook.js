// Tetsu's finishing touches (the yankii in the west underpass; preset: src/people/presets.js 'tetsu'), registered with
// src/npc/looks.js createCharacter:
//   paint  the long deep-purple tokkofuku worn open: a white sarashi belly band wound from the ribs down over the bontan's
//          high waist (wrap lines, a little grime), the chest above it (collarbones, pecs, the coat's shadow, a thin chain),
//          gold piping down the open edges, heavy coat skirts; the regent (src/people/hair.js hair.regent) combed: the
//          quiff's lines run forward along the bill, the sides are slicked back round to a ducktail seam at the nape,
//          dark roots growing out under the bleach; 河原連合 ("Riverbank Alliance", his
//          own one-man gang) embroidered across the back in gold thread, set in DotGothic16 at twice its pixel size; a
//          stitched scar across his right cheek
//   dress  dark aviators in gold wire frames, a cigarette in the corner of his mouth; the yankii squat (heels flat,
//          knees wide, elbows on the knees, forearms hanging) whenever he sits low (seat <= 0.32 m): bone rotations on
//          top of Human.update at run time (no rig change); a warm fill on his material while he's in the tunnel mouth
import * as THREE from 'three';
import { walkTexels, cursor } from '../people/mesh.js';
import { shadeInto, over, h2, mixc, mixT, vnoise } from '../people/paintlib.js';
import { shellHem } from '../people/hair.js';
import { headShape } from '../people/blocky.js';
import { kitMat, lathe, loft, slab, piece, hh, tone } from '../people/wornKit.js';

const INK = [28, 22, 22], GOLD = [218, 176, 74], SARASHI = [246, 243, 234], ROOT = [66, 46, 34], CHAIN = [[214, 216, 222], [148, 150, 160], [92, 92, 104]];
const TORSO = { spine: 1, chestLo: 1, chestHi: 1, traps: 1, hipsUp: 1, hipsLo: 1 };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------ atlas retouch (as src/npc/looks.js retouch)
function retouch(h, fn) {
  h.finishPaint?.();
  const d = h.pix.d, W = h.pix.w, o = new Float32Array(4), c = cursor();
  for (const f of h.faces) {
    const it = walkTexels(f, c, (c) => {
      const p = (c.j * W + c.i) * 4;
      o[0] = d[p]; o[1] = d[p + 1]; o[2] = d[p + 2]; o[3] = d[p + 3];
      if (!fn(c, o)) return;
      d[p] = clamp(o[0], 0, 255); d[p + 1] = clamp(o[1], 0, 255); d[p + 2] = clamp(o[2], 0, 255); d[p + 3] = o[3];
    });
    while (!it.next().done);
  }
  h.pix.dirty = true;
  h.pix.flush();
  h.tex.needsUpdate = true;
}
function bodyK(c, P) {
  let k = 0.9 + 0.12 * Math.min(1, Math.max(0, c.y / P.H * 1.25));
  if (c.kind === 'side') k *= 1 - 0.07 * c.e * c.e;
  else if (c.kind === 'bot') k *= 0.7;
  if (TORSO[c.part] && Math.abs(c.nx) > 0.55) k *= 0.88;
  return k * (1 + 0.03 * Math.sin(c.x * 37 + c.z * 23 + Math.sin(c.y * 13) * 2) * Math.sin(c.y * 29 + c.x * 11));
}
const cloth = (c, k = 0.05) => 1 + (h2(c.i, c.j, 11) - 0.5) * k;

const step = (k, n = 12) => Math.round(k * n) / n; // (shading in flat steps, pixel-art style)

/** The sarashi: each turn of the cotton band laps over the one below it, angled a touch, its lower edge a hard line with a
 *  shadow under it; soft creases where it pulls round the waist, grime settled along the edges. */
function sarashi(c, o, P, waist, bandTop, w, ax) {
  const H = P.H, TH = 0.03 * H; // a turn's height (each turn a little different, angled its own way)
  const t0 = (c.y - waist) / TH, n0 = Math.floor(t0);
  const t = t0 + c.x * (0.5 + 0.9 * (h2(n0, 3, 51) - 0.5)) + 0.18 * (h2(n0, 4, 52) - 0.5), n = Math.floor(t), f = t - n;
  // a turn is rounder (lighter) in its middle and tucked under the next at its top; the coat shades its edges
  let k = 0.95 + 0.04 * Math.sin(f * Math.PI) - (f > 0.9 ? 0.04 : 0) - (ax > w - 0.012 * H ? 0.07 : 0) - (ax > w - 0.005 * H ? 0.07 : 0);
  // creases: short diagonal folds where the band pulls round the sides
  const cr = Math.sin((c.x * 1.4 - c.y) * 160 + n * 2.1);
  if (ax > 0.02 * H && cr > 0.93) k -= 0.06;
  shadeInto(o, SARASHI, Math.min(1.04, step(k, 16)), 0.3);
  if (f < 1.1 * c.px / TH) over(o, [128, 120, 112], 0.45); // the lower edge of the turn above
  else if (f < 2.2 * c.px / TH) over(o, [176, 168, 158], 0.25); // its shadow
  // grime: settled along the band's top and bottom and in a couple of clouds (clustered, stepped)
  const gm = vnoise(c.x * 26, c.y * 20, 41) * 0.7 + vnoise(c.x * 70, c.y * 60, 42) * 0.3 + (c.y < waist + 0.011 * H || c.y > bandTop - 0.011 * H ? 0.16 : 0);
  if (gm > 0.74) over(o, [196, 184, 160], gm > 0.84 ? 0.55 : 0.32);
  if (Math.abs(c.y - bandTop) < c.px * 0.9) over(o, INK, 0.38);
}

/** The chest in the open coat: stepped form shading, the collarbones (a lit ridge, a shadow under it), the notch at the
 *  throat, the pecs' lower line, the breastbone, the coat's shadow along the opening, and a thin silver chain. */
function chest(c, o, P, skin, yN, bandTop, w, ax) {
  const H = P.H;
  let k = bodyK(c, P) * (1 - 0.07 * (ax / w) ** 2);
  // the pecs: a plane lit from above, a soft shadow pooling under its lower edge, the ribs below a touch darker
  const pec = P.bustY + 0.004 * H + ax * 0.1;
  if (ax > 0.008 * H) { if (c.y > pec) k *= 1 + 0.035 * Math.min(1, (c.y - pec) / (0.04 * H)); else if (c.y > pec - 0.008 * H) k *= 0.88; else k *= 0.95; }
  // the breastbone: a shallow groove between the pecs
  if (ax < 0.0045 * H && c.y > bandTop + 0.01 * H && c.y < yN - 0.045 * H) k *= 0.93;
  // the collarbones run out and a little up from the notch at the throat
  const cy = yN - 0.032 * H + Math.max(0, ax - 0.012 * H) * 0.14;
  if (ax > 0.011 * H) {
    const d = c.y - cy;
    if (d > 0 && d < 0.005 * H) k *= 1.07; else if (d <= 0 && d > -0.008 * H) k *= 0.88;
  }
  if (ax < 0.009 * H && c.y > cy - 0.004 * H && c.y < yN - 0.012 * H) k *= 0.86; // the notch
  // the coat's shadow along the opening
  if (ax > w - 0.012 * H) k *= ax > w - 0.005 * H ? 0.76 : 0.88;
  shadeInto(o, skin, step(k, 20), 0.3);
  if (Math.abs(c.y - pec) < c.px * 0.7 && ax > 0.02 * H && ax < w - 0.006 * H) over(o, [150, 84, 68], 0.3);
  // a thin silver chain: down from under the collar, a U lying on the chest, the links alternately lit and dark, a
  // shadow under it
  const yc = yN - 0.02 * H - 0.05 * H * Math.max(0, 1 - (ax / (0.045 * H)) ** 2);
  if (ax < 0.045 * H) {
    const d = c.y - yc;
    if (Math.abs(d) < c.px * 0.75) shadeInto(o, CHAIN[((c.i + (c.j >> 1)) >> 1) & 1 ? 0 : 1], 1);
    else if (d < 0 && d > -c.px * 1.8) over(o, [92, 46, 40], 0.35);
  }
}

/** The regent, combed: the quiff's lines run forward along the bill, the sides are slicked back round the head and down
 *  to the nape, where the two sides meet in the ducktail's seam; pomade sheen on the ridges; home-bleached brown-blond
 *  with the dark roots growing out at the hairline and under the quiff. */
function combHair(h) {
  const P = h.P, hu = P.hu, spec = h.spec, col = spec.hair.col, hi = spec.hair.hi, u = hu / 0.2535;
  const dark = mixc(col, [20, 14, 24], 0.55), shadow = mixc(col, [36, 26, 44], 0.3), shine = mixc(col, hi, 0.75);
  const hem = shellHem(spec, P), zf = headShape(spec, P).at(0, P.hairY, 0)[2];
  const yAx = P.napeY - 0.03 * hu, yQ = P.hairY + 0.05 * u;
  retouch(h, (c, o) => {
    const shell = c.part === 'hairShell', quiff = c.part === 'quiff';
    if (!(shell || quiff) || o[3] < 8) return false;
    let g, root;
    const a = Math.atan2(c.x, c.z - P.hcz), A = Math.abs(a);
    if (shell) {
      // the comb lines are 'longitudes' round an axis through the nape, tipped forward: on the sides they run back and a
      // little down, at the back they close in on the nape from both sides
      const Y = Math.max(0.002, c.y - yAx - 0.2 * (c.z - P.hcz));
      g = Math.atan2(Math.abs(c.x), Y) * 8.5;
      root = A < 1.5 ? 1 - (c.y - hem(a)) / (0.014 * u) : 0;
    } else {
      g = Math.atan2(c.x, c.y - yQ) * 6; // along the bill, curling under at its lip
      root = 1 - (c.y - P.hairY + 0.012 * u - 0.5 * Math.max(0, c.z - zf)) / (0.008 * u); // (a thin band along the hairline under the lip)
    }
    const l0 = Math.floor(g);
    g += 0.22 * Math.sin(c.z * 60 / u + l0 * 1.9) + 0.1 * Math.sin(c.y * 31 / u + l0 * 0.7); // (each line wavers a little)
    const lock = Math.floor(g), q = g - lock;
    const L = Math.min(1, Math.max(quiff ? 0.52 : 0, 0.55 + 0.32 * c.ny + 0.18 * c.nz + 0.1 * c.nx)); // (light bounces up under the quiff)
    let k = 0.8 + 0.25 * Math.sin(Math.PI * q) + (h2(lock, 5, 77) - 0.5) * 0.16;
    if (q < 0.2) k *= 0.6; else if (q > 0.9) k *= 0.85; // the comb's groove, the next ridge's edge
    k = step(k * (0.55 + 0.6 * L), 10);
    const rk = root + (h2(lock, 9, 78) - 0.5) * 0.35; // (the regrowth line is uneven, lock to lock)
    const base = rk > 0.72 ? mixT(ROOT, dark, 0.4) : rk > 0.38 ? mixT(col, ROOT, 0.38) : null;
    const cc = base ? mixT(mixT(base, [16, 12, 16], 0.5), base, Math.min(1.3, k * 1.15))
      : k < 0.62 ? mixT(dark, shadow, Math.max(0, (k - 0.35) / 0.27)) : k < 0.9 ? mixT(shadow, col, (k - 0.62) / 0.28) : mixT(col, mixT(col, hi, 0.25), Math.min(1, (k - 0.9) / 0.35));
    o[0] = cc[0]; o[1] = cc[1]; o[2] = cc[2];
    // pomade: a broken sheen band on the ridges where the hair turns to the light
    const b = Math.exp(-((c.ny - 0.5) ** 2) / 0.065) * (0.55 + 0.45 * Math.max(0, c.nz + 0.4)) * (q > 0.3 && q < 0.85 ? 1.4 : 0.4);
    if (b > 0.5 && !base) over(o, shine, b > 0.9 ? 0.7 : 0.4);
    // the ducktail seam down the back
    if (shell && c.z < P.hcz - 0.03 * u && Math.abs(c.x) < c.px * 0.9) over(o, [30, 20, 18], 0.6);
    return true;
  });
}

/** The coat opened over the sarashi, the coat skirts, the scar; the back embroidery once the pixel font is in. */
export function tetsuPaint(h) {
  const P = h.P, H = P.H, spec = h.spec, col = spec.top.col, skin = spec.skin;
  const yN = P.neckBase, hem = P.hipY + 0.004 * H, bandTop = P.bustY - 0.014 * H, waist = hem + 0.022 * H;
  const open = (y) => 0.036 * H + Math.max(0, y - (yN - 0.1 * H)) * 0.32; // the opening's half width (a V at the collar)
  retouch(h, (c, o) => {
    const ax = Math.abs(c.x), fr = c.nz > 0.42;
    if (TORSO[c.part] && fr && c.y > P.hipY - 0.012 * H && c.y < yN + 0.012 * H) {
      const w = open(c.y);
      if (ax < w) {
        if (c.y < waist) { // the bontan's high waistband
          shadeInto(o, spec.bottom.col, bodyK(c, P) * cloth(c, 0.06));
          if (Math.abs(c.y - waist) < c.px) over(o, INK, 0.4);
        } else if (c.y < bandTop) { // the sarashi: a cotton band wound round and round from the ribs down
          sarashi(c, o, P, waist, bandTop, w, ax);
        } else chest(c, o, P, skin, yN, bandTop, w, ax); // the bare chest
        return true;
      }
      if (ax < w + 0.007 * H) { // the open edge: gold piping, the lining's shadow just inside
        shadeInto(o, GOLD, bodyK(c, P) * ((c.j + c.i) & 1 ? 0.92 : 1.04));
        if (ax < w + c.px * 1.2) over(o, INK, 0.55);
        if (ax > w + 0.007 * H - c.px * 1.1) over(o, INK, 0.35);
        return true;
      }
      if (ax < 0.06 * H && c.y > hem) { shadeInto(o, col, bodyK(c, P) * cloth(c, 0.06)); return true; } // (no centre line / buttons now)
    }
    // the collar stands open at the throat
    if (c.part === 'neck' && fr && c.y < yN + 0.05 * H && ax < 0.016 * H + (c.y - yN + 0.01 * H) * 0.55) { shadeInto(o, skin, bodyK(c, P), 0.25); return true; }
    if (c.part !== 'coat') return false;
    // the coat skirts: wool, a back vent, side seams, a heavy hem with gold piping; open down the front
    if (c.kind === 'bot') { shadeInto(o, col, 0.7); if (c.rb < c.px * 1.5 || c.rt < c.px * 1.5) over(o, GOLD, 0.6); return true; }
    let k = bodyK(c, P) * cloth(c, 0.06) * (1 - 0.1 * Math.max(0, Math.sin(c.x * 160 + c.z * 90 + Math.sin(c.y * 40) * 1.5)) ** 3);
    if (c.kind === 'top') k *= 0.85;
    if (fr && ax < 0.034 * H) { shadeInto(o, spec.bottom.col, k * 0.9); if (ax > 0.034 * H - c.px * 1.2) over(o, INK, 0.5); return true; }
    shadeInto(o, col, k);
    if (c.kind !== 'side') return true;
    if (fr && ax < 0.041 * H) { shadeInto(o, GOLD, bodyK(c, P) * ((c.j + c.i) & 1 ? 0.92 : 1.04)); return true; }
    if (c.rb < 0.012 * H) { if (c.rb > 0.004 * H) shadeInto(o, GOLD, bodyK(c, P) * ((c.j + c.i) & 1 ? 0.9 : 1.02)); else { o[0] *= 0.85; o[1] *= 0.85; o[2] *= 0.85; } }
    if (c.rb < c.px * 1.2) over(o, INK, 0.35);
    if (ax < 0.0025 * H + c.px * 1.6 && c.nz < -0.5) over(o, INK, 0.55); // the back vent
    if (Math.abs(c.nx) > 0.9 && Math.abs(c.e) < 0.08) over(o, INK, 0.18);
    if (c.rt < c.px * 1.2) over(o, INK, 0.2);
    return true;
  });
  combHair(h);
  // a stitched scar from under his right eye down across the cheek
  const L = h.face.L, s = h.face.s;
  // (through the left brow and down the cheek: the ends show above and below the shades)
  faceScar(h, [L.cx - L.eyeX - L.ew * 0.55, L.eyeY - L.eh * 2.2 - 4 * s], [L.cx - L.eyeX - L.ew * 1.05, L.eyeY + 17 * s]);
  // the back: 河原連合 in gold thread, once DotGothic16 has loaded (the person is drawn in the meantime)
  const text = '河原連合';
  const draw = () => { try { embroider(h, text); } catch { /* no canvas (headless build) */ } };
  if (typeof document === 'undefined') return;
  const f = document.fonts?.load ? document.fonts.load('16px "DotGothic16"', text) : Promise.resolve();
  f.then(draw, draw);
}

/** The kanji on the back in two columns read right to left (河原 / 連合), one font pixel = 2 texels: gold satin stitch
 *  with a dark purple outline thread. */
function embroider(h, text) {
  const cols = [text.slice(0, 2), text.slice(2)], CW = 18, CH = 17;
  const cv = document.createElement('canvas'); cv.width = CW * 2 + 2; cv.height = CH * 2 + 2;
  const g = cv.getContext('2d');
  g.font = '16px "DotGothic16"'; g.textBaseline = 'top'; g.fillStyle = '#fff';
  cols.forEach((t, k) => { for (let i = 0; i < t.length; i++) g.fillText(t[i], 1 + (1 - k) * CW, 1 + i * CH); });
  const d = g.getImageData(0, 0, cv.width, cv.height).data;
  const ink = (u, v) => u >= 0 && v >= 0 && u < cv.width && v < cv.height && d[(v * cv.width + u) * 4 + 3] > 127;
  const P = h.P, H = P.H, y0 = P.shoulderY - 0.02 * H, OUT = [44, 22, 52];
  retouch(h, (c, o) => {
    if (!TORSO[c.part] || c.nz > -0.35) return false;
    const S = c.px * 2; // a font pixel
    const u = Math.floor((cv.width * S * 0.5 - c.x) / S), v = Math.floor((y0 - c.y) / S); // (seen from behind, +x is on the left)
    if (u < -1 || v < -1 || u > cv.width || v > cv.height) return false;
    if (ink(u, v)) { shadeInto(o, GOLD, bodyK(c, P) * (((c.i + c.j) >> 1) & 1 ? 0.9 : 1.05)); if ((c.i ^ c.j) & 1) over(o, [255, 236, 170], 0.12); return true; }
    if (ink(u - 1, v) || ink(u + 1, v) || ink(u, v - 1) || ink(u, v + 1)) { shadeInto(o, OUT, bodyK(c, P)); return true; }
    return false;
  });
}

/** A scar line from a to b in face-painter pixels (y down), stitch marks across it (as src/npc/looks.js faceScar). */
function faceScar(h, a, b) {
  const F = h.face;
  F.bake();
  const B = F.B, s = F.s, lay = F.lay;
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  for (let j = 0; j < B.h; j++) for (let i = 0; i < B.w; i++) {
    const x = i + 0.5, y = j + 0.5;
    const t = ((x - a[0]) * dx + (y - a[1]) * dy) / (len * len);
    if (t < -0.05 || t > 1.05) continue;
    const dist = Math.abs((x - a[0]) * dy - (y - a[1]) * dx) / len;
    const w = 1.15 * s * (1 - Math.abs(t - 0.5) * 0.6);
    let col = null, al = 0;
    if (dist < w) { col = [224, 160, 146]; al = 0.95; } else if (dist < w + 1.1) { col = [128, 64, 58]; al = 0.7; }
    const st = (t * len) / (3.0 * s);
    if (!col && dist < w + 2.2 * s && Math.abs(st - Math.round(st)) < 0.12 && t > 0.1 && t < 0.9) { col = [132, 72, 66]; al = 0.65; }
    if (!col) continue;
    const q = j * B.w + i, a0 = lay[q * 4 + 3], oa = al + a0 * (1 - al);
    for (let m = 0; m < 3; m++) lay[q * 4 + m] = (col[m] * al + lay[q * 4 + m] * a0 * (1 - al)) / oa;
    lay[q * 4 + 3] = oa;
  }
  F.paint(h.E);
  h.pix.flush();
  h.tex.needsUpdate = true;
  h.faceExprKey = null;
}

// ------------------------------------------------------------------ worn pieces (head units: src/people/wornParts.js)
const M = {
  lens: () => kitMat('tetsuLens', 32, 32, (u, v, i, j) => {
    const glint = Math.abs((u - 0.3) + (v - 0.72) * 0.9) < 0.05 && v > 0.55; // one hard highlight stroke, upper left
    return glint ? [92, 96, 112] : tone([30, 28, 36], 0.94 + 0.08 * hh(i >> 2, j >> 2, 3));
  }, { rough: 0.12, metal: 0.35 }),
  wire: () => kitMat('tetsuWire', 64, 64, (u, v, i, j) => tone([206, 164, 78], 0.86 + 0.2 * hh(i >> 2, j >> 3, 5) + 0.06 * hh(i >> 1, j >> 1, 6)), { rough: 0.3, metal: 0.8 }), // (64 px: the hand-held 512 px/m)
  cig: () => kitMat('tetsuCig', 4, 48, (u, v, i, j) => {
    if (v < 0.05) return [58, 50, 46];
    if (v < 0.3) return tone([196, 138, 76], 0.92 + 0.14 * hh(i, j, 9)); // the cork filter
    if (v < 0.33) return [214, 186, 120];
    if (v < 0.92) return tone([238, 234, 224], 0.97 + 0.04 * hh(i, j, 8));
    if (v < 0.95) return [78, 66, 60];
    return [255, 128, 48]; // the ember
  }, { rough: 0.7 }),
};
/** A head-unit group on the head bone (as src/npc/looks.js headGroup). */
function headGroup(h) {
  const P = h.P, U = P.hu / 20;
  const g = new THREE.Group();
  g.scale.set(U * P.hw / (0.335 * P.hu), U, U * P.hd / (0.42 * P.hu));
  h.b.head.add(g);
  return g;
}
/** Teardrop aviator lenses in thin gold wire, a double bridge, wire temples back to the ears. */
function aviators() {
  const L = [[-1.55, 1.05], [-0.6, 1.28], [0.6, 1.32], [1.55, 1.12], [1.95, 0.6], [1.9, -0.2], [1.5, -0.92], [0.8, -1.45], [-0.1, -1.68], [-0.9, -1.58], [-1.45, -1.1], [-1.72, -0.3], [-1.74, 0.5]];
  const parts = [];
  for (const sx of [1, -1]) {
    const shape = (k) => (sx > 0 ? L : L.slice().reverse()).map(([x, y]) => [sx * x * k, y * k]);
    const lens = slab(shape(1), 0.16, M.lens(), { bevel: 0.3, key: sx > 0 ? 'tetsuLensL' : 'tetsuLensR' });
    const rim = slab(shape(1.09), 0.12, M.wire(), { bevel: 0.3, key: sx > 0 ? 'tetsuRimL' : 'tetsuRimR' });
    for (const m of [lens, rim]) { m.position.set(sx * 2.95, 5.95, m === lens ? 11.62 : 11.52); m.rotation.y = sx * 0.16; }
    const temple = loft([{ c: [sx * 4.9, 6.95, 11.0], rx: 0.13, rz: 0.13 }, { c: [sx * 6.55, 6.95, 8.8], rx: 0.13, rz: 0.13 }, { c: [sx * 7.0, 6.7, 4.2], rx: 0.12, rz: 0.12 }, { c: [sx * 6.8, 5.6, 1.8], rx: 0.12, rz: 0.12 }], M.wire(), { N: 6, key: sx > 0 ? 'tetsuTempleL' : 'tetsuTempleR' });
    parts.push(lens, rim, temple);
  }
  parts.push(loft([{ c: [-1.3, 7.2, 11.45], rx: 0.11, rz: 0.11 }, { c: [0, 7.3, 11.55], rx: 0.11, rz: 0.11 }, { c: [1.3, 7.2, 11.45], rx: 0.11, rz: 0.11 }], M.wire(), { N: 6, key: 'tetsuBridgeTop' }));
  parts.push(loft([{ c: [-1.2, 6.3, 11.5], rx: 0.13, rz: 0.13 }, { c: [0, 6.75, 11.6], rx: 0.13, rz: 0.13 }, { c: [1.2, 6.3, 11.5], rx: 0.13, rz: 0.13 }], M.wire(), { N: 6, key: 'tetsuBridge' }));
  return piece(...parts);
}
/** A cigarette (cork filter, paper, a burnt ring and the ember), along +y from its filter end. */
function cigarette() {
  const prof = [[0.0001, 0]];
  for (let i = 0; i <= 13; i++) prof.push([i === 13 ? 0.27 : 0.33, i * 0.5]);
  prof.push([0.0001, 6.55]);
  return piece(lathe(prof, M.cig(), { N: 8, key: 'tetsuCig' }));
}

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const A = { L: { t: [0, 0, 0], p: [0, 0, 0], hand: [0, 0, 0] }, R: { t: [0, 0, 0], p: [0, 0, 0], hand: [0, 0, 0] } };

/** Aviators, the cigarette, the squat and the tunnel fill (wraps h.update). */
export function tetsuDress(h) {
  const hg = headGroup(h);
  hg.add(aviators());
  const cig = cigarette();
  cig.position.set(-1.35, -1.0, 10.15);
  cig.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-0.42, -0.34, 0.84).normalize());
  hg.add(cig);
  h.npcProps.cig = cig;
  // the warm fill: his own material glows a touch while he's in the tunnel's mouth, so his face reads in the dark
  h.mat.emissive = new THREE.Color(0xffc890); h.mat.emissiveMap = h.tex; h.mat.emissiveIntensity = 0;
  const up = h.update.bind(h);
  h.update = (dt, o) => {
    up(dt, o);
    const x = h.root.position.x, fill = x < -25.6 && x > -36.5 ? 0.3 : 0;
    h.mat.emissiveIntensity += (fill - h.mat.emissiveIntensity) * Math.min(1, dt * 3);
    if (h.seatY > 0 && h.seatH <= 0.32) yankii(h, smooth(h.sitK));
    if (h.expr === 'neutral') h.setExpression('angry'); // (his resting face: the sneer, a lip curled under the shades)
  };
}

/** The yankii squat, blended in by k: knees wide and high, heels flat, the bum just off the ground, leaning forward
 *  with the elbows on the knees and the forearms hanging between them; the head stays up (looking at you). */
function yankii(h, k) {
  if (k < 0.01) return;
  const b = h.b, P = h.P, J = h.J, mesh = h.mesh;
  for (let s = 0; s < 2; s++) {
    const side = s === 0 ? 'L' : 'R', sd = s === 0 ? 1 : -1;
    // (yaw outermost: the thigh swings forward and up, then out to the side)
    _q.setFromEuler(_e.set(-1.85, sd * 0.5, 0, 'YXZ')); b['thigh' + side].quaternion.slerp(_q, k);
    _q.setFromEuler(_e.set(2.33, 0, 0, 'YXZ')); b['shin' + side].quaternion.slerp(_q, k);
    _q.setFromEuler(_e.set(-0.48, 0, 0, 'YXZ')); b['foot' + side].quaternion.slerp(_q, k);
  }
  // drop / slide the hips so both ankles sit where they stand (heels on the ground)
  mesh.updateMatrixWorld(true);
  let fy = 0, fz = 0;
  for (const side of ['L', 'R']) { b['foot' + side].getWorldPosition(_v); mesh.worldToLocal(_v); fy += _v.y / 2; fz += _v.z / 2; }
  b.hips.position.y += (J.footL[1] - fy) * k;
  b.hips.position.z += (J.footL[2] + 0.02 * P.H - fz) * k;
  // lean in over the knees, head up
  b.spine.quaternion.multiply(_q.setFromEuler(_e.set(0.42 * k, 0, 0)));
  b.chest.quaternion.multiply(_q.setFromEuler(_e.set(0.2 * k, 0, 0)));
  b.neck.quaternion.multiply(_q.setFromEuler(_e.set(-0.26 * k, 0, 0)));
  b.head.quaternion.multiply(_q.setFromEuler(_e.set(-0.36 * k, 0, 0)));
  mesh.updateMatrixWorld(true);
  // arms: elbows on the knees, wrists hanging just past them (skipped for a hand a gesture is using)
  let busyL = false, busyR = false;
  for (const g of h.gestures) if (g.w > 0.3) { if (g.pose.L) busyL = true; if (g.pose.R) busyR = true; }
  for (let s = 0; s < 2; s++) {
    const side = s === 0 ? 'L' : 'R', sd = s === 0 ? 1 : -1;
    if (side === 'L' ? busyL : busyR) continue;
    const arm = b['arm' + side], par = arm.parent;
    b['shin' + side].getWorldPosition(_v); // the knee
    par.worldToLocal(_v);
    // the forearm lies across the top of the knee, the wrist just past it, the hand dangling; the elbow bends toward
    // the thigh just behind the knee
    const a = A[side], H = P.H;
    a.t[0] = _v.x - sd * 0.02 * H; a.t[1] = _v.y + 0.025 * H; a.t[2] = _v.z + 0.07 * H;
    a.p[0] = _v.x + sd * 0.01 * H - arm.position.x; a.p[1] = _v.y + 0.03 * H - arm.position.y; a.p[2] = _v.z - 0.06 * H - arm.position.z;
    a.hand[0] = 1.15; a.hand[1] = sd * 0.25; a.hand[2] = 0;
    h.armIK(side, a, k);
  }
}
