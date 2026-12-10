// Pepsi (an homage to Pesci, from the fifth part of a certain long-running manga): a big, soft-spoken young man with a
// head of hair that stands up off his crown like a pineapple's leaves, who fishes the river by the shrine mornings and
// evenings. Nervous with people, sure of himself the moment there's a float on the water. He teaches you to fish (a
// short forced lesson), sells the basics off a crate by his rod, and has a fishing-rod Stand of his own, River Deep
// (src/fishing/stand.js), that he shows you once, by accident, on his first cast.
// A Lane roster entry (src/npc/Lane.js) in the riverside's style (src/npc/riverside.js): his own look (a preset with the
// pineapple crown, src/people/hair.js), face, hours, gear and chat; the fishing system (game.fishing,
// src/plugins/fishing.js) does what his lines promise.
import * as THREE from 'three';
import { R, groundAt } from '../world/River.js';
import { opener } from '../npc/roster.js';
import { registerPreset, HUMAN_PRESETS } from '../people/presets.js';
import { CAST_FACES } from '../people/faceTypes.js';
import { riverEnter, riverGo, riverLeave } from '../npc/riverside.js';
import { lpModel } from '../kit/place.js';
import { SPECIES } from './species.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => a + Math.random() * (b - a);
const V = (x, z) => new THREE.Vector3(x, 0, z);

/** His place on the floodplain, below the shrine: [x, z, yaw (facing the water)]; his crate of gear, beside him. */
export const PEPSI_SPOT = [-56.05, -15.3, -Math.PI / 2];
export const STALL = { x: -55.35, z: -14.55, ry: Math.PI / 2 - 0.25 };

// ------------------------------------------------------------------ the look
if (!HUMAN_PRESETS.some((p) => p.id === 'pepsi')) HUMAN_PRESETS.push({ id: 'pepsi', name: 'Pepsi' });
// big and soft in the shoulders, a mint polo under an olive fishing vest full of pockets, dark work trousers and green
// rubber boots; the sandy crown standing straight up, the sides clipped short
registerPreset('pepsi', () => ({
  sex: 'm', age: 'adult', H: 1.8, build: 1.1, belly: 0.45, body: 'chubby',
  skin: [226, 184, 146],
  hair: { style: 'pineapple', col: [164, 134, 82], hi: [222, 196, 138], volume: 1.05 },
  face: { iris: [74, 58, 34], tilt: 0.25, eyeW: 0.95, eyeH: 1.0, browW: 1.2, browArch: 0.6, browCol: [98, 72, 46], lipFull: 1.0, blush: 0.25, stubble: 0.12 },
  top: { kind: 'polo', col: [156, 200, 170], vest: [104, 108, 64], sleeve: 'short', vestPockets: true },
  bottom: { kind: 'slacks', col: [70, 78, 70], belt: [40, 32, 24], noCrease: true, wide: true },
  shoes: { kind: 'boots', col: [46, 74, 52] }, socks: { col: [90, 96, 90] },
  acc: [],
  walk: { style: 'normal' },
}));
// a broad, gentle face that worries easily: round eyes, a worried brow, a broad nose, full lips, a wide jaw
CAST_FACES.pepsi = { eyeShape: 'round', browShape: 'worried', nose: 'broad', mouthShape: 'full', jaw: 'wide', chinW: 1.1, ink: 1.3, cheekLine: 0.4, bags: 0.15, earK: 1.05, moles: [] };

// ------------------------------------------------------------------ what he says about the hour
function biting(h) {
  if (h >= 4.5 && h < 8.5) return ['Early\'s the best. The carp come up to the top before the sun gets on the water.', 'Funa, dace. If you\'re lucky, a carp.'];
  if (h >= 8.5 && h < 16) return ['Middle of the day, they go deep. Pale chub, mostly. They don\'t mind the sun.', 'The medaka are up by the reeds, but they hardly take a hook.'];
  if (h >= 16 && h < 19.5) return ['Evening\'s good. The dace come back in and the loach start moving.', 'Stay till dark and you might get the catfish. Might.'];
  return ['At night? The catfish. And loach. Everything else is asleep.', 'I don\'t stay out this late, usually. My mother worries.'];
}

// ------------------------------------------------------------------ the roster entry
export const PEPSI = {
  id: 'pepsi', name: 'Pepsi', role: 'Fishes off the bank below the shrine', stranger: 'the big man fishing', color: '#9ccfae',
  look: 'pepsi', seed: 61, voice: { base: 150, duty: 0.25 }, tts: { pitch: 0.9, rate: 1.05 }, speed: 1.0, river: true,
  door: [-45.45, -25.0], spot: PEPSI_SPOT, greet: [null, 'Oh! H-hi.', '{w}.', null],
  hours: [[6.5, 11.5, 'spot'], [15.5, 19.3, 'spot'], [19.3, 6.5, 'home'], [11.5, 15.5, 'home']],
  lines: {
    idle: ['Come on...', 'There\'s one there. I saw it turn.', 'Hm.', 'Too bright today.', 'Just one more.'],
    near: ['Careful at the edge, the stones are slippery.', 'Shh. Sorry. Just... they can hear you.'],
    home: ['Okay. That\'s enough for today.'],
    slapped: ['Ow! Why?!', 'What did I do?'],
    slappedAgain: ['Please stop. I\'m going to cry, and then I\'ll be angry about crying.'],
    remember: ['You hit me before. I still don\'t know why.'],
  },
  setup(L, n) {
    n.muttT = rnd(25, 50);
    n.gear = buildPepsiGear(L.game); // (shown while he's here; his crate's goods are the fishing system's, game.fishing)
  },
  idle(L, n, dt) {
    const F = L.game.fishing;
    n.look = n.playerDist < 3.4 ? 'player' : (F?.pepsiLook || null);
    if ((n.muttT -= dt) <= 0) {
      n.muttT = rnd(35, 70);
      if (n.present && n.playerDist < 12 && !n.talking && !F?.busyNear?.()) n.say(pick(n.def.lines.idle), { style: 'think' });
    }
  },
  acts: {
    *spot(n) {
      const L = this, S = PEPSI_SPOT;
      yield* riverEnter(L, n, S, { door: [-45.45, -25.0] });
      yield riverGo(L, n, V(S[0], S[1]), { face: S[2] });
      n.faceYaw = S[2];
      if (n.gear) n.gear.visible = true;
      n.gesture('pockets');
    },
    *home(n) {
      n.clearGesture();
      if (n.gear && n.present) { yield this.wait(1); n.gear.visible = false; }
      yield* riverLeave(this, n, [-45.45, -25.0]);
    },
  },
  chat(L, n, { first }) {
    const F = L.game.fishing;
    return F ? F.pepsiChat(n, { first }) : { start: ['Sorry, I\'m a bit busy.'] };
  },
  afterChat(L, n) { L.game.fishing?.pepsiAfter(n); },
};

/** The lines of his talks, by where the lesson is (F: the fishing system; first: you've never spoken). */
export function pepsiScript(F, n, { first }) {
  const g = F.game, st = F.st, h = g.clock?.hours ?? 9;
  const hello = opener(g.lane, n, {
    first,
    firstHello: ['Oh! Sorry, I didn\'t hear you come down the bank.', 'I\'m Pepsi. Well. Everyone calls me Pepsi. Like the drink.', 'I don\'t even like it. It just stuck.'],
    hello: st.lesson >= 4 ? ['Oh, hey!', 'Hi! I think they\'re biting today. I think.', 'Hello again.'] : ['Oh, it\'s you.', 'Hi again.'],
  });
  // ---- before the lesson: he offers
  if (st.lesson < 1) return { start: [
    ...hello,
    'You were watching my float, weren\'t you? Everybody does. It\'s weirdly calming.',
    { choose: [
      { text: 'Can you teach me to fish?', then: [{ say: 'Me? Really? Okay. Okay!', gesture: 'laugh' }, 'Stand back a bit and watch me first. Watch the float, not me.', { do: () => { F.wantLesson = true; } }] },
      { text: 'I\'m just looking.', then: ['Sure. No problem. I\'m here mornings and evenings, if you change your mind.'] },
    ], time: 14, timeout: 0 },
    { end: 'lesson' },
  ] };
  // ---- the lesson: the catch is in your hands, now the bucket and the crumbs
  if (st.lesson === 3) {
    const hasHome = F.homes.count() > 0;
    return { start: [
      'Okay. You can\'t carry a fish home in your pocket.',
      'I\'ve got a spare bucket. Five hundred yen? It\'s a good bucket. It doesn\'t leak. Much.',
      { choose: [
        { text: 'I\'ll take it. (¥500)', then: [{ do: () => F.lessonBucket(true) }, 'There. River water in it, so it feels at home.'] },
        { text: 'Let it go.', then: [{ do: () => F.lessonBucket(false) }, 'Okay. Bye, little one.'] },
      ], time: 16, timeout: 0 },
      'If you keep them, they have to eat. Bread crumbs. A pinch, once a day. Every day.',
      'Or they... they die. Sorry. They just do.',
      { choose: [
        { text: 'Crumbs too, then. (¥50)', then: [{ do: () => F.buy('crumb_bag', { quiet: true }) }, 'From the bakery by the station. Day-old crusts.'] },
        { text: 'I\'ll manage.', then: ['Okay. Don\'t forget, though.'] },
      ], time: 14, timeout: 0 },
      hasHome ? 'You\'ve got a tank at home? Good. Tip them in gently.' : 'Do you have a tank? A pond? The furniture people sell tanks. Fish don\'t live in buckets.',
      'That\'s it. That\'s fishing. Bait\'s on the crate, the money goes in the tin.',
      { do: () => F.lessonDone() },
      { end: 'done' },
    ] };
  }
  if (st.lesson < 4) return { start: [pick(['Go on, the water\'s right there.', 'Face the river and swing it out. You\'ll be fine.', 'Watch the float. When it goes right under, that\'s him.'])] };
  // ---- afterwards
  const bucket = F.inBucket().length, reelNow = st.total >= 5 && !st.reelOffered;
  const out = [...hello];
  if (reelNow) out.push('Five fish now. You\'re ready for a reel.', 'There\'s one on the crate. Four thousand eight hundred. It casts twice as far as that pole.', { do: () => { st.reelOffered = true; F.stallSync(); } });
  out.push({ choose: [
    { text: 'What\'s biting?', then: [...biting(h)] },
    { text: 'What lives in this river?', then: ['Funa, mostly. Dace, pale chub. Medaka up by the reeds. Loach in the mud, crayfish under the stones.', 'And the big carp. And a catfish. I\'ve seen him once.', `You've caught ${Object.keys(st.caught).length} kinds so far. There are ${Object.keys(SPECIES).length}.`] },
    { text: 'I\'ve got nowhere to keep them.', if: () => bucket > 0 && F.homes.count() === 0, then: ['Then let them go. Stand at the edge, hold the bucket and tip it out.', 'Better the river than a bucket.'] },
    { text: 'My fish died.', if: () => (st.died || 0) > (st.diedTold || 0), then: [{ do: () => { st.diedTold = st.died; } }, 'Oh no.', 'Did you feed them? Every day. A pinch of bread. It isn\'t a lot to ask.', { rel: -1 }] },
    { text: 'That thing on your rod, the first time...', if: () => st.standSeen && !n.mem.flags.standAsked, then: [{ do: () => { n.mem.flags.standAsked = true; } }, { say: 'You... you saw it? Most people don\'t.', expr: 'shock' }, 'Please don\'t tell anyone. People get strange about it.', { rel: 1 }] },
    { text: 'See you.', then: ['Bye! Mind the slope.'] },
  ], time: 14, timeout: 5 });
  return { start: out };
}

/** His stall: a plastic crate with the gear on it, his own rod on a forked rest out over the water, a bucket, a stool. */
export function buildPepsiGear(g) {
  const grp = new THREE.Group(); grp.name = 'pepsi-gear'; grp.visible = false;
  const [sx, sz] = PEPSI_SPOT, y0 = R.YK;
  grp.add(lpModel('crate_plastic', STALL.x, y0, STALL.z, { ry: STALL.ry, cast: false }));
  grp.add(lpModel('bucket', sx + 0.5, y0, sz - 0.55, { ry: 0.4, cast: false }));
  // his rod on its rest: the butt by his feet, the tip out over the water, the line to his float
  const rod = new THREE.Group(), butt = new THREE.Vector3(sx - 0.3, y0 + 0.08, sz + 0.55);
  rod.position.copy(butt); rod.rotation.set(-0.42, -Math.PI / 2 + 0.1, 0, 'YXZ');
  rod.add(lpModel('rv_rod', 0, -0.06, 1.58, { cast: false }));
  grp.add(rod);
  const dir = new THREE.Vector3(0, 0, 1).applyEuler(rod.rotation), tip = butt.clone().addScaledVector(dir, 3.12);
  const fl = new THREE.Vector3(tip.x - 0.6, R.YW, tip.z + 0.2);
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([tip, fl]), new THREE.LineBasicMaterial({ color: 0x3a3a34, transparent: true, opacity: 0.55 }));
  grp.add(line);
  grp.add(lpModel('uki', fl.x, R.YW - 0.03, fl.z, { cast: false }));
  g.scene.add(grp);
  grp.userData = { rod, line, float: grp.children[grp.children.length - 1], floatAt: fl.clone(), tip };
  void groundAt;
  return grp;
}
