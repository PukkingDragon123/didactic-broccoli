// Side job: walk Mr. Okubo's Boston terrier, Iggy (Sakura Heights 103, next door to your flat). Unlike Pochi, Iggy
// leads: he picks the route (out through the yard gate, along the lane, up the passage to the park and back) and you
// follow on a taut leash. Drag him, or stand about, and he digs in: he plants himself and won't budge until you give
// him a piece of coffee gum (hold the pack, click him) or he gets over it. He snubs other dogs, steals a pack of gum
// off a park bench (the leash slips: catch him), dashes at a passing bicycle (hold click to rein him in) and does his
// business on the lawn (the first-person scoop: src/plugins/sidejobs.js; bin the bag in a park litter bin). Then tie him
// up on his step. The first walk is Mr. Okubo's side quest (src/npc/okubo.js); after it, a daily walk for ¥700.
//   new IggyWalk(game, jobs, def)   (the porch dog and the rest of the wiring: src/plugins/sidejobs.js)
import * as THREE from 'three';
import { audio } from '../../core/audio.js';
import { Leash, collideDog, dropPoop, planPath } from './walkKit.js';
import { createHuman } from '../../people/index.js';
import { propMesh } from '../../world/props.js';
import { WalkDog } from './walkKit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const sfx = (n, o) => { try { audio.play(n, o); } catch { /* audio not ready */ } };
export const IGGY = {
  porch: V(21.3, 0, 2.9), // on the step by 103's door
  tie: V(21.23, 0.86, 2.2), // the hook on the door frame
  bench: V(12.14, 0.452, -9.12), // the pack of gum somebody left on the park bench
  pochi: V(8.78, 0, 5.78), // Mrs. Sato's gate
};
const LEASH = 2.2;
// the legs of the walk ([x, z] waypoints): Iggy's own route, clear of every obstacle (planned on the collision map);
// the legs that start wherever he happens to be (the lawn, the way out of the park, home after the bicycle) are
// planned when they start (walkKit planPath), to these points
const LEGS = {
  out: [[19.55, 3.95], [19.45, 6.15], [11.55, 6.35], [11.05, 5.75], [10.65, 4.05], [10.65, -2.85], [11.35, -4.15], [14.35, -8.45]],
  bench: [[12.65, -9.15]],
  back: [[11.05, -3.75], [10.65, -2.65], [10.65, 4.05], [11.05, 5.85], [12.55, 7.35]],
};
const EXIT = [13.45, -6.95], HOME = [21.3, 2.95];
// open grass where he does his business (the nearest one)
const SQUAT = [[15.05, -11.15], [17.6, -11.0], [13.4, -12.6], [20.8, -12.2], [17.4, -9.4], [15.2, -14.8]];
// open lawn where he runs off to with the gum (clear of the swings, the slide and the fountain)
const LAWN = [[17.4, -9.4], [19.6, -15.6], [15.2, -14.8], [22.6, -15.9], [17.6, -11.0], [13.4, -12.6], [20.8, -12.2], [18.2, -15.8]];
const PARK = { x0: 12.5, x1: 24.6, z0: -17.0, z1: -6.7 };
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _hand = new THREE.Vector3(), _col = new THREE.Vector3(), _away = new THREE.Vector3();

export class IggyWalk {
  constructor(game, jobs, def) {
    this.game = game;
    this.jobs = jobs;
    this.def = def;
    this.stage = 'porch'; // porch -> walk -> home -> done
    this.mode = 'wait'; // wait / lead / plant / chew / steal / flee / loose / squat / scoop / tag / dash / home
    this.leg = null; this.path = null; this.pi = 0;
    this.annoy = 0; this.t = 0; this.plantT = 0; this.chewT = 0; this.stuckT = 0;
    this.quest = !!game.sideQuests?.isActive('iggy_walk');
    // the quest walk has everything; a daily walk has the business and one or two of the rest
    const r = Math.random();
    this.ev = this.quest ? { steal: true, dash: true, plant: true } : { steal: r < 0.5, dash: r >= 0.35, plant: Math.random() < 0.6 };
  }

  get porch() { return this.game.iggy; }

  start() {
    const g = this.game, P = this.porch;
    this.dog = P?.lend() || new WalkDog(g, 'iggy');
    const d = this.dog;
    d.pos.copy(IGGY.porch); d.heading = 0; d.pose = 'sit'; d.wag = 0.15; d.pant = 0.4;
    this.hit = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.58), new THREE.MeshBasicMaterial({ visible: false }));
    this.hit.position.set(0, 0.22, 0.02);
    d.root.add(this.hit);
    g.interaction.add(this.hit, {
      reach: 2.4,
      hint: () => this.dogHint(),
      use: () => { if (this.mode === 'dash') return undefined; this.useDog(); return false; },
      hold: { canStart: () => this.mode === 'dash' && g.held.holding('iggy_leash'), start: () => { this.rein = 0; }, update: (dt) => { this.rein += dt; }, done: () => this.rein > 1.0 },
      noHighlight: true,
    });
    this.leash = null;
    this.offTrash = g.events.on('trashOut', ({ item }) => { if (item?.id === 'poop_bag_full' && item.job === 'iggy') this.binned(); });
    // Pochi in her yard (she'd love to say hello; he would not)
    if (!g.life?.jobs?.active || g.life.jobs.active === this) {
      this.pochi = new WalkDog(g, 'pochi');
      this.pochi.pos.copy(IGGY.pochi); this.pochi.heading = 0; this.pochi.pose = 'sit'; this.pochi.wag = 0.4;
    }
    // the gum on the bench (only while it's there to steal)
    if (this.ev.steal) {
      this.gum = propMesh('coffee_gum_pack', { fallbackSize: [0.075, 0.02, 0.012], fallbackColor: 0x6a4630 });
      this.gum.position.copy(IGGY.bench);
      this.gum.rotation.set(0, 0.5, 0);
      g.scene.add(this.gum);
    }
  }

  // ------------------------------------------------------------------ clicking him
  dogHint() {
    const g = this.game, m = this.mode;
    if (this.stage === 'porch') {
      if (g.held.slots.filter((s) => !s).length < 2) return { key: '', text: 'Iggy', sub: 'Free up two hands (slots) for his leash and the bags' };
      return { key: 'LMB', text: "Untie Iggy's leash", sub: 'He gets up as if it was his idea' };
    }
    if (m === 'dash') return { key: 'Hold LMB', text: 'Rein him in!', sub: g.held.holding('iggy_leash') ? 'Hold on to him' : 'Hold the leash first' };
    if (m === 'loose' || m === 'flee' || m === 'steal') return this.catchable() ? { key: 'LMB', text: 'Grab his leash', sub: 'He has the gum in his mouth' } : { key: '', text: 'Iggy', sub: 'Get closer. He sees you coming' };
    if (m === 'plant') return g.held.holding('coffee_gum') ? { key: 'LMB', text: 'Give him a piece of coffee gum', sub: 'Sugar gum, the old kind' } : { key: '', text: 'Iggy has planted himself', sub: g.held.has('coffee_gum') ? `Hold the coffee gum${this.pick('coffee_gum')}` : 'Wait him out, or get coffee gum at Mikawa-ya' };
    if (m === 'home') return g.held.has('poop_bag_full') ? { key: '', text: 'Bin the poop bag first', sub: 'A park bin or the garbage station' } : { key: 'LMB', text: 'Tie Iggy up on his step', sub: 'Leash on the hook' };
    if (g.held.holding('coffee_gum') && this.annoy > 0.35) return { key: 'LMB', text: 'Give him a piece of coffee gum', sub: 'Keeps him sweet' };
    return { key: 'LMB', text: 'Pat Iggy', sub: 'He allows it' };
  }

  useDog() {
    const g = this.game, d = this.dog, m = this.mode;
    if (this.stage === 'porch') {
      if (g.held.slots.filter((s) => !s).length < 2) return;
      g.held.giveTool('poop_bags', { job: 'iggy' });
      g.held.giveTool('iggy_leash', { job: 'iggy' });
      this.porch?.untie();
      this.leash = new Leash(g, { kind: 'leather', length: LEASH + 0.1 });
      this.stage = 'walk';
      d.pose = 'stand'; d.wag = 0.3;
      sfx('whine', { pos: d.pos, vol: 0.35, pitch: 0.8 });
      this.go('out');
      g.events.emit('iggy', { what: 'out' });
      return;
    }
    if (this.catchable()) { this.catchHim(); return; }
    if (m === 'home') { if (!g.held.has('poop_bag_full')) this.finish(); return; }
    if (g.held.holding('coffee_gum') && (m === 'plant' || this.annoy > 0.35)) { this.giveGum(); return; }
    if (m === 'plant') { sfx('growl', { pos: d.pos, vol: 0.5 }); g.effects.mark({ pos: d.nose(_v).add(V(0, 0.16, 0)), sprite: 'anger', size: 0.045, life: 1.1 }); return; }
    // a pat
    d.wag = Math.max(d.wag, 0.5);
    this.annoy = Math.max(0, this.annoy - 0.1);
    sfx('whine', { pos: d.pos, vol: 0.4, pitch: 0.8 });
  }

  /** Coffee gum: the pack goes out to his nose, he takes a stick, chews, and gets over himself. */
  giveGum() {
    const g = this.game, d = this.dog, i = g.held.find('coffee_gum');
    if (i < 0) return;
    const it = g.held.slots[i];
    g.fp?.offer?.(it, d.nose(_v));
    it.data.uses = (it.data.uses ?? 5) - 1;
    g.tweens.wait(0.45, () => {
      sfx('bagRustle', { pos: d.pos, vol: 0.5 });
      this.mode = 'chew'; this.chewT = 2.6; this.annoy = 0; d.pose = 'sit'; d.wag = 0.9;
      g.state.iggy && (g.state.iggy.gum = (g.state.iggy.gum || 0) + 1);
      if (it.data.uses <= 0 && g.held.slots[i] === it) g.held.consume(i);
    });
    g.events.emit('iggy', { what: 'gum' });
  }

  /** Sat down chewing after a run (or given up running): you can grab the leash. */
  catchable() { const m = this.mode; return m === 'loose' || (m === 'flee' && !this.target && this.fleeT > 0.8 && this.dog.speed < 0.6); }

  catchHim() {
    const g = this.game, d = this.dog;
    if (!g.held.canTake()) { g.news('Your hands are full', 'Free a slot for his leash'); return; }
    g.held.giveTool('iggy_leash', { job: 'iggy' });
    sfx('whine', { pos: d.pos, vol: 0.5, pitch: 0.8 });
    // the gum goes back on the bench, a few sticks short
    if (this.gum) {
      this.gum.removeFromParent();
      this.gum.position.copy(IGGY.bench); this.gum.rotation.set(0, 0.5, 0);
      g.scene.add(this.gum);
      g.monologue?.say(pick(['Back on the bench. Two sticks short.', 'I put it back. Whoever owns it is down two sticks.']));
    }
    this.mode = 'lead'; this.annoy = 0.3; d.pose = 'stand';
    this.goTo('lawn', this.squatSpot());
    g.events.emit('iggy', { what: 'caught' });
  }

  binned() {
    if (this.mode !== 'tag') return;
    this.game.events.emit('iggy', { what: 'binned' });
    this.goTo('exit', EXIT);
    this.mode = 'lead';
  }

  pick(id) { const i = this.game.held.find(id); return i < 0 ? '' : ` (press ${i + 1})`; }

  // ------------------------------------------------------------------ the route
  go(leg) { this.leg = leg; this.path = LEGS[leg]; this.pi = 0; if (this.mode !== 'plant') this.mode = 'lead'; }
  /** A leg from wherever he is, planned round the obstacles. */
  goTo(leg, to) {
    const d = this.dog;
    this.go(leg);
    this.path = planPath(this.game, [d.pos.x, d.pos.z], to) || [to];
  }
  squatSpot() {
    const d = this.dog;
    let best = SQUAT[0], bd = Infinity;
    for (const p of SQUAT) { const k = Math.hypot(p[0] - d.pos.x, p[1] - d.pos.z); if (k < bd) { bd = k; best = p; } }
    return best;
  }

  legDone() {
    const g = this.game, d = this.dog;
    const leg = this.leg;
    if (leg === 'out') {
      g.events.emit('iggy', { what: 'park' });
      if (this.ev.steal && this.gum) { this.mode = 'steal'; this.path = LEGS.bench; this.pi = 0; this.leg = 'bench'; this.slip(); }
      else this.goTo('lawn', this.squatSpot());
    } else if (leg === 'bench') {
      // got it: the pack in his mouth, and off he goes
      this.gum.removeFromParent();
      this.gum.position.set(0, 0.012, 0.075); this.gum.rotation.set(0, Math.PI / 2, 0);
      d.b.head.add(this.gum);
      sfx('bagRustle', { pos: d.pos, vol: 0.6 });
      this.mode = 'flee'; this.legs = 0; this.fleeT = 0; this.target = null;
      g.news('Iggy took somebody\'s gum!', 'Catch him: click him when he stops', 4500);
    } else if (leg === 'lawn') {
      d.pose = 'squat'; this.mode = 'squat'; this.squatT = 2.6;
      sfx('whine', { pos: d.pos, vol: 0.3, pitch: 0.8 });
    } else if (leg === 'exit') {
      if (this.ev.plant) { this.plant(true); this.leg = 'exitDone'; } else this.go('back');
    } else if (leg === 'back') {
      if (this.ev.dash) this.cyclist(); else this.goTo('home', HOME);
    } else if (leg === 'waitBike') {
      this.mode = 'sniff'; d.pose = 'sniff';
    } else if (leg === 'home') {
      this.mode = 'home'; this.stage = 'home'; d.pose = 'sit'; d.heading = 0; d.wag = 0.3;
    }
  }

  unstick() {
    if (this.mode === 'flee') { this.target = [this.dog.pos.x, this.dog.pos.z]; return; }
    if (!this.path) return;
    this.stuckN = (this.stuckN || 0) + 1;
    if (this.pi > 0 && this.stuckN < 3) this.pi--;
    else this.toYouT = 1.6;
  }

  /** The leash slips out of your hand: it trails behind him on the ground. */
  slip() {
    const g = this.game, i = g.held.find('iggy_leash');
    if (i >= 0) g.held.consume(i);
    this.tail = this.dog.pos.clone().setY(0.015);
    sfx('whine', { pos: this.dog.pos, vol: 0.6, pitch: 1.0 });
  }

  plant(scripted = false) {
    const g = this.game, d = this.dog;
    this.mode = 'plant'; this.plantT = 0; d.pose = 'sit'; d.wag = 0; d.speed = 0;
    this.annoy = 1;
    sfx('growl', { pos: d.pos, vol: 0.45 });
    g.effects.mark({ pos: d.nose(_v).add(V(0, 0.16, 0)), sprite: 'anger', size: 0.045, life: 1.4 });
    g.news(scripted ? 'Iggy doesn\'t want to leave the park' : 'Iggy has planted himself', g.held.has('coffee_gum') ? 'Hold the coffee gum and click him' : 'Wait him out, or buy coffee gum at Mikawa-ya', 4000);
    g.events.emit('iggy', { what: 'plant' });
  }

  unplant() {
    const d = this.dog;
    d.pose = 'stand'; d.wag = 0.3;
    if (this.leg === 'exitDone') this.go('back'); else this.mode = 'lead';
  }

  // ------------------------------------------------------------------ the bicycle
  cyclist() {
    const g = this.game, d = this.dog;
    const h = createHuman({ preset: 'salaryman', seed: 77 });
    const bike = propMesh('mamachari', { castShadow: true });
    if (bike) { bike.position.set(0, 0, 0.2); h.root.add(bike); }
    h.sit(0.84); h.sitK = 1; h.pedal = 0;
    h.gesture('handlebar');
    h.root.position.set(Math.max(d.pos.x + 13, 26.5), 0, 10.7);
    h.root.rotation.y = -Math.PI / 2;
    g.scene.add(h.root);
    this.bike = { h, v: 3.4, rang: false, braked: false, said: false };
    this.mode = 'lead'; this.leg = 'waitBike'; this.path = [[d.pos.x + 0.8, 7.5]]; this.pi = 0;
  }

  updateBike(dt) {
    const g = this.game, B = this.bike, d = this.dog, r = B.h.root;
    const dx = r.position.x - d.pos.x;
    if (this.mode !== 'dash' && !B.dashed && dx < 9 && dx > 2) {
      B.dashed = true; this.mode = 'dash'; this.rein = 0; d.pose = 'stand';
      d.bark(0.95); g.news('Iggy has seen the bicycle!', 'Hold click on him to rein him in', 3500);
      g.events.emit('iggy', { what: 'dash' });
    }
    if (!B.rang && dx < 7) { B.rang = true; sfx('bikeBell', { pos: r.position.clone().setY(1), vol: 0.6 }); }
    // too close: the rider brakes hard and swerves out of the way
    if (this.mode === 'dash' && !B.braked && Math.abs(r.position.x - d.pos.x) < 2.6 && Math.abs(r.position.z - d.pos.z) < 2.2) {
      B.braked = true; B.v = 0.9;
      sfx('bikeBell', { pos: r.position.clone().setY(1), vol: 0.7 });
      g.bubbles?.say(() => B.h.headTop(_v2), 'Whoa! Hold on to your dog!', { dur: 2.4, style: 'shout' });
    }
    if (B.braked) B.v = Math.min(3.4, B.v + dt * 1.2);
    r.position.x -= B.v * dt;
    if (B.braked) r.position.z = Math.min(12.6, r.position.z + dt * 0.5);
    B.h.pedal = B.v * 5.2;
    B.h.update(dt, { speed: 0 });
    if (r.position.x < d.pos.x - 6 && this.mode === 'dash') this.endDash(false);
    if (r.position.x < -30 || (r.position.x < d.pos.x - 16)) { r.removeFromParent(); this.bike = null; }
  }

  endDash(reined) {
    const g = this.game, d = this.dog;
    d.wag = 0.2;
    if (reined) { this.annoy = Math.min(0.9, this.annoy + 0.45); sfx('whine', { pos: d.pos, vol: 0.5, pitch: 0.8 }); g.news('Got him', 'He gives you a filthy look', 2500); }
    this.goTo('home', HOME);
    g.events.emit('iggy', { what: 'dashed', reined });
  }

  // ------------------------------------------------------------------ the objective
  goal() {
    const g = this.game, d = this.dog, m = this.mode;
    const at = () => d.pos.clone().setY(0.6);
    if (this.stage === 'porch') return { id: 'iggy:pickup', icon: 'dog', text: 'Pick up Iggy at Sakura Heights 103', sub: 'He waits on the step by Mr. Okubo\'s door', at };
    if (m === 'plant') return { id: 'iggy:plant', icon: 'coffee_gum', text: 'Iggy has planted himself', sub: g.held.has('coffee_gum') ? 'Hold the coffee gum and click him' : 'Wait him out (or get coffee gum)', at };
    if (m === 'dash') return { id: 'iggy:dash', icon: 'leash', text: 'Rein Iggy in!', sub: 'Hold click on him', at };
    if (m === 'steal' || m === 'flee' || m === 'loose') return { id: 'iggy:catch', icon: 'dog', text: 'Catch Iggy', sub: 'Corner him, then click him when he stops', at };
    if (m === 'scoop' && this.poop) { const pm = this.poop; return { id: 'iggy:poop', icon: 'poop_bag', text: 'Scoop it up', sub: g.held.holding('poop_bags') ? 'Click it' : `Hold the poop bags${this.pick('poop_bags')}`, at: () => pm.position.clone().setY(0.2) }; }
    if (m === 'tag' || g.held.has('poop_bag_full')) return { id: 'iggy:bin', icon: 'poop_bag', text: 'Bin the poop bag', sub: 'The litter bin by the benches', at: () => V(11.98, 1.0, -11.05) };
    if (m === 'home') return { id: 'iggy:tie', icon: 'dog', text: 'Tie Iggy up on his step', sub: 'Sakura Heights 103', at };
    return { id: 'iggy:lead', icon: 'dog', text: 'Let Iggy lead the way', sub: `Follow him. Don't drag him${this.annoy > 0.5 ? ' (he is getting annoyed)' : ''}`, at };
  }

  toolHint(it) {
    const id = it.data.id;
    if (id === 'iggy_leash') return { key: '', text: "Iggy's leash", sub: this.mode === 'dash' ? 'Hold click on him to rein him in' : 'He leads; you follow' };
    if (id === 'poop_bags') return { key: '', text: 'Poop bags', sub: this.poop ? 'Click the mess to scoop it' : 'Clipped to his leash' };
    if (id === 'coffee_gum') return { key: '', text: `Coffee gum (${it.data.uses ?? 5} left)`, sub: 'Click Iggy to give him a piece' };
    return null;
  }

  // ------------------------------------------------------------------ per frame
  hand(out) {
    const g = this.game, H = g.held, it = H.item;
    if (it?.kind === 'tool' && it.data.id === 'iggy_leash' && it.obj.visible) return it.obj.getWorldPosition(out).add(_v2.set(0, -0.02, 0));
    const p = g.player;
    return out.set(p.pos.x + Math.cos(p.yaw) * 0.22, 0.9, p.pos.z - Math.sin(p.yaw) * 0.22);
  }

  update(dt) {
    const g = this.game, d = this.dog, P = g.player, pp = P.pos;
    this.t += dt;
    if (this.pochi) this.pochiTick(dt);
    if (this.bike) this.updateBike(dt);
    if (this.stage === 'porch') { d.update(dt); this.porch?.tick(dt, d); return; }
    const held = g.held.has('iggy_leash');
    const pdx = pp.x - d.pos.x, pdz = pp.z - d.pos.z, dist = Math.hypot(pdx, pdz);
    let want = null, speed = 0, taut = false;
    const x0 = d.pos.x, z0 = d.pos.z;
    d.lookAt = null;
    const m = this.mode;
    if (m === 'lead' || m === 'steal') {
      const w = this.path?.[this.pi];
      if (w) {
        want = _v.set(w[0], 0, w[1]);
        speed = m === 'steal' ? 2.4 : 1.15;
        if (Math.hypot(d.pos.x - w[0], d.pos.z - w[1]) < 0.3) { this.pi++; this.stuckN = 0; if (this.pi >= this.path.length) { want = null; this.legDone(); } }
        else if (this.toYouT > 0) { this.toYouT -= dt; want.set(pp.x, 0, pp.z); }
      }
    } else if (m === 'flee') {
      this.fleeT += dt;
      if (!this.target || Math.hypot(d.pos.x - this.target[0], d.pos.z - this.target[1]) < 0.4) {
        // stopped: sit and chew, watching you; off again when you get close (three times, then he gives up)
        if (this.target) { this.target = null; this.legs++; d.pose = 'sit'; }
        if (this.legs >= 3 || this.fleeT > 28) { this.mode = 'loose'; d.pose = 'sit'; }
        else if (dist < 3.6) {
          let best = null, bd = -1;
          for (const L of LAWN) { const a = Math.hypot(L[0] - pp.x, L[1] - pp.z), b = Math.hypot(L[0] - d.pos.x, L[1] - d.pos.z); if (b > 2 && b < 10 && a > bd) { bd = a; best = L; } }
          this.target = best || LAWN[0]; d.pose = 'stand';
          this.fpath = planPath(g, [d.pos.x, d.pos.z], this.target) || [this.target]; this.fpi = 0;
          sfx('bagRustle', { pos: d.pos, vol: 0.3 });
        } else d.lookAt = _away.set(pp.x, 0.5, pp.z);
      }
      if (this.target) {
        let w = this.fpath[this.fpi];
        if (this.fpi < this.fpath.length - 1 && Math.hypot(d.pos.x - w[0], d.pos.z - w[1]) < 0.3) w = this.fpath[++this.fpi];
        want = _v.set(w[0], 0, w[1]); speed = 3.1;
      }
    } else if (m === 'loose') {
      d.lookAt = _away.set(pp.x, 0.5, pp.z);
    } else if (m === 'sniff') {
      d.pose = 'sniff';
      if (Math.random() < dt * 1.2) sfx('sniff', { pos: d.nose(_v2), vol: 0.4 });
    } else if (m === 'squat') {
      this.squatT -= dt;
      if (this.squatT <= 0) {
        d.pose = 'stand'; this.mode = 'scoop';
        const p = d.root.localToWorld(V(0, 0, -0.26));
        this.poop = dropPoop(g, p, { name: 'Iggy', anim: true, job: 'iggy', onScoop: () => { this.poop = null; this.mode = 'tag'; g.events.emit('iggy', { what: 'scooped' }); } });
      }
    } else if (m === 'scoop' || m === 'tag' || m === 'home') {
      // waits by you, a step to the side (follows you over to the bin)
      if (m === 'tag' && dist > 1.4) { want = _v.set(pp.x, 0, pp.z).addScaledVector(_v2.set(-pdx, 0, -pdz).normalize(), 1.0); speed = Math.min(2.2, 0.6 + (dist - 1.4) * 1.5); }
      if (m === 'home') { d.pose = 'sit'; d.heading += Math.atan2(Math.sin(-d.heading), Math.cos(d.heading)) * Math.min(1, dt * 3); }
      else if (d.speed < 0.1 && m !== 'tag') d.pose = 'sit';
    } else if (m === 'plant') {
      this.plantT += dt;
      d.lookAt = _away.set(d.pos.x - pdx, 0.4, d.pos.z - pdz); // looking anywhere but at you
      if (Math.random() < dt * 0.3) g.effects.mark({ pos: d.nose(_v2).add(V(0, 0.16, 0)), sprite: 'anger', size: 0.04, life: 1.0 });
      if (this.plantT > 40) { this.annoy = 0.4; g.monologue?.say(pick(['He got over it. On his own terms.', 'And off he goes, like nothing happened.'])); this.unplant(); }
    } else if (m === 'chew') {
      this.chewT -= dt;
      if (this.chewT <= 0) this.unplant();
    } else if (m === 'dash') {
      const r = this.bike?.h.root;
      want = _v.set(r ? r.position.x - 1.2 : d.pos.x, 0, 10.2); speed = 2.3;
      if (Math.random() < dt * 1.8) d.bark(0.9 + Math.random() * 0.1);
      if (held && dist > LEASH - 0.1) { const k = 0.9 * dt / Math.max(dist, 1e-3); pp.x -= pdx * k; pp.z -= pdz * k; P.collide(); }
      if (this.rein > 1.0) { this.rein = 0; this.endDash(true); }
    }
    // the snub: other dogs are not worth looking at
    if (!d.lookAt && (m === 'lead' || m === 'tag')) this.snub(_away);
    // move
    if (want && d.pose !== 'sit' && d.pose !== 'squat') {
      const dx = want.x - d.pos.x, dz = want.z - d.pos.z, dd = Math.hypot(dx, dz);
      if (dd > 0.04) {
        const st = Math.min(dd, speed * dt);
        d.pos.x += dx / dd * st; d.pos.z += dz / dd * st;
        const h = Math.atan2(dx, dz);
        d.heading += Math.atan2(Math.sin(h - d.heading), Math.cos(h - d.heading)) * Math.min(1, dt * 7);
        d.speed = st / Math.max(dt, 1e-4);
      } else d.speed = 0;
    } else if (want && d.pose === 'sit' && m !== 'plant' && m !== 'chew' && m !== 'loose' && m !== 'home') d.pose = 'stand';
    else d.speed = 0;
    if (m === 'flee') { d.pos.x = Math.min(PARK.x1, Math.max(PARK.x0, d.pos.x)); d.pos.z = Math.min(PARK.z1 + 0.5, Math.max(PARK.z0, d.pos.z)); }
    // the leash: taut, he pulls you along; stall or drag him and he gets annoyed (and digs in)
    if (held) {
      const dd = Math.hypot(d.pos.x - pp.x, d.pos.z - pp.z);
      const fixed = m === 'plant' || m === 'chew' || m === 'squat' || m === 'scoop' || m === 'home';
      if (dd > LEASH) {
        const k = (dd - LEASH) / dd;
        taut = true;
        if (fixed) { pp.x -= (pp.x - d.pos.x) * k; pp.z -= (pp.z - d.pos.z) * k; P.vel.multiplyScalar(0.5); }
        else {
          // the player's speed away from him: dragging. He digs his claws in: he comes along at a crawl, no faster
          const ux = (pp.x - d.pos.x) / dd, uz = (pp.z - d.pos.z) / dd, away = P.vel.x * ux + P.vel.z * uz;
          const ex = dd - LEASH, give = Math.min(ex, 0.9 * dt);
          d.pos.x += ux * give; d.pos.z += uz * give;
          if (ex > give) { pp.x -= ux * (ex - give); pp.z -= uz * (ex - give); P.vel.multiplyScalar(0.6); P.collide(); }
          if (m === 'lead') {
            if (away > 0.5) this.annoy += dt * 0.5;
            else if (Math.hypot(P.vel.x, P.vel.z) < 0.3) this.annoy += dt * 0.11;
            // and he leans into it: you're towed along a little
            pp.x -= ux * 0.35 * dt; pp.z -= uz * 0.35 * dt; P.collide();
          }
        }
      } else if (m === 'lead') this.annoy = Math.max(0, this.annoy - dt * 0.035);
      if (m === 'lead' && this.annoy >= 1) this.plant();
    }
    collideDog(g, d.pos);
    // stuck on something (pulled off his line round a corner): back the way he came, or over to you, then on again
    if (want && speed > 0 && d.pose !== 'sit' && !taut && (m === 'lead' || m === 'steal' || m === 'flee')) {
      this.stuckT = Math.hypot(d.pos.x - x0, d.pos.z - z0) < speed * dt * 0.2 ? this.stuckT + dt : 0;
      if (this.stuckT > 1.2) { this.stuckT = 0; this.unstick(); }
    } else this.stuckT = 0;
    if (m !== 'plant') d.wag = Math.max(0.12, d.wag - dt * 0.08);
    d.update(dt);
    this.pose(dt);
    // the leash: in your hand, or trailing on the ground behind him
    if (this.leash) {
      const col = d.collar(_col);
      if (held) { this.leash.update(dt, this.hand(_hand), col); this.leash.mesh.visible = true; }
      else if (this.tail) {
        const tx = this.tail.x - col.x, tz = this.tail.z - col.z, td = Math.hypot(tx, tz), L = LEASH * 0.9;
        if (td > L) { this.tail.x = col.x + tx / td * L; this.tail.z = col.z + tz / td * L; }
        this.leash.update(dt, this.tail, col); this.leash.mesh.visible = true;
      } else this.leash.mesh.visible = false;
    }
  }

  /** Ears back and a chewing jaw on top of the rig's own pose (the dog's rig, never the people rig). */
  pose() {
    const d = this.dog, b = d.b, m = this.mode, t = this.t;
    if (m === 'plant' || this.annoy > 0.7) for (const [n, s] of [['earL', 1], ['earR', -1]]) b[n].rotateX(-0.35).rotateZ(-s * 0.25);
    if (m === 'chew' || m === 'flee' || m === 'loose') b.jaw.rotation.x = 0.06 + 0.07 * Math.max(0, Math.sin(t * 9));
  }

  snub(out) {
    const g = this.game, d = this.dog;
    const look = (o) => {
      // a quarter turn away from them, on whichever side he's already facing
      let ox = o.x - d.pos.x, oz = o.z - d.pos.z; const l = Math.hypot(ox, oz) || 1; ox /= l; oz /= l;
      const fx = Math.sin(d.heading), fz = Math.cos(d.heading), s = (oz * fx - ox * fz) >= 0 ? 1 : -1;
      out.set(d.pos.x + s * oz * 2 - ox, 0.4, d.pos.z - s * ox * 2 - oz); d.lookAt = out;
    };
    if (this.pochi && this.pochi.pos.distanceTo(d.pos) < 4.5) { look(this.pochi.pos); return; }
    for (const p of g.pedestrians?.list || []) if (p.dog && p.dog.pos.distanceTo(d.pos) < 3) { look(p.dog.pos); return; }
  }

  pochiTick(dt) {
    const g = this.game, p = this.pochi, d = this.dog;
    const near = this.stage !== 'porch' && p.pos.distanceTo(d.pos) < 4.5;
    p.lookAt = near ? (this.pLook ||= new THREE.Vector3()).copy(d.pos).setY(0.4) : null;
    if (near && !this.snubbed) {
      this.snubbed = true; p.pose = 'stand'; p.wag = 1; p.bark(1.25);
      g.tweens.wait(2.2, () => g.monologue?.say(pick(['He walked right past her. Not even a sniff.', 'Pochi\'s whole back end is wagging. He didn\'t even look.'])));
      g.events.emit('iggy', { what: 'snub' });
    } else if (!near && this.snubbed && p.pose === 'stand' && p.pos.distanceTo(d.pos) > 7) { p.pose = 'sit'; p.wag = 0.3; }
    p.update(dt);
  }

  finish() {
    const g = this.game, d = this.dog;
    for (let i = 0; i < g.held.slots.length; i++) { const s = g.held.slots[i]; if (s?.kind === 'tool' && ['iggy_leash', 'poop_bags'].includes(s.data.id) && s.data.job === 'iggy') g.held.consume(i); }
    this.leash?.dispose(); this.leash = null;
    this.stage = 'done'; this.mode = 'wait';
    d.pos.copy(IGGY.porch); d.heading = 0; d.pose = 'sit'; d.wag = 0.4;
    sfx('page', { vol: 0.6 });
    const S = g.state.iggy;
    if (S) { S.walks = (S.walks || 0) + 1; S.last = g.clock?.day ?? 1; }
    g.events.emit('iggy', { what: 'home' });
    this.jobs.finish(this.def.pay, V(21.3, 1.0, 3.0), { silent: this.quest });
  }

  dispose() {
    const g = this.game;
    this.offTrash?.();
    this.leash?.dispose(); this.leash = null;
    if (this.poop) { g.interaction.remove(this.poop); this.poop.parent?.remove(this.poop); }
    g.interaction.remove(this.hit);
    this.hit.removeFromParent();
    this.gum?.removeFromParent();
    if (this.bike) { this.bike.h.root.removeFromParent(); this.bike = null; }
    for (let i = 0; i < g.held.slots.length; i++) { const s = g.held.slots[i]; if (s?.kind === 'tool' && ['iggy_leash', 'poop_bags'].includes(s.data.id) && s.data.job === 'iggy') g.held.consume(i); }
    const pochi = this.pochi;
    if (pochi) this.jobs.leaveBehind(pochi.pos, () => pochi.dispose(), 10);
    this.pochi = null;
    // Iggy goes back on his step (given back to the porch)
    const d = this.dog;
    d.lookAt = null; d.pos.copy(IGGY.porch); d.heading = 0; d.pose = 'sit';
    if (this.porch) this.porch.give(d); else d.dispose();
    this.stage = 'done';
  }
}
