// The customize screen's page: one wooden panel on the right with the categories' painted paddles down its left edge, the
// category's name, how many you've collected, your money, the pieces three to a row (a 3D render of the real model, its
// name, its price), a hint strip at the foot; Back at the top left; Face / Full / Feet under you. Plain DOM over the live
// street, painted by src/dressing/woodwork.js (every plate at its exact size, on the --u texel grid), text in Alagard,
// the pictures by src/dressing/previews.js, the flying chips by src/dressing/chips.js. It only shows things and passes clicks on: what they do is
// src/dressing/DressingRoom.js.
//   const ui = new ClosetUI(room, root);  ui.layout() -> the part of the screen left free { x, y, w, h }
//   ui.render()  ui.mark()  ui.renderFoot()  ui.renderWallet()  ui.frame(dt)  ui.moveFocus([dx, dy])  ui.reveal(uid)
import { TABS, TAB_BY_ID, sections, itemsOf, status, howTo, counts } from './catalog.js';
import { panelArt, tabArt, cardArt, plateArt, buttonArt, tagArt, barArt, ruleArt, backArt, thumbArt, shutterArt, PAINT } from './woodwork.js';
import { Previews } from './previews.js';
import { Chips } from './chips.js';
import { loadPixelKit, pkURL, pkInfo } from '../ui/pixelkit.js';
import { RARITIES } from '../data/rarity.js';
import './closet.css';

const yen = (n) => '¥' + Math.max(0, Math.floor(n)).toLocaleString('en-US');
const el = (tag, cls = '', text = null) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

/** The object on each category's tag: our own models (scissors, a dye bottle, a hand mirror...). */
const ICON = {
  hair: { ids: ['salon_scissors'], arrange: ([s]) => { s.rotation.order = 'ZYX'; s.rotation.set(Math.PI / 2, 0, 0.75); }, up: 0.1, turn: 0 },
  hairCol: { ids: ['tokoya_dye'], tint: { liquid: 0x8a3a1c } },
  face: { ids: ['tokoya_handmirror'], turn: 0.3 },
  skin: { ids: ['tokoya_tonic'] },
  body: { ids: ['tokoya_scale'], up: 0.75, turn: 0.2 },
  hats: { ids: ['tokoya_hatstand', 'wear_fedora3'], arrange: ([, h]) => { h.position.y = 0.3; } },
  glasses: { ids: ['tokoya_nosestand', 'wear_round'], arrange: ([, g]) => { g.position.set(0, 0.098, -0.07); }, up: 0.3 },
  tops: { ids: ['laundry_shirt'], turn: 0.25 },
  bottoms: { ids: ['tokoya_trousers'], turn: 0.25 },
  shoes: { ids: ['loafers'], up: 0.5 },
  bags: { ids: ['tokoya_bag'] },
};
/** What a locked piece's tag says: how you get it, in a word or two. */
const LOCK_WORD = { ach: 'Earn it', quest: 'Side quest', capsule: 'In a capsule', web: 'Mail order', itch: 'A gift', thrift: 'Thrift find' };
const VIEWS = [['head', 'Face'], ['full', 'Full'], ['feet', 'Feet']];

export class ClosetUI {
  constructor(room, root) {
    this.room = room; this.root = root; this.game = room.game;
    this.cards = new Map(); // uid -> { it, el, pic, slot }
    this.build();
    this.pv = new Previews(this.game, root);
    this.chips = new Chips(root);
    this.drawT = 0; this.dirty = true;
    loadPixelKit().then(() => { if (this.root.isConnected) this.renderWallet(); });
  }

  // ------------------------------------------------------------------------------------------ the page
  build() {
    const R = this.room, root = this.root;
    this.stageEl = el('div', 'cz-stage');
    this.shutter = el('div', 'cz-shutter');
    const top = el('header', 'cz-top');
    this.backEl = el('button', 'cz-btn cz-back'); this.backEl.append(el('i'), el('span', '', 'Back'));
    this.backEl.setAttribute('aria-label', 'Back');
    this.titleEl = el('h1', 'cz-title', 'Customize');
    top.append(this.backEl, this.titleEl);
    // how close the camera is
    const view = this.viewEl = el('div', 'cz-view'), vb = el('div', 'cz-views');
    this.viewBtns = VIEWS.map(([id, name]) => { const b = el('button', 'cz-btn', name); b.dataset.view = id; vb.append(b); return b; });
    this.viewHint = el('p', 'cz-out', '');
    view.append(vb, this.viewHint);
    // the panel
    const P = this.panel = el('section', 'cz-panel');
    this.tabsEl = el('div', 'cz-tabs'); this.tabsEl.setAttribute('role', 'tablist');
    this.tabBtns = TABS.map((t) => {
      const b = el('button', 'cz-tab'); b.dataset.tab = t.id; b.setAttribute('role', 'tab'); b.setAttribute('aria-label', t.name);
      const pic = el('i', 'cz-tabpic'); b.append(pic, el('span', 'cz-tabname cz-out', t.name), el('em', 'cz-stud'));
      this.tabsEl.append(b);
      return { t, el: b, pic };
    });
    const head = this.headEl = el('div', 'cz-head');
    this.nameEl = el('h2');
    this.moneyEl = el('div', 'cz-money'); this.moneyEl.append(el('i'), el('b'));
    this.gotEl = el('div', 'cz-got'); this.gotEl.append(el('span'), el('i'));
    this.allEl = el('div', 'cz-all');
    head.append(this.nameEl, this.moneyEl, this.gotEl, this.allEl);
    this.scroll = el('div', 'cz-scroll');
    this.thumb = el('i', 'cz-thumb');
    this.foot = el('div', 'cz-foot');
    this.footText = el('div', 'cz-foottext'); this.footText.append(el('b'), el('span'));
    this.buyEl = el('button', 'cz-btn cz-buy');
    this.foot.append(this.footText, this.buyEl);
    this.keysEl = el('div', 'cz-keys');
    P.append(head, this.scroll, this.thumb, this.foot, this.keysEl);
    root.append(this.stageEl, top, view, P, this.tabsEl, this.shutter);
    // clicks
    this.backEl.addEventListener('click', () => R.leave());
    vb.addEventListener('click', (e) => { const v = e.target.closest('[data-view]')?.dataset.view; if (v) R.view(v); });
    this.tabsEl.addEventListener('click', (e) => { const id = e.target.closest('[data-tab]')?.dataset.tab; if (id) R.setTab(id); });
    const cardOf = (e) => this.cards.get(e.target.closest?.('.cz-card')?.dataset.uid)?.it || null;
    this.scroll.addEventListener('pointerover', (e) => { if (e.pointerType !== 'touch') { const it = cardOf(e); if (it) R.preview(it); } });
    this.scroll.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') R.preview(null); });
    this.scroll.addEventListener('focusin', (e) => { const it = cardOf(e); if (it && this.byKey) R.preview(it); });
    this.scroll.addEventListener('click', (e) => { const it = cardOf(e); if (it) R.choose(it); });
    this.scroll.addEventListener('scroll', () => { this.dirty = true; this.placeThumb(); }, { passive: true });
    this.buyEl.addEventListener('click', () => R.pay());
    // (the thumb drags)
    this.thumb.addEventListener('pointerdown', (e) => {
      const y0 = e.clientY, s0 = this.scroll.scrollTop, H = this.track;
      this.thumb.setPointerCapture(e.pointerId);
      const mv = (q) => { this.scroll.scrollTop = s0 + ((q.clientY - y0) / Math.max(1, H.h - H.t)) * (this.scroll.scrollHeight - this.scroll.clientHeight); };
      const up = () => { this.thumb.removeEventListener('pointermove', mv); this.thumb.removeEventListener('pointerup', up); this.thumb.removeEventListener('pointercancel', up); };
      this.thumb.addEventListener('pointermove', mv); this.thumb.addEventListener('pointerup', up); this.thumb.addEventListener('pointercancel', up);
    });
    // the objects on the tags
    this.iconsLater = () => {
      for (const { t, pic } of this.tabBtns) {
        const C = ICON[t.id];
        this.pv.add({ el: pic, ids: C.ids, arrange: C.arrange, tint: C.tint, spin: 0, ang: C.turn ?? 0.45, up: C.up ?? 0.25, z: 6, pad: 0.68 });
      }
    };
  }

  // ------------------------------------------------------------------------------------------ sizes
  /** Everything on the texel grid (u), text at whole multiples of Alagard's 16 px. Returns the free part of the screen. */
  layout() {
    const W = innerWidth, H = innerHeight, u = this.u = Math.max(1, Math.floor(H / 340)), st = this.root.style;
    const T = this.T = 16 * Math.max(1, Math.floor(H / 500)), q = (v) => Math.round(v / u) * u;
    const pw = q(Math.max(Math.min(300, W * 0.5), Math.min(W * 0.372, H * 0.7))), ph = H - 6 * u - ((H - 6 * u) % u), px = W - pw - 3 * u, py = 3 * u;
    const head = q(T * 3.7 + 6 * u), hint = q(T * 3.45 + 15 * u), keys = q(T * 1.35), foot = hint + keys + u;
    const f = 8 * u, tabH = Math.floor(Math.min((H - 12 * u) / 11, 27 * u, H * 0.074) / u) * u, tabW = q(tabH * 1.24), tabY = q((H - tabH * 11) / 2);
    for (const [k, v] of Object.entries({ u, t: T, t2: T * 2, k: T / 16, pw, ph, px, py, head, hint, keys, f, tabh: tabH, tabw: tabW, taby: tabY })) st.setProperty(`--${k}`, `${v}px`);
    this.dim = { pw, ph, px, py, head, foot, tabW, tabH, f };
    // the cards: three to a row
    const inner = pw - 3 * u - 2 * (f + 3 * u) - 8 * u, gap = 3 * u, cw = Math.floor((inner - 2 * gap) / 3 / u) * u;
    this.cw = cw;
    st.setProperty('--cw', `${cw}px`); st.setProperty('--gap', `${gap}px`);
    // the shutter that covers the change of place
    { const A = shutterArt(Math.ceil((H + 14 * u) / u)); this.shutter.style.backgroundImage = `url(${A.url})`; this.shutter.style.backgroundSize = `${A.w * u}px ${A.h * u}px`; }
    // the plates outside it
    this.paint(this.backEl, 'wood'); for (const b of this.viewBtns) this.paint(b, 'wood');
    const back = backArt(), bi = this.backEl.firstChild; bi.style.cssText = `width:${back.w * u}px;height:${back.h * u}px;background-image:url(${back.url})`;
    { const w = Math.ceil(this.titleEl.offsetWidth / u), h = Math.ceil(this.titleEl.offsetHeight / u); if (w > 8) this.titleEl.style.backgroundImage = `url(${plateArt(w - 4, h - 6, 'blue', 4).url})`; }
    { const w = Math.floor(this.foot.offsetWidth / u), h = Math.floor(this.foot.offsetHeight / u); if (w > 8) this.foot.style.backgroundImage = `url(${plateArt(w - 4, h - 6, 'ink', 9).url})`; }
    this.renderTabs(); this.renderPage(); this.renderHead(); this.renderFoot();
    if (this.pv) this.pv.line = Math.max(1.5, u); this.pv?.layout(); this.chips?.layout(u);
    const x1 = px - tabW + 3 * u, yTop = q(this.backEl.offsetHeight + 7 * u), yBot = this.viewEl.offsetTop;
    this.free = { x: 0, y: yTop, w: x1, h: Math.max(80, yBot - yTop - 2 * u) };
    this.viewEl.style.left = `${Math.round(x1 / 2)}px`;
    return this.free;
  }
  /** Paint a push button at the size its text gives it. */
  paint(b, kind) {
    const u = this.u, w = Math.round(b.offsetWidth / u), h = Math.round(b.offsetHeight / u);
    if (w < 9 || h < 13) return;
    b.style.setProperty('--up', `url(${buttonArt(w, h, kind).url})`);
    b.style.setProperty('--dn', `url(${buttonArt(w, h, kind === 'wood' ? 'teal' : kind, true).url})`);
  }

  // ------------------------------------------------------------------------------------------ what it shows
  render() { this.renderTabs(); this.renderPage(); this.renderHead(); this.renderFoot(); }

  renderTabs() {
    const u = this.u, R = this.room;
    if (!u) return;
    { const D = this.dim; this.panel.style.backgroundImage = `url(${panelArt(D.pw / u, D.ph / u, { head: D.head / u, foot: Math.round(D.foot / u) - 2, paint: PAINT[R.tab] }).url})`; }
    const w = this.dim.tabW / u, h = this.dim.tabH / u;
    for (const { t, el: b } of this.tabBtns) {
      const on = t.id === R.tab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on);
      b.style.backgroundImage = `url(${tabArt(w, h, on, PAINT[t.id]).url})`;
      b.classList.toggle('new', !!t.slot && R.newIn(t));
    }
    this.dirty = true;
  }

  renderHead() {
    const R = this.room, u = this.u, t = TAB_BY_ID[R.tab], N = counts(this.game, R.owned), n = N[t.id];
    this.nameEl.textContent = t.name;
    const all = itemsOf(this.secs || sections(t.id, R.saved, this.game, R.owned)).length;
    this.gotEl.firstChild.textContent = n ? `${n.own} / ${n.total} collected` : `${all} to pick from`;
    const bar = this.gotEl.lastChild, w = Math.round(this.T * 6.5 / u), B = barArt(w, n ? n.own / Math.max(1, n.total) : 1, PAINT[t.id] === 'yellow' ? 'red' : 'yellow');
    bar.style.cssText = `width:${B.w * u}px;height:${B.h * u}px;background-image:url(${B.url})`;
    bar.hidden = !n;
    this.allEl.textContent = `All ${N.all.own} / ${N.all.total}`;
    this.renderWallet();
  }
  renderWallet() {
    const m = this.moneyEl, u = this.u;
    if (!u) return;
    m.lastChild.textContent = yen(this.game.state.money);
    if (pkInfo('coin100')) m.firstChild.style.backgroundImage = `url(${pkURL('coin100', 0, 1)})`;
    const w = Math.ceil(m.offsetWidth / u), h = Math.ceil(m.offsetHeight / u);
    if (w > 12) m.style.backgroundImage = `url(${plateArt(w - 4, h - 6, 'ink', 2).url})`;
  }

  renderPage() {
    const R = this.room, u = this.u;
    if (!u) return;
    const fresh = this.pageTab !== R.tab, keep = fresh ? 0 : this.scroll.scrollTop, focus = this.byKey && this.scroll.contains(document.activeElement) ? document.activeElement.dataset.uid : null;
    this.pageTab = R.tab;
    this.pv.removeTag('page');
    this.pv.setLook(R.saved);
    this.scroll.textContent = '';
    this.cards.clear();
    const secs = this.secs = sections(R.tab, R.saved, this.game, R.owned), own = R.owned;
    R.items = new Map(itemsOf(secs).map((it) => [it.uid, it]));
    const banded = TAB_BY_ID[R.tab].slot, T = this.T;
    for (const s of secs) {
      const h = el('h3', '', s.title); this.scroll.append(h);
      const g = el('div', 'cz-grid');
      for (const it of s.items) {
        const b = el('button', 'cz-card'); b.dataset.uid = it.uid;
        const cos = it.kind === 'cos';
        const band = el('span', 'cz-band'), pic = el('span', 'cz-pic'), name = el('b', '', it.name), tag = el('span', 'cz-tag');
        if (cos) { band.textContent = R.isNew(it.value) ? 'New' : RARITIES[it.c.rarity]?.name || ''; band.dataset.r = it.c.rarity || 'common'; }
        b.append(band, pic, name, tag);
        if (!banded || !s.items.some((x) => x.kind === 'cos')) b.classList.add('plain');
        g.append(b);
        this.cards.set(it.uid, { it, el: b, pic, name, tag, st: status(this.game, it, own) });
      }
      this.scroll.append(g);
    }
    // one card size for the page: the picture, the longest name (never cut short), the tag
    let lines = 1;
    const lh = Math.round(T * 1.125);
    for (const c of this.cards.values()) lines = Math.max(lines, Math.round(c.name.offsetHeight / lh));
    const pic = Math.round((this.cw * 0.84) / u), band = Math.ceil((T * 1.06) / u), tag = Math.ceil((T * 1.3) / u) + 4, nameH = Math.ceil((lines * lh) / u);
    this.root.style.setProperty('--pic', `${pic * u}px`); this.root.style.setProperty('--band', `${band * u}px`); this.root.style.setProperty('--tag', `${tag * u}px`); this.root.style.setProperty('--name', `${nameH * u}px`);
    this.size = { pic, band, tag, nameH };
    for (const c of this.cards.values()) c.slot = this.pv.add({ el: c.pic, clip: this.scroll, item: c.it, locked: c.st === 'locked', spin: 0, z: 2, tag: 'page' });
    for (const h of this.scroll.querySelectorAll('h3')) { const r = document.createRange(); r.selectNodeContents(h); const w = Math.floor((h.clientWidth - r.getBoundingClientRect().width - T * 0.6) / u); if (w > 12) h.style.backgroundImage = `url(${ruleArt(w).url})`; }
    this.mark();
    this.scroll.scrollTop = keep;
    if (focus) this.cards.get(focus)?.el.focus({ preventScroll: true });
    // a new category: its boxes drop into the cupboard one after another, the open paddle knocks
    if (fresh) {
      let i = 0;
      for (const c of this.cards.values()) { if (i > 11) break; c.el.style.setProperty('--i', i++); c.el.classList.add('drop'); }
      this.dropT = 0.75;
    }
    this.placeThumb();
    this.dirty = true;
  }

  /** The states of the cards: what you have on, what's picked, what's under the pointer; their tags. */
  mark() {
    const R = this.room, g = this.game, u = this.u, own = R.owned, look = R.saved, S = this.size, cw = this.cw / u;
    if (!S) return;
    for (const c of this.cards.values()) {
      const it = c.it, st = c.st = status(g, it, own), worn = (look[it.key] ?? null) === (it.value ?? null), hot = R.hoverUid === it.uid, sel = R.sel === it.uid && st !== 'owned';
      const plain = c.el.classList.contains('plain'), y = plain ? 5 : 5 + S.band + 1;
      const h = y + S.pic + 2 + S.nameH + 2 + S.tag + 7;
      const art = cardArt(cw, h, { state: hot || sel ? 'hot' : worn ? 'worn' : st === 'locked' ? 'locked' : '', band: plain || it.kind !== 'cos' ? null : it.c.rarity || 'common', pic: { y, h: S.pic }, paint: PAINT[R.tab] });
      c.el.style.height = `${h * u}px`;
      c.el.style.backgroundImage = `url(${art.url})`;
      c.el.classList.toggle('hot', hot); c.el.classList.toggle('worn', worn); c.el.classList.toggle('locked', st === 'locked');
      c.el.setAttribute('aria-pressed', worn);
      // the tag
      let kind = 'own', text = '';
      if (worn) { kind = 'worn'; text = 'Wearing'; }
      else if (st === 'free') { kind = 'free'; text = 'Free'; }
      else if (st === 'shop') { kind = R.confirm && R.sel === it.uid ? 'buy' : 'price'; text = kind === 'buy' ? 'Buy?' : yen(it.c.price); }
      else if (st === 'locked') { kind = 'locked'; const H = howTo(g, it.c); text = H.kind === 'level' ? `Level ${H.prog.max}` : LOCK_WORD[H.kind] || 'Locked'; }
      else if (it.kind === 'cos') text = 'Yours';
      c.tag.className = `cz-tag ${text ? kind : 'none'}`;
      c.tag.textContent = text;
      c.tag.style.backgroundImage = text ? `url(${tagArt(cw - 11, S.tag, kind).url})` : 'none';
      if (c.slot) { c.slot.spin = hot || (R.sel === it.uid && !R.hoverUid) ? 1.5 : 0; c.slot.locked = st === 'locked'; }
    }
    this.dirty = true;
  }
  /** Something went on (or was paid for): chips fly off its box. */
  pop(uid, kind = 'wear') {
    const c = this.cards.get(uid);
    if (!c) return;
    const r = c.pic.getBoundingClientRect(), s = this.scroll.getBoundingClientRect();
    if (r.bottom < s.top || r.top > s.bottom) return;
    this.chips.burst(r.left + r.width / 2, r.top + r.height / 2, { n: kind === 'buy' ? 24 : 14, w: r.width, h: r.height, paint: PAINT[this.room.tab], kind });
    this.jolt(c.el);
    this.kick = { slot: c.slot, t: 0 };
  }
  /** A short knock: the element bumps and settles. */
  jolt(e) { e.classList.remove('drop', 'jolt'); void e.offsetWidth; e.classList.add('jolt'); }
  /** The category changed: paint chips off its paddle. */
  popTab(id) {
    const b = this.tabBtns.find((x) => x.t.id === id)?.el;
    if (!b) return;
    const r = b.getBoundingClientRect();
    this.chips.burst(r.left + r.width * 0.3, r.top + r.height / 2, { n: 7, w: r.width * 0.6, h: r.height, paint: PAINT[id], kind: 'tab' });
    this.jolt(b); this.jolt(this.nameEl);
  }
  markSeen(uid) { const c = this.cards.get(uid); if (c) c.el.querySelector('.cz-band').textContent = RARITIES[c.it.c.rarity]?.name || ''; this.renderTabs(); }

  /** The hint strip: what the piece you're on is, and what a click does. */
  renderFoot() {
    const R = this.room, g = this.game, it = R.items?.get(R.hoverUid) || R.items?.get(R.sel) || null, [b, s] = this.footText.children;
    const touch = document.body.classList.contains('touchmode');
    let name = '', text = touch ? 'Tap something to try it on.' : 'Hover to try it on. Click to wear it.', buy = false, warn = false;
    if (it) {
      const st = status(g, it, R.owned), worn = (R.saved[it.key] ?? null) === (it.value ?? null), c = it.c;
      name = it.name;
      if (worn) text = 'You\'re wearing it.';
      else if (st === 'owned') text = touch ? 'Tap to wear it.' : 'Click to wear it.';
      else if (st === 'free') text = 'Free. Click to keep it.';
      else if (st === 'shop') {
        const short = c.price - g.state.money;
        if (short > 0) { text = `${yen(c.price)}. You're ${yen(short)} short.`; warn = true; }
        else if (R.confirm && R.sel === it.uid) { text = `Buy it for ${yen(c.price)}?`; buy = true; }
        else text = `${yen(c.price)}. Click to buy it.`;
      } else if (howTo(g, c).kind === 'level') { const H = howTo(g, c); text = `The closet gets it at shop level ${H.prog.max}. You're at level ${H.prog.n}.`; }
      else { const H = howTo(g, c); text = [H.kind === 'web' || H.kind === 'capsule' ? '' : H.text, H.sub].filter(Boolean).join(': ').replace('???: ', ''); if (H.prog?.max > 1) text += ` (${H.prog.n} / ${H.prog.max})`; }
    }
    b.textContent = name; b.hidden = !name; s.textContent = text; s.classList.toggle('warn', warn);
    this.foot.classList.toggle('buying', buy);
    this.buyEl.textContent = buy ? 'Buy' : '';
    if (buy) { this.paint(this.buyEl, 'yellow'); }
    // (the longest version that fits the panel)
    for (const s of touch ? [''] : ['Arrows  ·  Enter  ·  Q / E tabs  ·  Z / X zoom  ·  Esc', 'Arrows · Enter · Q/E tabs · Z/X zoom · Esc', 'Arrows · Enter · Q/E · Z/X · Esc']) {
      this.keysEl.textContent = s;
      if (this.keysEl.scrollWidth <= this.keysEl.clientWidth) break;
    }
    this.viewHint.textContent = touch ? 'Drag to turn · Pinch to zoom' : 'Drag to turn · Scroll to zoom';
  }
  /** Which view button is down. */
  setView(name) { for (const b of this.viewBtns) b.classList.toggle('on', b.dataset.view === name); }

  // ------------------------------------------------------------------------------------------ moving about
  placeThumb() {
    const s = this.scroll, u = this.u, r = s.scrollHeight - s.clientHeight;
    this.thumb.hidden = r < 4;
    if (r < 4) return;
    const h = s.clientHeight - 4 * u, t = Math.max(16, Math.round(((s.clientHeight / s.scrollHeight) * h) / u)) * u;
    this.track = { h, t };
    if (this.thumbH !== t || this.thumbU !== u) { this.thumbH = t; this.thumbU = u; const A = thumbArt(t / u); this.thumb.style.cssText = `width:${A.w * u}px;height:${t}px;background-image:url(${A.url})`; }
    this.thumb.style.transform = `translateY(${Math.round(((s.scrollTop / r) * (h - t)) / u) * u}px)`;
  }
  /** Bring a card into view. */
  reveal(uid) {
    const c = this.cards.get(uid) || this.cards.get(`cos:${uid}`);
    if (!c) return null;
    const s = this.scroll, y = c.el.offsetTop, h = c.el.offsetHeight, pad = this.T * 2;
    if (y - pad < s.scrollTop) s.scrollTop = y - pad; else if (y + h + 4 * this.u > s.scrollTop + s.clientHeight) s.scrollTop = y + h + 4 * this.u - s.clientHeight;
    return c.el;
  }
  /** The keys and the pad: along the row, up and down the rows (by where the cards are, across sections). */
  moveFocus([dx, dy]) {
    const all = [...this.cards.values()];
    if (!all.length) return;
    this.byKey = true;
    const R = this.room;
    let i = all.findIndex((c) => c.el === document.activeElement);
    if (i < 0) i = all.findIndex((c) => c.it.uid === (R.hoverUid || R.sel));
    let j = i;
    if (i < 0) j = Math.max(0, all.findIndex((c) => c.el.classList.contains('worn')));
    else if (dx) j = Math.max(0, Math.min(all.length - 1, i + dx));
    else {
      const a = all[i].el, rows = all.filter((c) => (dy > 0 ? c.el.offsetTop > a.offsetTop + 4 : c.el.offsetTop < a.offsetTop - 4));
      if (rows.length) { const y = dy > 0 ? Math.min(...rows.map((c) => c.el.offsetTop)) : Math.max(...rows.map((c) => c.el.offsetTop)); const row = rows.filter((c) => c.el.offsetTop === y); row.sort((p, q) => Math.abs(p.el.offsetLeft - a.offsetLeft) - Math.abs(q.el.offsetLeft - a.offsetLeft)); j = all.indexOf(row[0]); }
      else if (dy < 0) this.scroll.scrollTop = 0;
    }
    const c = all[j];
    this.reveal(c.it.uid);
    c.el.focus({ preventScroll: true });
    R.preview(c.it);
  }
  focused() { return this.cards.get(document.activeElement?.dataset?.uid)?.it || null; }

  /** The pictures: every frame while the page scrolls, about 20 times a second while one turns or is still being made,
   *  otherwise only when something changed. */
  frame(dt) {
    if (this.iconsLater) { this.iconsLater(); this.iconsLater = null; }
    this.drawT += dt;
    this.chips.frame(dt);
    this.pv.work(dt);
    // the piece you picked hops in its box (a quick squash, up, and down)
    const K = this.kick;
    let spin = false;
    if (K) {
      K.t += dt;
      const q = Math.min(1, K.t / 0.42), hop = Math.abs(Math.sin(q * Math.PI * 2)) * (1 - q);
      K.slot.dy = -hop * this.cw * 0.16; K.slot.sy = 1 + hop * 0.12 - (q < 0.12 ? 0.18 : 0); K.slot.sx = 1 - hop * 0.07 + (q < 0.12 ? 0.12 : 0);
      if (q >= 1) { K.slot.dy = 0; K.slot.sx = K.slot.sy = 1; this.kick = null; }
      this.dirty = true;
    }
    if (this.dropT > 0) { this.dropT -= dt; this.dirty = true; }
    for (const c of this.cards.values()) if (c.slot?.spin) { spin = true; break; }
    if (!this.dirty && this.drawT < (spin || this.pv.missing ? 0.045 : 1)) return;
    this.dirty = false;
    this.pv.frame(Math.min(0.1, this.drawT));
    this.drawT = 0;
  }

  dispose() { this.pv?.dispose(); this.pv = null; this.chips?.dispose(); }
}
