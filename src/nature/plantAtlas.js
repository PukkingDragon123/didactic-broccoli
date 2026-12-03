// The parts atlas of the nature kit's 3D plants (src/nature/plants.js), hand-pixelled in code like the grass atlas
// (src/nature/grassAtlas.js, whose cards these plants replace near the camera): 512 x 512 px, nearest-filtered, short
// hue-shifted ramps (dark base, bright tip, a shaded edge), a darker rim on every shape, no smoothing, no gradients.
//   - tall strips, 32 x 256 px each (blades, stems and heads, root at the bottom): cattail, reed and grass blades, the
//     stems, the cattail's velvet head and pollen spike (wrapped round a six-sided head), the reed's plume, the
//     foxtail's bristly head, dandelion and lance leaves
//   - small cells, 32 x 32 px (petals and leaflets, base at the bottom): ray florets, rounded petals, henbit hoods, the
//     speedwell's face, clover balls, shepherd's-purse flowers and pods, flower centres, berries, round, trefoil, heart
//     and violet leaves, sepals
//   paintPlantAtlas() -> { w, h, d: RGBA bytes, rows top-down };  PA: part name -> [u0, v0, u1, v1] (v up)
export const PW = 512, PH = 512;
const TW = 32, TH = 256, SC = 32;

const T = { catLeaf: 0, reedLeaf: 1, blade: 2, stem: 3, catStem: 4, reedStem: 5, catHead: 6, plume: 7, foxHead: 8, danLeaf: 9, lance: 10, catSpike: 11 };
const S = {
  rayW: 0, rayY: 1, blue: 2, purple: 3, yellow: 4, pink: 5, speed: 6, clover: 7, purse: 8, centre: 9, berry: 10,
  round: 11, clovLeaf: 12, heart: 13, violLeaf: 14, pod: 15, danCentre: 16, sepal: 17, blueLow: 18, fleaCentre: 19,
};

/** UV rects (v up), with a half-texel inset so nearest sampling never bleeds into the next cell */
export const PA = {};
for (const [k, i] of Object.entries(T)) PA[k] = rect(i * TW, 0, TW, k === 'catHead' ? 96 : k === 'foxHead' ? 96 : k === 'plume' ? 128 : k === 'danLeaf' || k === 'lance' ? 128 : k === 'catSpike' ? 64 : TH);
for (const [k, i] of Object.entries(S)) PA[k] = rect((i % 16) * SC, TH + Math.floor(i / 16) * SC, SC, SC);
function rect(x, y, w, h) { return [(x + 0.5) / PW, 1 - (y + h - 0.5) / PH, (x + w - 0.5) / PW, 1 - (y + 0.5) / PH]; }

function rng(seed) {
  let s = seed >>> 0 || 1;
  const r = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  return r;
}
const mul = (c, f) => {
  const r = Math.min(255, Math.round(((c >> 16) & 255) * f)), g = Math.min(255, Math.round(((c >> 8) & 255) * f)), b = Math.min(255, Math.round((c & 255) * f));
  return (r << 16) | (g << 8) | b;
};
const pickR = (ramp, t) => ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(t * ramp.length)))];

export function paintPlantAtlas() {
  const d = new Uint8ClampedArray(PW * PH * 4), R = rng(4242);
  const set = (x, y, c) => { if (x < 0 || y < 0 || x >= PW || y >= PH) return; const i = (y * PW + x) * 4; d[i] = (c >> 16) & 255; d[i + 1] = (c >> 8) & 255; d[i + 2] = c & 255; d[i + 3] = 255; };
  const has = (x, y) => x >= 0 && y >= 0 && x < PW && y < PH && d[(y * PW + x) * 4 + 3] > 0;
  /** paint a cell: fn(u, v, px, py) -> colour | null; u 0..1 across, v 0..1 from the bottom (root) up; then a rim */
  const cell = (x0, y0, w, h, fn, rim = 0.72) => {
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const c = fn((px + 0.5) / w, 1 - (py + 0.5) / h, px, h - 1 - py);
      if (c != null) set(x0 + px, y0 + py, c);
    }
    if (!rim) return;
    const edge = [];
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const x = x0 + px, y = y0 + py;
      if (!has(x, y)) continue;
      const out = (xx, yy) => xx < x0 || yy < y0 || xx >= x0 + w || yy >= y0 + h || !has(xx, yy);
      if (out(x - 1, y) || out(x + 1, y) || out(x, y - 1) || out(x, y + 1)) edge.push([x, y]);
    }
    for (const [x, y] of edge) { const i = (y * PW + x) * 4; d[i] *= rim; d[i + 1] *= rim; d[i + 2] *= rim; }
  };
  const tall = (i, h, fn, rim) => cell(i * TW, 0, TW, h ?? TH, fn, rim);
  const small = (i, fn, rim) => cell((i % 16) * SC, TH + Math.floor(i / 16) * SC, SC, SC, fn, rim);

  // ramps (base -> tip)
  const CAT = [0x2a3a1c, 0x34482a, 0x415a2e, 0x4e6a34, 0x5e7a3a, 0x728a44, 0x8c9a52];
  const REED = [0x24402e, 0x2e4e34, 0x3a5e3c, 0x487046, 0x58824e, 0x6c9258, 0x86a466];
  const LAWN = [0x26401e, 0x2f5222, 0x3a6428, 0x4a7a2e, 0x5c8c34, 0x74a03c, 0x92b44c];
  const STEM = [0x2c4a22, 0x365a28, 0x42682e, 0x4e7634, 0x5a823a];
  const LEAF = [0x1e3a1a, 0x2a4c20, 0x365e28, 0x447030, 0x56823a, 0x6a9446];

  // ---- blades: a strap tapering to the tip, a midrib, one shaded edge, the tip drying
  const blade = (i, ramp, wRoot, wMid, dry) => tall(i, TH, (u, v, px) => {
    const w = (v < 0.5 ? wRoot + (wMid - wRoot) * (v / 0.5) : wMid * (1 - (v - 0.5) / 0.5) ** 0.8) / TW;
    const du = Math.abs(u - 0.5);
    if (du > w / 2 || v > 0.985) return null;
    const side = u < 0.5 ? 0.86 : 1.06;
    let c = pickR(ramp, 0.12 + v * 0.8);
    if (du < 0.6 / TW) c = mul(c, 1.14); // the midrib
    if (v > 1 - dry && ((px * 7 + Math.floor(v * 200)) % 5) !== 0) c = mul(0xb09a5a, 0.8 + 0.25 * v);
    return mul(c, side);
  }, 0.78);
  blade(T.catLeaf, CAT, 9, 11, 0.07);
  blade(T.reedLeaf, REED, 7, 13, 0.05);
  blade(T.blade, LAWN, 6, 5, 0.04);

  // ---- stems: a round stalk (lit edge, shaded edge), nodes
  const stem = (i, ramp, wPx, nodeEvery, nodeC) => tall(i, TH, (u, v, px, py) => {
    const du = (u - 0.5) * TW;
    if (Math.abs(du) > wPx / 2) return null;
    let c = pickR(ramp, 0.2 + v * 0.7);
    c = mul(c, du < -wPx / 4 ? 0.82 : du > wPx / 4 ? 1.12 : 1);
    if (nodeEvery && py % nodeEvery < 2 && py > 8) c = nodeC;
    return c;
  }, 0.85);
  stem(T.stem, STEM, 4, 0, 0);
  stem(T.catStem, [0x3a4a26, 0x46582c, 0x526632, 0x5e7238], 6, 0, 0);
  stem(T.reedStem, [0x4a5a30, 0x5a6a38, 0x6c7a42, 0x80884e], 6, 44, 0x8a7a48);

  // ---- the cattail's head: dense brown velvet (wrapped round six sides), fine pale flecks, darker at both ends
  tall(T.catHead, 96, (u, v) => {
    if (v < 0.04 || v > 0.97) return null;
    const end = Math.min(v - 0.04, 0.97 - v);
    let c = [0x3e2414, 0x4e2e18, 0x5e3a1e, 0x6c4424][Math.floor(R() * 4)];
    if (end < 0.06) c = mul(c, 0.75);
    if (R() < 0.05) c = 0x8a6438;
    return mul(c, u < 0.2 || u > 0.8 ? 0.85 : 1);
  }, 0);
  // the pollen spike above it
  tall(T.catSpike, 64, (u, v) => {
    const du = Math.abs(u - 0.5) * TW, w = 2.5 * (1 - v * 0.6);
    if (du > w || v > 0.96) return null;
    return R() < 0.3 ? 0xc8b064 : R() < 0.5 ? 0xa89050 : 0x8a7440;
  }, 0.8);

  // ---- the reed's plume: a drooping panicle of fine purple-brown spikelets, silvery at the tips
  tall(T.plume, 128, (u, v, px, py) => {
    // a central axis drooping to one side, with branches out of it
    const ax = 0.5 + (1 - v) * (1 - v) * 0.0 + Math.sin(v * 3) * 0.04;
    const spread = 0.42 * Math.sin(Math.min(1, v * 1.3) * Math.PI) ** 0.8;
    const du = u - ax;
    if (Math.abs(du) > spread || v < 0.04) return null;
    const br = (py + Math.floor(Math.abs(du) * 60)) % 4;
    if (br > 1 && Math.abs(du) > 0.05) return null;
    if (R() < 0.18) return null;
    const t = Math.abs(du) / Math.max(0.01, spread);
    return t > 0.75 ? (R() < 0.5 ? 0xd6ccc0 : 0xb4a6a0) : [0x5a3a46, 0x6e4a50, 0x84605a, 0x98766a][Math.floor(R() * 4)];
  }, 0);

  // ---- the foxtail's head: a fuzzy cylinder of spikelets with long bristles, green going gold
  tall(T.foxHead, 96, (u, v, px) => {
    const core = 0.2 * Math.sin(Math.min(1, v * 1.15) * Math.PI) ** 0.6, du = Math.abs(u - 0.5);
    if (v < 0.03 || v > 0.98) return null;
    if (du < core) return [0x6a8a3a, 0x7c9a42, 0x90aa4c, 0xa6b85a][Math.floor(R() * 4)];
    // bristles: thin diagonal hairs out of the core
    if (du < core + 0.2 && ((px + Math.floor(v * 96)) % 3 === 0) && R() < 0.55) return R() < 0.5 ? 0xb8c06a : 0x98a85a;
    return null;
  }, 0);

  // ---- dandelion leaf: deeply toothed lobes pointing back toward the root, pale midrib
  tall(T.danLeaf, 128, (u, v) => {
    if (v > 0.98) return null;
    const lobe = (v * 6) % 1, w = (0.12 + 0.3 * Math.sin(v * Math.PI) ** 0.7) * (0.55 + 0.45 * lobe);
    const du = Math.abs(u - 0.5);
    if (du > w) return null;
    if (du < 0.025) return 0x8aa864;
    return mul(pickR(LEAF, 0.25 + v * 0.65), u < 0.5 ? 0.88 : 1.05);
  });
  // ---- lance leaf: narrow, pointed both ends, faint veins
  tall(T.lance, 128, (u, v, px, py) => {
    const w = 0.33 * Math.sin(Math.min(1, v) * Math.PI) ** 0.75, du = Math.abs(u - 0.5);
    if (du > w || v > 0.99) return null;
    let c = pickR(LEAF, 0.3 + v * 0.6);
    if (du < 0.02) c = mul(c, 1.18);
    else if ((py + Math.floor(du * 40)) % 9 === 0) c = mul(c, 1.1);
    return mul(c, u < 0.5 ? 0.88 : 1.05);
  });

  // ---- petals and leaflets (32 x 32, base at the bottom centre)
  /** a petal outline: half-width at height v (0 base .. 1 tip) */
  const petal = (i, halfW, ramp, o = {}) => small(i, (u, v, px, py) => {
    const w = halfW(v), du = Math.abs(u - 0.5);
    if (du > w || v > (o.top ?? 0.97)) return null;
    let c = pickR(ramp, 0.15 + v * 0.8);
    if (o.vein && du < 0.03 && v < 0.7) c = mul(c, o.vein);
    if (o.eye && v < o.eye) c = o.eyeC;
    if (o.notch && v > 0.9 && du < 0.06) return null;
    return mul(c, u < 0.5 ? 0.92 : 1.04);
  });
  const ray = (v) => 0.07 + 0.05 * Math.sin(v * Math.PI);
  const strap = (v) => 0.1 + 0.05 * v;
  const round = (v) => 0.42 * Math.sqrt(Math.max(0, Math.sin(Math.min(1, v * 1.05) * Math.PI * 0.92))) * (0.4 + 0.6 * v);
  petal(S.rayW, ray, [0xc8c0cc, 0xe0dce4, 0xf2f0f4, 0xfcfafc, 0xf8e8f0]);
  petal(S.rayY, strap, [0xc08a10, 0xd8a018, 0xecb824, 0xf8cc34, 0xffdc4a], { notch: true });
  petal(S.blue, round, [0x1c3c9c, 0x2850c0, 0x3a66d8, 0x4c7ae8, 0x6a94f2], { vein: 0.85 });
  petal(S.purple, round, [0x3a1e6a, 0x4c2884, 0x60349c, 0x7442b2, 0x8a58c4], { vein: 0.7, eye: 0.22, eyeC: 0xe8e0f0 });
  petal(S.yellow, round, [0xc49010, 0xdca418, 0xf0bc22, 0xfccc30, 0xffe060], { vein: 0.92 });
  petal(S.blueLow, round, [0xb8c4dc, 0xd0d8e8, 0xe4eaf2, 0xf2f4f8, 0xfcfcfc]);
  // henbit: a pink-purple hood on a tube, dark spots on the lip
  small(S.pink, (u, v) => {
    const du = Math.abs(u - 0.5);
    if (v < 0.55) return du < 0.08 ? (v < 0.2 ? 0x9a4a7a : 0xc86aa0) : null;
    const w = 0.08 + 0.26 * Math.sin((v - 0.55) / 0.45 * Math.PI) ** 0.6;
    if (du > w || v > 0.97) return null;
    if (v < 0.7 && du < 0.12 && R() < 0.3) return 0x6a2a5a;
    return u < 0.5 ? 0xb85a92 : 0xd47ab0;
  });
  // speedwell: a tiny four-petalled sky-blue face with dark stripes and a white eye
  small(S.speed, (u, v) => {
    const x = (u - 0.5) * 2, y = (v - 0.5) * 2, r = Math.hypot(x, y), a = Math.atan2(y, x);
    const pr = 0.62 + 0.3 * Math.cos(a * 4) ** 2;
    if (r > pr) return null;
    if (r < 0.16) return 0xf4f4f0;
    if ((Math.round(a * 8) % 2 === 0) && r < 0.7 && r > 0.25) return 0x2a4ca0;
    return r > pr - 0.1 ? 0x4a78d0 : 0x6a98e6;
  });
  // clover: a ball of white florets, pinkish and drooping brown at the base
  small(S.clover, (u, v) => {
    const x = (u - 0.5) * 2, y = (v - 0.52) * 2.1;
    if (x * x + y * y > 0.9) return null;
    if (R() < 0.2) return null;
    return v < 0.3 ? (R() < 0.5 ? 0xb89a86 : 0xd8c0b0) : R() < 0.25 ? 0xf0d8e0 : R() < 0.5 ? 0xe4e4dc : 0xfafaf4;
  }, 0.88);
  // shepherd's purse: a raceme of tiny four-petalled white flowers
  small(S.purse, (u, v, px, py) => {
    const x = (u - 0.5) * 2, y = (v - 0.6) * 2.4;
    if (x * x + y * y > 0.8 || v < 0.12) return null;
    if ((px + py) % 3 === 0) return null;
    return R() < 0.3 ? 0xc8d0b8 : 0xf6f6f0;
  }, 0.85);
  // flower centres: round, stippled
  const disc = (i, ramp, r0 = 0.42) => small(i, (u, v) => {
    const x = (u - 0.5) * 2, y = (v - 0.5) * 2, r = Math.hypot(x, y);
    if (r > r0 * 2) return null;
    return ramp[Math.min(ramp.length - 1, Math.floor((1 - r / (r0 * 2)) * ramp.length * 0.7 + R() * 1.2))];
  }, 0.8);
  disc(S.centre, [0xb07a10, 0xd49c18, 0xecb828, 0xfad040]);
  disc(S.danCentre, [0xc07400, 0xdc9010, 0xf0a818, 0xffc030]);
  disc(S.fleaCentre, [0xc49a18, 0xe0b828, 0xf4d040], 0.3);
  // a wild strawberry: red, pitted with yellow seeds
  small(S.berry, (u, v, px, py) => {
    const x = (u - 0.5) * 2, y = (v - 0.48) * 2, r = Math.hypot(x, y);
    if (r > 0.62) return null;
    if ((px * 3 + py * 5) % 7 === 0) return 0xf0d060;
    return r > 0.45 ? 0xa81a1a : x < -0.15 ? 0xd02828 : 0xe84040;
  });
  // leaves: round scalloped, clover leaflet with its pale chevron, a heart leaflet, the violet's heart leaf, a pod
  small(S.round, (u, v) => {
    const x = (u - 0.5) * 2, y = (v - 0.48) * 2, r = Math.hypot(x, y), a = Math.atan2(y, x);
    if (r > 0.82 + 0.08 * Math.cos(a * 9)) return null;
    if (Math.abs(x) < 0.05 && y < 0.6) return 0x6c9a48;
    return mul(pickR(LEAF, 0.35 + v * 0.55), x < 0 ? 0.9 : 1.05);
  });
  small(S.clovLeaf, (u, v) => {
    const x = (u - 0.5) * 2, y = (v - 0.5) * 2;
    if ((x / 0.62) ** 2 + (y / 0.95) ** 2 > 1) return null;
    if (Math.abs(Math.abs(x) * 0.9 - (y + 0.1) * 0.5) < 0.07 && y > -0.2 && y < 0.5) return 0xb8d4a0;
    return mul(pickR(LAWN, 0.3 + v * 0.6), x < 0 ? 0.9 : 1.05);
  });
  small(S.heart, (u, v) => {
    const x = (u - 0.5) * 2, y = (v - 0.5) * 2;
    // a heart, point at the base: two lobes at the top
    const lobe = Math.min(Math.hypot(x + 0.38, y - 0.35), Math.hypot(x - 0.38, y - 0.35));
    if (!(lobe < 0.48 || (y < 0.4 && Math.abs(x) < 0.8 * (y + 0.9) / 1.3))) return null;
    if (y < -0.9) return null;
    return mul(pickR([0x3a6a2a, 0x4a7c30, 0x5a8e38, 0x6ea042], 0.3 + v * 0.6), x < 0 ? 0.9 : 1.05);
  });
  small(S.violLeaf, (u, v, px, py) => {
    const x = (u - 0.5) * 2, y = (v - 0.45) * 2;
    const w = 0.85 * Math.sqrt(Math.max(0, 1 - ((y - 0.05) / 0.95) ** 2)) * (y > 0.3 ? 1 - (y - 0.3) * 0.6 : 1);
    if (Math.abs(x) > w || y < -0.9) return null;
    if (y < -0.55 && Math.abs(x) < 0.25) return null; // (the heart's notch at the stalk)
    if ((px + py * 2) % 7 === 0 && Math.abs(x) < w - 0.15) return 0x6a9050;
    return mul(pickR(LEAF, 0.3 + v * 0.55), x < 0 ? 0.9 : 1.05);
  });
  small(S.pod, (u, v) => {
    const x = (u - 0.5) * 2, y = (v - 0.4) * 2;
    if (y < -0.7 || y > 0.8) return null;
    const w = 0.15 + (y + 0.7) * 0.45;
    if (Math.abs(x) > w || (y > 0.6 && Math.abs(x) < 0.12)) return null;
    return x < 0 ? 0x6a8e3a : 0x84a64a;
  });
  small(S.sepal, (u, v) => {
    const x = (u - 0.5) * 2, y = (v - 0.5) * 2, r = Math.hypot(x, y), a = Math.atan2(y, x);
    if (r > 0.35 + 0.5 * Math.abs(Math.cos(a * 2.5)) ** 3) return null;
    return r < 0.3 ? 0x3e6a2a : 0x527e34;
  });
  return { w: PW, h: PH, d };
}
