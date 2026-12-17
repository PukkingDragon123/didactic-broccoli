// Kaburagi's UI: the barbershop's own things, loose over the 3D room, you big in the middle (src/dressing/DressingRoom.js
// drives it). No panels and no boxes: every UI piece is hand-pixelled (src/dressing/pixui.js) and every icon in them is
// one of our real 3D models turning live (src/dressing/previews.js); every word is floating pixel type with a hard ink
// outline. Every piece pops in when it arrives (staggered, a springy overshoot, stretched as it grows and squashed as it
// settles) and pops out when it goes; pointing at one makes it hop.
//   the trolley tray along the bottom  the categories as salon objects (3D): scissors (hair), a dye bottle (colour), a
//                                      hand mirror (face), tonic (skin), the bathroom scale (build), a hat on its stand,
//                                      specs on a nose stand, a shirt on its hanger, trousers on a clip hanger, a shoe, a
//                                      bag. Point: it jiggles. Click: it hops (squash and stretch), the others duck, its
//                                      name pops up over it.
//   the clothesline across the top     clothes, hats, glasses, shoes, bags and builds pegged on in die-cut enamel cards
//                                      that swing on their pegs; scroll or drag yanks the line along and they swing.
//   the wig turntable                  hair and faces: busts (3D) on a hand-pixelled walnut lazy Susan, low on the right,
//                                      seen from a little above, five at a time; spin it (drag, fling, scroll, arrows):
//                                      it carries on, then springs back to a bust square in front.
//   the dye trolley on the right       the colours: dye bottles (3D) that wobble when you point and tip and glug when
//                                      picked.
//   the Stand's hand                   picking a piece: Stroke of Midnight's gloved hand shoots in, snatches it off the line
//                                      and flings it on you in a pixel puff. Just pointing at one tries it on you at once
//                                      (a light glint, no hand); moving off puts back what you wear.
//   tin tags                           prices: a tin tag swings off every card for sale (red enamel, the price floating
//                                      beside it); a free piece's is jade, FREE.
//   the brass bell and the purse       buying: slap the bell (it bounces and dings: once to hear the price, again to pay),
//                                      coins hop out into the purse.
//   the OPEN sign (top left)           leave: it flips to CLOSED.       the steamer (top right): its gauge is your
//   the tape measure (left)            the camera: Head / Body / Full / Feet.    collection count.
// Haiko says the descriptions and prices out loud (floating speech). The piece under the pointer or the keyboard focus
// gets a floating name. Everything is laid out on an art grid of --u screen pixels per texel (2 at 720p, 3 at 1080p).
//   const ui = new SalonUI(room, hostEl);  ui.layout() -> the rect you're framed in;  ui.render();  ui.frame(dt)
//   ui.arrive() (the pieces pop in)  ui.depart() (they pop out)  ui.shimmer() (the try-on glint on you)
import { card, SHAPE_OF, RIM, trolley as trolleyArt, tray as trayArt, rope, drop, installPixUI, PUFF_FRAMES, GLINT_FRAMES, ttGeom, drawTurntable, drawGauge, GAUGE } from './pixui.js';
import { Previews, isPerson } from './previews.js';
import { TABS, TAB_BY_ID, sections, itemsOf, status, howTo, counts } from './catalog.js';
import { COSMETIC_BY_ID } from '../people/cosmetics.js';
import { STYLIST } from './stylist.js';
import { loadPixelKit, pkEl } from '../ui/pixelkit.js';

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
// where a piece lands on you (the Stand's fling) and the zoom marks on the tape
const PART = { hair: 'top', face: 'head', hats: 'top', glasses: 'head', tops: 'chest', body: 'chest', skin: 'chest', bottoms: 'hips', shoes: 'feet', bags: 'chest', hairCol: 'top' };
const MARKS = [['head', 'Head'], ['upper', 'Body'], ['full', 'Full'], ['feet', 'Feet']];
const MARK_OF = { head: 'head', upper: 'upper', back: 'upper', full: 'full', legs: 'feet', feet: 'feet' };
// the wig turntable (pixui.js ttGeom / drawTurntable): its sockets, and the plain charcoal top the busts wear (so your
// own colours stay on you)
const BUST = { top: 'tee', topCol: 'charcoal' }; // (dark: a white collar would ring each neck where the bust is cut)
const PEGS = 8, STEP = (Math.PI * 2) / PEGS;
const wrapTo = (d, n) => ((((d % n) + n * 1.5) % n) - n / 2);
/** How a tab's pieces are shown: on the line, on the wig turntable (hair, faces), or only as colours. */
const displayOf = (tab, secs) => (!secs.some((x) => x.kind === 'cards') ? 'none' : tab === 'hair' || tab === 'face' ? 'wig' : 'line');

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
      <button class="kb-sign" data-act="close" aria-label="${inWorld ? 'Get up and go' : 'Leave the barbershop'}"><i class="kb-sign-art"></i><b class="kb-sign-t">OPEN</b><span class="kb-sign-k">営業中</span></button>
      <div class="kb-steamer" role="img"><i class="kb-steamer-art"></i><canvas class="kb-gauge" width="13" height="13"></canvas></div>
      <div class="kb-line" role="listbox" aria-orientation="horizontal"><canvas class="kb-rope" aria-hidden="true"></canvas><div class="kb-cards"></div></div>
      <div class="kb-wig" role="listbox" aria-orientation="horizontal"><canvas class="kb-disc" aria-hidden="true"></canvas><div class="kb-heads"></div></div>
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
      signEl: $('.kb-sign'), signT: $('.kb-sign-t'), signK: $('.kb-sign-k'), steamEl: $('.kb-steamer'), steamArt: $('.kb-steamer-art'), gaugeEl: $('.kb-gauge'), discEl: $('.kb-disc'), lineEl: $('.kb-line'), ropeEl: $('.kb-rope'), cardsEl: $('.kb-cards'),
      wigEl: $('.kb-wig'), headsEl: $('.kb-heads'), trolEl: $('.kb-trolley'), trolArt: $('.kb-trolley-art'), bottlesEl: $('.kb-bottles'),
      shelfEl: $('.kb-shelf'), shelfArt: $('.kb-shelf-art'), tapeEl: $('.kb-tape'), hookEl: $('.kb-tape-hook'), caseEl: $('.kb-tape-case'), stripEl: $('.kb-tape-strip'),
      bellEl: $('.kb-bell'), purseEl: $('.kb-purse'), pricesEl: $('.kb-prices'), secsEl: $('.kb-secs'), catNameEl: $('.kb-catname'),
      countEl: $('.kb-count'), yenEl: $('.kb-yen'), marksEl: $('.kb-marks'), leaveEl: $('.kb-leave'), labelEl: $('.kb-label'),
      handEl: $('.kb-hand'), armEl: $('.kb-arm'), gloveEl: $('.kb-glove'), fxEl: $('.kb-fx'),
    });
    room.sayEl = $('.sl-say'); room.capEl = $('.sl-caption'); room.hintEl = $('.sl-hint'); room.toastEl = $('.sl-toast'); room.tryEl = $('.kb-trying');
    // the fixed pieces (hand-pixelled): the sign swings and flips, the steamer's needle, the bell's bounce
    this.sign = { sw: 0, om: 0, flip: 0, goal: 0, face: 'open' };
    this.steam = { k: 0, goal: 0, drawn: -1 };
    this.bell = { t: 9, kind: 'ding' };
    // the wig turntable: drawn live (layout(), stepWig())
    this.disc = { G: null, ang: 0, drawn: null };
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
    loadPixelKit().then(() => { if (!this.disposed) this.purseEl.appendChild(this.purse = pkEl('purse', { scale: this.u || 2 })); });
    this.line = { items: [], off: 0, goal: 0, vel: 0, acc: 0, total: 0 };
    this.wig = { items: [], spin: 0, vel: 0, goal: null, pxPerPeg: 60 };
    this.bottles = [];
    this.fx = [];
    this.fly = null;
    // the fixed pieces and when they pop in once the UI comes on (s); css: placed by left / top, so the pop goes on their
    // own scale / translate (the rest fold popOf() into the transform they're placed with)
    this.fixed = [
      [this.signEl, 0, true], [this.leaveEl, 0.05, true], [this.steamEl, 0.03, true], [this.countEl, 0.08, true],
      [this.tapeEl, 0.05, true], [this.hookEl, 0.12, false], ...[...this.marksEl.children].map((b, i) => [b, 0.1 + i * 0.03, true]),
      [this.ropeEl, 0.06, true], [this.discEl, 0.06, true], [this.trolArt, 0.1, true], [this.shelfArt, 0.08, true],
      ...this.cats.map((c, i) => [c.el, 0.12 + i * 0.024, true]), [this.bellEl, 0.3, true], [this.purseEl, 0.34, true], [this.yenEl, 0.38, true],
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
    r.setProperty('--ta', `${16 * Math.max(1, u - 1)}px`); // Alagard small (its 16 px grid)
    r.setProperty('--tb', `${16 * u}px`); // Alagard big
    // PixelSans: its pixels are 1/11 em, so only whole multiples of 11 px land crisp (the prices one size up)
    r.setProperty('--tp', `${11 * Math.max(2, u - 1)}px`);
    r.setProperty('--tpp', `${11 * u}px`);
    r.setProperty('--ts', `${u >= 4 ? 32 : 16}px`); // the sign's words (CLOSED fits its plate)
    const put = (e, x, y, w, h) => { if (!e) return; Object.assign(e.style, { left: `${Math.round(x * u)}px`, top: `${Math.round(y * u)}px`, width: `${Math.round(w * u)}px`, height: `${Math.round(h * u)}px` }); };
    this.A = A; this.B = B;
    // the corners: the sign, the steamer (its gauge over its face) and its count
    put(this.signEl, M, 0, 46, 40);
    put(this.leaveEl, M, 42, 46, 12);
    put(this.steamEl, A - M - 50, M - 3, 50, 56);
    put(this.gaugeEl, GAUGE.x - 6.5, GAUGE.y - 6.5, 13, 13);
    put(this.countEl, A - M - 70, M + 54, 70, 22);
    // the bell and the purse at the bottom right
    const bellW = 44, bellH = 36, purseW = 40;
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
    // the wig turntable: low on the right (left of the trolley when there are colours too), the busts round it; the disc
    // is drawn at texel resolution on its own canvas (an even width, so its centre is on the grid)
    const sc = clamp(Math.min((sy - 96) / 190, (A - 240) / 400), 0.6, 1);
    const gw = Math.round(196 * sc), gh = Math.round(164 * sc), gx = (chips ? this.trol.x - 4 : A - M - 2) - gw, gy = sy - 14 - gh;
    const wig = disp === 'wig';
    put(this.wigEl, gx, gy, wig ? gw : 0, wig ? gh : 0);
    const dw = Math.round(92 * sc) * 2, D = this.disc;
    if (!D.G || D.G.W !== dw) { D.G = ttGeom(dw); this.discEl.width = dw; this.discEl.height = D.G.H; D.drawn = null; }
    const ddx = Math.round((gw - dw) / 2), ddy = gh - D.G.H + 6;
    put(this.discEl, ddx, ddy, dw, D.G.H);
    this.wigBox = { x: gx, y: gy, w: gw, h: gh, S: 88 * sc, dx: gx + ddx, dy: gy + ddy };
    // the hint: just over the tray, centred
    const hint = this.room.hintEl;
    if (hint) { hint.style.left = `${Math.round((sx + sw / 2) * u)}px`; hint.style.top = `${Math.round((sy - 44) * u)}px`; }
    // you: between the tape and the turntable (or the trolley, or the till), under the band, over the tray's names
    const x0 = M + 52, x1 = wig ? gx - 2 : chips ? this.trol.x - 4 : A - M - 58;
    const y0 = top + 4, y1 = sy - 30;
    this.rect = { x: x0 * u, y: y0 * u, w: Math.max(120, (x1 - x0) * u), h: Math.max(120, (y1 - y0) * u) };
    this.tryKey = null; // ("Trying on" follows your head: placeTrying())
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
    // (a redraw of the same page keeps the line where it was, the cards' swing, the bottles mid-glug)
    const same = this.pageTab === tab, keep = new Map(), prevDisp = this.display, prevChips = this.bottles.length;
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
    const disp = displayOf(tab, secs);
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
          if (it.kind === 'cos' && (st === 'shop' || st === 'free')) {
            // its tin tag (red enamel, the price beside it; jade for a free one, FREE)
            const free = st === 'free';
            L.tag = el('i', free ? 'kb-tag free' : 'kb-tag');
            this.cardsEl.appendChild(L.tag);
            L.price = el('b', free ? 'kb-price free' : 'kb-price', free ? 'FREE' : esc(yen(it.c.price)));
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
    if (!same) this.popInPage(prevDisp, prevChips);
  }

  /** The page showing pops out (the new tab's page is built once it's gone): the cards left to right in a quick ripple,
   *  the busts, the bottles; the turntable, the line or the dye trolley too when the new tab has none. */
  popOutPage(tab, secs) {
    const disp = displayOf(tab, secs), chips = secs.some((x) => x.kind === 'chips');
    let i = 0;
    for (const C of this.line.items) if (C.el.style.visibility !== 'hidden') this.popOut(C.el, Math.min(0.08, i++ * 0.01));
    for (const S of this.line.secs) this.popOut(S.el);
    for (const H of this.wig.items) this.popOut(H.el, 0.01);
    this.bottles.forEach((b, j) => this.popOut(b.el, Math.min(0.06, j * 0.008), true));
    if (this.display === 'wig' && disp !== 'wig') this.popOut(this.discEl, 0.04, true);
    if (this.display === 'line' && disp !== 'line') this.popOut(this.ropeEl, 0.05, true);
    if (this.bottles.length && !chips) this.popOut(this.trolArt, 0.05, true);
    this.hoverEl = null;
  }
  /** A new page pops in: the cards in view left to right, the busts from the front, the bottles tray by tray; the
   *  turntable, the line or the dye trolley first when they've just come. (Held until arrive() before the UI is on.) */
  popInPage(prevDisp, prevChips) {
    const L = this.line, d0 = 0.02;
    const inView = L.items.filter((C) => { const x = C.p - L.off; return x > -C.w && x < this.band.w + C.w; }).sort((a, b) => a.p - b.p);
    inView.forEach((C, i) => this.popIn(C.el, d0 + 0.05 + Math.min(0.26, i * 0.028)));
    for (const S of L.secs) this.popIn(S.el, d0 + 0.06);
    const W = this.wig, span = Math.max(W.items.length, PEGS);
    [...W.items].sort((a, b) => Math.abs(wrapTo(W.items.indexOf(a) - W.spin, span)) - Math.abs(wrapTo(W.items.indexOf(b) - W.spin, span)))
      .forEach((H, i) => this.popIn(H.el, d0 + 0.08 + Math.min(0.24, i * 0.045)));
    this.bottles.forEach((b, i) => this.popIn(b.el, d0 + 0.08 + Math.min(0.25, i * 0.022), true));
    if (this.display === 'wig' && prevDisp !== 'wig') this.popIn(this.discEl, d0, true);
    if (this.display === 'line' && prevDisp !== 'line') this.popIn(this.ropeEl, d0, true);
    if (this.bottles.length && !prevChips) this.popIn(this.trolArt, d0, true);
  }

  /** The cards' rims (worn brass, yours jade, for sale red, locked steel, free navy: the base look and free pieces) and
   *  the try-on marks. */
  mark() {
    const r = this.room, look = r.saved, shown = r.shown, own = r.owned, g = r.game;
    const lab = (it, worn, trying, st) => `${it.name}${worn ? ', wearing' : trying ? ', trying on' : st === 'locked' ? ', not yours yet' : st === 'shop' ? `, ${yen(it.c.price)}` : st === 'free' ? ', free' : ''}`;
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
      // (popping in or out, or hopping: its scale about the peg and its lift)
      const [psx, psy, lift] = this.popOf(C.el), x = C.p - L.off, vis = x > -C.w && x < this.band.w + C.w && psx > 0.02;
      C.el.style.visibility = vis ? '' : 'hidden';
      C.slot.hide = !vis || C.grabbed;
      if (C.tag) C.tag.style.visibility = vis ? '' : 'hidden';
      if (C.price) C.price.style.visibility = vis ? '' : 'hidden';
      if (!vis) continue;
      const py = this.ropeY(x) - 2 - lift;
      C.el.style.transform = `translate(${Math.round((x - C.w / 2) * u)}px, ${Math.round(py * u)}px) rotate(${C.th.toFixed(3)}rad)${psx === 1 && psy === 1 ? '' : ` scale(${psx.toFixed(3)}, ${psy.toFixed(3)})`}`;
      // the piece in the card's box, turned (and scaled) with the card
      const [fx, fy, fw, fh] = C.box, lx = (fx + fw / 2 - 0.5) * C.w * psx, ly = (fy + fh / 2) * C.h * psy;
      const cs = Math.cos(C.th), sn = Math.sin(C.th);
      const cx = (bx + x + lx * cs - ly * sn) * u, cy = (by + py + lx * sn + ly * cs) * u;
      const w = fw * C.w * u * psx, h = fh * C.h * u * psy, R = C.slot.rect;
      R.x = cx - w / 2; R.y = cy - h / 2; R.w = w; R.h = h;
      C.slot.roll = C.th; C.slot.zoom = C.z0 * (C.el.classList.contains('trying') ? 1.08 : 1);
      C.slot.spin = C.el === this.hoverEl ? 1.9 : 0.5;
      C.rc = { x: R.x, y: R.y, w, h };
      if (C.tag) {
        // the tin tag on its cord off the card's bottom corner, swinging a beat behind the card; its price beside it
        C.tom += (-(C.tph - C.th * 0.6) * 30 - C.tom * 2.4 - L.acc * 0.003) * dt;
        C.tph = clamp(C.tph + C.tom * dt, -1.1, 1.1);
        const ax = -C.w * 0.3 * psx, ay = (C.h - 6) * psy, px = x + ax * cs - ay * sn, py2 = py + ax * sn + ay * cs;
        const a = C.th + C.tph, tcx = px - Math.sin(a) * 15 * psy, tcy = py2 + Math.cos(a) * 15 * psy;
        C.tag.style.transform = `translate(${Math.round((px - 7.5) * u)}px, ${Math.round(py2 * u)}px) rotate(${a.toFixed(3)}rad)${psx === 1 && psy === 1 ? '' : ` scale(${psx.toFixed(3)}, ${psy.toFixed(3)})`}`;
        C.price.style.transform = `translate(${Math.round((bx + tcx + 8) * u)}px, ${Math.round((by + tcy - 6) * u)}px)${psx === 1 && psy === 1 ? '' : ` scale(${psx.toFixed(3)}, ${psy.toFixed(3)})`}`;
      }
    }
    for (const S of L.secs) {
      const x = S.p - L.off, [ssx, ssy] = this.popOf(S.el);
      S.el.style.visibility = x > -40 && x < this.band.w - 10 && ssx > 0.02 ? '' : 'hidden';
      S.el.style.transform = `translate(${Math.round((this.band.x + Math.max(0, x)) * u)}px, ${Math.round((this.band.y + 1) * u)}px)${ssx === 1 && ssy === 1 ? '' : ` scale(${ssx.toFixed(3)}, ${ssy.toFixed(3)})`}`;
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
   *  more busts than sockets the ones round the back are swapped as they pass out of sight, so it turns for ever. The
   *  disc is hand-pixelled and redrawn as it turns (pixui.js drawTurntable); the busts are 3D, standing on it. */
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
    D.ang = -W.spin * STEP;
    if (D.drawn == null || Math.abs(D.drawn - D.ang) > 1e-4) { D.drawn = D.ang; drawTurntable(this.discEl.getContext('2d'), G, D.ang); }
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
  }
  /** The salon closes: every piece pops out in a quick ripple. */
  depart() {
    let i = 0;
    const d = () => Math.min(0.12, i++ * 0.006);
    for (const C of this.line.items) if (C.el.style.visibility !== 'hidden') this.popOut(C.el, d());
    for (const H of this.wig.items) this.popOut(H.el, d());
    for (const b of this.bottles) this.popOut(b.el, d(), true);
    for (const [e, , css] of this.fixed) this.popOut(e, d(), css);
  }

  // ------------------------------------------------------------------------------------------ per frame
  frame(dt) {
    this.t += dt;
    const u = this.u, r = this.room;
    if (this.swapAt && this.t >= this.swapAt) this.renderPage(true); // (the old page has popped out: the new one)
    this.stepPops(dt);
    if (this.display === 'line') this.stepLine(dt);
    if (this.display === 'wig') this.stepWig(dt);
    this.stepBottles(dt);
    this.stepCats(dt);
    this.stepBell(dt);
    // the sign swings on its cord; leaving flips it to CLOSED
    const S = this.sign;
    S.om += (-S.sw * 30 - S.om * 2.2) * dt; S.sw += S.om * dt;
    S.flip += (S.goal - S.flip) * Math.min(1, dt * 12);
    const fx = Math.cos(S.flip), face = fx < 0 ? 'closed' : 'open';
    if (face !== S.face) {
      S.face = face;
      this.signEl.classList.toggle('closed', face === 'closed');
      this.signT.textContent = face === 'closed' ? 'CLOSED' : 'OPEN';
      this.signK.textContent = face === 'closed' ? '準備中' : '営業中';
    }
    this.signEl.style.transform = `rotate(${(S.sw * 0.5 + Math.sin(this.t * 0.9) * 0.015).toFixed(3)}rad) scaleX(${Math.max(0.05, Math.abs(fx)).toFixed(3)})`;
    // the steamer's needle eases to the count (redrawn when it moves a notch)
    this.steam.k += (this.steam.goal - this.steam.k) * Math.min(1, dt * 3);
    const nk = Math.round(this.steam.k * 80) / 80;
    if (nk !== this.steam.drawn) { this.steam.drawn = nk; drawGauge(this.gaugeEl.getContext('2d'), nk); }
    // the tape's hook slides to the mark of the shot you're in
    const z = MARK_OF[r.stage?.focus] || 'full';
    if (z !== this.zShown) { this.zShown = z; for (const b of this.marksEl.querySelectorAll('[data-zoom]')) b.classList.toggle('on', b.dataset.zoom === z); }
    const mb = this.marksEl.querySelector(`[data-zoom="${z}"]`);
    if (mb && u) {
      const y = parseFloat(mb.style.top) + mb.offsetHeight / 2 - 4 * u;
      this.hook = this.hook == null ? y : this.hook + (y - this.hook) * Math.min(1, dt * 14);
      const [hsx, hsy] = this.popOf(this.hookEl);
      this.hookEl.style.transform = `translate(${Math.round((this.tapeR.x + 11) * u)}px, ${Math.round(this.hook)}px) scale(${hsx.toFixed(3)}, ${hsy.toFixed(3)})`;
    }
    this.stepFly(dt);
    this.stepFx(dt);
    this.placeLabel();
    this.placeTrying();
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
        sub = worn ? 'Wearing' : st === 'shop' ? `${yen(it.c.price)} · ring the bell` : st === 'free' ? 'Free · click to keep' : st === 'locked' ? shortHow(r.game, it.c) : it.kind === 'cos' ? (r.isNew(it.value) ? 'New · yours' : 'Yours') : H?.sec || (it.kind === 'swatch' ? 'Colour' : '');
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

  /** "Trying on" floats centred over your head, wherever the framing puts it (on whole pixels, so its pixel font stays
   *  crisp; under the line and clear of the floating name when your head is up against them). */
  placeTrying() {
    const e = this.room.tryEl, st = this.room.stage, R = this.rect, u = this.u;
    if (!e || !R || !st?.me || !e.classList.contains('on')) return;
    const h = st.headScreen(), w = e.offsetWidth, hh = e.offsetHeight;
    let x = Math.round(h.x - w / 2), y = Math.round(h.y - hh);
    const top = this.labelOn ? Math.max(R.y, this.labelEl.getBoundingClientRect().bottom) : R.y;
    x = clamp(x, Math.round(R.x), Math.round(R.x + R.w - w));
    y = clamp(y, Math.round(top + 2 * u), Math.round(R.y + R.h - hh));
    const key = x * 10000 + y;
    if (key === this.tryKey) return;
    this.tryKey = key;
    e.style.left = `${x}px`; e.style.top = `${y}px`;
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
      // (everything you point at hops; a piece is tried on you at once)
      if (t.classList.contains('kb-cat')) { const c = this.cats.find((x) => x.el === t); if (c) { c.jig = 1; r.sfx('uiHover', 0.25); } this.hopEl(t, true); r.preview(null); return; }
      if (t.classList.contains('kb-sign')) { this.sign.om += 2.4; this.leaveEl.classList.add('on'); return; }
      if (t.classList.contains('kb-bell')) { this.hopEl(t, true); return; }
      const b = this.bottles.find((x) => x.el === t);
      if (b) { b.wob = 1; this.hopEl(t, true); }
      const L = this.line.items.find((x) => x.el === t);
      if (L) L.om += 2.2;
      if (!b) this.hopEl(t);
      r.preview(r.items?.get(t.dataset.uid));
    });
    host.addEventListener('pointerout', (e) => {
      const t = e.target.closest('.kb-card, .kb-head, .kb-bottle, .kb-cat, .kb-sign, .kb-bell');
      if (!t || t.contains(e.relatedTarget)) return;
      if (t === this.hoverEl) { this.hoverEl = null; if (!t.classList.contains('kb-cat')) r.preview(null); }
      if (t.classList.contains('kb-sign')) this.leaveEl.classList.remove('on');
    });
    // keyboard focus counts as pointing (the pad too: moveFocus())
    host.addEventListener('focusin', (e) => {
      const t = e.target.closest('[data-uid]');
      if (!e.target.matches?.(':focus-visible')) return;
      if (!t) { if (!this.hoverEl) r.preview(null); return; }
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
    const L = this.line.items.find((c) => c.el === e); if (L) { this.revealCard(L); this.hopEl(e); }
    const H = this.wig.items.find((h) => h.el === e); if (H) { this.revealHead(H); this.hopEl(e); }
    const b = this.bottles.find((x) => x.el === e); if (b) { b.wob = 0.8; this.hopEl(e, true); }
    const c = this.cats.find((x) => x.el === e); if (c) { c.jig = 1; this.hopEl(e, true); }
    // (the pad's focus tries a piece on like pointing does; a category puts back what you wear)
    if (!this.hoverEl) this.room.preview(e.dataset.uid ? this.room.items?.get(e.dataset.uid) : null);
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
