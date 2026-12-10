// Lost and found: three small stories on the lane, one at a time, a day apart (the next one turns up the day after
// you've settled the last). Each lost thing lies somewhere real as an ordinary physics prop (a saved loose tool); nobody
// points at it: what people say is the only guide. Bring it back for a small thank-you.
//   1. Mrs. Kimura's house key (src/npc/doors.js RES.kimura): she's locked out at her gate with her Mikawa-ya bag,
//      10:30 to 18:30. Mr. Yabuki (in his bush) heard it drop by the drink machines past Mikawa-ya.
//   2. Gonta's yellow school cap (src/npc/roster2.js): the wind took it near Mr. Hatoda's pigeons; Mr. Hatoda saw it go
//      into the west underpass, where it lies against the wall.
//   3. Mr. Suzuki's lunch, two tiers in his late mother-in-law's furoshiki (src/npc/doors.js RES.suzuki, home from
//      work in the evening): Rohan drew him on the park bench at eight that morning, and the bundle he left there.
// Models: the key ring is the street encounters' (keychain_m), the cap and the bento are art/lowpix/world/made/
// r7_props.py. Saved: game.state.lostFound = { stage, next, spawned, clue }. Debug: dbg.lostFound.
import * as THREE from 'three';
import { Game } from '../game/Game.js';
import { ensureState } from '../game/stateExt.js';
import { audio } from '../core/audio.js';
import { TOOLS } from '../data/tools.js';
import { RES } from '../npc/doors.js';
import { ROSTER } from '../npc/roster.js';
import { holdIn, free, bagMesh } from '../npc/streetProps.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => a + Math.random() * (b - a);
const sfx = (n, o) => { try { audio.play(n, o); } catch { /* audio not ready */ } };

// ------------------------------------------------------------------ the three lost things
Object.assign(TOOLS, {
  lf_key: { name: 'House Key', icon: 'key', prop: 'lf_house_key', desc: 'A house key on a split ring, with a little red charm. Somebody will be missing this.', hand: 0.08, lie: [-Math.PI / 2, 0] },
  lf_cap: { name: 'Yellow School Cap', icon: 'bag', prop: 'school_cap', desc: 'A primary-school safety cap, a bit dusty. The name tag inside says GONTA in big marker letters.', hand: 0.2 },
  lf_bento: { name: 'Furoshiki Bento', icon: 'bag', prop: 'furoshiki_bento', desc: 'A two-tier lunch box tied up in a green patterned cloth. Still full, and not getting any fresher.', hand: 0.17 },
});
// where each one ended up: [x, y, z, yaw]
const SPOTS = {
  lf_key: [-15.3, 0.006, 13.22, 1.2], // skittered off the kerb into the gutter strip, by the beer machine past Mikawa-ya (Vending.js fw2b)
  lf_cap: [-31.6, 0.01, 11.55, 2.4], // blown into the west underpass, against the north wall
  lf_bento: [12.12, 0.44, -12.55, 1.5], // on the park's middle bench (src/world/Park.js), where he sat to find his pass
};
const STORIES = [
  { q: 'lost_key', item: 'lf_key', owner: 'kimura' },
  { q: 'lost_cap', item: 'lf_cap', owner: 'gonta' },
  { q: 'lost_bento', item: 'lf_bento', owner: 'suzuki' },
];
const KIMURA_GATE = [-5.05, 6.02]; // just outside her gate, on the lane side (src/npc/doors.js HOUSES: bell -5.55, 5.38)
const KIMURA_DOOR = [-6.45, 3.4];

const has = (g, id) => g.held.has(id);
/** Take it out of your slots (wherever it is), as you hand it over. */
function handOver(g, id, who) {
  const i = g.held.find(id);
  if (i < 0) return false;
  g.held.consume(i);
  sfx('pickup', { vol: 0.6 });
  g.events.emit('npcGift', { id: who, what: id });
  return true;
}
const clue = (g, q) => !!g.state.lostFound?.clue?.[q];
const setClue = (g, q) => { const st = g.state.lostFound; (st.clue ||= {})[q] = 1; g.sideQuests?.refresh(); };

const QUESTS = [
  {
    id: 'lost_key', title: 'Locked out', giver: 'kimura', giverName: 'Mrs. Kimura', color: '#e8a070',
    steps: [
      { text: 'Find Mrs. Kimura\'s house key', sub: (g) => (clue(g, 'lost_key') ? 'Mr. Yabuki heard keys drop by the drink machines past Mikawa-ya' : 'She went to Mikawa-ya and back. Ask around the lane'), check: (g) => has(g, 'lf_key') },
      { text: 'Give it back to Mrs. Kimura', sub: 'She\'s waiting at her gate', talk: 'kimura' },
    ],
    reward: { money: 500, text: 'And a bowl of curry, she says' },
  },
  {
    id: 'lost_cap', title: 'Gonta\'s school cap', giver: 'gonta', giverName: 'Gonta', color: '#f0c040',
    steps: [
      { text: 'Find Gonta\'s yellow school cap', sub: (g) => (clue(g, 'lost_cap') ? 'Mr. Hatoda saw it blow into the west underpass' : 'The wind took it where Mr. Hatoda feeds his pigeons'), check: (g) => has(g, 'lf_cap') },
      { text: 'Give it back to Gonta', sub: 'Before his mum notices', talk: 'gonta' },
    ],
    reward: { money: 0, text: 'Gonta\'s emergency ¥100' },
  },
  {
    id: 'lost_bento', title: 'A lunch in a green cloth', giver: 'suzuki', giverName: 'Mr. Suzuki', color: '#8aa0c8',
    steps: [
      { text: 'Find Mr. Suzuki\'s lunch box', sub: (g) => (clue(g, 'lost_bento') ? 'Rohan drew it on a park bench this morning' : 'Somewhere between his house and the station, through the park'), check: (g) => has(g, 'lf_bento') },
      { text: 'Give it back to Mr. Suzuki', sub: 'He\'s home after seven', talk: 'suzuki' },
    ],
    reward: { money: 1000, text: 'His wife will never know' },
  },
];

// ------------------------------------------------------------------ what people say
/** Splice extra steps into a chat's opening, before its first choice (or where `at` says). */
function splice(r, add, at = null) {
  if (!add?.length || !Array.isArray(r?.start)) return r;
  let i = at ? r.start.findIndex(at) : -1;
  if (i < 0) i = r.start.findIndex((s) => s && typeof s === 'object' && s.choose);
  r.start.splice(i < 0 ? r.start.length : i, 0, ...add);
  return r;
}
/** Add a question to a chat's main choice (kept to four: the second-to-last goes). */
function ask(r, opt) {
  const c = Array.isArray(r?.start) ? r.start.find((s) => s && typeof s === 'object' && Array.isArray(s.choose)) : null;
  if (!c) return r;
  c.choose = [opt, ...c.choose];
  if (c.choose.length > 4) c.choose.splice(c.choose.length - 2, 1);
  return r;
}
const avail = (g, i) => { const st = g.state.lostFound; return !!st && st.stage === i && (g.clock?.day ?? 1) >= st.next && !g.sideQuests?.isDone(STORIES[i].q); };
const step = (g, q) => (g.sideQuests?.isActive(q) ? g.sideQuests.stepIndex(q) : -1);

function kimuraLines(L, n) {
  const g = L.game, Q = g.sideQuests;
  if (Q.isDone('lost_key')) return null;
  if (!Q.isActive('lost_key')) {
    if (!avail(g, 0) || !g.lostFound?.lockedOut) return null;
    return [
      'Oh, neighbour, thank goodness. I\'m locked out. Well, not locked. I\'ve lost my key.',
      'I went to Mikawa-ya for tofu, and when I got back to the gate, nothing in my pocket. And my husband\'s in Osaka until Friday.',
      { choose: [
        { text: 'I\'ll help you look for it.', then: [{ quest: 'lost_key' }, 'Would you? I\'ve been up and down the lane twice already. Somebody must have seen it.', 'It\'s a brass key on a ring with a little red charm. My daughter gave me the charm.'] },
        { text: 'Can\'t you get in a window?', then: ['The bathroom one. I am not climbing through that at my age.', 'Would you ask around for me? Somebody must have seen it.', { quest: 'lost_key' }] },
      ], time: 14, timeout: 0 },
      { end: 'key' },
    ];
  }
  if (step(g, 'lost_key') === 0) return [pick(['No luck? It\'s a brass key on a ring with a little red charm.', 'I keep checking my pockets. As if it\'ll appear.']), { end: 'key' }];
  if (step(g, 'lost_key') === 1 && has(g, 'lf_key')) {
    return [
      { say: 'My key! That\'s it! Where on earth was it?', gesture: 'cheer' },
      { choose: [
        { text: 'By the drink machines past Mikawa-ya.', then: ['Oh! I stopped for a barley tea. Bag in one hand, purse in the other... I must have pulled it out with my coins.'] },
        { text: 'Mr. Yabuki heard it drop.', then: ['Mr. Yabuki? In the bush? ...Well. I suppose he\'s good for something after all.'] },
      ], time: 12, timeout: 0 },
      { do: () => handOver(g, 'lf_key', 'kimura') },
      { advance: 'lost_key', rel: 2 },
      'Thank you, really. Come by tonight. I\'m making curry, and you\'re having a bowl whether you like it or not.',
      { end: 'returned' },
    ];
  }
  return null;
}

function suzukiLines(L, n) {
  const g = L.game, Q = g.sideQuests;
  if (Q.isDone('lost_bento')) return null;
  if (!Q.isActive('lost_bento')) {
    if (!avail(g, 2) || (g.clock?.hours ?? 20) < 17) return null;
    return [
      'Ah, evening. Sorry, you haven\'t seen a lunch box by any chance? Wrapped in a green cloth.',
      'My wife packs it every morning. The food doesn\'t matter. The cloth was her mother\'s.',
      'I cut through the park to the station. Somewhere between my front door and the ticket gate, it went.',
      { choose: [
        { text: 'I\'ll keep an eye out for it.', then: [{ quest: 'lost_bento' }, 'Thank you. I haven\'t told her yet. I\'m hoping I won\'t have to.'] },
        { text: 'Did you try the station?', then: ['Twice. The lost property man laughed at me.', { quest: 'lost_bento' }, 'If you see it, I\'d be grateful. I haven\'t told my wife yet.'] },
      ], time: 14, timeout: 0 },
      { end: 'bento' },
    ];
  }
  if (step(g, 'lost_bento') === 0) return [pick(['Nothing yet? A green furoshiki, two tiers. I still haven\'t told my wife.', 'I retraced my steps to the station. Twice. Nothing.']), { end: 'bento' }];
  if (step(g, 'lost_bento') === 1 && has(g, 'lf_bento')) {
    return [
      'That\'s it! That\'s the one! Where was it?',
      { choose: [
        { text: 'On a bench in the park.', then: ['The bench. When I sat down to find my train pass. Of course it was.'] },
        { text: 'Rohan drew you leaving it.', then: ['The manga artist? He DREW me? ...I don\'t want to know how I looked.'] },
      ], time: 12, timeout: 0 },
      { do: () => handOver(g, 'lf_bento', 'suzuki') },
      'The food\'s gone off, but the cloth is fine. That\'s what matters.',
      { advance: 'lost_bento', rel: 2 },
      'No, take it. Please. She\'ll be so relieved she\'ll never know it was gone.',
      { end: 'returned' },
    ];
  }
  return null;
}

function gontaLines(L, n) {
  const g = L.game, Q = g.sideQuests;
  if (Q.isDone('lost_cap')) return null;
  if (!Q.isActive('lost_cap')) {
    if (!avail(g, 1)) return null;
    return [
      'Shopkeeper. Shopkeeper! Have you seen a hat? A yellow one. Like the little kids wear. It\'s not mine. It\'s for a friend.',
      { choose: [
        { text: 'It\'s yours, isn\'t it.', then: ['...Okay, it\'s mine. The school makes us wear them. The wind took it on the way home.', 'Mum says if I lose another one she\'s buying the one with the ear flaps.'] },
        { text: 'What friend?', then: ['A friend! Called... Gonta. ...Okay, fine, it\'s mine. The wind took it.'] },
      ], time: 10, timeout: 0 },
      'It was right by where the pigeon man sits. Whoosh. I didn\'t see where it went. And I\'m not allowed in the tunnel since those punks.',
      { choose: [
        { text: 'I\'ll find it for you.', then: [{ quest: 'lost_cap' }, 'You\'re the best! It\'s got my name in it. GONTA. In marker.'] },
        { text: 'Ear flaps would suit you.', then: [{ quest: 'lost_cap' }, 'NO they would NOT. Please find it. Please please please.'] },
      ], time: 12, timeout: 0 },
      { end: 'cap' },
    ];
  }
  if (step(g, 'lost_cap') === 0) return [pick(['Did you find it? Mum gets home at six.', 'Yellow. Name inside. You can\'t miss it. I missed it.']), { end: 'cap' }];
  if (step(g, 'lost_cap') === 1 && has(g, 'lf_cap')) {
    return [
      { say: 'MY HAT! Where was it?', gesture: 'cheer' },
      { choose: [
        { text: 'In the tunnel, against the wall.', then: ['The TUNNEL? ...Don\'t tell Mum where it was. Okay? Okay.'] },
        { text: 'Mr. Hatoda saw it blow in there.', then: ['The pigeon man saw? Did he tell Mum? He tells Mum everything.'] },
      ], time: 12, timeout: 0 },
      { do: () => handOver(g, 'lf_cap', 'gonta') },
      { advance: 'lost_cap', rel: 2 },
      'Here. My emergency hundred yen. Don\'t tell her about that either.',
      { give: 100 },
      { end: 'returned' },
    ];
  }
  return null;
}

// the clues (asked on top of their usual talk)
function yabukiClue(L) {
  const g = L.game;
  if (step(g, 'lost_key') !== 0) return null;
  return { text: 'Have you seen a lost key?', then: [
    'Ten-fifteen this morning. Woman in an apron, at the drink machines past Mikawa-ya. Shopping bag, purse, coins.',
    'I heard a jingle. She didn\'t. I logged it.',
    'I am not a lost property office, citizen. But I log everything.',
    { do: () => setClue(g, 'lost_key') },
  ] };
}
function hatodaClue(L) {
  const g = L.game;
  if (step(g, 'lost_cap') !== 0) return null;
  return { text: 'Did you see a yellow hat blow past?', then: [
    'A little yellow hat? Oh yes. Just after three a gust came down the lane and took it right over my head. The birds all went up.',
    'It went west, into the tunnel. I heard it slap against the wall in there. I\'m not as quick as I was, or I\'d have gone after it.',
    { do: () => setClue(g, 'lost_cap') },
  ] };
}
const rohanClue = (L) => ({ start: [
  '...A lunch box. You\'re asking ME about a lunch box.',
  'Fine. Eight this morning, in the park. I was on the west bench, drawing the swings. A salaryman sat down on the next bench along and patted every pocket he owned. Train pass.',
  { say: 'He found it and ran. He left a bundle on the bench. Green cloth, a vine pattern, the knot on top like two rabbit ears. I drew the knot. It\'s a good knot.', gesture: 'sketch' },
  'It\'ll still be there. This town is too polite to steal a lunch.',
  { do: () => setClue(L.game, 'lost_bento') },
] });

/** Wrap the chats (at import, so the door intercom and the lane both get them). */
function wrapChats() {
  const wrapRes = (id, lines) => {
    const R = RES[id];
    if (!R || R._lost) return;
    R._lost = true;
    const c0 = R.chat;
    R.chat = (L, n, f) => { const r = c0(L, n, f), add = lines(L, n); return add ? splice(r, add) : r; };
  };
  wrapRes('kimura', kimuraLines);
  wrapRes('suzuki', suzukiLines);
  const def = (id) => ROSTER.find((d) => d.id === id);
  const G = def('gonta');
  if (G && !G._lost) {
    G._lost = true;
    const c0 = G.chat;
    // (before his rock-paper-scissors)
    G.chat = (L, n, o) => { const r = c0(L, n, o), add = gontaLines(L, n); return add ? splice(r, add, (s) => s && typeof s === 'object' && typeof s.say === 'string' && /Rock, paper/.test(s.say)) : r; };
  }
  for (const [id, fn] of [['yabuki', yabukiClue], ['hatoda', hatodaClue]]) {
    const D = def(id);
    if (!D || D._lost) continue;
    D._lost = true;
    const c0 = D.chat;
    D.chat = (L, n, o) => { const r = c0(L, n, o), opt = fn(L); return opt ? ask(r, opt) : r; };
  }
  const RO = def('rohan');
  if (RO && !RO._lost) {
    RO._lost = true;
    const c0 = RO.chat;
    RO.chat = (L, n, o) => (step(L.game, 'lost_bento') === 0 && !clue(L.game, 'lost_bento') ? rohanClue(L) : c0(L, n, o));
  }
}
wrapChats();

// ------------------------------------------------------------------ install
export function install(game) {
  const g = game;
  if (g.visiting) return;
  ensureState(g, 'lostFound', { stage: 0, next: 0, spawned: {}, clue: {} });
  Game.late.push(late);
}

function late(game) {
  const g = game;
  if (g.visiting || g.lostFound) return;
  // (here, not in install: the side quests are set up by src/plugins/people.js, which installs after this one)
  for (const q of QUESTS) {
    const i = STORIES.findIndex((s) => s.q === q.id);
    g.sideQuests?.define({ ...q, onComplete: (gg) => { const st = gg.state.lostFound; st.stage = Math.max(st.stage, i + 1); st.next = (gg.clock?.day ?? 1) + 1; gg.save(); } });
  }
  const F = g.lostFound = new LostFound(g);
  Game.updaters.push((gg, dt) => F.update(dt));
  g.events.on('talkEnd', (e) => { if (e?.id === 'kimura') g.tweens.wait(0.05, () => F.kimura(true)); });
  debug(g, F);
}

class LostFound {
  constructor(game) {
    this.game = game;
    this.st = game.state.lostFound;
    this.t = 0;
    this.lockedOut = false;
  }
  get Q() { return this.game.sideQuests; }
  /** The lost thing is out there from the day its story starts (and stays until it's picked up). */
  spawnItems() {
    const g = this.game, st = this.st;
    STORIES.forEach((S, i) => {
      if (st.spawned[S.item] || !avail(g, i)) return;
      st.spawned[S.item] = 1;
      if (has(g, S.item) || [...g.items.list].some((e) => e.kind === 'tool' && e.data.id === S.item)) return;
      const [x, y, z, ry] = SPOTS[S.item];
      g.items.spawnTool({ id: S.item }, V(x, y, z), ry);
      g.save();
    });
  }
  /** Mrs. Kimura at her gate, shopping bag in hand, until she has her key (10:30 to 18:30). again: after a chat. */
  kimura(again = false) {
    const g = this.game, L = g.lane, R = g.residents, h = g.clock?.hours ?? 12;
    const want = (avail(g, 0) || this.Q?.isActive('lost_key')) && h >= 10.5 && h < 18.5 && !!R && !!L;
    if (!want) {
      if (this.lockedOut && this.kim) { this.lockedOut = false; L?.run(this.kim, this.goIn(this.kim)); }
      return;
    }
    if (this.lockedOut && !again) return;
    const n = R.who('kimura');
    if (!n || (n.activity === 'door')) return;
    if (g.talk?.active && g.talk.session?.spk?.ref === n) return;
    this.kim = n;
    n.h?.finishPaint?.(); // (her clothes painted now: the same look at the offer and at the return, never the flat stand-in)
    this.lockedOut = true;
    n.activity = 'locked';
    L.run(n, this.waitAtGate(n));
  }
  *waitAtGate(n) {
    const g = this.game, L = g.lane;
    if (!n.present) { n.place(new THREE.Vector3(KIMURA_GATE[0] + 0.6, 0, KIMURA_GATE[1] + 0.8), Math.PI); n.setPresent(true); }
    if (!n.props?.length) n.props = [holdIn(n.h, bagMesh(), 'L', [0, -0.12, 0])];
    yield L.goTo(n, new THREE.Vector3(KIMURA_GATE[0], 0, KIMURA_GATE[1]));
    for (;;) {
      n.faceYaw = Math.PI + rnd(-0.4, 0.4); // (at her door, then up and down the lane)
      n.gesture(pick(['think', 'shrug', 'think']));
      if (n.playerDist < 9 && !g.talk?.active && Math.random() < 0.5) n.say(pick(['Oh dear, oh dear...', 'Where did I put it...', 'Pockets, bag, pockets...', 'I had it at Mikawa-ya. I\'m sure I did.']), { style: 'think' });
      yield L.wait(rnd(6, 11));
      n.clearGesture();
      if (Math.random() < 0.4) { n.faceYaw = pick([Math.PI / 2, -Math.PI / 2]); yield L.wait(rnd(2, 4)); }
    }
  }
  *goIn(n) {
    const L = this.game.lane;
    n.clearGesture();
    yield L.goTo(n, new THREE.Vector3(KIMURA_GATE[0], 0, KIMURA_GATE[1]));
    n.ghost = true;
    n.walk([new THREE.Vector3(-5.2, 0, 5.1), new THREE.Vector3(KIMURA_DOOR[0], 0, KIMURA_DOOR[1])]);
    yield () => !n.walking;
    n.ghost = false;
    for (const m of n.props || []) free(m);
    n.props = [];
    sfx('slideDoor', { pos: new THREE.Vector3(KIMURA_DOOR[0], 1, KIMURA_DOOR[1]), vol: 0.35 });
    n.setPresent(false);
    n.activity = null;
  }
  update(dt) {
    const g = this.game;
    if ((this.t -= dt) > 0) return;
    this.t = 2;
    if (!g.state.story?.complete && !g.story?.done) return;
    this.spawnItems();
    // (once she has her key back, the residents' own chat sends her in)
    if (this.lockedOut && this.Q?.isDone('lost_key')) { this.lockedOut = false; return; }
    this.kimura();
  }
}

// ------------------------------------------------------------------ debug (dbg.lostFound)
function debug(g, F) {
  const api = {
    F,
    state: () => ({ st: JSON.parse(JSON.stringify(F.st)), active: QUESTS.map((q) => [q.id, g.sideQuests.isActive(q.id) ? g.sideQuests.stepIndex(q.id) : g.sideQuests.isDone(q.id) ? 'done' : '-']), lockedOut: F.lockedOut, money: g.state.money }),
    item: (id) => [...g.items.list].find((e) => e.kind === 'tool' && e.data.id === id) || null,
    /** Skip to the next story's day. */
    nextDay() { F.st.next = 0; F.update(99); return F.st; },
    kimura: () => g.residents?.who('kimura'),
    suzuki: () => g.residents?.who('suzuki'),
    spots: SPOTS,
  };
  let tries = 0;
  const attach = () => {
    if (g.debug) g.debug.lostFound = api;
    if (typeof window !== 'undefined' && window.dbg) { window.dbg.lostFound = api; return; }
    if (++tries < 400) setTimeout(attach, 500);
  };
  attach();
}
