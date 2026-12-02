// Haiko Kaburagi, the Glass Slipper's stylist (an homage to a certain bizarre manga's beautician who reads your luck in
// your face; her name, look and lines are our own): a Human (src/people, through its public API only) in a rose blouse,
// a plum pencil skirt and the salon's black apron, long honey hair swept to one side, a careful face of make-up. She
// stands at your right hand and works on you: snips with her shears, combs, dabs colour on with a brush, sets a hat
// straight, pushes the chair round, opens her hands for the reveal. Her moves are gestures registered into the shared
// library (src/people/gestures.js EXTRA_POSES), aimed at points on you in the world (your head, your face, the chair's
// back) through opts.at, so they land wherever you are. The tools are our own models (art/lowpix/world/made/salon.py),
// held in her right hand: the shears open and close on their pivot as she cuts.
//   const s = new Stylist(stage);  s.goTo('work' | 'behind' | 'stand' | 'greet', instant)  s.move(kind) -> seconds
//   s.strike(pose)  s.say() is the room's (floating text)  s.headPos()  s.update(dt)  s.dispose()
import * as THREE from 'three';
import { Human } from '../people/Human.js';
import { makeSpec } from '../people/presets.js';
import { GESTURES, EXTRA_POSES } from '../people/gestures.js';
import { assetNow } from '../kit/assets.js';
import { lpAsset } from '../kit/lowpixWorld.js';
import { SPOTS } from './salon.js';

export const STYLIST = { name: 'Haiko Kaburagi', short: 'Haiko', title: 'Stylist, Salon Glass Slipper' };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const arm = (t, px, py, pz, hx = 0, hy = 0, hz = 0) => ({ t, p: [px, py, pz], hand: [hx, hy, hz] });
const _w = new THREE.Vector3();
/** A world point in her chest space (where the arm targets live), pulled in to what her arm can reach. */
function chestPt(h, world, reach = 0.95) {
  const c = h.b.chest;
  c.updateWorldMatrix(true, false);
  _w.copy(world);
  c.worldToLocal(_w);
  const P = h.P, sx = P.shX, sy = P.shoulderY - P.waistY, L = (P.shoulderY - P.wristY) * reach;
  return [_w.x, _w.y, _w.z, L, sx, sy];
}
function toward(h, world, side, reach) {
  const [x, y, z, L, sx, sy] = chestPt(h, world, reach);
  const ox = side * sx, dx = x - ox, dy = y - sy, dz = z, d = Math.hypot(dx, dy, dz);
  if (d <= L) return [x, y, z];
  return [ox + (dx / d) * L, sy + (dy / d) * L, (dz / d) * L];
}

// ------------------------------------------------------------------ her moves (registered once)
Object.assign(GESTURES, {
  salon_snip: { dur: 1.5, expr: 'smile' },
  salon_comb: { dur: 1.5 },
  salon_brush: { dur: 1.4, expr: 'smile' },
  salon_spray: { dur: 1.3 },
  salon_place: { dur: 1.3, expr: 'smile' },
  salon_present: { dur: 1.6, expr: 'happy' },
  salon_push: { dur: 1.1 },
  salon_wait: { dur: Infinity },
});
const at = (o, fb) => (o?.at ? o.at() : fb);
Object.assign(EXTRA_POSES, {
  // the shears at the side of your head, snipping along a lock the other hand holds out
  salon_snip(t, h, g, o) {
    const T = at(o); if (!T) return;
    g.hands = { L: null, R: null };
    const k = h.P.H / 1.72, run = Math.sin(t * 2.2) * 0.04 * k;
    const tip = _v1.copy(T); tip.y += run;
    g.R = arm(toward(h, tip, -1, 0.98), -1, -0.4, -0.4, 0.3, -0.6, -1.2);
    const lock = _v2.copy(T); lock.y += 0.07 * k + run; lock.x += 0.02;
    g.L = arm(toward(h, lock, 1, 0.95), 1, -0.6, -0.3, -0.2, 0.6, 1.0);
    g.spine[0] = 0.14; g.chest[0] = 0.06; g.head[0] = 0.22; g.head[2] = -0.08;
    g.eyes = [0, 1.2];
  },
  // the comb drawn down through your hair from the crown, over and over, the free hand on your shoulder
  salon_comb(t, h, g, o) {
    const T = at(o); if (!T) return;
    g.hands = { L: null, R: null };
    const k = h.P.H / 1.72, ph = (t * 1.6) % 1, stroke = ph < 0.7 ? ph / 0.7 : 1 - (ph - 0.7) / 0.3;
    const p = _v1.copy(T); p.y += (0.1 - stroke * 0.16) * k;
    g.R = arm(toward(h, p, -1, 0.98), -1, -0.3, -0.5, 0.2, -0.4, -1.4);
    const sh = _v2.copy(T); sh.y -= 0.28 * k; sh.x += 0.12;
    g.L = arm(toward(h, sh, 1, 0.9), 1, -0.5, -0.4, 0, 0.9, 0);
    g.spine[0] = 0.12; g.head[0] = 0.2; g.eyes = [0, 1.2];
  },
  // dabbing colour on with the brush: small circles at your cheek or along the parting
  salon_brush(t, h, g, o) {
    const T = at(o); if (!T) return;
    g.hands = { L: null, R: null };
    const k = h.P.H / 1.72, p = _v1.copy(T);
    p.x += Math.cos(t * 9) * 0.015 * k; p.y += Math.sin(t * 9) * 0.012 * k;
    g.R = arm(toward(h, p, -1, 0.98), -1, -0.6, -0.2, -0.4, -0.3, -1.5);
    const ch = _v2.copy(T); ch.y -= 0.1 * k; ch.x += 0.06;
    g.L = arm(toward(h, ch, 1, 0.85), 1, -0.7, -0.2, 0.3, 0.5, 0.4);
    g.spine[0] = 0.16; g.chest[0] = 0.04; g.head[0] = 0.18; g.head[2] = 0.1; g.eyes = [0, 1];
  },
  // a mist of spray over the crown, the bottle held high
  salon_spray(t, h, g, o) {
    const T = at(o); if (!T) return;
    g.hands = { L: null, R: null };
    const k = h.P.H / 1.72, p = _v1.copy(T); p.y += 0.22 * k; p.x += Math.sin(t * 5) * 0.04 * k;
    g.R = arm(toward(h, p, -1, 0.98), -1, -0.8, 0, -0.9, -0.2, -0.6);
    g.L = arm([h.P.shX * 0.9, -0.12 * k, 0.12 * k], 1, 0.3, -0.8, 0, 1.2, 0);
    g.head[0] = 0.08; g.eyes = [0, 0.5];
  },
  // both hands either side of your head, setting a hat or frames just so, then lifting away
  salon_place(t, h, g, o) {
    const T = at(o); if (!T) return;
    g.hands = { L: null, R: null };
    const k = h.P.H / 1.72, lift = smooth((t - 0.8) / 0.4) * 0.1 * k, w = 0.11 * k;
    const r = _v1.copy(T); r.y += lift; r.x -= w;
    const l = _v2.copy(T); l.y += lift; l.x += w;
    g.R = arm(toward(h, r, -1, 0.98), -1, -0.5, -0.3, 0, -1.4, 0);
    g.L = arm(toward(h, l, 1, 0.98), 1, -0.5, -0.3, 0, 1.4, 0);
    g.spine[0] = 0.12; g.head[0] = 0.16; g.eyes = [0, 1];
  },
  // the reveal: both hands open toward you, palms up, a little dip
  salon_present(t, h, g) {
    const k = h.P.H / 1.72, sx = h.P.shX, sy = h.P.shoulderY - h.P.waistY, e = smooth(t / 0.3);
    g.R = arm([-sx - 0.22 * k * e, sy - 0.12 * k, 0.32 * k], -1, -0.6, 0.3, 0.2, -1.7, 0.3);
    g.L = arm([sx + 0.16 * k * e, sy - 0.2 * k, 0.3 * k], 1, -0.6, 0.3, 0.2, 1.7, -0.3);
    g.spine[0] = 0.06 * e; g.head[2] = 0.12 * e; g.head[0] = -0.06; g.chest[1] = 0.12 * e;
  },
  // both hands on the chair's back, pushing it round
  salon_push(t, h, g, o) {
    const T = at(o); if (!T) return;
    const k = h.P.H / 1.72, sw = Math.sin(smooth(t / 0.6) * Math.PI) * 0.12 * k;
    const r = _v1.copy(T); r.x -= 0.08 - sw; const l = _v2.copy(T); l.x += 0.12 + sw;
    g.R = arm(toward(h, r, -1, 0.98), -1, -0.8, -0.2, 0, -1.4, 0);
    g.L = arm(toward(h, l, 1, 0.98), 1, -0.8, -0.2, 0, 1.4, 0);
    g.spine[0] = 0.2; g.chest[0] = 0.08;
  },
  // waiting at your side: one hand on the chair's back, the other on her hip
  salon_wait(t, h, g, o) {
    const T = at(o); if (!T) return;
    const k = h.P.H / 1.72;
    g.R = arm(toward(h, T, -1, 0.98), -1, -0.6, -0.4, 0, -1.4, 0);
    g.L = arm([0.2 * k, -0.07 * k, 0.0], 1, 0.4, -0.8, -0.2, 0.5, -0.85);
    g.head[2] = 0.06 + Math.sin(t * 0.8) * 0.03; g.chest[2] = 0.04;
  },
});
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();

/** Her spec: built on the street cast's office lady, then her own look (Human API spec fields only). */
export function stylistSpec() {
  const s = makeSpec('office_lady', 58);
  Object.assign(s, {
    id: 'haiko', name: STYLIST.name, sex: 'f', age: 'adult', H: 1.64, build: 0.95, bust: 0.85, belly: 0,
    skin: [242, 212, 192],
    hair: { style: 'long', col: [178, 120, 70], hi: [248, 214, 156], part: -1, volume: 1.2 },
    top: { kind: 'blouse', col: [232, 150, 172], sleeve: 'long', cardigan: null },
    bottom: { kind: 'skirt', cut: 'pencil', col: [78, 34, 72] },
    legs: 'tights', tights: [88, 60, 74],
    shoes: { kind: 'pumps', col: [130, 26, 46] },
    acc: [{ kind: 'apron', col: [40, 26, 38], col2: [232, 226, 214] }],
    glasses: null, hat: null, walk: { style: 'dainty' },
  });
  s.face = { ...s.face, eyeShape: 'almond', browShape: 'arched', tilt: 1.1, lid: 'double', eyeW: 1.04, eyeH: 0.95, browW: 0.9, browArch: 2.2,
    makeup: { liner: 0.7, lash: 1, shadow: [176, 120, 168], blush: [236, 136, 150] }, lipstick: [190, 50, 86], blush: 0.4,
    iris: [92, 64, 40], bags: 0, moles: [[0.55, -0.35]], freckles: 0, wrinkles: 0, stubble: 0, mustache: false };
  return s;
}

// the tools: which model, and how it sits in her hand (metres along the forearm from the wrist; turned about it)
const TOOLS = {
  scissors: { id: 'salon_scissors', grip: 0.03, roll: Math.PI / 2, flip: true },
  comb: { id: 'salon_comb', grip: 0.06, roll: 0 },
  brush: { id: 'salon_brush', grip: 0.05, roll: 0, upright: true },
  spray: { id: 'spray_bottle', grip: 0.02, roll: 0, upright: true },
};
// the shears' pivot screw in the converted model (centred on its bounds: the pivot sat at x 0 of the 0.182 m span)
const PIVOT_X = -0.0132;
const MOVE_TOOL = { salon_snip: 'scissors', salon_comb: 'comb', salon_brush: 'brush', salon_spray: 'spray' };

export class Stylist {
  constructor(stage) {
    this.stage = stage;
    const h = this.h = new Human(stylistSpec(), { lazy: false });
    h.fidgetT = 1e9;
    h.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
    this.root = h.root;
    this.pos = new THREE.Vector3(); this.goal = new THREE.Vector3(); this.yaw = 0; this.goalYaw = 0;
    this.tools = {};
    for (const [k, T] of Object.entries(TOOLS)) {
      const m = assetNow(lpAsset(T.id));
      if (!m) continue;
      const g = new THREE.Group(); g.name = 'tool:' + k; g.visible = false;
      m.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      // centre the model on its grip: shears on their pivot, the rest about their middle
      const sz = m.userData.size || new THREE.Vector3(0.1, 0.1, 0.1);
      if (k === 'scissors') m.position.set(0.0, -sz.y / 2, 0);
      else if (T.upright) m.position.set(0, -sz.y * 0.35, 0);
      else m.position.set(0, -sz.y / 2, 0);
      g.add(m);
      if (k === 'scissors') { this.blade = m.children.find((c) => /steel2/.test(c.name)) || null; }
      this.tools[k] = { g, m, T };
      this.stage.scene.add(g);
    }
    this.tool = null;
    this.target = () => this.stage.bodyPoints().head;
    this.lookAt = null;
    for (let i = 0; i < 3; i++) h.update(1 / 30, {});
  }

  get human() { return this.h; }
  headPos() { return this.h.headTop(this._hp || (this._hp = new THREE.Vector3())).setY(this.h.root.position.y + this.h.P.eyeY); }

  /** Walk to a mark (or appear there). */
  goTo(name, instant = false) {
    const S = SPOTS[name] || SPOTS.work;
    this.spot = name;
    this.goal.set(S.x, 0, S.z); this.goalYaw = S.ry;
    if (instant) { this.pos.copy(this.goal); this.yaw = this.goalYaw; }
  }

  /** A move on you: kind in snip | comb | brush | spray | place | present | push. Returns its length (s). */
  move(kind, { at = null } = {}) {
    const name = 'salon_' + kind;
    const G = GESTURES[name];
    if (!G) return 0;
    const aim = at || (kind === 'push' ? () => this.chairBack() : kind === 'brush' ? () => this.faceSide() : () => this.headSide());
    this.h.gesture(name, { at: aim });
    this.setTool(MOVE_TOOL[name] || null);
    this.moveT = 0; this.moveDur = G.dur; this.moveKind = kind;
    this.lookAt = aim;
    return G.dur;
  }

  /** Strike a pose (a bizarre one for the moments). */
  strike(pose) { this.setTool(null); this.h.gesture(pose); this.h.setExpression('happy', 1.4); this.lookAt = null; this.moveDur = 0; }

  /** Stand by: one hand on the chair. */
  idle() {
    this.setTool(null);
    if (this.stage.mode === 'sit' && this.spot === 'work') this.h.gesture('salon_wait', { at: () => this.chairBack() });
    else this.h.clearGesture();
    this.lookAt = null;
  }

  setTool(k) {
    for (const [n, t] of Object.entries(this.tools)) t.g.visible = n === k;
    this.tool = k;
  }

  // points on you and the chair she works at
  headSide() {
    const P = this.stage.bodyPoints(), v = this._hs || (this._hs = new THREE.Vector3());
    v.copy(P.head); v.y += 0.03; v.x -= 0.1; v.z += 0.02;
    return v;
  }
  faceSide() {
    const P = this.stage.bodyPoints(), v = this._fs || (this._fs = new THREE.Vector3());
    v.copy(P.head); v.y -= 0.03; v.x -= 0.05; v.z += 0.12;
    return v;
  }
  chairBack() {
    const v = this._cb || (this._cb = new THREE.Vector3());
    return this.stage.chair.localToWorld(v.set(-0.22, 0.95, -0.5));
  }

  update(dt) {
    const h = this.h;
    // walk to the mark (a few steps), turn to the goal
    const d = this._d || (this._d = new THREE.Vector3());
    d.subVectors(this.goal, this.pos);
    const dist = d.length();
    let speed = 0;
    if (dist > 0.02) {
      const v = Math.min(dist, 1.2 * dt * Math.min(1, dist * 3 + 0.3));
      this.pos.addScaledVector(d.normalize(), v); speed = v / Math.max(1e-4, dt);
      const walkYaw = Math.atan2(d.x, d.z);
      this.yaw += Math.atan2(Math.sin(walkYaw - this.yaw), Math.cos(walkYaw - this.yaw)) * Math.min(1, dt * 8);
    } else this.yaw += Math.atan2(Math.sin(this.goalYaw - this.yaw), Math.cos(this.goalYaw - this.yaw)) * Math.min(1, dt * 5);
    h.root.position.copy(this.pos);
    h.root.rotation.y = this.yaw;
    if (this.moveDur) { this.moveT += dt; if (this.moveT > this.moveDur) { this.moveDur = 0; this.idle(); } }
    const look = this.lookAt ? this.lookAt() : this.stage.bodyPoints().head;
    h.update(Math.min(dt, 0.05), { speed, lookAt: this.talking ? this.stage.camera.position : look, talking: !!this.talking });
    this.placeTool(dt);
  }

  /** The tool in her right hand: along the forearm past the wrist, the shears' second blade opening and closing. */
  placeTool() {
    const t = this.tool && this.tools[this.tool];
    if (!t) return;
    const h = this.h, b = h.b;
    b.handR.updateWorldMatrix(true, false);
    const wrist = b.handR.getWorldPosition(this._wr || (this._wr = new THREE.Vector3()));
    const elbow = b.foreR.getWorldPosition(this._el || (this._el = new THREE.Vector3()));
    const dir = this._dr || (this._dr = new THREE.Vector3());
    dir.subVectors(wrist, elbow).normalize();
    const k = h.P.H / 1.72;
    const g = t.g;
    g.position.copy(wrist).addScaledVector(dir, (0.07 + t.T.grip) * k);
    // basis: the tool's long axis along the forearm (x for the shears and the comb, y for the upright ones)
    const up = this._up || (this._up = new THREE.Vector3());
    up.set(0, 1, 0); if (Math.abs(up.dot(dir)) > 0.9) up.set(0, 0, 1);
    const side = this._sd || (this._sd = new THREE.Vector3()).crossVectors(dir, up).normalize();
    const nrm = this._nr || (this._nr = new THREE.Vector3()).crossVectors(side, dir).normalize();
    const M = this._m || (this._m = new THREE.Matrix4());
    if (t.T.upright) M.makeBasis(side, dir, nrm.negate());
    else M.makeBasis(dir, nrm, side);
    g.quaternion.setFromRotationMatrix(M);
    if (t.T.roll) g.rotateX(t.T.roll);
    if (this.blade && this.tool === 'scissors') {
      // snip: open, shut, open (fast shut), about the pivot (model origin, the y axis through it)
      const s = (this.moveT || 0) * 6.5, a = 0.32 * Math.pow(Math.abs(Math.sin(s)), 0.6), cx = PIVOT_X;
      this.blade.rotation.y = a;
      this.blade.position.set(cx - cx * Math.cos(a), 0, cx * Math.sin(a)); // (about the pivot screw, not the model's origin)
    }
  }

  dispose() {
    for (const t of Object.values(this.tools)) t.g.removeFromParent();
    this.h.dispose(); this.h.root.removeFromParent();
  }
}
