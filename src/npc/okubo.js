// Mr. Okubo, Sakura Heights 103 (next door to your flat): a night-shift taxi driver in his fifties, white shirt and
// navy vest, greying, always short of sleep. His dog is Iggy, a nine-year-old Boston terrier who leads every walk and
// works for coffee gum (src/life/jobs/iggy.js). Mornings and late afternoons he's out in the yard with a can of coffee;
// the rest of the day he sleeps (the night he drives). Once you've walked Mrs. Sato's Pochi, he comes over to ask you to
// walk Iggy: the side quest 'iggy_walk' (then a daily walk for ¥700, taken from the step by his door).
//   OKUBO (a lane roster entry, pushed into ROSTER by src/plugins/sidejobs.js)   IGGY_QUEST
import { opener, SPOTS } from './roster.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];

// his spots: his door (103) and the yard in front of Sakura Heights, by the bicycles
Object.assign(SPOTS, { doorOkubo: [21.7, 2.4, 0], okuboYard: [20.35, 3.95, -0.3] });

const unlocked = (g) => (g.life?.jobs?.s?.done?.dog || 0) >= 1;
const q = (g) => g.sideQuests;
const asleep = (L) => L.hour >= 10.5 && L.hour < 16.5;

const backstory = [
  'A fare left him on my back seat. Nine years ago. A cardboard box with holes in the lid, and nobody came back for it.',
  'I handed him in at the police box as lost property. They said three months, then the pound.',
  'I went back the next morning and signed for him. Like an umbrella.',
];

/** The offer (also what he says when he comes knocking at your shutter). */
const offer = {
  start: [
    'You walked Mrs. Sato\'s shiba, didn\'t you? She told the whole building.',
    'I need a favour. I\'m on doubles this week, and Iggy needs his walk.',
    { choose: [
      { text: 'Sure. Who\'s Iggy?', then: [
        'My dog. Boston terrier. Nine years old, and he doesn\'t like anybody.',
        'He decides where you go. Let him. Drag him and he sits down, and that\'s the end of the walk.',
        'If he digs in, give him a piece of coffee gum. Only the old sugar kind. The sugar-free stuff is poison for dogs, the vet says.',
        'Mikawa-ya keeps it by the till. Brown pack.',
        { quest: 'iggy_walk' },
        'Bags are clipped to his leash. He\'ll be on the step by my door. Two thousand yen.',
        'And watch him by the road. He goes for bicycles.',
      ] },
      { text: 'Why coffee gum?', then: [
        'I chewed it on the night roads to stay awake. He learned to go through my shirt pocket.',
        'Now it\'s the only thing he\'ll do anything for. Will you walk him or not?',
        { choose: [{ text: 'All right, I\'ll walk him.', then: ['Good. Mikawa-ya, by the till, brown pack. Sugar gum, not sugar-free.', { quest: 'iggy_walk' }, 'He\'s on the step by my door. Two thousand yen. And keep him off the road.'] }, { text: 'Not today.', then: ['Fine. He\'s not going anywhere.'] }] },
      ] },
      { text: 'Not today, sorry.', then: ['Fine. He\'s not going anywhere. Neither am I, apparently.'] },
    ] },
  ],
};

export const IGGY_QUEST = {
  id: 'iggy_walk', title: 'Iggy leads', giver: 'okubo', giverName: 'Mr. Okubo', color: '#c86a4a',
  steps: [
    { text: 'Buy coffee gum at Mikawa-ya', sub: 'Brown pack, by the till', check: (g) => g.held.has('coffee_gum') || (g.state.iggy?.gum || 0) > 0 },
    { text: 'Pick up Iggy at Sakura Heights 103', sub: 'On the step by Mr. Okubo\'s door', check: (g) => g.life?.jobs?.active?.def.id === 'iggy' && g.life.jobs.active.stage !== 'porch' },
    { text: 'Let Iggy lead the way', sub: 'He knows where he\'s going', on: 'iggy', test: (e) => e.what === 'park' },
    { text: 'Clean up after him', sub: 'Scoop it, tie it, bin it', on: 'iggy', test: (e) => e.what === 'binned' },
    { text: 'Bring Iggy home', sub: 'Tie him up on his step', check: (g) => (g.state.iggy?.walks || 0) >= 1 },
  ],
  reward: { money: 2000, text: 'Iggy\'s walk: ¥700 a day' },
};

export const OKUBO = {
  id: 'okubo', name: 'Mr. Okubo', role: 'Taxi driver (Sakura Heights 103)', stranger: 'the tired man from 103', color: '#c86a4a',
  look: 'okubo', voice: { base: 135, duty: 0.5 }, tts: { pitch: 0.78, rate: 0.9 }, speed: 0.85,
  door: 'doorOkubo', spot: 'okuboYard',
  hours: [[7.5, 10.5, 'spot'], [10.5, 16.5, 'home'], [16.5, 18.5, 'spot'], [18.5, 7.5, 'home']],
  visit: 0.04,
  lines: {
    idle: ['...', 'Twelve hours on the Meiji-dori. My back.', 'Morning. Is it morning?', 'Iggy. Don\'t look at me like that.', 'One more can of coffee and I\'m going to bed.'],
    visit: ['My nephew collects these. I don\'t get it.'],
    win: ['Huh. Not bad.'], meh: ['Figures.'],
    home: ['Right. Bed.', 'Time to go to work.'],
    slapped: ['What the hell was that for?', 'Do that in my cab and you walk.'],
    remember: ['You hit me once. I drive drunks home every night; I\'ve had worse. Still.'],
    discover: ['Huh.'],
  },
  idle(L, n, dt) {
    n.look = n.playerDist < 4 ? 'player' : null;
    n.idleT = (n.idleT ?? 6) - dt;
    if (n.idleT <= 0) { n.idleT = 9 + Math.random() * 8; if (n.playerDist < 10) n.say(pick(n.def.lines.idle)); }
  },
  knock(L, n) {
    const g = L.game, Q = q(g);
    if (!Q || Q.isActive('iggy_walk') || Q.isDone('iggy_walk') || !unlocked(g) || L.mem.rel('okubo') < 0) return null;
    if (L.hour < 8 || L.hour >= 12) return null;
    return { id: 'iggy', call: 'Hello? Sorry. Anyone in? It\'s Okubo, from next door.', sub: 'Mr. Okubo from 103', leave: 'Never mind.', script: offer };
  },
  chat(L, n, { first }) {
    const g = L.game, Q = q(g);
    if (n.knocking?.script) return { start: [...opener(L, n, { first, firstHello: ['Okubo. Hundred and three, next door to you. I drive a taxi, nights.'] }), ...n.knocking.script.start] };
    const quest = Q?.isActive('iggy_walk'), done = Q?.isDone('iggy_walk'), step = quest ? Q.stepIndex('iggy_walk') : -1;
    return { start: [
      ...opener(L, n, {
        first, firstHello: ['Okubo. Hundred and three, next door to you. I drive a taxi, nights.', 'If you hear the door at six in the morning, that\'s me. Sorry.'],
        hello: asleep(L) ? ['...I was asleep. Night shift. What is it?'] : ['Morning. Or whatever it is.', 'Oh. Hey.', 'Hey, neighbour.'],
      }),
      { if: () => !quest && !done && unlocked(g), then: [...offer.start, { end: 'offer' }] },
      { if: () => quest && step === 0, then: ['Coffee gum, Mikawa-ya, by the till. Brown pack. Then he\'s yours.'] },
      { if: () => quest && step >= 1, then: [pick(['How\'s he behaving? Don\'t answer that.', 'Let him lead. I mean it.'])] },
      { choose: [
        { text: 'How did you end up with Iggy?', then: backstory },
        { text: 'Why is he called Iggy?', then: ['The lad at the police box named him. Said he had the face of a rock singer.', 'I never asked which one.'] },
        { if: () => done, text: 'Same walk tomorrow?', then: ['If you want it. He\'s on the step most days, nine till half past five. Seven hundred yen.', 'It\'s what I can do on what the cab makes.'] },
        { text: 'Long night?', then: [pick(['Shinjuku to Hachioji at three in the morning. He slept the whole way and paid in coins.', 'A woman cried from Ikebukuro to Akabane. I didn\'t ask. She tipped well.', 'Quiet. Too quiet. I drank four cans of coffee.'])] },
        { text: 'See you, Mr. Okubo.', then: [asleep(L) ? 'Mm. Going back to bed.' : 'Yeah.'] },
      ] },
    ] };
  },
  quests: [IGGY_QUEST],
};
