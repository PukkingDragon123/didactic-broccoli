// The Wardrobe, played out in Kaburagi, the Shōwa barbershop on the lane (src/dressing/salon.js: the very shop you can
// walk into, src/world/Tokoya.js). You sit in the operating chair in front of the big mirrors; Haiko Kaburagi, the
// barber, looks after you (src/dressing/stylist.js) and her Stand, Stroke of Midnight (src/dressing/midnight.js), makes
// every change on you live: it sets the hat on your head, sweeps a new top on in a burst of puffs, combs the new cut in
// or touches up your face while the chair has you lying back. Each lands with a light dramatic beat
// (src/dressing/moment.js): poses, a few small menacing pixel kana, a camera snap. For clothes you stand up in front of
// the chair; she spins it to show you off.
// The UI is the shop's own things, hand-pixelled (src/dressing/pixui.js, src/dressing/salon.css): the chrome trolley's
// enamel drawers are the categories (styling: hair, colour, face, skin, build; wardrobe: hats, glasses, tops, bottoms,
// shoes, bags); the open drawer is a walnut tray of baize compartments, every piece the real model turning in its
// compartment (src/dressing/previews.js) with a tin tag on it (owned, wearing, its price, or how you get it); the colours
// are glass dye bottles. The piece you're looking at turns big in the tortoiseshell hand mirror lying across the drawer,
// its enamel plate saying what it is, with hairspray cans for buttons (Wear it, Buy: the till's ticket asks before you
// pay). The purse is your money, the hanging sign takes you out, the comb picks the camera. Point at a piece and you try
// it on at once; click and Haiko puts it on you (saved: state.avatar, the 'avatar' event).
// Everything (the stage and its GL context, the previews and theirs, the kana overlay, the page) is made on open and
// freed on close.
//   const room = new DressingRoom(game);  room.open({ from: 'menu' | 'mirror' | 'walkin' }) -> Promise (resolves on close)
import './salon.css';
import { audio } from '../core/audio.js';
import { COSMETIC_BY_ID, SLOTS } from '../people/cosmetics.js';
import { normalizeAvatar, avatarSpec } from '../people/avatar.js';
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
/** What the Stand does for a change in each tab: [kind, part]. */
const WORK = { hair: ['comb'], hairCol: ['comb'], face: ['dab'], skin: ['swap', 'torso'], body: ['swap', 'full'], hats: ['hat'], glasses: ['glasses'],
  tops: ['swap', 'torso'], bottoms: ['swap', 'legs'], shoes: ['swap', 'feet'], bags: ['swap', 'torso'] };
import { claimItch, DUCK_ID } from '../cosmetics/itch.js';
import { installDressSounds } from './sounds.js';
import { loadPixelKit, pkReady, pkURL } from '../ui/pixelkit.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const yen = (n) => '¥' + Math.max(0, Math.floor(n)).toLocaleString('en-US');
const hexCss = (c) => '#' + (c ?? 0).toString(16).padStart(6, '0');
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const LOOK_KEYS = ['body', 'shape', 'wt', 'ht', 'skin', 'hair', 'hairCol', 'top', 'topCol', 'bottom', 'botCol', 'eyes', 'brows', 'cheeks', 'eyeCol', ...SLOTS.map((s) => s.id)];
const lookOf = (a) => Object.fromEntries(LOOK_KEYS.map((k) => [k, a[k] ?? null]));
const sameLook = (a, b) => LOOK_KEYS.every((k) => (a[k] ?? null) === (b[k] ?? null));
const SHORT_HOW = { ach: 'Trophy', quest: 'Quest', capsule: 'Capsule', web: 'Mail order', thrift: 'Thrift', itch: 'Free' };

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
    this.scroll?.querySelector(`[data-uid="cos:${CSS.escape(id)}"] .tk-new`)?.classList.add('gone');
    this.renderTabs();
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
      // the posters (people rendered by the pieces' renderer): a moment after the way in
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
    if (at(0.35)) { this.caption(true); this.say(pick(LINES[this.from] || LINES.hello)); }
    // (her name card, then her Stand's: it rises up beside her, its aura, its plate where her card was)
    if (at(1.15)) { this.caption(false); st.stand?.show(); this.moment?.reveal({ at: [0.3, 0.8], dur: 1.6 }); }
    if (at(1.1)) s.goTo('work');
    if (at(1.75)) { s.move('push'); this.sfx('drSpin', 0.6); st.spinChair(1, 1.25); st.release(2.6); st.zoomTo(TAB_BY_ID[this.tab].focus); }
    if (at(2.55)) this.root.classList.add('ui-on');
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
    this.art?.dispose(); this.art = null;
    this.previews?.dispose(); this.previews = null;
    this.stage?.dispose(); this.stage = null;
    this.root?.remove(); this.root = null;
    this.scroll = this.items = this.secs = null;
  }

  // ------------------------------------------------------------------------------------------ DOM
  build() {
    const root = this.root = document.createElement('div');
    root.className = 'sl';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Kaburagi barbershop: wardrobe');
    const inWorld = this.from === 'mirror' || this.from === 'walkin';
    root.innerHTML = `
      <div class="sl-stagehost"></div>
      <div class="sl-fxhost"></div>
      <div class="sl-ui">
        <button class="tk-leave" data-act="close" aria-label="${inWorld ? 'Get up and go' : 'Leave'}"><span class="tk-leave-plate"><b>${this.from === 'mirror' ? 'Step away' : 'Leave'}</b><i>またどうぞ</i></span></button>
        <div class="tk-purse" aria-live="polite"><i class="tk-purse-img"></i><b></b></div>
        <div class="sl-say" aria-live="polite"><b class="sl-say-who">${esc(STYLIST.short)}</b><span class="sl-say-t"></span></div>
        <div class="sl-caption" aria-hidden="true"><b>${esc(STYLIST.name)}</b><i></i><span>${esc(STYLIST.title)}</span></div>
        <div class="tk-trying" aria-hidden="true">Trying on</div>
        <div class="tk-comb" role="group" aria-label="Camera">
          <button data-zoom="head">Head</button><button data-zoom="upper">Body</button><button data-zoom="full">Full</button><button data-zoom="feet">Feet</button>
        </div>
        <div class="sl-hint">Drag to turn · Scroll to zoom · Q E drawers · B buy</div>
        <section class="tk-bench" aria-label="Collection">
          <div class="tk-trolley">
            <div class="tk-count"></div>
            <nav class="tk-drawers" role="tablist" aria-label="Categories"></nav>
            <i class="tk-castor l" aria-hidden="true"></i><i class="tk-castor r" aria-hidden="true"></i>
          </div>
          <div class="tk-tray">
            <div class="tk-tray-head"><h2 class="tk-tray-name"></h2><span class="tk-tray-count tk-small"></span></div>
            <div class="tk-scroll" tabindex="-1"></div>
            <div class="tk-mcard" aria-live="polite"></div>
          </div>
        </section>
        <div class="tk-hand" aria-hidden="true"><i class="tk-mglass"></i><canvas class="tk-mbig"></canvas><i class="tk-mframe"></i></div>
        <div class="sl-toast" aria-live="polite"></div>
      </div>`;
    document.body.appendChild(root);
    installPixUI(root);
    loadPixelKit().then(() => {
      if (this.root !== root || !pkReady()) return;
      root.style.setProperty('--purse', `url(${pkURL('purse', 0, 1)})`);
      root.style.setProperty('--receipt', `url(${pkURL('receipt', 0, 1)})`);
      root.style.setProperty('--coin', `url(${pkURL('coin100', 0, 1)})`);
    });
    const $ = (s) => root.querySelector(s);
    this.panel = $('.tk-tray'); this.tabsEl = $('.tk-drawers'); this.scroll = $('.tk-scroll'); this.detailEl = $('.tk-mcard');
    this.nameEl = $('.tk-tray-name'); this.countEl = $('.tk-tray-count'); this.walletEl = $('.tk-purse'); this.totalEl = $('.tk-count');
    this.sayEl = $('.sl-say'); this.tryEl = $('.tk-trying'); this.hintEl = $('.sl-hint'); this.toastEl = $('.sl-toast'); this.capEl = $('.sl-caption');
    this.handEl = $('.tk-hand'); this.bigEl = $('.tk-mbig');
    this.stage = new Stage(this.game, $('.sl-stagehost'));
    this.previews = new Previews(this.game, this.panel, this.scroll);
    this.moment = new Moment(this);
    this.bindInput();
    this.onResize = () => { if (this.isOpen) this.layout(); };
    this.ro = new ResizeObserver(this.onResize);
    this.ro.observe(root);
    addEventListener('resize', this.onResize);
  }

  /** The art scale (whole screen pixels per art pixel), the type sizes (Alagard's 16 px grid), the bench and the free area. */
  layout() {
    const W = innerWidth, H = innerHeight, r = this.root.style;
    const px = Math.max(2, Math.min(4, Math.round(H / 400)));
    r.setProperty('--px', String(px));
    r.setProperty('--pxc', String(Math.max(2, px - 1)));
    // the type: the game's UI scale (src/ui/scale.js sets --t1..--t4 on the page), a step up here, never under Alagard at
    // 2x on a 1080p screen (the owner's review: legible from the couch); the cans' and the comb's labels fit their art
    const css = getComputedStyle(document.documentElement), T = (n, d) => parseFloat(css.getPropertyValue(n)) || d;
    const g2 = T('--t2', 32), g3 = T('--t3', 48), g4 = T('--t4', 64);
    const t1 = Math.max(32, g2);
    r.setProperty('--t1', `${t1}px`);
    r.setProperty('--t2', `${Math.max(32, g3)}px`);
    r.setProperty('--t3', `${Math.max(48, g4)}px`);
    r.setProperty('--t4', `${Math.max(48, g4)}px`);
    r.setProperty('--tc', `${px >= 3 ? 32 : 16}px`);
    // the bench: the trolley (its drawers' labels), the open drawer beside it (three compartments a row where it can);
    // the hand mirror lies across the drawer's edge, a little out over the shop
    const mpx = Math.max(2, Math.min(4, Math.round(H / 360) - (W / H < 1.6 ? 1 : 0)));
    const trolley = Math.round(t1 * 5 + px * 34);
    const tray = Math.round(Math.max(Math.min(W * 0.36, H * 0.62), Math.min(W * 0.3, t1 * 11)));
    r.setProperty('--mpx', String(mpx));
    r.setProperty('--trolley-w', `${trolley}px`);
    r.setProperty('--tray-w', `${tray}px`);
    r.setProperty('--top-h', `${Math.max(60, this.root.querySelector('.tk-leave')?.offsetHeight || 0)}px`);
    const rect = { x: 0, y: 0, w: Math.max(240, W - trolley - tray - mpx * 64 - px * 8), h: H };
    this.rect = rect;
    r.setProperty('--free-w', `${rect.w}px`);
    this.stage.layout(rect);
    this.previews.layout();
  }
  /** A point across the free area (fraction), for screen-anchored lettering. */
  freeCentre(fx = 0.5) { return ((this.rect?.w || innerWidth) * fx) / innerWidth; }

  render() {
    this.renderTabs();
    this.renderPage();
    this.renderWallet();
    this.renderDetail();
  }

  /** The trolley: its drawers in two tiers (styling, wardrobe), each with its icon, name, count and a dot for new pieces. */
  renderTabs() {
    if (!this.tabsEl) return;
    const own = this.owned, C = counts(this.game, own);
    const newIn = (t) => (t.slot ? [...own].filter((id) => COSMETIC_BY_ID[id]?.slot === t.slot && this.isNew(id)).length : 0);
    let html = '', grp = null;
    TABS.forEach((t, i) => {
      if (t.group !== grp) { grp = t.group; html += `<div class="tk-tier tk-small">${grp === 'style' ? 'Styling' : 'Wardrobe'}</div>`; }
      const c = C[t.id], n = newIn(t);
      const label = `${t.name}${c ? `, ${c.own} of ${c.total} collected` : ''}${n ? `, ${n} new` : ''}`;
      html += `<button class="tk-front${t.id === this.tab ? ' on' : ''}" role="tab" aria-selected="${t.id === this.tab}" data-tab="${t.id}" aria-label="${esc(label)}" style="--i:${i}">
        <i class="tk-ico" style="--ic:var(--tk-ic-${t.id})"></i><span><b>${esc(t.short || t.name)}</b></span><i class="tk-pull"></i>${n ? '<i class="tk-dot"></i>' : ''}</button>`;
    });
    this.tabsEl.innerHTML = html;
    const A = C.all;
    this.totalEl.innerHTML = `<span class="tk-small">Collected</span><b>${A.own}/${A.total}</b>`;
  }

  renderWallet() {
    if (!this.walletEl) return;
    const b = this.walletEl.querySelector('b'), v = yen(this.game.state.money);
    if (b.textContent && b.textContent !== v) { this.walletEl.classList.remove('hop'); void this.walletEl.offsetWidth; this.walletEl.classList.add('hop'); }
    b.textContent = v;
  }

  renderPage() {
    const t = TAB_BY_ID[this.tab], own = this.owned, look = this.saved;
    const secs = this.secs = sections(this.tab, look, this.game, own);
    this.items = new Map(itemsOf(secs).map((it) => [it.uid, it]));
    const C = counts(this.game, own)[this.tab];
    this.nameEl.textContent = t.name;
    this.countEl.textContent = C ? `${C.own} of ${C.total} collected` : 'Free to change';
    const shown = this.shown;
    this.scroll.innerHTML = secs.map((s) => `<section class="tk-sec"><h3 class="tk-small">${esc(s.title.replace(/^Outfits: /, ''))}</h3>
      <div class="${s.kind === 'chips' ? 'tk-chips' : 'tk-grid'}">${s.items.map((it) => (s.kind === 'chips' ? this.chipHTML(it, look, shown) : this.cardHTML(it, look, shown, own))).join('')}</div></section>`).join('');
    const cards = [];
    for (const el of this.scroll.querySelectorAll('.tk-cell')) {
      const it = this.items.get(el.dataset.uid), pic = el.querySelector('.tk-pic');
      if (it && pic && (it.kind === 'cos' || it.kind === 'base')) cards.push({ uid: it.uid, item: it, pic, locked: status(this.game, it, own) === 'locked' });
    }
    this.previews.setCards(cards, look);
  }

  cardHTML(it, look, shown, own) {
    const worn = (look[it.key] ?? null) === it.value, trying = !worn && (shown[it.key] ?? null) === it.value;
    const st = status(this.game, it, own), c = it.c;
    let tag = '';
    if (worn) tag = '<span class="tk-tag t-worn tk-small">Wearing</span>';
    else if (it.kind === 'cos' && st === 'shop') tag = `<span class="tk-tag t-price tk-small">${esc(yen(c.price))}</span>`;
    else if (st === 'locked') {
      const h = howTo(this.game, c);
      tag = `<span class="tk-tag t-lock tk-small"><i class="tk-ico" style="--ic:var(--tk-ic-lock)"></i>${esc(h.kind === 'level' ? `Level ${h.prog?.max}` : SHORT_HOW[h.kind] || h.label)}</span>`;
    } else if (it.kind === 'cos') tag = '<span class="tk-tag t-own tk-small">Yours</span>';
    const pic = it.kind === 'none' ? '<span class="tk-pic none"><span>None</span></span>' : '<span class="tk-pic"></span>';
    const isNew = it.kind === 'cos' && this.isNew(it.value);
    return `<button class="tk-cell st-${st}${worn ? ' worn' : ''}${trying ? ' trying' : ''}${this.sel === it.uid ? ' sel' : ''}" data-uid="${esc(it.uid)}" aria-label="${esc(`${it.name}${worn ? ', wearing' : st === 'locked' ? ', locked' : st === 'shop' ? `, ${yen(c.price)}` : ''}`)}">
      ${pic}${isNew ? '<i class="tk-new tk-small">New</i>' : ''}
      <span class="tk-name">${esc(it.name)}</span>${tag}
    </button>`;
  }

  chipHTML(it, look, shown) {
    const worn = (look[it.key] ?? null) === it.value, trying = !worn && (shown[it.key] ?? null) === it.value;
    const col = it.col == null ? null : hexCss(it.col);
    return `<button class="tk-dyeb${worn ? ' worn' : ''}${trying ? ' trying' : ''}${this.sel === it.uid ? ' sel' : ''}" data-uid="${esc(it.uid)}" aria-label="${esc(it.name)}${worn ? ', wearing' : ''}" title="${esc(it.name)}">
      <span class="tk-dye${col ? '' : ' auto'}" style="${col ? `--c:${col}` : ''}"></span><span class="tk-dye-n tk-small">${esc(it.name)}</span>
    </button>`;
  }

  /** The hand mirror and its enamel plate: the piece turning big in the glass, what it is, how you get it, the cans. */
  renderDetail() {
    const el = this.detailEl;
    if (!el) return;
    const it = this.sel ? this.items?.get(this.sel) : null;
    const big = it && (it.kind === 'cos' || it.kind === 'base') ? it : null;
    if ((big?.uid || null) !== (this.bigUid || null)) {
      this.bigUid = big?.uid || null;
      this.handEl?.classList.remove('flip'); void this.handEl?.offsetWidth; this.handEl?.classList.add('flip');
      el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
    }
    this.previews?.setBig(this.bigEl, big, big ? status(this.game, big, this.owned) === 'locked' : false);
    if (!it) {
      el.className = 'tk-mcard idle';
      el.innerHTML = `<p class="tk-d-idle">Point at a piece to try it on. Click, and ${esc(STYLIST.short)} puts it on you.</p>`;
      return;
    }
    const g = this.game, look = this.saved, own = this.owned, st = status(g, it, own), c = it.c;
    const worn = (look[it.key] ?? null) === it.value;
    const R = c ? RARITIES[c.rarity] || RARITIES.common : null;
    let how = '', act = '';
    if (it.kind === 'cos' && st !== 'owned') {
      const h = howTo(g, c);
      const bar = h.prog ? `<div class="tk-prog"><i><i style="width:${Math.round((h.prog.n / h.prog.max) * 100)}%"></i></i><span>${h.prog.unit === 'level' ? `Level ${h.prog.n} of ${h.prog.max}` : h.prog.unit === 'steps' ? `Step ${h.prog.n + 1} of ${h.prog.max}` : `${h.prog.n.toLocaleString('en-US')} / ${h.prog.max.toLocaleString('en-US')}`}</span></div>` : '';
      if (st === 'shop') {
        const short = g.state.money < c.price;
        if (this.confirm && !short) {
          how = `<div class="tk-ticket tk-small"><b>${esc(yen(c.price))}</b><span>${esc(c.name)}, paid at the till.</span><span>Purse ${esc(yen(g.state.money))} after: ${esc(yen(g.state.money - c.price))}</span></div>`;
          act = `<button class="tk-can red" data-act="pay">Pay ${esc(yen(c.price))}</button><button class="tk-can steel" data-act="cancel">Not now</button>`;
        } else {
          how = `<div class="tk-how tk-small"><b>For sale</b><span>${short ? `You need ${esc(yen(c.price - g.state.money))} more.` : 'Pay at the till and wear it out.'}</span></div>`;
          act = `<button class="tk-can red${short ? ' off' : ''}" data-act="buy"${short ? ' aria-disabled="true"' : ''}>Buy ${esc(yen(c.price))}</button>`;
        }
      } else if (h.kind === 'itch') {
        how = `<div class="tk-how tk-small"><b>${esc(h.label)}</b><span>${esc(h.text)}. ${esc(h.sub)}</span></div>`;
        act = '<button class="tk-can jade" data-act="itch">Take it</button>';
      } else {
        how = `<div class="tk-how tk-small"><b><i class="tk-ico" style="--ic:var(--tk-ic-lock)"></i>${esc(h.label)}</b><span>${esc(h.text)}</span>${h.sub ? `<span>${esc(h.sub)}</span>` : ''}${bar}</div>`;
        act = '<span class="tk-can steel off">Not yours yet</span>';
      }
    } else if (it.kind === 'cos' || it.kind === 'none') {
      act = worn ? (it.kind === 'cos' ? '<button class="tk-can steel" data-act="off">Take off</button>' : '<span class="tk-can steel off">As you are</span>') : `<button class="tk-can jade" data-act="wear">${it.kind === 'none' ? 'Take it off' : 'Wear it'}</button>`;
    } else act = worn ? '<span class="tk-can steel off">Wearing</span>' : '<button class="tk-can jade" data-act="wear">Keep it</button>';
    const NONE = { hat: 'Nothing on your head. Let the hair do the talking.', face: 'Nothing over your face. Just you.', bag: 'Hands free.', shoes: 'Your own sneakers from the lane. Comfortable, and paid for.' };
    const desc = c?.desc || (it.kind === 'none' ? NONE[it.key] || 'Nothing at all.' : it.kind === 'swatch' ? 'A colour. Change it any time, no charge.' : 'Part of your everyday look. No charge.');
    el.className = `tk-mcard st-${st}${this.confirm ? ' confirm' : ''}`;
    el.innerHTML = `
      <div class="tk-d-top"><b class="tk-d-name">${esc(it.name)}</b>${R ? `<span class="tk-d-rar tk-small r-${esc(c.rarity)}">${esc(R.name)}</span>` : ''}${worn ? '<span class="tk-d-on tk-small">Wearing</span>' : ''}</div>
      <p class="tk-d-desc tk-small">${esc(desc)}</p>${how}
      <div class="tk-d-act">${act}</div>`;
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
    if (item?.c && hasPrint(item.value) && !printOf(item.value)) loadPrint(item.value).then(() => { g.events.emit('avatar', g.state.avatar); this.lastLook = null; this.refreshModel(); });
    const tab = TAB_BY_ID[TAB_OF[item?.key] || this.tab] || TAB_BY_ID[this.tab];
    const big = bought || rarity === 'rare' || rarity === 'ultra' || rarity === 'secret';
    // her Stand does it, live on you: it reaches in, the change goes on under its hands, then the beat
    const st = this.stage, sd = st?.stand;
    const work = WORK[tab.id] || ['swap', 'full'];
    const W = this.introDone && sd ? sd.work(work[0], { part: work[1], big }) : { apply: 0, beat: 0 };
    if (W.apply || W.beat) this.sfx(work[0] === 'comb' ? 'drSnip' : work[0] === 'dab' ? 'drBrush' : 'drHover', 0.6);
    this.pending = { t: this.time + W.apply, beatIn: Math.max(0, W.beat - W.apply), rarity, sound, big, bought, tab: tab.id, item };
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
    const L = P.bought ? LINES.bought : LINES[P.tab];
    if (L && (P.bought || Math.random() < 0.7)) this.sayAt = { t: this.time + 0.65, text: pick(L) };
  }

  /** Click / Enter on an item. */
  choose(it) {
    if (!it) return;
    const g = this.game, look = this.saved, own = this.owned, st = status(g, it, own);
    if (this.sel !== it.uid) this.confirm = false;
    this.sel = it.uid;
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
    this.refreshModel(st === 'locked' ? 'denied' : 'try');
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
      const b = this.detailEl.querySelector('.tk-can[data-act="buy"]');
      b?.classList.remove('shake'); void b?.offsetWidth; b?.classList.add('shake');
      this.say(pick(LINES.short));
      return;
    }
    if (!this.confirm) { this.confirm = true; this.sticky[c.slot] = c.id; this.refreshModel('try'); this.sfx('uiClick', 0.5); this.renderDetail(); return; }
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
    }
    if (kind === 'equip') { if (!changed) st.squash(0.55); st.hop(1); }
    else if (kind === 'hover' && changed) { if (audio.canPlay?.('dr-hover', 0.12) ?? true) this.sfx('drHover', 0.45); }
    else if (kind === 'denied') { st.squash(0.3); st.me?.setExpression?.('sad', 1.2); }
    const own = this.owned;
    this.tryEl?.classList.toggle('on', SLOTS.some((s) => look[s.id] && !own.has(look[s.id])));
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
    const st = this.stage, t = TAB_BY_ID[id];
    if (id !== this.tab) {
      this.tab = id;
      this.sel = null; this.confirm = false;
      this.hover = {}; this.hoverUid = null; this.sticky = {};
      this.sfx('uiClick', 0.4);
      this.render();
      this.scroll.scrollTop = 0;
      // the old drawer shuts, the new one boings out of the trolley
      this.panel.classList.remove('boing'); void this.panel.offsetWidth; this.panel.classList.add('boing');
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
    if (focus) this.scroll.querySelector('[data-uid]')?.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------------------------------------ feedback bits
  toast(text, sub = '') {
    const el = this.toastEl;
    if (!el) return;
    el.innerHTML = `<i aria-hidden="true"></i><b>${esc(text)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}`;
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
    if (st.focus !== this.zoomShown) {
      this.zoomShown = st.focus;
      for (const b of this.root.querySelectorAll('[data-zoom]')) b.classList.toggle('on', b.dataset.zoom === st.focus);
    }
    st.frame(dt);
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
    // (clear of her name card while any of it shows, fading out too, and of her Stand's plate: above it, beside it, or
    // above it anyway)
    const ce = this.capEl, cap = ce && (ce.classList.contains('on') || parseFloat(getComputedStyle(ce).opacity) > 0) ? ce.getBoundingClientRect() : null;
    for (const c of [cap, this.moment?.plateRect()]) {
      if (!c || !(c.width > 0) || !(x < c.right + 16 && x + w > c.left - 16 && y < c.bottom + 16 && y + h > c.top - 16)) continue;
      if (c.top - h - 20 >= top) y = Math.round(c.top - h - 20);
      else if (c.right + 24 + w <= fw - 12) x = Math.round(c.right + 24);
      else y = Math.round(Math.max(8, c.top - h - 20));
    }
    el.style.transform = `translate(${x}px, ${y}px)`;
  }

  // ------------------------------------------------------------------------------------------ input
  bindInput() {
    const root = this.root, st = this.stage;
    root.addEventListener('pointerdown', () => { if (this.ready && !this.introDone && this.introT > 0.3) this.endIntro(); }, true);
    root.addEventListener('click', (e) => {
      const tab = e.target.closest('.tk-front');
      if (tab) { this.setTab(tab.dataset.tab); return; }
      const z = e.target.closest('[data-zoom]');
      if (z) { st.zoomTo(z.dataset.zoom); this.sfx('uiClick', 0.4); this.hintDone(); return; }
      const a = e.target.closest('[data-act]');
      if (a) {
        const act = a.dataset.act;
        if (a.classList.contains('tk-can') && !a.classList.contains('off')) { a.classList.remove('spray'); void a.offsetWidth; a.classList.add('spray'); this.sfx('drHover', 0.4); }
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
      if (card && this.scroll.contains(card)) this.choose(this.items.get(card.dataset.uid));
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
      if (k === 'Escape' || k === 'Backspace') { e.preventDefault(); if (this.confirm) { this.confirm = false; this.renderDetail(); } else this.close(); return; }
      if (k === 'q' || k === 'Q' || k === 'PageUp' || k === '[') { e.preventDefault(); this.tabStep(-1); return; }
      if (k === 'e' || k === 'E' || k === 'PageDown' || k === ']') { e.preventDefault(); this.tabStep(1); return; }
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
    if (dir && this.padRep <= 0) { this.moveFocus(dir); this.padRep = this.padHeld ? 0.11 : 0.3; this.padHeld = true; }
    if (!dir) this.padHeld = false;
    if (this.ready && !this.introDone && [0, 1, 2, 3].some(edge)) this.endIntro();
    if (edge(0)) { const c = document.activeElement?.closest?.('[data-uid]'); if (c && this.scroll.contains(c)) this.choose(this.items.get(c.dataset.uid)); }
    if (edge(1)) { if (this.confirm) { this.confirm = false; this.renderDetail(); } else this.close(); }
    if (edge(2)) { const it = this.items.get(this.sel); if (it && it.kind === 'cos' && this.saved[it.key] === it.value) this.commit({ [it.key]: null }, { item: it }); }
    if (edge(3)) this.buy();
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
