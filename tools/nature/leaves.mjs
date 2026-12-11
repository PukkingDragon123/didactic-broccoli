// The nature kit's leaf atlas (src/nature/foliage.js), painted leaf by leaf as pixel art (no photos, no filters).
// Rows 0-3 are Hoot Hollow's atlas as it was (the owner's other game, art/leaves/paint.ts there: the same painter, the
// same seeds): oak, fresh oak, maple, birch; their autumn colours; cherry blossom, fir, pine, fern; elder, boxwood,
// holly, lilac. Rows 4-7 are the lane's own trees, one column each (keyaki, sakura, kaki, black pine), one row per
// season (4 summer, 5 autumn, 6 spring, 7 winter), painted from the same seed in every row so a crown keeps its
// shape while its colours turn (src/nature/foliage.js shifts a card's row by the season).
// Every leaf: two halves a tone apart, a midrib, a one-pixel ink outline, colours from short hue-shifted ramps (no
// smooth gradients); baked AO only (inner leaves darker); no directional light is painted in.
//
//   node tools/nature/leaves.mjs /tmp/leaves.png [/tmp/pine2x.png]
//   python3 -c "from PIL import Image; Image.open('/tmp/leaves.png').save('public/textures/nature/leaves.webp', lossless=True, quality=100, method=6)"
// The optional second file is the black pine's own sheet at twice the density (public/textures/nature/pine2x.webp, 512 px
// cells, one column, the four season rows): the same tufts from the same seed with twice the needles, each needle still
// one texel wide, so the cloud-pruned pads stay fine and crisp right up at the eye (the pine's cards use it, foliage.js).
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const COLS = 4, ROWS = 8;
let CELL = 256, W = CELL * (COLS + 1), H = CELL * ROWS; // (a fifth column: cells 32 + row)
let img = new Uint8ClampedArray(W * H * 4);

let seed = 1;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const range = (a, b) => a + (b - a) * rnd();
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

const ramp = (...h) => h.map(hex);
const pick = (r, t) => r[Math.max(0, Math.min(r.length - 1, Math.round(t * (r.length - 1))))];

let clip = { x0: 0, y0: 0, x1: W, y1: H };
function put(x, y, c, a = 255) {
  if (x < clip.x0 || y < clip.y0 || x >= clip.x1 || y >= clip.y1) return;
  const k = (y * W + x) * 4;
  img[k] = c[0]; img[k + 1] = c[1]; img[k + 2] = c[2]; img[k + 3] = a;
}
/** [look12] is there a leaf painted at (x, y)? (flowers and berries only grow where the spray is) */
const solid = (x, y) => img[(Math.floor(y) * W + Math.floor(x)) * 4 + 3] > 0;
function line(x0, y0, x1, y1, c, w = 1) {
  const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) + 1;
  for (let i = 0; i <= n; i++) {
    const x = x0 + (x1 - x0) * (i / n), y = y0 + (y1 - y0) * (i / n);
    for (let dy = 0; dy < w; dy++) for (let dx = 0; dx < w; dx++) put(Math.floor(x + dx - (w - 1) / 2), Math.floor(y + dy - (w - 1) / 2), c);
  }
}
function disc(cx, cy, r, c) {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
    if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) put(x, y, c);
  }
}

// ------------------------------------------------------------------ leaf shapes: half-width (0..1) along u (0 base .. 1 tip)

const ovate = (u) => Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 0.85);
const elliptic = (u) => Math.pow(Math.sin(Math.PI * u), 0.7);
const lance = (u) => Math.pow(Math.sin(Math.PI * Math.pow(u, 0.6)), 1.1) * (1 - u * 0.25);
const oakShape = (lobes, ph) => (u) => ovate(u) * (0.62 + 0.38 * Math.abs(Math.sin(u * Math.PI * lobes + ph))) * (u < 0.08 ? u / 0.08 * 0.5 + 0.5 : 1);
const serrate = (s, teeth, depth) => (u) => Math.max(0, s(u) - depth * (1 - ((u * teeth) % 1)) * s(u));
const hollyShape = (u) => elliptic(u) * (0.7 + 0.3 * Math.abs(Math.cos(u * Math.PI * 3.5)));

/** One leaf: two halves a tone apart (the fold), a midrib, side veins on big leaves, a dark outline, a lighter tip. */
function leaf(o) {
  const dx = Math.cos(o.ang), dy = Math.sin(o.ang), hw = o.wid / 2;
  const tipx = o.x + dx * o.len, tipy = o.y + dy * o.len;
  const xs = [o.x, tipx, o.x - dy * hw, o.x + dy * hw, tipx - dy * hw, tipx + dy * hw], ys = [o.y, tipy, o.y + dx * hw, o.y - dx * hw, tipy + dx * hw, tipy - dx * hw];
  const x0 = Math.floor(Math.min(...xs)) - 1, x1 = Math.ceil(Math.max(...xs)) + 1, y0 = Math.floor(Math.min(...ys)) - 1, y1 = Math.ceil(Math.max(...ys)) + 1;
  const lightHalf = rnd() < 0.5 ? 1 : -1;
  const inside = (px, py) => {
    const rx = px - o.x, ry = py - o.y;
    const u = (rx * dx + ry * dy) / o.len, v = (-rx * dy + ry * dx) / hw;
    return u >= 0 && u <= 1 && Math.abs(v) <= o.shape(u);
  };
  const outline = o.outline ?? pick(o.ramp, 0);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x + 0.5, py = y + 0.5;
    if (!inside(px, py)) continue;
    const rx = px - o.x, ry = py - o.y;
    const u = (rx * dx + ry * dy) / o.len, v = (-rx * dy + ry * dx) / hw;
    const edge = !inside(px + 1, py) || !inside(px - 1, py) || !inside(px, py + 1) || !inside(px, py - 1);
    if (edge) { put(x, y, outline); continue; }
    let t = o.tone + (Math.sign(v) === lightHalf ? 0.14 : -0.04) + (u - 0.5) * 0.12;
    if (o.vein !== false && Math.abs(v) * hw < 0.6 && u < 0.88 && u > 0.04) t -= 0.2;
    if (o.veins && o.vein !== false) {
      const s = (u - Math.abs(v) * 0.35) * o.veins;
      if (s % 1 < 1.2 / (o.len / o.veins) && Math.abs(v) < 0.8 && u > 0.12 && u < 0.85) t -= 0.12;
    }
    if (o.gloss && Math.sign(v) === lightHalf && Math.abs(v) > 0.25 && Math.abs(v) < 0.5 && u > 0.25 && u < 0.6) t += 0.22;
    put(x, y, pick(o.ramp, Math.max(0.12, Math.min(1, t))));
  }
}

/** A palmate maple leaf: five pointed lobes round the stalk, veins to each lobe tip. */
function maple(cx, cy, ang, r, rp, tone) {
  const outline = pick(rp, 0);
  const R = (th) => {
    const a = th - ang;
    const lobe = Math.pow(Math.abs(Math.cos(a * 2.5)), 0.55);
    const serr = 0.05 * (1 - ((a * 9 / Math.PI + 10) % 1));
    const back = Math.cos(a) < -0.6 ? 0.55 : 1;
    return r * (0.5 + 0.5 * lobe - serr) * back;
  };
  const inside = (px, py) => { const rx = px - cx, ry = py - cy; return Math.hypot(rx, ry) <= R(Math.atan2(ry, rx)); };
  const lightSide = rnd() * Math.PI * 2;
  for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
    const px = x + 0.5, py = y + 0.5;
    if (!inside(px, py)) continue;
    const edge = !inside(px + 1, py) || !inside(px - 1, py) || !inside(px, py + 1) || !inside(px, py - 1);
    if (edge) { put(x, y, outline); continue; }
    const th = Math.atan2(py - cy, px - cx), d = Math.hypot(px - cx, py - cy) / r;
    let t = tone + 0.12 * Math.cos(th - lightSide) + d * 0.08;
    // veins to the five lobe tips
    const a = th - ang, k = Math.round(a * 2.5 / Math.PI) * Math.PI / 2.5;
    if (Math.abs(Math.sin(a - k)) * d * r < 0.6 && d > 0.08) t -= 0.2;
    put(x, y, pick(rp, Math.max(0.12, Math.min(1, t))));
  }
  line(cx, cy, cx - Math.cos(ang) * r * 0.5, cy - Math.sin(ang) * r * 0.5, pick(rp, 0.1));
}

/** A five-petal blossom (cherry, apple), ~r px. */
function blossom(cx, cy, r, petals, eye, shade = 0) {
  const rot = rnd() * Math.PI;
  for (let i = 0; i < 5; i++) {
    const a = rot + i * Math.PI * 2 / 5;
    const px = cx + Math.cos(a) * r * 0.55, py = cy + Math.sin(a) * r * 0.55;
    disc(px, py, r * 0.55, pick(petals, Math.max(0, 0.15 - shade * 0.15)));
  }
  for (let i = 0; i < 5; i++) {
    const a = rot + i * Math.PI * 2 / 5;
    disc(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55, r * 0.42, pick(petals, (0.55 + rnd() * 0.45) * (1 - shade)));
  }
  disc(cx, cy, Math.max(1, r * 0.22), eye);
}

// ------------------------------------------------------------------ cluster painters
function cellBox(i) {
  const c = i >= 32 ? 4 : i % COLS, r = i >= 32 ? i - 32 : Math.floor(i / COLS);
  return { x0: c * CELL + 2, y0: r * CELL + 2, x1: (c + 1) * CELL - 2, y1: (r + 1) * CELL - 2, cx: c * CELL + CELL / 2, cy: r * CELL + CELL / 2 };
}

/**
 * [look12] Spots for leaves on a natural spray (no round puff): a stem enters the cell off-centre and forks into
 * uneven twigs of different lengths (a few long ones poking out, short ones tucked in), each with side shoots; the
 * leaves grow along them, alternating sides and pointing out along the twig, biggest mid-twig, a tuft at every tip.
 * The silhouette is ragged and lobed with gaps between the twigs; the twigs show between the leaves. Sorted back to
 * front (z also sets the tone: inner and back leaves deeper).
 */
function clusterSpots(cx, cy, rad, n, twigs, twigCol) {
  const out = [];
  const base = { x: cx + range(-0.15, 0.15) * rad, y: cy + range(0.3, 0.42) * rad };
  const a0 = -Math.PI / 2 + range(-0.3, 0.3);

  const tws = [];
  const nt = twigs + 2;
  for (let i = 0; i < nt; i++) {
    // a fan of twigs, uneven: angles jittered, lengths from short to long (long ones break the outline)
    const f = nt === 1 ? 0 : i / (nt - 1) - 0.5;
    const a = a0 + f * range(3.1, 3.6) + range(-0.22, 0.22);
    const L = rad * (rnd() < 0.35 ? range(0.92, 1.04) : range(0.5, 0.84));
    // the twig starts a little up the stem
    const sx = base.x + Math.cos(a0) * rad * range(0, 0.25), sy = base.y + Math.sin(a0) * rad * range(0, 0.25);
    // a slight bend half way
    const bend = range(-0.35, 0.35);
    const mx = sx + Math.cos(a) * L * 0.5, my = sy + Math.sin(a) * L * 0.5;
    const ex = mx + Math.cos(a + bend) * L * 0.5, ey = my + Math.sin(a + bend) * L * 0.5;
    tws.push({ x0: sx, y0: sy, x1: mx, y1: my, w: 3, len: L * 0.5, tip: false }, { x0: mx, y0: my, x1: ex, y1: ey, w: 2, len: L * 0.5, tip: true });
    // one or two side shoots
    for (let k = 0, m = rnd() < 0.6 ? 2 : 1; k < m; k++) {
      const t = range(0.35, 0.75), bx = sx + (ex - sx) * t, by = sy + (ey - sy) * t;
      const sa = a + (rnd() < 0.5 ? -1 : 1) * range(0.5, 0.95), sl = L * range(0.25, 0.45);
      tws.push({ x0: bx, y0: by, x1: bx + Math.cos(sa) * sl, y1: by + Math.sin(sa) * sl, w: 1, len: sl, tip: true });
    }
  }
  // the stem and twigs (drawn first: leaves cover most of them, they show in the gaps)
  line(base.x, base.y, base.x + Math.cos(a0) * rad * 0.25, base.y + Math.sin(a0) * rad * 0.25, twigCol, 3);
  for (const t of tws) line(t.x0, t.y0, t.x1, t.y1, twigCol, t.w);
  const total = tws.reduce((s0, t) => s0 + t.len, 0);
  for (const t of tws) {
    const m = Math.max(1, Math.round((n * t.len) / total));
    const ta = Math.atan2(t.y1 - t.y0, t.x1 - t.x0);
    for (let k = 0; k < m; k++) {
      const f = (k + range(0.2, 0.8)) / m;
      const side = k % 2 ? 1 : -1;
      const x = t.x0 + (t.x1 - t.x0) * f, y = t.y0 + (t.y1 - t.y0) * f;
      // out along the twig, splayed to its side; tip leaves point straight on
      const ang = ta + side * range(0.35, 0.95) * (t.tip && f > 0.85 ? 0.3 : 1);
      const dOut = Math.hypot(x - base.x, y - base.y) / rad;
      out.push({ x, y, ang, z: rnd() * 0.5 + Math.min(1, dOut) * 0.5 });
    }
    if (t.tip) out.push({ x: t.x1, y: t.y1, ang: ta + range(-0.2, 0.2), z: 0.6 + rnd() * 0.4 });
  }
  return out.sort((p, q) => p.z - q.z);
}

function broadleaf(i, rp, o) {
  const b = cellBox(i);
  clip = b;
  const twig = hex('#4a3626');
  // a dark under-layer so the cluster reads solid in the middle
  const spots = clusterSpots(b.cx, b.cy, o.rad ?? 84, o.n, o.twigs ?? 5, o.twig ?? twig);
  spots.forEach((s, k) => {
    const len = range(o.len[0], o.len[1]);
    leaf({ x: s.x - Math.cos(s.ang) * len * 0.1, y: s.y - Math.sin(s.ang) * len * 0.1, ang: s.ang, len, wid: len * o.wid * range(0.85, 1.1), shape: o.shape(), ramp: o.rampOf ? o.rampOf(k, s) : rp, tone: 0.16 + s.z * 0.66, veins: o.veins, gloss: o.gloss });
  });
  o.extra?.(b);
  clip = { x0: 0, y0: 0, x1: W, y1: H };
}

function maples(i, rp) {
  const b = cellBox(i);
  clip = b;
  const spots = clusterSpots(b.cx, b.cy, 88, 84, 5, hex('#5a2a1e'));
  for (const s of spots) maple(s.x, s.y, s.ang, range(18, 26), rp, 0.16 + s.z * 0.64);
  clip = { x0: 0, y0: 0, x1: W, y1: H };
}

/** Conifer sprays: twigs fanning from the base, needles in a comb (fir) or long fans (pine), two layers deep. */
function needles(i, rp, pine) {
  const b = cellBox(i);
  clip = b;
  const twig = hex('#4a3020');
  const items = [];
  for (const layer of [0, 1]) {
    const sprays = pine ? 10 : 12;
    for (let k = 0; k < sprays; k++) {
      const f = (k + (layer ? 0.5 : 0)) / sprays - 0.5;
      const a = -Math.PI / 2 + f * 2.9 + range(-0.12, 0.12);
      items.push({ x: b.cx + range(-14, 14), y: b.cy + 92 + range(-8, 8), a, l: range(150, 190) * (1 - Math.abs(f) * 0.42) * (layer ? 0.85 : 1), z: layer * 0.5 + rnd() * 0.5 });
    }
  }
  items.sort((p, q) => p.z - q.z);
  for (const it of items) {
    const tone = 0.2 + it.z * 0.65;
    const ex = it.x + Math.cos(it.a) * it.l, ey = it.y + Math.sin(it.a) * it.l;
    line(it.x, it.y, ex, ey, twig, 2);
    const steps = Math.floor(it.l / (pine ? 8 : 4));
    for (let s = 2; s <= steps; s++) {
      const f = s / steps, x = it.x + (ex - it.x) * f, y = it.y + (ey - it.y) * f;
      if (pine) {
        // bundles of long needles fanning forward, densest towards the tip
        const nb = 9;
        for (let q = 0; q < nb; q++) {
          const aa = it.a + (q / (nb - 1) - 0.5) * 2.0 * (0.6 + f * 0.4);
          const nl = range(20, 32) * (0.75 + f * 0.45);
          const t = tone + (q % 2 ? 0.12 : -0.04) + f * 0.12;
          line(x, y, x + Math.cos(aa) * nl, y + Math.sin(aa) * nl, pick(rp, t), q % 3 === 0 ? 2 : 1);
        }
      } else {
        // flat two-ranked needles, shorter at the tip, lit edge on one side
        const nl = (1 - f * 0.4) * range(17, 22);
        for (const sd of [-1, 1]) {
          const aa = it.a + sd * range(0.8, 1.05);
          const t = tone + (sd > 0 ? 0.12 : -0.03) + (s % 3 === 0 ? 0.08 : 0);
          line(x, y, x + Math.cos(aa) * nl, y + Math.sin(aa) * nl, pick(rp, t), 2);
          line(x + Math.cos(aa) * nl * 0.55, y + Math.sin(aa) * nl * 0.55, x + Math.cos(aa) * nl, y + Math.sin(aa) * nl, pick(rp, t + 0.12));
        }
        if (f > 0.86) for (const sd of [-1, 1]) { const aa = it.a + sd * 0.75; line(x, y, x + Math.cos(aa) * 9, y + Math.sin(aa) * 9, pick(rp, 1), 2); }
      }
    }
  }
  clip = { x0: 0, y0: 0, x1: W, y1: H };
}

/** An upright fern frond filling the cell: a curving rachis and lobed pinnae shrinking to the tip. */
function fern(i, rp) {
  const b = cellBox(i);
  clip = b;
  const n = 26, base = { x: b.cx, y: b.y1 - 4 };
  const pts = [];
  for (let k = 0; k <= n; k++) { const f = k / n; pts.push([base.x + Math.sin(f * 1.4) * 26 * f, base.y - f * 240]); }
  for (let k = 2; k < n; k++) {
    const f = k / n, [x, y] = pts[k];
    const L = (1 - f) * 80 + 14, ta = Math.atan2(pts[k + 1][1] - y, pts[k + 1][0] - x);
    for (const sd of [-1, 1]) {
      const a = ta + sd * (1.25 - f * 0.35);
      leaf({ x, y, ang: a, len: L, wid: Math.min(18, L * 0.3), shape: serrate(lance, Math.max(4, Math.round(L / 6)), 0.35), ramp: rp, tone: 0.42 + f * 0.35 + (sd > 0 ? 0.08 : 0), vein: true });
    }
  }
  for (let k = 0; k < n; k++) line(pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], pick(rp, 0.15), 2);
  clip = { x0: 0, y0: 0, x1: W, y1: H };
}

/** Dense small leaves filling a disc (boxwood hedge) or the whole cell (the dark inside of a canopy). */
function tiny(i, rp, o) {
  const b = cellBox(i);
  clip = b;
  if (!o.full) {
    // [look12] boxwood as a ragged spray of little leaves on many twigs (no round ball)
    const spots = clusterSpots(b.cx, b.cy, 96, o.n, 9, hex('#3e2c1e'));
    const [t0, t1] = o.tone ?? [0.25, 0.95];
    for (const s of spots) {
      const len = range(o.len[0], o.len[1]);
      leaf({ x: s.x, y: s.y, ang: s.ang, len, wid: len * 0.6, shape: elliptic, ramp: rp, tone: t0 + (t1 - t0) * s.z, vein: len > 9 });
    }
    clip = { x0: 0, y0: 0, x1: W, y1: H };
    return;
  }
  if (o.full) for (let y = b.y0; y < b.y1; y++) for (let x = b.x0; x < b.x1; x++) put(x, y, pick(rp, 0.1));
  for (let k = 0; k < o.n; k++) {
    const a = rnd() * Math.PI * 2, r = o.full ? 0 : Math.sqrt(rnd()) * 100;
    const x = o.full ? range(b.x0 - 6, b.x1 + 6) : b.cx + Math.cos(a) * r, y = o.full ? range(b.y0 - 6, b.y1 + 6) : b.cy + Math.sin(a) * r;
    const len = range(o.len[0], o.len[1]);
    const [t0, t1] = o.tone ?? [0.25, 0.95];
    leaf({ x, y, ang: rnd() * Math.PI * 2, len, wid: len * 0.6, shape: elliptic, ramp: rp, tone: t0 + (t1 - t0) * (k / o.n), vein: len > 9 });
  }
  clip = { x0: 0, y0: 0, x1: W, y1: H };
}

// ------------------------------------------------------------------ palettes (dark .. light), rich and saturated
const R = {
  oakA: ramp('#142e14', '#1f4a1c', '#2e6824', '#428a2c', '#5fa838', '#86c64a', '#b4e06a'),
  oakB: ramp('#1a3a12', '#28581a', '#3a7822', '#50962a', '#6cb236', '#90cc48', '#bce472'),
  maple: ramp('#163618', '#225424', '#32742c', '#4a9436', '#68b240', '#8ecc52', '#bce67a'),
  birch: ramp('#264416', '#3a621c', '#528424', '#6ca42e', '#8ac23c', '#acd654', '#d6ee86'),
  amber: ramp('#4a1e0a', '#743210', '#a24c16', '#cc6c1e', '#ea9028', '#f8b844', '#ffdc80'),
  copper: ramp('#4a1a0c', '#7a2a10', '#a83e16', '#d0581e', '#ec7a2a', '#f8a046', '#ffc878'),
  crimson: ramp('#3c0a10', '#661416', '#94201c', '#c03424', '#e0522e', '#f47e44', '#ffaa6a'),
  gold: ramp('#4a360c', '#745612', '#a07a18', '#c8a020', '#e6c230', '#f6dc52', '#fff294'),
  petal: ramp('#8a2c4c', '#b84a6e', '#dc7094', '#f09cb8', '#fcc4d6', '#ffe4ee', '#fff8fb'),
  bronze: ramp('#2a2a12', '#3e4416', '#566220', '#70802a', '#8ea036', '#b0bc4c'),
  fir: ramp('#0a221c', '#103426', '#164a32', '#1e6440', '#2a7e4e', '#3c9a60', '#62b87e'),
  pine: ramp('#142a12', '#1e3e18', '#2a5620', '#38702a', '#4a8c34', '#64a842', '#8cc45a'),
  fern: ramp('#143212', '#1e4c18', '#2c6a20', '#3e8a2a', '#56a836', '#78c448', '#a6de6a'),
  elder: ramp('#1a3416', '#26501e', '#367028', '#4a8e32', '#62aa3c', '#84c452'),
  cream: ramp('#b8a870', '#dcd09c', '#f2ecc8', '#fffbe6'),
  hedge: ramp('#10280e', '#1a3e16', '#26581e', '#347428', '#469032', '#60ac40', '#86c85a'),
  inner: ramp('#0a1c0a', '#10280e', '#163614', '#1e4618', '#28581e', '#346a26'),
  holly: ramp('#06180c', '#0c2814', '#123c1c', '#1a5226', '#246a32', '#348444', '#58a866'),
  berry: ramp('#4a060a', '#8c0e14', '#c8201e', '#f04a36', '#ff9a80'),
  lilac: ramp('#2e1e58', '#4a3488', '#6a50b4', '#8c72d4', '#b09ae8', '#d4c6f6', '#f0eaff'),
};

seed = 101;
broadleaf(0, R.oakA, { n: 120, len: [36, 50], wid: 0.62, shape: () => oakShape(range(3, 4.2), range(0, 1)), veins: 5 });
seed = 202;
broadleaf(1, R.oakB, { n: 130, len: [32, 46], wid: 0.6, shape: () => oakShape(range(3, 4.2), range(0, 1)), veins: 5 });
seed = 303;
maples(2, R.maple);
seed = 404;
broadleaf(3, R.birch, { n: 210, len: [22, 32], wid: 0.68, shape: () => serrate(ovate, 9, 0.12), twigs: 7 });
// row 1: the autumn colours of row 0, leaf for leaf (same seeds)
seed = 101;
broadleaf(4, R.amber, { n: 120, len: [36, 50], wid: 0.62, shape: () => oakShape(range(3, 4.2), range(0, 1)), veins: 5 });
seed = 202;
broadleaf(5, R.copper, { n: 130, len: [32, 46], wid: 0.6, shape: () => oakShape(range(3, 4.2), range(0, 1)), veins: 5 });
seed = 303;
maples(6, R.crimson);
seed = 404;
broadleaf(7, R.gold, { n: 210, len: [22, 32], wid: 0.68, shape: () => serrate(ovate, 9, 0.12), twigs: 7 });
seed = 707;
broadleaf(8, R.bronze, { n: 70, len: [26, 36], wid: 0.55, shape: () => serrate(ovate, 8, 0.1), twigs: 6, extra: (b) => {
  for (let k = 0; k < 120; k++) { const a = rnd() * Math.PI * 2, r = Math.pow(rnd(), 0.6) * 92; if (!solid(b.cx + Math.cos(a) * r, b.cy + Math.sin(a) * r)) continue; blossom(b.cx + Math.cos(a) * r, b.cy + Math.sin(a) * r, range(7, 10), R.petal, hex('#d4486e')); }
} });
seed = 808;
needles(9, R.fir, false);
seed = 909;
needles(10, R.pine, true);
seed = 1010;
fern(11, R.fern);
seed = 1111;
broadleaf(12, R.elder, { n: 110, len: [34, 48], wid: 0.42, shape: () => serrate(lance, 10, 0.1), twigs: 5, extra: (b) => {
  // flat umbels of tiny cream flowers
  for (let k = 0; k < 14; k++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 74, ux = b.cx + Math.cos(a) * r, uy = b.cy + Math.sin(a) * r;
    if (!solid(ux, uy)) continue;
    for (let q = 0; q < 34; q++) { const aa = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * 20; disc(ux + Math.cos(aa) * rr, uy + Math.sin(aa) * rr * 0.8, range(1.6, 2.6), pick(R.cream, 0.3 + rnd() * 0.7)); }
  }
} });
seed = 1212;
tiny(13, R.hedge, { n: 620, len: [12, 18] });
seed = 1414;
broadleaf(14, R.holly, { n: 110, len: [32, 44], wid: 0.55, shape: () => hollyShape, twigs: 5, gloss: true, extra: (b) => {
  for (let k = 0; k < 22; k++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 74, bx = b.cx + Math.cos(a) * r, by = b.cy + Math.sin(a) * r;
    if (!solid(bx, by)) continue;
    for (let q = 0; q < 3; q++) { const x = bx + range(-6, 6), y = by + range(-6, 6); disc(x, y, 4.2, pick(R.berry, 0.1)); disc(x, y, 3.2, pick(R.berry, 0.55)); put(Math.floor(x - 1), Math.floor(y - 1), pick(R.berry, 1)); }
  }
} });
seed = 1515;
broadleaf(15, R.elder, { n: 90, len: [32, 44], wid: 0.55, shape: () => ovate, twigs: 5, extra: (b) => {
  // lilac panicles: cones of little four-petal florets
  for (let k = 0; k < 11; k++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 66, px = b.cx + Math.cos(a) * r, py = b.cy + Math.sin(a) * r;
    if (!solid(px, py)) continue;
    const ang = -Math.PI / 2 + range(-0.6, 0.6), L = range(44, 62);
    for (let q = 0; q < 130; q++) {
      const f = rnd(), w = (1 - f) * 18 + 4;
      const x = px + Math.cos(ang) * L * f + range(-w, w) * Math.sin(ang), y = py + Math.sin(ang) * L * f - range(-w, w) * Math.cos(ang);
      const c = pick(R.lilac, 0.25 + rnd() * 0.75);
      disc(x, y, 2.2, pick(R.lilac, 0.1)); put(Math.floor(x), Math.floor(y), c); put(Math.floor(x) + 1, Math.floor(y), c); put(Math.floor(x), Math.floor(y) + 1, c);
    }
  }
} });

// ------------------------------------------------------------------ the lane's trees (rows 4-7)
// Column 0 keyaki (Japanese zelkova), 1 sakura (Somei-yoshino cherry), 2 kaki (persimmon), 3 kuromatsu (black pine);
// row 4 summer, 5 autumn, 6 spring, 7 winter. Every column is painted from one seed in all four rows.
const J = {
  keyaki: ramp('#10241a', '#1a3a22', '#26522a', '#346a32', '#46843c', '#62a04a', '#8cbe64'),
  keyakiRust: ramp('#36140a', '#5a240e', '#843a14', '#aa561c', '#c8742a', '#e09844', '#f2be70'),
  keyakiGold: ramp('#3e2e0c', '#644a12', '#8e6a1a', '#b48a22', '#d4aa30', '#ecc84c', '#f8e48a'),
  keyakiFresh: ramp('#203e18', '#30581c', '#467822', '#5e982a', '#7cb638', '#a0d052', '#ccea86'),
  sakuraLeaf: ramp('#0f2418', '#18381e', '#244e24', '#32662c', '#447e34', '#5e9842', '#86b65c'),
  sakuraRed: ramp('#3c0a10', '#661614', '#92241a', '#ba3a20', '#d85a2a', '#ec843e', '#f8b266'),
  sakuraAmber: ramp('#46200a', '#70360e', '#9c5216', '#c4721e', '#e0962c', '#f2ba4a', '#fcdc84'),
  petal: ramp('#9c5c74', '#c4889e', '#dcaabb', '#eec8d4', '#f8e0e8', '#fdf0f4', '#fffafc'),
  sakuraYoung: ramp('#2e2a14', '#46401a', '#625a22', '#80742c', '#9e8e3a', '#bcaa52'),
  kakiLeaf: ramp('#0a2012', '#12341a', '#1a4a22', '#26642c', '#367e38', '#509a4a', '#7cba6c'),
  kakiRed: ramp('#3c0a0a', '#68140c', '#9a2610', '#c64416', '#e26a1e', '#f29634', '#fcc256'),
  kakiYellow: ramp('#44300a', '#6c4c0e', '#987016', '#c09420', '#dcb430', '#f0d050', '#fcec8c'),
  kakiFresh: ramp('#2c4c18', '#40681c', '#588a22', '#74a82a', '#94c43a', '#b6dc58', '#dcf090'),
  fruit: ramp('#6a2204', '#a24206', '#d0660c', '#ee8a18', '#fcae36', '#ffd27c'),
  calyx: ramp('#16140a', '#2c2a12', '#46421e', '#5e5a2a'),
  kuro: ramp('#081812', '#0e2618', '#14361e', '#1c4826', '#285c30', '#3a7440', '#5a9258'),
  kuroOld: ramp('#141a0e', '#202a14', '#2e3e1a', '#3e5222', '#506628', '#687e36', '#8c9c50'),
  kuroDeep: ramp('#06140e', '#0a2014', '#102e1a', '#163e22', '#1e502a', '#2c6436', '#46804a'),
  candle: ramp('#4a3a20', '#7a6440', '#a88e62', '#cfb88a', '#eadcb4', '#fbf2d8'),
  twigDark: ramp('#1c1410', '#2e221a', '#443428', '#5c4a3a', '#76624e'),
  yanagi: ramp('#16301a', '#224622', '#30602a', '#427a34', '#5a9640', '#7cb052', '#a6cc74'),
  yanagiAutumn: ramp('#3a3612', '#56501a', '#746c22', '#94882c', '#b4a43a', '#d2c050', '#ecdc7c'),
  yanagiFresh: ramp('#2e4814', '#42621a', '#5a7e20', '#749c28', '#90b834', '#b0d24c', '#d6ec84'),
  yanagiTwig: ramp('#3a3418', '#545026', '#706a34', '#8c8444', '#a89e58'),
  twigGrey: ramp('#22201c', '#363230', '#4c4844', '#66605a', '#827a70'),
};
const hash1 = (k, salt = 0) => { let h = Math.imul(k + 1, 2654435761) ^ Math.imul(salt + 7, 40503); h = Math.imul(h ^ (h >>> 15), 2246822519); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };

/** Bare winter twigs filling a cell: a fan of twigs from the base that fork two or three times, thinning to one-pixel
 * tips, buds at the tips (o.bud), the twig ramp darker at the base. */
function bareTwigs(i, rp, o) {
  const b = cellBox(i);
  clip = b;
  const base = { x: b.cx + range(-12, 12), y: b.y1 - range(18, 30) };
  const tips = [];
  const grow = (x, y, a, L, w, depth) => {
    const bend = range(-0.3, 0.3);
    const mx = x + Math.cos(a) * L * 0.5, my = y + Math.sin(a) * L * 0.5;
    const ex = mx + Math.cos(a + bend) * L * 0.5, ey = my + Math.sin(a + bend) * L * 0.5;
    const c = pick(rp, 0.15 + depth * 0.22);
    line(x, y, mx, my, c, w);
    line(mx, my, ex, ey, c, Math.max(1, w - 1));
    if (depth >= (o.depth ?? 3)) { tips.push({ x: ex, y: ey, a: a + bend }); return; }
    const n = depth === 0 ? 3 : rnd() < 0.55 ? 2 : 3;
    for (let k = 0; k < n; k++) {
      const t = k === n - 1 ? 1 : range(0.35, 0.85);
      const sx = x + (ex - x) * t, sy = y + (ey - y) * t;
      const sa = (k === n - 1 ? a + bend : a + (k % 2 ? 1 : -1) * range(0.35, 0.8)) + (o.up ?? 0) * (-Math.PI / 2 - a) * 0.25;
      grow(sx, sy, sa, L * range(0.5, 0.72), Math.max(1, w - 1), depth + 1);
    }
  };
  const nt = o.twigs ?? 6;
  for (let k = 0; k < nt; k++) {
    const f = nt === 1 ? 0 : k / (nt - 1) - 0.5;
    const a = -Math.PI / 2 + f * (o.spread ?? 2.6) + range(-0.15, 0.15);
    grow(base.x + range(-6, 6), base.y, a, range(70, 104) * (1 - Math.abs(f) * 0.3), 3, 0);
  }
  for (const t of tips) o.bud?.(t.x, t.y, t.a);
  o.extra?.(b);
  clip = { x0: 0, y0: 0, x1: W, y1: H };
}

/** A persimmon: an orange ball lit from the top left, a dark rim, a four-sepal calyx on top and a glint. */
function persimmon(cx, cy, r) {
  disc(cx, cy, r + 1, pick(J.fruit, 0));
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy * 1.08) / r;
    if (d > 1) continue;
    const lit = (-dx - dy * 1.2) / r * 0.35 + (1 - d) * 0.45;
    put(x, y, pick(J.fruit, 0.28 + lit + (d > 0.82 ? -0.15 : 0)));
  }
  // the calyx: four broad sepals and the stalk
  for (const a of [0.25, 1.82, 3.4, 4.97]) {
    const ex = cx + Math.cos(a) * r * 0.62, ey = cy - r * 0.62 + Math.sin(a) * r * 0.32;
    line(cx, cy - r * 0.6, ex, ey, pick(J.calyx, 0.4), 2);
  }
  disc(cx, cy - r * 0.62, 1.6, pick(J.calyx, 0.1));
  line(cx, cy - r * 0.62, cx + 1, cy - r - 2, pick(J.calyx, 0.2));
  put(Math.floor(cx - r * 0.42), Math.floor(cy - r * 0.2), pick(J.fruit, 1));
  put(Math.floor(cx - r * 0.42) + 1, Math.floor(cy - r * 0.2), pick(J.fruit, 0.85));
}

/** Black-pine tufts: stiff short twigs from a low base, each ending in a dense brush of paired needles fanning up and
 * out (the cloud-pruned pads are made of these), a second tuft half way along the longer twigs; o.tip draws on the
 * tips (spring candles). */
function kuromatsu(i, rp, o = {}) {
  const b = o.box ?? cellBox(i), s = o.sc ?? 1; // (o.box, o.sc: the pine's own 2x sheet)
  clip = b;
  const twig = hex('#3a2818');
  const base = { x: b.cx + range(-8 * s, 8 * s), y: b.y1 - 40 * s };
  const tufts = [];
  const nt = 8;
  for (let k = 0; k < nt; k++) {
    const f = k / (nt - 1) - 0.5;
    const a = -Math.PI / 2 + f * 2.3 + range(-0.15, 0.15);
    const L = range(52 * s, 92 * s) * (1 - Math.abs(f) * 0.3);
    const ex = base.x + Math.cos(a) * L, ey = base.y + Math.sin(a) * L;
    line(base.x, base.y, ex, ey, twig, s > 1 ? 3 : 2);
    tufts.push({ x: ex, y: ey, a, r: range(42 * s, 56 * s), z: 0.5 + rnd() * 0.5, tip: true });
    // tufts along the twig too, so the pad reads as one dense mass of needles
    for (const t of [range(0.35, 0.5), range(0.62, 0.78)]) {
      const sa = a + (rnd() < 0.5 ? 1 : -1) * range(0.25, 0.6);
      tufts.push({ x: base.x + (ex - base.x) * t, y: base.y + (ey - base.y) * t, a: sa, r: range(32 * s, 44 * s), z: rnd() * 0.5, tip: false });
    }
  }
  tufts.sort((p, q) => p.z - q.z);
  for (const t of tufts) {
    const n = Math.round(t.r * 1.5);
    for (let q = 0; q < n; q++) {
      // stiff needles mostly up and out along the twig, the outer ones splaying sideways
      const f = q / (n - 1) - 0.5;
      const aa = t.a * 0.5 + (-Math.PI / 2) * 0.5 + f * 2.9 + range(-0.06, 0.06);
      const nl = t.r * range(0.62, 1.0) * (1 - Math.abs(f) * 0.4);
      const tone = 0.16 + t.z * 0.56 + (q % 3 === 0 ? 0.14 : 0) - (q % 5 === 0 ? 0.1 : 0);
      const mx = t.x + Math.cos(aa) * nl * 0.5, my = t.y + Math.sin(aa) * nl * 0.5;
      line(t.x, t.y, mx, my, pick(rp, tone), q % 4 === 0 ? 2 : 1);
      line(mx, my, t.x + Math.cos(aa) * nl, t.y + Math.sin(aa) * nl, pick(rp, tone + 0.14), 1);
    }
    if (t.tip) o.tip?.(t.x, t.y, t.a);
  }
  clip = { x0: 0, y0: 0, x1: W, y1: H };
}

// keyaki: little serrated ovate leaves, many to a spray, on fine twigs
const KEYAKI = (cell, rp, rampOf) => { seed = 2101; broadleaf(cell, rp, { n: 300, len: [18, 27], wid: 0.56, shape: () => serrate(ovate, 11, 0.16), twigs: 8, rad: 100, rampOf }); };
KEYAKI(16, J.keyaki);
KEYAKI(20, J.keyakiRust, (k) => (hash1(k, 3) < 0.3 ? J.keyakiGold : hash1(k, 4) < 0.12 ? J.sakuraRed : J.keyakiRust));
KEYAKI(24, J.keyakiFresh);
seed = 2105;
bareTwigs(28, J.twigGrey, { twigs: 7, depth: 3, spread: 2.2, up: 0.6, bud: (x, y) => { put(Math.floor(x), Math.floor(y), pick(J.twigGrey, 0.9)); } });

// sakura: bigger serrated elliptic leaves (summer, autumn); blossom on dark twigs (spring); bare twigs with buds (winter)
const SAKURA = (cell, rp, rampOf) => { seed = 2201; broadleaf(cell, rp, { n: 150, len: [30, 42], wid: 0.5, shape: () => serrate(elliptic, 12, 0.1), twigs: 6, rad: 96, veins: 6, twig: hex('#3a2824'), rampOf }); };
SAKURA(17, J.sakuraLeaf);
SAKURA(21, J.sakuraRed, (k) => (hash1(k, 5) < 0.35 ? J.sakuraAmber : hash1(k, 6) < 0.15 ? J.keyakiGold : J.sakuraRed));
seed = 2201;
{
  // spring: bare dark twigs, the blossom in loose bunches along them and at every tip (somei-yoshino flowers before
  // the leaves), sky showing between the bunches; back bunches deeper pink, front ones nearly white; a few bronze
  // young leaves and closed buds
  const b = cellBox(25);
  clip = b;
  const twig = J.twigDark, segs = [];
  const base = { x: b.cx + range(-6, 6), y: b.cy + range(40, 48) };
  const grow = (x, y, a, L, w, depth) => {
    const bend = range(-0.3, 0.3);
    const mx = x + Math.cos(a) * L * 0.5, my = y + Math.sin(a) * L * 0.5;
    const ex = mx + Math.cos(a + bend) * L * 0.5, ey = my + Math.sin(a + bend) * L * 0.5;
    const c = pick(twig, 0.12 + depth * 0.18);
    line(x, y, mx, my, c, w);
    line(mx, my, ex, ey, c, Math.max(1, w - 1));
    segs.push({ x0: x, y0: y, x1: ex, y1: ey, depth, a: a + bend });
    if (depth >= 3) return;
    const n = depth === 0 ? 3 : rnd() < 0.5 ? 2 : 3;
    for (let k = 0; k < n; k++) {
      const t = k === n - 1 ? 1 : range(0.35, 0.85);
      const sx = x + (ex - x) * t, sy = y + (ey - y) * t;
      const sa = k === n - 1 ? a + bend : a + (k % 2 ? 1 : -1) * range(0.4, 0.85);
      grow(sx, sy, sa, L * range(0.5, 0.7), Math.max(1, w - 1), depth + 1);
    }
  };
  for (let k = 0; k < 5; k++) {
    const f = k / 4 - 0.5;
    grow(base.x + range(-4, 4), base.y, -Math.PI / 2 + f * 2.7 + range(-0.15, 0.15), range(50, 62) * (1 - Math.abs(f) * 0.25), 2, 0);
  }
  // bunches: at every tip and dotted along the outer twigs (none on the thick inner wood)
  const bunches = [];
  for (const g of segs) {
    if (g.depth < 2 || (g.depth === 2 && rnd() < 0.5)) continue;
    for (let q = 0; q < 1; q++) {
      const t = g.depth === 3 ? 1 : range(0.5, 0.9);
      bunches.push({ x: g.x0 + (g.x1 - g.x0) * t, y: g.y0 + (g.y1 - g.y0) * t, a: g.a, z: rnd() });
    }
  }
  bunches.sort((p, q) => p.z - q.z);
  bunches.forEach((u, k) => {
    if (hash1(k, 9) < 0.12) {
      for (let q = 0; q < 2; q++) leaf({ x: u.x, y: u.y, ang: u.a + (q ? 0.6 : -0.6), len: 15, wid: 7, shape: elliptic, ramp: J.sakuraYoung, tone: 0.3 + u.z * 0.5, vein: false });
      return;
    }
    const n = 2 + Math.floor(hash1(k, 11) * 3), shade = (1 - u.z) * 0.5;
    for (let q = 0; q < n; q++) {
      const a = hash1(k * 7 + q, 12) * Math.PI * 2, d = 2 + hash1(k * 7 + q, 13) * 6;
      blossom(u.x + Math.cos(a) * d, u.y + Math.sin(a) * d - 1, 5 + hash1(k * 7 + q, 14) * 2.5, J.petal, hex('#b8405e'), shade);
    }
    if (hash1(k, 15) < 0.35) { disc(u.x + 7, u.y - 6, 1.8, pick(J.petal, 0.05)); put(Math.floor(u.x + 7), Math.floor(u.y - 7), pick(J.petal, 0.3)); }
  });
  clip = { x0: 0, y0: 0, x1: W, y1: H };
}
seed = 2205;
bareTwigs(29, J.twigDark, { twigs: 6, depth: 3, spread: 2.8, up: -0.2, bud: (x, y) => { disc(x, y, 1.6, pick(J.twigDark, 0.6)); put(Math.floor(x), Math.floor(y) - 1, pick(J.petal, 0.1)); } });

// kaki: broad glossy elliptic leaves; in autumn red and yellow with ripe fruit; in winter only fruit on bare twigs
const KAKI = (cell, rp, extra, rampOf) => { seed = 2301; broadleaf(cell, rp, { n: 92, len: [38, 54], wid: 0.6, shape: () => elliptic, twigs: 5, rad: 86, veins: 6, gloss: true, twig: hex('#3a2a1e'), extra, rampOf }); };
const fruitIn = (b, n, salt, rmin = 7, rmax = 10) => {
  for (let k = 0, placed = 0; k < 60 && placed < n; k++) {
    const a = hash1(k, salt) * Math.PI * 2, r = Math.sqrt(hash1(k, salt + 1)) * 78, x = b.cx + Math.cos(a) * r, y = b.cy + Math.sin(a) * r * 0.9;
    if (!solid(x, y)) continue;
    persimmon(x, y, rmin + hash1(k, salt + 2) * (rmax - rmin));
    placed++;
  }
};
KAKI(18, J.kakiLeaf);
KAKI(22, J.kakiRed, (b) => fruitIn(b, 9, 40), (k) => (hash1(k, 7) < 0.4 ? J.kakiYellow : J.kakiRed));
KAKI(26, J.kakiFresh);
seed = 2305;
bareTwigs(30, J.twigDark, { twigs: 5, depth: 2, spread: 2.4, up: 0.1, extra: (b) => fruitIn(b, 6, 50, 8, 10) });

// kuromatsu: dark stiff needle brushes; older needles browner in autumn; pale candles in spring; deeper in winter
seed = 2401; kuromatsu(19, J.kuro);
seed = 2401; kuromatsu(23, J.kuroOld);
const candles = (s) => (x, y, a) => {
  const ca = a * 0.3 - Math.PI / 2 * 0.7, L = 22 * s;
  for (let w = -1; w <= 1; w++) line(x + w * 2 * s, y, x + w * 2 * s + Math.cos(ca) * L, y + Math.sin(ca) * L, pick(J.candle, 0.45 + w * 0.15), 2);
  line(x, y, x + Math.cos(ca) * (L + 3 * s), y + Math.sin(ca) * (L + 3 * s), pick(J.candle, 0.95), 1);
};
seed = 2401; kuromatsu(27, J.kuro, { tip: candles(1) });
seed = 2401; kuromatsu(31, J.kuroDeep);

// yanagi (weeping willow): long whip-thin strands hanging from the top of the cell, swaying a little, narrow lance
// leaves along them pointing down and out; back strands deeper; autumn yellow, spring lime with catkins, winter the
// bare golden-green whips
function willow(i, rp, o = {}) {
  const b = cellBox(i);
  clip = b;
  const strands = [];
  for (let k = 0; k < 13; k++) {
    const x0 = b.x0 + 10 + k * ((b.x1 - b.x0 - 20) / 12) + range(-6, 6), y0 = b.y0 + range(2, 14);
    strands.push({ x0, y0, len: range(150, 236), amp: range(-12, 12), ph: range(0, 3), z: rnd() });
  }
  strands.sort((p, q) => p.z - q.z);
  for (const st of strands) {
    const pts = [];
    const n = Math.round(st.len / 3);
    for (let j = 0; j <= n; j++) {
      const t = j / n, y = st.y0 + st.len * t, x = st.x0 + Math.sin(t * Math.PI * 0.9 + st.ph) * st.amp * t + st.amp * 0.3 * t * t;
      pts.push([x, Math.min(y, b.y1 - 2)]);
    }
    const tc = pick(o.twig ?? J.yanagiTwig, 0.2 + st.z * 0.5);
    for (let j = 1; j < pts.length; j++) line(pts[j - 1][0], pts[j - 1][1], pts[j][0], pts[j][1], tc, 1);
    if (o.bare) { if (st.z > 0.5) for (let j = 1; j < pts.length; j += 2) put(Math.floor(pts[j][0]) + 1, Math.floor(pts[j][1]), pick(o.twig ?? J.yanagiTwig, 0.85)); continue; }
    for (let j = 2; j < pts.length - 1; j += 2) {
      const [x, y] = pts[j], t = j / pts.length, side = j % 4 ? 1 : -1;
      const ang = Math.PI / 2 + side * range(0.35, 0.75);
      const len = range(13, 19) * (1 - t * 0.25);
      leaf({ x, y, ang, len, wid: len * 0.28, shape: lance, ramp: rp, tone: 0.18 + st.z * 0.62 + (side > 0 ? 0.06 : 0), vein: false });
      if (o.catkin && hash1(j, st.x0) < 0.08) { for (let q = 0; q < 6; q++) put(Math.floor(x) - 1, Math.floor(y) + q, pick(J.yanagiAutumn, 0.75 + (q % 2) * 0.15)); }
    }
  }
  clip = { x0: 0, y0: 0, x1: W, y1: H };
}
seed = 2501; willow(36, J.yanagi);
seed = 2501; willow(37, J.yanagiAutumn);
seed = 2501; willow(38, J.yanagiFresh, { catkin: true });
seed = 2501; willow(39, J.yanagi, { bare: true });

// ------------------------------------------------------------------ bleed colour into the transparent texels (clean mips)
function bleed() {
for (let pass = 0; pass < 6; pass++) {
  const src = img.slice();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = (y * W + x) * 4;
    if (src[k + 3] > 0 || (pass > 0 && src[k] + src[k + 1] + src[k + 2] > 0)) continue;
    let r = 0, g = 0, bl = 0, n = 0;
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const xx = x + ox, yy = y + oy;
      if (xx < 0 || yy < 0 || xx >= W || yy >= H || Math.floor(xx / CELL) !== Math.floor(x / CELL) || Math.floor(yy / CELL) !== Math.floor(y / CELL)) continue;
      const q = (yy * W + xx) * 4;
      if (src[q + 3] === 0 && src[q] + src[q + 1] + src[q + 2] === 0) continue;
      r += src[q]; g += src[q + 1]; bl += src[q + 2]; n++;
    }
    if (n) { img[k] = r / n; img[k + 1] = g / n; img[k + 2] = bl / n; }
  }
}
}
bleed();

// ------------------------------------------------------------------ PNG out
function png(w, h, rgba) {
  const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; Buffer.from(rgba.buffer, y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
writeFileSync(process.argv[2] ?? 'leaves.png', png(W, H, img));
console.log('wrote', process.argv[2] ?? 'leaves.png');

// the black pine's 2x sheet: one 512 px column, rows summer / autumn / spring / winter (as the atlas's rows 4-7)
if (process.argv[3]) {
  CELL = 512; W = 512; H = 2048; img = new Uint8ClampedArray(W * H * 4); clip = { x0: 0, y0: 0, x1: W, y1: H };
  const box = (r) => ({ x0: 2, y0: r * CELL + 2, x1: CELL - 2, y1: (r + 1) * CELL - 2, cx: CELL / 2, cy: r * CELL + CELL / 2 });
  seed = 2401; kuromatsu(null, J.kuro, { box: box(0), sc: 2 });
  seed = 2401; kuromatsu(null, J.kuroOld, { box: box(1), sc: 2 });
  seed = 2401; kuromatsu(null, J.kuro, { box: box(2), sc: 2, tip: candles(2) });
  seed = 2401; kuromatsu(null, J.kuroDeep, { box: box(3), sc: 2 });
  bleed();
  writeFileSync(process.argv[3], png(W, H, img));
  console.log('wrote', process.argv[3]);
}
