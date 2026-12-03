// Random encounters on the lane (3): the neighbourhood. Old people with heavy shopping, a lost child, a petition for
// the bathhouse, the Nyusan lady, Grandpa's old go partner, a kamishibai man... No imports: only the stage API (E).
const between = (h, a, b) => (a <= b ? h >= a && h < b : h >= a || h < b);

// the kamishibai man's serial, one episode a visit (original story)
const FOX = [
  ['The night train to Morio. Rain on the windows. In the last carriage, a man with a fox mask...', 'He has stolen the station master\'s golden pocket watch! And the only witness... is a nine-year-old boy called Ken!', 'The fox turns. He looks right at Ken. And then...'],
  ['Ken jumps from the train at the river bridge! Splash! The water is freezing!', 'On the bank, a pair of geta. Fox-paw prints in the mud, leading to the old shrine...', 'Ken pushes open the shrine door. Inside, a hundred fox masks. And one of them... blinks.'],
  ['"Who are you?" says Ken. The mask laughs. "I am the Shadow Fox of the Railway. And that watch was MINE first."', 'The station master stole it from the fox\'s grandfather, forty years ago, when the line was built over the fox\'s field!', 'Ken has to choose. Give the watch back to the station master... or to the fox?'],
  ['Ken climbs the signal tower at dawn. He holds the watch up in the first light.', 'The fox and the station master both come running. Ken opens the watch. Inside: a photo of the two of them. As boys. Friends.', 'And the Shadow Fox takes off his mask...'],
];

export const LANE = [
  // ------------------------------------------------------------------ a grandma and a sack of rice
  {
    id: 'rice_grandma', area: 'lane', weight: 1.2, cooldown: 40,
    when: (g, E) => between(E.hour, 9, 18) && E.area.region?.(E.player) === 'lane',
    info: { who: 'a grandma with a shopping cart and a 10 kg sack of rice', when: '09-18 on the lane', choices: ['Lift it into her cart', 'Lift it and walk her home', 'Sorry, my back'], result: 'Lifted: thanks. Walked her home: an anpan and the lane hears you\'re kind (reputation).' },
    async run(E) {
      // Mikawa-ya's delivery boy is out: her rice is sitting on the shop step, too heavy to lift into her cart
      const door = E.spot('mikawaya');
      const at = { x: door.x + 0.7, y: 0, z: door.z + 0.55 };
      const sack = E.propAt('rice_sack', at, { rotY: 0.4 });
      const P = await E.person({ preset: 'grandma', arch: 'local', name: 'the grandma', color: '#d0a0c0' });
      const cart = P.cart();
      if (!await P.approach({ dist: 1.5, call: 'Excuse me, young one...' })) return E.outcome('missed you');
      const i = await E.hail(P, 'Mikawa-ya\'s boy is out on deliveries and my rice is sitting on the step. Ten kilos. I used to carry two of these. On my back. With a baby.', ['I\'ll lift it into your cart.', 'I\'ll lift it, and walk you home.', 'Sorry, my back isn\'t good either.'], { time: 12, gesture: 'shrug' });
      if (i !== 0 && i !== 1) {
        await P.say(i < 0 ? '...' : 'Ah, of course. Young backs aren\'t what they were either.', { gesture: 'sigh' });
        await P.leave(); return E.outcome('left her to it');
      }
      await P.say('This way, it\'s just there.', { gesture: 'beckon' });
      if (!await P.lead({ x: at.x + 0.2, z: at.z - 1.0 }, { wait: 4, callBack: ['Over here, dear.'] })) { await P.say('...Gone. Never mind.', { gesture: 'sigh' }); await P.leave(); return E.outcome('wandered off'); }
      P.face('player');
      await E.until(() => Math.hypot(E.player.x - at.x, E.player.z - at.z) < 2.6, 25);
      E.sfx('thud', at);
      sack.removeFromParent();
      const s2 = E.propAt('rice_sack', { x: 0, z: 0 });
      cart.root.add(s2); s2.position.set(0, 0.25, -0.08); s2.rotation.set(0, 0, 0); s2.scale.setScalar(0.8);
      E.mark(P, 'heart');
      if (i === 0) {
        await P.say('Ah, my hero. Thank you. I can manage the rest.', { gesture: 'bow' });
        E.xp(8);
        await P.leave(); return E.outcome('lifted the rice');
      }
      await P.say('And you\'d walk with me? It\'s only past the tobacco shop. Slowly, mind.', { gesture: 'bow' });
      const went = await P.lead({ x: -24.5, z: 7.2 }, { wait: 3.5, callBack: ['This way, dear.', 'Not so fast for an old woman...'] });
      if (!went) { await P.say('...Oh, they\'ve gone. Never mind.', { gesture: 'sigh' }); await P.leave(); return E.outcome('wandered off halfway'); }
      P.face('player');
      await P.say('Here we are. Wait. ...Here, an anpan. From Mikawa-ya, so it\'s still fresh.', { gesture: 'show' });
      E.food('anpan'); E.rep(1, 'walked a grandma home with her rice'); E.xp(15);
      await P.say('Your grandfather used to carry my shopping too, you know. Same nose.', { gesture: 'bow' });
      await P.leave(); return E.outcome('walked her home: an anpan');
    },
  },

  // ------------------------------------------------------------------ Grandpa's old go partner
  {
    id: 'grandpa_friend', area: 'lane', once: true, weight: 1.4,
    when: (g, E) => E.day >= 3 && between(E.hour, 10, 17),
    info: { who: 'Mr. Kanzaki, Grandpa\'s go partner of thirty years', when: 'once, day 3+, 10-17', choices: ['Tell me about him', 'He\'s in Atami, at the hot springs', 'I\'ll give it to him'], result: 'Grandpa\'s flat cap (a cosmetic) and stories.' },
    async run(E) {
      const P = await E.person({ preset: 'grandpa', name: 'Mr. Kanzaki', color: '#b0b8a0' });
      if (!await P.approach({ call: 'You must be the grandchild.' })) return E.outcome('missed you');
      await E.talk(P, async (t) => {
        await t.say('Kanzaki. Your grandfather and I played go every Thursday above the soba shop. Thirty-one years. He won four hundred and twelve games. I won four hundred and thirty.', { gesture: 'nod' });
        await t.say('He left this on the board the last Thursday. I\'ve been carrying it around for a month like a fool.', { gesture: 'show' });
        const i = await t.choose(['What was he like, at go?', 'He\'s in Atami now. At the hot springs.', 'I\'ll keep it for him.']);
        if (i === 0) {
          await t.say('Terrible. Greedy in the corners, then he\'d sulk for ten moves. Then he\'d sacrifice a whole group to save one stone he liked the look of.');
          await t.say('...Exactly like he ran that garage, now I think of it.');
        } else if (i === 1) {
          await t.say('Atami! In a yukata, eating hot-spring eggs, while I sit at an empty board. Typical.');
        }
        await t.say('Wear it. It\'s better on a head than on a peg.');
      });
      const got = E.cosmetic('cx_flatcap', 'Mr. Kanzaki, Grandpa\'s go partner');
      if (!got) E.give(800);
      E.rel('kanzaki', 3); E.xp(20);
      await P.say('Thursdays. Above the soba shop. If you ever learn.', { gesture: 'wave' });
      await P.leave(); return E.outcome(got ? 'Grandpa\'s flat cap' : 'stories (already had the cap)');
    },
  },

  // ------------------------------------------------------------------ a lost child
  {
    id: 'lost_child', area: 'lane', weight: 0.9, cooldown: 96,
    when: (g, E) => between(E.hour, 10, 18) && E.area.region?.(E.player) === 'lane',
    info: { who: 'a little boy crying by himself, then his mother', when: '10-18 on the lane', choices: ['Wait here with me', 'Let\'s ask at Mikawa-ya', 'Walk on'], result: 'Waited or asked: the mother finds him and thanks you (an anpan, reputation). Walked on: she finds him anyway; someone saw you.' },
    async run(E) {
      const K = await E.person({ preset: 'kid', name: 'the little boy', color: '#f0c090', near: 5.5 });
      K.expr('sad', 30);
      K.say('Mama... MAMA...', { style: 'shout', gesture: 'cower', wait: false });
      if (!await E.until(() => K.dist < 4.5, 30)) { await K.approach({ dist: 1.2, timeout: 20 }); }
      const i = await E.hail(K, '...I can\'t find Mama. She was buying fish. Then she wasn\'t.', ['Let\'s wait here. She\'ll come back for you.', 'Come on, we\'ll ask the lady at Mikawa-ya.', '(Walk on)'], { time: 10, gesture: 'cower' });
      const M = await E.person({ preset: 'mom', name: 'the mother', color: '#e8a0a0', minD: 12, maxD: 26 });
      M.p.goSpeed = 1.6;
      if (i === 1) {
        await K.lead('mikawaya', { wait: 4, callBack: ['This way?'] });
      } else if (i === 0) {
        K.face('player');
        await E.wait(2);
        await E.me('What\'s your name?');
        await K.say('Taku. I\'m five. And a half.', { gesture: 'show' });
      }
      M.say('TAKU! TAKUUU!', { style: 'shout', wait: false });
      await M.walkTo({ x: K.pos.x + 0.7, z: K.pos.z }, { timeout: 45 });
      K.face(M.pos); M.face(K.pos);
      await K.say('MAMA!', { style: 'shout', gesture: 'cheer' });
      await M.say('Don\'t you EVER... oh, come here.', { gesture: 'hug' });
      K.stayBy(M, 0.6);
      if (i === 2 || i < 0) {
        E.rep(-1, 'walked past a lost child');
        await M.leave(); return E.outcome('walked past');
      }
      const ok = await M.approach({ dist: 1.5, timeout: 25 });
      if (ok) {
        await M.say('You stayed with him? Thank you. Thank you. I turned round at the fishmonger\'s and he was gone.', { gesture: 'bow' });
        await M.say('Please, it\'s only an anpan. Taku, say thank you.', { gesture: 'show' });
        K.say('Thank you!', { gesture: 'bow', wait: false });
        E.food('anpan'); E.rep(2, 'found a lost child\'s mother'); E.xp(20);
      }
      await M.leave(); return E.outcome('reunited them');
    },
  },

  // ------------------------------------------------------------------ save the bathhouse
  {
    id: 'petition', area: 'lane', weight: 1, cooldown: 400,
    when: (g, E) => between(E.hour, 9, 18) && !E.flag('petition_signed'),
    info: { who: 'an old woman with a petition for Kotobuki-yu', when: '09-18, until you sign', choices: ['Sign it', 'Sign it and give ¥500', 'Not my business'], result: 'Signed: five days later the bathhouse is saved and she brings you an onsen towel (cosmetic). ¥500: more reputation.' },
    async run(E) {
      const P = await E.person({ preset: 'grandma', name: 'the old woman', color: '#c0a0d8' });
      P.hold('notebook_own', { at: [0.02, -0.05, 0.05] });
      if (!await P.approach({ call: 'Excuse me, a signature!' })) return E.outcome('missed you');
      const i = await E.hail(P, 'Kotobuki-yu, the bathhouse by the river. The owner\'s son wants to make it a car park. Sixty-two years of hot water!', ['I\'ll sign.', 'I\'ll sign, and here\'s ¥500 for the posters.', 'Sorry, not my business.'], { time: 12, gesture: 'show' });
      if (i === 0 || i === 1) {
        if (i === 1 && !E.pay(500)) { await E.me('...I\'m short. Just the signature, then.'); }
        await P.say(i === 1 ? 'Posters! Bless you. I\'ll put your shop\'s name on them.' : 'Thank you. Neat handwriting! Not like the boy from the tofu shop.', { gesture: 'bow' });
        E.flag('petition_signed', E.day); E.rep(i === 1 ? 2 : 1, 'signed for Kotobuki-yu');
        E.later('petition_result', { days: 5, data: { seed: P.h.spec.seed } });
        await P.leave(); return E.outcome(i === 1 ? 'signed and gave ¥500' : 'signed');
      }
      await P.say('Everybody\'s business, once it\'s gone.', { gesture: 'sigh' });
      await P.leave(); return E.outcome('didn\'t sign');
    },
  },
  {
    id: 'petition_result', area: 'lane', followUp: true, weight: 1,
    info: { who: 'the old woman from the petition', when: 'five days after you signed', choices: ['(she brings news)'], result: 'Kotobuki-yu stays open: an Onsen Towel cosmetic.' },
    async run(E, { data }) {
      const P = await E.person({ preset: 'grandma', seed: data?.seed, name: 'the old woman', color: '#c0a0d8' });
      if (!await P.approach({ call: 'We won! We WON!' })) return E.outcome('missed you');
      await P.say('Four hundred and six signatures. The son came to the meeting and his own mother told him off in front of everybody.', { gesture: 'cheer' });
      await P.say('Kotobuki-yu stays. Take this towel, it\'s from the opening in 1951. Well, a new one. Same design.', { gesture: 'show' });
      if (!E.cosmetic('cx_towel', 'Kotobuki-yu bathhouse')) E.give(600);
      E.rep(1, 'helped save Kotobuki-yu'); E.xp(15);
      await P.leave(); return E.outcome('the bathhouse was saved');
    },
  },

  // ------------------------------------------------------------------ the Nyusan lady
  {
    id: 'drink_lady', area: 'lane', weight: 0.9, cooldown: 70,
    when: (g, E) => between(E.hour, 9, 16),
    info: { who: 'the Nyusan lady and her cool box', when: '09-16', choices: ['One bottle (¥150)', 'Three for the shop (¥400)', 'No thank you'], result: 'Nyusan Water into your hands; three: the lady tells her customers about the shop (reputation).' },
    async run(E) {
      const P = await E.person({ preset: 'mom', name: 'the Nyusan lady', color: '#f0e0a0' });
      P.hold('styro_box', { hand: 'L', at: [0.0, -0.02, 0.06], scale: 0.42 });
      if (!await P.approach({ call: 'Nyusan! Fresh this morning!' })) return E.outcome('missed you');
      const i = await E.hail(P, 'Good for your stomach, good for your skin. The old gentleman at the garage had one every Tuesday.', ['One, please. (¥150)', 'Three, for the shop. (¥400)', 'No thank you.'], { time: 10, gesture: 'show' });
      if (i === 0 && E.pay(150)) { E.food('vd_karupiko'); await P.say('Shake it first! Every Tuesday, then?', { gesture: 'bow' }); await P.leave(); return E.outcome('bought one'); }
      if (i === 1 && E.pay(400)) {
        E.food('vd_karupiko');
        await P.say('Three! I\'ll tell my ladies at the danchi about your shop. They all have grandchildren.', { gesture: 'cheer' });
        E.rep(1, 'bought from the Nyusan lady');
        await P.leave(); return E.outcome('bought three');
      }
      await P.say('Next Tuesday, then!', { gesture: 'wave' });
      await P.leave(); return E.outcome('no thanks');
    },
  },

  // ------------------------------------------------------------------ the lost key
  {
    id: 'lost_key', area: 'lane', weight: 0.9, cooldown: 120,
    when: (g, E) => between(E.hour, 8, 19) && E.area.region?.(E.player) === 'lane',
    info: { who: 'an old man who has lost his house key', when: '08-19 on the lane', choices: ['By the vending machine', 'By the post box', 'By the bench outside the shop'], result: 'A small puzzle from his story: right, he gives you a melon bread; wrong, he finds it himself (in his other pocket).' },
    async run(E) {
      const P = await E.person({ preset: 'grandpa', name: 'the old man', color: '#a8b8c8' });
      if (!await P.approach({ call: 'Sorry... have you seen a key?' })) return E.outcome('missed you');
      const spots = [['vending', 'Beside the vending machine'], ['postBox', 'Under the post box'], ['bench', 'Under the bench outside the shop']];
      const k = Math.floor(Math.random() * 3);
      const story = [
        'I bought a hot tea. Coins in one hand, key in the other, so I put the key on the machine to get the coins in. Then the can came out, hot as anything...',
        'I had the key in my hand with the letter. A big envelope, to my sister in Sendai. It wouldn\'t go in the slot, I needed both hands...',
        'I sat on that bench to drink my tea. My keys dig in when I sit, so I took them out of my pocket. Then I stood up and...',
      ][k];
      const i = await E.hail(P, story, spots.map((s) => s[1]), { time: 16, gesture: 'scratch' });
      if (i < 0) { await P.say('...I\'ll ask my wife. She\'ll know. She always knows.', { gesture: 'sigh' }); await P.leave(); return E.outcome('no help'); }
      const right = i === k;
      const where = E.spot(spots[i][0]);
      const key = right ? E.propAt('keychain_m', { x: where.x + 0.35, y: 0.02, z: where.z + (where.z > 10 ? 0.2 : -0.2) }, { rotY: 1.2 }) : null;
      await P.walkTo(where, { timeout: 40 });
      P.gesture('reach_low');
      await E.wait(1.2);
      if (right) {
        key?.removeFromParent();
        await P.shout('Here! Right where you said!', { gesture: 'cheer' });
        await P.approach({ dist: 1.6, timeout: 20 });
        await P.say('You\'ve got your grandfather\'s head. He found my glasses once. On my head.', { gesture: 'show' });
        E.food('melonpan'); E.xp(12); E.rep(1, 'found an old man\'s key');
        await P.leave(); return E.outcome('found his key');
      }
      await P.say('Not here... oh. OH. Other pocket. It was in my other pocket. Ha!', { gesture: 'laugh' });
      await P.leave(); return E.outcome('wrong spot (it was in his pocket)');
    },
  },

  // ------------------------------------------------------------------ an umbrella in the morning rain
  {
    id: 'umbrella_lend', area: 'lane', weight: 2, cooldown: 60,
    when: (g, E) => E.weather === 'drizzle' && between(E.hour, 6.5, 11.5),
    info: { who: 'an office worker caught in the morning drizzle', when: 'drizzle mornings, 06:30-11:30', choices: ['Lend her the shop umbrella', 'Wait it out under the shutter', 'Sorry'], result: 'Lent: she brings it back the next day with a melon bread from the station bakery.' },
    async run(E) {
      const P = await E.person({ preset: 'office_lady', name: 'the office worker', color: '#a0c0e8' });
      if (!await P.approach({ call: 'Sorry, sorry!' })) return E.outcome('missed you');
      const i = await E.hail(P, 'The radio said "clear". The radio said clear! I have a meeting at nine and this is my good blouse.', ['Take the shop umbrella. Bring it back whenever.', 'Wait under the shutter, it\'ll stop soon.', 'Sorry, I need mine.'], { time: 10, gesture: 'shrug' });
      if (i === 0) {
        P.hold('umbrella_closed', { at: [0.0, -0.03, 0.02] });
        await P.say('You\'re saving my life. I\'ll bring it back tomorrow, I promise!', { gesture: 'bow' });
        E.later('umbrella_back', { days: 1, data: { seed: P.h.spec.seed } }); E.xp(5);
        await P.leave({ run: true }); return E.outcome('lent the umbrella');
      }
      if (i === 1) {
        await P.walkTo('shopFront', { timeout: 30 });
        P.face(E.spot('shopFront').setZ(9));
        await P.think('...It\'s not stopping.', { wait: true });
        await E.wait(4);
        await P.say('There, it\'s easing off! Thank you for the shutter!', { gesture: 'wave' });
        await P.leave({ run: true }); return E.outcome('sheltered under the shutter');
      }
      await P.say('No, of course. Sorry!', { gesture: 'bow' });
      await P.leave({ run: true }); return E.outcome('no umbrella');
    },
  },
  {
    id: 'umbrella_back', area: 'lane', followUp: true, weight: 1,
    info: { who: 'the office worker', when: 'the day after', choices: ['(she brings it back)'], result: 'The umbrella back and a melon bread.' },
    async run(E, { data }) {
      const P = await E.person({ preset: 'office_lady', seed: data?.seed, name: 'the office worker', color: '#a0c0e8' });
      P.hold('umbrella_closed', { at: [0.0, -0.03, 0.02] });
      if (!await P.approach({ call: 'Your umbrella!' })) return E.outcome('missed you');
      await P.say('Dry, folded, and here\'s a melon bread from the bakery by the station. The meeting went fine. My blouse went fine.', { gesture: 'bow' });
      E.food('melonpan'); E.xp(8); E.rep(1, 'lent an umbrella');
      await P.leave(); return E.outcome('got the umbrella back');
    },
  },

  // ------------------------------------------------------------------ an old photograph of the lane
  {
    id: 'old_photo', area: 'lane', weight: 0.8, cooldown: 200,
    when: (g, E) => between(E.hour, 10, 17),
    info: { who: 'a man in his sixties with a 1950s photograph', when: '10-17', choices: ['That\'s Mikawa-ya now', 'Ask Mrs. Tanaka, she\'s been here longest', 'No idea, sorry'], result: 'Mrs. Tanaka: she likes you better for sending him. XP.' },
    async run(E) {
      const P = await E.person({ preset: 'grandpa', name: 'the man with the photo', color: '#c0b098' });
      P.hold('notebook_own', { at: [0.02, -0.05, 0.05], scale: 0.7 });
      if (!await P.approach({ call: 'Excuse me. Is this... this lane?' })) return E.outcome('missed you');
      const i = await E.hail(P, 'This is me in 1955, on this lane. My mother\'s rice shop. I\'ve lived in Osaka forty years. I can\'t find it. Nothing looks the same, and everything does.', ['The shop with the ramune tub? That\'s Mikawa-ya now.', E.met('tanaka') ? 'Ask Mrs. Tanaka, behind the hedge. She remembers everything.' : 'Try the old lady behind the hedge. She\'s been here forever.', 'Sorry, I\'m new here.'], { time: 14, gesture: 'show' });
      if (i === 1) {
        await P.say('Tanaka... Tanaka from the radio shop? She\'s still here? Of course she is.', { gesture: 'gasp' });
        E.rel('tanaka', 1); E.xp(10);
        await P.walkTo({ x: -13.15, z: 6.0 }, { timeout: 60 }).catch(() => {});
        P.gesture('knock');
        await E.wait(1.5);
        return E.outcome('sent him to Mrs. Tanaka');
      }
      if (i === 0) {
        await P.say('Mikawa-ya... my mother sold rice next to a sweet shop. Then the sweet shop is still here and the rice shop is... a garage.', { gesture: 'think' });
        await P.say('...Your garage? Ha. Life. Thank you. I\'ll buy a ramune for old times.', { gesture: 'laugh' });
        E.xp(10);
        await P.walkTo('mikawaya').catch(() => {});
        return E.outcome('the rice shop was the garage');
      }
      await P.say('Thank you anyway.', { gesture: 'bow' });
      await P.leave(); return E.outcome('no idea');
    },
  },

  // ------------------------------------------------------------------ the matchmaking aunt
  {
    id: 'matchmaker', area: 'lane', once: true, weight: 0.8,
    when: (g, E) => E.day >= 4 && between(E.hour, 10, 18),
    info: { who: 'an aunt from the neighbourhood association with photographs', when: 'once, day 4+, 10-18', choices: ['Well... maybe', 'I\'m married to the shop', 'Absolutely not'], result: 'Maybe: her niece turns up two days later, mortified (follow-up). Married to the shop: she laughs and tells everyone (reputation).' },
    async run(E) {
      const P = await E.person({ preset: 'mom', name: 'the aunt', color: '#e0b0c0' });
      P.hold('notebook_own', { at: [0.02, -0.05, 0.05], scale: 0.8 });
      if (!await P.approach({ call: 'There you are! I\'ve been meaning to catch you.' })) return E.outcome('missed you');
      const i = await E.hail(P, 'You\'re young, you have a business, your grandfather was a good man. I have a niece. Twenty-three, works at the post office, very good at the abacus. Look at this photo.', ['Well... maybe.', 'I\'m married to the shop, Auntie.', 'Absolutely not.'], { time: 12, gesture: 'show' });
      if (i === 0) {
        await P.say('Maybe! Maybe is very good. I\'ll arrange everything. Don\'t wear that.', { gesture: 'cheer' });
        E.later('omiai', { days: 2, data: {} });
        await P.leave(); return E.outcome('said maybe');
      }
      if (i === 1) { await P.say('Ha! That\'s what your grandfather said. For two years. Then he met your grandmother at the bathhouse.', { gesture: 'laugh' }); E.rep(1, 'married to the shop'); await P.leave(); return E.outcome('married to the shop'); }
      await P.say('Hmph. The post office will be relieved.', { gesture: 'arms_crossed' });
      await P.leave(); return E.outcome('refused');
    },
  },
  {
    id: 'omiai', area: 'lane', followUp: true, weight: 1,
    info: { who: 'the aunt\'s niece, from the post office', when: 'two days after you said maybe', choices: ['I\'m sorry about your aunt', 'Want to try a capsule?'], result: 'She becomes a regular (a customer) and you both agree your aunts are a menace.' },
    async run(E) {
      const P = await E.person({ preset: 'office_lady', name: 'the niece', color: '#f0b0c8' });
      if (!await P.approach({ call: 'Um... are you the gacha shop?' })) return E.outcome('missed you');
      const i = await E.hail(P, 'My aunt told me to "walk past slowly". I\'m so sorry. She\'s done this to eleven people. I counted.', ['Mine told me not to wear this.', 'Want to try a capsule while you\'re here?'], { time: 10, gesture: 'bow', expr: 'sad' });
      await P.say(i === 1 ? 'You know what? Yes. One. Don\'t tell her.' : 'Ha! She told me not to wear this either.', { gesture: 'laugh' });
      E.xp(10);
      if (E.shopOpen && i === 1) { P.toShop(); return E.outcome('she tried a capsule'); }
      await P.leave(); return E.outcome('laughed about the aunt');
    },
  },

  // ------------------------------------------------------------------ "Gacha-ya! You've had a haircut."
  {
    id: 'mistaken_identity', area: 'lane', once: true, weight: 0.8,
    when: (g, E) => between(E.hour, 9, 18),
    info: { who: 'a very short-sighted old man', when: 'once, 09-18', choices: ['Play along as Grandpa', 'I\'m his grandchild'], result: 'Play along: he wants the ¥1,000 Grandpa owes him from 1964 (pay it or not). Grandchild: he gives you ¥500 he owed Grandpa.' },
    async run(E) {
      const P = await E.person({ preset: 'grandpa', name: 'the old man', color: '#b8b0a0' });
      if (!await P.approach({ dist: 1.2, call: 'GACHA-YA! There you are!' })) return E.outcome('missed you');
      P.expr('happy', 5);
      const i = await E.hail(P, 'Gacha-ya! You\'ve had a haircut! You look forty years younger. What is it, the hot springs?', ['(Play along) ...It\'s the hot springs.', 'I\'m his grandchild, actually.'], { time: 10, gesture: 'point' });
      if (i === 0) {
        const j = await E.hail(P, 'Then you\'re flush! Good. The thousand yen from the Olympic final, 1964. Volleyball. You bet on the Soviets!', ['...Fair\'s fair. ¥1,000.', '...I don\'t remember that at all.'], { time: 10, gesture: 'arms_crossed' });
        if (j === 0 && E.pay(1000)) { await P.say('Ha! Forty years! I knew you\'d pay up. ...You\'re shorter than I remember.', { gesture: 'laugh' }); E.rel('gacha_oldman', 2); await P.leave(); return E.outcome('paid Grandpa\'s 1964 bet'); }
        await P.say('Typical. Forty years and he still doesn\'t remember losing.', { gesture: 'sigh' });
        await P.leave(); return E.outcome('wouldn\'t pay the bet');
      }
      P.look('player');
      await P.say('...Grandchild? Let me see. ...The ears, yes. He has those ears. Ha!', { gesture: 'inspect' });
      await P.say('Then give him this. Five hundred yen I owe him from the Olympics. Tell him the Soviets won and I\'m sorry I gloated.', { gesture: 'show' });
      E.give(500); E.xp(10);
      await P.leave(); return E.outcome('¥500 for Grandpa');
    },
  },

  // ------------------------------------------------------------------ the kamishibai man
  {
    id: 'kamishibai', area: 'lane', weight: 1.1, cooldown: 48,
    when: (g, E) => between(E.hour, 14.5, 17.5) && E.weather !== 'drizzle',
    info: { who: 'the kamishibai man with his bicycle theatre', when: '14:30-17:30, dry', choices: ['Buy a candy (¥10) and watch', 'Watch without candy', 'Not today'], result: 'A serial in four episodes ("The Shadow Fox of the Railway"), one per visit; candy buyers get the story, freeloaders get shooed.' },
    async run(E) {
      const P = await E.person({ preset: 'grandpa', arch: 'cyclist', name: 'the kamishibai man', color: '#e0c080' });
      if (!await P.approach({ dist: 2.2, call: 'Kamishibai! Kamishibai!' })) return E.outcome('missed you');
      P.gesture('clap'); E.sfx('thud', P.pos.clone().setY(1.2), 0.4);
      const n = E.mem.ep || 0;
      if (n >= FOX.length) {
        await P.say('The Shadow Fox is finished! Next week, a new one. A ghost cat. Bring friends!', { gesture: 'wave' });
        await P.leave(); return E.outcome('the serial is over');
      }
      const i = await E.hail(P, n ? `Episode ${n + 1}! Last time, our Ken was in terrible trouble! Candy first. No candy, no story.` : '"The Shadow Fox of the Railway"! Episode one! Candy first, ten yen. No candy, no story.', ['A candy, please. (¥10)', 'I\'ll just watch.', 'Not today.'], { time: 10, gesture: 'show' });
      if (i === 1) { await P.say('Just watching! At your age! Shoo, shoo. Candy is the ticket.', { gesture: 'shout' }); await P.leave(); return E.outcome('freeloader'); }
      if (i !== 0 || !E.pay(10)) { await P.say('Tomorrow, then! Same time!', { gesture: 'wave' }); await P.leave(); return E.outcome('not today'); }
      E.food('candy');
      for (const line of FOX[n]) { P.gesture('explain'); await P.say(line, { dur: 4.2 }); await E.wait(0.4); }
      await P.shout('To be continued!', { gesture: 'clap' });
      E.mem.ep = n + 1; E.xp(6);
      await P.leave(); return E.outcome('episode ' + (n + 1));
    },
  },

  // ------------------------------------------------------------------ a mendicant monk
  {
    id: 'takuhatsu', area: 'lane', weight: 0.7, cooldown: 120,
    when: (g, E) => between(E.hour, 7, 11),
    info: { who: 'a mendicant monk in a deep straw hat', when: '07-11', choices: ['¥10 in his bowl', '¥100 in his bowl', 'Bow and walk on'], result: 'Coins: a sutra and a bow; the lane notices (reputation). A bow: he bows back.' },
    async run(E) {
      const P = await E.person({ preset: 'grandpa', name: 'the monk', color: '#c8c0a0' });
      P.hold('bowl_empty', { hand: 'L', at: [0.0, -0.02, 0.1], scale: 0.6 });
      if (!await P.approach({ dist: 2.0 })) return E.outcome('missed you');
      P.look('player'); P.face('player');
      E.sfx('furin', P.pos.clone().setY(1.2), 0.3);
      await P.say('Ho...', { dur: 2.4 });
      const i = await E.choose(P, ['¥10 in his bowl', '¥100 in his bowl', '(Bow and walk on)'], { time: 12 });
      if ((i === 0 && E.pay(10)) || (i === 1 && E.pay(100))) {
        E.sfx('coin', P.pos.clone().setY(1.1));
        P.gesture('bow');
        await P.say('...Namu... (a low chant, a few lines of a sutra)', { dur: 4 });
        if (i === 1) E.rep(1, 'gave to the mendicant monk');
        E.xp(5);
        await P.leave(); return E.outcome('gave ' + (i === 1 ? 100 : 10));
      }
      P.gesture('bow');
      await E.wait(1.5);
      await P.leave(); return E.outcome(i === 2 ? 'bowed' : 'passed');
    },
  },

  // ------------------------------------------------------------------ the paper boy at dawn
  {
    id: 'paper_boy', area: 'lane', weight: 2.2, cooldown: 72,
    when: (g, E) => between(E.hour, 5, 7.5),
    info: { who: 'the paper boy, his bundle spilt across the lane', when: '05:00-07:30', choices: ['Help pick them up', 'Subscribe? (¥1,500)', 'Leave him to it'], result: 'Help: he gives you today\'s paper (XP and a headline). Subscribe: he brings the paper every morning (the lane\'s news in the morning mail).' },
    async run(E) {
      const P = await E.person({ preset: 'schoolboy', name: 'the paper boy', near: 5 });
      P.bag('L');
      const at = P.pos.clone(); at.x += 0.8;
      const papers = E.propAt('newspaper_stack', at, { rotY: 0.6 }); papers.scale.setScalar(0.45);
      P.gesture('reach_low');
      const i = await E.hail(P, 'Aaah, the string snapped! Sixty papers and the dew\'s getting on them!', ['I\'ll help you pick them up.', 'Does the Morio Shimbun need new readers?', '(Leave him to it)'], { time: 10, style: 'shout', gesture: 'reach_low' });
      if (i === 0) {
        await E.me('...Thirty-one, thirty-two...');
        await E.wait(2);
        papers.removeFromParent();
        await P.say('All dry! Here, take one. Today\'s. Don\'t tell the boss.', { gesture: 'show' });
        E.xp(10); E.news('Morio Shimbun', E.pick(['Bullet train timetable changes next month', 'Giants win in extra innings', 'Typhoon season: tape your windows', 'Price of rice up three yen']));
        await P.leave({ run: true }); return E.outcome('helped with the papers');
      }
      if (i === 1) {
        papers.removeFromParent();
        const j = await E.hail(P, 'You want to subscribe? Really? ¥1,500 a month and I throw in a box of washing powder. The boss says I have to say that.', ['Sign me up. (¥1,500)', 'Just asking.'], { time: 10, gesture: 'gasp' });
        if (j === 0 && E.pay(1500)) { E.flag('newspaper', E.day); await P.say('My first one! Every morning before six!', { gesture: 'cheer' }); E.rep(1, 'subscribed to the paper'); await P.leave({ run: true }); return E.outcome('subscribed'); }
        await P.say('Oh. Okay.', { gesture: 'sigh' });
        await P.leave({ run: true }); return E.outcome('just asked');
      }
      await E.wait(2.5); papers.removeFromParent();
      await P.leave({ run: true }); return E.outcome('left him to it');
    },
  },

  // ------------------------------------------------------------------ the festival committee
  {
    id: 'festival_stall', area: 'lane', weight: 2.5, cooldown: 300,
    when: (g, E) => E.special.some((s) => s.kind === 'festival') || ((E.month === 7 || E.month === 8) && E.weekend && between(E.hour, 10, 18)),
    info: { who: 'a man in a happi from the festival committee', when: 'festival days, summer weekends', choices: ['¥1,000 for a lantern with the shop\'s name', '¥300 towards the taiko', 'Not this year'], result: '¥1,000: your name on a lantern (reputation +2), first time a red festival happi (cosmetic). ¥300: thanks.' },
    async run(E) {
      const P = await E.person({ preset: 'construction', name: 'the festival man', color: '#e05040' });
      if (!await P.approach({ call: 'Oi! Gacha-ya!' })) return E.outcome('missed you');
      const i = await E.hail(P, 'Festival committee! Lanterns along the lane, a name on each one. Your grandfather had his on the third pole every year since the war.', ['¥1,000. Third pole.', '¥300 towards the taiko.', 'Not this year.'], { time: 12, gesture: 'show' });
      if (i === 0 && E.pay(1000)) {
        await P.say('Third pole! And here, wear this on the night. The committee has spares.', { gesture: 'cheer' });
        E.cosmetic('cx_happi_red', 'the festival committee'); E.rep(2, 'a lantern for the festival'); E.flag('lantern', E.day);
        await P.leave(); return E.outcome('a lantern with the shop\'s name');
      }
      if (i === 1 && E.pay(300)) { await P.say('For the taiko! Dondon!', { gesture: 'drum' }); E.rep(1, 'gave to the festival'); await P.leave(); return E.outcome('¥300 for the taiko'); }
      await P.say('Next year, then. The third pole will wait.', { gesture: 'nod' });
      await P.leave(); return E.outcome('not this year');
    },
  },

  // ------------------------------------------------------------------ a shiba who will not move
  {
    id: 'dog_stops', area: 'lane', weight: 1, cooldown: 48,
    when: (g, E) => between(E.hour, 6, 9) || between(E.hour, 16, 20),
    info: { who: 'a woman walking a dog that has decided it likes you', when: '06-09, 16-20', choices: ['Crouch down and say hello', 'Ask its name', 'Step round it'], result: 'Hello: the dog is happy, so is its owner (XP); its name gets you a story.' },
    async run(E) {
      const P = await E.person({ preset: E.chance(0.5) ? 'mom' : 'grandpa', arch: 'dogwalker', name: 'the dog walker', color: '#d0c0a0' });
      if (!P.p.dog) { await P.leave(); return E.outcome('no dog today'); }
      if (!await P.approach({ dist: 1.8, timeout: 50 })) return E.outcome('missed you');
      const D = P.p.dog;
      await P.say('Ah... sorry. She\'s stopped. She does this. She picks one person a week.', { gesture: 'leash' });
      const i = await E.ask(P, ['(Crouch down) Hello, you.', 'What\'s her name?', '(Step round her)'], { time: 10 });
      if (i === 0 || i === 1) {
        try { E.game.effects.mark({ sprite: 'heart', pos: D.pos.clone().setY(0.6), life: 1.6, size: 0.04 }); } catch { /* */ }
        await P.say(i === 0 ? 'Look at that tail. She never does that for my husband.' : 'Kinako. Like the soy flour. She was that colour as a puppy, now she\'s more of a... toast.', { gesture: 'laugh' });
        E.xp(5);
      } else await P.say('Come on, Kinako. Come ON.', { gesture: 'leash' });
      await P.leave(); return E.outcome(i === 2 ? 'stepped round' : 'said hello to the dog');
    },
  },
];
