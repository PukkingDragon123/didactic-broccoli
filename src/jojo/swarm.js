// The Harvest swarm: a few dozen 4 cm critters scurrying round their boy, over the pavement and up the nearest wall.
// One InstancedMesh per pose of the model's scurry clip (src/jojo/assets.js swarmFrames): each critter steps through
// the poses at its own pace while it runs, holds still when it stops; a few hundred matrices a frame, one draw a pose.
//   const S = new Swarm(game, frames, { count, scale })   S.anchor = () => ({ pos, wall: { axis: 'z', at, n } | null })
//   S.update(dt)   S.scatter(from)   S.visible   S.dispose()
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const rnd = (a, b) => a + Math.random() * (b - a);

export class Swarm {
  constructor(game, frames, { count = 26, scale = 0.0011, radius = [0.25, 1.5], wallShare = 0.3 } = {}) {
    this.game = game;
    this.scale = scale;
    this.radius = radius;
    this.wallShare = wallShare;
    this.group = new THREE.Group();
    this.group.name = 'harvest-swarm';
    this.meshes = frames.map((f) => {
      const m = new THREE.InstancedMesh(f.geometry, f.material, count);
      m.count = 0; m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false;
      this.group.add(m);
      return m;
    });
    this.anchor = () => null;
    this.bugs = [];
    for (let i = 0; i < count; i++) this.bugs.push({ p: new THREE.Vector3(), d: new THREE.Vector3(0, 0, 1), t: null, wall: false, wait: rnd(0, 2), speed: rnd(0.22, 0.42), ph: Math.random() * 8, fps: rnd(14, 20), placed: false });
    game.scene.add(this.group);
  }

  get visible() { return this.group.visible; }
  set visible(v) { this.group.visible = v; }

  /** Pick somewhere new to run to (round the boy, or up his wall). */
  retarget(b, A) {
    const W = A.wall;
    if (W && Math.random() < this.wallShare) {
      // a point on the wall (x along it, y up to 1.3 m) near the boy
      const along = W.axis === 'z' ? A.pos.x : A.pos.z;
      b.t = { wall: true, u: along + rnd(-1.4, 1.4), y: rnd(0.12, 1.25) };
    } else {
      const a = Math.random() * Math.PI * 2, r = rnd(this.radius[0], this.radius[1]);
      b.t = { wall: false, x: A.pos.x + Math.cos(a) * r, z: A.pos.z + Math.sin(a) * r };
      // never behind the wall (inside the house front): kept on the pavement side of it
      if (W) { const k = W.axis === 'z' ? 'z' : 'x'; b.t[k] = W.at + W.n * Math.max(0.04, (b.t[k] - W.at) * W.n); }
    }
  }

  /** Everyone bolts away from a point (a dropped capsule, a stamp). */
  scatter(from) {
    for (const b of this.bugs) { if (b.wall) continue; _p.subVectors(b.p, from).setY(0); if (_p.lengthSq() < 4) { _p.normalize().multiplyScalar(rnd(0.6, 1.2)); b.t = { wall: false, x: b.p.x + _p.x, z: b.p.z + _p.z }; b.wait = 0; b.speed = rnd(0.5, 0.7); } }
  }

  update(dt) {
    const A = this.anchor();
    if (!A || !this.group.visible) { for (const m of this.meshes) m.count = 0; return; }
    const W = A.wall, F = this.meshes.length;
    for (const m of this.meshes) m.count = 0;
    for (const b of this.bugs) {
      // the boy was put somewhere new (he came round the corner, a scene cut): they're simply with him again
      if (b.placed && Math.hypot(b.p.x - A.pos.x, b.p.z - A.pos.z) > 8) { b.placed = false; b.wall = false; b.t = null; b.wait = rnd(0, 1); }
      if (!b.placed) { const a = Math.random() * 6.28, r = rnd(0.3, 1.2); b.p.set(A.pos.x + Math.cos(a) * r, 0, A.pos.z + Math.sin(a) * r); if (W) { const k = W.axis === 'z' ? 'z' : 'x'; b.p[k] = W.at + W.n * Math.max(0.04, (b.p[k] - W.at) * W.n); } b.placed = true; }
      // the boy walked off: the stragglers catch up at a run
      const far = !b.wall && Math.hypot(b.p.x - A.pos.x, b.p.z - A.pos.z) > this.radius[1] + 1.2;
      if (far) { b.wall = false; b.p.y = 0; b.t = null; b.wait = 0; }
      if (b.wall && (!W)) { b.wall = false; b.p.y = 0; b.t = null; }
      let moving = false;
      if (b.wait > 0) b.wait -= dt;
      else {
        if (!b.t) this.retarget(b, A);
        const T = b.t, sp = (far ? 1.6 : b.speed) * dt;
        if (T.wall && W) {
          if (!b.wall) {
            // run to the foot of the wall first, then climb
            const fx = W.axis === 'z' ? T.u : W.at + W.n * 0.02, fz = W.axis === 'z' ? W.at + W.n * 0.02 : T.u;
            _p.set(fx - b.p.x, 0, fz - b.p.z);
            const d = _p.length();
            if (d < 0.03) { b.wall = true; b.p.set(W.axis === 'z' ? b.p.x : W.at + W.n * 0.004, 0.01, W.axis === 'z' ? W.at + W.n * 0.004 : b.p.z); }
            else { b.d.copy(_p).divideScalar(d); b.p.addScaledVector(b.d, Math.min(d, sp)); moving = true; }
          } else {
            const u = W.axis === 'z' ? b.p.x : b.p.z;
            _p.set(T.u - u, T.y - b.p.y, 0);
            const d = _p.length();
            if (d < 0.02) { b.t = null; b.wait = rnd(0.6, 3); }
            else {
              _p.divideScalar(d);
              const k = Math.min(d, sp * 0.8);
              if (W.axis === 'z') b.p.x += _p.x * k; else b.p.z += _p.x * k;
              b.p.y += _p.y * k; b.d.set(_p.x, _p.y, 0); moving = true;
            }
          }
        } else {
          if (b.wall) {
            // down the wall to the pavement, then off across it
            b.p.y -= sp * 0.8; b.d.set(0, -1, 0); moving = true;
            if (b.p.y <= 0.01) { b.wall = false; b.p.y = 0; b.p.x += W?.axis === 'x' ? W.n * 0.02 : 0; b.p.z += W?.axis === 'z' ? W.n * 0.02 : 0; }
          } else {
            _p.set(T.x - b.p.x, 0, T.z - b.p.z);
            const d = _p.length();
            if (d < 0.02) { b.t = null; b.wait = rnd(0.4, 2.8); }
            else {
              _p.divideScalar(d);
              // turn toward the way it's going (no instant snaps)
              b.d.lerp(_p, Math.min(1, dt * 10)).setY(0).normalize();
              b.p.addScaledVector(b.d, Math.min(d, sp));
              moving = true;
            }
          }
        }
      }
      // the pose: running steps through the scurry frames; standing still holds one
      if (moving) b.ph += dt * b.fps;
      const f = moving ? Math.floor(b.ph) % F : 0;
      // the frame: on the ground (up = y, forward = d), on the wall (up = the wall's normal)
      if (b.wall && W) {
        _y.set(W.axis === 'x' ? W.n : 0, 0, W.axis === 'z' ? W.n : 0);
        _z.copy(b.d);
        if (_z.lengthSq() < 1e-4) _z.set(0, 1, 0);
        _z.addScaledVector(_y, -_z.dot(_y)).normalize();
      } else {
        _y.set(0, 1, 0);
        _z.set(b.d.x, 0, b.d.z);
        if (_z.lengthSq() < 1e-4) _z.set(0, 0, 1);
        _z.normalize();
      }
      _x.crossVectors(_y, _z);
      _m.makeBasis(_x, _y, _z);
      _q.setFromRotationMatrix(_m);
      _s.setScalar(this.scale);
      _m.compose(b.p, _q, _s);
      const mesh = this.meshes[f];
      mesh.setMatrixAt(mesh.count++, _m);
    }
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }

  dispose() { this.group.removeFromParent(); for (const m of this.meshes) m.dispose(); }
}
