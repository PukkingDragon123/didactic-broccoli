// The riverside's own people (src/world/River.js, past the west underpass): Mr. Mizuno, who keeps the shrine; Old
// Sasaki, who fishes off the floodplain in the afternoons; Haruka, who runs the levee path. They are Lane roster
// entries (src/npc/Lane.js) with acts of their own: they walk the riverside by its own little path graph (riverRoute
// below, built round the riverside's obstacles), stand on its sloping ground (riverGround(), a Lane extra) and come
// and go through the thickets at both ends of the levee path, out of sight (or, for Mr. Mizuno, behind the hall).
import * as THREE from 'three';
import { R, groundAt } from '../world/River.js';
import { opener } from './roster.js';
import { makeToolMesh } from '../game/Held.js';
import { TOOLS } from '../data/tools.js';
import { holdIn, free } from './streetProps.js';
import { lpModel } from '../kit/place.js';
import { audio } from '../core/audio.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => a + Math.random() * (b - a);
const V = (x, z) => new THREE.Vector3(x, 0, z);
const _v = new THREE.Vector3(), _water = new THREE.Vector3(-60, R.YW, 0);
const sfx = (name, o) => { try { audio.play(name, o); } catch { /* audio not ready */ } };

/** Where the riverside people come from and go to: deep in the thickets at both ends of the levee path. */
export const GATE_N = [-45.55, 43.0], GATE_S = [-45.45, -25.0];
/** ...reached through the gap at the inner end of the barricades across the levee path (just inside the riverside). */
export const GAP_N = [-45.6, 36.9], GAP_S = [-45.6, -18.9];
/** From outside the riverside (a gate), in through its gap first. */
const viaGap = (p) => (p.z > R.Z1 ? [V(GAP_N[0], R.Z1 + 1.2), V(GAP_N[0], GAP_N[1])] : p.z < R.Z0 ? [V(GAP_S[0], R.Z0 - 1.2), V(GAP_S[0], GAP_S[1])] : []);
/** Places on the riverside: [x, z, yaw] (yaw 0 faces +z, π/2 faces +x, toward the lane). */
export const RIVER_SPOTS = {
  mizunoSweep: [-41.6, -3.6, Math.PI],
  mizunoHall: [-40.2, -6.6, -2.6],
  mizunoDoor: [-37.62, -14.4, Math.PI],
  sasakiStool: [-56.3, -6.2, -Math.PI / 2],
  tetsuBench: [-45.72, -0.62, -Math.PI / 2],
  tetsuMouth: [-38.3, 7.4, -0.9],
};

// ------------------------------------------------------------------ the path graph
const NODES = [
  // the underpass and the apron out of it
  [-30.0, 9.3], [-36.2, 9.3], [-39.5, 9.6], [-43.6, 9.6], [-41.0, 4.6],
  // the levee path (the spine)
  ...[-18, -12, -6, 0, 5, 9.6, 14, 18.5, 22.1, 27, 32, 36.5].map((z) => [-46.9, z]),
  // the precinct: through the torii, up the sandō, round the hall
  [-41.0, 1.4], [-40.2, -3.0], [-41.0, -6.5], [-39.8, -6.9], [-37.65, -7.6], [-37.65, -14.2], [-42.3, -6.9], [-44.95, -8.0], [-44.95, -15.0],
  // the grove, the bridge over the pond, the hokora
  [-41.5, 14.4], [-38.6, 19.5], [-39.0, 22.1], [-45.0, 22.1], [-39.2, 27.5], [-42.5, 28.0], [-41.0, 32.5], [-42.6, 33.6],
  // the floodplain path
  ...[-18, -9, 0, 9, 18, 27, 36].map((z) => [-55.0, z]),
].map(([x, z]) => V(x, z));
let BOXES = [], EDGES = null;
const PAD = 0.3;

/** Hand the router the riverside's obstacles (src/world/River.js buildRiver().obstacles). */
export function setRiverNav(boxes) { BOXES = boxes.filter(Boolean); EDGES = null; }

const inBox = (b, p, pad) => p.x > b.minX - pad && p.x < b.maxX + pad && p.z > b.minZ - pad && p.z < b.maxZ + pad;
function segHits(a, b, o, pad) {
  let t0 = 0, t1 = 1;
  const d = [b.x - a.x, b.z - a.z], p = [a.x, a.z], lo = [o.minX - pad, o.minZ - pad], hi = [o.maxX + pad, o.maxZ + pad];
  for (let i = 0; i < 2; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (p[i] < lo[i] || p[i] > hi[i]) return false; continue; }
    let ta = (lo[i] - p[i]) / d[i], tb = (hi[i] - p[i]) / d[i];
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 > t1) return false;
  }
  return true;
}
/** Can someone walk straight from a to b? (Boxes either end stands in don't count: leaving a seat, a gate.) */
export function clearWay(a, b) {
  for (const o of BOXES) {
    if (!o.enabled || inBox(o, a, PAD - 0.05) || inBox(o, b, PAD - 0.05)) continue;
    if (segHits(a, b, o, PAD)) return false;
  }
  return true;
}
function edges() {
  if (EDGES) return EDGES;
  EDGES = NODES.map(() => []);
  for (let i = 0; i < NODES.length; i++) for (let j = i + 1; j < NODES.length; j++) {
    const d = NODES[i].distanceTo(NODES[j]);
    if (d < 16 && clearWay(NODES[i], NODES[j])) { EDGES[i].push([j, d]); EDGES[j].push([i, d]); }
  }
  return EDGES;
}
/** Waypoints from a to b on the riverside (b last); a straight line when nothing is in the way. */
export function riverRoute(a, b) {
  const B = V(b.x, b.z);
  if (clearWay(a, B)) return [B];
  const E = edges(), n = NODES.length;
  const dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (clearWay(a, NODES[i])) dist[i] = Math.hypot(NODES[i].x - a.x, NODES[i].z - a.z);
  let best = -1, bestD = Infinity;
  for (;;) {
    let u = -1, ud = Infinity;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < ud) { ud = dist[i]; u = i; }
    if (u < 0) break;
    done[u] = 1;
    const tail = NODES[u].distanceTo(B);
    if (ud + tail < bestD && clearWay(NODES[u], B)) { bestD = ud + tail; best = u; }
    if (ud >= bestD) break;
    for (const [v, w] of E[u]) if (ud + w < dist[v]) { dist[v] = ud + w; prev[v] = u; }
  }
  if (best < 0) return [B]; // (no way found: straight there)
  const pts = [B];
  for (let u = best; u >= 0; u = prev[u]) pts.unshift(NODES[u].clone());
  return pts;
}

// ------------------------------------------------------------------ shared helpers (Lane acts run with this = Lane)
/** Is a point out of the player's sight (behind the camera, off screen or far away)? */
export function unseen(L, x, z, far = 32) {
  const g = L.game, p = g.player.pos;
  if (Math.hypot(p.x - x, p.z - z) > far) return true;
  return !L.onScreen(_v.set(x, groundAt(x, z) + 1.2, z), 1.08);
}
/** Walk n to a riverside spot by the path graph; a waiter. */
/** Waypoints from a to b anywhere on the riverside, in and out through the barricade gaps when either end is past them. */
export function riverPath(a, b) {
  const t = V(b.x, b.z), pre = viaGap(a), from = pre.length ? pre[pre.length - 1] : a;
  const out = t.z > R.Z1 || t.z < R.Z0 ? viaGap(t).reverse() : [];
  const pts = [...pre, ...riverRoute(from, out.length ? out[0] : t)];
  if (out.length) pts.push(out[1], t);
  return pts;
}
export function riverGo(L, n, to, { speed, face } = {}) {
  const t = Array.isArray(to) ? V(to[0], to[1]) : to;
  n.walk(riverPath(n.pos, t), { speed, face: face ?? (Array.isArray(to) ? to[2] : null) });
  return () => !n.walking || !n.present;
}
/** Step into the riverside: straight at the spot if nobody's looking, else out of the nearest thicket. */
export function* riverEnter(L, n, spot, { door = null } = {}) {
  if (n.present) return;
  if (unseen(L, spot[0], spot[1], 26)) { n.place(V(spot[0], spot[1]).setY(groundAt(spot[0], spot[1])), spot[2] ?? 0); n.setPresent(true); return; }
  const gates = door ? [door] : [GATE_N, GATE_S];
  const g0 = gates.slice().sort((a, b) => Math.hypot(a[0] - spot[0], a[1] - spot[1]) - Math.hypot(b[0] - spot[0], b[1] - spot[1]))[0];
  // (only from a gate nobody's watching: wait a little for the player to look away)
  for (let i = 0; i < 20 && !unseen(L, g0[0], g0[1], 14); i++) yield L.wait(1);
  n.place(V(g0[0], g0[1]), 0);
  n.setPresent(true);
}
/** Leave by the nearest thicket (or a door), vanishing only once out of sight. */
export function* riverLeave(L, n, door = null) {
  if (!n.present) return;
  n.clearGesture(); n.h.sit?.(0); n.look = null;
  const p = n.pos, g0 = door || (Math.abs(p.z - GATE_N[1]) < Math.abs(p.z - GATE_S[1]) ? GATE_N : GATE_S);
  yield riverGo(L, n, V(g0[0], g0[1]));
  for (let i = 0; i < 25 && !unseen(L, n.pos.x, n.pos.z, 30); i++) yield L.wait(1);
  n.setPresent(false);
}
/** Riverside people stand on the riverside's ground (the bank, the floodplain, the bridge): a Lane extra. */
export function riverGround(L, ids) {
  return (dt) => {
    for (const id of ids) {
      const n = L.npc(id);
      if (!n?.present) continue;
      const p = n.pos;
      if (p.x > R.XK + 0.2) { if (p.y) p.y = 0; continue; }
      const y = groundAt(p.x, p.z);
      p.y += (y - p.y) * Math.min(1, dt * 12);
    }
  };
}
function sayNear(n, lines, d = 12, style) { if (n.present && n.playerDist < d && !n.talking) n.say(pick(lines), style ? { style } : undefined); }

// ------------------------------------------------------------------ Mr. Mizuno, the shrine keeper
const MIZUNO = {
  id: 'kannushi', name: 'Mr. Mizuno', role: 'Keeps the riverside shrine', stranger: 'the shrine keeper', color: '#9ab0d8',
  look: 'kannushi', seed: 31, voice: { base: 176, duty: 0.25 }, tts: { pitch: 0.82, rate: 0.9 }, speed: 0.95, river: true,
  door: RIVER_SPOTS.mizunoDoor, spot: RIVER_SPOTS.mizunoSweep,
  hours: [[6.5, 11.5, 'sweep'], [11.5, 13, 'home'], [13, 17.5, 'tend'], [17.5, 6.5, 'home']],
  lines: {
    idle: ['There.', 'The camphor drops leaves all year round. Every year I forget.', 'Mm.', 'Nearly done.'],
    near: ['Welcome.', 'Good day to you.', 'Mind the gravel, it was raked this morning.'],
    home: ['Time for tea.', 'That will do for today.'],
    slapped: ['...!', 'In front of the gods? Really?'],
    slappedAgain: ['Leave. Now. Come back when you have learned some manners.'],
    remember: ['You struck me once. The gods remember. So do I.'],
  },
  setup(L, n) { n.muttT = rnd(20, 40); },
  idle(L, n, dt) {
    n.look = n.playerDist < 5 ? 'player' : null;
    if ((n.muttT -= dt) <= 0) { n.muttT = rnd(30, 60); sayNear(n, n.def.lines.idle, 10, 'think'); }
  },
  acts: {
    /** Mornings: the broom up and down the sandō. */
    *sweep(n) {
      const L = this;
      yield* riverEnter(L, n, RIVER_SPOTS.mizunoSweep, { door: RIVER_SPOTS.mizunoDoor });
      if (!n.props?.length) {
        let broom = null;
        // (his bamboo houki, src/plugins/shrinechores.js; the lane's broom if that isn't there)
        try { broom = makeToolMesh(TOOLS.houki ? 'houki' : 'broom'); broom.scale.setScalar(broom.userData.handScale || 1); } catch { broom = null; }
        if (broom) { holdIn(n.h, broom, 'R', [0, -0.25, 0.08]); broom.rotation.x = 0.5; n.props = [broom]; }
      }
      const pts = [[-41.6, -3.6], [-40.4, -1.0], [-41.2, -5.6], [-40.6, 0.4], [-41.8, -2.2]];
      for (let k = 0; ; k++) {
        const p = pts[k % pts.length];
        n.clearGesture();
        yield riverGo(L, n, V(p[0], p[1]), { face: Math.PI + rnd(-0.6, 0.6) });
        n.gesture('sweep');
        sfx('sweep', { pos: n.pos.clone().setY(0.3), vol: 0.25 });
        if (Math.random() < 0.3) sayNear(n, n.def.lines.idle, 10, 'think');
        yield L.wait(rnd(9, 16));
        if (L.want(n) !== 'sweep') break;
      }
      n.clearGesture();
      for (const p of n.props || []) free(p);
      n.props = [];
      n.activity = null;
    },
    /** Afternoons: hands behind his back by the hall, now and then a look round the grounds. */
    *tend(n) {
      const L = this;
      yield* riverEnter(L, n, RIVER_SPOTS.mizunoHall, { door: RIVER_SPOTS.mizunoDoor });
      for (;;) {
        yield riverGo(L, n, V(RIVER_SPOTS.mizunoHall[0], RIVER_SPOTS.mizunoHall[1]), { face: RIVER_SPOTS.mizunoHall[2] });
        n.gesture('patrol');
        yield L.wait(rnd(25, 50));
        if (L.want(n) !== 'tend') break;
        const p = pick([[-38.4, -2.6], [-43.4, -3.6], [-41.0, 3.9], [-42.0, 15.8]]);
        n.clearGesture();
        yield riverGo(L, n, V(p[0], p[1]));
        yield L.wait(rnd(6, 12));
      }
      n.clearGesture();
      n.activity = null;
    },
    *home(n) { for (const p of n.props || []) free(p); n.props = []; yield* riverLeave(this, n, RIVER_SPOTS.mizunoDoor); },
  },
  chat(L, n, { first }) {
    const g = L.game, q = g.sideQuests;
    const tetsu = q?.isActive('tetsu_mika') ? 'quest' : q?.isDone('tetsu_mika') ? 'done' : 'none';
    return { start: [
      ...opener(L, n, { first, firstHello: ['Welcome. I look after this shrine. Mizuno.', 'You came through the underpass? Not many do, these days.'], hello: ['Ah, the gacha shop. Welcome back.', 'Good day.', 'Back again? Good.'] }),
      { choose: [
        { text: 'How do I pray here?', then: ['Wash your hands if the basin has water. It hasn\'t, this week. The pipe.', 'A coin in the box, ring the bell. Two bows, two claps, one more bow.', 'Five yen is a good coin. Go-en. It sounds like "a connection".'] },
        { text: 'What are the fortunes?', then: ['A hundred yen. Shake the box, a stick comes out, the number gives you your slip.', 'If it\'s a bad one, tie it on the rack by the stand. Leave it with the gods. Don\'t take it home.'] },
        { text: 'And the wooden plaques?', then: ['Ema. Five hundred yen. Write your wish and hang it on the rack.', 'Write it plainly. The gods are old. They don\'t care for riddles.'] },
        { text: 'Do you know Tetsu?', if: () => tetsu !== 'none' || L.mem.met('tetsu'), then: tetsu === 'done'
          ? ['He came and apologised. For the lantern. Bowed so low his hair touched the gravel.', 'I told him he can sit on the bench, so long as he doesn\'t smoke on it.', { rel: 1 }]
          : ['The Kurosawa boy. He knocked over the stone lantern by the gate when he was in middle school. Cracked the cap.', 'I told him not to set foot past the torii until he could say sorry properly. He never has.', 'His sister is a sweet girl, though.'] },
        { text: 'Who is the old man fishing?', then: ['Sasaki-san. He used to work the gravel barges on this river. Now he sits there every afternoon.', 'Carp, mostly. He puts them all back.'] },
        { text: 'Goodbye.', then: ['Take care going back through the tunnel.'] },
      ], time: 12, timeout: 5 },
    ] };
  },
};

// ------------------------------------------------------------------ Old Sasaki, fishing off the floodplain
const SASAKI = {
  id: 'tsuribito', name: 'Old Sasaki', role: 'Fishes the river every afternoon', stranger: 'the old man fishing', color: '#a8b070',
  look: 'tsuribito', seed: 41, voice: { base: 120, duty: 0.5 }, tts: { pitch: 0.7, rate: 0.85 }, speed: 0.85, river: true,
  door: GATE_N, spot: RIVER_SPOTS.sasakiStool, greet: [null, 'Mm.', null, '{w}.'],
  hours: [[13, 18.2, 'spot'], [18.2, 13, 'home']], // ('spot': his own act below, and his idle runs while he's there)
  lines: {
    idle: ['Nothing yet.', 'They\'re down deep today.', 'Hm.', 'The water\'s warm. They won\'t bite when it\'s warm.'],
    near: ['Keep your voice down. You\'ll scare them.', 'Mind the line.'],
    home: ['That\'s enough for one day.'],
    slapped: ['Hey! I\'m holding a rod here!', 'What was that for?'],
    slappedAgain: ['One more and you go in the river.'],
    remember: ['The one who slaps old men. I remember you.'],
  },
  setup(L, n) {
    n.muttT = rnd(30, 60);
    // his stool, his rod on its rest out over the water, the line and his bucket (there while he is)
    const g = L.game, grp = new THREE.Group(); grp.name = 'sasaki-gear'; grp.visible = false;
    const [sx, sz] = RIVER_SPOTS.sasakiStool, y0 = R.YK;
    grp.add(lpModel('stool_wood', sx + 0.1, y0, sz, { ry: 0.3, cast: false }));
    grp.add(lpModel('bucket', sx + 0.3, y0, sz + 0.65, { ry: 1.1, cast: false }));
    const rod = new THREE.Group(), ang = 0.44, butt = new THREE.Vector3(sx - 0.25, y0 + 0.05, sz - 0.62);
    rod.position.copy(butt); rod.rotation.set(-ang, -Math.PI / 2 - 0.12, 0, 'YXZ');
    rod.add(lpModel('rv_rod', 0, -0.06, 1.58, { cast: false }));
    grp.add(rod);
    const dir = new THREE.Vector3(0, 0, 1).applyEuler(rod.rotation), tip = butt.clone().addScaledVector(dir, 3.12);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([tip, new THREE.Vector3(tip.x - 0.25, R.YW + 0.01, tip.z)]), new THREE.LineBasicMaterial({ color: 0x3a3a34, transparent: true, opacity: 0.55 }));
    grp.add(line);
    g.scene.add(grp);
    n.gear = grp;
  },
  idle(L, n, dt) {
    n.look = n.playerDist < 3.2 ? 'player' : _water.setZ(n.pos.z - 1.2);
    if ((n.muttT -= dt) <= 0) {
      n.muttT = rnd(40, 80);
      if (Math.random() < 0.15) { sayNear(n, ['Oh? ...Oh! Here we go!', 'Got one!'], 16); n.h.nod?.(0.8); setTimeout(() => sayNear(n, ['Just a little one. Back you go.', 'Carp. Thirty centimetres. Back you go, then.'], 16), 3500); }
      else sayNear(n, n.def.lines.idle, 12, 'think');
    }
  },
  acts: {
    *spot(n) {
      const L = this, S = RIVER_SPOTS.sasakiStool;
      yield* riverEnter(L, n, S, { door: GATE_N });
      yield riverGo(L, n, V(S[0], S[1]), { face: S[2], speed: 0.85 });
      n.faceYaw = S[2];
      if (n.gear) n.gear.visible = true;
      n.h.sit(0.44);
    },
    *home(n) {
      if (n.gear && n.present) {
        n.h.sit(0);
        yield this.wait(1.2);
        if (n.gear) n.gear.visible = false; // (packed up: rod, stool and bucket go with him)
      }
      yield* riverLeave(this, n, GATE_N);
    },
  },
  chat(L, n, { first }) {
    return { start: [
      ...opener(L, n, { first, firstHello: ['Hm? Oh. Sit if you want. Don\'t talk too loud.', 'Sasaki. I fish. That\'s about it.'], hello: ['You again.', 'Sit, sit.', 'Hm. Afternoon.'] }),
      { choose: [
        { text: 'Caught anything?', then: [pick(['Two this morning. Little ones. Put them back.', 'Not yet. That\'s fishing.', 'A boot, once. Nineteen seventy-one. Good boot, too.'])] },
        { text: 'You put them all back?', then: ['Of course. Where would I keep a carp? In the bath?', 'They know me by now. The big one with the white patch, she\'s laughing at me.'] },
        { text: 'What was the river like before?', then: ['Busier. Barges full of gravel, up and down all day. I was on one for thirty years.', 'Then they built the expressway and the trucks took over. Now there\'s just me and the carp.'] },
        { text: 'See you.', then: ['Mm.'] },
      ], time: 12, timeout: 3 },
    ] };
  },
};

// ------------------------------------------------------------------ Haruka, running the levee path
const HARUKA = {
  id: 'jogger', name: 'Haruka', role: 'Runs the levee path', stranger: 'the jogger', color: '#e8704a',
  look: 'jogger', seed: 53, voice: { base: 330, duty: 0.25 }, tts: { pitch: 1.2, rate: 1.1 }, speed: 2.7, river: true,
  door: GATE_S, spot: [-46.9, 0, 0],
  hours: [[6, 8.5, 'jog'], [16.5, 18.5, 'jog'], [18.5, 6, 'home'], [8.5, 16.5, 'home']],
  lines: {
    pass: ['Morning!', 'On your left!', 'Sorry, coming through!', 'Hi!'],
    passMet: ['Hi again!', 'Lap four!', 'Hey, gacha shop!', 'Nice day for it!'],
    home: ['Okay, that\'s it for today.'],
    slapped: ['Ow! What is WRONG with you?', 'Hey!'],
    slappedAgain: ['Seriously? I\'m calling the police.'],
    remember: ['You\'re the one who slapped me. I run the other way now.'],
  },
  setup(L, n) { n.passT = 0; },
  acts: {
    /** One run of the levee path, end to end, then out of sight round the far side for a while. */
    *jog(n) {
      const L = this;
      n.lap = (n.lap || 0) + 1;
      const [A, B] = n.lap % 2 ? [GATE_S, GATE_N] : [GATE_N, GATE_S];
      if (!n.present) {
        for (let i = 0; i < 30 && !unseen(L, A[0], A[1], 14); i++) yield L.wait(1);
        n.place(V(A[0], A[1]), A === GATE_S ? 0 : Math.PI);
        n.setPresent(true);
      }
      const x = -46.9 + rnd(-0.5, 0.4), [ga, gb] = A === GATE_S ? [GAP_S, GAP_N] : [GAP_N, GAP_S];
      n.walk([...viaGap(n.pos), V(x, ga[1] + Math.sign(gb[1] - ga[1]) * 3), V(x + rnd(-0.3, 0.3), (ga[1] + gb[1]) / 2), V(x, gb[1] - Math.sign(gb[1] - ga[1]) * 3), V(gb[0], gb[1]), ...viaGap(V(B[0], B[1])).reverse().slice(1), V(B[0], B[1])], { speed: rnd(2.5, 2.9) });
      yield () => !n.walking || !n.present;
      for (let i = 0; i < 20 && !unseen(L, n.pos.x, n.pos.z, 18); i++) yield L.wait(1);
      n.setPresent(false);
      yield L.wait(rnd(50, 110));
      n.activity = null;
    },
    *home(n) { if (n.present) yield* riverLeave(this, n); },
  },
  chat(L, n, { first }) {
    return { start: [
      ...opener(L, n, { first, firstHello: ['Hi! Sorry, I\'m a bit out of breath.', 'Haruka. I run here before uni. And after, if I\'ve had a bad day.'], hello: ['Oh, hi!', 'Hey! Give me a second...', 'Hi again!'] }),
      { choose: [
        { text: 'How far do you run?', then: ['Bridge to bridge and back is about six kilometres. Three laps on a good day.', 'One on a bad day. Then I sit on the bench and eat a melon bun.'] },
        { text: 'Isn\'t the punk in the tunnel a problem?', if: () => !L.game.sideQuests?.isDone('tetsu_mika'), then: ['Tetsu? He\'s never asked me for anything. I think he\'s scared of me.', 'I was his tutor for a month. He\'s not stupid. He just doesn\'t try.'] },
        { text: 'Tetsu\'s hanging out here now.', if: () => !!L.game.sideQuests?.isDone('tetsu_mika'), then: ['I saw! He waved at me. Then he pretended he was fixing his hair.'] },
        { text: 'See you.', then: ['Bye! Back to it.'] },
      ], time: 10, timeout: 3 },
    ] };
  },
};
/** Haruka calls out as she runs past you. */
export function joggerPass(L) {
  return (dt) => {
    const n = L.npc('jogger');
    if (!n?.present || !n.walking || n.busy) return;
    if ((n.passT -= dt) > 0) return;
    if (n.playerDist < 3.2) { n.passT = 25; n.say(pick(L.mem.met('jogger') ? n.def.lines.passMet : n.def.lines.pass)); }
  };
}

export const RIVER_PEOPLE = [MIZUNO, SASAKI, HARUKA];
