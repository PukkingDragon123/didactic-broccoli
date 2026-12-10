// Fishing at the river by the shrine (owner: "Pepsi teaches you to fish at the river by the shrine and sells the
// basics; catch, bring home to the tank or pond, feed bread crumbs or the fish dies. Nothing else.").
//   - Pepsi (src/fishing/pepsi.js) fishes off the floodplain below the shrine mornings and evenings. Talk to him and he
//     teaches you: his first cast, the one time you see his Stand (src/fishing/stand.js), then his old bamboo rod and
//     a tin of worms for you; a short forced lesson (the guide card, headed "Pepsi", and his shouts from the bank):
//     cast, watch the float, strike, a sure funa; then the bucket and the crumbs. That's fishing unlocked.
//   - Fishing (src/fishing/cast.js): cast from the bank, wait, strike when the float goes under; eight species by the
//     hour and the rod (src/fishing/species.js). With a bucket in your slots the catch goes in it (five at most);
//     without, it goes back.
//   - His stall (two crates, a price board): worms ¥200, crumbs ¥50, a bucket ¥500, a spare bamboo rod ¥1,200 and, after five fish, a
//     spinning rod and reel ¥4,800. Cash, to the tin.
//   - Home (src/fishing/homes.js): an Aquarium or a Koi Basin from the furniture catalogue. Tip the bucket in, feed them
//     crumbs once a day; two whole days without and a fish dies (one quiet line).
// Saved: game.state.fishing = { met, lesson (0 none, 1 rod in hand, 2 cast landed, 3 caught: the bucket talk, 4 done),
//   total, caught: { sp: n }, best: { sp: cm }, kept: [{ uid, sp, cm, home, fed, born }], seq, died, diedTold,
//   standSeen, reelOffered, pending }.
// Debug: dbg.fishing (state, go, pepsi, meet, lesson, cast, bite, strike, tank, home, pour, feed, day, closeCard...).
import * as THREE from 'three';
import { Game } from '../game/Game.js';
import { ensureState } from '../game/stateExt.js';
import { audio, SOUNDS } from '../core/audio.js';
import { ROSTER } from '../npc/roster.js';
import { riverGround } from '../npc/riverside.js';
import { R, groundAt } from '../world/River.js';
import { lpModel } from '../kit/place.js';
import { payCash } from '../places/money.js';
import { TOOLS } from '../data/tools.js';
import { SHOP, ROD, RODS, BAIT_USES, CRUMB_USES, BUCKET_CAP } from '../fishing/gear.js';
import { PEPSI, PEPSI_SPOT, STALL, pepsiScript } from '../fishing/pepsi.js';
import { SPECIES, rollSize } from '../fishing/species.js';
import { Caster } from '../fishing/cast.js';
import { Homes } from '../fishing/homes.js';
import { Ripples } from '../fishing/fx.js';
import { playStandScene, standPortrait, STAND_NAME, STAND_STATS } from '../fishing/stand.js';
import { showStandCard } from '../jojo/standCard.js';
import { propMesh } from '../world/props.js';
import { spinIcons } from '../ui/spinIcons.js';
import { drawAlagard, drawPS } from '../gfx/pixelSans.js';
import { FURNITURE } from '../build/catalogue.js';

// Pepsi joins the lane's cast (read when the Lane is built, in the people plugin's install)
if (!ROSTER.some((d) => d.id === PEPSI.id)) ROSTER.push(PEPSI);

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const sfx = (n, o) => { try { audio.play(n, o); } catch { /* audio not ready */ } };
const yen = (n) => '¥' + n.toLocaleString('en-US');
const PRICE_W = 0.44, PRICE_H = 0.3, PRICE_PPM = 600; // the price board's print (m, texels a metre)

// the bite (a plunk and the float's two quick dips) and the reel's ratchet: 8-bit like the rest
if (!SOUNDS.fishBite) SOUNDS.fishBite = (a, t, o) => {
  a.burst(o, t, { dur: 0.16, vol: 0.3, type: 'lowpass', f: 600, f2: 220 });
  a.tone(o, t + 0.01, { type: 'square', f: 540, f2: 250, dur: 0.08, vol: 0.09 });
  a.tone(o, t + 0.11, { type: 'square', f: 430, f2: 170, dur: 0.11, vol: 0.09 });
};
if (!SOUNDS.reelSpin) SOUNDS.reelSpin = (a, t, o) => { for (let i = 0; i < 7; i++) a.burst(o, t + i * 0.042, { dur: 0.014, vol: 0.1 - i * 0.008, type: 'highpass', f: 3600 }); };

export function install(game) {
  const g = game;
  if (g.visiting) return;
  ensureState(g, 'fishing', { v: 1, met: false, lesson: 0, total: 0, caught: {}, best: {}, kept: [], seq: 1, died: 0, diedTold: 0, standSeen: false, reelOffered: false, pending: null });
  Game.late.push(late);
}

function late(game) {
  const g = game;
  if (g.visiting || !g.river || !g.lane || g.fishing) return;
  const F = g.fishing = new Fishing(g);
  g.lane.extras.push(riverGround(g.lane, ['pepsi']));
  hook(g, F);
  Game.updaters.push((gg, dt) => F.update(dt));
  g.events.on('newDay', () => F.homes.newDay(F.day()));
  debug(g, F);
}

const hitMat = new THREE.MeshBasicMaterial({ visible: false });

class Fishing {
  constructor(game) {
    const g = this.game = game;
    this.st = g.state.fishing;
    this.st.kept ||= [];
    this.caster = new Caster(this);
    this.homes = new Homes(this);
    this.ripples = new Ripples(g.scene);
    this.wantLesson = false;
    this.pepsiLook = V(-59.6, R.YW, PEPSI_SPOT[1] + 0.2);
    this.buildStall();
  }
  day() { return this.game.clock?.day ?? 1; }
  get pepsi() { return this.game.lane?.npc('pepsi') || null; }
  events(name, d) { this.game.events.emit('fishing:' + name, d); }
  busyNear() { return this.caster.active; }
  windowBonus() { return 1; }

  // ---------------------------------------------------------------- bait, the bucket, crumbs
  baitSlots() { return this.game.held.slots.map((s, i) => [s, i]).filter(([s]) => s?.kind === 'tool' && s.data.id === 'bait_tin'); }
  baitLeft() { return this.baitSlots().reduce((n, [s]) => n + (s.data.uses ?? 0), 0); }
  useBait() {
    const g = this.game, [x] = this.baitSlots().filter(([s]) => (s.data.uses ?? 0) > 0);
    if (!x) return;
    const [s, i] = x;
    s.data.uses = (s.data.uses ?? 1) - 1;
    if (s.data.uses <= 0) { g.held.consume(i); g.monologue?.say('That was the last worm.', { force: true }); }
  }
  inBucket() { return this.st.kept.filter((f) => f.home === 'bucket'); }
  /** Into a free slot, or (hands full) set down at your feet. */
  giveOrDrop(id, extra = {}) {
    const g = this.game;
    if (g.held.giveTool(id, extra)) return true;
    const p = g.player.pos;
    g.items.spawnTool({ id, ...extra }, V(p.x + 0.35, p.y + 0.05, p.z + 0.2), Math.random() * 6);
    return false;
  }
  hasBucket() { return this.game.held.has('fish_bucket'); }
  owns(id) { return this.game.held.has(id) || [...this.game.items.list].some((e) => e.kind === 'tool' && e.data.id === id); }

  /** Pepsi's lines from the bank (or, if he isn't there, a thought of your own). */
  says(line, alone = null, style) {
    const n = this.pepsi;
    if (n?.present && n.playerDist < 18 && !n.talking) { n.say(line, style ? { style } : undefined); return; }
    if (alone) this.game.monologue?.say(alone, { force: true });
  }

  // ---------------------------------------------------------------- the catch
  caught(f) {
    const st = this.st;
    st.total = (st.total || 0) + 1;
    st.caught[f.sp] = (st.caught[f.sp] || 0) + 1;
    st.best[f.sp] = Math.max(st.best[f.sp] || 0, f.cm);
    this.events('caught', { ...f, total: st.total });
    this.game.events.emit('fishCaught', { ...f });
    if (st.lesson === 2) {
      st.lesson = 3;
      this.says('There! A funa! Look at him!', null, 'shout');
      setTimeout(() => this.says('Don\'t throw him back. Come here, you\'ll want a bucket.'), 3400);
      this.game.guide?.pulse?.();
    } else if (SPECIES[f.sp].rare === 'rare') setTimeout(() => this.says(pick(['Is that... that\'s a big one!', 'Oh! Oh, look at the size of it!'])), 600);
    this.game.save?.();
  }
  /** After it's been held up: the bucket, the lesson's talk, or back in the river. */
  keepOrRelease(f) {
    const g = this.game, st = this.st, day = this.day();
    if (st.lesson === 3 && !this.hasBucket()) { st.pending = { ...f }; return; }
    if (this.hasBucket() && this.inBucket().length < BUCKET_CAP) {
      st.kept.push({ uid: 'k' + (st.seq++).toString(36), sp: f.sp, cm: f.cm, home: 'bucket', fed: day, born: day });
      sfx('splash', { vol: 0.35 });
      const n = this.inBucket().length;
      g.monologue?.say(n >= BUCKET_CAP ? 'In the bucket. That\'s it full.' : `In the bucket. ${n} now.`, { force: true });
      this.events('kept', { ...f });
    } else {
      this.release(1);
      g.monologue?.say(this.hasBucket() ? 'The bucket\'s full. Back you go.' : 'No bucket. Back you go.', { force: true });
    }
    g.save?.();
  }
  /** Splashes at the water's edge in front of you: n fish back in the river. */
  release(n) {
    const g = this.game, p = g.player.pos;
    g.camera.getWorldDirection(this._f ||= V(0, 0, 0));
    for (let i = 0; i < Math.min(4, n); i++) {
      const w = V(-58.9 - Math.random() * 0.4, R.YW + 0.01, p.z + this._f.z * 0.6 + (Math.random() - 0.5) * 0.6);
      setTimeout(() => { g.effects.splash({ pos: w, color: 0xdce6dc, size: 0.06, count: 6, speed: 0.7 }); this.ripples.spawn(w, { size: 0.45, dur: 0.8 }); sfx('splash', { pos: w, vol: 0.5 }); }, i * 220);
    }
  }
  releaseBucket() {
    const g = this.game, b = this.inBucket();
    if (!b.length) return;
    this.homes.tilt(1.0, (k) => ({ lift: Math.sin(Math.min(1, k * 1.6) * Math.PI / 2) * (1 - Math.max(0, k - 0.8) / 0.2), tip: Math.sin(Math.min(1, k * 1.3) * Math.PI) }), () => {
      this.st.kept = this.st.kept.filter((f) => f.home !== 'bucket');
      this.release(b.length);
      g.monologue?.say(b.length === 1 ? 'Back you go.' : 'Back you go, all of you.', { force: true });
      this.events('released', { n: b.length });
      g.save?.();
    });
  }
  atBank() { const p = this.game.player.pos; return !this.game.places?.where && p.x < -54.4 && p.x > -57.6 && p.z > R.Z0 && p.z < R.Z1; }

  // ---------------------------------------------------------------- buying (his crate, his talk)
  buy(id, { quiet = false, free = false } = {}) {
    const g = this.game, S = SHOP[id], H = g.held;
    if (!S) return false;
    const stack = id === 'bait_tin' || id === 'crumb_bag' ? H.slots.find((s) => s?.kind === 'tool' && s.data.id === id) : null;
    if (!stack && !H.canTake()) { g.monologue?.say('My hands are full. I need a free slot.', { force: true }); return false; }
    const at = this.stallAt(id);
    if (!free && !payCash(g, S.price, `Fishing: ${S.name}`, at)) { if (!quiet) this.says('Oh, that\'s okay. Next time.'); return false; }
    const uses = id === 'bait_tin' ? BAIT_USES : id === 'crumb_bag' ? CRUMB_USES : undefined;
    if (stack) stack.data.uses = (stack.data.uses ?? 0) + uses;
    else H.giveTool(id, uses !== undefined ? { uses } : {});
    sfx('pickup', { vol: 0.6 });
    if (!quiet) this.says(pick(id === 'bait_tin' ? ['Ten worms. Keep the lid on, they climb out.', 'Thanks! They\'re lively today.'] : id === 'crumb_bag' ? ['A pinch a day. Not the whole bag.', 'Thanks!'] : id === 'fish_rod_reel' ? ['Take care of it. Rinse the reel when you get home.', 'It\'s a good one. Better than mine.'] : ['Thanks!', 'There you go.']));
    this.events('bought', { id, price: free ? 0 : S.price });
    this.stallSync();
    g.save?.();
    return true;
  }

  // ---------------------------------------------------------------- Pepsi: the talk, the lesson
  pepsiChat(n, o) { this.st.met = true; return pepsiScript(this, n, o); }
  async pepsiAfter(n) {
    if (!this.wantLesson) return;
    this.wantLesson = false;
    const g = this.game;
    await playStandScene(this, n);
    // his old pole and a tin of worms: on him
    const st = this.st;
    if (!this.owns('fish_rod')) this.giveOrDrop('fish_rod');
    if (!this.owns('bait_tin')) this.giveOrDrop('bait_tin', { uses: BAIT_USES });
    sfx('pickup', { vol: 0.6 });
    st.lesson = 1;
    g.save?.();
    setTimeout(() => this.says('Here. My old pole, and a tin of worms. It\'s on me.'), 600);
    setTimeout(() => this.says('Stand at the edge, face the water, and swing it out.'), 4400);
    g.guide?.pulse?.();
  }
  lessonEvent(name) {
    const st = this.st;
    if (st.lesson < 1 || st.lesson > 2) return;
    if (name === 'landed' && st.lesson === 1) { st.lesson = 2; this.says('Good! Now just watch the float. Don\'t touch anything.'); return; }
    const L = {
      nibble: ['Not yet. He\'s only nosing it.', 'Wait...'],
      bite: ['Now! Now!'],
      early: ['Too soon! He was only tasting it. Wait till it goes right under.'],
      late: ['Ah, he took the worm. That\'s okay, that happens. Again.'],
      hooked: ['Lift! Keep the tip up!'],
    }[name];
    if (L) this.says(pick(L), null, name === 'bite' ? 'shout' : undefined);
  }
  lessonBucket(buy) {
    const g = this.game, st = this.st, f = st.pending;
    if (buy) {
      if (!this.hasBucket()) {
        if (!payCash(g, SHOP.fish_bucket.price, 'Fishing: bucket', null)) g.monologue?.say('He waved the money away. "Next time."', { force: true });
        this.giveOrDrop('fish_bucket');
      }
      if (f) st.kept.push({ uid: 'k' + (st.seq++).toString(36), sp: f.sp, cm: f.cm, home: 'bucket', fed: this.day(), born: this.day() });
      sfx('splash', { vol: 0.4 });
    } else if (f) this.release(1);
    st.pending = null;
    g.save?.();
  }
  lessonDone() { this.st.lesson = 4; this.st.pending = null; this.events('lesson', {}); this.game.save?.(); this.stallSync(); }

  // ---------------------------------------------------------------- his crates: the goods on them, each one clickable
  // (crate frame: the red crate's middle on the ground, +z toward the path; the red crate holds the worms and the
  // crumbs, an old wooden crate beside it the bucket; the rods stand against the back of his price board)
  buildStall() {
    const g = this.game, y0 = R.YK, top = 0.264, wtop = 0.35;
    const grp = this.stall = new THREE.Group(); grp.name = 'pepsi-stall'; grp.visible = false;
    grp.position.set(STALL.x, y0, STALL.z); grp.rotation.y = STALL.ry;
    g.scene.add(grp);
    grp.add(lpModel('crate_wood', -0.62, 0, -0.02, { ry: Math.PI + 0.04, cast: false }));
    // the price board on its stake, by the red crate, turned to the path
    const sign = this.sign = new THREE.Group();
    sign.position.set(0.5, 0, 0.2); sign.rotation.y = -0.4;
    sign.add(lpModel('price_board', 0, 0, 0, { cast: false }));
    this.priceTex = null;
    const pm = new THREE.MeshStandardMaterial({ transparent: true, alphaTest: 0.5, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const print = new THREE.Mesh(new THREE.PlaneGeometry(PRICE_W, PRICE_H), pm);
    print.position.set(0, 0.729, 0.0352); print.name = 'price-print'; // (the planks' front: price_board.glb)
    sign.add(print);
    this.priceMat = pm;
    grp.add(sign);
    const fonts = document.fonts?.load ? document.fonts.load('16px "Alagard"', 'BAIT & TACKLE').catch(() => null) : Promise.resolve();
    fonts.then(() => this.drawPrices());
    // [id, model, x, y, z (crate frame), ry, rx, hit size]; the rods: [.., board x, butt z behind it, lean, side tilt]
    const ITEMS = [
      ['bait_tin', 'bait_tin', -0.08, top, 0.1, 0.4, 0, [0.16, 0.12, 0.16]],
      ['crumb_bag', 'crumb_bag', 0.08, top, 0.07, -0.3, 0, [0.18, 0.22, 0.18]],
      ['fish_bucket', 'bucket', -0.8, wtop, 0.0, 0.6, 0, [0.36, 0.44, 0.36]],
    ];
    const RODS_AT = [['fish_rod', 'rv_rod', -0.085, 3.159, 0.05], ['fish_rod_reel', 'fish_rod_reel', 0.09, 2.103, -0.06]];
    this.goods = {};
    const add = (id, o, hit) => {
      hit.name = 'stall-hit';
      o.add(hit);
      g.interaction.add(hit, { reach: 2.4, noHighlight: true, hint: () => this.goodsHint(id), use: () => { this.goodsUse(id); return false; } });
      this.goods[id] = { o, hit };
    };
    for (const [id, model, x, y, z, ry, rx, hs] of ITEMS) {
      const o = new THREE.Group(); o.position.set(x, y, z); o.rotation.set(rx, ry, 0, 'YXZ');
      o.add(lpModel(model, 0, 0, 0, { cast: false }));
      const hit = new THREE.Mesh(new THREE.BoxGeometry(...hs), hitMat);
      hit.position.y = hs[1] / 2;
      grp.add(o);
      add(id, o, hit);
    }
    for (const [id, model, bx, len, side] of RODS_AT) {
      // butt on the ground behind the board, resting on its top edge, the rest of it up into the air over it
      const zb = -0.22, lean = Math.atan2(0.005 - zb, 0.895);
      const o = new THREE.Group(); o.position.set(bx, 0, zb); o.rotation.set(-(Math.PI / 2 - lean), side, 0, 'YXZ');
      o.add(lpModel(model, 0, -0.06, len / 2, { cast: false }));
      const hit = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.0), hitMat);
      hit.position.set(0, 0, 1.3); // (the stretch above the board)
      sign.add(o);
      add(id, o, hit);
    }
    this.stallSync();
  }
  /** The board's print: the stall's name in Alagard, the prices in PixelSans (2x), set like a hand-lettered sign. */
  drawPrices() {
    const reel = !!this.st.reelOffered, key = reel ? 'reel' : 'base';
    if (!this.priceMat || this.priceKey === key) return;
    this.priceKey = key;
    const W = Math.round(PRICE_W * PRICE_PPM), H = Math.round(PRICE_H * PRICE_PPM);
    const cv = this.priceCv || (this.priceCv = document.createElement('canvas'));
    cv.width = W; cv.height = H;
    const x = cv.getContext('2d');
    x.clearRect(0, 0, W, H);
    const ink = '#2a1d16', red = '#a3221b', dots = '#8a7b6c';
    const hd = drawAlagard(x, 'BAIT & TACKLE', W / 2, 9, { a: 2, col: red, align: 'center' });
    x.fillStyle = red; x.fillRect(Math.round(W / 2 - hd.w / 2), 9 + hd.h + 6, hd.w, 2);
    const rows = ['bait_tin', 'crumb_bag', 'fish_bucket', 'fish_rod', ...(reel ? ['fish_rod_reel'] : [])];
    const label = { bait_tin: 'Worms (10)', crumb_bag: 'Bread crumbs', fish_bucket: 'Bucket', fish_rod: 'Bamboo rod', fish_rod_reel: 'Spinning rod' };
    const lh = 22, mx = 12;
    let y = 9 + hd.h + 18 + (reel ? 0 : 8);
    for (const id of rows) {
      const L = drawPS(x, label[id], mx, y, { s: 2, col: ink });
      const pr = yen(SHOP[id].price), pw = drawPS(x, pr, W - mx, y, { s: 2, col: ink, align: 'right' }).w;
      x.fillStyle = dots;
      for (let dx = mx + L.w + 6; dx < W - mx - pw - 6; dx += 6) x.fillRect(dx, y + 12, 2, 2);
      y += lh;
    }
    if (!this.priceTex) {
      this.priceTex = new THREE.CanvasTexture(cv);
      this.priceTex.magFilter = THREE.NearestFilter; this.priceTex.minFilter = THREE.LinearMipmapLinearFilter;
      this.priceTex.colorSpace = THREE.SRGBColorSpace; this.priceTex.anisotropy = 4;
      this.priceMat.map = this.priceTex; this.priceMat.needsUpdate = true;
    } else this.priceTex.needsUpdate = true;
  }
  stallAt(id) { const G = this.goods?.[id]; return G ? G.o.getWorldPosition(V(0, 0, 0)).add(V(0, 0.15, 0)) : null; }
  /** Which goods are out (the reel rod once he's offered it; a spare pole or a bucket only if you've none). */
  stallSync() {
    const on = this.stall.visible;
    if (this.priceKey && this.priceKey !== (this.st.reelOffered ? 'reel' : 'base')) this.drawPrices();
    const show = { bait_tin: true, crumb_bag: true, fish_bucket: !this.owns('fish_bucket'), fish_rod: !this.owns('fish_rod') && !this.owns('fish_rod_reel'), fish_rod_reel: !!this.st.reelOffered && !this.owns('fish_rod_reel') };
    for (const [id, G] of Object.entries(this.goods || {})) {
      const vis = on && show[id];
      G.o.visible = vis;
      G.hit.layers.set(vis ? 0 : 31);
    }
  }
  goodsHint(id) {
    const n = this.pepsi, S = SHOP[id];
    if (!this.stall.visible || !n?.present) return null;
    if (this.st.lesson < 4) return { key: '', text: S.name, sub: 'Pepsi\'s. Talk to him first' };
    return { key: 'LMB', text: `Buy: ${S.name} (${yen(S.price)})`, sub: `${S.sub} · cash in his tin` };
  }
  goodsUse(id) {
    const n = this.pepsi;
    if (!this.stall.visible || !n?.present || this.st.lesson < 4 || this.game.held.busy) return;
    this.buy(id);
  }

  // ---------------------------------------------------------------- the guide card
  lessonGoal() {
    const st = this.st, g = this.game, C = this.caster, n = this.pepsi;
    if (st.lesson < 1 || st.lesson > 3) return null;
    const at = (v) => () => v.clone();
    if (st.lesson === 3) return { id: 'fish:bucket', icon: 'fish', text: 'Talk to Pepsi', sub: 'Your funa needs a bucket', at: n?.present ? () => n.pos.clone().setY(n.pos.y + 2.0) : null };
    const rod = g.held.find('fish_rod') >= 0 ? 'fish_rod' : g.held.find('fish_rod_reel') >= 0 ? 'fish_rod_reel' : null;
    if (!rod) return { id: 'fish:norod', icon: 'fishrod', text: 'Get a rod', sub: 'Pepsi has a spare on his crate' };
    if (!C.rodId()) return { id: 'fish:hold', icon: 'fishrod', text: 'Take out the bamboo rod', sub: `Press ${g.held.find(rod) + 1}` };
    if (C.S?.phase === 'wait' || C.S?.phase === 'bite') return { id: 'fish:watch', icon: 'fish', text: 'Watch the float', sub: 'When it goes right under, click', at: () => C.float.position.clone().setY(R.YW + 0.35) };
    if (C.S && C.S.phase !== 'reel' && C.S.phase !== 'back') return { id: 'fish:cast', icon: 'fishrod', text: 'Cast into the river', sub: 'There it goes' };
    if (C.S || C.held) return { id: 'fish:reel', icon: 'fish', text: 'Bring it in', sub: 'Keep the tip up' };
    const why = C.canCast();
    return { id: st.lesson === 2 ? 'fish:again' : 'fish:cast', icon: 'fishrod', text: st.lesson === 2 ? 'Cast again' : 'Cast into the river', sub: why || 'Face the water and click', at: why && !why.startsWith('No bait') ? at(V(-56.6, R.YK + 0.3, PEPSI_SPOT[1] - 1.2)) : null };
  }
  homeGoal() {
    const st = this.st, g = this.game;
    if (st.lesson < 4) return null;
    const b = this.inBucket();
    const tank = this.homes.pieces()[0];
    const tankAt = tank ? () => tank.root.getWorldPosition(V(0, 0, 0)).add(V(0, 1.2, 0)) : null;
    if (b.length) {
      if (!tank) return { id: 'fish:needtank', icon: 'fish', text: 'Somewhere to keep your fish', sub: 'An aquarium from the furniture store, or let them go at the river' };
      return { id: 'fish:home', icon: 'fishbucket', text: `Take your fish home (${b.length})`, sub: g.held.holding('fish_bucket') ? 'Click the tank to tip them in' : `Hold the bucket${g.held.find('fish_bucket') >= 0 ? ` (press ${g.held.find('fish_bucket') + 1})` : ''}, click the tank`, at: tankAt };
    }
    const hungry = st.kept.filter((f) => f.home !== 'bucket' && f.fed < this.day());
    if (hungry.length) return { id: 'fish:feed', icon: 'crumbs', text: 'Feed your fish', sub: g.held.has('crumb_bag') ? 'Hold the crumbs, click the tank' : 'Bread crumbs: Pepsi sells them', at: tankAt };
    return null;
  }

  // ---------------------------------------------------------------- every frame
  update(dt) {
    const n = this.pepsi, here = !!(n?.present && n.gear?.visible);
    if (this.stall.visible !== here) { this.stall.visible = here; this.stallSync(); }
    this.caster.update(dt);
    this.homes.update(dt);
    this.ripples.update(dt);
    // the rings off his float now and then
    if (here && (this.ringT = (this.ringT ?? 3) - dt) <= 0) {
      this.ringT = 3 + Math.random() * 5;
      const fa = n.gear.userData?.floatAt;
      if (fa) this.ripples.spawn(fa, { size: 0.32, dur: 0.8 });
    }
  }
}

// ------------------------------------------------------------------ the hands, the tool hints and clicks
const _gc = new THREE.Vector3(), _gd = new THREE.Vector3(), _gn = new THREE.Vector3();
const F_PINCH = [0.62, 0.05, 0.97, 0.15, 0, 0.5]; // (src/game/FPBody.js: thumb and index pads meet)
function rodIcon(prop) {
  const m = propMesh(prop), b = new THREE.Box3().setFromObject(m), sz = b.getSize(V(0, 0, 0));
  const ax = sz.x >= sz.y && sz.x >= sz.z ? 'x' : sz.y >= sz.z ? 'y' : 'z';
  for (const a of ['x', 'y', 'z']) if (a !== ax) m.scale[a] *= 4;
  const inner = new THREE.Group(), outer = new THREE.Group();
  inner.add(m);
  if (ax === 'x') inner.rotation.z = Math.PI / 2; else if (ax === 'z') inner.rotation.x = Math.PI / 2; // the pole upright
  outer.add(inner);
  outer.rotation.z = -0.8; // then leaning, butt low
  const root = new THREE.Group(); // (the icon studio resets the root's own transform)
  root.add(outer);
  return root;
}

function hook(g, F) {
  const fp = g.fp, H = g.held, S = g.story;
  // A rod's turning slot icon: framed whole, a 3 m pole is a hairline, so the icon is its own copy of the model, laid
  // on the diagonal and a little stouter, which reads at slot size (the held rod itself is left alone).
  const spin = spinIcons(g);
  if (!spin._fishRods) {
    spin._fishRods = true;
    const apply = spin.apply.bind(spin);
    spin.apply = (el, key, build, o) => {
      const id = /^tool:.*"id":"(fish_rod(?:_reel)?)"/.exec(key || '')?.[1];
      return apply(el, key, id ? () => rodIcon(TOOLS[id].prop) : build, o);
    };
  }
  if (fp && !fp._fishHooked) {
    fp._fishHooked = true;
    const grip = fp.gripPose.bind(fp);
    fp.gripPose = (obj, kind, data, pose, Hd, W) => {
      if (kind === 'tool' && RODS.has(data?.id)) {
        if (Hd.h === 1) {
          // the right fist round the grip, the rod's own axis through it
          const Rd = ROD[data.id];
          fp.frame(obj);
          const C = _gc.set(Rd.butt.x, Rd.butt.y, Rd.butt.z + Rd.grip).multiplyScalar(fp.IS).applyQuaternion(fp.IQ).add(fp.IP);
          fp.barGrip(Hd, W, C, fp.idir(0, 0, 1, _gd), [0.86, 0, 0.6, 0.45, 0, 0]);
          return 'rod';
        }
        // the left holds up the fish you've landed (round its middle), otherwise it's free
        // (a little one pinched by the tail from above, palm to you, the fingers pointing down past it)
        const fh = F.caster.held, fish = fh?.obj;
        if (fish && fh.tiny) { // (a medaka lies in the open palm, the fingers a little cupped round it)
          const pn = _gn.set(0.22, 1, 0.5).normalize();
          fp.setGrip(Hd, W, _gc.copy(fish.position).addScaledVector(pn, -0.005), pn, _gd.set(0.45, 0.12, -1).normalize(), [0.32, 0.18, 0.25, 0.15, 0, 0.35], { ext: 0.6 });
          return 'fish';
        }
        if (fish && fh.small) { fp.setGrip(Hd, W, _gc.copy(fish.position), _gd.set(0.1, 0.25, 1).normalize(), _gn.set(0.55, -0.65, -0.15).normalize(), F_PINCH, { at: fp.PINCH, ext: 0.4 }); return 'fish'; }
        if (fish) { fp.barGrip(Hd, W, _gc.copy(fish.position).add(_gd.set(0.01, -0.01, 0)), _gd.set(1, 0, 0), [0.8, 0, 0.62, 0.5, 0, 0]); return 'fish'; }
        return null;
      }
      if (kind === 'tool' && data?.id === 'fish_bucket' && Hd.h === 1) {
        // carried by the bail: the fist round its wooden grip (on top, the bail leaning back a little: tin_bucket.glb)
        fp.frame(obj);
        fp.ip(0.5, 0.968, 0.38, _gc);
        fp.barGrip(Hd, W, _gc, fp.idir(1, 0, 0, _gd), [0.9, 0, 0.75, 0.5, 0, 0]);
        return 'pail';
      }
      return grip(obj, kind, data, pose, Hd, W);
    };
  }
  if (H && !H._fishHooked) {
    H._fishHooked = true;
    const hu = H.update.bind(H);
    H.update = (dt) => { hu(dt); F.caster.handTick(dt); };
  }
  if (S && !S._fishHooked) {
    S._fishHooked = true;
    const th = S.toolHint.bind(S), tp = S.toolPrimary.bind(S);
    S.toolHint = (it) => fishHint(F, it) ?? th(it);
    S.toolPrimary = (it) => { if (!fishPrimary(F, it)) tp(it); };
  }
  const G = g.guide;
  if (G && !G._fishHooked) {
    G._fishHooked = true;
    const goal0 = G.goal.bind(G);
    G.goal = () => {
      const l = g.story?.done ? F.lessonGoal() : null;
      if (l) { G.label = 'Pepsi'; return l; }
      const r = goal0();
      if (r && G.label !== 'Goal') return r;
      const h = F.homeGoal();
      if (h) { G.label = 'Fishing'; return h; }
      return r;
    };
  }
}
function fishHint(F, it) {
  const id = it.data.id;
  if (RODS.has(id)) return F.caster.hint();
  if (id === 'bait_tin') return { key: '', text: 'Tin of worms', sub: `${it.data.uses ?? 0} left · one goes on the hook each cast` };
  if (id === 'crumb_bag') {
    const b = F.inBucket();
    if (b.length && F.hasBucket()) return { key: 'LMB', text: 'A pinch into the bucket', sub: `${b.length} fish in it · ${it.data.uses ?? 0} pinches left` };
    return { key: '', text: 'Bread crumbs', sub: `${it.data.uses ?? 0} pinches · click your tank or pond` };
  }
  if (id === 'fish_bucket') {
    const b = F.inBucket();
    if (!b.length) return { key: '', text: 'Bucket', sub: 'Empty. Your catch goes in here' };
    if (F.atBank()) return { key: 'LMB', text: `Let ${b.length === 1 ? 'it' : `all ${b.length}`} go`, sub: 'Tip them back in the river' };
    return { key: '', text: `Bucket: ${b.length} fish`, sub: b.map((f) => SPECIES[f.sp].jp).join(', ') + ' · take them home to a tank or pond' };
  }
  return null;
}
function fishPrimary(F, it) {
  const id = it.data.id, g = F.game;
  if (RODS.has(id)) { F.caster.primary(); return true; }
  if (id === 'fish_bucket') { if (F.atBank() && F.inBucket().length) F.releaseBucket(); return true; }
  if (id === 'crumb_bag') {
    const b = F.inBucket(), day = F.day();
    if (!b.length || !F.hasBucket()) return true;
    F.homes.tilt(0.8, (k) => ({ lift: 0.3 * Math.sin(Math.min(1, k * 2) * Math.PI / 2) * (1 - Math.max(0, k - 0.75) / 0.25), tip: 0.5 + 0.25 * Math.sin(k * 30) * Math.sin(k * Math.PI) }), () => {
      if (b.every((f) => f.fed >= day)) { g.monologue?.say('They\'ve eaten today.', { force: true }); return; }
      for (const f of b) f.fed = day;
      it.data.uses = (it.data.uses ?? 1) - 1;
      if (it.data.uses <= 0) g.held.consume();
      sfx('bagRustle', { vol: 0.35 });
      g.monologue?.say('A pinch into the bucket.', { force: true });
      g.save?.();
    });
    return true;
  }
  return false;
}

// ------------------------------------------------------------------ debug (dbg.fishing)
function debug(g, F) {
  const L = g.lane;
  const ensure = (id) => {
    if (!L.npc(id)) { const i = L.pending.findIndex((d) => d.id === id); if (i >= 0) { const [d] = L.pending.splice(i, 1); L.pending.unshift(d); L.spawnNext(); } }
    return L.npc(id);
  };
  const P = g.player;
  const api = {
    F,
    state: () => ({ ...JSON.parse(JSON.stringify(F.st)), phase: F.caster.S?.phase || null, held: !!F.caster.held, homes: F.homes.count(), bucket: F.inBucket().length, money: g.state.money }),
    /** Pepsi at his place now (and the hour one of his). */
    pepsi(h = null) {
      if (h !== null) { g.clock?.set(g.clock.day, h); g.lighting?.refresh?.(); g.lighting?.update?.(0, g.time); }
      const n = ensure('pepsi');
      if (!n) return false;
      L.cancel(n);
      n.place(V(PEPSI_SPOT[0], groundAt(PEPSI_SPOT[0], PEPSI_SPOT[1]), PEPSI_SPOT[1]), PEPSI_SPOT[2]);
      n.setPresent(true); n.activity = 'spot'; n.today = { override: 'spot', until: L.time + 900 };
      if (n.gear) n.gear.visible = true;
      // (his detailed paint is time-sliced over real frames, which a frozen test loop hardly gives it: finish it now)
      for (let i = 0; n.h?.job && i < 20000; i++) n.h.stepPaint();
      return true;
    },
    /** Stand beside him on the bank, facing the water (or at x, z, facing yaw). */
    go(x = PEPSI_SPOT[0] - 0.1, z = PEPSI_SPOT[1] - 1.5, yaw = Math.PI / 2, pitch = -0.12) {
      P.pos.set(x, groundAt(x, z), z); P.vel.set(0, 0, 0); P.yaw = yaw; P.pitch = pitch;
      g.river?.update?.(0, g.camera);
      return [x, z];
    },
    meet() { const n = ensure('pepsi'); if (!n) return false; L.chat(n); return true; },
    /** Skip the talk and the Stand: the rod and the worms in your slots, the lesson's first step. */
    lesson() { if (!F.owns('fish_rod')) g.held.giveTool('fish_rod'); if (!F.owns('bait_tin')) g.held.giveTool('bait_tin', { uses: BAIT_USES }); F.st.met = true; F.st.lesson = Math.max(1, F.st.lesson); return F.st.lesson; },
    stand: () => playStandScene(F, ensure('pepsi')),
    /** The Stand card on its own (its portrait as the scene leaves it). */
    card: () => showStandCard(g, { render: standPortrait(g), user: 'Pepsi', name: STAND_NAME, stats: STAND_STATS }),
    closeCard() { showStandCard.close?.(); g.uiOpen = false; return true; },
    hold(id = 'fish_rod') { const i = g.held.find(id); if (i >= 0) { g.held.select(i); return true; } return false; },
    cast() { F.caster.primary(); return F.caster.S?.phase || null; },
    bite() { const S = F.caster.S; if (!S) return null; if (S.phase === 'fly') { F.caster.update(5); } S.nibs = []; S.nibT = 0; S.biteAt = S.t; return S.phase; },
    strike() { F.caster.primary(); return F.caster.S?.phase || (F.caster.held ? 'show' : null); },
    /** A fish in your hand now, as if just landed (the rod in your hands: its name over it, then the bucket). */
    show(sp = 'funa', cm = null) {
      const C = F.caster;
      if (C.held) C.stash();
      if (!C.rodId()) api.hold(g.held.find('fish_rod_reel') >= 0 ? 'fish_rod_reel' : 'fish_rod');
      C.S = { rod: C.rodId(), phase: 'reel', t: 0, fish: { sp, cm: cm ?? rollSize(sp) }, lesson: false };
      C.showFish();
      return C.held?.f || null;
    },
    /** Turn to look at a point. */
    look(x, y, z) { const e = g.camera.getWorldPosition(V(0, 0, 0)), dx = x - e.x, dy = y - e.y, dz = z - e.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(dy, Math.hypot(dx, dz)); return [P.yaw, P.pitch]; },
    catchNow(sp = 'funa', cm = 16) { const S = F.caster.S; if (!S) return null; S.fish = { sp, cm }; F.caster.hook(); return 'reel'; },
    give(id, extra) { return g.held.giveTool(id, extra || (id === 'bait_tin' ? { uses: BAIT_USES } : id === 'crumb_bag' ? { uses: CRUMB_USES } : {})); },
    buy: (id) => F.buy(id),
    bucket(sp = 'funa', cm = 15) { F.st.kept.push({ uid: 'k' + (F.st.seq++).toString(36), sp, cm, home: 'bucket', fed: F.day(), born: F.day() }); return F.inBucket().length; },
    /** An aquarium (or 'koi_pond') in the shop, against the left wall by the back. */
    /** A home put down where the builder would let you put it: the nearest free spot to x, z (clear of the garage's
     *  clutter, machines, the customers' way and other pieces; the same checks as placing it by hand). */
    tank(id = 'fish_tank', x = -3.35, z = -4.1, rot = Math.PI / 2, room = 0) {
      const def = FURNITURE[id], B = g.builder;
      if (def?.box && B) {
        // (room: a margin all round while it looks, so it isn't squeezed in against the clutter either)
        const q = Math.abs(Math.sin(rot)) > 0.7, hx = (q ? def.box[2] : def.box[0]) / 2 + room, hz = (q ? def.box[0] : def.box[2]) / 2 + room;
        const src = { def, piece: null, uid: null }, box = new THREE.Box3(V(-hx, 0, -hz), V(hx, def.box[1], hz));
        const why = (cx, cz) => { const w = B.check(src, { fp: { minX: cx - hx, maxX: cx + hx, minZ: cz - hz, maxZ: cz + hz } }, box, { kind: 'floor' }); return w === 'You\'re standing there' ? null : w; };
        let at = why(x, z) ? null : [x, z];
        for (let r = 0.1; !at && r <= 3.01; r += 0.1) for (let k = 0; !at && k < 24; k++) { const a = (k / 24) * Math.PI * 2, cx = x + Math.cos(a) * r, cz = z + Math.sin(a) * r; if (!why(cx, cz)) at = [cx, cz]; }
        if (at) [x, z] = at; else console.warn('fishing: no free spot for', id, 'near', x, z);
      }
      const p = g.decor.place(id, { x, z, rot }, { animate: false });
      return p?.data.uid || null;
    },
    /** In front of a home (its uid, or the first), looking at it. */
    home(uid = null, back = 1.25) {
      const p = uid ? g.decor.pieces.get(uid) : F.homes.pieces()[0];
      if (!p) return false;
      const c = p.root.position, r = p.root.rotation.y, fx = Math.sin(r), fz = Math.cos(r);
      P.pos.set(c.x + fx * back, 0, c.z + fz * back); P.vel.set(0, 0, 0);
      P.yaw = Math.atan2(fx, fz); P.pitch = p.def.id === 'koi_pond' ? -0.75 : -0.42;
      return true;
    },
    pour(uid = null) { const p = uid ? g.decor.pieces.get(uid) : F.homes.pieces()[0]; const H = p && F.homes.by.get(p.data.uid); if (!H) return false; F.homes.pour(H); return true; },
    feed(uid = null) { const p = uid ? g.decor.pieces.get(uid) : F.homes.pieces()[0]; const H = p && F.homes.by.get(p.data.uid); if (!H) return false; F.homes.feed(H, null); return true; },
    /** Days go by (the new-day checks run each time). */
    day(n = 1) { for (let i = 0; i < n; i++) { g.clock?.set(g.clock.day + 1); F.homes.newDay(F.day()); } return F.st.kept.length; },
    time(h) { g.clock?.set(g.clock.day, h); g.lighting?.refresh?.(); g.lighting?.update?.(0, g.time); return g.clock?.format?.(); },
    species: () => Object.keys(SPECIES),
  };
  void TOOLS;
  let tries = 0;
  const attach = () => {
    if (g.debug) g.debug.fishing = api;
    if (typeof window !== 'undefined' && window.dbg) { window.dbg.fishing = api; return; }
    if (++tries < 400) setTimeout(attach, 500);
  };
  attach();
}
