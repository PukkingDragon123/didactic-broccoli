// Random encounters on the lane (1): strangers passing through. No imports on purpose: everything goes through the
// stage API (E, src/life/encounters/system.js), so tools/encounters-list.mjs can read these defs in plain Node.
const between = (h, a, b) => (a <= b ? h >= a && h < b : h >= a || h < b);
const sib = (E) => (E.game.state.avatar?.body === 'f' ? 'Onee-san' : 'Onii-san');

export const STREET = [
  // ------------------------------------------------------------------ a lost tourist
  {
    id: 'lost_tourist', area: 'lane', weight: 1.2, cooldown: 30,
    when: (g, E) => between(E.hour, 8, 19),
    info: { who: 'a tourist with a folded map', when: '08-19', choices: ['East through the underpass', 'Walk them to the underpass', 'Send them west (the wrong way)', 'No idea'], result: 'Right way: reputation, XP, sometimes a turn on your machines. Walked them: a custard pudding. Wrong way: they come back two days later, furious (follow-up). ' },
    async run(E) {
      const P = await E.person({ preset: 'tourist', name: 'the tourist', color: '#d8c8a0' });
      if (!await P.approach({ call: 'Ano... sumimasen!' })) return E.outcome('never reached you');
      const train = Math.min(21, Math.floor(E.hour) + 1);
      const i = await E.hail(P, `Sorry to bother you. The station? My train for Osaka is at ${train}:10 and this map is... not helping.`,
        ['East, through the underpass. Five minutes.', "I'll walk you as far as the underpass.", 'West. Past the river, keep going.', "Sorry, I'm not from round here."], { time: 12, gesture: 'shrug' });
      if (i === 0) {
        await P.say('Through the underpass, then straight. Thank you! Arigatou gozaimasu!', { gesture: 'bow' });
        E.rep(1, 'gave a tourist directions'); E.xp(10);
        if (E.shopOpen && E.chance(0.35)) { await P.say('Is that a capsule toy shop? One turn, for my daughter. The train can wait five minutes.'); P.toShop(); return E.outcome('directions; a quick turn first'); }
        await P.leave(); return E.outcome('gave directions');
      }
      if (i === 1) {
        await P.say('You would? You are very kind.', { gesture: 'bow' });
        const ok = await P.lead(E.spot('eastTunnel').setX(24.5), { callBack: ['This way? ...Hello?', 'Are you coming?'] });
        if (!ok) { await P.say('Oh... never mind. I can see the underpass from here. Thank you!'); await P.leave(); return E.outcome('walked off halfway'); }
        P.face('player');
        await P.say('Here, please. Custard pudding from the station shop. I bought two and I have no fridge on the train.', { gesture: 'show' });
        E.food('purin'); E.rep(1, 'walked a tourist to the station'); E.xp(15);
        await P.say('Sayonara!', { gesture: 'wave' });
        await P.leave(); return E.outcome('walked them to the underpass: a pudding');
      }
      if (i === 2) {
        await P.say('West? Past the river. Okay! Thank you!', { gesture: 'bow' });
        E.flag('tourist_misled', E.day);
        E.later('tourist_lost', { days: 2, data: { seed: P.h.spec.seed } });
        await P.walkTo(E.spot('westTunnel')).catch(() => {});
        return E.outcome('sent them the wrong way');
      }
      await P.say(i === 3 ? 'Ah... okay. I will ask at the corner shop.' : '...Sumimasen.', { gesture: 'sigh' });
      await P.leave(); return E.outcome(i === 3 ? 'no help' : 'ignored');
    },
  },
  {
    id: 'tourist_lost', area: 'lane', followUp: true, weight: 1, timeout: 200,
    info: { who: 'the tourist you sent the wrong way', when: 'two days after', choices: ['Apologise and pay the taxi (¥1,000)', 'Say it was the scenic route', 'Pretend not to remember'], result: 'Pay: no harm done. Otherwise: a complaint and the lane hears about it.' },
    async run(E, { data }) {
      const P = await E.person({ preset: 'tourist', seed: data?.seed, name: 'the tourist', color: '#d8c8a0' });
      if (!await P.approach({ call: 'YOU!' })) return E.outcome('missed you');
      P.expr('angry', 6);
      const r = await E.talk(P, async (t) => {
        await t.say('You! West, you said. Past the river. I walked for forty minutes. There is a shrine and a lot of ducks. There is no station.', { gesture: 'stomp' });
        await t.say('I missed my train. The next one was full. I stood all the way to Nagoya.');
        return t.choose(['I\'m so sorry. Let me pay for a taxi. (¥1,000)', 'Well, it is the scenic route...', 'Have we met?']);
      });
      if (r === 0 && E.pay(1000)) { await P.say('...Thank you. At least you are honest now.', { gesture: 'bow' }); E.flag('tourist_misled', null); await P.leave(); return E.outcome('apologised and paid'); }
      await P.say(r === 1 ? 'Scenic! I will tell everyone about this lane. Everyone.' : 'Have we met. HAVE WE MET.', { gesture: 'stomp' });
      E.rep(-2, 'sent a tourist the wrong way'); E.gossip('rude', { who: 'the tourist' });
      await P.leave(); return E.outcome('the tourist stormed off');
    },
  },

  // ------------------------------------------------------------------ the dropped wallet
  {
    id: 'dropped_wallet', area: 'lane', weight: 0.9, cooldown: 70,
    when: (g, E) => between(E.hour, 7, 22) && E.area.region?.(E.player) === 'lane',
    info: { who: 'a salaryman in a hurry', when: '07-22, on the lane', choices: ['Shout after him', 'Hand it in at the koban', 'Count the money (then keep it or not)', 'Leave it'], result: 'Shout: ¥1,000 reward. Koban: he comes to thank you (¥1,500). Kept the ¥12,000: he comes asking two days later.' },
    async run(E) {
      const P = await E.person({ preset: 'salaryman', name: 'the salaryman', minD: 9, maxD: 16 });
      // he hurries past you, phone-call face, and something drops out of his coat
      const pl = E.player, dir = P.pos.x < pl.x ? 1 : -1;
      const by = E.area.clamp(pl.clone().setX(pl.x + dir * 1.2).setZ(pl.z + (pl.z < 9.5 ? 1.1 : -1.1)));
      P.p.goSpeed = 1.75;
      await P.walkTo(by, { timeout: 30 });
      P.say('Late, late, late...', { wait: false });
      const at = P.pos.clone(); at.y = 0.02;
      const wallet = E.propAt('notebook_own', at, { rotY: Math.random() * 6 });
      wallet.scale.setScalar(0.55);
      E.sfx('drop');
      const away = E.spot(dir > 0 ? 'eastTunnel' : 'westTunnel');
      P.p.goSpeed = 1.75; P.p.path = E.route(P.pos.clone(), away); P.look(null);
      const i = await E.choose(wallet, ['Oi! You dropped something!', 'Hand it in at the koban', 'Count the money...', 'Leave it where it is'], { time: 9, prompt: 'He dropped his wallet' });
      wallet.visible = i === 3 || i < 0;
      if (i === 0 && P.alive && P.dist < 18) {
        P.p.path = []; P.face('player');
        await P.shout('Eh? ...My wallet!', { gesture: 'gasp' });
        await P.approach({ dist: 1.4, timeout: 25 });
        await P.say('My whole month is in there. Please, take this. No, I insist.', { gesture: 'bow' });
        E.give(1000); E.rep(1, 'returned a wallet'); E.xp(20);
        await P.leave({ run: true }); return E.outcome('shouted after him: ¥1,000 reward');
      }
      if (i === 0 || i === 1) {
        await E.me(i === 0 ? 'Gone. ...The koban, then.' : 'The koban by the station, then.');
        E.later('wallet_thanks', { days: 1.2, data: { seed: P.h.spec.seed } });
        await P.leave(); return E.outcome('handed it in');
      }
      if (i === 2) {
        const j = await E.choose(wallet, ['Keep it (¥12,000)', 'Put it back. The koban.'], { time: 10, prompt: '¥12,000, a commuter pass and a photo of two little girls' });
        if (j === 0) {
          E.give(12000); E.flag('kept_wallet', E.day);
          E.later('wallet_search', { days: 2, data: { seed: P.h.spec.seed } });
          await P.leave(); return E.outcome('kept the money');
        }
        E.later('wallet_thanks', { days: 1.2, data: { seed: P.h.spec.seed } });
        await P.leave(); return E.outcome('handed it in after all');
      }
      await E.me('Not my business.');
      await P.leave(); return E.outcome('left it lying there');
    },
  },
  {
    id: 'wallet_thanks', area: 'lane', followUp: true, weight: 1,
    info: { who: 'the salaryman who lost his wallet', when: 'a day after you handed it in', choices: ['It was nothing', 'Accept the reward'], result: '¥1,500 and a box of senbei; reputation.' },
    async run(E, { data }) {
      const P = await E.person({ preset: 'salaryman', seed: data?.seed, name: 'the salaryman' });
      if (!await P.approach({ call: 'Ah! Excuse me!' })) return E.outcome('missed you');
      await E.talk(P, async (t) => {
        await t.say('The koban said the gacha shop handed in my wallet. Twelve thousand yen, my commuter pass... my daughters\' photo.', { gesture: 'bow' });
        await t.say('Ten percent is the custom. Please. My wife would never forgive me otherwise.');
        const i = await t.choose(['Really, it was nothing.', 'Thank you. I\'ll take it.']);
        await t.say(i === 0 ? 'Then at least take this. And the senbei. My wife bakes them, so... be careful with your teeth.' : 'And the senbei. My wife bakes them, so... be careful with your teeth.');
      });
      E.give(1500); E.rep(1, 'handed in a wallet'); E.xp(15);
      await P.leave(); return E.outcome('thanked: ¥1,500');
    },
  },
  {
    id: 'wallet_search', area: 'lane', followUp: true, weight: 1,
    info: { who: 'the salaryman who lost his wallet', when: 'two days after you kept it', choices: ['Confess and give it back (¥12,000)', 'Say you saw nothing'], result: 'Confess: he forgives you. Deny: someone saw; a complaint and gossip.' },
    async run(E, { data }) {
      const P = await E.person({ preset: 'salaryman', seed: data?.seed, name: 'the salaryman' });
      P.expr('sad', 8);
      if (!await P.approach({ call: 'Excuse me...' })) return E.outcome('missed you');
      const r = await E.talk(P, async (t) => {
        await t.say('Sorry to bother you. I lost my wallet on this lane on Tuesday. Brown leather, a photo of two little girls.', { gesture: 'shrug' });
        await t.say('Rent is on Friday. I\'m asking at every door.');
        return t.choose(['...I have it. I\'m sorry. Here. (¥12,000)', 'Sorry, I didn\'t see anything.'], { time: 10 });
      });
      if (r === 0 && E.pay(12000)) {
        await P.say('...Thank you. Everybody makes one mistake. I won\'t tell anyone.', { gesture: 'bow' });
        E.flag('kept_wallet', null); await P.leave(); return E.outcome('confessed');
      }
      await P.say('I see. Thank you anyway.', { gesture: 'sigh' });
      if (E.chance(0.45)) { E.rep(-2, 'kept a wallet'); E.gossip('rude', { what: 'Mrs. Mikawa saw the gacha kid pick up a wallet' }); }
      await P.leave(); return E.outcome('denied it');
    },
  },

  // ------------------------------------------------------------------ the encyclopaedia salesman
  {
    id: 'encyclopedia', area: 'lane', weight: 0.8, cooldown: 120,
    when: (g, E) => !E.weekend && between(E.hour, 10, 17),
    info: { who: 'a door-to-door encyclopaedia salesman', when: 'weekdays 10-17', choices: ['How much?', 'The sample volume (¥1,500)', 'Send him to Mrs. Ota', 'Not interested'], result: 'Sample: he comes back a week later with volume 2. Mrs. Ota: she is cross with you.' },
    async run(E) {
      const P = await E.person({ preset: 'salaryman', name: 'the salesman' });
      if (!await P.approach({ call: 'Good afternoon! One moment of your time!' })) return E.outcome('missed you');
      const r = await E.talk(P, async (t) => {
        await t.say('Moriya Publishing! Do you have children? Nephews? Plans?', { gesture: 'talk' });
        await t.say('The Children\'s World Encyclopaedia. Twenty-four volumes, cloth bound, colour plates of every bird in Japan.', { gesture: 'explain' });
        for (let k = 0; k < 3; k++) {
          const i = await t.choose(['How much?', 'Just the sample volume. (¥1,500)', 'Try Mrs. Ota, the landlady. She loves books.', 'I\'m not interested, sorry.']);
          if (i === 0) { await t.say('Only ¥2,000 a month! Two years and your shelf is complete. The gold edges alone...'); continue; }
          return i;
        }
        return 3;
      });
      if (r === 1 && E.pay(1500)) {
        await P.say('Volume One, Aardvark to Armada! You won\'t regret it. I\'ll call again with Volume Two.', { gesture: 'bow' });
        E.mem.volumes = (E.mem.volumes || 0) + 1; E.later('salesman_again', { days: 7, data: { seed: P.h.spec.seed } }); E.xp(10);
        await P.leave(); return E.outcome('bought the sample volume');
      }
      if (r === 2) {
        await P.say('The landlady! Landladies always have nephews. Thank you!', { gesture: 'bow' });
        E.rel('ota', -1); E.gossip('prank', { who: 'the gacha kid', what: 'sent a salesman to Mrs. Ota' });
        await P.walkTo({ x: 14.1, z: 6.0 }).catch(() => {});
        return E.outcome('sent him to Mrs. Ota');
      }
      await P.say('I\'ll leave you my card. If any children arrive...', { gesture: 'bow' });
      await P.leave(); return E.outcome('turned him away');
    },
  },
  {
    id: 'salesman_again', area: 'lane', followUp: true, weight: 1,
    info: { who: 'the encyclopaedia salesman', when: 'a week after the sample', choices: ['Volume Two (¥1,500)', 'Please stop coming'], result: 'Money for books, or he bows out for good.' },
    async run(E, { data }) {
      const P = await E.person({ preset: 'salaryman', seed: data?.seed, name: 'the salesman' });
      if (!await P.approach({ call: 'Hello again!' })) return E.outcome('missed you');
      const n = (E.mem.volumes || 1) + 1;
      const i = await E.hail(P, `Volume ${n}! Armadillo to Bamboo. The armadillo has a full-page plate.`, [`Fine. Volume ${n}. (¥1,500)`, 'Please don\'t come again.'], { time: 10, gesture: 'show' });
      if (i === 0 && E.pay(1500)) { E.mem.volumes = n; if (n < 4) E.later('salesman_again', { days: 7, data }); await P.say('See you next week!', { gesture: 'bow' }); await P.leave(); return E.outcome('bought volume ' + n); }
      await P.say('Understood. Thank you for your custom.', { gesture: 'bow' });
      await P.leave(); return E.outcome('told him to stop');
    },
  },

  // ------------------------------------------------------------------ a pickpocket in the evening crowd
  {
    id: 'pickpocket', area: 'lane', weight: (g, E) => 0.5 + Math.min(1, (g.pedestrians?.list?.length || 0) / 8), cooldown: 96,
    when: (g, E) => between(E.hour, 16.5, 20.5) && E.cash >= 1500 && E.area.region?.(E.player) === 'lane',
    info: { who: 'a man in a cap', when: '16:30-20:30 on the lane, with ¥1,500+ on you', choices: ['Grab his arm! (2.5 s)', 'Check your pocket', '(Let it go)'], result: 'Grab in time: you keep it, XP, the lane hears. Otherwise you lose up to ¥3,000. Warned by the fortune teller: you catch him.' },
    async run(E) {
      const P = await E.person({ preset: 'delivery', name: 'the man in the cap', minD: 8, maxD: 14 });
      P.look(null);
      P.p.goSpeed = 1.6;
      // straight at you, a bump, an apology, gone
      const ok = await P.approach({ dist: 0.55, timeout: 30, speed: 1.6 });
      if (!ok) return E.outcome('never came near');
      E.sfx('bump'); E.game.player.shake = Math.max(E.game.player.shake || 0, 0.35);
      P.say('Ah, sorry, sorry!', { wait: false });
      const L = Math.min(3000, Math.max(500, Math.round(E.cash * 0.15 / 100) * 100));
      const dir = P.pos.x < E.player.x ? -1 : 1;
      P.p.path = E.route(P.pos.clone(), E.spot(dir < 0 ? 'westTunnel' : 'eastTunnel')); P.p.goSpeed = 1.9;
      const warned = E.flag('fortune_pockets');
      const i = warned ? 0 : await E.choose(P, ['Grab his arm!', 'Check your pocket', '(Let it go)'], { time: 2.5, prompt: 'Your back pocket feels light' });
      if (i === 0 && P.dist < 4.5) {
        P.p.path = []; P.face('player');
        if (warned) { E.flag('fortune_pockets', null); await E.me('The fortune teller was right...!'); }
        await P.shout('Okay! Okay! Here, take it!', { gesture: 'cower' });
        E.rep(1, 'caught a pickpocket'); E.xp(25); E.gossip('kind', { what: 'the gacha kid caught a pickpocket' });
        await P.leave({ run: true }); return E.outcome('caught him');
      }
      E.pay(L);
      await E.me(i === 1 ? `My money...! ¥${L.toLocaleString()} gone.` : `...Wait. Where's my ¥${L.toLocaleString()}?`);
      await P.leave({ run: true }); return E.outcome('lost ' + L);
    },
  },

  // ------------------------------------------------------------------ "got a light?"
  {
    id: 'got_a_light', area: 'lane', weight: 1, cooldown: 36,
    when: (g, E) => between(E.hour, 18.5, 1),
    info: { who: 'a site worker with an unlit cigarette', when: '18:30-01:00', choices: ['Light it with the shop matches', "Sorry, I don't smoke", "Those'll kill you"], result: 'Light it: he gives you a can of coffee and nods to you from then on.' },
    async run(E) {
      const P = await E.person({ preset: E.chance(0.6) ? 'construction' : 'salaryman', name: 'the smoker' });
      const cig = P.cig({ lit: false });
      if (!await P.approach({ call: 'Oi, sorry...' })) return E.outcome('missed you');
      const i = await E.hail(P, 'Got a light? Twelve hours on the site and my lighter dies at the end of it.', ['Here. Shop matches.', 'Sorry, I don\'t smoke.', 'Those\'ll kill you, you know.'], { time: 10, gesture: 'shrug' });
      if (i === 0) {
        P.light(cig);
        await E.wait(1.6);
        await P.say('Haaa... Arigatou. Here, I got two out of the machine by mistake.', { gesture: 'show' });
        E.food('vd_morning'); E.flag('light_friend', E.day); E.xp(8);
        await E.wait(1.5);
        await P.leave(); return E.outcome('lit it: a can of coffee');
      }
      await P.say(i === 2 ? 'Ha! So will this job.' : 'Ah. Never mind, I\'ll try the corner.', { gesture: i === 2 ? 'laugh' : 'nod' });
      await P.leave(); return E.outcome(i === 2 ? 'lectured him' : 'no light');
    },
  },

  // ------------------------------------------------------------------ the broadcasting fee man
  {
    id: 'fee_collector', area: 'lane', weight: 0.7, cooldown: 300,
    when: (g, E) => !E.weekend && between(E.hour, 10, 18),
    info: { who: 'the broadcasting reception fee collector', when: 'weekdays 10-18', choices: ['Only a radio (no licence since 1968)', 'Pay six months (¥2,650)', 'No television here'], result: 'Pay, or he comes back in ten days because he heard the shop radio.' },
    async run(E) {
      const P = await E.person({ preset: 'salaryman', name: 'the fee collector' });
      if (!await P.approach({ call: 'Excuse me, the gacha shop?' })) return E.outcome('missed you');
      const r = await E.talk(P, async (t) => {
        await t.say('Broadcasting reception fee. Is there a television set on the premises?', { gesture: 'talk' });
        for (let k = 0; k < 3; k++) {
          const i = await t.choose(['Just a radio. Does that count?', 'Yes. Six months, then. (¥2,650)', 'No television here.']);
          if (i === 0) { await t.say('Radio licences were abolished in 1968. So... a television?'); continue; }
          return i;
        }
        return 2;
      });
      if (r === 1 && E.pay(2650)) { await P.say('Thank you. Your receipt. Mind the stamp, the ink is wet.', { gesture: 'bow' }); E.flag('fee_paid', E.day); await P.leave(); return E.outcome('paid'); }
      await P.say('I\'ll note: no set. But if I hear one from the street...', { gesture: 'think' });
      if (E.chance(0.4)) E.later('fee_again', { days: 10, data: { seed: P.h.spec.seed } });
      await P.leave(); return E.outcome('no television');
    },
  },
  {
    id: 'fee_again', area: 'lane', followUp: true, weight: 1,
    info: { who: 'the fee collector, again', when: 'ten days later', choices: ['Pay (¥2,650)', "That's the radio"], result: 'Pay, or a grumble and gossip.' },
    async run(E, { data }) {
      const P = await E.person({ preset: 'salaryman', seed: data?.seed, name: 'the fee collector' });
      if (!await P.approach({ call: 'Excuse me. Again.' })) return E.outcome('missed you');
      const i = await E.hail(P, 'I heard a baseball game from your garage on Thursday. Giants against Hanshin. On a radio, was it?', ['Fine. Six months. (¥2,650)', 'It WAS the radio.'], { time: 10, gesture: 'arms_crossed' });
      if (i === 0 && E.pay(2650)) { await P.say('Thank you for your understanding.', { gesture: 'bow' }); await P.leave(); return E.outcome('paid in the end'); }
      await P.say('Hm. A radio with pictures, no doubt.', { gesture: 'sigh' });
      E.gossip('rude', { what: 'the fee man is after the gacha shop' });
      await P.leave(); return E.outcome('held out');
    },
  },

  // ------------------------------------------------------------------ a parcel for the wrong house
  {
    id: 'parcel_mixup', area: 'lane', weight: 0.8, cooldown: 72,
    when: (g, E) => between(E.hour, 9, 18) && E.area.region?.(E.player) === 'lane',
    info: { who: 'a courier with a box of mikan for the Suzukis', when: '09-18', choices: ['Point him to the Suzukis', 'Sign and take it over yourself', 'Sign and keep it'], result: 'Taken over: Mr. Suzuki likes you better. Kept: a box of mikan you can\'t explain, and Mr. Suzuki hears about it.' },
    async run(E) {
      const P = await E.person({ preset: 'delivery', name: 'the courier' });
      P.hold('box_cardboard', { at: [0.02, -0.05, 0.12] }).scale.setScalar(0.5);
      P.gesture('carry');
      if (!await P.approach({ call: 'Delivery!' })) return E.outcome('missed you');
      const i = await E.hail(P, 'Kamiyama 2-14, Suzuki? Mikan from his brother in Ehime. None of these houses have numbers.', ['The Suzukis are by the carport. The prefab with the little blue car.', 'Leave it with me. I\'ll sign and take it over.', 'That\'s me. Where do I sign?'], { time: 12 });
      if (i === 1) { await P.say('That\'s a help. My van is double-parked by the underpass.', { gesture: 'bow' }); E.rel('suzuki', 2); E.xp(8); await P.leave(); await E.me('(Mr. Suzuki bowed three times and told me his brother grows them himself.)'); return E.outcome('took it over'); }
      if (i === 2) { await P.say('Sign here. Thank you!', { gesture: 'bow' }); E.rel('suzuki', -2); E.gossip('rude', { what: 'Mr. Suzuki\'s mikan went to the gacha shop' }); await P.leave(); return E.outcome('kept the mikan'); }
      await P.say(i === 0 ? 'The prefab. Got it, thanks.' : '...I\'ll find it myself.', { gesture: 'nod' });
      await P.walkTo({ x: 6.65, z: 6.0 }).catch(() => {});
      return E.outcome('pointed him over');
    },
  },

  // ------------------------------------------------------------------ the contact lens
  {
    id: 'contact_lens', area: 'lane', weight: 0.6, cooldown: 120,
    when: (g, E) => between(E.hour, 8, 19),
    info: { who: 'an office worker on her knees', when: '08-19', choices: ['Freeze and help look', 'Step back carefully', 'Keep walking'], result: 'Help: often found (a fruit candy and thanks). Walk on: crunch. Pay towards it (¥3,000) or a complaint.' },
    async run(E) {
      const P = await E.person({ preset: 'office_lady', name: 'the woman', near: 4.2 });
      P.gesture('reach_low');
      await E.wait(0.3);
      const i = await E.hail(P, 'Don\'t move! Please! I dropped my contact lens. Hard lens. Thirty thousand yen!', ['(Freeze) I\'ll help you look.', '(Step back very carefully)', '(Keep walking)'], { time: 6, style: 'shout', gesture: 'gasp' });
      if (i === 0) {
        P.gesture('reach_low'); await E.me('(Down on the tarmac, very still) ...'); await E.wait(2.5);
        if (E.chance(0.6)) { await P.say('There! On your shoe! Oh, thank goodness.', { gesture: 'cheer' }); E.food('candy'); E.rep(1, 'found a contact lens'); await P.say('Please, a candy. It\'s all I have.', { gesture: 'bow' }); await P.leave(); return E.outcome('found it'); }
        await P.say('...It\'s gone. Glasses tomorrow. I look like my father in glasses.', { gesture: 'sigh' }); await P.leave(); return E.outcome('never found');
      }
      if (i === 1) { await E.wait(1.5); await P.say('Found it! Thank you for not stepping on it.', { gesture: 'bow' }); await P.leave(); return E.outcome('stepped back'); }
      E.sfx('crunch');
      const j = await E.hail(P, '...Was that... crunch?', ['I\'m so sorry. Let me pay towards it. (¥3,000)', 'You shouldn\'t drop them in the street.'], { time: 8, gesture: 'gasp' });
      if (j === 0 && E.pay(3000)) { await P.say('...Thank you. It\'s not your fault. Mostly.', { gesture: 'sigh' }); await P.leave(); return E.outcome('paid for the lens'); }
      P.expr('angry', 4); await P.say('Unbelievable.', { gesture: 'stomp' }); E.rep(-2, 'stepped on a contact lens'); await P.leave(); return E.outcome('crushed it');
    },
  },

  // ------------------------------------------------------------------ the red feather appeal
  {
    id: 'red_feather', area: 'lane', weight: 1.1, cooldown: 120,
    when: (g, E) => (E.month >= 10 || E.month <= 1) && between(E.hour, 10, 17),
    info: { who: 'two students collecting for the Red Feather appeal', when: 'October-January, 10-17', choices: ['¥100', '¥1,000', 'I gave at the station'], result: 'Reputation with the neighbours (¥1,000: more).' },
    async run(E) {
      const A = await E.person({ preset: 'schoolgirl', name: 'the student' });
      const B = await E.person({ preset: 'schoolboy', name: 'the other student', at: A.pos.clone().setX(A.pos.x + 0.7) });
      A.hold('donation_box', { at: [0, -0.02, 0.16] }).scale.setScalar(0.6);
      B.stayBy(A, 0.75);
      if (!await A.approach({ call: 'Red Feather appeal!' })) return E.outcome('missed you');
      const i = await E.hail(A, 'The Community Chest, for the old people\'s home and the nursery. Any amount helps!', ['Here, ¥100.', 'Here, ¥1,000.', 'I gave at the station this morning.'], { time: 10, gesture: 'show' });
      if (i === 0 || i === 1) {
        const n = i === 0 ? 100 : 1000;
        if (E.pay(n)) { await A.say('Thank you very much!', { gesture: 'bow' }); B.say(n > 100 ? 'Sugoi... a thousand!' : 'Arigatou gozaimasu!', { gesture: 'bow', wait: false }); E.rep(n > 100 ? 2 : 1, 'gave to the Red Feather'); await A.leave(); return E.outcome('gave ' + n); }
      }
      await A.say('Oh! Then thank you anyway!', { gesture: 'bow' });
      await A.leave(); return E.outcome('passed');
    },
  },
];
