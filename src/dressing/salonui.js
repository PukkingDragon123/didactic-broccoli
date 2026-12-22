// Kaburagi's UI: a few heavy, hand-made machine parts over the 3D room, you big in the middle (src/dressing/DressingRoom.js
// drives it). Every part is detailed industrial pixel art (src/dressing/ironworks.js: riveted steel, brass, teal and
// ember enamel, real depth, wear, an ink keyline and a hard shadow), shown at a whole number of screen pixels per texel;
// type in Alagard. Every part pops in when it arrives (staggered, a springy overshoot, stretched as it grows and squashed
// as it settles) and pops out when it goes; pointing at one makes it hop.
//   the carousel (hats so far)         the category's pieces as real 3D models floating in the salon itself, in an arc in
//                                      front of you, under your face (src/dressing/carousel.js): the chosen one big in
//                                      the middle, slowly turning over a turning gear-and-rune ring, the others smaller
//                                      round the sides. The big cast arrows either side step it (pressed, they sink in
//                                      and their lamps light); drag or fling it, scroll, or use the arrow keys. The piece
//                                      that comes round to the front is tried on you at once; click it to keep it, the
//                                      bell buys it. Magic, all pixel sprites: sparks off the pieces as they swing, a
//                                      burst as one locks in front, sparks flying from it onto you as it goes on, and a
//                                      shock ring with a spray of coins when you buy.
//   the nameplate                      under the chosen piece: its name on a riveted enamel plate, a tag hung under it on
//                                      two chains (its price in brass, FREE in teal, WORN in steel, LOCKED in ember, how
//                                      to get it written under that).
//   the pipe along the bottom          the categories as salon objects (3D) on saddles along a steel pipe (scissors,
//                                      a dye bottle, a hand mirror, tonic, the bathroom scale, a hat on its stand, specs,
//                                      a shirt, trousers, a shoe, a bag); a brass clamp slides along to the active one,
//                                      the valve's handwheel spins as it goes. Point: it jiggles. Click: it hops.
//   the till (bottom right)            the brass counter bell on its steel base (its lamp lit when the next slap pays) and
//                                      a money gauge: the needle reads your yen, a mark on the dial the chosen piece's
//                                      price (teal: you can pay it); your money on a counter plate over them.
//   Leave (top right)                  a small enamel plate.
//   the rack, the turntable, the dye shelf   the other categories, as before (to be rebuilt on the carousel).
// Haiko says the descriptions and prices out loud (floating speech). Everything is laid out on a grid of --u screen
// pixels per unit (2 at 720p, 3 at 1080p).
//   const ui = new SalonUI(room, hostEl);  ui.layout() -> the rect you're framed in;  ui.render();  ui.frame(dt)
//   ui.arrive() (the pieces pop in)  ui.depart() (they pop out)  ui.shimmer() (the try-on magic on you)
import { drop, installPixUI, PUFF_FRAMES, GLINT_FRAMES } from './pixui.js';
import { arrowArt, plateArt, tagArt, railArt, clampArt, wheelArt, WHEEL_FRAMES, bellArt, gaugeArt, drawNeedle, lockArt, GAUGE, SPARK, burstSheet, shockSheet } from './ironworks.js';
import { Carousel } from './carousel.js';
import { loadPixelKit, pkEl } from '../ui/pixelkit.js';
import { Previews, isPerson } from './previews.js';
import { TABS, TAB_BY_ID, sections, itemsOf, status, howTo, counts } from './catalog.js';
import { COSMETIC_BY_ID } from '../people/cosmetics.js';
import { STYLIST } from './stylist.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const yen = (n) => '¥' + Math.max(0, Math.floor(n)).toLocaleString('en-US');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const SHORT_HOW = { ach: 'Trophy', quest: 'Quest', capsule: 'Capsule', web: 'Mail order', thrift: 'Thrift', itch: 'Free gift', free: 'Free' };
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
// where a piece lands on you (the Stand's fling)
const PART = { hair: 'top', face: 'head', hats: 'top', glasses: 'head', tops: 'chest', body: 'chest', skin: 'chest', bottoms: 'hips', shoes: 'feet', bags: 'chest', hairCol: 'top' };
// the rack: two cards a row, CW x CH units, GAP apart, PAD in from the panel's edge under its HEAD (the pager)
const COLS = 2, CW = 50, CH = 54, GAP = 5, PAD = 6, HEAD = 17;
/** The turntable's shape on a W units wide box: the disc (its centre, radii, edge depth), the stem, the foot, the box's
 *  height, the socket circle (a fraction of the disc's radius). */
function ttGeom(W) {
  const rx = Math.floor(W / 2) - 3, ry = Math.round(rx * 0.36), T = Math.max(4, Math.round(rx * 0.075));
  const cx = W / 2, cy = ry + 2, stemTop = cy + ry + T, stemH = Math.max(10, Math.round(rx * 0.3));
  const fy = stemTop + stemH, frx = Math.round(rx * 0.36), fry = Math.max(4, Math.round(frx * 0.38)), fT = 3;
  return { W, H: fy + fry + fT + 5, cx, cy, rx, ry, T, stemTop, fy, frx, fry, fT, R: 0.7 };
}
/** Smooth line icons (24 x 24), drawn in the text colour. */
const ICON = {
  up: '<path d="M6 15l6-6 6 6"/>', down: '<path d="M6 9l6 6 6-6"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
};
const icon = (k, cls = '') => `<svg class="kb-ic ${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;
// the turntable (ttGeom): its sockets, and the plain charcoal top the busts wear (so your
// own colours stay on you)
const BUST = { top: 'tee', topCol: 'charcoal' }; // (dark: a white collar would ring each neck where the bust is cut)
const PEGS = 8, STEP = (Math.PI * 2) / PEGS;
const wrapTo = (d, n) => ((((d % n) + n * 1.5) % n) - n / 2);
/** How a tab's pieces are shown: floating on the carousel, on the rack ('line'), on the wig turntable (hair, faces), or
 *  only as colours. */
const CAROUSEL = new Set(['hats']);
const displayOf = (tab, secs) => (!secs.some((x) => x.kind === 'cards') ? 'none' : CAROUSEL.has(tab) ? 'carousel' : tab === 'hair' || tab === 'face' ? 'wig' : 'line');
// the frame's parts (texels): the arrows, the till (gauge, bell), the counter plate, the rail's height, the nameplate's
const ARW = 56, ARH = 62, BELLW = 46, BELLH = 44, MONH = 20, RAILH = 44, PLATEH = 30, TAGH = 24;
/** Yen on the gauge: a log scale, 1 to 100,000 round the dial. */
const gaugeV = (y) => clamp(Math.log10(Math.max(1, y)) / 5, 0, 1);

// ------------------------------------------------------------------------------------------ pop and hop
const POP_IN = 0.34, POP_OUT = 0.17, HOP = 0.26, ONE = [1, 1, 0];
/** A piece popping in, t s after it starts -> [sx, sy]: an underdamped spring (overshoots about a fifth, settles inside
 *  POP_IN), stretched tall while it grows fast and squashed as it comes back; popping out: a quick swell, then gone. */
function popAt(dir, t) {
  if (dir > 0) {
    if (t <= 0) return [0, 0];
    if (t >= POP_IN) return [1, 1];
    const a = 13, w = 24, e = Math.exp(-a * t), s = 1 - e * (Math.cos(w * t) + (a / w) * Math.sin(w * t));
    const k = clamp(((a * a) / w + w) * e * Math.sin(w * t) * 0.011, -0.22, 0.26);
    return [s * (1 - k * 0.6), s * (1 + k)];
  }
  if (t <= 0) return [1, 1];
  if (t >= POP_OUT) return [0, 0];
  if (t < 0.05) { const q = t / 0.05; return [1 + 0.14 * q, 1 - 0.08 * q]; }
  const q = (t - 0.05) / (POP_OUT - 0.05), s = 1.1 * (1 - q * q);
  return [s * (1 + 0.1 * (1 - q)), s * (1 - 0.06 * (1 - q))];
}
/** The hover hop, t s in -> [sx, sy, lift (texels)]: a quick crouch, up, a squash as it lands. */
function hopAt(t) {
  if (t >= HOP) return ONE;
  if (t < 0.04) { const q = t / 0.04; return [1 + 0.08 * q, 1 - 0.1 * q, 0]; }
  if (t < 0.2) { const q = Math.sin(((t - 0.04) / 0.16) * Math.PI); return [1 - 0.05 * q, 1 + 0.08 * q, 3.5 * q]; }
  const q = Math.sin(((t - 0.2) / (HOP - 0.2)) * Math.PI);
  return [1 + 0.08 * q, 1 - 0.1 * q, 0];
}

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
      <button class="kb-sign" data-act="close" aria-label="${inWorld ? 'Get up and go' : 'Leave the barbershop'}"><i class="kb-art"></i><b>${room.from === 'mirror' ? 'Step away' : 'Leave'}</b></button>
      <div class="kb-line" role="listbox"><i class="kb-rack-art" aria-hidden="true"></i><div class="kb-cards"></div><button class="kb-pg up" data-act="pgup" aria-label="Previous page">${icon('up')}</button><button class="kb-pg down" data-act="pgdn" aria-label="Next page">${icon('down')}</button></div>
      <div class="kb-wig" role="listbox" aria-orientation="horizontal"><div class="kb-disc" aria-hidden="true"><i class="kb-tt-shadow"></i><i class="kb-tt-foot"></i><i class="kb-tt-stem"></i><i class="kb-tt-side"></i><i class="kb-tt-top"></i></div><div class="kb-heads"></div></div>
      <div class="kb-trolley" role="listbox"><i class="kb-trolley-art" aria-hidden="true"></i><div class="kb-bottles"></div></div>
      <div class="kb-car" role="listbox" tabindex="0" aria-orientation="horizontal"></div>
      <div class="kb-plate" aria-hidden="true"><i class="kb-art"></i><b class="kb-plate-name"></b><div class="kb-tag"><i class="kb-art"></i><b></b></div><span class="kb-plate-how"></span></div>
      <button class="kb-arrow l" data-act="prev" aria-label="Previous piece"><i class="kb-art"></i></button>
      <button class="kb-arrow r" data-act="next" aria-label="Next piece"><i class="kb-art"></i></button>
      <nav class="kb-shelf" role="tablist" aria-label="Categories"><i class="kb-shelf-art" aria-hidden="true"></i><i class="kb-clamp" aria-hidden="true"></i><i class="kb-wheel" aria-hidden="true"></i></nav>
      <div class="kb-till"><div class="kb-money"><i class="kb-art"></i><b class="kb-yen-t" aria-live="polite"></b></div><i class="kb-gauge" aria-hidden="true"></i><canvas class="kb-needle" aria-hidden="true"></canvas><button class="kb-bell" data-act="bell" aria-label="Ring the bell"></button></div>`;
    front.innerHTML = `
      <b class="kb-pgn" aria-hidden="true"></b>
      <b class="kb-catname" aria-hidden="true"></b>
      <div class="kb-label" aria-hidden="true"><b></b><span></span></div>
      <div class="kb-trying" aria-hidden="true"><span>Trying on</span></div>
      <div class="sl-say" aria-live="polite"><b class="sl-say-who">${esc(STYLIST.short)}</b><span class="sl-say-t"></span></div>
      <div class="sl-caption" aria-hidden="true"><b>${esc(STYLIST.name)}</b><i></i><span>${esc(STYLIST.title)}</span></div>
      <div class="sl-toast" aria-live="polite"></div>
      <div class="kb-hand" aria-hidden="true"><i class="kb-arm"></i><i class="kb-glove"></i></div>
      <div class="kb-fx" aria-hidden="true"></div>`;
    const $ = (s) => root.querySelector(s);
    Object.assign(this, {
      signEl: $('.kb-sign'), discEl: $('.kb-disc'), lineEl: $('.kb-line'), rackArt: $('.kb-rack-art'), cardsEl: $('.kb-cards'),
      pgUp: $('.kb-pg.up'), pgDown: $('.kb-pg.down'), pgnEl: $('.kb-pgn'),
      wigEl: $('.kb-wig'), headsEl: $('.kb-heads'), trolEl: $('.kb-trolley'), trolArt: $('.kb-trolley-art'), bottlesEl: $('.kb-bottles'),
      shelfEl: $('.kb-shelf'), shelfArt: $('.kb-shelf-art'), clampEl: $('.kb-clamp'), wheelEl: $('.kb-wheel'),
      bellEl: $('.kb-bell'), catNameEl: $('.kb-catname'), tillEl: $('.kb-till'), gaugeEl: $('.kb-gauge'), needleEl: $('.kb-needle'),
      yenEl: $('.kb-money'), yenT: $('.kb-yen-t'), labelEl: $('.kb-label'), tryEl: $('.kb-trying'),
      carEl: $('.kb-car'), plateEl: $('.kb-plate'), plateName: $('.kb-plate-name'), tagEl: $('.kb-tag'), howEl: $('.kb-plate-how'),
      arrowL: $('.kb-arrow.l'), arrowR: $('.kb-arrow.r'),
      handEl: $('.kb-hand'), armEl: $('.kb-arm'), gloveEl: $('.kb-glove'), fxEl: $('.kb-fx'),
    });
    room.sayEl = $('.sl-say'); room.capEl = $('.sl-caption'); room.hintEl = null; room.toastEl = $('.sl-toast'); room.tryEl = this.tryEl;
    // the bell's bounce
    this.bell = { t: 9, kind: 'ding' };
    // the turntable's shape (layout(), stepWig())
    this.disc = { G: null };
    // pop and hop: every piece's arrival, departure and hover hop (stepPops()); nothing shows until arrive()
    this.pops = new Map();
    this.arrived = false;
    this.cats = TABS.map((t, i) => {
      const b = el('button', 'kb-cat');
      b.dataset.tab = t.id; b.setAttribute('role', 'tab'); b.style.setProperty('--i', i);
      this.shelfEl.appendChild(b);
      const C = CAT[t.id];
      return { t, el: b, i, slot: this.pv.add({ el: b, ids: C.ids, arrange: C.arrange, tint: C.tint, spin: 0, ang: C.turn ?? 0.45, up: C.up ?? 0.25, z: 6, floor: 0.03 }), jig: 0, hopT: 9, duckT: 9, k: 0 };
    });
    this.line = { items: [], page: 0, pages: 1, per: COLS, next: null, flipAt: 0, bump: 0 };
    this.wig = { items: [], spin: 0, vel: 0, goal: null, pxPerPeg: 60 };
    this.bottles = [];
    this.fx = [];
    this.fly = null;
    // the carousel: the pieces floating in the room (placed once the camera has moved, just before the room is drawn)
    this.car = new Carousel(room.stage, { popAt });
    room.stage.preRender = () => this.car.place(this.display === 'carousel' ? this.carGeo : null);
    this.arrows = { l: { el: this.arrowL, down: 0, d: -1 }, r: { el: this.arrowR, down: 0, d: 1 } };
    this.clamp = { x: null, v: 0, squash: 0 };
    this.wheel = { f: 0, turn: 0 };
    this.gauge = { v: null, vel: 0, goal: 0, mark: null, ok: true, drawn: '' };
    this.moteT = 0;
    this.sparkT = 0; this.carHover = -1;
    loadPixelKit(); // (the coins for the bought hit)
    for (const k of ['l', 'r']) this.arrows[k].el.querySelector('.kb-art').style.backgroundImage = `url(${arrowArt(k).url})`;
    this.gaugeEl.style.backgroundImage = `url(${gaugeArt().url})`;
    this.clampEl.style.backgroundImage = `url(${clampArt().url})`;
    this.wheelEl.style.backgroundImage = `url(${wheelArt().url})`;
    this.bellEl.style.backgroundImage = `url(${bellArt(false).url})`;
    // the fixed pieces and when they pop in once the UI comes on (s); css: placed by left / top, so the pop goes on their
    // own scale / translate (the rest fold popOf() into the transform they're placed with)
    this.fixed = [
      [this.signEl, 0, true],
      [this.rackArt, 0.04, true], [this.pgUp, 0.2, true], [this.pgDown, 0.22, true], [this.pgnEl, 0.21, true], [this.discEl, 0.06, true], [this.trolArt, 0.1, true],
      [this.arrowL, 0.14, true], [this.arrowR, 0.16, true], [this.plateEl, 0.2, true],
      [this.shelfArt, 0.04, true], [this.wheelEl, 0.1, true], [this.clampEl, 0.3, true],
      ...this.cats.map((c, i) => [c.el, 0.12 + i * 0.024, true]), [this.gaugeEl, 0.26, true], [this.needleEl, 0.3, true], [this.bellEl, 0.3, true], [this.yenEl, 0.36, true],
    ];
    for (const [e, d, css] of this.fixed) this.popIn(e, d, css);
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
    r.setProperty('--ta', `${16 * Math.max(1, u - 1)}px`); // Alagard small (its 16 px grid, so it stays crisp)
    r.setProperty('--tb', `${16 * u}px`); // Alagard big
    r.setProperty('--tc', `${u >= 3 ? 32 : 16}px`); // the prices on the cards
    const put = (e, x, y, w, h) => { if (!e) return; Object.assign(e.style, { left: `${Math.round(x * u)}px`, top: `${Math.round(y * u)}px`, width: `${Math.round(w * u)}px`, height: `${Math.round(h * u)}px` }); };
    this.A = A; this.B = B;
    // Leave in the top right corner
    const LW = 58, LH = 20;
    put(this.signEl, A - M - LW, M, LW, LH);
    this.art(this.signEl, plateArt(LW, LH, 'ember', 3), LW, LH);
    // the till at the bottom right: the counter plate with your money over the gauge and the bell
    const tillW = GAUGE + 2 + BELLW, tillH = MONH + 2 + GAUGE, tx = A - M - tillW, ty = B - M - tillH + 3;
    put(this.tillEl, tx, ty, tillW, tillH);
    put(this.yenEl, 0, 0, tillW, MONH);
    this.art(this.yenEl, plateArt(tillW, MONH, 'ink', 2), tillW, MONH);
    put(this.gaugeEl, 0, MONH + 2, GAUGE, GAUGE); put(this.needleEl, 0, MONH + 2, GAUGE, GAUGE);
    put(this.bellEl, GAUGE + 2, tillH - BELLH, BELLW, BELLH);
    this.till = { x: tx, y: ty, w: tillW, h: tillH };
    // "Trying on" over the till
    const rput = (e, y, h) => Object.assign(e.style, { left: 'auto', right: `${Math.round(W - (A - M) * u)}px`, top: `${Math.round(y * u)}px`, width: '', height: `${Math.round(h * u)}px` });
    rput(this.tryEl, ty - 14, 12);
    // the pipe along the bottom, from the left edge to the till: the eleven objects stand on its saddles
    const n = TABS.length, x0 = 14, left = M, right = tx - 4;
    const cw = clamp(Math.floor((right - left - x0 - 12) / n), 26, 44), ch = Math.round(cw * 1.06), sw = x0 + n * cw + 12;
    const sh = ch - 18 + RAILH, sx = left, sy = B - M + 4 - sh;
    put(this.shelfEl, sx, sy, sw, sh);
    put(this.shelfArt, 0, ch - 18, sw, RAILH);
    this.art(this.shelfArt, railArt(sw, n, cw, x0));
    this.cats.forEach((c, i) => put(c.el, x0 + i * cw + 1, 0, cw - 2, ch));
    put(this.wheelEl, -3, ch - 18 + 16, 24, 24);
    this.cw = cw; this.ch = ch;
    this.shelf = { x: sx, y: sy, w: sw, h: sh, x0, top: ch - 18 };
    if (this.clamp.x == null) this.placeClamp(true);
    // (the old names for the dock's top: the rack and the turntable stand on it)
    const dockTop = sy + Math.round(ch * 0.25);
    // the rack on the left, just over the dock: a clothes tab's pieces, two to a row, as many rows as fit
    const disp = this.display || 'line', chips = this.bottles.length, rack = disp === 'line', LN = this.line;
    const rw = PAD * 2 + COLS * CW + (COLS - 1) * GAP, rBot = dockTop - 4;
    const rows = clamp(Math.floor((rBot - M - HEAD - PAD + GAP) / (CH + GAP)), 1, 6), rh = HEAD + rows * (CH + GAP) - GAP + PAD, rx = M, ry = rBot - rh;
    put(this.lineEl, rx, ry, rack ? rw : 0, rack ? rh : 0);
    put(this.rackArt, 0, 0, rw, rh);
    this.rackBox = { x: rx, y: ry, w: rw, h: rh };
    LN.per = rows * COLS;
    LN.pages = Math.max(1, Math.ceil(LN.items.length / LN.per));
    LN.page = clamp(LN.page, 0, LN.pages - 1);
    if (LN.next != null) LN.next = clamp(LN.next, 0, LN.pages - 1);
    for (const C of LN.items) { C.el.style.width = `${CW * u}px`; C.el.style.height = `${CH * u}px`; }
    // the pager over the cards: the arrows and the page number
    put(this.pgUp, PAD, 4, 14, 11); put(this.pgDown, rw - PAD - 14, 4, 14, 11);
    put(this.pgnEl, rx + 22, ry + 4, rw - 44, 11);
    this.markPage();
    // the colour shelf on the right, under Leave: three bottles a shelf
    const bw = 26, tw = 3 * bw + 14, tierH = 46, ttiers = Math.max(1, Math.ceil(chips / 3));
    const ty1 = ty - 18, th = Math.min(ttiers * tierH + 16, ty1 - 34), ty0 = ty1 - th;
    put(this.trolEl, A - M - tw, ty0, chips ? tw : 0, chips ? th : 0);
    this.trol = { x: A - M - tw, y: ty0, w: tw, h: th, tiers: ttiers, tierH: (th - 16) / ttiers, bw };
    const step = (th - 16) / ttiers;
    this.trolShelves = Array.from({ length: ttiers }, (_, i) => Math.round(6 + step * (i + 1)) - 7);
    if (chips && this.trolKey !== `${th}x${ttiers}x${u}`) {
      this.trolKey = `${th}x${ttiers}x${u}`;
      this.trolArt.innerHTML = this.trolShelves.map((y) => `<i class="kb-ledge" style="top:${(y - 1) * u}px"></i>`).join('');
    }
    put(this.trolArt, 0, 0, chips ? tw : 0, chips ? th : 0); // (no colours: no shelf)
    this.layoutBottles();
    // the turntable: low on the right (left of the colours when there are colours too), the busts round it
    const sc = clamp(Math.min((dockTop - 96) / 190, (A - 240) / 400), 0.6, 1);
    const gw = Math.round(196 * sc), gh = Math.round(164 * sc), gx = (chips ? this.trol.x - 4 : A - M - 2) - gw, gy = dockTop - 14 - gh;
    const wig = disp === 'wig';
    put(this.wigEl, gx, gy, wig ? gw : 0, wig ? gh : 0);
    const dw = Math.round(92 * sc) * 2, D = this.disc;
    if (!D.G || D.G.W !== dw) D.G = ttGeom(dw);
    const ddx = Math.round((gw - dw) / 2), ddy = gh - D.G.H + 6, G = D.G, [sh0, ft, st, sd, tp] = this.discEl.children;
    put(this.discEl, ddx, ddy, dw, G.H);
    put(sh0, G.cx - G.frx - 4, G.fy + G.fT - G.fry, (G.frx + 4) * 2, G.fry * 2 + 2);
    put(ft, G.cx - G.frx, G.fy - G.fry, G.frx * 2, G.fry * 2 + G.fT);
    put(st, G.cx - 4, G.stemTop - 2, 8, G.fy - G.stemTop + 2);
    put(sd, G.cx - G.rx, G.cy - G.ry + G.T, G.rx * 2, G.ry * 2);
    put(tp, G.cx - G.rx, G.cy - G.ry, G.rx * 2, G.ry * 2);
    this.wigBox = { x: gx, y: gy, w: gw, h: gh, S: 88 * sc, dx: gx + ddx, dy: gy + ddy };
    // the carousel: the arc of pieces over the nameplate, the arrows either side, you framed above it (your face clear
    // of the pieces)
    const car = disp === 'carousel', S = Math.round(clamp(B * 0.31, 64, 130)), PW = clamp(Math.round(S * 1.8), 124, 168);
    const plY = sy - 6 - (PLATEH + TAGH - 4), cy = plY - 6 - Math.round(S * 0.5), cx = Math.round(A / 2);
    const X = Math.round(Math.min(A * 0.3, (A / 2 - ARW - M - S * 0.2 - 4) / 0.95));
    put(this.plateEl, cx - PW / 2, plY, car ? PW : 0, car ? PLATEH + TAGH : 0);
    this.art(this.plateEl, plateArt(PW, PLATEH, 'teal', 1), PW, PLATEH);
    put(this.plateName, 0, 0, PW, PLATEH);
    this.plateW = PW;
    // (the arrows just outside the furthest pieces)
    const aIn = Math.round(X * 0.95 + S * 0.2 + 4), lx = Math.max(M, cx - aIn - ARW), rxA = Math.min(A - M - ARW, cx + aIn), ay = Math.round(cy - ARH / 2);
    put(this.arrowL, lx, ay, car ? ARW : 0, car ? ARH : 0);
    put(this.arrowR, rxA, ay, car ? ARW : 0, car ? ARH : 0);
    put(this.carEl, lx + ARW, cy - S * 0.8, car ? rxA - lx - ARW : 0, car ? S * 1.5 : 0);
    this.carGeo = car ? { cx: cx * u, cy: cy * u, S: S * u, X: X * u, rise: S * 0.42 * u } : null;
    this.carBox = { cx, cy, S, X, plY, PW };
    // (the parts sized per frame redraw at the new scale)
    this.wheel.drawn = false; this.arrows.l.drawn = this.arrows.r.drawn = false;
    // you: between the rack (or the left edge) and the turntable (or the trolley, or the till), over the tray's names;
    // over the carousel, the whole width, down to the middle of the piece in front
    const x0r = rack ? rx + rw + 4 : M + 8, x1r = wig ? gx - 2 : chips ? this.trol.x - 4 : A - M - 58;
    const y0 = car ? 4 : 34, y1 = car ? cy : dockTop - 30;
    this.rect = car ? { x: M * u, y: y0 * u, w: (A - 2 * M) * u, h: Math.max(120, (y1 - y0) * u) } : { x: x0r * u, y: y0 * u, w: Math.max(120, (x1r - x0r) * u), h: Math.max(120, (y1 - y0) * u) };
    const to = this.room.toastEl;
    if (to) { to.style.left = `${Math.round(this.rect.x + this.rect.w / 2)}px`; to.style.top = `${Math.round(this.rect.y + 16 * u)}px`; }
    this.placeCatName();
    return this.rect;
  }

  /** Give a part its pixel art (on its .kb-art child, or itself), sized w x h texels (the art's own size if not given). */
  art(e, a, w = a.w, h = a.h) {
    const t = e.querySelector(':scope > .kb-art') || e, u = this.u;
    if (t.dataset.art !== a.url.slice(-48)) { t.dataset.art = a.url.slice(-48); t.style.backgroundImage = `url(${a.url})`; }
    Object.assign(t.style, { width: `${a.w * u}px`, height: `${a.h * u}px` });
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
    this.catNameEl.textContent = TAB_BY_ID[r.tab]?.name || '';
    this.placeCatName();
  }

  renderWallet() {
    const m = this.room.game.state.money, v = yen(m);
    if (this.yenT.textContent && this.yenT.textContent !== v) this.pop(this.yenEl);
    this.yenT.textContent = v;
    this.gauge.goal = gaugeV(m);
    this.markGauge();
  }
  /** The gauge's price mark: the chosen piece's price, if it's for sale (teal: you can pay it). */
  markGauge() {
    const r = this.room, it = r.sel ? r.items?.get(r.sel) : null, G = this.gauge;
    const shop = it?.c && status(r.game, it, r.owned) === 'shop';
    G.mark = shop ? gaugeV(it.c.price) : null;
    G.ok = shop ? r.game.state.money >= it.c.price : true;
  }

  /** The current tab's pieces: on the rack, on the wig stand, and its colours on the trolley. */
  renderPage(swap = false) {
    const r = this.room, tab = r.tab, own = r.owned, look = r.saved, g = r.game;
    const secs = r.secs = sections(tab, look, g, own);
    r.items = new Map(itemsOf(secs).map((it) => [it.uid, it]));
    // another tab: the page showing pops out first (frame() builds this one once it's gone, and it pops in)
    if (this.pageTab != null && this.pageTab !== tab && this.arrived && !swap) {
      if (!this.swapAt) { this.swapAt = this.t + POP_OUT + 0.03; this.popOutPage(tab, secs); }
      return;
    }
    this.swapAt = 0;
    this.pv.setLook(look);
    // (a redraw of the same page keeps the rack on its page, the bottles mid-glug)
    const same = this.pageTab === tab, keep = new Map(), prevDisp = this.display, prevChips = this.bottles.length;
    this.pageTab = tab;
    if (same) {
      for (const L of this.line.items) keep.set(L.it.uid, { shake: L.shake, ang: L.slot.ang });
      for (const b of this.bottles) keep.set(b.it.uid, { tipT: b.tipT, wob: b.wob, glug: b.glug });
      for (const H of this.wig.items) keep.set(H.it.uid, { turn: H.turn });
    }
    const lineAt = same ? { page: this.line.next ?? this.line.page } : null, wigAt = same ? { spin: this.wig.spin, goal: this.wig.goal, vel: this.wig.vel } : null;
    const ae = document.activeElement, focusUid = ae && this.room.root?.contains(ae) ? ae.dataset?.uid : null;
    this.pv.removeTag('page');
    const cardSecs = secs.filter((s) => s.kind === 'cards'), chipItems = secs.filter((s) => s.kind === 'chips').flatMap((s) => s.items);
    const disp = displayOf(tab, secs);
    const T = TAB_BY_ID[tab];
    this.display = disp;
    this.lineEl.setAttribute('aria-label', T.name);
    this.wigEl.setAttribute('aria-label', T.name);
    this.trolEl.setAttribute('aria-label', `${T.name}: colours`);
    this.room.root.dataset.disp = disp;
    // the rack: the cards in order (the base looks, the free ones, then the closet), a page of trays at a time
    this.cardsEl.innerHTML = '';
    this.line.items = []; this.line.next = null;
    if (disp === 'line') {
      let i = 0;
      for (const s of cardSecs) for (const it of s.items) {
        const b = el('button', 'kb-card'), st = status(g, it, own), chip = it.kind === 'cos' && (st === 'shop' || st === 'free');
        b.dataset.uid = it.uid; b.setAttribute('role', 'option');
        // its price (FREE) on a chip along the bottom; a lock, a tick (worn) or a NEW dot in the corner
        b.innerHTML = `${chip ? `<b class="kb-price${st === 'free' ? ' free' : ''}">${st === 'free' ? 'FREE' : esc(yen(it.c.price))}</b>` : ''}<i class="kb-badge">${icon('check', 'tick')}${icon('lock', 'lock')}</i>${it.kind === 'cos' && r.isNew(it.value) ? '<i class="kb-new"></i>' : ''}`;
        this.cardsEl.appendChild(b);
        // (the 3D piece in the card's top, over its chip when it has one)
        const L = { it, el: b, box: chip ? [0.08, 0.05, 0.84, 0.66] : [0.06, 0.06, 0.88, 0.86], i: i++, shake: 0, z0: isPerson(it) ? 1.06 : 1.34 };
        L.slot = this.pv.add({ item: it, rect: { x: 0, y: 0, w: 0, h: 0 }, clip: this.lineEl, z: 10, spin: 0.5, tag: 'page' });
        this.line.items.push(L);
      }
    }
    // the carousel: every piece, the free ones first, the one you're wearing in front
    if (disp === 'carousel') {
      const all = cardSecs.flatMap((x) => x.items);
      const worn = Math.max(0, all.findIndex((it) => (look[it.key] ?? null) === it.value));
      if (same && this.car.n === all.length) { this.car.items.forEach((I, i) => { I.it = all[i]; }); this.car.refresh(); }
      else { this.car.set(all, worn, (it) => status(g, it, own)); this.carIdx = -1; this.lockIdx = worn; this.triedIdx = -1; }
      this.carEl.setAttribute('aria-label', T.name);
    } else if (this.car.n) this.car.clear();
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
    for (const L of this.line.items) { const k = keep.get(L.it.uid); if (k) { L.shake = k.shake; L.slot.ang = k.ang; } }
    for (const b of this.bottles) { const k = keep.get(b.it.uid); if (k) Object.assign(b, k); }
    for (const H of this.wig.items) { const k = keep.get(H.it.uid); if (k) H.turn = k.turn; }
    // the Stand's hand keeps hold of what it took
    const F = this.fly;
    if (F) { F.L = this.line.items.find((c) => c.it.uid === F.it.uid) || null; F.H = this.wig.items.find((h) => h.it.uid === F.it.uid) || null; if (F.took && !F.landed) { if (F.L) F.L.grabbed = true; if (F.H) F.H.taken = true; } }
    if (focusUid && !document.activeElement?.isConnected) this.elOf(focusUid)?.focus({ preventScroll: true });
    if (this.hoverEl && !this.hoverEl.isConnected) this.hoverEl = this.room.root.querySelector(`[data-uid="${CSS.escape(this.hoverEl.dataset.uid || '')}"]`);
    this.layout();
    // the rack opens on the page the piece you're wearing is on
    if (disp === 'line') {
      const LN = this.line, worn = LN.items.find((L) => (look[L.it.key] ?? null) === L.it.value && L.it.kind !== 'none');
      LN.page = clamp(lineAt ? lineAt.page : worn ? Math.floor(worn.i / LN.per) : 0, 0, LN.pages - 1);
      this.markPage();
    }
    this.room.stage?.layout(this.rect);
    this.mark();
    if (!same) this.popInPage(prevDisp, prevChips);
  }

  /** The page showing pops out (the new tab's page is built once it's gone): the cards in a quick ripple, the busts,
   *  the bottles; the turntable, the rack or the dye trolley too when the new tab has none. */
  popOutPage(tab, secs) {
    const disp = displayOf(tab, secs), chips = secs.some((x) => x.kind === 'chips');
    let i = 0;
    for (const C of this.line.items) if (C.el.style.visibility !== 'hidden') this.popOut(C.el, Math.min(0.08, i++ * 0.01));
    for (const H of this.wig.items) this.popOut(H.el, 0.01);
    this.bottles.forEach((b, j) => this.popOut(b.el, Math.min(0.06, j * 0.008), true));
    if (this.display === 'wig' && disp !== 'wig') this.popOut(this.discEl, 0.04, true);
    if (this.display === 'carousel') { this.car.appear = { dir: -1, t: 0, held: false }; if (disp !== 'carousel') for (const e of [this.arrowL, this.arrowR, this.plateEl]) this.popOut(e, 0.03, true); }
    if (this.display === 'line' && disp !== 'line') for (const e of [this.rackArt, this.pgUp, this.pgDown, this.pgnEl]) this.popOut(e, 0.05, true);
    if (this.bottles.length && !chips) this.popOut(this.trolArt, 0.05, true);
    this.hoverEl = null;
  }
  /** A new page pops in: the rack's cards in reading order, the busts from the front, the bottles tray by tray; the
   *  turntable, the rack or the dye trolley first when they've just come. (Held until arrive() before the UI is on.) */
  popInPage(prevDisp, prevChips) {
    const L = this.line, d0 = 0.02;
    this.pageItems(L.page).forEach((C, i) => this.popIn(C.el, d0 + 0.05 + Math.min(0.26, i * 0.035)));
    const W = this.wig, span = Math.max(W.items.length, PEGS);
    [...W.items].sort((a, b) => Math.abs(wrapTo(W.items.indexOf(a) - W.spin, span)) - Math.abs(wrapTo(W.items.indexOf(b) - W.spin, span)))
      .forEach((H, i) => this.popIn(H.el, d0 + 0.08 + Math.min(0.24, i * 0.045)));
    this.bottles.forEach((b, i) => this.popIn(b.el, d0 + 0.08 + Math.min(0.25, i * 0.022), true));
    if (this.display === 'wig' && prevDisp !== 'wig') this.popIn(this.discEl, d0, true);
    if (this.display === 'carousel') {
      this.car.appear = { dir: 1, t: -0.06, held: !this.arrived };
      if (prevDisp !== 'carousel') { this.popIn(this.arrowL, d0 + 0.12, true); this.popIn(this.arrowR, d0 + 0.14, true); this.popIn(this.plateEl, d0 + 0.18, true); }
    }
    if (this.display === 'line' && prevDisp !== 'line') { this.popIn(this.rackArt, d0, true); this.popIn(this.pgUp, d0 + 0.12, true); this.popIn(this.pgDown, d0 + 0.14, true); this.popIn(this.pgnEl, d0 + 0.13, true); }
    if (this.bottles.length && !prevChips) this.popIn(this.trolArt, d0, true);
  }

  /** The cards' states (worn, yours, for sale, free, locked) and the try-on marks. */
  mark() {
    const r = this.room, look = r.saved, shown = r.shown, own = r.owned, g = r.game;
    const lab = (it, worn, trying, st) => `${it.name}${worn ? ', wearing' : trying ? ', trying on' : st === 'locked' ? ', not yours yet' : st === 'shop' ? `, ${yen(it.c.price)}` : st === 'free' ? ', free' : ''}`;
    for (const L of this.line.items) {
      const it = L.it, worn = (look[it.key] ?? null) === it.value, trying = !worn && (shown[it.key] ?? null) === it.value, st = status(g, it, own);
      const state = worn ? 'worn' : it.kind === 'cos' ? st : 'owned';
      if (L.state !== state) L.el.dataset.state = L.state = state;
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
    if (this.display === 'carousel') {
      this.car.refresh();
      const I = this.car.items[this.car.index];
      if (I) { const it = I.it, worn = (look[it.key] ?? null) === it.value, st = status(g, it, own); this.carEl.setAttribute('aria-label', `${TAB_BY_ID[r.tab].name}: ${lab(it, worn, !worn && (shown[it.key] ?? null) === it.value, st)}`); }
      this.renderPlate();
    }
  }

  /** The nameplate under the piece in front: its name, and the tag hung under it (its price, FREE, WORN, LOCKED), how
   *  to get it under that. A new piece: the plate hops. */
  renderPlate() {
    const r = this.room, I = this.car.items[this.car.index];
    if (!I) return;
    const it = I.it, g = r.game, worn = (r.saved[it.key] ?? null) === it.value, st = status(g, it, r.owned);
    const kind = worn ? 'worn' : it.kind !== 'cos' || st === 'owned' ? 'owned' : st === 'shop' ? 'price' : st;
    const text = kind === 'worn' ? 'Worn' : kind === 'owned' ? 'Yours' : kind === 'price' ? yen(it.c.price) : kind === 'free' ? 'Free' : 'Locked';
    const how = kind === 'locked' ? shortHow(g, it.c) : kind === 'price' && g.state.money < it.c.price ? 'Not enough yen' : '';
    const key = `${it.uid}|${kind}|${text}|${how}|${this.u}`;
    if (key === this.plateKey) return;
    const newPiece = this.plateUid !== it.uid;
    this.plateKey = key; this.plateUid = it.uid;
    this.plateName.textContent = it.name;
    const tb = this.tagEl.querySelector('b');
    tb.textContent = text;
    // (the tag as wide as its word, in texels: Alagard's small size is 16 px on screen)
    const u = this.u || 2, ta = 16 * Math.max(1, u - 1), tw = clamp(Math.ceil((text.length * ta * 0.62) / u) + (kind === 'locked' || kind === 'worn' ? 30 : 18), 44, 96);
    this.art(this.tagEl, tagArt(tw, kind === 'owned' ? 'worn' : kind));
    this.plateEl.style.setProperty('--tagw', `${(tw + 4) * u}px`);
    this.tagEl.dataset.kind = kind;
    this.howEl.textContent = how;
    if (newPiece) this.hopEl(this.plateEl, true); else this.pop(this.tagEl);
  }

  /** The piece in hand changed: the bell's label (what a slap would do) and the floating name. */
  renderSel() {
    const r = this.room, it = r.sel ? r.items?.get(r.sel) : null, g = r.game;
    let lab = 'Ring the bell';
    if (it?.c && status(g, it, r.owned) === 'shop') lab = r.confirm ? `Ring again to pay ${yen(it.c.price)} for ${it.name}` : `Ring the bell: buy ${it.name}, ${yen(it.c.price)}`;
    this.bellEl.setAttribute('aria-label', lab);
    if (this.bellArmed !== !!r.confirm) { this.bellArmed = !!r.confirm; this.bellEl.style.backgroundImage = `url(${bellArt(this.bellArmed).url})`; }
    this.markGauge();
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

  // ------------------------------------------------------------------------------------------ the rack
  /** The cards on page p, in reading order (left to right, top tray down). */
  pageItems(p) { const L = this.line; return L.items.slice(p * L.per, (p + 1) * L.per); }
  /** The page number and the knobs (dimmed at the ends; gone when it all fits on one page). */
  markPage() {
    const L = this.line, p = L.next ?? L.page, one = L.pages <= 1;
    this.pgnEl.textContent = one ? '' : `${p + 1}/${L.pages}`;
    this.pgUp.classList.toggle('off', one || p <= 0); this.pgDown.classList.toggle('off', one || p >= L.pages - 1);
    this.pgUp.hidden = this.pgDown.hidden = one;
  }
  /** Flip to page p: the cards showing pop out, then the new page's pop in (stepLine()). At an end the rack shakes. */
  goPage(p) {
    const L = this.line, cur = L.next ?? L.page;
    p = clamp(p, 0, L.pages - 1);
    if (p === cur) { if (L.pages > 1) L.bump = 1; return false; }
    if (L.next == null) { this.pageItems(L.page).forEach((C, i) => this.popOut(C.el, Math.min(0.06, i * 0.01))); L.flipAt = this.t + POP_OUT + 0.02; }
    L.next = p;
    this.markPage();
    this.hopEl(p > cur ? this.pgDown : this.pgUp, true);
    this.room.sfx?.('uiHover', 0.3);
    return true;
  }
  stepLine(dt) {
    const L = this.line, u = this.u, items = L.items, R = this.rackBox;
    if (!items.length || !R) return;
    // a flip: once the old page has popped out, the new one pops in (a ripple, top row first)
    if (L.next != null && this.t >= L.flipAt) {
      L.page = L.next; L.next = null;
      this.pageItems(L.page).forEach((C, i) => this.popIn(C.el, 0.02 + Math.min(0.2, i * 0.03)));
      if (L.focusAfter) { const e = L.focusAfter; L.focusAfter = null; setTimeout(() => e.isConnected && e.focus({ preventScroll: true }), 0); }
    }
    // (at an end the whole rack shakes a moment)
    L.bump = Math.max(0, L.bump - dt * 3);
    const shakeX = L.bump ? Math.round(Math.sin(this.t * 50) * L.bump * 2) : 0;
    this.lineEl.style.translate = shakeX ? `${shakeX * u}px 0` : '';
    for (const C of items) {
      C.shake = Math.max(0, C.shake - dt * 2.5);
      const pg = Math.floor(C.i / L.per), [psx, psy, lift] = this.popOf(C.el);
      // (a page on its way out stays up until it has popped out)
      const vis = (pg === L.page) && psx > 0.02;
      C.el.style.visibility = vis ? '' : 'hidden';
      C.slot.hide = !vis || C.grabbed;
      if (!vis) continue;
      // its cell (rows top down), scaled about its middle, lifted by a hop, shaken when locked
      const k = C.i % L.per, row = Math.floor(k / COLS), col = k % COLS;
      const ox = PAD + col * (CW + GAP) + CW / 2 + (C.shake ? Math.sin(this.t * 40) * C.shake * 2 : 0), oy = HEAD + row * (CH + GAP) + CH / 2 - lift;
      const sc = psx === 1 && psy === 1 ? '' : ` scale(${psx.toFixed(3)}, ${psy.toFixed(3)})`;
      C.el.style.transform = `translate(${Math.round((ox - CW / 2) * u)}px, ${Math.round((oy - CH / 2) * u)}px)${sc}`;
      // the piece in the card's box (scaled with the card)
      const [fx, fy, fw, fh] = C.box, w = fw * CW * u * psx, h = fh * CH * u * psy;
      const cx = (R.x + shakeX + ox + (fx + fw / 2 - 0.5) * CW * psx) * u, cy = (R.y + oy + (fy + fh / 2 - 0.5) * CH * psy) * u;
      const Q = C.slot.rect;
      Q.x = cx - w / 2; Q.y = cy - h / 2; Q.w = w; Q.h = h;
      C.slot.roll = 0; C.slot.zoom = C.z0 * (C.el.classList.contains('trying') ? 1.08 : 1);
      C.slot.spin = C.el === this.hoverEl ? 1.9 : 0.5;
      C.rc = { x: Q.x, y: Q.y, w, h };
    }
  }
  /** Bring a card into view (keyboard, the pad): flip to its page. */
  revealCard(C) {
    const L = this.line, p = Math.floor(C.i / L.per);
    if (p !== (L.next ?? L.page)) this.goPage(p);
    // (a card on a page still to come can't take the focus yet: it gets it once its page is up)
    if (L.next != null && document.activeElement !== C.el) L.focusAfter = C.el;
  }

  // ------------------------------------------------------------------------------------------ the wig turntable
  /** Turn the turntable and stand the busts on its sockets: the spin is in sockets (0 = the first bust in front). With
   *  more busts than sockets the ones round the back are swapped as they pass out of sight, so it turns for ever. The
   *  busts are 3D, standing on it. */
  stepWig(dt) {
    const W = this.wig, n = W.items.length, B = this.wigBox, u = this.u, D = this.disc, G = D.G;
    if (!B || !G) return;
    const span = Math.max(n, PEGS);
    // fling it and it carries on, slows, then springs to the nearest bust (overshoots a little, settles)
    if (W.goal != null) {
      W.vel += ((W.goal - W.spin) * 90 - W.vel * 8.5) * dt;
      if (Math.abs(W.goal - W.spin) < 0.002 && Math.abs(W.vel) < 0.02) { W.spin = W.goal; W.vel = 0; }
    } else if (!W.drag) {
      W.vel *= Math.exp(-dt * 1.7);
      if (Math.abs(W.vel) < 1.5) W.goal = this.nearestBust(W.spin + W.vel * 0.12);
    }
    W.spin += W.vel * dt;
    W.pxPerPeg = Math.max(20, G.R * G.rx * STEP * u);
    // where each bust stands: d sockets from the front (screen angle d steps round to the right); past the sides they
    // shrink away round the back; nearer ones a little bigger
    const ox = B.x * u, oy = B.y * u;
    for (let i = 0; i < n; i++) {
      const H = W.items[i], d = (H.d = wrapTo(i - W.spin, span)), ad = Math.abs(d);
      if (ad > 2.45) { H.el.style.visibility = 'hidden'; H.slot.hide = true; continue; }
      const th = d * STEP, nz = Math.cos(th), qx = (B.dx + G.cx + G.R * Math.sin(th) * G.rx) * u, qy = (B.dy + G.cy + G.R * nz * G.ry) * u;
      const away = ad < 2 ? 1 : Math.max(0, 1 - (ad - 2) / 0.45), k = 0.82 + 0.18 * nz;
      const sz = Math.round(B.S * u * k * (0.25 + 0.75 * away)), [psx, psy, lift] = this.popOf(H.el), hide = away <= 0.05 || psx < 0.02;
      H.el.style.visibility = hide ? 'hidden' : '';
      H.slot.hide = hide || !!H.taken;
      Object.assign(H.el.style, {
        transform: `translate(${Math.round(qx - sz / 2 - ox)}px, ${Math.round(qy - sz * 0.95 - oy - lift * u)}px)${psx === 1 && psy === 1 ? '' : ` scale(${psx.toFixed(3)}, ${psy.toFixed(3)})`}`,
        width: `${sz}px`, height: `${sz}px`, zIndex: String(Math.round(30 + nz * 10)),
      });
      // each faces out from the middle, a little toward you; point at one and it turns round for you
      const hov = H.el === this.hoverEl;
      H.turn = hov ? H.turn + dt * 1.8 : H.turn + (Math.round(H.turn / (Math.PI * 2)) * Math.PI * 2 - H.turn) * Math.min(1, dt * 5);
      H.slot.ang = 0.3 + th * 0.8 + H.turn;
      H.slot.z = 11 + nz * 0.8;
      H.slot.zoom = H.el.classList.contains('trying') ? 1.06 : 1;
    }
    this.pv.sorted = false;
  }
  /** The socket nearest g that has a bust on it. */
  nearestBust(g) {
    const n = this.wig.items.length, span = Math.max(n, PEGS), r = Math.round(g);
    if (n >= span) return r;
    let best = r, bd = 1e9;
    for (let i = 0; i < n; i++) { const d = wrapTo(i - g, span), dd = Math.abs(d); if (dd < bd) { bd = dd; best = g + d; } }
    return Math.round(best);
  }
  /** Turn the stand so a bust is in front. */
  revealHead(H) {
    const W = this.wig, n = W.items.length, i = W.items.indexOf(H), from = W.goal ?? W.spin;
    if (i < 0) return;
    W.goal = Math.round(from + wrapTo(i - from, Math.max(n, PEGS)));
  }

  // ------------------------------------------------------------------------------------------ the carousel
  /** Turn it a piece (the arrows, the keys, the wheel); the arrow on that side is pressed in. */
  stepCar(d, side = d < 0 ? 'l' : 'r') {
    if (this.display !== 'carousel' || !this.car.n) return;
    const before = this.car.goal;
    this.car.step(d);
    const A = this.arrows[side];
    if (A) { A.down = 0.16; this.hopEl(A.el, true); }
    if (this.car.goal === before) { this.car.shake = 0.6; this.room.sfx('uiClick', 0.2); return; } // (a row's end)
    this.room.sfx('uiClick', 0.35);
  }
  stepCarousel(dt) {
    const C = this.car, r = this.room, u = this.u;
    if (this.display !== 'carousel' || !C.n) { if (this.locks) for (const L of this.locks) L.style.display = 'none'; return; }
    C.update(dt);
    const i = C.index, I = C.items[i];
    // a new piece in front: its plate; once it's square in front (or nearly, and slow) it's tried on you
    if (i !== this.carIdx) { this.carIdx = i; this.renderPlate(); this.mark(); }
    const off = Math.abs(C.spin - Math.round(C.spin));
    if (this.arrived && r.introDone && off < 0.3 && Math.abs(C.vel) < 5 && i !== this.triedIdx) { this.triedIdx = i; r.preview(I.it); }
    // it locks in: a burst, a bump
    if (!C.settled && off > 0.15) this.lockIdx = -1;
    if (C.settled && this.lockIdx !== i) { this.lockIdx = i; if (this.arrived && r.introDone) this.lockIn(i); }
    // sparks off the trailing side of the pieces as they swing round
    const sp = Math.abs(C.vel);
    if (sp > 0.7 && this.arrived) {
      this.sparkT += dt * Math.min(36, sp * 8);
      while (this.sparkT > 1) {
        this.sparkT -= 1;
        const vis = C.items.filter((x) => x.scr && x.model);
        const S2 = vis[Math.floor(Math.random() * vis.length)]?.scr;
        if (!S2) break;
        const side = Math.sign(C.vel), sheet = [SPARK.ember, SPARK.brass, SPARK.teal][Math.floor(Math.random() * 3)];
        this.sprite(sheet, S2.x + side * S2.r * (0.5 + Math.random() * 0.4), S2.y + (Math.random() - 0.5) * S2.r * 1.2, { life: 0.3 + Math.random() * 0.2, vx: side * (30 + Math.random() * 60) * u, vy: -(10 + Math.random() * 40) * u, g: 160 * u, s: Math.random() < 0.6 ? 2 : 1 });
      }
    }
    // the ring under the one in front gives off a slow drift of rune sparks
    const geo = this.carGeo;
    if (geo && this.arrived && (this.moteT += dt) > 0.22) {
      this.moteT = 0;
      const a = Math.random() * Math.PI * 2, rx = geo.S * 0.62, x = geo.cx + Math.cos(a) * rx, y = geo.cy + geo.S * 0.36 + Math.sin(a) * rx * 0.36;
      this.sprite(Math.random() < 0.6 ? SPARK.teal : SPARK.brass, x, y, { life: 0.9 + Math.random() * 0.5, vx: (Math.random() - 0.5) * 8 * u, vy: -(18 + Math.random() * 20) * u, frames: [3, 2, 1, 2, 3, 3] });
    }
    // a padlock hung on each piece you can't get yet
    const locks = this.locks || (this.locks = []);
    let nl = 0;
    for (const P of C.items) {
      if (!P.locked || !P.scr?.built) continue;
      let L = locks[nl];
      if (!L) { L = locks[nl] = el('i', 'kb-lock'); L.style.backgroundImage = `url(${lockArt().url})`; this.back.appendChild(L); }
      nl++;
      const k = P.scr.k > 0.75 ? 2 : 1, s2 = P.scr;
      Object.assign(L.style, { width: `${13 * u * k}px`, height: `${16 * u * k}px`, display: '' });
      L.style.transform = `translate(${Math.round(s2.x + s2.r * 0.5)}px, ${Math.round(s2.y - s2.r * 0.75 + Math.sin(C.t * 3 + P.phase) * u)}px) rotate(${(Math.sin(C.t * 2.2 + P.phase) * 0.12).toFixed(3)}rad)`;
    }
    for (let j = nl; j < locks.length; j++) locks[j].style.display = 'none';
    // pointing at a piece round the side lifts it
    for (const P of C.items) P.hov += ((P.i === this.carHover && P.i !== i ? 1 : 0) - P.hov) * Math.min(1, dt * 10);
  }
  /** A piece locks into the front: a burst on it, it bumps, the ring kicks. */
  lockIn(i) {
    const P = this.car.items[i], s = P?.scr;
    if (!s) return;
    P.bump = 1; this.car.ringKick = 1;
    this.sprite(burstSheet(), s.x, s.y, { life: 0.45, s: 2 });
    this.room.sfx('drHover', 0.35);
  }
  /** The try-on magic: sparks fly from the piece in front to the part of you it goes on, each trailing a thread. */
  threads(i, count = 6, big = false) {
    const stg = this.room.stage, P = stg?.bodyPoints?.(), s = this.car.items[i]?.scr, u = this.u;
    if (!P || !s) return;
    const to = stg.toScreen(P[PART[this.room.tab]] || P.chest);
    if (to.behind) return;
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2, x0 = s.x + Math.cos(a) * s.r * 0.5, y0 = s.y + Math.sin(a) * s.r * 0.35;
      const side = k % 2 ? 1 : -1, cx = (x0 + to.x) / 2 + side * (40 + k * 6) * u, cy = Math.min(y0, to.y) - (30 + k * 5) * u;
      const sheet = k % 3 === 0 ? SPARK.brass : k % 3 === 1 ? SPARK.teal : SPARK.ember;
      const path = (q) => { const e = 1 - (1 - q) ** 2; return { x: (1 - e) ** 2 * x0 + 2 * (1 - e) * e * cx + e * e * to.x, y: (1 - e) ** 2 * y0 + 2 * (1 - e) * e * cy + e * e * to.y }; };
      this.sprite(sheet, x0, y0, { life: big ? 0.55 : 0.45, delay: k * 0.035, path, trail: sheet, s: big || k % 2 ? 2 : 1, frames: [0, 0, 1, 1, 2, 3] });
    }
  }
  /** Bought: coins fly from the till into the piece, then a shock ring and a burst on it, and it jumps. */
  boughtFx() {
    const i = this.car.index, P = this.car.items[i], s = P?.scr, u = this.u, T = this.till;
    if (!s || !T) return;
    const g0 = { x: (T.x + GAUGE / 2) * u, y: (T.y + MONH + GAUGE / 2) * u };
    for (let k = 0; k < 9; k++) {
      const coin = pkEl(k % 3 ? 'coin100' : 'coin500', { scale: u, play: true }), x0 = g0.x + (Math.random() - 0.5) * 20 * u, y0 = g0.y;
      const cx = (x0 + s.x) / 2 + (Math.random() - 0.5) * 80 * u, cy = Math.min(y0, s.y) - (50 + Math.random() * 60) * u;
      coin.style.position = 'absolute'; coin.style.left = '0'; coin.style.top = '0'; coin.style.visibility = 'hidden';
      this.fxEl.appendChild(coin);
      const path = (q) => ({ x: (1 - q) ** 2 * x0 + 2 * (1 - q) * q * cx + q * q * s.x, y: (1 - q) ** 2 * y0 + 2 * (1 - q) * q * cy + q * q * s.y });
      this.fx.push({ e: coin, x: x0, y: y0, vx: 0, vy: 0, t: -k * 0.03, life: 0.38, kind: 'coin', path, half: 11 * u });
    }
    this.later(0.4, () => {
      const s2 = this.car.items[i]?.scr || s;
      this.sprite(shockSheet(), s2.x, s2.y, { life: 0.5, s: 1 });
      this.sprite(burstSheet(), s2.x, s2.y, { life: 0.45, s: 2, delay: 0.05 });
      for (let k = 0; k < 14; k++) { const a = Math.random() * Math.PI * 2, v = (90 + Math.random() * 120) * u; this.sprite([SPARK.brass, SPARK.ember][k % 2], s2.x, s2.y, { life: 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60 * u, g: 260 * u, s: k % 3 ? 1 : 2, delay: 0.04 }); }
      if (P) P.bump = 1;
      this.car.ringKick = 1.5;
    });
  }
  /** Run fn in s seconds on the salon's own clock. */
  later(s, fn) { (this.timers ||= []).push([this.t + s, fn]); }
  /** A pixel sprite from a frame strip ({ url, fw, fh, n }) at a screen point (its centre): it plays through its frames
   *  over its life, flying (vx, vy, gravity g) or along a path (path(q) -> { x, y }, q 0..1), dropping a trail of small
   *  sparks if trail is a strip. s: a whole-number scale on top of --u. frames: which frame at each step of its life. */
  sprite(sheet, x, y, { life = 0.4, vx = 0, vy = 0, g = 0, s = 1, delay = 0, path = null, trail = null, frames = null } = {}) {
    if (this.fx.length > 220) return;
    const e = el('i', 'kb-sp'), k = this.u * s, w = sheet.fw * k, h = sheet.fh * k;
    Object.assign(e.style, { width: `${w}px`, height: `${h}px`, backgroundImage: `url(${sheet.url})`, backgroundSize: `${sheet.fw * sheet.n * k}px ${h}px`, visibility: 'hidden' });
    this.fxEl.appendChild(e);
    this.fx.push({ e, x: x - w / 2, y: y - h / 2, vx, vy, g, t: -delay, life, kind: 'sheet', n: sheet.n, fw: w, half: w / 2, halfH: h / 2, path, trail, frames, trailT: 0 });
  }

  // ------------------------------------------------------------------------------------------ the frame's moving parts
  /** The arrows: pressed in while held or just after a step (their art swaps), else up. */
  stepArrows(dt) {
    for (const k of ['l', 'r']) {
      const A = this.arrows[k];
      A.down = Math.max(0, A.down - dt);
      const pressed = A.held || A.down > 0;
      if (pressed !== A.pressed || !A.drawn) { A.pressed = pressed; A.drawn = true; this.art(A.el, arrowArt(k, pressed)); }
    }
  }
  clampGoal() { const i = Math.max(0, TABS.findIndex((t) => t.id === this.room.tab)), S = this.shelf; return S ? S.x0 + i * this.cw + Math.floor(this.cw / 2) - 11 : 0; }
  placeClamp(instant = false) { if (instant || this.clamp.x == null) { this.clamp.x = this.clampGoal(); this.clamp.v = 0; } }
  /** The clamp slides along the pipe to the active category (a spring: it overshoots and settles), the valve wheel
   *  spinning as it goes, a little jolt when it lands. */
  stepClamp(dt) {
    const C = this.clamp, S = this.shelf, u = this.u;
    if (!S) return;
    const goal = this.clampGoal(), was = Math.abs(C.v);
    C.v += ((goal - C.x) * 90 - C.v * 13) * dt;
    C.x += C.v * dt;
    if (Math.abs(goal - C.x) < 0.3 && Math.abs(C.v) < 2) { if (was > 8) C.squash = 1; C.x = goal; C.v = 0; }
    C.squash = Math.max(0, C.squash - dt * 4);
    const jolt = Math.round(Math.sin(C.squash * Math.PI) * 1.5);
    this.clampEl.style.transform = `translate(${Math.round(C.x) * u}px, ${(S.top + jolt) * u}px)`;
    const W = this.wheel;
    W.turn += Math.abs(C.v) * dt * 0.35;
    const f = Math.floor(W.turn) % WHEEL_FRAMES;
    if (f !== W.f || !W.drawn) { W.f = f; W.drawn = true; this.wheelEl.style.backgroundPositionX = `${-f * 24 * u}px`; this.wheelEl.style.backgroundSize = `${24 * WHEEL_FRAMES * u}px ${24 * u}px`; }
  }
  /** The gauge's needle swings to your money (a spring, with the faint tremble of a live gauge); redrawn when it moves
   *  a hair. */
  stepGauge(dt) {
    const G = this.gauge;
    if (G.v == null) { G.v = G.goal; G.vel = 0; }
    G.vel += ((G.goal - G.v) * 70 - G.vel * 8) * dt;
    G.v += G.vel * dt;
    const shown = G.v + Math.sin(this.t * 31) * 0.0016 + Math.sin(this.t * 7.3) * 0.0012;
    const key = `${Math.round(shown * 700)}|${G.mark == null ? '-' : G.mark.toFixed(3)}|${G.ok}`;
    if (key !== G.drawn) { G.drawn = key; drawNeedle(this.needleEl, shown, G.mark, G.ok); }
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
    const R = this.display === 'line' && this.rackBox, w = this.catNameEl.offsetWidth;
    if (this.display === 'carousel') { this.catNameEl.style.transform = `translate(${(S.x + 2) * u}px, ${Math.round((S.y - 4) * u - this.catNameEl.offsetHeight)}px)`; return; }
    const cx = Math.max((S.x + 6 + c.i * this.cw + this.cw / 2 - 1) * u, (R ? R.x + R.w + 4 : 8) * u + w / 2); // (clear of the rack)
    this.catNameEl.style.transform = `translate(${Math.round(cx - w / 2)}px, ${Math.round((S.y - 4) * u - this.catNameEl.offsetHeight)}px)`;
  }

  // ------------------------------------------------------------------------------------------ the bell, the till
  /** Press the bell: 'ding' (it bounces), 'pay' (it bounces, your money pops) or 'thunk' (short: it shakes). */
  ring(kind = 'ding') {
    this.bell.t = 0; this.bell.kind = kind;
    if (kind === 'pay') { setTimeout(() => this.pop(this.yenEl), 180); if (this.display === 'carousel') this.boughtFx(); }
  }
  /** The bell's slap: squashed flat, a bounce up and a wobble ('thunk': a shake). */
  stepBell(dt) {
    const B = this.bell, t = (B.t += dt), u = this.u;
    if (t > 0.55) { if (B.moved) { B.moved = false; this.bellEl.style.transform = ''; } return; }
    let sx = 1, sy = 1, dx = 0, dy = 0;
    if (t < 0.5) {
      if (B.kind === 'thunk') dx = Math.sin(t * 60) * (0.5 - t) * 6 * u;
      else { const q = t / 0.5; sy = 1 - 0.25 * Math.sin(Math.min(1, q * 4) * Math.PI) * (q < 0.25 ? 1 : 0) + 0.1 * Math.sin(q * Math.PI * 3) * (1 - q); sx = 2 - sy; dy = -Math.max(0, Math.sin((q - 0.15) * Math.PI * 1.4)) * 6 * u * (q > 0.15 ? 1 : 0); }
    }
    B.moved = true;
    this.bellEl.style.transform = `translate(${Math.round(dx)}px, ${Math.round(dy)}px) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  }

  // ------------------------------------------------------------------------------------------ the Stand's hand
  /** A piece was picked: the Stand's hand snatches it and flings it on you; colours tip their bottle; locked: a shake. */
  picked(it, st) {
    if (this.display === 'carousel') {
      const i = this.car.items.findIndex((I) => I.it === it);
      if (i < 0) return;
      if (i !== this.car.index) this.car.goTo(i);
      if (st === 'locked') { this.car.shake = 1; return; }
      this.car.items[i].bump = 1;
      this.threads(i, 10, true);
      return;
    }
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
      if (f.kind === 'sheet' || f.kind === 'coin') {
        const q = Math.min(1, f.t / f.life);
        if (f.path) { const p = f.path(q); f.x = p.x - f.half; f.y = p.y - (f.halfH ?? f.half); }
        else { f.vy += (f.g || 0) * dt; f.x += f.vx * dt; f.y += f.vy * dt; }
        f.e.style.transform = `translate(${Math.round(f.x)}px, ${Math.round(f.y)}px)`;
        if (f.kind === 'sheet') {
          const fr = f.frames ? f.frames[Math.min(f.frames.length - 1, Math.floor(q * f.frames.length))] : Math.min(f.n - 1, Math.floor(q * f.n));
          if (fr !== f.fr) { f.fr = fr; f.e.style.backgroundPositionX = `${-fr * f.fw}px`; }
          // (a thread: small sparks left behind along the way)
          if (f.trail && (f.trailT += dt) > 0.035 && q < 0.95) { f.trailT = 0; this.sprite(f.trail, f.x + f.half, f.y + f.halfH, { life: 0.22, frames: [2, 3] }); }
        }
        continue;
      }
      {
        const soft = f.kind === 'puff' || f.kind === 'glint', N = f.kind === 'puff' ? PUFF_FRAMES : f.kind === 'glint' ? GLINT_FRAMES : 0;
        f.vy += (f.g || 0) * dt; f.vx *= Math.exp(-dt * (soft ? 5 : 0.5)); f.vy *= soft ? Math.exp(-dt * 5) : 1;
        f.x += f.vx * dt; f.y += f.vy * dt;
        f.e.style.transform = `translate(${Math.round(f.x)}px, ${Math.round(f.y)}px)`;
        if (N) f.e.style.setProperty('--f', String(Math.min(N - 1, Math.floor((f.t / f.life) * N))));
      }
    }
    this.fx = this.fx.filter((f) => { if (f.t < f.life) return true; f.e.remove(); return false; });
  }
  pop(e) { e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); }

  /** The try-on glint: a few small pixel glints on the part of you that just changed (pointing at a piece: no hand, no
   *  puff), kept light. */
  shimmer() {
    if (this.display === 'carousel') { if (this.t - (this.glintT ?? -9) > 0.2) { this.glintT = this.t; this.threads(this.car.index, 6); } return; }
    const stg = this.room.stage, P = stg?.bodyPoints?.(), u = this.u;
    if (!P || this.t - (this.glintT ?? -9) < 0.12) return;
    this.glintT = this.t;
    const s = stg.toScreen(P[PART[this.room.tab]] || P.chest);
    if (!s || s.behind) return;
    for (let i = 0; i < 4; i++) {
      const e = el('i', 'kb-glint'), a = (i / 4) * Math.PI * 2 + Math.random() * 1.2, r = (7 + Math.random() * 13) * u;
      e.style.visibility = 'hidden';
      this.fxEl.appendChild(e);
      this.fx.push({ e, x: s.x + Math.cos(a) * r - 5.5 * u, y: s.y + Math.sin(a) * r * 0.8 - 5.5 * u, vx: 0, vy: -14 * u, t: -i * 0.045, life: 0.3, kind: 'glint' });
    }
  }

  // ------------------------------------------------------------------------------------------ pop and hop
  /** Pop a piece in after delay s (held until arrive() while the UI isn't on yet). css: it's placed by left / top, so its
   *  pop goes on its own scale / translate properties; otherwise its step folds popOf() into its transform. */
  popIn(e, delay = 0, css = false) {
    if (!e) return;
    const P = this.pops.get(e) || { hop: 9 };
    Object.assign(P, { dir: 1, t: -delay, delay, css, held: !this.arrived });
    this.pops.set(e, P);
    if (css) this.popCSS(e);
  }
  popOut(e, delay = 0, css = false) {
    if (!e) return;
    const P = this.pops.get(e) || { hop: 9 };
    if (P.dir < 0) return;
    Object.assign(P, { dir: -1, t: -delay, css: css || !!P.css, held: false });
    this.pops.set(e, P);
  }
  /** Point at a piece: it hops (not while it's still popping in). */
  hopEl(e, css = false) {
    if (!e) return;
    const P = this.pops.get(e);
    if (!P) this.pops.set(e, { dir: 1, t: POP_IN, hop: 0, css });
    else if (P.dir > 0 && !P.held && P.t > POP_IN * 0.8 && P.hop > HOP * 0.7) P.hop = 0;
  }
  /** A piece's [sx, sy, lift (texels)] right now. */
  popOf(e) {
    const P = this.pops.get(e);
    if (!P) return ONE;
    if (P.held) return [0, 0, 0];
    const [sx, sy] = popAt(P.dir, P.t), [hx, hy, lift] = hopAt(P.hop);
    return [sx * hx, sy * hy, lift];
  }
  popCSS(e) {
    const [sx, sy, lift] = this.popOf(e);
    e.style.scale = sx === 1 && sy === 1 ? '' : `${sx.toFixed(3)} ${sy.toFixed(3)}`;
    e.style.translate = lift ? `0 ${Math.round(-lift * (this.u || 2))}px` : '';
  }
  stepPops(dt) {
    for (const [e, P] of this.pops) {
      if (!P.held) { P.t += dt; P.hop += dt; }
      if (P.css) this.popCSS(e);
      const done = P.dir > 0 && !P.held && P.t >= POP_IN && P.hop >= HOP;
      if (done || !e.isConnected) this.pops.delete(e);
    }
  }
  /** The UI comes on: everything waiting pops in, in its order (the page's pieces just after the fixed ones start). */
  arrive() {
    if (this.arrived) return;
    this.arrived = true;
    for (const P of this.pops.values()) if (P.held) { P.held = false; P.t = -P.delay; }
    if (this.car.appear.held) this.car.appear = { dir: 1, t: -0.1, held: false };
  }
  /** The salon closes: every piece pops out in a quick ripple. */
  depart() {
    let i = 0;
    const d = () => Math.min(0.12, i++ * 0.006);
    for (const C of this.line.items) if (C.el.style.visibility !== 'hidden') this.popOut(C.el, d());
    for (const H of this.wig.items) this.popOut(H.el, d());
    for (const b of this.bottles) this.popOut(b.el, d(), true);
    for (const [e, , css] of this.fixed) this.popOut(e, d(), css);
    if (this.display === 'carousel') this.car.appear = { dir: -1, t: 0, held: false };
  }

  // ------------------------------------------------------------------------------------------ per frame
  frame(dt) {
    this.t += dt;
    const u = this.u, r = this.room;
    if (this.swapAt && this.t >= this.swapAt) this.renderPage(true); // (the old page has popped out: the new one)
    this.stepPops(dt);
    if (this.timers?.length) { const due = this.timers.filter(([t]) => t <= this.t); this.timers = this.timers.filter(([t]) => t > this.t); for (const [, fn] of due) fn(); }
    if (this.display === 'line') this.stepLine(dt);
    if (this.display === 'wig') this.stepWig(dt);
    this.stepBottles(dt);
    this.stepCats(dt);
    this.stepBell(dt);
    this.stepCarousel(dt);
    this.stepArrows(dt);
    this.stepClamp(dt);
    this.stepGauge(dt);
    this.stepFly(dt);
    this.stepFx(dt);
    this.placeLabel();
    if (r.ready && !r.stage?.noRender) this.pv.frame(dt);
  }

  // ------------------------------------------------------------------------------------------ the floating name
  placeLabel() {
    if (this.display === 'carousel' && this.carHover >= 0 && this.carHover !== this.car.index && this.hoverEl === this.carEl) { this.placeCarLabel(); return; }
    const e = this.hoverEl || (document.activeElement?.closest?.('.kb-card, .kb-head, .kb-bottle, .kb-cat') || null);
    const it = e?.dataset.uid ? this.room.items?.get(e.dataset.uid) : null, c = e?.dataset.tab ? TAB_BY_ID[e.dataset.tab] : null;
    const card = !!it && e.classList.contains('kb-card');
    if (card !== !!this.catHid) { this.catHid = card; this.catNameEl.classList.toggle('hid', card); }
    if (!it && !c) { if (this.labelOn) { this.labelOn = false; this.labelEl.classList.remove('on'); } return; }
    const r = this.room, key = (it?.uid || c?.id) + '|' + r.sel + '|' + r.confirm + '|' + (it ? r.saved[it.key] : '');
    if (key !== this.labelKey) {
      this.labelKey = key;
      let name = '', sub = '';
      if (c) { name = c.name; const C = counts(r.game, r.owned)[c.id]; sub = C ? `${C.own} of ${C.total} collected` : 'Free to change'; }
      else {
        const H = this.wig.items.find((h) => h.it === it), st = status(r.game, it, r.owned), worn = (r.saved[it.key] ?? null) === it.value;
        name = it.name;
        sub = worn ? 'Wearing' : st === 'shop' ? `${yen(it.c.price)} · ring the bell` : st === 'free' ? 'Free · click to keep' : st === 'locked' ? shortHow(r.game, it.c) : it.kind === 'cos' ? (r.isNew(it.value) ? 'New · yours' : 'Yours') : H?.sec || (it.kind === 'swatch' ? 'Colour' : '');
      }
      this.labelEl.querySelector('b').textContent = name;
      this.labelEl.querySelector('span').textContent = sub;
    }
    if (!this.labelOn) { this.labelOn = true; this.labelEl.classList.add('on'); }
    const q = e.getBoundingClientRect(), w = this.labelEl.offsetWidth, h = this.labelEl.offsetHeight, u = this.u;
    let x = q.left + q.width / 2 - w / 2, y;
    if (e.classList.contains('kb-cat')) y = q.top - h - 4 * u;
    else if (e.classList.contains('kb-bottle')) { x = q.left - w - 4 * u; y = q.top + q.height / 2 - h / 2; }
    else if (e.classList.contains('kb-head')) y = q.top + q.height * 0.1 - h;
    else { x = this.rect.x + this.rect.w / 2 - w / 2; y = (this.shelf.y - 12) * u - h; } // (a card: low in the middle, over your legs, where the category's name was)
    x = clamp(x, 4 * u, innerWidth - w - 4 * u); y = clamp(y, 4 * u, innerHeight - h - 4 * u);
    this.labelEl.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  /** The name of the piece you point at round the side of the carousel, floating over it. */
  placeCarLabel() {
    const r = this.room, P = this.car.items[this.carHover], s = P?.scr, u = this.u;
    if (!s) { if (this.labelOn) { this.labelOn = false; this.labelEl.classList.remove('on'); } return; }
    const it = P.it, key = `car|${it.uid}|${r.saved[it.key]}`;
    if (key !== this.labelKey) {
      this.labelKey = key;
      const st = status(r.game, it, r.owned), worn = (r.saved[it.key] ?? null) === it.value;
      this.labelEl.querySelector('b').textContent = it.name;
      this.labelEl.querySelector('span').textContent = worn ? 'Wearing' : st === 'shop' ? yen(it.c.price) : st === 'free' ? 'Free' : st === 'locked' ? 'Locked' : 'Yours';
    }
    if (!this.labelOn) { this.labelOn = true; this.labelEl.classList.add('on'); }
    const w = this.labelEl.offsetWidth, h = this.labelEl.offsetHeight;
    const x = clamp(s.x - w / 2, 4 * u, innerWidth - w - 4 * u), y = clamp(s.y - s.r - h - 4 * u, 4 * u, innerHeight - h - 4 * u);
    this.labelEl.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  /** Rects Haiko's floating lines keep clear of (CSS px). */
  keepOut() {
    const out = [];
    const add = (e) => { if (!e) return; const q = e.getBoundingClientRect(); if (q.width > 0 && q.height > 0) out.push(q); };
    if (this.labelOn) add(this.labelEl);
    if (this.display === 'line') add(this.lineEl);
    if (this.display === 'wig' && this.wigBox) add(this.wigEl);
    if (this.display === 'carousel') { add(this.carEl); add(this.plateEl); add(this.arrowL); add(this.arrowR); }
    if (this.bottles.length) add(this.trolEl);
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
      const a = e.target.closest('[data-act]');
      if (a) {
        if (a.dataset.act === 'close') this.leave();
        else if (a.dataset.act === 'bell') r.bell();
        else if (a.dataset.act === 'prev' || a.dataset.act === 'next') this.stepCar(a.dataset.act === 'next' ? 1 : -1);
        else if (a.dataset.act === 'pgup' || a.dataset.act === 'pgdn') this.goPage((this.line.next ?? this.line.page) + (a.dataset.act === 'pgdn' ? 1 : -1));
        return;
      }
      if (e.target === this.carEl) {
        // the carousel: the one in front is kept; one round the side comes round to the front
        const i = this.car.pick(e.clientX, e.clientY);
        if (i >= 0 && i === this.car.index) r.choose(this.car.items[i].it);
        else if (i >= 0) { this.car.goTo(i); r.sfx('uiClick', 0.35); }
        return;
      }
      const it = e.target.closest('[data-uid]');
      if (it) r.choose(r.items?.get(it.dataset.uid));
    });
    host.addEventListener('pointerover', (e) => {
      if (e.pointerType === 'touch') return;
      const t = e.target.closest('.kb-card, .kb-head, .kb-bottle, .kb-cat, .kb-sign, .kb-bell, .kb-pg, .kb-arrow, .kb-car');
      if (t === this.hoverEl) return;
      this.hoverEl = t;
      // (the carousel keeps the piece in front on you whatever else you point at)
      const car = this.display === 'carousel';
      if (t === this.carEl) return;
      if (t?.classList.contains('kb-arrow')) { this.hopEl(t, true); r.sfx('uiHover', 0.2); return; }
      if (car) { if (t?.classList.contains('kb-cat')) { const c = this.cats.find((x) => x.el === t); if (c) { c.jig = 1; r.sfx('uiHover', 0.25); } } if (t) this.hopEl(t, true); return; }
      if (!t) { r.preview(null); return; }
      // (everything you point at hops; a piece is tried on you at once)
      if (t.classList.contains('kb-cat')) { const c = this.cats.find((x) => x.el === t); if (c) { c.jig = 1; r.sfx('uiHover', 0.25); } this.hopEl(t, true); r.preview(null); return; }
      if (t.classList.contains('kb-sign')) { this.hopEl(t, true); r.preview(null); return; }
      if (t.classList.contains('kb-bell') || t.classList.contains('kb-pg')) { this.hopEl(t, true); r.preview(null); return; }
      const b = this.bottles.find((x) => x.el === t);
      if (b) { b.wob = 1; this.hopEl(t, true); }
      if (!b) this.hopEl(t);
      r.preview(r.items?.get(t.dataset.uid));
    });
    host.addEventListener('pointerout', (e) => {
      const t = e.target.closest('.kb-card, .kb-head, .kb-bottle, .kb-cat, .kb-sign, .kb-bell, .kb-pg, .kb-arrow, .kb-car');
      if (!t || t.contains(e.relatedTarget)) return;
      if (t === this.carEl) this.carHover = -1;
      if (t === this.hoverEl) { this.hoverEl = null; if (!t.classList.contains('kb-cat') && this.display !== 'carousel') r.preview(null); }
    });
    // keyboard focus counts as pointing (the pad too: moveFocus())
    host.addEventListener('focusin', (e) => {
      const t = e.target.closest('[data-uid]');
      if (!e.target.matches?.(':focus-visible') || this.display === 'carousel') return;
      if (!t) { if (!this.hoverEl) r.preview(null); return; }
      r.preview(r.items?.get(t.dataset.uid));
    });
    // the rack: scroll or drag up and down flips its pages (a notch a flip); the wig stand: scroll or drag spins it
    const wheel = (e) => {
      e.preventDefault();
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (this.display === 'line') { if (Math.abs(d) > 1 && this.t - (this.wheelT ?? -9) > 0.3) { this.wheelT = this.t; this.goPage((this.line.next ?? this.line.page) + Math.sign(d)); } }
      else { this.wig.goal = null; this.wig.vel = clamp(this.wig.vel + d * 0.016, -14, 14); }
    };
    this.lineEl.addEventListener('wheel', wheel, { passive: false });
    this.wigEl.addEventListener('wheel', wheel, { passive: false });
    let drag = null;
    const down = (e) => { drag = { x: e.clientX, x0: e.clientX, y0: e.clientY, id: e.pointerId, moved: 0, t: e.timeStamp }; this.dragged = false; };
    const move = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, rack = this.display === 'line';
      drag.moved = Math.max(drag.moved, rack ? Math.abs(e.clientY - drag.y0) : Math.abs(e.clientX - drag.x0));
      if (drag.moved > 6) {
        if (!this.dragged) { this.dragged = true; e.currentTarget.setPointerCapture?.(e.pointerId); }
        if (rack) { const dy = e.clientY - drag.y0; if (Math.abs(dy) > 24 * this.u) { drag.y0 = e.clientY; this.goPage((this.line.next ?? this.line.page) - Math.sign(dy)); } }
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
    this.bindCarousel();
  }

  /** The carousel's own input: drag it round (it carries on when flung, then springs to a piece), scroll to step it,
   *  point at a piece round the side to lift it; the arrows look pressed while held. */
  bindCarousel() {
    const C = this.car, E = this.carEl;
    let drag = null;
    E.addEventListener('pointerdown', (e) => { drag = { x0: e.clientX, x: e.clientX, id: e.pointerId, moved: 0, t: e.timeStamp }; this.dragged = false; });
    E.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) {
        const i = C.pick(e.clientX, e.clientY);
        if (i !== this.carHover) { this.carHover = i; if (i >= 0 && i !== C.index) this.room.sfx('uiHover', 0.2); }
        E.style.cursor = i >= 0 ? 'pointer' : 'grab';
        return;
      }
      drag.moved = Math.max(drag.moved, Math.abs(e.clientX - drag.x0));
      if (drag.moved > 6) {
        if (!this.dragged) { this.dragged = true; E.setPointerCapture?.(e.pointerId); }
        const per = Math.max(20, (this.carGeo?.X || 200) * 0.58), dt = Math.max(4, e.timeStamp - drag.t) / 1000;
        C.drag(-(e.clientX - drag.x) / per, dt);
      }
      drag.x = e.clientX; drag.t = e.timeStamp;
    });
    const up = (e) => {
      if (drag && this.dragged) C.release(e.timeStamp - drag.t > 90);
      drag = null; setTimeout(() => { this.dragged = false; }, 0);
    };
    E.addEventListener('pointerup', up); E.addEventListener('pointercancel', up);
    E.addEventListener('wheel', (e) => {
      e.preventDefault();
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(d) > 1 && this.t - (this.wheelT ?? -9) > 0.14) { this.wheelT = this.t; this.stepCar(Math.sign(d)); }
    }, { passive: false });
    for (const k of ['l', 'r']) {
      const A = this.arrows[k];
      A.el.addEventListener('pointerdown', () => { A.held = true; });
      for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) A.el.addEventListener(ev, () => { A.held = false; });
    }
  }

  /** Leave: it pops, and you go. */
  leave() {
    if (this.leaving) return;
    this.leaving = true;
    this.pop(this.signEl);
    this.room.sfx('uiClick', 0.6);
    setTimeout(() => this.room.close(), 380);
  }

  /** Every focusable piece, by group: the pieces (rack or stand), the colours, the categories. */
  groups() {
    const g = [];
    if (this.display === 'carousel') g.push([this.carEl]);
    if (this.display === 'line') g.push(this.line.items.map((c) => c.el));
    if (this.display === 'wig') g.push(this.wig.items.map((h) => h.el));
    if (this.bottles.length) g.push(this.bottles.map((b) => b.el));
    g.push(this.cats.map((c) => c.el));
    return g;
  }
  /** Keyboard / pad focus: left and right along a group, up and down between groups. */
  moveFocus([dx, dy]) {
    const G = this.groups(), cur = document.activeElement;
    // the carousel: left and right turn it (unless you're along the categories)
    if (this.display === 'carousel' && dx && !this.cats.some((c) => c.el === cur)) { this.stepCar(dx); if (cur !== this.carEl) this.carEl.focus({ preventScroll: true }); return; }
    let gi = G.findIndex((g) => g.includes(cur)), i = gi >= 0 ? G[gi].indexOf(cur) : -1;
    if (gi < 0) { gi = 0; i = -1; }
    if (dy) { gi = clamp(gi + dy, 0, G.length - 1); const g = G[gi]; const on = g.findIndex((e) => e.classList.contains('worn') || e.classList.contains('on')); i = on >= 0 ? on : 0; }
    else { const g = G[gi]; i = i < 0 ? 0 : (i + dx + g.length) % g.length; }
    const e = G[gi][i];
    if (!e) return;
    e.focus({ preventScroll: true });
    const L = this.line.items.find((c) => c.el === e); if (L) { this.revealCard(L); this.hopEl(e); }
    const H = this.wig.items.find((h) => h.el === e); if (H) { this.revealHead(H); this.hopEl(e); }
    const b = this.bottles.find((x) => x.el === e); if (b) { b.wob = 0.8; this.hopEl(e, true); }
    const c = this.cats.find((x) => x.el === e); if (c) { c.jig = 1; this.hopEl(e, true); }
    // (the pad's focus tries a piece on like pointing does; a category puts back what you wear)
    if (!this.hoverEl && this.display !== 'carousel') this.room.preview(e.dataset.uid ? this.room.items?.get(e.dataset.uid) : null);
    this.room.sfx('uiHover', 0.25);
  }
  /** Enter / A on the focused thing. */
  activate(e) {
    if (!e) return false;
    if (e.dataset.tab) { this.room.setTab(e.dataset.tab); return true; }
    if (e === this.carEl) { const I = this.car.items[this.car.index]; if (I) this.room.choose(I.it); return true; }
    if (e.dataset.uid) { this.room.choose(this.room.items?.get(e.dataset.uid)); return true; }
    if (e.dataset.act) { e.click(); return true; }
    return false;
  }
  /** Bring a piece into view by uid (debug, tests). */
  reveal(uid) {
    if (this.display === 'carousel') { const i = this.car.items.findIndex((I) => I.it.uid === uid); if (i >= 0) { this.car.goTo(i); return this.carEl; } }
    const L = this.line.items.find((c) => c.it.uid === uid); if (L) { this.revealCard(L); return L.el; }
    const H = this.wig.items.find((h) => h.it.uid === uid); if (H) { this.revealHead(H); return H.el; }
    return this.bottles.find((b) => b.it.uid === uid)?.el || null;
  }
  elOf(uid) { return this.room.root?.querySelector(`[data-uid="${CSS.escape(uid)}"]`) || null; }

  dispose() {
    this.disposed = true;
    for (const f of this.fx) f.e.remove();
    this.fx = [];
    if (this.room.stage) this.room.stage.preRender = null;
    this.car.dispose();
    this.pv.dispose();
  }
}

function rectOf(e) { const q = e.getBoundingClientRect(); return { x: q.left, y: q.top, w: q.width, h: q.height }; }
function shortHow(game, c) {
  const h = howTo(game, c);
  return h.kind === 'level' ? `Shop level ${h.prog?.max}` : `${SHORT_HOW[h.kind] || h.label}${h.text && h.kind !== 'itch' ? ': ' + h.text : ''}`;
}
