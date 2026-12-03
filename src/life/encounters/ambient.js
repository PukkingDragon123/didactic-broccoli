// The lane talks to you (game.encounters.ambient): the small stuff between the random encounters. Passers-by remark on
// what you're holding (a capsule, a figure, the broom, a can, a cat...), on what you're doing (turning your own machine,
// restocking, eating in the street), on the weather and on the shop (open, closed, sold out); kids tag along behind you
// for a bit when you walk the lane with a figure in your hand; somebody waves you over for a small favour (the time,
// the bus, a lost cat); and people react when you stare at them or stand in their way too long.
// Short floating lines in their own 8-bit voices (the street's own sayNear: src/world/Pedestrians.js), rate-limited by
// the street's speech budget (src/people/aware.js speakOk) and scaled by Settings > Random encounters. It only reads the
// street's people (never takes them over), except the kids who follow you (state 'enc_follow', handed back with
// walkOn) and the favour-asker (who just stops for a moment). Cheap: one check every 0.3 s.
import * as THREE from 'three';
import { FOODS } from '../../needs/foods.js';
import { clampTo, regionOf, onScreen } from './areas.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const SCALE = { off: 0, rare: 0.5, normal: 1, often: 1.6 };
const _v = new THREE.Vector3(), _f = new THREE.Vector3();

// who's talking: kid | young | adult | old
const groupOf = (p) => (p.kind === 'kid' ? 'kid' : p.kind === 'grandma' || p.kind === 'grandpa' ? 'old' : p.young || p.kind === 'schoolboy' || p.kind === 'schoolgirl' || p.kind === 'gyaru' || p.kind === 'otaku' ? 'young' : 'adult');
const L = (o, p) => o[groupOf(p)] || o.adult || o.any;

const HELD = {
  capsule: { kid: ['Ooh, what did you get?', 'Open it! Open it!', 'Is it a secret one?'], young: ['Any luck?', 'Which series is that one?'], adult: ['Any luck?', 'Ah, a capsule. My kids are mad for those.'], old: ['Ah, the capsules. My grandson spends all his pocket money on those.', 'In my day it was menko cards.'] },
  toy: { kid: ['Is that from your shop?!', 'Can I see? Can I see?', 'I want that one!'], young: ['That\'s a nice one.', 'Is that one of yours? The paint\'s really good.'], adult: ['That\'s a sweet little thing.', 'Is that from your machines?'], old: ['In my day toys were tin, and they cut your fingers.', 'Such tiny faces. Who paints those?'] },
  broom: { kid: ['You missed a bit!'], young: ['Morning sweep?'], adult: ['Keeping the lane tidy? Good for you.', 'Thank you for sweeping.'], old: ['Your grandfather swept this lane every morning at six.', 'Ah, good. The leaves from the Kusakas\' tree get everywhere.'] },
  drink: { kid: ['Is that cold? Lucky...'], young: ['That one\'s good.'], adult: ['Good idea. It\'s that kind of day.'], old: ['Don\'t drink it so fast, you\'ll get a stomach ache.'] },
  alcohol: { young: ['Ooh, starting early?'], adult: ['A can in the street at this hour?', 'Ha! It\'s five o\'clock somewhere.'], old: ['In my day you drank indoors, like a respectable person.'], kid: ['Mum says that\'s for grown-ups.'] },
  food: { kid: ['That looks good...'], young: ['Itadakimasu, eh?'], adult: ['Eating while walking! My mother would have smacked my hand.'], old: ['Sit down to eat, you\'ll get indigestion.'] },
  cat: { kid: ['A CAT! Can I pet it?'], young: ['Is that the shop cat?'], adult: ['She lets you carry her? She hisses at me.'], old: ['Mikan! She never lets ME hold her.'] },
  trash_bag: { adult: ['Burnable rubbish is Tuesday and Friday, you know.'], old: ['Not today! Burnables are Tuesdays and Fridays.', 'Is that separated properly?'], young: ['Rubbish day?'] },
  watering_can: { adult: ['Watering the morning glories?'], old: ['Morning or evening only, not in the sun. The leaves burn.'] },
  flyers: { kid: ['Can I have one? I collect them.'], old: ['Another flyer! My letterbox is full of them.'] },
  box: { kid: ['What\'s in the box?'], adult: ['Big delivery?', 'Careful, that looks heavy.'], old: ['Lift with your knees, not your back!'] },
};
const STARE = { kid: ['What are you looking at?', 'Have I got something on my face?', '...Weirdo.'], young: ['...Can I help you?', 'Um. Do I know you?', 'What? What is it?'], adult: ['Is something the matter?', '...Do I know you from somewhere?'], old: ['Ara? Do I know you, dear?', 'Young people today, staring...', 'My eyes aren\'t what they were. Is that you, Mrs. Ito\'s boy?'] };
const BLOCK = { kid: ['Move! You\'re in the way!', 'Let me pass!'], young: ['Excuse me... EXCUSE me.', 'Sorry, can I just...'], adult: ['Do you mind?', 'Excuse me, I\'m in a hurry.'], old: ['Young people stand in the middle of the road like they own it.', 'Make way for an old lady, dear.'] };
const PULL = { kid: ['What did you get? What did you get?', 'Owners can play their own machines?'], young: ['The owner playing his own machines! Ha!'], adult: ['Testing the merchandise?'], old: ['Gambling in broad daylight! Your grandfather did the same.'] };
const RESTOCK = { kid: ['New ones? NEW ONES?', 'What series is it?'], young: ['Oh, new stock? I\'ll come back after work.'], adult: ['New ones in?'], old: ['Busy, busy.'] };
const WEATHER = {
  hot: ['Atsui... hot enough for you?', 'This heat. I\'m melting.', 'Hot, isn\'t it? Drink some water.'],
  muggy: ['Mushi-atsui... this humidity.', 'Sticky day, isn\'t it?'],
  drizzle: ['Still spitting, isn\'t it?', 'The radio said clear. Clear!'],
  windy: ['Hold onto your hat!', 'What a wind. My washing\'s probably in Chiba by now.'],
  cold: ['Samui! Cold, isn\'t it?', 'Brr. Wrap up warm.', 'Cold enough for snow, this.'],
  sunny: ['Lovely day for it.', 'Good drying weather!'],
};
const SHOP = {
  open: { kid: ['It\'s open! The capsule shop\'s open!', 'Mum, can I? Just one?'], young: ['Oh, they\'re open.'], adult: ['Ah, the gacha shop\'s open.'], old: ['Open again. Good. The lane was too quiet.'] },
  busy: { kid: ['There\'s a queue!'], adult: ['Busy today!'], old: ['Look at all the children. Like the old days.'] },
  closed: { kid: ['Awww, it\'s closed.', 'When does it open?'], adult: ['Closed today?'], old: ['Shutters down already?'] },
  soldout: { kid: ['Aww, that one\'s sold out.'], adult: ['One of the machines is empty.'], old: ['That machine\'s empty, you know.'] },
};
const FOLLOW = {
  start: ['Is that the secret one?', 'Can I see it? Just look?', 'Where did you get that?', 'Wait! What is it?', 'Hey! Is that a new one?', 'Ooh, what\'s that one called?'],
  during: ['Which one is it?', 'Can I hold it?', 'My friend has the red one.', 'Is it from the machine by the garage?', 'Does it come in gold?', 'How many turns did it take you?', 'I had that one but my brother sat on it.'],
  end: ['I\'m getting one of those!', 'Bye!', 'Mum\'s calling. Bye!', 'I\'m telling everyone at school.', 'See you at the shop!'],
  put: ['Aww.', 'Hey, I was looking at that!', 'Fine. Bye, then.'],
};
// "excuse me!" (somebody waving you over); and when you don't come
const HAIL = ['Excuse me! A moment?', 'Sorry, have you got a second?', 'Ah, excuse me, young one!', 'Pardon me, can I ask you something?', 'Hello! Sorry to bother you.', 'Excuse me, you\'re from round here, aren\'t you?', 'Ah! You, from the garage! A moment?'];
const NEVERMIND = ['...Never mind.', 'Ah, they didn\'t hear me.', 'Hm. Busy, I suppose.', 'Oh well. I\'ll ask someone else.', 'Young people, always in a hurry.'];
// small favours somebody waves you over for: [their line, your answers, their thanks]
const FAVOURS = [
  (g) => ['Excuse me, what time is it? My watch has stopped.', [`It's ${g.clock?.time || 'about noon'}.`, 'Sorry, no idea.'], ['Already! Thank you.', 'Never mind.']],
  () => ['Is Mikawa-ya open today? The sweet shop?', ['Yes, the lady\'s in.', 'I think so?'], ['Good. My grandson wants ramune. Again.', 'I\'ll go and see.']],
  () => ['Have you seen a grey cat with a bent tail? He\'s called Kuro. He\'s not black, don\'t ask.', ['Only the calico that hangs round the garage.', 'Sorry, not today.'], ['A calico... no, Kuro hates calicos. Thank you.', 'He\'ll come home when he\'s hungry.']],
  () => ['The bus to Morio Station, does it stop on this lane?', ['No, on the main road. Through the underpass.', 'No idea, sorry.'], ['The main road. Thank you!', 'I\'ll ask at the corner.']],
  () => ['Could you tell me if my collar\'s straight? Job interview.', ['Straight. You look sharp.', 'A little to the left... there.'], ['Thank you. Wish me luck!', 'Thanks! Wish me luck!']],
  () => ['Is there a public phone round here? Mine\'s a ten-yen call, I promise.', ['By the tobacco stand at the corner.', 'Not on this lane, sorry.'], ['The corner. Thank you!', 'I\'ll try the station.']],
  () => ['Sorry, can you read this address? The ink\'s run. Two-chome, is it?', ['Two-chome. That\'s past the underpass.', 'Could be Three-chome. Hard to say.'], ['Past the underpass. Thank you.', 'I\'ll ask at the police box.']],
  () => ['Do you know if the bathhouse is open tonight? Kotobuki-yu?', ['Every night but Monday.', 'I\'m not sure, sorry.'], ['Not Monday. Right. Thanks.', 'I\'ll walk past and look.']],
  () => ['Excuse me, the post goes from that red box? When\'s the last pick-up?', ['Five o\'clock, it says on the front.', 'No idea, sorry.'], ['Five. I can make that. Thanks!', 'I\'ll read it myself, then.']],
  () => ['Could you hold this a second? I\'ve got a stone in my shoe.', ['Sure, go on.', 'Sorry, my hands are full.'], ['There. Thank you. That was killing me.', 'No, no, it\'s fine.']],
  () => ['Which way is the river from here? I always come out wrong.', ['West, through the underpass by the sweet shop.', 'Somewhere west? I\'d ask at the corner.'], ['West. Thank you!', 'West. All right.']],
  () => ['Is it true you\'ve got a machine that takes the old 100-yen coins?', ['Every machine does.', 'Try it and see.'], ['Ha! I\'ve got a jar of them at home.', 'Maybe I will.']],
  // quick questions about the shop and the neighbourhood
  () => ['Are you open on Sunday? My grandson\'s visiting.', ['Ten till seven.', 'Sundays, yes. Bring him.'], ['Ten. I\'ll tell him. He\'ll have me there at nine.', 'I will. He\'ll empty my purse.']],
  () => ['How much is a turn on those machines of yours?', ['One or two hundred yen, depending on the machine.', 'The price is on each one. Come and look.'], ['Two hundred! In my day a whole comic cost thirty. Thank you.', 'I might, I might.']],
  () => ['Do you buy old toys? There\'s a box of tin robots in my attic.', ['I\'d love to see them.', 'Sorry, I only sell capsules.'], ['I\'ll bring them round one day, then. If my back lets me.', 'Ah well. They can go to my nephew.']],
  () => ['Sorry, is there anywhere round here to sit down? My legs are gone.', ['There\'s a bench in the park, through the passage.', 'The steps by the shrine, maybe.'], ['The park. Thank you, dear.', 'The shrine steps. Yes, yes.']],
  () => ['Is there somewhere cheap for lunch round here?', ['The soba place by the station. Quick and cheap.', 'The bakery does a good curry bread.'], ['Soba. Perfect, thank you!', 'Curry bread! Yes.']],
  () => ['Is there a chemist on this lane? I need something for a headache.', ['Past the underpass, by the station.', 'Not that I know of, sorry.'], ['By the station. Thanks.', 'I\'ll keep looking.']],
  () => ['Excuse me, do you know if the shrine festival is this weekend or next?', ['Next weekend, I think.', 'No idea, sorry.'], ['Next weekend. Good, my yukata\'s still at the cleaner\'s.', 'I\'ll ask the priest.']],
  () => ['Do you sell batteries? My radio\'s died in the middle of the baseball.', ['No, but Mikawa-ya has them.', 'Sorry, only capsules.'], ['Mikawa-ya. Quick, before the ninth inning!', 'Ah, no. Never mind.']],
];
// a few words in passing, from people who know the shop (or know of it)
const ASIDES = {
  kid: ['Are you the gacha-ya? Really?', 'My brother got a gold one from your machine!', 'When are the new ones coming?', 'My mum says I\'m not allowed any more capsules.', 'Do you get to open all the ones nobody wants?',
    'I saw a cat asleep on top of your machine this morning.', 'Is it true the gold ones glow in the dark?', 'Gonta says he knows how to get the secret one. He doesn\'t.', 'I\'m saving up. Three more days without sweets.'],
  young: ['You\'re the one who took over the garage, right?', 'My little sister won\'t shut up about your machines.', 'I walk past every day and say I\'ll try one.', 'Your shop sign\'s crooked, you know.',
    'I got the same one three times last week. Three!', 'The old man used to give us the cracked capsules for free.', 'You open at ten, right? I\'ll come before cram school.', 'Do you ever get robot ones? My friend only wants robots.'],
  adult: ['Taking over from your grandfather, then? Good for you.', 'My boy spends his whole allowance at yours.', 'The lane\'s busier since you opened up again.', 'Your grandfather fixed my bicycle once. Wouldn\'t take a yen.',
    'My daughter has six of your little figures on her school bag.', 'Shop doing all right? Good, good.', 'Mind the corner by the tobacco stand. The delivery vans take it too fast.', 'Tell your grandfather Yoshida from the print shop says hello.'],
  old: ['Your grandfather used to sweep this whole lane, you know. Every morning.', 'You look like him round the eyes.', 'How\'s your grandfather keeping? He never took a day off in his life, that man.', 'I remember when that garage sold paraffin.', 'Keep the children off the road, won\'t you.',
    'He mended half the lane\'s bicycles in that garage, your grandfather.', 'Make sure you eat properly. You young people live on bread rolls.', 'My knees say rain tomorrow. They\'re never wrong.', 'Is that your radio in the mornings? Turn it up a bit, I like that programme.'],
};

export class Ambient {
  constructor(game, sys) {
    this.game = game;
    this.sys = sys;
    this.t = 0;
    this.chkT = 2;
    this.cool = { remark: 6, weather: 25, shop: 15, favour: 50, follow: 20, event: 0, aside: 20, pace: 12 };
    this.followers = [];
    this.favour = null;
    // outT / nearT / nearFreeT: real seconds out on the lane / with somebody within 8 m / that, outside an encounter (soak rates)
    this.stats = { remarks: 0, stares: 0, blocks: 0, follows: 0, favours: 0, favoursDone: 0, weather: 0, shop: 0, events: 0, asides: 0, lines: 0, outT: 0, nearT: 0, nearFreeT: 0 };
    this.said = new Set(); this.saidDay = -1; // lines said today (no line twice in a game day)
    this.accT = 0;
    const ev = game.events;
    ev.on('pull', () => this.event(PULL, 6));
    ev.on('machineRestock', () => this.event(RESTOCK, 7));
  }
  get k() { return SCALE[this.sys.rate] ?? 1; }

  /** People of the street we may talk through (not in an encounter, not busy, visible). */
  people() {
    const Pd = this.game.pedestrians;
    return (Pd?.list || []).filter((p) => !p.encounter && !p.talking && p.h.root.visible && p.state !== 'enc_follow' && p !== this.favour?.p);
  }
  quiet() {
    const g = this.game;
    return !g.story?.done || g.cutscene?.active || g.talk?.active || g.pc?.active || g.dressing?.isOpen || g.places?.where || g.uiOpen || g.timeStop?.frozen;
  }
  /** A line from the list nobody's said today (null: they've all been said; nothing then). */
  fresh(list) {
    if (!list?.length) return null;
    const day = this.game.clock?.day ?? 1;
    if (this.saidDay !== day) { this.saidDay = day; this.said = new Set(); }
    const L = list.filter((t) => !this.said.has(t));
    return L.length ? pick(L) : null;
  }
  /** Say a line through the street (rate-limited); true if it was said. */
  say(p, text, style = 'say') {
    const Pd = this.game.pedestrians;
    if (!Pd || !text) return false;
    const ok = Pd.sayNear(p, text, style);
    if (ok) {
      this.said.add(text);
      this.stats.lines++; p.h.setExpression?.(/!|\?/.test(text) ? 'surprised' : 'smile', 2); if (!p.h.currentGesture && Math.random() < 0.4) p.h.gesture?.(/\?/.test(text) ? 'point' : 'talk'); }
    return ok;
  }
  /** Can p see you right now (you're in front of them and they're on your screen)? */
  facing(p, maxD) {
    const g = this.game, r = p.h.root.position, pl = g.player.pos;
    const dx = pl.x - r.x, dz = pl.z - r.z, d = Math.hypot(dx, dz);
    if (d > maxD || d < 0.6) return false;
    const yaw = r.rotation?.y ?? p.h.root.rotation.y;
    if ((Math.sin(yaw) * dx + Math.cos(yaw) * dz) / d < -0.1) return false; // behind them
    return onScreen(g.camera, r.x, r.z);
  }
  held() {
    const it = this.game.held?.item;
    if (!it) return null;
    if (it.kind === 'tool') {
      const id = it.data.id, f = FOODS[id];
      if (f) return f.drunk > 0 ? 'alcohol' : f.how === 'eat' || f.how === 'slurp' ? 'food' : 'drink';
      return HELD[id] ? id : null;
    }
    return HELD[it.kind] ? it.kind : null;
  }

  update(dt) {
    this.t += dt;
    for (const k in this.cool) if (k !== 'pace') this.cool[k] -= dt;
    this.tickFollowers(dt);
    this.tickFavour(dt);
    this.accT += dt;
    if ((this.chkT -= dt) > 0) return;
    this.chkT = 0.3;
    const acc = this.accT; this.accT = 0;
    const k = this.k;
    if (!k || this.quiet()) { if (this.followers.length) this.endFollow(); return; }
    const g = this.game, pl = g.player.pos, out = !!this.sys.areaAt(pl) || regionOf(pl) === 'lane';
    if (!out) { if (this.followers.length) this.endFollow(); return; }
    const L0 = this.people();
    this.stats.outT += acc;
    // (the shared gap only runs down while somebody's about and nothing else is on: an empty lane saves nothing up)
    if (L0.some((p) => Math.hypot(p.h.root.position.x - pl.x, p.h.root.position.z - pl.z) < 8)) { this.stats.nearT += acc; if (!this.sys.active) { this.stats.nearFreeT += acc; this.cool.pace -= acc; } }
    const enc = !!this.sys.active;
    // staring at someone close, or standing in their way
    const cam = g.camera;
    cam.getWorldDirection(_f);
    for (const p of L0) {
      const r = p.h.root.position, d = Math.hypot(pl.x - r.x, pl.z - r.z);
      if (d < 4.5 && !p.encStared) {
        p.h.headTop?.(_v) ?? _v.set(r.x, 1.5, r.z);
        _v.sub(cam.position);
        const dist = _v.length() || 1;
        if (_v.dot(_f) / dist > 0.985 && this.facing(p, 4.5)) p.encStareT = (p.encStareT || 0) + 0.3; else p.encStareT = Math.max(0, (p.encStareT || 0) - 0.15);
        if (p.encStareT > 2.4) { p.encStared = true; if (this.say(p, this.fresh(L(STARE, p)))) { this.stats.stares++; p.h.gesture?.('shrug'); } }
      }
      if ((p.blockT || 0) > 2.8 && !p.encBlocked) { p.encBlocked = true; if (this.say(p, this.fresh(L(BLOCK, p)), 'shout')) this.stats.blocks++; }
    }
    if (enc) return;
    // one line per look round (each passer-by gets one chance at each kind; a cooldown starts once somebody spoke)
    let spoke = false;
    // what you're holding
    const h = this.held();
    if (h && this.cool.remark <= 0) {
      const cand = L0.filter((p) => !p.encRemark && this.facing(p, 3.4));
      if (cand.length && Math.random() < 0.5 * k) {
        const p = pick(cand), lines = L(HELD[h], p);
        p.encRemark = true;
        if (lines && this.say(p, this.fresh(lines))) { spoke = true; this.stats.remarks++; this.cool.remark = rnd(14, 26) / k; }
      }
    }
    // kids tag along when you walk the lane with a figure
    if (h === 'toy' && this.cool.follow <= 0 && this.followers.length < 2 && regionOf(pl) === 'lane' && pl.z > 6 && pl.z < 14.3) {
      const kids = L0.filter((p) => (p.kind === 'kid' || p.kind === 'schoolboy' || p.kind === 'schoolgirl') && p.state === 'stroll' && !p.mate && !p.encFollowed && this.facing(p, 7));
      if (kids.length && Math.random() < 0.6 * k) this.startFollow(pick(kids));
      this.cool.follow = rnd(8, 14) / k;
    }
    // the unprompted lines below share one gap (about one every 40-60 s with people near, at Normal), so they never
    // bunch up on top of the street's own hellos
    if (this.cool.pace > 0) return;
    // a few words in passing about the shop, your grandfather, the lane
    if (!spoke && this.cool.aside <= 0) {
      const cand = L0.filter((p) => (p.state === 'stroll' || p.state === 'errand') && !p.encAside && this.facing(p, 3.8));
      if (cand.length) {
        const p = pick(cand);
        p.encAside = true;
        if (Math.random() < 0.6 * Math.min(1, k) && this.say(p, this.fresh(L(ASIDES, p)))) {
          spoke = true; this.stats.asides++; this.cool.aside = rnd(35, 70) / k;
          p.lookAt = g.camera.position; setTimeout(() => { if (p.lookAt === g.camera.position) p.lookAt = null; }, 2500);
        }
      }
    }
    // the weather (only when somebody's near enough to say it to you)
    if (!spoke && this.cool.weather <= 0) {
      const w = this.weatherKind();
      const cand = w && L0.filter((p) => groupOf(p) !== 'kid' && !p.encWeather && this.facing(p, 4.5));
      if (cand?.length) { const p = pick(cand); p.encWeather = true; if (Math.random() < 0.65 && this.say(p, this.fresh(WEATHER[w]))) { spoke = true; this.stats.weather++; this.cool.weather = rnd(40, 75) / k; } }
    }
    // the shop, seen from the lane in front of it
    if (!spoke && this.cool.shop <= 0 && Math.abs(pl.x) < 9 && pl.z < 11) {
      this.cool.shop = 4; // (nobody to say it: look again in a few seconds)
      const s = this.shopKind();
      const cand = s && L0.filter((p) => Math.abs(p.h.root.position.x) < 6 && p.h.root.position.z > 5.6 && p.h.root.position.z < 9.5 && this.facing(p, 7));
      if (cand?.length && Math.random() < 0.6) { const p = pick(cand), lines = L(SHOP[s], p); if (lines && this.say(p, this.fresh(lines))) { spoke = true; this.stats.shop++; this.cool.shop = rnd(30, 60) / k; } }
    }
    // a favour
    if (!spoke && this.cool.favour <= 0 && !this.favour && !g.talk?.quickList?.length) {
      this.cool.favour = 4; // (nobody about who could ask: look again in a few seconds)
      const cand = L0.filter((p) => p.state === 'stroll' && !p.mate && !p.encFavour && groupOf(p) !== 'kid' && this.facing(p, 9) && Math.hypot(p.h.root.position.x - pl.x, p.h.root.position.z - pl.z) > 2.5);
      if (cand.length && Math.random() < 0.7 && this.askFavour(pick(cand))) { this.cool.favour = rnd(100, 170) / k; spoke = true; }
    }
    if (spoke) this.cool.pace = rnd(36, 52) / k;
  }

  weatherKind() {
    const w = this.sys.weather(), s = this.game.calendar?.season?.() || 'spring', h = this.game.clock?.hours ?? 12;
    if (s === 'winter' && (h < 10 || h > 16)) return 'cold';
    return WEATHER[w] ? w : null;
  }
  shopKind() {
    const g = this.game, open = !!g.sim?.isOpen?.(), h = g.clock?.hours ?? 12;
    const ms = (g.machines || []).filter((m) => !m.data.broken);
    if (open && ms.some((m) => !m.data.stock?.length)) return Math.random() < 0.5 ? 'soldout' : 'open';
    if (open) return (g.pedestrians?.list || []).filter((p) => p.state === 'queue' || p.state === 'goIn').length >= 2 ? 'busy' : 'open';
    if (h >= 10 && h < 18 && ms.length) return 'closed';
    return null;
  }

  /** Something you did: the nearest person who saw it says something. */
  event(T, r) {
    if (!this.k || this.quiet() || this.cool.event > 0 || this.sys.active) return;
    const pl = this.game.player.pos;
    const cand = this.people().filter((p) => this.facing(p, r)).sort((a, b) => a.h.root.position.distanceTo(pl) - b.h.root.position.distanceTo(pl));
    if (!cand.length || Math.random() > 0.55 * this.k) return;
    const p = cand[0];
    if (this.say(p, this.fresh(L(T, p)))) { this.stats.events++; this.cool.event = rnd(20, 40) / this.k; }
  }

  // ---- kids following you
  startFollow(p) {
    p.encFollowed = true;
    p.state = 'enc_follow';
    p.encFollow = { t: 0, rT: 0, side: Math.random() < 0.5 ? -1 : 1, said: 0 };
    this.followers.push(p);
    this.stats.follows++;
    this.say(p, this.fresh(FOLLOW.start));
  }
  tickFollowers(dt) {
    if (!this.followers.length) return;
    const g = this.game, Pd = g.pedestrians, pl = g.player.pos;
    const h = this.held();
    for (const p of this.followers.slice()) {
      if (!Pd.list.includes(p) || p.state !== 'enc_follow') { this.followers.splice(this.followers.indexOf(p), 1); continue; }
      const F = p.encFollow;
      F.t += dt;
      const r = p.h.root.position, d = Math.hypot(pl.x - r.x, pl.z - r.z);
      // the figure's put away, you went off the lane, into the shop, too far, or long enough
      if (h !== 'toy' || regionOf(pl) !== 'lane' || pl.z < 6.0 || pl.z > 14.4 || d > 12 || F.t > rnd(22, 32) || this.sys.active) { this.release(p, this.fresh(h !== 'toy' ? FOLLOW.put : FOLLOW.end)); continue; }
      if ((F.rT -= dt) > 0) continue;
      F.rT = 0.4;
      // half a step behind you and to one side, on the lane
      const yaw = Math.atan2(r.x - pl.x, r.z - pl.z);
      const q = new THREE.Vector3(pl.x + Math.sin(yaw + F.side * 0.5) * 1.7, 0, pl.z + Math.cos(yaw + F.side * 0.5) * 1.7);
      clampTo('lane', q);
      const dq = Math.hypot(q.x - r.x, q.z - r.z);
      if (dq > 0.45) { p.path = [q]; p.goSpeed = Math.min(2.6, Math.max(1.0, d > 3 ? 2.2 : 1.3)); p.face = null; } else { p.path = []; p.face = Math.atan2(pl.x - r.x, pl.z - r.z); }
      p.lookAt = g.camera.position;
      if (F.t > 5 + F.said * 7 && F.said < 2 && d < 4) { F.said++; this.say(p, this.fresh(FOLLOW.during)); }
    }
  }
  release(p, line) {
    const Pd = this.game.pedestrians, i = this.followers.indexOf(p);
    if (i >= 0) this.followers.splice(i, 1);
    if (!Pd.list.includes(p)) return;
    if (line) this.say(p, line);
    p.lookAt = null;
    // some of them want one of their own now
    if (this.game.sim?.isOpen?.() && Math.random() < 0.4) { p.wantsIn = true; p.visited = false; }
    Pd.walkOn(p);
  }
  endFollow() { for (const p of this.followers.slice()) this.release(p, null); }

  // ---- "excuse me, a moment?"
  askFavour(p) {
    const day = this.game.clock?.day ?? 1;
    if (this.favDay !== day) { this.favDay = day; this.favUsed = new Set(); }
    const free = FAVOURS.map((f, i) => i).filter((i) => !this.favUsed.has(i));
    if (!free.length) return false;
    const fi = pick(free);
    this.favUsed.add(fi);
    const [line, answers, thanks] = FAVOURS[fi](this.game);
    p.encFavour = true;
    p.wait = 14; p.path = p.path || [];
    p.face = Math.atan2(this.game.player.pos.x - p.h.root.position.x, this.game.player.pos.z - p.h.root.position.z);
    p.lookAt = this.game.camera.position;
    p.h.gesture?.('beckon');
    const hail = this.fresh(HAIL) || 'Excuse me!';
    this.said.add(hail);
    this.game.pedestrians.say(p.h, hail, 2.4);
    this.favour = { p, line, answers, thanks, t: 0, asked: false };
    this.stats.favours++;
    return true;
  }
  tickFavour(dt) {
    const F = this.favour;
    if (!F) return;
    const g = this.game, Pd = g.pedestrians, p = F.p;
    F.t += dt;
    if (!Pd.list.includes(p)) { this.favour = null; return; }
    const r = p.h.root.position, d = Math.hypot(g.player.pos.x - r.x, g.player.pos.z - r.z);
    if (!F.asked) {
      p.wait = Math.max(p.wait, 1);
      if (d < 2.8 && !g.talk?.active && !g.talk?.quickList?.length && !this.sys.active) {
        F.asked = true;
        p.wait = 20;
        // (their question stays up over them until you answer)
        const ln = g.bubbles?.say(p.h, F.line, { hold: true, style: 'say', onChar: Pd.voiceOf(p.h) });
        p.h.gesture?.('talk');
        g.talk.quick(p, F.answers, { time: 9 }).then((i) => {
          const b = ln?.line;
          if (b && !b.closing && !b.dead) b.life = b.t + 1.2;
          if (!Pd.list.includes(p)) { this.favour = null; return; }
          if (i >= 0) {
            const at = () => { g.camera.getWorldDirection(_v); return g.camera.position.clone().addScaledVector(_v, 0.9).add(new THREE.Vector3(0, -0.3, 0)); };
            g.bubbles?.say(at, F.answers[i], { style: 'me', dur: 2.2 });
            setTimeout(() => { if (Pd.list.includes(p)) { Pd.say(p.h, F.thanks[i] || F.thanks[0], 2.6); p.h.nod?.(0.6); } }, 1100);
            this.stats.favoursDone++;
            g.progress?.addXP?.(2, 'favour');
          } else { const nm = this.fresh(NEVERMIND); if (nm) { this.said.add(nm); Pd.say(p.h, nm, 2); } else p.h.gesture?.('shrug'); }
          p.wait = 2.2; p.lookAt = null; p.face = null;
          this.favour = null;
        });
      } else if (F.t > 10 || this.quiet()) {
        // you didn't come over
        const nm = this.fresh(NEVERMIND);
        if (nm) { this.said.add(nm); Pd.say(p.h, nm, 2); } else p.h.gesture?.('shrug');
        p.wait = 0; p.lookAt = null; p.face = null;
        this.favour = null;
      }
    } else if (F.t > 40) this.favour = null;
  }
}
