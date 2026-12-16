// Kaburagi's UI: the barbershop's own things, loose over the 3D room, you big in the middle (src/dressing/DressingRoom.js
// drives it). No panels and no boxes: every icon is one of our real 3D models turning live (src/dressing/previews.js),
// sitting on hand-pixelled props (src/dressing/pixui.js); every word is floating pixel type with a hard ink outline.
//   the trolley tray along the bottom  the categories as salon objects: scissors (hair), a dye bottle (colour), a hand
//                                      mirror (face), tonic (skin), the bathroom scale (build), a hat on its stand, specs
//                                      on a nose stand, a shirt on its hanger, trousers on a clip hanger, a shoe, a bag.
//                                      Point: it jiggles. Click: it hops (squash and stretch), the others duck, its name
//                                      pops up over it.
//   the clothesline across the top     clothes, hats, glasses, shoes, bags and builds pegged on in die-cut enamel cards
//                                      that swing on their pegs; scroll or drag yanks the line along and they swing.
//   the wig turntable                  hair and faces: busts on a walnut lazy Susan (a real 3D model, low on the right,
//                                      seen from a little above), five at a time; spin it (drag, fling, scroll, arrows):
//                                      it carries on, then springs back to a bust square in front.
//   the dye trolley on the right       the colours: dye bottles that wobble when you point and tip and glug when picked.
//   the Stand's hand                   picking a piece: Stroke of Midnight's gloved hand shoots in, snatches it off the line
//                                      and flings it on you in a pixel puff.
//   tin tags                           prices: a 3D tin tag swings off every card for sale, the price floating beside it.
//   the brass bell and the purse       buying: slap the bell (it bounces and dings: once to hear the price, again to pay),
//                                      coins hop out into the purse.
//   the OPEN sign (top left)           leave: it flips to CLOSED.       the steamer (top right): its gauge is your
//   the tape measure (left)            the camera: Head / Body / Full / Feet.    collection count.
// Haiko says the descriptions and prices out loud (floating speech). The piece under the pointer or the keyboard focus
// gets a floating name. Everything is laid out on an art grid of --u screen pixels per texel (2 at 720p, 3 at 1080p).
//   const ui = new SalonUI(room, hostEl);  ui.layout() -> the rect you're framed in;  ui.render();  ui.frame(dt)
import { card, SHAPE_OF, RIM, trolley as trolleyArt, tray as trayArt, rope, drop, installPixUI, PUFF_FRAMES } from './pixui.js';
import { Previews, isPerson } from './previews.js';
import { TABS, TAB_BY_ID, sections, itemsOf, status, howTo, counts } from './catalog.js';
import { COSMETIC_BY_ID } from '../people/cosmetics.js';
import { STYLIST } from './stylist.js';
import { loadPixelKit, pkEl } from '../ui/pixelkit.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const yen = (n) => '¥' + Math.max(0, Math.floor(n)).toLocaleString('en-US');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const SHORT_HOW = { ach: 'Trophy', quest: 'Quest', capsule: 'Capsule', web: 'Mail order', thrift: 'Thrift', itch: 'Free gift' };
const el = (tag, cls, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };

// the category objects: our models (src/kit/lowpixWorld.js), put together, and how they're shown
const CAT = {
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
// where a piece lands on you (the Stand's fling) and the zoom marks on the tape
const PART = { hair: 'top', face: 'head', hats: 'top', glasses: 'head', tops: 'chest', body: 'chest', skin: 'chest', bottoms: 'hips', shoes: 'feet', bags: 'chest', hairCol: 'top' };
const MARKS = [['head', 'Head'], ['upper', 'Body'], ['full', 'Full'], ['feet', 'Feet']];
const MARK_OF = { head: 'head', upper: 'upper', back: 'upper', full: 'full', legs: 'feet', feet: 'feet' };
// the wig turntable (tokoya_turntable, art/lowpix/world/made/tokoya.py): its sockets (how many, their circle, the height
// a bust stands at, metres) and the plain white top the busts wear (so your own colours stay on you)
const TT = { pegs: 8, r: 0.2143, top: 0.271 };
const BUST = { top: 'tee', topCol: 'white' };
const STEP = (Math.PI * 2) / TT.pegs;
const wrapTo = (d, n) => ((((d % n) + n * 1.5) % n) - n / 2);

export class SalonUI {
  constructor(room, host) {
    this.room = room; this.host = host;
    this.t = 0;
    const root = room.root;
    installPixUI(root);
    // the layers: the pixel props (back), the live 3D icons, the floating type and the fx (front)
    const back = this.back = el('div', 'kb-back');
    host.appendChild(back);
    this.pv = new Previews(room.game, host);
    const front = this.front = el('div', 'kb-front');
    host.appendChild(front);
    const inWorld = room.from === 'mirror' || room.from === 'walkin';
    back.innerHTML = `
      <button class="kb-sign" data-act="close" aria-label="${inWorld ? 'Get up and go' : 'Leave the barbershop'}"></button>
      <div class="kb-steamer" role="img"></div>
      <div class="kb-line" role="listbox" aria-orientation="horizontal"><canvas class="kb-rope" aria-hidden="true"></canvas><div class="kb-cards"></div></div>
      <div class="kb-wig" role="listbox" aria-orientation="horizontal"><div class="kb-heads"></div></div>
      <div class="kb-trolley" role="listbox"><i class="kb-trolley-art" aria-hidden="true"></i><div class="kb-bottles"></div></div>
      <nav class="kb-shelf" role="tablist" aria-label="Categories"><i class="kb-shelf-art" aria-hidden="true"></i></nav>
      <div class="kb-tape" aria-hidden="true"><i class="kb-tape-strip"></i><i class="kb-tape-case"></i></div><i class="kb-tape-hook" aria-hidden="true"></i>
      <button class="kb-bell" data-act="bell" aria-label="Ring the bell"></button>
      <div class="kb-purse" aria-hidden="true"></div>`;
    front.innerHTML = `
      <div class="kb-prices" aria-hidden="true"></div>
      <div class="kb-secs" aria-hidden="true"></div>
      <b class="kb-catname" aria-hidden="true"></b>
      <div class="kb-count" aria-hidden="true"><b></b><span>collected</span></div>
      <b class="kb-yen" aria-live="polite"></b>
      <div class="kb-marks" role="group" aria-label="Camera">${MARKS.map(([z, n]) => `<button data-zoom="${z}" aria-label="Camera: ${n}">${n}</button>`).join('')}</div>
      <b class="kb-leave" aria-hidden="true">${room.from === 'mirror' ? 'Step away' : 'Leave'}</b>
      <div class="kb-label" aria-hidden="true"><b></b><span></span></div>
      <div class="kb-trying" aria-hidden="true">Trying on</div>
      <div class="sl-say" aria-live="polite"><b class="sl-say-who">${esc(STYLIST.short)}</b><span class="sl-say-t"></span></div>
      <div class="sl-caption" aria-hidden="true"><b>${esc(STYLIST.name)}</b><i></i><span>${esc(STYLIST.title)}</span></div>
      <div class="sl-hint">Drag to turn · Scroll to zoom · Q E categories · B bell</div>
      <div class="sl-toast" aria-live="polite"></div>
      <div class="kb-hand" aria-hidden="true"><i class="kb-arm"></i><i class="kb-glove"></i></div>
      <div class="kb-fx" aria-hidden="true"></div>`;
    const $ = (s) => root.querySelector(s);
    Object.assign(this, {
      signEl: $('.kb-sign'), steamEl: $('.kb-steamer'), lineEl: $('.kb-line'), ropeEl: $('.kb-rope'), cardsEl: $('.kb-cards'),
      wigEl: $('.kb-wig'), headsEl: $('.kb-heads'), trolEl: $('.kb-trolley'), trolArt: $('.kb-trolley-art'), bottlesEl: $('.kb-bottles'),
      shelfEl: $('.kb-shelf'), shelfArt: $('.kb-shelf-art'), tapeEl: $('.kb-tape'), hookEl: $('.kb-tape-hook'), caseEl: $('.kb-tape-case'), stripEl: $('.kb-tape-strip'),
      bellEl: $('.kb-bell'), purseEl: $('.kb-purse'), pricesEl: $('.kb-prices'), secsEl: $('.kb-secs'), catNameEl: $('.kb-catname'),
      countEl: $('.kb-count'), yenEl: $('.kb-yen'), marksEl: $('.kb-marks'), leaveEl: $('.kb-leave'), labelEl: $('.kb-label'),
      handEl: $('.kb-hand'), armEl: $('.kb-arm'), gloveEl: $('.kb-glove'), fxEl: $('.kb-fx'),
    });
    room.sayEl = $('.sl-say'); room.capEl = $('.sl-caption'); room.hintEl = $('.sl-hint'); room.toastEl = $('.sl-toast'); room.tryEl = $('.kb-trying');
    // the fixed 3D things
    this.sign = { slot: this.pv.add({ el: this.signEl, ids: ['tokoya_sign'], spin: 0, ang: 0, up: 0.05, z: 5 }), sw: 0, om: 0, flip: 0, goal: 0 };
    this.steam = { slot: this.pv.add({ el: this.steamEl, ids: ['tokoya_steamer'], spin: 0, ang: -0.5, up: 0.25, z: 5, needle: 0 }), k: 0 };
    this.bell = { slot: this.pv.add({ el: this.bellEl, ids: ['call_bell_p'], spin: 0, ang: 0.6, up: 0.45, z: 5, floor: 0.04, pad: 0.74 }), t: 9, kind: 'ding' };
    // the wig turntable: its own box, laid out with the busts round it (layout(), stepWig())
    this.disc = this.pv.add({ ids: ['tokoya_turntable'], rect: { x: 0, y: 0, w: 0, h: 0 }, spin: 0, ang: 0, up: 0.42, pad: 0.66, z: 8, hide: true });
    this.tape = { slot: this.pv.add({ el: this.caseEl, ids: ['tokoya_tape'], spin: 0, ang: -0.35, up: 0.2, z: 5 }), hook: null };
    this.cats = TABS.map((t, i) => {
      const b = el('button', 'kb-cat');
      b.dataset.tab = t.id; b.setAttribute('role', 'tab'); b.style.setProperty('--i', i);
      this.shelfEl.appendChild(b);
      const C = CAT[t.id];
      return { t, el: b, i, slot: this.pv.add({ el: b, ids: C.ids, arrange: C.arrange, tint: C.tint, spin: 0, ang: C.turn ?? 0.45, up: C.up ?? 0.25, z: 6, floor: 0.03 }), jig: 0, hopT: 9, duckT: 9, k: 0 };
    });
    loadPixelKit().then(() => { if (!this.disposed) this.purseEl.appendChild(this.purse = pkEl('purse', { scale: this.u || 2 })); });
    this.line = { items: [], off: 0, goal: 0, vel: 0, acc: 0, total: 0 };
    this.wig = { items: [], spin: 0, vel: 0, goal: null, pxPerPeg: 60 };
    this.bottles = [];
    this.fx = [];
    this.fly = null;
    this.bind();
  }

  // ------------------------------------------------------------------------------------------ layout
  /** Lay everything out on the art grid; returns the rect (CSS px) you're framed in. */
  layout() {
    const W = innerWidth, H = innerHeight;
    const u = this.u = clamp(Math.min(Math.round(H / 360), Math.floor(W / 440)), 2, 4);
    const A = Math.floor(W / u), B = Math.floor(H / u), M = 5;
    const r = this.room.root.style;
    r.setProperty('--u', `${u}px`);
    r.setProperty('--ta', `${16 * Math.max(1, u - 1)}px`); // Alagard small (its 16 px grid)
    r.setProperty('--tb', `${16 * u}px`); // Alagard big
    // PixelSans: its pixels are 1/11 em, so only whole multiples of 11 px land crisp (the prices one size up)
    r.setProperty('--tp', `${11 * Math.max(2, u - 1)}px`);
    r.setProperty('--tpp', `${11 * u}px`);
    const put = (e, x, y, w, h) => { if (!e) return; Object.assign(e.style, { left: `${Math.round(x * u)}px`, top: `${Math.round(y * u)}px`, width: `${Math.round(w * u)}px`, height: `${Math.round(h * u)}px` }); };
    this.A = A; this.B = B;
    // the corners: the sign, the steamer and its count
    put(this.signEl, M, 0, 46, 52);
    put(this.leaveEl, M, 52, 46, 12);
    put(this.steamEl, A - M - 54, M - 2, 54, 54);
    put(this.countEl, A - M - 70, M + 52, 70, 22);
    // the bell and the purse at the bottom right
    const bellW = 52, bellH = 40, purseW = 40;
    put(this.bellEl, A - M - bellW, B - M - bellH, bellW, bellH);
    put(this.purseEl, A - M - bellW - 4 - purseW, B - M - 38, purseW, 36);
    put(this.yenEl, A - M - 120, B - M - 38 - 14, 116, 12);
    if (this.purse && this.purseScale !== u) { this.purse.remove(); this.purseEl.appendChild(this.purse = pkEl('purse', { scale: u })); }
    this.purseScale = u;
    // the trolley tray along the bottom (it runs off the bottom edge on its posts): the eleven objects stand on it,
    // between the tape and the till
    const n = TABS.length, left = M + 38, right = A - M - bellW - 4 - purseW - 4;
    const cw = clamp(Math.floor((right - left - 12) / n), 28, 46), ch = Math.round(cw * 1.06), sw = n * cw + 12;
    const sx = Math.round(left + (right - left - sw) / 2), sh = ch - 7 + 22, sy = B - sh;
    put(this.shelfEl, sx, sy, sw, sh);
    put(this.shelfArt, 0, ch - 7, sw, 22);
    if (this.shelfKey !== `${sw}x${cw}`) { this.shelfKey = `${sw}x${cw}`; this.shelfArt.style.backgroundImage = `url(${trayArt(sw, 22, this.cats.map((c, i) => [6 + i * cw + (cw - 2) / 2, cw * 0.3]))})`; }
    this.cats.forEach((c, i) => put(c.el, 6 + i * cw, 0, cw - 2, ch));
    this.cw = cw; this.ch = ch;
    this.shelf = { x: sx, y: sy, w: sw, h: sh };
    // the tape measure up the left
    const tx = M, caseS = 34;
    put(this.caseEl, 0, 0, caseS, caseS);
    // the band across the top (the line), the dye trolley on the right
    const disp = this.display || 'line', chips = this.bottles.length;
    const bandX0 = M + 50, bandX1 = A - M - 74, bandY = 0, bandH = disp === 'line' ? 84 : 0;
    put(this.lineEl, bandX0, bandY, bandX1 - bandX0, bandH);
    this.band = { x: bandX0, y: bandY, w: bandX1 - bandX0, h: bandH };
    const top = Math.max(bandH, 30);
    const tapeTop = Math.max(top, 64) + 6, tapeBot = B - M - caseS + 6;
    put(this.tapeEl, tx, tapeTop, caseS, tapeBot - tapeTop + caseS - 6);
    this.caseEl.style.top = `${Math.round((tapeBot - tapeTop - 6) * u)}px`;
    put(this.stripEl, 13, 0, 8, tapeBot - tapeTop);
    this.tapeR = { x: tx, top: tapeTop, bot: tapeBot };
    // the marks along the tape: Head near the top ... Feet near the case
    const L = tapeBot - tapeTop;
    MARKS.forEach(([z], i) => { const b = this.marksEl.querySelector(`[data-zoom="${z}"]`); put(b, tx + 22, tapeTop + L * (0.06 + 0.27 * i) - 6, 44, 12); });
    // the trolley: three bottles a tray, between the steamer's count and the till
    const bw = 26, tw = 3 * bw + 14, tierH = 46, tiers = Math.max(1, Math.ceil(chips / 3));
    const ty1 = B - M - 58, th = Math.min(tiers * tierH + 16, ty1 - 86), ty0 = ty1 - th;
    put(this.trolEl, A - M - tw, ty0, chips ? tw : 0, chips ? th : 0);
    this.trol = { x: A - M - tw, y: ty0, w: tw, h: th, tiers, tierH: (th - 16) / tiers, bw };
    if (chips && (this.trolKey !== `${tw}x${th}x${tiers}`)) {
      this.trolKey = `${tw}x${th}x${tiers}`;
      const T = trolleyArt(tw, th, tiers, bw);
      this.trolShelves = T.shelves;
      Object.assign(this.trolArt.style, { backgroundImage: `url(${T.url})`, backgroundSize: `${tw * u}px ${th * u}px` });
    }
    put(this.trolArt, 0, 0, tw, th);
    this.layoutBottles();
    // the wig turntable: low on the right (left of the trolley when there are colours too), the busts round it
    const sc = clamp(Math.min((sy - 96) / 190, (A - 240) / 400), 0.6, 1);
    const gw = Math.round(196 * sc), gh = Math.round(164 * sc), gx = (chips ? this.trol.x - 4 : A - M - 2) - gw, gy = sy - 14 - gh;
    const wig = disp === 'wig';
    put(this.wigEl, gx, gy, wig ? gw : 0, wig ? gh : 0);
    this.wigBox = { x: gx, y: gy, w: gw, h: gh, S: 88 * sc };
    const Q = Math.round(172 * sc), dcx = gx + gw / 2, dcy = gy + gh - 50 * sc;
    Object.assign(this.disc.rect, { x: Math.round((dcx - Q / 2) * u), y: Math.round((dcy - Q / 2) * u), w: Q * u, h: Q * u });
    this.disc.hide = !wig;
    // the hint: just over the tray, centred
    const hint = this.room.hintEl;
    if (hint) { hint.style.left = `${Math.round((sx + sw / 2) * u)}px`; hint.style.top = `${Math.round((sy - 44) * u)}px`; }
    // you: between the tape and the turntable (or the trolley, or the till), under the band, over the tray's names
    const x0 = M + 52, x1 = wig ? gx - 2 : chips ? this.trol.x - 4 : A - M - 58;
    const y0 = top + 4, y1 = sy - 30;
    this.rect = { x: x0 * u, y: y0 * u, w: Math.max(120, (x1 - x0) * u), h: Math.max(120, (y1 - y0) * u) };
    const tr = this.room.tryEl;
    if (tr) { tr.style.left = `${Math.round(this.rect.x + this.rect.w / 2)}px`; tr.style.top = `${Math.round(this.rect.y + 2 * u)}px`; }
    const to = this.room.toastEl;
    if (to) { to.style.left = `${Math.round(this.rect.x + this.rect.w / 2)}px`; to.style.top = `${Math.round(this.rect.y + 16 * u)}px`; }
    // the rope canvas at texel resolution
    const rw = Math.max(1, this.band.w), rh = 24;
    if (this.ropeEl.width !== rw || this.ropeEl.height !== rh) { this.ropeEl.width = rw; this.ropeEl.height = rh; }
    Object.assign(this.ropeEl.style, { width: `${rw * u}px`, height: `${rh * u}px` });
    this.ropeDirty = true;
    this.placeCatName();
    return this.rect;
  }

  // ------------------------------------------------------------------------------------------ render
  render() {
    this.renderTabs();
    this.renderPage();
    this.renderWallet();
    this.renderSel();
  }

  renderTabs() {
    const r = this.room, own = r.owned, C = counts(r.game, own);
    const newIn = (t) => (t.slot ? [...own].filter((id) => COSMETIC_BY_ID[id]?.slot === t.slot && r.isNew(id)).length : 0);
    for (const c of this.cats) {
      const t = c.t, cc = C[t.id], nn = newIn(t), on = t.id === r.tab;
      c.el.classList.toggle('on', on);
      c.el.setAttribute('aria-selected', String(on));
      c.el.setAttribute('aria-label', `${t.name}${cc ? `, ${cc.own} of ${cc.total} collected` : ''}${nn ? `, ${nn} new` : ''}`);
      c.el.classList.toggle('new', nn > 0);
    }
    const A = C.all;
    this.countEl.querySelector('b').textContent = `${A.own}/${A.total}`;
    this.steamEl.setAttribute('aria-label', `Collected ${A.own} of ${A.total}`);
    this.steam.goal = A.total ? A.own / A.total : 0;
    this.catNameEl.textContent = TAB_BY_ID[r.tab]?.name || '';
    this.placeCatName();
  }

  renderWallet() {
    const v = yen(this.room.game.state.money);
    if (this.yenEl.textContent && this.yenEl.textContent !== v) this.pop(this.yenEl);
    this.yenEl.textContent = v;
  }

  /** The current tab's pieces: on the line, on the wig stand, and its colours on the trolley. */
  renderPage() {
    const r = this.room, tab = r.tab, own = r.owned, look = r.saved, g = r.game;
    const secs = r.secs = sections(tab, look, g, own);
    r.items = new Map(itemsOf(secs).map((it) => [it.uid, it]));
    this.pv.setLook(look);
    // (a redraw of the same page keeps the line where it was, the cards' swing, the bottles mid-glug)
    const same = this.pageTab === tab, keep = new Map();
    this.pageTab = tab;
    if (same) {
      for (const L of this.line.items) keep.set(L.it.uid, { th: L.th, om: L.om, tph: L.tph, tom: L.tom, shake: L.shake, ang: L.slot.ang });
      for (const b of this.bottles) keep.set(b.it.uid, { tipT: b.tipT, wob: b.wob, glug: b.glug });
      for (const H of this.wig.items) keep.set(H.it.uid, { turn: H.turn });
    }
    const lineAt = same ? { off: this.line.off, goal: this.line.goal, vel: this.line.vel } : null, wigAt = same ? { spin: this.wig.spin, goal: this.wig.goal, vel: this.wig.vel } : null;
    const ae = document.activeElement, focusUid = ae && this.room.root?.contains(ae) ? ae.dataset?.uid : null;
    this.pv.removeTag('page');
    const cardSecs = secs.filter((s) => s.kind === 'cards'), chipItems = secs.filter((s) => s.kind === 'chips').flatMap((s) => s.items);
    const disp = !cardSecs.length ? 'none' : tab === 'hair' || tab === 'face' ? 'wig' : 'line';
    const T = TAB_BY_ID[tab];
    this.display = disp;
    this.lineEl.setAttribute('aria-label', T.name);
    this.wigEl.setAttribute('aria-label', T.name);
    this.trolEl.setAttribute('aria-label', `${T.name}: colours`);
    this.room.root.dataset.disp = disp;
    // the line
    this.cardsEl.innerHTML = ''; this.pricesEl.innerHTML = ''; this.secsEl.innerHTML = '';
    this.line.items = []; this.line.secs = [];
    if (disp === 'line') {
      let p = 6;
      for (const s of cardSecs) {
        const lab = el('b', 'kb-sec', esc(s.title.replace(/^Outfits: /, '')));
        this.secsEl.appendChild(lab);
        this.line.secs.push({ el: lab, p });
        for (const it of s.items) {
          const shape = it.kind === 'none' ? 'tag' : SHAPE_OF[tab] || 'tag', C = card(shape, 'owned');
          const b = el('button', 'kb-card');
          b.dataset.uid = it.uid; b.setAttribute('role', 'option');
          b.style.setProperty('--w', C.w); b.style.setProperty('--h', C.h);
          b.innerHTML = `<i class="kb-cardart"></i><i class="kb-peg"></i>${it.kind === 'cos' && r.isNew(it.value) ? '<i class="kb-new"></i>' : ''}`;
          this.cardsEl.appendChild(b);
          const L = { it, el: b, art: b.firstChild, shape, w: C.w, h: C.h, box: C.box, p: p + C.w / 2, th: 0, om: 0, shake: 0, z0: isPerson(it) ? 1.06 : 1.34 };
          L.slot = this.pv.add({ item: it, rect: { x: 0, y: 0, w: 0, h: 0 }, clip: this.lineEl, z: 10, spin: 0.5, tag: 'page' });
          const st = status(g, it, own);
          if (it.kind === 'cos' && st === 'shop') {
            L.tag = this.pv.add({ ids: ['tokoya_tag'], rect: { x: 0, y: 0, w: 0, h: 0 }, clip: this.lineEl, z: 11, spin: 0, ang: 0.2, up: 0.05, tag: 'page' });
            L.price = el('b', 'kb-price', esc(yen(it.c.price)));
            this.pricesEl.appendChild(L.price);
            L.tph = 0; L.tom = 0;
          }
          this.line.items.push(L);
          p += C.w + 8;
        }
        p += 10;
      }
      this.line.total = p;
      this.line.off = this.line.goal = 0; this.line.vel = 0;
      // start where the piece you're wearing hangs
      const worn = this.line.items.find((L) => (look[L.it.key] ?? null) === L.it.value && L.it.kind !== 'none');
      if (lineAt) Object.assign(this.line, lineAt);
      else if (worn) this.line.off = this.line.goal = this.lineClamp(worn.p - this.band.w / 2);
    }
    // the wig stand
    this.headsEl.innerHTML = '';
    this.wig.items = [];
    if (disp === 'wig') {
      for (const s of cardSecs) for (const it of s.items) {
        const b = el('button', 'kb-head');
        b.dataset.uid = it.uid; b.setAttribute('role', 'option');
        this.headsEl.appendChild(b);
        const H = { it, el: b, sec: cardSecs.length > 1 ? s.title : '', turn: 0, slot: this.pv.add({ item: it, el: b, z: 10, spin: 0, over: BUST, crop: 'bust', hide: true, tag: 'page' }) };
        this.wig.items.push(H);
      }
      const i = Math.max(0, this.wig.items.findIndex((H) => (look[H.it.key] ?? null) === H.it.value));
      this.wig.spin = this.wig.goal = i; this.wig.vel = 0;
      if (wigAt) Object.assign(this.wig, wigAt);
    }
    // the dye trolley
    this.bottlesEl.innerHTML = '';
    this.bottles = chipItems.map((it) => {
      const b = el('button', 'kb-bottle');
      b.dataset.uid = it.uid; b.setAttribute('role', 'option');
      b.innerHTML = '<i class="kb-ring"></i>';
      this.bottlesEl.appendChild(b);
      const tint = it.col == null ? 0xd8cfc0 : it.col;
      return { it, el: b, tint, wob: 0, tipT: 9, slot: this.pv.add({ ids: ['tokoya_dye'], tint: { liquid: tint }, el: b, z: 12, spin: 0, ang: 0.5, up: 0.15, floor: 0.02, tag: 'page' }) };
    });
    for (const L of this.line.items) { const k = keep.get(L.it.uid); if (k) { Object.assign(L, { th: k.th, om: k.om, shake: k.shake }); if (L.tag) { L.tph = k.tph || 0; L.tom = k.tom || 0; } L.slot.ang = k.ang; } }
    for (const b of this.bottles) { const k = keep.get(b.it.uid); if (k) Object.assign(b, k); }
    for (const H of this.wig.items) { const k = keep.get(H.it.uid); if (k) H.turn = k.turn; }
    // the Stand's hand keeps hold of what it took
    const F = this.fly;
    if (F) { F.L = this.line.items.find((c) => c.it.uid === F.it.uid) || null; F.H = this.wig.items.find((h) => h.it.uid === F.it.uid) || null; if (F.took && !F.landed) { if (F.L) F.L.grabbed = true; if (F.H) F.H.taken = true; } }
    if (focusUid && !document.activeElement?.isConnected) this.elOf(focusUid)?.focus({ preventScroll: true });
    if (this.hoverEl && !this.hoverEl.isConnected) this.hoverEl = this.room.root.querySelector(`[data-uid="${CSS.escape(this.hoverEl.dataset.uid || '')}"]`);
    this.layout();
    this.room.stage?.layout(this.rect);
    this.mark();
  }

  /** The cards' rims (worn brass, yours jade, for sale red, locked steel, free navy) and the try-on marks. */
  mark() {
    const r = this.room, look = r.saved, shown = r.shown, own = r.owned, g = r.game;
    const lab = (it, worn, trying, st) => `${it.name}${worn ? ', wearing' : trying ? ', trying on' : st === 'locked' ? ', not yours yet' : st === 'shop' ? `, ${yen(it.c.price)}` : ''}`;
    for (const L of this.line.items) {
      const it = L.it, worn = (look[it.key] ?? null) === it.value, trying = !worn && (shown[it.key] ?? null) === it.value, st = status(g, it, own);
      const state = worn ? 'worn' : it.kind === 'cos' ? st : 'free';
      if (L.state !== state) { L.state = state; const C = card(L.shape, state); L.art.style.backgroundImage = `url(${C.url})`; }
      L.slot.locked = st === 'locked';
      L.el.classList.toggle('worn', worn); L.el.classList.toggle('trying', trying); L.el.classList.toggle('sel', r.sel === it.uid);
      L.el.classList.toggle('locked', st === 'locked');
      L.el.setAttribute('aria-selected', String(worn));
      L.el.setAttribute('aria-label', lab(it, worn, trying, st));
    }
    for (const H of this.wig.items) {
      const it = H.it, worn = (look[it.key] ?? null) === it.value, trying = !worn && (shown[it.key] ?? null) === it.value;
      H.el.classList.toggle('worn', worn); H.el.classList.toggle('trying', trying); H.el.classList.toggle('sel', r.sel === it.uid);
      H.el.setAttribute('aria-selected', String(worn));
      H.el.setAttribute('aria-label', `${H.sec ? H.sec + ': ' : ''}${lab(it, worn, trying, 'owned')}`);
    }
    for (const b of this.bottles) {
      const it = b.it, worn = (look[it.key] ?? null) === it.value, trying = !worn && (shown[it.key] ?? null) === it.value;
      b.el.classList.toggle('worn', worn); b.el.classList.toggle('trying', trying);
      b.el.setAttribute('aria-selected', String(worn));
      b.el.setAttribute('aria-label', lab(it, worn, trying, 'owned'));
    }
  }

  /** The piece in hand changed: the bell's label (what a slap would do) and the floating name. */
  renderSel() {
    const r = this.room, it = r.sel ? r.items?.get(r.sel) : null, g = r.game;
    let lab = 'Ring the bell';
    if (it?.c && status(g, it, r.owned) === 'shop') lab = r.confirm ? `Ring again to pay ${yen(it.c.price)} for ${it.name}` : `Ring the bell: buy ${it.name}, ${yen(it.c.price)}`;
    this.bellEl.setAttribute('aria-label', lab);
    this.bellEl.classList.toggle('armed', !!r.confirm);
    this.mark();
  }

  markSeen(id) {
    for (const L of this.line.items) if (L.it.value === id) L.el.querySelector('.kb-new')?.classList.add('gone');
    this.renderTabs();
  }

  tabChanged() {
    const c = this.cats.find((x) => x.t.id === this.room.tab);
    if (c) this.hop(c);
    this.catNameEl.textContent = TAB_BY_ID[this.room.tab]?.name || '';
    this.pop(this.catNameEl);
  }

  // ------------------------------------------------------------------------------------------ the line
  lineClamp(v) { return clamp(v, 0, Math.max(0, this.line.total - this.band.w + 4)); }
  /** The rope's height (texels from the band's top) at x across it: a sag, and the yank's wobble. */
  ropeY(x) {
    const t = clamp(x / Math.max(1, this.band.w), 0, 1), L = this.line;
    return 9 + 7 * (1 - (2 * t - 1) ** 2) + clamp(L.vel * 0.006, -5, 5) * Math.sin(Math.PI * t) * Math.cos(this.t * 9);
  }
  stepLine(dt) {
    const L = this.line, u = this.u, items = L.items;
    if (!items.length) return;
    // the yank: the line follows its goal on a spring (it overshoots a little), the cards feel its acceleration
    const k = 60, c = 11;
    const v0 = L.vel;
    L.vel += ((L.goal - L.off) * k - L.vel * c) * dt;
    L.off += L.vel * dt;
    L.acc = (L.vel - v0) / Math.max(1e-3, dt);
    if (Math.abs(L.vel) > 0.5 || this.ropeDirty) this.drawRope();
    const bx = this.band.x, by = this.band.y;
    for (const C of items) {
      C.om += (-C.th * 46 - C.om * 3.2 - L.acc * 0.0022 + C.shake * Math.sin(this.t * 40) * 30) * dt;
      C.th = clamp(C.th + C.om * dt, -0.9, 0.9);
      C.shake = Math.max(0, C.shake - dt * 2.5);
      const x = C.p - L.off, vis = x > -C.w && x < this.band.w + C.w;
      C.el.style.visibility = vis ? '' : 'hidden';
      C.slot.hide = !vis || C.grabbed;
      if (C.tag) C.tag.hide = !vis;
      if (C.price) C.price.style.visibility = vis ? '' : 'hidden';
      if (!vis) continue;
      const py = this.ropeY(x) - 2;
      C.el.style.transform = `translate(${Math.round((x - C.w / 2) * u)}px, ${Math.round(py * u)}px) rotate(${C.th.toFixed(3)}rad)`;
      // the piece in the card's box, turned with the card
      const [fx, fy, fw, fh] = C.box, lx = (fx + fw / 2 - 0.5) * C.w, ly = (fy + fh / 2) * C.h;
      const cs = Math.cos(C.th), sn = Math.sin(C.th);
      const cx = (bx + x + lx * cs - ly * sn) * u, cy = (by + py + lx * sn + ly * cs) * u;
      const w = fw * C.w * u, h = fh * C.h * u, R = C.slot.rect;
      R.x = cx - w / 2; R.y = cy - h / 2; R.w = w; R.h = h;
      C.slot.roll = C.th; C.slot.zoom = C.z0 * (C.el.classList.contains('trying') ? 1.08 : 1);
      C.slot.spin = C.el === this.hoverEl ? 1.9 : 0.5;
      C.rc = { x: R.x, y: R.y, w, h };
      if (C.tag) {
        // the tin tag on its string off the card's bottom corner, swinging a beat behind the card
        C.tom += (-(C.tph - C.th * 0.6) * 30 - C.tom * 2.4 - L.acc * 0.003) * dt;
        C.tph = clamp(C.tph + C.tom * dt, -1.1, 1.1);
        const ax = -C.w * 0.3, ay = C.h - 6, px = bx + x + ax * cs - ay * sn, py2 = by + py + ax * sn + ay * cs;
        const a = C.th + C.tph, ts = 16, tcx = px - Math.sin(a) * ts * 0.55, tcy = py2 + Math.cos(a) * ts * 0.55;
        const TR = C.tag.rect; TR.x = (tcx - ts / 2) * u; TR.y = (tcy - ts / 2) * u; TR.w = ts * u; TR.h = ts * u;
        C.tag.roll = a;
        C.price.style.transform = `translate(${Math.round((tcx + 8) * u)}px, ${Math.round((tcy - 4) * u)}px)`;
      }
    }
    for (const S of L.secs) {
      const x = S.p - L.off;
      S.el.style.visibility = x > -40 && x < this.band.w - 10 ? '' : 'hidden';
      S.el.style.transform = `translate(${Math.round((this.band.x + Math.max(0, x)) * u)}px, ${Math.round((this.band.y + 1) * u)}px)`;
    }
  }
  drawRope() {
    this.ropeDirty = false;
    const g = this.ropeEl.getContext('2d'), w = this.ropeEl.width;
    g.clearRect(0, 0, w, this.ropeEl.height);
    const pts = [];
    for (let x = 0; x <= w; x += 4) pts.push([x, this.ropeY(x)]);
    rope(g, pts);
  }
  /** Bring a card into view (keyboard, the pad). */
  revealCard(C) {
    const x = C.p - this.line.goal;
    if (x < 30) this.line.goal = this.lineClamp(C.p - 30);
    else if (x > this.band.w - 30) this.line.goal = this.lineClamp(C.p - this.band.w + 30);
  }

  // ------------------------------------------------------------------------------------------ the wig turntable
  /** Turn the turntable and stand the busts on its sockets: the spin is in sockets (0 = the first bust in front). With
   *  more busts than sockets the ones round the back are swapped as they pass out of sight, so it turns for ever. */
  stepWig(dt) {
    const W = this.wig, n = W.items.length, G = this.wigBox, u = this.u, D = this.disc;
    if (!n || !G) return;
    const span = Math.max(n, TT.pegs);
    // fling it and it carries on, slows, then springs to the nearest bust (overshoots a little, settles)
    if (W.goal != null) {
      W.vel += ((W.goal - W.spin) * 90 - W.vel * 8.5) * dt;
      if (Math.abs(W.goal - W.spin) < 0.002 && Math.abs(W.vel) < 0.02) { W.spin = W.goal; W.vel = 0; }
    } else if (!W.drag) {
      W.vel *= Math.exp(-dt * 1.7);
      if (Math.abs(W.vel) < 1.5) W.goal = this.nearestBust(W.spin + W.vel * 0.12);
    }
    W.spin += W.vel * dt;
    D.ang = -W.spin * STEP;
    // where each bust stands: d sockets from the front; past the sides they shrink away round the back
    const pts = [], vis = [];
    for (let i = 0; i < n; i++) {
      const H = W.items[i], d = (H.d = wrapTo(i - W.spin, span));
      if (Math.abs(d) > 2.45) { H.el.style.visibility = 'hidden'; H.slot.hide = true; continue; }
      const phi = d * STEP - D.ang;
      pts.push([Math.sin(phi) * TT.r, TT.top, Math.cos(phi) * TT.r]); vis.push(H);
    }
    for (const a of [0, Math.PI / 2, -Math.PI / 2]) pts.push([Math.sin(a - D.ang) * TT.r, TT.top, Math.cos(a - D.ang) * TT.r]);
    const Q = this.pv.project(D, pts);
    if (!Q) { for (const H of vis) { H.el.style.visibility = 'hidden'; H.slot.hide = true; } return; }
    const [front, right, leftP] = Q.slice(-3), ox = G.x * u, oy = G.y * u;
    W.pxPerPeg = Math.max(20, ((right.x - leftP.x) / 2) * STEP);
    vis.forEach((H, j) => {
      const q = Q[j], ad = Math.abs(H.d), k = front.d / q.d, away = ad < 2 ? 1 : Math.max(0, 1 - (ad - 2) / 0.45);
      const sz = Math.round(G.S * u * k * (0.25 + 0.75 * away));
      const hide = away <= 0.05;
      H.el.style.visibility = hide ? 'hidden' : '';
      H.slot.hide = hide || !!H.taken;
      Object.assign(H.el.style, { transform: `translate(${Math.round(q.x - sz / 2 - ox)}px, ${Math.round(q.y - sz * 0.95 - oy)}px)`, width: `${sz}px`, height: `${sz}px`, zIndex: String(Math.round(30 - ad * 6)) });
      // each faces out from the middle, a little toward you; point at one and it turns round for you
      const hov = H.el === this.hoverEl;
      H.turn = hov ? H.turn + dt * 1.8 : H.turn + (Math.round(H.turn / (Math.PI * 2)) * Math.PI * 2 - H.turn) * Math.min(1, dt * 5);
      H.slot.ang = 0.3 + H.d * STEP * 0.8 + H.turn;
      H.slot.z = 11 - ad * 0.4;
      H.slot.zoom = H.el.classList.contains('trying') ? 1.06 : 1;
    });
    this.pv.sorted = false;
  }
  /** The socket nearest g that has a bust on it. */
  nearestBust(g) {
    const n = this.wig.items.length, span = Math.max(n, TT.pegs), r = Math.round(g);
    if (n >= span) return r;
    let best = r, bd = 1e9;
    for (let i = 0; i < n; i++) { const d = wrapTo(i - g, span), dd = Math.abs(d); if (dd < bd) { bd = dd; best = g + d; } }
    return Math.round(best);
  }
  /** Turn the stand so a bust is in front. */
  revealHead(H) {
    const W = this.wig, n = W.items.length, i = W.items.indexOf(H), from = W.goal ?? W.spin;
    if (i < 0) return;
    W.goal = Math.round(from + wrapTo(i - from, Math.max(n, TT.pegs)));
  }

  // ------------------------------------------------------------------------------------------ the dye trolley
  layoutBottles() {
    const u = this.u, T = this.trol;
    if (!T || !this.bottles.length) return;
    const shelves = this.trolShelves || [];
    this.bottles.forEach((b, i) => {
      const tier = Math.floor(i / 3), col = i % 3, sy = shelves[tier] ?? (8 + (tier + 1) * T.tierH);
      const h = Math.round(Math.min(40, T.tierH - 8)), w = T.bw;
      b.base = { x: 7 + col * T.bw, y: sy - h, w, h };
      Object.assign(b.el.style, { left: `${Math.round(b.base.x * u)}px`, top: `${Math.round(b.base.y * u)}px`, width: `${w * u}px`, height: `${h * u}px` });
    });
  }
  stepBottles(dt) {
    for (const b of this.bottles) {
      b.wob = Math.max(0, b.wob - dt * 1.6);
      b.tipT += dt;
      const t = b.tipT;
      // tip toward you and glug, then back up with a wobble
      const tip = t < 0.22 ? (t / 0.22) * 1.25 : t < 0.8 ? 1.25 + Math.sin((t - 0.22) * 30) * 0.05 : t < 1.05 ? 1.25 * (1 - (t - 0.8) / 0.25) : 0;
      const wob = (b.wob + (t > 1.05 && t < 1.6 ? 0.5 * (1.6 - t) : 0)) * Math.sin(this.t * 22) * 0.22;
      b.slot.tip = tip + wob;
      b.slot.dy = b.el.classList.contains('worn') ? -2 * this.u : 0;
      if (t > 0.25 && t < 0.8 && (b.glug = (b.glug || 0) + dt) > 0.07) { b.glug = 0; this.dropFrom(b); }
    }
  }
  dropFrom(b) {
    const r = b.el.getBoundingClientRect(), u = this.u;
    const x = r.left - r.width * 0.15, y = r.top + r.height * 0.35;
    const e = el('i', 'kb-drop');
    e.style.backgroundImage = `url(${drop(b.tint)})`;
    this.fxEl.appendChild(e);
    this.fx.push({ e, x, y, vx: -40 * u - Math.random() * 20 * u, vy: -10 * u, g: 260 * u, t: 0, life: 0.7, kind: 'drop' });
  }

  // ------------------------------------------------------------------------------------------ the shelf
  hop(c) {
    c.hopT = 0;
    for (const o of this.cats) if (o !== c) o.duckT = 0;
  }
  stepCats(dt) {
    const u = this.u;
    for (const c of this.cats) {
      const on = c.t.id === this.room.tab, s = c.slot;
      c.jig = Math.max(0, c.jig - dt * 2.6);
      c.hopT += dt; c.duckT += dt;
      c.k += ((on ? 1 : 0) - c.k) * Math.min(1, dt * 10);
      let dy = -c.k * 4 * u, sx = 1, sy = 1;
      if (c.hopT < 0.55) {
        const t = c.hopT;
        if (t < 0.07) { sx = 1 + t / 0.07 * 0.25; sy = 1 - t / 0.07 * 0.3; }
        else if (t < 0.42) { const q = (t - 0.07) / 0.35; dy -= Math.sin(q * Math.PI) * 16 * u; sx = 1 - 0.12 * Math.sin(q * Math.PI); sy = 1 + 0.22 * Math.sin(q * Math.PI); }
        else { const q = (t - 0.42) / 0.13; sx = 1 + 0.2 * Math.sin(q * Math.PI); sy = 1 - 0.22 * Math.sin(q * Math.PI); }
      } else if (c.duckT < 0.4) { const q = c.duckT / 0.4; dy += Math.sin(q * Math.PI) * 4 * u; sy = 1 - 0.14 * Math.sin(q * Math.PI); sx = 1 + 0.06 * Math.sin(q * Math.PI); }
      s.zoom = 1.18 + c.k * 0.2;
      s.dy = dy - ((s.zoom - 1) * this.ch * u) / 2; s.sx = sx; s.sy = sy;
      s.roll = Math.sin(this.t * 26) * 0.2 * c.jig;
      // the chosen one turns; the rest sway back to rest
      const rest = (CAT[c.t.id].turn ?? 0.45) + Math.sin(this.t * 0.7 + c.i) * 0.18;
      if (on) s.ang += dt * 1.1;
      else s.ang += ((((rest - s.ang) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 3);
    }
  }
  placeCatName() {
    const c = this.cats.find((x) => x.t.id === this.room.tab), u = this.u, S = this.shelf;
    if (!c || !S) return;
    const w = this.catNameEl.offsetWidth, cx = Math.max((S.x + 6 + c.i * this.cw + this.cw / 2 - 1) * u, 74 * u + w / 2);
    this.catNameEl.style.transform = `translate(${Math.round(cx - w / 2)}px, ${Math.round((S.y - 30) * u)}px)`;
  }

  // ------------------------------------------------------------------------------------------ the bell, the till
  /** Slap the bell: 'ding' (it bounces), 'pay' (it bounces, coins hop into the purse) or 'thunk' (short: it shakes). */
  ring(kind = 'ding') {
    this.bell.t = 0; this.bell.kind = kind;
    if (kind === 'pay') {
      const b = this.bellEl.getBoundingClientRect(), p = this.purseEl.getBoundingClientRect(), u = this.u;
      for (let i = 0; i < 6; i++) {
        const e = pkEl('coin100', { scale: u, play: true, fps: 14 });
        e.classList.add('kb-coin');
        this.fxEl.appendChild(e);
        const x0 = b.left + b.width / 2 - 11 * u, y0 = b.top + b.height * 0.2, x1 = p.left + p.width / 2 - 11 * u, y1 = p.top + p.height * 0.3, T = 0.55;
        this.fx.push({ e, x: x0, y: y0, x0, y0, x1, y1, t: -i * 0.07, life: T, kind: 'coin', hop: (40 + Math.random() * 20) * u });
      }
    }
  }
  stepBell(dt) {
    const B = this.bell, s = B.slot, t = (B.t += dt), u = this.u;
    s.sx = 1; s.sy = 1; s.dy = 0; s.dx = 0; s.roll = 0;
    if (t < 0.5) {
      if (B.kind === 'thunk') s.dx = Math.sin(t * 60) * (0.5 - t) * 6 * u;
      else { const q = t / 0.5; s.sy = 1 - 0.25 * Math.sin(Math.min(1, q * 4) * Math.PI) * (q < 0.25 ? 1 : 0) + 0.1 * Math.sin(q * Math.PI * 3) * (1 - q); s.sx = 2 - s.sy; s.dy = -Math.max(0, Math.sin((q - 0.15) * Math.PI * 1.4)) * 6 * u * (q > 0.15 ? 1 : 0); }
    }
    s.ang = 0.6 + Math.sin(this.t * 0.6) * 0.15;
  }

  // ------------------------------------------------------------------------------------------ the Stand's hand
  /** A piece was picked: the Stand's hand snatches it and flings it on you; colours tip their bottle; locked: a shake. */
  picked(it, st) {
    const L = this.line.items.find((c) => c.it === it), H = this.wig.items.find((h) => h.it === it), b = this.bottles.find((x) => x.it === it);
    if (b) { b.tipT = 0; b.glug = 0; return; }
    if (st === 'locked') { if (L) L.shake = 1; if (H) { this.wig.vel += 3; } return; }
    const from = L ? L.rc : H ? rectOf(H.el) : null;
    if (!from || !from.w) return;
    const stg = this.room.stage, P = stg?.bodyPoints?.();
    const part = PART[this.room.tab] || 'chest';
    const to = P ? stg.toScreen(P[part] || P.chest) : { x: innerWidth / 2, y: innerHeight / 2 };
    let start = { x: innerWidth + 30, y: innerHeight * 0.45 };
    const hb = stg?.stand?.h?.b?.handR;
    if (hb && stg.stand.fade > 0.5) { const s = stg.toScreen(hb.getWorldPosition(new hb.position.constructor())); if (!s.behind && s.x > 0 && s.x < innerWidth && s.y > 0 && s.y < innerHeight) start = { x: s.x, y: s.y }; }
    if (this.fly) this.endFly();
    const carry = this.pv.add({ item: it, rect: { ...from }, z: 60, spin: 5, hide: true, tag: 'fly' });
    this.fly = { it, L, H, t: 0, start, grab: { x: from.x + from.w / 2, y: from.y + from.h / 2 }, to, from, carry };
    this.handEl.classList.add('on');
  }
  stepFly(dt) {
    const F = this.fly;
    if (!F) return;
    F.t += dt;
    const t = F.t, u = this.u;
    let hx, hy, fist = false;
    const lerp = (a, b, k) => a + (b - a) * k, ease = (k) => 1 - (1 - k) ** 3;
    if (t < 0.18) { const k = ease(t / 0.18); hx = lerp(F.start.x, F.grab.x, k); hy = lerp(F.start.y, F.grab.y, k); }
    else if (t < 0.26) { hx = F.grab.x; hy = F.grab.y; fist = t > 0.21; if (fist && !F.took) { F.took = true; if (F.L) F.L.grabbed = true; if (F.H) F.H.taken = true; F.carry.hide = false; this.room.sfx?.('drHover', 0.5); } }
    else if (t < 0.62) {
      const k = ease((t - 0.26) / 0.36), cx = (F.grab.x + F.to.x) / 2, cy = Math.min(F.grab.y, F.to.y) - 80 * u / 2;
      hx = (1 - k) ** 2 * F.grab.x + 2 * (1 - k) * k * cx + k * k * F.to.x; hy = (1 - k) ** 2 * F.grab.y + 2 * (1 - k) * k * cy + k * k * F.to.y; fist = true;
    } else if (t < 0.84) {
      if (!F.landed) { F.landed = true; F.carry.hide = true; this.puff(F.to.x, F.to.y, 1.6); }
      const k = ease((t - 0.62) / 0.22); hx = lerp(F.to.x, F.start.x, k); hy = lerp(F.to.y, F.start.y, k);
    } else { this.endFly(); return; }
    if (F.carry && !F.carry.hide) { const s = Math.max(0.45, 1 - Math.max(0, t - 0.26) * 1.2); const R = F.carry.rect; R.w = F.from.w * s; R.h = F.from.h * s; R.x = hx - R.w / 2; R.y = hy - R.h / 2 + 6 * u; }
    // the arm from where it came in, the glove at its end
    const dx = hx - F.start.x, dy = hy - F.start.y, len = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
    Object.assign(this.armEl.style, { transform: `translate(${Math.round(F.start.x)}px, ${Math.round(F.start.y - 7 * u)}px) rotate(${ang.toFixed(3)}rad)`, width: `${Math.round(len)}px` });
    this.gloveEl.classList.toggle('fist', fist);
    this.gloveEl.style.transform = `translate(${Math.round(hx - 11 * u)}px, ${Math.round(hy - 7 * u)}px) rotate(${(ang + Math.PI).toFixed(3)}rad)`;
  }
  endFly() {
    const F = this.fly;
    if (!F) return;
    this.pv.remove(F.carry);
    if (F.L) F.L.grabbed = false;
    if (F.H) F.H.taken = false;
    this.fly = null;
    this.handEl.classList.remove('on');
  }

  // ------------------------------------------------------------------------------------------ fx
  /** The puff burst where a piece lands (k: its size, kept to whole multiples so it stays on the pixel grid): one big
   *  burst and two little ones thrown up off it a beat later. */
  puff(x, y, k = 1) {
    const u = this.u, s = Math.max(1, Math.round(k * 1.25));
    const burst = (cx, cy, sc, delay, life, vx = 0, vy = 0) => {
      const e = el('i', 'kb-puff');
      e.style.setProperty('--s', String(sc));
      this.fxEl.appendChild(e);
      this.fx.push({ e, x: cx - 16 * u * sc, y: cy - 16 * u * sc, vx, vy, t: -delay, life, kind: 'puff' });
    };
    burst(x, y, s, 0, 0.5);
    for (const side of [-1, 1]) { const a = -Math.PI / 2 + side * (0.7 + Math.random() * 0.3); burst(x + Math.cos(a) * 14 * u * s, y + Math.sin(a) * 10 * u * s, Math.max(1, s - 1), 0.08 + Math.random() * 0.05, 0.4, Math.cos(a) * 50 * u, Math.sin(a) * 40 * u); }
  }
  stepFx(dt) {
    for (const f of this.fx) {
      f.t += dt;
      if (f.t < 0) { f.e.style.visibility = 'hidden'; continue; }
      f.e.style.visibility = '';
      if (f.kind === 'coin') {
        const k = Math.min(1, f.t / f.life), x = f.x0 + (f.x1 - f.x0) * k, y = f.y0 + (f.y1 - f.y0) * k - Math.sin(k * Math.PI) * f.hop;
        f.e.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
        if (k >= 1 && !f.done) { f.done = true; this.pop(this.purseEl); }
      } else {
        f.vy += (f.g || 0) * dt; f.vx *= Math.exp(-dt * (f.kind === 'puff' ? 5 : 0.5)); f.vy *= f.kind === 'puff' ? Math.exp(-dt * 5) : 1;
        f.x += f.vx * dt; f.y += f.vy * dt;
        f.e.style.transform = `translate(${Math.round(f.x)}px, ${Math.round(f.y)}px)`;
        if (f.kind === 'puff') f.e.style.setProperty('--f', String(Math.min(PUFF_FRAMES - 1, Math.floor((f.t / f.life) * PUFF_FRAMES))));
      }
    }
    this.fx = this.fx.filter((f) => { if (f.t < f.life) return true; f.e.remove(); return false; });
  }
  pop(e) { e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); }

  // ------------------------------------------------------------------------------------------ per frame
  frame(dt) {
    this.t += dt;
    const u = this.u, r = this.room;
    if (this.display === 'line') this.stepLine(dt);
    if (this.display === 'wig') this.stepWig(dt);
    this.stepBottles(dt);
    this.stepCats(dt);
    this.stepBell(dt);
    // the sign swings on its cord; leaving flips it to CLOSED
    const S = this.sign;
    S.om += (-S.sw * 30 - S.om * 2.2) * dt; S.sw += S.om * dt;
    S.flip += (S.goal - S.flip) * Math.min(1, dt * 12);
    S.slot.roll = S.sw * 0.6; S.slot.ang = S.flip + Math.sin(this.t * 0.9) * 0.06;
    // the steamer's needle eases to the count
    this.steam.k += (this.steam.goal - this.steam.k) * Math.min(1, dt * 3);
    this.steam.slot.needle = this.steam.k + Math.sin(this.t * 7) * 0.006;
    this.steam.slot.ang = -0.5 + Math.sin(this.t * 0.5) * 0.08;
    this.tape.slot.ang = -0.35 + Math.sin(this.t * 0.8) * 0.12;
    // the tape's hook slides to the mark of the shot you're in
    const z = MARK_OF[r.stage?.focus] || 'full';
    if (z !== this.zShown) { this.zShown = z; for (const b of this.marksEl.querySelectorAll('[data-zoom]')) b.classList.toggle('on', b.dataset.zoom === z); }
    const mb = this.marksEl.querySelector(`[data-zoom="${z}"]`);
    if (mb && u) {
      const y = parseFloat(mb.style.top) + mb.offsetHeight / 2 - 4 * u;
      this.hook = this.hook == null ? y : this.hook + (y - this.hook) * Math.min(1, dt * 14);
      this.hookEl.style.transform = `translate(${Math.round((this.tapeR.x + 11) * u)}px, ${Math.round(this.hook)}px)`;
    }
    this.stepFly(dt);
    this.stepFx(dt);
    this.placeLabel();
    if (r.ready && !r.stage?.noRender) this.pv.frame(dt);
  }

  // ------------------------------------------------------------------------------------------ the floating name
  placeLabel() {
    const e = this.hoverEl || (document.activeElement?.closest?.('.kb-card, .kb-head, .kb-bottle, .kb-cat') || null);
    const it = e?.dataset.uid ? this.room.items?.get(e.dataset.uid) : null, c = e?.dataset.tab ? TAB_BY_ID[e.dataset.tab] : null;
    if (!it && !c) { if (this.labelOn) { this.labelOn = false; this.labelEl.classList.remove('on'); } return; }
    const r = this.room, key = (it?.uid || c?.id) + '|' + r.sel + '|' + r.confirm + '|' + (it ? r.saved[it.key] : '');
    if (key !== this.labelKey) {
      this.labelKey = key;
      let name = '', sub = '';
      if (c) { name = c.name; const C = counts(r.game, r.owned)[c.id]; sub = C ? `${C.own} of ${C.total} collected` : 'Free to change'; }
      else {
        const H = this.wig.items.find((h) => h.it === it), st = status(r.game, it, r.owned), worn = (r.saved[it.key] ?? null) === it.value;
        name = it.name;
        sub = worn ? 'Wearing' : st === 'shop' ? `${yen(it.c.price)} · ring the bell` : st === 'locked' ? shortHow(r.game, it.c) : it.kind === 'cos' ? (r.isNew(it.value) ? 'New · yours' : 'Yours') : H?.sec || (it.kind === 'swatch' ? 'Colour' : '');
      }
      this.labelEl.querySelector('b').textContent = name;
      this.labelEl.querySelector('span').textContent = sub;
    }
    if (!this.labelOn) { this.labelOn = true; this.labelEl.classList.add('on'); }
    const q = e.getBoundingClientRect(), w = this.labelEl.offsetWidth, h = this.labelEl.offsetHeight, u = this.u;
    let x = q.left + q.width / 2 - w / 2, y;
    if (e.classList.contains('kb-cat')) y = q.top - h - 22 * u;
    else if (e.classList.contains('kb-bottle')) { x = q.left - w - 4 * u; y = q.top + q.height / 2 - h / 2; }
    else if (e.classList.contains('kb-head')) y = q.top + q.height * 0.1 - h;
    else y = Math.max(q.bottom + 2 * u, (this.band.y + this.band.h) * u - 2 * u);
    x = clamp(x, 4 * u, innerWidth - w - 4 * u); y = clamp(y, 4 * u, innerHeight - h - 4 * u);
    this.labelEl.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  /** Rects Haiko's floating lines keep clear of (CSS px). */
  keepOut() {
    const u = this.u, out = [];
    const add = (e) => { if (!e) return; const q = e.getBoundingClientRect(); if (q.width > 0 && q.height > 0) out.push(q); };
    add(this.room.hintEl?.classList.contains('done') ? null : this.room.hintEl);
    if (this.labelOn) add(this.labelEl);
    if (this.band.h) out.push({ left: this.band.x * u, top: 0, right: (this.band.x + this.band.w) * u, bottom: (this.band.y + this.band.h) * u, width: this.band.w * u, height: this.band.h * u });
    if (this.display === 'wig' && this.wigBox) add(this.wigEl);
    add(this.catNameEl);
    return out;
  }

  // ------------------------------------------------------------------------------------------ input
  bind() {
    const r = this.room, host = this.host;
    host.addEventListener('click', (e) => {
      if (this.dragged) { this.dragged = false; return; }
      const tab = e.target.closest('[data-tab]');
      if (tab) { r.setTab(tab.dataset.tab); return; }
      const z = e.target.closest('[data-zoom]');
      if (z) { r.stage?.zoomTo(z.dataset.zoom); r.sfx('uiClick', 0.4); r.hintDone(); return; }
      const a = e.target.closest('[data-act]');
      if (a) {
        if (a.dataset.act === 'close') this.leave();
        else if (a.dataset.act === 'bell') r.bell();
        return;
      }
      const it = e.target.closest('[data-uid]');
      if (it) r.choose(r.items?.get(it.dataset.uid));
    });
    host.addEventListener('pointerover', (e) => {
      if (e.pointerType === 'touch') return;
      const t = e.target.closest('.kb-card, .kb-head, .kb-bottle, .kb-cat, .kb-sign, .kb-bell');
      if (t === this.hoverEl) return;
      this.hoverEl = t;
      if (!t) { r.preview(null); return; }
      if (t.classList.contains('kb-cat')) { const c = this.cats.find((x) => x.el === t); if (c) { c.jig = 1; r.sfx('uiHover', 0.25); } r.preview(null); return; }
      if (t.classList.contains('kb-sign')) { this.sign.om += 2.4; this.leaveEl.classList.add('on'); return; }
      if (t.classList.contains('kb-bell')) return;
      const b = this.bottles.find((x) => x.el === t);
      if (b) b.wob = 1;
      const L = this.line.items.find((x) => x.el === t);
      if (L) L.om += 2.2;
      r.preview(r.items?.get(t.dataset.uid));
    });
    host.addEventListener('pointerout', (e) => {
      const t = e.target.closest('.kb-card, .kb-head, .kb-bottle, .kb-cat, .kb-sign, .kb-bell');
      if (!t || t.contains(e.relatedTarget)) return;
      if (t === this.hoverEl) { this.hoverEl = null; if (!t.classList.contains('kb-cat')) r.preview(null); }
      if (t.classList.contains('kb-sign')) this.leaveEl.classList.remove('on');
    });
    host.addEventListener('focusin', (e) => {
      const t = e.target.closest('[data-uid]');
      if (!t || !t.matches(':focus-visible')) return;
      r.preview(r.items?.get(t.dataset.uid));
    });
    // the line: scroll or drag yanks it along; the wig stand: scroll or drag spins it
    const wheel = (e) => {
      e.preventDefault();
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (this.display === 'line') this.line.goal = this.lineClamp(this.line.goal + d * 0.35);
      else { this.wig.goal = null; this.wig.vel = clamp(this.wig.vel + d * 0.016, -14, 14); }
      r.hintDone();
    };
    this.lineEl.addEventListener('wheel', wheel, { passive: false });
    this.wigEl.addEventListener('wheel', wheel, { passive: false });
    let drag = null;
    const down = (e) => { drag = { x: e.clientX, x0: e.clientX, id: e.pointerId, moved: 0, goal0: this.line.goal, t: e.timeStamp }; this.dragged = false; };
    const move = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x;
      drag.moved = Math.max(drag.moved, Math.abs(e.clientX - drag.x0));
      if (drag.moved > 6) {
        if (!this.dragged) { this.dragged = true; e.currentTarget.setPointerCapture?.(e.pointerId); }
        if (this.display === 'line') this.line.goal = this.lineClamp(drag.goal0 - (e.clientX - drag.x0) / this.u);
        else {
          const W = this.wig, ds = -dx / W.pxPerPeg, t = Math.max(4, e.timeStamp - drag.t) / 1000;
          W.drag = true; W.goal = null; W.spin += ds; W.vel = clamp(W.vel * 0.4 + (ds / t) * 0.6, -14, 14);
        }
      }
      drag.x = e.clientX; drag.t = e.timeStamp;
    };
    const up = (e) => {
      if (drag && this.wig.drag && e.timeStamp - drag.t > 90) this.wig.vel *= 0.2; // (held still before letting go: no fling)
      drag = null; this.wig.drag = false; setTimeout(() => { this.dragged = false; }, 0);
    };
    for (const t of [this.lineEl, this.wigEl]) { t.addEventListener('pointerdown', down); t.addEventListener('pointermove', move); t.addEventListener('pointerup', up); t.addEventListener('pointercancel', up); }
  }

  /** Flip the sign to CLOSED and go. */
  leave() {
    if (this.leaving) return;
    this.leaving = true;
    this.sign.goal = Math.PI; this.sign.om += 3;
    this.room.sfx('uiClick', 0.6);
    setTimeout(() => this.room.close(), 380);
  }

  /** Every focusable piece, by group: the pieces (line or stand), the colours, the categories. */
  groups() {
    const g = [];
    if (this.display === 'line') g.push(this.line.items.map((c) => c.el));
    if (this.display === 'wig') g.push(this.wig.items.map((h) => h.el));
    if (this.bottles.length) g.push(this.bottles.map((b) => b.el));
    g.push(this.cats.map((c) => c.el));
    return g;
  }
  /** Keyboard / pad focus: left and right along a group, up and down between groups. */
  moveFocus([dx, dy]) {
    const G = this.groups(), cur = document.activeElement;
    let gi = G.findIndex((g) => g.includes(cur)), i = gi >= 0 ? G[gi].indexOf(cur) : -1;
    if (gi < 0) { gi = 0; i = -1; }
    if (dy) { gi = clamp(gi + dy, 0, G.length - 1); const g = G[gi]; const on = g.findIndex((e) => e.classList.contains('worn') || e.classList.contains('on')); i = on >= 0 ? on : 0; }
    else { const g = G[gi]; i = i < 0 ? 0 : (i + dx + g.length) % g.length; }
    const e = G[gi][i];
    if (!e) return;
    e.focus({ preventScroll: true });
    const L = this.line.items.find((c) => c.el === e); if (L) this.revealCard(L);
    const H = this.wig.items.find((h) => h.el === e); if (H) this.revealHead(H);
    const b = this.bottles.find((x) => x.el === e); if (b) b.wob = 0.8;
    const c = this.cats.find((x) => x.el === e); if (c) c.jig = 1;
    this.room.sfx('uiHover', 0.25);
  }
  /** Enter / A on the focused thing. */
  activate(e) {
    if (!e) return false;
    if (e.dataset.tab) { this.room.setTab(e.dataset.tab); return true; }
    if (e.dataset.uid) { this.room.choose(this.room.items?.get(e.dataset.uid)); return true; }
    if (e.dataset.zoom || e.dataset.act) { e.click(); return true; }
    return false;
  }
  /** Bring a piece into view by uid (debug, tests). */
  reveal(uid) {
    const L = this.line.items.find((c) => c.it.uid === uid); if (L) { this.revealCard(L); return L.el; }
    const H = this.wig.items.find((h) => h.it.uid === uid); if (H) { this.revealHead(H); return H.el; }
    return this.bottles.find((b) => b.it.uid === uid)?.el || null;
  }
  elOf(uid) { return this.room.root?.querySelector(`[data-uid="${CSS.escape(uid)}"]`) || null; }

  dispose() {
    this.disposed = true;
    for (const f of this.fx) f.e.remove();
    this.fx = [];
    this.pv.dispose();
  }
}

function rectOf(e) { const q = e.getBoundingClientRect(); return { x: q.left, y: q.top, w: q.width, h: q.height }; }
function shortHow(game, c) {
  const h = howTo(game, c);
  return h.kind === 'level' ? `Shop level ${h.prog?.max}` : `${SHORT_HOW[h.kind] || h.label}${h.text && h.kind !== 'itch' ? ': ' + h.text : ''}`;
}
export { RIM };
