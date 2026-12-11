// Portal culling (performance). A room seen from outside shows what's inside it only through its openings (Mikawa-ya's
// glass front, the garage's shutter and window, the underpass into the riverside); seen from inside, what's outside only
// through the same openings. Every frame, for the main camera's pass only, each mesh that lies wholly behind a room's
// walls and can't be seen through any of its openings in view is left out of the draw (its draw calls, triangles and
// fill): the walls hid it anyway, so the picture doesn't change. Everything stays in for the shadow maps (outside things
// still throw their shadows in through the shutter), for mirrors and every other camera, and for picking and physics.
//
//   const pc = new PortalCull(game)
//   pc.room({ id, inner: Box3 (the room's inside, inside its walls: what lies wholly in it is "inside"),
//             outer: Box3 (the room with its walls, shutter, glass: what lies wholly out of it is "outside"; default inner),
//             portals: [{ quads: [quad, ...] (a chain, e.g. a tunnel's two mouths: seen through every one), when: () => bool }],
//             way: 'both' | 'in' (only what's inside is culled, from outside: rooms you can see over the top of),
//             eye: (p) => bool (where the eye has to be for the room to cull at all) })
//   pc.install()   hooks the renderer (src/plugins/portalCull.js)
// A quad is four corners in order round the opening (quadX / quadZ below). Conservative everywhere: an opening's own
// plane through the eye, a mesh that straddles a wall, anything without a bounding box: drawn as usual.
import * as THREE from 'three';

/** A rectangle in the plane x = const (z0..z1, y0..y1) or z = const (x0..x1, y0..y1). */
export const quadX = (x, z0, z1, y0, y1) => [new THREE.Vector3(x, y0, z0), new THREE.Vector3(x, y0, z1), new THREE.Vector3(x, y1, z1), new THREE.Vector3(x, y1, z0)];
export const quadZ = (z, x0, x1, y0, y1) => [new THREE.Vector3(x0, y0, z), new THREE.Vector3(x1, y0, z), new THREE.Vector3(x1, y1, z), new THREE.Vector3(x0, y1, z)];

const NEAR = 0.15; // m: an eye this close to an opening's plane sees through it at any angle (no culling through it)
const SKIN = 0.3; // m: a skinned mesh's bind-pose box grown by this (arms and legs swing out of it)
const _e = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3();
const _q = new THREE.Box3(), _vp = new THREE.Matrix4(), _f = new THREE.Frustum(), _ctr = new THREE.Vector3(), _out = new THREE.Vector3();

/** Is the box on the inner side of every plane of a volume (flat array: nx, ny, nz, d, ...)? */
function boxIn(v, b) {
  const mn = b.min, mx = b.max;
  for (let i = 0; i < v.length; i += 4) {
    const nx = v[i], ny = v[i + 1], nz = v[i + 2];
    if (nx * (nx > 0 ? mx.x : mn.x) + ny * (ny > 0 ? mx.y : mn.y) + nz * (nz > 0 ? mx.z : mn.z) + v[i + 3] < 0) return false;
  }
  return true;
}

export class PortalCull {
  constructor(game) {
    this.game = game;
    this.rooms = [];
    this.items = []; // { o, box, m (matrixWorld copy), geo, iv }
    this.hide = []; // this frame's meshes to leave out of the main pass
    this.hidden = []; // the ones hidden right now
    this.frame = -1;
    this.refreshT = 0;
    this.stats = { items: 0, culled: 0, rooms: '' };
    this.enabled = true;
  }

  room(def) {
    const r = { way: 'both', ...def };
    r.outer ||= r.inner;
    r.center = r.inner.getCenter(new THREE.Vector3());
    r.bit = 1 << this.rooms.length;
    this.rooms.push(r);
    return r;
  }

  // ---------------------------------------------------------------- the meshes (world boxes, kept current)
  /** Every mesh in the world (not the camera's own: hands, held things), re-listed every so often. */
  collect() {
    const g = this.game, cam = g.camera, vm = g.renderer.vmRoots, old = new Map(this.items.map((it) => [it.o, it]));
    const list = [];
    const walk = (o) => {
      if (o === cam || vm?.has(o)) return;
      if ((o.isMesh || o.isInstancedMesh) && o.frustumCulled !== false && o.geometry) list.push(old.get(o) || { o, box: new THREE.Box3(), m: new Float64Array(16).fill(NaN), geo: null, iv: -1, in: 0, out: 0 });
      const ch = o.children;
      for (let i = 0; i < ch.length; i++) walk(ch[i]);
    };
    walk(g.scene);
    this.items = list;
    this.stats.items = list.length;
  }

  /** Bring an item's world box and its room classes up to date (only when it moved or changed). */
  track(it) {
    const o = it.o, e = o.matrixWorld.elements, m = it.m;
    const iv = o.isInstancedMesh ? o.instanceMatrix.version * 4096 + o.count : 0;
    let ch = it.geo !== o.geometry || it.iv !== iv;
    if (!ch) for (let i = 0; i < 16; i++) if (e[i] !== m[i]) { ch = true; break; }
    if (!ch) return;
    for (let i = 0; i < 16; i++) m[i] = e[i];
    it.geo = o.geometry; it.iv = iv;
    const b = it.box;
    if (o.isInstancedMesh) {
      if (o.count > 0) { o.computeBoundingBox(); b.copy(o.boundingBox).applyMatrix4(o.matrixWorld); } else b.makeEmpty();
    } else {
      const geo = o.geometry;
      if (!geo.boundingBox) geo.computeBoundingBox();
      b.copy(geo.boundingBox).applyMatrix4(o.matrixWorld);
      if (o.isSkinnedMesh) b.expandByScalar(SKIN);
    }
    // which rooms it lies wholly inside, wholly outside
    it.in = 0; it.out = 0;
    if (b.isEmpty() || !Number.isFinite(b.min.x) || !Number.isFinite(b.max.x)) return;
    for (const r of this.rooms) {
      if (r.inner.containsBox(b)) it.in |= r.bit;
      else if (!r.outer.intersectsBox(b)) it.out |= r.bit;
    }
  }

  // ---------------------------------------------------------------- the openings
  /** The volume seen through a chain of openings from the eye toward `toward` (the side the culled things are on), as a
   *  flat plane array; null: nothing (an opening out of view); 'all': no culling (the eye in an opening's plane). */
  volume(quads, toward, view) {
    const v = [], one = quads.length === 1;
    let used = 0;
    for (const q of quads) {
      // the opening's plane, its normal toward the far side
      _a.subVectors(q[1], q[0]); _b.subVectors(q[3], q[0]);
      _n.crossVectors(_a, _b).normalize();
      let d = -_n.dot(q[0]);
      if (_n.dot(toward) + d < 0) { _n.negate(); d = -d; }
      const s = _n.dot(_e) + d;
      if (s > -NEAR) {
        if (s < NEAR) { if (one) return 'all'; continue; } // (in its plane: it limits nothing)
        if (one) return null; // the eye is on the far side of it: nothing is seen through it from there
        continue; // past this mouth of a chain (inside a tunnel): the next one does the work
      }
      // out of view: nothing is seen through it
      _q.setFromPoints(q);
      if (!view.intersectsBox(_q)) return null;
      used++;
      v.push(_n.x, _n.y, _n.z, d);
      _c.set(0, 0, 0); for (const p of q) _c.add(p); _c.multiplyScalar(1 / q.length);
      for (let i = 0; i < q.length; i++) {
        _a.subVectors(q[i], _e); _b.subVectors(q[(i + 1) % q.length], _e);
        _n.crossVectors(_a, _b);
        const l = _n.length();
        if (l < 1e-9) return 'all';
        _n.multiplyScalar(1 / l);
        if (_n.dot(_ctr.subVectors(_c, _e)) < 0) _n.negate();
        v.push(_n.x, _n.y, _n.z, -_n.dot(_e));
      }
    }
    return used ? v : 'all';
  }

  // ---------------------------------------------------------------- per frame
  /** Work out this frame's list (once a frame, before the main pass; the world's matrices are current by then). */
  update() {
    const g = this.game, cam = g.camera, hide = this.hide;
    hide.length = 0;
    if (!this.enabled || !this.rooms.length) return;
    if (--this.refreshT <= 0 || !this.items.length) { this.refreshT = 30; this.collect(); }
    cam.getWorldPosition(_e);
    _f.setFromProjectionMatrix(_vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    // the rooms that cull this frame: [bit, inside?, volumes]
    const act = [];
    let names = '';
    for (const r of this.rooms) {
      if (r.eye && !r.eye(_e)) continue;
      const inside = r.inner.containsPoint(_e);
      if (inside && r.way === 'in') continue;
      if (!inside && r.outer.containsPoint(_e)) continue; // (in a doorway, in the wall: no culling)
      const vols = [];
      let all = false;
      for (const p of r.portals) {
        if (p.when && !p.when()) continue;
        // toward: a point on the far side of the opening (from outside, the room's middle; from inside, out past it)
        const v = this.volume(p.quads, inside ? this.outward(p, r) : r.center, _f);
        if (v === 'all') { all = true; break; }
        if (v) vols.push(v);
      }
      if (all) continue;
      act.push([r.bit, inside, vols]);
      names += (names ? ',' : '') + r.id + (inside ? ':in' : '') + '/' + vols.length;
    }
    this.stats.rooms = names;
    for (const it of this.items) {
      this.track(it);
      if (!(it.in | it.out)) continue;
      let cull = false;
      for (const [bit, inside, vols] of act) {
        if (!((inside ? it.out : it.in) & bit)) continue;
        let seen = false;
        for (const v of vols) if (boxIn(v, it.box)) { seen = true; break; }
        if (!seen) { cull = true; break; }
      }
      if (cull) hide.push(it.o);
    }
    this.stats.culled = hide.length;
  }

  /** A point just outside an opening, for the eye inside the room (the far side of each opening's own plane). */
  outward(p, r) {
    const q = p.quads[0];
    _out.set(0, 0, 0); for (const x of q) _out.add(x);
    return _out.multiplyScalar(2 / q.length).sub(r.center); // (the room's middle reflected through the opening)
  }

  apply() {
    const H = this.hidden;
    for (const o of this.hide) if (o.visible) { o.visible = false; H.push(o); }
  }
  restore() {
    const H = this.hidden;
    for (let i = 0; i < H.length; i++) H[i].visible = true;
    H.length = 0;
  }

  /** Hook the renderer: the list is applied only while the main camera draws the world. */
  install() {
    const g = this.game, R = g.renderer, r = R.renderer, self = this;
    const render0 = r.render.bind(r);
    let depth = 0;
    r.render = function (scene, camera) {
      if (scene !== g.scene) return render0(scene, camera);
      if (depth === 0 && camera === g.camera) {
        if (self.frame !== R.frameN) { self.frame = R.frameN; try { self.update(); } catch (e) { self.hide.length = 0; self.enabled = false; console.warn('portal cull off:', e); } }
        self.apply();
        depth++;
        try { return render0(scene, camera); } finally { depth--; self.restore(); }
      }
      // any other camera on the world (a mirror, thumbnails, the viewmodel pass): the whole world, as it is
      if (!self.hidden.length) { depth++; try { return render0(scene, camera); } finally { depth--; } }
      const keep = self.hidden.slice();
      self.restore();
      depth++;
      try { return render0(scene, camera); } finally { depth--; for (const o of keep) if (o.visible) { o.visible = false; self.hidden.push(o); } }
    };
    // the shadow maps see everything (outside things still shade the inside through the openings)
    const sm = r.shadowMap, shadow0 = sm.render.bind(sm);
    sm.render = function (...a) {
      if (!self.hidden.length) return shadow0(...a);
      const keep = self.hidden.slice();
      self.restore();
      // (a skinned mesh left out of the pass had its bones skipped this frame: bring them up to date for its shadow)
      for (const o of keep) if (o.isSkinnedMesh && o.castShadow) o.skeleton?.update();
      try { return shadow0(...a); } finally {
        for (const o of keep) if (o.visible) { o.visible = false; self.hidden.push(o); }
      }
    };
  }
}
