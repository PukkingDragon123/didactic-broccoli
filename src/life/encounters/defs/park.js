// Random encounters (4): the park behind the A2 passage, and the lane at night. No imports: only the stage API (E).
const between = (h, a, b) => (a <= b ? h >= a && h < b : h >= a || h < b);
const inPark = (E) => { const r = E.area.region?.(E.player); return r === 'park' || r === 'plaza' || r === 'back'; };

// tsume-shogi problems from the evening paper: [the problem, the three answers, the right one, his reply]
const TSUME = [
  ['Black to mate in one. Their king\'s on 1-1, my gold is in hand, the rook is on 1-9. Where does the gold go?', ['Gold drop on 1-2', 'Gold drop on 2-2', 'Rook up to 1-2'], 1, 'Two-two! The rook guards the file, the gold covers everything else. Ha!'],
  ['Mate in one. King on 5-1, a silver on 4-3, a gold in hand. Where?', ['Gold drop on 5-2', 'Silver to 4-2', 'Gold drop on 6-1'], 0, 'Head-on gold! The silver covers it. Atama-kin, they call it. Oldest mate there is.'],
  ['This one\'s tricky. King on 9-1, my lance on 9-9, a knight in hand. Mate in one?', ['Knight drop on 8-3', 'Lance to 9-2', 'Knight drop on 7-3'], 0, 'The knight on 8-3! It jumps, nothing can block a jump. The lance seals the file.'],
];

export const PARK = [
  // ------------------------------------------------------------------ an old man with the evening paper's shogi problem
  {
    id: 'tsume_shogi', area: 'lane', weight: (g, E) => (inPark(E) ? 2 : 0.3), cooldown: 48,
    when: (g, E) => between(E.hour, 10, 18),
    info: { who: 'an old man with the paper folded to the shogi problem', when: '10-18 (mostly the park)', choices: ['Bet ¥100 and answer (three answers, one right)', 'Just answer', 'I don\'t play shogi'], result: 'Right with the bet: +¥100. Wrong: -¥100. He keeps count of your record and the problems get harder.' },
    async run(E) {
      const P = await E.person({ preset: 'grandpa', name: 'the old man with the paper', color: '#b8c0a0' });
      P.hold('newspaper_stack', { at: [0.02, -0.04, 0.06], scale: 0.16 });
      if (!await P.approach({ call: 'You! Young eyes. Over here.' })) return E.outcome('missed you');
      const n = (E.mem.won || 0) + (E.mem.lost || 0);
      const [q, opts, right, reply] = TSUME[n % TSUME.length];
      const i = await E.hail(P, 'The evening paper\'s problem. My wife\'s done it already and she won\'t tell me. ¥100 on it, like the old days?', ['You\'re on. ¥100.', 'Just for fun.', 'I don\'t play shogi.'], { time: 10, gesture: 'show' });
      if (i < 0 || i === 2) { await P.say(i === 2 ? 'Don\'t play shogi! What do they teach you now?' : '...Hm.', { gesture: 'sigh' }); await P.leave(); return E.outcome('no shogi'); }
      const bet = i === 0 && E.cash >= 100;
      await P.say(q, { gesture: 'think', dur: 5 });
      const j = await E.ask(P, opts, { time: 18 });
      if (j === right) {
        await P.say(reply, { gesture: 'laugh' });
        if (bet) E.give(100);
        E.mem.won = (E.mem.won || 0) + 1; E.xp(8);
        await P.say(`That's ${E.mem.won} to you. Same time next week, I'll bring a harder one.`, { gesture: 'nod' });
      } else {
        await P.say(j < 0 ? 'Too slow! The clock runs out in shogi too.' : `No, no. ${opts[right]}. Think about what can block it.`, { gesture: 'arms_crossed' });
        if (bet) E.pay(100);
        E.mem.lost = (E.mem.lost || 0) + 1;
      }
      await P.leave(); return E.outcome(j === right ? 'solved it' : 'got it wrong');
    },
  },

  // ------------------------------------------------------------------ the kendama kid
  {
    id: 'kendama_bet', area: 'lane', weight: (g, E) => (inPark(E) ? 2 : 0.6), cooldown: 40,
    when: (g, E) => between(E.hour, 14, 18.5) || (E.weekend && between(E.hour, 10, 18.5)),
    info: { who: 'a kid with a kendama', when: 'after school, weekends', choices: ['Bet ¥100 he can\'t', 'Count for him', 'Not now'], result: 'He makes it four times in ten (¥100 either way). Counting: he gets a bit better each time you meet.' },
    async run(E) {
      const P = await E.person({ preset: 'kid', name: 'the kendama kid', color: '#f0d080' });
      P.hold('kendama', { at: [0.0, -0.05, 0.03] });
      if (!await P.approach({ dist: 1.6, call: 'Watch this! Watch!' })) return E.outcome('missed you');
      const best = 20 + (E.mem.practice || 0) * 5;
      const i = await E.hail(P, `Moshikame. Ball up, cup, ball up, other cup. My record's ${best}. Bet you a hundred yen I do thirty.`, ['You\'re on. ¥100 says you can\'t.', 'I\'ll count for you.', 'Not now.'], { time: 10, gesture: 'show' });
      if (i !== 0 && i !== 1) { await P.say('Your loss.', { gesture: 'shrug' }); await P.leave(); return E.outcome('not now'); }
      P.gesture('twist');
      const made = E.chance(Math.min(0.75, 0.4 + (E.mem.practice || 0) * 0.06));
      for (const k of made ? ['Ten...', 'Twenty...', 'Twenty-nine... THIRTY!'] : ['Ten...', 'Eighteen... nineteen...']) { await P.say(k, { dur: 1.6 }); E.sfx('capsuleHit', P.pos.clone().setY(1.1), 0.25); await E.wait(0.5); }
      if (!made) await P.say('AAAH! The string! It was the string!', { gesture: 'stomp' });
      if (i === 0) { if (made) E.pay(100); else E.give(100); }
      E.mem.practice = (E.mem.practice || 0) + 1;
      await P.say(made ? (i === 0 ? 'Pay up! I\'m buying a ramune.' : 'Did you see? DID YOU SEE?') : 'Again tomorrow. I\'m practising tonight.', { gesture: made ? 'cheer' : 'sigh' });
      await P.leave({ run: true }); return E.outcome(made ? 'he made thirty' : 'the string broke his run');
    },
  },

  // ------------------------------------------------------------------ hiding from a love letter
  {
    id: 'hiding_girl', area: 'lane', weight: (g, E) => (inPark(E) ? 1.5 : 0.8), cooldown: 96,
    when: (g, E) => between(E.hour, 15, 18.5) && !E.weekend,
    info: { who: 'a schoolgirl hiding behind you, a schoolboy with a letter', when: 'weekdays 15-18:30', choices: ['"She went that way."', '"She\'s right here."', 'Stay out of it'], result: 'Covered for her: she thanks you; told on her: she glares, he gets to give his letter (and they come by the shop together a week later).' },
    async run(E) {
      const G = await E.person({ preset: 'schoolgirl', name: 'the schoolgirl', color: '#f0a0b0', minD: 7, maxD: 13 });
      G.p.goSpeed = 2.2;
      if (!await G.approach({ dist: 0.9, timeout: 30 })) return E.outcome('missed you');
      await G.say('Hide me! Please! Just stand there!', { style: 'shout', gesture: 'cower' });
      const B = await E.person({ preset: 'schoolboy', name: 'the schoolboy', color: '#a0c0f0' });
      B.hold('notebook_own', { at: [0.02, -0.05, 0.05], scale: 0.5 });
      if (!await B.approach({ dist: 1.9, call: 'Sakura! Wait!' })) return E.outcome('he never came');
      const i = await E.hail(B, 'Excuse me, did a girl run past? Long hair, Third Middle School uniform? I have to give her something. It\'s important.', ['She went that way. Towards the station.', 'She\'s... right here, actually.', '(Stay out of it)'], { time: 10, gesture: 'show' });
      if (i === 0) {
        await B.say('The station! Thank you!', { gesture: 'bow' });
        B.leave({ run: true }).catch(() => {});
        await E.wait(2.5);
        await G.say('...Thank you. He\'s nice, he\'s just... he writes POEMS.', { gesture: 'bow' });
        await G.leave(); return E.outcome('covered for her');
      }
      if (i === 1) {
        G.expr('angry', 4); await G.say('TRAITOR.', { style: 'shout' });
        await B.say('Sakura... I wrote this. You don\'t have to read it now.', { gesture: 'show' });
        await G.say('...Fine. I\'ll read it. At HOME.', { gesture: 'arms_crossed' });
        G.stayBy(B, 0.7); E.later('letter_pair', { days: 7, data: { g: G.h.spec.seed, b: B.h.spec.seed } });
        await B.leave(); return E.outcome('gave her away');
      }
      await B.say('...Never mind. Sakura! SAKURA!', { gesture: 'shout' });
      await B.leave(); await G.leave(); return E.outcome('stayed out of it');
    },
  },
  {
    id: 'letter_pair', area: 'lane', followUp: true, weight: 1,
    when: (g, E) => between(E.hour, 14, 19),
    info: { who: 'the schoolgirl and the poet, together', when: 'a week after you gave her away', choices: ['(they come by)'], result: 'Two customers and a "thank you", grudging.' },
    async run(E, { data }) {
      const G = await E.person({ preset: 'schoolgirl', seed: data?.g, name: 'the schoolgirl', color: '#f0a0b0' });
      const B = await E.person({ preset: 'schoolboy', seed: data?.b, name: 'the schoolboy', at: G.pos.clone().setX(G.pos.x + 0.7) });
      B.stayBy(G, 0.7);
      if (!await G.approach({ call: '...You.' })) return E.outcome('missed you');
      await G.say('I read it. The poem. It was about a capsule toy. ...It was quite good.', { gesture: 'arms_crossed' });
      await B.say('We came to turn one each. Matching.', { gesture: 'nod' });
      E.xp(10);
      if (E.shopOpen) { G.toShop(); B.stayBy(null); B.toShop(); return E.outcome('the pair came to the shop'); }
      await G.leave(); return E.outcome('they came by together');
    },
  },

  // ------------------------------------------------------------------ morning radio exercises
  {
    id: 'radio_exercise', area: 'lane', weight: (g, E) => (inPark(E) ? 4 : 0.6), cooldown: 48,
    when: (g, E) => between(E.hour, 6.25, 7.2),
    info: { who: 'two old men on their way to radio exercises in the park', when: '06:15-07:12', choices: ['Join in', 'Maybe tomorrow'], result: 'Joined: you stretch with them (XP, and they like the shop better; in summer a stamp on the card).' },
    async run(E) {
      const A = await E.person({ preset: 'grandpa', name: 'the old man in a vest', color: '#c0c8b0' });
      const B = await E.person({ preset: 'grandpa', name: 'his friend', at: A.pos.clone().setX(A.pos.x + 0.8) });
      B.stayBy(A, 0.8);
      if (!await A.approach({ call: 'Good morning!' })) return E.outcome('missed you');
      const i = await E.hail(A, 'Radio exercises, six-thirty sharp, every morning since 1951. Young people lie in bed now. Join us! Arms up!', ['Arms up. I\'m in.', 'Maybe tomorrow.'], { time: 10, gesture: 'stretch' });
      if (i === 0) {
        for (const [t, g2] of [['One, two, three, four...', 'stretch'], ['Arms forward, and swing!', 'stretch'], ['Deep breath... and out.', 'yawn']]) { A.gesture(g2); B.gesture(g2); await A.say(t, { dur: 2.6 }); }
        await B.say('Not bad! Your grandfather never came. Said it was "for people with nothing to do".', { gesture: 'laugh' });
        E.xp(8); E.rep(1, 'did radio exercises with the old men');
        await A.leave(); return E.outcome('did the exercises');
      }
      await A.say('Tomorrow! We\'ll be here. We\'re always here.', { gesture: 'wave' });
      await A.leave(); return E.outcome('maybe tomorrow');
    },
  },

  // ------------------------------------------------------------------ a marble rolling away from a game
  {
    id: 'lost_marble', area: 'lane', weight: (g, E) => (inPark(E) ? 1.6 : 0.4), cooldown: 36,
    when: (g, E) => between(E.hour, 14, 18.5),
    info: { who: 'a kid whose best marble got away from the game', when: '14-18:30', choices: ['Flick it back', 'Hand it back', 'Pocket it (a joke)'], result: 'Flicked: a good shot gets a cheer. The joke: he chases you down and you hand it over.' },
    async run(E) {
      const K = await E.person({ preset: 'kid', name: 'the kid', color: '#f0c060', minD: 10, maxD: 16 });
      const pl = E.player.clone(), at = K.pos.clone().lerp(pl, 0.85);
      const ball = E.propAt('marble_m', { x: at.x, y: 0.0, z: at.z }); ball.scale.setScalar(1.4);
      E.sfx('capsuleHit', at, 0.3);
      await K.say('My blue one! The blue marble! Don\'t let it go in the drain!', { style: 'shout', gesture: 'wave' });
      const i = await E.choose(K, ['(Flick it back to him)', '(Pick it up and hand it back)', '(Pocket it, as a joke)'], { time: 10 });
      ball.removeFromParent();
      if (i === 0) { await K.say(E.chance(0.6) ? 'Straight to me! You\'ve played before.' : 'Waaah, under the bench!', { gesture: 'cheer' }); await K.leave({ run: true }); return E.outcome('flicked it back'); }
      if (i === 1) { await K.approach({ dist: 1.2, timeout: 20 }); await K.say('Thanks! It\'s a winner, this one. Eleven wins.', { gesture: 'show' }); await K.leave({ run: true }); return E.outcome('handed it back'); }
      if (i === 2) {
        await K.approach({ dist: 1.2, timeout: 20 });
        await K.say('HEY! Give it back! That\'s my winner!', { gesture: 'stomp' });
        await E.me('Okay, okay. Here.');
        await K.say('...Hmph. Thanks.', { gesture: 'arms_crossed' });
        await K.leave({ run: true }); return E.outcome('pocketed it, as a joke');
      }
      await K.walkTo(at, { timeout: 25 }).catch(() => {});
      await K.leave({ run: true }); return E.outcome('he fetched it himself');
    },
  },

  // ------------------------------------------------------------------ night: the drunk salaryman
  {
    id: 'drunk_salaryman', area: 'lane', weight: 1.4, cooldown: 60,
    when: (g, E) => between(E.hour, 21, 1.5),
    info: { who: 'a very merry salaryman', when: '21:00-01:30', choices: ['Lend him ¥1,000 for a taxi', 'Walk him to the main road', 'Go home, uncle'], result: 'Lent: two days later he pays back ¥2,000, mortified (follow-up). Walked: he sings the whole way; the lane hears.' },
    async run(E) {
      const P = await E.person({ preset: 'salaryman', arch: 'tipsy', name: 'the salaryman', color: '#c8b080' });
      if (!await P.approach({ dist: 1.3, call: 'Heeey! Young friend!' })) return E.outcome('missed you');
      P.expr('happy', 10);
      const r = await E.talk(P, async (t) => {
        await t.say('My section chief... my section chief said I was the best in the department. Then he made me pay for everyone.', { gesture: 'talk' });
        await t.say('Taxi. I need a taxi. To Funabashi. I have... ninety yen. And a ticket for a bowling alley.', { gesture: 'shrug' });
        return t.choose(['Here, ¥1,000 for the taxi.', 'I\'ll walk you to the main road.', 'Go home, uncle.']);
      });
      if (r === 0 && E.pay(1000)) {
        await P.say('You are... a saint. My card. Fujii. Kansai Steel Pipe. I WILL pay you back.', { gesture: 'bow' });
        E.later('drunk_sober', { days: 2, data: { seed: P.h.spec.seed } });
        await P.leave(); return E.outcome('lent him ¥1,000');
      }
      if (r === 1) {
        await P.say('A friend! A friend at last! Kampai!', { gesture: 'cheer' });
        const ok = await P.lead(E.spot('eastTunnel').setX(25), { wait: 4, callBack: ['Where are you going, friend?'] });
        if (ok) { P.face('player'); await P.say('The main road! I can see it moving. Thank you, friend...', { gesture: 'bow' }); E.xp(10); E.gossip('kind', { what: 'the gacha kid walked a drunk to the main road' }); }
        await P.leave(); return E.outcome('walked him to the road');
      }
      await P.say('Uncle! I\'m thirty-four! ...Goodnight, then.', { gesture: 'wave' });
      await P.leave(); return E.outcome('sent him home');
    },
  },
  {
    id: 'drunk_sober', area: 'lane', followUp: true, weight: 1,
    when: (g, E) => between(E.hour, 8, 21),
    info: { who: 'Mr. Fujii, sober', when: 'two days after the loan', choices: ['(he pays it back)'], result: '¥2,000 back, and a lot of bowing.' },
    async run(E, { data }) {
      const P = await E.person({ preset: 'salaryman', seed: data?.seed, name: 'Mr. Fujii', color: '#c8b080' });
      if (!await P.approach({ call: 'Excuse me... I believe I owe you money.' })) return E.outcome('missed you');
      P.expr('sad', 6);
      await P.say('I found my own business card in my pocket with "GACHA - ¥1000 - SAINT" written on the back. In my handwriting.', { gesture: 'bow' });
      await P.say('Two thousand. Please. The interest is for whatever I said to you.', { gesture: 'show' });
      E.give(2000); E.xp(5);
      await P.leave(); return E.outcome('paid back double');
    },
  },

  // ------------------------------------------------------------------ night: the fortune teller
  {
    id: 'fortune_teller', area: 'lane', weight: 1, cooldown: 120,
    when: (g, E) => between(E.hour, 19, 23.5),
    info: { who: 'an old fortune teller with a paper lantern', when: '19:00-23:30', choices: ['Read my face (¥500)', 'What do you see, for free?', 'No thank you'], result: 'Paid: one of several readings, and they come true (a warning about your back pocket, a visitor with something sweet, a good week for secrets...).' },
    async run(E) {
      const P = await E.person({ preset: 'grandma', name: 'the fortune teller', color: '#b090d0' });
      P.hold('lantern_paper', { hand: 'L', at: [0.0, -0.05, 0.05], scale: 0.55 });
      if (!await P.approach({ dist: 1.6, call: 'You. Yes, you. Stop a moment.' })) return E.outcome('missed you');
      const i = await E.hail(P, 'You have a face with a lot of comings and goings in it. ¥500 and I\'ll tell you which are which.', ['Read my face. (¥500)', 'What do you see, for free?', 'No thank you.'], { time: 12, gesture: 'inspect' });
      if (i === 0 && E.pay(500)) {
        P.gesture('think');
        await E.wait(1.2);
        const k = E.flag('fortune_pockets') ? 1 + Math.floor(Math.random() * 2) : Math.floor(Math.random() * 3);
        if (k === 0) { E.flag('fortune_pockets', E.day); await P.say('Evenings. A crowd. Somebody bumps you. Keep a hand on your back pocket. Don\'t forget.', { dur: 5 }); }
        else if (k === 1) { E.later('fortune_sweet', { days: 1, data: {} }); await P.say('Someone is coming to you with something sweet in a paper bag. Tomorrow, maybe the day after. Be kind to them.', { dur: 5 }); }
        else { E.rep(1, 'the fortune teller spoke well of the shop'); await P.say('Your shop. I see children\'s hands, a lot of them, all reaching. A good week. Keep the coin trays full.', { dur: 5 }); }
        E.xp(5);
        await P.leave(); return E.outcome('fortune ' + ['pockets', 'something sweet', 'a good week'][k]);
      }
      if (i === 1) { await P.say('For free? I see someone who asks for things for free.', { gesture: 'laugh' }); await P.leave(); return E.outcome('free reading'); }
      await P.say('As you like. The lantern stays lit till midnight.', { gesture: 'bow' });
      await P.leave(); return E.outcome('no reading');
    },
  },
  {
    id: 'fortune_sweet', area: 'lane', followUp: true, weight: 1,
    when: (g, E) => between(E.hour, 9, 20),
    info: { who: 'Mrs. Kimura from next door with a paper bag', when: 'the day after the fortune', choices: ['(the fortune comes true)'], result: 'A melon bread, and the neighbour likes you better.' },
    async run(E) {
      const P = await E.person({ preset: 'mom', seed: 22, name: 'Mrs. Kimura', color: '#e8a070' });
      P.bag('R');
      const known = E.met('kimura');
      if (!await P.approach({ call: known ? 'Neighbour! Hello!' : 'Excuse me! Next door!' })) return E.outcome('missed you');
      if (!known) { await P.say('Kimura, from next door. The morning glories. We share a wall and we\'ve never properly said hello!', { gesture: 'bow' }); E.game.laneMemory?.meet('kimura'); }
      await P.say('The bakery by the station had a mistake batch, melon bread with too much sugar. Too much sugar! As if that\'s a mistake. Here.', { gesture: 'show' });
      E.food('melonpan'); E.rel('kimura', 1);
      await E.me('...Something sweet in a paper bag.');
      await P.leave(); return E.outcome('the fortune came true');
    },
  },

  // ------------------------------------------------------------------ winter nights: the fire watch
  {
    id: 'fire_watch', area: 'lane', weight: 2, cooldown: 72,
    when: (g, E) => (E.month >= 11 || E.month <= 2) && between(E.hour, 20, 22.5),
    info: { who: 'the neighbourhood fire watch with wooden clappers', when: 'November-February, 20:00-22:30', choices: ['Walk the round with them', 'Goodnight'], result: 'Walked: the neighbourhood association counts you in (reputation, XP).' },
    async run(E) {
      const A = await E.person({ preset: 'grandpa', name: 'the fire watch', color: '#e0a060' });
      const B = await E.person({ preset: 'grandma', name: 'his wife', at: A.pos.clone().setX(A.pos.x + 0.8) });
      B.stayBy(A, 0.8);
      B.hold('lantern_paper', { hand: 'L', at: [0.0, -0.05, 0.05], scale: 0.5 });
      if (!await A.approach({ call: 'Hi no yōjin! Mind your fires!' })) return E.outcome('missed you');
      A.gesture('clap'); E.sfx('thud', A.pos.clone().setY(1.2), 0.4);
      const i = await E.hail(A, 'Kotobuki ward fire watch. Two claps, "mind your fires", every winter night. Walk a round with us? Young legs.', ['I\'ll walk with you.', 'Goodnight. Stay warm.'], { time: 10, gesture: 'show' });
      if (i === 0) {
        const ok = await A.lead(E.spot('westTunnel').setX(-22), { wait: 4.5, callBack: ['Keep up!'] });
        if (ok) {
          A.gesture('clap'); E.sfx('thud', A.pos.clone().setY(1.2), 0.4);
          await A.shout('Hi no yōjin!');
          await B.say('That\'s the round. Here, a hot can, from the machine. You earned it.', { gesture: 'show' });
          E.food('vd_cornsoup'); E.rep(1, 'walked the fire watch round'); E.xp(12);
        }
        await A.leave(); return E.outcome(ok ? 'walked the round' : 'fell behind');
      }
      await B.say('Goodnight, dear. Turn your heater off before bed.', { gesture: 'wave' });
      await A.leave(); return E.outcome('goodnight');
    },
  },
];
