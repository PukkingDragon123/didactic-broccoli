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
//   - an instancer of loose things (userData.loose: Mikawa-ya's stock, src/world/mikawayaGoods.js) gives its own names,
//     materials and single meshes; with `touch` its things stay instanced until touched: the one under the crosshair
//     within reach, ones a moving body runs into or your feet walk through, a sweep (RMB) along a shelf; they go back
//     into the instancer a few steps after they settle; `noSave` ones are not saved (the shopkeeper tidies up)
//   dbg.props: { stats(), near(), audit() }
import * as THREE from 'three';
import { Game } from './Game.js';
import { audio } from '../core/audio.js';
import { ensureState } from './stateExt.js';
import { PROPS } from '../world/props.js';

const NEAR = 5.5; // m: extract instances this close to the player
const FAR = 11; // m: put sleeping ones back beyond this
const MAX_LIVE = 180;
const TOUCH_FAR = 3.2; // m: sleeping touch things go back into their instancer beyond this
const TOUCH_MAX = 70; // live touch things at most
const AWAKE_MAX = 24; // awake touch things at most: past it the slowest ones lying on something are put to sleep
const TOUCH_WAKE = 0.8; // m/s: the impact that wakes a sleeping touch thing (physics.js wakeV; slower knocks just stop)
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _box = new THREE.Box3(), _box2 = new THREE.Box3();
const DOWN = new THREE.Vector3(0, -1, 0), _dir = new THREE.Vector3();

// what counts as a loose thing (matched on the prop id and its model id)
const INCLUDE = /(cup|mug|bottle|ramune|_can|can_|^can|tin|jar|box|carton|crate|toy|capsule|book|ledger|news|paper|magazine|manga|tool|wrench|hammer|cushion|pillow|zabuton|puff|bucket|pail|piggy|plush|teddy|bear|doll|ball|basket|bag|sack|kettle|thermos|teapot|radio|cassette|boombox|tape|phone|helmet|daruma|maneki|batter|spray|paint|jerry|milk|watering|robot|train|soroban|camera|cactus|planter|plant_small|pot\b|_pot|dustpan|stool|fan\b|_fan|noodle|bowl|glass|vase|rag|cone|figure|kokeshi|clock|comb|lunch|bento|snack|candy|drink|soda|juice|beer|sake|tea|coffee|tray|tub|cooler|pan\b|_pan\b|ladle|sponge|brush|shoe|sandal|geta|umbrella|hat|cap\b|_cap|glove|towel|cloth|scarf|plushie|keg|apple|melon|fruit|veg|lantern_s|frame_s|cardboard|_cb|cb_|styro|rubbish|litter|bonsai|tomato|boots|bucket)/;
const EXCLUDE = /(shelf|rack|desk|table|bench|cabinet|machine|fridge|vend|door|window|sign|poster|calendar|mirror|dartboard|jacket|curtain|bicycle|bike|bulb|chochin|lantern(?!_s)|chest|ladder|hand_truck|truck|register|cointray|coin_tray|\btv|_tv|wastebin|_bin|bin_|broombin|cart\b|counter|stand|post|pole|(?<!card)board|tree|bush|hedge|wall|fence|^gk_|fire_alarm|heater|aircon|meter|mailbox|kamidana|shrine|altar|bed\b|sofa|tatami|futon|rug|_mat|mat_|car\b|_car|van\b|scooter|moto|light|wire|cable|pipe|vent|stair|step|crane|tyre|tire|workbench|gate|roof|awning|noren|banner|flag|kotatsu|chabudai|tansu|wardrobe|piano|cooker|microwave|stove|sink|toilet|bath|washer|dryer|safe\b|atm|phone_booth|booth|shutter|garage|house|building|tank|drum|pallet|cat\b|cat_|stray|dog|pigeon|bird|crow|fountain|fire_|spring|panda|rider|statue|jizo|bollard)/;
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
// big loose things (the owner: bikes you can knock over, signs on stands, bins, standing ashtrays, brooms, chairs, a
// standing fan, tall pots, long crates): past the small-thing size limit and over EXCLUDE, matched by id, each with its
// own weight (kg) and material, so a bike is shoved and tips over instead of flying
const HEAVY = [
  [/bicycle|mamachari/, { kg: 16, f: 0.75, e: 0.04, s: 'metal', name: 'Bicycle' }],
  [/sign_stand|easel/, { kg: 4.5, f: 0.6, e: 0.05, s: 'wood', name: 'Sign' }],
  [/bin_metal|trash_jp|wastebin|gm_trash\b/, { kg: 3.5, f: 0.55, e: 0.08, s: 'metal', name: 'Bin' }],
  [/room_trash/, { kg: 0.9, f: 0.55, e: 0.1, s: 'capsule', name: 'Bin' }],
  [/ashtray_stand|stand_ashtray/, { kg: 5, f: 0.55, e: 0.06, s: 'metal', name: 'Ashtray' }],
  [/broom(?!_?bin)/, { kg: 0.7, f: 0.6, e: 0.08, s: 'wood', name: 'Broom' }],
  [/monobloc|chair_folding/, { kg: 2.8, f: 0.6, e: 0.08, s: 'wood', name: 'Chair' }],
  [/gg_fan\b/, { kg: 4, f: 0.5, e: 0.08, s: 'metal', name: 'Fan' }],
  [/plant_pot4|lp_plant_pot1/, { kg: 9, f: 0.7, e: 0.04, s: 'glass', name: 'Pot plant' }],
  [/crate_wood\b/, { kg: 4, f: 0.6, e: 0.08, s: 'wood', name: 'Crate' }],
  [/cone\b|_cone/, { kg: 2.2, f: 0.7, e: 0.1, s: 'soft', name: 'Traffic cone' }],
];
function heavyFor(id) {
  const a = (PROPS[id]?.asset?.id || '') + ' ' + id;
  for (const [re, h] of HEAVY) if (re.test(a)) return h;
  return null;
}
/** Is it one of the big loose things (past the small-thing size limit)? */
export const heavyPropId = (id) => !!heavyFor(id);
const NAMES = [[/piggy/, 'Piggy bank'], [/plush|teddy|bear/, 'Plush'], [/bottle|ramune/, 'Bottle'], [/cup|mug/, 'Cup'], [/can/, 'Can'], [/jar/, 'Jar'],
  [/crate/, 'Crate'], [/basket/, 'Basket'], [/carton|box|noodle/, 'Box'], [/book|ledger|manga|magazine/, 'Book'], [/news|paper/, 'Papers'], [/bucket|pail/, 'Bucket'],
  [/tool|wrench|hammer/, 'Tools'], [/cushion|pillow|zabuton|puff/, 'Cushion'], [/kettle|thermos|teapot/, 'Kettle'], [/radio|cassette|boombox/, 'Radio'],
  [/fan/, 'Fan'], [/stool/, 'Stool'], [/plant|cactus|planter|pot/, 'Pot plant'], [/daruma/, 'Daruma'], [/maneki/, 'Lucky cat'], [/toy|robot|train/, 'Toy'],
  [/bowl/, 'Bowl'], [/umbrella/, 'Umbrella'], [/clock/, 'Clock'], [/helmet/, 'Helmet'], [/camera/, 'Camera'], [/jerry/, 'Jerrycan'], [/spray/, 'Spray bottle'], [/paint/, 'Paint tin']];

/** Is a prop id a loose physical thing? (size checked separately) */
export function loosePropId(id) {
  if (heavyFor(id)) return true;
  const a = (PROPS[id]?.asset?.id || '') + ' ' + id;
  return INCLUDE.test(a) && !EXCLUDE.test(id) && !EXCLUDE.test(PROPS[id]?.asset?.id || '-');
}
function matFor(id) {
  const h = heavyFor(id);
  if (h) return h;
  const a = (PROPS[id]?.asset?.id || '') + ' ' + id;
  for (const [re, m] of MATS) if (re.test(a)) return m;
  return DEF;
}
function nameFor(id) {
  const h = heavyFor(id);
  if (h) return h.name;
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
      const loose = im.userData.loose || null; // a whole instancer of loose things (src/world/mikawayaGoods.js)
      const id = loose ? loose.kind : nm.startsWith('props:') ? nm.slice(6) : nm.startsWith('garageMess:') ? nm.slice(11) : nm.startsWith('room:') ? nm.slice(5) : null; // (room: your room's things, src/plugins/roomLoose.js)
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
      if (!id || (!loose && !loosePropId(id))) continue;
      const lc = geo.boundingBox.getCenter(new THREE.Vector3()), ls = geo.boundingBox.getSize(new THREE.Vector3());
      const mat = loose ? null : matFor(id), name = loose ? null : nameFor(id);
      const map = new Map();
      for (let i = 0; i < n; i++) {
        _m.fromArray(e.base, i * 16);
        _m.premultiply(im.matrixWorld).decompose(_p, _q, _s);
        const size = ls.clone().multiply(_s);
        const mx = Math.max(size.x, size.y, size.z), mn = Math.min(size.x, size.y, size.z), vol = size.x * size.y * size.z;
        const hv = !loose && heavyFor(id);
        if ((hv ? mx > 2.2 || vol > 2 : mx > 0.8 || vol > 0.14) || mn < 0.006 || vol < 2e-6) continue;
        const key = nm + '#' + i;
        const cm = loose ? loose.mat(i) : mat;
        const c = {
          key, id, name: loose ? loose.name(i) : name, im, e, idx: i, lc: lc.clone().multiply(_s), scale: _s.clone(), half: size.clone().multiplyScalar(0.5).max(_v.set(0.008, 0.008, 0.008)),
          pos: _p.clone().add(lc.clone().multiply(_s).applyQuaternion(_q)), quat: _q.clone(), mat: cm, state: 'idle', body: null, mesh: null,
          mass: hv ? hv.kg : THREE.MathUtils.clamp(vol * cm.d * 0.55, 0.04, 9), // (the bounds are mostly air round a real shape)
          heavy: !!hv,
        };
        if (loose) { c.touch = !!loose.touch; c.noSave = !!loose.noSave; c.hung = !!loose.hung?.(i); if (c.touch) this.touchN = (this.touchN || 0) + 1; }
        // a moved prop from the save goes where it was left
        const mv = !c.noSave && this.s.moved[key];
        c.home = _p.clone();
        if (mv && Math.hypot(mv[0] - c.pos.x, mv[2] - c.pos.z) < 20) { c.pos.set(mv[0], mv[1], mv[2]); c.quat.set(mv[3], mv[4], mv[5], mv[6]).normalize(); this.writeBase(c); this.unblock(c); }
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
  embedded(c) { return this.ph.embedded(c.pos, c.quat, c.half, c.heavy ? 0.06 : 0.02, 'patch'); } // (a bike's box is loose round it: one parked against a wall still counts)

  // ------------------------------------------------------------------ extract / stow
  extract(c, depth = 0) {
    if (c.state !== 'idle' || depth > 6) return c.state === 'live';
    let vis = true;
    for (let a = c.im.parent; vis && a; a = a.parent) vis = a.visible;
    if (!vis) return false;
    if (c.sup === undefined) {
      if (c.hung && !c.moved) c.sup = 'collider'; // on a peg: it stays put until knocked or taken
      else {
        const came = c.moved && c.touch; // (a pack that came to rest there under physics is a body again, never a ghost others pass through)
        if (!came && this.embedded(c)) { c.state = 'static'; return false; }
        c.sup = this.support(c) || (came ? 'collider' : null);
        if (!c.sup) { c.state = 'static'; return false; }
      }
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
    const mesh = im.userData.loose?.single ? im.userData.loose.single(c.idx) : new THREE.Mesh(im.geometry, im.material);
    mesh.name = 'prop:' + c.id;
    mesh.castShadow = im.castShadow; mesh.receiveShadow = im.receiveShadow;
    mesh.scale.copy(c.scale);
    mesh.userData.propId = c.id; mesh.userData.noRim = true; mesh.userData.loose = c;
    g.scene.add(mesh);
    const M = c.mat;
    const body = this.ph.addBoxBody({
      half: c.half, position: c.pos, quaternion: c.quat, mass: c.mass, friction: M.f, restitution: M.e, material: M.s === 'soft' ? 'wood' : M.s, angularDamping: M.ad,
      object: mesh, objOffset: c.lc.clone().negate(), sleeping: true,
      onImpact: (sp) => this.impact(c, sp),
      userData: { cand: c, onSleep: () => this.slept(c), onLost: () => this.lost(c) },
    });
    if (c.touch) body.wakeV = c.hung && !c.moved ? 1e9 : TOUCH_WAKE; // (on its peg it hangs there until it's pulled or swept)
    c.body = body; c.mesh = mesh; c.state = 'live';
    this.hideInstance(c);
    this.live.add(c);
    // placed overlapping a neighbour (models touching, both where they were put): they leave each other alone until they
    // come apart, or until one is pushed deeper in (then the solver parts them: nothing passes through anything)
    for (const o of this.live) {
      if (o === c || !o.body || c.moved || o.moved || o.body.pos.distanceToSquared(o.pos) > 4e-6 || o.body.pos.distanceTo(body.pos) > o.body.radius + body.radius) continue;
      const d = obbPen(body, o.body);
      if (d > 0.003) { (body.ignore ||= new Map()).set(o.body, d); (o.body.ignore ||= new Map()).set(body, d); }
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
  /** A touch pack gone to sleep inside a neighbour (wedged: the solver never quite parted them, two thin packs crossed
   *  edge through face where no sample point sees it, or a nap): step it out along the shallowest axis, or, when the
   *  shelf or the floor is that way, step the other one back instead; one knocked into a gap narrower than itself goes
   *  to the nearest free spot (along the shelf, out, back, on top, within 20 cm). Nothing comes to rest (or goes back into its
   *  instancer) interpenetrating. */
  depen(c) {
    const b = c.body;
    const put = (B, p) => { B.pos.copy(p); B.prev.copy(p); B.sync(1); };
    const ax = _pa, to = _pt;
    for (let it = 0; it < 4; it++) {
      const worst = this.crowd(c, b.pos, b.quat, b.half), wo = _wo;
      if (worst < 0.003) return;
      ax.copy(_pw);
      to.copy(b.pos).addScaledVector(ax, worst + 0.001);
      if (!this.ph.embedded(to, b.quat, b.half, 0.01, 'patch')) { put(b, to); continue; }
      // c can't go that way (the shelf, the floor): the other one steps back, if it has room
      const ob = wo.body;
      if (ob && !ob.sleeping) break; // (that one is still moving: it sorts itself out when it settles)
      to.copy(ob ? ob.pos : wo.pos).addScaledVector(ax, -(worst + 0.001));
      const q = ob ? ob.quat : wo.quat;
      if (this.ph.embedded(to, q, wo.half, 0.01, 'patch') || this.crowd(wo, to, q, wo.half, c) >= 0.003) break;
      wo.moved = true;
      if (ob) { put(ob, to); continue; }
      wo.pos.copy(to); wo.sup = undefined; this.cellMove(wo); this.writeBase(wo);
    }
    if (this.crowd(c, b.pos, b.quat, b.half) < 0.003) return;
    const p0 = _p.copy(b.pos);
    for (let t = 0.01; t <= 0.201; t += 0.01) {
      for (const [x, y, z] of FREE) {
        to.set(x, y, z).multiplyScalar(t).add(p0);
        if (this.crowd(c, to, b.quat, b.half) >= 0.003 || this.ph.embedded(to, b.quat, b.half, 0.01, 'patch')) continue;
        _probe.pos = to; _probe.quat = b.quat; _probe.half = b.half;
        if (this.support(_probe)) { put(b, to); return; } // (somewhere it can lie: not hanging in the air on top of nothing)
      }
    }
  }
  /** How deep a touch pack's box (pos p, quat q, half h) would sit in its neighbours: the deepest, that one in _wo, the
   *  axis to part them in _pw (from it toward the pack). not: one to leave out. */
  crowd(c, p, q, h, not = null) {
    const Q = _probe; Q.pos = p; Q.quat = q; Q.half = h;
    const R = h.length();
    let worst = 0; _wo = null;
    for (const o of this.around(p.x, p.z, 0.5, this._dp || (this._dp = []))) {
      if (o === c || o === not || !o.touch || o.state === 'static') continue;
      const ob = o.body || o;
      if (ob.pos.distanceToSquared(p) > (R + o.half.length()) ** 2) continue;
      const d = obbPen(ob, Q, _pn);
      if (d > worst) { worst = d; _wo = o; _pw.copy(_pn); }
    }
    return worst;
  }

  /** Back into the instancer where it lies now. */
  /** A prop that blocked the player where it was placed (Town.prop block) no longer does once it has been moved. */
  /** The player obstacle a blocking prop was placed with (Town.blockProp), if any. */
  obstacleOf(c) {
    const L = this.game.garage?.town?.propObstacles;
    if (!L || !c.home) return null;
    let best = null, bd = 0.6;
    for (const e of L) { if (e.id !== c.id) continue; const d = Math.hypot(e.x - c.home.x, e.z - c.home.z); if (d < bd) { bd = d; best = e; } }
    return best ? best.o : null;
  }

  unblock(c) {
    if (c.unblocked) return;
    c.unblocked = true;
    const o = c.ob === undefined ? (c.ob = this.obstacleOf(c)) : c.ob;
    if (o) o.enabled = false;
  }

  /** Your feet: walking into a loose thing shoves it the way you walk (a can skitters off, a crate slides, a bike, a bin
   *  or a sign on its stand is pushed over: the shove lands at shin height, so a tall thing tips). */
  kick(dt) {
    const g = this.game, P = g.player.pos, pv = g.player.vel;
    this.clock = (this.clock || 0) + dt;
    const ps = pv ? Math.hypot(pv.x, pv.z) : 0;
    if (ps < 0.5 || g.drag?.active) return;
    for (const c of this.live) {
      const b = c.body;
      if (!b || c.touch || b.userData.grabbed || (c.kickT || 0) > this.clock) continue;
      if (Math.abs(b.pos.x - P.x) > 1.6 || Math.abs(b.pos.z - P.z) > 1.6) continue;
      const hy = this.worldHalfY({ half: c.half, quat: b.quat });
      if (b.pos.y - hy > P.y + 0.5 || b.pos.y + hy < P.y + 0.03) continue; // (shin height)
      _v.set(P.x - b.pos.x, 0, P.z - b.pos.z);
      if (_v.x * pv.x + _v.z * pv.z > 0) continue; // (walking away from it)
      const pad = (g.player.radius || 0.3) + 0.06;
      // a blocking one (a bike, a bin) stops you at its obstacle box: pressed against that is a kick
      const ob = c.ob === undefined ? (c.ob = this.obstacleOf(c)) : c.ob;
      if (ob && ob.enabled) { if (P.x < ob.minX - pad || P.x > ob.maxX + pad || P.z < ob.minZ - pad || P.z > ob.maxZ + pad) continue; }
      else {
        _v.applyQuaternion(_q.copy(b.quat).invert());
        if (Math.abs(_v.x) > c.half.x + pad || Math.abs(_v.z) > c.half.z + pad) continue;
      }
      c.kickT = this.clock + 0.45;
      const m = b.mass, k = Math.min(1.25, 2.4 / Math.max(0.35, m));
      b.wake();
      b.vel.set(pv.x * k, m < 2 ? 0.5 + Math.random() * 0.5 : 0.06, pv.z * k);
      const tip = hy > 0.3 ? Math.min(3.2, (0.9 + ps * 0.55) * Math.min(1.4, hy * 2.2)) : 2 + Math.random() * 3; // (rad/s about the axis square to the shove)
      b.angVel.set(pv.z / ps, 0, -pv.x / ps).multiplyScalar(tip);
      // a long thing standing on its narrow side (a parked bike) goes over sideways, about its own length, whichever
      // end you walk into it from
      const lx = c.half.x >= c.half.z, lh = lx ? c.half.x : c.half.z, sh = lx ? c.half.z : c.half.x;
      if (hy > 0.3 && lh > 2.2 * sh) {
        _v2.set(lx ? 1 : 0, 0, lx ? 0 : 1).applyQuaternion(b.quat); _v2.y = 0; _v2.normalize(); // (its length, on the ground)
        const side = pv.x * -_v2.z + pv.z * _v2.x; // (the shove across it)
        const sg = Math.abs(side) > 0.25 * ps ? Math.sign(side) : (Math.random() < 0.5 ? -1 : 1);
        b.angVel.copy(_v2).multiplyScalar(sg * Math.min(3.4, tip * 1.15)); // (L x up = the way across: the top goes with the shove)
      }
      if (hy <= 0.3) b.angVel.y += Math.random() * 4 - 2;
      this.unblock(c);
      audio.play('capsuleHit', { pos: b.pos, speed: 1.2, mat: c.mat.s });
    }
  }

  stow(c) {
    if (c.state !== 'live') return;
    const g = this.game, b = c.body;
    c.pos.copy(b.pos); c.quat.copy(b.quat); c.upT = 0; c.naps = 0;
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
    if (c.touch) { this.depen(c); c.naps = (c.naps || 0) + 1; }
    if (b.pos.distanceToSquared(c.pos) < 1e-6 && Math.abs(b.quat.dot(c.quat)) > 0.99999) return;
    c.moved = true;
    c.pos.copy(b.pos); c.quat.copy(b.quat);
    this.cellMove(c);
    this.unblock(c);
    if (c.decor) this.decorMoved(c);
    else if (!c.noSave) this.s.moved[c.key] = [...b.pos.toArray().map((v) => +v.toFixed(4)), ...b.quat.toArray().map((v) => +v.toFixed(5))];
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
        return { key: 'Hold LMB', text: c.name, sub: c.mass > 7 ? 'Heavy' : c.touch ? 'RMB to sweep' : '' };
      },
      use: () => undefined,
      alt: c.touch ? (hit) => this.sweep(c, hit) : undefined,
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
        if (c.state !== 'idle' || c.touch || Math.abs(c.pos.y - P.y) > 4) continue;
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
        if (!vis || Math.hypot(b.pos.x - P.x, b.pos.z - P.z) > (c.touch ? TOUCH_FAR : FAR)) this.stow(c);
      }
    }
    if (this.touchN) this.touchUpdate(dt);
    this.kick(dt);
    // a kick or a throw into a heap of other things: past AWAKE_MAX awake, the slowest lying on something sleep first
    const aw = this._aw || (this._aw = []);
    aw.length = 0;
    for (const c of this.live) if (c.body && !c.touch && !c.body.sleeping && !c.body.userData.grabbed && c.body.contact) aw.push(c);
    if (aw.length > AWAKE_MAX) {
      aw.sort((a, b) => a.body.vel.lengthSq() - b.body.vel.lengthSq());
      for (const c of aw.slice(0, aw.length - AWAKE_MAX)) { const b = c.body; b.sleeping = true; b.sleepTimer = 0; b.vel.set(0, 0, 0); b.angVel.set(0, 0, 0); b.userData.onSleep?.(b); }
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
    // a pair placed touching: forget it once they're apart, pushed deeper in, or one is flung (swept, knocked, thrown: then
    // the solver keeps them apart wherever they land; one in your hand keeps it until it has been drawn clear, so taking a
    // pack from a row doesn't shove its neighbours; whatever is left touching when it settles steps clear then, depen)
    for (const c of this.live) {
      const b = c.body;
      if (!b?.ignore?.size || b.sleeping) continue;
      const flung = !b.userData.grabbed && b.vel.lengthSq() > 0.64;
      for (const [o, d0] of b.ignore) { const d = flung ? 0 : obbPen(b, o); if (d < 0.001 || d > d0 + 0.004) { b.ignore.delete(o); o.ignore?.delete(b); } }
    }
  }

  // ------------------------------------------------------------------ touch things (src/world/mikawayaGoods.js)
  /** Touch things come to life when touched: under the crosshair within reach, run into by a moving body, under your feet. */
  touchUpdate(dt) {
    const g = this.game, P = g.player.pos;
    let live = 0;
    for (const c of this.live) if (c.touch) live++;
    if (live > TOUCH_MAX) { // too many awake: the furthest settled ones go back
      const l = [...this.live].filter((c) => c.touch && c.body?.sleeping && !c.body.userData.grabbed).sort((a, b) => b.body.pos.distanceToSquared(P) - a.body.pos.distanceToSquared(P));
      for (const c of l.slice(0, live - TOUCH_MAX)) this.stow(c);
    }
    // the thing under the crosshair (so it can be grabbed or swept)
    this.aimT = (this.aimT || 0) - dt;
    if (this.aimT <= 0 && !g.drag?.active) {
      this.aimT = 0.05;
      const o = g.camera.getWorldPosition(_v2), d = g.camera.getWorldDirection(_dir);
      let best = null, bd = 2.3;
      for (const c of this.around(o.x, o.z, 2.5, this._aim || (this._aim = []))) {
        if (!c.touch || c.state !== 'idle') continue;
        const t = rayOBB(o, d, c.pos, c.quat, c.half);
        if (t !== null && t < bd) { bd = t; best = c; }
      }
      if (best) this.extract(best);
      this.aimed = best;
    }
    // settled packs go back into their instancer where they came to rest (writeBase): only what moves, is held or is
    // under the crosshair stays a body, so the live count stays small however much of the shop ends up on the floor
    this.settleT = (this.settleT || 0) - dt;
    if (this.settleT <= 0) {
      this.settleT = 0.25;
      for (const c of [...this.live]) {
        const b = c.body;
        if (!c.touch || c === this.aimed || !b?.sleeping || b.userData.grabbed || c === g.drag?.cand) continue;
        let busy = false; // (something still moving resting on it keeps it)
        for (const o of this.live) if (o !== c && o.body && !o.body.sleeping && o.body.pos.y > b.pos.y && o.body.pos.distanceToSquared(b.pos) < 0.09) { busy = true; break; }
        if (!busy) this.stow(c);
      }
    }
    // a pack that has all but stopped (rocking on a corner, creeping on a slope) is put to sleep after a moment (half
    // that if it was only woken again where it lay, in a heap still being jostled), one that is stalled (wedged or
    // jittering against a neighbour: under a centimetre in two quarter-seconds while touching something) at once, one
    // still slithering about on something 2.5 s after it woke too (or still tossing in a heap at 3.5 s), and past
    // AWAKE_MAX awake the slowest ones lying on something go first: a swept shelf settles in a second or two instead of
    // jittering awake (the solver never quite zeroes a thin box); each one put down steps clear of its neighbours (depen)
    const nap = (c, b) => { c.restT = 0; c.stalled = 0; b.sleeping = true; b.sleepTimer = 0; b.vel.set(0, 0, 0); b.angVel.set(0, 0, 0); b.userData.onSleep?.(b); };
    const awake = this._awake || (this._awake = []);
    awake.length = 0;
    for (const c of this.live) {
      const b = c.body;
      if (!c.touch || !b) continue;
      if (b.userData.grabbed) { c.upT = 0; continue; }
      if (b.sleeping) continue;
      c.upT = (c.upT || 0) + dt; // (awake time since it last went back into its instancer or left your hand: a pack in a heap
      // that keeps being woken again counts all of it)
      if (b.contact && b.vel.lengthSq() < 0.02 && b.angVel.lengthSq() < 2) c.restT = (c.restT || 0) + dt; else c.restT = 0;
      if ((c.stallT = (c.stallT || 0) + dt) >= 0.25) {
        c.stalled = b.contact && c.stallP && b.pos.distanceToSquared(c.stallP) < 1.4e-4 ? (c.stalled || 0) + 1 : 0;
        (c.stallP ||= new THREE.Vector3()).copy(b.pos); c.stallT = 0;
      }
      if (c.restT > 0.2) { const k = Math.pow(0.6, dt * 60); b.angVel.multiplyScalar(k); b.vel.x *= k; b.vel.z *= k; } // (stops it waking what's on it)
      if (c.restT > (c.naps ? 0.3 : 0.6) || c.stalled >= 2 || (c.upT > 2.5 && b.contact && b.vel.lengthSq() < 0.25) || (c.upT > 3.5 && b.contact)) nap(c, b);
      else awake.push(c);
    }
    if (awake.length > AWAKE_MAX) {
      const rest = awake.filter((c) => c.body.contact).sort((a, b) => a.body.vel.lengthSq() - b.body.vel.lengthSq());
      for (const c of rest.slice(0, awake.length - AWAKE_MAX)) nap(c, c.body);
    }
    // what a moving body runs into (a thrown pack, a sweep, one dragged along a shelf), and what your feet walk through
    for (const c of this.live) {
      const b = c.body;
      if (!b || b.sleeping) continue;
      const sp = b.vel.length();
      if (sp < 0.015 && !b.userData.grabbed) continue; // (even one creeping: it must not slide into a pack that is only an instance)
      const r = b.radius + 0.03 + sp * 0.04;
      for (const o of this.around(b.pos.x, b.pos.z, r + 0.35, this._bump || (this._bump = []))) {
        if (!o.touch || o.state !== 'idle') continue;
        if (o.pos.distanceTo(b.pos) < r + o.half.length()) this.extract(o);
      }
    }
    const pv = g.player.vel, ps = pv ? Math.hypot(pv.x, pv.z) : 0;
    if (ps > 0.4) {
      for (const o of this.around(P.x, P.z, 0.42, this._feet || (this._feet = []))) {
        if (!o.touch || o.state !== 'idle' || o.pos.y > P.y + 0.45) continue;
        if (this.extract(o) && o.body) { o.body.wake(); o.body.vel.set(pv.x * 1.2, 0.6 + Math.random() * 0.4, pv.z * 1.2); o.body.angVel.set(Math.random() * 6 - 3, Math.random() * 4 - 2, Math.random() * 6 - 3); }
      }
    }
  }

  /** RMB on a touch thing: a swipe of the arm along the shelf, everything it meets flies off the front. */
  sweep(c, hit) {
    const g = this.game, at = (hit?.point || c.body?.pos || c.pos).clone();
    const fwd = g.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize(), right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const side = Math.random() < 0.5 ? -1 : 1;
    g.fp?.slap?.();
    const go = () => {
      // (the 14 nearest on that shelf: an arm's sweep, not the whole bay)
      const near = this.around(at.x, at.z, 0.5, []).filter((o) => o.touch && Math.abs(o.pos.y - at.y) <= 0.16).sort((a, b) => a.pos.distanceToSquared(at) - b.pos.distanceToSquared(at)).slice(0, 14);
      for (const o of near) {
        _v.subVectors(o.pos, at); const along = _v.dot(right) * side;
        if (along < -0.12) continue; // only what's ahead of the hand
        if (o.state === 'idle') this.extract(o);
        const b = o.body;
        if (!b) continue;
        const k = 1 - Math.min(1, Math.abs(along) / 0.55);
        b.wake();
        b.vel.copy(right).multiplyScalar(side * (1.6 + 1.4 * k + Math.random() * 0.5)).addScaledVector(fwd, -(0.7 + Math.random() * 0.6)).setY(0.35 + Math.random() * 0.5);
        b.angVel.set(Math.random() * 8 - 4, Math.random() * 6 - 3, Math.random() * 8 - 4);
      }
      audio.play('whoosh', { pos: at, vol: 0.3, v: 0.2, dur: 0.15 });
    };
    if (g.tweens?.wait) g.tweens.wait(0.12, go); else setTimeout(go, 120);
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

const _ro = new THREE.Vector3(), _rd = new THREE.Vector3(), _rq = new THREE.Quaternion();
const _OA = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], _OB = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const _od = new THREE.Vector3(), _ox = new THREE.Vector3(), _pn = new THREE.Vector3(), _pw = new THREE.Vector3();
const _probe = { pos: null, quat: null, half: null }, FREE = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0.71, 0, 0.71], [-0.71, 0, 0.71], [0.71, 0, -0.71], [-0.71, 0, -0.71]]; // (depen: a box at a trial spot; where to look for room)
let _wo = null;
const _pa = new THREE.Vector3(), _pt = new THREE.Vector3();
/** How deep two oriented boxes ({ pos, quat, half }: bodies or candidates) interpenetrate (separating axes; 0 when
 *  apart). n (optional out): the unit axis to part them along, pointing from a to b. */
function obbPen(a, b, n = null) {
  for (let i = 0; i < 3; i++) { _OA[i].set(+(i === 0), +(i === 1), +(i === 2)).applyQuaternion(a.quat); _OB[i].set(+(i === 0), +(i === 1), +(i === 2)).applyQuaternion(b.quat); }
  _od.subVectors(b.pos, a.pos);
  const ha = a.half, hb = b.half;
  let best = Infinity;
  const test = (ax) => {
    const l = ax.lengthSq();
    if (l < 1e-8) return true;
    const k = 1 / Math.sqrt(l);
    const ra = (ha.x * Math.abs(_OA[0].dot(ax)) + ha.y * Math.abs(_OA[1].dot(ax)) + ha.z * Math.abs(_OA[2].dot(ax))) * k;
    const rb = (hb.x * Math.abs(_OB[0].dot(ax)) + hb.y * Math.abs(_OB[1].dot(ax)) + hb.z * Math.abs(_OB[2].dot(ax))) * k;
    const dist = _od.dot(ax) * k, o = ra + rb - Math.abs(dist);
    if (o <= 0) return false;
    if (o < best) { best = o; if (n) n.copy(ax).multiplyScalar(dist < 0 ? -k : k); }
    return true;
  };
  for (let i = 0; i < 3; i++) if (!test(_OA[i]) || !test(_OB[i])) return 0;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (!test(_ox.crossVectors(_OA[i], _OB[j]))) return 0;
  return best;
}
/** Distance along a ray (origin o, unit direction d) to an oriented box (centre p, rotation q, half extents h), or null. */
function rayOBB(o, d, p, q, h) {
  _rq.copy(q).invert();
  _ro.subVectors(o, p).applyQuaternion(_rq); _rd.copy(d).applyQuaternion(_rq);
  let t0 = 0, t1 = Infinity;
  for (const ax of ['x', 'y', 'z']) {
    const O = _ro[ax], D = _rd[ax], H = h[ax];
    if (Math.abs(D) < 1e-9) { if (O < -H || O > H) return null; continue; }
    let a = (-H - O) / D, b = (H - O) / D;
    if (a > b) { const t = a; a = b; b = t; }
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    if (t0 > t1) return null;
  }
  return t0;
}

export function installPropPhysics(game) {
  const pp = new PropPhysics(game);
  game.props = pp;
  for (const e of game.items?.list || []) if (e.pbody) pp.track(e.pbody);
  Game.updaters.push((g, dt) => { if (!g.timeStop?.frozen) pp.update(dt); });
  return pp;
}
