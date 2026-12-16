// STROKE OF MIDNIGHT, Haiko Kaburagi's Stand (an affectionate homage to a certain bizarre manga's beautician and her
// make-over Stand; the design, name and moves are our own): a tall, slender figure in the people style (a Human through
// its public API, the rig untouched) with warm porcelain skin, a calm face, a navy chignon lit teal, slate-teal eyes, a midnight-navy gown
// scattered with gold stars and glass slippers. It floats a hand's breadth off the floor, toes pointed, drawn with the
// player Stand's ordered dither (src/jojo/assets.js ditherStand: its rim dissolves, never a glow) and casts no shadow.
// It appears beside Haiko as the salon opens, then hovers at your left while you choose; every change is its work,
// done live on you in about a second:
//   hat      it lifts the new hat in over your head and sets it down
//   glasses  it brings the frames in from the front and settles them on your nose
//   swap     its hands sweep over the part (top, bottoms, shoes, bag, build) and the new piece lands in a burst of puffs
//   comb     (you lying back) it combs through your hair, the new cut or colour coming in under its hand
//   dab      (you lying back) a few quick touches at your cheek and the new face is on
//   const S = new Midnight(stage);  S.show()  S.escort(on)  S.work(kind, { part }) -> { apply, beat } (s from now)
//   S.landed()  (the change is on you: the hat goes into its hands, the puffs)  S.strike()  S.update(dt)  S.dispose()
import * as THREE from 'three';
import { Human } from '../people/Human.js';
import { makeSpec } from '../people/presets.js';
import { GESTURES, EXTRA_POSES } from '../people/gestures.js';
import { ditherStand } from '../jojo/assets.js';
import { toward } from './stylist.js';
import { Puffs } from './puffs.js';

export const MIDNIGHT = { name: 'Stroke of Midnight', title: 'Stand of Haiko Kaburagi' };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const back = (x) => { x = clamp(x, 0, 1); const s = 1.4; return 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2); }; // (eases in past the goal and settles)
const arm = (t, px, py, pz, hx = 0, hy = 0, hz = 0) => ({ t, p: [px, py, pz], hand: [hx, hy, hz] });
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3(), _q = new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, 1, 0);

// ------------------------------------------------------------------ its moves (registered once)
Object.assign(GESTURES, {
  mn_idle: { dur: Infinity },
  mn_reach: { dur: Infinity },
  mn_present: { dur: 1.5, expr: 'smile' },
});
Object.assign(EXTRA_POSES, {
  // hovering at rest: the hands folded low in front, the head a little on one side; o.loom: leaning in over you
  mn_idle(t, h, g, o) {
    const k = h.P.H / 1.72, lm = o?.loom?.() || 0;
    g.L = arm([0.035 * k, -0.27 * k, 0.15 * k], 1, 0, -1, 0.1, 0.7, 0);
    g.R = arm([-0.035 * k, -0.28 * k, 0.15 * k], -1, 0, -1, 0.1, -0.7, 0);
    g.head[2] = 0.1 + Math.sin(t * 0.7) * 0.03; g.chest[2] = -0.03; g.head[0] = 0.06 + 0.12 * lm;
    g.spine[0] = 0.16 * lm; g.chest[0] = 0.06 * lm;
  },
  // both hands to two points in the world (o.at: the right, o.at2: the left), leaning in as far as it takes
  mn_reach(t, h, g, o) {
    const R = o?.at?.(), L = o?.at2?.() || R;
    if (!R) return;
    g.R = arm(toward(h, R, -1, 0.99), -1, -0.5, -0.4, ...(o.handR || [0, -1.2, 0]));
    g.L = arm(toward(h, L, 1, 0.99), 1, -0.5, -0.4, ...(o.handL || [0, 1.2, 0]));
    // (the lower the work, the more it bends to it)
    h.b.chest.getWorldPosition(_u);
    const low = clamp((_u.y - (R.y + L.y) / 2) / 0.6, -0.2, 1);
    g.spine[0] = 0.1 + 0.32 * low; g.chest[0] = 0.06 + 0.12 * low; g.head[0] = 0.12 + 0.2 * low;
    g.eyes = [0, 1];
  },
  // the flourish for the beat: the right hand opened out toward you, palm up, the left at its waist
  mn_present(t, h, g) {
    const k = h.P.H / 1.72, sx = h.P.shX, sy = h.P.shoulderY - h.P.waistY, e = smooth(t / 0.3);
    g.R = arm([-sx - 0.26 * k * e, sy - 0.05 * k, 0.3 * k], -1, -0.6, 0.3, 0.2, -1.7, 0.3);
    g.L = arm([0.2 * k, -0.06 * k, 0.02 * k], 1, 0.4, -0.8, -0.2, 0.5, -0.85);
    g.spine[0] = -0.04 * e; g.head[2] = -0.14 * e; g.head[0] = -0.08 * e; g.chest[1] = -0.16 * e;
  },
});

/** Its look: the street cast's office lady as a base, then its own (Human API spec fields only). */
export function midnightSpec() {
  const s = makeSpec('office_lady', 91);
  Object.assign(s, {
    id: 'midnight', name: MIDNIGHT.name, body: 'slim', sex: 'f', age: 'adult', H: 1.76, build: 0.9, bust: 0.7, belly: 0,
    skin: [234, 214, 198], // warm porcelain (a calm face, not a chalk mask)
    hair: { style: 'bun', col: [22, 34, 70], hi: [92, 192, 202], part: 0, volume: 1.1 },
    top: { kind: 'blouse', col: [24, 40, 82], col2: [240, 204, 108], print: 'star', sleeve: 'long', cardigan: null },
    bottom: { kind: 'skirt', cut: 'long', col: [16, 28, 60] },
    legs: 'tights', tights: [32, 52, 92],
    shoes: { kind: 'pumps', col: [192, 224, 240] },
    acc: [], glasses: null, hat: null, walk: { style: 'dainty' },
  });
  s.face = { ...s.face, eyeShape: 'almond', browShape: 'soft', tilt: 0.35, lid: 'double', eyeW: 1.0, eyeH: 0.95, browW: 0.9, browArch: 1.1,
    makeup: { liner: 0.45, lash: 0.6, shadow: [150, 158, 160], blush: [212, 164, 142] }, lipstick: [170, 104, 92], blush: 0.18,
    iris: [70, 104, 112], nose: 'small', mouthShape: 'bow', jaw: 'heart', bags: 0, moles: [], freckles: 0, wrinkles: 0, stubble: 0, mustache: false };
  return s;
}

// the work: when the change goes on (apply) and when the beat comes (beat), seconds from the start; how long it lasts
const PLAN = {
  hat: { apply: 0.26, beat: 0.9, end: 1.1 },
  glasses: { apply: 0.26, beat: 0.86, end: 1.05 },
  swap: { apply: 0.36, beat: 0.78, end: 0.8 },
  comb: { apply: 0.62, beat: 1.05, end: 1.1 },
  dab: { apply: 0.56, beat: 0.98, end: 1.0 },
};
const HOVER = 0.1;

export class Midnight {
  constructor(stage) {
    this.stage = stage;
    const h = this.h = new Human(midnightSpec(), { lazy: false });
    h.fidgetT = 1e9;
    h.root.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.receiveShadow = true; } });
    for (let i = 0; i < 3; i++) h.update(1 / 30, {});
    this.U = ditherStand(h.root, { fade: { value: 0 }, edge: { value: 0.6 }, time: { value: 0 } });
    this.mats = new Set();
    h.root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) this.mats.add(m); });
    this.root = h.root;
    this.root.visible = false;
    this.fx = new Puffs(stage.scene);
    this.pos = new THREE.Vector3(); this.goal = new THREE.Vector3(); this.y = HOVER; this.goalY = HOVER;
    this.yaw = 0; this.t = 0; this.fade = 0; this.fadeGoal = 0;
    this.mode = 'escort'; this.act = null;
    this.handR = new THREE.Vector3(); this.handL = new THREE.Vector3();
    this.place(true);
  }

  get human() { return this.h; }

  /** Fade in (instant: already there). */
  show(instant = false) {
    this.root.visible = true; this.fadeGoal = 1;
    if (instant) { this.fade = 1; this.place(true); }
    this.idle();
  }
  /** Beside Haiko (the way in), or at your side. */
  escort(on) { this.mode = on ? 'escort' : 'home'; }

  idle() { if (this.h.currentGesture !== 'mn_idle') this.h.gesture('mn_idle', { loom: () => (this.stage.mode !== 'stand' && !this.escorting ? 1 - this.stage.reclineK : 0) }); }
  get escorting() { return this.mode === 'escort'; }
  strike() { if (this.act) { this.wantStrike = true; return; } this.h.gesture('mn_present'); this.h.setExpression('smile', 1.4); this.showT = 1.4; }

  // ---------------------------------------------------------------- you, as it sees you
  you() { return this.stage.me; }
  /** Your left (world, level) and the way you face. */
  frame() {
    const r = this.you()?.root, L = this._L || (this._L = new THREE.Vector3()), F = this._F || (this._F = new THREE.Vector3());
    if (!r) { L.set(1, 0, 0); F.set(0, 0, 1); return { L, F }; }
    r.getWorldDirection(F); F.y = 0; if (F.lengthSq() < 1e-6) F.set(0, 0, 1); F.normalize();
    L.set(F.z, 0, -F.x);
    return { L, F };
  }
  /** The head group of your cosmetics (head units) and its pieces: the crown (hats), the eyes (frames). */
  headRig(h = this.you()) {
    const g = h?.b?.head?.children.find((o) => o.name === 'cosmetics:head');
    return g ? { g, crown: g.children[0], eyes: g.children[1] } : null;
  }
  /** Where a hat sits (world): on the crown, over the hair. */
  hatPt(out, h = this.you()) {
    const R = this.headRig(h);
    if (!R) return out.copy(this.stage.bodyPoints().top);
    return R.g.localToWorld(out.set(0, R.crown.position.y + 15, 2.4));
  }
  /** Where frames sit (world): on the nose. */
  eyesPt(out, h = this.you()) {
    const R = this.headRig(h);
    if (!R) return out.copy(this.stage.bodyPoints().head);
    return R.g.localToWorld(out.set(0, R.eyes.position.y, 11));
  }
  /** A point on a part of you (world): torso, legs, feet, back. */
  partPt(part, out) {
    const P = this.stage.bodyPoints();
    if (part === 'legs') return out.lerpVectors(P.hips, P.feet, 0.45);
    if (part === 'feet') return out.copy(P.feet).setY(P.feet.y + 0.08);
    if (part === 'full') return out.lerpVectors(P.chest, P.hips, 0.4);
    return out.copy(P.chest).setY(P.chest.y - 0.04);
  }

  // ---------------------------------------------------------------- the work
  /** Start a change: kind hat | glasses | swap | comb | dab; part (for a swap): torso | legs | feet | back | full. */
  work(kind, { part = 'torso', big = false } = {}) {
    const Pl = PLAN[kind];
    if (!Pl || !this.you()) return { apply: 0, beat: 0 };
    this.wantStrike = false;
    this.endAct();
    this.stage.bodyPoints();
    if (this.fade < 0.5) this.show(true);
    this.act = { kind, part, big, t: 0, ...Pl, base: null, me: null };
    this.h.gesture('mn_reach', { at: () => this.handR, at2: () => this.handL, hold: true, handR: kind === 'dab' ? [-0.4, -0.3, -1.5] : undefined });
    this.h.setExpression('smile', Pl.end + 0.4);
    this.aim(0); this.place(false);
    // (the hands start where they'd reach from: no snap on the first frame)
    return { apply: Pl.apply, beat: Pl.beat };
  }

  /** The change is on you now (you were just rebuilt): the new hat or frames go into its hands; the puffs. */
  landed() {
    const A = this.act, me = this.you();
    if (!A || !me) return;
    A.me = me;
    const k = A.kind;
    if (k === 'hat' || k === 'glasses') {
      const R = this.headRig(me);
      if (R) {
        const parts = k === 'hat' ? R.g.children.filter((c) => c !== R.eyes) : [R.eyes];
        A.base = parts.map((c) => [c, c.position.clone()]);
        A.rig = R;
      }
      this.aim(A.t); this.liftParts();
      this.fx.burst(_v.copy(this.handR).add(this.handL).multiplyScalar(0.5), { n: 5, r: 0.06, size: 0.1, up: 0.05 });
    } else if (k === 'swap') {
      this.fx.burst(this.partPt(A.part, _v), { n: A.part === 'feet' ? 9 : 13, r: A.part === 'feet' ? 0.14 : 0.2, size: A.part === 'feet' ? 0.16 : 0.24, up: 0.1 });
    } else if (k === 'comb') {
      this.fx.burst(this.hatPt(_v).addScaledVector(UP, -0.06), { n: 7, r: 0.1, size: 0.13, up: 0.08 });
    } else if (k === 'dab') {
      const { L, F } = this.frame();
      this.fx.burst(this.eyesPt(_v).addScaledVector(F, 0.04).addScaledVector(L, 0.03), { n: 5, r: 0.06, size: 0.1, up: 0.05 });
    }
  }

  endAct() {
    const A = this.act;
    if (!A) return;
    if (A.base && A.me === this.you()) for (const [c, p] of A.base) c.position.copy(p);
    this.act = null;
    if (this.wantStrike) { this.wantStrike = false; this.strike(); } else this.idle();
  }

  /** Where the hands go now (and the hat or frames with them). */
  aim(t) {
    const A = this.act, { L, F } = this.frame();
    // (its side of you: whichever side it works from)
    const side = this._side || (this._side = new THREE.Vector3());
    const P = this.stage.bodyPoints();
    side.set(this.pos.x - P.head.x, 0, this.pos.z - P.head.z);
    if (side.lengthSq() < 1e-4) side.copy(L); else side.normalize();
    const k = A.kind;
    if (k === 'hat' || k === 'glasses') {
      const rest = k === 'hat' ? this.hatPt(this._rest || (this._rest = new THREE.Vector3())) : this.eyesPt(this._rest || (this._rest = new THREE.Vector3()));
      // the offset it carries the piece along: from up over you (or out in front) down to its place, a little settle
      const from = this._from || (this._from = new THREE.Vector3());
      if (k === 'hat') from.copy(UP).multiplyScalar(0.3).addScaledVector(side, 0.12).addScaledVector(F, 0.04);
      else from.copy(F).multiplyScalar(0.26).addScaledVector(UP, 0.05).addScaledVector(side, 0.1);
      const e = t < A.apply ? 0 : back((t - A.apply) / (A.beat - A.apply - 0.08));
      const off = this._off || (this._off = new THREE.Vector3()).set(0, 0, 0);
      off.copy(from).multiplyScalar(1 - e);
      A.off = off;
      const c = _w.copy(rest).add(off);
      // its hands on the piece: a hat by the brim on its side and the crown (never over the front of it), frames by
      // the near temple and the bridge; reaching up into place before the piece is in them, then letting go and
      // lifting off when it's on
      const go = t > A.beat - 0.05 ? smooth((t - A.beat + 0.05) / 0.22) : 0;
      const reach = t < A.apply ? smooth(t / A.apply) : 1;
      c.addScaledVector(UP, go * 0.12).addScaledVector(side, go * 0.12);
      if (reach < 1) c.addScaledVector(side, (1 - reach) * 0.25).addScaledVector(UP, -(1 - reach) * 0.15);
      if (k === 'hat') {
        this.handR.copy(c).addScaledVector(side, 0.12).addScaledVector(UP, 0.01);
        this.handL.copy(c).addScaledVector(UP, 0.12).addScaledVector(side, 0.03).addScaledVector(F, -0.03);
      } else {
        this.handR.copy(c).addScaledVector(side, 0.085).addScaledVector(F, -0.02);
        this.handL.copy(c).addScaledVector(side, 0.03).addScaledVector(UP, 0.035).addScaledVector(F, 0.03);
      }
    } else if (k === 'swap') {
      const p = this.partPt(A.part, this._rest || (this._rest = new THREE.Vector3()));
      const span = A.part === 'feet' ? 0.08 : A.part === 'legs' ? 0.3 : 0.28;
      // a pass of the hands down over the part, a breath out from you, the left a beat behind the right
      const s1 = smooth((t - 0.08) / 0.5), s2 = smooth((t - 0.18) / 0.5);
      const out = 0.2;
      this.handR.copy(p).addScaledVector(side, out).addScaledVector(F, 0.1).addScaledVector(UP, span * (1 - 2 * s1));
      this.handL.copy(p).addScaledVector(side, out + 0.04).addScaledVector(F, -0.06).addScaledVector(UP, span * (1 - 2 * s2) + 0.04);
    } else if (k === 'comb') {
      // strokes back over the hair from the hairline to the crown, the left hand cupping the side of your head
      const top = this.hatPt(this._rest || (this._rest = new THREE.Vector3()));
      const eyes = this.eyesPt(_u);
      const fwd = this._cf || (this._cf = new THREE.Vector3());
      fwd.subVectors(eyes, top).normalize(); // (toward your brow, whichever way you lie)
      const ph = clamp(t - 0.12, 0, 9) * 2.2 % 1, stroke = ph < 0.75 ? ph / 0.75 : 1 - (ph - 0.75) / 0.25;
      const lift = ph < 0.75 ? 0 : 0.04;
      this.handR.copy(top).addScaledVector(fwd, 0.1 - 0.2 * stroke).addScaledVector(side, 0.05).addScaledVector(UP, 0.02 + lift);
      this.handL.copy(top).addScaledVector(fwd, -0.02).addScaledVector(side, 0.13).addScaledVector(UP, -0.08);
    } else if (k === 'dab') {
      const eyes = this.eyesPt(this._rest || (this._rest = new THREE.Vector3()));
      const top = this.hatPt(_u);
      const down = this._cf || (this._cf = new THREE.Vector3());
      down.subVectors(eyes, top).normalize();
      const face = this._fc || (this._fc = new THREE.Vector3());
      const yr = this.you()?.root;
      if (yr) { this.you().b.head.getWorldDirection(face); } else face.copy(F);
      const w = clamp(t - 0.1, 0, 9) * 10;
      this.handR.copy(eyes).addScaledVector(face, 0.07).addScaledVector(side, 0.06).addScaledVector(down, 0.03)
        .addScaledVector(side, Math.cos(w) * 0.012).addScaledVector(down, Math.sin(w) * 0.012);
      this.handL.copy(eyes).addScaledVector(side, 0.13).addScaledVector(down, 0.1).addScaledVector(face, 0.02);
    }
  }

  /** The hat (or the frames) carried at its hands: its pieces offset from their places (head units). */
  liftParts() {
    const A = this.act;
    if (!A?.base || A.me !== this.you() || !A.off) return;
    const g = A.rig.g;
    g.updateWorldMatrix(true, false);
    const o = g.worldToLocal(_u.copy(this._rest)), d = g.worldToLocal(_w.copy(this._rest).add(A.off)).sub(o);
    for (const [c, p] of A.base) c.position.copy(p).add(d);
  }

  /** Where it floats: by Haiko (the way in), behind your shoulder in the chair (it looms over you in the close-ups,
   *  clear of the chair, the lamp and the tray), at your left when you stand, or where the work is. */
  place(snap) {
    const me = this.you(), st = this.stage, A = this.act;
    const P = st.bodyPoints(), C = st.chair;
    const seated = st.mode !== 'stand', lying = seated && st.reclineK > 0.3;
    const cx = C ? C.parent.position.x : 0, cz = C ? C.parent.position.z : -1.02;
    const sh = this.h.P.shoulderY;
    let look = P.head;
    if (A) {
      const at = A.kind === 'swap' ? this.partPt(A.part, _w) : A.kind === 'glasses' || A.kind === 'dab' ? this.eyesPt(_w) : this.hatPt(_w);
      if (seated) this.goal.set(cx - 0.44, 0, cz + (lying ? -0.6 : -0.42));
      else this.goal.set(at.x + 0.5, 0, at.z - 0.14);
      this.goalY = clamp(at.y + (A.kind === 'swap' ? 0.05 : 0.2) - sh, HOVER - 0.04, 0.55);
      look = at;
    } else if (this.mode === 'escort' && st.stylist) {
      // just behind Haiko's left shoulder
      const s = st.stylist, yaw = s.yaw;
      this.goal.set(s.pos.x + Math.sin(yaw) * -0.32 + Math.cos(yaw) * 0.34, 0, s.pos.z + Math.cos(yaw) * -0.32 - Math.sin(yaw) * 0.34);
      this.goalY = HOVER + 0.12;
      look = me ? P.head : _w.set(0, 1.3, 1.5);
    } else if (me) {
      // (with you lying back it stands off a little, clear of your head)
      if (seated) { const k = st.reclineK; this.goal.set(cx - 0.46 - 0.12 * k, 0, cz - 0.62); this.goalY = HOVER + 0.04 + 0.1 * k; look = P.head; }
      else { this.goal.set(P.hips.x + 0.5, 0, P.hips.z - 0.42); this.goalY = HOVER; look = _w.copy(P.head).add(_u.set(0, 0, 1.2)); }
    }
    this.goal.y = 0;
    if (snap) { this.pos.copy(this.goal); this.y = this.goalY; }
    this.lookPt = (this._lk || (this._lk = new THREE.Vector3())).copy(look);
  }

  update(dt) {
    const h = this.h;
    this.t += dt;
    this.U.time.value = this.t;
    this.fade += clamp(this.fadeGoal - this.fade, -dt / 0.45, dt / 0.45);
    this.U.fade.value = this.fade;
    this.root.visible = this.fade > 0.01;
    const A = this.act;
    this.stage.bodyPoints(); // (your world matrices, as posed this frame)
    if (A) {
      A.t += dt;
      if (A.me && A.me !== this.you()) { A.base = null; } // (you were rebuilt again: the piece just stays put)
      this.aim(A.t);
      if (A.t >= A.end) this.endAct();
    }
    this.place(false);
    // it darts (a Stand doesn't walk): quick to the work, softer home
    const r = 1 - Math.exp(-dt * (A ? 14 : 5));
    this.pos.lerp(this.goal, r);
    this.y += (this.goalY - this.y) * r;
    const want = this.showT > 0 ? Math.atan2(this.stage.camera.position.x - this.pos.x, this.stage.camera.position.z - this.pos.z) : Math.atan2(this.lookPt.x - this.pos.x, this.lookPt.z - this.pos.z);
    if (this.showT > 0) this.showT -= dt;
    this.yaw += Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)) * Math.min(1, dt * (A ? 14 : 5));
    h.root.position.set(this.pos.x, this.y + Math.sin(this.t * 1.7) * 0.018, this.pos.z);
    h.root.rotation.y = this.yaw;
    if (!A && !h.currentGesture) this.idle();
    h.update(Math.min(dt, 0.05), { lookAt: A ? (A.kind === 'swap' ? this.partPt(A.part, _v) : this.handR) : this.stage.camera.position });
    // floating: the toes pointed, the legs together
    for (const s of ['L', 'R']) h.b['foot' + s].quaternion.multiply(_q.setFromAxisAngle(X, 0.55));
    if (A) this.liftParts();
    this.fx.update(dt);
  }

  dispose() {
    this.fx.dispose();
    for (const m of this.mats) m.dispose();
    this.h.dispose(); this.h.root.removeFromParent();
  }
}
