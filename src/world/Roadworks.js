// The roadworks that shut the road to the station from day one (owner: "a construction crew you can pay or do a quest
// to unlock the mall and a new part of the map"). Okubo Construction (大久保組) is relaying the water main from the east
// underpass to the station: barricades with flashing lamps across the road just past the tunnel, a fenced-off square,
// a trench under steel plates, a little excavator, a generator, the crew's prefab hut in the yard. Four men work it:
//   Okubo Tetsuo, the foreman ("Oyakata"): big, patient, haggles a little, hates losing the water board's drawings
//   Gen-san, the old flagman at the barrier: stops you there, naps in the hut at noon
//   Kenta, the young digger in the trench: his daughter Mii-chan collects capsule toys
//   Yasu, on the breaker: can't hear a thing
// Their day: 8-12 work, 12-13 lunch (Gen asleep in the hut, the others with onigiri round the crate table), 13-15 work,
// 15:00 tea (canned coffee, all four), 15:30-18 work, then home down the side street. A paid night shift works to 23.
// Two ways through:
//   pay for the night shift (¥150,000; he comes down to ¥130,000, sometimes ¥120,000): the road opens the next morning;
//   his favour, side quest 'rw_crew' (four steps: three cold drinks for the crew, his lost drawing tube on the lane, flag
//   the pipe truck back through the underpass, a capsule toy for Kenta's daughter): the crew pack up there and then
//   (a cutscene), and Okubo drops by the station square some evenings after.
// Open: the barricades, the fence, the trench and the site go; the trench is patched, the yard is a little car park,
// the square comes to life (src/world/Station.js setOpen). Saved: game.state.roadworks (ensureState).
//   buildRoadworks(game, station) -> { update(dt), isOpen, open(why), state, crew, phase(), pay(v), ... }
import * as THREE from 'three';
import { ST } from './stationLayout.js';
import { lpModel } from '../kit/place.js';
import { carBody, parkedCar } from './carModels.js';
import { Npc } from '../npc/Npc.js';
import { Human } from '../people/Human.js';
import { dressHuman } from '../people/cosmetics.js';
import { makeSpec } from '../people/presets.js';
import { createCharacter } from '../npc/looks.js';
import { talk as voiceOf } from '../people/voice.js';
import { GESTURES, EXTRA_POSES } from '../people/gestures.js';
import { POSES } from '../game/Held.js';
import { DRINK_IDS, FOODS } from '../needs/foods.js';
import { audio, SOUNDS } from '../core/audio.js';
import { formatYen } from '../core/util.js';
import { ensureState } from '../game/stateExt.js';
import { canMesh, holdIn, free } from '../npc/streetProps.js';
import { crowdOf } from '../people/crowd.js';
import { getItem } from '../data/series/index.js';
import * as SG from './stationSigns.js';
import { hdMap } from '../gfx/hdtex.js';
import { buildExcavator } from './excavator.js';

const PI = Math.PI;
const V = (x, z, y = 0) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sfx = (name, o) => { try { audio.play(name, o); } catch { /* audio not ready */ } };
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

export const QUEST = 'rw_crew';
export const PRICE = 150000;
const BX = ST.BARRIER, TR = ST.TRENCH;

// ------------------------------------------------------------------ sounds (8-bit synth, like the rest)
if (!SOUNDS.rwBreaker) SOUNDS.rwBreaker = (a, t, o) => {
  for (let i = 0; i < 12; i++) {
    a.burst(o, t + i * 0.034, { dur: 0.022, vol: 0.3, type: 'bandpass', f: 480 + Math.random() * 300, q: 0.8 });
    a.burst(o, t + i * 0.034, { dur: 0.01, vol: 0.1, type: 'highpass', f: 2400 });
  }
};
if (!SOUNDS.rwBeep) SOUNDS.rwBeep = (a, t, o) => { a.tone(o, t, { type: 'square', f: 1180, dur: 0.3, vol: 0.08, attack: 0.004 }); };
if (!SOUNDS.rwClank) SOUNDS.rwClank = (a, t, o) => { a.burst(o, t, { dur: 0.09, vol: 0.4, type: 'bandpass', f: 900, q: 2.5 }); a.bell(o, t, 640, { dur: 0.4, vol: 0.05, partials: [1, 2.7, 5.1], decays: [1, 0.5, 0.3] }); };

// ------------------------------------------------------------------ work poses (src/people/gestures.js EXTRA_POSES)
// Arm targets: wrist positions in chest space (+x own left, +y up from the waist, +z forward; metres for 1.72 m).
Object.assign(GESTURES, {
  rw_dig: { dur: Infinity },
  rw_hammer: { dur: Infinity },
  rw_flag: { dur: Infinity },
  rw_nap: { dur: Infinity, expr: 'sleepy' },
  rw_carry: { dur: Infinity },
});
const arm = (x, y, z, px, py, pz, hx = 0, hy = 0, hz = 0) => ({ t: [x, y, z], p: [px, py, pz], hand: [hx, hy, hz] });
const frame = (h) => { const P = h.P, k = P.H / 1.72; return { P, sx: P.shX, sy: P.shoulderY - P.waistY, chin: P.chin - P.waistY, zf: P.zf, m: (v) => v * k }; };
/** Keyframes [u, R xyz, L xyz, spine, chestYaw] blended over a cycle. */
function keys(list, u) {
  let i = 0;
  while (i < list.length - 2 && u > list[i + 1][0]) i++;
  const a = list[i], b = list[i + 1], k = smooth((u - a[0]) / Math.max(1e-6, b[0] - a[0]));
  const mix = (x, y) => x.map((v, j) => v + (y[j] - v) * k);
  return { R: mix(a[1], b[1]), L: mix(a[2], b[2]), sp: a[3] + (b[3] - a[3]) * k, cy: a[4] + (b[4] - a[4]) * k };
}
// The shovel stroke: [u, L (the lower hand, forward on the shaft), the shaft's direction (blade to grip, chest space),
// spine bend, chest twist]. The right hand holds the grip 0.45 m up the shaft from the left, so both stay on it; the
// shovel itself is placed from the left hand along the same direction (placeTools).
const DIG = [
  [0.0, [0.0, -0.28, 0.42], [-0.3, 0.62, -0.72], 0.3, 0], // ready
  [0.3, [0.0, -0.42, 0.5], [-0.22, 0.8, -0.56], 0.55, 0], // in
  [0.45, [0.0, -0.36, 0.46], [-0.3, 0.5, -0.81], 0.5, 0], // lever
  [0.65, [0.02, -0.12, 0.44], [-0.45, 0.4, -0.8], 0.3, 0.1], // lift
  [0.8, [0.2, 0.0, 0.46], [-0.6, 0.35, -0.72], 0.2, 0.5], // throw over the left
  [1.0, [0.0, -0.28, 0.42], [-0.3, 0.62, -0.72], 0.3, 0],
];
const GRIP = 0.45; // m from the lower hand to the grip
Object.assign(EXTRA_POSES, {
  // a shovel: push in, lever, lift and throw the spoil over the left shoulder, back
  rw_dig(t, h, g) {
    const { m } = frame(h);
    const K = keys(DIG, (t % 2.6) / 2.6);
    const L = K.R, d = K.L, n = Math.hypot(d[0], d[1], d[2]) || 1; // (keys() names the two columns R and L)
    g.hands = { R: null, L: null };
    g.L = arm(m(L[0]), m(L[1]), m(L[2]), 1, -0.6, -0.4, 0.2, 0, -0.3);
    g.R = arm(m(L[0] + d[0] / n * GRIP), m(L[1] + d[1] / n * GRIP), m(L[2] + d[2] / n * GRIP), -1, -0.4, -0.5, 0.2, 0, 0.3);
    h.rwShaft = [d[0] / n, d[1] / n, d[2] / n, K.sp * 1.4, K.cy]; // (placeTools: the shovel along it)
    g.spine[0] = K.sp; g.chest[0] = K.sp * 0.4; g.chest[1] = K.cy; g.head[0] = 0.25 - K.sp * 0.2; g.head[1] = K.cy * 0.4;
    g.hips[2] = -m(0.03) * K.sp;
    g.eyes = [0, 1.2];
  },
  // two hands on the breaker's T-handle, leaning into it; the whole body hums with it
  rw_hammer(t, h, g, o) {
    const { m } = frame(h);
    const on = o?.off ? 0 : 1, j = Math.sin(t * 61) * m(0.007) * on, j2 = Math.sin(t * 47 + 1) * m(0.005) * on;
    g.hands = { R: null, L: null };
    g.R = arm(-m(0.23), -m(0.08) + j, m(0.36), -1, -0.3, -0.7, 0, -1.3, 0);
    g.L = arm(m(0.23), -m(0.08) + j2, m(0.36), 1, -0.3, -0.7, 0, 1.3, 0);
    g.spine[0] = 0.2; g.chest[0] = 0.1 + j * 4; g.head[0] = 0.32 + j2 * 6; g.hips[1] = j * 0.6;
    g.eyes = [0, 1.4];
  },
  // the flagman: the flag held up and out at his side; every so often it sweeps round (keep moving / slow down)
  rw_flag(t, h, g, o) {
    const { m } = frame(h);
    const c = t % 9, w = o?.wave ? 1 : c < 2.8 ? smooth(c / 0.4) * (1 - smooth((c - 2.4) / 0.4)) : 0;
    const sw = Math.sin(t * 5.2) * w;
    g.hands = { R: null, L: null };
    g.R = arm(-m(0.3) - m(0.12) * w + sw * m(0.05), -m(0.16) + m(0.44) * w + Math.abs(sw) * m(0.06), m(0.14) + m(0.1) * w + sw * m(0.12), -1, -0.8, -0.2, 0, -0.5, -0.2 - sw * 0.5);
    g.L = arm(m(0.05), -m(0.2), -m(0.13), 1, 0.2, 0.9);
    g.chest[1] = -0.08 * w; g.head[1] = -0.05 + 0.1 * w;
    h.flagSweep = sw;
  },
  // asleep sitting up: arms folded, chin on the chest
  rw_nap(t, h, g) {
    const { m } = frame(h);
    const nod = Math.max(0, Math.sin(t * 0.7)) ** 3;
    g.R = arm(m(0.1), -m(0.06), m(0.18), -1, -0.2, -0.8, 0.2, 0.9, 0);
    g.L = arm(-m(0.1), -m(0.09), m(0.19), 1, -0.2, -0.8, 0.2, -0.9, 0);
    g.head[0] = 0.48 + nod * 0.12; g.neck[0] = 0.2; g.head[2] = 0.14 + Math.sin(t * 0.3) * 0.05;
    g.chest[0] = -0.06; g.spine[0] = -0.1;
  },
  // something long carried at the right side (a shovel, the flag), the other arm swinging free
  rw_carry(t, h, g) {
    const { m } = frame(h);
    g.hands = { R: null, L: null };
    g.R = arm(-m(0.2), -m(0.2), m(0.12), -1, -0.3, -0.6, 0, -0.6, 0);
  },
});

// ------------------------------------------------------------------ the crew
const CREW = [
  {
    id: 'rw_okubo', name: 'Okubo', role: 'Foreman, Okubo Construction', stranger: 'the foreman', seed: 11, voice: { base: 92, duty: 0.5 }, tts: { pitch: 0.8, rate: 0.96 },
    spec: (s) => {
      Object.assign(s, { H: 1.71, build: 1.17, belly: 0.65, walk: { style: 'heavy' } });
      s.hair = { style: 'buzz', col: [46, 42, 40], hi: [120, 122, 140] };
      Object.assign(s.face, { stubble: 0.55, wrinkles: 1 });
      s.hat = { kind: 'hardhat', col: [240, 240, 236] };
      s.top = { kind: 'workjacket', col: [44, 54, 84], sleeve: 'long' };
      s.bottom = { kind: 'tobi', col: [38, 42, 58] };
      s.shoes = { kind: 'tabi', col: [30, 30, 34] };
    },
  },
  {
    id: 'rw_gen', name: 'Gen', role: 'Flagman', stranger: 'the old flagman', seed: 23, voice: { base: 118, duty: 0.4 }, tts: { pitch: 0.9, rate: 0.9 },
    spec: (s) => {
      Object.assign(s, { age: 'elder', H: 1.6, build: 0.95, belly: 0, walk: { style: 'elder', hunch: 0.4 } });
      s.hair = { style: 'short', col: [178, 178, 172], grey: 1, hi: [250, 250, 248] };
      Object.assign(s.face, { stubble: 0.3, wrinkles: 1, spots: 1 });
      s.hat = { kind: 'hardhat', col: [234, 196, 54] };
      s.top = { kind: 'workjacket', col: [128, 120, 90], sleeve: 'long' };
      s.bottom = { kind: 'tobi', col: [62, 58, 50] };
    },
  },
  {
    id: 'rw_kenta', name: 'Kenta', role: 'Digger', stranger: 'the young digger', seed: 37, voice: { base: 168, duty: 0.5 }, tts: { pitch: 1.06, rate: 1.05 },
    spec: (s) => {
      Object.assign(s, { H: 1.75, build: 1.03, belly: 0 });
      s.hair = { style: 'buzz', col: [30, 26, 24], hi: [110, 112, 140] };
      Object.assign(s.face, { stubble: 0.15 });
      s.hat = { kind: 'headband', col: [240, 240, 236] };
      s.top = { kind: 'tee', col: [236, 234, 226], print: 'none', tuck: true, haramaki: [138, 118, 82] };
      s.bottom = { kind: 'tobi', col: [70, 88, 62] };
    },
  },
  {
    id: 'rw_yasu', name: 'Yasu', role: 'On the breaker', stranger: 'the man on the breaker', seed: 53, voice: { base: 132, duty: 0.5 }, tts: { pitch: 0.95, rate: 1.0 },
    spec: (s) => {
      Object.assign(s, { H: 1.68, build: 1.12, belly: 0.2 });
      s.hair = { style: 'short', col: [40, 34, 30], hi: [120, 118, 140] };
      Object.assign(s.face, { stubble: 0.7 });
      s.hat = { kind: 'hardhat', col: [234, 196, 54] };
      s.top = { kind: 'workjacket', col: [98, 98, 96], sleeve: 'long' };
      s.bottom = { kind: 'tobi', col: [30, 32, 44] };
    },
  },
];
function crewHuman(d) {
  const spec = makeSpec('construction', d.seed);
  d.spec(spec);
  const h = new Human(spec, { lazy: true });
  h.npcProps = {};
  dressHuman(h, {});
  return h;
}

// ------------------------------------------------------------------ the site's layout (world metres)
const LX = 44.15; // the strip of road between the barricades and the trench, where the crew come to talk
const POST = [LX, 6.42, -PI / 2]; // Gen with his flag, just behind the barricades
const PIT = [46.1, 8.05, -PI / 2]; // Kenta, down in the trench (y -0.9)
const PIT_IN = V(47.62, 8.0); // the foot of the stepladder in the trench
const BREAK = [49.88, 7.3, -PI / 2]; // Yasu on the breaker, cutting the asphalt east of the trench
const BREAKER = V(49.46, 7.3);
const OK_SPOTS = [[49.0, 12.2, -PI / 2], [46.4, 6.42, 0], [50.9, 11.35, PI]]; // Okubo's rounds
// seats round the crate table in the yard: [x, z, facing, approach x, approach z]
const SEATS = { rw_okubo: [41.35, 4.6, PI / 2, 40.85, 4.2], rw_yasu: [43.25, 4.6, -PI / 2, 43.8, 4.6], rw_kenta: [42.3, 5.36, PI, 42.88, 5.45], rw_gen: [42.3, 3.86, 0, 42.3, 3.38] };
const NAP = [39.5, 0.86, 0]; // the bench along the hut's back wall (floor 0.322, seat 0.722)
const HUT_FLOOR = 0.322, SEAT_Y = 0.508, PIT_Y = -0.9;
const GONE = V(62.0, -9.2);
// the little graph the crew walk on inside the closed site (straight lines between these)
const NODES = {
  hub: V(LX, 5.3), nw: V(LX, 12.2), se: V(48.62, 6.43), ne: V(48.62, 12.2), pit: V(48.45, 8.0), // (nw-ne: over the plates)
  ys: V(43.9, 3.38), yw: V(40.85, 3.38), hut: V(39.65, 3.5), o1: V(44.5, 4.6), o2: V(59.4, 4.4), o3: V(61.8, 2.0), gone: GONE.clone(),
};
// (Gen's post blocks the strip's south end: the way round to it is over the plates, from nw)
const EDGES = [['hub', 'se'], ['se', 'ne'], ['ne', 'nw'], ['se', 'pit'], ['hub', 'ys'], ['ys', 'yw'], ['yw', 'hut'], ['hub', 'o1'], ['o1', 'o2'], ['o2', 'o3'], ['o3', 'gone']];
const ADJ = {};
for (const [a, b] of EDGES) { (ADJ[a] ||= []).push(b); (ADJ[b] ||= []).push(a); }
function nearestNode(p) {
  let best = null, bd = Infinity;
  for (const [k, v] of Object.entries(NODES)) { const d = Math.hypot(v.x - p.x, v.z - p.z); if (d < bd) { bd = d; best = k; } }
  return best;
}
/** Waypoints from a to b over the site graph (a and b are Vector3s; the nodes nearest each are the way on and off). */
function sitePath(a, b) {
  const s = nearestNode(a), e = nearestNode(b);
  const prev = { [s]: null }, q = [s];
  while (q.length) { const k = q.shift(); if (k === e) break; for (const n of ADJ[k] || []) if (!(n in prev)) { prev[n] = k; q.push(n); } }
  const chain = [];
  for (let k = e; k; k = prev[k]) chain.unshift(k);
  const pts = chain.map((k) => NODES[k].clone());
  // skip the first node when b is closer to the second one than a is (walking back on yourself)
  if (pts.length > 1 && Math.hypot(pts[1].x - a.x, pts[1].z - a.z) < Math.hypot(pts[1].x - pts[0].x, pts[1].z - pts[0].z)) pts.shift();
  if (pts.length > 1 && Math.hypot(pts[pts.length - 2].x - b.x, pts[pts.length - 2].z - b.z) < Math.hypot(pts[pts.length - 2].x - pts[pts.length - 1].x, pts[pts.length - 2].z - pts[pts.length - 1].z)) pts.pop();
  pts.push(b.clone().setY(0));
  return pts;
}

// ------------------------------------------------------------------ a tiny coroutine runner (yield seconds | () => done)
class Runner {
  constructor() { this.g = null; this.wait = 0; this.until = null; }
  set(gen) { this.g = gen; this.wait = 0; this.until = null; }
  get busy() { return !!this.g; }
  tick(dt) {
    if (!this.g) return;
    if (this.until) { if (!this.until(dt)) return; this.until = null; }
    if ((this.wait -= dt) > 0) return;
    for (let k = 0; k < 12 && this.g; k++) {
      let r;
      try { r = this.g.next(); } catch (e) { console.warn('roadworks routine', e); this.g = null; return; }
      if (r.done) { this.g = null; return; }
      const v = r.value;
      if (typeof v === 'number') { this.wait = v; return; }
      if (typeof v === 'function') { if (!v(0)) { this.until = v; return; } }
    }
  }
}

// ------------------------------------------------------------------ the flashing barricade lamps
// The flasher model's amber lens pixels (and only those) light up: an emissive mask cut from its own atlas.
const FLASH = [[], []];
const lensCache = new Map();
const pendingMasks = [];
function lensMask(orig, m) {
  const map = orig.map, img = map?.image;
  if (!img || !img.width) return false;
  try {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      const r = p[i], gg = p[i + 1], b = p[i + 2];
      if (r - gg > 45 && r > 140 && b < 110) { p[i] = Math.min(255, r * 1.1); p[i + 1] = Math.min(255, gg * 1.05); p[i + 2] = b; }
      else { p[i] = p[i + 1] = p[i + 2] = 0; }
      p[i + 3] = 255;
    }
    x.putImageData(d, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.flipY = map.flipY; t.magFilter = THREE.NearestFilter; t.minFilter = map.minFilter;
    t.wrapS = map.wrapS; t.wrapT = map.wrapT; t.channel = map.channel; t.offset.copy(map.offset); t.repeat.copy(map.repeat);
    m.emissiveMap = t; m.emissive = new THREE.Color(0xffffff); m.userData.lens = true; m.needsUpdate = true;
    return true;
  } catch (e) { console.warn('roadworks: flasher lens', e); return true; }
}
function flasherMat(orig, phase) {
  const key = orig.uuid + ':' + phase;
  if (lensCache.has(key)) return lensCache.get(key);
  const m = orig.clone(); m.name = 'rw_flasher_' + phase; m.emissiveIntensity = 0;
  if (!lensMask(orig, m)) pendingMasks.push(() => lensMask(orig, m));
  FLASH[phase].push(m);
  lensCache.set(key, m);
  return m;
}

// ------------------------------------------------------------------ build
export function buildRoadworks(game, station) {
  const g = game, t = g.garage?.town, P = g.player;
  if (!t || !station) return null;
  const st = ensureState(g, 'roadworks', { v: 1, open: false, paid: false, paidDay: 0, paidAmt: 0, haggle: 0, met: false, regular: false, regularLine: 0, regularDay: -1, kentaGift: '' });
  if (g.growth?.has?.('mall')) st.open = true; // a save that already owns the Kaikan has its road
  const day = () => g.clock?.day ?? 1;
  const hours = () => g.clock?.hours ?? 10;

  const root = new THREE.Group(); root.name = 'roadworks';
  const view = new THREE.Group(); view.name = 'roadworks-view';
  const deep = new THREE.Group(); deep.name = 'roadworks-deep';
  root.add(view, deep); station.root.add(root);
  const site = new THREE.Group(); site.name = 'roadworks-site'; view.add(site); // everything that goes when it opens
  const siteDeep = new THREE.Group(); siteDeep.name = 'roadworks-site-deep'; deep.add(siteDeep);
  const after = new THREE.Group(); after.name = 'roadworks-after'; view.add(after); // the patch, the car park's things
  const m = t.m;
  const add = (o, parent = site) => { parent.add(o); return o; };
  const lp = (id, x, y, z, o = {}, parent = site) => add(lpModel(id, x, y, z, { cast: false, ...o }), parent);

  // ---------------- the trench: a pit in the road (soil walls, a cut asphalt edge, water pipe sections), two plates
  const soil = t.S('sand', 4, { roughness: 1, name: 'rw_soil', color: 0x8a7254 }); // (dug earth: the yard's sand, darker)
  const D = -PIT_Y;
  {
    const B = t.batch();
    B.plane(soil, TR.x1 - TR.x0, TR.z1 - TR.z0, (TR.x0 + TR.x1) / 2, PIT_Y, (TR.z0 + TR.z1) / 2, { uv: [TR.x0, -TR.z1] });
    const wall = (w, d, x, z) => {
      B.box(soil, w, D - 0.125, d, x, PIT_Y, z, { ao: 0.35, uv: [x, 0] });
      B.box(m.road, w, 0.12, d, x, -0.125, z, { tint: 0x6a6a68 }); // the asphalt layer, sawn
    };
    wall(TR.x1 - TR.x0 + 0.2, 0.1, (TR.x0 + TR.x1) / 2, TR.z0 - 0.05);
    wall(TR.x1 - TR.x0 + 0.2, 0.1, (TR.x0 + TR.x1) / 2, TR.z1 + 0.05);
    wall(0.1, TR.z1 - TR.z0, TR.x0 - 0.05, (TR.z0 + TR.z1) / 2);
    wall(0.1, TR.z1 - TR.z0, TR.x1 + 0.05, (TR.z0 + TR.z1) / 2);
    B.build(site);
  }
  // two steel road plates (敷鉄板) over the finished end, laid a little askew, their edges proud of the road
  {
    const steel = t.S('concrete', 4, { roughness: 0.5, metalness: 0.35, name: 'rw_plate_steel', color: 0x8a8278 });
    steel.map = hdMap('steel'); steel.needsUpdate = true;
    const B = t.batch();
    B.box(steel, 3.66, 0.022, 1.49, (TR.x0 + TR.x1) / 2 + 0.03, 0, 10.455, { uv: [0.3, 0.7] });
    B.box(steel, 3.66, 0.022, 1.49, (TR.x0 + TR.x1) / 2 - 0.04, 0.001, 11.955, { ry: 0.012, uv: [1.1, 0.2], tint: 0xe8e0d8 });
    B.build(site);
  }
  lp('ladder', TR.x1 - 0.3, PIT_Y, 8.0, { ry: PI / 2 }); // the way down
  // the new main going in: pipe sections down in the pit, the next ones waiting by the excavator
  for (const [x, y, z, s, ry] of [[46.95, PIT_Y, 7.2, 0.42, 0], [45.3, PIT_Y, 9.05, 0.42, 0.04], [52.8, 0, 12.65, 0.42, 0], [52.8, 0.43, 12.65, 0.42, 0.02]]) {
    const p = lp('concrete_pipe', x, y, z, { ry }); p.scale.setScalar(s);
  }
  const patch = new THREE.Group(); patch.name = 'rw-patch';
  { const B = t.batch(); B.plane(t.S('asphalt', 4, { roughness: 0.9, name: 'rw_patch', color: 0x8c8c8a }), TR.x1 - TR.x0, TR.z1 - TR.z0, (TR.x0 + TR.x1) / 2, 0.002, (TR.z0 + TR.z1) / 2, { uv: [TR.x0, -TR.z1] }); B.build(patch); after.add(patch); }

  // ---------------- barricades with flashers across the road and along the yard, the fence across the square
  const R0 = ST.ROAD[0], R1 = ST.ROAD[1];
  const flasherPhase = [];
  const roadBar = [6.8, 8.25, 9.7, 11.15, 12.6];
  roadBar.forEach((z, i) => {
    lp('barricade', BX, 0, z, { ry: -PI / 2 }, site);
    const ph = i % 2;
    lp('rw_flasher', BX - 0.06, 0.9, z, { ry: -PI / 2, mat: (o) => flasherMat(o, ph) }, site); // (on the top board: 6 cm off the frame's centre line, its top edge at 0.90 m)
    flasherPhase.push(ph);
  });
  for (const x of [37.65, 38.97, 40.29, 41.61, 42.93]) lp('barricade', x, 0, 6.0, { ry: 0 }, site);
  lp('rw_flasher', 42.93, 0.9, 6.06, { ry: 0, mat: (o) => flasherMat(o, 1) }, site);
  lp('rw_flasher', 37.65, 0.9, 6.06, { ry: 0, mat: (o) => flasherMat(o, 0) }, site);
  lp('rw_fence', BX, 0, 15.3, { ry: -PI / 2 }, site);
  lp('barricade', BX, 0, 18.15, { ry: -PI / 2 }, site);
  lp('rw_flasher', BX - 0.06, 0.9, 18.15, { ry: -PI / 2, mat: (o) => flasherMat(o, 0) }, site);
  // the notice on its posts in front of the fence, 通行止め wired to the fence
  lp('sign_posts', BX - 0.35, 0, 16.4, { ry: -PI / 2 }, site);
  const notice = SG.roadworksNotice({ when: 'until the main is in' });
  notice.position.set(BX - 0.395, 1.38, 16.4); notice.rotation.y = -PI / 2; site.add(notice);
  const closed = SG.roadClosed();
  closed.position.set(BX - 0.03, 1.55, 14.3); closed.rotation.y = -PI / 2; site.add(closed);
  // cones round the open end of the trench and along the plates
  const cones = [[44.95, 9.98], [47.65, 9.98], [48.3, 6.98], [44.3, 18.7], [44.3, 13.65]].map(([x, z]) => lp('cone', x, 0.02 * (z < 12 && z > 9), z, { ry: rnd(0, PI) }, site)); // (two stand on the plates)
  // the excavator by the trench (bucket toward it), the generator in the yard, sandbags by the pipes
  const exc = buildExcavator(51.4, 9.6, -PI / 2); site.add(exc.root); // (src/world/excavator.js: the arm on its pins)
  lp('rw_generator', 43.3, 0, 1.55, { ry: PI / 2 }, site);
  for (const [x, y, z, ry] of [[51.75, 0, 12.85, 0.1], [51.75, 0.15, 12.85, -0.05], [52.25, 0, 13.15, PI / 2 + 0.1]]) lp('rw_sandbag', x, y, z, { ry }, siteDeep);
  // the breaker, standing where Yasu works it (it judders while he does)
  const breaker = lp('rw_breaker', BREAKER.x, 0, BREAKER.z, { ry: PI / 2 }, site);
  // the hut and the yard (only drawn near the east end)
  lp('rw_hut', 40.4, 0, 1.75, { ry: 0, cast: true }, siteDeep);
  const tea = { table: V(42.3, 4.6) };
  lp('crate_wood', tea.table.x, 0, tea.table.z, { ry: 0 }, siteDeep);
  for (const [, [x, z, ry]] of Object.entries(SEATS)) for (const y of [0, 0.254]) { const k = lp('crate_plastic2', x, y + 0.254, z, { ry: ry + PI / 2 + (y ? 0.05 : 0) }, siteDeep); k.rotation.x = PI; } // (upside down, two high: the crew's stools)
  for (const [id, x, z, ry] of [['thermos', 42.05, 4.66, 0.3], ['radio_old', 42.52, 4.56, -0.2], ['bento', 42.25, 4.75, 0.4], ['helmet', 42.62, 4.75, 0.9]]) lp(id, x, 0.35, z, { ry }, siteDeep);
  lp('rw_wheelbarrow', 37.75, 0, 4.55, { ry: 0.35 }, siteDeep);
  lp('toolbox', 43.05, 0, 2.7, { ry: 0.2 }, siteDeep);
  lp('jerrycan_metal', 43.75, 0, 0.75, { ry: 0.1 }, siteDeep);
  for (const [x, y, z, rz] of [[42.482, -0.042, 2.25, 0.22], [42.482, 0, 2.6, 0.18]]) { const s = lp('rw_shovel', x, y, z, {}, siteDeep); s.rotation.set(-rz, PI / 2, 0, 'YXZ'); } // leaning on the hut
  // inside the hut (floor 0.321; walls x 38.73..42.12, z 0.55..2.77): the desk with its phone under the calendar, the
  // folding chair, the kettle and mugs on a shelf, the fan, helmets on the coat rail's hooks, the schedule on the wall;
  // the company's board over the door outside
  {
    const F = 0.321, DESK = F + 0.74, SHELF = 1.72;
    lp('desk_office', 41.735, F, 1.36, { ry: -PI / 2, size: [1.6, 0.74, 0.76], fit: 'stretch' }, siteDeep); // (the grey steel desk, along the right wall)
    lp('phone_rotary', 41.72, DESK, 0.84, { ry: -PI / 2 + 0.35 }, siteDeep);
    lp('room_mug', 41.6, DESK, 1.48, { ry: 1.2 }, siteDeep);
    lp('chair_folding', 40.98, F, 1.52, { ry: PI / 2 - 0.2 }, siteDeep);
    lp('shelf_wall', 41.995, SHELF, 1.62, { ry: -PI / 2 }, siteDeep);
    lp('kettle_electric', 41.98, SHELF + 0.15, 1.92, { ry: -PI / 2 }, siteDeep);
    for (const [z, ry] of [[1.5, 0.4], [1.38, -0.9]]) lp('room_mug', 41.99, SHELF + 0.15, z, { ry }, siteDeep);
    lp('fan_floor', 40.86, F, 2.34, { ry: -PI / 2 - 0.6 }, siteDeep);
    for (const [x, ry] of [[38.868, 0.12], [39.14, -0.1]]) lp('helmet', x, 1.872, 2.6, { ry }, siteDeep);
    const cal = SG.wallCalendar(); cal.position.set(41.3, 1.66, 0.5575); siteDeep.add(cal);
    const sch = SG.scheduleBoard(); sch.position.set(38.7395, 1.66, 1.62); sch.rotation.y = PI / 2; siteDeep.add(sch);
    const nb = SG.hutBoard(); nb.position.set(40.424, 2.354, 2.842); siteDeep.add(nb);
    // the lining seen close: HD plywood sheets on the back and side walls, Shōwa vinyl tiles on the floor (256 px/m,
    // UVs in metres), 2 mm proud of the model's own baked lining
    const X0 = 38.734, X1 = 42.115, Z0 = 0.553, Z1 = 2.768, TOP = 2.539;
    const lining = (key, w, h, x, y, z, ry, rx = 0, rough = 0.82) => {
      const geo = new THREE.PlaneGeometry(w, h), uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w + x + z, uv.getY(i) * h + y);
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: hdMap(key), roughness: rough, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
      m.name = 'rw_hut_lining'; m.position.set(x, y, z); m.rotation.set(rx, ry, 0, 'YXZ'); m.receiveShadow = true;
      siteDeep.add(m);
    };
    const wh = TOP - F, ym = (F + TOP) / 2;
    lining('sf_plywood', X1 - X0, wh, (X0 + X1) / 2, ym, Z0 + 0.002, 0);
    lining('sf_plywood', Z1 - Z0, wh, X0 + 0.002, ym, (Z0 + Z1) / 2, PI / 2);
    lining('sf_plywood', Z1 - Z0, wh, X1 - 0.002, ym, (Z0 + Z1) / 2, -PI / 2);
    lining('pTile', X1 - X0, Z1 - Z0, (X0 + X1) / 2, F + 0.0015, (Z0 + Z1) / 2, 0, -PI / 2, 0.6);
  }

  // the crew's hand props (placed in the world every frame from their hands)
  const shovel = lp('rw_shovel', PIT[0] - 0.5, PIT_Y, PIT[1], { ry: 0 }, view);
  const flag = lp('rw_flag', POST[0], 0, POST[1], {}, view);

  // ---------------- after it opens: the patch (above), a car park sign and a van in the yard
  const carPark = new THREE.Group(); carPark.name = 'rw-carpark'; after.add(carPark);
  { const s = SG.carParkSign({ nightGlow: (t.nightGlow ||= []) }); s.position.set(ST.WALL + 0.02, 1.75, 5.2); s.rotation.y = PI / 2; carPark.add(s); }
  parkedCar('kei_van', carPark, { x: 38.65, z: 2.7, ry: PI, plate: { cls: '40', kana: 'ね', num: '5-31' }, cast: false });
  const vanObs = P.addObstacle(37.85, 39.45, 0.95, 4.45, 'rw-van');

  // ---------------- the drawing tube, lost on the lane by the west drink machines (quest step 2)
  const tubeAt = V(-15.08, 14.1); // (on the pavement, clear of the machine's foot)
  const tubeObj = lpModel('rw_tube', tubeAt.x, 0, tubeAt.z, { ry: 0.45, cast: false });
  tubeObj.visible = false; g.scene.add(tubeObj);
  const tubeHit = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.3, 0.36), new THREE.MeshBasicMaterial({ visible: false }));
  tubeHit.position.set(tubeAt.x, 0.12, tubeAt.z); tubeHit.rotation.y = 0.45; tubeHit.name = 'rw-tube-hit'; g.scene.add(tubeHit);
  g.interaction.add(tubeHit, {
    reach: 2.2,
    hint: () => (tubeObj.visible ? { key: 'LMB', text: 'Pick up the drawing tube', sub: '大久保組 Okubo Construction · "WATER MAIN, SHEETS 1-14"' } : null),
    use: () => { takeTube(); return false; },
    noHighlight: true,
  });
  tubeHit.userData.disabled = true;
  function takeTube() {
    if (!tubeObj.visible) return false;
    if (!g.held.giveTool('rw_tube')) { g.monologue?.say('My hands are full.', { force: true }); return false; }
    tubeObj.visible = false; tubeHit.userData.disabled = true;
    sfx('pickup', { vol: 0.6 });
    g.monologue?.say(pick(['A black tube. "Okubo Construction". That\'s his.', 'Water board drawings. Somebody\'s going to be in trouble.']), { force: true });
    g.sideQuests?.refresh?.();
    return true;
  }

  // ---------------- bounds while it's shut: the barricade line, the yard's front, the fence's posts
  const obs = [], cols = [];
  const ob = (a, b, c, d) => { const o = P.addObstacle(a, b, c, d, 'roadworks'); obs.push(o); return o; };
  ob(BX - 0.15, BX + 0.15, R0 - 0.25, ST.PLAZA[1]);
  ob(ST.WALL, BX + 0.15, 5.75, 6.25);
  ob(BX - 0.42, BX - 0.15, 15.6, 17.2);
  const ph = g.physics;
  if (ph) {
    const box = (x0, x1, y0, y1, z0, z1, material = 'metal') => cols.push(ph.addBox({ center: V((x0 + x1) / 2, (z0 + z1) / 2, (y0 + y1) / 2), half: new THREE.Vector3((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2), material }));
    box(BX - 0.25, BX + 0.25, 0, 0.95, R0, R1, 'plastic'); box(BX - 0.05, BX + 0.05, 0, 2.0, R1, ST.PLAZA[1]);
    box(ST.WALL, BX, 0, 0.95, 5.75, 6.25, 'plastic');
    box(51.0, 53.8, 0, 2.48, 8.8, 10.4); box(49.0, 51.0, 0, 2.4, 9.3, 9.9); box(38.48, 42.32, 0, 2.7, 0.3, 3.0, 'wood'); // (the excavator: body, arm)
    box(TR.x0, TR.x1, PIT_Y - 1, PIT_Y, TR.z0, TR.z1, 'dirt');
    box(TR.x0, TR.x1, -0.05, 0.022, 9.7, TR.z1); // the plates
  }

  // ---------------- the people
  const crew = [];
  const byId = {};
  for (const d of CREW) {
    const n = new Npc(g, view, { id: d.id, name: d.name, color: '#f0b030', voice: d.voice, tts: d.tts, speed: d.id === 'rw_gen' ? 0.95 : 1.15, build: () => crewHuman(d) });
    n.noBase = true; n.baseGesture = null; n.ghost = true; n.setPresent(false);
    const c = { n, d, id: d.id, run: new Runner(), phase: null, where: null, yGoal: 0, prop: null, gest: null, items: [] };
    crew.push(c); byId[d.id] = c;
    g.interaction.add(n.hit, {
      reach: 2.6,
      hint: () => {
        if (!n.present || n.busy || g.talk?.active || g.cutscene?.active) return null;
        if (c.where === 'hut' && c.gest === 'rw_nap') return { key: '', text: 'Gen is asleep', sub: 'Lunch break · 12:00-13:00' };
        const met = !!g.state.npcs?.met?.[d.id] || (d.id === 'rw_okubo' && st.met);
        return { key: 'LMB', text: `Talk to ${met ? d.name : d.stranger}`, sub: met ? d.role : 'Okubo Construction' };
      },
      use: () => { if (n.present && !n.busy && !g.talk?.active) chat(c); return false; },
      alt: () => { g.fp?.slap?.(); },
      noHighlight: true,
    });
  }
  const O = byId.rw_okubo, GEN = byId.rw_gen, KEN = byId.rw_kenta, YAS = byId.rw_yasu;

  // hand props
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _ax = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
  const holdItem = (c, mesh, side = 'R', at) => { if (!mesh) return; holdIn(c.n.h, mesh, side, at); c.items.push(mesh); };
  const dropItems = (c) => { for (const it of c.items) free(it); c.items.length = 0; };
  const cans = (() => { const L = DRINK_IDS.filter((id) => /coffee|cafe|black|latte/i.test(FOODS[id]?.name || id)); return L.length ? L : DRINK_IDS; })();
  function placeTools(dt) {
    // the shovel: in both hands while digging, hanging from the right hand on the move, leaning on the hut otherwise
    const kh = KEN.n.h, digging = KEN.gest === 'rw_dig' && KEN.n.present;
    if (digging && kh.b?.handL && kh.rwShaft) {
      // along the stroke's shaft direction (chest space -> the body's bend and twist -> its yaw), from the lower hand
      const [dx, dy, dz, bend, twist] = kh.rwShaft;
      _ax.set(dx, dy, dz).applyAxisAngle(UP, twist).applyAxisAngle(_b.set(1, 0, 0), bend).applyAxisAngle(UP, KEN.n.yaw).normalize();
      kh.b.handL.getWorldPosition(_a);
      _q2.setFromAxisAngle(UP, KEN.n.yaw); _q.setFromUnitVectors(UP, _ax).multiply(_q2);
      shovel.quaternion.copy(_q);
      shovel.position.copy(_a).addScaledVector(_ax, -0.47);
    } else if (KEN.prop === 'shovel' && kh.b?.handR && KEN.n.present) {
      kh.b.handR.getWorldPosition(_a);
      shovel.quaternion.setFromAxisAngle(UP, KEN.n.yaw);
      shovel.position.copy(_a).addScaledVector(UP, -0.62);
    } else { shovel.position.set(42.47, 0, 1.6); shovel.quaternion.setFromEuler(new THREE.Euler(-0.2, PI / 2, 0, 'YXZ')); }
    // the flag: up from Gen's right fist, swinging with his sweep
    const gh = GEN.n.h;
    if (GEN.prop === 'flag' && gh.b?.handR && GEN.n.present && !st.open) {
      gh.b.handR.getWorldPosition(_a);
      const sw = GEN.gest === 'rw_flag' ? (gh.flagSweep || 0) : 0;
      _q2.setFromAxisAngle(UP, GEN.n.yaw - PI / 2 + 0.2);
      _ax.set(Math.sin(GEN.n.yaw) * 0.25, 1, Math.cos(GEN.n.yaw) * 0.25).normalize();
      _q.setFromUnitVectors(UP, _ax).multiply(_q2);
      const roll = new THREE.Quaternion().setFromAxisAngle(_b.set(Math.sin(GEN.n.yaw), 0, Math.cos(GEN.n.yaw)), sw * 0.6);
      flag.quaternion.copy(roll).multiply(_q);
      flag.position.copy(_a).addScaledVector(_ax, -0.1);
    }
    flag.visible = GEN.prop === 'flag' && GEN.n.present; // (otherwise it's in the hut / gone home with him)
    // a cone carried off by its top (the pack-up), hanging upright under the right fist
    for (const c of crew) {
      if (!c.cone || !c.n.present || !c.n.h.b?.handR) continue;
      c.n.h.b.handR.getWorldPosition(_a);
      c.cone.position.set(_a.x, _a.y - 0.66, _a.z); c.cone.rotation.set(0, c.n.yaw, 0.06);
    }
    // the breaker judders while Yasu runs it
    const run = YAS.gest === 'rw_hammer' && YAS.hammering && YAS.n.present;
    breaker.position.set(BREAKER.x, run ? 0.004 + Math.abs(Math.sin(g.time * 71)) * 0.012 : 0, BREAKER.z);
    breaker.rotation.set(0, PI / 2, run ? Math.sin(g.time * 53) * 0.01 : 0);
    void dt;
  }

  // ---------------- routines
  const setG = (c, name, opts) => {
    if (c.gest === name && !opts) return;
    c.gest = name;
    if (name) c.n.gesture(name, opts); else c.n.clearGesture();
  };
  const tp = (c, x, z, yaw, y = 0) => { c.n.place(V(x, z, y), yaw); c.yGoal = y; c.n.setPresent(true); };
  function* walk(c, pts, face = null, speed) {
    const n = c.n;
    n.walk(pts, { face, speed });
    yield () => !n.walking || !n.present;
    if (face != null) n.faceYaw = face;
  }
  function* leaveSpot(c) {
    const n = c.n;
    dropItems(c);
    if (c.where === 'seat' || c.where === 'hut') { setG(c, null); n.h.sit(0); yield 0.8; }
    if (c.where === 'seat') { const s = SEATS[c.id]; yield* walk(c, [V(s[3], s[4])]); }
    if (c.where === 'pit') { setG(c, 'rw_carry'); c.prop = 'shovel'; yield* walk(c, [PIT_IN.clone()]); c.yGoal = 0; yield* walk(c, [NODES.pit.clone()]); }
    if (c.where === 'hut') { yield* walk(c, [V(39.62, 2.6)]); c.yGoal = 0; yield* walk(c, [NODES.hut.clone()]); }
    c.where = null; c.yGoal = 0;
  }
  function* goTo(c, to, face) {
    yield* leaveSpot(c);
    const n = c.n;
    if (!n.present) { n.place(GONE, PI); n.setPresent(true); }
    if (c.gest !== 'rw_carry') setG(c, null);
    if (Math.hypot(n.pos.x - to.x, n.pos.z - to.z) > 0.15) yield* walk(c, sitePath(n.pos, to), face);
    n.faceYaw = face;
  }
  function* sitAt(c, s, first) {
    if (first) tp(c, s[0], s[1], s[2]);
    else { yield* goTo(c, V(s[3], s[4]), s[2]); yield* walk(c, [V(s[0], s[1])], s[2], 0.6); }
    c.prop = null; setG(c, null);
    c.n.faceYaw = s[2]; c.n.h.sit(SEAT_Y); c.where = 'seat';
    yield 0.9;
  }
  const R = {
    // ---- work
    *rw_gen_work(c, first) {
      if (first) tp(c, POST[0], POST[1], POST[2]); else { c.prop = 'flag'; setG(c, 'rw_carry'); yield* goTo(c, V(POST[0], POST[1]), POST[2]); }
      c.prop = 'flag'; setG(c, 'rw_flag');
      for (;;) yield 60;
    },
    *rw_kenta_work(c, first) {
      if (first) { tp(c, PIT[0], PIT[1], PIT[2], PIT_Y); }
      else {
        c.prop = 'shovel'; setG(c, 'rw_carry');
        yield* goTo(c, NODES.pit.clone(), -PI / 2);
        c.yGoal = PIT_Y; yield* walk(c, [PIT_IN.clone(), V(PIT[0], PIT[1])], PIT[2], 0.7);
      }
      c.where = 'pit'; c.prop = 'shovel'; c.n.faceYaw = PIT[2];
      for (;;) {
        setG(c, 'rw_dig');
        const T = rnd(8, 16);
        for (let s = 0; s < T; s += 2.6) { yield 1.95; c.toss = true; yield 0.65; }
        setG(c, null); c.n.faceYaw = PIT[2] + rnd(-0.6, 0.6); yield rnd(1.5, 3);
        c.n.faceYaw = PIT[2];
      }
    },
    *rw_yasu_work(c, first) {
      if (first) tp(c, BREAK[0], BREAK[1], BREAK[2]); else yield* goTo(c, V(BREAK[0], BREAK[1]), BREAK[2]);
      c.n.faceYaw = BREAK[2];
      for (;;) {
        c.hammering = true; setG(c, 'rw_hammer');
        yield rnd(5, 9);
        c.hammering = false; setG(c, pick(['_neck', 'stretch', null]));
        yield rnd(2.5, 4.5);
      }
    },
    *rw_okubo_work(c, first) {
      let i = 0;
      if (first) { const s = OK_SPOTS[0]; tp(c, s[0], s[1], s[2]); }
      for (;;) {
        const s = OK_SPOTS[i % OK_SPOTS.length]; i++;
        yield* goTo(c, V(s[0], s[1]), s[2]);
        if (s === OK_SPOTS[1]) { setG(c, 'point', { dir: [0.1, -0.5, 1] }); yield 2.4; if (KEN.where === 'pit' && P.pos.distanceTo(c.n.pos) < 14 && Math.random() < 0.5) c.n.say(pick(['Keep it straight, Kenta.', 'Mind the old main, it\'s live.', 'Another twenty centimetres.'])); }
        setG(c, s === OK_SPOTS[2] ? 'think' : 'arms_crossed');
        yield rnd(7, 13);
        setG(c, null);
      }
    },
    // ---- lunch: Gen naps in the hut, the others eat round the crate table
    *rw_gen_lunch(c, first) {
      if (first) { tp(c, NAP[0], NAP[1], NAP[2], HUT_FLOOR); }
      else {
        c.prop = 'flag'; setG(c, 'rw_carry');
        yield* goTo(c, NODES.hut.clone(), PI);
        c.prop = null; setG(c, null);
        c.yGoal = HUT_FLOOR; yield* walk(c, [V(39.62, 2.6), V(NAP[0], 1.25), V(NAP[0], NAP[1])], NAP[2], 0.7);
      }
      c.prop = null; c.where = 'hut'; c.n.faceYaw = NAP[2]; c.n.h.sit(0.722 - HUT_FLOOR);
      yield 1.0;
      setG(c, 'rw_nap');
      for (;;) { yield rnd(2.5, 4); if (c.n.present && P.pos.distanceTo(c.n.pos) < 18) { const p = V(0, 0, 0); c.n.h.headTop?.(p); g.effects?.mark({ sprite: 'zz', pos: p.add(V(0.08, 0, 0.1)), life: 2.2, size: 0.05, color: 0xf4f2ea }); } }
    },
    *eatLunch(c, first) {
      yield* sitAt(c, SEATS[c.id], first);
      setG(c, 'eat'); holdItem(c, lpModel('food_onigiri2', 0, 0, 0, { cast: false }), 'R', [0, -0.04, 0.06]);
      yield rnd(30, 60);
      dropItems(c); setG(c, 'drink'); holdItem(c, canMesh(pick(cans)), 'R');
      for (;;) yield 60;
    },
    // ---- tea: canned coffee all round
    *tea(c, first) {
      yield* sitAt(c, SEATS[c.id], first);
      setG(c, 'drink'); holdItem(c, canMesh(pick(cans)), 'R');
      for (;;) { yield rnd(8, 16); if (c === O && Math.random() < 0.5 && P.pos.distanceTo(c.n.pos) < 10) c.n.say(pick(['Ten minutes, then the plates.', 'Who parked on my cones this morning?', 'Gen, that\'s my coffee.'])); }
    },
    // ---- off: home down the side street
    *off(c, first) {
      if (first || !c.n.present) { c.n.setPresent(false); return; }
      c.prop = c.id === 'rw_gen' ? null : c.prop === 'shovel' ? null : c.prop;
      yield* goTo(c, GONE.clone(), PI);
      dropItems(c); c.n.setPresent(false);
    },
  };
  const ROUTINE = (c, ph) => (ph === 'work' ? R[c.id + '_work'] : ph === 'lunch' ? (c.id === 'rw_gen' ? R.rw_gen_lunch : R.eatLunch) : ph === 'tea' ? R.tea : R.off);

  /** The crew's part of the day. */
  function phase(h = hours()) {
    if (st.open) return 'off';
    if (h >= 8 && h < 12) return 'work';
    if (h >= 12 && h < 13) return 'lunch';
    if (h >= 13 && h < 15) return 'work';
    if (h >= 15 && h < 15.5) return 'tea';
    if (h >= 15.5 && h < 18) return 'work';
    if (st.paid && h >= 18 && h < 23) return 'work';
    return 'off';
  }
  function startPhase(c, ph, first) {
    c.phase = ph; c.called = false; c.hammering = false;
    c.run.set(ROUTINE(c, ph).call(R, c, first));
  }

  // ---------------- someone comes over to the barrier to talk (Okubo, or Kenta for his step)
  function* callOver(c, then) {
    const n = c.n;
    const z = clamp(P.pos.z + (c === KEN ? 1.1 : 0), 7.0, R1 - 0.45);
    yield* goTo(c, NODES.nw.clone(), PI);
    yield* walk(c, [V(LX, z)], -PI / 2);
    n.look = 'player'; setG(c, null);
    then?.(c);
    let away = 0, tt = 0;
    yield (dt) => { tt += dt; if (n.talkLock) { away = 0; return false; } away = n.playerDist > 5 ? away + dt : 0; return away > 5 || tt > 45; };
    n.look = null;
    startPhase(c, phase(), false);
  }
  function callOverNow(c, then) {
    if (!c.n.present || c.n.talkLock || c.called) return false;
    c.called = true;
    c.run.set(callOver(c, then));
    return true;
  }

  // ---------------- what they say
  const me = (text) => g.monologue?.say(text, { force: true });
  const hello = () => (hours() < 11 ? 'Morning.' : hours() < 17 ? 'Afternoon.' : 'Evening.');
  const drinkSlots = () => g.held.slots.map((it, i) => (it?.kind === 'tool' && (DRINK_IDS.includes(it.data.id) || it.data.id === 'ramune') ? i : -1)).filter((i) => i >= 0);
  const q = () => g.sideQuests;
  const qStep = () => q()?.stepIndex(QUEST) ?? -1;
  const yen = (v) => formatYen(v);
  const markMet = (id) => { const s = g.state.npcs ||= {}; (s.met ||= {})[id] = true; };

  async function chat(c) {
    if (g.talk?.active || g.cutscene?.active || c.n.script) return;
    if (c.gest === 'rw_nap') { c.n.say(pick(['Mm... five more minutes.', '...Not now, Oyakata...']), { style: 'think' }); return; }
    const was = c.gest;
    setG(c, c.where === 'seat' ? c.gest : null);
    const scripts = { rw_okubo: okuboChat, rw_gen: genChat, rw_kenta: kentaChat, rw_yasu: yasuChat };
    const wasHammer = c.hammering; c.hammering = false;
    await g.talk.start(c.n, (tk) => scripts[c.id](tk, c), { cast: { gen: GEN.n, kenta: KEN.n, yasu: YAS.n, okubo: O.n } });
    markMet(c.id);
    if (was && c.gest !== was && !c.called && !st.open) setG(c, was);
    c.hammering = wasHammer && c.gest === 'rw_hammer';
    g.save?.();
  }

  async function okuboChat(tk, c) {
    const say = (s, o) => tk.say(s, o), choose = (o, x) => tk.choose(o, x);
    if (st.open) return regularChat(tk);
    if (!st.met) {
      st.met = true;
      await say(`${hello()} Sorry about this. The road's shut all the way to the station.`);
      await say('Okubo. I run this lot. We\'re relaying the water main under here. The old cast-iron one burst in the spring.', { gesture: 'explain' });
      const i = await choose(['How long will it take?', 'I\'ve got a shop on the lane. I need the station.', 'Okay. Sorry to bother you.'], { time: 14 });
      if (i === 0) { await say('Three weeks, on paper.'); await say('Four, if the water board changes the drawings again. Which they will.', { gesture: 'shrug' }); }
      else if (i === 1) { await say('The garage with the capsule machines? That\'s you?'); await say('My lads spend their lunch money in your machines. Kenta\'s got half a shelf of them at home.', { gesture: 'laugh' }); }
      else { await say('No bother. Mind the cones.'); return; }
    }
    if (st.paid) { await say(pick(['We\'re on it. Plates down tonight, road open in the morning.', 'Go home and sleep. You won\'t know the place in the morning.'])); return; }
    const qs = q();
    if (qs?.isActive(QUEST)) return questTalk(tk, qs);
    if (qs?.isDone(QUEST)) { await say('We\'re packing up. Go on through.'); return; }
    // the offer
    if (!c.offered) await say(pick(['Anything else?', 'What can I do for you?']));
    const i = await choose(['Is there any way to get it done sooner?', 'Never mind.'], { time: 12 });
    if (i !== 0) { await say('Mind the cones.'); return; }
    c.offered = true;
    await say('Sooner.', { gesture: 'think' });
    await say('...Two ways. Pay for a night shift: lights, the generator till late, four men on overtime. Plates down and the road open by morning.');
    await say('Or you help us. Honestly, we lose half of every day to small stuff. Drinks. A lost drawing. A truck that won\'t come in.');
    const j = await choose(['What would the night shift cost?', 'What do you need help with?', 'Let me think about it.'], { time: 14 });
    if (j === 0) return payTalk(tk);
    if (j === 1) {
      await say('Right. First, drinks. The machines by the station are on the wrong side of my own barrier, and nobody\'s been up the lane since ten.');
      await say('Three cold ones. Gen drinks black coffee. Kenta drinks anything sweet. Yasu doesn\'t care.', { gesture: 'explain' });
      const k = await choose(['Three drinks. Back soon.', 'Maybe later.'], { time: 10 });
      if (k === 0) { qs?.start(QUEST); await say('Good lad. Any machine will do.'); }
      else await say('I\'m here till six.');
      return;
    }
    await say('I\'m here till six. The price doesn\'t change.');
  }

  async function payTalk(tk) {
    const say = (s, o) => tk.say(s, o), choose = (o, x) => tk.choose(o, x);
    await say(`${yen(PRICE)}. That\'s near enough what it costs me.`);
    let i = await choose([`Deal. (${yen(PRICE)})`, 'That\'s a lot. A hundred thousand?', 'Forget it.'], { time: 14 });
    if (i === 0) return pay(tk, PRICE);
    if (i !== 1) { await say('The offer stands.'); return; }
    await say('A hundred won\'t keep the generator running.', { gesture: 'nope' });
    await say(`${yen(130000)}. And I\'m being kind.`);
    i = await choose([`Fine. (${yen(130000)})`, `${yen(120000)} and you\'ve got a deal.`, 'Forget it.'], { time: 12 });
    if (i === 0) return pay(tk, 130000);
    if (i !== 1) { await say('Suit yourself.'); return; }
    if (st.haggle < 1 && Math.random() < 0.7) {
      st.haggle++;
      await say('...', { gesture: 'arms_crossed' });
      await say(`You\'d have made a decent foreman. ${yen(120000)}.`);
      i = await choose([`Deal. (${yen(120000)})`, 'Let me get the money together.'], { time: 12 });
      if (i === 0) return pay(tk, 120000);
      await say(`${yen(120000)}, any day this week.`);
      return;
    }
    st.haggle++;
    await say(`${yen(130000)}. That\'s my last word.`);
    i = await choose([`Fine. (${yen(130000)})`, 'Forget it.'], { time: 10 });
    if (i === 0) return pay(tk, 130000);
    await say('Suit yourself.');
  }
  async function pay(tk, v) {
    if (!g.spend(v, 'Okubo Construction: night shift')) { await tk.say('You\'re short. Come back when you\'ve got it. The price holds.'); return; }
    st.paid = true; st.paidDay = day(); st.paidAmt = v;
    sfx('purchase', { vol: 0.6 });
    if (q()?.isActive(QUEST)) { q().reset(QUEST); q().dirty = true; }
    await tk.say('Right.', { gesture: 'yep' });
    await tk.say('GEN! Ring your wife. You\'re late tonight.', { style: 'shout' });
    await tk.as('gen', 'Again?');
    await tk.say('Come back in the morning. You won\'t know the place.');
    g.news?.('Okubo Construction', 'Night shift paid for: the road to the station opens in the morning', 6000);
    g.save?.();
  }

  async function questTalk(tk, qs) {
    const say = (s, o) => tk.say(s, o), choose = (o, x) => tk.choose(o, x);
    const d = qs.data(QUEST) || {};
    const s = qs.stepIndex(QUEST);
    if (s === 0) {
      const slots = drinkSlots();
      if (!slots.length) { await say(`${3 - (d.drinks || 0)} cold ones. Any machine on the lane. We\'re not going anywhere.`); return; }
      const i = await choose([`Hand over the drink${slots.length > 1 && (d.drinks || 0) < 2 ? 's' : ''}`, 'Not yet.'], { time: 10 });
      if (i !== 0) return;
      const lines = ['GEN! Coffee!', 'Kenta, catch.', 'Yasu. YASU. ...I\'ll leave it on the crate.'];
      for (const si of slots) {
        if ((d.drinks || 0) >= 3) break;
        const it = g.held.slots[si];
        g.held.consume(si);
        d.drinks = (d.drinks || 0) + 1;
        sfx('pickup', { vol: 0.5 });
        await say(lines[d.drinks - 1] || 'Thanks.', { style: d.drinks === 1 ? 'shout' : 'say' });
        void it;
      }
      qs.dirty = true;
      if (d.drinks < 3) { await say(`${3 - d.drinks} more. Gen\'s still waiting.`); return; }
      qs.advance(QUEST);
      await say('That\'s better.', { gesture: 'drink' });
      await say('Next thing, and keep this one quiet.');
      await say('The water board\'s drawings. A black tube, this long.', { gesture: 'explain' });
      await say('I had it this morning when I went up the lane for a coffee. The machines at the west end, past your garage. Then I didn\'t have it.');
      await say('If anyone from the water board asks, I\'ve had it the whole time.');
      return;
    }
    if (s === 1) {
      const ti = g.held.find('rw_tube');
      if (ti < 0) { await say('Black tube. By the drink machines at the west end of the lane. I think.', { gesture: 'think' }); return; }
      g.held.consume(ti); sfx('pickup', { vol: 0.5 });
      await tk.me('It was lying by the drink machines.');
      await say('Right where I left it, then.', { gesture: 'laugh' });
      qs.advance(QUEST);
      await say('Now the big one. The pipe truck\'s been sitting at the lane end of the tunnel since two. The driver won\'t back through unless someone guides him, and Gen\'s knees don\'t do that walk twice a day.');
      await say('Take this. Hold it up where he can see it in his mirror, walk behind him, and keep out of his way. Drop it and he stops.');
      if (!g.held.has('rw_flag') && !g.held.giveTool('rw_flag')) { await say('...Your hands are full. Empty one and I\'ll give you the flag.'); return; }
      await say('Off you go.');
      return;
    }
    if (s === 2) {
      if (!g.held.has('rw_flag')) {
        if (!g.held.giveTool('rw_flag')) { await say('Get a hand free and I\'ll give you the flag.'); return; }
        await say('Here. Don\'t lose this one.');
      }
      await say('He\'s waiting at the lane end of the tunnel. Flag up, walk behind him, bring him to me.');
      return;
    }
    if (s === 3) { await say('Kenta\'s the one with the long face. Go on.'); KEN.n.present && callOverNow(KEN); return; }
  }

  const REGULAR = [
    'The plates came up clean. Not a crack in that road. I checked twice.',
    'We\'re on a sewer job in Kirahama now. It smells worse and it pays better.',
    'Kenta\'s girl took that toy to school. Now the whole class wants one. You\'re welcome.',
    'Gen retired. He lasted four days. He\'s back on the flag.',
    'Yasu says his hands stopped shaking on Thursday. Then he started on a new breaker.',
    'Water board sent a letter. Said the job was "satisfactory". Twenty-two years and that\'s the best they\'ve ever given me.',
  ];
  async function regularChat(tk) {
    const say = (s, o) => tk.say(s, o);
    await say(pick([hello(), 'Oh, it\'s you.', `${hello()} Thirsty work, watching other people work.`]));
    if (st.regularDay !== day() && st.regularLine < REGULAR.length) { await say(REGULAR[st.regularLine]); st.regularLine++; st.regularDay = day(); }
    else if (g.growth?.has?.('mall')) await say('Saw the sign go up on the Kaikan. That\'s a big step for a garage.');
    else await say('That empty building there. Somebody ought to do something with it.', { gesture: 'point', });
    const i = await tk.choose(['How\'s the crew?', 'See you around.'], { time: 10 });
    if (i === 0) await say(pick(['Same as ever. Gen\'s on the flag, Yasu\'s deaf, Kenta digs.', 'Kenta wants to drive the excavator. Over my dead body.', 'Tired. Paid. Same thing, in this job.']));
    else await say('Mind how you go.');
  }

  async function genChat(tk) {
    const say = (s, o) => tk.say(s, o);
    if (st.open) { await say('All done here.'); return; }
    if (phase() === 'tea') { await say(pick(['Fifteen minutes. Best fifteen minutes of the day.', 'Forty years with a flag. My arm\'s the strongest thing about me.'])); return; }
    await say(pick(['Can\'t let you through, sorry. Talk to the boss.', 'Forty years on the flag. You\'d think they\'d give me a chair.', 'Cars come round that corner far too fast. Then they see me.']));
  }
  async function kentaChat(tk) {
    const say = (s, o) => tk.say(s, o), choose = (o, x) => tk.choose(o, x);
    const qs = q();
    if (qs?.isActive(QUEST) && qs.stepIndex(QUEST) === 3) {
      const it = g.held.item, ok = it && (it.kind === 'capsule' || it.kind === 'toy');
      if (!ok) {
        await say('Oyakata told you, huh.', { expr: 'sad' });
        await say('Mii-chan turned six on Sunday and I was on a night job. She collects your capsule toys. Any one would do. She doesn\'t care which. ...She cares a bit.');
        await tk.me('(Hold a capsule or a figure and talk to him.)');
        return;
      }
      const name = it.kind === 'toy' ? getItem(it.data.key)?.name || 'figure' : 'capsule';
      const i = await choose([it.kind === 'toy' ? `This ${name}, for Mii-chan.` : 'A capsule for Mii-chan. Sealed.', 'Not yet.'], { time: 12 });
      if (i !== 0) return;
      g.held.consume(); sfx('pickup', { vol: 0.6 });
      st.kentaGift = name;
      g.laneMemory?.gift?.('rw_kenta', name);
      await say(it.kind === 'toy' ? `A ${name}...` : 'She gets to open it herself? She\'ll love that more than the toy.', { gesture: 'show' });
      await say('She\'s going to sleep with it. I\'m not joking.', { expr: 'happy' });
      await say('Thank you. Really.', { gesture: 'bow' });
      qs.advance(QUEST);
      return;
    }
    if (phase() === 'tea' || phase() === 'lunch') { await say(pick(['Oyakata says three weeks. Oyakata always says three weeks.', 'I\'ve got eleven of your capsule toys at home. My girl\'s got thirty.'])); return; }
    await say(pick(['Careful, the edge crumbles.', 'Fifty metres of this to the station. By hand, where the old main runs.', 'Oyakata says three weeks. Oyakata always says three weeks.']));
  }
  async function yasuChat(tk) {
    const say = (s, o) => tk.say(s, o);
    if (YAS.gest === 'rw_hammer' || phase() === 'work') {
      await say('WHAT?', { style: 'shout' });
      await say('...Sorry. Earplugs. Can\'t hear a thing with that going. Ask the boss.', { gesture: 'scratch' });
      return;
    }
    await say(pick(['My arms\'ll be shaking till Thursday.', 'You\'re the gacha one. I got a gold one once. Gave it to my nephew. Still annoyed about that.']));
  }

  // ---------------- Gen stops you at the barrier
  let stopT = 0, stopBusy = false;
  async function barrierStop() {
    stopBusy = true;
    const n = GEN.n;
    setG(GEN, 'rw_flag', { wave: true });
    n.look = 'player';
    n.say(pick(st.met ? ['Still shut, I\'m afraid.', 'Nope. Not today either.'] : ['Hey, hey. Road\'s closed.', 'Sorry! Can\'t go through here.']), { style: st.met ? 'say' : 'shout' });
    await g.talk.wait(1.2);
    const i = await g.talk.quick(n, ['What\'s going on?', 'Sorry.'], { time: 7 });
    setG(GEN, 'rw_flag', { wave: false });
    if (i === 0) {
      n.say('Water main. All the way to the station. Talk to the boss.');
      await g.talk.wait(1.6);
      n.say('OYAKATA! Customer!', { style: 'shout' });
      callOverNow(O, () => {
        if (P.pos.distanceTo(O.n.pos) < 4.5 && !g.talk.active && !g.cutscene?.active) chat(O);
        else O.n.say('You wanted me?');
      });
    } else if (i === 1) n.say('No harm done.');
    n.look = null;
    stopBusy = false;
  }

  // ---------------- the pipe truck (quest step 3): you flag it back through the underpass
  const truck = { g: null, x: 0, z: 9.0, state: 'none', obs: null, lastFlag: -99, beepT: 0, lineT: 0, speed: 0 };
  const TRUCK0 = 18.4, TRUCK1 = 40.55;
  let truckVehicle = false;
  function spawnTruck() {
    if (truck.g) return;
    const G = new THREE.Group(); G.name = 'rw-truck';
    const body = carBody('mini_truck', { plate: { town: '杜王', cls: '480', kana: 'う', num: '7-12' }, cast: true });
    if (body) G.add(body);
    // the load: water-main sections on the bed
    for (const x of [-0.36, 0.36]) { const p = lpModel('concrete_pipe', x, 0.66, -0.85, { ry: PI / 2, cast: false }); p.scale.setScalar(0.33); G.add(p); }
    // the driver in the cab (right-hand drive)
    const h = createCharacter('delivery', { seed: 71 });
    h.root.position.set(-0.34, 0.44, 0.72); h.sit(0.36);
    G.add(h.root);
    truck.driver = h; truck.voice = voiceOf(h, { base: 140, duty: 0.5 });
    G.rotation.y = -PI / 2;
    truck.x = TRUCK0; truck.state = 'wait'; truck.speed = 0;
    G.position.set(truck.x, 0, truck.z);
    g.scene.add(G);
    truck.g = G;
    truck.obs = P.addObstacle(truck.x - 1.75, truck.x + 1.75, truck.z - 0.86, truck.z + 0.86, 'rw-truck');
    if (!truckVehicle) { truckVehicle = true; crowdOf(g).addVehicle?.(() => (truck.g ? { minX: truck.x - 1.8, maxX: truck.x + 1.8, minZ: truck.z - 0.9, maxZ: truck.z + 0.9 } : null)); }
    const hit = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.8, 3.4), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 0.9; hit.name = 'rw-truck-hit'; G.add(hit);
    g.interaction.add(hit, {
      reach: 2.6,
      hint: () => (truck.state === 'wait' || truck.state === 'move' ? { key: g.held.has('rw_flag') ? 'Hold LMB' : '', text: 'The pipe truck', sub: g.held.has('rw_flag') ? 'Flag up, walk behind it, keep out of its way' : 'Okubo has the flag' } : null),
      use: () => false,
      noHighlight: true,
    });
    truck.hit = hit;
  }
  function removeTruck() {
    if (!truck.g) return;
    g.interaction.remove(truck.hit);
    truck.g.removeFromParent(); truck.driver?.dispose?.();
    if (truck.obs) P.removeObstacle(truck.obs);
    truck.g = null; truck.obs = null; truck.state = 'none';
  }
  const driverSay = (text, dur = 2.6) => { if (truck.driver) g.bubbles?.say(truck.driver, text, { dur, onChar: truck.voice }); };
  let flagUp = false;
  function updateTruck(dt) {
    if (!truck.g) return;
    truck.driver?.update?.(Math.min(dt, 0.05), { speed: 0 });
    truck.lineT -= dt;
    const flagging = g.held.holding('rw_flag') && (g.input?.button?.(0) || truck.auto) && !g.talk?.active && !g.uiOpen && !g.cutscene?.active;
    if (truck.auto && (truck.state === 'wait' || truck.state === 'move')) { P.pos.x = Math.min(truck.x + 1.72 + 3.4, ST.BARRIER - 0.5); P.pos.z = truck.z + 1.5; P.yaw = Math.atan2(truck.x + 1.72 - P.pos.x, truck.z - P.pos.z) + PI; } // (debug / tests: walk behind it, to one side, facing it)
    // the flag up in your hand while you hold the button
    // (held.pose stays 'long' so the hand keeps its grip on the pole: src/game/FPBody.js grips by the pose's name)
    if (flagging !== flagUp && g.held.item) { flagUp = flagging; try { g.held.startTrans(flagging ? 'rw_flagUp' : g.held.poseFor(g.held.item), 0.2); g.held.pose = g.held.poseFor(g.held.item); } catch { /* */ } }
    if (truck.state !== 'wait' && truck.state !== 'move') return;
    if (flagging) truck.lastFlag = g.time;
    const rear = truck.x + 1.72, dx = P.pos.x - rear, dz = P.pos.z - truck.z;
    const inPath = dx > -0.4 && dx < 1.6 && Math.abs(dz) < 1.15;
    const behind = dx > 0.4 && dx < 13 && Math.abs(dz) < 5;
    const flagOk = g.time - truck.lastFlag < 2.5;
    const go = flagOk && behind && !inPath && truck.lastFlag > 0;
    truck.speed = go ? Math.min(1.05, truck.speed + dt * 0.8) : Math.max(0, truck.speed - dt * 2.5);
    if (go && truck.state === 'wait') { truck.state = 'move'; driverSay('Right. Bring me back, then.'); }
    if (!go && truck.speed <= 0 && truck.state === 'move' && truck.lineT <= 0) {
      truck.lineT = 6;
      driverSay(inPath ? 'Oi! Out of the way!' : !flagOk ? 'Which way? Show me the flag!' : 'Where\'d you go?');
    }
    if (truck.state === 'wait' && P.pos.distanceTo(truck.g.position) < 6 && truck.lineT <= 0) { truck.lineT = 14; driverSay(g.held.has('rw_flag') ? 'You guiding me? Get round the back where I can see you. Flag up.' : 'Waiting on Okubo\'s lot. They\'re sending someone with a flag.'); }
    if (truck.speed > 0) {
      truck.x = Math.min(TRUCK1, truck.x + truck.speed * dt);
      truck.g.position.x = truck.x;
      if (truck.obs) { truck.obs.minX = truck.x - 1.75; truck.obs.maxX = truck.x + 1.75; }
      if ((truck.beepT -= dt) <= 0) { truck.beepT = 0.62; sfx('rwBeep', { pos: V(rear, truck.z, 1.0), vol: 0.5 }); }
    }
    if (truck.x >= TRUCK1 - 1e-3) {
      truck.state = 'done'; truck.speed = 0;
      driverSay('That\'ll do. Cheers.');
      if (g.held.item && flagUp) { flagUp = false; try { g.held.startTrans(g.held.poseFor(g.held.item), 0.2); } catch { /* */ } }
      O.n.say('STOP! That\'s it. Good.', { style: 'shout' });
      setTimeout(() => arrived(), 1400);
    }
  }
  async function arrived() {
    const qs = q();
    if (!qs?.isActive(QUEST) || qs.stepIndex(QUEST) !== 2) return;
    const fi = g.held.find('rw_flag'); if (fi >= 0) g.held.consume(fi);
    qs.advance(QUEST);
    const talkIt = async (tk) => {
      await tk.say('Pipes in. Now we can finish.', { gesture: 'yep' });
      await tk.say('...One more thing, and it\'s not for me.');
      await tk.say('Kenta\'s girl turned six on Sunday and he worked through it. She collects those capsule toys of yours. If you\'ve got one going spare, I\'d count it as a favour.');
      await tk.say('Do that, and we\'ll have the plates up and the road open before the evening.');
    };
    callOverNow(O, () => { if (P.pos.distanceTo(O.n.pos) < 5 && !g.talk.active) g.talk.start(O.n, talkIt); else O.n.say('Kenta\'s girl collects your toys. If you\'ve got one spare...'); });
  }

  // ---------------- the quest
  q()?.define({
    id: QUEST, title: 'Okubo\'s crew', giver: 'rw_okubo', giverName: 'Okubo', color: '#f0b030',
    desc: 'Help the roadworks crew finish early, and the road to the station opens.',
    steps: [
      { text: (G, Q) => `Three cold drinks for the crew (${Q?.data?.drinks || 0}/3)`, sub: 'From any vending machine · hand them to Okubo at the barrier', talk: 'rw_okubo' },
      { text: () => (g.held.has('rw_tube') ? 'Bring the drawing tube back to Okubo' : 'Find Okubo\'s drawing tube'), sub: () => (g.held.has('rw_tube') ? 'He\'s at the barrier past the east underpass' : 'He went for a coffee at the drink machines at the west end of the lane'), talk: 'rw_okubo' },
      { text: 'Flag the pipe truck back through the underpass', sub: () => (g.held.has('rw_flag') ? 'Hold LMB with the flag, walk behind it, keep out of its way' : 'Get the flag from Okubo') },
      { text: 'A capsule toy for Kenta\'s daughter', sub: 'Hold a capsule or a figure and talk to Kenta', talk: 'rw_kenta' },
    ],
    reward: { text: 'The road to the station is open' },
    onStep: () => syncQuest(),
    onComplete: () => { st.regular = true; const go = () => (g.talk?.active || g.cutscene?.active ? setTimeout(go, 250) : packUp()); setTimeout(go, 400); },
  });
  function syncQuest() {
    const s = qStep();
    tubeObj.visible = s === 1 && !g.held.has('rw_tube');
    tubeHit.userData.disabled = !tubeObj.visible;
    if (s === 2 && !truck.g && !st.open) spawnTruck();
    if (s !== 2 && truck.g && truck.state !== 'done') removeTruck();
  }

  // ---------------- the pack-up (the quest's ending): a cutscene, then the road is open
  function packUp() {
    if (st.open) return;
    const C = g.cutscene;
    const finish = () => openNow('quest');
    if (!C) { finish(); return; }
    for (const c of crew) { c.run.set(null); c.n.script = true; dropItems(c); c.n.h.sit(0); c.where = null; c.yGoal = 0; }
    C.play(function* (cs) {
      yield cs.fade(1, 0.5);
      // everyone up on the road, the boss at the barrier
      tp(O, 44.05, 9.6, -PI / 2); tp(GEN, 44.0, 6.9, -PI / 2); tp(KEN, 46.9, 6.45, PI / 2); tp(YAS, 48.4, 7.6, -PI / 2);
      for (const c of crew) { c.prop = null; setG(c, null); }
      // Kenta and Yasu take the two cones off the plates
      KEN.cone = cones[1]; YAS.cone = cones[0]; setG(KEN, 'rw_carry'); setG(YAS, 'rw_carry');
      yield cs.cam({ pos: V(40.6, 12.5, 1.75), look: V(46.5, 8.2, 0.9), dur: 0 });
      yield cs.fade(0, 0.6);
      O.n.say('Right! Pack it up! Plates first!', { style: 'shout' }); setG(O, 'shout');
      exc.pose(-0.5, 1.05, 0.32); // (the arm folds in for the low-loader)
      yield cs.wait(1.6);
      setG(GEN, 'yep');
      KEN.n.walk([V(47.9, 6.45), V(47.9, 12.95)], { speed: 1.3 }); YAS.n.walk([V(48.6, 12.9), V(45.5, 13.0)], { speed: 1.1 });
      GEN.n.walk([V(44.0, 9.0), V(44.0, 12.6)], { speed: 0.9 });
      yield cs.cam({ pos: V(41.2, 13.2, 2.2), look: V(48.0, 9.0, 0.6), dur: 3.2 });
      setG(GEN, 'reach_low');
      yield cs.wait(0.8);
      sfx('rwClank', { pos: V(46, 11, 0.2), vol: 0.8 });
      O.n.say('Gen, the lamps. Yasu, sweep up behind the plates.');
      yield cs.wait(2.2);
      yield cs.fade(1, 0.8);
      KEN.cone = YAS.cone = null;
      openNow('quest');
      yield cs.say('Two hours later.', 1.0);
      cs.hideSay();
      // the road open: the crew by the yard, saying goodbye
      tp(O, 42.4, 9.4, -PI / 2); tp(GEN, 43.6, 7.4, -PI / 2 - 0.3); tp(KEN, 43.3, 10.8, -PI / 2 + 0.3); tp(YAS, 44.6, 9.0, -PI / 2);
      for (const c of crew) { c.n.script = true; setG(c, null); }
      yield cs.wait(1.4);
      yield cs.cam({ pos: V(38.4, 10.6, 1.65), look: V(46.0, 9.4, 1.3), dur: 0 });
      yield cs.fade(0, 0.8);
      O.n.say('There. Road\'s yours.', {}); setG(O, 'explain');
      yield cs.wait(2.2);
      O.n.say('If anyone asks, tell them the Okubo-gumi finished three weeks early. They won\'t believe you.');
      yield cs.cam({ pos: V(39.0, 10.2, 1.7), look: V(44.0, 9.4, 1.4), dur: 3.0 });
      setG(KEN, 'wave'); setG(GEN, 'bow');
      yield cs.wait(1.4);
      KEN.n.say('Thanks! From Mii-chan too!');
      yield cs.wait(2.0);
      setG(YAS, 'wave');
      for (const c of crew) { c.n.script = false; c.n.walk(sitePathOpen(c.n.pos), { speed: c === GEN ? 0.95 : 1.15 }); c.leaving = true; }
      yield cs.wait(1.4);
      yield cs.toPlayer(1.0);
    });
    void finish;
  }
  const sitePathOpen = (p) => [V(Math.max(44.4, p.x + 0.5), clamp(p.z, 6.6, 12.8)), V(55, 6.9), V(61.9, 4.0), V(62.0, -9.2)];

  // ---------------- open the road (paid: the next morning; the quest: after the pack-up; a save that owns the Kaikan)
  let patchCol = null;
  function applyOpen() {
    const open = !!st.open;
    site.visible = !open; siteDeep.visible = !open;
    after.visible = open;
    for (const o of obs) o.enabled = !open;
    vanObs.enabled = open;
    if (ph && open) {
      for (const c of cols) ph.removeCollider(c);
      cols.length = 0;
      if (!patchCol) patchCol = ph.addBox({ center: V((TR.x0 + TR.x1) / 2, (TR.z0 + TR.z1) / 2, -0.25), half: new THREE.Vector3((TR.x1 - TR.x0) / 2, 0.25, (TR.z1 - TR.z0) / 2), material: 'asphalt' });
    }
    station.setOpen(open);
    if (open) { removeTruck(); tubeObj.visible = false; tubeHit.userData.disabled = true; shovel.visible = flag.visible = false; for (const c of crew) c.cone = null; }
  }
  function openNow(why = 'debug') {
    if (st.open) return false;
    st.open = true; st.openDay = day(); st.openWhy = why;
    if (why !== 'quest') for (const c of crew) { c.run.set(null); dropItems(c); c.n.setPresent(false); c.n.script = false; }
    if (q()?.isActive(QUEST) && why !== 'quest') q().reset(QUEST);
    applyOpen();
    g.events.emit('stationOpen', { why });
    g.growth?.dirty !== undefined && (g.growth.dirty = true);
    g.save?.();
    return true;
  }
  g.events.on('newDay', ({ day: d }) => { if (!st.open && st.paid && d > st.paidDay) { openNow('paid'); g.news?.('The road to the station is open', 'Okubo Construction worked through the night. The plates are up.', 7000); } });
  if (!st.open && st.paid && day() > st.paidDay) st.open = true;
  applyOpen();

  // ---------------- Okubo, an occasional regular in the evening (after his favour)
  const regular = { on: false };
  function regularTick() {
    if (!st.open || !st.regular) return;
    const h = hours(), want = h >= 17 && h < 20 && day() % 3 !== 0 && day() > (st.openDay || 0);
    const n = O.n;
    if (want && !regular.on) {
      regular.on = true; O.run.set(null); dropItems(O);
      n.script = false; n.place(GONE, 0); n.setPresent(true); setG(O, null);
      n.walk([V(62.0, 2.0), V(61.0, 5.0), V(56.0, 12.9), V(54.6, 18.55)], { face: PI });
      O.run.set((function* () { yield () => !n.walking; n.faceYaw = PI; setG(O, 'drink'); holdItem(O, canMesh(pick(cans)), 'R'); for (;;) yield 60; })());
    }
    if (!want && regular.on && !n.talkLock) {
      regular.on = false; dropItems(O); setG(O, null);
      O.run.set((function* () { n.walk([V(56.0, 12.9), V(61.0, 5.0), V(62.0, -9.2)], {}); yield () => !n.walking; n.setPresent(false); })());
    }
  }

  // ---------------- per frame
  let first = true, maskT = 0, dustT = 0, hammerT = 0, flashT = 0, tick = 0, lastH = hours();
  function update(dt) {
    const cam = g.camera.position;
    if (site.visible) exc.update(dt);
    deep.visible = cam.x > 22;
    // the lamps blink: two banks alternating, a hard on / off (battery flashers)
    flashT += dt;
    const on = Math.floor(flashT / 0.5) % 2;
    for (let k = 0; k < 2; k++) for (const mt of FLASH[k]) mt.emissiveIntensity = mt.userData.lens && !st.open && (k === on) ? 2.2 : 0;
    if ((maskT -= dt) <= 0 && pendingMasks.length) { maskT = 0.5; for (let i = pendingMasks.length - 1; i >= 0; i--) if (pendingMasks[i]()) pendingMasks.splice(i, 1); }
    // the crew
    const ph = phase();
    const away = cam.x < 18 && !g.cutscene?.active; // (the camera far up the lane: nobody here is drawn, skip their bodies)
    if (st.open) {
      for (const c of crew) if (c.leaving && c.n.present && !c.n.walking && !c.n.script) { c.leaving = false; c.n.setPresent(false); }
      regularTick();
      if (!O.leaving && !O.n.talkLock) O.run.tick(dt);
      for (const c of crew) if (c.n.present && (!away || c.n.walking)) c.n.update(dt);
    } else {
      const hNow = hours(), jump = Math.abs(hNow - lastH) > 0.2; lastH = hNow;
      const far = cam.x < 18 || jump; // (out of sight, or the clock jumped: the crew just are where their day has them)
      for (const c of crew) {
        if (c.n.script) { if (c.n.present) c.n.update(dt); continue; }
        if (c.phase !== ph && !c.called) startPhase(c, ph, first || far);
        if (!c.n.talkLock) c.run.tick(dt);
        // y: down into the trench, up into the hut
        const r = c.n.h.root.position;
        if (Math.abs(r.y - c.yGoal) > 1e-3) r.y += clamp(c.yGoal - r.y, -dt * 1.1, dt * 1.1);
        if (c.n.present && (!away || c.n.walking || c.called)) c.n.update(dt);
      }
      first = false;
      placeTools(dt);
      // Kenta's spoil over the trench edge, the breaker's grit and its racket
      if (KEN.toss && KEN.n.present) { KEN.toss = false; if (P.pos.distanceTo(KEN.n.pos) < 25) g.effects?.puff?.({ pos: V(KEN.n.pos.x + 0.35, 6.55, 0.08), count: 5, colors: [0x8c7a62, 0x6e5e4a, 0xa89880], speed: 0.35, radius: 0.1 }); }
      if (YAS.hammering && YAS.n.present && YAS.gest === 'rw_hammer') {
        const d = P.pos.distanceTo(BREAKER);
        if ((dustT -= dt) <= 0 && d < 30) { dustT = 0.14; g.effects?.puff?.({ pos: V(BREAKER.x - 0.05, BREAKER.z, 0.03), count: 2, colors: [0x9a9890, 0x6e6c66, 0xb8b4aa], speed: 0.4, radius: 0.08 }); }
        if ((hammerT -= dt) <= 0 && d < 45) { hammerT = 0.4; sfx('rwBreaker', { pos: V(BREAKER.x, BREAKER.z, 0.4), vol: 0.55 }); }
      }
      // Gen stops you at the barrier
      stopT -= dt;
      const pl = P.pos;
      if (!stopBusy && stopT <= 0 && GEN.n.present && GEN.gest === 'rw_flag' && !GEN.n.talkLock && !g.talk?.active && !g.cutscene?.active && pl.x > BX - 3.2 && pl.x < BX && pl.z > R0 && pl.z < ST.PLAZA[1] && !O.called) {
        stopT = 60;
        barrierStop();
      }
      // a wish for Kenta to come over (his step), when you're at the barrier
      if (qStep() === 3 && pl.x > BX - 2.2 && pl.x < BX && pl.z > R0 && pl.z < R1 && !KEN.called && KEN.n.present && KEN.where !== 'seat' && !g.talk?.active && (tick++ % 30 === 0)) callOverNow(KEN, () => KEN.n.say('Oyakata says you wanted me?'));
    }
    updateTruck(dt);
    if (O.n.present && O.n.talkLock) O.n.faceTo(P.pos);
  }

  // ---------------- the player's raised flag (first person)
  POSES.rw_flagUp ||= { pos: new THREE.Vector3(0.3, 0.05, -0.64), rot: new THREE.Euler(0.15, -0.55, -0.3) }; // (up and out to the right, clear of the view)

  syncQuest();
  g.events.on('sideQuest', (e) => { if (e?.id === QUEST) syncQuest(); });

  const api = {
    root, view, deep, crew, byId, state: st, phase, update, truck,
    get isOpen() { return !!st.open; },
    open: (why = 'debug') => openNow(why),
    pay: (v = PRICE) => { if (st.open) return false; st.paid = true; st.paidDay = day(); st.paidAmt = v; return true; },
    packUp: () => { st.regular = true; packUp(); },
    spawnTruck, removeTruck, takeTube, excavator: exc, tube: tubeObj, callOver: (id) => callOverNow(byId[id] || O), chat: (id) => chat(byId[id] || O),
    barrierStop,
    blocks: () => (st.open ? null : 'The road to the station is still dug up'),
  };
  return api;
}
