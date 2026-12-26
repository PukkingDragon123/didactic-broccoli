// The lane while you stand on it in a T-pose (src/dressing/street.js): it's the lane's own crowd (src/world/
// Pedestrians.js), walking by as ever. Every few seconds one of them comes up, sees you, stops short, stares, screams
// (mouth wide open, hands up or to their cheeks, an 8-bit scream in their own voice, a short shouted line) and hurries off, faster than they
// came; then the street settles again. Two at a time at most, off to your sides: nobody walks through you or between you
// and the camera. If nobody happens to be coming, someone does: they walk in from behind the camera or out of the
// far underpass.
//   const ps = new Passers(game, stage);  ps.update(dt);  ps.end()   (everyone back to normal: walking the lane)
//   ps.scare(p?)   the nearest passer-by reacts now (debug)
import { SOUNDS, audio } from '../core/audio.js';
import { EXPRESSIONS } from '../people/face.js';
import { GESTURES, EXTRA_POSES } from '../people/gestures.js';
import { voiceOf, talk } from '../people/voice.js';
import { prebuildHuman } from '../people/prebuild.js';
import { SPOT, CAM_AZ } from './street.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

EXPRESSIONS.scream ||= { brow: 2.6, inner: 0.6, upper: 1.36, open: 7.2, round: 0.35, mouthW: 0.92, teeth: 1, lines: 1 };

// both arms thrown up, hands open, shaking: standing (scream_up) and on the run (scream_run)
const thrown = (amp, lean) => (t, h, g) => {
  const k = smooth(t / 0.16), L = h.P.shoulderY - h.P.wristY, f = t * 15;
  for (const [s, side] of [['L', 1], ['R', -1]]) {
    const p = h.b[`arm${s}`].position, w = Math.sin(f + (side > 0 ? 0 : 2)) * amp * L;
    g[s] = { t: [p.x + side * (0.42 * L + w), p.y + (0.2 + 0.58 * k) * L, p.z + 0.12 * L + w * 0.5], p: [side, -0.4, -0.5], hand: [0, 0, 0] };
  }
  g.hands = { L: [0.3, 1, 0, 0, 0, 1], R: [-0.3, 1, 0, 0, 0, 1] };
  g.spine[0] = lean * k; g.chest[0] = lean * 0.6 * k; g.head[0] = -0.12 * k;
};
// hands clapped to the cheeks, mouth wide open between them
const cheeks = (t, h, g) => {
  const k = smooth(t / 0.18), P = h.P, L = P.shoulderY - P.wristY, y = P.chin - P.waistY, sh = Math.sin(t * 26) * 0.006;
  for (const [s, side] of [['L', 1], ['R', -1]]) g[s] = { t: [side * (P.hw + 0.05) + sh, y - 0.06 - (1 - k) * 0.3 * L, 0.1], p: [side, -0.7, 0.1], hand: [0, 0, 0] };
  g.hands = { L: [-0.1, 1, 0.05, -1, 0, 0], R: [0.1, 1, 0.05, 1, 0, 0] };
  g.spine[0] = -0.08 * k; g.chest[0] = -0.06 * k; g.head[0] = -0.06 * k;
};
GESTURES.scream_up ||= { dur: 2.2 };
GESTURES.scream_cheeks ||= { dur: 2.2 };
GESTURES.scream_run ||= { dur: Infinity };
EXTRA_POSES.scream_up ||= thrown(0.06, -0.12);
EXTRA_POSES.scream_cheeks ||= cheeks;
EXTRA_POSES.scream_run ||= thrown(0.14, 0.1);

// 8-bit screams, pitched by who screams (opts.base, their voice; opts.duty, its timbre; opts.kind)
const SHAPES = [
  [[1.7, 2.9, 0.09], [2.9, 3.05, 0.42], [3.05, 1.9, 0.2]], // a shriek: up, held, off
  [[2.1, 3.3, 0.12], [3.3, 2.2, 0.16]], // a yelp
  [[2.3, 2.7, 0.1], [2.5, 2.8, 0.1], [2.4, 2.75, 0.1], [2.5, 2.8, 0.1], [2.6, 1.6, 0.22]], // a wobbling wail
  [[1.5, 2.2, 0.28], [2.2, 2.6, 0.3], [2.6, 1.3, 0.14]], // a slow rising one
];
SOUNDS.passerScream ||= (a, t, o, { base = 220, duty = 0.25, kind = 0 } = {}) => {
  let at = t;
  const w = a.pulse(duty), b = Math.min(330, Math.max(150, base));
  for (const [f1, f2, dur] of SHAPES[kind % SHAPES.length]) {
    a.tone(o, at, { wave: w, f: b * f1, f2: b * f2, dur: dur + 0.015, vol: 0.075, attack: 0.004, curve: 'lin' });
    a.burst(o, at, { dur, vol: 0.02, type: 'bandpass', f: b * f2 * 2, q: 1.4, buf: a.pink, attack: 0.01 });
    at += dur;
  }
};

const FIRST = ['Aaah!', 'Waaah!', 'What is that?!', 'Eek!', 'Oh no. Oh no!', 'Nope!', 'Why are they standing like that?!', 'Somebody call someone!', 'Kyaaa!', 'What are they doing?!', 'Aah! Their arms!', 'Don\'t look at me!', 'Hyiii!'];
const LEAVING = ['I\'m going home!', 'Not today!', 'Keep walking, keep walking...', 'Run!', 'I didn\'t see anything!', 'It\'s still looking!', 'I\'ll take the other street!', 'Excuse me! Sorry! Bye!'];
const MATE = ['Wait for me!', 'I told you we should\'ve taken the bus!', 'Don\'t leave me here!', 'Go, go!'];

const MAX = 2;

export class Passers {
  constructor(game, stage) {
    this.game = game; this.stage = stage;
    this.peds = game.pedestrians;
    this.active = new Set();
    this.cool = 1.6; // until the next one may start toward you
    this.farT = 0;
    this.count = 0; this.lastLine = ''; this.lastKind = -1; this.lastPose = '';
    // nobody stops (or cuts through) between you and the camera
    const c = game.crowd;
    this.keep = c?.agent?.({ x: SPOT.x + Math.sin(CAM_AZ) * 2.1, z: SPOT.z + Math.cos(CAM_AZ) * 2.1 }, { r: 0.8, kind: 'keep' });
    if (this.keep) { this.keep.mobile = false; this.keep.noPush = true; }
    if (this.peds) for (const p of this.peds.list) p.aw.greeted = Infinity;
    this.first();
  }

  /** Someone already on their way as the screen opens, so the first scream comes soon. */
  first() {
    const P = this.peds;
    if (!P) return;
    const p = P.list.filter((x) => this.fits(x) && this.eta(x) < 14).sort((a, b) => this.eta(a) - this.eta(b))[0];
    if (!p || this.eta(p) > 7) this.enter();
  }

  // ------------------------------------------------------------------------------------------ who, and where
  /** Can this passer-by be startled? (just walking by: not on an errand, in a chat or on a bicycle) */
  fits(p) { return p.state === 'stroll' && !p.bike && !p.read && !p.talking && !p.leaveT && !p.scared && p.h.root.visible && !p.a.hidden && Math.abs(p.h.root.position.x) < 30 && Math.abs(p.h.root.position.z - 9) < 3; }
  toMe(p) { return (SPOT.x - p.h.root.position.x) * p.dir; }
  eta(p) { const d = this.toMe(p); return d < 1.2 ? Infinity : (d - 1.5) / (p.speed || 1.2); }

  /** Where they pull up: in the picture beside you, between your hand and the edge of what the panel leaves free. */
  stopFor(p) {
    const r = this.stage.rect, W = innerWidth, half = Math.tan((18 * Math.PI) / 180) * (W / innerHeight), mid = r.x + r.w / 2;
    const right = p.dir < 0 && p.h.root.position.x > SPOT.x + 5;
    const sx = r.x + r.w * (right ? rnd(0.9, 0.94) : rnd(0.14, 0.2));
    const a = Math.atan(((sx - mid) / (W / 2)) * half) , cam = 3.9;
    const cx = SPOT.x + Math.sin(CAM_AZ) * cam, cz = SPOT.z + Math.cos(CAM_AZ) * cam;
    const fx = -Math.sin(CAM_AZ), fz = -Math.cos(CAM_AZ), dx = fx * Math.cos(a) - fz * Math.sin(a), dz = fz * Math.cos(a) + fx * Math.sin(a);
    let d = right ? rnd(6.6, 7.8) : rnd(5.6, 6.4);
    if (cz + dz * d < 6.35) d = (6.35 - cz) / dz;
    return [cx + dx * d, cz + dz * d];
  }

  /** Bring someone in: from behind the camera, up the shop side of the lane. */
  enter() {
    const P = this.peds, n = P.next;
    if (!n || P.list.length > 11) return null;
    if (['cyclist', 'jogger', 'tipsy'].includes(n.arch)) { this.fresh(); return null; }
    if (!P.unitReady() && (this.waited = (this.waited || 0) + 1) < 10) return null;
    this.waited = 0;
    n.dir = 1;
    const p = P.spawn('ambient');
    if (!p) return null;
    const x = this.stage.game.camera.position.x - rnd(2.6, 3.4);
    for (const [q, dx, dz] of [[p, 0, 0], [p.mate, -0.4, 0.55]]) {
      if (!q) continue;
      q.dir = 1; q.gate = false; q.laneZ = 6.9 + dz; q.plan = []; q.wantsIn = q.collector = false; q.visited = true;
      q.h.root.position.set(x + dx, 0, 6.9 + dz); q.h.root.rotation.y = Math.PI / 2;
      q.aw.greeted = Infinity;
      if (q === p) P.walkOn(q);
    }
    p.speed = Math.max(p.speed, 1.35);
    return p;
  }
  /** Someone else next (the one lined up rides a bicycle or jogs). */
  fresh() {
    const P = this.peds;
    for (let i = 0; i < 6; i++) { P.next = P.director.unit(() => P.seed++); if (!['cyclist', 'jogger', 'tipsy'].includes(P.next.arch)) break; }
    for (const m of P.next.members) prebuildHuman(m, this.game.renderer?.renderer);
  }

  // ------------------------------------------------------------------------------------------ the reaction
  scare(p = null) {
    const P = this.peds;
    p ||= P.list.filter((x) => this.fits(x)).sort((a, b) => Math.abs(this.toMe(a)) - Math.abs(this.toMe(b)))[0];
    if (!p) return false;
    this.start(p);
    return true;
  }
  start(p) {
    p.scared = { speed: p.speed, jog: p.h.jog || 0 };
    p.plan = []; p.wantsIn = p.collector = false;
    this.active.add(p);
    this.cool = rnd(4.6, 7.2);
    this.peds.startJob(p, this.react(p), 'errand');
  }

  *react(p) {
    const P = this.peds, h = p.h, stop = this.stopFor(p), from = Math.sign(stop[0] - h.root.position.x) || 1;
    const seen = SPOT.clone().setY(1.5);
    // along their own side of the lane, then up to where they catch sight of you
    yield P.go(p, [stop], { speed: Math.max(1.25, Math.min(1.9, p.speed)) });
    p.lookAt = seen; p.focus = true;
    P.faceTo(p, SPOT);
    // (they turn all the way to you, and it takes a moment to sink in)
    const off = () => Math.abs(Math.atan2(Math.sin(p.face - h.root.rotation.y), Math.cos(p.face - h.root.rotation.y)));
    for (let i = 0; i < 9 && (h.root.position.distanceTo(SPOT) > 9 || off() > 0.3); i++) { P.faceTo(p, SPOT); yield P.wait(0.15); }
    yield P.wait(rnd(0.25, 0.5));
    this.scream(p);
    if (p.mate) this.game.tweens?.wait?.(rnd(0.25, 0.5), () => { if (p.mate && p.scared) this.scream(p.mate, null); });
    yield P.wait(rnd(1.15, 1.7));
    // and off: straight back the way they came, or past you along the shop fronts
    const back = Math.random() < 0.6, dir = back ? -from : from;
    if (p.mate ? Math.random() < 0.8 : Math.random() < 0.5) { this.peds.bubbles.clear(h); this.line(p.mate || p, p.mate ? MATE : LEAVING); }
    if (Math.random() < 0.75) h.gesture('scream_run', { hold: true });
    p.lookAt = null; p.focus = false; p.face = null;
    h.jog = 1; if (p.mate) { p.mate.h.jog = 1; p.mate.h.clearGesture(); }
    for (const q of [p, p.mate]) if (q) q.dir = dir;
    p.laneZ = dir > 0 ? (stop[1] > 8.5 ? 9.6 : 6.9) : 6.8;
    const x1 = stop[0] + dir * 13, pts = !back && dir < 0 ? [[stop[0] - 1.2, 7.1], [SPOT.x - 1, 6.8], [x1, 6.8]] : !back ? [[stop[0] + 2, 6.9], [x1, 6.9]] : [[x1, p.laneZ]];
    this.active.delete(p); // (the next one may come while this one is still running)
    this.runners = (this.runners || new Set()).add(p);
    yield P.go(p, pts, { speed: rnd(2.7, 3.3) });
    this.calm(p);
  }

  scream(p, lines = FIRST) {
    const h = p.h;
    if (!this.peds.list.includes(p)) return;
    h.flinch(1.2);
    h.setExpression('scream', rnd(1.8, 2.6));
    const G = ['scream_up', 'scream_cheeks', 'cower'].filter((x) => x !== this.lastPose), g = pick(G);
    this.lastPose = g;
    h.gesture(g, { dur: 2.6 });
    let kind = Math.floor(Math.random() * SHAPES.length); if (kind === this.lastKind) kind = (kind + 1) % SHAPES.length;
    this.lastKind = kind;
    const v = voiceOf(h);
    try { audio.play('passerScream', { base: v.base, duty: v.duty, kind, vol: 0.55, pos: h.root.position.clone().setY(1.5) }); } catch { /* audio not ready */ }
    if (lines) this.line(p, lines);
    this.count++;
  }
  line(p, pool) {
    const h = p.h, text = pick(pool.filter((x) => x !== this.lastLine));
    this.lastLine = text;
    if (!h.root.visible) return;
    this.peds.bubbles.say(h, text, { dur: 1.9, style: 'shout', cps: 34, onChar: talk(h, { vol: 0.5 }) });
  }

  /** Back to an ordinary walk. */
  calm(p) {
    this.active.delete(p); this.runners?.delete(p);
    for (const q of [p, p.mate]) if (q) { q.h.jog = q === p ? p.scared?.jog || 0 : 0; q.h.clearGesture(); q.h.setExpression('neutral'); q.focus = false; q.lookAt = null; }
    p.goSpeed = null; p.wait = 0;
    p.scared = null; p.startled = true;
  }

  // ------------------------------------------------------------------------------------------ per frame
  update(dt) {
    const P = this.peds;
    if (!P) return;
    if (this.stage.from === 'menu') this.game.crowd?.relax(dt); // (the title screen runs without the game's own updaters)
    if (P.next && ['cyclist', 'jogger'].includes(P.next.arch)) this.fresh();
    for (const p of [...this.active, ...(this.runners || [])]) if (!P.list.includes(p)) { this.active.delete(p); this.runners?.delete(p); }
    for (const p of P.list) p.aw.greeted = Infinity; // (no polite hellos to that)
    this.cool -= dt;
    const free = MAX - [...this.active].reduce((n, p) => n + (p.mate ? 2 : 1), 0);
    const near = P.list.filter((p) => this.fits(p) && !p.startled && !p.leader && this.toMe(p) > 1.2).sort((a, b) => this.eta(a) - this.eta(b));
    if (this.cool <= 0 && free > 0) {
      const p = near.find((x) => this.eta(x) < 6 && (!x.mate || free > 1));
      if (p) this.start(p);
    }
    // keep them coming: someone within a few seconds' walk, and someone far off down the lane
    this.enterT = (this.enterT ?? 0) - dt;
    if (this.cool < 3.5 && !(near[0] && this.eta(near[0]) < this.cool + 5) && this.enterT <= 0) { this.enterT = this.enter() ? 5 : 0.1; }
    if ((this.farT -= dt) <= 0) {
      this.farT = rnd(9, 13);
      if (P.list.length < 9 && P.next && P.unitReady() && !near.some((p) => p.dir < 0)) { P.next.dir = -1; const p = P.spawn('ambient'); if (p) { p.speed = Math.max(p.speed, 1.5); p.plan = []; p.laneZ = Math.min(p.laneZ, 10.9); } }
    }
  }

  end() {
    const P = this.peds;
    if (this.keep) this.game.crowd.remove(this.keep);
    if (!P) return;
    for (const p of [...this.active, ...(this.runners || [])]) if (P.list.includes(p)) { this.calm(p); P.walkOn(p); }
    // the title's own shot is of you by the shutter: whoever just ran about there has gone
    if (this.stage.from === 'menu') for (const p of P.list.filter((x) => x.startled)) for (const q of [p.mate, p]) if (q && P.list.includes(q)) { P.bubbles?.clear(q.h); P.remove(q); }
    for (const p of P.list) { p.startled = false; if (p.aw.greeted === Infinity) p.aw.greeted = this.game.aware?.t ?? 0; }
    this.active.clear(); this.runners?.clear();
  }
}
