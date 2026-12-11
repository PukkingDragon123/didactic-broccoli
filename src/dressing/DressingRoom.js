// The Wardrobe, remade as the Glass Slipper: a beauty salon on the lane (an affectionate homage to a certain bizarre
// manga's little salon of fortunes; all names, models and lines are original). You sit in the barber chair, the big
// bulb mirror glowing behind you; Haiko Kaburagi, the stylist, works on you (src/dressing/stylist.js) and every change
// lands with a dramatic beat (src/dressing/moment.js): poses, menacing pixel kana, a camera snap, a duotone flash.
// The salon is a row of rooms off one aisle (src/dressing/rooms.js), walked between with the big arrows (Q / E): Hair &
// colour, the chair (face, eyes, skin), Hats & glasses, Clothes, Build. In the hat room and the clothes room the pieces
// are out for real (src/dressing/displays.js): hats on head forms, clothes on hangers on brass rails, shoes on a stepped
// shelf, bags on pegs; point at one for its name and price, click it and it flies onto you in a puff of cloud
// (src/dressing/puffs.js). Click a part of yourself (your head, top, legs, feet, face) and you go where that's changed.
// The other rooms keep the collection in a panel for now (the hair book and the scale are on their way).
// The collection is a pixel-art panel on the right (src/dressing/pixui.js frames, Alagard type): the categories as
// ribbons (styling: hair, colour, face, skin, build; wardrobe: hats, glasses, tops, bottoms, shoes, bags), every piece a
// gilt-framed card with a spinning 3D render of the real model (src/dressing/previews.js), framed in its rarity's metal,
// marked owned, worn, locked (with how you get it) or priced. Point at a card and you try it on at once; click and Haiko
// puts it on you (saved: state.avatar, the 'avatar' event). Pieces you don't own stay on while you look ("trying on");
// shop pieces are bought at the counter (Buy, then Pay: a confirm step with your wallet before and after).
// Everything (the stage and its GL context, the previews and theirs, the kana overlay, the page) is made on open and
// freed on close.
//   const room = new DressingRoom(game);  room.open({ from: 'menu' | 'mirror' }) -> Promise (resolves on close)
import './salon.css';
import * as THREE from 'three';
import { audio } from '../core/audio.js';
import { COSMETIC_BY_ID, SLOTS } from '../people/cosmetics.js';
import { normalizeAvatar, avatarSpec, createAvatarHuman } from '../people/avatar.js';
import { RARITIES } from '../data/rarity.js';
import { hasPrint, printOf, loadPrint } from '../cosmetics/prints.js';
import { ensureState } from '../game/stateExt.js';
import { talk } from '../people/voice.js';
import { Stage, REST_YAW } from './stage.js';
import { Previews } from './previews.js';
import { Moment } from './moment.js';
import { STYLIST } from './stylist.js';
import { installPixUI } from './pixui.js';
import { salonArt } from './posters.js';
import { TABS, TAB_BY_ID, TAB_OF, sections, itemsOf, status, howTo, counts } from './catalog.js';
import { ROOMS, ROOM_BY_ID, ROOM_OF_TAB, spotAt, viewBox } from './rooms.js';
import { BAY_X } from './hall.js';
import { STAND } from './salon.js';
import { Displays, isWorn } from './displays.js';
import { Gauges } from './gauges.js';
import { Puffs } from './puffs.js';
import { icon } from './pixui.js';
import { claimItch, DUCK_ID } from '../cosmetics/itch.js';
import { installDressSounds } from './sounds.js';
import { loadPixelKit, pkReady, pkURL } from '../ui/pixelkit.js';
import { spinIcons } from '../ui/spinIcons.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const yen = (n) => '¥' + Math.max(0, Math.floor(n)).toLocaleString('en-US');
const hexCss = (c) => '#' + (c ?? 0).toString(16).padStart(6, '0');
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const LOOK_KEYS = ['body', 'shape', 'wt', 'ht', 'skin', 'hair', 'hairCol', 'top', 'topCol', 'bottom', 'botCol', 'eyes', 'brows', 'cheeks', 'eyeCol', ...SLOTS.map((s) => s.id)];
const lookOf = (a) => Object.fromEntries(LOOK_KEYS.map((k) => [k, a[k] ?? null]));
const sameLook = (a, b) => LOOK_KEYS.every((k) => (a[k] ?? null) === (b[k] ?? null));
const SHORT_HOW = { ach: 'Trophy', quest: 'Quest', capsule: 'Capsule', web: 'Mail order', thrift: 'Thrift', itch: 'Free' };
const RAR_FRAME = { common: 'common', uncommon: 'uncommon', rare: 'rare', ultra: 'ultra', secret: 'secret' };
const VIEW_NAME = { room: 'Whole room', hats: 'Hat wall', glasses: 'Glasses', tops: 'Tops', bottoms: 'Bottoms', shoes: 'Shoes & bags', book: 'Look book', dye: 'Dye shelf', face: 'Face book', tones: 'Colours', weight: 'Scale', height: 'Height rule' };
const PART_NAME = { head: 'Your hair', hat: 'Your hat', face: 'Your face', glasses: 'Your glasses', top: 'Your top', bottom: 'Your legs', shoes: 'Your shoes', bag: 'Your bag' };
const FLY = 0.42; // (a piece's flight from its spot to you)
const TAB_KEY = { hair: 'hair', hairCol: 'hairCol', face: 'eyes', skin: 'skin', body: 'body', hats: 'hat', glasses: 'face', tops: 'top', bottoms: 'bottom', shoes: 'shoes', bags: 'bag' };

// Haiko's lines: short, plain, in her voice (a beautician who thinks a good face brings good luck)
const LINES = {
  hello: ['Sit, sit. Let me look at you.', 'There you are. Chair\'s warm.', 'Come in. Mind the step.'],
  mirror: ['Back again? Good. Sit down.', 'Mirror not good enough at home? Sit.'],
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
    this.S = ensureState(game, 'dressing', { v: 1, seen: null, tab: 'hair', room: 'chair' });
    this.roomId = 'chair'; this.viewId = 'room';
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
    this.scroll?.querySelector(`[data-uid="cos:${CSS.escape(id)}"] .sl-new`)?.classList.add('gone');
    this.renderTabs();
  }
  sfx(n, v = 0.5) { try { audio.init(); audio.play(n, { vol: v }); } catch { /* audio not ready */ } }
  /** The room you're in, and whether its pieces are out in 3D (no panel). */
  get R() { return ROOM_BY_ID[this.roomId] || ROOM_BY_ID.chair; }
  get is3D() { return !this.R.panel; }
  /** Something to do a moment from now on the salon's clock. */
  later(sec, fn) { (this.timers ||= []).push({ t: this.time + sec, fn }); }

  // ------------------------------------------------------------------------------------------ open / close
  open({ from = 'menu' } = {}) {
    const g = this.game;
    if (this.isOpen) return this.done;
    if (g.visiting) { g.news?.('The salon\'s on your own lane', 'You can change clothes from your own shop.', 4000); return Promise.resolve(g.state.avatar); }
    this.from = from;
    this.isOpen = true;
    this.closing = false;
    this.sticky = {}; this.hover = {}; this.sel = null; this.hoverUid = null; this.confirm = false;
    // (the way in is always in the chair; then you go back to the room you were last in)
    this.roomId = 'chair'; this.viewId = 'room'; this.timers = [];
    this.tab = ROOM_OF_TAB[this.S.tab] === 'chair' ? this.S.tab : 'face';
    this.done = new Promise((res) => { this.resolve = res; });
    if (from === 'mirror') {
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
    this.openT = 0; this.frames = 0; this.time = 0; this.lastLook = null; this.pending = null;
    const st = this.stage;
    this.loadP = st.load().then(() => {
      if (!this.isOpen || this.stage !== st) return;
      st.mode = 'sit';
      // the way in: you in the chair facing the mirror, then she turns you round to face the room
      st.turnChair(Math.PI, true);
      st.setLook(this.shown);
      this.lastLook = lookOf(this.shown); this.builtLook = this.shown; this.renderLook();
      if (from === 'mirror') st.shot('mirror', { cut: true }); else st.shot('wide', { cut: true });
      st.stylist.goTo('greet', true);
      this.puffs = new Puffs(st.scene); st.fx = this.puffs;
      this.displays = new Displays(this);
      this.gauges = new Gauges(this);
      this.render();
      this.ready = true;
      this.openT = 0;
      this.introT = 0;
      this.root.classList.add('on');
      this.sfx('drOpen', 0.6);
      // the sign's lettering and the posters (people rendered by the cards' renderer): a moment after the way in
      salonArt(this.previews, st.set).then((a) => { if (this.stage === st && this.isOpen) this.art = a; else a.dispose(); }).catch((e) => console.warn('salon posters', e));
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
    if (at(0.35)) { this.caption(true); this.say(pick(this.from === 'mirror' ? LINES.mirror : LINES.hello)); }
    if (at(1.1)) s.goTo('work');
    if (at(1.75)) { s.move('push'); this.sfx('drSpin', 0.6); st.spinChair(1, 1.25); st.release(2.6); st.zoomTo(TAB_BY_ID[this.tab].focus); }
    if (at(2.1)) this.root.classList.add('ui-on');
    if (at(2.4)) this.caption(false);
    if (at(3.2)) this.endIntro();
  }
  endIntro() {
    if (this.introDone) return;
    this.introDone = true; this.introT = -1;
    const st = this.stage;
    this.caption(false);
    this.root.classList.add('ui-on');
    if (st.chairSpin) { st.chairSpin.t = st.chairSpin.dur; }
    st.turnChair(0, !st.chairSpin);
    st.stylist.goTo('work');
    st.release(4);
    st.zoomTo(TAB_BY_ID[this.tab].focus);
    st.stylist.idle();
    const go = this.S.room;
    if (go && go !== 'chair' && ROOM_BY_ID[go]) this.later(0.35, () => this.goRoom(go));
    else if (this.is3D) { this.displays?.setRoom('chair'); this.setView('room'); this.render(); }
  }

  close() {
    if (!this.isOpen || this.closing) return;
    this.closing = true;
    this.covering = false; // the game draws again underneath while the salon fades away
    this.moment?.stop();
    if (this.ready) this.say(pick(LINES.bye));
    this.sfx('drHover', 0.5);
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
    this.S.tab = this.tab; this.S.room = this.roomId;
    this.teardown();
    document.body.classList.remove('dressing-on');
    g.save?.();
    if (this.from === 'mirror') {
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
    this.art?.dispose(); this.art = null;
    this.previews?.dispose(); this.previews = null;
    this.displays?.dispose(); this.displays = null;
    this.gauges?.dispose(); this.gauges = null; this.focus3d = null; this.gdrag = null;
    this.puffs?.dispose(); this.puffs = null;
    this.stage?.dispose(); this.stage = null;
    this.root?.remove(); this.root = null;
    this.scroll = this.items = this.secs = null;
  }

  // ------------------------------------------------------------------------------------------ DOM
  build() {
    const root = this.root = document.createElement('div');
    root.className = 'sl';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Salon Glass Slipper: wardrobe');
    root.innerHTML = `
      <div class="sl-stagehost"></div>
      <div class="sl-fxhost"></div>
      <div class="sl-ui">
        <div class="sl-top">
          <button class="sl-back" data-act="close"><i class="sl-ico back" aria-hidden="true"></i><span>${this.from === 'mirror' ? 'Step away' : 'Leave'}</span></button>
          <div class="sl-sign"><b>Glass Slipper</b><span>Beauty salon · cuts · colour · wardrobe</span></div>
        </div>
        <div class="sl-wallet" aria-live="polite"></div>
        <div class="sl-say" aria-live="polite"><b class="sl-say-who">${esc(STYLIST.short)}</b><span class="sl-say-t"></span></div>
        <div class="sl-caption" aria-hidden="true"><b>${esc(STYLIST.name)}</b><i></i><span>${esc(STYLIST.title)}</span></div>
        <div class="sl-look" aria-hidden="true"><i class="sl-look-pic"></i><b>Your look</b><div class="sl-trying">Trying on · not yours yet</div></div>
        <div class="sl-view">
          <div class="sl-zoom" role="group" aria-label="Camera">
            <button data-zoom="head">Head</button><button data-zoom="upper">Body</button><button data-zoom="full">Full</button><button data-zoom="feet">Feet</button>
          </div>
          <div class="sl-views" role="group" aria-label="Look at"></div>
          <div class="sl-hint"></div>
        </div>
        <button class="sl-arrow l" data-go="-1"><i aria-hidden="true"></i><span></span></button>
        <button class="sl-arrow r" data-go="1"><i aria-hidden="true"></i><span></span></button>
        <div class="sl-pagers"></div>
        <div class="sl-l3" aria-live="polite"></div>
        <div class="sl-ph" aria-hidden="true"></div>
        <div class="sl-detail sl-plate idle" aria-live="polite"></div>
        <section class="sl-panel" aria-label="Collection">
          <header class="sl-head">
            <div class="sl-groups" role="tablist"><button data-group="style">Styling</button><button data-group="wear">Wardrobe</button></div>
            <div class="sl-total"></div>
          </header>
          <nav class="sl-tabs" role="tablist" aria-label="Categories"></nav>
          <div class="sl-titlebar"><h2 class="sl-h-name"></h2><span class="sl-h-count"></span></div>
          <div class="sl-scrollwrap"><div class="sl-scroll" tabindex="-1"></div></div>
          <div class="sl-detail" aria-live="polite"></div>
        </section>
        <div class="sl-toast" aria-live="polite"></div>
      </div>`;
    document.body.appendChild(root);
    installPixUI(root);
    loadPixelKit().then(() => { if (this.root === root && pkReady()) root.style.setProperty('--coin', `url(${pkURL('coin100', 0, 1)})`); });
    const $ = (s) => root.querySelector(s);
    this.panel = $('.sl-panel'); this.tabsEl = $('.sl-tabs'); this.scroll = $('.sl-scroll'); this.panelDetail = this.detailEl = $('.sl-panel .sl-detail');
    this.plateEl = $('.sl-plate'); this.viewsEl = $('.sl-views'); this.pagersEl = $('.sl-pagers'); this.l3El = $('.sl-l3');
    this.arrows = [$('.sl-arrow.l'), $('.sl-arrow.r')]; this.signEl = $('.sl-sign'); this.phEl = $('.sl-ph');
    root.style.setProperty('--pi-bigR', `url(${icon('bigR')})`);
    this.nameEl = $('.sl-h-name'); this.countEl = $('.sl-h-count'); this.walletEl = $('.sl-wallet'); this.totalEl = $('.sl-total');
    this.sayEl = $('.sl-say'); this.tryEl = $('.sl-trying'); this.hintEl = $('.sl-hint'); this.toastEl = $('.sl-toast'); this.capEl = $('.sl-caption');
    this.lookPic = $('.sl-look-pic');
    this.stage = new Stage(this.game, $('.sl-stagehost'));
    this.previews = new Previews(this.game, $('.sl-scrollwrap'), this.scroll);
    this.moment = new Moment(this);
    this.bindInput();
    this.onResize = () => { if (this.isOpen) this.layout(); };
    this.ro = new ResizeObserver(this.onResize);
    this.ro.observe(root);
    addEventListener('resize', this.onResize);
  }

  /** The art scale (whole screen pixels per art pixel), the type sizes (Alagard's 16 px grid), and the free area. */
  layout() {
    const W = innerWidth, H = innerHeight, r = this.root.style;
    const px = Math.max(2, Math.min(4, Math.round(H / 400)));
    r.setProperty('--px', String(px));
    r.setProperty('--pxc', String(Math.max(2, px - 1)));
    // the type: the game's UI scale (src/ui/scale.js sets --t1..--t4 on the page), a step up for the salon, and never
    // under Alagard at 2x for a label or a hint (it reads from the couch at 1080p)
    const css = getComputedStyle(document.documentElement), T = (n, d) => parseFloat(css.getPropertyValue(n)) || d;
    const g2 = T('--t2', 32), g3 = T('--t3', 48), g4 = T('--t4', 64);
    r.setProperty('--t1', `${Math.max(32, g2)}px`);
    r.setProperty('--t2', `${Math.max(32, g3)}px`);
    r.setProperty('--t3', `${Math.max(48, g4)}px`);
    r.setProperty('--t4', `${Math.max(48, g4)}px`);
    // the panel: about six tenths of the height wide, never more than half the screen
    const pw = Math.round(Math.min(W * 0.5, Math.max(400, H * 0.62)));
    r.setProperty('--pw', `${pw}px`);
    r.setProperty('--ps', px >= 3 ? '2' : '1'); // (PixelSans at its 11 px grid, or twice that)
    const top = this.root.querySelector('.sl-top');
    r.setProperty('--top-h', `${Math.max(40, top?.offsetHeight || 0)}px`);
    // (a room with its pieces out in 3D has the whole screen; a panel room leaves the panel its side)
    this.root.classList.toggle('room-3d', this.is3D);
    this.root.classList.toggle('narrow', W / H < 1.45); // (a squarer screen: the side arrows lose their labels)
    const rect = this.is3D ? { x: 0, y: 0, w: W, h: H } : { x: 0, y: 0, w: Math.max(240, W - pw - px * 8), h: H };
    this.rect = rect;
    r.setProperty('--free-w', `${rect.w}px`);
    this.stage.layout(rect);
    this.previews.layout();
    this.fitPad();
  }
  /** A 3D room's view keeps its pieces (and you) clear of the side arrows: the fit leaves their width free. */
  fitPad() {
    const st = this.stage, W = innerWidth;
    if (!st) return;
    let pad = 0;
    if (this.is3D) for (const a of this.arrows || []) {
      if (a.hidden) continue;
      const b = a.getBoundingClientRect();
      if (b.width) pad = Math.max(pad, b.left < W / 2 ? b.right / W : (W - b.left) / W);
    }
    st.padX = Math.min(0.2, pad);
  }
  /** A point across the free area (fraction), for screen-anchored lettering. */
  freeCentre(fx = 0.5) { return ((this.rect?.w || innerWidth) * fx) / innerWidth; }

  render() {
    this.renderNav();
    this.renderTabs();
    this.renderPage();
    this.renderWallet();
    this.renderDetail();
    this.renderViews();
    this.renderLook();
  }

  /** The look card (top left): a spinning render of you as you're saved, in an enamel photo frame (src/ui/spinIcons.js;
   *  rendered from the live you on the stage once it wears the saved look, one sheet a look). */
  renderLook() {
    const el = this.lookPic;
    if (!el) return;
    const saved = normalizeAvatar(this.saved), k = JSON.stringify(lookOf(saved));
    let h = 0;
    for (let i = 0; i < k.length; i++) h = (Math.imul(h, 31) + k.charCodeAt(i)) | 0;
    const key = `salon-look:${h >>> 0}`, spin = spinIcons(this.game);
    if (el.dataset.spin === key && spin.get(key)) return;
    // a stand-in of you for the photo, standing at ease whatever you're doing on the stage; framed head to knees
    spin.apply(el, key, () => {
      if (!this.isOpen) return null;
      const me = createAvatarHuman(saved, { lazy: false });
      me.shiftT = 1e9; me.fidgetT = 1e9;
      try { for (let i = 0; i < 8; i++) me.update(0.05); } catch { /* (the bind pose will do) */ }
      setTimeout(() => me.dispose?.(), 4000);
      return { obj: me.root, solid: true, fit: (b) => { b.min.y += (b.max.y - b.min.y) * 0.34; } };
    });
  }

  /** The room's name on the sign, the arrows to the rooms either side, the hint. */
  renderNav() {
    if (!this.root) return;
    const i = ROOMS.findIndex((r) => r.id === this.roomId), R = this.R;
    this.signEl.innerHTML = `<b>${esc(R.name)}</b><span>${esc(R.kicker)}</span>`;
    [ROOMS[i - 1], ROOMS[i + 1]].forEach((n, k) => {
      const a = this.arrows[k];
      a.hidden = !n;
      if (n) { a.querySelector('span').textContent = n.name; a.setAttribute('aria-label', `Go to ${n.name}`); }
    });
    this.fitPad();
    const hint = this.root.querySelector('.sl-hint');
    hint.textContent = this.is3D ? (this.R.id === 'build' ? 'Drag the needle or the headpiece · Click a page · Q E rooms' : 'Click a piece · Click yourself · Tab picks · Q E rooms') : 'Drag to turn · Scroll to zoom · Click yourself to change that part · Q E rooms';
  }

  /** The 3D rooms' look-at buttons (the whole room, each display) and the displays' page turners. */
  renderViews() {
    if (!this.viewsEl) return;
    const R = this.R;
    if (!this.is3D) { this.viewsEl.innerHTML = ''; this.pagersEl.innerHTML = ''; return; }
    this.viewsEl.innerHTML = Object.keys(R.views).map((v) => `<button data-view="${v}" class="${v === this.viewId ? 'on' : ''}">${esc(VIEW_NAME[v] || v)}</button>`).join('');
    const D = this.displays;
    this.pagersEl.innerHTML = D ? D.inRoom(R.id).filter((d) => D.pages(d) > 1).map((d) => `<div class="sl-pager" data-disp="${d.id}"><button data-page="-1" aria-label="${esc(d.title)}: previous"><i></i></button><span>${d.page + 1} / ${D.pages(d)}</span><button data-page="1" aria-label="${esc(d.title)}: next"><i></i></button></div>`).join('') : '';
  }

  renderTabs() {
    if (!this.tabsEl) return;
    const own = this.owned, C = counts(this.game, own), grp = TAB_BY_ID[this.tab].group;
    const newIn = (t) => (t.slot ? [...own].filter((id) => COSMETIC_BY_ID[id]?.slot === t.slot && this.isNew(id)).length : 0);
    for (const b of this.root.querySelectorAll('[data-group]')) b.classList.toggle('on', b.dataset.group === grp);
    void grp;
    this.tabsEl.innerHTML = TABS.filter((t) => this.R.tabs.includes(t.id)).map((t, i) => {
      const c = C[t.id], n = newIn(t);
      const label = `${t.name}${c ? `, ${c.own} of ${c.total} collected` : ''}${n ? `, ${n} new` : ''}`;
      return `<button class="sl-tab${t.id === this.tab ? ' on' : ''}" role="tab" aria-selected="${t.id === this.tab}" data-tab="${t.id}" aria-label="${esc(label)}" style="--i:${i}">
        <span>${esc(t.short || t.name)}</span>${c ? `<small>${c.own}/${c.total}</small>` : ''}${n ? '<i class="sl-dot"></i>' : ''}</button>`;
    }).join('');
    const A = C.all;
    this.totalEl.innerHTML = `<span>Collection</span><b>${A.own}<small>/${A.total}</small></b><i class="sl-bar"><i style="width:${Math.round((A.own / Math.max(1, A.total)) * 100)}%"></i></i>`;
  }

  renderWallet() {
    if (!this.walletEl) return;
    this.walletEl.innerHTML = `<i class="sl-coin" aria-hidden="true"></i><b>${yen(this.game.state.money)}</b>`;
  }

  renderPage() {
    if (this.is3D) {
      const own = this.owned, look = this.saved;
      this.items = new Map(this.R.tabs.flatMap((id) => itemsOf(sections(id, look, this.game, own))).map((it) => [it.uid, it]));
      this.secs = [];
      this.previews.setCards([], look);
      return;
    }
    const t = TAB_BY_ID[this.tab], own = this.owned, look = this.saved;
    const secs = this.secs = sections(this.tab, look, this.game, own);
    this.items = new Map(itemsOf(secs).map((it) => [it.uid, it]));
    const C = counts(this.game, own)[this.tab];
    this.nameEl.textContent = t.name;
    this.countEl.innerHTML = C ? `${C.own} of ${C.total}<i class="sl-bar"><i style="width:${Math.round((C.own / Math.max(1, C.total)) * 100)}%"></i></i>` : '<em>Free to change</em>';
    const shown = this.shown;
    this.scroll.innerHTML = secs.map((s) => `<section class="sl-sec"><h3><span>${esc(s.title.replace(/^Outfits: /, ''))}</span></h3>
      <div class="${s.kind === 'chips' ? 'sl-chips' : 'sl-grid'}">${s.items.map((it) => (s.kind === 'chips' ? this.chipHTML(it, look, shown) : this.cardHTML(it, look, shown, own))).join('')}</div></section>`).join('');
    const cards = [];
    for (const el of this.scroll.querySelectorAll('.sl-card')) {
      const it = this.items.get(el.dataset.uid), pic = el.querySelector('.sl-pic');
      if (it && pic && (it.kind === 'cos' || it.kind === 'base')) cards.push({ uid: it.uid, item: it, pic, locked: status(this.game, it, own) === 'locked' });
    }
    this.previews.setCards(cards, look);
  }

  cardHTML(it, look, shown, own) {
    const worn = (look[it.key] ?? null) === it.value, trying = !worn && (shown[it.key] ?? null) === it.value;
    const st = status(this.game, it, own), c = it.c;
    const rar = RAR_FRAME[c?.rarity] || 'common';
    let tag = '';
    if (worn) tag = '<span class="sl-tag worn">Wearing</span>';
    else if (it.kind === 'cos' && st === 'shop') tag = `<span class="sl-tag price"><i class="sl-coin s"></i>${esc(yen(c.price))}</span>`;
    else if (st === 'locked') {
      const h = howTo(this.game, c);
      tag = `<span class="sl-tag lock"><i class="sl-ico lock"></i>${esc(h.kind === 'level' ? `Level ${h.prog?.max}` : SHORT_HOW[h.kind] || h.label)}</span>`;
    } else if (it.kind === 'cos') tag = '<span class="sl-tag own"><i class="sl-ico check"></i>Owned</span>';
    else tag = '<span class="sl-tag free">Free</span>';
    const pic = it.kind === 'none' ? '<span class="sl-pic none"><span>None</span></span>' : '<span class="sl-pic"></span>';
    const isNew = it.kind === 'cos' && this.isNew(it.value);
    return `<button class="sl-card f-${rar} st-${st}${worn ? ' worn' : ''}${trying ? ' trying' : ''}${this.sel === it.uid ? ' sel' : ''}" data-uid="${esc(it.uid)}" aria-label="${esc(`${it.name}${worn ? ', wearing' : st === 'locked' ? ', locked' : st === 'shop' ? `, ${yen(c.price)}` : ''}`)}">
      ${pic}${isNew ? '<i class="sl-new">New</i>' : ''}
      <span class="sl-name">${esc(it.name)}</span>${tag}
    </button>`;
  }

  chipHTML(it, look, shown) {
    const worn = (look[it.key] ?? null) === it.value, trying = !worn && (shown[it.key] ?? null) === it.value;
    const col = it.col == null ? null : hexCss(it.col);
    // (a swatch is a thing: hair dye in a bottle, cloth colours on a thread spool, skin and eyes as enamel chips)
    const thing = it.key === 'hairCol' ? ' bottle' : it.key === 'topCol' || it.key === 'botCol' ? ' spool' : '';
    return `<button class="sl-chip${worn ? ' worn' : ''}${trying ? ' trying' : ''}" data-uid="${esc(it.uid)}" aria-label="${esc(it.name)}${worn ? ', wearing' : ''}" title="${esc(it.name)}">
      <span class="sl-sw${thing}${col ? '' : ' auto'}" style="${col ? `--c:${col}` : ''}"></span><span class="sl-chip-n">${esc(it.name)}</span>
    </button>`;
  }

  /** The plate at the bottom: what you're looking at, how you get it, and the buttons (and the buy step). */
  renderDetail() {
    const el = this.detailEl;
    if (!el) return;
    const it = this.sel ? this.items?.get(this.sel) : null;
    const cls = el === this.plateEl ? 'sl-detail sl-plate' : 'sl-detail';
    if (this.plateEl && el !== this.plateEl) this.plateEl.className = 'sl-detail sl-plate idle';
    if (!it) {
      el.className = `${cls} idle`;
      el.innerHTML = `<p class="sl-d-idle">Point at a piece to try it on. Click and ${esc(STYLIST.short)} puts it on you.</p>`;
      return;
    }
    const g = this.game, look = this.saved, own = this.owned, st = status(g, it, own), c = it.c;
    const worn = (look[it.key] ?? null) === it.value;
    const R = c ? RARITIES[c.rarity] || RARITIES.common : null;
    let how = '', act = '';
    if (it.kind === 'cos' && st !== 'owned') {
      const h = howTo(g, c);
      const bar = h.prog ? `<div class="sl-prog"><i class="sl-bar"><i style="width:${Math.round((h.prog.n / h.prog.max) * 100)}%"></i></i><span>${h.prog.unit === 'level' ? `Level ${h.prog.n} of ${h.prog.max}` : h.prog.unit === 'steps' ? `Step ${h.prog.n + 1} of ${h.prog.max}` : `${h.prog.n.toLocaleString('en-US')} / ${h.prog.max.toLocaleString('en-US')}`}</span></div>` : '';
      if (st === 'shop') {
        const short = g.state.money < c.price;
        if (this.confirm && !short) {
          how = `<div class="sl-how buy"><span class="sl-lab">At the counter</span><span>${esc(c.name)} for <b>${esc(yen(c.price))}</b>?</span><small>Wallet ${esc(yen(g.state.money))} <i class="sl-ico arrowR"></i> ${esc(yen(g.state.money - c.price))}</small></div>`;
          act = `<button class="sl-btn buy" data-act="pay"><span>Pay ${esc(yen(c.price))}</span></button><button class="sl-btn plain" data-act="cancel"><span>Not now</span></button>`;
        } else {
          how = `<div class="sl-how"><span class="sl-lab">For sale</span><span>${short ? `You need ${esc(yen(c.price - g.state.money))} more.` : 'Pay at the counter and wear it out.'}</span></div>`;
          act = `<button class="sl-btn buy${short ? ' off' : ''}" data-act="buy"${short ? ' aria-disabled="true"' : ''}><i class="sl-coin s"></i><span>Buy ${esc(yen(c.price))}</span></button>`;
        }
      } else if (h.kind === 'itch') {
        how = `<div class="sl-how"><span class="sl-lab">${esc(h.label)}</span><span>${esc(h.text)}. ${esc(h.sub)}</span></div>`;
        act = '<button class="sl-btn go" data-act="itch"><span>Take it</span></button>';
      } else {
        how = `<div class="sl-how"><span class="sl-lab"><i class="sl-ico lock"></i>${esc(h.label)}</span><span>${esc(h.text)}</span>${h.sub ? `<small>${esc(h.sub)}</small>` : ''}${bar}</div>`;
        act = '<span class="sl-btn off"><span>Not yours yet</span></span>';
      }
    } else if (it.kind === 'cos' || it.kind === 'none') {
      act = worn ? (it.kind === 'cos' ? '<button class="sl-btn plain" data-act="off"><span>Take off</span></button>' : '<span class="sl-btn off"><span>As you are</span></span>') : `<button class="sl-btn go" data-act="wear"><span>${it.kind === 'none' ? 'Take it off' : 'Wear it'}</span></button>`;
    } else act = worn ? '<span class="sl-btn off"><span>Wearing</span></span>' : '<button class="sl-btn go" data-act="wear"><span>Keep it</span></button>';
    const NONE = { hat: 'Nothing on your head. Let the hair do the talking.', face: 'Nothing over your face. Just you.', bag: 'Hands free.', shoes: 'Your own sneakers from the lane. Comfortable, and paid for.' };
    const desc = c?.desc || (it.kind === 'none' ? NONE[it.key] || 'Nothing at all.' : it.kind === 'swatch' ? 'A colour. Change it any time, no charge.' : 'Part of your everyday look. No charge.');
    // (an everyday top or pair of bottoms: its colours right here, in the 3D rooms)
    let sw = '';
    if (el === this.plateEl && it.kind === 'base' && (it.key === 'top' || it.key === 'bottom' || it.key === 'hair')) {
      const ck = it.key === 'top' ? 'topCol' : it.key === 'hair' ? 'hairCol' : 'botCol', shown = this.shown; // (spools; dye bottles for hair)
      const chips = [...this.items.values()].filter((x) => x.kind === 'swatch' && x.key === ck);
      sw = `<div class="sl-chips sl-d-sw">${chips.map((x) => this.chipHTML(x, look, shown)).join('')}</div>`;
    }
    el.className = `${cls} st-${st}${this.confirm ? ' confirm' : ''}`;
    el.innerHTML = `
      <div class="sl-d-top"><b class="sl-d-name">${esc(it.name)}</b>${R ? `<span class="sl-d-rar r-${esc(c.rarity)}" style="--rc:${R.color}">${esc(R.name)}</span>` : ''}${worn ? '<span class="sl-d-on">Wearing</span>' : ''}</div>
      <p class="sl-d-desc">${esc(desc)}</p>${how}${sw}
      <div class="sl-d-act">${act}</div>`;
  }

  // ------------------------------------------------------------------------------------------ actions
  /** Put a piece on for real (or keep a base option): saved at once; Haiko's move, then the change lands with a beat. */
  commit(change, { at: _at, rarity = 'common', item = null, sound = true, bought = false } = {}) {
    const g = this.game;
    const A = g.state.avatar = normalizeAvatar({ ...this.saved, ...change });
    for (const k of Object.keys(change)) { delete this.sticky[k]; delete this.hover[k]; }
    for (const k of Object.keys(this.sticky)) if (this.sticky[k] === A[k]) delete this.sticky[k];
    this.confirm = false;
    g.save?.();
    g.events.emit('avatar', A);
    this.displays?.sync(this.shown);
    this.later(0.05, () => this.displays?.restock()); // (what changed: the pages that show you, the clothes cut to your build)
    if (item?.c && hasPrint(item.value) && !printOf(item.value)) loadPrint(item.value).then(() => { g.events.emit('avatar', g.state.avatar); this.lastLook = null; this.refreshModel(); });
    const tab = TAB_BY_ID[TAB_OF[item?.key] || this.tab] || TAB_BY_ID[this.tab];
    const big = bought || rarity === 'rare' || rarity === 'ultra' || rarity === 'secret';
    // her move first (snip, brush, set it straight, the reveal), then the change lands mid-move with the beat
    const st = this.stage, s = st?.stylist;
    const flies = this.is3D && this.displays?.flies(item);
    let move = flies ? 'present' : tab.move || 'present';
    let lead = this.introDone && s ? ({ snip: 0.95, brush: 0.85, place: 0.7, present: 0.4 }[move] ?? 0.6) : 0;
    if (flies) lead = FLY; // (the piece is on its way over)
    else if (this.is3D && item) {
      // (a page or a bottle: used where it is; a puff off the page, the bottle lifts and tips)
      const w = this.displays?.where(item);
      if (w?.disp.kind === 'bottle') this.displays.poke(item);
      else if (w) this.puffs?.burst(this.displays.spotPoint(w.spot), { n: 6, r: 0.07, size: 0.12 });
    }
    // a rare piece or a purchase in the chair: she gives the chair a spin first, and it lands as you come round
    if (big && st?.mode === 'sit' && this.introDone && s) { move = 'push'; st.spinChair(1, 0.95); lead = 0.95; this.sfx('drSpin', 0.6); }
    if (s && this.introDone) { s.move(move); this.sfx(move === 'snip' ? 'drSnip' : move === 'brush' ? 'drBrush' : 'drHover', 0.7); }
    this.pending = { t: this.time + lead, rarity, sound, big, bought, tab: tab.id, item };
    this.render();
  }

  /** The change lands: you rebuilt in the new look, the beat, a line. */
  land(P) {
    const st = this.stage;
    this.refreshModel('equip', { rarity: P.rarity });
    if (P.sound) this.sfx(P.rarity === 'secret' ? 'drSecret' : P.rarity === 'rare' || P.rarity === 'ultra' ? 'drRare' : 'drRustle', 0.8);
    if (st.mode === 'stand' && (P.tab === 'tops' || P.tab === 'bottoms' || P.tab === 'body')) st.yawVel = 9; // a twirl
    this.puffFor(P.item?.key || TAB_KEY[P.tab], P.rarity);
    this.moment.play({ kind: P.bought ? 'don' : P.big ? 'do' : 'go', big: P.big, snap: this.is3D ? P.big : undefined });
    const L = P.bought ? LINES.bought : LINES[P.tab];
    if (L && (P.bought || Math.random() < 0.7)) this.sayAt = { t: this.time + 0.65, text: pick(L) };
  }

  /** Click / Enter on an item. */
  choose(it) {
    if (!it) return;
    const g = this.game, look = this.saved, own = this.owned, st = status(g, it, own);
    if (this.sel !== it.uid && !(it.kind === 'swatch' && this.is3D)) { this.confirm = false; this.sel = it.uid; }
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
    if (st === 'owned') {
      if (look[it.key] === it.value && !this.sticky[it.key]) { this.stage.react('pose'); this.sfx('drHover', 0.6); this.renderDetail(); this.markCards(); return; }
      this.commit({ [it.key]: it.value }, { rarity: c.rarity, item: it });
      return;
    }
    // not yours: it stays tried on; shop pieces can be bought from the plate, the rest say how you get them
    this.sticky[it.key] = it.value;
    delete this.hover[it.key];
    if (this.is3D) {
      this.displays?.sync(this.shown);
      this.later(FLY, () => { this.refreshModel(st === 'locked' ? 'denied' : 'try'); this.puffFor(it.key, 'common', 0.7); });
    } else { this.refreshModel(st === 'locked' ? 'denied' : 'try'); this.puffFor(it.key, 'common', 0.7); }
    this.sfx(st === 'locked' ? 'drDenied' : 'drHover', 0.6);
    this.tryPose(it);
    if (Math.random() < 0.35) this.say(pick(st === 'locked' ? LINES.locked : LINES.trying));
    this.renderDetail();
    this.markCards();
  }

  /** Buy (the first press asks; Pay or B again settles it). */
  buy() {
    const it = this.sel ? this.items?.get(this.sel) : null;
    if (!it?.c) return;
    const g = this.game, c = it.c, own = this.owned;
    if (status(g, it, own) !== 'shop') return;
    if (g.state.money < c.price) {
      this.sfx('error', 0.45);
      const b = this.detailEl.querySelector('.sl-btn.buy');
      b?.classList.remove('shake'); void b?.offsetWidth; b?.classList.add('shake');
      this.say(pick(LINES.short));
      return;
    }
    if (!this.confirm) { this.confirm = true; this.sticky[c.slot] = c.id; this.displays?.sync(this.shown); this.refreshModel('try'); this.sfx('uiClick', 0.5); this.renderDetail(); return; }
    this.pay();
  }
  pay() {
    const it = this.sel ? this.items?.get(this.sel) : null;
    if (!it?.c) return;
    const g = this.game, c = it.c;
    if (status(g, it, this.owned) !== 'shop' || g.state.money < c.price) { this.confirm = false; this.renderDetail(); return; }
    if (!g.spend(c.price, `Salon: ${c.name}`)) { this.sfx('error', 0.45); return; }
    this.sfx('drBuy', 0.7);
    this.markSeen(c.id);
    this.commit({ owned: [...new Set([...this.saved.owned, c.id])], [c.slot]: c.id }, { rarity: c.rarity, item: it, bought: true });
    this.toast(`Bought ${c.name}`, `−${yen(c.price)}`);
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
    this.hoverUid = it?.uid || null;
    this.previews?.hover(this.hoverUid);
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
    }, it ? 70 : 160);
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
      this.builtLook = look;
      if (sameLook(look, normalizeAvatar(this.saved))) this.renderLook();
    }
    if (kind === 'equip') { if (!changed) st.squash(0.55); st.hop(1); }
    else if (kind === 'hover' && changed) { if (audio.canPlay?.('dr-hover', 0.12) ?? true) this.sfx('drHover', 0.45); }
    else if (kind === 'denied') { st.squash(0.3); st.me?.setExpression?.('sad', 1.2); }
    const own = this.owned;
    this.tryEl?.classList.toggle('on', SLOTS.some((s) => look[s.id] && !own.has(look[s.id])));
    this.displays?.sync(look);
  }

  /** Update the worn / trying marks on the cards without redrawing the page. */
  markCards() {
    const look = this.saved, shown = this.shown;
    for (const el of this.scroll.querySelectorAll('[data-uid]')) {
      const it = this.items.get(el.dataset.uid);
      if (!it) continue;
      const worn = (look[it.key] ?? null) === it.value;
      el.classList.toggle('worn', worn);
      el.classList.toggle('trying', !worn && (shown[it.key] ?? null) === it.value);
      el.classList.toggle('sel', this.sel === it.uid);
    }
  }

  setTab(id, { focus = false } = {}) {
    if (!TAB_BY_ID[id] || !this.root) return;
    // another room's category: go there
    const rid = ROOM_OF_TAB[id];
    if (rid !== this.roomId) { this.goRoom(rid, { tab: id }); return; }
    const st = this.stage, t = TAB_BY_ID[id], R = this.R;
    if (id !== this.tab) {
      this.tab = id;
      this.sfx('uiClick', 0.4);
      if (R.panel) {
        this.sel = null; this.confirm = false;
        this.hover = {}; this.hoverUid = null; this.sticky = {};
        this.render();
        this.scroll.scrollTop = 0;
        this.scroll.classList.remove('turn'); void this.scroll.offsetWidth; this.scroll.classList.add('turn');
        this.refreshModel();
      }
    }
    // the 3D rooms: a closer look at that display (you go and stand by it)
    if (!R.panel) { this.setView(R.tabView?.[id] || 'room'); return; }
    if (this.ready && this.introDone && st.mode !== 'walk') {
      st.zoomTo(t.focus);
      // turn to show the side that matters (your back for a bag), otherwise back round to face the room
      if (t.pose != null) { st.poseYaw = t.pose; st.poseT = 3.5; } else { st.poseYaw = st.mode === 'sit' ? 0 : st.restYaw; st.poseT = 1.2; }
    }
    if (focus) this.scroll.querySelector('[data-uid]')?.focus({ preventScroll: true });
  }

  /** Go to a room: you walk there along the aisle (into the chair for the chair), Haiko comes along, the camera follows.
   *  opts.tab: the category to open there (a 3D room: the display's closer look). */
  goRoom(id, { tab = null, instant = false } = {}) {
    const R = ROOM_BY_ID[id], st = this.stage;
    if (!R || !st?.me || !this.root) return;
    const moved = id !== this.roomId;
    if (moved) {
      // (try-ons stay in the room they were tried in)
      this.sticky = {}; this.hover = {}; this.hoverUid = null; this.sel = null; this.confirm = false;
      this.hover3d(null);
      this.sfx('drSpin', 0.35);
    }
    this.roomId = id; this.S.room = id;
    this.tab = tab && R.tabs.includes(tab) ? tab : R.tabs.includes(this.tab) ? this.tab : R.tabs[0];
    this.viewId = 'room';
    this.detailEl = R.panel ? this.panelDetail : this.plateEl;
    this.layout();
    if (R.panel) {
      st.setView(null);
      const done = R.sit ? st.walkTo({ x: BAY_X.chair + STAND.x, z: STAND.z, ry: 0 }, { sit: true, instant }) : st.walkTo(spotAt(id, R.you), { her: spotAt(id, R.her), instant });
      if (R.sit && moved) st.stylist.goTo('work', instant, { follow: true });
      // (the whole of you while you walk, then the category's framing)
      st.zoomTo(st.mode === 'sit' && !moved ? TAB_BY_ID[this.tab].focus : 'full');
      done.then(() => { if (this.roomId === id && this.stage === st) this.setTab(this.tab); });
    } else {
      this.displays?.setRoom(id);
      this.setView(R.tabView?.[tab] || 'room', { instant });
    }
    if (moved) { this.refreshModel(); this.displays?.sync(this.shown, { instant: true }); }
    this.render();
    if (R.panel) { this.scroll.scrollTop = 0; this.scroll.classList.remove('turn'); void this.scroll.offsetWidth; this.scroll.classList.add('turn'); }
  }
  roomStep(d) {
    const i = ROOMS.findIndex((r) => r.id === this.roomId), n = ROOMS[i + d];
    if (n) { this.goRoom(n.id); this.sfx('uiClick', 0.45); } else { this.sfx('uiHover', 0.3); }
  }

  /** A 3D room's view: the whole room, or one display with you stood beside it. */
  setView(vid, { instant = false } = {}) {
    const R = this.R, V = R.views?.[vid];
    if (!V) return;
    const st = this.stage;
    this.viewId = vid;
    this.leaveCloseUp();
    st.setView(viewBox(R.id, V), V.dir || null, instant);
    if (R.sit) {
      // (the chair: into it if you're not in it already; Haiko at her place beside it)
      if (st.mode !== 'sit' && !(st.mode === 'moving' && st.transition?.to === 'sit') && !st.route.some((x) => x.kind === 'sit')) st.walkTo({ x: BAY_X.chair + STAND.x, z: STAND.z, ry: 0 }, { sit: true, instant });
      st.stylist.goTo('work', instant, { follow: true });
    } else st.walkTo(spotAt(R.id, V.you || R.you), { her: spotAt(R.id, V.her || R.her), instant });
    for (const t of R.tabs) if ((R.tabView?.[t] || 'room') === vid && vid !== 'room') { this.tab = t; break; }
    this.hover3d(null);
    this.renderViews();
  }

  /** Clicked a piece on a display. On you already (its spot is empty): take it off. */
  choose3D(hit) {
    const it = hit?.item, s = hit?.spot;
    if (!it || s?.flying) return;
    this.sel = it.uid; this.confirm = this.confirm && this.sel === it.uid;
    if (it.kind === 'cos') this.markSeen(it.value);
    if (s.away) {
      if (it.kind === 'cos') {
        if (this.sticky[it.key] === it.value && this.saved[it.key] !== it.value) {
          delete this.sticky[it.key]; this.confirm = false;
          this.displays.sync(this.shown);
          this.later(FLY * 0.5, () => { this.refreshModel('try'); this.puffFor(it.key, 'common', 0.7); });
          this.sfx('drRustle', 0.5);
        } else this.commit({ [it.key]: null }, { item: it });
      } else { this.stage.react('pose'); this.sfx('drHover', 0.6); }
      this.renderDetail();
      return;
    }
    this.choose(it);
    this.renderDetail();
  }

  /** Clicked a part of yourself: go where that's changed. */
  routePart(p) {
    if (!p) return;
    const look = this.shown;
    const tab = { head: look.hat ? 'hats' : 'hair', face: 'face', glasses: 'glasses', top: 'tops', bottom: 'bottoms', shoes: 'shoes', bag: 'bags' }[p.part] || 'tops';
    this.puffs?.burst(p.point, { n: 4, r: 0.04, size: 0.09 });
    this.sfx('drHover', 0.55);
    if (ROOM_OF_TAB[tab] === this.roomId && (this.R.panel || (this.R.tabView?.[tab] || 'room') === this.viewId)) { this.stage.react('pose'); this.setTab(tab); return; }
    this.setTab(tab);
  }

  /** A burst of cloud round the part of you a change lands on (k: how much). */
  puffFor(key, rarity = 'common', k = 1) {
    const st = this.stage;
    if (!st?.me || !this.puffs) return;
    const P = st.bodyPoints(), H = st.height / 1.7, V = (a) => a.clone();
    let at = [V(P.chest)], r = 0.2, n = 12;
    if (key === 'hair' || key === 'hairCol' || key === 'hat') { at = [V(P.top).setY(P.top.y - 0.04 * H)]; r = 0.16; n = 10; }
    else if (['eyes', 'brows', 'cheeks', 'eyeCol', 'face'].includes(key)) { at = [V(P.head).addScaledVector(st.me.root.getWorldDirection(new THREE.Vector3()), 0.08)]; r = 0.12; n = 8; }
    else if (key === 'outfit') { at = [V(P.chest), V(P.hips).lerp(P.feet, 0.45)]; r = 0.22; n = 10; }
    else if (key === 'bottom' || key === 'botCol') { at = [V(P.hips).lerp(P.feet, 0.25), V(P.hips).lerp(P.feet, 0.7)]; r = 0.17; n = 8; }
    else if (key === 'shoes') { at = [V(P.feet).setY(P.feet.y + 0.06)]; r = 0.16; n = 9; }
    else if (key === 'body' || key === 'shape' || key === 'wt' || key === 'ht') { at = [V(P.chest), V(P.hips).lerp(P.feet, 0.5)]; r = 0.3; n = 12; }
    for (const a of at) this.puffs.burst(a, { n: Math.round(n * k), r: r * H, size: 0.2 * H * (0.8 + 0.2 * k), rarity });
  }

  /** Point at a piece: its name and price float over it (nothing on it glows; it sways on its hook). */
  hover3d(hit) {
    const D = this.displays, spot = hit?.spot || (hit?.gauge ? hit : null);
    if (D) D.hover = hit?.spot || null;
    if (this.l3Spot === spot && !hit?.gauge) return;
    this.l3Spot = spot;
    const el = this.l3El;
    if (!el) return;
    if (hit?.gauge) {
      // (an instrument: its name, its reading, how it's worked)
      const L = this.gauges.label(hit.gauge, this.shown);
      const html = `<span class="sl-tg"><b>${esc(L.name)}</b><span class="sl-l3-row"><span class="sl-pt worn">${esc(L.tag)}</span><span class="sl-pt own">${esc(L.hint)}</span></span></span>`;
      if (el.innerHTML !== html) el.innerHTML = html;
      el.classList.add('on');
      return;
    }
    if (!spot?.item) { el.classList.remove('on'); return; }
    const it = spot.item, own = this.owned, st = status(this.game, it, own), c = it.c, look = this.saved;
    const worn = isWorn(it, look), trying = !worn && isWorn(it, this.shown);
    let tag;
    if (worn) tag = `<span class="sl-pt worn">Wearing${it.kind === 'cos' ? ' · click to take off' : ''}</span>`;
    else if (trying) tag = '<span class="sl-pt try">Trying on</span>';
    else if (it.kind === 'cos' && st === 'shop') tag = `<span class="sl-pt price">${esc(yen(c.price))}</span>`;
    else if (st === 'locked') { const h = howTo(this.game, c); tag = `<span class="sl-pt lock">${esc(h.kind === 'level' ? `Shop level ${h.prog?.max}` : SHORT_HOW[h.kind] || h.label)}</span>`; }
    else tag = `<span class="sl-pt own">${it.kind === 'cos' ? 'Yours' : it.key === 'top' || it.key === 'bottom' ? 'Everyday' : 'Free'}</span>`;
    const R = c ? RARITIES[c.rarity] : null;
    // (a celluloid tag on a twine string, swinging as it's hung: the name, then its state stamped on)
    el.innerHTML = `<span class="sl-tg"><b>${esc(it.name)}</b><span class="sl-l3-row">${R && c.rarity !== 'common' ? `<i class="sl-pt rar" style="--rc:${R.color}">${esc(R.name)}</i>` : ''}${tag}</span></span>`;
    el.classList.add('on');
    if (it.kind === 'cos') this.markSeen(it.value);
    if (audio.canPlay?.('dr-hover', 0.1) ?? true) this.sfx('uiHover', 0.22);
  }

  /** The floating bits that ride on the 3D: the hovered piece's name, the page turners under the displays. */
  placeHUD() {
    const st = this.stage, D = this.displays;
    if (!st || !D || !this.root) return;
    const el = this.l3El;
    if (el?.classList.contains('on') && this.l3Spot) {
      const v = this._lt || (this._lt = new THREE.Vector3());
      const p = st.toScreen(this.l3Spot.gauge ? this.gauges.top(this.l3Spot.gauge, v) : D.spotTop(this.l3Spot, v));
      const w = el.offsetWidth, h = el.offsetHeight;
      const x = Math.round(Math.max(8, Math.min(innerWidth - w - 8, p.x - w / 2))), y = Math.round(Math.max(8, Math.min(innerHeight - h - 8, p.y - h - 10)));
      el.style.transform = `translate(${x}px, ${y}px)`;
    }
    if (this.is3D) for (const pg of this.pagersEl.children) {
      const d = D.defs[pg.dataset.disp];
      if (!d) continue;
      const p = st.toScreen(d.pager), w = pg.offsetWidth, h = pg.offsetHeight;
      // (kept above the bottom bar: a display cut off by the frame's edge loses its pager rather than cover the bar)
      const floor = Math.min(innerHeight, this.viewsEl?.getBoundingClientRect().top || innerHeight) - 8;
      const off = p.behind || p.x < w * 0.25 || p.x > innerWidth - w * 0.25 || p.y < 0 || p.y > floor - h * 0.5;
      pg.classList.toggle('off', off);
      if (!off) pg.style.transform = `translate(${Math.round(Math.max(8, Math.min(innerWidth - w - 8, p.x - w / 2)))}px, ${Math.round(Math.max(8, Math.min(floor - h, p.y - h / 2)))}px)`;
    }
  }

  // ------------------------------------------------------------------------------------------ feedback bits
  toast(text, sub = '') {
    const el = this.toastEl;
    if (!el) return;
    el.innerHTML = `<b>${esc(text)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}`;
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
  caption(on) {
    this.capEl?.classList.toggle('on', !!on);
    // (drawn as a Stand-style reveal on the salon's overlay, src/dressing/moment.js; the card itself stays as the
    // layout box her speech keeps clear of)
    if (on && this.capEl && this.moment) {
      const r = this.capEl.getBoundingClientRect(), host = this.root.querySelector('.sl-fxhost')?.getBoundingClientRect();
      const W = host?.width || innerWidth, H = host?.height || innerHeight;
      this.moment.reveal({ at: [Math.min(0.75, Math.max(0.25, (r.left + r.width / 2 - (host?.left || 0)) / W)), Math.min(0.85, (r.top + r.height / 2 - (host?.top || 0)) / H)] });
    } else if (!on) this.moment?.unreveal();
  }

  // ------------------------------------------------------------------------------------------ per frame
  frame(dt) {
    const st = this.stage;
    if (!st) return;
    this.frames = (this.frames || 0) + 1;
    this.openT += dt; this.time += dt;
    this.covering = !this.closing && (this.ready || this.openT < 20); // (a salon that never loads gives the screen back)
    if (this.ready && !this.introDone && this.introT >= 0) this.intro(dt);
    if (this.pending && this.time >= this.pending.t) { const P = this.pending; this.pending = null; this.land(P); }
    if (this.sayAt && this.time >= this.sayAt.t) { const L = this.sayAt.text; this.sayAt = null; if (!this.closing) this.say(L); }
    if (this.timers?.length) { const due = this.timers.filter((x) => this.time >= x.t); this.timers = this.timers.filter((x) => this.time < x.t); for (const x of due) x.fn(); }
    // (the pointer's hover, once a frame: a piece on a display, or a part of you)
    if (this.ptr && this.ready && this.introDone) { const P = this.ptr; this.ptr = null; this.hoverAt(P.x, P.y); }
    this.pollPad(dt);
    if (st.focus !== this.zoomShown) {
      this.zoomShown = st.focus;
      for (const b of this.root.querySelectorAll('[data-zoom]')) b.classList.toggle('on', b.dataset.zoom === st.focus);
    }
    this.displays?.update(dt);
    // the instruments: a setting being worked shows on you live (a rebuild at most every tenth of a second)
    if (this.liveLook && this.time >= (this.liveT || 0)) {
      const { key, v } = this.liveLook;
      if ((this.hover[key] ?? null) !== v) { this.hover = { ...this.hover, [key]: v }; this.refreshModel(); this.liveT = this.time + 0.1; if (this.focus3d?.gauge) this.hover3d({ gauge: this.focus3d.gauge }); }
    }
    if (this.nudge && this.time >= this.nudge.t) { const N = this.nudge; this.nudge = null; this.settleGauge(N.g, N.v); }
    this.gauges?.update(dt, this.shown);
    if (this.l3Spot?.gauge && Math.floor(this.time * 8) !== this.l3Tick) { this.l3Tick = Math.floor(this.time * 8); this.hover3d({ gauge: this.l3Spot.gauge }); }
    st.frame(dt);
    this.placeHUD();
    this.moment?.update(dt);
    if (this.ready && !st.noRender) this.previews.frame(dt);
    this.stepSay();
    this.placeSay();
    if (this.toastUntil && this.time >= this.toastUntil) { this.toastUntil = 0; this.toastEl?.classList.remove('on'); }
  }

  placeSay() {
    const el = this.sayEl, s = this.stage?.stylist;
    if (!el?.classList.contains('on') || !s) return;
    const p = this.stage.headScreen(s.human);
    const w = el.offsetWidth, h = el.offsetHeight, fw = this.rect?.w || innerWidth, H = innerHeight;
    const top = (parseFloat(this.root.style.getPropertyValue('--top-h')) || 80) + 24;
    let x, y;
    // over her head while she's in the picture; otherwise along the bottom of the salon, like a subtitle
    if (!p.behind && p.x > 40 && p.x < fw - 40 && p.y > top + h * 0.5 && p.y < H - 60) { x = p.x - w / 2; y = p.y - h - 8; }
    else { x = Math.max(24, fw * 0.5 - w / 2); y = H - h - Math.max(72, H * 0.1); }
    x = Math.round(Math.max(12, Math.min(fw - w - 12, x))); y = Math.round(Math.max(top, Math.min(H - h - 60, y)));
    // (clear of her name card while any of it shows, fading out too: above it, beside it, or above it anyway)
    const ce = this.capEl, cap = ce && (ce.classList.contains('on') || parseFloat(getComputedStyle(ce).opacity) > 0) ? ce.getBoundingClientRect() : null;
    if (cap && cap.width > 0 && x < cap.right + 16 && x + w > cap.left - 16 && y < cap.bottom + 16 && y + h > cap.top - 16) {
      if (cap.top - h - 20 >= top) y = Math.round(cap.top - h - 20);
      else if (cap.right + 24 + w <= fw - 12) x = Math.round(cap.right + 24);
      else y = Math.round(Math.max(8, cap.top - h - 20));
    }
    el.style.transform = `translate(${x}px, ${y}px)`;
  }

  // ------------------------------------------------------------------------------------------ input
  bindInput() {
    const root = this.root, st = this.stage;
    root.addEventListener('pointerdown', () => { if (this.ready && !this.introDone && this.introT > 0.3) this.endIntro(); }, true);
    root.addEventListener('click', (e) => {
      const go = e.target.closest('[data-go]');
      if (go) { this.roomStep(+go.dataset.go); this.hintDone(); return; }
      const vw = e.target.closest('[data-view]');
      if (vw) { this.setView(vw.dataset.view); this.sfx('uiClick', 0.4); return; }
      const pgb = e.target.closest('[data-page]');
      if (pgb) {
        const id = pgb.closest('[data-disp]')?.dataset.disp;
        if (id && this.displays) { this.displays.page(id, +pgb.dataset.page); this.sfx('drRustle', 0.45); this.hover3d(null); this.renderViews(); }
        return;
      }
      const grp = e.target.closest('[data-group]');
      if (grp) { const t = TABS.find((x) => x.group === grp.dataset.group); if (t && TAB_BY_ID[this.tab].group !== t.group) this.setTab(t.id); return; }
      const tab = e.target.closest('.sl-tab');
      if (tab) { this.setTab(tab.dataset.tab); return; }
      const z = e.target.closest('[data-zoom]');
      if (z) { st.zoomTo(z.dataset.zoom); this.sfx('uiClick', 0.4); this.hintDone(); return; }
      const a = e.target.closest('[data-act]');
      if (a) {
        const act = a.dataset.act;
        if (act === 'close') { this.sfx('uiClick', 0.6); this.close(); }
        else if (act === 'buy') this.buy();
        else if (act === 'pay') this.pay();
        else if (act === 'cancel') { this.confirm = false; this.sfx('uiClick', 0.4); this.renderDetail(); }
        else if (act === 'itch') this.followItch();
        else if (act === 'wear') { const it = this.items.get(this.sel); if (it) { this.sticky = {}; this.choose(it); } }
        else if (act === 'off') { const it = this.items.get(this.sel); if (it) this.commit({ [it.key]: null }, { item: it }); }
        return;
      }
      const card = e.target.closest('[data-uid]');
      if (card && (this.scroll.contains(card) || this.plateEl.contains(card))) { this.choose(this.items.get(card.dataset.uid)); if (this.plateEl.contains(card)) this.renderDetail(); }
    });
    // hover previews (mouse / pen only: a tap is a click)
    this.scroll.addEventListener('pointerover', (e) => {
      if (e.pointerType === 'touch') return;
      const card = e.target.closest('[data-uid]');
      if (card) this.preview(this.items.get(card.dataset.uid));
    });
    this.scroll.addEventListener('pointerleave', () => this.preview(null));
    this.scroll.addEventListener('focusin', (e) => {
      const card = e.target.closest('[data-uid]');
      if (card && card.matches(':focus-visible')) this.preview(this.items.get(card.dataset.uid));
    });
    // the stage: drag to turn you (seated: the chair turns), wheel / pinch to zoom, tap yourself for a pose
    const cv = st.canvas, ptrs = new Map();
    let drag = null, pinch = null;
    cv.addEventListener('pointerdown', (e) => {
      cv.setPointerCapture?.(e.pointerId);
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) }; drag = null; st.dragging = false; return; }
      // an instrument's handle: you work it (the needle round the dial, the headpiece up and down), not turn yourself
      if (this.is3D && this.introDone && ptrs.size === 1) {
        const g = this.gauges?.pick(e.clientX, e.clientY, this.roomId);
        if (g?.handle) { drag = null; st.dragging = false; this.startGauge(g.gauge, e.clientX, e.clientY); return; }
      }
      drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), v: 0, moved: 0 };
      st.dragging = true;
    });
    cv.addEventListener('pointermove', (e) => {
      if (!ptrs.has(e.pointerId)) { if (e.pointerType !== 'touch') this.ptr = { x: e.clientX, y: e.clientY }; return; }
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.gdrag) { this.moveGauge(e.clientX, e.clientY); return; }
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
      if (this.gdrag) { this.endGauge(); return; }
      if (!drag) return;
      st.dragging = false;
      if (drag.moved < 8 && this.introDone) { this.tapAt(e.clientX, e.clientY); }
      else if (performance.now() - drag.t < 120) { if (st.mode === 'stand') st.yawVel = Math.max(-8, Math.min(8, drag.v)); else st.chairVel = Math.max(-8, Math.min(8, drag.v)); }
      drag = null;
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); if (this.is3D) return; st.zoomBy(Math.exp(e.deltaY * 0.0012)); this.hintDone(); }, { passive: false });
    cv.addEventListener('pointerleave', () => { this.ptr = null; if (!this.focus3d) this.hover3d(null); this.partHint(null); }); // (a keyboard focus keeps its name)
    // keys (captured while open, so the game underneath never sees them)
    this.onKey = (e) => {
      if (!this.isOpen || this.closing) return;
      const k = e.key;
      e.stopPropagation();
      if (this.ready && !this.introDone) { this.endIntro(); if (k !== 'Escape') { e.preventDefault(); return; } }
      if (k === 'Escape' || k === 'Backspace') {
        e.preventDefault();
        this.back();
        return;
      }
      if (k === 'q' || k === 'Q' || k === 'PageUp' || k === '[') { e.preventDefault(); this.roomStep(-1); return; }
      if (k === 'e' || k === 'E' || k === 'PageDown' || k === ']') { e.preventDefault(); this.roomStep(1); return; }
      if (this.is3D) {
        // the 3D rooms: Tab and the arrows walk a focus over the pieces (its name floats over it), Enter takes it,
        // + and - work a focused instrument, N and P turn a focused book's page
        const d3 = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] }[k];
        if (k === 'Tab') { e.preventDefault(); this.focusStep(e.shiftKey ? -1 : 1); return; }
        if (d3) { e.preventDefault(); this.focusStep(d3); return; }
        if (k === 'Enter' || k === ' ') { e.preventDefault(); this.activateFocus(); return; }
        if (k === '+' || k === '=' || k === 'z' || k === 'Z') { e.preventDefault(); this.nudgeFocus(1); return; }
        if (k === '-' || k === 'x' || k === 'X') { e.preventDefault(); this.nudgeFocus(-1); return; }
        if (k === 'n' || k === 'N' || k === '.') { e.preventDefault(); this.pageFocus(1); return; }
        if (k === 'p' || k === 'P' || k === ',') { e.preventDefault(); this.pageFocus(-1); return; }
        if (k === 'b' || k === 'B') { e.preventDefault(); this.buy(); return; }
        return;
      }
      if (k === 'Tab' && !this.is3D) { e.preventDefault(); this.tabStep(e.shiftKey ? -1 : 1); return; }
      if (k === 'z' || k === 'Z' || k === '+' || k === '=') { e.preventDefault(); this.zoomStep(1); return; }
      if (k === 'x' || k === 'X' || k === '-') { e.preventDefault(); this.zoomStep(-1); return; }
      if (k === 'b' || k === 'B') { e.preventDefault(); this.buy(); return; }
      const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] }[k];
      if (dir) { e.preventDefault(); this.moveFocus(dir); return; }
      if (k === 'Enter' || k === ' ') {
        const card = document.activeElement?.closest?.('[data-uid]');
        if (card && this.scroll.contains(card)) { e.preventDefault(); this.choose(this.items.get(card.dataset.uid)); }
      }
    };
    addEventListener('keydown', this.onKey, true);
  }

  /** Scroll the list (only the list) so a card is in view. */
  reveal(el, center = false) {
    const sc = this.scroll, r = el.getBoundingClientRect(), b = sc.getBoundingClientRect();
    if (center) sc.scrollTop += r.top + r.height / 2 - (b.top + b.height / 2);
    else if (r.top < b.top + 8) sc.scrollTop -= b.top + 8 - r.top;
    else if (r.bottom > b.bottom - 8) sc.scrollTop += r.bottom - (b.bottom - 8);
  }

  hintDone() { this.hintEl?.classList.add('done'); }

  tabStep(d) {
    const T = this.R.tabs, i = T.indexOf(this.tab);
    this.setTab(T[(i + d + T.length) % T.length], { focus: true });
  }

  /** A tap on the salon: a piece on a display, a part of you (go where it's changed), or nothing. */
  tapAt(x, y) {
    if (this.is3D) {
      const hit = this.displays?.pick(x, y);
      if (hit) { this.focus3d = null; this.choose3D(hit); this.hintDone(); return; }
      const g = this.gauges?.pick(x, y, this.roomId);
      if (g) { if (this.viewId !== g.gauge.view) { this.setView(g.gauge.view); this.sfx('uiClick', 0.4); } return; }
    }
    const p = this.stage.pickPart(x, y);
    if (p) { this.routePart(p); this.hintDone(); this.partHint(null); }
  }

  /** The pointer is over something: a piece's name, or which part of you that is and where it's changed. */
  hoverAt(x, y) {
    if (this.is3D) {
      if (this.closeUp && this.focus3d) { this.focus3d = null; this.leaveCloseUp(); }
      const hit = this.displays?.pick(x, y);
      if (hit) { this.hover3d(hit); this.partHint(null); this.stage.canvas.style.cursor = 'pointer'; return; }
      const g = this.gauges?.pick(x, y, this.roomId);
      if (g) { this.hover3d({ gauge: g.gauge }); this.partHint(null); this.stage.canvas.style.cursor = g.handle ? 'grab' : 'pointer'; return; }
    }
    this.hover3d(null);
    const p = this.stage.pickPart(x, y);
    this.partHint(p, x, y);
    this.stage.canvas.style.cursor = p ? 'pointer' : '';
  }
  partHint(p, x = 0, y = 0) {
    const el = this.phEl;
    if (!el) return;
    if (!p) { el.classList.remove('on'); return; }
    const look = this.shown;
    const part = p.part === 'head' && look.hat ? 'hat' : p.part;
    const tab = { head: 'hair', hat: 'hats', face: 'face', glasses: 'glasses', top: 'tops', bottom: 'bottoms', shoes: 'shoes', bag: 'bags' }[part];
    const R = ROOM_BY_ID[ROOM_OF_TAB[tab]];
    el.innerHTML = `<b>${esc(PART_NAME[part] || 'You')}</b>${R && R.id !== this.roomId ? `<span>${esc(R.name)} <i class="sl-ico arrowR"></i></span>` : ''}`;
    el.classList.add('on');
    el.style.transform = `translate(${Math.round(Math.min(innerWidth - el.offsetWidth - 8, x + 18))}px, ${Math.round(Math.max(8, y - el.offsetHeight - 6))}px)`;
  }

  /** Escape / B: out of the buy step, off a focused piece, back to the whole room, out of the salon. */
  back() {
    if (this.confirm) { this.confirm = false; this.renderDetail(); return; }
    if (this.is3D && this.focus3d) { this.focus3d = null; this.hover3d(null); return; }
    if (this.is3D && this.sel) { this.sel = null; this.renderDetail(); return; }
    if (this.is3D && this.viewId !== 'room') { this.setView('room'); return; }
    this.close();
  }

  // ------------------------------------------------------------------------------------------ the instruments
  /** Take hold of an instrument's handle (you go and stand on it if you're elsewhere). */
  startGauge(g, x, y) {
    this.gdrag = { g, v: null };
    this.focus3d = null;
    if (this.viewId !== g.view) this.setView(g.view);
    this.moveGauge(x, y);
    this.sfx('drHover', 0.5);
    this.hintDone();
  }
  moveGauge(x, y) {
    const G = this.gdrag;
    if (!G || !this.gauges) return;
    const r = this.gauges.valueAt(G.g, x, y, { ...this.saved, ...this.sticky });
    G.v = Math.round(r.value * 20) / 20;
    if (G.g.kind === 'rule') this.gauges.drag = { g: G.g, y: r.y };
    this.liveLook = { key: r.key, v: G.v };
    this.hover3d({ gauge: G.g });
  }
  endGauge() {
    const G = this.gdrag;
    this.gdrag = null;
    if (this.gauges) this.gauges.drag = null;
    if (G?.v != null) this.settleGauge(G.g, G.v);
  }
  /** The instrument let go: the setting is yours (saved), with Haiko's nod and a puff. */
  settleGauge(g, v) {
    const key = g.kind === 'scale' ? 'wt' : 'ht';
    this.liveLook = null;
    delete this.hover[key];
    if ((this.saved[key] ?? 0) === v) { this.refreshModel(); return; }
    this.commit({ [key]: v }, { item: { uid: `gauge:${key}`, kind: 'base', key, value: v, name: g.title } });
  }

  // ------------------------------------------------------------------------------------------ keyboard / pad focus (3D)
  /** The pieces in the room you can focus (the displays' and stations' spots, the instruments), with their screen points. */
  focusables() {
    const st = this.stage, D = this.displays, out = [];
    if (!st || !D) return out;
    for (const d of D.inRoom(this.roomId)) for (const s of d.spots) if (s.item && visibleUp(s.holder)) out.push({ spot: s, disp: d });
    for (const g of this.gauges?.inRoom(this.roomId) || []) out.push({ gauge: g });
    const v = new THREE.Vector3();
    // (leaning in on a small piece: the order is still the view's, as if the camera were back)
    let proj = (w) => st.toScreen(w);
    if (this.closeUp && st.viewBox) {
      st.viewGoal();
      const g = st.goal, cam = this._fcam || (this._fcam = st.camera.clone());
      cam.position.copy(g.pos); cam.up.set(0, 1, 0); cam.lookAt(g.look); cam.fov = g.fov; cam.aspect = innerWidth / Math.max(1, innerHeight);
      cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      proj = (w) => { const q = w.clone().project(cam); return { x: ((q.x + 1) / 2) * innerWidth, y: ((1 - q.y) / 2) * innerHeight, behind: q.z > 1 }; };
    }
    for (const f of out) {
      const p = proj(f.gauge ? this.gauges.top(f.gauge, v) : f.spot.holder.getWorldPosition(v)); // (where it stands: a shelf is one row, however tall its pieces)
      f.x = p.x; f.y = p.y; f.off = p.behind || p.x < 0 || p.x > innerWidth || p.y < 0 || p.y > innerHeight;
    }
    return out;
  }
  /** Move the focus: Tab order (n = +1 / -1: across the room in rows) or toward a direction ([dx, dy] on the screen). */
  focusStep(dir) {
    if (!this.introDone) return;
    const F = this.focusables();
    if (!F.length) return;
    const same = (a, b) => !!a && !!b && (a.spot ? a.spot === b.spot : a.gauge === b.gauge);
    const cur = F.find((f) => same(f, this.focus3d));
    let next = null;
    if (!cur) next = F.filter((f) => !f.off).sort((a, b) => Math.hypot(a.x - innerWidth / 2, a.y - innerHeight / 2) - Math.hypot(b.x - innerWidth / 2, b.y - innerHeight / 2))[0] || F[0];
    else if (typeof dir === 'number') {
      const row = Math.max(40, innerHeight / 14);
      // (rows: pieces within most of a row's height of the row's first one, then left to right)
      const order = F.filter((f) => !f.off || f === cur).sort((a, b) => a.y - b.y);
      let rowY = -1e9, ri = -1;
      for (const f of order) { if (f.y - rowY > row * 0.6) { ri++; rowY = f.y; } f.row = ri; }
      order.sort((a, b) => a.row - b.row || a.x - b.x);
      next = order[(order.indexOf(cur) + dir + order.length) % order.length];
    } else {
      const [dx, dy] = dir;
      let bs = Infinity;
      for (const f of F) {
        if (f === cur) continue;
        const along = (f.x - cur.x) * dx + (f.y - cur.y) * dy, across = Math.abs((f.x - cur.x) * dy) + Math.abs((f.y - cur.y) * dx);
        if (along <= 4) continue;
        const sc = along + across * 2.5 + (f.off ? 400 : 0);
        if (sc < bs) { bs = sc; next = f; }
      }
    }
    if (!next || same(next, cur)) { this.sfx('uiHover', 0.2); return; }
    this.setFocus3d(next);
  }
  setFocus3d(f) {
    this.focus3d = f;
    // (a piece on another display: its closer look, you stood beside it; the name floats over the piece)
    const vid = f.gauge ? f.gauge.view : f.disp.view || this.R.tabView?.[f.disp.tab] || 'room';
    if (vid !== this.viewId && this.R.views?.[vid]) this.setView(vid);
    this.focus3d = f;
    this.hover3d(f.gauge ? { gauge: f.gauge } : { spot: f.spot, disp: f.disp, item: f.spot.item });
    // (a small piece, a hair clip: the camera leans in on it; anything else, back to the view)
    const st = this.stage, e = f.spot?.entry;
    if (st && e?.small && !f.spot.away) {
      this.displays.spotTop(f.spot, new THREE.Vector3());
      const t = f.spot.box.getCenter(new THREE.Vector3()), n = f.spot.holder.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
      st.shot({ pos: t.clone().addScaledVector(n, 0.62).add(new THREE.Vector3(0, 0.1, 0)), look: t, fov: 30 }, { rate: 5 });
      this.closeUp = true;
    } else this.leaveCloseUp();
    this.sfx('uiHover', 0.3);
  }
  leaveCloseUp() { if (this.closeUp) { this.closeUp = false; this.stage?.release(); } }
  activateFocus() {
    const f = this.focus3d;
    if (!f) { this.focusStep(1); return; }
    if (f.spot?.item) { this.choose3D({ spot: f.spot, disp: f.disp, item: f.spot.item }); this.hover3d(null); this.hover3d({ spot: f.spot, disp: f.disp, item: f.spot.item }); }
    else if (f.gauge && this.viewId !== f.gauge.view) this.setView(f.gauge.view);
  }
  /** + / - on a focused instrument: a step heavier / lighter, taller / shorter (saved a moment after the last press). */
  nudgeFocus(d) {
    const g = this.focus3d?.gauge;
    if (!g) return;
    const key = g.kind === 'scale' ? 'wt' : 'ht', cur = this.liveLook?.key === key ? this.liveLook.v : this.shown[key] ?? 0;
    const v = Math.max(-1, Math.min(1, Math.round((cur + d * 0.1) * 20) / 20));
    if (this.viewId !== g.view) this.setView(g.view);
    this.liveLook = { key, v };
    this.nudge = { g, v, t: this.time + 0.8 };
    this.sfx('uiHover', 0.35);
  }
  pageFocus(d) {
    const disp = this.focus3d?.disp;
    if (!disp || !this.displays || this.displays.pages(disp) < 2) return;
    this.displays.page(disp.id, d);
    this.sfx('drRustle', 0.45);
    this.renderViews();
    const f = this.focus3d;
    this.hover3d(null);
    this.hover3d({ spot: f.spot, disp: f.disp, item: f.spot.item });
  }

  zoomStep(d) {
    const order = ['feet', 'legs', 'full', 'upper', 'head'];
    const st = this.stage, cur = order.indexOf(st.focus);
    const i = cur < 0 ? 2 : cur;
    st.zoomTo(order[Math.max(0, Math.min(order.length - 1, i + (d > 0 ? 1 : -1)))]);
    this.sfx('uiClick', 0.35);
  }

  /** Spatial focus moves across the cards and chips (keys and the pad alike). */
  moveFocus([dx, dy]) {
    const els = [...this.scroll.querySelectorAll('[data-uid]')];
    if (!els.length) return;
    const cur = document.activeElement?.closest?.('[data-uid]');
    if (!cur || !this.scroll.contains(cur)) { els[0].focus(); return; }
    const r = cur.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let best = null, bs = Infinity;
    for (const el of els) {
      if (el === cur) continue;
      const q = el.getBoundingClientRect(), qx = q.left + q.width / 2, qy = q.top + q.height / 2;
      const along = (qx - cx) * dx + (qy - cy) * dy, across = Math.abs((qx - cx) * dy) + Math.abs((qy - cy) * dx);
      if (along <= 4) continue;
      const s = along + across * 2.5;
      if (s < bs) { bs = s; best = el; }
    }
    if (!best) { if (dy < 0) this.tabsEl.querySelector('.on')?.focus(); return; }
    best.focus({ preventScroll: true });
    this.reveal(best);
    this.sfx('uiHover', 0.25);
  }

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
    if (dir && this.padRep <= 0) { if (this.is3D) this.focusStep(dir); else this.moveFocus(dir); this.padRep = this.padHeld ? 0.16 : 0.3; this.padHeld = true; }
    if (!dir) this.padHeld = false;
    if (this.ready && !this.introDone && [0, 1, 2, 3].some(edge)) this.endIntro();
    if (this.is3D && this.introDone) {
      // A takes the focused piece, B backs out, X turns a focused book's page, Y buys, the bumpers change rooms, the
      // triggers work a focused instrument, the right stick turns you
      if (edge(0)) this.activateFocus();
      if (edge(1)) this.back();
      if (edge(2)) this.pageFocus(1);
      if (edge(3)) this.buy();
      if (edge(4)) this.roomStep(-1);
      if (edge(5)) this.roomStep(1);
      if (edge(6)) this.nudgeFocus(-1);
      if (edge(7)) this.nudgeFocus(1);
      const st = this.stage;
      if (Math.abs(rx) > 0.2) { if (st.mode === 'stand') { st.yaw += rx * dt * 3; st.poseYaw = null; st.yawVel = 0; } else if (st.chair) { st.chair.rotation.y += rx * dt * 3; st.chairIdle = 0; } }
      this.pads = Object.fromEntries(p.buttons.map((b, i) => [i, b.pressed]));
      return;
    }
    if (edge(0)) { const c = document.activeElement?.closest?.('[data-uid]'); if (c && this.scroll.contains(c)) this.choose(this.items.get(c.dataset.uid)); }
    if (edge(1)) { if (this.confirm) { this.confirm = false; this.renderDetail(); } else this.close(); }
    if (edge(2)) { const it = this.items.get(this.sel); if (it && it.kind === 'cos' && this.saved[it.key] === it.value) this.commit({ [it.key]: null }, { item: it }); }
    if (edge(3)) this.buy();
    if (edge(4)) this.roomStep(-1);
    if (edge(5)) this.roomStep(1);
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

/** Is an object shown (it and everything above it)? */
function visibleUp(o) { for (let x = o; x; x = x.parent) if (x.visible === false) return false; return true; }
