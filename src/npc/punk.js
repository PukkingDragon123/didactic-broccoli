// Tetsu (Kurosawa Tetsu, 17): the yankii who squats in the west underpass and won't let you through to the river
// (owner: "add a punk blocking the way to the other side of town"). Two ways past him:
//   - pay him off: a toll that buys you the tunnel for the day. He keeps asking, and every time he asks for more
//     (¥300, then ¥100 more a time, up to ¥1,200), for as long as you haven't done his favour;
//   - his favour (side quest 'tetsu_mika'): his little sister Mika turns eight; he can't go past the shrine's torii
//     himself (he knocked over Mr. Mizuno's stone lantern in middle school), so you draw her a fortune at the
//     riverside shrine and pull her something cute from your machines. Done, the tunnel is free for good and he
//     becomes a riverside regular: on the bench by the levee in the day, squatting by the tunnel's river mouth at dusk,
//     with something new to say now and then.
// He stops you for real: an invisible wall right in front of him (only from the lane side), and he steps across to
// wherever you try to pass. The roster entry is pushed into the Lane by src/plugins/river.js.
import * as THREE from 'three';
import { opener, heldFigure, giveHeld } from './roster.js';
import { getItem } from '../data/series/index.js';
import { formatYen } from '../core/util.js';
import { audio } from '../core/audio.js';
import { riverEnter, riverGo, riverLeave, RIVER_SPOTS, GATE_N } from './riverside.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const V = (x, z) => new THREE.Vector3(x, 0, z);
const sfx = (name, o) => { try { audio.play(name, o); } catch { /* audio not ready */ } };

/** His place: squatting just inside the lane-side mouth of the west underpass, facing the lane. */
export const GATE = [-26.85, 9.4, Math.PI / 2];
const WALL_X = [-26.53, -26.33]; // the invisible wall in front of him (the tunnel is z 6.6 .. 12.6)
const ASIDE = [-28.3, 7.05, 0.7]; // where he sits once you've paid (or while you run his errand)
const TOLL0 = 300, TOLL_STEP = 100, TOLL_MAX = 1200;

/** His saved state (game.state.river.punk). */
export function punkState(g) {
  const r = g.state.river ||= {};
  return r.punk ||= { toll: TOLL0, paidDay: -1, paid: 0, total: 0, done: false, later: 0, laterDay: -1 };
}
/** Is the tunnel open to you right now (his favour done, paid today, or out on his errand)? */
export function tunnelOpen(g) {
  const st = punkState(g), q = g.sideQuests;
  return !!(st.done || q?.isDone('tetsu_mika') || q?.isActive('tetsu_mika') || st.paidDay === (g.clock?.day ?? 1));
}
/** Pay the toll (true when paid). */
export function payToll(g, n = g.lane?.npc('tetsu')) {
  const toll = punkState(g).toll;
  if (!g.spend(toll)) { n?.say(pick(['You\'re short. Come back when you\'re not.', 'That\'s not enough, boss.'])); return false; }
  tollPaid(g, n, toll);
  return true;
}
/** The toll was handed over (by payToll, or by a chat's pay step): today is paid, tomorrow costs more. */
function tollPaid(g, n, toll) {
  const st = punkState(g);
  st.paidDay = g.clock?.day ?? 1; st.paid++; st.total += toll; st.toll = Math.min(TOLL_MAX, toll + TOLL_STEP);
  sfx('coinClink', { vol: 0.5 });
  if (n) { n.say(pick(st.paid === 1 ? ['Pleasure doing business.'] : ['Go on, then.', 'See? Easy.', `Tomorrow it's ${formatYen(st.toll)}. Inflation.`])); g.lane?.mem.rel('tetsu', st.paid > 3 ? -1 : 0); }
  g.events.emit('tetsuToll', { toll, paid: st.paid });
  g.save?.();
}

// ------------------------------------------------------------------ his quest
export const TETSU_QUEST = {
  id: 'tetsu_mika', title: 'Mika\'s birthday', giver: 'tetsu', giverName: 'Tetsu', color: '#d8a04a',
  steps: [
    { text: 'Draw a fortune for Mika', sub: 'The shrine past the west underpass · ¥100 at the fortune stand', on: 'omikuji', test: (e) => !!e?.forMika },
    { text: 'Pull something cute for her', sub: 'From any of your machines', on: 'discover' },
    { text: 'Give it to Tetsu', sub: 'Hold the figure and talk to him in the underpass', talk: 'tetsu' },
  ],
  reward: { text: 'The west underpass is free for good', fn: (g) => { punkState(g).done = true; } },
  onStart: (g) => { g.lane?.mem.meet('tetsu'); }, // (he told you his name with the favour)
  onComplete: (g) => { g.lane?.mem.rel('tetsu', 2); g.events.emit('riverOpen', { by: 'tetsu' }); },
};

// ------------------------------------------------------------------ what he says
const LATER = [
  'Mika keeps the fortune in her pencil case. Says it\'s working. She got full marks on a kanji test.',
  'Mizuno said good morning to me today. Didn\'t even reach for his broom.',
  'Sasaki caught a carp this long. Then he put it back. I don\'t get old men.',
  'That jogger does three laps before her lectures. Three. I counted from the bench.',
  'Nobody asks you for anything down here. That\'s why I like it.',
  'My uncle\'s got a car workshop in Kawasaki. Says I can start in spring if I finish the year. ...So I\'m finishing the year.',
];
function favourNode(L) {
  const take = (then) => ({ text: 'I\'ll do it.', quest: 'tetsu_mika', rel: 1, then });
  return [
    '...', 'Okay. Listen. My little sister turns eight on Sunday. Mika.',
    'She wants a fortune from the shrine past the tunnel. A good one. She thinks they work.',
    'I can\'t go past the torii. Old Mizuno and me, we have history.',
    'And she\'s crazy about those capsule toys. Something cute. You\'ve got a whole garage of them.',
    { choose: [
      take(['...Thanks. Tunnel\'s free while you\'re at it. Don\'t make it weird.']),
      { text: 'What happened with Mizuno?', then: ['I knocked over one of his stone lanterns. Middle school. It was an accident. Mostly.', { choose: [take(['Good. Tunnel\'s free while you\'re at it.']), { text: 'Not now.', then: ['Then it\'s the toll.'] }] }] },
      { text: 'Not now.', then: ['Then it\'s the toll.'] },
    ] },
  ];
}
function giveNode(L, n) {
  const g = L.game, it = heldFigure(g), item = it ? getItem(it.data?.key) : null;
  if (!item) return ['Got it? ...It has to be in your hands, boss. I\'m not taking an IOU.', { choose: [{ text: 'Back soon.' }] }];
  const frog = item.id === 'kaeru' || it.data?.key?.endsWith?.(':kaeru');
  const yankii = item.series === 'tsuppari';
  return [
    `...${item.name}.`,
    frog ? 'A frog doing a yankii squat. She\'s going to say it looks like me.' : yankii ? 'Hah. A tough guy. She\'ll make it marry her teddy bear.' : 'She\'ll love it. She\'ll pretend she doesn\'t, and then she\'ll love it.',
    { do: () => { giveHeld(g, n); }, advance: 'tetsu_mika' },
    'Tunnel\'s yours. For good. Not just today.',
    { say: 'And... thanks. Seriously.', gesture: 'scratch' },
  ];
}
function regularChat(L, n) {
  const g = L.game, st = punkState(g), day = g.clock?.day ?? 1;
  const out = [...opener(L, n, { hello: ['Yo.', 'Oh. It\'s you.', 'Gacha boss.'] })];
  if (st.later < LATER.length && st.laterDay !== day) { out.push(LATER[st.later]); st.later++; st.laterDay = day; }
  out.push({ choose: [
    { text: 'How\'s Mika?', then: [pick(['She named the figure. I\'m not telling you what. ...Fine. "Tetsu Junior".', 'Loud. Same as always.', 'She wants to come and see the shrine. I said maybe.'])] },
    { text: 'Still charging people?', then: ['Nah. Got bored of it. ...And Mizuno said he\'d tell my mum.'] },
    { text: 'See you.', then: ['Yeah.'] },
  ], time: 10, timeout: 2 });
  return { start: out };
}

// ------------------------------------------------------------------ the roster entry
export const TETSU = {
  id: 'tetsu', name: 'Tetsu', role: 'Hangs about in the west underpass', stranger: 'the punk in the underpass', color: '#d8a04a',
  look: 'tetsu', seed: 61, voice: { base: 150, duty: 0.5 }, tts: { pitch: 0.92, rate: 1.06 }, speed: 1.1, river: true,
  door: GATE_N, spot: RIVER_SPOTS.tetsuBench, greet: ['Yo.', null, null, 'Oh. {name}.'],
  // (a getter: his day changes once his favour is done)
  get hours() { return this.reformed?.() ? [[10, 17, 'spot'], [17, 21, 'mouth'], [21, 10, 'home']] : [[6, 2, 'block'], [2, 6, 'home']]; },
  reformed: null,
  lines: {
    idle: ['...', 'Tch.', 'Nice and quiet.'],
    home: ['I\'m off.', 'Later.'],
    slapped: ['You WHAT?!', 'Oi! You want to go?!'],
    slappedAgain: ['Do that again and see what happens.'],
    remember: ['You slapped me once. I haven\'t forgotten.'],
    discover: ['Show me. ...Huh. Not bad.'],
  },
  setup(L, n) { n.muttT = rnd(30, 60); n.def.reformed = () => tunnelDone(L.game); },
  idle(L, n, dt) {
    n.look = n.playerDist < 6 ? 'player' : null;
    if ((n.muttT -= dt) <= 0) { n.muttT = rnd(40, 80); if (Math.random() < 0.3 && n.playerDist < 9) n.gesture('comb'); }
  },
  acts: {
    /** At his place in the underpass (what he does there: punkTick). */
    *block(n) {
      const L = this;
      yield* riverEnter(L, n, GATE, { door: GATE_N });
      if (n.distTo(V(GATE[0], GATE[1])) > 0.5) yield riverGo(L, n, V(GATE[0], GATE[1]), { face: GATE[2] });
      n.faceYaw = GATE[2];
      n.h.sit(0.3);
    },
    /** The bench above the river (his idle runs here). */
    *spot(n) {
      const L = this, S = RIVER_SPOTS.tetsuBench;
      yield* riverEnter(L, n, S, { door: GATE_N });
      n.h.sit(0);
      yield riverGo(L, n, V(S[0], S[1]), { face: S[2] });
      n.faceYaw = S[2];
      n.h.sit(0.44);
    },
    /** Dusk: squatting by the river mouth of the tunnel, watching the light go. */
    *mouth(n) {
      const L = this, S = RIVER_SPOTS.tetsuMouth;
      yield* riverEnter(L, n, S, { door: GATE_N });
      n.h.sit(0);
      yield riverGo(L, n, V(S[0], S[1]), { face: S[2] });
      n.faceYaw = S[2];
      n.h.sit(0.3);
    },
    *home(n) { n.h.sit(0); yield* riverLeave(this, n, GATE_N); },
  },
  chat(L, n, { first }) {
    const g = L.game, q = g.sideQuests, st = punkState(g);
    if (tunnelDone(g)) return regularChat(L, n);
    if (q?.isActive('tetsu_mika')) {
      const k = q.stepIndex('tetsu_mika');
      if (k >= 2) return { start: giveNode(L, n) };
      return { start: [k === 0 ? 'Fortune first. Shrine\'s past the tunnel, on the left. And don\'t tell Mizuno it\'s for me.' : 'Got the fortune? Good. Now something cute. From your machines. She likes animals.', { choose: [{ text: 'On it.' }] }] };
    }
    const toll = st.toll, paid = st.paidDay === (g.clock?.day ?? 1);
    return { start: [
      ...opener(L, n, { first, firstHello: ['Oi. You\'re the one with the capsule machines.', `This tunnel's mine. Toll's ${formatYen(toll)}.`], hello: [`You again. ${formatYen(toll)}.`, 'Yo, gacha boss.'] }),
      { choose: [
        { text: `Pay ${formatYen(toll)}`, if: () => !paid, then: [{ pay: toll }, { do: () => { tollPaid(g, n, toll); } }] },
        { text: 'Since when is there a toll?', then: ['Since I started sitting here.', 'Pay or turn round. There\'s no other way to the river, before you ask.'] },
        { text: 'Who are you?', then: ['Kurosawa Tetsu. Second year at Minami High. When I go.'] },
        { text: 'Is there another way to pay?', if: () => !q?.isDone('tetsu_mika') && (st.paid > 0 || !first), go: 'favour' },
        { text: 'Forget it.', then: ['Suit yourself.'] },
      ], time: 12, timeout: 4 },
    ], favour: favourNode(L) };
  },
  quests: [TETSU_QUEST],
};
function tunnelDone(g) { return !!(punkState(g).done || g.sideQuests?.isDone('tetsu_mika')); }

// ------------------------------------------------------------------ the blocking, every frame
const B = { obs: null, mode: null, t: 0, cool: 0, busy: false, greet: false };
/** Make his wall (once the player exists). */
export function punkInstall(g) {
  B.obs = g.player.addObstacle(WALL_X[0], WALL_X[1], 6.5, 12.7, 'tetsu');
  B.obs.enabled = false;
  return B;
}
export function punkTick(g, dt) {
  const L = g.lane, n = L?.npc('tetsu');
  if (!n || !B.obs) return;
  const P = g.player.pos;
  const there = n.present && n.activity === 'block' && !L.busy(n) && !n.busy && n.pos.x > -29.2 && !g.places?.where;
  const open = tunnelOpen(g);
  const wall = there && !open;
  B.obs.enabled = wall && (B.obs.enabled || P.x > WALL_X[1] + 0.32); // (only ever stops you coming from the lane)
  B.cool = Math.max(0, B.cool - dt);
  if (!there) { B.mode = null; return; }
  const near = P.x < -21.5 && P.x > -29.5 && P.z > 5.6 && P.z < 13.6;
  const want = open ? 'aside' : near && P.x > GATE[0] - 0.4 ? 'up' : 'squat';
  if (want !== B.mode) {
    const was = B.mode;
    B.mode = want; B.t = 0;
    if (want !== 'squat' || was === 'aside') { n.h.sit(0); n.clearGesture(); }
    if (want === 'aside') n.walk([V(ASIDE[0], ASIDE[1])], { face: ASIDE[2], speed: 1.0 });
    if (want === 'squat' && was === 'aside') n.walk([V(GATE[0], GATE[1])], { face: GATE[2], speed: 1.0 });
    if (want === 'up') { n.expr('smug', 3); B.greet = false; }
  }
  B.t += dt;
  if (want === 'aside') {
    if (!n.walking && !n.h.seatY && B.t > 0.5) { n.faceYaw = ASIDE[2]; n.h.sit(0.3); }
    if (near && n.playerDist < 4 && !B.greet) {
      B.greet = true;
      const q = g.sideQuests;
      n.say(q?.isActive('tetsu_mika') ? pick(['Shrine\'s on the left. Don\'t tell Mizuno I sent you.', 'Well? Go on.']) : pick(['Paid up. Go on.', 'You\'re good till tomorrow.']));
    }
    if (!near) B.greet = false;
  } else if (want === 'up') {
    n.look = 'player';
    const tz = clamp(P.z, 7.0, 11.3);
    if (Math.abs(n.pos.z - tz) > 0.45 && (!n.walking || B.t > 0.6)) { B.t = 0.01; n.walk([V(GATE[0], tz)], { face: Math.PI / 2, speed: 1.7 }); }
    if (!n.walking) n.faceTo(P);
    if (n.playerDist < 3.5 && B.cool <= 0 && !B.busy && !g.talk?.active && !g.cutscene?.active) confront(g, n);
  } else if (B.t > 2.5 && !n.walking && !n.h.seatY) { n.faceYaw = GATE[2]; n.look = null; n.h.sit(0.3); }
}
/** You walk up to him: a few words and a quick answer, no fuss. */
async function confront(g, n) {
  const L = g.lane, st = punkState(g), met = L.mem.met('tetsu');
  B.busy = true;
  try {
    n.say(!met ? 'Oi. Where d\'you think you\'re going?' : st.paid ? pick([`${formatYen(st.toll)}. Same as always. Well. Not the same.`, `Toll's ${formatYen(st.toll)} today.`]) : pick(['You again.', 'Toll first.']));
    if (!met) { await g.talk.wait(1.6); n.say(`This tunnel's got a toll. ${formatYen(st.toll)}.`); }
    const i = await g.talk.quick(n, [`Pay ${formatYen(st.toll)}`, met ? 'Talk' : 'What toll?', 'Forget it'], { time: 9 });
    if (i === 0) { if (payToll(g, n)) B.greet = true; }
    else if (i === 1) await L.chat(n);
    else if (i === 2) n.say(pick(['Then turn round.', 'Smart.', 'That\'s what I thought.']));
  } finally { B.busy = false; B.cool = 14; }
}
