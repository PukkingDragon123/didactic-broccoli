// Side quests, round 1: Iggy's walk (Mr. Okubo's Boston terrier, src/life/jobs/iggy.js, src/npc/okubo.js) and the
// lunch deliveries for Ramen Yamada (src/places/ramen/delivery.js). This wires them in:
//   - Mr. Okubo joins the lane's cast (his routine, chats, the quest; the bell of Sakura Heights 103);
//   - the tools: coffee gum (sold by Mikawa-ya's till, five sticks a pack), Iggy's leash, the okamochi (carried in
//     both hands: a fist on the top handle, the other hand under it; it tilts and sways with the soup, its front
//     slides up at the door);
//   - Iggy on his step by 103's door when he's not out (game.iggy: click him for his walk);
//   - the park's litter bins take a tied poop bag;
//   - the first-person bits: the scoop (crouch, the bag over the free hand, grab, lift, turn it inside out, tie it),
//     holding the gum out to him, taking a bowl out of the okamochi and handing it over.
// Saved: game.state.iggy = { walks, gum, last }. Debug: dbg.side.iggy(stage) / .ramen() / .state()
import * as THREE from 'three';
import { Game } from '../game/Game.js';
import { ensureState } from '../game/stateExt.js';
import { audio, SOUNDS } from '../core/audio.js';
import { ROSTER } from '../npc/roster.js';
import { HOUSES } from '../npc/doors.js';
import { OKUBO } from '../npc/okubo.js';
import { TOOLS } from '../data/tools.js';
import { POSES } from '../game/Held.js';
import { GRIP_AS } from '../life/tools.js';
import { SUPPLIES, SUPPLY_BY_ID } from '../data/supplies.js';
import { defineIcon } from '../gfx/icons.js';
import { propMesh } from '../world/props.js';
import { WalkDog, Leash } from '../life/jobs/walkKit.js';
import { IGGY, IggyWalk } from '../life/jobs/iggy.js';
import { RAMEN_QUEST, RamenRun, installDelivery, dressOkamochi } from '../places/ramen/delivery.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const win = (k, a, b) => smooth((k - a) / (b - a));
const sfx = (n, o) => { try { audio.play(n, o); } catch { /* audio not ready */ } };

// ------------------------------------------------------------------ registrations (at import, before the lane is built)
if (!ROSTER.some((d) => d.id === OKUBO.id)) ROSTER.push(OKUBO);
if (!HOUSES.some((h) => h.id === 'heights103')) HOUSES.push({ id: 'heights103', family: 'Sakura Heights 103', bell: [21.28, 2.5], door: [21.7, 2.4], npc: 'okubo', out: null });

Object.assign(TOOLS, {
  coffee_gum: { name: 'Coffee Gum', icon: 'coffee_gum', prop: 'coffee_gum_pack', desc: 'Five sticks of coffee chewing gum. The old sugar kind. Iggy will do anything for it.', hand: 0.075 },
  iggy_leash: { name: "Iggy's Leash", icon: 'leash', prop: 'leash_handle', desc: 'He leads. You follow.', hand: 0.11, pose: 'bag', keep: true },
  okamochi: { name: 'Okamochi', icon: 'okamochi', prop: 'okamochi', desc: "Ramen Yamada's delivery box. Keep it level.", hand: 0.4, pose: 'okamochi', keep: true },
});
// carried low in front in both hands, front towards you (the bowls come out of it on your side)
POSES.okamochi = { pos: new THREE.Vector3(0.1, -0.28, -0.6), rot: new THREE.Euler(0.42, 0.3, 0) };
GRIP_AS.iggy_leash = { tool: 'trash_bag' };
if (!SUPPLY_BY_ID.coffee_gum) {
  const s = { id: 'coffee_gum', tool: 'coffee_gum', name: 'Coffee Gum', price: 60, desc: 'Coffee chewing gum, five sticks. Sugar, not sugar-free.', uses: 5 };
  SUPPLIES.push(s); SUPPLY_BY_ID.coffee_gum = s;
}
if (!SOUNDS.growl) SOUNDS.growl = (a, t, o) => {
  a.tone(o, t, { wave: a.pulse(0.25), f: 150, f2: 118, dur: 0.5, vol: 0.06 });
  a.burst(o, t, { dur: 0.48, vol: 0.05, type: 'bandpass', f: 320, q: 2.2 });
};

// icons (24 x 24 pixel art; the hotbar spins the real model, these are the objective card's and the fallback)
function icon(name, rows, legend) { defineIcon(name, { rows, legend }); }
{
  const g = Array.from({ length: 24 }, () => Array(24).fill('.'));
  const px = (x, y, c) => { if (x >= 0 && y >= 0 && x < 24 && y < 24) g[y][x] = c; };
  const rect = (x, y, w, h, c) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) px(i, j, c); };
  // the coffee gum: a slim brown pack on a slant, a cream band, one stick pulled half out in its foil
  for (let i = 0; i < 17; i++) { const x = 3 + i, y = 14 - Math.floor(i * 0.42); rect(x, y, 1, 7, i === 0 || i === 16 ? 'K' : 'B'); px(x, y, 'K'); px(x, y + 6, 'K'); px(x, y + 1, i > 1 && i < 15 ? 'L' : 'B'); px(x, y + 5, 'b'); if (i > 4 && i < 11) { px(x, y + 3, 'C'); px(x, y + 2, 'C'); px(x, y + 4, 'c'); } }
  for (let i = 0; i < 7; i++) { const x = 15 + i, y = 6 - Math.floor(i * 0.42); rect(x, y, 1, 4, 'S'); px(x, y, 'K'); px(x, y + 3, 'K'); px(x, y + 1, 'W'); }
  px(21, 3, 'K'); px(21, 4, 'K'); px(21, 5, 'K');
  icon('coffee_gum', g.map((r) => r.join('')), { K: '#2a1a12', B: '#7a4a2a', L: '#a06a3c', b: '#4e2e1a', C: '#efe2c4', c: '#c8b48e', S: '#b8b8b0', W: '#eeeee6' });
}
{
  const g = Array.from({ length: 24 }, () => Array(24).fill('.'));
  const px = (x, y, c) => { if (x >= 0 && y >= 0 && x < 24 && y < 24) g[y][x] = c; };
  const rect = (x, y, w, h, c) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) px(i, j, c); };
  // the okamochi: an aluminium box, the sliding front with its finger slot, the handle on its post
  rect(4, 7, 16, 15, 'A'); rect(4, 7, 16, 1, 'H'); rect(4, 21, 16, 1, 'D'); rect(4, 7, 1, 15, 'H'); rect(19, 7, 1, 15, 'D');
  rect(6, 9, 12, 11, 'M'); rect(6, 9, 12, 1, 'H'); rect(9, 11, 6, 1, 'D'); rect(9, 12, 6, 1, 'H');
  for (let y = 14; y < 20; y += 2) rect(7, y, 10, 1, 'a');
  rect(11, 3, 2, 4, 'D'); rect(7, 2, 10, 2, 'A'); rect(7, 2, 10, 1, 'H');
  for (let x = 3; x <= 20; x++) { px(x, 6, x === 3 || x === 20 ? '.' : 'K'); px(x, 22, x === 3 || x === 20 ? '.' : 'K'); }
  for (let y = 7; y < 22; y++) { px(3, y, 'K'); px(20, y, 'K'); }
  for (let x = 6; x <= 17; x++) px(x, 1, 'K'); px(6, 2, 'K'); px(17, 2, 'K'); px(6, 3, 'K'); px(17, 3, 'K'); px(10, 4, 'K'); px(13, 4, 'K'); px(10, 5, 'K'); px(13, 5, 'K');
  icon('okamochi', g.map((r) => r.join('')), { K: '#22262a', A: '#b4b8bc', H: '#e2e4e2', D: '#7a7e82', M: '#a4a8ac', a: '#8e9296' });
}

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const F_FIST = [0.9, 0, 0.72, 0.5, 0, 0], F_SIDE = [0.3, 0.3, 0.25, 0.15, 0, 0.35], F_KNOT = [0.75, 0.2, 0.9, 0.3, 0, 0.6], F_BOWL = [0.3, 0.35, 0.2, 0.12, 0, 0.4], _F = [0, 0, 0, 0, 0, 0];
const EXT6 = { ext: 0.6 }, EXT7 = { ext: 0.7 }, _A = new THREE.Vector3(), _B = new THREE.Vector3(), _C = new THREE.Vector3();

export function install(game) {
  const g = game;
  if (g.visiting) return;
  ensureState(g, 'iggy', { walks: 0, gum: 0, last: 0 });
  g.sideQuests?.define(RAMEN_QUEST);
  hookHands(g);
  Game.late.push(late); // after the places (Mikawa-ya, Ramen Yamada) exist
}

function late(game) {
  const g = game;
  if (g.visiting) return;
  stockGum(g);
  try { installDelivery(g); } catch (e) { console.error('sidejobs: delivery', e); }
  parkBins(g);
  g.iggy = new IggyPorch(g);
  Game.updaters.push((gg, dt) => { g.iggy.update(dt); afterHands(g); });
  debug(g);
}

// ------------------------------------------------------------------ Mikawa-ya: coffee gum by the till
function stockGum(g) {
  const M = g.places?.mikawaya;
  if (!M?.addUnit) return;
  const Q = (ry) => new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0));
  for (const [x, y, z, ry] of [[-11.9, 0.962, 17.2, 0.25], [-11.81, 0.962, 17.23, 0.1], [-11.86, 0.976, 17.215, 0.32]]) M.addUnit({ id: 'coffee_gum', prop: 'coffee_gum_pack', kind: 'supply', restock: 30 }, { p: V(x, y, z), q: Q(ry), s: 1 });
}

// ------------------------------------------------------------------ the park's litter bins
function parkBins(g) {
  for (const [x, z] of [[11.98, -11.05], [23.3, -9.6]]) {
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.75, 0.5), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(x, 0.38, z);
    g.scene.add(hit);
    g.interaction.add(hit, {
      reach: 2.4,
      noHighlight: true,
      hint: () => (g.held.holding('poop_bag_full') ? { key: 'LMB', text: 'Bin the poop bag', sub: 'Park litter bin' } : null),
      use: () => {
        const it = g.held.item;
        if (!g.held.holding('poop_bag_full')) return false;
        const data = it.data, to = V(x, 0.62, z);
        g.held.putTo(to, new THREE.Quaternion(), (obj) => {
          obj.parent?.remove(obj);
          sfx('bagRustle', { pos: to, vol: 0.6 });
          g.events.emit('trashOut', { item: data, at: 'park' });
          g.save();
        }, { dur: 0.42, arc: 0.22, scale: 0.8 });
        return false;
      },
    });
  }
}

// ------------------------------------------------------------------ Iggy on his step
class IggyPorch {
  constructor(game) {
    this.game = game;
    this.dog = null; this.lent = false; this.tie = null; this.lookT = 0;
  }
  unlocked() { const g = this.game; return (g.life?.jobs?.s?.done?.dog || 0) >= 1 || g.sideQuests?.isActive('iggy_walk') || g.sideQuests?.isDone('iggy_walk'); }
  out() { const h = this.game.clock?.hours ?? 12; return h >= 8 && h < 18.5; }

  ensure() {
    if (this.dog) return this.dog;
    const g = this.game, d = this.dog = new WalkDog(g, 'iggy');
    d.pos.copy(IGGY.porch); d.heading = 0; d.pose = 'sit'; d.wag = 0.15; d.pant = 0.3;
    this.addHit();
    this.tie = new Leash(g, { kind: 'leather', length: 0.95 });
    return d;
  }
  addHit() {
    const g = this.game;
    const hit = this.hit = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.58), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(0, 0.22, 0.02);
    this.dog.root.add(hit);
    g.interaction.add(hit, { reach: 2.4, noHighlight: true, hint: () => this.hint(), use: () => { this.use(); return false; } });
  }
  removeHit() { if (this.hit) { this.game.interaction.remove(this.hit); this.hit.removeFromParent(); this.hit = null; } }

  /** The job takes him off the step (and gives him back). */
  lend() { const d = this.ensure(); this.lent = true; this.removeHit(); d.root.visible = true; return d; }
  untie() { if (this.tie) this.tie.mesh.visible = false; }
  give(d) {
    this.dog = d; this.lent = false;
    if (!this.hit) this.addHit();
    if (this.tie) this.tie.mesh.visible = true;
  }
  tick(dt, d) { if (this.tie?.mesh.visible) this.tie.update(dt, IGGY.tie, d.collar(_v)); }

  hint() {
    const g = this.game, Q = g.sideQuests, J = g.life?.jobs;
    const free = g.held.slots.filter((s) => !s).length;
    if (Q?.isActive('iggy_walk')) {
      if (Q.stepIndex('iggy_walk') === 0) return { key: '', text: 'Iggy', sub: 'Coffee gum first: Mikawa-ya, by the till' };
      if (J?.active) return { key: '', text: 'Iggy', sub: 'Finish the job you\'re on first' };
      return free >= 2 ? { key: 'LMB', text: 'Take Iggy for his walk', sub: 'Mr. Okubo\'s Boston terrier. He leads' } : { key: '', text: 'Iggy', sub: 'Free up two hands (slots) for his leash and the bags' };
    }
    if (Q?.isDone('iggy_walk')) {
      const h = g.clock?.hours ?? 12;
      if (J && !J.active && J.available('iggy') && h >= 9 && h < 17.5) return free >= 2 ? { key: 'LMB', text: 'Take Iggy for his walk', sub: '¥700 from Mr. Okubo' } : { key: '', text: 'Iggy', sub: 'Free up two hands (slots) for his leash and the bags' };
      return { key: 'LMB', text: 'Pat Iggy', sub: J?.s.last.iggy === (g.clock?.day ?? 1) ? 'He\'s had his walk today' : 'He allows it' };
    }
    return { key: '', text: 'A Boston terrier', sub: 'Tied up by the door of 103. He doesn\'t get up' };
  }

  use() {
    const g = this.game, Q = g.sideQuests, J = g.life?.jobs, d = this.dog;
    const quest = Q?.isActive('iggy_walk') && Q.stepIndex('iggy_walk') >= 1;
    const h = g.clock?.hours ?? 12;
    const daily = Q?.isDone('iggy_walk') && J?.available('iggy') && h >= 9 && h < 17.5;
    if ((quest || daily) && J && !J.active && g.held.slots.filter((s) => !s).length >= 2) {
      if (J.take('iggy')) J.active.useDog?.();
      return;
    }
    if (!Q?.isActive('iggy_walk') && !Q?.isDone('iggy_walk')) { g.monologue?.say(pick(['He gives me a long, flat look.', 'He looks at me like I owe him money.'])); return; }
    d.wag = 0.5;
    sfx('whine', { pos: d.pos, vol: 0.4 });
  }

  update(dt) {
    const g = this.game;
    if (this.lent) return;
    const show = this.unlocked() && this.out();
    if (!show) { if (this.dog?.root.visible) { this.dog.root.visible = false; if (this.tie) this.tie.mesh.visible = false; this.removeHit(); } return; }
    const d = this.ensure();
    if (!d.root.visible) { d.root.visible = true; if (this.tie) this.tie.mesh.visible = true; if (!this.hit) this.addHit(); }
    const pp = g.player.pos, far = Math.hypot(pp.x - d.pos.x, pp.z - d.pos.z);
    if (far > 28) return;
    // he watches you go past, and lies back down
    this.lookT -= dt;
    if (this.lookT <= 0) { this.lookT = 2 + Math.random() * 4; d.lookAt = far < 5 && Math.random() < 0.6 ? V(pp.x, 1.2, pp.z) : null; }
    d.update(dt);
    this.tick(dt, d);
  }
}

// ------------------------------------------------------------------ the hands
function hookHands(g) {
  const fp = g.fp, H = g.held;
  if (!fp || fp._sideHooked) return;
  fp._sideHooked = true;
  // the okamochi: a fist round the handle's grip sleeve, the other hand steadying its left side
  const grip = fp.gripPose.bind(fp);
  fp.gripPose = (obj, kind, data, pose, Hd, W) => {
    if (kind === 'tool' && data?.id === 'okamochi') {
      const R = Hd.h === 1;
      fp.frame(obj);
      // 0.977: the bar's centre in the box + handle bbox (the body's top is at 0.7455)
      if (R) { fp.ip(0.5, 0.977, 0.5, _A); fp.barGrip(Hd, W, _A, fp.idir(1, 0, 0, _B), F_FIST); return 'okamochi'; }
      // the free hand's palm against the left side, near the front, fingers along it and a little down
      fp.ip(0, 0.64, 0.72, _A); _A.x -= 0.003;
      fp.setGrip(Hd, W, _A, fp.idir(1, 0, 0, _B), fp.idir(0, -0.25, -1, _C), F_SIDE, EXT7);
      return 'okamochi';
    }
    // the tied poop bag: pinched by its knot from above, palm down, so it hangs in view under the fingers
    if (kind === 'tool' && data?.id === 'poop_bag_full' && Hd.h === 1) {
      fp.frame(obj);
      fp.ip(0.5, 0.96, 0.5, _A);
      fp.setGrip(Hd, W, _A, fp.idir(-0.3, -1, 0.1, _B), fp.idir(-0.15, -0.2, -1, _C), F_KNOT, { at: fp.PINCH, ext: 0.5 });
      return 'knot';
    }
    return grip(obj, kind, data, pose, Hd, W);
  };
  // the first-person acts: the scoop, holding the gum out, taking a bowl out of the okamochi
  const act = fp.actPose.bind(fp);
  fp.actPose = (a, Hd, W) => (a.name === 'scoop' ? scoopPose(fp, a, Hd, W) : a.name === 'offer' ? offerPose(fp, a, Hd, W) : a.name === 'okaGive' ? okaPose(fp, a, Hd, W) : act(a, Hd, W));
  /** The scoop: dog's business at mesh (world), cb when the bag's tied. */
  fp.scoop = (mesh, cb) => {
    if (!fp.live || !fp.rig?.visible) { cb(); return; }
    const at = mesh.getWorldPosition(V());
    fp.scoopAt = at;
    fp.play('scoop', 3.1, { world: at, mesh, done: () => { if (fp.scoopBag) fp.scoopBag.visible = false; mesh.visible = false; cb(); } });
  };
  /** The gum pack held out to his nose (it: the held slot, at: world). */
  fp.offer = (it, at) => {
    if (!fp.live || !it?.obj?.visible || H.item !== it) return;
    const o = it.obj, from = o.position.clone(), fromQ = o.quaternion.clone();
    fp.play('offer', 1.0, { obj: o, world: at.clone(), from, done: () => { o.position.copy(from); o.quaternion.copy(fromQ); } });
  };
  // the crouch for the scoop: down on your heels, looking at it (the camera is restored by Player.update every frame)
  const lean = fp.leanIn.bind(fp);
  fp.leanIn = (dt, on) => {
    lean(dt, on);
    const want = on && fp.act?.name === 'scoop';
    fp.scoopK = (fp.scoopK || 0) + ((want ? 1 : 0) - (fp.scoopK || 0)) * (1 - Math.exp(-dt * (want ? 4.5 : 3.5)));
    if (fp.scoopK < 1e-3 || !on || !fp.scoopAt) return;
    const k = smooth(fp.scoopK), cam = g.camera, yaw = g.player.yaw;
    cam.position.x -= Math.sin(yaw) * 0.14 * k; cam.position.z -= Math.cos(yaw) * 0.14 * k; cam.position.y -= 0.46 * k;
    const w = fp.scoopAt, dx = w.x - cam.position.x, dz = w.z - cam.position.z, dy = w.y + 0.03 - cam.position.y;
    const look = Math.max(-1.25, Math.atan2(dy, Math.hypot(dx, dz)));
    cam.rotateX((look - g.player.pitch) * k * 0.8);
    cam.updateMatrixWorld();
  };
  // the okamochi tilts and sways with the soup (after Held has put it in its pose)
  const hu = H.update.bind(H);
  H.update = (dt) => {
    hu(dt);
    const it = H.item, run = g.life?.jobs?.active;
    if (it?.kind === 'tool' && it.data.id === 'okamochi' && !H.trans && run instanceof RamenRun && POSES[H.pose]) run.tilt(it.obj, POSES[H.pose]);
  };
  // the okamochi in your hands gets its sliding front and the bowls inside
  const give = H.giveTool.bind(H);
  H.giveTool = (id, extra) => {
    const r = give(id, extra);
    if (r && id === 'okamochi') { const it = H.slots.find((s) => s?.kind === 'tool' && s.data.id === 'okamochi'); if (it) dressOkamochi(it.obj, extra?.bowls ?? 3); }
    return r;
  };
}

/** Scoop: the free (left) hand, a bag over it, down to the mess, grab, back up, inside out, a knot. */
function scoopPose(fp, a, Hd, W) {
  if (Hd.h !== 0) return null;
  const k = a.t / a.dur, B = fp.basePose(Hd), T = fp.tgt, P = fp.tgt2;
  const at = fp.toAnchor(_v.copy(a.world), _v3).add(_v2.set(0, 0.035, 0));
  const d = at.length(), max = 0.6 * fp.bs;
  if (d > max) at.multiplyScalar(max / d);
  // down over it, palm down, fingers spread then closing on it through the bag
  const close = win(k, 0.32, 0.4) * (1 - win(k, 0.9, 0.98));
  _F[0] = 0.25 + close * 0.6; _F[1] = 0.3 - close * 0.3; _F[2] = 0.2 + close * 0.5; _F[3] = 0.1 + close * 0.4; _F[4] = 0; _F[5] = 0.3;
  fp.setGrip(Hd, T, _A.set(0, 0.03 * (1 - win(k, 0.26, 0.34)), 0).add(at), _B.set(0.15, -1, 0.1).normalize(), _C.set(-0.2, -0.25, -1).normalize(), _F);
  // up in front: the bag turned inside out (palm up), then twisted into a knot
  const front = _c.set(-0.07, -0.17, -0.36);
  const tw = Math.sin(Math.max(0, k - 0.66) * 38) * 0.6 * win(k, 0.64, 0.7) * (1 - win(k, 0.86, 0.9));
  fp.setGrip(Hd, P, _A.copy(front), _B.set(0.25 + tw * 0.4, 0.6, 0.6 - tw * 0.3).normalize(), _C.set(0.5, 0.4, -0.8).normalize(), F_KNOT, EXT6);
  const w1 = smooth(k / 0.28), w2 = smooth((k - 0.42) / 0.2), w3 = smooth((k - 0.88) / 0.12);
  fp.mixPose(W, B, T, w1, w1, w1);
  fp.mixPose(W, W, P, w2, w2, w2);
  fp.mixPose(W, W, B, w3, w3, w3);
  if (k > 0.37 && !a.grabbed) { a.grabbed = true; a.mesh.visible = false; sfx('bagRustle', { vol: 0.6 }); }
  return 'scoop';
}

/** The pack held out low towards his nose, a beat while he takes a stick, and back. */
function offerPose(fp, a, Hd, W) {
  if (Hd.h !== 1) return null;
  const k = a.t / a.dur, o = a.obj;
  if (!o.parent) return null;
  const to = fp.toAnchor(_v.copy(a.world), _v3);
  const d = to.length(), max = 0.5 * fp.bs;
  if (d > max) to.multiplyScalar(max / d);
  const u = smooth(k / 0.35) * (1 - smooth((k - 0.6) / 0.4));
  o.position.copy(a.from).lerp(to, u);
  return fp.gripPose(o, 'tool', { id: 'coffee_gum' }, 'item', Hd, W) ? 'offer' : null;
}

/** The free hand takes the bowl out of the okamochi and holds it out to them. */
function okaPose(fp, a, Hd, W) {
  if (Hd.h !== 0 || !a.bowl.parent) return null;
  const k = a.t / a.dur, B = fp.basePose(Hd), T = fp.tgt;
  fp.frame(a.bowl);
  fp.ip(0.5, 0, 0.5, _c); _c.y -= 0.006;
  fp.setGrip(Hd, T, _A.copy(_c), _B.set(0.1, 1, 0.2).normalize(), _C.set(0.45, 0, -1).normalize(), F_BOWL, EXT7);
  const w1 = smooth(k / 0.2), w3 = smooth((k - 0.72) / 0.28);
  fp.mixPose(W, B, T, w1, w1, w1);
  fp.mixPose(W, W, B, w3, w3, w3);
  return 'okaGive';
}

/** After the hands are posed: the poop bag over the scooping hand (and knotted below it at the end). */
function afterHands(g) {
  const fp = g.fp, a = fp?.act;
  const on = a?.name === 'scoop' && fp.rig?.visible;
  if (!on) { if (fp?.scoopBag) fp.scoopBag.visible = false; return; }
  if (!fp.scoopBag) {
    const b = fp.scoopBag = propMesh('poop_bag_full', { fallbackSize: [0.1, 0.14, 0.1] });
    const bb = new THREE.Box3().setFromObject(b), s = 0.12 / Math.max(0.01, bb.max.y - bb.min.y);
    b.scale.setScalar(s);
    b.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = false; } });
    g.held.anchor.add(b);
  }
  const k = a.t / a.dur, b = fp.scoopBag, Hd = fp.hands[0], hb = fp.hb[0].hand;
  b.visible = k > 0.06 && k < 0.97;
  hb.updateWorldMatrix(true, false);
  hb.getWorldPosition(_v); g.held.anchor.worldToLocal(_v);
  hb.getWorldQuaternion(_q); _q.premultiply(g.held.anchor.getWorldQuaternion(_q2).invert());
  b.position.copy(_v);
  // over the hand like a glove at first; inside out it hangs below the fist with the knot on top
  const inv = win(k, 0.5, 0.62);
  b.quaternion.copy(_q).multiply(_q2.setFromAxisAngle(_v2.set(1, 0, 0), Math.PI * inv));
  b.position.y -= 0.05 * inv;
  void Hd;
}

// ------------------------------------------------------------------ debug (dbg.side)
function debug(g) {
  const api = {
    state: () => ({ iggy: g.state.iggy, quests: { iggy: g.sideQuests?.s.active.iggy_walk || g.sideQuests?.s.done.iggy_walk, ramen: g.sideQuests?.s.active.ramen_run || g.sideQuests?.s.done.ramen_run }, job: g.life?.jobs?.active?.def.id || null, stage: g.life?.jobs?.active?.stage, mode: g.life?.jobs?.active?.mode }),
    job: () => g.life?.jobs?.active,
    porch: () => g.iggy,
    unlock: () => { g.life.jobs.s.done.dog = Math.max(1, g.life.jobs.s.done.dog || 0); },
    clock: (h) => g.clock?.set(g.clock.day, h),
  };
  g.sideDebug = api;
  let tries = 0;
  const attach = () => {
    if (g.debug) g.debug.side = api;
    if (typeof window !== 'undefined' && window.dbg) { window.dbg.side = api; return; }
    if (++tries < 400) setTimeout(attach, 500);
  };
  attach();
  void IggyWalk;
}
