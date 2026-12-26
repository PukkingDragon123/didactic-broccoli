// The customize screen: you out on the real street in front of the shop, in a T-pose the whole time
// (src/dressing/street.js), while the lane goes on around you and passers-by see you, scream and hurry off
// (src/dressing/passers.js), and one wooden panel of clothes, hair and faces on the right (src/dressing/closet.js).
// Point at a piece (or focus it with the keys / pad) and it's on you at once, and off again when you move on; click and
// it stays: yours and free pieces at once, the rest after one more press to pay. What you wear is saved as you go
// (state.avatar, the 'avatar' event).
//   open({ from: 'menu' | 'mirror' | 'walkin' }) -> Promise<avatar>   (resolves when it closes)
// Closing puts the player, the camera, the HUD and the clock back exactly as they were (street.js end()).
import { audio } from '../core/audio.js';
import { COSMETIC_BY_ID, SLOTS } from '../people/cosmetics.js';
import { normalizeAvatar, avatarSpec } from '../people/avatar.js';
import { hasPrint, printOf, loadPrint } from '../cosmetics/prints.js';
import { claimItch, DUCK_ID } from '../cosmetics/itch.js';
import { ensureState } from '../game/stateExt.js';
import { StreetStage } from './street.js';
import { Passers } from './passers.js';
import { ClosetUI } from './closet.js';
import { TABS, TAB_BY_ID, TAB_OF, AT_KEY, status, howTo, cosmeticsFor } from './catalog.js';
import { installDressSounds } from './sounds.js';
import { RAMP, PAINT } from './woodwork.js';

const LOOK_KEYS = ['body', 'shape', 'wt', 'ht', 'skin', 'hair', 'hairCol', 'top', 'topCol', 'bottom', 'botCol', 'eyes', 'brows', 'cheeks', 'eyeCol', ...SLOTS.map((s) => s.id)];
const lookOf = (a) => Object.fromEntries(LOOK_KEYS.map((k) => [k, a[k] ?? null]));
const sameLook = (a, b) => LOOK_KEYS.every((k) => (a[k] ?? null) === (b[k] ?? null));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class DressingRoom {
  constructor(game) {
    this.game = game;
    installDressSounds();
    this.isOpen = false;
    this.tab = 'hair';
    this.sticky = {}; // try-ons that stay (a clicked piece you don't own)
    this.hover = {}; // the piece under the pointer / keyboard focus
    this.sel = null; // the piece you last clicked
    this.confirm = false; // the buy step: one more press pays
    this.allOwned = false; // debug: show everything as yours (screenshots)
    this.S = ensureState(game, 'dressing', { v: 1, seen: null, tab: 'hair' });
    if (!Array.isArray(this.S.seen)) this.S.seen = [...(game.state.avatar?.owned || [])]; // an older save: what you had is not new
    this.pads = {};
    game.events.on('cosmetic', () => { if (this.ready) this.ui.render(); });
    game.events.on('wallet', () => { if (this.ready) { this.ui.renderWallet(); this.ui.renderFoot(); } });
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
  /** Anything new in this category? */
  newIn(t) { return cosmeticsFor(t.slot, this.owned).some((c) => this.isNew(c.id)); }
  markSeen(id) {
    if (!id || this.S.seen.includes(id)) return;
    const was = this.isNew(id);
    this.S.seen.push(id);
    if (was) this.ui?.markSeen(`cos:${id}`);
  }
  sfx(n, v = 0.5) { try { audio.init(); audio.play(n, { vol: v }); } catch { /* audio not ready */ } }

  // ------------------------------------------------------------------------------------------ open / close
  open({ from = 'menu' } = {}) {
    const g = this.game;
    if (this.isOpen) return this.done;
    if (g.visiting) { g.news?.('This isn\'t your closet', 'You can change clothes at your own shop.', 4000); return Promise.resolve(g.state.avatar); }
    this.from = from;
    this.isOpen = true; this.closing = false; this.ready = false;
    this.sticky = {}; this.hover = {}; this.sel = null; this.hoverUid = null; this.confirm = false; this.lastLook = null;
    this.tab = TAB_BY_ID[this.S.tab] ? this.S.tab : 'hair';
    this.frames = 0;
    this.done = new Promise((res) => { this.resolve = res; });
    this.keptFrozen = g.player?.frozen;
    if (from !== 'menu') { g.uiOpen = true; g.player.frozen = true; g.input?.unlock?.(); } // (nothing else opens, and you stay put, while the shutter comes down)
    const root = this.root = document.createElement('div');
    root.className = 'cz';
    root.dataset.from = from;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Customize');
    document.body.appendChild(root);
    this.ui = new ClosetUI(this, root);
    this.stage = new StreetStage(g);
    this.ui.layout();
    document.body.classList.add('dressing-on');
    this.bindInput();
    this.onResize = () => { if (this.ready) this.layout(); };
    addEventListener('resize', this.onResize);
    this.enter().catch((e) => { console.error('customize screen', e); this.close(true); });
    return this.done;
  }

  async enter() {
    const g = this.game, ui = this.ui;
    void ui.shutter.offsetWidth;
    ui.shutter.classList.add('down');
    this.sfx('drOpen', 0.6);
    await wait(330);
    if (!this.isOpen) return;
    if (this.from !== 'menu') { g.player.frozen = this.keptFrozen; g.uiOpen = false; } // (street.js keeps its own note of how things were)
    this.stage.begin(this.shown, this.from);
    this.lastLook = lookOf(this.shown);
    this.layout();
    this.passers = new Passers(g, this.stage);
    this.setFocus(TAB_BY_ID[this.tab].focus, true);
    this.facing(TAB_BY_ID[this.tab], true);
    this.root.classList.add('on');
    this.ready = true;
    this.ui.render();
    g.events.emit('dressing', { open: true, from: this.from });
    await wait(260); // (a few frames for the lane to settle under the shutter)
    this.ui?.shutter.classList.remove('down');
  }

  /** Back, Esc. */
  leave() {
    this.sfx('uiClick', 0.4);
    this.close();
  }
  async close(now = false) {
    if (!this.isOpen || this.closing || (!this.ready && !now)) return;
    this.closing = true;
    const root = this.root, ui = this.ui;
    ui?.shutter.classList.add('down');
    if (!now) await wait(330);
    this.finish();
    await wait(120);
    ui?.shutter.classList.remove('down');
    setTimeout(() => root?.remove(), 340);
  }

  finish() {
    const g = this.game;
    this.ready = false;
    clearTimeout(this.hoverTimer);
    this.sticky = {}; this.hover = {};
    this.S.tab = this.tab;
    this.teardown();
    this.isOpen = false; this.closing = false;
    document.body.classList.remove('dressing-on');
    g.save?.();
    if (this.from !== 'menu') g.input?.lock?.();
    g.events.emit('dressing', { open: false, from: this.from });
    this.resolve?.(g.state.avatar);
  }
  teardown() {
    removeEventListener('keydown', this.onKey, true);
    removeEventListener('resize', this.onResize);
    this.passers?.end(); this.passers = null;
    this.stage?.end(); this.stage = null;
    if (this.root) { this.root.classList.remove('on'); this.root.style.pointerEvents = 'none'; }
    this.ui?.dispose(); this.ui = null;
    this.root = null; this.items = null;
  }

  layout() {
    const free = this.ui.layout();
    this.stage.layout(free);
  }

  /** Every frame, right before the game draws. */
  frame(dt) {
    if (!this.ready || this.paused) return;
    this.frames++;
    this.pollPad(dt);
    this.stage?.frame(dt);
    this.passers?.update(dt);
    this.ui?.frame(dt);
  }

  // ------------------------------------------------------------------------------------------ actions
  /** Put a piece on for real (or keep a base option): saved at once, on you with a hop and a puff. */
  commit(change, { rarity = 'common', item = null, paid = false } = {}) {
    const g = this.game;
    const A = g.state.avatar = normalizeAvatar({ ...this.saved, ...change });
    for (const k of Object.keys(change)) { delete this.sticky[k]; delete this.hover[k]; }
    for (const k of Object.keys(this.sticky)) if (this.sticky[k] === A[k]) delete this.sticky[k];
    this.confirm = false;
    g.save?.();
    g.events.emit('avatar', A);
    if (item?.c && hasPrint(item.value) && !printOf(item.value)) loadPrint(item.value).then(() => { g.events.emit('avatar', g.state.avatar); if (this.ready) { this.lastLook = null; this.refreshModel(); } });
    this.refreshModel('equip', { rarity });
    this.stage?.puff(AT_KEY[item?.key] ?? 0.6, rarity, rarity === 'ultra' || rarity === 'secret' ? 18 : 11, RAMP[PAINT[this.tab]]);
    this.sfx(rarity === 'secret' ? 'drSecret' : rarity === 'rare' || rarity === 'ultra' ? 'drRare' : 'drRustle', 0.8);
    this.ui?.render();
    if (item) this.ui?.pop(item.uid, paid ? 'buy' : 'wear');
  }

  /** Click / Enter on a piece. */
  choose(it) {
    if (!it || !this.ready) return;
    const g = this.game, look = this.saved, st = status(g, it, this.owned);
    if (this.confirm && this.sel === it.uid && st === 'shop') { this.pay(); return; }
    this.confirm = false;
    this.sel = it.uid;
    if (it.kind === 'cos') this.markSeen(it.value);
    if (it.kind === 'cos' && st === 'locked' && howTo(g, it.c).kind === 'itch') { this.claimGift(); return; }
    const worn = (look[it.key] ?? null) === (it.value ?? null) && this.sticky[it.key] === undefined;
    if (worn) { this.stage.hop(0.7); this.sfx('drHover', 0.6); this.ui.mark(); this.ui.renderFoot(); return; }
    if (it.kind === 'base' || it.kind === 'swatch') {
      const change = { [it.key]: it.value };
      // an outfit hides the everyday top (and some hide the bottoms): picking one takes the outfit off
      if ((it.key === 'top' || it.key === 'topCol') && look.outfit) change.outfit = null;
      if ((it.key === 'bottom' || it.key === 'botCol') && look.outfit && this.outfitHidesBottoms({ ...look, ...change })) change.outfit = null;
      this.commit(change, { item: it });
      return;
    }
    if (it.kind === 'none') { this.commit({ [it.key]: null }, { item: it }); return; }
    const c = it.c;
    if (st === 'free') { this.commit({ owned: [...new Set([...look.owned, c.id])], [c.slot]: c.id }, { rarity: c.rarity, item: it }); return; }
    if (st === 'owned') { this.commit({ [it.key]: it.value }, { rarity: c.rarity, item: it }); return; }
    // not yours: it stays tried on; a piece for sale asks once more, the rest say how you get them
    this.sticky = { [it.key]: it.value };
    delete this.hover[it.key];
    this.refreshModel();
    this.confirm = st === 'shop' && g.state.money >= c.price;
    if (st === 'locked' || !this.confirm) { this.stage.squash(0.3); this.sfx('drDenied', 0.6); } else this.sfx('uiClick', 0.5);
    this.ui.mark();
    this.ui.renderFoot();
  }

  /** Pay for the piece you've picked. */
  pay() {
    const it = this.sel ? this.items?.get(this.sel) : null, g = this.game;
    if (!it?.c || !this.confirm) return;
    const c = it.c;
    if (status(g, it, this.owned) !== 'shop' || g.state.money < c.price) { this.confirm = false; this.ui.mark(); this.ui.renderFoot(); return; }
    if (!g.spend(c.price, `Clothes: ${c.name}`)) { this.sfx('error', 0.45); return; }
    this.sfx('drBuy', 0.7);
    this.markSeen(c.id);
    this.commit({ owned: [...new Set([...this.saved.owned, c.id])], [c.slot]: c.id }, { rarity: c.rarity, item: it, paid: true });
  }
  cancel() { this.confirm = false; this.sel = null; this.sticky = {}; this.refreshModel(); this.ui.mark(); this.ui.renderFoot(); }

  /** The Duck Head: yours, a free gift. */
  claimGift() {
    if (!claimItch(this.game)) return;
    this.S.seen = this.S.seen.filter((x) => x !== DUCK_ID); // it arrives marked new, like any new piece
    this.sfx('drRustle', 0.6);
    this.refreshModel();
    this.ui.render();
  }

  /** Would these bottoms be hidden by the outfit you're wearing? */
  outfitHidesBottoms(look) {
    try {
      const a = avatarSpec(look), b = avatarSpec({ ...look, outfit: null });
      return a.bottom?.kind !== b.bottom?.kind || String(a.bottom?.col) !== String(b.bottom?.col);
    } catch { return false; }
  }

  /** Hover / keyboard focus: try it on for a moment. */
  preview(it) {
    if (this.hoverUid === (it?.uid || null)) return;
    const was = this.hoverUid;
    this.hoverUid = it?.uid || null;
    this.ui?.mark(); this.ui?.renderFoot();
    clearTimeout(this.hoverTimer);
    this.hoverTimer = setTimeout(() => {
      if (!this.ready) return;
      this.hover = it ? { [it.key]: it.value } : {};
      // (an everyday top or bottom under an outfit would not show: the outfit is off while you look)
      if (it && this.saved.outfit && (it.key === 'top' || it.key === 'topCol')) this.hover.outfit = null;
      if (it && this.saved.outfit && (it.key === 'bottom' || it.key === 'botCol') && this.outfitHidesBottoms({ ...this.saved, ...this.hover })) this.hover.outfit = null;
      if (it?.kind === 'cos') this.markSeen(it.value);
      this.refreshModel(it ? 'hover' : null);
    }, !it ? 175 : was ? 110 : 90); // (a fast sweep over the cards settles before it rebuilds you)
  }

  /** Rebuild you if what you'd see changed; kind: 'equip' | 'hover' | null. */
  refreshModel(kind = null, { rarity = 'common' } = {}) {
    const look = this.shown, st = this.stage;
    if (!st?.me) return;
    const changed = !this.lastLook || !sameLook(look, this.lastLook);
    if (changed) {
      this.lastLook = lookOf(look);
      const id = SLOTS.map((s) => look[s.id]).find((x) => x && hasPrint(x) && !printOf(x));
      if (id) loadPrint(id).then(() => { if (this.ready) { this.lastLook = null; this.refreshModel(); } });
      st.setLook(look, { pop: kind === 'equip' ? (rarity === 'ultra' || rarity === 'secret' ? 'big' : true) : false });
    }
    if (kind === 'equip') { if (!changed) st.squash(0.55); st.hop(1); }
    else if (kind === 'hover' && changed) this.sfx('drHover', 0.45);
  }

  setTab(id, { focus = false } = {}) {
    if (!TAB_BY_ID[id] || !this.root) return;
    const t = TAB_BY_ID[id];
    if (id !== this.tab) {
      this.tab = id;
      this.sel = null; this.confirm = false;
      clearTimeout(this.hoverTimer);
      this.hover = {}; this.hoverUid = null; this.sticky = {};
      this.sfx('uiClick', 0.4);
      this.ui.render();
      this.ui.scroll.scrollTop = 0;
      this.ui.popTab(id);
      this.refreshModel();
    }
    if (this.ready) { this.setFocus(t.focus); this.facing(t); }
    if (focus) this.ui.moveFocus([0, 0]);
  }
  /** Turn to show the side that matters (your back for a bag). */
  facing(t, now = false) {
    const st = this.stage;
    st.restYaw = t.pose ?? 0;
    st.poseYaw = st.restYaw; st.poseT = 1.4; st.yawVel = 0;
    if (now) st.yaw = st.restYaw;
  }
  setFocus(name, cut = false) { this.stage.zoomTo(name, cut); this.ui.setView(this.stage.focus); }
  /** Face / Full / Feet. */
  view(name) { this.sfx('uiClick', 0.35); this.setFocus(name); }

  // ------------------------------------------------------------------------------------------ input
  bindInput() {
    const root = this.root, cv = this.ui.stageEl, ptrs = new Map();
    root.addEventListener('pointermove', () => { if (this.ui) this.ui.byKey = false; }, true);
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    // the street: drag to turn, wheel / pinch to zoom, tap yourself for a hop
    let drag = null, pinch = null;
    cv.addEventListener('pointerdown', (e) => {
      const st = this.stage;
      if (!this.ready) return;
      cv.setPointerCapture?.(e.pointerId);
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) }; drag = null; st.dragging = false; return; }
      drag = { x: e.clientX, x0: e.clientX, y0: e.clientY, t: performance.now(), v: 0, moved: 0 };
      st.dragging = true; st.poseYaw = null; st.yawVel = 0;
    });
    cv.addEventListener('pointermove', (e) => {
      const st = this.stage;
      if (!ptrs.has(e.pointerId) || !st) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && ptrs.size >= 2) {
        const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d > 10) { st.zoomBy(pinch.d / d); pinch.d = d; }
        return;
      }
      if (!drag) return;
      const dx = e.clientX - drag.x, now = performance.now(), k = 0.011;
      drag.moved = Math.max(drag.moved, Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0));
      st.yaw += dx * k;
      drag.v = drag.v * 0.6 + ((dx * k) / (Math.max(1, now - drag.t) / 1000)) * 0.4;
      drag.x = e.clientX; drag.t = now;
    });
    const up = (e) => {
      const st = this.stage;
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinch = null;
      if (!drag || !st) return;
      st.dragging = false;
      if (drag.moved < 8 && st.pick(e.clientX, e.clientY)) { st.hop(1); this.sfx('drHover', 0.6); }
      else if (performance.now() - drag.t < 120) st.yawVel = Math.max(-9, Math.min(9, drag.v));
      drag = null;
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); this.stage?.zoomBy(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
    // keys (captured while open, so the game underneath never sees them)
    this.onKey = (e) => {
      if (!this.isOpen) return;
      const k = e.key;
      e.stopPropagation();
      if (!this.ready || this.closing) { e.preventDefault(); return; }
      if (k === 'Escape' || k === 'Backspace') { e.preventDefault(); if (this.confirm) this.cancel(); else this.leave(); return; }
      if (k === 'q' || k === 'Q' || k === 'PageUp' || k === '[') { e.preventDefault(); this.tabStep(-1); return; }
      if (k === 'e' || k === 'E' || k === 'PageDown' || k === ']') { e.preventDefault(); this.tabStep(1); return; }
      if (k === 'z' || k === 'Z' || k === '+' || k === '=') { e.preventDefault(); this.zoomStep(1); return; }
      if (k === 'x' || k === 'X' || k === '-') { e.preventDefault(); this.zoomStep(-1); return; }
      const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] }[k];
      if (dir) { e.preventDefault(); this.ui.moveFocus(dir); return; }
      if (k === 'Enter' || k === ' ') { const it = this.ui.focused(); if (it) { e.preventDefault(); if (!e.repeat) this.choose(it); } }
    };
    addEventListener('keydown', this.onKey, true);
  }

  tabStep(d) {
    const i = TABS.findIndex((t) => t.id === this.tab);
    this.setTab(TABS[(i + d + TABS.length) % TABS.length].id);
  }
  zoomStep(d) {
    const order = ['feet', 'legs', 'full', 'upper', 'head'], cur = order.indexOf(this.stage.focus), i = cur < 0 ? 3 : cur;
    this.setFocus(order[Math.max(0, Math.min(order.length - 1, i + d))]);
    this.sfx('uiClick', 0.35);
  }

  /** Gamepad: d-pad / left stick move, A wears or buys, B backs out, X takes off, bumpers switch categories, triggers
   *  zoom, right stick turns you. */
  pollPad(dt) {
    const p = [...(navigator.getGamepads?.() || [])].find((x) => x && x.connected);
    if (!p) return;
    const B = (i) => !!p.buttons[i]?.pressed, prev = this.pads, edge = (i) => B(i) && !prev[i];
    const ax = p.axes[0] || 0, ay = p.axes[1] || 0, rx = p.axes[2] || 0, st = this.stage;
    this.padRep = Math.max(0, (this.padRep || 0) - dt);
    const dir = B(14) || ax < -0.6 ? [-1, 0] : B(15) || ax > 0.6 ? [1, 0] : B(12) || ay < -0.6 ? [0, -1] : B(13) || ay > 0.6 ? [0, 1] : null;
    if (dir && this.padRep <= 0) { this.ui.moveFocus(dir); this.padRep = this.padHeld ? 0.11 : 0.3; this.padHeld = true; }
    if (!dir) this.padHeld = false;
    const now = Object.fromEntries(p.buttons.map((b, i) => [i, b.pressed]));
    if (edge(0)) this.choose(this.ui.focused());
    if (edge(2)) { const it = this.items?.get(this.sel); if (it && it.kind === 'cos' && this.saved[it.key] === it.value) this.commit({ [it.key]: null }, { item: it }); }
    if (edge(4)) this.tabStep(-1);
    if (edge(5)) this.tabStep(1);
    if (edge(6)) this.zoomStep(-1);
    if (edge(7)) this.zoomStep(1);
    if (Math.abs(rx) > 0.2) { st.yaw += rx * dt * 3; st.poseYaw = null; st.yawVel = 0; st.idleT = 0; }
    if (edge(1)) { if (this.confirm) this.cancel(); else this.leave(); }
    this.pads = now;
  }
}
