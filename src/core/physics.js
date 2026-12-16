// The world's physics: dynamic spheres (capsules, dropped things, confetti) and rigid oriented boxes (the props:
// cups, bottles, crates, books, plushies... see src/game/PropPhysics.js) against static oriented boxes, plus
// sphere / sphere, sphere / box and box / box contacts.
//   - fixed timestep (1/150 s) with an accumulator and interpolated visuals, so the result never depends on the
//     frame rate and nothing stutters between steps
//   - broadphase: static boxes live in a uniform 2 m grid on x / z (huge ones in a short list of their own), dynamic
//     boxes are pruned by their bounding spheres
//   - sleeping: still bodies stop being simulated until something wakes them (a hit, a grab, a lost support); with a
//     focus point (the player) only bodies within `awakeRadius` are simulated at all
//   - boxes: sequential impulses on corner contacts (Coulomb friction, restitution, a capped positional bias), a soft
//     point joint for grabbing (`grab()`: a spring with frequency / damping and a force limit, so heavy things lag)
//   physics.stats: { ms, steps, bodies, boxes, awake, contacts } of the last frame
import * as THREE from 'three';

const _v = new THREE.Vector3();
const _l = new THREE.Vector3();
const _c = new THREE.Vector3();
const _n = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _qi = new THREE.Quaternion();
const _axis = new THREE.Vector3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _t1 = new THREE.Vector3(), _t2 = new THREE.Vector3(), _w = new THREE.Vector3();
const _p0 = new THREE.Vector3();
const _e0 = new THREE.Vector3(), _e1 = new THREE.Vector3(), _e2 = new THREE.Vector3();
const _m3 = new THREE.Matrix3(), _k3 = new THREE.Matrix3();

const H = 1 / 150; // fixed step
const MAX_STEPS = 8; // per frame (a long hitch drops time rather than spiralling)
const CELL = 2; // static grid cell (m)
const BIG = 600; // colliders spanning more cells than this skip the grid
const ITER = 6; // box solver iterations per step
const SLOP = 0.002, BIAS = 0.2, MAX_BIAS = 0.6;
const cellKey = (ix, iz) => (ix + 32768) * 65536 + (iz + 32768);
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export class Collider {
  constructor({ center, half, quat = null, rotY = 0, friction = 0.45, restitution = 0.35, material = 'wood', tag = null }) {
    this.half = half.clone();
    this.center = center.clone();
    this.quat = quat ? quat.clone() : new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
    this.friction = friction;
    this.restitution = restitution;
    this.material = material;
    this.tag = tag;
    this.enabled = true;
    this._q = 0; // broadphase query stamp
    this.update();
  }
  update() {
    this.matrix = new THREE.Matrix4().compose(this.center, this.quat, new THREE.Vector3(1, 1, 1));
    this.inv = this.matrix.clone().invert();
    // tight world AABB of the oriented box
    const e = this.matrix.elements, h = this.half;
    const ex = Math.abs(e[0]) * h.x + Math.abs(e[4]) * h.y + Math.abs(e[8]) * h.z;
    const ey = Math.abs(e[1]) * h.x + Math.abs(e[5]) * h.y + Math.abs(e[9]) * h.z;
    const ez = Math.abs(e[2]) * h.x + Math.abs(e[6]) * h.y + Math.abs(e[10]) * h.z;
    this.min = new THREE.Vector3(this.center.x - ex, this.center.y - ey, this.center.z - ez);
    this.max = new THREE.Vector3(this.center.x + ex, this.center.y + ey, this.center.z + ez);
    this.world?.gridMove(this);
  }
  /** Is the world point p inside (grown by `pad`)? */
  contains(p, pad = 0) {
    _l.copy(p).applyMatrix4(this.inv);
    return Math.abs(_l.x) <= this.half.x + pad && Math.abs(_l.y) <= this.half.y + pad && Math.abs(_l.z) <= this.half.z + pad;
  }
}

export class Body {
  constructor(o) {
    this.radius = o.radius;
    this.pos = o.position.clone();
    this.prev = this.pos.clone();
    this.vel = o.velocity ? o.velocity.clone() : new THREE.Vector3();
    this.angVel = new THREE.Vector3();
    this.mass = o.mass ?? 1;
    this.restitution = o.restitution ?? 0.38;
    this.friction = o.friction ?? 0.35;
    this.rollDamping = o.rollDamping ?? 1.6;
    this.linearDamping = o.linearDamping ?? 0.05;
    this.gravityScale = o.gravityScale ?? 1;
    this.object = o.object || null; // THREE.Object3D synced to body
    this.roll = o.roll ?? true;
    this.onImpact = o.onImpact || null;
    this.collideBodies = o.collideBodies ?? true;
    this.sleeping = false;
    this.sleepTimer = 0;
    this.contact = false;
    this.lastImpact = 0;
    this.userData = o.userData || {};
    this.group = o.group ?? 1;
  }
  wake() { this.sleeping = false; this.sleepTimer = 0; }
  // (enough of the rigid-body interface for a grab joint: a point mass)
  get invMass() { return 1 / this.mass; }
  get quat() { return IDQ; }
  invIw(v) { return v.set(0, 0, 0); }
  pointVel(p, out) { return out.copy(this.vel); }
  applyImpulse(j) { this.vel.addScaledVector(j, 1 / this.mass); }
  toWorld(local, out) { return out.copy(this.pos); }
}
const IDQ = new THREE.Quaternion();

/**
 * A rigid oriented box. o: { half, position (centre), quaternion, mass, friction, restitution, object, objOffset (the
 * object's origin in body space), objQuat (the object's rotation in body space), onImpact(speed, material, other),
 * sleeping, linearDamping, angularDamping, userData }
 */
export class BoxBody {
  constructor(o) {
    this.isBox = true;
    this.half = o.half.clone();
    this.pos = o.position.clone();
    this.quat = (o.quaternion || new THREE.Quaternion()).clone();
    this.prev = this.pos.clone(); this.prevQ = this.quat.clone();
    this.vel = o.velocity ? o.velocity.clone() : new THREE.Vector3();
    this.angVel = new THREE.Vector3();
    this.setMass(o.mass ?? 1);
    this.friction = o.friction ?? 0.5;
    this.restitution = o.restitution ?? 0.18;
    this.linearDamping = o.linearDamping ?? 0.08;
    this.angularDamping = o.angularDamping ?? 0.6;
    this.gravityScale = o.gravityScale ?? 1;
    this.object = o.object || null;
    this.objOffset = (o.objOffset || new THREE.Vector3()).clone();
    this.objQuat = (o.objQuat || new THREE.Quaternion()).clone();
    this.onImpact = o.onImpact || null;
    this.material = o.material || 'wood';
    this.sleeping = o.sleeping ?? false;
    this.sleepTimer = 0;
    this.contact = false;
    this.frozen = false; // out of the focus radius
    this.lastImpact = 0;
    this.radius = this.half.length();
    this.userData = o.userData || {};
    this.ignore = null; // Map: bodies it does not collide with (placed overlapping) -> how deep they were then (src/game/PropPhysics.js)
    this.axes = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    this.updateAxes();
  }
  setMass(m) {
    this.mass = m;
    this.invMass = m > 0 ? 1 / m : 0;
    const h = this.half, x = (2 * h.x) ** 2, y = (2 * h.y) ** 2, z = (2 * h.z) ** 2;
    // a touch more inertia than a solid box: real props are hollow-ish and this keeps corners from chattering
    this.invI = new THREE.Vector3(12 / (m * (y + z) * 1.3), 12 / (m * (x + z) * 1.3), 12 / (m * (x + y) * 1.3));
  }
  updateAxes() {
    this.axes[0].set(1, 0, 0).applyQuaternion(this.quat);
    this.axes[1].set(0, 1, 0).applyQuaternion(this.quat);
    this.axes[2].set(0, 0, 1).applyQuaternion(this.quat);
  }
  wake() { this.sleeping = false; this.sleepTimer = 0; }
  /** World inverse inertia applied to v (in place). */
  invIw(v) {
    _qi.copy(this.quat).invert();
    v.applyQuaternion(_qi);
    v.x *= this.invI.x; v.y *= this.invI.y; v.z *= this.invI.z;
    return v.applyQuaternion(this.quat);
  }
  /** Velocity of the world point p (out). */
  pointVel(p, out) { return out.subVectors(p, this.pos).crossVectors(this.angVel, out).add(this.vel); }
  applyImpulse(j, p) {
    if (!this.invMass) return;
    this.vel.addScaledVector(j, this.invMass);
    _w.subVectors(p, this.pos).cross(j);
    this.angVel.add(this.invIw(_w));
  }
  /** World point of a body-space point (out). */
  toWorld(local, out) { return out.copy(local).applyQuaternion(this.quat).add(this.pos); }
  toLocal(world, out) { _qi.copy(this.quat).invert(); return out.subVectors(world, this.pos).applyQuaternion(_qi); }
  /** Is the world point p inside (grown by pad)? local: optional out for the body-space point. */
  inside(p, pad = 0, local = _l) {
    this.toLocal(p, local);
    return Math.abs(local.x) <= this.half.x + pad && Math.abs(local.y) <= this.half.y + pad && Math.abs(local.z) <= this.half.z + pad;
  }
  sync(alpha) {
    const o = this.object;
    if (!o) return;
    const far = this.prev.distanceToSquared(this.pos) > 0.25;
    _p0.lerpVectors(far ? this.pos : this.prev, this.pos, alpha);
    _q.slerpQuaternions(far ? this.quat : this.prevQ, this.quat, alpha);
    o.quaternion.copy(_q).multiply(this.objQuat);
    o.position.copy(this.objOffset).applyQuaternion(_q).add(_p0);
  }
}

// contact sample points of a box (unit coords): the 8 corners, then the 12 edge midpoints (they catch a box resting
// across another's edge, where no corner is inside)
const SIGNS = [[-1, -1, -1], [1, -1, -1], [-1, 1, -1], [1, 1, -1], [-1, -1, 1], [1, -1, 1], [-1, 1, 1], [1, 1, 1],
  [0, -1, -1], [0, 1, -1], [0, -1, 1], [0, 1, 1], [-1, 0, -1], [1, 0, -1], [-1, 0, 1], [1, 0, 1], [-1, -1, 0], [1, -1, 0], [-1, 1, 0], [1, 1, 0]];
const NPTS = SIGNS.length;

export class Physics {
  constructor({ fixed = true } = {}) {
    this.bodies = []; // spheres
    this.boxes = []; // rigid boxes
    this.colliders = [];
    this.gravity = new THREE.Vector3(0, -9.81, 0);
    this.time = 0;
    this.fixed = fixed;
    this.acc = 0;
    this.grid = new Map();
    this.big = [];
    this.qstamp = 1;
    this.focus = null; // Vector3: only bodies near it are simulated
    this.awakeRadius = 9;
    this.contacts = [];
    this.pool = [];
    this.joints = new Set();
    this.stats = { ms: 0, steps: 0, bodies: 0, boxes: 0, awake: 0, contacts: 0 };
    this._near = [];
  }

  // ------------------------------------------------------------------ static boxes + grid
  addBox(o) {
    const c = new Collider(o);
    this.colliders.push(c);
    c.world = this;
    this.gridAdd(c);
    return c;
  }
  removeCollider(c) {
    const i = this.colliders.indexOf(c);
    if (i >= 0) this.colliders.splice(i, 1);
    this.gridRemove(c);
    c.world = null;
  }
  gridAdd(c) {
    const x0 = Math.floor(c.min.x / CELL), x1 = Math.floor(c.max.x / CELL), z0 = Math.floor(c.min.z / CELL), z1 = Math.floor(c.max.z / CELL);
    c._cells = [];
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > BIG) { this.big.push(c); c._big = true; return; }
    c._big = false;
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const k = cellKey(ix, iz);
      let l = this.grid.get(k);
      if (!l) this.grid.set(k, (l = []));
      l.push(c);
      c._cells.push(k);
    }
  }
  gridRemove(c) {
    if (c._big) { const i = this.big.indexOf(c); if (i >= 0) this.big.splice(i, 1); return; }
    for (const k of c._cells || []) {
      const l = this.grid.get(k);
      const i = l ? l.indexOf(c) : -1;
      if (i >= 0) l.splice(i, 1);
    }
    c._cells = [];
  }
  gridMove(c) { if (c._cells) { this.gridRemove(c); this.gridAdd(c); } }

  /** Static colliders whose AABB overlaps the box (minx..maxz); out: array (cleared). */
  query(minX, minY, minZ, maxX, maxY, maxZ, out) {
    out.length = 0;
    const s = ++this.qstamp;
    const test = (c) => {
      if (c._q === s || !c.enabled) return;
      c._q = s;
      if (maxX < c.min.x || minX > c.max.x || maxY < c.min.y || minY > c.max.y || maxZ < c.min.z || minZ > c.max.z) return;
      out.push(c);
    };
    const x0 = Math.floor(minX / CELL), x1 = Math.floor(maxX / CELL), z0 = Math.floor(minZ / CELL), z1 = Math.floor(maxZ / CELL);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const l = this.grid.get(cellKey(ix, iz));
      if (l) for (let i = 0; i < l.length; i++) test(l[i]);
    }
    for (let i = 0; i < this.big.length; i++) test(this.big[i]);
    return out;
  }

  /** First static collider hit by a ray (origin o, unit dir d) within far: { t, collider, normal } or null. */
  raycast(o, d, far, ignore = null) {
    const lo = _a.copy(o).min(_b.copy(o).addScaledVector(d, far)), hi = _b.copy(o).max(_c.copy(o).addScaledVector(d, far));
    const list = this.query(lo.x, lo.y, lo.z, hi.x, hi.y, hi.z, this._near);
    let best = null;
    for (const c of list) {
      if (c === ignore) continue;
      const lo2 = _l.copy(o).applyMatrix4(c.inv), ld = _n.copy(d).transformDirection(c.inv);
      let t0 = 0, t1 = far, ax = -1, sg = 0;
      for (let k = 0; k < 3; k++) {
        const oo = lo2.getComponent(k), dd = ld.getComponent(k), h = c.half.getComponent(k);
        if (Math.abs(dd) < 1e-9) { if (Math.abs(oo) > h) { t0 = Infinity; break; } continue; }
        let ta = (-h - oo) / dd, tb = (h - oo) / dd, s = -1;
        if (ta > tb) { const tt = ta; ta = tb; tb = tt; s = 1; }
        if (ta > t0) { t0 = ta; ax = k; sg = s; }
        if (tb < t1) t1 = tb;
        if (t0 > t1) { t0 = Infinity; break; }
      }
      if (t0 === Infinity || ax < 0 || (best && t0 >= best.t)) continue;
      const nrm = new THREE.Vector3().setComponent(ax, sg).applyQuaternion(c.quat);
      best = { t: t0, collider: c, normal: nrm };
    }
    return best;
  }

  /** Would a box (centre, rotation, half sizes) sit sunk into a static box (its corners pulled in by `shrink`)? */
  embedded(pos, quat, half, shrink = 0.02, skip = null) {
    const r = half.length();
    const near = this.query(pos.x - r, pos.y - r, pos.z - r, pos.x + r, pos.y + r, pos.z + r, []);
    for (const s of SIGNS.slice(0, 8)) {
      _a.set(s[0] * Math.max(0, half.x - shrink), s[1] * Math.max(0, half.y - shrink), s[2] * Math.max(0, half.z - shrink)).applyQuaternion(quat).add(pos);
      for (const k of near) if (k !== skip && (!skip || k.tag !== skip) && k.contains(_a, -0.004)) return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ bodies
  addBody(o) { const b = new Body(o); this.bodies.push(b); if (b.object) b.object.position.copy(b.pos); return b; }
  removeBody(b) {
    if (b?.isBox) return this.removeBoxBody(b);
    const i = this.bodies.indexOf(b); if (i >= 0) this.bodies.splice(i, 1);
    for (const j of this.joints) if (j.body === b) this.joints.delete(j);
  }
  addBoxBody(o) { const b = new BoxBody(o); this.boxes.push(b); b.sync(1); return b; }
  removeBoxBody(b) {
    const i = this.boxes.indexOf(b); if (i >= 0) this.boxes.splice(i, 1);
    for (const j of this.joints) if (j.body === b) this.joints.delete(j);
    for (const o of this.boxes) o.ignore?.delete(b);
  }

  /**
   * A soft point joint pulling the body-space point `local` of box body b towards `target` (world; move it every
   * frame). freq (Hz) / damp (ratio) shape the spring, maxForce (N) limits it. Returns the joint ({ target, ... });
   * release with ungrab(joint).
   */
  grab(b, local, target, { freq = 4.5, damp = 0.85, maxForce = 220 } = {}) {
    const j = { body: b, local: local.clone(), target: target.clone(), freq, damp, maxForce, acc: new THREE.Vector3(), spin: new THREE.Vector3() };
    this.joints.add(j);
    b.wake();
    return j;
  }
  ungrab(j) { this.joints.delete(j); }

  // ------------------------------------------------------------------ stepping
  step(dt) {
    const t0 = now();
    if (!this.fixed) {
      dt = Math.min(dt, 1 / 20);
      const sub = Math.max(1, Math.ceil(dt / H));
      const h = dt / sub;
      for (let s = 0; s < sub; s++) this.substep(h);
      this.syncAll(1, dt);
      this.stats.steps = sub;
    } else {
      this.acc += Math.min(dt, 0.1);
      let n = 0;
      while (this.acc >= H && n < MAX_STEPS) {
        this.substep(H);
        this.acc -= H;
        n++;
      }
      if (n === MAX_STEPS && this.acc > H) this.acc = 0;
      this.syncAll(this.acc / H, dt);
      this.stats.steps = n;
    }
    const st = this.stats;
    st.ms = st.ms * 0.9 + (now() - t0) * 0.1;
    st.last = now() - t0;
    st.bodies = this.bodies.length; st.boxes = this.boxes.length;
    let aw = 0;
    for (const b of this.boxes) if (!b.sleeping && !b.frozen) aw++;
    for (const b of this.bodies) if (!b.sleeping && !b.frozen) aw++;
    st.awake = aw;
  }

  syncAll(alpha, dt) {
    for (const b of this.bodies) {
      if (!b.object) continue;
      if (b.prev.distanceToSquared(b.pos) > 0.25) b.object.position.copy(b.pos);
      else b.object.position.lerpVectors(b.prev, b.pos, alpha);
      if (b.roll && !b.sleeping) {
        const w = b.angVel.length();
        if (w > 1e-4) {
          _axis.copy(b.angVel).divideScalar(w);
          _q.setFromAxisAngle(_axis, w * dt);
          b.object.quaternion.premultiply(_q);
        }
      }
    }
    for (const b of this.boxes) if (!b.sleeping || b._moved) { b.sync(alpha); b._moved = !b.sleeping; }
  }

  isFrozen(b) {
    const f = this.focus;
    if (!f) return false;
    const dx = b.pos.x - f.x, dz = b.pos.z - f.z;
    return dx * dx + dz * dz > this.awakeRadius * this.awakeRadius;
  }

  substep(h) {
    this.time += h;
    const bodies = this.bodies;
    // grabbed spheres: the spring acts before they move
    for (const j of this.joints) {
      if (j.body.isBox) continue;
      j.body.wake();
      this.prepJoint(j, h);
      for (let it = 0; it < 3; it++) this.solveJoint(j, h);
    }
    for (const b of bodies) {
      b.prev.copy(b.pos);
      b.frozen = this.focus ? this.isFrozen(b) : false;
      if (b.sleeping || b.frozen) continue;
      b.vel.addScaledVector(this.gravity, h * b.gravityScale);
      b.vel.multiplyScalar(1 - b.linearDamping * h);
      b.pos.addScaledVector(b.vel, h);
      b.contact = false;
    }
    // static colliders
    const near = this._near;
    for (const b of bodies) {
      if (b.sleeping || b.frozen) continue;
      const r = b.radius;
      this.query(b.pos.x - r, b.pos.y - r, b.pos.z - r, b.pos.x + r, b.pos.y + r, b.pos.z + r, near);
      for (let i = 0; i < near.length; i++) this.sphereBox(b, near[i], h);
      // and the prop boxes
      if (b.collideBodies && this.boxes.length) this.sphereBoxBodies(b, h);
    }
    // sphere-sphere
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      if (!a.collideBodies || a.frozen) continue;
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        if (!b.collideBodies || b.frozen || (a.sleeping && b.sleeping) || !(a.group & b.group)) continue;
        _v.subVectors(b.pos, a.pos);
        const rr = a.radius + b.radius;
        const d2 = _v.lengthSq();
        if (d2 >= rr * rr || d2 < 1e-12) continue;
        const d = Math.sqrt(d2);
        _n.copy(_v).divideScalar(d);
        const pen = rr - d;
        const im1 = a.sleeping ? 0 : 1 / a.mass, im2 = b.sleeping ? 0 : 1 / b.mass;
        const ims = im1 + im2 || 1;
        a.pos.addScaledVector(_n, -pen * (im1 / ims));
        b.pos.addScaledVector(_n, pen * (im2 / ims));
        const rv = _v.subVectors(b.vel, a.vel).dot(_n);
        if (rv < 0) {
          const e = Math.min(a.restitution, b.restitution);
          const j = (-(1 + e) * rv) / ims;
          a.vel.addScaledVector(_n, -j * im1);
          b.vel.addScaledVector(_n, j * im2);
          if (-rv > 0.6) { a.wake(); b.wake(); }
          if (-rv > 0.25 && this.time - a.lastImpact > 0.06) {
            a.lastImpact = this.time;
            a.onImpact?.(-rv, 'capsule', b);
          }
        }
      }
    }
    // sleep + rolling resistance
    for (const b of bodies) {
      if (b.sleeping || b.frozen) continue;
      if (b.contact) {
        b.vel.multiplyScalar(Math.max(0, 1 - b.rollDamping * h));
      }
      const sp = b.vel.lengthSq();
      if (b.contact && sp < 0.0016) {
        b.sleepTimer += h;
        if (b.sleepTimer > 0.6) { b.sleeping = true; b.vel.set(0, 0, 0); b.angVel.multiplyScalar(0); }
      } else b.sleepTimer = 0;
      if (b.pos.y < -20) { b.pos.set(0, 2, 0); b.vel.set(0, 0, 0); }
    }
    if (this.boxes.length) this.stepBoxes(h);
  }

  sphereBox(b, c, h) {
    _l.copy(b.pos).applyMatrix4(c.inv);
    const hx = c.half.x, hy = c.half.y, hz = c.half.z;
    _c.set(Math.max(-hx, Math.min(hx, _l.x)), Math.max(-hy, Math.min(hy, _l.y)), Math.max(-hz, Math.min(hz, _l.z)));
    _v.subVectors(_l, _c);
    let d = _v.length();
    let pen;
    if (d > 1e-6) {
      if (d >= b.radius) return;
      _n.copy(_v).divideScalar(d);
      pen = b.radius - d;
    } else {
      // centre inside box: push out along the axis of least penetration
      const px = hx - Math.abs(_l.x), py = hy - Math.abs(_l.y), pz = hz - Math.abs(_l.z);
      if (px < py && px < pz) { _n.set(Math.sign(_l.x) || 1, 0, 0); pen = px + b.radius; }
      else if (py < pz) { _n.set(0, Math.sign(_l.y) || 1, 0); pen = py + b.radius; }
      else { _n.set(0, 0, Math.sign(_l.z) || 1); pen = pz + b.radius; }
    }
    _n.applyQuaternion(c.quat);
    b.pos.addScaledVector(_n, pen);
    const vn = b.vel.dot(_n);
    if (_n.y > 0.5) b.contact = true;
    if (vn < 0) {
      const e = vn < -0.5 ? Math.min(b.restitution, c.restitution) * 1.6 : 0;
      b.vel.addScaledVector(_n, -(1 + e) * vn);
      // Coulomb friction on the tangential velocity
      _v.copy(b.vel).addScaledVector(_n, -b.vel.dot(_n));
      const vt = _v.length();
      if (vt > 1e-5) {
        const mu = (b.friction + c.friction) * 0.5;
        const drop = Math.min(vt, mu * -vn * (1 + e) * 0.35);
        b.vel.addScaledVector(_v, -drop / vt);
      }
      if (-vn > 0.22 && this.time - b.lastImpact > 0.05) {
        b.lastImpact = this.time;
        b.onImpact?.(-vn, c.material, c);
      }
    }
    // rolling: angular velocity from tangential motion
    if (b.roll && _n.y > 0.3) {
      _v.crossVectors(_n, b.vel).divideScalar(b.radius);
      b.angVel.lerp(_v, Math.min(1, h * 30));
    }
  }

  /** A sphere against the rigid boxes: pushed out, with an impulse both ways. */
  sphereBoxBodies(s, h) {
    for (const B of this.boxes) {
      if (B.frozen) continue;
      const rr = s.radius + B.radius;
      if (_v.subVectors(s.pos, B.pos).lengthSq() > rr * rr) continue;
      B.toLocal(s.pos, _l);
      const hx = B.half.x, hy = B.half.y, hz = B.half.z;
      _c.set(Math.max(-hx, Math.min(hx, _l.x)), Math.max(-hy, Math.min(hy, _l.y)), Math.max(-hz, Math.min(hz, _l.z)));
      _v.subVectors(_l, _c);
      const d = _v.length();
      let pen;
      if (d > 1e-6) { if (d >= s.radius) continue; _n.copy(_v).divideScalar(d); pen = s.radius - d; }
      else {
        const px = hx - Math.abs(_l.x), py = hy - Math.abs(_l.y), pz = hz - Math.abs(_l.z);
        if (px < py && px < pz) { _n.set(Math.sign(_l.x) || 1, 0, 0); pen = px + s.radius; }
        else if (py < pz) { _n.set(0, Math.sign(_l.y) || 1, 0); pen = py + s.radius; }
        else { _n.set(0, 0, Math.sign(_l.z) || 1); pen = pz + s.radius; }
      }
      _n.applyQuaternion(B.quat);
      const cp = _a.copy(_c).applyQuaternion(B.quat).add(B.pos);
      s.pos.addScaledVector(_n, pen);
      if (_n.y > 0.5) s.contact = true;
      const vb = B.sleeping ? _b.set(0, 0, 0) : B.pointVel(cp, _b);
      const vn = _t1.subVectors(s.vel, vb).dot(_n);
      if (vn >= 0) continue;
      const rB = _t2.subVectors(cp, B.pos);
      const rn = _w.crossVectors(rB, _n);
      const kB = B.sleeping ? 0 : B.invMass + _n.dot(B.invIw(rn).cross(rB));
      const e = vn < -0.5 ? Math.min(s.restitution, B.restitution) : 0;
      const j = (-(1 + e) * vn) / (1 / s.mass + kB);
      s.vel.addScaledVector(_n, j / s.mass);
      if (-vn > 0.8 && B.sleeping && j > B.mass * 0.4) B.wake();
      if (!B.sleeping) B.applyImpulse(_v.copy(_n).multiplyScalar(-j), cp);
      if (-vn > 0.22 && this.time - s.lastImpact > 0.05) { s.lastImpact = this.time; s.onImpact?.(-vn, B.material, B); }
    }
  }

  // ------------------------------------------------------------------ rigid boxes
  contact() {
    const c = this.pool.pop() || { p: new THREE.Vector3(), n: new THREE.Vector3(), rA: new THREE.Vector3(), rB: new THREE.Vector3(), t1: new THREE.Vector3(), t2: new THREE.Vector3() };
    this.contacts.push(c);
    return c;
  }

  stepBoxes(h) {
    const boxes = this.boxes, g = this.gravity;
    for (const j of this.joints) if (j.body.isBox && j.body.sleeping) j.body.wake();
    let active = 0;
    for (const b of boxes) {
      b.prev.copy(b.pos); b.prevQ.copy(b.quat);
      b.frozen = this.focus ? this.isFrozen(b) : false;
      if (b.frozen) { b.vel.set(0, 0, 0); b.angVel.set(0, 0, 0); continue; }
      if (b.sleeping) continue;
      active++;
      b.vel.addScaledVector(g, h * b.gravityScale);
      b.vel.multiplyScalar(Math.max(0, 1 - b.linearDamping * h));
      b.angVel.multiplyScalar(Math.max(0, 1 - b.angularDamping * h));
      b.updateAxes();
      b.contact = false;
    }
    if (!active) { this.stats.contacts = 0; return; }
    // ---- contacts
    for (const c of this.contacts) this.pool.push(c);
    this.contacts.length = 0;
    const near = this._near;
    for (const b of boxes) {
      if (b.sleeping || b.frozen) continue;
      const r = b.radius;
      this.query(b.pos.x - r, b.pos.y - r, b.pos.z - r, b.pos.x + r, b.pos.y + r, b.pos.z + r, near);
      for (let i = 0; i < near.length; i++) this.boxStatic(b, near[i], h);
      const moving = b.vel.lengthSq() > 0.01 || b.angVel.lengthSq() > 0.05;
      for (const o of boxes) {
        if (o === b || o.frozen || (!o.sleeping && o._pair === this.time) || b.ignore?.has(o)) continue;
        const rr = r + o.radius + 0.02;
        if (_v.subVectors(o.pos, b.pos).lengthSq() > rr * rr) continue;
        // whatever rests on a moving box loses its footing (one with an impact-wake threshold, wakeV: only when it's
        // pulled from under it or goes faster than half that; a pinned one, wakeV >= 50, never)
        if (moving && o.sleeping && o.pos.y > b.pos.y && (o.wakeV === undefined || (o.wakeV < 50 && (b.userData.grabbed || b.vel.lengthSq() > o.wakeV * o.wakeV * 0.25)))) o.wake();
        this.boxBox(b, o, h);
      }
      if (moving) for (const s of this.bodies) {
        if (!s.sleeping || s.pos.y < b.pos.y) continue;
        const rr = r + s.radius + 0.02;
        if (_v.subVectors(s.pos, b.pos).lengthSq() < rr * rr) s.wake();
      }
      b._pair = this.time; // (an awake pair is handled once)
    }
    const C = this.contacts;
    // ---- prepare
    for (const c of C) {
      const A = c.a, B = c.b;
      c.rA.subVectors(c.p, A.pos);
      if (B) c.rB.subVectors(c.p, B.pos);
      const vn = this.relVel(c, _v).dot(c.n);
      if (B && B.sleeping && (vn < -(B.wakeV ?? 0.5) || (A.userData.grabbed && c.pen > 0.004 && !(B.wakeV >= 50)))) B.wake(); // (wakeV: the impact it takes)
      const kn = this.effMass(A, B, c.rA, c.rB, c.n);
      c.mn = kn > 0 ? 1 / kn : 0;
      // tangent basis
      if (Math.abs(c.n.y) < 0.9) c.t1.set(0, 1, 0).cross(c.n).normalize(); else c.t1.set(1, 0, 0).cross(c.n).normalize();
      c.t2.crossVectors(c.n, c.t1);
      const k1 = this.effMass(A, B, c.rA, c.rB, c.t1), k2 = this.effMass(A, B, c.rA, c.rB, c.t2);
      c.m1 = k1 > 0 ? 1 / k1 : 0; c.m2 = k2 > 0 ? 1 / k2 : 0;
      c.bias = Math.min(MAX_BIAS, (BIAS / h) * Math.max(0, c.pen - SLOP));
      if (vn < -0.9) c.bias = Math.max(c.bias, -vn * c.e);
      c.jn = 0; c.j1 = 0; c.j2 = 0;
      if (vn < -0.6 && this.time - A.lastImpact > 0.08) { A.lastImpact = this.time; A.onImpact?.(-vn, B ? B.material : c.mat, B); }
      A.contact = true; if (B) B.contact = true;
    }
    // ---- joints (grabs)
    for (const j of this.joints) if (j.body.isBox) this.prepJoint(j, h);
    // ---- solve
    for (let it = 0; it < ITER; it++) {
      for (const j of this.joints) if (j.body.isBox) this.solveJoint(j, h);
      for (const c of C) {
        const A = c.a, B = c.b;
        const rv = this.relVel(c, _v);
        // normal
        let dj = c.mn * (-rv.dot(c.n) + c.bias);
        const j0 = c.jn;
        c.jn = Math.max(0, j0 + dj);
        dj = c.jn - j0;
        if (dj) this.applyPair(A, B, _a.copy(c.n).multiplyScalar(dj), c.p);
        // friction (box clamp)
        const lim = c.mu * c.jn;
        const rv2 = this.relVel(c, _v);
        let f1 = c.m1 * -rv2.dot(c.t1), f0 = c.j1;
        c.j1 = Math.max(-lim, Math.min(lim, f0 + f1)); f1 = c.j1 - f0;
        let f2 = c.m2 * -rv2.dot(c.t2), g0 = c.j2;
        c.j2 = Math.max(-lim, Math.min(lim, g0 + f2)); f2 = c.j2 - g0;
        if (f1 || f2) this.applyPair(A, B, _a.copy(c.t1).multiplyScalar(f1).addScaledVector(c.t2, f2), c.p);
      }
    }
    // ---- integrate + sleep
    for (const b of boxes) {
      if (b.sleeping || b.frozen) continue;
      const v2 = b.vel.lengthSq();
      if (v2 > 400) b.vel.multiplyScalar(20 / Math.sqrt(v2));
      const w2 = b.angVel.lengthSq();
      if (w2 > 900) b.angVel.multiplyScalar(30 / Math.sqrt(w2));
      b.pos.addScaledVector(b.vel, h);
      const w = b.angVel;
      _q.set(w.x * h * 0.5, w.y * h * 0.5, w.z * h * 0.5, 0).multiply(b.quat);
      b.quat.x += _q.x; b.quat.y += _q.y; b.quat.z += _q.z; b.quat.w += _q.w;
      b.quat.normalize();
      const held = b.userData.grabbed;
      if (!held && b.contact && v2 < 0.0036 && w2 < 0.02) {
        b.sleepTimer += h;
        if (b.sleepTimer > 0.45) { b.sleeping = true; b.vel.set(0, 0, 0); b.angVel.set(0, 0, 0); b.userData.onSleep?.(b); }
      } else b.sleepTimer = 0;
      if (b.pos.y < -20) { b.vel.set(0, 0, 0); b.angVel.set(0, 0, 0); b.userData.onLost?.(b); }
    }
    this.stats.contacts = C.length;
  }

  relVel(c, out) {
    c.a.pointVel(c.p, out);
    if (c.b && !c.b.sleeping) out.sub(c.b.pointVel(c.p, _b));
    return out;
  }
  effMass(A, B, rA, rB, n) {
    let k = A.invMass + n.dot(A.invIw(_t1.crossVectors(rA, n)).cross(rA));
    if (B && !B.sleeping) k += B.invMass + n.dot(B.invIw(_t1.crossVectors(rB, n)).cross(rB));
    return k;
  }
  applyPair(A, B, j, p) {
    A.applyImpulse(j, p);
    if (B && !B.sleeping) B.applyImpulse(_c.copy(j).negate(), p);
  }

  /** Corner contacts between box b and static collider c (both ways). */
  boxStatic(b, c, h) {
    const hx = c.half.x, hy = c.half.y, hz = c.half.z, bh = b.half, ax = b.axes;
    const mu = Math.sqrt(b.friction * c.friction), e = Math.min(b.restitution, c.restitution);
    for (let i = 0; i < NPTS; i++) {
      const s = SIGNS[i];
      const p = _p0.copy(b.pos).addScaledVector(ax[0], s[0] * bh.x).addScaledVector(ax[1], s[1] * bh.y).addScaledVector(ax[2], s[2] * bh.z);
      _l.copy(p).applyMatrix4(c.inv);
      const dx = hx - Math.abs(_l.x), dy = hy - Math.abs(_l.y), dz = hz - Math.abs(_l.z);
      if (dx <= 0 || dy <= 0 || dz <= 0) continue;
      // which face it came through: the one it was outside of a step ago, else the shallowest
      b.pointVel(p, _v);
      _a.copy(p).addScaledVector(_v, -h * 1.5).applyMatrix4(c.inv);
      const ox = Math.abs(_a.x) - hx, oy = Math.abs(_a.y) - hy, oz = Math.abs(_a.z) - hz;
      let k, pen;
      if (oy > 0 && oy >= ox && oy >= oz) k = 1;
      else if (ox > 0 && ox >= oz) k = 0;
      else if (oz > 0) k = 2;
      else k = dy <= dx && dy <= dz ? 1 : dx <= dz ? 0 : 2;
      pen = k === 0 ? dx : k === 1 ? dy : dz;
      if (pen > 0.25) continue; // deep inside a big box: not a real contact
      const ct = this.contact();
      ct.a = b; ct.b = null; ct.p.copy(p);
      ct.n.set(0, 0, 0).setComponent(k, Math.sign(_l.getComponent(k)) || 1).applyQuaternion(c.quat);
      ct.pen = pen; ct.mu = mu; ct.e = e; ct.mat = c.material;
    }
    // the static box's corners inside the body (a prop lying across a small block or a thin edge)
    const cmax = Math.max(hx, hy, hz);
    if (cmax > bh.x + bh.y + bh.z) return; // a big box can't poke a corner into a small one
    for (let i = 0; i < NPTS; i++) {
      const s = SIGNS[i];
      const p = _p0.set(s[0] * hx, s[1] * hy, s[2] * hz).applyMatrix4(c.matrix);
      if (!b.inside(p, 0, _l)) continue;
      const dx = bh.x - Math.abs(_l.x), dy = bh.y - Math.abs(_l.y), dz = bh.z - Math.abs(_l.z);
      const k = dx <= dy && dx <= dz ? 0 : dy <= dz ? 1 : 2;
      const pen = k === 0 ? dx : k === 1 ? dy : dz;
      const ct = this.contact();
      ct.a = b; ct.b = null; ct.p.copy(p);
      // the body is pushed away from the corner: its own face normal, reversed
      ct.n.copy(ax[k]).multiplyScalar(-(Math.sign(_l.getComponent(k)) || 1));
      ct.pen = pen; ct.mu = mu; ct.e = e; ct.mat = c.material;
    }
  }

  /** Corner contacts between two boxes (corners of each inside the other). */
  boxBox(A, B, h) {
    const mu = Math.sqrt(A.friction * B.friction), e = Math.min(A.restitution, B.restitution);
    for (let pass = 0; pass < 2; pass++) {
      const P = pass ? B : A, Q = pass ? A : B; // corners of P inside Q
      if (!P.updateAxes || P.sleeping) P.updateAxes();
      const ax = P.axes, ph = P.half, qh = Q.half;
      // a thin Q (a magazine): every corner of P goes out through the face on P's own side, so a body lying across it
      // is lifted off whole instead of being split (half its corners pushed up, half down, staying interlocked)
      const kq = qh.y <= qh.x && qh.y <= qh.z ? 1 : qh.x <= qh.z ? 0 : 2, hq = qh.getComponent(kq);
      let side = 0;
      if (hq < 0.012) { const c = Q.toLocal(P.pos, _e2).getComponent(kq); if (Math.abs(c) > hq) side = Math.sign(c); }
      for (let i = 0; i < NPTS; i++) {
        const s = SIGNS[i];
        const p = _p0.copy(P.pos).addScaledVector(ax[0], s[0] * ph.x).addScaledVector(ax[1], s[1] * ph.y).addScaledVector(ax[2], s[2] * ph.z);
        if (!Q.inside(p, 0, _l)) continue;
        const dx = qh.x - Math.abs(_l.x), dy = qh.y - Math.abs(_l.y), dz = qh.z - Math.abs(_l.z);
        let k = dy <= dx && dy <= dz ? 1 : dx <= dz ? 0 : 2;
        let pen = k === 0 ? dx : k === 1 ? dy : dz, sg = Math.sign(_l.getComponent(k)) || 1;
        if (side) {
          const ps = hq - side * _l.getComponent(kq);
          if (k === kq || ps <= pen * 1.5) { k = kq; pen = ps; sg = side; }
        }
        if (pen > 0.2) continue;
        // normal out of Q's face (pushes P away from Q)
        _n.set(0, 0, 0).setComponent(k, sg).applyQuaternion(Q.quat);
        const ct = this.contact();
        ct.p.copy(p); ct.pen = pen; ct.mu = mu; ct.e = e; ct.mat = Q.material;
        // contacts are stored as "a pushed along n": a = the corner's owner
        if (P.sleeping) { ct.a = Q; ct.b = P; ct.n.copy(_n).negate(); }
        else { ct.a = P; ct.b = Q; ct.n.copy(_n); }
      }
      // a thin box (a magazine, a flattened carton) crossing another edge through face, where no corner or edge
      // midpoint lands inside: P's edges clipped to Q, each crossing piece pushed out of the face it costs least to
      // leave, toward P's own side
      if (Math.min(ph.x, ph.y, ph.z, qh.x, qh.y, qh.z) < 0.012) this.edgesThrough(P, Q, mu, e);
    }
  }

  edgesThrough(P, Q, mu, e) {
    const ax = P.axes, ph = P.half, qh = Q.half;
    const io = (v) => Math.abs(v.x) <= qh.x && Math.abs(v.y) <= qh.y && Math.abs(v.z) <= qh.z;
    Q.toLocal(P.pos, _e2);
    const sx = Math.sign(_e2.x) || 1, sy = Math.sign(_e2.y) || 1, sz = Math.sign(_e2.z) || 1;
    for (let i = 8; i < NPTS; i++) {
      const s = SIGNS[i], k = s[0] === 0 ? 0 : s[1] === 0 ? 1 : 2;
      _p0.copy(P.pos).addScaledVector(ax[0], s[0] * ph.x).addScaledVector(ax[1], s[1] * ph.y).addScaledVector(ax[2], s[2] * ph.z);
      const hk = ph.getComponent(k);
      Q.toLocal(_t1.copy(_p0).addScaledVector(ax[k], -hk), _e0);
      Q.toLocal(_t1.copy(_p0).addScaledVector(ax[k], hk), _e1);
      if (io(_e0) || io(_e1) || io(_t2.addVectors(_e0, _e1).multiplyScalar(0.5))) continue; // (a sample point has it)
      // Liang-Barsky: the piece of the edge inside Q
      let t0 = 0, t1 = 1;
      for (let a = 0; a < 3 && t0 < t1; a++) {
        const o = _e0.getComponent(a), d = _e1.getComponent(a) - o, hq = qh.getComponent(a);
        if (Math.abs(d) < 1e-9) { if (Math.abs(o) > hq) t1 = -1; continue; }
        let u0 = (-hq - o) / d, u1 = (hq - o) / d;
        if (u0 > u1) { const tt = u0; u0 = u1; u1 = tt; }
        if (u0 > t0) t0 = u0;
        if (u1 < t1) t1 = u1;
      }
      if (t1 - t0 < 1e-4) continue;
      _t1.copy(_e1).sub(_e0);
      _a.copy(_e0).addScaledVector(_t1, t0); _b.copy(_e0).addScaledVector(_t1, t1);
      // the cheapest way out: per Q axis, how far the piece sits in from the face on P's side
      let best = 1e9, bk = 1;
      for (const [a, sg] of [[0, sx], [1, sy], [2, sz]]) {
        const pen = qh.getComponent(a) - Math.min(sg * _a.getComponent(a), sg * _b.getComponent(a));
        if (pen < best) { best = pen; bk = a; }
      }
      if (best <= 0 || best > 0.05) continue;
      const sg = bk === 0 ? sx : bk === 1 ? sy : sz;
      const deep = sg * _a.getComponent(bk) <= sg * _b.getComponent(bk) ? _a : _b;
      _n.set(0, 0, 0).setComponent(bk, sg).applyQuaternion(Q.quat);
      const ct = this.contact();
      Q.toWorld(deep, ct.p); ct.pen = best; ct.mu = mu; ct.e = e; ct.mat = Q.material;
      if (P.sleeping) { ct.a = Q; ct.b = P; ct.n.copy(_n).negate(); }
      else { ct.a = P; ct.b = Q; ct.n.copy(_n); }
    }
  }

  // ---- grab joint (a soft point-to-point constraint, Box2D's mouse joint in 3D)
  prepJoint(j, h) {
    const b = j.body;
    if (b.sleeping) b.wake();
    if (b.frozen) return;
    const m = b.mass, w = 2 * Math.PI * j.freq;
    const d = 2 * m * j.damp * w, k = m * w * w;
    let gamma = h * (d + h * k);
    gamma = gamma ? 1 / gamma : 0;
    j.gamma = gamma;
    j.beta = h * k * gamma;
    j.rA = (j.rA || new THREE.Vector3()).copy(j.local).applyQuaternion(b.quat);
    j.p = (j.p || new THREE.Vector3()).copy(j.rA).add(b.pos);
    j.C = (j.C || new THREE.Vector3()).subVectors(j.p, j.target).multiplyScalar(j.beta);
    // K = invM*I + skew(r)^T invI skew(r) + gamma*I
    const r = j.rA;
    const el = _k3.elements;
    for (let col = 0; col < 3; col++) {
      const ecol = _t1.set(col === 0 ? 1 : 0, col === 1 ? 1 : 0, col === 2 ? 1 : 0);
      // (invI (r x e)) x r  -> the angular part of the response at r to a unit impulse along e
      const ang = b.invIw(_t2.crossVectors(r, ecol)).cross(r);
      el[col * 3] = (col === 0 ? b.invMass + gamma : 0) + ang.x;
      el[col * 3 + 1] = (col === 1 ? b.invMass + gamma : 0) + ang.y;
      el[col * 3 + 2] = (col === 2 ? b.invMass + gamma : 0) + ang.z;
    }
    j.M = (j.M || new THREE.Matrix3()).copy(_k3).invert();
    j.acc.set(0, 0, 0);
    j.maxImpulse = j.maxForce * h;
    b.userData.grabbed = true;
    // turning it (wheel / key) and keeping it from spinning on the spring
    b.angVel.multiplyScalar(Math.max(0, 1 - 7 * h));
    if (j.spin.lengthSq()) b.angVel.lerp(j.spin, Math.min(1, h * 10));
  }
  solveJoint(j, h) {
    const b = j.body;
    if (b.frozen || !j.M) return;
    const cdot = b.pointVel(_a.copy(j.rA).add(b.pos), _b);
    const rhs = _t1.copy(cdot).add(j.C).addScaledVector(j.acc, j.gamma).negate();
    const imp = rhs.applyMatrix3(j.M);
    const old = _t2.copy(j.acc);
    j.acc.add(imp);
    if (j.acc.length() > j.maxImpulse) j.acc.setLength(j.maxImpulse);
    imp.subVectors(j.acc, old);
    b.applyImpulse(imp, _a);
  }
}
