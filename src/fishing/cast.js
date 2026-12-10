// Casting, the bite and the strike (src/plugins/fishing.js), first person from the bank by the shrine:
//   click with a rod in your hands, standing on the floodplain facing the water: the rod goes back over your shoulder
//   and whips forward, the float flies out on its line in an arc and lands with a ring on the water (a worm off the
//   tin goes on the hook every cast). Then you wait. A fish noses the bait (the float twitches: strike now and you've
//   spooked it), then takes it: the float goes right under with a plunk. Click within the species' window to hook it
//   (too late and it's off with the worm); the rod bends up, the fish splashes in to the bank, and you hold it up with
//   its name and size floating over it. Then it goes in your bucket, or back in the river if you have none.
// The rod moves about its grip in your fist (FPBody's grip follows it); the line is a world line from the rod's tip
// ring (the viewmodel shares the world camera, so it meets the drawn tip), sagging to the float and lying on the water.
//   const C = new Caster(F); C.primary(); C.hint(); C.update(dt) (game loop); C.handTick(dt) (after Held.update)
import * as THREE from 'three';
import { audio } from '../core/audio.js';
import { R } from '../world/River.js';
import { propMesh } from '../world/props.js';
import { fishModel } from '../animals/fishDecor.js';
import { POSES } from '../game/Held.js';
import { TOOLS } from '../data/tools.js';
import { ROD, RODS } from './gear.js';
import { SPECIES, rollSpecies, rollSize, fishLabel, fishScale, RARE_NAME } from './species.js';
import { Ripples } from './fx.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const rnd = (a, b) => a + Math.random() * (b - a);
const sfx = (n, o) => { try { audio.play(n, o); } catch { /* audio not ready */ } };
const NL = 28; // points along the line
const WATER_X0 = -58.75, WATER_X1 = -67.6; // (the water's near edge at the foot of the revetment, and well short of the far bank)
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _g = new THREE.Vector3(), _f = new THREE.Vector3();
const AX = new THREE.Vector3(1, 0, 0);

export class Caster {
  constructor(F) {
    this.F = F; this.game = F.game;
    const g = this.game;
    this.root = new THREE.Group(); this.root.name = 'fishing-cast';
    g.scene.add(this.root);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NL * 3), 3));
    this.line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xd6dcd2, transparent: true, opacity: 0.8 })); // (clear nylon catching the light)
    this.line.frustumCulled = false; this.line.visible = false; this.line.userData.noRim = true;
    this.root.add(this.line);
    // the float: a painted bo-uki, a size up from the little one so it reads at casting distance
    this.float = new THREE.Group();
    const u = propMesh('uki', { fallbackSize: [0.015, 0.079, 0.015] });
    u.scale.setScalar(2.2);
    this.float.add(u);
    this.float.visible = false;
    this.root.add(this.float);
    this.ripples = new Ripples(this.root);
    this.S = null;   // the cast under way
    this.ang = 0;    // the rod's swing about its grip (rad, + = tip up and back)
    this.shake = 0;
    this.held = null; // the fish in your hand { obj, f, t }
  }
  get st() { return this.F.st; }
  get active() { return !!this.S || !!this.held; }
  rodId() { const it = this.game.held.item; return it?.kind === 'tool' && RODS.has(it.data.id) ? it.data.id : null; }

  /** Can you cast from here? (on the floodplain by the water, facing it) -> null | the reason not. */
  canCast() {
    const g = this.game, p = g.player.pos;
    if (g.places?.where || p.x > -45) return 'Fish in the river by the shrine';
    if (p.x > -54.4 || p.z < R.Z0 + 0.5 || p.z > R.Z1 - 0.5) return 'Go down to the water\'s edge, below the shrine';
    g.camera.getWorldDirection(_f);
    if (_f.x > -0.3) return 'Face the water';
    if (!this.F.baitLeft()) return 'No bait: Pepsi sells worms (his crate)';
    return null;
  }

  // ---------------------------------------------------------------- the click
  primary() {
    const S = this.S, g = this.game;
    if (this.held) return;
    if (!S) {
      const why = this.canCast();
      if (why) { g.monologue?.say(why === 'Face the water' ? 'I should face the water.' : why.startsWith('No bait') ? 'No worms left. Pepsi sells them.' : 'Not here. The river by the shrine.', { force: true }); return; }
      this.cast();
      return;
    }
    if (S.phase === 'wait') {
      // struck at nothing (or at a nibble: that spooks it)
      if (S.nibT > 0) { this.escape('early'); return; }
      this.reelBack('empty');
      return;
    }
    if (S.phase === 'bite') {
      if (S.t - S.biteT <= S.window) this.hook(); else this.escape('late');
    }
  }

  hint() {
    const S = this.S, id = this.rodId(), F = this.F;
    if (this.held) return null;
    if (!S) {
      const why = this.canCast(), b = F.baitLeft();
      if (why) return { key: '', text: TOOLS[id]?.name || 'Rod', sub: `${why} · ${b} worm${b === 1 ? '' : 's'}` };
      return { key: 'LMB', text: 'Cast', sub: `${b} worm${b === 1 ? '' : 's'} left · ${id === 'fish_rod_reel' ? 'the reel casts far out' : 'swing it out over the water'}` };
    }
    if (S.phase === 'wait') return { key: 'LMB', text: 'Watch the float', sub: 'When it goes right under, click · click now to reel in' };
    if (S.phase === 'bite') return { key: 'LMB', text: 'Strike!', sub: 'Now!' };
    return null;
  }

  // ---------------------------------------------------------------- the cast
  cast() {
    const g = this.game, H = g.held, id = this.rodId(), Rd = ROD[id], P = g.player;
    g.camera.getWorldDirection(_f); _f.y = 0; _f.normalize();
    const d = rnd(Rd.reach[0], Rd.reach[1]);
    const at = V(P.pos.x + _f.x * d, R.YW, P.pos.z + _f.z * d);
    at.x = clamp(at.x, WATER_X1, WATER_X0 - 0.4);
    at.z = clamp(at.z, R.Z0 + 1, R.Z1 - 1);
    const lesson = this.st.lesson > 0 && this.st.lesson < 3;
    this.S = { rod: id, phase: 'windup', t: 0, at, lesson, from: null, fly: Rd.fly, nibs: [], nibT: 0, fish: null, biteT: 0, window: 0, splashT: 0, reelT: 0, back: null };
    H.busy = true; H.trans = null;
    sfx('whoosh', { vol: 0.35 });
    this.game.events.emit('fishCast', { rod: id });
  }

  /** Landed: the worm's in the water, the wait begins (when it bites, and the twitches before). */
  land() {
    const S = this.S, g = this.game;
    S.phase = 'wait'; S.t0 = S.t;
    g.held.busy = false;
    this.ripples.spawn(S.at, { size: 0.9, dur: 1.1 });
    this.ripples.spawn(S.at, { size: 0.5, dur: 0.8, delay: 0.25 });
    g.effects.splash({ pos: S.at.clone().setY(R.YW + 0.01), color: 0xdce6dc, size: 0.05, count: 5, speed: 0.55 });
    sfx('plop', { pos: S.at, vol: 0.55 });
    this.F.useBait();
    this.schedule();
    this.F.lessonEvent('landed');
  }
  /** When this fish bites (and the nibbles before it). */
  schedule() {
    const S = this.S, F = this.F, h = this.game.clock?.hours ?? 9;
    const sp = rollSpecies(h, { reel: S.rod === 'fish_rod_reel', lesson: S.lesson });
    S.fish = { sp, cm: rollSize(sp) };
    const wait = S.lesson ? rnd(2.6, 3.6) : rnd(3.5, 9.5) * (SPECIES[sp].rare === 'rare' ? 1.3 : 1);
    S.biteAt = S.t + wait;
    S.nibs = [];
    const n = S.lesson ? 1 : Math.floor(rnd(0, 2.6));
    for (let i = 0; i < n; i++) S.nibs.push(S.biteAt - rnd(0.9, 2.6) * (i + 1));
    S.window = SPECIES[sp].window * (S.lesson ? 1.7 : 1) * F.windowBonus();
  }

  // ---------------------------------------------------------------- hooked, lost, reeled back
  hook() {
    const S = this.S, g = this.game;
    S.phase = 'reel'; S.t0 = S.t;
    S.dur = 1.3 + (SPECIES[S.fish.sp].rare === 'rare' ? 1.0 : SPECIES[S.fish.sp].rare === 'uncommon' ? 0.3 : 0);
    S.from = this.float.position.clone();
    S.to = V(WATER_X0 - 0.15, R.YW, g.player.pos.z + rnd(-0.3, 0.3));
    g.held.busy = true;
    sfx('splash', { pos: S.from, vol: 0.7 });
    this.F.lessonEvent('hooked');
  }
  escape(why) {
    const S = this.S;
    if (!S) return;
    this.F.lessonEvent(why === 'early' ? 'early' : 'late');
    if (S.lesson && why === 'early') {
      // the lesson's funa is patient: it comes back for another go
      S.phase = 'wait'; S.biteAt = S.t + rnd(2.4, 3.2); S.nibs = []; S.nibT = 0;
      return;
    }
    if (!S.lesson) this.game.monologue?.say(why === 'early' ? 'Too soon. It was only nosing at it.' : 'Too slow. It took the worm.', { force: true });
    this.reelBack(why);
  }
  reelBack(why) {
    const S = this.S;
    S.phase = 'back'; S.t0 = S.t; S.from = this.float.position.clone(); S.why = why;
    this.game.held.busy = true;
    if (S.rod === 'fish_rod_reel') sfx('reelSpin', { vol: 0.4 });
  }
  /** The cast is over (dropped the rod, walked off, reeled in): everything back. */
  end(settle = true) {
    const g = this.game, H = g.held;
    this.S = null;
    this.line.visible = false; this.float.visible = false;
    H.busy = false;
    if (settle && H.item && RODS.has(H.item.data?.id)) { this.ang = 0; H.startTrans(H.pose, 0.35, 0, { settle: true }); }
  }

  // ---------------------------------------------------------------- landed: the fish in your hand
  showFish() {
    const S = this.S, g = this.game, f = { sp: S.fish.sp, cm: S.fish.cm }, sc = fishScale(f);
    const obj = new THREE.Group(), turn = new THREE.Group(); obj.name = 'fish-in-hand';
    const m = fishModel(f.sp);
    m.scale.setScalar(sc);
    // the model (its nose at +z) centred on the hand, its flank toward you
    if (m.geometry) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); m.geometry.boundingBox.getCenter(m.position).multiplyScalar(-sc); }
    turn.add(m); obj.add(turn);
    const L = f.cm / 100, tiny = f.cm < 6, small = !tiny && f.cm < 18;
    if (tiny) {
      // a medaka is too small to pinch up (the fingers would hide it): it lies on its side in your open left palm, close
      // to your eyes, flank up and turned to you; obj's origin is where it rests on the palm
      turn.rotation.y = -Math.PI / 2 - 0.35; // (head to the left and away)
      obj.position.set(-0.045, -0.075, -0.21);
      obj.rotation.set(-0.75, 0, 0);
    } else if (small) {
      // a little one (a fist would hide it) is held up by the tail, pinched, and hangs head down with its flank to
      // you: obj's origin is the pinch, the fish below it, so it swings from your fingers
      turn.rotation.y = Math.PI / 2;
      turn.position.x = 0.36 * L + Math.max(0, 0.02 - L * 0.2);
      obj.position.set(-0.03, -0.035, -0.3);
      obj.rotation.set(0, 0, -Math.PI / 2);
    } else {
      // held up in your left hand, head to the left, by the wrist of the tail so the whole body shows (a slim dace as
      // well as a deep funa), further off the bigger it is, so it fits the view
      turn.rotation.y = -Math.PI / 2;
      turn.position.x = -0.27 * L;
      obj.position.set(-0.06 + L * 0.12, -0.05 + L * 0.03, -0.33 - L * 0.14); // (within the left arm's reach, even a big carp)
      obj.rotation.set(0.12, 0, -0.18);
    }
    obj.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = false; } });
    g.held.anchor.add(obj);
    this.held = { obj, turn, f, t: 0, tiny, small, z0: obj.rotation.z, y0: turn.rotation.y };
    this.end(false);
    g.held.busy = true;
    this.line.visible = false;
    sfx('splash', { vol: 0.5 });
    const rare = SPECIES[f.sp].rare;
    g.bubbles?.say(obj, fishLabel(f), { big: true, name: RARE_NAME[rare], color: rare === 'rare' ? '#ffd23f' : rare === 'uncommon' ? '#9ccfe0' : '#c8e0b0', dur: 3.4, offset: tiny ? 0.05 : small ? 0.1 : 0.04 + L * 0.2 });
    this.F.caught(f);
  }
  stash() {
    const g = this.game, Hd = this.held;
    if (!Hd) return;
    this.held = null;
    Hd.obj.removeFromParent();
    g.held.busy = false;
    const H = g.held;
    if (H.item && RODS.has(H.item.data?.id)) { this.ang = 0; H.startTrans(H.pose, 0.35, 0, { settle: true }); }
    this.F.keepOrRelease(Hd.f);
  }

  // ---------------------------------------------------------------- every frame (game loop)
  update(dt) {
    this.ripples.update(dt);
    if (this.held) {
      const Hd = this.held;
      Hd.t += dt;
      // the fish wriggles in your grip
      const wr = Math.max(0, 1 - Hd.t / 2.5);
      if (Hd.tiny) Hd.turn.rotation.y = Hd.y0 + Math.sin(Hd.t * 13) * 0.22 * wr; // (flips on the palm)
      else Hd.obj.rotation.z = Hd.z0 + Math.sin(Hd.t * (Hd.small ? 7 : 11)) * (Hd.small ? 0.16 : 0.05) * wr;
      if (Hd.t > 3.4 || !this.rodId()) this.stash();
      return;
    }
    const S = this.S;
    if (!S) return;
    const g = this.game;
    if (this.rodId() !== S.rod || g.cutscene?.active) { this.end(false); return; }
    // walked away from the water with the line out: it comes in
    if (S.phase === 'wait' || S.phase === 'bite') {
      const p = g.player.pos;
      if (Math.hypot(p.x - S.at.x, p.z - S.at.z) > 14 || p.x > -53.2) { this.reelBack('walk'); }
    }
    S.t += dt;
    const t = S.t, fl = this.float;
    switch (S.phase) {
      case 'windup':
        if (t > 0.36) { S.phase = 'whip'; S.t0 = t; sfx('whoosh', { vol: 0.6 }); }
        break;
      case 'whip':
        if (t - S.t0 > 0.2) { S.phase = 'fly'; S.t0 = t; S.from = this.tipWorld(V(0, 0, 0)).clone(); fl.visible = true; this.line.visible = true; }
        break;
      case 'fly': {
        const u = clamp((t - S.t0) / S.fly, 0, 1), arc = 1.0 + S.from.distanceTo(S.at) * 0.12;
        fl.position.lerpVectors(S.from, S.at, u); fl.position.y += arc * 4 * u * (1 - u) - (1 - u) * 0.15;
        fl.rotation.set(u * 6, 0, 0);
        if (u >= 1) { fl.rotation.set(0, 0, 0); this.land(); }
        break;
      }
      case 'wait': {
        let y = R.YW - 0.06 + Math.sin(t * 2.2) * 0.003;
        // a nibble: a twitch, a tiny ring
        if (S.nibs.length && t >= S.nibs[S.nibs.length - 1]) {
          S.nibs.pop(); S.nibT = 0.32;
          this.ripples.spawn(S.at, { size: 0.42, dur: 0.6 });
          sfx('plop', { pos: S.at, vol: 0.15 });
          this.F.lessonEvent('nibble');
        }
        if (S.nibT > 0) { S.nibT -= dt; y -= Math.sin((0.32 - S.nibT) / 0.32 * Math.PI * 2) * 0.025; }
        fl.position.set(S.at.x, y, S.at.z);
        fl.rotation.set(Math.sin(t * 1.3) * 0.06, 0, Math.cos(t * 1.7) * 0.05);
        if ((S.bobT = (S.bobT ?? 1.2) - dt) <= 0) { S.bobT = rnd(1.6, 2.6); this.ripples.spawn(S.at, { size: 0.32, dur: 1.0 }); } // (the float rocking on the current)
        if (t >= S.biteAt) {
          S.phase = 'bite'; S.biteT = t;
          this.ripples.spawn(S.at, { size: 0.85, dur: 0.9 });
          this.ripples.spawn(S.at, { size: 0.5, dur: 0.7, delay: 0.18 });
          g.effects.splash({ pos: S.at.clone().setY(R.YW + 0.01), color: 0xdce6dc, size: 0.035, count: 3, speed: 0.4 });
          sfx('fishBite', { pos: S.at, vol: 0.9 });
          this.F.lessonEvent('bite');
        }
        break;
      }
      case 'bite': {
        // under, and pulled along a little
        const k = smooth((t - S.biteT) / 0.12);
        fl.position.set(S.at.x + Math.sin((t - S.biteT) * 3) * 0.04, R.YW - 0.06 - 0.12 * k, S.at.z + (t - S.biteT) * 0.05);
        if (t - S.biteT > S.window + 0.05) this.escape('late');
        break;
      }
      case 'reel': {
        // the fish fights in to the bank: zigzags, splashes, the rod up and bucking
        const u = clamp((t - S.t0) / S.dur, 0, 1), e = smooth(u);
        fl.position.lerpVectors(S.from, S.to, e);
        fl.position.x += Math.sin(u * 17) * 0.25 * (1 - u); fl.position.z += Math.sin(u * 11 + 1) * 0.35 * (1 - u);
        fl.position.y = R.YW - 0.02 + Math.max(0, Math.sin(u * 23)) * 0.05;
        if ((S.splashT -= dt) <= 0) {
          S.splashT = rnd(0.16, 0.32);
          g.effects.splash({ pos: fl.position.clone().setY(R.YW + 0.01), color: 0xe2ece2, size: 0.05 + 0.04 * (SPECIES[S.fish.sp].cm[1] / 40), count: 6, speed: 0.9 });
          this.ripples.spawn(fl.position.clone().setY(R.YW), { size: 0.4, dur: 0.6 });
          if (Math.random() < 0.5) sfx('splash', { pos: fl.position, vol: 0.4 });
        }
        if (S.rod === 'fish_rod_reel' && (S.reelT -= dt) <= 0) { S.reelT = 0.34; sfx('reelSpin', { vol: 0.45 }); }
        if (u >= 1) this.showFish();
        break;
      }
      case 'back': {
        // reeled in empty: the float skips back to the rod tip and is gone
        const u = clamp((t - S.t0) / 0.7, 0, 1);
        const tip = this.tipWorld(_p);
        fl.position.lerpVectors(S.from, tip, smooth(u)); fl.position.y = Math.max(fl.position.y, R.YW - 0.02) + Math.sin(u * Math.PI) * 0.25;
        if (u > 0.3 && u < 0.4 && Math.random() < 0.3) this.ripples.spawn(fl.position.clone().setY(R.YW), { size: 0.2, dur: 0.4 });
        if (u >= 1) this.end();
        break;
      }
    }
  }

  // ---------------------------------------------------------------- the rod in your fist, the line (after Held.update)
  /** The rod's tip ring in the world. */
  tipWorld(out) {
    const it = this.game.held.item;
    if (!it?.obj || !RODS.has(it.data?.id)) return out.copy(this.float.position);
    it.obj.updateWorldMatrix(true, false);
    return it.obj.localToWorld(out.copy(ROD[it.data.id].tip));
  }
  handTick(dt) {
    const g = this.game, H = g.held, it = H.item, id = this.rodId();
    const S = this.S;
    // the swing: back over the shoulder, the whip, held out low while it fishes, up and bucking with a fish on
    let want = 0, rate = 6, shake = 0;
    if (S && S.rod === id) {
      const t = S.t;
      switch (S.phase) {
        case 'windup': want = 1.05; rate = 9; break;
        case 'whip': want = -0.45; rate = 26; break;
        case 'fly': want = -0.3; rate = 5; break;
        case 'wait': want = -0.2 + (S.nibT > 0 ? 0.02 : 0); rate = 3; break;
        case 'bite': want = -0.24; rate = 10; shake = 0.012; break;
        case 'reel': want = 0.5 + Math.sin(t * 5.3) * 0.08; rate = 7; shake = 0.03; break;
        case 'back': want = 0.15; rate = 5; break;
      }
    } else if (this.held && id) { want = 0.3; rate = 5; }
    this.ang += (want - this.ang) * (1 - Math.exp(-dt * rate));
    this.shake = shake;
    const animating = !!id && (S || this.held || Math.abs(this.ang) > 0.004);
    if (animating && !H.trans) this.placeRod(it, id);
    else if (!id) this.ang = 0;
    // the line: from the tip ring to the float, sagging between, lying on the water where it reaches it
    if (S && S.rod === id && this.line.visible) this.drawLine(S);
  }
  placeRod(it, id) {
    const Rd = ROD[id], P = POSES['rod_' + id];
    if (!P) return;
    const obj = it.obj, s = obj.scale.x;
    _q.setFromEuler(P.rot);
    _g.set(Rd.butt.x, Rd.butt.y, Rd.butt.z + Rd.grip).multiplyScalar(s);
    const pivot = _p.copy(_g).applyQuaternion(_q).add(P.pos);
    const a = this.ang + (this.shake ? Math.sin(this.game.time * 41) * this.shake : 0);
    _q2.setFromAxisAngle(AX, a).multiply(_q);
    obj.quaternion.copy(_q2);
    obj.position.copy(pivot).sub(_g.applyQuaternion(_q2));
  }
  drawLine(S) {
    const tip = this.tipWorld(V(0, 0, 0)), end = this.float.position, pa = this.line.geometry.attributes.position;
    const dist = tip.distanceTo(end);
    const sag = S.phase === 'wait' ? 0.09 * dist : S.phase === 'fly' ? 0.02 * dist : S.phase === 'back' ? 0.04 * dist : 0.01 * dist;
    for (let i = 0; i < NL; i++) {
      const u = i / (NL - 1);
      let x = tip.x + (end.x - tip.x) * u, y = tip.y + (end.y - tip.y) * u - sag * 4 * u * (1 - u), z = tip.z + (end.z - tip.z) * u;
      if (x < WATER_X0 + 0.1 && S.phase !== 'fly') y = Math.max(y, R.YW + 0.003);
      if (i === NL - 1) y = end.y + 0.17; // (tied to the float's top)
      pa.setXYZ(i, x, y, z);
    }
    pa.needsUpdate = true;
  }
}

