// Mikawa-ya's stock as real packs: snack bags, cup noodles, PET bottles, cans, tins, gable cartons, tuck boxes, eggs,
// rice sacks, detergent jugs, blister cards, magazines and newspapers (Blender templates, art/lowpix/world/made/mk_goods.py
// -> public/models/made/gd_<t>.glb), every product with its own printed label (tools/bake-mkgoods.py: Open Images photos
// in pixel type -> public/img/print/mkgoods.webp, src/data/mkgoods.json).
//   - one InstancedMesh per template and level of detail; a per-instance attribute (aLbl) moves the template's UVs onto
//     the product's label rect in the atlas, so a whole shelf of different products is one draw
//   - the instancers join the town's culler (src/world/propCull.js) with their LOD1 twin: near packs draw LOD0, the rest
//     LOD1; back rows switch later
//   - every pack is a loose thing for src/game/PropPhysics.js (userData.loose): it stays instanced until you touch it
//     (look at it within reach, sweep it, or something moving bumps it), then becomes its own rigid body you can grab,
//     drag and throw; knocked-down stock is not saved (Mikawa-san tidies up)
//   const G = new MikawayaGoods(town);  G.put(id, frame, lx, ly, lz, lry, o) / G.fill(frame, a, b, y, depth, hMax, pool, o)
//   G.build(parent)   once, after the shop is stocked
//   o.fixed: display stock behind glass (the sweets case, the counter window, the drinks cooler): its own instancers, not
//   loose (you see it, you can't knock it about)
import * as THREE from 'three';
import GD from '../data/mkgoods.json';
import { loadAsset } from '../kit/assets.js';
import { printTexture } from '../gfx/printAtlas.js';
import { InstanceCuller } from './propCull.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const GOODS = GD.products;
const TEMPL = new Map();
await Promise.all(Object.entries(GD.templates).map(([t, T]) => loadAsset(T.model).then((a) => {
  const g = {};
  for (const m of a.children) g[m.name.split(':')[1]] = m.geometry;
  if (!g.lod0) return;
  g.lod0.computeBoundingBox();
  const B = g.lod0.boundingBox; // (the model's real front and back, as fractions of its nominal depth: a cup's lid tab, a
  // detergent box's handle stand proud of it, and the rows are spaced by these so nothing is stocked interpenetrating)
  TEMPL.set(t, { lod0: g.lod0, lod1: g.lod1 || g.lod0, size: T.size, rough: T.rough, zf: Math.max(0.5, B.max.z / T.size[2]), zb: Math.max(0.5, -B.min.z / T.size[2]) });
}).catch(() => {})));

// physics per template: density of the bounds (kg/m^3), friction, bounce, impact sound
const PHYS = {
  bag: { d: 60, f: 0.75, e: 0.04, s: 'soft' }, cup: { d: 160, f: 0.55, e: 0.14, s: 'capsule', ad: 5 }, pet: { d: 1000, f: 0.45, e: 0.18, s: 'capsule' },
  can: { d: 1000, f: 0.42, e: 0.2, s: 'metal' }, tin: { d: 1100, f: 0.45, e: 0.16, s: 'metal' }, gable: { d: 900, f: 0.55, e: 0.08, s: 'wood' },
  box: { d: 260, f: 0.6, e: 0.08, s: 'wood' }, eggs: { d: 380, f: 0.5, e: 0.1, s: 'capsule' }, rice: { d: 820, f: 0.85, e: 0.02, s: 'soft' },
  deterg: { d: 900, f: 0.5, e: 0.12, s: 'capsule' }, blister: { d: 160, f: 0.5, e: 0.1, s: 'capsule' }, mag: { d: 640, f: 0.6, e: 0.04, s: 'wood' },
  news: { d: 600, f: 0.65, e: 0.03, s: 'wood' },
};
// (ad: angular damping, a light cup on its rim stops rocking instead of see-sawing for seconds)
const LIFT = { box: 0.0025 / 0.15 }; // (of its height: a tuck box's closure stands sprung that far up at the front, mk_goods.py)
const STACK = { box: 3, tin: 3, cup: 2, mag: 6, news: 6, eggs: 2 }; // how high a facing may be piled
const LOD_NEAR = 3.4; // m: LOD0 within this (back rows within LOD_NEAR * 0.6)
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _c = new THREE.Vector3(), _s = new THREE.Vector3();

function rng(seed) { let x = seed >>> 0 || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; }

/** The template material: the atlas, the label rect per instance (aLbl: x, y, w, h of the atlas, v down). */
function goodsMaterial(t, rough) {
  const map = printTexture('mkgoods');
  map.flipY = false; // (glTF UVs: v runs down the label)
  const m = new THREE.MeshStandardMaterial({ map, roughness: rough, metalness: 0 });
  m.name = 'mkgoods:' + t;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <uv_pars_vertex>', '#include <uv_pars_vertex>\n#ifdef USE_INSTANCING\nattribute vec4 aLbl;\n#endif')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_INSTANCING\nvMapUv = aLbl.xy + uv * aLbl.zw;\n#endif');
  };
  m.customProgramCacheKey = () => 'mkgoods';
  return m;
}
function lbl(p) {
  const [W, H] = GD.size, [x, y, w, h] = p.rect;
  return [(x + 0.5) / W, (y + 0.5) / H, (w - 1) / W, (h - 1) / H];
}

export class MikawayaGoods {
  constructor(town) {
    this.t = town;
    this.list = new Map(); // template -> [{ id, m (Matrix4), back }]
    this.R = rng(1975);
    this.count = 0;
  }
  has(id) { return !!GOODS[id] && TEMPL.has(GOODS[id].t); }
  size(id) { return GOODS[id].size; }

  /** One pack, bottom centre at world (x, y, z), turned by quaternion q (front = +z). o.back: a back-row pack (switches
   *  to LOD1 sooner); o.fixed: behind glass, never loose. */
  putWorld(id, x, y, z, q, o = {}) {
    const p = GOODS[id];
    if (!p || !TEMPL.has(p.t)) return false;
    const T = TEMPL.get(p.t), [w, h, d] = p.size;
    _s.set(w / T.size[0], h / T.size[1], d / T.size[2]);
    const m = new THREE.Matrix4().compose(_v.set(x, y, z), q, _s);
    const key = o.fixed ? p.t + ':fix' : p.t;
    if (!this.list.has(key)) this.list.set(key, []);
    this.list.get(key).push({ id, m, back: !!o.back });
    this.count++;
    return true;
  }
  /** A pack in a local frame (F: the shop's batch with world() / yaw()), bottom centre at (lx, ly, lz), turned lry; o.rx /
   *  o.rz tip it (o.rest: then lift it so its lowest corner sits at ly). */
  put(id, F, lx, ly, lz, lry = 0, o = {}) {
    const p = GOODS[id];
    if (!p) return false;
    _q.setFromEuler(_e.set(o.rx || 0, F.yaw(lry), o.rz || 0, 'YXZ'));
    const w = F.world(lx, ly, lz);
    if (o.rx || o.rz) { // resting on its side / back: its lowest corner on the surface, its middle where asked
      const [sx, sy, sz] = p.size;
      let lo = Infinity;
      for (const a of [-1, 1]) for (const b of [0, 1]) for (const c of [-1, 1]) lo = Math.min(lo, _v.set(a * sx / 2, b * sy, c * sz / 2).applyQuaternion(_q).y);
      _c.set(0, sy / 2, 0).applyQuaternion(_q);
      w.x -= _c.x; w.z -= _c.z; w.y -= lo;
    }
    return this.putWorld(id, w.x, w.y, w.z, _q.clone(), o);
  }

  /**
   * Stock a shelf in frame F: local x from a to b, the shelf top at y, its front edge at z = 0 and `depth` back into -z,
   * hMax clear above it. pool: product ids, set in blocks of 1-3 facings each (as a shop faces them up), each facing as
   * many rows deep as fit and piled where the pack allows; a little irregular: a nudge and a turn per pack, a facing now
   * and then sold down to its back rows, the odd pack fallen over at the front.
   * o: { gap (between facings), rows (max), jitter (scale), tip (chance), sold (chance), stack (max pile), front (z of the
   *      first row, default -0.008), seq (take the pool in order) }
   */
  fill(F, a, b, y, depth, hMax, pool, o = {}) {
    const R = this.R, gap = o.gap ?? 0.006, J = o.jitter ?? 1;
    let x = a + 0.004, k = Math.floor(R() * pool.length), n = 0;
    const ok = pool.filter((id) => this.has(id) && GOODS[id].size[1] <= hMax);
    if (!ok.length) return 0;
    while (x < b - 0.02) {
      const id = o.seq ? ok[k++ % ok.length] : ok[(k += 1 + Math.floor(R() * 2)) % ok.length];
      const P = GOODS[id], [w, h, d] = P.size;
      const faces = Math.max(1, Math.min(o.faces ?? 3, 1 + Math.floor(R() * (w < 0.08 ? 4 : w < 0.14 ? 3 : 2))));
      for (let f = 0; f < faces; f++) {
        if (x + w > b) break;
        const cx = x + w / 2, z0 = o.front ?? -0.008;
        const rows = Math.max(1, Math.min(o.rows ?? 4, Math.floor((depth - 0.01) / (d + 0.004))));
        const pile = Math.max(1, Math.min(o.stack ?? STACK[P.t] ?? 1, Math.floor((hMax - 0.01) / h)));
        const sold = R() < (o.sold ?? 0.1);
        const tip = !sold && R() < (o.tip ?? 0.035) && (P.t === 'bag' || P.t === 'box' || P.t === 'pet' || P.t === 'can' || P.t === 'cup');
        let zr = z0;
        const T = TEMPL.get(P.t), df = d * T.zf, db = d * T.zb, dr = df + db + 0.004; // (front and back of the real model)
        for (let r = 0; r < rows; r++) {
          if (r === 0 && sold) { zr -= dr; continue; }
          const jz = (R() - 0.5) * 0.008 * J, jx = (R() - 0.5) * 0.006 * J, jr = (R() - 0.5) * (P.t === 'bag' ? 0.14 : 0.07) * J;
          if (r === 0 && tip) { // fallen over at the front: on its back, the top toward the shelf's back
            if (zr - h < -depth || h > depth * 0.7) { zr -= dr; continue; }
            this.put(id, F, cx + jx, y, zr - h / 2, jr * 1.5, { rx: -Math.PI / 2, fixed: o.fixed });
            zr -= h + 0.006;
            n++;
            continue;
          }
          if (zr - df - db < -depth) break;
          for (let s = 0; s < pile; s++) {
            if (s > 0 && R() < 0.25) break;
            this.put(id, F, cx + jx + (s ? (R() - 0.5) * 0.006 : 0), y + s * h * (1 + (LIFT[P.t] || 0)), zr - df + jz, jr + (s ? (R() - 0.5) * 0.06 : 0), { back: r > 0, fixed: o.fixed });
            n++;
          }
          zr -= dr;
        }
        x += w + gap;
      }
      x += gap * 0.5;
    }
    return n;
  }

  /** Make the instancers (LOD0 joins the culler and PropPhysics; LOD1 is its distant twin). */
  build(parent) {
    const t = this.t, cull = (t.cull ||= new InstanceCuller());
    this.mats = new Map();
    this.ims = [];
    this.buildFixed(parent);
    for (const [key, list] of this.list) {
      const tk = key.split(':')[0], fixed = key !== tk, T = TEMPL.get(tk), n = list.length;
      if (fixed) continue; // (merged: buildFixed)
      const mat = this.mats.get(tk) || t.indoor(goodsMaterial(tk, T.rough));
      this.mats.set(tk, mat);
      const mk = (geo, lod) => {
        const L = new Float32Array(n * 4);
        list.forEach((it, i) => L.set(lbl(GOODS[it.id]), i * 4));
        const attr = new THREE.InstancedBufferAttribute(L.slice(), 4);
        attr.setUsage(THREE.DynamicDrawUsage);
        const g = geo.clone(); // (its own geometry: the instanced label attribute lives on it)
        g.setAttribute('aLbl', attr);
        const im = new THREE.InstancedMesh(g, mat, n);
        list.forEach((it, i) => im.setMatrixAt(i, it.m));
        im.castShadow = false; im.receiveShadow = true;
        im.matrixAutoUpdate = false;
        im.name = 'mkgoods:' + key + (lod ? ':lod1' : '');
        im.computeBoundingSphere();
        parent.add(im);
        return { im, attr, base: L };
      };
      const A = mk(T.lod0, 0), B = mk(T.lod1, 1);
      const bias = new Float32Array(n);
      list.forEach((it, i) => { bias[i] = it.back ? 0.6 : 1; });
      // single packs (a grabbed / knocked one): the LOD0 shape with its label baked into its UVs
      const singles = new Map();
      const single = (i) => {
        const id = list[i].id;
        if (!singles.has(id)) {
          const g = T.lod0.clone(), uv = g.attributes.uv, [x, y, w, h] = lbl(GOODS[id]);
          for (let j = 0; j < uv.count; j++) uv.setXY(j, x + uv.getX(j) * w, y + uv.getY(j) * h);
          g.computeBoundingSphere();
          singles.set(id, g);
        }
        const m = new THREE.Mesh(singles.get(id), mat);
        m.castShadow = false; m.receiveShadow = true;
        return m;
      };
      const ph = PHYS[tk] || PHYS.box;
      if (!fixed) A.im.userData.loose = {
        kind: 'gd_' + tk, touch: true, noSave: true, single,
        name: (i) => GOODS[list[i].id].name, mat: () => ph,
        hung: tk === 'blister' ? () => true : null,
        product: (i) => list[i].id,
      };
      cull.add(A.im, { lod: { im: B.im, dist: LOD_NEAR, bias, attrs: [{ attr: B.attr, base: B.base, k: 4 }] }, attrs: [{ attr: A.attr, base: A.base, k: 4 }] });
      this.ims.push(A.im, B.im);
    }
    return this;
  }
  /** The display stock behind glass (o.fixed: the cooler, the sweets case, the counter window) never comes loose: each
   *  fixture's packs baked into one mesh per LOD (labels in the UVs, one material) under a THREE.LOD, instead of an
   *  instancer pair per template (draw calls). */
  buildFixed(parent) {
    const cells = new Map();
    for (const [key, list] of this.list) {
      if (!key.endsWith(':fix')) continue;
      const T = TEMPL.get(key.split(':')[0]);
      for (const it of list) {
        _v.setFromMatrixPosition(it.m);
        const ck = Math.floor(_v.x / 1.2) * 4096 + Math.floor(_v.z / 1.2);
        if (!cells.has(ck)) cells.set(ck, { at: new THREE.Vector3(), n: 0, parts: [[], []] });
        const c = cells.get(ck);
        c.at.add(_v); c.n++;
        [T.lod0, T.lod1].forEach((geo, l) => {
          const g = new THREE.BufferGeometry(), [x, y, w, h] = lbl(GOODS[it.id]);
          for (const a of ['position', 'normal', 'uv']) g.setAttribute(a, geo.attributes[a].clone());
          if (geo.index) g.setIndex(geo.index.clone());
          const uv = g.attributes.uv;
          for (let j = 0; j < uv.count; j++) uv.setXY(j, x + uv.getX(j) * w, y + uv.getY(j) * h);
          g.applyMatrix4(it.m);
          c.parts[l].push(g);
        });
      }
    }
    if (!cells.size) return;
    const mat = this.t.indoor(goodsMaterial('fixed', 0.55));
    for (const c of cells.values()) {
      c.at.divideScalar(c.n);
      const lod = new THREE.LOD();
      lod.name = 'mkgoods:fixed';
      lod.position.copy(c.at);
      c.parts.forEach((ps, l) => {
        const g = mergeGeometries(ps.every((p) => p.index) ? ps : ps.map((p) => (p.index ? p.toNonIndexed() : p)), false);
        g.translate(-c.at.x, -c.at.y, -c.at.z);
        g.computeBoundingSphere();
        const m = new THREE.Mesh(g, mat);
        m.name = 'mkgoods:fixed' + (l ? ':lod1' : '');
        m.castShadow = false; m.receiveShadow = true;
        lod.addLevel(m, l ? LOD_NEAR + 0.6 : 0);
      });
      parent.add(lod);
    }
  }
  stats() {
    const out = {};
    for (const [key, l] of this.list) out[key] = l.length;
    return { total: this.count, ...out };
  }
}
