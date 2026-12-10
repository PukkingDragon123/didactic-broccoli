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
import { assetNow, preloadAssets } from '../kit/assets.js';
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
/** A chest-space point pulled in to what the arm on that side can reach. */
function reach(sx, sy, side, p, L = 0.62) {
  const ox = side * sx, dx = p[0] - ox, dy = p[1] - sy, dz = p[2], d = Math.hypot(dx, dy, dz);
  return d <= L ? p : [ox + (dx / d) * L, sy + (dy / d) * L, (dz / d) * L];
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
  // the shears at the side of your head (her right hand), snipping along a lock her left hand holds up from the crown
  salon_snip(t, h, g, o) {
    const T = at(o); if (!T) return;
    g.hands = { L: null, R: null };
    const k = h.P.H / 1.72, run = Math.sin(t * 2.2) * 0.035 * k;
    const [x, y, z] = chestPt(h, T);
    const sx = h.P.shX, sy = h.P.shoulderY - h.P.waistY;
    // in her chest space (+x her left): the shears a hand's width to her right of the spot, the lock above and left
    g.R = arm(reach(sx, sy, -1, [x - 0.05 * k, y + run, z - 0.02 * k]), -1, -0.5, -0.5, 0.2, -0.5, -1.3);
    g.L = arm(reach(sx, sy, 1, [x + 0.08 * k, y + 0.1 * k + run * 0.5, z + 0.02 * k]), 1, -0.6, -0.3, -0.3, 0.6, 0.9);
    g.spine[0] = 0.12; g.chest[0] = 0.05; g.head[0] = 0.2; g.head[2] = -0.08;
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
  // setting a hat or frames just so: one hand at the side of your head, the other over your brow, then lifting away
  salon_place(t, h, g, o) {
    const T = at(o), T2 = o?.at2 ? o.at2() : null; if (!T) return;
    g.hands = { L: null, R: null };
    const k = h.P.H / 1.72, lift = smooth((t - 0.8) / 0.4) * 0.1 * k;
    const r = _v1.copy(T); r.y += lift;
    const l = _v2.copy(T2 || T); l.y += lift;
    g.R = arm(toward(h, r, -1, 0.98), -1, -0.5, -0.3, 0, -1.4, 0);
    g.L = arm(toward(h, l, 1, 0.98), 1, -0.5, -0.3, 0.3, 1.2, 0);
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
  // waiting at your side: one hand on her hip, the other easy at her apron, weight on one leg, watching you
  salon_wait(t, h, g) {
    const k = h.P.H / 1.72;
    g.L = arm([0.21 * k, -0.06 * k, -0.01 * k], 1, 0.4, -0.8, -0.2, 0.5, -0.85);
    g.R = arm([-0.06 * k, -0.2 * k, 0.12 * k], -1, 0, -0.6, 0.2, -0.9, 0);
    g.head[2] = 0.06 + Math.sin(t * 0.8) * 0.03; g.chest[2] = 0.04;
  },
});
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();

/** Her spec: built on the street cast's office lady, then her own look (Human API spec fields only). */
export function stylistSpec() {
  const s = makeSpec('office_lady', 58);
  Object.assign(s, {
    id: 'haiko', name: STYLIST.name, body: 'average', sex: 'f', age: 'adult', H: 1.64, build: 0.95, bust: 0.85, belly: 0,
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
    iris: [92, 64, 40], nose: 'small', mouthShape: 'bow', jaw: 'heart', bags: 0, moles: [[0.46, 0.3]], freckles: 0, wrinkles: 0, stubble: 0, mustache: false };
  return s;
}

// the tools: which model, where the hand holds it (model metres along its long axis from its middle) and how it points:
// 'tangent' (along your head, past it: the shears and the comb), 'in' (its tip at the point she works on: the brush),
// 'up' (held upright: the spray)
const TOOLS = {
  scissors: { id: 'salon_scissors', hold: -0.07, aim: 'tangent', axis: 'x' },
  comb: { id: 'salon_comb', hold: -0.075, aim: 'tangent', axis: 'x' },
  brush: { id: 'salon_brush', hold: 0.03, aim: 'in', axis: 'y' },
  spray: { id: 'spray_bottle', hold: 0.06, aim: 'up', axis: 'y' },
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
    for (const k of Object.keys(TOOLS)) this.makeTool(k);
    this.tool = null;
    this.target = () => this.stage.bodyPoints().head;
    this.lookAt = null;
    for (let i = 0; i < 3; i++) h.update(1 / 30, {});
  }

  /** A tool in her hand (built when its model is in: asked for again later if it wasn't yet). */
  makeTool(k) {
    const T = TOOLS[k];
    if (this.tools[k] || !T) return this.tools[k];
    {
      const m = assetNow(lpAsset(T.id));
      if (!m) { preloadAssets([lpAsset(T.id)]); return null; }
      const g = new THREE.Group(); g.name = 'tool:' + k; g.visible = false;
      m.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      // the model's grip at the group's origin (its long axis: x for the shears and the comb, y for the upright ones)
      const sz = m.userData.size || new THREE.Vector3(0.1, 0.1, 0.1);
      if (T.axis === 'x') m.position.set(-T.hold, -sz.y / 2, 0);
      else m.position.set(0, -T.hold, 0);
      const pivot = new THREE.Group(); pivot.add(m); g.add(pivot);
      if (k === 'scissors') { this.blade = m.children.find((c) => /steel2/.test(c.name)) || null; }
      this.tools[k] = { g, m, T };
      this.stage.scene.add(g);
    }
    return this.tools[k];
  }

  get human() { return this.h; }
  headPos() { return this.h.headTop(this._hp || (this._hp = new THREE.Vector3())).setY(this.h.root.position.y + this.h.P.eyeY); }

  /** Walk to a mark (a name in SPOTS, or { x, z, ry } in the world), or appear there. Another room: out to the aisle,
   *  along it and in, at a brisk pace (follow: she's keeping up with you). */
  goTo(name, instant = false, { follow = false } = {}) {
    const S = name && typeof name === 'object' ? name : SPOTS[name] || SPOTS.work;
    this.spot = typeof name === 'string' ? name : 'room';
    this.goalYaw = S.ry ?? 0;
    this.path = [];
    if (instant) { this.pos.set(S.x, 0, S.z); this.goal.copy(this.pos); this.yaw = this.goalYaw; return; }
    if (Math.abs(S.x - this.pos.x) > 2.4) {
      const lane = 1.25;
      this.path.push(new THREE.Vector3(this.pos.x + Math.sign(S.x - this.pos.x) * 0.3, 0, lane), new THREE.Vector3(S.x - Math.sign(S.x - this.pos.x) * 0.3, 0, lane));
    }
    this.path.push(new THREE.Vector3(S.x, 0, S.z));
    this.goal.copy(this.path.shift());
    this.fast = follow || this.path.length > 0;
  }

  /** A move on you: kind in snip | comb | brush | spray | place | present | push. Returns its length (s). */
  move(kind, { at = null } = {}) {
    const name = 'salon_' + kind;
    const G = GESTURES[name];
    if (!G) return 0;
    const aim = at || (kind === 'push' ? () => this.chairBack() : kind === 'brush' ? () => this.faceSide() : () => this.headSide());
    const brow = () => { const v = this._bw || (this._bw = new THREE.Vector3()); return v.copy(this.headMid()).addScaledVector(this.youFace(), 0.16).addScaledVector(this.toHer(), 0.05).setY(this.headMid().y + 0.1); };
    this.h.gesture(name, { at: aim, at2: kind === 'place' ? brow : null });
    this.setTool(MOVE_TOOL[name] || null);
    this.moveT = 0; this.moveDur = G.dur; this.moveKind = kind;
    this.lookAt = aim;
    return G.dur;
  }

  /** Strike a pose (a bizarre one for the moments). */
  strike(pose) { this.setTool(null); this.h.gesture(pose); this.h.setExpression('happy', 1.4); this.lookAt = null; this.moveDur = 0; this.showT = 1.6; }

  /** Stand by: one hand on the chair. */
  idle() {
    this.setTool(null);
    this.h.gesture('salon_wait');
    this.lookAt = null;
  }

  setTool(k) {
    if (k) this.makeTool(k);
    for (const [n, t] of Object.entries(this.tools)) t.g.visible = n === k;
    this.tool = k;
  }

  // points on you she works at: your head's middle, the side of it toward her, your cheek; the way you face
  headMid() {
    const P = this.stage.bodyPoints(), v = this._hm || (this._hm = new THREE.Vector3());
    return v.copy(P.head).setY(P.head.y + 0.09 * this.stage.height / 1.7);
  }
  toHer() {
    const c = this.headMid(), v = this._th || (this._th = new THREE.Vector3());
    v.set(this.pos.x - c.x, 0, this.pos.z - c.z);
    if (v.lengthSq() < 1e-6) v.set(-1, 0, 0);
    return v.normalize();
  }
  youFace() {
    const v = this._yf || (this._yf = new THREE.Vector3());
    const r = this.stage.me?.root;
    if (!r) return v.set(0, 0, 1);
    r.getWorldDirection(v); v.y = 0;
    return v.normalize();
  }
  /** The side of your head toward her, a hand's breadth out (the shears and the comb work along it, never into it). */
  headSide() {
    const v = this._hs || (this._hs = new THREE.Vector3());
    return v.copy(this.headMid()).addScaledVector(this.toHer(), 0.15).addScaledVector(this.youFace(), 0.02);
  }
  /** Where her hand is when the brush's tip touches your cheek: the brush's length out, from her side and the front. */
  faceSide() {
    const v = this._fs || (this._fs = new THREE.Vector3()), tip = this.brushTip();
    const out = this._fo || (this._fo = new THREE.Vector3());
    out.copy(this.toHer()).add(this.youFace()).normalize();
    return v.copy(tip).addScaledVector(out, 0.2);
  }
  brushTip() {
    const v = this._bt || (this._bt = new THREE.Vector3());
    return v.copy(this.headMid()).addScaledVector(this.youFace(), 0.1).addScaledVector(this.toHer(), 0.06).setY(this.headMid().y - 0.05);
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
    if (this.path?.length && dist < 0.15) { this.goal.copy(this.path.shift()); d.subVectors(this.goal, this.pos); }
    else if (!this.path?.length && dist < 0.02) this.fast = false;
    if (dist > 0.02) {
      const top = this.fast ? 2.4 : 1.2;
      const v = Math.min(dist, top * dt * (this.path?.length ? 1 : Math.min(1, dist * 3 + 0.3)));
      this.pos.addScaledVector(d.normalize(), v); speed = v / Math.max(1e-4, dt);
      const walkYaw = Math.atan2(d.x, d.z);
      this.yaw += Math.atan2(Math.sin(walkYaw - this.yaw), Math.cos(walkYaw - this.yaw)) * Math.min(1, dt * 8);
    } else {
      // turned to the camera while she strikes a pose, to her mark's way otherwise
      let want = this.goalYaw;
      if (this.showT > 0) { this.showT -= dt; const c = this.stage.camera.position; want = Math.atan2(c.x - this.pos.x, c.z - this.pos.z) - 0.35; }
      this.yaw += Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)) * Math.min(1, dt * (this.showT > 0 ? 12 : 5));
    }
    h.root.position.copy(this.pos);
    h.root.rotation.y = this.yaw;
    if (this.moveDur) { this.moveT += dt; if (this.moveT > this.moveDur) { this.moveDur = 0; this.idle(); } }
    else if (!h.currentGesture && !(this.showT > 0) && !h.talkHold) this.idle(); // (back to waiting after a pose)
    const look = this.lookAt ? this.lookAt() : this.stage.bodyPoints().head;
    h.update(Math.min(dt, 0.05), { speed, lookAt: this.talking ? this.stage.camera.position : look, talking: !!this.talking });
    this.placeTool(dt);
  }

  /** The tool in her right hand, held at its grip in her palm: the shears and the comb laid along your head (past it,
   *  not into it), the brush pointing its tip at your cheek, the spray upright. The shears' second blade opens and shuts
   *  on the pivot as she cuts. */
  placeTool() {
    const t = this.tool && this.tools[this.tool];
    if (!t) return;
    const h = this.h, b = h.b;
    b.handR.updateWorldMatrix(true, false);
    const wrist = b.handR.getWorldPosition(this._wr || (this._wr = new THREE.Vector3()));
    const elbow = b.foreR.getWorldPosition(this._el || (this._el = new THREE.Vector3()));
    const fore = (this._dr || (this._dr = new THREE.Vector3())).subVectors(wrist, elbow).normalize();
    const k = h.P.H / 1.72, g = t.g;
    g.position.copy(wrist).addScaledVector(fore, 0.075 * k); // (the palm)
    const X = this._ax || (this._ax = new THREE.Vector3()), Y = this._ay || (this._ay = new THREE.Vector3()), Z = this._az || (this._az = new THREE.Vector3());
    const up = this._up || (this._up = new THREE.Vector3(0, 1, 0));
    if (t.T.aim === 'tangent') {
      // along your head toward your face, level: the long axis (X) forward, the flat of the shears facing out from your
      // head (their pivot on Y, so they open in that plane), the comb's teeth (down its -Y) into your hair
      const out = this.toHer();
      X.copy(this.youFace()).addScaledVector(out, -0.15).setY(0).normalize();
      Y.copy(out).addScaledVector(X, -out.dot(X)).normalize();
      Z.crossVectors(X, Y).normalize();
    } else if (t.T.aim === 'in') {
      Y.subVectors(this.brushTip(), g.position).normalize();
      X.crossVectors(Y, up); if (X.lengthSq() < 1e-6) X.set(1, 0, 0); X.normalize(); Z.crossVectors(X, Y).normalize();
    } else {
      Y.copy(up); X.subVectors(this.headMid(), g.position).setY(0).normalize(); Z.crossVectors(X, Y).normalize();
    }
    const M = this._m || (this._m = new THREE.Matrix4());
    M.makeBasis(X, Y, Z);
    g.quaternion.setFromRotationMatrix(M);
    if (this.blade && this.tool === 'scissors') {
      // snip: open, shut, open, about the pivot screw (not the model's origin)
      const s = (this.moveT || 0) * 6.5, a = 0.32 * Math.pow(Math.abs(Math.sin(s)), 0.6), cx = PIVOT_X;
      this.blade.rotation.y = a;
      this.blade.position.set(cx - cx * Math.cos(a), 0, cx * Math.sin(a));
    }
  }

  dispose() {
    for (const t of Object.values(this.tools)) t.g.removeFromParent();
    this.h.dispose(); this.h.root.removeFromParent();
  }
}
