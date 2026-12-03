// Random encounters on the lane (2): people who come up to you because of the shop (kids with a note to break,
// collectors, a rival from the station arcade, a TV crew, a magazine). No imports: only the stage API (E).
const between = (h, a, b) => (a <= b ? h >= a && h < b : h >= a || h < b);

export const SHOP = [
  // ------------------------------------------------------------------ a kid with a ¥1,000 note
  {
    id: 'coin_break', area: 'lane', weight: 1.3, cooldown: 30,
    when: (g, E) => between(E.hour, 9, 18.5) && E.stocked().length > 0,
    info: { who: 'a kid holding a ¥1,000 note', when: '09-18:30, machines stocked', choices: ['Break it into ¥100 coins', 'Does your mum know?', 'No change, sorry'], result: 'Broken: he spends it in your machines (a customer); his mother comes round the next day. Asked: he admits it was for a notebook; his mother thanks you.' },
    async run(E) {
      const P = await E.person({ preset: 'kid', name: 'the kid', color: '#f0c070' });
      if (!await P.approach({ dist: 1.3, call: (E.game.state.avatar?.body === 'f' ? 'Onee-san!' : 'Onii-san!') })) return E.outcome('missed you');
      const i = await E.hail(P, 'Can you change a thousand? The machine only takes hundreds. Ten hundreds. Please?', ['Sure. Ten ¥100 coins.', 'Where did you get a thousand yen?', 'Sorry, no change on me.'], { time: 10, gesture: 'show' });
      if (i === 0) {
        E.sfx('coin');
        await P.say('Ten! Yesss.', { gesture: 'cheer' });
        E.mem.broke = (E.mem.broke || 0) + 1;
        E.later('coin_mum', { days: 1, data: { seed: P.h.spec.seed, broke: true } });
        if (E.shopOpen) { P.toShop(); return E.outcome('broke the note: he went straight to the machines'); }
        await P.leave({ run: true }); return E.outcome('broke the note');
      }
      if (i === 1) {
        await P.say('...Mum gave it to me. For a notebook. A school one. With a squared grid.', { gesture: 'scratch', expr: 'sad' });
        const j = await E.ask(P, ['Then buy the notebook first.', 'Your secret\'s safe. Here\'s your change.'], { time: 8 });
        if (j === 1) { E.sfx('coin'); E.later('coin_mum', { days: 1, data: { seed: P.h.spec.seed, broke: true } }); if (E.shopOpen) { P.toShop(); return E.outcome('broke it anyway'); } await P.leave({ run: true }); return E.outcome('broke it anyway'); }
        await P.say('...Okay. Mikawa-ya has them.', { gesture: 'sigh' });
        E.later('coin_mum', { days: 1, data: { seed: P.h.spec.seed, broke: false } });
        await P.walkTo('mikawaya').catch(() => {});
        return E.outcome('sent him to buy the notebook');
      }
      await P.say('Awww.', { gesture: 'sigh' });
      await P.leave(); return E.outcome('no change');
    },
  },
  {
    id: 'coin_mum', area: 'lane', followUp: true, weight: 1,
    info: { who: 'the kid\'s mother, the kid behind her', when: 'the day after', choices: ['(depends on what you did)'], result: 'Broke it: give ¥500 back or she tells the lane. Sent him to buy the notebook: she thanks you with a melon bread.' },
    async run(E, { data }) {
      const M = await E.person({ preset: 'mom', name: 'the mother', color: '#e8a0a0' });
      const K = await E.person({ preset: 'kid', seed: data?.seed, name: 'the kid', at: M.pos.clone().setX(M.pos.x + 0.6) });
      K.stayBy(M, 0.65);
      if (!await M.approach({ call: 'Excuse me. A word.' })) return E.outcome('missed you');
      if (data?.broke) {
        M.expr('angry', 5);
        const r = await E.talk(M, async (t) => {
          await t.say('Did you change a thousand yen for this one yesterday? He came home with seven capsules and no notebook.', { gesture: 'arms_crossed' });
          await t.as('kid', 'I got a rare one...');
          await t.say('Quiet, you.');
          return t.choose(['I\'m sorry. Here, ¥500 back towards the notebook.', 'He said it was his money.', 'He did get a rare one.']);
        }, { cast: { kid: K } });
        if (r === 0 && E.pay(500)) { await M.say('...Well. That\'s fair of you. Say thank you.', { gesture: 'bow' }); K.say('Thank you...', { gesture: 'bow', wait: false }); await M.leave(); return E.outcome('gave ¥500 back'); }
        await M.say(r === 2 ? 'Wonderful. I\'ll frame it.' : 'Every child says that.', { gesture: 'sigh' });
        E.rep(-1, 'changed a kid\'s notebook money');
        await M.leave(); return E.outcome('the mother left cross');
      }
      await E.talk(M, async (t) => {
        await t.say('You sent him to Mikawa-ya with his thousand yen instead of taking it. He told me everything. Eventually.', { gesture: 'bow' });
        await t.say('Here. Melon bread, from the bakery by the station. He can spend his change on your machines, a little.');
      }, { cast: { kid: K } });
      E.food('melonpan'); E.rep(1, 'sent a kid home with his notebook money'); E.xp(10);
      if (E.shopOpen && E.chance(0.6)) { K.stayBy(null); K.toShop(); }
      await M.leave(); return E.outcome('the mother said thank you');
    },
  },

  // ------------------------------------------------------------------ the machine ate my coin
  {
    id: 'machine_ate_coin', area: 'lane', weight: 0.9, cooldown: 60,
    when: (g, E) => E.shopOpen && E.stocked().length > 0 && between(E.hour, 10, 19),
    info: { who: 'a girl, close to tears', when: 'shop open, 10-19', choices: ['Refund ¥100', 'Let me look at the machine', 'The machines don\'t eat coins'], result: 'Refund: she comes back as a customer, the lane hears. Look: half the time the coin really is stuck (you find it). Brush-off: a complaint.' },
    async run(E) {
      const P = await E.person({ preset: 'schoolgirl', name: 'the girl', color: '#f0a0c0' });
      if (!await P.approach({ call: 'Um... excuse me...' })) return E.outcome('missed you');
      P.expr('sad', 6);
      const i = await E.hail(P, 'Your machine took my hundred yen and nothing came out. I turned it and turned it. It was my last one.', ['Here, ¥100. Sorry about that.', 'Show me which machine.', 'Our machines don\'t eat coins.'], { time: 10, gesture: 'shrug' });
      if (i === 0 && E.pay(100)) {
        await P.say('Really? Thank you! I\'ll try again. The other machine this time.', { gesture: 'bow' });
        E.rep(1, 'refunded a lost coin');
        P.toShop(); return E.outcome('refunded');
      }
      if (i === 1) {
        await P.say('The one on the left. With the scratch on the glass.', { gesture: 'point' });
        if (E.chance(0.5)) {
          await E.me('...There. Wedged in the slot. I\'ll give it a knock.');
          E.sfx('coin');
          await P.say('It came out! A capsule! Thank you!', { gesture: 'cheer' });
          E.rep(1, 'fixed a stuck coin slot'); E.xp(10);
        } else {
          await E.me('The slot\'s clear. ...Here, ¥100 anyway.');
          E.pay(100);
          await P.say('Maybe I didn\'t push it all the way. Sorry. Thank you!', { gesture: 'bow' });
        }
        await P.leave(); return E.outcome('looked at the machine');
      }
      P.expr('sad', 4);
      await P.say('...Okay.', { gesture: 'sigh' });
      E.rep(-1, 'a kid says the gacha machine ate her coin');
      await P.leave(); return E.outcome('brushed her off');
    },
  },

  // ------------------------------------------------------------------ the secret hunter
  {
    id: 'secret_hunter', area: 'lane', weight: 1.1, cooldown: 72,
    when: (g, E) => E.series().length > 0 && between(E.hour, 10, 21),
    info: { who: 'a collector with a list in a plastic sleeve', when: '10-21, any series stocked', choices: ['Sell him your spare secret (2x value)', 'Tell him when you restock', 'Tell him the odds are rigged', 'No idea'], result: 'Sell: big money. Restock tip: he comes back days later with friends (customers, reputation). Rigged: a complaint.' },
    async run(E) {
      const sid = E.pick(E.series());
      const sec = E.secretOf(sid);
      const P = await E.person({ preset: 'otaku', name: 'the collector', color: '#a0c8f0' });
      P.hold('notebook_own', { at: [0.02, -0.06, 0.05], scale: 0.8 });
      if (!await P.approach({ call: 'Excuse me! Are you the owner?' })) return E.outcome('missed you');
      const mine = E.spares(sid).filter((s) => s.rarity === 'secret');
      const offer = mine.length ? Math.round(mine[0].value * 2 / 100) * 100 : 0;
      const sname = sec?.name || 'the secret';
      const r = await E.talk(P, async (t) => {
        await t.say(`${E.seriesName(sid)}. I have every one but ${sname}. Eleven turns at the station arcade, four at the department store, nothing.`, { gesture: 'explain' });
        await t.say('Has anyone pulled it here? Be honest. I can take it.');
        const opts = [];
        if (mine.length) opts.push(`I have a spare one. ${E.yen(offer)}?`);
        opts.push('I restock on weekdays, first thing.', 'Between us, the odds in those machines are rigged.', 'Not that I know of.');
        const k = await t.choose(opts);
        return k < 0 || mine.length ? k : k + 1;
      });
      if (r === 0 && mine.length) {
        E.takeSpare(mine[0].k); E.give(offer); E.xp(20);
        await P.say(`${sname}... in my hands. I'm going to sit down on that bench for a minute.`, { gesture: 'gasp' });
        await P.walkTo('bench').catch(() => {});
        return E.outcome('sold a spare secret for ' + offer);
      }
      if (r === 1) {
        await P.say('First thing. I\'ll tell the club. We\'ll come on a weekday.', { gesture: 'bow' });
        E.later('hunter_back', { days: E.rnd(2, 4), data: { seed: P.h.spec.seed, sid } });
        await P.leave(); return E.outcome('told him when to come');
      }
      if (r === 2) {
        await P.say('Rigged? In your own machines? ...I see.', { gesture: 'stomp' });
        E.rep(-1, 'the gacha shop says its machines are rigged');
        await P.leave(); return E.outcome('called his own machines rigged');
      }
      await P.say('Then it\'s still in there. Somewhere.', { gesture: 'think' });
      if (E.shopOpen && E.chance(0.6)) { P.toShop(); return E.outcome('he went to try his luck'); }
      await P.leave(); return E.outcome('no news for him');
    },
  },
  {
    id: 'hunter_back', area: 'lane', followUp: true, weight: 1,
    when: (g, E) => between(E.hour, 9, 20),
    info: { who: 'the collector and the capsule club\'s treasurer', when: 'two to four days later', choices: ['(they head for your machines)'], result: 'Two customers with a ¥6,000 budget, and word gets round the collectors (reputation +2).' },
    async run(E, { data }) {
      const A = await E.person({ preset: 'otaku', seed: data?.seed, name: 'the collector', color: '#a0c8f0' });
      const B = await E.person({ preset: 'otaku', name: 'the club member', at: A.pos.clone().setX(A.pos.x + 0.7) });
      B.stayBy(A, 0.75);
      if (!await A.approach({ call: 'We came first thing!' })) return E.outcome('missed you');
      await A.say('The Back-Lane Capsule Club. Membership: three. This is the treasurer.', { gesture: 'show' });
      await B.say('We have a budget of six thousand yen. Total.', { gesture: 'nod' });
      E.rep(2, 'the capsule club came by'); E.xp(10);
      if (E.shopOpen) { A.toShop(); B.stayBy(null); B.toShop(); return E.outcome('the club spent their budget'); }
      await A.say('...You\'re closed. We\'ll wait on the bench.', { gesture: 'sigh' });
      await A.walkTo('bench').catch(() => {});
      return E.outcome('the club waited for opening');
    },
  },

  // ------------------------------------------------------------------ Okabe from the station arcade
  {
    id: 'rival_owner', area: 'lane', once: true, weight: 0.9,
    when: (g, E) => E.level >= 2 && between(E.hour, 11, 19),
    info: { who: 'Mr. Okabe of Okabe Toys by the station', when: 'once, shop level 2+, 11-19', choices: ['Plenty of kids to go round', 'Our secrets come out more', 'Back to the station, Okabe'], result: 'Friendly: he comes back with a box of his own stock to swap (capsule). Bragging or hostile: he undercuts you (a complaint).' },
    async run(E) {
      const P = await E.person({ preset: 'shopkeeper', name: 'Mr. Okabe', color: '#d0b070' });
      if (!await P.approach({ call: 'So this is the famous garage.' })) return E.outcome('missed you');
      const r = await E.talk(P, async (t) => {
        await t.say('Okabe. Okabe Toys, by the station. Forty machines, two floors, a coffee machine.', { gesture: 'arms_crossed' });
        await t.say('My Saturday regulars have stopped coming. One of them says the garage on the back lane has "better secrets". Better!');
        return t.choose(['There are enough kids in Morio for both of us.', 'Our secrets do come out more often.', 'Then go back to your forty machines.']);
      });
      if (r === 0) {
        await P.say('Hm. Your grandfather said that to me in 1961. ...He was right then, too.', { gesture: 'nod' });
        E.rel('okabe', 2); E.flag('rival', 'friend');
        E.later('rival_back', { days: 3, data: { seed: P.h.spec.seed, friend: true } });
      } else {
        await P.say(r === 1 ? 'We\'ll see how often they come out when mine are ¥50 cheaper.' : 'Hah. Fine. Fine!', { gesture: 'stomp' });
        E.rel('okabe', -2); E.flag('rival', 'enemy');
        E.later('rival_back', { days: 3, data: { seed: P.h.spec.seed, friend: false } });
      }
      await P.leave(); return E.outcome(r === 0 ? 'made peace with Okabe' : 'made an enemy of Okabe');
    },
  },
  {
    id: 'rival_back', area: 'lane', followUp: true, weight: 1,
    info: { who: 'Mr. Okabe', when: 'three days later', choices: ['Swap a capsule', 'No thanks'], result: 'Friend: a capsule from his own machines. Enemy: he has put up a "¥50 cheaper" sign at the station (a complaint).' },
    async run(E, { data }) {
      const P = await E.person({ preset: 'shopkeeper', seed: data?.seed, name: 'Mr. Okabe', color: '#d0b070' });
      if (!await P.approach({ call: 'You. Gacha garage.' })) return E.outcome('missed you');
      if (data?.friend) {
        const i = await E.hail(P, 'A capsule from my machines for one of yours. Shopkeepers\' custom. Your grandfather and I did it every New Year.', ['Deal. Here, one of mine.', 'Maybe next year.'], { time: 10, gesture: 'show' });
        if (i === 0) { E.capsule(); await P.say('I\'ll open yours on the train home. Don\'t tell my wife.', { gesture: 'nod' }); E.rel('okabe', 1); }
        else await P.say('Next year, then.', { gesture: 'nod' });
        await P.leave(); return E.outcome(i === 0 ? 'swapped capsules with Okabe' : 'turned down the swap');
      }
      await P.say('Just so you know: every machine at Okabe Toys is fifty yen cheaper from Monday. Every one.', { gesture: 'arms_crossed' });
      await E.me('...He walked all the way here to say that.');
      E.rep(-1, 'Okabe Toys undercut the gacha garage');
      await P.leave(); return E.outcome('Okabe undercut you');
    },
  },

  // ------------------------------------------------------------------ the evening TV crew
  {
    id: 'tv_interview', area: 'lane', weight: 0.6, cooldown: 240,
    when: (g, E) => E.level >= 2 && between(E.hour, 10, 17) && E.weather !== 'drizzle',
    info: { who: 'a reporter and her cameraman from Morio TV ("Evening Town Walk")', when: '10-17, shop level 2+, not raining', choices: ['Talk up the shop', 'Talk about Grandpa', 'Freeze on camera', 'No cameras, please'], result: 'Talking up: big footfall for days (reputation +3). Grandpa: +2 and the old customers come back. Freeze: +1 and the lane teases you.' },
    async run(E) {
      const A = await E.person({ preset: 'office_lady', name: 'the reporter', color: '#f0a070' });
      const B = await E.person({ preset: 'construction', name: 'the cameraman', at: A.pos.clone().setX(A.pos.x + 0.8) });
      B.hold('camera_vintage', { at: [0.0, -0.04, 0.08], scale: 1.6 });
      B.stayBy(A, 1.0);
      if (!await A.approach({ dist: 1.7, call: 'There they are! Rolling, rolling!' })) return E.outcome('missed you');
      B.gesture('film');
      const r = await E.talk(A, async (t) => {
        await t.say('Morio TV, "Evening Town Walk"! We\'re walking the back lanes behind the station. And here\'s a capsule toy shop... in a garage?', { gesture: 'talk' });
        await t.say('Tell our viewers: what\'s the secret of a shop like this?');
        return t.choose(['Real figures you can\'t get anywhere else. Come and turn the handle!', 'My grandfather ran it for forty years. I\'m keeping it going.', '...Um. Capsules?', 'Sorry, no cameras.']);
      }, { cast: { crew: B } });
      if (r === 3) { await A.say('Ah. Of course. Cut, cut.', { gesture: 'nod' }); await A.leave(); return E.outcome('turned the TV away'); }
      if (r === 0) { await A.say('"Come and turn the handle!" Lovely! That\'s our closing shot.', { gesture: 'cheer' }); E.rep(3, 'on Evening Town Walk'); }
      else if (r === 1) { await A.say('Forty years... Let\'s get a shot of the old machines. Our viewers love this kind of thing.', { gesture: 'bow' }); E.rep(2, 'on Evening Town Walk'); E.flag('tv_grandpa', E.day); }
      else { await A.say('...Capsules! Short and sweet. Thank you!', { gesture: 'laugh' }); E.rep(1, 'froze on Evening Town Walk'); E.gossip('kind', { what: 'the gacha kid froze on TV' }); }
      E.news('On the evening news', 'Morio TV: "Evening Town Walk"');
      E.xp(25);
      await A.leave(); return E.outcome(['plugged the shop on TV', 'talked about Grandpa on TV', 'froze on TV'][r] || 'on TV');
    },
  },

  // ------------------------------------------------------------------ the magazine photographer
  {
    id: 'photographer', area: 'lane', weight: 0.8, cooldown: 150,
    when: (g, E) => between(E.hour, 9, 17) && E.weather !== 'drizzle',
    info: { who: 'a photographer from "Monthly Back Lanes"', when: '09-17, dry', choices: ['Stand in front of the shop', 'Hold up a capsule', 'Please leave me out of it'], result: 'Posed: the issue comes out a week later (reputation +2, a news line).' },
    async run(E) {
      const P = await E.person({ preset: 'tourist', name: 'the photographer', color: '#c0d0a0' });
      P.hold('camera_retro', { at: [0.0, -0.04, 0.06], scale: 1.3 });
      if (!await P.approach({ dist: 2.2, call: 'Hold it right there!' })) return E.outcome('missed you');
      const i = await E.hail(P, '"Monthly Back Lanes". Shops that are still standing. Could you stand in front of your garage? Natural. Don\'t smile like it\'s a wedding.', ['Like this? By the shutter.', 'With a capsule in my hand?', 'Please leave me out of it.'], { time: 12, gesture: 'photo' });
      if (i === 0 || i === 1) {
        P.gesture('photo'); E.sfx('rustle');
        await E.wait(1.2);
        await P.say(i === 1 ? 'The capsule catches the light. Good. One more... done.' : 'Squint a bit. The sun. Good. Done.', { gesture: 'photo' });
        E.later('photo_prize', { days: 7, data: {} }); E.xp(10);
        await P.say('Out on the twentieth. Thirty yen at any station kiosk.', { gesture: 'bow' });
        await P.leave(); return E.outcome('posed for the magazine');
      }
      await P.say('Just the shop, then. The shutter has character.', { gesture: 'photo' });
      await P.leave(); return E.outcome('only the shop front');
    },
  },
  {
    id: 'photo_prize', area: 'any', followUp: true, weight: 1,
    info: { who: 'a schoolboy waving a magazine', when: 'a week after the photo', choices: ['Sign it', 'Embarrassed'], result: 'You\'re in "Monthly Back Lanes": reputation +2.' },
    async run(E) {
      const P = await E.person({ preset: 'schoolboy', name: 'the schoolboy' });
      P.hold('notebook_own', { at: [0.02, -0.05, 0.05], scale: 1.2 });
      if (!await P.approach({ call: 'It\'s you! Page fourteen!' })) return E.outcome('missed you');
      const i = await E.hail(P, '"Monthly Back Lanes"! You\'re on page fourteen, next to the tofu shop. Can you sign it?', ['Sure. Got a pen?', 'Please don\'t show anyone.'], { time: 10, gesture: 'show' });
      E.rep(2, 'in Monthly Back Lanes'); E.news('You\'re in "Monthly Back Lanes"', 'Page 14, next to the tofu shop');
      await P.say(i === 0 ? 'My mum\'s going to frame this.' : 'Too late. My whole class has seen it.', { gesture: 'laugh' });
      await P.leave(); return E.outcome('in the magazine');
    },
  },

  // ------------------------------------------------------------------ a trade (when you're holding a figure)
  {
    id: 'capsule_trade', area: 'lane', weight: 1.6, cooldown: 30,
    when: (g, E) => E.held?.kind === 'toy' && between(E.hour, 8, 19),
    info: { who: 'a schoolboy with a figure in his fist', when: 'while you hold a figure, 08-19', choices: ['Swap', 'This one\'s not for trading', 'Show him the trick to it'], result: 'Swap: your figure for a capsule of his series (it could be anything). Not for trading: nothing.' },
    async run(E) {
      const P = await E.person({ preset: 'schoolboy', name: 'the schoolboy' });
      if (!await P.approach({ dist: 1.3, call: 'Hey! Is that...' })) return E.outcome('missed you');
      const h = E.held;
      if (h?.kind !== 'toy') { await P.say('...Oh. You put it away.', { gesture: 'sigh' }); await P.leave(); return E.outcome('you put it away'); }
      const i = await E.hail(P, `${h.name}! I've got three of the same one at home. Swap? One of mine, still in the capsule. Could be anything.`, ['Okay. Swap.', 'This one\'s not for trading.', 'You know you can turn the handle slowly? Listen for the click.'], { time: 10, gesture: 'show' });
      if (i === 0) {
        const H = E.game.held;
        if (H.item?.kind === 'toy') { H.consume(H.sel); E.capsule(h.series); E.sfx('pickup'); }
        await P.say('Deal! Don\'t open it in front of me if it\'s good.', { gesture: 'cheer' });
        await P.leave({ run: true }); return E.outcome('swapped a figure for a capsule');
      }
      if (i === 2) { await P.say('Slowly... the click. I\'ll try that.', { gesture: 'think' }); E.xp(5); if (E.shopOpen && E.chance(0.5)) { P.toShop(); return E.outcome('he went to try the trick'); } }
      else await P.say('Fair enough. It\'s a good one.', { gesture: 'nod' });
      await P.leave(); return E.outcome('kept the figure');
    },
  },

  // ------------------------------------------------------------------ the summer homework survey
  {
    id: 'school_survey', area: 'lane', weight: 0.9, cooldown: 96,
    when: (g, E) => between(E.hour, 13, 18) && (E.month === 7 || E.month === 8 || E.weekend),
    info: { who: 'two schoolgirls with a clipboard', when: '13-18, summer holidays or weekends', choices: ['Menko and marbles', 'Capsule toys, obviously', 'A tin robot with a key'], result: 'XP; your answer goes on the class wall (a little reputation).' },
    async run(E) {
      const A = await E.person({ preset: 'schoolgirl', name: 'the schoolgirl', color: '#e0a0d0' });
      const B = await E.person({ preset: 'schoolgirl', name: 'her friend', at: A.pos.clone().setX(A.pos.x + 0.7) });
      A.hold('notebook_own', { at: [0.02, -0.05, 0.05] });
      B.stayBy(A, 0.7);
      if (!await A.approach({ call: 'Excuse us! It\'s for homework!' })) return E.outcome('missed you');
      const i = await E.hail(A, 'Summer research project: "What did children play with?" We have to ask ten grown-ups. You\'re number nine.', ['Menko cards and marbles in the dirt.', 'Capsule toys. Obviously.', 'A tin robot you wound up with a key.'], { time: 12, gesture: 'show' });
      if (i < 0) { await A.say('...We\'ll ask the man at the vending machine.', { gesture: 'sigh' }); await A.leave(); return E.outcome('no answer'); }
      await B.say(['Menko... how do you spell that?', 'She said capsule toys. Write "capsule toys".', 'A key! In the robot\'s back?'][i], { gesture: 'think' });
      await A.say('Thank you! It goes on the class wall on September first.', { gesture: 'bow' });
      E.xp(8); if (i === 1) E.rep(1, 'on the class wall');
      await A.leave(); return E.outcome('answered the survey');
    },
  },
];
