// The seals on a sealed capsule (opened in your hands: src/game/ritual.js):
//   the tape   a printed paper strip round the seam (on the smooth lowpix capsule a ring of short quads; on the voxel
//              fallback it follows the voxel steps exactly), its free end tucked under the seal; it peels away edge by
//              edge with a flap standing out
//   the seal   a paper sticker (a red hanko ring with 封) across the seam on the front, or a red wax seal on ultra and
//              secret capsules; it cracks in stages and comes off
// dressSeals(cap, data) adds them to a capsule from makeCapsule (Capsule.js) once; data.seal (steps done) leaves off
// whatever was already opened. Textures are hand-pixelled here at 0.5 mm a texel, nearest filtered.
import * as THREE from 'three';
import { maskPx, textWPx } from '../gfx/pixelSans.js';
import { SERIES_BY_ID } from '../data/series/index.js';
import { activeLogo, logoCanvas } from '../logo/logo.js'; // (your own logo and name print on the seal and tape)

const TAPE_H = 2; // voxels tall, centred on the seam: exactly the two rows either side of it (they share one outline)
const LIFT = 0.07; // voxels off the shell

// ------------------------------------------------------------------ the tape's path: the voxel outline at the seam
const pathCache = new Map();
function seamEdges(N) {
  if (pathCache.has(N)) return pathCache.get(N);
  const R = N / 2, rr = (R + 0.15) ** 2;
  const filled = (x, z) => x >= -R && x < R && z >= -R && z < R && (x + 0.5) ** 2 + 0.25 + (z + 0.5) ** 2 <= rr;
  const edges = [];
  for (let x = -R; x < R; x++) for (let z = -R; z < R; z++) {
    if (!filled(x, z)) continue;
    // each open side is an edge [a, b] (x, z in voxels), offset outward a touch and stretched to close the corners
    if (!filled(x + 1, z)) edges.push([[x + 1 + LIFT, z - LIFT], [x + 1 + LIFT, z + 1 + LIFT]]);
    if (!filled(x - 1, z)) edges.push([[x - LIFT, z - LIFT], [x - LIFT, z + 1 + LIFT]]);
    if (!filled(x, z + 1)) edges.push([[x - LIFT, z + 1 + LIFT], [x + 1 + LIFT, z + 1 + LIFT]]);
    if (!filled(x, z - 1)) edges.push([[x - LIFT, z - LIFT], [x + 1 + LIFT, z - LIFT]]);
  }
  pathCache.set(N, finishEdges(edges));
  return pathCache.get(N);
}
/** The smooth capsule's seam (src/game/Capsule.js lowpix halves): a ring of M edges at radius R (in voxel units). */
function roundEdges(R, M = 40) {
  const key = 'r' + R + '|' + M;
  if (pathCache.has(key)) return pathCache.get(key);
  const edges = [];
  for (let i = 0; i < M; i++) {
    const a0 = (i / M) * Math.PI * 2, a1 = ((i + 1) / M) * Math.PI * 2;
    edges.push([[Math.sin(a0) * R, Math.cos(a0) * R], [Math.sin(a1) * R, Math.cos(a1) * R]]);
  }
  pathCache.set(key, finishEdges(edges));
  return pathCache.get(key);
}
function finishEdges(edges) {
  // in peeling order: from the front (+z, under the seal) round the way the capsule turns as you peel
  const rel = (e) => { const mx = (e[0][0] + e[1][0]) / 2, mz = (e[0][1] + e[1][1]) / 2; let a = -Math.atan2(mx, mz); if (a < 0) a += Math.PI * 2; return a; };
  edges.sort((p, q) => rel(p) - rel(q));
  // each edge runs in the peeling direction (so the flap hinges on its start)
  for (const e of edges) {
    const mx = (e[0][0] + e[1][0]) / 2, mz = (e[0][1] + e[1][1]) / 2;
    // position (sin θ, cos θ): θ grows along (z, -x); peeling runs the other way, along (-z, x)
    const t = [e[1][0] - e[0][0], e[1][1] - e[0][1]], dir = [-mz, mx];
    if (t[0] * dir[0] + t[1] * dir[1] < 0) e.reverse();
    // its outward normal
    const nl = Math.hypot(t[0], t[1]) || 1;
    let n = [t[1] / nl, -t[0] / nl];
    if (n[0] * mx + n[1] * mz < 0) n = [-n[0], -n[1]];
    e.n = n;
  }
  return edges;
}

// ------------------------------------------------------------------ textures
const texCache = new Map();
function canvasTex(key, w, h, paint) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  paint(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapNearestFilter; t.generateMipmaps = true;
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  texCache.set(key, t);
  return t;
}
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
let seed = 7;
const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

/** The tape: cream paper tape, the series colour in two rules, SEALED · 封 printed along it in red ink. */
function tapeTex(seriesId, len) {
  const col = SERIES_BY_ID[seriesId]?.capsule?.colors?.[0] ?? 0xff6f91;
  const W = Math.max(64, Math.round(len)), H = 12, L = activeLogo(), word = (L.named ? L.en : 'SEALED').slice(0, 16);
  return canvasTex(`tape|${seriesId}|${W}|${word}`, W, H, (g) => {
    seed = 11;
    g.fillStyle = '#f1e9d6'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < W * 2; i++) { g.fillStyle = rnd() < 0.5 ? '#e6dcc4' : '#f8f2e4'; g.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * H), 1, 1); } // paper fibre
    g.fillStyle = hex(col); g.fillRect(0, 1, W, 1); g.fillRect(0, H - 2, W, 1);
    g.fillStyle = 'rgba(40,24,20,.35)'; g.fillRect(0, 0, W, 1); g.fillRect(0, H - 1, W, 1); // the cut edges
    const ww = textWPx(word) + 9;
    g.fillStyle = '#b8282c';
    // (the tape's u runs the way it peels, against the reading direction: the print is laid down mirrored)
    for (let x = 3; x + ww < W; x += ww + 6) {
      for (const [i, j] of maskPx(word)) g.fillRect(W - 1 - (x + i), 3 + j - 1, 1, 1);
      // a little diamond between the words
      const dx = W - 1 - (x + ww + 1); g.fillRect(dx - 1, 4, 1, 1); g.fillRect(dx - 2, 5, 3, 1); g.fillRect(dx - 1, 6, 1, 1);
    }
  });
}

/** The seal, in 4 stages (0 whole .. 3 split along the seam): a paper sticker or a wax seal. */
function sealTex(kind, stage) {
  const W = 28, H = 34, L = activeLogo();
  return canvasTex(`seal|${kind}|${stage}|${L.custom ? L.rev : 0}`, W, H, (g) => {
    seed = 3;
    const wax = kind === 'wax';
    if (wax) {
      // a blob of red wax: a round with a lumpy rim, a pressed ring and the character in it
      const cx = 13.5, cy = 16.5;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const d = Math.hypot(x - cx, (y - cy) * 0.95) + Math.sin(Math.atan2(y - cy, x - cx) * 7) * 0.7;
        if (d > 12.5) continue;
        g.fillStyle = d > 11.4 ? '#7a1016' : d > 10 ? '#c02a2c' : (x + y) % 7 === 0 ? '#c8383a' : '#a81c22';
        g.fillRect(x, y, 1, 1);
      }
      ring(g, cx, cy, 8.2, '#781018'); ring(g, cx, cy, 7.2, '#d84a44');
      glyph(g, '封', 6, 9, '#74101a');
      g.fillStyle = '#ff9a8c'; g.fillRect(7, 7, 2, 1); g.fillRect(6, 8, 1, 2); // a hard highlight
    } else {
      // a cream sticker with clipped corners, an ink rule, a red hanko ring with 封
      g.fillStyle = '#2a1e1c'; g.fillRect(1, 0, W - 2, H); g.fillRect(0, 1, W, H - 2);
      g.fillStyle = '#f4ecd8'; g.fillRect(1, 1, W - 2, H - 2);
      for (let i = 0; i < 70; i++) { g.fillStyle = rnd() < 0.5 ? '#e4d8bc' : '#fbf6ea'; g.fillRect(1 + Math.floor(rnd() * (W - 2)), 1 + Math.floor(rnd() * (H - 2)), 1, 1); }
      g.fillStyle = '#c9b48c'; g.fillRect(2, 2, W - 4, 1); g.fillRect(2, H - 3, W - 4, 1);
      if (L.custom) g.drawImage(logoCanvas(L, 1, 22), 3, 6); // your shop's logo
      else { ring(g, 13.5, 16.5, 10.5, '#c0282c'); ring(g, 13.5, 16.5, 9.5, '#c0282c'); glyph(g, '封', 6, 9, '#c0282c'); }
    }
    // the cracks across the seam (row 16-17), more each stage
    if (stage > 0) {
      const ink = wax ? '#3a060a' : '#2a1e1c';
      const pts = [[0, 17], [4, 16], [7, 18], [11, 16], [14, 17], [18, 15], [21, 17], [24, 16], [28, 17]];
      const upTo = stage === 1 ? 4 : stage === 2 ? 7 : pts.length - 1;
      g.fillStyle = ink;
      for (let k = 0; k < upTo; k++) {
        const [x0, y0] = pts[k], [x1, y1] = pts[k + 1];
        for (let s = 0; s <= 8; s++) g.fillRect(Math.round(x0 + (x1 - x0) * s / 8), Math.round(y0 + (y1 - y0) * s / 8), 1, 1);
      }
      if (stage >= 2) { g.fillRect(7, 19, 1, 2); g.fillRect(14, 14, 1, 2); g.fillRect(20, 18, 1, 2); } // branches
      if (stage >= 3) { g.clearRect(0, 16, W, 1); for (let x = 0; x < W; x += 3) g.clearRect(x, 17, 2, 1); } // split open
    }
  });
}
function ring(g, cx, cy, r, c) {
  g.fillStyle = c;
  const n = Math.round(r * 7);
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; g.fillRect(Math.round(cx + Math.cos(a) * r - 0.5), Math.round(cy + Math.sin(a) * r - 0.5), 1, 1); }
}
/** One DotGothic16 character as hard texels. */
function glyph(g, ch, x, y, col) {
  const t = document.createElement('canvas'); t.width = t.height = 18;
  const tg = t.getContext('2d', { willReadFrequently: true });
  tg.font = '16px "DotGothic16"'; tg.textBaseline = 'top'; tg.fillStyle = '#000'; tg.fillText(ch, 0, 0);
  const d = tg.getImageData(0, 0, 18, 18).data;
  g.fillStyle = col;
  for (let j = 0; j < 18; j++) for (let i = 0; i < 18; i++) if (d[(j * 18 + i) * 4 + 3] > 110) g.fillRect(x + i, y + j, 1, 1);
}

// ------------------------------------------------------------------ the seal's shape
/**
 * A sticker sw x sh (metres) centred on the front of the shell at the seam, following the voxel steps: a flat quad on
 * each block face it covers, and the risers between them. u runs across, v up, as on the texture.
 */
function stickerGeo(N, vs, sw, sh, lift) {
  const R = N / 2;
  const front = (i, j) => { for (let z = R - 1; z >= -R; z--) if ((i + 0.5) ** 2 + (j + 0.5) ** 2 + (z + 0.5) ** 2 <= (R + 0.15) ** 2) return (z + 1) * vs + lift; return lift; };
  const xa = -sw / 2, xb = sw / 2, ya = -sh / 2, yb = sh / 2;
  const cuts = (a, b) => { const out = [a]; for (let k = Math.ceil(a / vs); k * vs < b; k++) if (k * vs > a) out.push(k * vs); out.push(b); return out; };
  const X = cuts(xa, xb), Y = cuts(ya, yb);
  const pos = [], uv = [], nrm = [];
  const U = (x) => (x - xa) / sw, V = (y) => (y - ya) / sh;
  const quad = (p, n, t) => { for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...p[k]); uv.push(...t[k]); nrm.push(...n); } };
  const Z = [];
  for (let a = 0; a < X.length - 1; a++) {
    Z.push([]);
    for (let b = 0; b < Y.length - 1; b++) {
      const i = Math.floor((X[a] + X[a + 1]) / 2 / vs), j = Math.floor((Y[b] + Y[b + 1]) / 2 / vs), z = front(i, j);
      Z[a].push(z);
      quad([[X[a], Y[b], z], [X[a + 1], Y[b], z], [X[a + 1], Y[b + 1], z], [X[a], Y[b + 1], z]], [0, 0, 1], [[U(X[a]), V(Y[b])], [U(X[a + 1]), V(Y[b])], [U(X[a + 1]), V(Y[b + 1])], [U(X[a]), V(Y[b + 1])]]);
    }
  }
  // risers where the sticker steps down over a block's edge
  for (let a = 0; a < X.length - 1; a++) for (let b = 0; b < Y.length - 1; b++) {
    const z = Z[a][b];
    if (a + 1 < X.length - 1 && Z[a + 1][b] !== z) {
      const x = X[a + 1], z2 = Z[a + 1][b], u = U(x);
      quad([[x, Y[b], z], [x, Y[b], z2], [x, Y[b + 1], z2], [x, Y[b + 1], z]], [z > z2 ? 1 : -1, 0, 0], [[u, V(Y[b])], [u, V(Y[b])], [u, V(Y[b + 1])], [u, V(Y[b + 1])]]);
    }
    if (b + 1 < Y.length - 1 && Z[a][b + 1] !== z) {
      const y = Y[b + 1], z2 = Z[a][b + 1], v = V(y);
      quad([[X[a], y, z], [X[a + 1], y, z], [X[a + 1], y, z2], [X[a], y, z2]], [0, z > z2 ? 1 : -1, 0], [[U(X[a]), v], [U(X[a + 1]), v], [U(X[a + 1]), v], [U(X[a]), v]]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** A sticker sw x sh (metres) laid on a sphere of radius R round the front (+z) at the seam: a grid bent onto it. */
function sphereStickerGeo(R, sw, sh, n = 8) {
  const pos = [], uv = [], nrm = [], idx = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const u = i / n, v = j / n;
    // arc lengths across the surface -> angles
    const ax = (u - 0.5) * sw / R, ay = (v - 0.5) * sh / R;
    const x = Math.sin(ax) * Math.cos(ay) * R, y = Math.sin(ay) * R, z = Math.cos(ax) * Math.cos(ay) * R;
    pos.push(x, y, z); uv.push(u, v); nrm.push(x / R, y / R, z / R);
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * (n + 1) + i;
    idx.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// ------------------------------------------------------------------ the parts
const mat = (map) => new THREE.MeshStandardMaterial({ map, roughness: 0.85, metalness: 0, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

/** Which seal a capsule has. */
export const sealKind = (data) => (data?.rarity === 'ultra' || data?.rarity === 'secret' ? 'wax' : 'sticker');

/**
 * Add the tape and the seal to a capsule (once). cap.seals = { tape, flap, seal, setPeel(p), setCrack(p), edges }.
 * stepsDone: 0 everything on, 1 the seal is off, 2 the tape is off too.
 */
export function dressSeals(cap, data, stepsDone = data?.seal || 0) {
  if (cap.seals || !cap.group || !cap.paper) return cap.seals; // (hi-res capsules with their contents only)
  const N = cap.N || 20;
  const vs = (2 * cap.r) / N;
  const edges = cap.lowpix ? roundEdges(N / 2 * 1.014) : seamEdges(N);
  // the tape: one outward quad an edge, u running along it
  let total = 0;
  const lens = edges.map((e) => { const l = Math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1]); total += l; return l; });
  const pos = [], uv = [], nrm = [];
  const y0 = -TAPE_H / 2 * vs, y1 = TAPE_H / 2 * vs;
  let acc = 0;
  edges.forEach((e, i) => {
    const [a, b] = e, u0 = acc / total, u1 = (acc + lens[i]) / total;
    acc += lens[i];
    const ax = a[0] * vs, az = a[1] * vs, bx = b[0] * vs, bz = b[1] * vs;
    const quad = [[ax, y0, az, u0, 0], [bx, y0, bz, u1, 0], [bx, y1, bz, u1, 1], [ax, y0, az, u0, 0], [bx, y1, bz, u1, 1], [ax, y1, az, u0, 1]];
    for (const q of quad) { pos.push(q[0], q[1], q[2]); uv.push(q[3], q[4]); nrm.push(e.n[0], 0, e.n[1]); }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const tmap = tapeTex(data?.series, total * vs / 0.0005);
  const tape = new THREE.Mesh(geo, mat(tmap));
  tape.material.side = THREE.DoubleSide;
  tape.castShadow = false; tape.receiveShadow = true;
  // the flap: the peeled end standing out from the shell, hinged where the tape is still stuck
  const fl = 2.2 * vs;
  const fgeo = new THREE.PlaneGeometry(fl, TAPE_H * vs);
  fgeo.translate(fl / 2, 0, 0);
  const flapMap = tmap.clone(); flapMap.needsUpdate = true; flapMap.repeat.set(fl / (total * vs), 1);
  const flap = new THREE.Mesh(fgeo, mat(flapMap));
  flap.material.side = THREE.DoubleSide;
  // the seal on the front, across the seam: stuck down onto the blocks (it steps with the shell, no edge in the air)
  const kind = sealKind(data);
  const sw = (kind === 'wax' ? 0.0152 : 0.0144) * cap.r / 0.0325, sh = sw * 34 / 28;
  const seal = new THREE.Mesh(cap.lowpix ? sphereStickerGeo(cap.r * 1.022, sw, sh) : stickerGeo(N, vs, sw, sh, (LIFT + 0.12) * vs), mat(sealTex(kind, 0)));
  seal.userData.kind = kind;
  seal.material.side = THREE.DoubleSide;
  const layers = cap.group.children[0]?.children?.[0]?.layers?.mask ?? cap.top.children[0]?.layers?.mask;
  for (const m of [tape, flap, seal]) { if (layers != null) m.layers.mask = layers; m.userData.noOutline = true; cap.group.add(m); }
  const S = cap.seals = { tape, flap, seal, edges, kind, total, vs, crackStage: 0 };
  /** p 0..1: how much of the tape has come away. */
  S.setPeel = (p) => {
    const M = edges.length, k = Math.min(M, Math.floor(p * M + 1e-6));
    geo.setDrawRange(k * 6, (M - k) * 6);
    tape.visible = k < M && !S.tapeGone;
    // the flap hangs off the edge the tape is stuck to
    const e = edges[Math.min(M - 1, k)], f = p * M - k;
    const ax = e[0][0] * vs, az = e[0][1] * vs, bx = e[1][0] * vs, bz = e[1][1] * vs;
    flap.position.set(ax + (bx - ax) * f, 0, az + (bz - az) * f);
    // it points back the way the tape has come away, tilted out from the shell
    const l = Math.hypot(bx - ax, bz - az) || 1, b = 0.5 + Math.min(1, p * 4) * 0.45;
    const dx = -(bx - ax) / l * Math.cos(b) + e.n[0] * Math.sin(b), dz = -(bz - az) / l * Math.cos(b) + e.n[1] * Math.sin(b);
    flap.rotation.set(0, Math.atan2(-dz, dx), 0);
    flap.visible = tape.visible && (p > 0 || S.sealGone);
    flap.material.map.offset.x = (k + f) / M - flap.material.map.repeat.x;
  };
  /** p 0..1 through cracking: the seal's crack stage. */
  S.setCrack = (p) => {
    const st = p >= 1 ? 3 : Math.min(2, Math.floor(p * 3 + 0.34));
    if (st !== S.crackStage) { S.crackStage = st; seal.material.map = sealTex(kind, st); seal.material.needsUpdate = true; }
  };
  if (stepsDone >= 1) { seal.visible = false; S.sealGone = true; }
  if (stepsDone >= 2) { S.tapeGone = true; tape.visible = flap.visible = false; }
  S.setPeel(0);
  return S;
}
