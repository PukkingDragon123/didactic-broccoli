// MIKAWA-YA, the corner store across the lane (x∈[-15.45,-9.4], z∈[14.9,19.95]): shell, shopfront, signboard, the
// dwelling upstairs and a packed Shōwa 駄菓子屋 / よろず屋 interior. The shell merges into the town's batches; the
// interior has its own: one batch for wood, printed matter and the hundreds of little product boxes (one atlas,
// src/world/mikawayaArt.js), and every static voxel prop merged into two meshes (fixtures + small clutter, which hides
// when you're far away). No extra lights: the shop's one warm point light, the fluorescent tubes and a glowing TV.
//
// Layout (looking in from the door, +z; x decreases to your right): a concrete floor (doma) packed with goods, the
// raised tatami back room (小上がり, z ≥ 18.15, 0.42 m up) where the old man sits on the edge behind the counter.
//   buildCornerShop(town) sets town.cornerShop = {
//     counter, keeper: { pos, rotY }, inside: { minX, maxX, minZ, maxZ }, door,         (the contract)
//     seat: { pos, rotY, y },  stock: [...],  tv: { pos },  ashtray, detail,  update(dt, playerPos) }
//   stock entries (sold physically by src/places/mikawaya/Mikawaya.js):
//     { id: supply id, prop, units: [{ p: Vector3, q: Quaternion, s }], restock: seconds, jar?: true (an endless
//       source: units are the jars themselves), label }
import * as THREE from 'three';
import { lpModel } from '../kit/place.js';
import { loadAsset } from '../kit/assets.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ------------------------------------------------------------------ the goods' packaging shapes
// Modelled packets (art/lowpix/world/made/r6_goods.py -> public/models/made/pk_*.glb): pillow snack bags, cartons with
// their flaps, display boxes, kit boxes, cans with rims, a folded newspaper. Each has a 'label' part (UVs over the
// printed face) and an 'edge' part; prod() sizes them and maps the label onto the shop's label atlas (the cartons and
// cardboard left about; the stock itself is src/world/mikawayaGoods.js).
const PK = ['pk_bagrow', 'pk_bag', 'pk_boxrow', 'pk_display', 'pk_kit', 'pk_carton', 'pk_can', 'pk_news'];
const PACKS = new Map();
await Promise.all(PK.map((k) => loadAsset('made/' + k).then((t) => {
  const parts = {};
  for (const m of t.children) parts[m.name.split(':')[1]] = m.geometry;
  PACKS.set(k, parts);
}).catch(() => {})));
/** Packaging shape `kind` sized w x h x d (bottom centre at the origin): its label faces over atlas rect F, the rest over E. */
function packGeo(kind, w, h, d, F, E) {
  const p = PACKS.get(kind);
  if (!p?.label) return null;
  const parts = [];
  for (const [k, r] of [['label', F], ['edge', E]]) {
    const src = p[k];
    if (!src) continue;
    const g = new THREE.BufferGeometry(), n = src.attributes.position.count, uv = new Float32Array(n * 2);
    g.setAttribute('position', src.attributes.position.clone());
    g.setAttribute('normal', src.attributes.normal.clone());
    for (let i = 0; i < n; i++) {
      const u = src.attributes.uv ? src.attributes.uv.getX(i) : 0.5, v = src.attributes.uv ? 1 - src.attributes.uv.getY(i) : 0.5; // (glTF v runs down)
      uv[i * 2] = r[0] + u * (r[2] - r[0]); uv[i * 2 + 1] = r[1] + v * (r[3] - r[1]);
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (src.index) g.setIndex(src.index.clone());
    parts.push(g);
  }
  const g = parts.length > 1 ? mergeGeometries(parts, false) : parts[0];
  if (!g) return null;
  g.scale(w, h, d);
  g.userData.model = 'made/' + kind;
  return g;
}
/** Which packet a label key gets. */
function packKind(key, w, h, d) {
  if (key.startsWith('snack')) return d > 0.2 ? 'pk_bagrow' : 'pk_bag';
  if (key.startsWith('tall')) return d > 0.2 ? 'pk_boxrow' : 'pk_carton';
  if (key.startsWith('kit')) return 'pk_kit';
  if (key === 'news') return 'pk_news';
  if (key.startsWith('card')) return h > 0.25 && w >= 0.4 ? 'pk_carton' : 'pk_display';
  return 'pk_carton';
}
import { archPlace } from './archModels.js';
import { propGeometry, propMesh, propAsset } from './props.js';
import { mikawayaAtlas, tatamiTexture, tvScreen } from './mikawayaArt.js';
import { hasHD, hdMap } from '../gfx/hdtex.js';
import { MikawayaGoods, GOODS } from './mikawayaGoods.js';

const ZF = 14.9; // the far building line (Town.js)
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
const rng = (seed) => { let x = seed >>> 0 || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; };

// interior frame
export const MK = {
  x0: -15.45, x1: -9.4, z0: ZF, z1: 19.95, H1: 2.85,
  XI0: -15.2, XI1: -9.65, ZI0: ZF + 0.28, ZI1: 19.7,
  dx0: -13.3, dx1: -11.55, // the door opening
  ZP: 18.15, YP: 0.42, // the back room's front edge and floor height
  seat: { x: -11.95, z: 17.88 }, // where the old man's feet go when he sits on the edge (facing the door)
};

/**
 * Merge static voxel props into one mesh (one geometry group per voxel material).
 * items: [{ id, x, y, z, ry, rx, rz, s, k (brightness) }]
 */
function mergeVoxelProps(items, mats) {
  const B = Array.from({ length: 6 }, () => ({ pos: [], nrm: [], col: [], det: [], idx: [], n: 0 }));
  const nm = new THREE.Matrix3();
  for (const it of items) {
    const g = propGeometry(it.id);
    if (!g) continue;
    _q.setFromEuler(_e.set(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ'));
    _m.compose(_v.set(it.x, it.y, it.z), _q, _s.setScalar(it.s || 1));
    nm.getNormalMatrix(_m);
    const P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.color.array, I = g.index.array, k = it.k ?? 1;
    const D = g.attributes.vdet?.array;
    for (const grp of g.groups) {
      const b = B[grp.materialIndex];
      if (!b) continue;
      let lo = Infinity, hi = -1;
      for (let i = grp.start; i < grp.start + grp.count; i++) { const q = I[i]; if (q < lo) lo = q; if (q > hi) hi = q; }
      if (hi < 0) continue;
      const base = b.n;
      for (let q = lo; q <= hi; q++) {
        _v.set(P[q * 3], P[q * 3 + 1], P[q * 3 + 2]).applyMatrix4(_m); b.pos.push(_v.x, _v.y, _v.z);
        _v.set(N[q * 3], N[q * 3 + 1], N[q * 3 + 2]).applyMatrix3(nm).normalize(); b.nrm.push(_v.x, _v.y, _v.z);
        b.col.push(C[q * 3] * k, C[q * 3 + 1] * k, C[q * 3 + 2] * k);
        if (D) b.det.push(D[q * 3], D[q * 3 + 1], D[q * 3 + 2]); else b.det.push(0, 0, 0);
      }
      for (let i = grp.start; i < grp.start + grp.count; i++) b.idx.push(I[i] - lo + base);
      b.n += hi - lo + 1;
    }
  }
  const nV = B.reduce((a, b) => a + b.n, 0), nI = B.reduce((a, b) => a + b.idx.length, 0);
  const pos = new Float32Array(nV * 3), nrm = new Float32Array(nV * 3), col = new Float32Array(nV * 3), det = new Float32Array(nV * 3), idx = new Uint32Array(nI);
  const geo = new THREE.BufferGeometry();
  let vo = 0, io = 0;
  B.forEach((b, mi) => {
    if (!b.idx.length) return;
    pos.set(b.pos, vo * 3); nrm.set(b.nrm, vo * 3); col.set(b.col, vo * 3); det.set(b.det, vo * 3);
    for (let i = 0; i < b.idx.length; i++) idx[io + i] = b.idx[i] + vo;
    geo.addGroup(io, b.idx.length, mi);
    vo += b.n; io += b.idx.length;
  });
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('vdet', new THREE.BufferAttribute(det, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, mats);
  mesh.matrixAutoUpdate = false;
  mesh.receiveShadow = true;
  mesh.userData.tris = nI / 3;
  return mesh;
}

export function buildCornerShop(t) {
  const B = t.B, m = t.m;
  const { x0, x1, z0, z1, H1, dx0, dx1 } = MK;
  const cx = (x0 + x1) / 2;
  const I = (k) => t.indoor(k);
  buildShell(t, B, m, I, cx);

  // ================================================================== the interior
  const A = mikawayaAtlas();
  const shop = new THREE.Group();
  shop.name = 'mikawaya';
  t.add(shop);
  const Bi = new B.constructor(); // the interior's own batch (wood, printed matter, products)
  const prodMat = I(new THREE.MeshStandardMaterial({ map: A.tex, vertexColors: true, roughness: 0.72 }));
  const decalMat = I(new THREE.MeshStandardMaterial({ map: A.tex, vertexColors: true, roughness: 0.85, alphaTest: 0.5, side: THREE.DoubleSide }));
  decalMat.polygonOffset = true; decalMat.polygonOffsetFactor = -2; decalMat.polygonOffsetUnits = -4;
  const tat = hasHD('tatamiMat') ? hdMap('tatamiMat') : tatamiTexture(); // HD: one 1.8 x 0.9 m mat at 256 px/m
  tat.repeat.set(1 / 1.8, 1 / 0.9);
  const tatamiMat = I(new THREE.MeshStandardMaterial({ map: tat, vertexColors: true, roughness: 0.92 }));
  const big = [], small = []; // voxel props for the two merged meshes
  const stock = [];
  const R = rng(1962);
  const wd = I(m.wood), wdL = I(m.woodL), pv = I(m.pv), gl = I(m.gloss), mt = I(m.metal);
  // the stock: real packs (src/world/mikawayaGoods.js: Blender shapes, photo labels, instanced, loose when touched),
  // in pools by where a shop like this keeps them
  const G = new MikawayaGoods(t), P0 = t.game.player;
  const POOL = {
    staples: ['rice_2kg', 'box_powder', 'det_laundry', 'rice_2kg', 'det_dish'],
    pantry: ['tin_saba', 'tin_tuna', 'tin_mikan', 'tin_corn', 'box_curry', 'box_tea', 'box_cocoa', 'det_dish', 'box_soap', 'box_paste'],
    breakfast: ['box_cereal', 'box_biscuit', 'box_cracker', 'box_tea', 'box_cocoa', 'box_choco'],
    cups: ['cup_shoyu', 'cup_miso', 'cup_tonkotsu', 'cup_tantan', 'cup_curry'],
    bags: ['bag_potato', 'bag_ebi', 'bag_corn', 'bag_caramel', 'bag_senbei', 'bag_nori', 'bag_karinto', 'bag_popcorn'],
    sweets: ['bag_konpeito', 'bag_drops', 'bag_strawb', 'bag_surume', 'box_caramel', 'box_choco', 'box_ramune', 'box_gum'],
    overstock: ['rice_5kg', 'box_cereal', 'box_powder', 'det_laundry', 'rice_5kg'],
  };
  /** A bin heaped with one kind of sweet: a grid of packs lying on their backs (standing ones laid down), layered, each a
   *  little turned and off its neighbour (frame F; the bin's middle at (cx, cz), W x D, floor y). */
  const heap = (F, id, cx, cz, W, D, y, layers) => {
    const [w, h, d] = GOODS[id].size, flat = h > d * 1.6, fd = flat ? h : d, th = flat ? d : h, gp = 0.008;
    const nx = Math.max(1, Math.floor(W / (w + gp))), nz = Math.max(1, Math.floor(D / (fd + gp)));
    for (let L = 0; L < layers; L++) for (let ix = 0; ix < nx; ix++) for (let iz = 0; iz < nz; iz++) {
      if (L && R() < 0.35) continue;
      const x = cx + (ix - (nx - 1) / 2) * (w + gp) + (R() - 0.5) * 0.006, z = cz + (iz - (nz - 1) / 2) * (fd + gp) + (R() - 0.5) * 0.006 + (L % 2) * 0.006;
      G.put(id, F, x, y + L * (th + 0.001), z, (R() - 0.5) * 0.12, flat ? { rx: -Math.PI / 2 } : {});
    }
  };
  /** Magazines leaning back on a rack tier (frame F): side by side from a to b, n copies deep, the front copy's foot at
   *  z = zf, leaning back until the last copy rests on the riser at z = zr. */
  const lean = (F, ids, a, b, y, zf, zr, n = 3) => {
    let x = a + 0.006, k = Math.floor(R() * ids.length);
    for (;;) {
      const id = ids[k++ % ids.length], [w, h, d] = GOODS[id].size;
      if (x + w > b) break;
      const step = d + 0.004, th = Math.asin(Math.min(0.9, Math.max(0.1, (zf - (n - 1) * step - zr - 0.006) / h)));
      for (let j = n - 1; j >= 0; j--) {
        if (j === 0 && R() < 0.12) continue; // (one sold off the front now and then)
        const zb = zf - j * step;
        G.put(id, F, x + w / 2 + (R() - 0.5) * 0.008, y, zb - (h / 2) * Math.sin(th) - (d / 2) * Math.cos(th), (R() - 0.5) * 0.05, { rx: -th });
      }
      x += w + 0.012;
    }
  };
  /** A static collider in the current frame of F: local box x0..x1, y0..y1, z0..z1 (dropped and knocked stock lands on it). */
  const col = (F, x0, x1, y0, y1, z0, z1, material = 'wood') => {
    t.game.physics.addBox({ center: F.world((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), half: new THREE.Vector3((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2), quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), F.yaw(0)), material });
  };

  // --- helpers in the current local frame of Bi (push / pop)
  const vox = (id, lx, ly, lz, lry = 0, o = {}) => { const p = Bi.world(lx, ly, lz); (o.big ? big : small).push({ id, x: p.x, y: p.y, z: p.z, ry: Bi.yaw(lry), rx: o.rx, rz: o.rz, s: o.s, k: o.k }); };
  const unit = (lx, ly, lz, lry = 0, o = {}) => ({ p: Bi.world(lx, ly, lz), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, Bi.yaw(lry), o.rz || 0, 'YXZ')), s: o.s || 1 });
  const uvBox = (g, front, side, top) => {
    const uv = g.attributes.uv;
    for (let f = 0; f < 6; f++) {
      const r = f === 4 || f === 5 ? front : f === 2 && top ? top : side;
      for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, r[0] + uv.getX(i) * (r[2] - r[0]), r[1] + uv.getY(i) * (r[3] - r[1])); }
    }
  };
  /** A product box with its label on the front (+z local) and the label's edge colour elsewhere. */
  const prod = (key, w, h, d, x, y, z, ry = 0, o = {}) => {
    let g = packGeo(packKind(key, w, h, d), w, h, d, A.uv(key), A.edge(key));
    if (g) g.translate(0, -h / 2, 0); // (centred like the box below, for the turns)
    else { g = new THREE.BoxGeometry(w, h, d); uvBox(g, A.uv(key), A.edge(key), o.top ? A.uv(o.top) : null); }
    if (o.rz) g.rotateZ(o.rz);
    if (ry) g.rotateY(ry);
    g.translate(x, y + h / 2, z);
    Bi.geo(prodMat, g, { tint: o.tint ?? 0xffffff, k: o.k ?? 1 });
  };
  /** A flat printed decal (poster, sign) facing +z local. */
  const decal = (key, w, h, x, y, z, ry = 0, o = {}) => {
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv, r = A.uv(key);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, r[0] + uv.getX(i) * (r[2] - r[0]), r[1] + uv.getY(i) * (r[3] - r[1]));
    if (o.rx) g.rotateX(o.rx);
    if (o.rz) g.rotateZ(o.rz);
    if (ry) g.rotateY(ry);
    g.translate(x, y + h / 2, z);
    Bi.geo(decalMat, g, { k: o.k ?? 1 });
  };
  const box = (mat, w, h, d, x, y, z, o = {}) => Bi.box(mat, w, h, d, x, y, z, o);
  // ---- floor: concrete doma, a door mat
  box(I(t.M('domaFloor', { roughness: 0.9, bump: 0.6 })), x1 - x0 - 0.5, 0.06, MK.ZP - MK.ZI0 + 0.1, cx, -0.052, (MK.ZI0 + MK.ZP) / 2, { k: 0.85 }); // the doma: HD worn concrete (src/gfx/hdtex.js)
  // the door mat (mk_fixtures2.py mk_door_mat: a coir mat on its rubber backing, the welcome woven in, one corner curling;
  // read from the street), clear of the basket stack; a collider so a dropped basket sits on it
  const MAT = { x: -12.68, z: MK.ZI0 + 0.32 };
  shop.add(lpModel('mk_door_mat', MAT.x, 0.008, MAT.z, { ry: Math.PI, mat: I }));
  t.game.physics.addBox({ center: new THREE.Vector3(MAT.x, 0.013, MAT.z), half: new THREE.Vector3(0.6, 0.013, 0.275), material: 'cloth' });

  // ---- the back room: agari-kamachi edge, tatami, kamoi beam, fusuma, the old man's things
  const { ZP, YP, XI0, XI1, ZI1 } = MK;
  // arch-begin: the back room's raised floor, its kamoi, posts and the fusuma on the back wall
  box(wd, XI1 - XI0, YP, 0.12, (XI0 + XI1) / 2, 0, ZP + 0.06, { tint: 0x7a5038 }); // the polished edge (上がり框)
  box(wd, XI1 - XI0, YP - 0.04, ZI1 - ZP - 0.12, (XI0 + XI1) / 2, 0, (ZP + 0.12 + ZI1) / 2, { tint: 0x5a3a28 });
  Bi.plane(tatamiMat, XI1 - XI0, ZI1 - ZP - 0.12, (XI0 + XI1) / 2, YP - 0.002, (ZP + 0.12 + ZI1) / 2, { uv: [0.35, 0.1] });
  box(wd, XI1 - XI0, 0.12, 0.16, (XI0 + XI1) / 2, 2.08, ZP + 0.04, { tint: 0x6a4630 }); // kamoi
  box(I(m.shikkui), XI1 - XI0, H1 - 2.2, 0.04, (XI0 + XI1) / 2, 2.2, ZP + 0.06, { k: 0.95 }); // the wall over the opening
  for (const x of [XI0 + 0.06, XI1 - 0.06]) box(wd, 0.12, 2.1, 0.12, x, 0, ZP + 0.06, { tint: 0x6a4630 });
  // fusuma on the back wall (cream panels, dark frames, round pulls)
  for (let i = 0; i < 4; i++) {
    const fx = -14.55 + i * 0.86;
    box(I(m.pv), 0.84, 1.62, 0.02, fx, YP, ZI1 - 0.02, { tint: [0xe8dcc0, 0xe4d8bc][i % 2] });
    for (const [w, h, x, y] of [[0.86, 0.03, fx, YP + 1.6], [0.86, 0.03, fx, YP], [0.03, 1.62, fx - 0.42, YP], [0.03, 1.62, fx + 0.42, YP]]) box(wd, w, h, 0.03, x, y, ZI1 - 0.035, { tint: 0x3a2418 });
    box(mt, 0.05, 0.05, 0.01, fx + (i % 2 ? -0.33 : 0.33), YP + 0.82, ZI1 - 0.04, { tint: 0x2a2420 });
  }
  box(wd, XI1 - XI0, 0.05, 0.05, (XI0 + XI1) / 2, YP + 1.64, ZI1 - 0.04, { tint: 0x3a2418 });
  // arch-end
  // the old man's spot: his ashtray full of cigar stubs, the cigar box, the fan pointed at him
  vox('mk_ashtray', -11.32, YP, 18.42, 0.4, { big: false });
  vox('mk_tv_cabinet', -14.55, YP, 18.78, 2.2, { big: true });
  vox('crt_tv', -14.55, YP + 0.338, 18.78, 2.2, { big: true });
  vox('fan', -10.85, YP, 18.62, -1.9, { big: true });
  vox('mk_chabudai', -13.15, YP, 19.12, 0.2, { big: true });
  vox('mk_tea_set', -13.0, YP + 0.236, 19.02, 0.6);
  vox('mk_ashtray', -13.38, YP + 0.231, 19.2, 1.3, { k: 0.9 });
  G.putWorld('news_daily', -12.85, YP + 0.236, 19.3, new THREE.Quaternion().setFromAxisAngle(_v.set(0, 1, 0), 0.5));
  vox('mk_zabuton', -12.25, YP, 19.2, 0.15, { big: true });
  vox('mk_zabuton', -13.85, YP, 19.4, -0.3, { big: true, k: 0.92 });
  vox('mk_tansu', -10.3, YP, 19.46, Math.PI, { big: true });
  vox('radio', -10.45, YP + 0.652, 19.5, Math.PI + 0.1);
  vox('mk_phone', -9.98, YP + 0.652, 19.42, Math.PI - 0.3);
  vox('daruma', -10.22, YP + 0.652, 19.36, Math.PI + 0.3);
  decal('photo', 0.13, 0.16, -10.12, YP + 0.652, 19.6, Math.PI - 0.25, { rx: 0.15 });
  vox('mk_kamidana', -12.9, 2.28, ZI1 - 0.14, Math.PI, { big: true });
  vox('pendulum_clock', -11.4, 1.62, ZI1 - 0.07, Math.PI, { big: true });
  decal('calendar', 0.34, 0.5, XI0 + 0.03, 1.3, 19.25, Math.PI / 2);
  vox('shop_lamp', -12.9, H1 - 0.72, 19.0, 0, { big: true });
  // stock piled at the east end of the back room
  prod('card1', 0.5, 0.36, 0.42, -10.05, YP, 18.55, Math.PI / 2 + 0.05);
  prod('card0', 0.46, 0.3, 0.4, -10.07, YP + 0.36, 18.58, Math.PI / 2 - 0.1);
  vox('mk_snack_carton', -10.1, YP, 19.0, -Math.PI / 2 + 0.2, { big: true });
  // the noren half-curtain over the left of the opening, the irony sign right over his head
  decal('noren', 0.95, 0.42, -13.9, 1.66, ZP + 0.0, Math.PI);
  decal('kinen', 0.26, 0.13, -11.95, 2.33, ZP - 0.0, Math.PI);
  decal('menu', 0.44, 0.6, -12.6, 2.18, ZP - 0.0, Math.PI, { rz: 0.02 });
  decal('tsuke', 0.56, 0.11, -13.75, 2.42, ZP - 0.0, Math.PI, { rz: -0.03 });
  decal('poster3', 0.36, 0.54, -14.75, 2.22, ZP - 0.0, Math.PI, { rz: 0.04 });
  decal('poster5', 0.36, 0.54, -10.7, 2.22, ZP - 0.0, Math.PI, { rz: -0.03 });

  // ---- the till counter (mk_fixtures.py mk_counter: a scrubbed top at 0.96, raised panels either side of a glazed sweets
  // window, panelled ends, cash drawers on his side): the register, coin tray, bell, soroban, calculator, receipt spike,
  // the watch in its case, batteries on pegs, flyers; the tobacco rack hangs from the kamoi behind him
  const ctr = { x: -12.15, z: 17.33 };
  shop.add(lpModel('mk_counter', ctr.x, 0, ctr.z, { ry: Math.PI, mat: I }));
  { // the sweets window: its pane, and boxes of sweets on the baize floor and the glass shelf behind it
    const g = t.glassPane(0.46, 0.6, ctr.x, 0.485, ctr.z - 0.262); g.rotation.y = Math.PI; shop.add(g);
    Bi.push(ctr.x, 0, ctr.z, Math.PI); Bi.push(0, 0, 0.215);
    G.fill(Bi, -0.22, 0.22, 0.19, 0.22, 0.13, ['box_caramel', 'box_ramune', 'box_choco', 'box_gum', 'box_matches'], { fixed: true, tip: 0 });
    G.fill(Bi, -0.22, 0.22, 0.485, 0.22, 0.12, ['box_caramel', 'box_gum', 'can_coffee', 'box_ramune', 'box_matches'], { fixed: true, tip: 0 });
    Bi.pop(); Bi.pop();
  }
  shop.add(lpModel('mk_register', -12.45, 0.96, 17.42, { mat: I })); // the brass mechanical register: keys to the keeper, flags both ways
  vox('coin_tray', -12.5, 0.96, 17.12, Math.PI + 0.1);
  { const ab = lpModel('mk_soroban', -12.02, 0.96 + 0.014, 17.1, { mat: I }); ab.rotation.set(-Math.PI / 2, Math.PI + 0.12, 0, 'YXZ'); shop.add(ab); } // (laid flat on its back)
  vox('call_bell', -12.27, 0.96, 17.14, 0.4);
  shop.add(lpModel('mk_calc', -12.21, 0.96, 17.5, { ry: Math.PI + 0.08, mat: I }));
  shop.add(lpModel('mk_spike', -12.68, 0.96, 17.57, { ry: 0.6, mat: I }));
  shop.add(lpModel('mk_bandball', -11.7, 0.96, 17.55, { ry: 1.1, mat: I }));
  shop.add(lpModel('mk_tissue', -11.47, 0.96, 17.2, { ry: Math.PI - 0.1, mat: I }));
  shop.add(lpModel('mk_cig_rack', -10.72, 2.08 - 0.6, 18.034, { ry: Math.PI, mat: I }));
  vox('manekineko', -12.88, 0.96, 17.48, Math.PI + 0.35);
  vox('mk_cigar_box', -11.95, 0.96, 17.5, Math.PI - 0.2);
  vox('mk_watch_case', -11.72, 0.96, 17.22, Math.PI - 0.1);
  vox('mk_peg_stand', -11.47, 0.96, 17.42, Math.PI + 0.15);
  decal('flyerSign', 0.17, 0.09, -12.76, 1.0, 17.42, Math.PI + 0.25, { rx: -0.25 });
  decal('tag3', 0.07, 0.045, -11.72, 0.963, 17.1, Math.PI, { rx: -Math.PI / 2 + 0.2 });
  const counter = new THREE.Group();
  counter.name = 'cornerShopCounter';
  counter.position.set(ctr.x, 0.46, ctr.z); // origin 0.5 m under the counter top (things bought land on it)
  const hit = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.96, 0.56), new THREE.MeshBasicMaterial());
  hit.position.y = 0.02; hit.visible = false;
  counter.add(hit);
  t.add(counter);
  Bi.push(-11.47, 0.96, 17.42, Math.PI + 0.15); // battery packs hanging on the peg stand's hooks
  stock.push({ id: 'batteries', prop: 'battery_pack', restock: 45, units: [[-0.06, 0.05], [0.05, 0.05], [-0.06, 0.19], [0.05, 0.19]].map(([x, y]) => unit(x, y, 0.035, 0)) });
  Bi.pop();
  stock.push({ id: 'watch', prop: 'pocket_watch', restock: 120, unique: true, units: [{ p: new THREE.Vector3(-11.72, 1.035, 17.22), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5, Math.PI - 0.1, 0)), s: 1.15 }] });
  stock.push({ id: 'flyers', prop: 'flyer_stack', restock: 40, units: [0, 1, 2].map((i) => ({ p: new THREE.Vector3(-12.72 + i * 0.012, 0.965 + i * 0.022, 17.24 - i * 0.01), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI + 0.3 - i * 0.12, 0)), s: 0.9 })) });

  // ---- west wall: tall shelving to the ceiling, daily goods, tool kits, model kits stacked on top
  Bi.push(XI0 + 0.02, 0, 16.68, Math.PI / 2); // local x runs along the wall (toward the door), +z into the room
  for (const [a0, b0] of [[-1.38, -0.02], [0.02, 1.38]]) {
    // the shelving bay: a painted steel wall gondola (mk_fixtures.py mk_shelf: end panels, pegboard back, six folded
    // shelves with their lips, price rails and brackets); the goods stay clear of its 22 mm end panels
    { const p = Bi.world((a0 + b0) / 2, 0, 0.235); shop.add(lpModel('mk_shelf', p.x, p.y, p.z, { ry: Bi.yaw(0), mat: I })); }
    const a = a0 + 0.035, b = b0 - 0.03, near = a > -1;
    const ys = [0.06, 0.46, 0.84, 1.22, 1.6, 2.0];
    ys.forEach((y, i) => {
      // the shelf's collider (its folded plate; the bottom deck solid to the floor)
      col(Bi, a0 + 0.022, b0 - 0.022, i ? y - 0.018 : 0, y, 0.018, 0.464, 'metal');
      if (i === ys.length - 1) return;
      const hMax = ys[i + 1] - y - 0.04;
      Bi.push(0, 0, 0.465);
      // the back section: rice, soap powder and detergent low, the pantry, breakfast, cup noodles, snack bags up top; the
      // near one: the tool kits on the floor shelf (detergent either side of them), cup noodles, snacks, sweets, tins
      if (!near) G.fill(Bi, a, b, y, 0.42, hMax, [POOL.staples, POOL.pantry, POOL.breakfast, POOL.cups, POOL.bags][i]);
      else if (i === 0) { G.fill(Bi, a, a + 0.19, y, 0.42, hMax, ['det_laundry', 'det_dish'], { faces: 1 }); G.fill(Bi, 1.22, b, y, 0.42, hMax, ['det_dish'], { faces: 1 }); }
      else G.fill(Bi, a, b, y, 0.42, hMax, [POOL.cups, POOL.bags, POOL.sweets.concat(POOL.bags), POOL.pantry][i - 1]);
      Bi.pop(); // (the price cards are printed on the gondola's own price rails)
    });
    // overstock on the top: rice sacks, cereal, soap powder and detergent, two deep, up toward the joists
    Bi.push(0, 0, 0.465); G.fill(Bi, a, b, 2.0, 0.42, 0.62, POOL.overstock, { rows: 2, stack: 2, sold: 0, tip: 0 }); Bi.pop();
    // its back (the pegboard and the shelves' upstands) and its two end panels
    col(Bi, a0, b0, 0, 2.12, 0, 0.03, 'metal');
    for (const x of [a0, b0 - 0.022]) col(Bi, x, x + 0.022, 0, 2.12, 0, 0.47, 'metal');
  }
  // the old man's hand-written price cards (tools/bake-print.py PCARDS) clipped in the price rails over the printed ones
  for (const [k, x, y, rz] of [['pc7', -1.05, 0.012, 0.03], ['pc6', -0.4, 0.012, -0.02], ['pc3', 0.75, 0.41, 0.035], ['pc4', 0.35, 0.79, -0.03], ['pc5', 1.05, 1.55, 0.02]]) decal(k, 0.075, 0.056, x, y, 0.483, 0, { rz });
  // the tool kits for sale on the bottom shelf, near section
  stock.push({ id: 'toolkit', prop: 'toolkit_case', restock: 60, units: [unit(0.48, 0.06, 0.25, 0), unit(0.98, 0.06, 0.25, 0.05)] });
  // the kujibiki board on the end panel, facing the door
  Bi.pop();
  decal('kuji', 0.46, 0.6, XI0 + 0.26, 1.24, 15.29, Math.PI, { rz: 0.03 });
  decal('dagashi', 0.4, 0.15, XI0 + 0.26, 1.88, 15.29, Math.PI);

  // ---- the island: a low stepped table of dagashi, candy jars on top, strips of toys hanging over it
  const isl = { x: -13.88, z: 16.6 };
  Bi.push(isl.x, 0, isl.z, Math.PI / 2); // local +z = +x world (faces the main aisle), local x = -z world
  { const p = Bi.world(0, 0, 0); shop.add(lpModel('mk_island', p.x, p.y, p.z, { ry: Bi.yaw(0), mat: I })); } // the table, its riser tier and striped skirt (r6 mk_island)
  // the tray's bins heaped with ten-yen sweets (bins 1-2 hold the puff-stick box), packs standing along the riser's front,
  // more behind them left of the candy jars
  heap(Bi, 'box_caramel', -0.58, 0.14, 0.15, 0.3, 0.63, 3); heap(Bi, 'box_ramune', 0.08, 0.14, 0.15, 0.3, 0.63, 3); heap(Bi, 'box_gum', 0.57, 0.14, 0.13, 0.3, 0.63, 3);
  Bi.push(0, 0, 0.3); // (bagged sweets stand on end in theirs, a file of them front to back)
  for (const [x0, x1, id] of [[-0.1675, -0.0025, 'bag_konpeito'], [0.1625, 0.3275, 'bag_strawb'], [0.3275, 0.49, 'bag_drops']]) G.fill(Bi, x0 + 0.004, x1 - 0.004, 0.63, 0.31, 0.3, [id], { faces: 1, rows: 8, sold: 0.3, tip: 0, jitter: 1.6 });
  Bi.pop();
  Bi.push(0, 0, -0.03);
  G.fill(Bi, -0.64, 0.64, 0.85, 0.09, 0.3, ['bag_surume', 'box_ramune', 'bag_strawb', 'box_caramel', 'bag_drops', 'bag_konpeito'], { rows: 1, sold: 0.05 });
  Bi.push(0, 0, -0.095); G.fill(Bi, -0.64, 0.04, 0.85, 0.17, 0.3, ['box_choco', 'bag_konpeito', 'box_caramel', 'bag_surume'], { sold: 0.2 }); Bi.pop();
  Bi.pop();
  // its colliders: the tray (a 2.5 cm rim round the front and ends, the low bin dividers), the riser and its lip
  col(Bi, -0.67, 0.67, 0, 0.63, -0.02, 0.32); col(Bi, -0.67, 0.67, 0.63, 0.655, 0.304, 0.32);
  for (const x of [-0.67, 0.654]) col(Bi, x, x + 0.016, 0.63, 0.655, -0.02, 0.32);
  for (const [k, x, rz] of [['pc0', -0.58, 0.025], ['pc1', 0.08, -0.03], ['pc2', 0.57, 0.015]]) decal(k, 0.075, 0.056, x, 0.656, 0.312, 0, { rx: -0.1, rz }); // (price cards clipped on the tray's rim)
  for (const i of [0, 2, 3, 4, 5]) { const x = -0.58 + (i + 0.5) * 0.165; col(Bi, x - 0.004, x + 0.004, 0.63, 0.645, -0.02, 0.3); }
  col(Bi, -0.66, 0.66, 0, 0.85, -0.31, -0.01); col(Bi, -0.66, 0.66, 0.85, 0.866, -0.022, -0.008);
  vox('mk_puff_box', -0.32, 0.63, 0.2, 0, { big: false });
  for (const [i, id] of ['mk_candy_jar_a', 'mk_candy_jar_b', 'mk_candy_jar_c'].entries()) vox(id, 0.15 + i * 0.19, 0.85, -0.17, (i - 1) * 0.3);
  stock.push({ id: 'puffstick', prop: 'puff_stick', restock: 25, units: [-0.38, -0.34, -0.3, -0.26].flatMap((x, i) => [unit(x, 0.645, 0.18 + (i % 2) * 0.03, 0.3 * i, { rx: (i % 2 ? 0.08 : -0.06) })]) });
  stock.push({ id: 'candy', prop: 'candy_piece', restock: 0, jar: true, hit: [0.17, 0.25, 0.17], units: [0, 1, 2].map((i) => unit(0.15 + i * 0.19, 0.85, -0.17, 0)) });
  // the bar overhead, strips of bagged toys, menko and bromide sheets clipped on
  { const p = Bi.world(0, 2.5, 0); shop.add(lpModel('hang_bar', p.x, p.y, p.z, { ry: Bi.yaw(0), size: [1.5, H1 - 2.5, 0.06], fit: 'stretch', mat: I })); }
  for (let i = 0; i < 6; i++) decal('strip' + (i % 4), 0.2, 0.9, -0.62 + i * 0.25, 1.6, 0.0, (R() - 0.5) * 0.3);
  Bi.pop();
  // a second bar over the east wall goods: menko + bromide sheets
  for (const [i, key] of ['menko', 'bromide', 'strip2'].entries()) decal(key, key === 'strip2' ? 0.2 : 0.34, key === 'strip2' ? 0.9 : 0.42, -10.5, key === 'strip2' ? 1.85 : 2.1, 15.95 + i * 0.45, -Math.PI / 2 + 0.25, { rz: (i - 1) * 0.04 });
  shop.add(lpModel('hang_bar', -10.5, 2.5, 16.4, { ry: Math.PI / 2, size: [1.4, H1 - 2.5, 0.06], fit: 'stretch', mat: I }));

  // ---- east wall: the glass-front sweets case, the jar shelf above, the pegboard, the drinks cooler, the oden
  // the glass-front sweets case (mk_fixtures.py mk_sweets_case: a panelled base with sliding doors, the glass case on it
  // with a stepped riser; its back against the plaster at x = XI1 - 0.02), sweets on its baize floor and its step, the
  // glass in its frames; over it a wooden shelf on cast-iron brackets with the sweet jars
  {
    const sx = XI1 - 0.022 - 0.256;
    shop.add(lpModel('mk_sweets_case', sx, 0, 16.55, { ry: -Math.PI / 2, mat: I }));
    Bi.push(sx, 0, 16.55, -Math.PI / 2); // local +z = -x world (into the room)
    Bi.push(0, 0, 0.215); G.fill(Bi, -0.47, 0.47, 0.66, 0.2, 0.16, ['box_caramel', 'box_ramune', 'can_coffee', 'box_choco', 'bag_konpeito', 'tin_mikan', 'box_gum'], { fixed: true, tip: 0 }); Bi.pop();
    Bi.push(0, 0, -0.012); G.fill(Bi, -0.47, 0.47, 0.86, 0.2, 0.24, ['bag_drops', 'bag_strawb', 'box_tea', 'can_aulait', 'box_cocoa', 'bag_konpeito', 'box_biscuit'], { fixed: true, tip: 0 }); Bi.pop();
    col(Bi, -0.5, 0.5, 0, 1.22, -0.25, 0.25); // (glass all round: one solid case)
    const pane = (w, h, lx, ly, lz, ry) => { const p = Bi.world(lx, ly, lz), g = t.glassPane(w, h, p.x, p.y, p.z); g.rotation.y = Bi.yaw(ry); shop.add(g); };
    pane(0.5, 0.49, -0.235, 0.915, 0.236, 0); pane(0.5, 0.49, 0.235, 0.915, 0.222, 0); // the two sliding panes
    pane(0.44, 0.53, -0.499, 0.915, -0.006, -Math.PI / 2); pane(0.44, 0.53, 0.499, 0.915, -0.006, Math.PI / 2); // the ends
    Bi.pop();
  }
  shop.add(lpModel('mk_jar_shelf', XI1 - 0.022 - 0.114, 1.36, 16.55, { ry: -Math.PI / 2, mat: I }));
  decal('poster0', 0.4, 0.6, XI1 - 0.01, 2.04, 16.15, -Math.PI / 2, { rz: 0.03 });
  decal('poster1', 0.4, 0.6, XI1 - 0.01, 2.06, 16.75, -Math.PI / 2, { rz: -0.04 });
  decal('poster2', 0.36, 0.54, XI1 - 0.01, 2.0, 15.55, -Math.PI / 2, { rz: -0.02 });
  // a pegboard over the phone (mk_fixtures2.py mk_pegboard: 12 chrome pegs), blister cards hung two or three deep
  Bi.push(XI1 - 0.04, 1.08, 15.6, -Math.PI / 2);
  { const p = Bi.world(0, 0, 0.0595); shop.add(lpModel('mk_pegboard', p.x, p.y, p.z, { ry: Bi.yaw(0), mat: I })); } // (tools/lowpix-world.mjs centres a model on its bounds: these offsets put the modelled origin back)
  ['bl_batt', 'bl_film', 'bl_car', 'bl_dino', 'bl_hair', 'bl_brush', 'bl_balloon', 'bl_batt', 'bl_car', 'bl_balloon', 'bl_dino', 'bl_film'].forEach((id, k) => {
    const x = -0.25 + (k % 4) * (0.5 / 3), y = [0.21, 0.48, 0.75][Math.floor(k / 4)] - 0.14, n = 1 + Math.floor(R() * 3);
    for (let j = 0; j < n; j++) G.put(id, Bi, x, y, 0.04 + j * 0.028, (R() - 0.5) * 0.06, {}); // (slid back to the board)
  });
  Bi.pop();
  // the drinks cooler (mk_fixtures2.py mk_drink_fridge: a glass door, a floor at 0.2 and wire shelves at 0.55 / 0.9 /
  // 1.25; local +z = -x world, into the room): tea, water and barley tea on the floor, milk and juice cartons, pop, cans
  // and the eggs, all behind the glass; the milk and the pudding (src/places/mikawaya/Mikawaya.js) are sold from it
  Bi.push(XI1 - 0.325, 0, 17.55, -Math.PI / 2);
  { const p = Bi.world(-0.004, 0, 0.0435); shop.add(lpModel('mk_drink_fridge', p.x, p.y, p.z, { ry: Bi.yaw(0), mat: I })); }
  { // (its own glass: clear, the stock behind it at full colour, a faint sheen of the room's baked reflection probe,
    // src/plugins/roomLight.js mirrors; no clearcoat, so it never fogs over white)
    const p = Bi.world(0, 0.945, 0.321), g = t.glassPane(0.79, 1.39, p.x, p.y, p.z); g.rotation.y = Bi.yaw(0);
    const m = (g.material = t.glass.clone());
    m.color.set(0xffffff); m.opacity = 0.035; m.envMapIntensity = 0.35; m.roughness = 0.02; m.clearcoat = 0; shop.add(g);
  }
  Bi.push(0, 0, 0.235);
  G.fill(Bi, -0.39, 0.39, 0.2, 0.45, 0.33, ['pet_greentea', 'pet_oolong', 'pet_water', 'pet_mugi'], { fixed: true, tip: 0, sold: 0.15 });
  G.fill(Bi, -0.39, 0.12, 0.55, 0.45, 0.33, ['gab_milk', 'gab_orange', 'gab_coffee', 'gab_strawb'], { fixed: true, tip: 0 });
  G.fill(Bi, -0.39, 0.1, 0.9, 0.45, 0.33, ['pet_cola', 'pet_sports', 'pet_lemon', 'pet_greentea'], { fixed: true, tip: 0 });
  G.fill(Bi, -0.39, 0.39, 1.25, 0.45, 0.39, ['can_cider', 'can_melon', 'egg_ten', 'can_mikan', 'can_grape', 'can_coffee', 'can_aulait'], { fixed: true, tip: 0 });
  Bi.pop();
  decal('pc8', 0.18, 0.135, 0.225, 0.775, 0.325, 0, { rz: 0.04 }); // (a big one taped on the door glass over the milk, to read from the aisle)
  stock.push({ id: 'milk', prop: 'milk_carton', restock: 35, units: [unit(0.2, 0.55, 0.15, 0.1), unit(0.32, 0.55, 0.14, -0.12), unit(0.21, 0.55, 0.0, 0.05), unit(0.33, 0.55, -0.01, 0)] });
  col(Bi, -0.45, 0.45, 0, 1.95, -0.3, 0.34, 'metal');
  Bi.pop();
  decal('poster4', 0.4, 0.6, XI1 - 0.01, 2.02, 17.62, -Math.PI / 2, { rz: 0.02 });
  // the oden pot on its stand by the till (mk_fixtures2.py mk_oden), simmering (steam: update below)
  const ODEN = { x: -10.85, z: 17.38 };
  shop.add(lpModel('mk_oden', ODEN.x - 0.011, 0, ODEN.z + 0.014, { ry: Math.PI, mat: I }));
  Bi.push(ODEN.x, 0, ODEN.z, Math.PI); col(Bi, -0.28, 0.28, 0, 0.93, -0.21, 0.21, 'metal');
  decal('pc10', 0.075, 0.056, 0.13, 0.762, 0.172, 0, { rx: -0.25 }); Bi.pop(); // (its price card leaning on the pot)
  vox('pink_phone', XI1 - 0.22, 0, 15.52, -Math.PI / 2, { big: true });

  // ---- the front: the magazine stand under the west window, the baskets by the door, the ice-cream chest
  // the stand (mk_fixtures2.py mk_mag_rack: flat oak tiers at 0.42 / 0.62 / 0.82 with front lips): monthlies leaning
  // three deep on the top two, comic volumes along the bottom
  Bi.push(-14.18, 0, 15.44, 0);
  shop.add(lpModel('mk_mag_rack', -14.18, 0, 15.446, { mat: I }));
  lean(Bi, ['mag_pro', 'mag_travel', 'mag_sky', 'mag_cats', 'mag_cook'], -0.53, 0.53, 0.82, -0.09, -0.215, 3);
  lean(Bi, ['mag_cats', 'mag_cook', 'mag_pro', 'mag_sky', 'mag_travel'], -0.53, 0.53, 0.62, 0.066, -0.066, 3);
  lean(Bi, ['mag_robo', 'mag_space', 'mag_sea'], -0.53, 0.53, 0.42, 0.226, 0.094, 4);
  col(Bi, -0.55, 0.55, 0, 0.42, 0.08, 0.252); col(Bi, -0.55, 0.55, 0, 0.62, -0.08, 0.08); col(Bi, -0.55, 0.55, 0, 0.82, -0.22, -0.08);
  col(Bi, -0.55, 0.55, 0, 0.95, -0.24, -0.22); // the back board
  for (const [z, y] of [[0.24, 0.42], [0.08, 0.62], [-0.08, 0.82]]) col(Bi, -0.53, 0.53, y, y + 0.025, z, z + 0.012); // the tiers' lips
  for (const x of [-0.55, 0.53]) { col(Bi, x, x + 0.02, 0.42, 0.5, 0.08, 0.24); col(Bi, x, x + 0.02, 0.62, 0.72, -0.08, 0.08); col(Bi, x, x + 0.02, 0.82, 0.95, -0.22, -0.08); } // the stepped cheeks
  decal('pc11', 0.075, 0.056, 0.4, 0.36, 0.255, 0, { rz: 0.04 });
  Bi.pop();
  // shopping baskets just inside the door: a nested stack and two loose ones (PropPhysics: pick one up)
  shop.add(lpModel('mk_basket_stack', -11.82, 0, 15.42, { ry: 0.12, mat: I }));
  P0.addObstacle(-12.07, -11.57, 15.2, 15.64);
  t.prop('lp_mk_basket', -11.95, 0, 15.86, 1.45, { indoor: true });
  t.prop('lp_mk_basket_b', -13.05, 0.026, 15.4, -0.2, { indoor: true }); // (on the mat)
  // the ice-cream chest (mk_fixtures2.py mk_ice_chest: a rounded enamel cabinet on castors, the maker's panel on both long
  // sides, ices heaped in its frosted well under two sliding glass lids, the near one pushed over the far one); its back
  // and cord to the window, its compressor grille to the phone
  Bi.push(-10.8, 0, 15.56, 0);
  { const p = Bi.world(0.015, 0, -0.0289); shop.add(lpModel('mk_ice_chest', p.x, p.y, p.z, { ry: Bi.yaw(0), mat: I })); }
  { // the lids' glass (its own: the room's baked reflection probe off the tops, like the cooler's door)
    const lg = t.glass.clone(); lg.color.set(0xffffff); lg.opacity = 0.07; lg.envMapIntensity = 0.7; lg.roughness = 0.04; lg.clearcoat = 0.3;
    for (const [a, b, y] of [[0.022, 0.508, 0.874], [-0.228, 0.278, 0.892]]) {
      const p = Bi.world((a + b) / 2, y, 0), g = t.glassPane(b - a, 0.486, p.x, p.y, p.z);
      g.rotation.set(-Math.PI / 2, Bi.yaw(0), 0, 'YXZ'); g.material = lg; shop.add(g);
    }
  }
  col(Bi, -0.6, 0.6, 0, 0.9, -0.33, 0.33, 'metal');
  decal('pc9', 0.075, 0.056, 0.47, 0.6, 0.333, 0, { rz: -0.04 }); // (its price card taped on beside the maker's panel)
  Bi.pop();
  // ---- outside, under the awning: the ramune tub and the broom bucket out front, an umbrella stand by the door, the
  // newspaper rack, a taller stack of beer crates (the empties)
  vox('mk_ramune_tub', -14.6, 0, 14.38, Math.PI, { big: true, s: 0.8 });
  stock.push({ id: 'ramune', prop: 'ramune_bottle', restock: 30, units: [[-14.53, 15.5], [-14.35, 15.66], [-14.2, 15.52], [-14.05, 15.7], [-14.4, 15.8]].map(([x, z], i) => ({ p: new THREE.Vector3(-14.6 + (x + 14.3) * 0.8, 0.376, 14.38 + (z - 15.6) * 0.8), q: new THREE.Quaternion().setFromEuler(new THREE.Euler((i - 2) * 0.06, i, (i % 2 ? 0.1 : -0.08))), s: 1 })) });
  vox('mk_broom_bin', -15.25, 0, 14.62, 0.3, { big: true });
  stock.push({ id: 'broom', prop: 'broom', restock: 50, units: [[-13.66, 15.4, 0.12, 0.1, 0.3], [-13.58, 15.46, -0.1, 0.06, 1.8], [-13.6, 15.36, 0.04, -0.12, 3.4]].map(([x, z, rz, rx, ry]) => ({ p: new THREE.Vector3(x - 1.63, 0.03, z - 0.8), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), s: 1 })) });
  // the umbrella stand by the door (mk_fixtures2.py mk_umbrella_stand: a galvanised drum, its rim painted green, dented,
  // rusting at the foot) with three furled umbrellas in it, loose (PropPhysics: pull one out, knock them over); its
  // colliders: the floor and an octagon of wall, so a knocked umbrella leans on the rim and a dropped can lands inside
  const UMB = { x: -13.42, z: 14.72 }, Y = new THREE.Vector3(0, 1, 0);
  shop.add(lpModel('mk_umbrella_stand', UMB.x, 0, UMB.z, { ry: 0.4, mat: I }));
  for (const a of [0.4, 0.4 + Math.PI / 4]) t.game.physics.addBox({ center: new THREE.Vector3(UMB.x, 0.019, UMB.z), half: new THREE.Vector3(0.1, 0.019, 0.1), quat: new THREE.Quaternion().setFromAxisAngle(Y, a), material: 'metal' });
  for (let k = 0; k < 8; k++) {
    const a = 0.4 + (k * Math.PI) / 4;
    t.game.physics.addBox({ center: new THREE.Vector3(UMB.x + Math.sin(a) * 0.1325, 0.27, UMB.z + Math.cos(a) * 0.1325), half: new THREE.Vector3(0.057, 0.27, 0.0075), quat: new THREE.Quaternion().setFromAxisAngle(Y, a), material: 'metal' });
  }
  // each: its foot (x, z from the drum's centre), the way it leans (x, z) and how far, the way its hook turns
  for (const [id, fx, fz, lx, lz, tilt, hook] of [['lp_mk_umbrella_a', 0.035, 0.03, 0.55, -0.83, 0.18, 0.9], ['lp_mk_umbrella_b', -0.035, 0.025, -0.7, -0.7, 0.16, -2.2], ['lp_mk_umbrella_a', 0.0, -0.04, -0.98, 0.2, 0.17, 2.6]]) {
    const q = new THREE.Quaternion().setFromAxisAngle(_v.set(lz, 0, -lx).normalize(), tilt).multiply(new THREE.Quaternion().setFromAxisAngle(Y, hook));
    t.prop(id, UMB.x + fx, 0.05, UMB.z + fz, 0, { q });
  }
  Bi.push(-10.5, 0, 14.6, Math.PI);
  shop.add(lpModel('mk_news_rack', -10.5, 0, 14.6, { ry: Math.PI, mat: I }));
  for (const [y, id, n] of [[0.45, 'news_daily', 7], [0.75, 'news_sports', 6], [0.96, 'news_daily', 4]]) {
    for (let k = 0; k < n; k++) G.put(id, Bi, (R() - 0.5) * 0.012, y + k * 0.0122, (R() - 0.5) * 0.01, Math.PI / 2 + (R() - 0.5) * 0.05, {});
    col(Bi, -0.25, 0.25, y - 0.012, y, -0.19, 0.19, 'metal');
  }
  Bi.pop();
  // (the empties: a second column of crates beside the two by the side wall, see the end of this file)
  t.prop('beercrate', -10.3, 0, 13.98, Math.PI + 0.12);
  t.prop('beercrate', -10.3, 0.28, 13.98, Math.PI + 0.05);
  t.prop('beercrate', -9.95, 0.56, 14.4, 0.3);
  // the kuji stand beside the door (mk_fixtures2.py mk_kuji_stand: a ten-yen lucky-dip board of prize photos and pull
  // tabs on a little cabinet, the prizes clipped along its rail, the coin tin and pulled tabs on its counter)
  shop.add(lpModel('mk_kuji_stand', -11.2, 0, 14.45 - 0.015, { ry: Math.PI, mat: I }));
  Bi.push(-11.2, 0, 14.45, Math.PI); col(Bi, -0.33, 0.33, 0, 0.81, -0.22, 0.22); col(Bi, -0.28, 0.28, 0.81, 1.34, -0.21, -0.02); Bi.pop(); // (the cabinet, the board leaning at its back)
  vox('mk_tube_box', -14.45, 0, 17.88, 0.35, { big: true });
  stock.push({ id: 'tube', prop: 'tube_box', restock: 45, units: [[-14.5, 17.86, 0.06], [-14.42, 17.9, -0.05], [-14.46, 17.82, 0.02]].map(([x, z, tilt], i) => ({ p: new THREE.Vector3(x, 0.65 + i * 0.01, z), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, 0.35 + i * 0.4, Math.PI / 2 + tilt * 0.5, 'YXZ')), s: 1 })) });
  // floor clutter at the back west: cardboard, bundled newspapers, a carton of snacks
  prod('card2', 0.45, 0.34, 0.4, -14.0, 0, 17.62, 0.12);
  prod('card3', 0.38, 0.28, 0.36, -14.02, 0.34, 17.6, -0.2);
  vox('mk_snack_carton', -13.78, 0, 18.0, 0.1, { big: true, s: 0.85 });
  for (let i = 0; i < 16; i++) G.putWorld(i % 3 ? 'news_daily' : 'news_sports', -14.55 + (R() - 0.5) * 0.02, i * 0.0122, 17.42 + (R() - 0.5) * 0.02, new THREE.Quaternion().setFromAxisAngle(_v.set(0, 1, 0), 0.3 + (R() - 0.5) * 0.12));
  // signs over the door and on the windows
  decal('manbiki', 0.56, 0.12, (dx0 + dx1) / 2, 2.35, MK.ZI0 + 0.01, 0);
  decal('flypaper', 0.06, 0.5, -13.55, 2.28, 17.95, 0.4);
  decal('flypaper', 0.06, 0.5, -10.9, 2.26, 16.4, 1.2);

  // ---- outside: the red tobacco sign behind the east window, a standing ashtray by the door
  decal('tabako', 0.42, 0.16, -10.45, 1.95, z0 + 0.13, Math.PI);
  decal('tabakoBack', 0.42, 0.16, -10.45, 1.95, z0 + 0.133, 0); // (its painted steel back, seen from the shop; never the lettering mirrored)
  t.prop('mk_stand_ashtray', -13.7, 0, 14.5, 0.3, { block: true });

  // ---- fluorescent fixtures + the shop's one warm light
  for (const x of [-13.95, -11.0]) {
    shop.add(lpModel('lamp_fluoro', x, H1 - 0.14 - 0.035, 16.5, { ry: Math.PI / 2, size: 1.5, fit: 'z', mat: I })); // the fitting (a real model), screwed under the joists
    Bi.box(t.G, 0.05, 0.04, 1.4, x - 0.05, H1 - 0.215, 16.5, { tint: 0xfff6e8 }); // arch: the lit tubes (emissive strips) under the fitting
    Bi.box(t.G, 0.05, 0.04, 1.4, x + 0.05, H1 - 0.215, 16.5, { tint: 0xfff6e8 }); // arch: the lit tubes (emissive strips) under the fitting
  }
  // (exposure: it used to be 8.5 at 0.55 m under the ceiling, which blew the ceiling out to white and bloomed into a
  // haze over the counter; lower and softer it lights the stock and the counter the same, the ceiling 2.5x less.
  // By day it is turned down further (update below): daylight from the shop front does part of the work.)
  const LAMP_I = 6.2;
  const L = new THREE.PointLight(0xfff0d8, LAMP_I, 9.5, 1.4);
  L.position.set(-12.5, 2.08, 16.65); // over the shop floor, clear of the old man's hat behind the counter
  t.add(L);

  // ---- assemble: batch + two merged voxel meshes + the TV screen
  Bi.build(shop);
  G.build(shop);
  const vm = t.indoorVoxel();
  // props drawn with a model (src/data/propModels.js) keep their own textured materials, one mesh each: the merge below
  // only carries the six voxel materials, so a model's groups would be dropped and the prop would vanish
  const modelled = (list) => list.filter((it) => {
    if (!propAsset(it.id)) return true;
    const mesh = propMesh(it.id, { castShadow: false });
    if (Array.isArray(mesh.material)) mesh.material = mesh.material.map((mt) => (mt?.isMeshStandardMaterial ? t.indoor(mt) : mt));
    mesh.position.set(it.x, it.y, it.z); mesh.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ'); mesh.scale.setScalar(it.s || 1);
    mesh.receiveShadow = true;
    shop.add(mesh);
    return false;
  });
  const fixtures = mergeVoxelProps(modelled(big), vm), detail = mergeVoxelProps(modelled(small), vm);
  fixtures.name = 'mikawaya:fixtures'; detail.name = 'mikawaya:detail';
  for (const mm of [fixtures, detail]) if (mm.geometry?.attributes?.position?.count) shop.add(mm); // (all modelled: nothing left to merge)
  const tv = tvScreen();
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.235, 0.19), new THREE.MeshBasicMaterial({ map: tv.tex, color: 0xc8c8c8 }));
  _q.setFromEuler(_e.set(0, 2.2, 0));
  scr.position.set(-0.06, 0.22, 0.222).applyQuaternion(_q).add(_v.set(-14.55, YP + 0.38, 18.78));
  scr.quaternion.copy(_q);
  scr.userData.noRim = true;
  shop.add(scr);

  t.cornerShop = {
    counter,
    keeper: { pos: new THREE.Vector3(MK.seat.x, 0, MK.seat.z), rotY: Math.PI },
    seat: { pos: new THREE.Vector3(MK.seat.x, 0, MK.seat.z), rotY: Math.PI + 0.12, y: YP },
    inside: { minX: XI0, maxX: XI1, minZ: z0, maxZ: ZI1 },
    door: { x0: dx0, x1: dx1, z: z0 },
    stock,
    tv: { pos: new THREE.Vector3(-14.55, YP + 0.62, 18.78) },
    ashtray: new THREE.Vector3(-11.32, YP + 0.05, 18.42),
    light: L,
    detail,
    tris: { fixtures: fixtures.userData.tris, detail: detail.userData.tris },
    goods: G,
    /** Per frame (from the plugin): the TV, and the small clutter only when you're close enough to see it. */
    update(dt, pp) {
      L.intensity = LAMP_I * (0.72 + 0.28 * (t.game.lighting?.state?.night ?? 1));
      const d = Math.hypot(pp.x - -12.4, pp.z - 17.2);
      detail.visible = d < 11;
      scr.visible = d < 16;
      if (scr.visible) tv.update(dt);
      // the oden simmering: a wisp of pixel steam off one of its wells now and then, while you're near enough to see it
      if (d < 9 && (this.steamT = (this.steamT ?? 0) - dt) <= 0 && t.game.effects) {
        this.steamT = 0.28 + Math.random() * 0.25;
        const fx = t.game.effects, wx = (Math.random() < 0.5 ? -1 : 1) * (0.06 + Math.random() * 0.12), wz = (Math.random() - 0.5) * 0.2;
        fx.emit({ sprite: 'steam', x: ODEN.x + wx, y: 0.94, z: ODEN.z + wz, vx: (Math.random() - 0.5) * 0.03, vy: 0.16 + Math.random() * 0.06, vz: (Math.random() - 0.5) * 0.03, drag: 0.6, gravity: -0.04, color: Math.random() < 0.5 ? 0xf2f2ee : 0xe4e4e0, life: 1.6 + Math.random() * 0.8, size: 0.09 + Math.random() * 0.04, flip: true, fade: 0.45, fadeIn: 0.15, alpha: 0.75 });
      }
    },
  };

  // ---- collisions (player) + physics boxes (dropped things land on the counter, table, back room)
  const P = t.game.player;
  const o = (a, b, c, d) => P.addObstacle(a, b, c, d);
  o(x0, dx0, z0 - 0.08, z0 + 0.24); o(dx1, x1, z0 - 0.08, z0 + 0.24);
  o(x0, x0 + 0.27, z0, z1); o(x1 - 0.27, x1, z0, z1); o(x0, x1, z1 - 0.28, z1);
  o(XI0, XI0 + 0.5, 15.2, 18.15); // west shelving
  o(-14.25, -13.5, 15.88, 17.32); // the island
  o(XI0, -13.62, 17.3, 18.15); // floor clutter, tube box
  o(-14.75, -13.61, 15.18, 15.71); // the magazine stand
  o(-15.07, -14.13, 13.96, 14.8); o(-15.42, -15.08, 14.46, 14.78); o(-13.7, -13.14, 14.44, 15.0); o(-10.77, -10.23, 14.39, 14.81); o(-11.55, -10.85, 14.2, 14.7); // outside: the tub, the brooms, the umbrellas, the news rack, the kuji stand
  o(ODEN.x - 0.31, ODEN.x + 0.3, ODEN.z - 0.23, ODEN.z + 0.25); // the oden
  o(-11.42, -10.18, 15.19, 15.93); o(-10.15, XI1, 15.2, 15.78); // ice-cream chest, phone
  o(-10.2, XI1, 16.03, 17.07); o(-10.4, XI1, 17.08, 18.05); // sweets case, drinks cooler
  o(-12.97, -11.33, 17.03, 17.63); // the counter
  o(-12.97, -11.2, 17.63, 18.15); // behind the counter: the old man's knees
  o(XI0, XI1, 18.12, ZI1); // the raised back room
  const ph = t.game.physics;
  for (const [cxx, czz, hx, hz] of [[x0 + 0.125, (z0 + z1) / 2, 0.125, (z1 - z0) / 2], [x1 - 0.125, (z0 + z1) / 2, 0.125, (z1 - z0) / 2], [cx, z1 - 0.125, (x1 - x0) / 2, 0.125]]) {
    ph.addBox({ center: new THREE.Vector3(cxx, 1.5, czz), half: new THREE.Vector3(hx, 1.5, hz), material: 'concrete' });
  }
  ph.addBox({ center: new THREE.Vector3(ctr.x, 0.48, ctr.z), half: new THREE.Vector3(0.82, 0.48, 0.3), material: 'wood' });
  ph.addBox({ center: new THREE.Vector3((XI0 + XI1) / 2, YP / 2, (ZP + ZI1) / 2), half: new THREE.Vector3((XI1 - XI0) / 2, YP / 2, (ZI1 - ZP) / 2), material: 'wood' });
  // (the island, the gondola, the cases, the cooler, the stands: board by board where the stock sits on them, above)
}

/** The building: walls, shopfront, signboard, awning, the dwelling upstairs, the alley side (merged with the town). */
function buildShell(t, B, m, I, cx) {
  const { x0, x1, z0, z1, H1, dx0, dx1 } = MK;
  // the shell and shop front are a lowpix model (art/lowpix/world_arch/_src/mikawaya.py) unless it failed to load;
  // the glass, posters, the lit signboard and the interior finishes stay here
  const lp = !!archPlace('mikawaya_shell', t.group, { cast: false });
  if (!lp) {
    // threshold
    B.box(m.metal, dx1 - dx0 + 0.2, 0.025, 0.12, (dx0 + dx1) / 2, 0, z0 + 0.02, { tint: 0xb8bcc0 });
    // shell: side walls (both floors), back wall, ceiling / 2F floor
    for (const [xa, xb] of [[x0, x0 + 0.25], [x1 - 0.25, x1]]) {
      B.box(m.mortar, 0.25, H1 + 0.1, z1 - z0, (xa + xb) / 2, 0, (z0 + z1) / 2, { uv: [0, 0], ao: 0.15 });
    }
    B.box(m.mortar, x1 - x0, H1 + 0.1, 0.25, cx, 0, z1 - 0.125, { ao: 0.15 });
  }
  // interior finishes: wainscot + plaster on the inner faces
  for (const sx of [-1, 1]) {
    const wx = sx < 0 ? x0 + 0.26 : x1 - 0.26;
    B.box(I(m.koshi), 0.02, 0.9, z1 - z0 - 0.3, wx, 0, (z0 + z1) / 2, { k: 0.9 }); // arch: the wainscot
    B.box(I(m.shikkui), 0.02, H1 - 0.9, z1 - z0 - 0.3, wx, 0.9, (z0 + z1) / 2, { k: 0.9 });
  }
  B.box(I(m.shikkui), x1 - x0 - 0.5, H1, 0.02, cx, 0, z1 - 0.26, { k: 0.85 });
  B.box(I(m.ceil), x1 - x0 - 0.5, 0.06, z1 - z0 - 0.3, cx, H1 - 0.06, (z0 + z1) / 2 + 0.02, { k: 0.9 });
  for (const z of [16.0, 17.2, 18.4, 19.4]) B.box(I(m.wood), x1 - x0 - 0.5, 0.08, 0.1, cx, H1 - 0.14, z, { k: 0.75 }); // exposed joists
  B.box(I(m.wood), x1 - x0 - 0.6, 0.02, 0.2, cx, 2.3, z0 + 0.21, { k: 0.8 });
  if (!lp) B.box(m.wood, x1 - x0 - 0.5, 0.22, z1 - z0, cx, H1, (z0 + z1) / 2, { k: 0.8 });
  // shopfront: piers, kick panels, display windows, transom, door frame, open sliding doors
  if (!lp) for (const [a, b] of [[x0, x0 + 0.3], [x1 - 0.3, x1]]) B.box(m.mortar, b - a, H1 + 0.1, 0.28, (a + b) / 2, 0, z0 + 0.14, { ao: 0.2 });
  for (const [a, b] of [[x0 + 0.3, dx0], [dx1, x1 - 0.3]]) {
    if (!lp) {
      B.box(m.pv, b - a, 0.6, 0.2, (a + b) / 2, 0, z0 + 0.1, { tint: 0x8a6a4a });
      B.box(m.metal, b - a, 0.05, 0.24, (a + b) / 2, 0.6, z0 + 0.1, { tint: 0xb8bcc0 });
      B.box(m.metal, 0.05, 1.6, 0.06, (a + b) / 2, 0.65, z0 + 0.1, { tint: 0xb8bcc0 });
      for (const sx of [a + 0.025, b - 0.025]) B.box(m.metal, 0.05, 1.6, 0.08, sx, 0.65, z0 + 0.1, { tint: 0xb8bcc0 });
    }
    t.add(t.glassPane(b - a, 1.6, (a + b) / 2, 0.65 + 0.8, z0 + 0.1));
  }
  if (!lp) {
    B.box(m.metal, x1 - x0 - 0.6, 0.06, 0.24, cx, 2.25, z0 + 0.1, { tint: 0xb8bcc0 });
    B.box(m.wood, x1 - x0 - 0.6, 0.6, 0.2, cx, 2.31, z0 + 0.1);
    for (const sx of [dx0, dx1]) B.box(m.metal, 0.06, 2.25, 0.12, sx, 0, z0 + 0.06, { tint: 0xa8acb0 });
  }
  // the two door leaves, slid open in front of the windows
  for (const [a, b] of [[dx0 - 0.85, dx0 - 0.02], [dx1 + 0.02, dx1 + 0.85]]) {
    if (!lp) {
      for (const sx of [a, b]) B.box(m.pv, 0.05, 2.18, 0.05, sx, 0.03, z0 - 0.04, { tint: 0xa8acb0 });
      for (const y of [0.03, 2.16]) B.box(m.pv, b - a, 0.05, 0.05, (a + b) / 2, y, z0 - 0.04, { tint: 0xa8acb0 });
      B.box(m.pv, b - a, 0.04, 0.05, (a + b) / 2, 0.95, z0 - 0.04, { tint: 0xa8acb0 });
    }
    t.add(t.glassPane(b - a - 0.05, 2.1, (a + b) / 2, 1.08, z0 - 0.04));
  }
  // posters taped in the windows, facing the street (tools/bake-print.py winFest / winLive: real photos, pixel type),
  // and from inside, their backs: the print showing through the paper, mirrored and faint
  const A = mikawayaAtlas();
  if (!t.mats.has('mkWin')) {
    t.mats.set('mkWin', new THREE.MeshStandardMaterial({ map: A.tex, vertexColors: true, roughness: 0.9 }));
    t.mats.set('mkWinB', I(new THREE.MeshStandardMaterial({ map: A.tex, vertexColors: true, roughness: 0.95 })));
  }
  const poster = (key, x, y, z, ry, mat) => {
    const g = new THREE.PlaneGeometry(0.42, 0.64), uv = g.attributes.uv, r = A.uv(key);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, r[0] + uv.getX(i) * (r[2] - r[0]), r[1] + uv.getY(i) * (r[3] - r[1]));
    g.rotateY(ry); g.translate(x, y + 0.32, z);
    B.geo(t.mats.get(mat), g, {});
  };
  for (const [key, x] of [['winFest', -14.6], ['winLive', -10.4]]) { poster(key, x, 1.0, z0 + 0.13, Math.PI, 'mkWin'); poster(key + 'B', x, 1.0, z0 + 0.134, 0, 'mkWinB'); }
  // signboard, awning and the dwelling upstairs
  // the signboard: a real moulded board (r6 signboard, stretched to the shop's width), the lit print set in its frame
  t.add(lpModel('signboard', cx, H1 + 0.18, z0 - 0.1, { ry: Math.PI, size: [x1 - x0 + 0.1, 0.8, 0.2], fit: 'stretch' }));
  const sign = t.vmesh(new THREE.PlaneGeometry(x1 - x0 - 0.15, 0.6), t.T('mikawaya', 2560, 324, { glow: 0.55, rough: 0.4 }));
  sign.position.set(cx, H1 + 0.57, z0 - 0.16); sign.rotation.y = Math.PI; // (in the frame, in front of its recessed back)
  t.add(sign);
  if (!lp) {
    B.box(m.metal, x1 - x0 + 0.2, 0.06, 0.16, cx, H1 + 0.98, z0 - 0.16, { tint: 0x3a3c40 });
    const aw = t.awningMat();
    for (let j = 0; j < 3; j++) B.box(aw, x1 - x0 - 0.3, 0.07, 0.9 - j * 0.28, cx, 2.3 + j * 0.07, z0 - (0.9 - j * 0.28) / 2, { uv: [0.2, 0] });
    B.box(aw, x1 - x0 - 0.3, 0.22, 0.03, cx, 2.1, z0 - 0.9, { uv: [0.2, 0] });
  }
  t.house({ x: cx, z: z0, w: x1 - x0, d: z1 - z0, side: -1, y0: H1 + 0.22, floors: 1, h1: 2.5, wallA: m.wallCream, roofM: m.roofGrey, antenna: 1.6,
    win: [[0, -1.4, 1.6, 1.1, 'lit', { tobukuro: -1, sill: 0.8 }], [0, 1.5, 1.4, 1.0, 'lit2', { sill: 0.8 }], [0, 2.5, 1.2, 1.0, 'lit3', { face: 'l', sill: 0.8, clean: true }], [0, 2.5, 1.0, 1.0, 'dark', { face: 'r', sill: 0.8 }]] });
  // side (alley) wall details: a frosted window, an AC unit, the back door lamp
  B.box(t.win.frost, 0.8, 0.6, 0.1, x1, 1.6, 18.4, { unit: true, ry: Math.PI / 2 }); // arch: a frosted window
  t.prop('propane', x1 + 0.22, 0, 17.4, Math.PI / 2);
  t.prop('beercrate', -9.95, 0, 14.4, 0.15);
  t.prop('beercrate', -9.95, 0.28, 14.4, -0.1);
  t.prop('sign_stand', -13.72, 0, 13.58, Math.PI - 0.25, { block: true }); // (out by the kerb: the kuji stand has its place by the door)
}
