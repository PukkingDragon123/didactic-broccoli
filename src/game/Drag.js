// Drag-and-drop physics: hold LMB on a loose thing to grab it with a spring (src/core/physics.js grab joint at the
// point you clicked, so it swings and collides on its own), carry it, turn it with the mouse wheel (or hold R to tumble it, Shift+R the other way), let go
// to drop it, flick the view as you let go to throw it. Heavy things lag and sag (the spring's force is capped).
// Your free hand reaches for the grab point (FPBody 'grab' pose). Only the usual hint line shows what to do.
//   game.drag.start(body, worldPoint, cand?) / update(dt) / end() / active / body / joint
import * as THREE from 'three';
import { audio } from '../core/audio.js';

const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
const MIN_D = 0.38, MAX_D = 0.62; // how far in front of your eyes you carry things (arm's length)

export class Drag {
  constructor(game) {
    this.game = game;
    this.joint = null;
    this.body = null;
    this.hist = []; // [time, target] samples for the throw
    this.t = 0;
    this.holdHandler = {
      hint: () => this.hint(),
      hold: { update: (dt) => this.update(dt), end: () => this.end(), done: () => !this.active },
    };
  }

  get active() { return !!this.joint; }

  hint() {
    if (!this.active) return null;
    return { key: 'LMB', text: 'Let go to drop', sub: 'Wheel or R to turn · flick to throw' };
  }

  start(body, point, cand = null) {
    const g = this.game, ph = g.physics;
    if (this.active) this.end(true);
    if (!body) return false;
    const cam = g.camera.getWorldPosition(_v);
    const p = point && Number.isFinite(point.x) ? point.clone() : body.pos.clone();
    this.dist = THREE.MathUtils.clamp(cam.distanceTo(p), MIN_D, MAX_D);
    // the grab point, a little inside the surface you clicked (towards the centre)
    const local = body.isBox ? body.toLocal(p, new THREE.Vector3()).multiplyScalar(0.85) : new THREE.Vector3();
    const heavy = body.mass > 6;
    this.joint = ph.grab(body, local, p, { freq: heavy ? 3.2 : 4.6, damp: 0.9, maxForce: Math.min(260, body.mass * 9.81 * 2.6 + 25) });
    this.body = body;
    this.cand = cand;
    body.userData.grabbed = true;
    body.userData.released = 0;
    this.t = 0; this.hist.length = 0;
    this.spinY = 0; this.spinX = 0;
    audio.play('pickup', { vol: 0.5 });
    g.events.emit('grab', { body, cand });
    return true;
  }

  update(dt) {
    const g = this.game, j = this.joint, b = this.body, inp = g.input;
    if (!j) return;
    if (!g.physics.joints.has(j)) { this.joint = null; this.body = null; return; } // (its body went away)
    this.t += dt;
    const cam = g.camera;
    cam.getWorldPosition(_v);
    cam.getWorldDirection(_d);
    // carry it at arm's length, never pushed through a wall or into the floor (the static boxes in the way)
    let d = this.dist;
    const hit = g.physics.raycast(_v, _d, d + 0.3);
    const r = b.isBox ? Math.min(b.half.x, b.half.y, b.half.z) + 0.02 : b.radius;
    if (hit) d = Math.max(0.2, Math.min(d, hit.t - r));
    j.target.copy(_v).addScaledVector(_d, d);
    // turn it: the wheel spins it about the vertical, R tumbles it forwards (Shift+R back)
    const wh = inp.mouse.wheel || 0;
    if (wh) { this.spinY += -Math.sign(wh) * 5.5; inp.mouse.wheel = 0; audio.play('rotate', { vol: 0.5 }); }
    if (inp.key('KeyR')) this.spinX = inp.key('ShiftLeft') || inp.key('ShiftRight') ? -3.2 : 3.2; else this.spinX *= Math.max(0, 1 - dt * 10);
    inp.pressed.delete('KeyR'); // (the builder / museum don't also act on it)
    this.spinY *= Math.max(0, 1 - dt * 5);
    _r.set(1, 0, 0).applyQuaternion(cam.quaternion);
    j.spin.set(0, this.spinY, 0).addScaledVector(_r, this.spinX);
    // the throw: where the target has been over the last moment
    this.hist.push([this.t, j.target.clone()]);
    while (this.hist.length > 2 && this.t - this.hist[0][0] > 0.1) this.hist.shift();
    // stuck behind something, or out of reach: let go
    const anchor = _u.copy(j.local);
    if (b.isBox) b.toWorld(j.local, anchor); else anchor.copy(b.pos);
    if (anchor.distanceTo(j.target) > 0.9) { this.stuck = (this.stuck || 0) + dt; if (this.stuck > 0.3) this.end(); } else this.stuck = 0;
  }

  end(quiet = false) {
    const g = this.game, j = this.joint, b = this.body;
    if (!j) return;
    g.physics.ungrab(j);
    this.joint = null; this.body = null;
    b.userData.grabbed = false;
    b.userData.released = 25; // look for something to land on for a while
    b.wake();
    // a flick: the view swung fast as you let go
    const H = this.hist;
    if (H.length >= 2) {
      const [t0, p0] = H[0], [t1, p1] = H[H.length - 1];
      const v = p1.clone().sub(p0).divideScalar(Math.max(1e-3, t1 - t0));
      const s = v.length();
      if (s > 1.6) {
        const k = THREE.MathUtils.clamp((s - 1.6) / 4, 0, 1);
        const boost = v.multiplyScalar(1.25).clampLength(0, 9);
        b.vel.lerp(boost, 0.55 + 0.4 * k);
        if (b.isBox) b.angVel.add(_r.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(4 * k));
        if (!quiet) audio.play('whoosh', { vol: 0.3 + 0.4 * k, dur: 0.15, v: 0.08 });
        g.events.emit('throw', { body: b, speed: s });
      }
    }
    H.length = 0;
    this.cand = null;
    g.events.emit('drop', { body: b });
  }

  /** The grab point in world space (for the hand). */
  anchor(out) {
    const j = this.joint, b = this.body;
    if (!j) return null;
    return b.isBox ? b.toWorld(j.local, out) : out.copy(b.pos);
  }
}
