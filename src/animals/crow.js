// Jungle crows (hashibuto-garasu, Corvus macrorhynchos: 55 cm beak to tail, the heavy arched bill) for the riverside
// shrine (src/plugins/shrinechores.js). The model is zixisun51's hand-made "Crow" (Sketchfab, CC BY 4.0), re-rigged and
// repainted for the game by art/lowpix/animals/crow.py: one skinned mesh, bones root / body / neck / head / tail / wings /
// legs, clips idle (loop), hop, peck and fly (the open wings, a modelled arm and layered feathers, fold away on the ground).
//   await loadCrow();  const f = new Crows(game, { perches, yard, ground, food, active, back });  f.update(dt)
//   f.scare(from) -> how many took off      f.list[i].root (in the scene)
// A crow: perches (on the torii's top beam, the hall's ridge) -> flies down -> hops and pecks about the yard -> now and
// then hops up to the offerings, pecks a rice cake loose and flies off with it in its bill; clapped at, every crow on the
// ground takes off for a perch, cawing, and comes back down after a while.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { audio, SOUNDS } from '../core/audio.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const sfx = (n, o) => { try { audio.play(n, o); } catch { /* audio not ready */ } };
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

// the call: two hoarse, falling "kaa"s (a reedy pulse through a bandpass, a breathy edge on it)
if (!SOUNDS.caw) SOUNDS.caw = (a, t, o) => {
  const f = rnd(560, 640);
  for (const k of [0, 0.34]) {
    a.tone(o, t + k, { wave: a.pulse(0.18), f, f2: f * 0.72, dur: 0.24, vol: 0.05, curve: 'lin' });
    a.burst(o, t + k, { dur: 0.22, vol: 0.06, type: 'bandpass', f: 1250, f2: 900, q: 3 });
  }
};
if (!SOUNDS.flap) SOUNDS.flap = (a, t, o) => { for (let i = 0; i < 4; i++) a.burst(o, t + i * 0.09, { dur: 0.06, vol: 0.05, type: 'lowpass', f: 700 }); };

let TPL = null, LOADING = null;
/** Load the model once (the clips come with it). */
export function loadCrow() {
  if (LOADING) return LOADING;
  const base = import.meta.env?.BASE_URL ?? '/';
  LOADING = new GLTFLoader().loadAsync(`${base}models/lowpix/animals/crow.glb`).then((gl) => {
    gl.scene.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      if (m.map) { m.map.magFilter = THREE.NearestFilter; m.map.colorSpace = THREE.SRGBColorSpace; m.map.needsUpdate = true; }
      m.side = THREE.DoubleSide; // (the open wings' feathers are single cards)
      o.castShadow = true; o.receiveShadow = true;
      o.frustumCulled = false; // (a skinned mesh's bounds are its bind pose: it flies out of them)
    });
    TPL = { scene: gl.scene, clips: gl.animations };
    return TPL;
  });
  return LOADING;
}

const ONCE = { hop: 1, peck: 1 };
/** One crow: its model, mixer and clips. */
export class Crow {
  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'crow';
    this.model = cloneSkinned(TPL.scene);
    this.root.add(this.model);
    this.mixer = new THREE.AnimationMixer(this.model);
    this.acts = {};
    for (const c of TPL.clips) {
      const a = this.acts[c.name] = this.mixer.clipAction(c);
      if (ONCE[c.name]) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    }
    this.head = null;
    this.model.traverse((o) => { if (o.isBone && o.name === 'head') this.head = o; });
    this.cur = null; this.onceT = 0;
    this.play('idle', 0);
    this.acts.idle.time = Math.random() * 2;
  }
  /** Crossfade to a clip ('idle', 'hop', 'peck', 'fly'); the one-shots fall back to idle when they end. */
  play(name, fade = 0.15, speed = 1) {
    const a = this.acts[name];
    if (!a) return 0;
    if (this.cur === a && !ONCE[name]) return 0;
    a.reset(); a.timeScale = speed; a.enabled = true; a.setEffectiveWeight(1);
    if (this.cur && fade > 0) a.crossFadeFrom(this.cur, fade, false); else if (this.cur) this.cur.stop();
    a.play();
    this.cur = a;
    this.onceT = ONCE[name] ? a.getClip().duration / speed : 0;
    return this.onceT;
  }
  update(dt) {
    if (this.onceT > 0 && (this.onceT -= dt) <= 0) this.play('idle', 0.12);
    this.mixer.update(dt);
  }
  /** Where its bill is (world): ahead of and a little below the head joint. */
  bill(out) {
    if (!this.head) return out.copy(this.root.position).setY(this.root.position.y + 0.2);
    this.head.getWorldPosition(out);
    _w.set(0, 0, 1).applyQuaternion(this.root.quaternion);
    return out.addScaledVector(_w, 0.075).add(_v.set(0, -0.012, 0));
  }
}

/**
 * A few crows round a feeding place. o: { n, perches: [[x, y, z, yaw]], yard: { x0, x1, z0, z1, avoid: [[x0, x1, z0, z1]] },
 * ground(x, z) -> y, food: { at: Vector3 (a spot on the ledge beside it), left() -> n, take() -> Object3D | null (a rice
 * cake it carries off) }, active() -> bool (come down at all), back: [min, max] (s on a perch before coming down) }.
 */
export class Crows {
  constructor(game, o) {
    this.game = game; this.o = o;
    this.list = [];
    this.group = new THREE.Group(); this.group.name = 'crows';
    game.scene.add(this.group);
    this.stealing = null;
    for (let i = 0; i < (o.n || 3); i++) {
      const c = new Crow(), p = o.perches[i % o.perches.length];
      const b = { c, i, root: c.root, st: 'perch', t: rnd(4, 14) + i * 3, perch: i % o.perches.length, pos: new THREE.Vector3(p[0], p[1], p[2]), yaw: p[3], fly: null, hop: null, carry: null, stealT: rnd(8, 16) };
      c.root.position.copy(b.pos); c.root.rotation.y = b.yaw;
      this.group.add(c.root);
      this.list.push(b);
    }
  }

  ground(x, z) { return this.o.ground ? this.o.ground(x, z) : 0; }
  inYard(x, z) {
    const Y = this.o.yard;
    if (x < Y.x0 || x > Y.x1 || z < Y.z0 || z > Y.z1) return false;
    return !(Y.avoid || []).some(([a, b, c, d]) => x > a - 0.15 && x < b + 0.15 && z > c - 0.15 && z < d + 0.15);
  }
  yardSpot(out, near = null, r = 0.3) {
    const Y = this.o.yard;
    for (let k = 0; k < 30; k++) {
      const x = near ? near.x + rnd(-r, r) : rnd(Y.x0, Y.x1), z = near ? near.z + rnd(-r, r) : rnd(Y.z0, Y.z1);
      if (this.inYard(x, z)) return out.set(x, this.ground(x, z), z);
    }
    return out.copy(near || out);
  }
  freePerch(not = -1) {
    const used = new Set(this.list.filter((b) => b.st === 'perch' || (b.fly && b.fly.toPerch)).map((b) => b.perch));
    const ok = this.o.perches.map((_, i) => i).filter((i) => i !== not && !used.has(i));
    return ok.length ? pick(ok) : Math.floor(Math.random() * this.o.perches.length);
  }

  /** Fly b from where it is to `to` (a perch index or a yard point). */
  flyTo(b, to, { fast = false } = {}) {
    const A = b.pos.clone();
    let B, toPerch = typeof to === 'number', yaw = null;
    if (toPerch) { const p = this.o.perches[to]; B = new THREE.Vector3(p[0], p[1], p[2]); yaw = p[3]; b.perch = to; } else B = to.clone();
    const d = A.distanceTo(B), lift = Math.max(0.6, d * 0.22) + (toPerch ? 0.3 : 0.8);
    const C = A.clone().lerp(B, 0.5); C.y = Math.max(A.y, B.y) + lift;
    b.fly = { A, B, C, t: 0, dur: Math.max(0.9, d / (fast ? 6.5 : 4.8)), toPerch, yaw };
    b.st = 'fly'; b.hop = null;
    b.c.play('fly', 0.1, fast ? 1.35 : 1.1);
    if (this.near(b, 16)) sfx('flap', { pos: A, vol: 0.5 });
  }
  near(b, d) { const p = this.game.player.pos; return Math.hypot(p.x - b.pos.x, p.z - b.pos.z) < d; }

  /** Everyone on the ground takes off (a clap, a wave): returns how many went. */
  scare(from, r = 9) {
    let n = 0;
    for (const b of this.list) {
      if (b.st === 'perch' || (b.fly && b.fly.toPerch)) continue;
      if (from && Math.hypot(from.x - b.pos.x, from.z - b.pos.z) > r) continue;
      n++;
      const go = () => { if (b.st !== 'perch') { this.flyTo(b, this.freePerch(), { fast: true }); b.t = rnd(...(this.o.back || [40, 80])); } };
      setTimeout(go, n * 110 + Math.random() * 120);
      if (n === 1) sfx('caw', { pos: b.pos, vol: 0.8 });
    }
    if (this.stealing && this.stealing.st !== 'perch') { this.stealing.carry?.removeFromParent(); this.stealing.carry = null; }
    this.stealing = null;
    return n;
  }
  /** How many are down on the ground (or at the offerings) right now. */
  down() { return this.list.filter((b) => b.st === 'ground' || b.st === 'steal' || (b.fly && !b.fly.toPerch)).length; }

  update(dt) {
    const o = this.o, active = o.active ? o.active() : true;
    for (const b of this.list) {
      const c = b.c;
      if (b.st === 'perch') {
        b.t -= dt;
        if (b.carry && b.t < (b.eatAt ?? -1)) { b.carry.removeFromParent(); b.carry = null; } // (eaten)
        if (Math.random() < dt * 0.08) { b.yaw += rnd(-0.6, 0.6); c.play(Math.random() < 0.5 ? 'peck' : 'hop', 0.12, 0.8); }
        if (Math.random() < dt * 0.015 && this.near(b, 30)) sfx('caw', { pos: b.pos, vol: 0.5 });
        if (b.t <= 0 && active && !b.carry) this.flyTo(b, this.yardSpot(_v).clone());
      } else if (b.st === 'fly') {
        const F = b.fly;
        F.t += dt / F.dur;
        const k = Math.min(1, F.t), u = 1 - k;
        b.pos.set(0, 0, 0).addScaledVector(F.A, u * u).addScaledVector(F.C, 2 * u * k).addScaledVector(F.B, k * k);
        _v.set(0, 0, 0).addScaledVector(F.A, -2 * u).addScaledVector(F.C, 2 * (u - k)).addScaledVector(F.B, 2 * k);
        if (_v.x * _v.x + _v.z * _v.z > 1e-4) b.yaw = Math.atan2(_v.x, _v.z);
        if (k >= 1) {
          b.fly = null;
          if (F.toPerch) { b.st = 'perch'; if (F.yaw != null) b.yaw = F.yaw; if (b.carry) b.eatAt = b.t - rnd(6, 10); }
          else { b.st = b.toLedge ? 'steal' : 'ground'; b.next = rnd(0.3, 1.0); }
          c.play('idle', 0.18);
        }
      } else if (b.st === 'ground') this.groundTick(b, dt, active);
      else if (b.st === 'steal') this.stealTick(b, dt);
      if (b.hop) {
        const H = b.hop;
        H.t += dt / H.dur;
        const k = Math.min(1, H.t);
        b.pos.lerpVectors(H.A, H.B, k);
        b.pos.y += Math.sin(Math.PI * k) * H.arc;
        if (k >= 1) b.hop = null;
      }
      c.root.position.copy(b.pos);
      c.root.rotation.y += Math.atan2(Math.sin(b.yaw - c.root.rotation.y), Math.cos(b.yaw - c.root.rotation.y)) * Math.min(1, dt * 9);
      c.update(dt);
      if (b.carry) b.c.bill(b.carry.position);
    }
  }

  groundTick(b, dt, active) {
    const o = this.o;
    b.next -= dt; b.stealT -= dt;
    if (b.hop || b.next > 0) return;
    if (!active) { this.flyTo(b, this.freePerch()); b.t = rnd(...(o.back || [40, 80])); return; }
    // to the offerings: one at a time, while there's anything left
    if (b.stealT <= 0 && !this.stealing && o.food && o.food.left() > 0) {
      this.stealing = b; b.toLedge = true;
      const L = o.food.at;
      this.flyTo(b, new THREE.Vector3(L.x + rnd(-0.08, 0.08), L.y, L.z + rnd(-0.05, 0.05)));
      b.fly.dur = 0.7; b.fly.C.y = Math.max(b.fly.A.y, L.y) + 0.35;
      b.stealT = rnd(14, 24);
      return;
    }
    const r = Math.random();
    if (r < 0.5) {
      // a hop or two in some direction, then a look round
      const B = this.yardSpot(_v, b.pos, 0.35).clone();
      b.yaw = Math.atan2(B.x - b.pos.x, B.z - b.pos.z);
      b.hop = { A: b.pos.clone(), B, t: 0, dur: 0.32, arc: 0.06 };
      b.c.play('hop', 0.08, 1.3);
      b.next = rnd(0.5, 1.4);
    } else if (r < 0.85) { b.next = b.c.play('peck', 0.1, rnd(0.9, 1.2)) + rnd(0.1, 0.6); }
    else { b.yaw += rnd(-1.2, 1.2); b.next = rnd(0.8, 2.0); }
  }

  stealTick(b, dt) {
    const o = this.o;
    b.next -= dt;
    if (b.next > 0) return;
    b.pecks = (b.pecks || 0) + 1;
    const f = o.food.at, aim = o.food.dish || f;
    b.yaw = Math.atan2(aim.x - b.pos.x, aim.z - b.pos.z);
    if (b.pecks <= 2) { b.next = b.c.play('peck', 0.08, 1.15) + 0.25; return; }
    // the third peck: a rice cake comes loose, off it goes
    b.pecks = 0; b.toLedge = false;
    const cake = o.food.take?.();
    if (cake) { b.carry = cake; this.game.scene.add(cake); if (this.near(b, 20)) sfx('caw', { pos: b.pos, vol: 0.7 }); }
    this.stealing = null;
    this.flyTo(b, this.freePerch());
    b.t = rnd(...(o.back || [40, 80]));
  }

  dispose() { this.group.removeFromParent(); for (const b of this.list) b.carry?.removeFromParent(); }
}
