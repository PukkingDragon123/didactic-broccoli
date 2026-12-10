// Side quest: chores at the riverside shrine for Mr. Mizuno, its keeper (src/npc/riverside.js), once the west side is
// open (Tetsu's tunnel: src/npc/punk.js). Three small jobs, each with its own first-person bit:
//   1. sweep the camphor's fallen leaves off the approach with his bamboo houki (the lane clean-up's sweep, reused:
//      src/life/jobs/sweep.js): hand-pixelled leaf piles (public/img/tex/leaf_piles.png, tools/bake-leaves.py) shrink
//      under the broom and flurry into his wicker basket; carry the basket in both hands and tip it into the leaf bin;
//   2. refill the fortune box: the banded bundle of slips (a physics prop) from the shelf under the stand, the free hand
//      flips the box's lid up, in they go. Fortunes (¥100, src/plugins/river.js) can be drawn again;
//   3. shoo the jungle crows off the rice-cake offerings (src/animals/crow.js): they hop about the gravel, one at a
//      time pecks a cake loose and flies off with it; clap twice and wave (first-person) and they go up onto the
//      torii and the camphor, cawing, and come back down after a while.
// Then back to him: ¥1200, and the houki is yours. Afterwards the crows keep coming (he puts new cakes out every day).
// Models: art/lowpix/world/made/r7_props.py (houki, slips, the slip box and its lid, sanbō, maru mochi); the crow:
// art/lowpix/animals/crow.py. Saved: game.state.shrine = { mochi, mochiDay, shoo }, the quest's own data (swept piles,
// basket taken). Debug: dbg.chores.state() / .quest(step) / .go(where) / .crows() / .shoo()
import * as THREE from 'three';
import { Game } from '../game/Game.js';
import { ensureState } from '../game/stateExt.js';
import { audio } from '../core/audio.js';
import { TOOLS } from '../data/tools.js';
import { POSES } from '../game/Held.js';
import { defineIcon } from '../gfx/icons.js';
import { propMesh } from '../world/props.js';
import { lpModel } from '../kit/place.js';
import { StreetSweep } from '../life/jobs/sweep.js';
import { RIVER_PEOPLE } from '../npc/riverside.js';
import { punkState } from '../npc/punk.js';
import { loadCrow, Crows } from '../animals/crow.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const sfx = (n, o) => { try { audio.play(n, o); } catch { /* audio not ready */ } };

export const QID = 'shrine_chores';
/** The west side is open (Tetsu's favour done, or his toll gone for good). */
export const westOpen = (g) => !!(punkState(g).done || g.sideQuests?.isDone('tetsu_mika'));

// ------------------------------------------------------------------ the layout (src/world/River.js: the sandō runs down x -41 from the torii at z 2.4 to the hall at z -8.2)
// leaf piles: [size, x, z]; on the paving (|x + 41| < 0.74) they sit on its top (y 0.03), else on the raked gravel
const PILES = [['big', -41.15, 0.35], ['small', -40.45, -1.35], ['big', -41.35, -3.15], ['small', -40.8, -4.85], ['small', -42.2, -0.75], ['small', -39.8, -3.55]];
const onPaving = (x) => Math.abs(x + 41) < 0.74;
const BASKET = [-39.95, -2.35, 0.4]; // his basket by the approach [x, z, yaw]; after the dump it stands by the bin
const BASKET2 = [-43.35, -6.7, -0.5];
const BIN = [-43.9, -7.25]; // the leaf bin: a galvanised can left of the hall
const BIN_H = 0.62;
const BOX = { p: [-37.53, 0.902, -4.02], tilt: -0.12, ry: -Math.PI / 2 }; // the slip box on the stand's sloping top
const SHELF = [-37.56, 0.166, -4.27]; // the stand's bottom shelf
const SANBO = [-42.35, 0.733, -8.62]; // the offering stand on the hall's plinth, left of the offering box
const LEDGE = [-42.02, 0.733, -8.48]; // where a crow lands to get at it
const PERCHES = [[-42.45, 3.85, 2.4, Math.PI * 0.95], [-39.55, 3.85, 2.4, -Math.PI * 0.95], [-43.25, 3.88, 2.4, Math.PI], [-41.05, 4.81, -9.5, 0.4]];
const YARD = { x0: -43.0, x1: -39.4, z0: -7.95, z1: -4.7, avoid: [[-41.5, -40.5, -7.75, -7.15]] };
const LEAF_C = [0x9a4a22, 0xb8762c, 0xc89a48, 0x8a5a2a, 0x6e7a32, 0xa83a1e];

// ------------------------------------------------------------------ tools, poses, icons (at import: the save restores them)
Object.assign(TOOLS, {
  houki: { name: 'Bamboo Houki', icon: 'houki', prop: 'take_houki', desc: 'Mr. Mizuno\'s broom: split bamboo twigs bound to a cane. Hold click on the leaves.', keep: true, hand: 1.57, pose: 'houki', lie: [Math.PI / 2, 0] },
  leaf_basket: { name: 'Basket of Leaves', icon: 'leaf_basket', prop: 'leaf_basket', desc: 'Mr. Mizuno\'s wicker basket, full of camphor leaves. The bin by the hall.', hand: 0.4, pose: 'leaf_basket' },
  mikuji_slips: { name: 'Fortune Slips', icon: 'mikuji_slips', prop: 'mikuji_slips', desc: 'A banded bundle of folded fortunes for the box on the stand.', hand: 0.085 },
});
// the houki at its real 1.57 m: held in both hands with its head on the ground in front (houkiTick, every frame;
// this pose is only where a pick-up or a slot change brings it, kept up to date by the tick)
POSES.houki = { pos: new THREE.Vector3(0.1, -0.9, -0.9), rot: new THREE.Euler(0.4, 0, 0) };
// the basket low in front in both hands, tipped a little toward you so you see the leaves
POSES.leaf_basket = { pos: new THREE.Vector3(0.0, -0.3, -0.46), rot: new THREE.Euler(0.55, 0.08, 0) };

function grid() {
  const g = Array.from({ length: 24 }, () => Array(24).fill('.'));
  const px = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < 24 && y < 24) g[y][x] = c; };
  const line = (x0, y0, x1, y1, c) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) px(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, c); };
  const rect = (x, y, w, h, c) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) px(i, j, c); };
  return { g, px, line, rect, rows: () => g.map((r) => r.join('')) };
}
{
  // the houki: a bamboo cane on the slant with its nodes, the cord binding, a fan of brown twigs
  const G = grid();
  for (let i = 0; i < 13; i++) { const x = 21 - i * 0.78, y = 1 + i * 0.86; G.px(x, y, 'K'); G.px(x - 1, y, i % 4 === 0 ? 'n' : 'B'); G.px(x - 1, y + 1, 'b'); G.px(x + 1, y, 'K'); }
  const fx = 10.5, fy = 12.5;
  for (let k = 0; k < 9; k++) { const a = 2.0 + k * 0.13, L = 9 + (k % 3); G.line(fx, fy, fx + Math.cos(a) * L, fy + Math.sin(a) * L, k % 2 ? 'T' : 't'); }
  for (let k = 0; k < 9; k++) { const a = 2.0 + k * 0.13, L = 9 + (k % 3); G.px(fx + Math.cos(a) * (L + 1), fy + Math.sin(a) * (L + 1), 'K'); }
  G.rect(9, 11, 3, 2, 'R'); G.px(9, 11, 'K'); G.px(12, 12, 'K');
  defineIcon('houki', { rows: G.rows(), legend: { K: '#2a1c10', B: '#d8c070', b: '#a08a40', n: '#8a7436', T: '#8a5a2a', t: '#b07a3a', R: '#a03224' } });
}
{
  // the basket: a shallow wicker tray seen from the front and above, heaped with leaves
  const G = grid();
  for (let x = 2; x < 22; x++) for (let y = 13; y < 20; y++) { const e = Math.abs(x - 11.5) / 10.5; if (y > 13 + e * e * 3 && y < 20 - e * 2) G.px(x, y, (x + y) % 3 === 0 ? 'w' : (x * 3 + y) % 5 === 0 ? 'd' : 'W'); }
  for (let x = 2; x < 22; x++) { const e = Math.abs(x - 11.5) / 10.5; G.px(x, 13 + Math.round(e * e * 3) - 1, 'K'); G.px(x, 20 - Math.round(e * 2), 'K'); }
  const L = [[5, 12, 'r'], [7, 10, 'o'], [9, 11, 'y'], [11, 9, 'r'], [13, 10, 'g'], [15, 11, 'o'], [17, 12, 'y'], [10, 13, 'o'], [14, 13, 'r'], [12, 11, 'y'], [8, 13, 'g'], [16, 9, 'r'], [6, 14, 'y'], [18, 14, 'r']];
  for (const [x, y, c] of L) { G.px(x, y, c); G.px(x + 1, y, c); G.px(x + 1, y - 1, c); G.px(x, y + 1, 'K'); }
  defineIcon('leaf_basket', { rows: G.rows(), legend: { K: '#2a1c10', W: '#b8925a', w: '#8a6a3a', d: '#6a4e2a', r: '#a8421e', o: '#c87a2a', y: '#d8a83a', g: '#7a8a3a' } });
}
{
  // the fortune slips: a stack of folded white slips, a red paper band round the middle
  const G = grid();
  for (let k = 0; k < 6; k++) { const y = 15 - k * 2; G.rect(4 + (k % 2), y, 15, 2, k % 2 ? 'w' : 'W'); G.line(4 + (k % 2), y + 1, 18 + (k % 2), y + 1, 's'); }
  G.rect(10, 5, 4, 12, 'R'); G.rect(10, 5, 1, 12, 'r');
  for (let y = 4; y < 18; y++) { G.px(3, y, 'K'); G.px(20, y, 'K'); }
  G.line(4, 4, 19, 4, 'K'); G.line(4, 17, 19, 17, 'K');
  defineIcon('mikuji_slips', { rows: G.rows(), legend: { K: '#2a2420', W: '#f6f2e6', w: '#e6e0d0', s: '#bab2a0', R: '#c43a2a', r: '#e8604a' } });
}

// ------------------------------------------------------------------ the quest
const QUEST = {
  id: QID, title: 'Leaves, slips and crows', giver: 'kannushi', giverName: 'Mr. Mizuno', color: '#9ab0d8',
  steps: [
    { text: 'Sweep the leaves off the approach', sub: (g, q) => `${PILES.length - (q.data.swept?.length || 0)} piles left · hold click with the houki`, check: (g, q) => (q.data.swept?.length || 0) >= PILES.length },
    { text: 'Tip the leaves into the bin by the hall', sub: 'Carry his basket over in both hands', on: 'shrineLeaves' },
    { text: 'Refill the fortune box', sub: 'New slips on the shelf under the stand', on: 'omikujiFilled' },
    { text: 'Shoo the crows off the offerings', sub: 'Clap at them when they come down', on: 'crowsShooed' },
    { text: 'Tell Mr. Mizuno', sub: 'The approach in the morning, the hall in the afternoon', talk: 'kannushi' },
  ],
  reward: { money: 1200, text: 'Mr. Mizuno\'s houki is yours' },
  onStep: (g, q, done) => { if (done === 2) g.shrineChores?.crowsDown(); },
};

// Mr. Mizuno: the offer, the jobs as they come, the thanks (spliced in before his usual questions); his own broom stays
// in the shed while you have his houki
const MZ = RIVER_PEOPLE.find((d) => d.id === 'kannushi');
if (MZ && !MZ._chores) {
  MZ._chores = true;
  const chat0 = MZ.chat;
  MZ.chat = (L, n, o) => {
    const r = chat0(L, n, o), add = mizunoLines(L.game, n);
    if (add?.length && Array.isArray(r?.start)) { const i = r.start.findIndex((s) => s && typeof s === 'object' && s.choose); r.start.splice(i < 0 ? r.start.length : i, 0, ...add); }
    return r;
  };
  const sweep0 = MZ.acts.sweep;
  MZ.acts.sweep = function* (n) {
    if (this.game.sideQuests?.isActive(QID)) { yield* MZ.acts.tend.call(this, n); return; }
    yield* sweep0.call(this, n);
  };
}

function lendHouki(g) {
  if (g.held.has('houki') || [...g.items.list].some((e) => e.kind === 'tool' && e.data.id === 'houki')) return;
  if (!g.held.giveTool('houki')) { const p = g.player.pos; g.items.spawnTool({ id: 'houki' }, V(p.x + 0.4, p.y + 0.05, p.z), 0); }
  sfx('pickup', { vol: 0.6 });
}

function mizunoLines(g) {
  const Q = g.sideQuests;
  if (!Q) return null;
  if (!Q.isActive(QID) && !Q.isDone(QID)) {
    if (!westOpen(g)) return null;
    return [
      'Since the boy stopped sitting in the tunnel, people come down here again. And the camphor drops its leaves as if someone paid it to.',
      'My back is bad this week. Would you help me with three small jobs? The shrine pays.',
      { choose: [
        { text: 'Of course. What needs doing?', then: [
          { quest: QID }, { do: () => lendHouki(g) },
          'The leaves on the approach first. Take my houki. A shop broom only pushes them about.',
          'Sweep them into the basket by the stones, then tip the basket into the bin by the hall. Then I\'ll tell you the rest.',
        ] },
        { text: 'Not today, sorry.', then: ['Another day, then. The leaves aren\'t going anywhere.'] },
      ], time: 14, timeout: 1 },
      { end: 'chores' },
    ];
  }
  if (!Q.isActive(QID)) return null;
  switch (Q.stepIndex(QID)) {
    case 0: return [{ do: () => lendHouki(g) }, pick(['Short strokes. Let the twigs do the work.', 'Push them, don\'t flick them. They go further that way.'])];
    case 1: return ['Good. Now the basket into the bin, the grey can by the hall.'];
    case 2: return ['The fortune box ran dry yesterday. New slips are on the shelf under the stand.', 'Lift the lid and put the bundle in as it is. I\'ll take the band off later.'];
    case 3: return ['And the crows are at the rice cakes again. Clap at them. They hate clapping more than shouting.'];
    case 4: return [
      'The approach is clean, the box is full, and the crows are up on the gate, sulking.',
      'Thank you. It isn\'t much, but the shrine pays its helpers.',
      { advance: QID, rel: 2 },
      'And keep the houki. My wife\'s brother makes them in Chiba. I have three.',
      { end: 'done' },
    ];
    default: return null;
  }
}

// ------------------------------------------------------------------ install
export function install(game) {
  const g = game;
  if (g.visiting) return;
  ensureState(g, 'shrine', { mochi: 3, mochiDay: -1, shoo: 0 });
  g.sideQuests?.define(QUEST);
  hookHands(g);
  Game.late.push(late);
}

function late(game) {
  const g = game;
  if (g.visiting || !g.river || g.shrineChores) return;
  const C = g.shrineChores = new Chores(g);
  Game.updaters.push((gg, dt) => C.update(dt));
  hookHouki(g);
  debug(g, C);
}

// the leaf texture (hand-pixelled piles: tools/bake-leaves.py) and cards cut from it
let LEAF_MAT = null;
function leafMat() {
  if (LEAF_MAT) return LEAF_MAT;
  const base = import.meta.env?.BASE_URL ?? '/';
  const t = new THREE.TextureLoader().load(`${base}img/tex/leaf_piles.png`);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
  LEAF_MAT = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, name: 'leaf_piles' });
  return LEAF_MAT;
}
/** A flat card of leaves (w x d m) cut from the atlas (rect: [x, y, w, h] px of 1024 x 512), lying on the ground. */
function leafCard(w, d, [x, y, ww, hh], round = false) {
  const geo = round ? new THREE.CircleGeometry(w / 2, 24) : new THREE.PlaneGeometry(w, d);
  geo.rotateX(-Math.PI / 2);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * ww) / 1024, 1 - (y + (1 - uv.getY(i)) * hh) / 512);
  const m = new THREE.Mesh(geo, leafMat());
  m.receiveShadow = true; m.name = 'leaves';
  return m;
}

const hitMat = new THREE.MeshBasicMaterial({ visible: false });
class Chores {
  constructor(game) {
    const g = this.game = game;
    this.st = g.state.shrine;
    this.root = new THREE.Group(); this.root.name = 'shrine-chores';
    g.river.deep.add(this.root);
    this.busy = false;
    this.sweep = null; this.crows = null; this.crowT = 0;
    this.build();
    this.hooks();
  }
  get Q() { return this.game.sideQuests; }
  step() { return this.Q?.isActive(QID) ? this.Q.stepIndex(QID) : this.Q?.isDone(QID) ? 99 : -1; }
  data() { return this.Q?.data(QID) || {}; }
  hit(w, h, d, x, y, z, handler, parent = this.root) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hitMat);
    m.position.set(x, y + h / 2, z); m.name = 'chores-hit';
    parent.add(m);
    this.game.interaction.add(m, { reach: 2.4, noHighlight: true, ...handler });
    return m;
  }

  // ---------------------------------------------------------------- the props
  build() {
    const g = this.game, R = this.root;
    // his basket, with the swept leaves heaping up in it
    this.basket = new THREE.Group();
    this.basket.add(lpModel('basket', 0, 0, 0, { cast: true }));
    this.heap = leafCard(0.33, 0.24, [200, 200, 132, 96]);
    this.heap.position.y = 0.03; this.heap.visible = false;
    this.basket.add(this.heap);
    this.basket.position.set(BASKET[0], 0.007, BASKET[1]); this.basket.rotation.y = BASKET[2];
    R.add(this.basket);
    this.basketHit = this.hit(0.46, 0.2, 0.38, 0, 0, 0, {
      hint: () => this.basketHint(),
      use: () => { this.takeBasket(); return false; },
    }, this.basket);
    // the leaf bin (the galvanised can from the shop's yard), its heap showing over the rim once you've tipped them in
    R.add(lpModel('bin_metal', BIN[0], 0.007, BIN[1], { ry: 0.6, size: [0.43, BIN_H, 0.39] }));
    this.binHeap = leafCard(0.36, 0.36, [150, 150, 192, 192], true);
    this.binHeap.position.set(BIN[0], BIN_H - 0.05, BIN[1]); this.binHeap.visible = false;
    R.add(this.binHeap);
    this.hit(0.5, BIN_H + 0.1, 0.5, BIN[0], 0, BIN[1], {
      hint: () => (this.game.held.holding('leaf_basket') ? { key: 'LMB', text: 'Tip the leaves into the bin', sub: 'Mr. Mizuno\'s leaf bin' } : { key: '', text: 'Leaf bin', sub: this.binHeap.visible ? 'Full of camphor leaves' : 'For the leaves off the approach' }),
      use: () => { this.dump(); return false; },
    });
    // the slip box on the fortune stand: its lid on a hinge at the back, the loose slips inside
    const box = this.box = new THREE.Group();
    box.position.set(...BOX.p); box.rotation.set(BOX.tilt, BOX.ry, 0, 'YXZ');
    box.add(lpModel('mikuji_bako', 0, 0, 0, { cast: false }));
    this.fill = lpModel('mikuji_fill', 0, 0.022, 0.002, { cast: false });
    box.add(this.fill);
    this.hinge = new THREE.Group(); this.hinge.position.set(0, 0.1, -0.073);
    this.hinge.add(lpModel('mikuji_bako_lid', 0, 0, 0.073, { cast: false }));
    box.add(this.hinge);
    R.add(box);
    // the offerings: a sanbō on the plinth with three round rice cakes
    const S = this.sanbo = new THREE.Group();
    S.position.set(...SANBO); S.rotation.y = 0.05;
    S.add(lpModel('sanbo', 0, 0, 0, { cast: true }));
    this.mochi = [[-0.034, -0.022], [0.034, -0.02], [0.0, 0.034]].map(([x, z], i) => { const m = lpModel('maru_mochi', x, 0.158, z, { ry: i * 1.3, cast: false }); S.add(m); return m; });
    R.add(S);
    this.piles = new THREE.Group(); this.piles.name = 'leaf-piles';
    R.add(this.piles);
  }

  // ---------------------------------------------------------------- hooks into the fortune stand (src/plugins/river.js)
  hooks() {
    const g = this.game;
    g.omikujiHook = {
      hint: () => {
        if (!this.boxEmpty()) return undefined;
        if (this.busy) return null;
        if (g.held.holding('mikuji_slips')) return { key: 'LMB', text: 'Refill the fortune box', sub: 'Lift the lid, put the bundle in' };
        return { key: '', text: 'The fortune box is empty', sub: this.step() === 2 ? 'The new slips are on the shelf under the stand' : 'Not a slip left in it' };
      },
      blocked: () => {
        if (!this.boxEmpty()) return null;
        if (this.step() === 2 && g.held.holding('mikuji_slips')) { this.refill(); return true; }
        return pick(['Empty. Not a single slip left.', 'Nothing in it but dust.']);
      },
    };
    g.events.on('omikujiDraw', () => this.drawAnim());
    g.events.on('sideQuest', (e) => { if (e.id === QID) this.sync(); });
  }
  boxEmpty() { const k = this.step(); return k >= 0 && k <= 2 && this.Q.isActive(QID); }

  // ---------------------------------------------------------------- state -> world (on load, on every step)
  sync() {
    const g = this.game, k = this.step(), d = this.data();
    // the leaf piles while you're on them
    if (k === 0 && !this.sweep) this.startSweep();
    if (k !== 0 && this.sweep) { this.sweep.dispose(); this.sweep = null; }
    // the basket: by the approach till you pick it up; by the bin once it's tipped
    const swept = d.swept?.length || 0;
    const dumped = k >= 2 || k === 99;
    this.basket.visible = !(k === 1 && d.basket);
    if (dumped) { this.basket.position.set(BASKET2[0], 0.007, BASKET2[1]); this.basket.rotation.y = BASKET2[2]; } else { this.basket.position.set(BASKET[0], 0.007, BASKET[1]); this.basket.rotation.y = BASKET[2]; }
    this.setHeap(dumped ? 0 : k === 1 ? 1 : k === 0 ? swept / PILES.length : 0);
    this.binHeap.visible = dumped;
    // the box: empty till it's refilled; the slips waiting on the shelf
    this.fill.visible = !this.boxEmpty();
    if (k === 2 && !g.held.has('mikuji_slips') && ![...g.items.list].some((e) => e.kind === 'tool' && e.data.id === 'mikuji_slips')) {
      g.items.spawnTool({ id: 'mikuji_slips' }, V(SHELF[0], SHELF[1] + 0.002, SHELF[2]), Math.PI / 2 + 0.2);
    }
    this.showMochi();
  }
  setHeap(f) {
    this.heap.visible = f > 0.01;
    const s = 0.55 + 0.45 * f;
    this.heap.scale.set(s, 1, s);
    this.heap.position.y = 0.022 + 0.05 * f;
  }

  // ---------------------------------------------------------------- 1. the leaves
  startSweep() {
    const g = this.game, q = this.Q.s.active[QID];
    if (!q) return;
    const done = new Set(q.data.swept || []);
    const spots = PILES.map(([id, x, z], i) => [id, x, z, onPaving(x) ? 0.034 : 0.012, i]).filter((s) => !done.has(s[4]));
    this.sweep = new StreetSweep(g, null, null, {
      spots, tool: 'houki', secs: 2.6, petals: true,
      mesh: (id, s) => { const big = id === 'big'; const m = leafCard(big ? 1.5 : 0.85, big ? 1.5 : 0.85, big ? [0, 0, 512, 512] : s[4] % 2 ? [512, 0, 256, 256] : [768, 0, 256, 256]); m.rotation.y = s[4] * 1.7; return m; },
      label: (it, holding) => (holding
        ? { key: 'Hold LMB', text: 'Sweep up the leaves', sub: it.k > 0 ? `${Math.round(it.k * 100)}%` : `${this.sweep.left()} piles left · into his basket` }
        : { key: '', text: 'Fallen camphor leaves', sub: g.held.has('houki') ? 'Hold the houki' : 'Mr. Mizuno\'s houki' }),
      dust: (it) => this.leafPuff(it.m.position, 7, 0.45),
      onSwept: (it) => {
        const qq = this.Q.s.active[QID];
        if (!qq) return;
        (qq.data.swept ||= []).push(it.spot[4]);
        this.flurry(it.m.position);
        this.Q.refresh();
        g.save();
      },
      onClean: () => {},
    });
    this.sweep.start();
    for (const it of this.sweep.items) { it.m.removeFromParent(); this.piles.add(it.m); }
  }
  /** Leaves kicked up by the broom. */
  leafPuff(p, n, r = 0.3) {
    const fx = this.game.effects;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, s = rnd(0.3, 0.9);
      fx.emit({ sprite: 'leaf', x: p.x + Math.cos(a) * r * Math.random(), y: p.y + 0.03, z: p.z + Math.sin(a) * r * Math.random(), vx: Math.cos(a) * s, vy: rnd(0.6, 1.4), vz: Math.sin(a) * s, life: rnd(0.9, 1.5), size: rnd(0.035, 0.05), color: pick(LEAF_C), gravity: 2.6, drag: 1.8, flutter: 0.8, floor: true, fade: 0.3, anim: 'loop', fps: rnd(8, 14) });
    }
  }
  /** A swept pile flies into the basket. */
  flurry(from) {
    const fx = this.game.effects, to = this.basket.getWorldPosition(V(0, 0, 0)).add(V(0, 0.08, 0)), T = 0.8, G = 3.0;
    for (let i = 0; i < 18; i++) {
      const x = from.x + rnd(-0.3, 0.3), z = from.z + rnd(-0.3, 0.3), y = from.y + 0.03, t = T * rnd(0.85, 1.15);
      fx.emit({ sprite: 'leaf', x, y, z, vx: (to.x + rnd(-0.08, 0.08) - x) / t, vy: (to.y - y + 0.5 * G * t * t) / t, vz: (to.z + rnd(-0.06, 0.06) - z) / t, life: t, size: rnd(0.035, 0.05), color: pick(LEAF_C), gravity: G, fade: 0.15, anim: 'loop', fps: rnd(9, 15) });
    }
    this.game.tweens.wait(T, () => { sfx('dust', { pos: to, vol: 0.4 }); this.sync(); });
  }
  basketHint() {
    const k = this.step(), g = this.game;
    if (k === 1) return g.held.canTake() ? { key: 'LMB', text: 'Pick up the basket of leaves', sub: 'Into the bin by the hall with them' } : { key: '', text: 'Basket of leaves', sub: 'Free up a hand (slot) to carry it' };
    if (k === 0) return { key: '', text: 'Mr. Mizuno\'s basket', sub: 'Sweep the leaves toward it' };
    return null;
  }
  takeBasket() {
    const g = this.game, q = this.Q.s.active[QID];
    if (this.step() !== 1 || !q || q.data.basket || !g.held.canTake()) return;
    if (!g.held.giveTool('leaf_basket', { fill: 1 })) return;
    q.data.basket = 1;
    sfx('bagRustle', { vol: 0.6 });
    this.dress();
    this.sync();
    g.save();
  }
  /** The tip: carried over the bin, turned over, the leaves pour out. */
  dump() {
    const g = this.game, H = g.held;
    if (!H.holding('leaf_basket') || H.busy || this.busy) return;
    const to = V(BIN[0], BIN_H + 0.28, BIN[1]);
    const yaw = Math.atan2(to.x - g.player.pos.x, to.z - g.player.pos.z);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-2.1, yaw + Math.PI, 0, 'YXZ'));
    this.busy = true;
    H.putTo(to, q, (obj) => {
      const p = obj.getWorldPosition(V(0, 0, 0));
      obj.parent?.remove(obj);
      const fx = g.effects;
      for (let i = 0; i < 26; i++) fx.emit({ sprite: 'leaf', x: p.x + rnd(-0.14, 0.14), y: p.y + rnd(-0.05, 0.05), z: p.z + rnd(-0.12, 0.12), vx: rnd(-0.2, 0.2), vy: rnd(-0.4, 0.3), vz: rnd(-0.2, 0.2), life: rnd(0.35, 0.6), size: rnd(0.035, 0.05), color: pick(LEAF_C), gravity: 3.2, flutter: 0.4, fade: 0.2, anim: 'loop', fps: 12 });
      sfx('dust', { pos: p, vol: 0.6 }); sfx('bagRustle', { pos: p, vol: 0.5 });
      this.busy = false;
      if (this.step() === 1) g.events.emit('shrineLeaves');
      this.sync();
      g.save();
    }, { dur: 0.75, arc: 0.18 });
  }
  /** Leaves in the basket wherever it is (in your hands, put down, after a reload). */
  dress() {
    const g = this.game;
    const one = (obj, data) => {
      if (!obj || data?.id !== 'leaf_basket' || obj.userData.leafy) return;
      obj.userData.leafy = true;
      const card = leafCard(0.33, 0.24, [200, 200, 132, 96]); // (the holder is in the model's metres, centred: the rim at +0.058)
      card.position.y = 0.022;
      obj.add(card);
    };
    for (const it of g.held.slots) if (it?.kind === 'tool') one(it.obj, it.data);
    for (const e of g.items.list) if (e.kind === 'tool') one(e.obj, e.data);
  }

  // ---------------------------------------------------------------- 2. the fortune box
  lid(open, dur = 0.4, delay = 0) {
    const h = this.hinge, from = h.rotation.x, to = open ? -1.85 : 0;
    this.game.tweens.add({ dur, delay, update: (k) => { h.rotation.x = from + (to - from) * k; }, ease: (k) => (open ? 1 - (1 - k) * (1 - k) : k < 1 ? k * k : 1), done: () => { if (!open) sfx('place', { pos: this.box.position, vol: 0.35 }); } });
  }
  refill() {
    const g = this.game, fp = g.fp, H = g.held;
    if (this.busy || H.busy) return;
    this.busy = true;
    const knob = this.box.localToWorld(V(0, 0.11, 0.07));
    if (fp?.live) fp.play('tap', 0.75, { at: fp.toAnchor(knob, V()), hand: fp.freeHand() }); // (the free hand flips the lid up)
    this.lid(true, 0.4, 0.25);
    sfx('slideDoor', { pos: knob, vol: 0.2 });
    g.tweens.wait(0.7, () => {
      const to = this.box.localToWorld(V(0, 0.07, 0.0)), q = this.box.getWorldQuaternion(new THREE.Quaternion());
      H.putTo(to, q, (obj) => {
        obj.parent?.remove(obj);
        this.fill.visible = true;
        sfx('paper', { pos: to, vol: 0.6 });
        g.tweens.wait(0.45, () => { this.lid(false, 0.3); this.busy = false; });
        g.events.emit('omikujiFilled');
        this.sync();
        g.save();
      }, { dur: 0.5, arc: 0.1, scale: 0.92 });
    });
  }
  /** A fortune drawn: the lid comes up, a hand goes in, the lid drops. */
  drawAnim() {
    const g = this.game, fp = g.fp;
    const inside = this.box.localToWorld(V(0, 0.09, 0.01));
    this.lid(true, 0.35);
    if (fp?.live) fp.play('tap', 1.1, { at: fp.toAnchor(inside, V()), hand: fp.freeHand() });
    g.tweens.wait(1.3, () => this.lid(false, 0.3));
  }

  // ---------------------------------------------------------------- 3. the crows
  async ensureCrows() {
    if (this.crows || this.crowLoading) return;
    this.crowLoading = true;
    try { await loadCrow(); } catch (e) { console.warn('crow model failed', e); return; }
    const g = this.game;
    this.crows = new Crows(g, {
      n: 3, perches: PERCHES, yard: YARD, ground: () => 0.007,
      food: { at: V(...LEDGE), dish: V(SANBO[0], SANBO[1] + 0.16, SANBO[2]), left: () => this.st.mochi, take: () => this.takeMochi() },
      active: () => this.crowsActive(), back: [30, 65],
    });
    this.crows.group.removeFromParent(); this.root.add(this.crows.group);
    for (const b of this.crows.list) {
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.56), hitMat);
      h.position.y = 0.18; h.name = 'crow-hit';
      b.root.add(h);
      g.interaction.add(h, {
        reach: 7, noHighlight: true,
        hint: () => (b.st === 'perch' || (b.fly && b.fly.toPerch) ? { key: '', text: 'A jungle crow', sub: 'Out of reach up there. It\'s watching the rice cakes' } : { key: 'LMB', text: 'Shoo the crows', sub: 'Clap twice and wave' }),
        use: () => { this.shoo(); return false; },
      });
    }
    if (this.step() === 3) this.crowsDown();
  }
  crowsActive() {
    const h = this.game.clock?.hours ?? 12, k = this.step();
    return (k === 3 || k === 99) && h > 6.5 && h < 17.5;
  }
  /** Bring them down soon (the step starts). */
  crowsDown() { for (const b of this.crows?.list || []) if (b.st === 'perch') b.t = Math.min(b.t, rnd(1.5, 6)); }
  takeMochi() {
    if (this.st.mochi <= 0) return null;
    this.st.mochi--;
    this.showMochi();
    const m = propMesh('maru_mochi', { fallbackSize: [0.06, 0.024, 0.06] });
    this.game.save();
    return m;
  }
  showMochi() { this.mochi.forEach((m, i) => { m.visible = i < this.st.mochi; }); }
  /** Clap twice and wave: everything on the ground goes up. */
  shoo() {
    const g = this.game, fp = g.fp, H = g.held;
    if (this.busy || (fp?.act?.name === 'shoo')) return;
    const held = H.item?.obj?.visible ? H.item.obj : null;
    if (held) held.visible = false;
    if (fp?.live) fp.play('shoo', 1.8);
    g.tweens.wait(0.36, () => sfx('clap', { pos: g.player.pos.clone().setY(g.player.pos.y + 1.2), vol: 0.8 }));
    g.monologue?.say(pick(['Shoo! Go on!', 'Hey! Off with you!', 'Go on, get!']), { force: true });
    g.tweens.wait(0.8, () => {
      const n = this.crows ? this.crows.scare(g.player.pos, 10) : 0;
      if (n > 0) { this.st.shoo = (this.st.shoo || 0) + 1; g.events.emit('crowsShooed', { n }); g.save(); }
    });
    g.tweens.wait(1.8, () => { if (held && H.item?.obj === held) held.visible = true; });
  }

  // ---------------------------------------------------------------- every frame
  update(dt) {
    const g = this.game;
    if (!this.synced) { this.synced = true; this.sync(); }
    // he puts new rice cakes out every morning
    const day = g.clock?.day ?? 1;
    if (this.st.mochiDay !== day && (g.clock?.hours ?? 12) >= 6.5) { this.st.mochiDay = day; this.st.mochi = 3; this.showMochi(); }
    if ((this.dressT = (this.dressT || 0) - dt) <= 0) { this.dressT = 0.5; this.dress(); }
    const p = g.player.pos, here = p.x < -33 && !g.places?.where && this.root.parent?.visible !== false;
    if (!here) return;
    const k = this.step();
    if ((k === 3 || k === 99) && !this.crows) this.ensureCrows();
    if (this.crows) {
      const near = Math.hypot(p.x + 41, p.z + 3) < 40;
      this.crows.group.visible = near && (this.crowsActive() || this.crows.list.some((b) => b.st !== 'perch'));
      if (this.crows.group.visible) this.crows.update(dt);
    }
  }
}

// ------------------------------------------------------------------ the hands: the basket in both hands, the shoo
const _A = new THREE.Vector3(), _B = new THREE.Vector3(), _C = new THREE.Vector3();
const F_SIDE = [0.32, 0.3, 0.28, 0.18, 0, 0.3], F_OPEN = [0.02, 0.35, 0.02, 0.02, 0, 0.05], EXT6 = { ext: 0.6 };
const _P = { name: 'pray', t: 0, dur: 1.0, c1: 0.36, c2: 0.78, down: 0.24 };
function hookHands(g) {
  const fp = g.fp;
  if (!fp || fp._choresHooked) return;
  fp._choresHooked = true;
  const grip = fp.gripPose.bind(fp);
  fp.gripPose = (obj, kind, data, pose, Hd, W) => {
    if (kind === 'tool' && data?.id === 'leaf_basket') {
      // flat hands up the outside of the rim, near the front corners, fingers curled over the edge
      const R = Hd.h === 1;
      fp.frame(obj);
      fp.ip(R ? 1 : 0, 0.62, 0.72, _A);
      const palm = fp.idir(R ? -1 : 1, 0, 0, _B);
      _A.addScaledVector(palm, -0.004);
      fp.setGrip(Hd, W, _A, palm, fp.idir(0, 0.35, -1, _C).normalize(), F_SIDE);
      return 'basket';
    }
    if (kind === 'tool' && data?.id === 'houki' && HK.on) return houkiGrip(fp, Hd, W);
    return grip(obj, kind, data, pose, Hd, W);
  };
  const act = fp.actPose.bind(fp);
  fp.actPose = (a, Hd, W) => (a.name === 'shoo' ? shooPose(fp, a, Hd, W, act) : act(a, Hd, W));
}
// ------------------------------------------------------------------ the houki in first person
// A long bamboo broom is held upright-ish in both fists, its head on the ground in front of you: the right fist near the
// top of the cane, the left lower down. Every frame the head's ground point (world) and the right fist's place (view)
// give the cane's line; the broom is laid along it and the fists close on it (houkiGrip). Holding click on a pile, the
// head goes over the pile and sweeps across it: a pressed push right to left, then lifted back.
const HK = { on: false, k: 0, ph: 0, sw: 0, G: new THREE.Vector3(), U: new THREE.Vector3(0.08, -0.28, -0.25), d: new THREE.Vector3(), tip: new THREE.Vector3(), len: 1.5, gap: 0.3, lean: 0 };
const _hl = new THREE.Vector3(), _hc = new THREE.Vector3(), _hg = new THREE.Vector3(), _hw = new THREE.Vector3(), _hx = new THREE.Vector3(), _hz = new THREE.Vector3(), _hp = new THREE.Vector3(), _hs = new THREE.Vector3();
const _hq = new THREE.Quaternion(), _hqa = new THREE.Quaternion(), _hm = new THREE.Matrix4();
function hookHouki(g) {
  const H = g.held;
  if (!H || H._houkiHooked) return;
  H._houkiHooked = true;
  const hu = H.update.bind(H);
  H.update = (dt) => { hu(dt); houkiTick(g, dt); };
}
function houkiTick(g, dt) {
  const H = g.held, it = H.item;
  HK.on = false;
  if (!it || it.kind !== 'tool' || it.data.id !== 'houki' || it.obj.parent !== H.anchor || !it.obj.visible) { HK.k = 0; HK.sw = 0; return; }
  const obj = it.obj, anchor = H.anchor, pl = g.player;
  // sweeping: holding click on a pile (the sweep's hold), the head over it
  const hold = g.interaction.holding, pile = hold?.handler?.hold && hold.obj && !H.busy ? hold.obj : null;
  HK.sw += ((pile ? 1 : 0) - HK.sw) * (1 - Math.exp(-dt * 6));
  if (pile) HK.ph += dt * 1.25;
  const yaw = pl.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  let along = 1.0, side = 0.06, gy = null;
  if (pile) {
    pile.getWorldPosition(_hp);
    const dx = _hp.x - pl.pos.x, dz = _hp.z - pl.pos.z;
    along += (clamp(dx * fx + dz * fz, 0.62, 1.2) - along) * HK.sw;
    side += (clamp(dx * rx + dz * rz, -0.3, 0.4) - side) * HK.sw;
    gy = _hp.y - 0.004;
  }
  // the stroke: a pressed push across (right to left), then lifted back
  const u = HK.ph % 1, push = u < 0.5, v = push ? u / 0.5 : (u - 0.5) / 0.5;
  const e = v * v * (3 - 2 * v), across = (push ? 0.24 - 0.48 * e : -0.24 + 0.48 * e) * HK.sw;
  const lift = push ? 0 : Math.sin(Math.PI * v) * 0.035 * HK.sw;
  along += (push ? 0 : -Math.sin(Math.PI * v) * 0.06) * HK.sw;
  const G = HK.G.set(pl.pos.x + fx * along + rx * (side + across), 0, pl.pos.z + fz * along + rz * (side + across));
  G.y = (gy ?? (pl.groundAt ? pl.groundAt(G.x, G.z) : 0)) + lift;
  // the fan turned partly toward you, trailing the stroke
  const turn = 0.5 + (push ? -0.22 : 0.12) * Math.sin(Math.PI * v) * HK.sw;
  _hw.set(rx * Math.cos(turn) + fx * Math.sin(turn), 0, rz * Math.cos(turn) + fz * Math.sin(turn));
  // into the anchor (view) space
  anchor.updateWorldMatrix(true, false);
  anchor.worldToLocal(_hg.copy(G));
  anchor.getWorldQuaternion(_hqa).invert();
  _hw.applyQuaternion(_hqa);
  const U = HK.U, d = HK.d.subVectors(U, _hg);
  HK.len = Math.min(d.length(), 1.5);
  d.normalize();
  _hx.copy(_hw).addScaledVector(d, -_hw.dot(d)).normalize();
  _hz.crossVectors(_hx, d);
  _hq.setFromRotationMatrix(_hm.makeBasis(_hx, d, _hz));
  // the twig tips (the model's bottom centre) on the ground point
  const m = obj.children[0], s = obj.scale.x;
  _hp.copy(m.position).multiplyScalar(s).applyQuaternion(_hq);
  _hs.copy(_hg).sub(_hp);
  POSES.houki.pos.copy(_hs); POSES.houki.rot.setFromQuaternion(_hq);
  if (H.trans || H.busy) { HK.k = 0; return; }
  HK.k = Math.min(1, HK.k + dt / 0.2);
  const a = HK.k < 1 ? 1 - Math.exp(-dt * 18) : 1 - Math.exp(-dt * 30);
  obj.position.lerp(_hs, a);
  obj.quaternion.slerp(_hq, a);
  HK.tip.copy(_hg);
  // bent at the waist as far as the fists need to reach the cane (the lower one a third of a metre down it), never deep
  const fp = g.fp;
  if (fp) {
    const lu = fp.leanDir(_hl), r = (fp.la + fp.lc) * fp.bs * 0.94;
    const lr = fp.leanFor(fp.hands[1].shoulder, _hc.copy(_hg).addScaledVector(d, HK.len), lu, r);
    const ll = fp.leanFor(fp.hands[0].shoulder, _hc.copy(_hg).addScaledVector(d, HK.len - HK.gap), lu, r);
    HK.lean = Math.min(0.3, Math.max(lr, ll));
  }
  HK.on = true;
}
/** The fists on the cane: the right at its top, the left a third of a metre lower, as far as they reach (you lean in for it). */
function houkiGrip(fp, Hd, W) {
  const right = Hd.h === 1, d = HK.d, tip = HK.tip;
  Hd.lean = HK.lean; // (your real shoulders, leaning in: FPBody solve)
  let t = right ? HK.len : HK.len - HK.gap;
  // the shoulder where solve() has it now (sliding from the view's low shoulders to your real ones as you bend)
  const S = _hs.set(-Hd.sd * 0.2 * fp.bs, -0.37 * fp.bs, 0.02).lerp(Hd.shoulder, Hd.sb).addScaledVector(fp.leanDir(_hl), Hd.bendS || 0).sub(tip);
  const tc = S.dot(d), perp2 = S.lengthSq() - tc * tc;
  const reach = (fp.la + fp.lc) * fp.bs * 0.94;
  if (perp2 < reach * reach) { const h = Math.sqrt(reach * reach - perp2); t = clamp(t, tc - h, tc + h); } else t = tc;
  t = clamp(right ? t : Math.min(t, HK.len - 0.13), 0.75, 1.52); // (the lower fist never on top of the other)
  const C = _hp.copy(tip).addScaledVector(d, t);
  fp.barGrip(Hd, W, C, d, [0.86, 0, 0.6, 0.45, 0, 0]);
  return 'houki';
}
/** Two sharp claps up in front (the shrine clap, quicker), then the right hand up and out, palm flapping at them. */
function shooPose(fp, a, Hd, W, act) {
  const t = a.t;
  if (t < _P.dur) { _P.t = t; return act(_P, Hd, W) ? 'shoo' : null; }
  if (Hd.h !== 1) return null;
  const k = (t - _P.dur) / Math.max(0.01, a.dur - _P.dur), sw = Math.sin((t - _P.dur) * 15);
  const B = fp.basePose(Hd), T = fp.tgt;
  fp.setGrip(Hd, T, _A.set(0.14 + sw * 0.06, 0.0 + Math.abs(sw) * 0.015, -0.4), _B.set(-0.15 + sw * 0.25, 0.05, -1).normalize(), _C.set(sw * 0.35, 1, 0.15).normalize(), F_OPEN, EXT6);
  const w = smooth(k / 0.22) * (1 - smooth((k - 0.72) / 0.28));
  fp.mixPose(W, B, T, w, w, w);
  return 'shoo';
}

// ------------------------------------------------------------------ debug (dbg.chores)
function debug(g, C) {
  const Q = () => g.sideQuests;
  const api = {
    C,
    state: () => ({ step: C.step(), data: JSON.parse(JSON.stringify(C.data())), shrine: { ...g.state.shrine }, crows: C.crows?.list.map((b) => [b.st, +b.pos.x.toFixed(2), +b.pos.y.toFixed(2), +b.pos.z.toFixed(2)]) || null, money: g.state.money }),
    /** Jump to a step (0..4), 5 = done. */
    quest(step = 0) {
      if (!Q().isActive(QID) && !Q().isDone(QID)) Q().start(QID);
      if (step >= 5) { if (Q().isActive(QID)) Q().complete(QID); return 'done'; }
      if (step > Q().stepIndex(QID)) Q().advance(QID, step);
      C.sync();
      return Q().stepIndex(QID);
    },
    piles: () => C.sweep?.items.filter((i) => i.k < 1).map((i) => i.m) || [],
    basket: () => C.basketHit,
    crows: () => C.crows,
    shoo: () => C.shoo(),
    down: () => C.crowsDown(),
    spots: { PILES, BASKET, BIN, BOX, SHELF, SANBO, LEDGE, PERCHES },
  };
  let tries = 0;
  const attach = () => {
    if (g.debug) g.debug.chores = api;
    if (typeof window !== 'undefined' && window.dbg) { window.dbg.chores = api; return; }
    if (++tries < 400) setTimeout(attach, 500);
  };
  attach();
}
