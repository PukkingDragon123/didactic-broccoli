// Ken-chan and his Harvest (an homage to a certain manga's coin-collecting swarm; the boy, his lines and his look are
// our own, only the swarm's name is borrowed). Ken'ichi Ōba, 14, from the lane: a big, heavyset, cheerful lad in a striped tee
// who hangs about the north pavement after school with a swarm of 4 cm gold critters scurrying round his feet and up the
// wall behind him (src/jojo/swarm.js; the critter: art/blender/jojo/harvest.py).
// Quest "Lost Harvest": five of them wandered off with a coin each: under the vending machine, up on the capsule machine,
// in the park, down the back street's gutter, and (once those are open) in the shrine's offering box and on the station's
// ticket machine. Close up they chirp and scurry; a click catches one (each can dodge you once), and it runs home. Five
// home: he gives you a Morio Jumbo scratch card (the pixel kit's raffle ticket as its icon), which wins 10,000 yen
// (src/jojo/scratch.js). Then he's a regular, and now and then his swarm has found you some coins.
//   installHarvest(game)    the boy on the lane, the quest, the ticket item      game.harvest (debug)
// Save: game.state.harvest = { found: [spot ids], spots: [spot ids], dodged: {}, ticket, won, told, giftDay, gifts }.
import * as THREE from 'three';
import { Human } from '../people/Human.js';
import { makeSpec } from '../people/presets.js';
import './looks.js';
import { loadJojo, rigOf, swarmFrames } from './assets.js';
import { Swarm } from './swarm.js';
import { openScratch } from './scratch.js';
import { TOOLS } from '../data/tools.js';
import { PROPS } from '../world/props.js';
import { loadPixelKit, pkCanvas, pkURL } from '../ui/pixelkit.js';
import { audio, SOUNDS } from '../core/audio.js';
import { ensureState } from '../game/stateExt.js';
import { clearAt } from '../cinema/shots.js';
import { yenCoinGeometry, yenCoinMaterial } from '../world/machineModels.js';
import { tunnelOpen } from '../npc/punk.js';

export const KEN_COLOR = '#f0b030';
const SCALE = 0.0011; // the critter is modelled in mm (37 mm long): 4 cm in the world
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => a + Math.random() * (b - a);
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export const riverOpen = (g) => !!(tunnelOpen(g) || g.sideQuests?.isDone('tetsu_mika'));
export const stationOpen = (g) => !!(g.roadworks?.isOpen ?? g.state.roadworks?.open);

// their chirp: three quick rising square-wave peeps
SOUNDS.jjChirp ||= (a, t, o, p = {}) => { const f = (p.f || 2300) * rnd(0.94, 1.08); for (let i = 0; i < 3; i++) a.tone(o, t + i * 0.055, { type: 'square', f: f * (1 + i * 0.12), f2: f * (1.18 + i * 0.12), dur: 0.035, vol: 0.03 }); };

// ------------------------------------------------------------------ where the five hide
// pos: where it sits (y = the surface); yaw: which way it faces; roam: how far it may scurry (half extents x, z) when you
// get close; area: what has to be open for you to reach it (lane spots are always reachable); alt: the lane / park spot
// used instead while that area is still shut.
export const HIDES = {
  vending: { name: 'under the vending machine', where: 'under the vending machines on the lane', area: 'lane', pos: [-0.15, 0, 13.98], yaw: Math.PI, roam: [0.35, 0.03] },
  gacha: { name: 'on top of the capsule machine', where: 'up on the capsule machine outside your shop', area: 'lane', pos: [-2.55, 1.29, 5.66], yaw: 0, roam: [0.25, 0.1] },
  bench: { name: 'under the park bench', where: 'in the park, round the bench', area: 'lane', pos: [15.9, 0, -16.42], yaw: 0, roam: [0.6, 0.05] },
  gutter: { name: 'along the back street wall', where: 'down the back street, by the wall', area: 'lane', pos: [16.8, 0, -19.78], yaw: Math.PI / 2, roam: [0.5, 0.03] },
  saisen: { name: 'in the shrine\'s offering box', where: 'at the riverside shrine', area: 'river', pos: [-41, 0.665, -7.45], yaw: 0, roam: [0.3, 0.12], alt: 'postbox' },
  ticket: { name: 'on the ticket machine', where: 'at the station', area: 'station', pos: [37.56, 1.57, 20.35], yaw: -Math.PI / 2, roam: [0.12, 0.2], alt: 'postbox' },
  // (the stand-in while the riverside and the station are still shut)
  postbox: { name: 'on top of the post box', where: 'on the red post box up the lane', area: 'lane', pos: [1.5, 1.0, 14.3], yaw: Math.PI, roam: [0.1, 0.1] },
};
const PLAN = ['vending', 'gacha', 'bench', 'gutter', 'saisen', 'ticket'];

// ------------------------------------------------------------------ the lottery ticket (an item)
TOOLS.jj_lotto = { name: 'Morio Jumbo Lottery Ticket', icon: 'flyer', prop: 'jj_lotto', desc: 'A scratch card from Ken-chan. Click to scratch it.', hand: 0.09 };
PROPS.jj_lotto = {
  id: 'jj_lotto',
  mesh: () => {
    // the kit's raffle ticket on both faces of a thin card (nearest-filtered, never redrawn)
    const c = document.createElement('canvas'); c.width = 24; c.height = 45;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
    const draw = () => { const s = pkCanvas('raffle', 0, 1); if (s.width > 1) { const x = c.getContext('2d'); x.clearRect(0, 0, 24, 45); x.drawImage(s, 0, 0); tex.needsUpdate = true; } };
    draw(); loadPixelKit().then(draw);
    const face = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, alphaTest: 0.5, side: THREE.DoubleSide });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.048, 0.09), face);
    m.castShadow = true;
    const g = new THREE.Group(); g.add(m);
    return g;
  },
};

// ------------------------------------------------------------------ the boy
const KEN = {
  id: 'jj_ken', name: 'Ken-chan', role: 'Middle-schooler (lane)', stranger: 'the big lad in the striped tee', color: KEN_COLOR,
  build: () => new Human(makeSpec('jj_ken', 14), { lazy: true }), voice: { base: 262, duty: 0.25 }, tts: { pitch: 1.15, rate: 1.08 }, speed: 0.95,
  door: [25.5, 9.4], spots: [[-4.6, 13.9, Math.PI], [3.5, 13.85, Math.PI], [7.0, 13.7, Math.PI]],
  hours: [[15.0, 18.9, 'spot'], [18.9, 15.0, 'home']],
  weekend: [[10.5, 18.5, 'spot'], [18.5, 10.5, 'home']],
  visit: 0,
  lines: {
    idle: ['Left a bit... no, YOUR left.', 'Forty-two yen! Nice work, everyone.', 'Who found this button? ...It\'s not even money.', 'Under the vending machines. That\'s where the good stuff is.', 'Don\'t climb the wall, it\'s somebody\'s house.', 'Okay. Okay. Everyone line up. ...Nobody ever lines up.'],
    home: ['Gotta go! Dinner!', 'See you tomorrow!'],
    slapped: ['OW! What was that for?!', 'Hey! I didn\'t do anything!'],
    slappedAgain: ['Seriously, stop it!'],
    remember: ['You slapped me before. That wasn\'t cool.'],
    discover: ['Whoa, what did you get? Show me!'],
    visit: ['My turn! I\'ve got coins!', 'I found these coins fair and square.'],
    win: ['YES! Look at that!', 'I knew this machine liked me!'],
    meh: ['Aw, a double.', 'Next time.'],
  },
  setup(L, n) { n.chirpT = rnd(10, 20); n.giftT = rnd(20, 40); },
  idle(L, n, dt) {
    const g = L.game, H = g.harvest;
    n.look = n.playerDist < 7 ? 'player' : null;
    if ((n.chirpT -= dt) <= 0) {
      n.chirpT = rnd(18, 34);
      if (n.playerDist < 12) {
        n.gesture(pick(['point', 'think', 'cheer', 'beckon']));
        n.say(pick(n.def.lines.idle));
      }
    }
    // a regular now: once a day his swarm has found something for you
    if (H && g.sideQuests?.isDone('jj_harvest') && (n.giftT -= dt) <= 0) {
      n.giftT = rnd(25, 45);
      if (n.playerDist < 4 && H.s.giftDay !== (g.clock?.day ?? 1) && !g.talk?.active) H.gift(n);
    }
  },
  chat(L, n, { first }) { return L.game.harvest?.chat(n, first) || null; },
};

// ------------------------------------------------------------------ the quest
const QUEST = {
  id: 'jj_harvest', title: 'Lost Harvest', giver: 'jj_ken', giverName: 'Ken-chan', color: KEN_COLOR,
  steps: [
    { text: 'Find Ken-chan\'s 5 lost Harvests (0/5)', sub: 'They chirp when you\'re close. Click one to catch it', check: (g) => (g.harvest?.s.found.length || 0) >= 5 },
    { text: 'Tell Ken-chan they\'re all home', sub: 'After school, on the north pavement', talk: 'jj_ken' },
  ],
  reward: { money: 0, text: 'A Morio Jumbo scratch card' },
  onStart: (g) => g.harvest?.placeAll(),
};

// ------------------------------------------------------------------ one hidden Harvest
class Hero {
  constructor(sys, id) {
    const g = this.game = sys.game, S = HIDES[id];
    this.sys = sys; this.id = id; this.spot = S;
    this.base = new THREE.Vector3(...S.pos);
    this.rig = rigOf(sys.asset);
    const root = this.root = new THREE.Group();
    root.name = 'harvest-' + id;
    this.rig.root.scale.setScalar(SCALE);
    root.add(this.rig.root);
    root.position.copy(this.base);
    root.rotation.y = S.yaw;
    // the coin it's carrying, on its back
    const coin = new THREE.Mesh(yenCoinGeometry(), yenCoinMaterial());
    coin.castShadow = true;
    const back = this.rig.root.getObjectByName(sys.asset.info?.pts?.coin || 'pt_coin');
    if (back) { coin.scale.setScalar(1 / SCALE * 0.9); coin.rotation.x = 0.12; back.add(coin); } else { coin.position.set(0, 0.016, -0.004); root.add(coin); }
    // a bigger, invisible target to click (it's only 4 cm long)
    const hit = this.hit = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 0.02;
    root.add(hit);
    g.scene.add(root);
    this.state = 'hide';
    this.chirpT = rnd(1, 4);
    this.move = null;
    this.rig.play('idle');
    g.interaction.add(hit, {
      reach: 2.6, noHighlight: true,
      hint: () => (this.state === 'hide' || this.state === 'alert' ? { key: 'LMB', text: 'Catch the Harvest', sub: 'Quick, before it runs' } : null),
      use: () => { this.click(); return false; },
    });
  }

  get dist() { const p = this.game.player.pos; return Math.hypot(p.x - this.root.position.x, p.z - this.root.position.z); }

  chirp(vol = 0.7) { try { audio.play('jjChirp', { pos: this.root.position.clone(), vol }); } catch { /* */ } }

  /** Scurry to a point (local to its spot, kept inside its roam box), playing the clip on the way. */
  scurry(dx, dz, speed = 0.45, hop = 0) {
    const S = this.spot, c = Math.cos(S.yaw), s = Math.sin(S.yaw);
    const lx = Math.max(-S.roam[0], Math.min(S.roam[0], dx)), lz = Math.max(-S.roam[1], Math.min(S.roam[1], dz));
    const to = new THREE.Vector3(this.base.x + lx * c + lz * s, this.base.y, this.base.z - lx * s + lz * c);
    this.move = { from: this.root.position.clone(), to, t: 0, dur: Math.max(0.2, to.distanceTo(this.root.position) / speed), hop };
    this.rig.play('scurry', { speed: 1.4 });
  }

  click() {
    const g = this.game, sys = this.sys;
    if (this.state === 'gone' || this.state === 'home') return;
    if (!sys.s.dodged[this.id]) {
      // it dodges you, once
      sys.s.dodged[this.id] = true;
      const side = Math.random() < 0.5 ? -1 : 1;
      this.scurry(side * rnd(0.25, 0.6), rnd(-0.2, 0.2), 1.6, 0.07);
      this.chirp(1);
      try { g.effects.mark({ sprite: 'bang', pos: this.root.position.clone().add(new THREE.Vector3(0, 0.08, 0)), life: 0.9, size: 0.03 }); } catch { /* */ }
      g.news?.('It dodged!', 'Harvests are quick. Try again');
      this.state = 'alert';
      return;
    }
    this.state = 'home';
    this.rig.play('wave', { loop: false });
    this.chirp(1);
    try { g.effects.mark({ sprite: 'note', pos: this.root.position.clone().add(new THREE.Vector3(0, 0.08, 0)), life: 1.2, size: 0.03 }); } catch { /* */ }
    try { audio.play('pickup', { vol: 0.5 }); } catch { /* */ }
    sys.caught(this);
    // then (after its little wave) it runs home: off along the ground, away from you, and it's gone
    this.homeT = 1.3;
  }

  runHome() {
    if (this.state !== 'home') return;
    const p = this.game.player.pos;
    _v.subVectors(this.root.position, p).setY(0).normalize();
    if (!Number.isFinite(_v.x)) _v.set(1, 0, 0);
    const to = this.root.position.clone().addScaledVector(_v, 4);
    to.y = 0;
    this.move = { from: this.root.position.clone(), to, t: 0, dur: 3.2, hop: this.root.position.y > 0.05 ? 0.05 : 0, drop: true, home: true };
    this.rig.play('scurry', { speed: 2 });
  }

  update(dt) {
    if (this.homeT > 0 && (this.homeT -= dt) <= 0) this.runHome();
    const g = this.game;
    this.rig.update(dt);
    if (this.state === 'gone') return;
    const M = this.move;
    if (M) {
      M.t += dt;
      const k = Math.min(1, M.t / M.dur);
      const p = this.root.position;
      p.lerpVectors(M.from, M.to, k);
      if (M.drop) p.y = M.from.y * Math.max(0, 1 - k * 3) + (k > 0.33 ? 0 : 0);
      if (M.hop) p.y += Math.sin(k * Math.PI) * M.hop;
      _w.subVectors(M.to, M.from).setY(0);
      if (_w.lengthSq() > 1e-6) { const want = Math.atan2(_w.x, _w.z); this.root.rotation.y += Math.atan2(Math.sin(want - this.root.rotation.y), Math.cos(want - this.root.rotation.y)) * Math.min(1, dt * 14); }
      if (M.home) { const f = Math.max(0, 1 - Math.max(0, k - 0.7) / 0.3); this.root.scale.setScalar(Math.max(0.001, f)); }
      if (k >= 1) {
        this.move = null;
        if (M.home) { this.dispose(); return; }
        this.rig.play('idle');
      }
      return;
    }
    // you're close: it notices you, chirps and scurries off a bit
    const d = this.dist;
    if (this.state === 'hide' && d < 3.2) { this.state = 'alert'; this.chirp(0.9); this.scurry(rnd(-0.4, 0.4), rnd(-0.3, 0.3), 0.6); return; }
    if (this.state === 'alert' && d > 5) this.state = 'hide';
    if ((this.chirpT -= dt) <= 0) {
      this.chirpT = this.state === 'alert' ? rnd(1.5, 3) : rnd(3.5, 6.5);
      if (d < 9) this.chirp(this.state === 'alert' ? 0.8 : 0.45);
      if (this.state === 'alert' && Math.random() < 0.6) this.scurry(rnd(-0.4, 0.4), rnd(-0.3, 0.3), 0.55);
    }
  }

  dispose() {
    this.state = 'gone';
    this.game.interaction.remove?.(this.hit);
    this.rig.dispose();
    this.root.removeFromParent();
  }
}

// ------------------------------------------------------------------ the system
export class HarvestSys {
  constructor(game) {
    const g = this.game = game;
    this.s = ensureState(g, 'harvest', { v: 1, found: [], spots: [], dodged: {}, ticket: false, won: false, told: false, giftDay: -1, gifts: 0 });
    this.heroes = [];
    this.asset = null;
    this.swarm = null;
    this.wall = null;
    loadJojo('harvest').then((a) => { this.asset = a; if (g.sideQuests?.isActive('jj_harvest')) this.placeAll(); }).catch((e) => console.warn('harvest model', e));
  }

  get ken() { return this.game.lane?.npc('jj_ken') || null; }

  /** The five spots for this run: the riverside / station ones while those are open, their lane stand-ins otherwise. */
  plan() {
    const g = this.game, out = [];
    for (const id of PLAN) {
      const S = HIDES[id];
      const ok = S.area === 'lane' || (S.area === 'river' && riverOpen(g)) || (S.area === 'station' && stationOpen(g));
      out.push(ok ? id : S.alt);
    }
    // five of them: the lane ones first, then one of the far ones (a shut one's stand-in)
    const lane = out.slice(0, 4), far = out.slice(4);
    const farOpen = far.filter((id) => HIDES[id].area !== 'lane');
    return [...lane, farOpen[0] || far[0]];
  }

  placeAll() {
    if (!this.asset) return;
    const s = this.s;
    if (!s.spots.length) s.spots = this.plan();
    for (const id of s.spots) {
      if (s.found.includes(id) || this.heroes.some((h) => h.id === id)) continue;
      // a far spot that's shut again (a new save, a debug jump): its stand-in
      let use = id;
      const S = HIDES[id];
      if (S.area === 'river' && !riverOpen(this.game)) use = S.alt;
      if (S.area === 'station' && !stationOpen(this.game)) use = S.alt;
      if (use !== id) { s.spots[s.spots.indexOf(id)] = use; if (s.found.includes(use)) continue; }
      this.heroes.push(new Hero(this, use));
    }
  }

  caught(h) {
    const g = this.game, s = this.s;
    if (!s.found.includes(h.id)) s.found.push(h.id);
    const n = s.found.length;
    const st = g.sideQuests?.defs.get('jj_harvest')?.steps[0];
    if (st) { st.text = `Find Ken-chan's 5 lost Harvests (${Math.min(5, n)}/5)`; g.sideQuests.dirty = true; }
    g.news?.(`Harvest found! (${Math.min(5, n)}/5)`, n >= 5 ? 'That\'s all of them. Tell Ken-chan' : `This one was ${h.spot.name}. It's running home`);
    g.events.emit('jj:harvestFound', { id: h.id, n });
    g.save?.();
    setTimeout(() => { this.heroes = this.heroes.filter((x) => x !== h); }, 6000);
  }

  /** His swarm found you some coins (a regular's thank-you, once a day). */
  gift(n) {
    const g = this.game, s = this.s;
    s.giftDay = g.clock?.day ?? 1;
    s.gifts++;
    const v = pick([30, 50, 100, 110, 150, 210, 300]);
    n.faceTo(g.player.pos);
    n.gesture('wave');
    n.say(pick([`Hey! The swarm found ${v} yen under the vending machines. It's yours, for the shop!`, `Look! ${v} yen! They found it in the gutter. Take it, take it.`, `Present! ${v} yen. Don't ask where from. ...The drain. It was the drain.`]), { dur: 5 });
    g.addMoney?.(v, false, 'harvest');
    try { g.effects.coinBurst({ pos: g.player.pos.clone().setY(1.0), count: 10, spread: 0.6 }); } catch { /* */ }
    try { audio.play('coinClink', { vol: 0.6 }); } catch { /* */ }
    g.save?.();
  }

  /** Ken's side of a chat (Talk.js step script). */
  chat(n, first) {
    const g = this.game, q = g.sideQuests, s = this.s;
    const intro = first ? [{ gesture: 'wave', say: 'Oh! Hi! You\'re the one with the capsule shop, right? The garage?' }, 'I\'m Ōba. Ken\'ichi Ōba. Everybody calls me Ken-chan, so... you can too.'] : [{ say: pick(['Hi again!', 'Oh, hey!', 'Hi! They\'re all out working.']) }];
    return {
      start: [
        ...intro,
        { if: () => q?.isDone('jj_harvest') && s.won && !s.told, then: 'thrilled' },
        { if: () => q?.isActive('jj_harvest') && q.stepIndex?.('jj_harvest') === 1, then: 'home' },
        { if: () => q?.isActive('jj_harvest') && (s.found.length || 0) >= 5, then: 'home' },
        { if: () => q?.isActive('jj_harvest'), then: 'searching' },
        { if: () => !q?.isActive('jj_harvest') && !q?.isDone('jj_harvest'), then: 'offer' },
        { go: 'regular' },
      ],
      offer: [
        { gesture: 'think', say: 'Hey, um. You haven\'t seen any little gold bugs about? About this big. With a little crest on their heads?' },
        'They\'re mine. Sort of. They\'re called Harvest. They go out and come back with coins. It\'s kind of their thing.',
        { expr: 'sad', say: 'Only five of them went off this morning and they haven\'t come back. They each took a coin, too.' },
        { choose: [
          { text: 'I\'ll keep an eye out.', rel: 1, quest: 'jj_harvest', then: ['Really?! Thank you!', 'If you get close they\'ll chirp. Grab one and it\'ll run straight home to me. They\'re quick, though.'] },
          { text: 'Bugs that bring you money?', quest: 'jj_harvest', then: ['I know how it sounds. Find one and you\'ll see.', 'They chirp when you\'re close. Grab one and it runs home. If it dodges, just try again.'] },
        ], time: 12, timeout: 0 },
      ],
      searching: [
        { say: () => { const n2 = s.found.length; return n2 ? `${n2} back so far! ${5 - n2} to go.` : 'Nobody back yet. They could be anywhere. Under things, on top of things...'; } },
        { choose: [
          { text: 'Any idea where?', then: [{ say: () => this.hintLine() }] },
          { text: 'I\'ll keep looking.', then: ['Thanks! Listen for the chirping.'] },
        ], time: 10, timeout: 1 },
      ],
      home: [
        { gesture: 'cheer', say: 'They\'re all home! All five! Look at them, they\'re showing off.' },
        'Here. Take this. One of them dragged it out of a gutter last week and I\'ve had a really good feeling about it ever since.',
        { do: () => { this.giveTicket(); } },
        { advance: 'jj_harvest' },
        { gesture: 'point', say: 'It\'s a Morio Jumbo scratch card. Scratch it! Go on!' },
      ],
      thrilled: [
        { do: () => { s.told = true; g.save?.(); try { g.jojo?.kana.spawn({ kind: 'do', at: n.h, n: 3, dur: 2.6 }); } catch { /* */ } } },
        { gesture: 'cheer', say: 'TEN THOUSAND YEN?! I KNEW it! I said I had a good feeling!' },
        'The Harvests are going to be unbearable now. They think it was all them.',
        { go: 'regular' },
      ],
      regular: [
        { choose: [
          { text: 'Found anything today?', then: [{ if: () => s.giftDay !== (g.clock?.day ?? 1) && q?.isDone('jj_harvest'), then: [{ do: () => this.gift(n) }], else: ['Not yet! They\'re still out. Ask me again tomorrow.'] }] },
          { text: 'What do they eat?', then: ['Nothing, I think? They just like coins. And vending machines. Mostly the dust under vending machines.'] },
          { text: 'See you, Ken-chan.', rel: 1, then: ['See you! Bye!'] },
        ], time: 12, timeout: 2 },
      ],
    };
  }

  hintLine() {
    const left = this.s.spots.filter((id) => !this.s.found.includes(id));
    if (!left.length) return 'I think that\'s all of them!';
    return `One of them likes it ${HIDES[pick(left)].where}. I can sort of feel it.`;
  }

  giveTicket() {
    const g = this.game, s = this.s;
    s.ticket = true;
    if (!g.held.giveTool('jj_lotto')) { g.news?.('Your hands are full', 'Ken-chan holds on to the ticket until you have a free slot'); s.ticket = 'owed'; }
    else { try { audio.play('newItem', { vol: 0.7 }); } catch { /* */ } }
    g.save?.();
  }

  /** You scratch the ticket. */
  async scratch() {
    const g = this.game, s = this.s;
    const won = await openScratch(g, { prize: 10000 });
    if (!won) return; // (closed before it was scratched: keep it)
    s.won = true;
    const i = g.held.find('jj_lotto');
    if (i >= 0) g.held.consume(i);
    g.save?.();
    // he's thrilled (if he's about)
    const n = this.ken;
    if (n?.present && n.playerDist < 14) {
      s.told = true;
      n.faceTo(g.player.pos);
      n.gesture('cheer');
      setTimeout(() => n.say('TEN THOUSAND?! I KNEW IT! I said that one was lucky!', { style: 'shout', dur: 4.5 }), 500);
      try { g.jojo?.kana.spawn({ kind: 'do', at: n.h, n: 3, dur: 2.6 }); } catch { /* */ }
    }
  }

  // ---- per frame
  update(dt) {
    const g = this.game, n = this.ken;
    for (const h of this.heroes) h.update(dt);
    if (this.s.ticket === 'owed' && g.held.canTake()) this.giveTicket();
    // the swarm round his feet (and up the wall behind him) while he's out
    if (!this.swarm && this.asset && n) {
      const frames = swarmFrames(this.asset, 'scurry', 4);
      this.swarm = new Swarm(g, frames, { count: 26, scale: SCALE });
      this.swarm.anchor = () => (n.present ? { pos: n.pos, wall: this.wallFor(n) } : null);
    }
    if (this.swarm) {
      // (only drawn when it could be seen: he's out and within 30 m)
      this.swarm.visible = !!(n?.present && n.playerDist < 30);
      this.swarm.update(dt);
    }
  }

  /** The wall behind where he stands (the house fronts of the north pavement), if one's within 1.6 m. */
  wallFor(n) {
    const p = n.pos;
    if (this.wall && Math.abs(this.wall.px - p.x) < 2 && Math.abs(this.wall.pz - p.z) < 2) return this.wall.w;
    let best = null;
    for (const o of this.game.player.obstacles || []) {
      if (o.enabled === false || o.maxX < p.x - 0.5 || o.minX > p.x + 0.5) continue;
      if (o.maxX - o.minX < 1.5) continue; // (a wall, not a post)
      for (const [at, nz] of [[o.minZ, -1], [o.maxZ, 1]]) {
        const d = (p.z - at) * nz;
        if (d > 0 && d < 1.6 && (!best || d < best.d) && !(p.z > o.minZ && p.z < o.maxZ)) best = { d, w: { axis: 'z', at, n: nz } };
      }
    }
    this.wall = { px: p.x, pz: p.z, w: best?.w || null };
    return this.wall.w;
  }
}

/** Put Ken on the lane, define the quest, hook the ticket. */
export function installHarvest(g) {
  const H = g.harvest = new HarvestSys(g);
  const st = QUEST.steps[0];
  st.text = `Find Ken-chan's 5 lost Harvests (${Math.min(5, H.s.found.length)}/5)`;
  // the side quests and the lane come up a moment after this plugin (src/plugins/people.js): add both once they're there
  const addKen = () => {
    const L = g.lane, SQ = g.sideQuests;
    if (!L || !SQ) return false;
    if (!SQ.defs.get(QUEST.id)) SQ.define(QUEST);
    if (L.byId[KEN.id] || L.pending.includes(KEN)) return true;
    const sp = KEN.spots.find((s) => clearAt(g, s[0], s[1], 0.35)) || KEN.spots[0];
    KEN.spot = sp;
    L.pending.push(KEN);
    return true;
  };
  if (!addKen()) { const t = setInterval(() => { if (addKen()) clearInterval(t); }, 500); }
  // the ticket in your hand: click to scratch it (the pixel kit's raffle ticket is its hotbar picture)
  const Hd = g.held;
  const hint = Hd.hint.bind(Hd), primary = Hd.primary.bind(Hd);
  Hd.hint = () => (Hd.item?.kind === 'tool' && Hd.item.data.id === 'jj_lotto' && !Hd.busy ? { key: 'LMB', text: 'Scratch the lottery ticket', sub: 'From Ken-chan · Q to put it away' } : hint());
  Hd.primary = () => { if (Hd.item?.kind === 'tool' && Hd.item.data.id === 'jj_lotto' && !Hd.busy) { H.scratch(); return; } primary(); };
  const HB = g.hotbar;
  if (HB) {
    const iconFor = HB.iconFor.bind(HB);
    HB.iconFor = (it) => (it?.kind === 'tool' && it.data.id === 'jj_lotto' ? pkURL('raffle', 0, 2) : iconFor(it));
    if (HB.spin) {
      const apply = HB.spin.apply.bind(HB.spin);
      HB.spin.apply = (el, key, build, o) => apply(el, key, key.includes('"id":"jj_lotto"') ? null : build, o);
    }
    loadPixelKit().then(() => { HB.sig = null; for (const s of HB.slots || []) { const ico = s.querySelector?.('.ico'); if (ico?.dataset.key?.includes('jj_lotto')) delete ico.dataset.key; } HB.refresh?.(false); });
  }
  return H;
}
