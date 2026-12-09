// Troublemakers for the Stand (staged through the random-encounter system, src/life/encounters: these defs are only
// added from here). Before you have GACHA GARAGE they play out as ordinary choice encounters; once you have it you can
// also shut them in a giant capsule (src/jojo/stand.js): they bang on it for 8 s, come out dazed, and either the koban's
// officer (if he's about) walks them off, or they flee. Nobody is hurt; the capsule is a timeout.
//   jj_thief     a snatch thief: a passer-by's bag, or (shop open, you by the shop) a grab at your till
//   jj_scalpers  two men in caps with big rucksacks buying your capsule machine out (trap one: the capsules spill back)
//   jj_punks     the Kurogane gang (not Tetsu's lot) leaning on a kid, or squatting in front of your shop
//   jj_robber    rare, at night: a man in a hood at your shutter wanting the till
//   registerEnemies(game)   dbg: game.encounters.run('jj_thief', { force: true })
import * as THREE from 'three';
import './looks.js';
import { audio } from '../core/audio.js';
import { formatYen } from '../core/util.js';
import { rollCapsule } from '../game/economy.js';
import { SERIES } from '../data/series/index.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => a + Math.random() * (b - a);
const NAMES = ['Officer Mori', 'Officer Kudō', 'Officer Arai'];

const hasStand = (g) => !!(g.stand?.s.given || g.stand?.s.awakened);

/** Make a staged person trappable by the Stand. Returns { trapped, opened (Promise of the trap), stop() }. */
function trappable(E, P, kind, lines) {
  const g = E.game, S = g.stand;
  const T = { trapped: false, open: false, tr: null };
  if (!S || !hasStand(g)) { T.opened = new Promise(() => {}); T.stop = () => {}; return T; }
  let res;
  T.opened = new Promise((r) => { res = r; });
  const t = S.addTarget({
    h: P.h, kind, lines,
    alive: () => P.alive && !E.aborted && (!P.away || T.trapped),
    onTrap: (tr) => {
      T.trapped = true; T.tr = tr;
      // whatever they were doing stops; an answer still waiting on them goes unanswered
      const p = P.p; p.path = []; p.goSpeed = 0; p.talking = false;
      for (const q of g.talk?.quickList || []) if (q.list.result === null && E.people.some((x) => x.p === q.who)) q.list.pick(-1);
      E.outcome?.(`${kind}: trapped`);
    },
    onOpen: (tr) => { T.open = true; res(tr); },
  });
  T.stop = () => S.removeTarget(t);
  // a cutscene doesn't end the stage while someone in it is shut in a capsule (it pauses nothing: the trap just holds)
  const hold = E.holdCutscene;
  E.holdCutscene = () => (T.trapped && !T.open && T.tr?.state !== 'free') || !!hold?.();
  // the stage ending (however it ends) drops the target
  E.until(() => false, Infinity, true).catch(() => T.stop());
  return T;
}

/** After the capsule pops: the officer walks them off if he's about, else they flee, dazed. */
async function afterTrap(E, P, { officerChance = 0.6, line = '...Okay, okay. I\'m going.' } = {}) {
  const g = E.game;
  await E.wait(0.8);
  if (!P.alive) return 'gone';
  P.expr?.('sad', 3);
  if (Math.random() < officerChance) {
    const cop = await E.person({ preset: 'jj_officer', name: pick(NAMES), color: '#a8c6e4' }).catch(() => null);
    if (cop) {
      await cop.walkTo(P.pos, { speed: 1.6, near: 1.1, timeout: 14 }).catch(() => {});
      cop.face(P.pos);
      await cop.say(pick(['All right. Out of the capsule, into the koban. Let\'s go.', 'I saw that. Well, I saw the capsule. You\'re coming with me.', 'Again? Come on. Koban.']), { gesture: 'point' });
      await P.say(pick(['...Yes, officer.', 'It was a GIANT CAPSULE, officer.', 'Fine. Fine!']));
      cop.look?.('player');
      await cop.say(pick(['Thank you for your... help.', 'Whatever that was. Thanks.']), { gesture: 'bow' });
      // off to the koban: he walks them out at his side
      P.clearGesture(); P.look(null);
      P.stayBy(cop, 0.7);
      await cop.leave().catch(() => {});
      P.stayBy(null);
      await P.leave().catch(() => {});
      return 'officer';
    }
  }
  await P.say(line, { gesture: 'sigh' });
  await P.leave({ run: true }).catch(() => {});
  return 'fled';
}

// ------------------------------------------------------------------ the snatch thief
const THIEF = {
  id: 'jj_thief', area: 'any', weight: (g) => (hasStand(g) ? 1.2 : 0.5), cooldown: 60,
  when: (g, E) => E.hour >= 9 && E.hour < 21,
  info: { who: 'A snatch thief (cap, mask)', when: 'Daytime; lane, station', choices: ['I\'ll get him!', 'Call the police!', 'Sorry...', '(Stand) trap him'], result: 'Bag back and a thank-you, or nothing; the Stand traps him' },
  async run(E) {
    const g = E.game;
    const till = E.shopOpen && E.area?.id === 'lane' && E.player.z < 8.5 && Math.abs(E.player.x) < 6 && E.cash > 600;
    let victim = null, bag = null, took = 0, thief = null;
    if (till) {
      thief = await E.person({ preset: 'jj_thief', name: 'the snatch thief', color: '#c8c8d0' });
      // a grab at your counter
      await thief.walkTo(E.spot('shopFront') || E.player, { speed: 1.6, near: 0.9, timeout: 20 });
      thief.gesture('swipe');
      took = Math.min(E.cash, Math.round(rnd(8, 30)) * 100);
      g.spend?.(took, 'theft');
      E.sfx('coinClink', thief.pos.clone().setY(1));
      thief.bag();
      await thief.shout('Thanks for the change!');
      E.news('Your till!', `He grabbed ${formatYen(took)} off the counter`);
    } else {
      victim = await E.person({ preset: pick(['grandma', 'office_lady', 'mom']), name: 'the lady', color: '#f0c8b8' });
      bag = victim.bag();
      thief = await E.person({ preset: 'jj_thief', name: 'the snatch thief', color: '#c8c8d0', at: victim.pos.clone().setY(0) });
      // she walks up the street toward you (a few metres off); he comes up behind her at a run
      thief.stayBy(victim, 0.6);
      thief.p.goSpeed = 1.1;
      if (!(await victim.approach({ dist: 3.2, giveUp: 28 }))) return E.outcome('you walked off');
      victim.look(null); victim.face(null);
      thief.stayBy(null);
      await thief.walkTo(victim.pos, { speed: 2.6, near: 0.6, timeout: 15 });
      thief.gesture('swipe');
      victim.drop(bag); thief.bag();
      E.sfx('whoosh', victim.pos.clone().setY(1));
      victim.gesture('pose_shock');
      await victim.shout('THIEF! My bag!', { wait: false });
    }
    // he runs for it
    const away = E.player.clone ? E.player.clone() : new THREE.Vector3(E.player.x, 0, E.player.z);
    const dir = new THREE.Vector3(thief.pos.x - away.x, 0, thief.pos.z - away.z).normalize();
    const far = new THREE.Vector3(thief.pos.x + dir.x * 18, 0, thief.pos.z + dir.z * 18);
    const T = trappable(E, thief, 'thief', ['Let me OUT!', 'What IS this?!', 'I\'ll give it back! I\'ll give it back!']);
    thief.walkTo(far, { speed: 2.9, timeout: 30 }).catch(() => {});
    if (hasStand(g) && !g.stand.held) E.news('Snatch thief!', 'Call GACHA GARAGE and throw!');
    let caught = false;
    // (with the Stand out, a capsule answers for you: trapping him closes the question)
    const i = victim ? await E.ask(victim, ['I\'ll get him!', 'Call the police!', 'Sorry...'], { time: 6 }) : await E.ask(thief, ['Stop, thief!', 'Let him go.'], { time: 5 });
    if (!T.trapped && i < 0 && hasStand(g)) await E.until(() => T.trapped || !thief.alive, 6);
    if (!T.trapped && thief.alive) {
      if (i === 0) {
        // a chase: catch up with him within 10 s
        caught = !!(await E.until(() => T.trapped || (thief.alive && thief.dist < 1.6), 10));
      } else if (!T.trapped && victim && i === 1) {
        await victim.say('Yes... yes, I\'ll go to the koban.', { expr: 'sad' });
        E.rep(1, 'helped a lady who was robbed');
      } else if (!T.trapped) {
        if (victim) { await victim.say('...Thanks for nothing.', { expr: 'sad' }); E.rep(-1, 'stood by while a lady was robbed'); }
      }
    }
    if (T.trapped) {
      const tr = await T.opened;
      void tr;
      E.sfx('pop', thief.pos.clone().setY(1));
      if (victim?.alive) {
        await victim.walkTo(thief.pos, { speed: 1.4, near: 1.0, timeout: 10 }).catch(() => {});
        await victim.say('My bag! Oh, thank you! I don\'t know what that was, but thank you!', { gesture: 'bow' });
        E.give(1500); E.rep(2, 'stopped a snatch thief');
        E.news('Bag returned', '+¥1,500 from a grateful lady');
      } else if (took) {
        g.addMoney?.(took, false, 'recovered');
        E.news('Till money back', `${formatYen(took)} recovered`); E.rep(2, 'stopped a till thief');
      }
      T.stop();
      await afterTrap(E, thief, { officerChance: 0.65, line: 'I\'m going! Keep your weird capsules away from me!' });
      return E.outcome('trapped the thief');
    }
    T.stop();
    if (caught) {
      thief.p.path = [];
      await thief.say('Fine! FINE! Take it!', { style: 'shout' });
      if (victim?.alive) { await victim.say('Oh, thank you! You\'re very quick!', { gesture: 'bow' }); E.give(1000); E.rep(2, 'caught a snatch thief'); }
      else if (took) { g.addMoney?.(took, false, 'recovered'); E.news('Till money back', formatYen(took)); }
      await thief.leave({ run: true });
      return E.outcome('caught him');
    }
    return E.outcome('he got away');
  },
};

// ------------------------------------------------------------------ the scalpers
const SCALPERS = {
  id: 'jj_scalpers', area: 'lane', weight: (g) => (hasStand(g) ? 1 : 0.4), cooldown: 96,
  when: (g, E) => E.shopOpen && E.hour >= 10 && E.hour < 19,
  info: { who: 'Two scalpers (caps, big rucksacks)', when: 'Shop open', choices: ['Sure, money is money.', 'One turn each, lads.', 'Get lost.', '(Stand) trap one'], result: 'Money but a complaint / a happy kid; trapped, the capsules spill back' },
  async run(E) {
    const g = E.game;
    const a = await E.person({ preset: 'jj_scalper', name: 'the scalper', color: '#d8c8a0' });
    const b = await E.person({ preset: 'jj_scalper', name: 'the other scalper', color: '#c8b890', at: a.pos.clone().setY(0) });
    b.stayBy(a, 0.8);
    const kid = await E.person({ preset: 'kid', name: 'the kid', color: '#f0d070' });
    const mach = E.spot('gachaOut') || E.player;
    await a.walkTo(mach, { speed: 1.4, near: 0.5, timeout: 25 });
    a.face(mach); b.face(mach);
    await a.say('Right. All of it. Every capsule in this thing.');
    let bought = 0;
    const Ta = trappable(E, a, 'scalper', ['Hey! HEY! Our capsules!', 'Let me out, I\'ve got a train to catch!']);
    const Tb = trappable(E, b, 'scalper', ['What is happening?!', 'This is NOT how resale works!']);
    // they start cranking
    a.gesture('crank'); b.gesture('crank');
    const crank = setInterval(() => { if (!Ta.trapped && !Tb.trapped && a.alive) { bought += 2; try { audio.play('crankGrind', { pos: a.pos.clone().setY(1), vol: 0.5 }); } catch { /* */ } } }, 1400);
    await kid.walkTo(mach, { speed: 1.3, near: 1.6, timeout: 12 }).catch(() => {});
    await kid.say('Hey! I was saving up for that one...', { expr: 'sad' });
    if (hasStand(g) && !g.stand.held) E.news('Scalpers!', 'They\'re buying the machine out. Call GACHA GARAGE?');
    let i = -1;
    if (!Ta.trapped && !Tb.trapped) i = await E.ask(a, ['Sure, money is money.', 'One turn each, lads.', 'Get lost.'], { time: 10 });
    if (!Ta.trapped && !Tb.trapped && hasStand(g) && i < 0) await E.until(() => Ta.trapped || Tb.trapped, 6);
    clearInterval(crank);
    if (Ta.trapped || Tb.trapped) {
      const T = Ta.trapped ? Ta : Tb, other = Ta.trapped ? b : a, P = Ta.trapped ? a : b;
      other.stayBy(null);
      await other.shout('What the... forget this!', { wait: false });
      other.leave({ run: true }).catch(() => {});
      const tr = await T.opened;
      // the capsules they'd bought spill out of the shell
      const n = Math.max(4, Math.min(10, bought));
      for (let k = 0; k < n; k++) {
        try {
          const ss = E.series(), sid = ss.length ? pick(ss) : pick(SERIES).id;
          const roll = rollCapsule(sid, Math.random);
          const data = { series: sid, key: roll.key, finish: roll.finish, rarity: roll.rarity, ...(roll.variant ? { variant: roll.variant } : {}) };
          const v = new THREE.Vector3(rnd(-1.8, 1.8), rnd(2, 3.5), rnd(-1.8, 1.8));
          g.items.spawnCapsule(data, tr.at.clone().add(new THREE.Vector3(rnd(-0.3, 0.3), 0.9, rnd(-0.3, 0.3))), v);
        } catch { /* */ }
      }
      E.sfx('confetti', tr.at.clone().setY(1));
      await kid.say('Whoa! Can I... can I have one?', { gesture: 'cheer' });
      E.rep(2, 'stopped scalpers'); E.news('The capsules are back', 'They spilled all over the pavement. Pick them up');
      Ta.stop(); Tb.stop();
      await afterTrap(E, P, { officerChance: 0.5, line: 'We\'re going! Keep them! KEEP THEM!' });
      kid.leave().catch(() => {});
      return E.outcome('trapped a scalper');
    }
    Ta.stop(); Tb.stop();
    a.clearGesture(); b.clearGesture();
    if (i === 0) {
      const pay = Math.max(1200, bought * 200);
      E.give(pay);
      await kid.say('...Never mind.', { expr: 'sad' });
      E.rep(-2, 'let scalpers clear out a machine');
      await a.say('Pleasure doing business.');
      a.leave().catch(() => {}); b.leave().catch(() => {}); kid.leave().catch(() => {});
      return E.outcome('sold out to the scalpers');
    }
    if (i === 1) {
      await a.say('One?! ...Tch. Fine.', { expr: 'angry' });
      E.give(400);
      await kid.say('Thank you! My turn!', { gesture: 'cheer' });
      E.rep(1, 'one turn each');
      a.leave().catch(() => {}); b.leave().catch(() => {});
      await kid.leave();
      return E.outcome('one turn each');
    }
    await a.say(i === 2 ? 'Rude! We\'ll take our money somewhere else.' : 'Whatever. This machine\'s rubbish anyway.', { expr: 'angry' });
    a.leave().catch(() => {}); b.leave().catch(() => {});
    if (i === 2) { await kid.say('Thanks, mister!', { gesture: 'wave' }); E.rep(1, 'ran off scalpers'); }
    kid.leave().catch(() => {});
    return E.outcome(i === 2 ? 'told them to get lost' : 'ignored them');
  },
};

// ------------------------------------------------------------------ the Kurogane gang
const PUNKS = {
  id: 'jj_punks', area: 'any', weight: (g) => (hasStand(g) ? 1 : 0.4), cooldown: 72,
  when: (g, E) => E.hour >= 14 && E.hour < 22,
  info: { who: 'The Kurogane gang (two or three yankii, not Tetsu\'s lot)', when: 'Afternoon / evening', choices: ['Leave him alone.', 'Here, ¥500. Go.', '(walk away)', '(Stand) trap one'], result: 'They back off or take the money; trapped, the rest run' },
  async run(E) {
    const g = E.game;
    const shop = E.shopOpen && E.area?.id === 'lane' && Math.random() < 0.45;
    const n = Math.random() < 0.5 ? 2 : 3;
    const gang = [];
    for (let k = 0; k < n; k++) gang.push(await E.person({ preset: 'jj_punk', name: k === 0 ? 'the Kurogane boss' : 'a Kurogane punk', color: '#9ad880', ...(k ? { at: gang[0].pos.clone().setY(0) } : {}) }));
    const [boss] = gang;
    for (const p of gang.slice(1)) p.stayBy(boss, rnd(0.7, 1.0) * (Math.random() < 0.5 ? -1 : 1));
    let kid = null;
    if (shop) {
      await boss.walkTo(E.spot('shopFront') || E.player, { speed: 1.2, near: 0.8, timeout: 25 });
      gang.forEach((p, k) => { p.gesture(k === 0 ? 'arms_crossed' : 'pockets'); p.face('player'); });
      gang[1]?.cig();
      await boss.say('This is the Kurogane gang\'s spot now. Your customers can go round.');
    } else {
      kid = await E.person({ preset: 'kid', name: 'the kid', color: '#f0d070' });
      if (!(await kid.approach({ dist: 4.2, giveUp: 28 }))) return E.outcome('you walked off');
      kid.look(null);
      kid.gesture('cower');
      await boss.walkTo(kid.pos, { speed: 1.3, near: 1.0, timeout: 15 });
      boss.face(kid.pos);
      await boss.say('Pocket money. Hand it over, shrimp.');
      await kid.say('I-I don\'t have any...', { expr: 'sad' });
    }
    const Ts = gang.map((p) => trappable(E, p, 'punk', ['OI! Let me out of this thing!', 'What kind of Stand... I mean, WHAT IS THIS?!', 'The boss is gonna hear about this!']));
    if (hasStand(g) && !g.stand.held) E.news('The Kurogane gang', 'Call GACHA GARAGE?');
    let i = -1;
    if (!Ts.some((T) => T.trapped)) i = await E.ask(boss, ['Leave him alone.', 'Here, ¥500. Go.', 'Not my business.'].map((t, k) => (shop && k === 0 ? 'Move along, lads.' : t)), { time: 10 });
    if (!Ts.some((T) => T.trapped) && hasStand(g) && i < 0) await E.until(() => Ts.some((T) => T.trapped), 6);
    const trapped = Ts.findIndex((T) => T.trapped);
    if (trapped >= 0) {
      const P = gang[trapped];
      for (const [k, p] of gang.entries()) if (k !== trapped) { p.stayBy(null); p.clearGesture(); }
      const rest = gang.filter((_, k) => k !== trapped);
      if (rest[0]) await rest[0].shout('What the... RUN!', { wait: false });
      for (const p of rest) p.leave({ run: true }).catch(() => {});
      await Ts[trapped].opened;
      if (kid?.alive) { await kid.say('Th-thank you! That was SO cool!', { gesture: 'cheer' }); }
      E.rep(2, 'saw off the Kurogane gang');
      for (const T of Ts) T.stop();
      await afterTrap(E, P, { officerChance: 0.5, line: 'This isn\'t over! ...It\'s a bit over.' });
      kid?.leave().catch(() => {});
      return E.outcome('trapped a punk');
    }
    for (const T of Ts) T.stop();
    for (const p of gang) p.clearGesture();
    if (i === 0) {
      if (Math.random() < 0.6) { await boss.say('Tch. Whatever. Let\'s go.', { expr: 'angry' }); E.rep(1, 'stood up to the Kurogane gang'); }
      else { await boss.say('Big talk. ...We were leaving anyway.'); }
      if (kid?.alive) await kid.say('Thanks...', { gesture: 'bow' });
    } else if (i === 1) {
      if (E.pay(500)) { await boss.say('Smart. See you around.'); E.rep(-1, 'paid off the Kurogane gang'); }
      else await boss.say('You don\'t even HAVE ¥500? Sad. Let\'s go.');
      if (kid?.alive) await kid.say('...Thanks, I guess.');
    } else {
      if (kid?.alive) { await kid.say('...', { expr: 'sad' }); E.rep(-1, 'walked past a kid being shaken down'); }
      await boss.say('Heh.');
    }
    for (const p of gang) p.leave().catch(() => {});
    kid?.leave().catch(() => {});
    return E.outcome(['backed off', 'paid them', 'walked away'][i] || 'ignored');
  },
};

// ------------------------------------------------------------------ the night robber
const ROBBER = {
  id: 'jj_robber', area: 'lane', weight: (g) => (hasStand(g) ? 0.5 : 0.25), cooldown: 120,
  when: (g, E) => E.night && E.player.z < 9.5 && Math.abs(E.player.x) < 7,
  info: { who: 'A robber in a hood (rare, at night)', when: 'Night, by your shop', choices: ['Hand over the till', 'No.', 'HELP! THIEF!', '(Stand) trap him'], result: 'Lose the till / he runs / the officer takes him away' },
  async run(E) {
    const g = E.game;
    const r = await E.person({ preset: 'jj_robber', name: 'the man in the hood', color: '#b0b0b8' });
    await r.approach({ dist: 1.6, call: 'Hey. You. Shopkeeper.' });
    await r.say('The till. All of it. Quietly.', { gesture: 'point' });
    const T = trappable(E, r, 'robber', ['Hey! HEY!', 'What is this?! Let me out!', 'This is not a normal shop!']);
    if (hasStand(g)) try { g.jojo?.kana.spawn({ kind: 'go', at: r.h, n: 3, dur: 3 }); } catch { /* */ }
    let i = -1;
    if (!T.trapped) i = await E.ask(r, ['(Hand over the till)', 'No.', 'HELP! THIEF!'], { time: 9 });
    if (!T.trapped && hasStand(g) && i < 0) await E.until(() => T.trapped, 5);
    if (T.trapped) {
      await T.opened;
      E.rep(3, 'caught a robber at the shop');
      E.news('Robber caught at the Gacha Garage!', 'The whole lane will hear about this one');
      T.stop();
      await afterTrap(E, r, { officerChance: 1, line: 'I\'m going, I\'m going...' });
      return E.outcome('trapped the robber');
    }
    T.stop();
    if (i === 0 || i < 0) {
      const take = Math.min(E.cash, 5000);
      if (take > 0) g.spend?.(take, 'robbery');
      await r.say('Smart.', {});
      E.news('Robbed', `He took ${formatYen(take)} from the till`);
      await r.leave({ run: true });
      return E.outcome('robbed');
    }
    if (i === 1) {
      if (Math.random() < 0.5) { await r.say('...Tch. Not worth it.'); await r.leave(); return E.outcome('he backed off'); }
      const take = Math.min(E.cash, 2000);
      if (take > 0) g.spend?.(take, 'robbery');
      E.sfx('coinClink', r.pos.clone().setY(1));
      await r.say('I\'ll take that.', { gesture: 'swipe' });
      await r.leave({ run: true });
      return E.outcome('he grabbed some and ran');
    }
    await r.say('Shh! ...Forget it!', { expr: 'surprised' });
    E.rep(1, 'shouted a robber off');
    await r.leave({ run: true });
    return E.outcome('shouted him off');
  },
};

export const ENEMIES = [THIEF, SCALPERS, PUNKS, ROBBER];

export function registerEnemies(g) {
  if (g.encounters?.add) { for (const d of ENEMIES) if (!g.encounters.list?.().some?.((x) => x.id === d.id)) g.encounters.add(d); }
  else (g.pendingEncounters ||= []).push(...ENEMIES);
}
