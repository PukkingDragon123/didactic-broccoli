// The Wardrobe, played out in Kaburagi, the Shōwa barbershop on the lane (src/dressing/salon.js: the very shop you can
// walk into, src/world/Tokoya.js). You sit in the operating chair in front of the big mirrors; Haiko Kaburagi, the
// barber, looks after you (src/dressing/stylist.js) and her Stand, Stroke of Midnight (src/dressing/midnight.js), makes
// every change on you live: it sets the hat on your head, sweeps a new top on in a burst of puffs, combs the new cut in
// or touches up your face while the chair has you lying back. Each lands with a light dramatic beat
// (src/dressing/moment.js): poses, a few small menacing pixel kana, a camera snap. For clothes you stand up in front of
// the chair; she spins it to show you off.
// The UI is a few heavy machine parts in detailed industrial pixel art (src/dressing/salonui.js, painted by
// src/dressing/ironworks.js), loose over the room with you big in the middle: the salon objects on a pipe along the
// bottom are the categories (a brass clamp on the active one), the bell and a money gauge are the till, Leave is a small
// enamel plate. A category's pieces float as real 3D models in the room itself, in a carousel under your face
// (src/dressing/carousel.js), the chosen one big in front over a turning rune ring, its name on a riveted nameplate; big
// cast arrows (or a drag, the wheel, the keys) turn it, with pixel-sprite magic as they swing, lock in, go on you and
// are bought. (So far the hats; the other categories still use the older rack, turntable and dye shelf, whose items
// are 3D models turning live in src/dressing/previews.js.)
// The piece that comes round to the front of the carousel (or that you point at, or focus with the keys / pad, on the
// older racks) is on you at once, and off again when you move on; click and Haiko's Stand puts it on you for keeps
// (saved: state.avatar, the 'avatar' event). Free pieces are yours for the click; the rest the bell buys (press it once
// for the price, again to pay).
// Everything (the stage and its GL context, the previews and theirs, the kana overlay, the page) is made on open and
// freed on close.
//   const room = new DressingRoom(game);  room.open({ from: 'menu' | 'mirror' | 'walkin' }) -> Promise (resolves on close)
import './salon.css';
import { audio } from '../core/audio.js';
import { COSMETIC_BY_ID, SLOTS } from '../people/cosmetics.js';
import { normalizeAvatar, avatarSpec } from '../people/avatar.js';
import { hasPrint, printOf, loadPrint } from '../cosmetics/prints.js';
import { ensureState } from '../game/stateExt.js';
import { talk } from '../people/voice.js';
import { Stage, REST_YAW } from './stage.js';
import { Moment } from './moment.js';
import { STYLIST } from './stylist.js';
import { SalonUI } from './salonui.js';
import { TABS, TAB_BY_ID, TAB_OF, status, howTo } from './catalog.js';
/** What the Stand does for a change in each tab: [kind, part]. */
const WORK = { hair: ['comb'], hairCol: ['comb'], face: ['dab'], skin: ['swap', 'torso'], body: ['swap', 'full'], hats: ['hat'], glasses: ['glasses'],
  tops: ['swap', 'torso'], bottoms: ['swap', 'legs'], shoes: ['swap', 'feet'], bags: ['swap', 'torso'] };
import { claimItch, DUCK_ID } from '../cosmetics/itch.js';
import { installDressSounds } from './sounds.js';

const yen = (n) => '¥' + Math.max(0, Math.floor(n)).toLocaleString('en-US');
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const LOOK_KEYS = ['body', 'shape', 'wt', 'ht', 'skin', 'hair', 'hairCol', 'top', 'topCol', 'bottom', 'botCol', 'eyes', 'brows', 'cheeks', 'eyeCol', ...SLOTS.map((s) => s.id)];
const lookOf = (a) => Object.fromEntries(LOOK_KEYS.map((k) => [k, a[k] ?? null]));
const sameLook = (a, b) => LOOK_KEYS.every((k) => (a[k] ?? null) === (b[k] ?? null));

// Haiko's lines: short, plain, in her voice (a barber who thinks a good face brings good luck)
const LINES = {
  hello: ['Sit, sit. Let me look at you.', 'There you are. Chair\'s warm.', 'Come in. Mind the step.'],
  mirror: ['Back again? Good. Sit down.', 'Mirror not good enough at home? Sit.'],
  walkin: ['Come in, come in. Chair\'s free.', 'Shoes are fine. Just sit.', 'You walked in, so you want something. Sit.'],
  hair: ['Hold still. Just the ends.', 'Chin down for me.', 'Better. It was hiding your eyes.', 'Clean line. Don\'t touch it.'],
  hairCol: ['Colour takes. Trust me.', 'Don\'t wash it tonight.', 'That shade suits your skin.', 'Bold. I like bold.'],
  face: ['Don\'t blink.', 'Small change, big difference.', 'There. Now you look awake.', 'That\'s your good side.'],
  skin: ['Just evening it out.', 'There. You look rested.'],
  body: ['Stand tall. There.', 'Good. Walk like that.'],
  hats: ['Tip it back a little. There.', 'A hat means you meant to go out.', 'That one has an attitude.'],
  glasses: ['Frames change the whole face.', 'Very serious. I approve.', 'Can you see me? Good.'],
  tops: ['Turn round. Slowly.', 'Shoulders back. It fits.', 'That\'s the one.'],
  bottoms: ['The hem\'s right. Good.', 'Walk a step. Yes.'],
  shoes: ['People look at the shoes first.', 'Good shoes, good day.'],
  bags: ['Carry it like it\'s light.', 'Everything fits in it? Liar.'],
  bought: ['It\'s yours. Wear it out.', 'Good choice. I nearly bought it myself.', 'Paid. Now wear it like you mean it.'],
  short: ['A little short today? It\'ll keep.', 'Come back after a good day at the shop.'],
  locked: ['Not for sale, that one. You earn it.', 'That one\'s a prize. Earn it first.'],
  trying: ['Try it. Trying\'s free.', 'Go on, have a look.'],
  pick: ['Pick something first. Then ring.', 'Ring for what? Choose a piece.'],
  mine: ['That one\'s already yours.', 'You own that. Just wear it.'],
  free: ['That one\'s on the house.', 'No charge. It was going spare.', 'Keep it. Somebody left it years ago.'],
  bye: ['Off you go. Good luck today.', 'Your luck looks better already.', 'Come back when it grows out.'],
};

export class DressingRoom {
  constructor(game) {
    this.game = game;
    installDressSounds();
    this.isOpen = false;
    this.tab = 'hair';
    this.sticky = {}; // try-ons that stay (a clicked piece you don't own)
    this.hover = {}; // the piece under the pointer / keyboard focus
    this.sel = null; // the item in the detail plate
    this.confirm = false; // the buy step: waiting for Pay
    this.allOwned = false; // debug: show everything as yours (screenshots)
    this.S = ensureState(game, 'dressing', { v: 1, seen: null, tab: 'hair' });
    if (!Array.isArray(this.S.seen)) this.S.seen = [...(game.state.avatar?.owned || [])]; // an older save: what you had is not new
    this.pads = {};
    game.events.on('cosmetic', () => { if (this.isOpen) this.render(); });
    game.events.on('wallet', () => { if (this.isOpen) { this.renderWallet(); if (this.confirm) this.renderDetail(); } });
  }

  // ------------------------------------------------------------------------------------------ state helpers
  get saved() {
    const a = this.game.state.avatar;
    if (!a || !Array.isArray(a.owned) || !a.body) this.game.state.avatar = normalizeAvatar(a);
    return this.game.state.avatar;
  }
  get owned() { return new Set(this.allOwned ? Object.keys(COSMETIC_BY_ID) : this.saved.owned); }
  get shown() { return normalizeAvatar({ ...this.saved, ...this.sticky, ...this.hover }); }
  isNew(id) { return !this.allOwned && this.saved.owned.includes(id) && !this.S.seen.includes(id); }
  markSeen(id) {
    if (!id || this.S.seen.includes(id)) return;
    this.S.seen.push(id);
    this.ui?.markSeen(id);
  }
  sfx(n, v = 0.5) { try { audio.init(); audio.play(n, { vol: v }); } catch { /* audio not ready */ } }

  // ------------------------------------------------------------------------------------------ open / close
  open({ from = 'menu' } = {}) {
    const g = this.game;
    if (this.isOpen) return this.done;
    if (g.visiting) { g.news?.('The barbershop\'s on your own lane', 'You can change clothes from your own shop.', 4000); return Promise.resolve(g.state.avatar); }
    this.from = from;
    this.isOpen = true;
    this.closing = false;
    this.sticky = {}; this.hover = {}; this.sel = null; this.hoverUid = null; this.confirm = false;
    this.tab = TAB_BY_ID[this.S.tab] ? this.S.tab : 'hair';
    this.done = new Promise((res) => { this.resolve = res; });
    if (from === 'mirror' || from === 'walkin') { // (in the world: you stay put under it, the pointer freed)
      this.prev = { frozen: g.player?.frozen, anchor: g.held?.anchor?.visible };
      g.uiOpen = true; g.uiCine = true;
      if (g.player) g.player.frozen = true;
      if (g.held?.anchor) g.held.anchor.visible = false;
      g.interaction?.setHint?.(null);
      g.input?.unlock?.();
    }
    this.build();
    this.root.dataset.from = from;
    document.body.classList.add('dressing-on');
    this.layout();
    // the game stops drawing at once (its canvas keeps its last frame under the salon as it fades in): the salon loads
    // with the whole frame budget to itself
    this.covering = true; this.ready = false; this.introDone = false; this.introT = -1;
    this.openT = 0; this.frames = 0; this.time = 0; this.lastLook = null; this.pending = null; this.beatAt = null;
    const st = this.stage;
    this.loadP = st.load().then(() => {
      if (!this.isOpen || this.stage !== st) return;
      st.mode = 'sit';
      // the way in: you in the chair facing the mirror, then she turns you round to face the room
      st.turnChair(Math.PI, true);
      st.setLook(this.shown);
      this.lastLook = lookOf(this.shown);
      st.shot(from === 'mirror' ? 'mirror' : from === 'walkin' ? 'door' : 'wide', { cut: true });
      st.stylist.goTo('greet', true);
      this.render();
      this.ready = true;
      this.openT = 0;
      this.introT = 0;
      this.root.classList.add('on');
      this.sfx('drOpen', 0.6);
    }).catch((e) => { console.error('salon', e); this.covering = false; this.close(); });
    this.last = performance.now();
    cancelAnimationFrame(this.raf);
    const loop = (now) => {
      if (!this.isOpen) return;
      this.raf = requestAnimationFrame(loop);
      const dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000));
      this.last = Math.max(this.last, now);
      if (!this.paused) this.frame(dt); // (paused: the debug hold for heavy headless shots)
    };
    this.raf = requestAnimationFrame(loop);
    g.events.emit('dressing', { open: true, from });
    return this.done;
  }

  /** The intro, step by step on the room's clock (skippable: any click or key jumps to its end). */
  intro(dt) {
    const st = this.stage, s = st.stylist;
    const t0 = this.introT, t1 = (this.introT += dt);
    const at = (t) => t0 < t && t1 >= t;
    if (at(0.35)) { this.caption(true); this.say(pick(LINES[this.from] || LINES.hello)); }
    // (her name card, then her Stand's: it rises up beside her, its aura, its plate where her card was)
    if (at(1.15)) { this.caption(false); st.stand?.show(); this.moment?.reveal({ at: [0.3, 0.8], dur: 1.6 }); }
    if (at(1.1)) s.goTo('work');
    if (at(1.75)) { s.move('push'); this.sfx('drSpin', 0.6); st.spinChair(1, 1.25); st.release(2.6); st.zoomTo(TAB_BY_ID[this.tab].focus); }
    if (at(2.55)) { this.root.classList.add('ui-on'); this.ui?.arrive(); }
    if (at(3.2)) this.endIntro();
  }
  endIntro() {
    if (this.introDone) return;
    this.introDone = true; this.introT = -1;
    const st = this.stage;
    this.caption(false);
    this.root.classList.add('ui-on');
    this.ui?.arrive();
    if (st.chairSpin) { st.chairSpin.t = st.chairSpin.dur; }
    st.turnChair(0, !st.chairSpin);
    st.stylist.goTo('work');
    st.release(4);
    st.zoomTo(TAB_BY_ID[this.tab].focus);
    st.stylist.idle();
    if (st.stand) { if (st.stand.fade < 0.5) st.stand.show(true); st.stand.escort(false); }
    if (TAB_BY_ID[this.tab].stand) st.standUp();
    else st.lieBack(!!TAB_BY_ID[this.tab].recline);
  }

  close() {
    if (!this.isOpen || this.closing) return;
    this.closing = true;
    this.covering = false; // the game draws again underneath while the salon fades away
    this.moment?.stop();
    if (this.ready) this.say(pick(LINES.bye));
    this.sfx('drHover', 0.5);
    this.ui?.depart();
    this.root.classList.add('closing');
    this.root.classList.remove('on');
    setTimeout(() => this.finish(), 520);
  }

  finish() {
    const g = this.game;
    this.isOpen = false; this.closing = false; this.covering = false; this.ready = false;
    cancelAnimationFrame(this.raf);
    clearTimeout(this.hoverTimer); this.saying = null; this.toastUntil = 0;
    this.sticky = {}; this.hover = {};
    this.S.tab = this.tab;
    this.teardown();
    document.body.classList.remove('dressing-on');
    g.save?.();
    if (this.from === 'mirror' || this.from === 'walkin') {
      const p = this.prev || {};
      g.uiOpen = false; g.uiCine = false;
      if (g.player) g.player.frozen = p.frozen || false;
      if (g.held?.anchor) g.held.anchor.visible = p.anchor ?? true;
      g.input?.lock?.();
    }
    g.events.emit('dressing', { open: false, from: this.from });
    this.resolve?.(g.state.avatar);
  }

  /** Free everything the salon made: the stage (its renderer and GL context), the previews, the kana, the page. */
  teardown() {
    removeEventListener('keydown', this.onKey, true);
    removeEventListener('resize', this.onResize);
    this.ro?.disconnect(); this.ro = null;
    this.moment?.dispose(); this.moment = null;
    this.ui?.dispose(); this.ui = null; this.previews = null;
    this.stage?.dispose(); this.stage = null;
    this.root?.remove(); this.root = null;
    this.items = this.secs = null;
  }

  // ------------------------------------------------------------------------------------------ DOM
  build() {
    const root = this.root = document.createElement('div');
    root.className = 'sl';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Kaburagi barbershop: wardrobe');
    root.innerHTML = '<div class="sl-stagehost"></div><div class="sl-fxhost"></div><div class="sl-ui"></div>';
    document.body.appendChild(root);
    const $ = (s) => root.querySelector(s);
    this.stage = new Stage(this.game, $('.sl-stagehost'));
    this.ui = new SalonUI(this, $('.sl-ui'));
    this.previews = this.ui.pv;
    this.moment = new Moment(this);
    this.bindInput();
    this.onResize = () => { if (this.isOpen) this.layout(); };
    this.ro = new ResizeObserver(this.onResize);
    this.ro.observe(root);
    addEventListener('resize', this.onResize);
  }

  /** Lay the shop's things out (src/dressing/salonui.js) and frame you in what they leave free. */
  layout() {
    const rect = this.rect = this.ui.layout();
    this.stage.layout(rect);
    this.previews.layout();
  }
  /** A point across the free area (fraction), for screen-anchored lettering. */
  freeCentre(fx = 0.5) { const r = this.rect || { x: 0, w: innerWidth }; return (r.x + r.w * fx) / innerWidth; }

  render() { this.ui?.render(); }
  renderTabs() { this.ui?.renderTabs(); }
  renderWallet() { this.ui?.renderWallet(); }
  renderPage() { this.ui?.renderPage(); }
  renderDetail() { this.ui?.renderSel(); }
  markCards() { this.ui?.mark(); }

  /** Haiko tells you about a piece you've picked that isn't yours: what it is, and how you get it. */
  describe(it, st) {
    const c = it?.c;
    if (!c) return;
    const g = this.game;
    if (st === 'shop') {
      const short = g.state.money < c.price;
      this.say(`${c.desc ? c.desc + ' ' : ''}${yen(c.price)}.${short ? ' You\'re a little short.' : ' Ring the bell if you want it.'}`);
    } else if (st === 'locked') {
      const h = howTo(g, c);
      this.say(`${c.desc ? c.desc + ' ' : ''}${h.sub || h.text}`);
    }
  }

  // ------------------------------------------------------------------------------------------ actions
  /** Put a piece on for real (or keep a base option): saved at once; Haiko's move, then the change lands with a beat. */
  commit(change, { at: _at, rarity = 'common', item = null, sound = true, bought = false, free = false } = {}) {
    const g = this.game;
    const A = g.state.avatar = normalizeAvatar({ ...this.saved, ...change });
    for (const k of Object.keys(change)) { delete this.sticky[k]; delete this.hover[k]; }
    for (const k of Object.keys(this.sticky)) if (this.sticky[k] === A[k]) delete this.sticky[k];
    this.confirm = false;
    g.save?.();
    g.events.emit('avatar', A);
    if (item?.c && hasPrint(item.value) && !printOf(item.value)) loadPrint(item.value).then(() => { g.events.emit('avatar', g.state.avatar); this.lastLook = null; this.refreshModel(); });
    const tab = TAB_BY_ID[TAB_OF[item?.key] || this.tab] || TAB_BY_ID[this.tab];
    const big = bought || rarity === 'rare' || rarity === 'ultra' || rarity === 'secret';
    // her Stand does it, live on you: it reaches in, the change goes on under its hands, then the beat
    const st = this.stage, sd = st?.stand;
    const work = WORK[tab.id] || ['swap', 'full'];
    const W = this.introDone && sd ? sd.work(work[0], { part: work[1], big }) : { apply: 0, beat: 0 };
    if (W.apply || W.beat) this.sfx(work[0] === 'comb' ? 'drSnip' : work[0] === 'dab' ? 'drBrush' : 'drHover', 0.6);
    this.pending = { t: this.time + W.apply, beatIn: Math.max(0, W.beat - W.apply), rarity, sound, big, bought, free, tab: tab.id, item };
    this.render();
  }

  /** The change lands: you rebuilt in the new look (in the Stand's hands), then the beat and a line. */
  land(P) {
    const st = this.stage;
    this.refreshModel('equip', { rarity: P.rarity });
    st.stand?.landed();
    if (P.sound) this.sfx(P.rarity === 'secret' ? 'drSecret' : P.rarity === 'rare' || P.rarity === 'ultra' ? 'drRare' : 'drRustle', 0.8);
    if (P.beatIn > 0.04) this.beatAt = { t: this.time + P.beatIn, P }; else this.beat(P);
  }
  beat(P) {
    const st = this.stage;
    if (!st) return;
    if (st.mode === 'stand' && (P.tab === 'tops' || P.tab === 'bottoms' || P.tab === 'body')) st.yawVel = 9; // a twirl
    this.moment.play({ kind: P.bought ? 'don' : P.big ? 'do' : 'go', big: P.big });
    const L = P.bought ? LINES.bought : P.free ? LINES.free : LINES[P.tab];
    if (L && (P.bought || P.free || Math.random() < 0.7)) this.sayAt = { t: this.time + 0.65, text: pick(L) };
  }

  /** Click / Enter on an item. */
  choose(it) {
    if (!it) return;
    const g = this.game, look = this.saved, own = this.owned, st = status(g, it, own);
    if (this.sel !== it.uid && this.confirm) { this.confirm = false; this.hush(); }
    this.sel = it.uid;
    this.ui?.picked(it, st);
    if (it.kind === 'cos' && st === 'locked' && howTo(g, it.c).kind === 'itch') { this.followItch(); return; }
    if (it.kind === 'cos') this.markSeen(it.value);
    if (it.kind === 'base' || it.kind === 'swatch') {
      if ((look[it.key] ?? null) === it.value && !this.sticky[it.key]) { this.stage.react('pose'); this.sfx('drHover', 0.6); this.renderDetail(); this.markCards(); return; }
      const change = { [it.key]: it.value };
      // an outfit hides the everyday top (and some hide the bottoms): picking one takes the outfit off
      if ((it.key === 'top' || it.key === 'topCol') && look.outfit) change.outfit = null;
      if ((it.key === 'bottom' || it.key === 'botCol') && look.outfit && this.outfitHidesBottoms({ ...look, ...change })) change.outfit = null;
      this.commit(change, { item: it });
      return;
    }
    if (it.kind === 'none') {
      if (look[it.key] == null && !this.sticky[it.key]) { this.stage.react('pose'); this.renderDetail(); this.markCards(); return; }
      this.commit({ [it.key]: null }, { item: it });
      return;
    }
    const c = it.c;
    if (st === 'free') { this.take(it); return; }
    if (st === 'owned') {
      if (look[it.key] === it.value && !this.sticky[it.key]) { this.stage.react('pose'); this.sfx('drHover', 0.6); this.renderDetail(); this.markCards(); return; }
      this.commit({ [it.key]: it.value }, { rarity: c.rarity, item: it });
      return;
    }
    // not yours: it stays tried on; shop pieces can be bought from the plate, the rest say how you get them
    this.sticky[it.key] = it.value;
    delete this.hover[it.key];
    this.refreshModel(st === 'locked' ? 'denied' : 'try');
    this.sfx(st === 'locked' ? 'drDenied' : 'drHover', 0.6);
    this.tryPose(it);
    this.describe(it, st);
    this.renderDetail();
    this.markCards();
  }

  /** The brass bell: the first slap for a piece for sale says its price, the second pays (B on the keyboard). */
  bell() {
    const it = this.sel ? this.items?.get(this.sel) : null, g = this.game;
    this.hintDone();
    if (it?.c && status(g, it, this.owned) === 'free') { this.ui?.ring('ding'); this.sfx('uiClick', 0.5); this.take(it); return; }
    if (!it?.c || status(g, it, this.owned) !== 'shop') {
      this.ui?.ring('ding'); this.sfx('uiClick', 0.5);
      this.say(pick(it?.c && status(g, it, this.owned) === 'owned' ? LINES.mine : LINES.pick));
      return;
    }
    const c = it.c;
    if (g.state.money < c.price) {
      this.ui?.ring('thunk'); this.sfx('error', 0.45);
      this.say(`${yen(c.price)}, and you've got ${yen(g.state.money)}. ${pick(LINES.short)}`);
      return;
    }
    if (!this.confirm) {
      this.confirm = true; this.sticky[c.slot] = c.id; this.refreshModel('try');
      this.ui?.ring('ding'); this.sfx('uiClick', 0.5);
      this.say(`${c.name}, ${yen(c.price)}. Ring again and it's yours.`);
      this.renderDetail();
      return;
    }
    this.pay();
  }
  buy() { this.bell(); }
  pay() {
    const it = this.sel ? this.items?.get(this.sel) : null;
    if (!it?.c) return;
    const g = this.game, c = it.c;
    if (status(g, it, this.owned) !== 'shop' || g.state.money < c.price) { this.confirm = false; this.renderDetail(); return; }
    if (!g.spend(c.price, `Salon: ${c.name}`)) { this.sfx('error', 0.45); return; }
    this.hush(); // ("Ring again and it's yours" is done with: her thanks come with the beat)
    this.ui?.ring('pay');
    this.sfx('drBuy', 0.7);
    this.markSeen(c.id);
    this.commit({ owned: [...new Set([...this.saved.owned, c.id])], [c.slot]: c.id }, { rarity: c.rarity, item: it, bought: true });
    this.toast(`Bought ${c.name}`, `−${yen(c.price)}`);
  }

  /** A free piece from the closet: yours with the click, no bell, no yen. */
  take(it) {
    const c = it.c;
    if (this.confirm) { this.confirm = false; this.hush(); }
    this.markSeen(c.id);
    this.commit({ owned: [...new Set([...this.saved.owned, c.id])], [c.slot]: c.id }, { rarity: c.rarity, item: it, free: true });
    this.toast(`Took ${c.name}`, 'Free');
  }

  /** The Duck Head: yours, a free gift. */
  followItch() {
    const got = claimItch(this.game);
    if (!got) return;
    this.S.seen = this.S.seen.filter((x) => x !== DUCK_ID); // it arrives marked new, like any new piece
    this.sfx('drRustle', 0.6);
    this.refreshModel('try');
    this.render();
    setTimeout(() => { if (this.isOpen) this.say('A duck. Well. It suits you.'); }, 400);
  }

  /** Would these bottoms be hidden by the outfit you're wearing? */
  outfitHidesBottoms(look) {
    try {
      const a = avatarSpec(look), b = avatarSpec({ ...look, outfit: null });
      return a.bottom?.kind !== b.bottom?.kind || String(a.bottom?.col) !== String(b.bottom?.col);
    } catch { return false; }
  }

  /** Turn to show a piece (bags from behind, the rest three-quarters on). */
  tryPose(it) {
    const t = TAB_BY_ID[TAB_OF[it.key]];
    const st = this.stage;
    if (st.mode === 'stand') { if (t?.pose != null) { st.poseYaw = t.pose; st.poseT = 3; } else { st.poseYaw = 0.3; st.poseT = 2.4; } }
    else if (t?.pose != null) { st.poseYaw = t.pose; st.poseT = 3; }
  }

  /** Hover / keyboard focus: try it on for a moment. */
  preview(it) {
    if (this.hoverUid === (it?.uid || null)) return;
    const was = this.hoverUid;
    this.hoverUid = it?.uid || null;
    clearTimeout(this.hoverTimer);
    this.hoverTimer = setTimeout(() => {
      if (!this.isOpen) return;
      const prev = JSON.stringify(this.hover);
      this.hover = it && it.kind !== 'none' ? { [it.key]: it.value } : it?.kind === 'none' ? { [it.key]: null } : {};
      if (it?.kind === 'cos') this.markSeen(it.value);
      if (JSON.stringify(this.hover) === prev) return;
      if (it) { this.refreshModel('hover'); this.tryPose(it); } else this.refreshModel();
      this.markCards();
      if (it && this.sel !== it.uid && !this.confirm) { this.sel = it.uid; this.renderDetail(); }
    }, !it ? 175 : was ? 110 : 90); // (a fast sweep across the line settles before it rebuilds you)
  }

  /** Rebuild you if what you'd see changed; kind: 'equip' | 'hover' | 'try' | 'denied' | null. */
  refreshModel(kind = null, { rarity = 'common' } = {}) {
    const look = this.shown, st = this.stage;
    if (!st?.me) return;
    const changed = !this.lastLook || !sameLook(look, this.lastLook);
    if (changed) {
      this.lastLook = lookOf(look);
      const id = SLOTS.map((s) => look[s.id]).find((x) => x && hasPrint(x) && !printOf(x));
      if (id) loadPrint(id).then(() => { if (this.isOpen) { this.lastLook = null; this.refreshModel(); } });
      st.setLook(look, { pop: kind === 'equip' ? (rarity === 'ultra' || rarity === 'secret' ? 'big' : true) : false });
    }
    if (kind === 'equip') { if (!changed) st.squash(0.55); st.hop(1); }
    else if (kind === 'hover' && changed) { this.ui?.shimmer(); if (audio.canPlay?.('dr-hover', 0.12) ?? true) this.sfx('drHover', 0.45); }
    else if (kind === 'denied') { st.squash(0.3); st.me?.setExpression?.('sad', 1.2); }
    const own = this.owned;
    this.tryEl?.classList.toggle('on', SLOTS.some((s) => look[s.id] && !own.has(look[s.id])));
  }

  setTab(id, { focus = false } = {}) {
    if (!TAB_BY_ID[id] || !this.root) return;
    const st = this.stage, t = TAB_BY_ID[id];
    if (id !== this.tab) {
      this.tab = id;
      if (this.confirm) this.hush();
      this.sel = null; this.confirm = false;
      this.hover = {}; this.hoverUid = null; this.sticky = {};
      this.sfx('uiClick', 0.4);
      this.render();
      this.ui.tabChanged();
      this.refreshModel();
    }
    if (this.ready) {
      // clothes: stand up in front of the chair; the head and the face: back in it
      if (t.stand && st.mode === 'sit') { st.standUp(); this.sfx('drSpin', 0.4); }
      else if (!t.stand && st.mode === 'stand') { st.sit(); }
      // the hair and the face: the chair lies you back (the lamp comes down); the rest sitting up
      if (!t.stand && this.introDone) st.lieBack(!!t.recline);
      st.zoomTo(t.focus);
      // turn to show the side that matters (your back for a bag), otherwise back round to face the room
      if (t.pose != null) { st.poseYaw = t.pose; st.poseT = 3.5; } else { st.poseYaw = st.mode === 'sit' ? 0 : REST_YAW * 0.5; st.poseT = 1.2; }
    }
    if (focus) this.ui.groups()[0]?.[0]?.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------------------------------------ feedback bits
  toast(text, sub = '') {
    const el = this.toastEl;
    if (!el) return;
    el.textContent = '';
    const b = document.createElement('b'); b.textContent = text; el.appendChild(b);
    if (sub) { const s = document.createElement('span'); s.textContent = sub; el.appendChild(s); }
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    this.toastUntil = this.time + 2.4; // (on the salon's clock)
  }

  /** Haiko says a line: floating text over her head, typed out in her 8-bit voice (on the salon's clock). */
  say(text) {
    const s = this.stage?.stylist, el = this.sayEl;
    if (!s || !text || !el) return;
    el.querySelector('.sl-say-t').textContent = '';
    el.classList.add('on');
    s.talking = true;
    let onChar = () => {};
    try { onChar = talk(s.human, { vol: 0.5 }); } catch { /* audio not ready */ }
    this.saying = { text, t0: this.time, n: 0, onChar, until: this.time + 1.9 + text.length * 0.048 };
  }
  /** Stop what she's saying (it's no longer true). */
  hush() {
    this.sayAt = null;
    if (!this.saying) return;
    this.saying = null;
    this.sayEl?.classList.remove('on');
    if (this.stage?.stylist) this.stage.stylist.talking = false;
  }
  stepSay() {
    const S = this.saying, el = this.sayEl;
    if (!S || !el) return;
    const n = Math.min(S.text.length, Math.floor((this.time - S.t0) / 0.038) + 1);
    if (n > S.n) {
      const span = el.querySelector('.sl-say-t');
      for (let i = S.n; i < n; i++) { span.textContent += S.text[i]; try { S.onChar(S.text[i]); } catch { /* audio */ } }
      S.n = n;
      if (n >= S.text.length && this.stage?.stylist) this.stage.stylist.talking = false;
    }
    if (this.time >= S.until) { el.classList.remove('on'); this.saying = null; if (this.stage?.stylist) this.stage.stylist.talking = false; }
  }

  /** The stylist's name card (a bizarre-manga introduction), in and out. */
  caption(on) { this.capEl?.classList.toggle('on', !!on); }

  // ------------------------------------------------------------------------------------------ per frame
  frame(dt) {
    const st = this.stage;
    if (!st) return;
    this.frames = (this.frames || 0) + 1;
    this.openT += dt; this.time += dt;
    this.covering = !this.closing && (this.ready || this.openT < 20); // (a salon that never loads gives the screen back)
    if (this.ready && !this.introDone && this.introT >= 0) this.intro(dt);
    if (this.pending && this.time >= this.pending.t) { const P = this.pending; this.pending = null; this.land(P); }
    if (this.beatAt && this.time >= this.beatAt.t) { const P = this.beatAt.P; this.beatAt = null; this.beat(P); }
    if (this.sayAt && this.time >= this.sayAt.t) { const L = this.sayAt.text; this.sayAt = null; if (!this.closing) this.say(L); }
    this.pollPad(dt);
    st.frame(dt);
    this.moment?.update(dt);
    this.ui.frame(dt);
    this.stepSay();
    this.placeSay();
    if (this.toastUntil && this.time >= this.toastUntil) { this.toastUntil = 0; this.toastEl?.classList.remove('on'); }
  }

  /** Her line floats over her head while she's in the picture (else low in your frame, like a subtitle), kept inside the
   *  frame you're in and clear of the hint, the line, the floating names, her name card and her Stand's plate. */
  placeSay() {
    const el = this.sayEl, s = this.stage?.stylist;
    if (!el?.classList.contains('on') || !s) return;
    const p = this.stage.headScreen(s.human), R = this.rect || { x: 0, y: 0, w: innerWidth, h: innerHeight };
    const w = el.offsetWidth, h = el.offsetHeight, pad = 8;
    let x, y;
    if (!p.behind && p.x > R.x && p.x < R.x + R.w && p.y > R.y + h * 0.5 && p.y < R.y + R.h) { x = p.x - w / 2; y = p.y - h - pad; }
    else { x = R.x + R.w / 2 - w / 2; y = R.y + R.h - h - pad; }
    const fit = () => { x = Math.round(Math.max(R.x + pad, Math.min(R.x + R.w - w - pad, x))); y = Math.round(Math.max(R.y + pad, Math.min(R.y + R.h - h - pad, y))); };
    fit();
    const ce = this.capEl, cap = ce && (ce.classList.contains('on') || parseFloat(getComputedStyle(ce).opacity) > 0) ? ce.getBoundingClientRect() : null;
    const outs = [...(this.ui?.keepOut() || []), cap, this.moment?.plateRect()].filter((c) => c && c.width > 0);
    for (let pass = 0; pass < 2; pass++) {
      for (const c of outs) {
        if (!(x < c.right + pad && x + w > c.left - pad && y < c.bottom + pad && y + h > c.top - pad)) continue;
        if (c.top - h - pad * 2 >= R.y) y = c.top - h - pad * 2;
        else if (c.bottom + pad * 2 + h <= R.y + R.h) y = c.bottom + pad * 2;
        else if (c.right + pad * 2 + w <= R.x + R.w) x = c.right + pad * 2;
        else x = c.left - w - pad * 2;
        fit();
      }
    }
    el.style.transform = `translate(${x}px, ${y}px)`;
  }

  // ------------------------------------------------------------------------------------------ input
  bindInput() {
    const root = this.root, st = this.stage;
    root.addEventListener('pointerdown', () => { if (this.ready && !this.introDone && this.introT > 0.3) this.endIntro(); }, true);
    // the stage: drag to turn you (seated: the chair turns), wheel / pinch to zoom, tap yourself for a pose
    const cv = st.canvas, ptrs = new Map();
    let drag = null, pinch = null;
    cv.addEventListener('pointerdown', (e) => {
      cv.setPointerCapture?.(e.pointerId);
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) }; drag = null; st.dragging = false; return; }
      drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), v: 0, moved: 0 };
      st.dragging = true;
    });
    cv.addEventListener('pointermove', (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && ptrs.size >= 2) {
        const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d > 10) { st.zoomBy(pinch.d / d); pinch.d = d; this.hintDone(); }
        return;
      }
      if (!drag) return;
      const dx = e.clientX - drag.x, now = performance.now();
      drag.moved = Math.max(drag.moved, Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0));
      const k = 0.011;
      if (st.mode === 'stand') { st.yaw += dx * k; st.poseYaw = null; } else if (st.chair && !st.chairSpin) { st.chair.rotation.y += dx * k; st.chairIdle = 0; st.poseYaw = null; }
      const dtm = Math.max(1, now - drag.t) / 1000;
      drag.v = drag.v * 0.6 + ((dx * k) / dtm) * 0.4;
      drag.x = e.clientX; drag.y = e.clientY; drag.t = now;
      if (drag.moved > 6) this.hintDone();
    });
    const up = (e) => {
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinch = null;
      if (!drag) return;
      st.dragging = false;
      if (drag.moved < 8 && st.pick(e.clientX, e.clientY)) { st.react('pose'); this.sfx('drHover', 0.6); }
      else if (performance.now() - drag.t < 120) { if (st.mode === 'stand') st.yawVel = Math.max(-8, Math.min(8, drag.v)); else st.chairVel = Math.max(-8, Math.min(8, drag.v)); }
      drag = null;
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); st.zoomBy(Math.exp(e.deltaY * 0.0012)); this.hintDone(); }, { passive: false });
    // keys (captured while open, so the game underneath never sees them)
    this.onKey = (e) => {
      if (!this.isOpen || this.closing) return;
      const k = e.key;
      e.stopPropagation();
      if (this.ready && !this.introDone) { this.endIntro(); if (k !== 'Escape') { e.preventDefault(); return; } }
      if (k === 'Escape' || k === 'Backspace') { e.preventDefault(); if (this.confirm) { this.confirm = false; this.hush(); this.renderDetail(); } else this.ui.leave(); return; }
      if (k === 'q' || k === 'Q' || k === 'PageUp' || k === '[') { e.preventDefault(); this.tabStep(-1); return; }
      if (k === 'e' || k === 'E' || k === 'PageDown' || k === ']') { e.preventDefault(); this.tabStep(1); return; }
      if (k === 'z' || k === 'Z' || k === '+' || k === '=') { e.preventDefault(); this.zoomStep(1); return; }
      if (k === 'x' || k === 'X' || k === '-') { e.preventDefault(); this.zoomStep(-1); return; }
      if (k === 'b' || k === 'B') { e.preventDefault(); this.bell(); return; }
      const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] }[k];
      if (dir) { e.preventDefault(); this.moveFocus(dir); return; }
      if ((k === 'Enter' || k === ' ') && this.root.contains(document.activeElement) && this.ui.activate(document.activeElement)) e.preventDefault();
    };
    addEventListener('keydown', this.onKey, true);
  }

  hintDone() { this.hintEl?.classList.add('done'); }

  tabStep(d) {
    const i = TABS.findIndex((t) => t.id === this.tab);
    this.setTab(TABS[(i + d + TABS.length) % TABS.length].id, { focus: true });
  }

  zoomStep(d) {
    const order = ['feet', 'legs', 'full', 'upper', 'head'];
    const st = this.stage, cur = order.indexOf(st.focus);
    const i = cur < 0 ? 2 : cur;
    st.zoomTo(order[Math.max(0, Math.min(order.length - 1, i + (d > 0 ? 1 : -1)))]);
    this.sfx('uiClick', 0.35);
  }

  /** Focus moves along the pieces, the colours and the categories (keys and the pad alike). */
  moveFocus(dir) { this.ui.moveFocus(dir); }

  /** Gamepad: d-pad / left stick move, A wears, B backs out, X takes off, Y buys, bumpers switch categories, triggers
   *  zoom, right stick turns you (or the chair). */
  pollPad(dt) {
    const pads = navigator.getGamepads?.() || [];
    const p = [...pads].find((x) => x && x.connected);
    if (!p) return;
    const B = (i) => !!p.buttons[i]?.pressed, prev = this.pads;
    const edge = (i) => B(i) && !prev[i];
    const ax = p.axes[0] || 0, ay = p.axes[1] || 0, rx = p.axes[2] || 0;
    this.padRep = Math.max(0, (this.padRep || 0) - dt);
    const dir = B(14) || ax < -0.6 ? [-1, 0] : B(15) || ax > 0.6 ? [1, 0] : B(12) || ay < -0.6 ? [0, -1] : B(13) || ay > 0.6 ? [0, 1] : null;
    if (dir && this.padRep <= 0) { this.moveFocus(dir); this.padRep = this.padHeld ? 0.11 : 0.3; this.padHeld = true; }
    if (!dir) this.padHeld = false;
    if (this.ready && !this.introDone && [0, 1, 2, 3].some(edge)) this.endIntro();
    if (edge(0) && this.root.contains(document.activeElement)) this.ui.activate(document.activeElement);
    if (edge(1)) { if (this.confirm) { this.confirm = false; this.hush(); this.renderDetail(); } else this.ui.leave(); }
    if (edge(2)) { const it = this.items.get(this.sel); if (it && it.kind === 'cos' && this.saved[it.key] === it.value) this.commit({ [it.key]: null }, { item: it }); }
    if (edge(3)) this.bell();
    if (edge(4)) this.tabStep(-1);
    if (edge(5)) this.tabStep(1);
    if (edge(6)) this.zoomStep(-1);
    if (edge(7)) this.zoomStep(1);
    const st = this.stage;
    if (Math.abs(rx) > 0.2) { if (st.mode === 'stand') { st.yaw += rx * dt * 3; st.poseYaw = null; st.yawVel = 0; } else if (st.chair) { st.chair.rotation.y += rx * dt * 3; st.chairIdle = 0; } }
    this.pads = Object.fromEntries(p.buttons.map((b, i) => [i, b.pressed]));
  }

  dispose() {
    if (this.isOpen) { cancelAnimationFrame(this.raf); this.isOpen = false; }
    this.teardown();
  }
}
export { REST_YAW };
