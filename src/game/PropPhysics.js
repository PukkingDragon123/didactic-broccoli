// Physical props: the world's small and medium things (cups, bottles, cans, cartons, crates, toys, books, tools,
// cushions, buckets, plushies, the piggy bank...) become rigid boxes in game.physics (src/core/physics.js) that you can
// knock over, grab, carry and throw (src/game/Drag.js). Big furniture stays static.
//   - candidates: every instance of the town / garage prop instancers (InstancedMesh 'props:<id>' / 'garageMess:<id>',
//     culled by src/world/propCull.js) whose model is a small or medium thing (by name and size); collider = its
//     rotated model bounds, mass from its volume and material, friction / bounce per material
//   - lazy: an instance becomes its own mesh + body only when you come near (`NEAR`), and goes back into its
//     instanced buffer (where it now lies) once you're far away and it has gone to sleep, so draw calls and bodies stay
//     few; bodies are created asleep at their placed pose (settled: nothing jitters or floats), and wake when hit,
//     grabbed or when what they stand on moves
//   - support: a thing standing on a model with no physics box of its own (a shelf board, a stool, a crate) gets a
//     thin static "patch" collider under it, found by a short ray down; hung or floating things stay static; anything
//     sunk into a static box stays static too
//   - decor pieces placed with the builder (src/build/Decor.js) that stand on surfaces (the piggy bank, plush, radios...)
//     are physical the same way; moved pieces write their new pose back into the save
//   - moved props persist: game.state.props.moved[key] = [x, y, z, qx, qy, qz, qw] (key: instancer name # index)
//   dbg.props: { stats(), near(), audit() }
import * as THREE from 'three';
import { Game } from './Game.js';
import { audio } from '../core/audio.js';
import { ensureState } from './stateExt.js';
import { PROPS } from '../world/props.js';

const NEAR = 5.5; // m: extract instances this close to the player
const FAR = 11; // m: put sleeping ones back beyond this
const MAX_LIVE = 180;
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _box = new THREE.Box3(), _box2 = new THREE.Box3();
const DOWN = new THREE.Vector3(0, -1, 0);

// what counts as a loose thing (matched on the prop id and its model id)
const INCLUDE = /(cup|mug|bottle|ramune|_can|can_|^can|tin|jar|box|carton|crate|toy|capsule|book|ledger|news|paper|magazine|manga|tool|wrench|hammer|cushion|pillow|zabuton|puff|bucket|pail|piggy|plush|teddy|bear|doll|ball|basket|bag|sack|kettle|thermos|teapot|radio|cassette|boombox|tape|phone|helmet|daruma|maneki|batter|spray|paint|jerry|milk|watering|robot|train|soroban|camera|cactus|planter|plant_small|pot\b|_pot|dustpan|stool|fan\b|_fan|noodle|bowl|glass|vase|rag|cone|figure|kokeshi|clock|comb|lunch|bento|snack|candy|drink|soda|juice|beer|sake|tea|coffee|tray|tub|cooler|pan\b|_pan\b|ladle|sponge|brush|shoe|sandal|geta|umbrella|hat|cap\b|_cap|glove|towel|cloth|scarf|plushie|keg|apple|melon|fruit|veg|lantern_s|frame_s)/;
const EXCLUDE = /(shelf|rack|desk|table|bench|cabinet|machine|fridge|vend|door|window|sign|poster|calendar|mirror|dartboard|jacket|curtain|bicycle|bike|bulb|chochin|lantern(?!_s)|chest|ladder|hand_truck|truck|register|cointray|coin_tray|\btv|_tv|wastebin|_bin|bin_|broombin|cart\b|counter|stand|post|pole|board|tree|bush|hedge|wall|fence|^gk_|fire_alarm|heater|aircon|meter|mailbox|kamidana|shrine|altar|bed\b|sofa|tatami|futon|rug|_mat|mat_|car\b|_car|van\b|scooter|moto|light|wire|cable|pipe|vent|stair|step|crane|tyre|tire|workbench|gate|roof|awning|noren|banner|flag|kotatsu|chabudai|tansu|wardrobe|piano|cooker|microwave|stove|sink|toilet|bath|washer|dryer|safe\b|atm|phone_booth|booth|shutter|garage|house|building|tank|drum|pallet|cat\b|cat_|stray|dog|pigeon|bird|crow|fountain|fire_|spring|panda|rider|statue|jizo|bollard)/;
// material guesses: density of the bounds (kg/m^3), friction, bounce, impact sound
const MATS = [
  [/stool/, { d: 55, f: 0.55, e: 0.1, s: 'wood' }],
  [/fan|jerry|crate|planter|bucket|pail/, { d: 90, f: 0.5, e: 0.12, s: 'metal' }],
  [/plush|teddy|bear|doll|cushion|pillow|zabuton|puff|towel|cloth|scarf|glove|hat|cap|rag|sponge|bag|sack/, { d: 70, f: 0.85, e: 0.04, s: 'soft' }],
  [/bottle|ramune|glass|jar|vase|bowl|cup|mug|teapot|piggy|maneki|kokeshi|ceramic/, { d: 420, f: 0.42, e: 0.22, s: 'glass' }],
  [/can|tin|kettle|thermos|tool|wrench|hammer|helmet|radio|fan|camera|jerry|spray|paint|batter|pan|ladle|boombox|cassette|clock|robot|train|tray|bucket|pail|watering|dustpan/, { d: 380, f: 0.45, e: 0.18, s: 'metal' }],
  [/news|paper|book|ledger|magazine|manga/, { d: 520, f: 0.6, e: 0.06, s: 'wood' }],
  [/crate|stool|soroban|daruma/, { d: 260, f: 0.55, e: 0.12, s: 'wood' }],
  [/box|carton|noodle|snack|candy|toy|capsule/, { d: 110, f: 0.6, e: 0.1, s: 'capsule' }],
];
const DEF = { d: 260, f: 0.5, e: 0.12, s: 'wood' };
const NAMES = [[/piggy/, 'Piggy bank'], [/plush|teddy|bear/, 'Plush'], [/bottle|ramune/, 'Bottle'], [/cup|mug/, 'Cup'], [/can/, 'Can'], [/jar/, 'Jar'],
  [/crate/, 'Crate'], [/carton|box|noodle/, 'Box'], [/book|ledger|manga|magazine/, 'Book'], [/news|paper/, 'Papers'], [/bucket|pail/, 'Bucket'],
  [/tool|wrench|hammer/, 'Tools'], [/cushion|pillow|zabuton|puff/, 'Cushion'], [/kettle|thermos|teapot/, 'Kettle'], [/radio|cassette|boombox/, 'Radio'],
  [/fan/, 'Fan'], [/stool/, 'Stool'], [/plant|cactus|planter|pot/, 'Pot plant'], [/daruma/, 'Daruma'], [/maneki/, 'Lucky cat'], [/toy|robot|train/, 'Toy'],
  [/bowl/, 'Bowl'], [/clock/, 'Clock'], [/helmet/, 'Helmet'], [/camera/, 'Camera'], [/jerry/, 'Jerrycan'], [/spray/, 'Spray bottle'], [/paint/, 'Paint tin']];

/** Is a prop id a loose physical thing? (size checked separately) */
export function loosePropId(id) {
  const a = (PROPS[id]?.asset?.id || '') + ' ' + id;
  return INCLUDE.test(a) && !EXCLUDE.test(id) && !EXCLUDE.test(PROPS[id]?.asset?.id || '-');
}
function matFor(id) {
  const a = (PROPS[id]?.asset?.id || '') + ' ' + id;
  for (const [re, m] of MATS) if (re.test(a)) return m;
  return DEF;
}
function nameFor(id) {
  const a = (PROPS[id]?.asset?.id || '') + ' ' + id;
  for (const [re, n] of NAMES) if (re.test(a)) return n;
  return 'Grab';
}

/** An object's bounds in its own space (all its meshes): { center, size }. */
export function localBounds(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), b = new THREE.Box3(), t = new THREE.Box3(), m = new THREE.Matrix4();
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry || o.userData.isRim) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    t.copy(o.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld));
    b.union(t);
  });
  if (b.isEmpty()) return { center: new THREE.Vector3(), size: new THREE.Vector3() };
  return { center: b.getCenter(new THREE.Vector3()), size: b.getSize(new THREE.Vector3()) };
}

export class PropPhysics {
  constructor(game) {
    this.game = game;
    this.ph = game.physics;
    this.s = ensureState(game, 'props', { v: 1, moved: {} });
    this.cands = [];
    this.byIM = new Map(); // im -> Map(index -> cand)
    this.cells = new Map(); // 2 m cells -> cands (for support lookups)
    this.live = new Set();
    this.patches = [];
    this.t = 0;
    this.ray = new THREE.Raycaster();
    this.tmpMesh = new THREE.Mesh();
    this.decor = new Map(); // piece -> cand
    this.extra = new Set(); // other rigid bodies to land safely (loose toys, tools: src/game/Items.js)
    this.ph.focus = game.player.pos;
    this.ph.awakeRadius = 9;
    this.statics = [];
    this.seen = new WeakSet();
    this.collected = 0;
    this.watchDecor();
  }

  track(b) { this.extra.add({ body: b, key: 'x' + this.extra.size, mass: b.mass, mat: { s: b.material } }); }
  untrack(b) { for (const x of this.extra) if (x.body === b) this.extra.delete(x); }

  // ------------------------------------------------------------------ candidates
  collect() {
    const g = this.game, list = (g.garage?.town?.cull?.list || []).filter((e) => !this.seen.has(e));
    this.collected = g.garage?.town?.cull?.list?.length || 0;
    if (!list.length) return;
    g.scene.updateMatrixWorld(true);
    // things with handlers (clickable): a loose prop inside one of their boxes stays put (it's part of them)
    const targetBoxes = [];
    for (const t of g.interaction.targets) {
      if (!t.parent) continue;
      _box.setFromObject(t);
      if (_box.isEmpty()) continue;
      const sz = _box.getSize(_v);
      if (sz.x * sz.y * sz.z > 30) continue;
      targetBoxes.push(_box.clone().expandByScalar(-0.02));
    }
    for (const e of list) {
      this.seen.add(e);
      const im = e.im, nm = im.name || '';
      const id = nm.startsWith('props:') ? nm.slice(6) : nm.startsWith('garageMess:') ? nm.slice(11) : null;
      const geo = im.geometry;
      if (!geo.boundingBox) geo.computeBoundingBox();
      // every instance's world bounds (the support probe looks through the static ones)
      im.updateWorldMatrix(true, false);
      const n = e.base.length / 16, aabbs = new Float32Array(n * 6);
      for (let i = 0; i < n; i++) {
        _m.fromArray(e.base, i * 16).premultiply(im.matrixWorld);
        _box.copy(geo.boundingBox).applyMatrix4(_m);
        aabbs.set([_box.min.x, _box.min.y, _box.min.z, _box.max.x, _box.max.y, _box.max.z], i * 6);
      }
      e.aabbs = aabbs;
      this.statics.push(e);
      if (!id || !loosePropId(id)) continue;
      const lc = geo.boundingBox.getCenter(new THREE.Vector3()), ls = geo.boundingBox.getSize(new THREE.Vector3());
      const mat = matFor(id), name = nameFor(id);
      const map = new Map();
      for (let i = 0; i < n; i++) {
        _m.fromArray(e.base, i * 16);
        _m.premultiply(im.matrixWorld).decompose(_p, _q, _s);
        const size = ls.clone().multiply(_s);
        const mx = Math.max(size.x, size.y, size.z), mn = Math.min(size.x, size.y, size.z), vol = size.x * size.y * size.z;
        if (mx > 0.8 || vol > 0.14 || mn < 0.006 || vol < 2e-6) continue;
        const key = nm + '#' + i;
        const c = {
          key, id, name, im, e, idx: i, lc: lc.clone().multiply(_s), scale: _s.clone(), half: size.clone().multiplyScalar(0.5).max(_v.set(0.008, 0.008, 0.008)),
          pos: _p.clone().add(lc.clone().multiply(_s).applyQuaternion(_q)), quat: _q.clone(), mat, state: 'idle', body: null, mesh: null,
          mass: THREE.MathUtils.clamp(vol * mat.d * 0.55, 0.04, 9), // (the bounds are mostly air round a real shape)
        };
        // a moved prop from the save goes where it was left
        const mv = this.s.moved[key];
        if (mv && Math.hypot(mv[0] - c.pos.x, mv[2] - c.pos.z) < 20) { c.pos.set(mv[0], mv[1], mv[2]); c.quat.set(mv[3], mv[4], mv[5], mv[6]).normalize(); this.writeBase(c); }
        if (targetBoxes.some((b) => b.containsPoint(c.pos))) continue;
        map.set(i, c);
        this.cands.push(c);
        this.cellAdd(c);
      }
      if (map.size) this.byIM.set(im, map);
    }
  }
  cellKey(x, z) { return Math.floor(x / 2) * 4096 + Math.floor(z / 2); }
  cellAdd(c) { const k = this.cellKey(c.pos.x, c.pos.z); c.cell = k; let l = this.cells.get(k); if (!l) this.cells.set(k, (l = [])); l.push(c); }
  cellMove(c) { const k = this.cellKey(c.pos.x, c.pos.z); if (k === c.cell) return; const l = this.cells.get(c.cell); const i = l ? l.indexOf(c) : -1; if (i >= 0) l.splice(i, 1); this.cellAdd(c); }
  /** Candidates around (x, z) within r. */
  around(x, z, r, out = []) {
    out.length = 0;
    const x0 = Math.floor((x - r) / 2), x1 = Math.floor((x + r) / 2), z0 = Math.floor((z - r) / 2), z1 = Math.floor((z + r) / 2);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const l = this.cells.get(ix * 4096 + iz);
      if (l) for (const c of l) if (Math.hypot(c.pos.x - x, c.pos.z - z) < r) out.push(c);
    }
    return out;
  }

  /** The instance's matrix in its instancer (from c.pos / c.quat). */
  writeBase(c) {
    const im = c.im, e = c.e;
    _m.compose(_v.copy(c.lc).applyQuaternion(c.quat).negate().add(c.pos), c.quat, c.scale);
    _m.premultiply(_m2.copy(im.matrixWorld).invert());
    _m.toArray(e.base, c.idx * 16);
    const geo = im.geometry;
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const sp = e.spheres[c.idx];
    sp.copy(geo.boundingSphere).applyMatrix4(_m.premultiply(im.matrixWorld));
    sp.radius += 0.3;
    e.shown = null;
  }
  hideInstance(c) {
    const e = c.e;
    _m.makeScale(0, 0, 0).toArray(e.base, c.idx * 16);
    e.spheres[c.idx].radius = -1e6;
    e.shown = null;
  }

  // ------------------------------------------------------------------ support
  /** What holds c up: 'collider' | a cand | { patch } | null (hung / floating). */
  support(c) {
    const ph = this.ph, h = this.worldHalfY(c), bx = c.pos.x, bz = c.pos.z, by = c.pos.y - h;
    // a static box right under it
    const near = ph.query(bx - 0.05, by - 0.05, bz - 0.05, bx + 0.05, by + 0.01, bz + 0.05, []);
    for (const k of near) if (k.contains(_v.set(bx, by - 0.012, bz), 0.006) && !k.contains(_v.set(bx, by + 0.03, bz))) return 'collider';
    // another loose thing under it
    for (const o of this.around(bx, bz, 0.8)) {
      if (o === c || o.state === 'static') continue;
      const oh = this.worldHalfY(o), top = o.pos.y + oh;
      if (Math.abs(top - by) > 0.035) continue;
      if (this.footprintHas(o, bx, bz)) return o;
    }
    // a model with no physics of its own: probe it
    const hit = this.probe(bx, by + 0.03, bz, 0.09, c);
    if (hit) return { patch: hit };
    return null;
  }
  worldHalfY(c) {
    const h = c.half;
    _v.set(0, 1, 0).applyQuaternion(_q.copy(c.quat).invert());
    return Math.abs(_v.x) * h.x + Math.abs(_v.y) * h.y + Math.abs(_v.z) * h.z;
  }
  footprintHas(c, x, z) {
    _v.set(x - c.pos.x, 0, z - c.pos.z).applyQuaternion(_q.copy(c.quat).invert());
    return Math.abs(_v.x) <= c.half.x + 0.01 && Math.abs(_v.z) <= c.half.z + 0.01;
  }

  /** First static model surface straight down from (x, y, z) within far: { point, box (its bounds) } or null. */
  probe(x, y, z, far, self = null) {
    const ray = this.ray, tm = this.tmpMesh;
    ray.set(_v2.set(x, y, z), DOWN);
    ray.far = far;
    let best = null;
    for (const e of this.statics) {
      const im = e.im;
      let vis = true;
      for (let a = im.parent; vis && a; a = a.parent) vis = a.visible;
      if (!vis) continue;
      const A = e.aabbs, n = A.length / 6, map = this.byIM.get(im);
      for (let i = 0; i < n; i++) {
        const o = i * 6;
        if (x < A[o] || x > A[o + 3] || z < A[o + 2] || z > A[o + 5] || y < A[o + 1] || y - far > A[o + 4]) continue;
        const cd = map?.get(i);
        if (cd && cd.state !== 'static') continue; // loose things are not ground
        if (cd === self) continue;
        tm.geometry = im.geometry; tm.material = im.material;
        tm.matrixWorld.fromArray(e.base, i * 16).premultiply(im.matrixWorld);
        const hits = [];
        tm.raycast(ray, hits);
        for (const hh of hits) {
          if (best && hh.distance >= best.d) continue;
          best = { d: hh.distance, point: hh.point.clone(), box: new THREE.Box3(new THREE.Vector3(A[o], A[o + 1], A[o + 2]), new THREE.Vector3(A[o + 3], A[o + 4], A[o + 5])) };
        }
      }
    }
    return best;
  }

  /** A thin static box under the point (so a thing can rest on a model that has no physics box). */
  addPatch(point, footprint, within) {
    const y = point.y;
    const b = new THREE.Box3(new THREE.Vector3(footprint.min.x - 0.03, y - 0.03, footprint.min.z - 0.03), new THREE.Vector3(footprint.max.x + 0.03, y, footprint.max.z + 0.03));
    if (within) {
      // keep to the surface's own bounds (a shelf board, a stool seat)
      b.min.x = Math.max(b.min.x, within.min.x); b.max.x = Math.min(b.max.x, within.max.x);
      b.min.z = Math.max(b.min.z, within.min.z); b.max.z = Math.min(b.max.z, within.max.z);
      if (b.min.x >= b.max.x - 0.01 || b.min.z >= b.max.z - 0.01) { b.min.x = footprint.min.x; b.max.x = footprint.max.x; b.min.z = footprint.min.z; b.max.z = footprint.max.z; }
    }
    // grow a neighbouring patch on the same surface rather than stacking up boxes
    for (const P of this.patches) {
      if (Math.abs(P.y - y) > 0.008 || P.within !== within && within && P.within && !P.within.equals(within)) continue;
      const B = P.box;
      if (b.min.x > B.max.x + 0.06 || b.max.x < B.min.x - 0.06 || b.min.z > B.max.z + 0.06 || b.max.z < B.min.z - 0.06) continue;
      B.union(b);
      this.ph.removeCollider(P.col);
      P.col = this.ph.addBox({ center: B.getCenter(new THREE.Vector3()), half: B.getSize(new THREE.Vector3()).multiplyScalar(0.5), material: 'wood', tag: 'patch' });
      return P;
    }
    const P = { y, box: b, within, col: this.ph.addBox({ center: b.getCenter(new THREE.Vector3()), half: b.getSize(new THREE.Vector3()).multiplyScalar(0.5), material: 'wood', tag: 'patch' }) };
    this.patches.push(P);
    return P;
  }

  /** Does c sit inside a static box (then it's built in: leave it)? */
  embedded(c) { return this.ph.embedded(c.pos, c.quat, c.half, 0.02, 'patch'); }

  // ------------------------------------------------------------------ extract / stow
  extract(c, depth = 0) {
    if (c.state !== 'idle' || depth > 6) return c.state === 'live';
    let vis = true;
    for (let a = c.im.parent; vis && a; a = a.parent) vis = a.visible;
    if (!vis) return false;
    if (c.sup === undefined) {
      if (this.embedded(c)) { c.state = 'static'; return false; }
      c.sup = this.support(c);
      if (!c.sup) { c.state = 'static'; return false; }
    }
    if (c.sup && c.sup !== 'collider' && !c.sup.patch) {
      // stands on another loose thing: that one first (or, if it can't move, a patch on top of it)
      const o = c.sup;
      if (!this.extract(o, depth + 1) && o.state === 'static') {
        const top = o.pos.y + this.worldHalfY(o);
        this.addPatch(_v.set(c.pos.x, top, c.pos.z), this.footprint(c), null);
      }
    } else if (c.sup?.patch && !c.patched) {
      this.addPatch(c.sup.patch.point, this.footprint(c), c.sup.patch.box);
      c.patched = true;
    }
    const g = this.game, im = c.im;
    const mesh = new THREE.Mesh(im.geometry, im.material);
    mesh.name = 'prop:' + c.id;
    mesh.castShadow = im.castShadow; mesh.receiveShadow = im.receiveShadow;
    mesh.scale.copy(c.scale);
    mesh.userData.propId = c.id; mesh.userData.noRim = true; mesh.userData.loose = c;
    g.scene.add(mesh);
    const M = c.mat;
    const body = this.ph.addBoxBody({
      half: c.half, position: c.pos, quaternion: c.quat, mass: c.mass, friction: M.f, restitution: M.e, material: M.s === 'soft' ? 'wood' : M.s,
      object: mesh, objOffset: c.lc.clone().negate(), sleeping: true,
      onImpact: (sp) => this.impact(c, sp),
      userData: { cand: c, onSleep: () => this.slept(c), onLost: () => this.lost(c) },
    });
    c.body = body; c.mesh = mesh; c.state = 'live';
    this.hideInstance(c);
    this.live.add(c);
    // placed overlapping a neighbour (models touching): they leave each other alone until they come apart
    for (const o of this.live) {
      if (o === c || !o.body || o.body.pos.distanceTo(body.pos) > o.body.radius + body.radius) continue;
      if (this.overlap(body, o.body)) { (body.ignore ||= new Set()).add(o.body); (o.body.ignore ||= new Set()).add(body); }
    }
    g.interaction.add(mesh, this.handler(c));
    return true;
  }
  footprint(c) {
    const h = c.half;
    _box2.makeEmpty();
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const sy of [-1, 1]) _box2.expandByPoint(_v.set(sx * h.x, sy * h.y, sz * h.z).applyQuaternion(c.quat).add(c.pos));
    return _box2.clone();
  }
  overlap(a, b) {
    for (const [P, Q] of [[a, b], [b, a]]) {
      P.updateAxes();
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
        _v.copy(P.pos).addScaledVector(P.axes[0], sx * P.half.x).addScaledVector(P.axes[1], sy * P.half.y).addScaledVector(P.axes[2], sz * P.half.z);
        if (Q.inside(_v, -0.003)) return true;
      }
    }
    return false;
  }

  /** Back into the instancer where it lies now. */
  stow(c) {
    if (c.state !== 'live') return;
    const g = this.game, b = c.body;
    c.pos.copy(b.pos); c.quat.copy(b.quat);
    this.cellMove(c);
    this.writeBase(c);
    g.interaction.remove(c.mesh);
    c.mesh.parent?.remove(c.mesh);
    this.ph.removeBoxBody(b);
    c.body = null; c.mesh = null; c.state = 'idle';
    this.live.delete(c);
    if (c.moved) { c.sup = undefined; c.patched = false; }
  }

  slept(c) {
    if (!c.body) return;
    const b = c.body;
    if (b.pos.distanceToSquared(c.pos) < 1e-6 && Math.abs(b.quat.dot(c.quat)) > 0.99999) return;
    c.moved = true;
    c.pos.copy(b.pos); c.quat.copy(b.quat);
    this.cellMove(c);
    if (c.decor) this.decorMoved(c);
    else this.s.moved[c.key] = [...b.pos.toArray().map((v) => +v.toFixed(4)), ...b.quat.toArray().map((v) => +v.toFixed(5))];
  }
  lost(c) {
    // fell out of the world: back where it was placed
    const b = c.body;
    b.pos.copy(c.pos).add(_v.set(0, 0.05, 0)); b.quat.copy(c.quat); b.vel.set(0, 0, 0); b.angVel.set(0, 0, 0);
  }

  impact(c, sp) {
    if (!audio.canPlay('prop' + c.key, 0.09)) return;
    const pos = c.body.pos, m = c.mass, S = c.mat.s;
    if (S === 'soft') { if (sp > 0.8) audio.play('pickup', { pos, vol: Math.min(0.5, sp / 4) }); return; }
    if (m > 2.5 && sp > 1.4) audio.play('thud', { pos, v: Math.min(0.9, sp / 5 * Math.min(1, m / 6)) });
    audio.play('capsuleHit', { pos, speed: sp * (m > 1 ? 0.7 : 1), mat: S });
    if (sp > 2.2 && m > 0.3) this.game.effects?.puff?.({ pos: pos.clone().setY(pos.y - this.worldHalfY(c) + 0.01), count: 3, colors: [0x9a8a78, 0xb8a894], size: 0.03, speed: 0.25, up: 0.04, gravity: -0.02, life: 0.7, radius: 0.08 });
  }

  // ------------------------------------------------------------------ interaction
  handler(c) {
    const g = this.game;
    return {
      reach: 2.2,
      hint: (held) => {
        if (g.drag?.body === c.body) return g.drag.hint();
        if (held || !c.body || g.held.busy) return null;
        return { key: 'Hold LMB', text: c.name, sub: c.mass > 7 ? 'Heavy' : '' };
      },
      use: () => undefined,
      hold: {
        canStart: () => !!c.body && !!g.drag,
        start: () => { const hp = g.interaction.hover?.hit?.point; g.drag.start(c.body, hp || c.body.pos, c); },
        update: (dt) => g.drag.update(dt),
        end: () => g.drag.end(),
        done: () => !g.drag.active,
      },
    };
  }

  // ------------------------------------------------------------------ builder decor (piggy bank, plush...)
  watchDecor() {
    const g = this.game;
    const tryAll = () => { if (g.decor) for (const p of g.decor.pieces.values()) this.decorPiece(p); };
    tryAll();
    g.events.on('decor', (ev) => {
      if (ev.type === 'placed') { const p = g.decor?.pieces.get(ev.uid); if (p) g.tweens?.wait?.(0.5, () => this.decorPiece(p)); }
      else if (ev.type === 'removed' || ev.type === 'packed') for (const [p, c] of this.decor) if (p.data.uid === ev.uid) this.decorDrop(p, c);
    });
  }
  decorPiece(p) {
    const def = p.def, d = p.data;
    if (this.decor.has(p) || d.wall || d.on || def.top || def.block || def.mount !== 'surface' || /^(register|vacuum|storage|catbed|tv|neon|poster|calendar|rug|seat|table)$/.test(def.feature || '')) return;
    const root = p.root;
    root.updateMatrixWorld(true);
    _m2.copy(root.matrixWorld).invert();
    _box.makeEmpty();
    root.traverse((o) => { if (!o.isMesh || !o.geometry) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); _box2.copy(o.geometry.boundingBox).applyMatrix4(_m.multiplyMatrices(_m2, o.matrixWorld)); _box.union(_box2); });
    if (_box.isEmpty()) return;
    const size = _box.getSize(new THREE.Vector3()), lc = _box.getCenter(new THREE.Vector3());
    if (Math.max(size.x, size.y, size.z) > 0.7 || size.x * size.y * size.z > 0.1) return;
    const id = def.model?.prop || def.id, mat = matFor(id + ' ' + def.id);
    const q = root.quaternion.clone();
    const c = {
      key: 'decor:' + d.uid, id, name: def.name, decor: p, lc, scale: new THREE.Vector3(1, 1, 1), half: size.multiplyScalar(0.5).max(_v.set(0.01, 0.01, 0.01)),
      pos: lc.clone().applyQuaternion(q).add(root.position), quat: q, mat, state: 'live', mass: THREE.MathUtils.clamp(size.x * size.y * size.z * 8 * mat.d, 0.1, 10),
    };
    if (p.collider) p.collider.enabled = false; // (its own static box doesn't count)
    const emb = this.embedded(c);
    if (p.collider) p.collider.enabled = true;
    if (emb) return;
    // its static box goes; the piece now rests on whatever it stands on
    if (p.collider) g_removeCollider(this.ph, p);
    const sup = this.support(c);
    if (sup?.patch) this.addPatch(sup.patch.point, this.footprint(c), sup.patch.box);
    c.body = this.ph.addBoxBody({
      half: c.half, position: c.pos, quaternion: q, mass: c.mass, friction: mat.f, restitution: mat.e, material: mat.s === 'soft' ? 'wood' : mat.s,
      object: root, objOffset: lc.clone().negate(), sleeping: true, onImpact: (sp) => this.impact(c, sp),
      userData: { cand: c, onSleep: () => this.slept(c), onLost: () => this.lost(c) },
    });
    this.decor.set(p, c);
    // the piece keeps its own handler (a click uses it, RMB packs it); holding the click grabs it (Interaction)
    root.userData.grabBody = () => c.body;
  }
  decorDrop(p, c) {
    if (c.body) { if (this.game.drag?.body === c.body) this.game.drag.end(true); this.ph.removeBoxBody(c.body); }
    c.body = null;
    delete p.root.userData.grabBody;
    this.decor.delete(p);
  }
  decorMoved(c) {
    const p = c.decor, d = p.data, root = p.root;
    d.x = +root.position.x.toFixed(3); d.y = +root.position.y.toFixed(3); d.z = +root.position.z.toFixed(3);
    d.rot = +new THREE.Euler().setFromQuaternion(root.quaternion, 'YXZ').y.toFixed(3);
    p.aabb = new THREE.Box3().setFromObject(root);
    if (p.top) p.top.position.set((p.aabb.min.x + p.aabb.max.x) / 2, p.aabb.max.y - 0.002, (p.aabb.min.z + p.aabb.max.z) / 2);
  }

  // ------------------------------------------------------------------ per frame
  update(dt) {
    const g = this.game, P = g.player.pos;
    // (new instancers: places built later, a re-dressed garage)
    if ((g.garage?.town?.cull?.list?.length || 0) !== this.collected) this.collect();
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.35;
      // bring the near ones to life (a few per tick), put far sleeping ones back
      let n = 0;
      const near = this.around(P.x, P.z, NEAR, this._near || (this._near = []));
      near.sort((a, b) => Math.hypot(a.pos.x - P.x, a.pos.z - P.z) - Math.hypot(b.pos.x - P.x, b.pos.z - P.z));
      for (const c of near) {
        if (c.state !== 'idle' || Math.abs(c.pos.y - P.y) > 4) continue;
        if (this.live.size >= MAX_LIVE) break;
        this.extract(c);
        if (++n >= 12) break;
      }
      // a decor piece moved by the builder (or rebuilt): its body starts again from where it is now
      for (const [p, c] of this.decor) {
        const b = c.body;
        if (!b?.sleeping || b.userData.grabbed) continue;
        if (!p.root.parent || p.collider || b.toWorld(c.lc.clone().negate(), _v).distanceTo(p.root.position) > 0.01) { this.decorDrop(p, c); if (p.root.parent && g.decor?.pieces.get(p.data.uid) === p) { if (p.collider) g_removeCollider(this.ph, p); this.decorPiece(p); } }
      }
      for (const c of this.live) {
        const b = c.body;
        if (!b || !b.sleeping || b.userData.grabbed) continue;
        let vis = true;
        for (let a = c.im.parent; vis && a; a = a.parent) vis = a.visible;
        if (!vis || Math.hypot(b.pos.x - P.x, b.pos.z - P.z) > FAR) this.stow(c);
      }
    }
    // things in flight or tumbling: make sure there's something to land on
    this.landT = (this.landT || 0) - dt;
    if (this.landT <= 0) {
      this.landT = 0.12;
      for (const x of this.extra) if (!x.body.object?.parent) this.extra.delete(x);
      for (const c of [...this.live, ...this.decor.values(), ...this.extra]) {
        const b = c.body;
        if (!b || b.sleeping || b.frozen) continue;
        if (b.vel.y > -0.05 && !b.userData.released) continue;
        this.ensureGround(c);
      }
    }
    // a pair placed touching: forget it once they're apart
    for (const c of this.live) {
      const b = c.body;
      if (!b?.ignore?.size || b.sleeping) continue;
      for (const o of b.ignore) if (!this.overlap(b, o)) { b.ignore.delete(o); o.ignore?.delete(b); }
    }
  }

  /** A falling / released thing: is there a physics surface under it? If a model is there without one, add a patch. */
  ensureGround(c) {
    const b = c.body, ph = this.ph, hy = this.worldHalfY({ half: b.half, quat: b.quat });
    const far = hy + Math.max(0.25, -b.vel.y * 0.25);
    const top = b.pos.y;
    const hitC = ph.raycast(b.pos, DOWN, far);
    const hit = this.probe(b.pos.x, top, b.pos.z, (hitC ? hitC.t : far) + 0.005, c);
    if (b.userData.released) b.userData.released -= 1;
    if (!hit) return;
    if (hitC && hitC.t <= hit.d + 0.015) return;
    this.addPatch(hit.point, this.footprint({ half: b.half, quat: b.quat, pos: b.pos.clone().setY(hit.point.y + hy) }), hit.box);
  }

  // ------------------------------------------------------------------ debug
  stats() {
    const st = this.ph.stats;
    return { cands: this.cands.length, live: this.live.size, decor: this.decor.size, patches: this.patches.length, colliders: this.ph.colliders.length, ms: +st.ms.toFixed(3), awake: st.awake, boxes: st.boxes, spheres: st.bodies, contacts: st.contacts };
  }
}

function g_removeCollider(ph, p) { ph.removeCollider(p.collider); p.collider = null; }

export function installPropPhysics(game) {
  const pp = new PropPhysics(game);
  game.props = pp;
  for (const e of game.items?.list || []) if (e.pbody) pp.track(e.pbody);
  Game.updaters.push((g, dt) => { if (!g.timeStop?.frozen) pp.update(dt); });
  return pp;
}
