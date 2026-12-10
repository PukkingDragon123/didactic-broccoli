// Side quest: the river clean-up for Old Sasaki (src/npc/riverside.js), once Mr. Mizuno's shrine chores are done
// (src/plugins/shrinechores.js). Rubbish comes down the river and snags at the foot of the revetment among the
// cattails: a crushed can, a PET bottle, a bicycle wheel, a soggy magazine, one gumboot (lowpix models, art/lowpix/
// world/made/r7_props.py; the can is the street clean-up's). With his tamo (landing net) you fish each one out from the
// bank (first person: you lean in, the net goes down, scoops it, swings it up onto the floodplain and tips it out); it
// lies there dripping, a physics prop you pick up and sort into the four ward bins by the path (burnable,
// non-burnable, cans, PET bottles: labels from src/world/stationSigns.js). Get it wrong and it comes back out, with a
// word from him. Clean, and he finally hooks the big carp with the white patch, and gives you the capsule your
// grandfather sold him years ago, still sealed. Afterwards three new pieces come down every week (or when it rains, if
// the weather ever does), ¥600 a round.
// Saved: game.state.riverClean = { round: { day, pc: { rb_can: 0 water | 1 out | 2 sorted, ... }, done }, last, rounds }
// (the loose pieces are ordinary saved tools, data.wet = seconds of dripping left). Debug: dbg.riverClean.
import * as THREE from 'three';
import { Game } from '../game/Game.js';
import { ensureState } from '../game/stateExt.js';
import { audio } from '../core/audio.js';
import { TOOLS } from '../data/tools.js';
import { POSES } from '../game/Held.js';
import { defineIcon } from '../gfx/icons.js';
import { propMesh } from '../world/props.js';
import { lpModel } from '../kit/place.js';
import { binLabel, BIN_KINDS } from '../world/stationSigns.js';
import { R, groundAt } from '../world/River.js';
import { RIVER_PEOPLE } from '../npc/riverside.js';
import { rollCapsule } from '../game/economy.js';
import { SERIES, SERIES_BY_ID } from '../data/series/index.js';
import { QID as SHRINE } from './shrinechores.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const sfx = (n, o) => { try { audio.play(n, o); } catch { /* audio not ready */ } };

export const QID = 'river_cleanup';
const PAY = 600; // a weekly round

// ------------------------------------------------------------------ the rubbish: [snag x, z] at the revetment's foot (the water's edge is x -58.6)
// lie: how it floats (side: a bottle on its side); y: its centre against the water level (most of a can shows, a boot
// barely); hand: its size in your hand
const RB = {
  rb_can: { prop: 'litter_can', bin: 'can', name: 'Crushed Can', what: 'the can', hand: 0.1, snag: [-58.3, -11.25], ry: 0.6, lie: 'flat', y: 0.004 },
  rb_pet: { prop: 'pet_bottle', bin: 'pet', name: 'PET Bottle', what: 'the bottle', hand: 0.19, snag: [-58.35, -9.8], ry: 2.3, lie: 'side', y: 0.014 },
  rb_wheel: { prop: 'bike_wheel', bin: 'nonburn', name: 'Bicycle Wheel', what: 'the wheel', hand: 0.42, snag: [-58.5, -3.45], ry: 0.2, lie: 'flat', y: -0.006 },
  rb_mag: { prop: 'magazine_soggy', bin: 'burn', name: 'Soggy Magazine', what: 'the magazine', hand: 0.22, snag: [-58.32, -1.65], ry: 0.9, lie: 'flat', y: -0.022 },
  rb_boot: { prop: 'gomu_boot', bin: 'burn', name: 'Gumboot', what: 'the boot', hand: 0.26, snag: [-58.32, -13.15], ry: 1.9, lie: 'flat', y: -0.03 },
};
const IDS = Object.keys(RB);
// the ward's sorting bins on the floodplain, backs to the levee, facing the river: [kind, x, z]
const BINS = [['burn', -54.15, -10.05], ['nonburn', -54.15, -9.45], ['can', -54.15, -8.85], ['pet', -54.15, -8.25]];
const BIN_H = 0.8;

// ------------------------------------------------------------------ tools, the net's pose, its icon (at import: the save restores them)
Object.assign(TOOLS, {
  tamo: { name: 'Landing Net', icon: 'tamo', prop: 'tamo_net', desc: 'Old Sasaki\'s tamo: a long aluminium handle and a green net. Click rubbish in the reeds from the bank.', keep: true, hand: 1.72, pose: 'tamo', lie: [-Math.PI / 2, 0] },
});
for (const [id, r] of Object.entries(RB)) TOOLS[id] = { name: r.name, icon: 'trash', prop: r.prop, desc: 'Out of the river, still dripping. The ward\'s bins are by the path.', hand: r.hand };
// the net: the model's butt and hoop centre in its holder (makeToolMesh centres it: 1.72 tall, the bag 0.315 deep)
const NET = { butt: V(0, -0.86, -0.149), len: 1.52 };
{
  // at its real length, held low on the right, the pole running forward and a little down to the left, the bag
  // hanging under the hoop out in front
  const s = TOOLS.tamo.hand / 1.72, B = V(0.22, -0.25, -0.3), d = V(-0.55, -0.12, -1).normalize();
  const z = V(0, -1, 0).addScaledVector(d, d.y).normalize(), x = new THREE.Vector3().crossVectors(d, z);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, d, z));
  POSES.tamo = { pos: B.clone().sub(NET.butt.clone().multiplyScalar(s).applyQuaternion(q)), rot: new THREE.Euler().setFromQuaternion(q) };
}
{
  // the tamo: a long pole on the slant, the hoop and its green bag at the top
  const g = Array.from({ length: 24 }, () => Array(24).fill('.'));
  const px = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < 24 && y < 24) g[y][x] = c; };
  for (let i = 0; i < 15; i++) { const x = 2 + i * 0.8, y = 22 - i * 0.8; px(x, y, i < 4 ? 'k' : 'A'); px(x + 1, y, 'K'); }
  for (let a = 0; a < 6.28; a += 0.15) { px(16 + Math.cos(a) * 5, 7 + Math.sin(a) * 4.2, 'A'); }
  for (let y = 4; y < 14; y++) for (let x = 12; x < 22; x++) { const e = ((x - 16.5) / 4.6) ** 2 + ((y - 7.5) / 4.6) ** 2; if (e < 1 && g[y][x] === '.' && y > 6) px(x, y, (x + y) % 2 ? 'G' : 'g'); }
  defineIcon('tamo', { rows: g.map((r) => r.join('')), legend: { K: '#22261e', A: '#c8ccd0', k: '#3a3026', G: '#4a7a3a', g: '#2e5226' } });
}

// ------------------------------------------------------------------ the quest
const roundOf = (g) => g.state.riverClean?.round || null;
const count = (g, st) => { const r = roundOf(g); return r ? Object.values(r.pc).filter((v) => v >= st).length : 0; };
const total = (g) => { const r = roundOf(g); return r ? Object.keys(r.pc).length : 0; };
const QUEST = {
  id: QID, title: 'Rubbish in the reeds', giver: 'tsuribito', giverName: 'Old Sasaki', color: '#a8b070',
  steps: [
    { text: 'Fish the rubbish out of the reeds', sub: (g) => `${total(g) - count(g, 1)} still in the water · his net, from the bank`, check: (g) => total(g) > 0 && count(g, 1) >= total(g) },
    { text: 'Sort it into the bins by the path', sub: (g) => `${total(g) - count(g, 2)} to go · read the labels`, check: (g) => total(g) > 0 && count(g, 2) >= total(g) },
    { text: 'Tell Old Sasaki', sub: 'On his stool by the water, afternoons', talk: 'tsuribito' },
  ],
  reward: { money: 0, text: 'A sealed capsule from Grandpa\'s machine', fn: (g) => giftCapsule(g) },
  onStart: (g) => g.riverClean?.newRound(IDS),
  onComplete: (g) => { const st = g.state.riverClean; st.round = null; st.last = g.clock?.day ?? 1; },
};

/** The capsule he's kept since your grandfather sold it to him: tossed over to you (a rare roll). */
function giftCapsule(g) {
  const sid = SERIES_BY_ID.hashigo ? 'hashigo' : pick(SERIES.filter((s) => !s.hidden)).id;
  let roll = rollCapsule(sid, Math.random, { rareLuck: 1.5 });
  for (let i = 0; i < 6 && (roll.rarity === 'common' || roll.rarity === 'uncommon'); i++) roll = rollCapsule(sid, Math.random, { rareLuck: 1.5 });
  const p = g.player.pos, n = g.lane?.npc('tsuribito');
  const from = n?.present ? n.pos.clone().lerp(p, 0.35) : p.clone();
  from.y = p.y + 1.1;
  const vel = V(p.x - from.x, 0, p.z - from.z).normalize().multiplyScalar(0.9).setY(0.8);
  g.items.spawnCapsule({ series: sid, ...roll, gift: 'sasaki' }, from, vel);
  sfx('whoosh', { vol: 0.5 });
}

// Old Sasaki: the offer, the jobs, the catch and the thanks (spliced in before his usual questions)
const SA = RIVER_PEOPLE.find((d) => d.id === 'tsuribito');
if (SA && !SA._cleanup) {
  SA._cleanup = true;
  const chat0 = SA.chat;
  SA.chat = (L, n, o) => {
    const r = chat0(L, n, o), add = sasakiLines(L.game, n);
    if (add?.length && Array.isArray(r?.start)) { const i = r.start.findIndex((s) => s && typeof s === 'object' && s.choose); r.start.splice(i < 0 ? r.start.length : i, 0, ...add); }
    return r;
  };
}

function sasakiLines(g, n) {
  const Q = g.sideQuests, C = g.riverClean;
  if (!Q || !C) return null;
  if (!Q.isActive(QID) && !Q.isDone(QID)) {
    if (!Q.isDone(SHRINE)) return null;
    return [
      'See that, in the reeds? Somebody\'s bicycle wheel.',
      'Every time it rains, half the town comes down this river. The carp won\'t come near the bank with that lot in the water.',
      'Mizuno says you swept his shrine for him. Fancy doing something useful down here too?',
      { choose: [
        { text: 'I\'ll fish it out for you.', then: [
          { quest: QID }, { do: () => C.lendNet() },
          'Take my tamo. And don\'t lean out over the slope; the stones are slick down there.',
          'The bins by the path, read the labels. The ward man checks them on Mondays, and he knows where I sit.',
        ] },
        { text: 'Not today.', then: ['Mm. It\'ll still be there.'] },
      ], time: 14, timeout: 1 },
      { end: 'cleanup' },
    ];
  }
  if (Q.isActive(QID)) {
    switch (Q.stepIndex(QID)) {
      case 0: return [{ do: () => C.lendNet() }, count(g, 1) === 0
        ? 'Five of them. A can, a bottle, the wheel, some magazine and a boot. One boot. Don\'t ask me where the other one went.'
        : pick(['Get the net right under it, then lift. Don\'t chase it.', 'Keep going. You\'re scaring off my fish, but keep going.'])];
      case 1: return [pick(['Into the bins with it. Read the labels, that\'s what they\'re for.', 'It won\'t sort itself. Labels. Colours. You can read.'])];
      case 2: return [
        'Hm. Look at that. You can see the stones on the bottom again.',
        'Sit a minute. They\'ll come back in, now the water\'s clear.',
        { do: () => C.catchCarp(n) },
        { say: 'There! There she is. The white patch!', gesture: 'point' },
        { do: () => C.landCarp(n) },
        'Fourteen years she\'s been laughing at me. Look at the size of her.',
        'Back you go, old girl. Somebody has to keep me coming down here.',
        'Here. Your grandfather sold me this out of his machine, years ago. I said I\'d open it the day I caught her.',
        'I\'m too old for toys. You open it.',
        { advance: QID, rel: 2 },
        'Keep the net too. Next time it rains, you know where the rubbish ends up.',
        { end: 'done' },
      ];
      default: return null;
    }
  }
  // the weekly rounds afterwards
  const r = roundOf(g);
  if (r?.done) return ['Bins are full again. Good.', { give: PAY, do: () => C.payRound() }, pick(['For your trouble. Don\'t spend it on toys. Ha. Of course you will.', 'Same as last time. The ward pays me for keeping an eye on it, so it\'s only fair.'])];
  if (r) return [pick(['More came down. Net\'s yours, you know where they end up.', 'Some idiot\'s been throwing cans off the bridge again.'])];
  return null;
}

// ------------------------------------------------------------------ the wrong bin: a word from him (or the label)
function gruff(id, kind) {
  const L = {
    rb_can: { pet: 'That\'s a can, not a bottle. Aluminium. Yellow bin.', burn: 'Cans don\'t burn. Yellow one. They melt them down and make more cans.', nonburn: 'Cans have their own bin. Yellow. They get money for the aluminium.' },
    rb_pet: { can: 'That\'s plastic. The orange one is for bottles.', burn: 'Bottles go in the orange one. Cap and label off, if you want to do it properly.', nonburn: 'Not that one. PET bottles, orange bin. It says so on the front.' },
    rb_wheel: { burn: 'Steel and rubber. You think it\'s going to burn? Blue bin.', can: 'It\'s not a can just because it\'s metal. Non-burnable. Blue.', pet: 'A wheel. In the bottle bin. Blue one, non-burnable.' },
    rb_mag: { nonburn: 'It\'s paper. Wet paper still burns once it dries. Green bin.', can: 'A magazine is not a can. Green, burnable.', pet: 'Paper. Green bin.' },
    rb_boot: { nonburn: 'Rubber goes with the burnables here. They changed the rules years ago. Green.', can: 'A boot. In the cans. Green bin, burnable.', pet: 'Rubber. Burnable. Green.' },
  };
  return L[id]?.[kind] || 'Wrong bin. Read the label.';
}

// ------------------------------------------------------------------ install
export function install(game) {
  const g = game;
  if (g.visiting) return;
  ensureState(g, 'riverClean', { round: null, last: -99, rounds: 0 });
  g.sideQuests?.define(QUEST);
  Game.late.push(late);
}

function late(game) {
  const g = game;
  if (g.visiting || !g.river || g.riverClean) return;
  const C = g.riverClean = new Cleanup(g);
  hookHands(g, C);
  Game.updaters.push((gg, dt) => C.update(dt));
  g.events.on('newDay', () => C.maybeRound());
  debug(g, C);
}

const hitMat = new THREE.MeshBasicMaterial({ visible: false });
const _w = new THREE.Vector3(), _p = new THREE.Vector3(), _d = new THREE.Vector3(), _z = new THREE.Vector3(), _x = new THREE.Vector3(), _o = new THREE.Vector3(), _dn = new THREE.Vector3();
const _q = new THREE.Quaternion(), _qr = new THREE.Quaternion(), _m = new THREE.Matrix4(), _B = new THREE.Vector3(0.15, -0.09, -0.36);

/** A mesh of a piece of rubbish, centred on its own origin, lying as it floats. */
function rubbishMesh(id) {
  const r = RB[id], g = new THREE.Group(), m = propMesh(r.prop, { fallbackSize: [0.1, 0.1, 0.1] });
  if (r.lie === 'side') m.rotation.z = Math.PI / 2;
  g.add(m);
  m.updateMatrixWorld(true);
  const c = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3());
  m.position.sub(c);
  return g;
}

class Cleanup {
  constructor(game) {
    const g = this.game = game;
    this.st = g.state.riverClean;
    this.root = new THREE.Group(); this.root.name = 'river-cleanup';
    g.river.deep.add(this.root);
    this.pcs = {}; // id -> { g, hit, base, ph, drift }
    this.sc = null; // the scoop under way
    this.look = new THREE.Vector3();
    this.dripT = 0;
    this.build();
  }
  get Q() { return this.game.sideQuests; }
  step() { return this.Q?.isActive(QID) ? this.Q.stepIndex(QID) : this.Q?.isDone(QID) ? 99 : -1; }

  // ---------------------------------------------------------------- the bins
  build() {
    const g = this.game, ph = g.physics;
    this.bins = {};
    for (const [kind, x, z] of BINS) {
      const y = groundAt(x, z);
      const b = new THREE.Group(); b.name = 'gomi-bin-' + kind;
      b.position.set(x, y, z); b.rotation.y = -Math.PI / 2;
      b.add(lpModel(kind === 'can' || kind === 'pet' ? 'gomi_bin_round' : 'gomi_bin_slot', 0, 0, 0, { cast: true }));
      const lab = binLabel(kind);
      lab.position.set(0, 0.51, 0.204);
      b.add(lab);
      this.root.add(b);
      const hit = new THREE.Mesh(new THREE.BoxGeometry(0.46, BIN_H + 0.1, 0.42), hitMat);
      hit.position.y = (BIN_H + 0.1) / 2; hit.name = 'bin-hit';
      b.add(hit);
      g.interaction.add(hit, { reach: 2.4, noHighlight: true, hint: () => this.binHint(kind), use: () => { this.sort(kind); return false; } });
      ph?.addBox?.({ center: V(x, y + BIN_H / 2, z), half: V(0.2, BIN_H / 2, 0.22), material: 'metal' });
      this.bins[kind] = b;
    }
    // the cattails the rubbish snags in: a few clumps rooted on the kenchi slope under the water (its blocks' face
    // drops 0.9 m per metre out from the coping at R.XR and lies 0.27 m under that line, src/world/River.js; the roots
    // sit on it, measured with tools/float-audit.mjs), the rubbish caught just past them
    for (const id of IDS) {
      const z = RB[id].snag[1];
      for (let k = 0; k < 3; k++) { const t = rnd(0.62, 0.8); this.root.add(lpModel('rv_cattail', R.XR - t, R.YK - 0.9 * t - 0.22, z + (k - 1) * 0.32 + rnd(-0.08, 0.08), { ry: rnd(0, 6.28), cast: false })); }
    }
  }
  binHint(kind) {
    const K = BIN_KINDS[kind], it = this.game.held.item;
    if (it?.kind === 'tool' && RB[it.data.id]) return { key: 'LMB', text: `Put ${RB[it.data.id].what} in: ${K.en.toLowerCase()}`, sub: K.sub };
    return { key: '', text: `${K.en.charAt(0) + K.en.slice(1).toLowerCase()} bin`, sub: K.sub };
  }

  // ---------------------------------------------------------------- rounds
  /** A fresh lot of rubbish comes down the river (ids: which). */
  newRound(ids) {
    const g = this.game;
    this.st.round = { day: g.clock?.day ?? 1, pc: Object.fromEntries(ids.map((id) => [id, 0])), done: false };
    for (const id of ids) this.addFloat(id, true);
    g.save();
  }
  /** After the quest: a new round each week (or a rainy day), three pieces. */
  maybeRound() {
    const g = this.game, st = this.st, day = g.clock?.day ?? 1;
    if (!this.Q?.isDone(QID) || st.round) return;
    const rain = (g.weather?.rain ?? 0) > 0.3;
    if (day - st.last >= 7 || (rain && day - st.last >= 2)) {
      const ids = IDS.slice().sort(() => Math.random() - 0.5).slice(0, 3);
      this.newRound(ids);
    }
  }
  payRound() { const st = this.st; st.round = null; st.last = this.game.clock?.day ?? 1; st.rounds = (st.rounds || 0) + 1; this.game.save(); }
  left(st = 1) { return total(this.game) - count(this.game, st); }

  /** The net is his to lend: in your slots, or lying about somewhere. */
  lendNet() {
    const g = this.game;
    if (g.held.has('tamo') || [...g.items.list].some((e) => e.kind === 'tool' && e.data.id === 'tamo')) return;
    if (!g.held.giveTool('tamo')) { const p = g.player.pos; g.items.spawnTool({ id: 'tamo' }, V(p.x + 0.4, p.y + 0.05, p.z), 0); }
    sfx('pickup', { vol: 0.6 });
  }

  // ---------------------------------------------------------------- the floating pieces
  addFloat(id, drift = false) {
    if (this.pcs[id]) return this.pcs[id];
    const r = RB[id], g = this.game;
    const grp = new THREE.Group(); grp.name = 'rubbish-' + id;
    grp.add(rubbishMesh(id));
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.7), hitMat);
    hit.name = 'rubbish-hit';
    grp.add(hit);
    this.root.add(grp);
    const P = { id, g: grp, hit, ph: Math.random() * 6.28, base: V(r.snag[0], R.YW + r.y, r.snag[1]), drift: drift ? { z: r.snag[1] + rnd(4, 9), x: -60.3 + rnd(-0.4, 0.3) } : null };
    g.interaction.add(hit, { reach: 3.6, noHighlight: true, hint: () => this.floatHint(P), use: () => { this.scoop(P); return false; } });
    this.pcs[id] = P;
    this.placeFloat(P, 0);
    return P;
  }
  dropFloat(id) {
    const P = this.pcs[id];
    if (!P) return;
    this.game.interaction.remove(P.hit);
    P.g.removeFromParent();
    delete this.pcs[id];
  }
  floatHint(P) {
    const g = this.game, r = RB[P.id];
    if (P.drift) return { key: '', text: `${r.name} drifting down`, sub: 'Wait till it catches in the reeds' };
    if (this.sc) return null;
    if (g.held.holding('tamo')) return { key: 'LMB', text: `Fish out ${r.what}`, sub: 'Net under it, then lift' };
    return { key: '', text: `${r.name}, caught in the reeds`, sub: g.held.has('tamo') ? 'Hold Old Sasaki\'s net' : 'Too far down to reach by hand' };
  }
  placeFloat(P, t) {
    const o = P.g, r = RB[P.id];
    if (P.drift) o.position.set(P.drift.x, P.base.y, P.drift.z);
    else o.position.copy(P.base);
    o.position.y += Math.sin(t * 1.7 + P.ph) * 0.006;
    o.rotation.set(Math.sin(t * 1.1 + P.ph) * 0.05, r.ry + (P.drift ? Math.sin(t * 0.3 + P.ph) * 0.4 : 0), Math.cos(t * 1.3 + P.ph) * 0.04);
  }

  // ---------------------------------------------------------------- state -> world (on load, on every step)
  sync() {
    const g = this.game, r = this.st.round;
    for (const id of Object.keys(this.pcs)) if (!r || r.pc[id] !== 0) { if (this.sc?.P.id === id) continue; this.dropFloat(id); }
    if (!r) return;
    for (const [id, v] of Object.entries(r.pc)) {
      if (v === 0) this.addFloat(id);
      if (v === 1 && !g.held.has(id) && ![...g.items.list].some((e) => e.kind === 'tool' && e.data.id === id) && this.sc?.P.id !== id) {
        // lost track of it (thrown in the river, say): it washed up on the bank by the bins
        g.items.spawnTool({ id, wet: 20 }, V(-55.4 + rnd(-0.3, 0.3), groundAt(-55.4, -9) + 0.02, -9.2 + rnd(-0.8, 0.8)), rnd(0, 6.28));
      }
    }
  }

  // ---------------------------------------------------------------- fishing it out (first person)
  bankPoint() {
    // up and to your right on the floodplain, clear of the revetment's wall
    const p = this.game.player.pos, yaw = this.game.player.yaw;
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    return V(Math.max(-56.92, p.x + 0.12 + rx * 0.7), groundAt(p.x, p.z) + 0.55, p.z + rz * 0.7);
  }
  scoop(P) {
    const g = this.game, H = g.held;
    if (this.sc || H.busy || !H.holding('tamo') || P.drift || !this.pcs[P.id]) return;
    const net = H.item.obj;
    H.busy = true; H.trans = null;
    const bank = this.bankPoint(), pl = g.player, yb = Math.atan2(-(bank.x - pl.pos.x), -(bank.z - pl.pos.z));
    let turn = yb - pl.yaw; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.sc = { P, net, t: 0, dur: 2.9, s0: net.scale.x, p0: net.position.clone(), q0: net.quaternion.clone(), at: P.g.position.clone(), bank, yaw0: pl.yaw, turn: turn * 0.7, got: false, out: false, splash: false, bag: null };
    this.look.copy(this.sc.at);
    this.outL = 0;
    sfx('whoosh', { vol: 0.3 });
  }
  /** Run from Held.update: the net out to the piece, under it, up onto the bank, tipped out, back. */
  netTick(dt) {
    const S = this.sc;
    if (!S) return;
    const g = this.game, H = g.held, net = S.net;
    if (H.item?.obj !== net) { this.endScoop(true); return; }
    S.t += dt;
    const t = S.t, W = _w;
    if (t < 1.05) {
      // out over it, then down into the water and under, drawn a little toward the bank
      const d = smooth((t - 0.4) / 0.6);
      W.copy(S.at); W.y += 0.55 * (1 - d) - 0.06 * d; W.x += 0.1 * d;
      if (!S.splash && t > 0.78) { S.splash = true; g.effects.splash({ pos: _p.copy(S.at).setY(R.YW + 0.01), color: 0xdce6dc, size: 0.09, count: 7, speed: 0.8 }); sfx('splash', { pos: S.at, vol: 0.55 }); }
      if (!S.got && t > 0.98) this.bag(S);
    } else if (t < 1.9) {
      // up the bank in an arc, dripping, turning to tip it out beside you
      const u = smooth((t - 1.05) / 0.85);
      W.lerpVectors(S.at, S.bank, u); W.y += Math.sin(u * Math.PI) * 0.45;
      g.player.yaw = S.yaw0 + S.turn * u;
    } else W.copy(S.bank);
    const roll = smooth((t - 1.9) / 0.35) * 2.5;
    if (!S.out && t > 2.12) this.tipOut(S);
    if (S.got && !S.out && Math.random() < dt * 14) { S.bag.getWorldPosition(_p); g.effects.emit({ sprite: 'drop', x: _p.x + rnd(-0.06, 0.06), y: _p.y - 0.08, z: _p.z + rnd(-0.06, 0.06), vy: -0.3, gravity: 9.8, color: 0xa8c8d0, life: 0.6, size: 0.026, floor: true, fade: 0.15 }); }
    const k = t < 2.4 ? smooth(t / 0.4) : 1 - smooth((t - 2.4) / 0.45);
    this.placeNet(S, W, roll, k);
    this.outL = clamp((this.outL || 0) + S.over * k * (1 - Math.exp(-dt * 7)), 0, 0.45); // (how far you lean out for it)
    this.look.lerp(t < 1.05 ? S.at : S.bank, 1 - Math.exp(-dt * 5));
    if (t >= S.dur) this.endScoop();
  }
  placeNet(S, W, roll, k) {
    const net = S.net, anchor = net.parent;
    anchor.updateWorldMatrix(true, false);
    const P = anchor.worldToLocal(_p.copy(W));
    const d = _d.subVectors(P, _B), dist = d.length();
    d.divideScalar(Math.max(dist, 1e-4));
    anchor.getWorldQuaternion(_q).invert();
    const dn = _dn.set(0, -1, 0).applyQuaternion(_q);
    const z = _z.copy(dn).addScaledVector(d, -dn.dot(d)).normalize();
    if (roll) { const c = Math.cos(roll), s = Math.sin(roll); _x.crossVectors(d, z); z.multiplyScalar(c).addScaledVector(_x, s); }
    _x.crossVectors(d, z);
    _qr.setFromRotationMatrix(_m.makeBasis(_x, d, z));
    // the pole keeps its length: aimed at the point, it slides back through the fists rather than stretch; past the
    // arms' reach you lean out after it over the water (S.over: the crouch in hookHands, never the pole growing)
    const s = S.s0, over = dist - NET.len * s, slide = clamp(over, -0.4, 0.04);
    S.over = over - 0.04;
    _o.copy(NET.butt).multiplyScalar(s).applyQuaternion(_qr);
    const px = _B.x + d.x * slide - _o.x, py = _B.y + d.y * slide - _o.y, pz = _B.z + d.z * slide - _o.z;
    net.position.set(S.p0.x + (px - S.p0.x) * k, S.p0.y + (py - S.p0.y) * k, S.p0.z + (pz - S.p0.z) * k);
    net.quaternion.slerpQuaternions(S.q0, _qr, k);
  }
  /** Caught: the piece leaves the water and lies in the bag. */
  bag(S) {
    S.got = true;
    const id = S.P.id, m = rubbishMesh(id);
    // in the bag under the hoop (holder space: the hoop centre is 1.52 up the pole; the bag hangs toward +z); the wheel
    // is too big for it and hangs on the hoop by its rim
    const hoopY = NET.butt.y + NET.len, hz = NET.butt.z;
    if (id === 'rb_wheel') { m.rotation.set(0, 0, Math.PI / 2); m.position.set(0, hoopY - 0.05, hz + 0.3); } else m.position.set(0, hoopY - 0.02, hz + 0.05); // (riding high in the bag, showing over the hoop)
    m.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = false; });
    S.net.add(m);
    S.bag = m;
    this.dropFloat(id);
    this.game.effects.splash({ pos: _p.copy(S.at).setY(R.YW + 0.01), color: 0xdce6dc, size: 0.07, count: 5, speed: 0.6 });
  }
  /** Tipped out onto the floodplain: a loose, dripping piece. */
  tipOut(S) {
    const g = this.game, id = S.P.id;
    S.out = true;
    if (!S.bag) return;
    const p = S.bag.getWorldPosition(new THREE.Vector3());
    S.bag.removeFromParent(); S.bag = null;
    p.y = Math.max(p.y - 0.12, groundAt(p.x, p.z) + 0.1);
    p.x = Math.max(p.x, -56.95);
    const e = g.items.spawnTool({ id, wet: 45 }, p, rnd(0, 6.28));
    if (e?.pbody) { e.pbody.wake(); e.pbody.vel.set(rnd(0.2, 0.5), 0.6, rnd(-0.2, 0.2)); }
    const r = this.st.round;
    if (r && r.pc[id] === 0) r.pc[id] = 1;
    sfx('plop', { pos: p, vol: 0.6 });
    this.Q?.refresh();
    g.events.emit('riverFished', { id });
    g.save();
  }
  endScoop(lost = false) {
    const S = this.sc, H = this.game.held;
    if (!S) return;
    if (S.got && !S.out) this.tipOut(S);
    this.sc = null;
    H.busy = false;
    if (!lost && H.item?.obj === S.net) H.startTrans(H.pose, 0.3, 0, { settle: true });
    else { S.net.position.copy(S.p0); S.net.quaternion.copy(S.q0); S.net.scale.setScalar(S.s0); }
  }

  // ---------------------------------------------------------------- the bins
  sort(kind) {
    const g = this.game, H = g.held, it = H.item;
    if (!it || it.kind !== 'tool' || !RB[it.data.id] || H.busy || this.sc) return;
    const id = it.data.id, ok = RB[id].bin === kind, b = this.bins[kind];
    const mouth = b.localToWorld(V(0, BIN_H + 0.08, 0.02));
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(ok ? 0.4 : -0.3, b.rotation.y, 0));
    const data = { ...it.data };
    H.putTo(mouth, q, (obj) => {
      obj.removeFromParent();
      if (ok) {
        sfx(kind === 'can' ? 'coinClink' : 'place', { pos: mouth, vol: 0.5 });
        sfx('bagRustle', { pos: mouth, vol: 0.35 });
        const r = this.st.round;
        if (r && r.pc[id] === 1) r.pc[id] = 2;
        if (r && Object.values(r.pc).every((v) => v === 2)) { r.done = true; if (this.step() === 99) this.sayHe('That\'s the lot. Come and get your money.', 'All sorted. Old Sasaki will want to know.'); }
        this.Q?.refresh();
        g.events.emit('riverSorted', { id, kind });
      } else {
        // back out at you, with a word from him
        const p = b.localToWorld(V(0, BIN_H + 0.1, 0.12));
        const e = g.items.spawnTool(data, p, rnd(0, 6.28));
        if (e?.pbody) { e.pbody.wake(); e.pbody.vel.set(-1.2, 1.5, rnd(-0.3, 0.3)); }
        sfx('drop', { pos: mouth, vol: 0.5 });
        this.sayHe(gruff(id, kind), `The label says ${BIN_KINDS[kind].en.toLowerCase()}. That isn't what this is.`);
        g.events.emit('riverWrongBin', { id, kind });
      }
      g.save();
    }, { dur: 0.42, arc: 0.14, scale: 1 });
  }
  /** Old Sasaki calls it from his stool (if he's there), else you read it off the label. */
  sayHe(line, alone) {
    const g = this.game, n = g.lane?.npc('tsuribito');
    if (n?.present && n.playerDist < 16 && !n.talking) { n.say(line); return; }
    g.monologue?.say(alone, { force: true });
  }

  // ---------------------------------------------------------------- his catch (in the thank-you talk)
  gear(n) {
    const G = n?.gear;
    if (!G) return {};
    const rod = G.children.find((c) => c.rotation.order === 'YXZ'), line = G.children.find((c) => c.isLine);
    return { rod, line };
  }
  /** The rod bends, the line cuts about, splashes out on the water: a few seconds. */
  catchCarp(n) {
    const g = this.game, { rod, line } = this.gear(n);
    if (!rod || !line) return g.tweens ? new Promise((res) => g.tweens.wait(1.5, res)) : null;
    const pa = line.geometry.attributes.position, end0 = V(pa.getX(1), pa.getY(1), pa.getZ(1)), rx0 = rod.rotation.x;
    this.carp = { rod, line, end0, rx0 };
    sfx('splash', { pos: end0, vol: 0.7 });
    let next = 0;
    return new Promise((res) => g.tweens.add({
      dur: 3.0,
      update: (k) => {
        const t = k * 3.0, pull = Math.abs(Math.sin(t * 6.5)) * (0.5 + 0.5 * Math.sin(t * 1.7)) * smooth(k * 4);
        rod.rotation.x = rx0 + 0.16 * pull;
        pa.setXYZ(1, end0.x + Math.sin(t * 2.3) * 0.6, end0.y, end0.z + Math.sin(t * 1.4) * 0.8);
        pa.needsUpdate = true;
        if (t > next) { next = t + rnd(0.25, 0.5); g.effects.splash({ pos: V(pa.getX(1), R.YW + 0.01, pa.getZ(1)), color: 0xe2ece2, size: 0.12, count: 8, speed: 1.1 }); if (Math.random() < 0.5) sfx('splash', { pos: end0, vol: 0.5 }); }
      },
      done: res,
    }));
  }
  /** He brings her in to the bank, has a look at her, lets her go. */
  landCarp(n) {
    const g = this.game, C = this.carp;
    if (!C) return null;
    n?.h?.nod?.(0.8);
    const { rod, line, end0, rx0 } = C, pa = line.geometry.attributes.position, near = V(-58.4, R.YW + 0.01, n?.pos?.z ?? end0.z);
    return new Promise((res) => g.tweens.add({
      dur: 2.2,
      update: (k) => {
        const u = smooth(k / 0.5), back = smooth((k - 0.75) / 0.25);
        rod.rotation.x = rx0 + 0.22 * u * (1 - back);
        const x = end0.x + (near.x - end0.x) * u * (1 - back), z = end0.z + (near.z - end0.z) * u * (1 - back);
        pa.setXYZ(1, x, end0.y, z); pa.needsUpdate = true;
        if (k > 0.45 && k < 0.8 && Math.random() < 0.25) g.effects.splash({ pos: V(x, R.YW + 0.01, z), color: 0xe2ece2, size: 0.14, count: 9, speed: 1.2 });
      },
      done: () => { rod.rotation.x = rx0; pa.setXYZ(1, end0.x, end0.y, end0.z); pa.needsUpdate = true; sfx('splash', { pos: near, vol: 0.8 }); this.carp = null; res(); },
    }));
  }

  // ---------------------------------------------------------------- every frame
  update(dt) {
    const g = this.game;
    if (!this.synced) { this.synced = true; this.sync(); this.maybeRound(); }
    // dripping: the pieces you fished out, loose or in hand, for a while
    if ((this.dripT -= dt) <= 0) { this.dripT = 0.08; this.drips(0.08); }
    const p = g.player.pos;
    if (p.x > -45 || g.places?.where) return;
    const t = g.time;
    for (const id in this.pcs) {
      const P = this.pcs[id];
      if (P.drift) {
        // down the river with the current (0.32 m/s), easing in to the bank as it reaches the reeds
        P.drift.z -= 0.3 * dt;
        const left = P.drift.z - P.base.z;
        P.drift.x += (P.base.x - P.drift.x) * (1 - Math.exp(-dt * (left < 3 ? 1.2 : 0.08)));
        if (left <= 0) P.drift = null;
      }
      this.placeFloat(P, t);
    }
  }
  drips(dt) {
    const g = this.game, H = g.held, fx = g.effects;
    const one = (obj, data) => {
      if (!(data.wet > 0) || !obj?.visible) return;
      data.wet -= dt;
      if (Math.random() > 0.25 + 0.6 * Math.min(1, data.wet / 30)) return;
      obj.getWorldPosition(_w);
      const r = (TOOLS[data.id]?.hand || 0.2) * 0.3;
      fx.emit({ sprite: 'drop', x: _w.x + rnd(-r, r), y: _w.y - 0.02, z: _w.z + rnd(-r, r), vy: -0.2, gravity: 9.8, color: 0xa8c8d0, life: 0.8, size: 0.022, floor: true, fade: 0.2 });
    };
    if (H.item?.kind === 'tool' && RB[H.item.data.id]) one(H.item.obj, H.item.data);
    for (const e of g.items.list) if (e.kind === 'tool' && RB[e.data.id]) one(e.obj, e.data);
  }
}

// ------------------------------------------------------------------ the hands on the net, the scoop's crouch
const _gc = new THREE.Vector3(), _gb = new THREE.Vector3(), _gs = new THREE.Vector3();
/** A fist round the pole itself, measured from its butt along the model's +y (the bounding box's middle is out in the
 *  hoop, which put the hands under the pole): the right at the butt, the left up to 0.3 m further up it, as far as
 *  that arm reaches from its (viewmodel) shoulder wherever the net is pointing. Anchor space throughout. */
function netGrip(fp, obj, Hd, W) {
  fp.frame(obj);
  const C = _gc.set(NET.butt.x, NET.butt.y + 0.06, NET.butt.z).multiplyScalar(fp.IS).applyQuaternion(fp.IQ).add(fp.IP);
  const dir = fp.idir(0, 1, 0, _gb);
  if (Hd.h !== 1) {
    const S = _gs.set(-Hd.sd * 0.2 * fp.bs, -0.37 * fp.bs, 0.02).sub(C), tc = S.dot(dir), perp2 = S.lengthSq() - tc * tc;
    const reach = (fp.la + fp.lc) * fp.bs * 0.92;
    const t = perp2 < reach * reach ? Math.min(0.3, tc + Math.sqrt(reach * reach - perp2)) : tc;
    C.addScaledVector(dir, Math.max(0.1, t)); // (a fist's width clear of the right)
  }
  fp.barGrip(Hd, W, C, dir, [0.86, 0, 0.6, 0.45, 0, 0]);
  return 'tamo';
}
function hookHands(g, C) {
  const fp = g.fp, H = g.held;
  if (fp && !fp._netHooked) {
    fp._netHooked = true;
    const grip = fp.gripPose.bind(fp);
    // both fists on the pole: the right at the butt, the left forward
    // (the left a forearm's length up the pole, however far out the net is reaching)
    fp.gripPose = (obj, kind, data, pose, Hd, W) => (kind === 'tool' && data?.id === 'tamo' ? netGrip(fp, obj, Hd, W) : grip(obj, kind, data, pose, Hd, W));
    // the crouch: down on one knee at the edge, looking where the net goes (Player.update restores the camera)
    const lean = fp.leanIn.bind(fp);
    fp.leanIn = (dt, on) => {
      lean(dt, on);
      const S = C.sc, want = on && !!S && S.t < S.dur - 0.3;
      fp.netK = (fp.netK || 0) + ((want ? 1 : 0) - (fp.netK || 0)) * (1 - Math.exp(-dt * (want ? 4.5 : 3.5)));
      if (fp.netK < 1e-3 || !on) return;
      const k = smooth(fp.netK), cam = g.camera, yaw = g.player.yaw;
      const fw = 0.26 + (C.outL || 0); // (down on one knee, leaning out as far as the pole needs)
      cam.position.x -= Math.sin(yaw) * fw * k; cam.position.z -= Math.cos(yaw) * fw * k; cam.position.y -= 0.55 * k;
      const w = C.look, dx = w.x - cam.position.x, dz = w.z - cam.position.z, dy = w.y - cam.position.y;
      const look = Math.max(-1.2, Math.atan2(dy, Math.hypot(dx, dz)));
      cam.rotateX((look - g.player.pitch) * k * 0.75);
      cam.updateMatrixWorld();
    };
  }
  if (H && !H._netHooked) {
    H._netHooked = true;
    const hu = H.update.bind(H);
    H.update = (dt) => { hu(dt); C.netTick(dt); };
  }
}

// ------------------------------------------------------------------ debug (dbg.riverClean)
function debug(g, C) {
  const Q = () => g.sideQuests;
  const api = {
    C,
    state: () => ({ step: C.step(), st: JSON.parse(JSON.stringify(C.st)), floats: Object.keys(C.pcs), drifting: Object.values(C.pcs).filter((p) => p.drift).length, scoop: !!C.sc, money: g.state.money }),
    /** Jump to a step (0..2), 3 = done. */
    quest(step = 0) {
      if (!Q().isActive(QID) && !Q().isDone(QID)) Q().start(QID);
      if (step >= 3) { if (Q().isActive(QID)) Q().complete(QID); return 'done'; }
      if (step > Q().stepIndex(QID)) Q().advance(QID, step);
      C.sync();
      return Q().stepIndex(QID);
    },
    /** Everything drifting catches in the reeds now. */
    snag() { for (const P of Object.values(C.pcs)) P.drift = null; return Object.keys(C.pcs); },
    piece: (id) => C.pcs[id]?.hit || null,
    bin: (kind) => C.bins[kind]?.children.find((c) => c.name === 'bin-hit') || null,
    loose: (id) => [...g.items.list].find((e) => e.kind === 'tool' && e.data.id === id) || null,
    week() { C.st.last -= 7; C.maybeRound(); return C.st.round; },
    spots: { RB, BINS },
  };
  let tries = 0;
  const attach = () => {
    if (g.debug) g.debug.riverClean = api;
    if (typeof window !== 'undefined' && window.dbg) { window.dbg.riverClean = api; return; }
    if (++tries < 400) setTimeout(attach, 500);
  };
  attach();
}
