// Lunch deliveries for Ramen Yamada. At lunchtime (11:00-14:00), once you've been in for a bowl, the master hands you
// the okamochi (the aluminium delivery box with the sliding front) and two or three orders for the neighbours. Carry it
// in both hands: running, bumping into things and sharp turns slosh the soup (the box tilts and sways in your hands and
// broth splashes out of the seams as pixel splashes); the noodles go cold as you dawdle (the steam off the vent thins
// out and stops). Ring each bell: they come out, you slide the front up and hand the bowl over; how hot it is and how
// much is left in it decides the tip. Then take the okamochi back to the master. The first run is his side quest
// ('ramen_run'); after it, a lunchtime job for ¥600 a run plus tips. At the door (the talk two-shot) your stand-in
// carries the box in front of them, and the neighbour reaches over for the bowl.
//   new RamenRun(game, jobs, def)   installDelivery(game)   RAMEN_QUEST   dressOkamochi(holder, bowls)
import * as THREE from 'three';
import { audio } from '../../core/audio.js';
import { HOUSES, RES } from '../../npc/doors.js';
import { propMesh } from '../../world/props.js';
import { holdIn } from '../../npc/streetProps.js';
import { formatYen } from '../../core/util.js';
import { GESTURES, EXTRA_POSES } from '../../people/gestures.js';
import { PixFX } from '../../gfx/pixfx.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const sfx = (n, o) => { try { audio.play(n, o); } catch { /* audio not ready */ } };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const FRONT = V(13.9, 0, 18.4); // Ramen Yamada's front door
const BROTH = [0xc8964e, 0xb07a38, 0xd8ae6a];
const COOL = 170; // seconds from the pot to cold
const SLOSH = { K: 30, C: 2.2, G: 0.28, edge: 0.14 };

// both hands on the sides of the okamochi, carried in front (like 'carry', without the cardboard box)
GESTURES.carry_oka ||= { dur: Infinity };
EXTRA_POSES.carry_oka ||= (t, h, g) => {
  const k = h.P.H / 1.72, C = h.boxPos, y = C[1] - 0.04 * k;
  g.R = { t: [-0.192 * k, y, C[2]], p: [-1, -1, -0.2], hand: [0, -1.57, 0] };
  g.L = { t: [0.192 * k, y, C[2]], p: [1, -1, -0.2], hand: [0, 1.57, 0] };
  g.spine[0] = -0.06;
};

/** The okamochi's sliding front (its own model) and the wrapped bowls on the shelves inside, added to a holder whose
 *  first child is the box (origin at its bottom centre). */
export function dressOkamochi(holder, bowls = 3) {
  const body = holder.children[0];
  if (!body || holder.userData.lid) return;
  const lid = propMesh('okamochi_lid', { fallbackSize: [0.3, 0.2, 0.02], fallbackColor: 0xb4b8bc });
  // the front sits in its grooves (the body's origin is its bottom centre; the lid's too)
  lid.position.copy(body.position).add(V(0, 0.028, 0.113));
  lid.userData.y0 = lid.position.y; lid.userData.rise = 0.155;
  holder.add(lid);
  holder.userData.lid = lid;
  const list = [];
  for (let i = 0; i < 3; i++) {
    const b = propMesh('rm_bowl_shoyu', { fallbackSize: [0.15, 0.07, 0.15] });
    const bb = new THREE.Box3().setFromObject(b), s = 0.15 / Math.max(0.01, bb.max.x - bb.min.x);
    b.scale.setScalar(s);
    b.position.copy(body.position).add(V(i === 2 ? 0 : (i ? 0.075 : -0.075), i === 2 ? 0.198 : 0.013, 0.0));
    b.visible = i < bowls;
    holder.add(b);
    list.push(b);
  }
  holder.userData.bowls = list;
}
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3();
const STEAM_SEQ = [0, 1, 2, 3, 4, 5], BEAD_SEQ = [0, 0, 1];

// what each neighbour says when the bowl comes out (hand-over), then by how it arrived: hot and full / fine / cold or slopped
const LINES = {
  tanaka: { name: 'Mrs. Tanaka', hand: ['Oh, the ramen! Lovely. Kenta\'s coming over for lunch.'],
    good: ['Still steaming! Here, dear, something for your legs.'], ok: ['Thank you, dear. Here.'], bad: ['Oh... it\'s gone a bit cold, hasn\'t it. Never mind, I\'ll warm it up.'] },
  mori: { name: 'Mr. Mori', shout: true, hand: ['EH? RAMEN? I DIDN\'T ORDER... OH. I DID. MIDDAY. YES.'],
    good: ['HOT! GOOD! HERE. DON\'T TELL MY WIFE.'], ok: ['THANK YOU! HERE!'], bad: ['IT\'S COLD! ...I\'LL EAT IT ANYWAY. I\'M NOT FUSSY.'] },
  kimura: { name: 'Mrs. Kimura', hand: ['Oh, perfect timing. The kids are starving.'],
    good: ['Still hot! Keep the change.'], ok: ['Thanks! Here you go.'], bad: ['The soup\'s all over the wrap. I\'ll tell Yamada-san to seal them tighter.'] },
  watanabe: { name: 'Mrs. Watanabe', hand: ['(whispering) Oh, thank goodness. I haven\'t eaten since yesterday.'],
    good: ['(whispering) It\'s perfect. Here, take this.'], ok: ['(whispering) Thank you.'], bad: ['(whispering) It\'s cold... It\'s fine. I\'m too tired to care.'] },
  suzuki: { name: 'Mr. Suzuki', hand: ['Ah. Yamada\'s. My wife\'s out, so...'],
    good: ['Still hot. Thanks. Here.'], ok: ['Thanks.'], bad: ['...It\'s cold. Tell him, would you.'] },
  ota: { name: 'Mrs. Ota', stingy: true, hand: ['About time. I rang at half past eleven.'],
    good: ['Hmph. Hot, at least. Here.'], ok: ['Hmph.'], bad: ['Cold. And slopped all over. I\'m ringing Yamada.'] },
};

export const RAMEN_QUEST = {
  id: 'ramen_run', title: 'Lunch run', giver: 'ramen_master', giverName: 'Mr. Yamada', color: '#f0a040',
  steps: [
    { text: (g, q) => `Deliver the lunch orders (${q.data.n || 0}/${q.data.of || 3})`, sub: (g, q) => (q.data.left ? `${q.data.left}. Ring their bells` : 'Ring their bells'), check: (g, q) => (q.data.n || 0) >= (q.data.of || 3) },
    { text: 'Take the okamochi back to Ramen Yamada', sub: 'The master is waiting', check: (g, q) => !!q.data.back },
  ],
  reward: { money: 1500, text: 'Lunch deliveries: ¥600 a run, plus tips' },
};

export class RamenRun {
  constructor(game, jobs, def) {
    this.game = game;
    this.jobs = jobs;
    this.def = def;
    this.stage = 'out'; // out -> back -> done
    this.heat = 1; this.spill = 0; this.tips = 0; this.done = [];
    this.quest = !!game.sideQuests?.isActive('ramen_run');
    // two or three orders, from neighbours who are home right now
    const home = Object.keys(LINES).filter((id) => RES[id] && HOUSES.some((h) => h.res === id) && !game.residents?.away?.(id) && !game.doors?.residents?.[id]?.present);
    const want = ['tanaka', 'mori', 'kimura', 'watanabe', 'suzuki', 'ota'].filter((id) => home.includes(id));
    this.stops = (want.length >= 3 ? want.slice(0, 3) : want.length ? want : ['tanaka', 'mori']).slice(0, this.quest ? 3 : 2 + (Math.random() < 0.5 ? 1 : 0));
    this.sl = { p: 0, pv: 0, r: 0, rv: 0, f: 0, s: 0, yaw: null, yr: 0, x: null, z: null, steamT: 0, splashT: 0, step: 0 };
  }

  start() {
    const g = this.game;
    g.held.giveTool('okamochi', { job: 'ramen', bowls: this.stops.length });
    this.syncQuest();
    g.events.emit('ramenRun', { what: 'start', stops: this.stops });
  }

  get box() { const it = this.game.held.slots.find((s) => s?.kind === 'tool' && s.data.id === 'okamochi'); return it || null; }
  left() { return this.stops.filter((id) => !this.done.includes(id)); }
  wants(id) { return this.stage === 'out' && this.stops.includes(id) && !this.done.includes(id); }

  syncQuest() {
    const Q = this.game.sideQuests, q = Q?.s.active.ramen_run;
    if (!q || !this.quest) return;
    q.data.n = this.done.length; q.data.of = this.stops.length;
    q.data.left = this.left().map((id) => LINES[id].name).join(', ');
    Q.refresh();
  }

  heatWord() { const h = this.heat; return h > 0.75 ? 'piping hot' : h > 0.5 ? 'hot' : h > 0.25 ? 'warm' : 'going cold'; }

  goal() {
    if (this.stage === 'back') return { id: 'ramen:back', icon: 'okamochi', text: 'Take the okamochi back to Ramen Yamada', sub: `${formatYen(this.tips)} in tips so far`, at: () => FRONT.clone().setY(1.6) };
    const L = this.left(), H = HOUSES.find((h) => h.res === L[0]);
    return {
      id: 'ramen:out:' + L.length, icon: 'okamochi', text: `Deliver the ramen (${this.done.length}/${this.stops.length})`,
      sub: `${L.map((id) => LINES[id].name).join(', ')} · soup ${Math.round((1 - this.spill) * 100)}% · ${this.heatWord()}`,
      at: H ? () => V(H.bell[0], 1.3, H.bell[1]) : null,
    };
  }

  toolHint(it) {
    if (it.data.id !== 'okamochi') return null;
    return { key: '', text: `Okamochi: ${this.left().length || 'no'} bowl${this.left().length === 1 ? '' : 's'}`, sub: this.stage === 'back' ? 'Back to Ramen Yamada' : `Keep it level · soup ${Math.round((1 - this.spill) * 100)}% · ${this.heatWord()}` };
  }

  /** The delivery script for a neighbour at their door (their own chat is wrapped by installDelivery). */
  script(id, n) {
    const Lx = LINES[id], g = this.game;
    const say = (t) => (Lx.shout ? { say: t, style: 'shout' } : t);
    let tier = 'ok', tip = 0;
    return { start: [
      { do: () => this.showBox() },
      say(pick(Lx.hand)),
      { do: async () => { await this.handOver(id, n); const r = this.rate(id); tier = r.tier; tip = r.tip; } },
      () => (Lx.shout ? pick(Lx[tier]).toUpperCase() : pick(Lx[tier])),
      { do: () => this.paid(id, tip, n) },
      { do: () => this.hideBox() },
    ] };
  }

  /** At the door (the talk two-shot) your stand-in carries the okamochi in front, with the bowls still in it. */
  showBox() {
    const g = this.game, me = g.talk?.session?.me?.h, bone = me?.b?.box?.parent;
    if (!bone || this.avBox) return;
    const k = me.P.H / 1.72, C = me.boxPos, holder = new THREE.Group();
    holder.add(propMesh('okamochi', { fallbackSize: [0.34, 0.49, 0.25], fallbackColor: 0xb4b8bc }));
    dressOkamochi(holder, this.left().length);
    holder.scale.setScalar(k);
    holder.position.set(C[0], C[1] - 0.33 * k, C[2]); // the hands about halfway up its sides
    bone.add(holder);
    me.gesture('carry_oka');
    this.avBox = { holder, me };
  }

  hideBox() {
    const a = this.avBox;
    if (!a) return;
    a.holder.removeFromParent();
    a.me.clearGesture?.();
    this.avBox = null;
  }

  rate(id) {
    const q = this.heat * 0.6 + (1 - this.spill) * 0.4 - (this.spill > 0.35 ? 0.3 : 0);
    let tier = q > 0.62 ? 'good' : q > 0.42 ? 'ok' : 'bad';
    let tip = tier === 'good' ? (q > 0.8 ? 300 : 200) : tier === 'ok' ? 100 : 0;
    if (LINES[id].stingy) tip = Math.min(tip, 100);
    return { tier, tip };
  }

  paid(id, tip, n) {
    const g = this.game;
    this.done.push(id);
    if (tip > 0) {
      g.addMoney(tip, false, `Tip: ${LINES[id].name}`);
      this.tips += tip;
      sfx('coinClink', { vol: 0.5 });
      g.news(`${LINES[id].name} tipped you`, `+${formatYen(tip)}`, 3000);
    }
    const it = this.box;
    if (it) { const nb = it.data.bowls = this.left().length; (it.obj.userData.bowls || []).forEach((b, i) => { b.visible = i < nb; }); }
    if (!this.left().length) { this.stage = 'back'; g.news('All delivered', 'Take the okamochi back to Ramen Yamada', 4000); }
    this.syncQuest();
    g.events.emit('ramenRun', { what: 'delivered', id, tip, left: this.left().length });
    void n;
  }

  /** Slide the front up, the bowl comes out in your free hand and over to them, the front goes back down. */
  handOver(id, n) {
    const g = this.game, it = this.box;
    return new Promise((done) => {
      const obj = this.avBox?.holder || (it?.obj?.visible && g.held.item === it ? it.obj : null);
      if (!obj) { this.giveTo(n, null); done(); return; }
      const lid = obj.userData.lid, bowls = obj.userData.bowls || [];
      const inside = bowls.find((b) => b.visible);
      sfx('windowSlide', { vol: 0.5 });
      let t = 0;
      const bowl = propMesh('rm_bowl_shoyu', { fallbackSize: [0.17, 0.08, 0.17] });
      bowl.scale.setScalar(1);
      const from = V(), to = V();
      this.handing = { t: 0, bowl, n };
      const tick = (dt) => {
        t += dt;
        if (lid) lid.position.y = lid.userData.y0 + lid.userData.rise * clamp(t < 1.6 ? t / 0.35 : 1 - (t - 1.6) / 0.35, 0, 1);
        if (t > 0.4 && !bowl.parent) {
          if (inside) { inside.getWorldPosition(from); inside.visible = false; } else obj.getWorldPosition(from);
          bowl.position.copy(from); g.scene.add(bowl);
          n.gesture?.('insert'); // they reach over for it
          if (!this.avBox) g.fp?.play?.('okaGive', 1.25, { bowl });
        }
        if (bowl.parent === g.scene) {
          const u = clamp((t - 0.4) / 0.9, 0, 1), e = u * u * (3 - 2 * u);
          n.h.b.handR.getWorldPosition(to).add(_v.set(0, 0.02, 0));
          bowl.position.lerpVectors(from, to, e); bowl.position.y += Math.sin(u * Math.PI) * 0.06;
          if (u >= 1) this.giveTo(n, bowl);
        }
        if (t >= 2.0) { if (lid) lid.position.y = lid.userData.y0; sfx('windowSlide', { vol: 0.4 }); this.handing = null; done(); return false; }
        return true;
      };
      this.ticks = (this.ticks || []).concat(tick);
    });
  }

  /** They hold the bowl (and take it in with them; it's gone once they're back inside). */
  giveTo(n, bowl) {
    const g = this.game;
    if (!bowl) bowl = propMesh('rm_bowl_shoyu', { fallbackSize: [0.17, 0.08, 0.17] });
    bowl.removeFromParent();
    bowl.position.set(0, 0, 0); bowl.rotation.set(0, 0, 0);
    n.gesture?.('hold_can');
    holdIn(n.h, bowl, 'R', [0, -0.05, 0.06]);
    sfx('tap', { vol: 0.4 });
    const gone = () => { if (n.present && n.activity === 'door') { g.tweens.wait(1, gone); return; } bowl.removeFromParent(); n.clearGesture?.(); };
    g.tweens.wait(6, gone);
  }

  /** Back at the shop: the master takes the box and pays. */
  finish() {
    const g = this.game;
    for (let i = 0; i < g.held.slots.length; i++) { const s = g.held.slots[i]; if (s?.kind === 'tool' && s.data.id === 'okamochi') g.held.consume(i); }
    const Q = g.sideQuests, q = Q?.s.active.ramen_run;
    if (q) { q.data.back = true; Q.refresh(); }
    const S = g.state.ramen;
    if (S) { S.runs = (S.runs || 0) + 1; S.runTips = (S.runTips || 0) + this.tips; }
    this.stage = 'done';
    g.events.emit('ramenRun', { what: 'back', tips: this.tips });
    this.jobs.finish(this.def.pay, null, { silent: this.quest });
  }

  // ------------------------------------------------------------------ per frame: heat, the slosh, steam and splashes
  update(dt) {
    const g = this.game;
    if (this.ticks?.length) this.ticks = this.ticks.filter((f) => f(dt) !== false);
    this.vfx?.update(dt);
    if (this.avBox && !g.talk?.active) this.hideBox();
    if (this.stage === 'done') return;
    if (this.stage === 'out') this.heat = Math.max(0, this.heat - dt / COOL);
    const it = this.box, H = g.held;
    const inHand = it && H.item === it && it.obj.visible;
    this.slosh(dt, inHand);
    if (!inHand || this.stage !== 'out') return;
    const S = this.sl, obj = it.obj;
    // steam off the vents and the lid's top gap: fewer, smaller, shorter wisps as it cools, none once it's cold. On the
    // viewmodel layer with the box (world sprites are drawn under it); walking, it trails back towards you.
    S.steamT -= dt;
    const fx = this.vmFx();
    if (S.steamT <= 0 && this.heat > 0.12 && fx) {
      S.steamT = 0.42 - this.heat * 0.32;
      // (the lid's gap: its right half, clear of your wrist on the handle and your hand on the top)
      const k = Math.random(), vent = k < 0.4;
      this.boxPoint(obj, vent ? (k < 0.2 ? -0.01 : 1.01) : 0.58 + Math.random() * 0.34, vent ? 0.66 : 0.76, vent ? 0.45 + Math.random() * 0.3 : 0.97, _v);
      fx.emit({ sprite: 'steam_hd', pos: _v, vx: (Math.random() - 0.5) * 0.03, vy: 0.05 + this.heat * 0.08, vz: Math.max(0, S.f) * 0.2, drag: 0.6,
        gravity: -0.02, color: 0xffffff, life: 0.6 + this.heat * 0.8, size: 0.04 + this.heat * 0.035, seq: STEAM_SEQ, fade: 0.3 });
    }
  }

  /** The soup as two damped pendulums (pitch, roll), kicked by your changes of speed, turning and bumping. */
  slosh(dt, on) {
    const g = this.game, P = g.player, S = this.sl;
    if (!(dt > 0)) return;
    const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
    const f = -(P.vel.x * sy + P.vel.z * cy), s = P.vel.x * cy - P.vel.z * sy, sp = Math.hypot(P.vel.x, P.vel.z);
    const yr = S.yaw === null ? 0 : Math.atan2(Math.sin(P.yaw - S.yaw), Math.cos(P.yaw - S.yaw)) / dt;
    // bumping into something: you meant to move, you didn't
    const moved = S.x === null ? sp * dt : Math.hypot(P.pos.x - S.x, P.pos.z - S.z);
    const bump = on && sp > 1.3 && moved < sp * dt * 0.35;
    if (on) {
      S.pv -= SLOSH.G * (f - S.f) + (bump ? 0.6 : 0);
      S.rv -= SLOSH.G * (s - S.s) + 0.03 * (yr - S.yr);
      // running: every footfall jolts it
      if (sp > 3.0) { S.step += sp * dt; if (S.step > 0.78) { S.step = 0; S.pv += (Math.random() - 0.5) * 0.9; S.rv += (Math.random() - 0.5) * 0.7; } }
    }
    S.f = f; S.s = s; S.yaw = P.yaw; S.yr = yr; S.x = P.pos.x; S.z = P.pos.z;
    S.pv += (-SLOSH.K * S.p - SLOSH.C * S.pv) * dt; S.p += S.pv * dt;
    S.rv += (-SLOSH.K * S.r - SLOSH.C * S.rv) * dt; S.r += S.rv * dt;
    S.p = clamp(S.p, -0.5, 0.5); S.r = clamp(S.r, -0.5, 0.5);
    if (!on || this.stage !== 'out') return;
    const ex = Math.max(Math.abs(S.p), Math.abs(S.r)) - SLOSH.edge;
    if (bump) this.spill = Math.min(1, this.spill + 0.03);
    if (ex > 0 || bump) {
      this.spill = Math.min(1, this.spill + Math.max(0, ex) * 0.7 * dt);
      S.splashT -= dt;
      if (S.splashT <= 0) {
        S.splashT = 0.14;
        // over the lip of the body (its top is 0.75 up, under the handle) on the side it tipped to
        // (front and back: out by a corner, where the lid's gap is; the middle is under your wrist anyway)
        const side = Math.abs(S.r) > Math.abs(S.p) ? Math.sign(S.r) : 0, r = Math.random() * 0.4 - 0.2;
        const u = side ? (side > 0 ? 1 : 0) : (Math.random() < 0.5 ? 0.14 : 0.86) + r * 0.3;
        this.boxPoint(this.box.obj, u, 0.76, side ? 0.5 + r : (S.p < 0 ? 1 : 0), _v);
        this.splash(_v, pick(BROTH));
        if (Math.random() < 0.4) sfx('splash', { vol: 0.25 });
      }
    }
  }

  /** A point on the carried box in the held anchor's space, as fractions (u, v, w) of its bounds (FPBody's item frame). */
  boxPoint(obj, u, v, w, out) {
    const fp = this.game.fp;
    if (!fp?.frame) return out.copy(obj.position);
    fp.frame(obj);
    return fp.ip(u, v, w, out);
  }

  /** The run's own sprite layer for steam and splashes: it rides the viewmodel pass with the box (world sprites are
   * drawn under the held box, so they vanished behind it). Positions are in the held anchor's space. */
  vmFx() {
    const g = this.game;
    if (!this.vfx && g.held?.anchor) this.vfx = new PixFX(g.held.anchor, { max: 64 });
    return this.vfx;
  }

  /** Broth slopping over the lip at `at` (anchor space): a pixel crown and a few drops. */
  splash(at, color) {
    const fx = this.vmFx();
    if (!fx) return;
    fx.emit({ sprite: 'splash_hd', pos: at, color, life: 0.32, size: 0.07, fade: 0.25, flip: true });
    for (let k = 0; k < 4; k++) {
      const a = Math.random() * Math.PI * 2, sp = 0.12 + Math.random() * 0.2;
      fx.emit({ sprite: 'bead_hd', x: at.x, y: at.y + 0.005, z: at.z, vx: Math.cos(a) * sp, vy: 0.35 + Math.random() * 0.4, vz: Math.sin(a) * sp,
        gravity: 9.81, color, life: 0.3 + Math.random() * 0.2, size: 0.008, seq: BEAD_SEQ, fade: 0.2 });
    }
  }

  /** The in-hand tilt (called after Held has placed it): the box tips with the soup and sways back. */
  tilt(obj, pose) {
    const S = this.sl;
    _q.setFromEuler(_e.set(S.p * 0.8, 0, -S.r * 0.8));
    obj.quaternion.setFromEuler(pose.rot).premultiply(_q);
    const piv = _p.set(0, 0.17, 0).applyEuler(pose.rot).add(pose.pos);
    obj.position.copy(pose.pos).sub(piv).applyQuaternion(_q).add(piv);
  }

  dispose() {
    const g = this.game;
    for (let i = 0; i < g.held.slots.length; i++) { const s = g.held.slots[i]; if (s?.kind === 'tool' && s.data.id === 'okamochi' && this.stage !== 'done') g.held.consume(i); }
    if (this.handing) { this.handing.bowl.removeFromParent(); this.handing = null; }
    this.hideBox();
    this.ticks = [];
    if (this.vfx) { this.vfx.points.removeFromParent(); this.vfx.points.geometry.dispose(); this.vfx.mat.dispose(); this.vfx = null; }
  }
}

// ------------------------------------------------------------------ the hooks: the master's offer, the neighbours' doors
/** Wire the run into Ramen Yamada (the master) and the neighbours' door chats. Call once places exist. */
export function installDelivery(game) {
  const g = game, R = g.places?.ramen;
  const run = () => (g.life?.jobs?.active instanceof RamenRun ? g.life.jobs.active : null);
  // the neighbours: holding the okamochi, the ones with an order get it instead of a chat
  for (const id of Object.keys(LINES)) {
    const Rs = RES[id];
    if (!Rs || Rs._ramen) continue;
    Rs._ramen = true;
    const chat = Rs.chat;
    Rs.chat = (L, n, f) => { const r = run(); return r && r.wants(id) && g.held.has('okamochi') ? r.script(id, n) : chat(L, n, f); };
  }
  if (!R) return;
  const S = R.s;
  const lunch = () => { const h = g.clock?.hours ?? 12; return h >= 11 && h < 14; };
  const offer = () => !!g.life?.jobs && !g.life.jobs.active && (S.bowls >= 1 || S.visits >= 2) && lunch() && !R.washing
    && (g.sideQuests?.isDone('ramen_run') ? g.life.jobs.available('ramen') : !g.sideQuests?.isActive('ramen_run'));
  const talk = R.talkMaster.bind(R);
  R.talkMaster = () => {
    const r = run();
    if (g.talk?.active || R.washing) return;
    if (r && r.stage === 'back' && g.held.has('okamochi')) {
      g.talk.start(R.who, async (t) => {
        await t.say('Hn. Let\'s see it.');
        const q = r.heat * 0.6 + (1 - r.spill) * 0.4;
        await t.say(q > 0.7 ? 'Nobody rang to complain. That\'s a first, with a new one.' : q > 0.45 ? 'Somebody rang. Said it was lukewarm. Hn.' : 'Three phone calls. You ran with it, didn\'t you.');
        await t.say(r.quest ? 'Here. Lunchtime, tomorrow, if you want it again. Six hundred a run, and you keep the tips.' : 'Six hundred. Same time tomorrow.');
        r.finish();
      }, { name: 'Master', id: 'ramen_master', color: '#f0a040' });
      return;
    }
    if (r) { g.talk.start(R.who, async (t) => { await t.say(r.stage === 'back' ? 'Where\'s my okamochi?' : 'Why are you still here? Those noodles are getting soft.'); }, { name: 'Master', id: 'ramen_master', color: '#f0a040' }); return; }
    if (!offer()) { talk(); return; }
    g.talk.start(R.who, async (t) => {
      const first = !g.sideQuests?.isDone('ramen_run');
      if (first) {
        await t.say('Oi. You. Got legs? My delivery boy quit on me this morning.');
        await t.say('Lunch orders for the lane, in the okamochi. Don\'t run with it, don\'t swing it, and don\'t stop to chat.');
        await t.say('Cold noodles come back to me as phone calls.');
      } else await t.say(pick(['Lunch orders. Same deal as before.', 'Oi. Orders. You in?']));
      const i = await t.choose([first ? 'I\'ll take them.' : 'I\'m in.', 'Not now.', 'What\'s in it for me?']);
      let go = i === 0;
      if (i === 2) {
        await t.say('Six hundred a run. They tip if it\'s hot. Mrs. Ota doesn\'t tip.');
        go = (await t.choose(['Fine, I\'ll do it.', 'Not now.'])) === 0;
      }
      if (!go) { await t.say('Hn.'); return; }
      if (!g.held.canTake()) { await t.say('Two hands. Put that down first.'); return; }
      if (first) g.sideQuests?.start('ramen_run');
      g.life.jobs.take('ramen');
      await t.say(pick(['Go. Go!', 'Hot noodles wait for nobody.']));
    }, { name: 'Master', id: 'ramen_master', color: '#f0a040' });
  };
  // coming in at lunchtime with the offer open, he calls you over (once a day)
  const enter = R.onEnter.bind(R);
  R.onEnter = () => {
    enter();
    const day = g.clock?.day ?? 1;
    if (offer() && S.calledDay !== day) { S.calledDay = day; g.tweens.wait(2.6, () => R.shout('Oi. You. Come here a second.')); }
  };
}
