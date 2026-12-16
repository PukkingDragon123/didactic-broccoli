// Mr. Pike, the tourist nobody believes is a tourist (an affectionate nod to a certain manga's travelling grandfather:
// the man, his name, his look and his lines are our own). Harlan Pike from Ohio: tall, broad, white-bearded, fedora,
// long khaki trench and a cane, in the worst disguise in Morio: novelty glasses with a big pink nose and a bushy
// moustache (art/blender/jojo/groucho.py, worn on his face), which he keeps pushing back up. He introduces himself as
// "Mr. Smith". The locals all know exactly who he is and say so. He tells you your next line before you say it, and
// strikes a pose about it. He comes to town once the riverside or the station is open.
// Quest "The Arrow" (once the riverside is open):
//   1. search the empty lot at the end of the back street for the arrowhead case (empty: a roll of film in the lid)
//   2. ask Tetsu at the riverside about the case
//   3. get the film developed at the station kiosk (or, while the station's shut, let Pike take it to "a man he knows")
//   4. meet Pike at the riverside shrine at dusk -> the Arrow cutscene: it shakes loose from the torii and flies at you
//      (no gore: a flash of pixel sparks), ゴゴゴ, and your Stand GACHA GARAGE awakens behind you; then its card
//      (src/jojo/standCard.js) and it's in your inventory (src/jojo/stand.js).
//   installOldMan(game)    game.arrow: cutscene(), state
import * as THREE from 'three';
import { Human } from '../people/Human.js';
import { makeSpec } from '../people/presets.js';
import './looks.js';
import { loadJojo, rigOf, ditherStand } from './assets.js';
import { line, walker } from './cast.js';
import { V, orbit, standIn, yawTo, clearAt } from '../cinema/shots.js';
import { sting } from '../cinema/stings.js';
import { ensureState } from '../game/stateExt.js';
import { assetSlot } from '../kit/assets.js';
import { lpAsset } from '../kit/lowpixWorld.js';
import { audio } from '../core/audio.js';
import { TETSU } from '../npc/punk.js';
import { riverOpen, stationOpen } from './harvestBoy.js';
import { showStandCard, standPortrait } from './standCard.js';

export const PIKE_COLOR = '#8fc0e8';
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => a + Math.random() * (b - a);
const _v = new THREE.Vector3();

// where things are (world metres; the riverside: src/world/River.js, the station: src/world/Station.js)
const CASE_AT = { x: 21.5, z: -19.5 }; // the end of the back street
const KIOSK = { x: 46.2, y: 1.05, z: 14.55 };
const TORII = { x: -41, z: 4.4 }; // the path under the shrine's torii
const DUSK = [17, 19.6];

// ------------------------------------------------------------------ his face furniture
let glassesAsset = null;
function wearGlasses(h) {
  const P = h.P, U = P.hu / 20;
  const hg = new THREE.Group();
  hg.name = 'pike-disguise';
  hg.scale.set(U * P.hw / (0.335 * P.hu), U, U * P.hd / (0.42 * P.hu));
  h.b.head.add(hg);
  const put = (a) => { const r = rigOf(a); hg.add(r.root); hg.userData.model = r.root; };
  if (glassesAsset) put(glassesAsset); else loadJojo('groucho').then((a) => { glassesAsset = a; put(a); }).catch(() => {});
  h.disguise = hg;
  return hg;
}
function pikeHuman() {
  const h = new Human(makeSpec('jj_tourist', 3), { lazy: true });
  h.root.name = 'jj-pike';
  wearGlasses(h);
  return h;
}

// what the lane says when he walks past (and what he says back)
const LOCALS = [
  'Afternoon, Mr. Pike.', 'Nice glasses, Mr. Pike.', 'Mr. Pike! Back in town?', 'Is that Mr. Pike? ...It\'s Mr. Pike.',
  'Your nose is slipping, Mr. Pike.', 'Morning, Mr. Pi... Mr. Smith. Sorry. Mr. Smith.',
];
const DENIALS = ['Pike? Never heard of him. Smith. Tourist.', 'I don\'t know who that is. I am here for the... temples.', 'Wrong man! Very common face, this.', 'Shh! ...I mean, who?'];

// ------------------------------------------------------------------ the man on the lane
const PIKE = {
  id: 'jj_pike', name: 'Mr. Pike', role: 'Tourist (allegedly)', stranger: 'the tourist in the funny glasses', color: PIKE_COLOR,
  build: () => pikeHuman(), voice: { base: 118, duty: 0.5 }, tts: { pitch: 0.82, rate: 0.98 }, speed: 0.9,
  door: [-25.5, 7.4], spots: [[-15.5, 6.75, 0], [-12.2, 6.75, 0], [-18.6, 6.75, 0]],
  game: null,
  // (in town once the riverside or the station is open; on the day you meet him at the shrine, he heads there early)
  get hours() {
    const g = this.game;
    if (!g || !(riverOpen(g) || stationOpen(g))) return [];
    if (g.sideQuests?.isActive('jj_arrow') && g.sideQuests.stepIndex('jj_arrow') === 3) return [[10, 16.5, 'spot'], [16.5, 10, 'home']];
    return [[10.5, 18.2, 'spot'], [18.2, 10.5, 'home']];
  },
  lines: {
    idle: ['Hm hm hm. Lovely town. Very... normal.', 'Just a tourist! Taking in the sights!', 'Oh my GOD... no, it\'s fine, it was a pigeon.', 'This nose is a perfectly ordinary nose.'],
    home: ['Off to my hotel! Which I am staying at. As a tourist.', 'Good night! Smith, remember. The name is Smith.'],
    slapped: ['Oh my GOD! Young man!', 'HEY! I\'m a TOURIST!'],
    slappedAgain: ['Your next move is: "do it again". ...Don\'t.'],
    remember: ['You slapped a tourist once. I remember. Tourists remember.'],
    discover: ['Ho! Let me see that. ...Your next line is "It\'s mine". Ha!'],
    bonked: ['Your next line is "Sorry, Mr. Pike." ...Smith!', 'Oh my GOD, a capsule!'],
  },
  setup(L, n) { n.poseT = rnd(8, 16); n.fixT = rnd(5, 12); n.localT = rnd(12, 24); },
  idle(L, n, dt) {
    const g = L.game;
    n.look = n.playerDist < 8 ? 'player' : null;
    // the glasses slide down his nose; he pushes them back up
    if ((n.fixT -= dt) <= 0) { n.fixT = rnd(9, 18); adjust(n); }
    if ((n.poseT -= dt) <= 0) {
      n.poseT = rnd(24, 40);
      if (n.playerDist < 14) {
        n.gesture(pick(['pose_point', 'pose_tower', 'pose_cross', 'pose_shock']));
        g.jojo?.kana.spawn({ kind: pick(['go', 'do']), at: n.h, n: 3, dur: 2.4, sound: n.playerDist < 8 });
        if (n.playerDist < 10) n.say(pick(n.def.lines.idle));
      }
    }
    // the locals know him
    if ((n.localT -= dt) <= 0) {
      n.localT = rnd(20, 40);
      const o = (L.list || []).find((x) => x !== n && x.present && x.isHuman !== false && !x.busy && x.distTo(n.pos) < 7);
      if (o && n.playerDist < 16) {
        o.say(pick(LOCALS), { dur: 3 });
        o.look = n.pos;
        setTimeout(() => { if (n.present) { n.say(pick(DENIALS), { dur: 3.5 }); adjust(n); } }, 2200);
      }
    }
  },
  chat(L, n, { first }) { return L.game.arrow?.chat(n, first) || null; },
};

/** He pushes his slipping glasses back up the nose. */
function adjust(n) {
  const D = n.h?.disguise;
  if (!D || D.userData.fixing) return;
  D.userData.fixing = true;
  n.gesture('think');
  let t = 0;
  const id = setInterval(() => {
    t += 0.05;
    // down 0.9 head units and out a little, then snapped back up
    const k = t < 0.45 ? t / 0.45 : Math.max(0, 1 - (t - 0.55) / 0.12);
    const m = D.userData.model;
    if (m) { m.position.set(0, -0.9 * k, 0.35 * k); m.rotation.x = 0.08 * k; }
    if (t > 0.8) { clearInterval(id); D.userData.fixing = false; }
  }, 50);
}

// ------------------------------------------------------------------ the quest
const QUEST = {
  id: 'jj_arrow', title: 'The Arrow', giver: 'jj_pike', giverName: 'Mr. Pike', color: PIKE_COLOR,
  steps: [
    { text: 'Search the empty lot for the arrowhead case', sub: 'At the far end of the back street, past the park' },
    { text: 'Ask Tetsu about the case', sub: 'He hangs about by the riverside', talk: 'tetsu' },
    { text: 'Get the film developed', sub: 'The kiosk at the station square does photos', check: (g, q) => !!q?.data?.photos },
    { text: 'Meet Mr. Pike at the riverside shrine at dusk', sub: 'Under the torii, between 5 and 7:30 in the evening' },
  ],
  reward: { money: 0, text: 'Your Stand awakened: GACHA GARAGE' },
};

export class ArrowSys {
  constructor(game) {
    const g = this.game = game;
    this.s = ensureState(g, 'arrow', { v: 1, met: false, predicted: 0, awakened: false });
    this.caseObj = null; this.kioskHit = null;
    this.running = false;
  }

  get pike() { return this.game.lane?.npc('jj_pike') || null; }
  q() { return this.game.sideQuests; }
  step() { const q = this.q(); return q?.isActive('jj_arrow') ? q.stepIndex('jj_arrow') : -1; }
  data() { return this.q()?.data('jj_arrow') || {}; }

  // ---- the case in the empty lot (a junk crate with an old cigar box on it), and the kiosk counter
  props() {
    const g = this.game;
    if (this.caseObj) return;
    const grp = new THREE.Group();
    grp.name = 'jj-arrow-case';
    const crate = assetSlot(lpAsset('junk_box'));
    crate.position.set(CASE_AT.x, 0, CASE_AT.z); crate.rotation.y = 0.12;
    const box = assetSlot(lpAsset('mk_cigar_box'));
    box.position.set(CASE_AT.x - 0.05, 0.267, CASE_AT.z + 0.02); box.rotation.y = -0.4; // (in the open crate, on its junk)
    grp.add(crate, box);
    g.scene.add(grp);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.4), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(CASE_AT.x, 0.45, CASE_AT.z);
    grp.add(hit);
    g.interaction.add(hit, {
      reach: 2.4, noHighlight: true,
      hint: () => (this.step() === 0 ? { key: 'LMB', text: 'Search the old case', sub: 'Mr. Pike\'s arrowhead case?' } : null),
      use: () => { if (this.step() === 0) this.foundCase(); return false; },
    });
    this.caseObj = grp;
    const k = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.1, 0.5), new THREE.MeshBasicMaterial({ visible: false }));
    k.position.set(KIOSK.x, KIOSK.y, KIOSK.z);
    g.scene.add(k);
    g.interaction.add(k, {
      reach: 2.6, noHighlight: true,
      hint: () => (this.step() === 2 && stationOpen(g) ? (this.data().dropAt == null ? { key: 'LMB', text: 'Hand in the film to be developed', sub: 'Kiosk photo service' } : this.ready() ? { key: 'LMB', text: 'Collect your photos' } : { key: '', text: 'The photos aren\'t ready yet', sub: 'About an hour' }) : null),
      use: () => { this.kiosk(); return false; },
    });
    this.kioskHit = k;
  }

  foundCase() {
    const g = this.game;
    try { audio.play('boxOpen', { vol: 0.6 }); } catch { /* */ }
    g.news?.('An old lacquered case', 'The arrowhead\'s velvet slot is empty. Tucked into the lid: a roll of film, never developed');
    this.q().advance('jj_arrow');
  }

  ready() { const d = this.data(), g = this.game; return d.dropAt != null && ((g.clock?.stamp ?? 0) - d.dropAt >= 60 || d.dropDay !== (g.clock?.day ?? 1)); }

  kiosk() {
    const g = this.game, d = this.data();
    if (this.step() !== 2 || !stationOpen(g)) return;
    if (d.dropAt == null) {
      d.dropAt = g.clock?.stamp ?? 0; d.dropDay = g.clock?.day ?? 1;
      g.news?.('"Film? Back in an hour, love."', 'The kiosk lady drops it in an envelope');
      try { audio.play('paper', { vol: 0.5 }); } catch { /* */ }
      g.save?.();
    } else if (this.ready()) {
      d.photos = true;
      g.news?.('Twelve photos, all the same', 'The riverside shrine at dusk, the torii, and something stuck in its crossbeam. Show Mr. Pike');
      try { audio.play('paper', { vol: 0.6 }); } catch { /* */ }
      g.sideQuests.poll('jj_arrow');
    }
  }

  // ---- talking to him
  chat(n, first) {
    const g = this.game, s = this.s, q = this.q();
    const st = this.step();
    // he gets your next line in, then you say it (or you don't)
    const predict = (mine, other, after = []) => [
      { gesture: 'pose_point', say: `Your next line is: "${mine}"` },
      { choose: [
        { text: mine, then: [{ do: () => { s.predicted++; g.jojo?.kana.spawn({ kind: 'do', at: n.h, n: 3, dur: 2.4 }); } }, { gesture: 'pose_tower', say: 'HA! Predicted! Forty years and I have never once been wrong.' }, ...after] },
        { text: other, then: [{ expr: 'surprised', say: '...That was going to be my second guess.' }, ...after] },
      ], time: 10, timeout: 0 },
    ];
    const intro = first || !s.met
      ? [{ do: () => { s.met = true; } }, { gesture: 'wave', say: 'Oh! Hello there, young... ahem. KONNICHIWA. I am a simple tourist.' }, 'The name is Smith. From Ohio. Just here for the temples and the... noodles.', ...predict('Is that a fake nose?', 'Mr. Pike, everybody knows it\'s you.', [{ do: () => adjust(n) }, 'This is my REAL nose. It is a family nose. Next question.'])]
      : [{ say: pick(['Ah! My young friend.', 'Hello again! Smith. Tourist.', 'Ho ho! The capsule shop!']) }];
    return {
      start: [
        ...intro,
        { if: () => st === 3, then: 'dusk' },
        { if: () => st === 2 && !stationOpen(g) && !this.data().handed, then: 'film' },
        { if: () => st === 2, then: ['The film! The kiosk at the station square does photos. Take it there.'] },
        { if: () => st === 1, then: ['The case was empty? Then somebody moved the arrow. Ask that young man at the river, the one with the hair. He sees everything.'] },
        { if: () => st === 0, then: ['The empty lot at the end of the back street. Find the case. Go, go!'] },
        { if: () => !q?.isActive('jj_arrow') && !q?.isDone('jj_arrow') && riverOpen(g), then: 'offer' },
        { if: () => !q?.isActive('jj_arrow') && !q?.isDone('jj_arrow'), then: ['I am waiting on a... friend. By the river. Once that underpass opens up, come and see me.'] },
        { go: 'chat' },
      ],
      offer: [
        { do: () => adjust(n) },
        { say: 'Listen. As a tourist. I am looking for something. An arrow. Very old. A stone head on it, about so big.' },
        'Some years ago it was taken from a collector\'s case, and my sources say that case turned up in this town. In an empty lot, of all places.',
        { choose: [
          { text: 'I\'ll help you look.', rel: 1, quest: 'jj_arrow', then: [{ gesture: 'pose_cross', say: 'Wonderful! The lot at the end of the back street. Start there. And be careful.' }] },
          { text: 'What\'s so special about an arrow?', quest: 'jj_arrow', then: ['If it finds the right person, it shows them something about themselves. That\'s all I will say.', 'The empty lot at the end of the back street. Start there.'] },
        ], time: 12, timeout: 0 },
      ],
      film: [
        'The station square is still shut? Then give the film to me. I know a man with a darkroom.',
        { do: () => { const d = this.data(); d.handed = true; d.photos = true; g.news?.('You hand Mr. Pike the film', 'He\'ll have the photos by tomorrow... he has them already?'); } },
        { gesture: 'pose_shock', say: 'Already done! ...Do not ask. Look: the shrine by the river. And there, in the torii. Do you see it?' },
      ],
      dusk: [
        { gesture: 'pose_point', say: 'The photos don\'t lie. The arrow is at the riverside shrine, in the torii. Meet me there at dusk.' },
        'Between five and half past seven. Come alone. Well. Come with me. That is still alone, technically.',
      ],
      chat: [
        { choose: [
          { text: 'How long are you in town?', then: ['As long as it takes! For the temples.'] },
          { text: 'Your glasses are slipping.', then: [{ do: () => adjust(n) }, 'Thank you. Very humid country.'] },
          { text: 'See you, Mr. Pike.', rel: 1, then: [{ gesture: 'pose_shock', say: 'SMITH!' }] },
        ], time: 12, timeout: 2 },
      ],
    };
  }

  // ---- the meeting at dusk
  update(dt) {
    const g = this.game;
    if (!this.caseObj && g.interaction && g.scene) this.props();
    if (this.running || this.step() !== 3 || g.cutscene?.active || g.talk?.active) return;
    const h = g.clock?.hours ?? 12, p = g.player.pos;
    if (h >= DUSK[0] && h <= DUSK[1] && Math.hypot(p.x - TORII.x, p.z - TORII.z) < 4.5) this.cutscene();
  }

  /** The Arrow (dbg.arrow.awaken() plays it anywhere: at the shrine when the riverside is built). */
  async cutscene() {
    const g = this.game;
    if (this.running) return;
    this.running = true;
    const stand = await loadJojo('stand').catch(() => null);
    const arrowSlot = assetSlot(lpAsset('hamaya_own'), { size: 0.62 });
    const pike = pikeHuman();
    pike.update?.(0.016, {});
    const lanePike = this.pike;
    if (lanePike?.present) lanePike.h.root.visible = false;
    let cleanup = () => {};
    try {
      await g.cutscene.play((c) => this.scene(c, { stand, arrowSlot, pike, onCleanup: (f) => { cleanup = f; } }), { skippable: true });
    } finally {
      cleanup();
      if (lanePike) lanePike.h.root.visible = true;
      this.running = false;
    }
    await this.awaken(stand);
  }

  *scene(c, { stand, arrowSlot, pike, onCleanup }) {
    const g = this.game, J = g.jojo, P = g.player;
    // the marks: you on the path under the torii, him between you and the shrine
    const me = V(TORII.x, 0, TORII.z + 1.4), him = V(TORII.x, 0, TORII.z - 1.6);
    const beam = V(TORII.x + 0.35, 4.1, TORII.z);
    const WHO = { name: 'Mr. Pike', short: 'Pike', color: PIKE_COLOR, voice: { base: 118, duty: 0.5 }, h: pike };
    g.scene.add(pike.root);
    pike.root.position.copy(him); pike.root.rotation.y = yawTo(him, me);
    const W = walker(pike);
    const S = standIn(g);
    P.pos.copy(me); P.yaw = 0; P.pitch = 0;
    S?.show(me, yawTo(me, him));
    // the arrow, stuck in the crossbeam
    arrowSlot.position.copy(beam); arrowSlot.rotation.set(0, 0, 2.2);
    g.scene.add(arrowSlot);
    // the Stand (dithered in behind your shoulder later)
    let sr = null;
    const U = { fade: { value: 0 }, edge: { value: 0.6 }, time: { value: 0 } };
    if (stand) { sr = rigOf(stand); sr.root.scale.setScalar(0.01); ditherStand(sr.root, U); sr.root.visible = false; g.scene.add(sr.root); }
    const hidden = (g.pedestrians?.list || []).map((p) => p.h?.root).filter((r) => r?.visible && Math.hypot(r.position.x - me.x, r.position.z - me.z) < 9);
    for (const r of hidden) r.visible = false;
    onCleanup(() => {
      pike.root.removeFromParent(); pike.dispose?.();
      arrowSlot.removeFromParent();
      sr?.dispose();
      S?.hide();
      for (const r of hidden) r.visible = true;
      J?.kana.clear();
    });
    let arrowFly = null, standOn = false;
    c.every((dt) => {
      W.update(dt, S ? S.h.headTop(_v) : null);
      S?.update(dt, pike.headTop(new THREE.Vector3()));
      U.time.value += dt;
      if (arrowFly) {
        arrowFly.t += dt;
        const k = Math.min(1, arrowFly.t / arrowFly.dur);
        arrowSlot.position.lerpVectors(arrowFly.from, arrowFly.to, k * k);
        arrowSlot.lookAt(arrowFly.to); arrowSlot.rotateX(Math.PI / 2);
        if (k >= 1) { arrowFly = null; arrowSlot.visible = false; }
      }
      if (sr) {
        U.fade.value += ((standOn ? 1 : 0) - U.fade.value) * Math.min(1, dt * 2.2);
        sr.root.visible = U.fade.value > 0.01;
        const yaw = yawTo(me, him), bx = -Math.sin(yaw), bz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
        sr.root.position.set(me.x + bx * 0.7 - rx * 0.45, 0.2 + Math.sin(U.time.value * 1.6) * 0.04, me.z + bz * 0.7 - rz * 0.45);
        sr.root.rotation.y = yaw;
        if (sr.cur === 'summon' && sr.left() <= 0.02) sr.play('pose', { loop: false, fade: 0.3 });
        sr.update(dt);
      }
    });
    // 1. dusk at the shrine: him under the torii, you on the path
    yield c.fade(1, 0.01);
    yield c.cam({ pos: V(me.x + 2.6, 1.25, me.z + 2.8), look: V(him.x, 1.5, him.z), fov: 48 });
    yield c.fade(0, 0.8);
    sting('standoff');
    yield c.all(c.cam({ pos: V(me.x + 2.0, 1.35, me.z + 2.4), look: V(him.x, 1.6, him.z), dur: 3.6 }), line(c, g, WHO, 'You came. Good. Your next line is: "What is this about?"'));
    yield line(c, g, 'me', 'What is this about?', { h: S?.h });
    pike.gesture?.('pose_point');
    J?.kana.spawn({ kind: 'do', at: pike, n: 2, dur: 2.0, size: 0.85 });
    yield c.cam({ pos: V(him.x - 0.9, 1.5, him.z + 1.5), look: V(him.x, 1.65, him.z), fov: 40 });
    yield line(c, g, WHO, 'HA! ...Ahem. Forty years I have chased that arrow. Look up. In the crossbeam.');
    // 2. the arrow in the torii
    yield c.cam({ pos: V(me.x - 0.6, 1.4, me.z + 0.6), look: beam, fov: 34, dur: 0 });
    yield c.all(c.cam({ pos: V(me.x - 0.5, 1.3, me.z + 0.3), look: beam, dur: 2.4 }), line(c, g, WHO, 'People walk under it every day and never see it. You saw it on the film. That means you can.'));
    // 3. it shakes loose, and flies straight at you
    let shake = 0;
    yield c.until((dt) => { shake += dt; arrowSlot.rotation.z = 2.2 + Math.sin(shake * 40) * 0.05 * Math.min(1, shake); return shake > 1.1; });
    try { audio.play('whoosh', { vol: 1 }); } catch { /* */ }
    const chest = V(me.x, 1.3, me.z);
    arrowFly = { from: beam.clone(), to: chest, t: 0, dur: 0.32 };
    yield c.cam({ pos: V(me.x + 0.9, 1.4, me.z + 1.4), look: V(me.x, 1.6, me.z - 0.6), fov: 36 });
    yield c.wait(0.34);
    sting('impact');
    try { J?.impact.frame({ at: [0.5, 0.45], palette: ['violet', 'violet'], dur: 0.45, lines: 'side' }); } catch { /* */ }
    try { g.effects.impact({ pos: chest, color: 0xd8b0ff, ring: 0xffe070, colors: [0xffffff, 0xd8b0ff], size: 0.22, shards: 6, life: 0.4 }); } catch { /* */ }
    yield c.wait(0.45); // (no white flash over it: the freeze is the accent, the scene stays visible)
    // 4. ゴゴゴ: the Stand comes out behind you
    J?.kana.spawn({ kind: 'go', screen: [0.86, 0.64], n: 2, dur: 1.8, side: 1, size: 0.85 });
    try { audio.play('menace', { kind: 'go', vol: 1 }); } catch { /* */ }
    standOn = true;
    sr?.play('summon', { loop: false, fade: 0 });
    S?.h.gesture?.('pose_shock');
    // its aura flares up round it as it comes out; its name slams in on an enamel plate as the camera settles
    const rv = J?.standReveal({ target: sr?.root, name: 'GACHA GARAGE', sub: 'Your Stand has awakened', pal: 'navy', aura: ['#160826', '#7a34d0', '#d478ff', '#f2b0ff'], dur: 6.4, plateDelay: 3.6 });
    const ctr = V(me.x, 0, me.z);
    yield c.all(orbit(c, { center: ctr, radius: 3.4, from: Math.PI * 0.9, to: Math.PI * 0.62, height: 1.6, look: V(me.x, 1.5, me.z), dur: 4.2, fov: 42 }), c.wait(3.6));
    if (!rv) c.title('GACHA GARAGE', 'Your Stand has awakened');
    yield c.wait(2.6);
    rv?.stop();
    // 5. his verdict
    yield c.cam({ pos: V(him.x - 1.0, 1.5, him.z + 1.6), look: V(him.x, 1.65, him.z), fov: 40 });
    pike.gesture?.('pose_tower');
    yield line(c, g, WHO, 'A Stand! And what a ridiculous one. Capsules! It suits you perfectly.');
    yield line(c, g, WHO, 'It comes when you call it. Be kind with it. ...Your next line is: "Thank you, Mr. Pike."');
    yield c.cam({ pos: V(me.x + 1.1, 1.5, me.z - 1.2), look: V(me.x, 1.55, me.z), fov: 40 });
    yield line(c, g, 'me', 'Thanks, Mr. Smith.', { h: S?.h });
    pike.gesture?.('pose_shock');
    yield c.cam({ pos: V(him.x - 0.7, 1.55, him.z + 1.2), look: V(him.x, 1.68, him.z), fov: 34 });
    yield line(c, g, WHO, 'WHO TOLD YOU?!');
    yield c.fade(1, 0.6);
  }

  /** After the scene: the card, the Stand in your inventory, the quest done. */
  async awaken(stand) {
    const g = this.game, s = this.s;
    s.awakened = true;
    g.save?.();
    let render = null;
    if (stand) render = standPortrait(g, stand, rigOf);
    g.uiOpen = true;
    try { g.input.unlock(); } catch { /* */ }
    await showStandCard(g, { render });
    g.uiOpen = false;
    try { g.input.lock(); } catch { /* */ }
    await g.stand?.give();
    const q = this.q();
    if (q?.isActive('jj_arrow')) q.complete('jj_arrow');
    g.news?.('GACHA GARAGE is in your inventory', 'Select it to call your Stand. Click to throw, hold for a barrage');
  }
}

/** Put Mr. Pike on the lane, define the quest, hook Tetsu's line about the case. */
export function installOldMan(g) {
  const A = g.arrow = new ArrowSys(g);
  PIKE.game = g;
  // Tetsu, asked about the case (his own chat otherwise)
  if (TETSU && !TETSU._jjArrow) {
    TETSU._jjArrow = true;
    const chat = TETSU.chat;
    TETSU.chat = function (L, n, o) {
      if (A.step() === 1) {
        return { start: [
          { say: 'What, that box? Yeah. A guy in a long coat was poking round the shrine with it a while back.' },
          'Said he was "putting something back where it belonged". Then he climbed up the torii. Weird guy.',
          'There was a roll of film in it? The kiosk at the station does photos. ...Don\'t tell anyone I helped.',
          { advance: 'jj_arrow' },
        ] };
      }
      return chat ? chat.call(this, L, n, o) : null;
    };
  }
  // the side quests and the lane come up a moment after this plugin (src/plugins/people.js)
  const addPike = () => {
    const L = g.lane, SQ = g.sideQuests;
    if (!L || !SQ) return false;
    if (!SQ.defs.get(QUEST.id)) SQ.define(QUEST);
    if (L.byId[PIKE.id] || L.pending.includes(PIKE)) return true;
    PIKE.spot = PIKE.spots.find((s) => clearAt(g, s[0], s[1], 0.35)) || PIKE.spots[0];
    L.pending.push(PIKE);
    return true;
  };
  if (!addPike()) { const t = setInterval(() => { if (addPike()) clearInterval(t); }, 500); }
  return A;
}
