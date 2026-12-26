// game.dressing: the customize screen (src/dressing/DressingRoom.js: you in a T-pose on the real street, the closet panel
// beside you), opened from the main menu (click yourself), from the mirror in your room, and from the salon's chair.
//   game.dressing.open({ from: 'menu' | 'mirror' | 'walkin' }) -> Promise<avatar> (resolves when it closes)
//   game.dressing.close(), game.dressing.isOpen
// The game keeps running and drawing the street; the screen's own frame (you, the camera, the passers-by) runs right
// before each draw, in the game and in the title menu alike.
// Test helpers: window.dbg.dressing (open, ready, tab, hover, choose, pay, unlockAll, zoom, scare, state, step...).
import { DressingRoom } from './DressingRoom.js';
import { TABS } from './catalog.js';
import { COSMETIC_BY_ID } from '../people/cosmetics.js';

export function installDressing(game) {
  const g = game;
  let room = null;
  const get = () => (room ||= new DressingRoom(g));
  const api = g.dressing = {
    open: (opts = {}) => get().open(opts),
    close: () => room?.close(),
    get isOpen() { return !!room?.isOpen; },
    get room() { return room; },
  };
  const render0 = g.render.bind(g);
  g.render = (dt) => { if (room?.ready) room.frame(dt); if (!D.noDraw) render0(dt); };

  const item = (r, uid) => { if (!uid || !r.items) return null; return r.items.get(uid) || r.items.get(`cos:${uid}`) || null; };
  const D = {
    noDraw: false,
    open: (from = 'menu') => { api.open({ from }); return true; },
    close: () => { api.close(); return true; },
    /** Is the screen up (you on the street)? */
    ready: () => !!room?.ready,
    /** Nothing to wait for on the way in: up or not. */
    skip: () => !!room?.ready,
    /** Switch category (hair, hairCol, face, skin, body, hats, glasses, tops, bottoms, shoes, bags). */
    tab: (id) => { get().setTab(id); return get().tab; },
    tabs: () => TABS.map((t) => t.id),
    /** Hover a card by uid ('cos:cx_beret', 'base:hair:bob', 'sw:hairCol:pink', 'none:hat') or cosmetic id. */
    hover: (uid) => { const r = get(), it = item(r, uid); r.preview(it); return !!it; },
    /** Click a card (wear / try on / ask to buy / buy). */
    choose: (uid) => { const r = get(), it = item(r, uid); if (it) r.choose(it); return r.sel; },
    /** Put a cosmetic on (owned or not: owns it first). */
    equip: (id) => { const c = COSMETIC_BY_ID[id], r = get(); if (!c) return false; const A = g.state.avatar; if (!A.owned.includes(id)) A.owned.push(id); r.setTab({ hat: 'hats', outfit: 'tops', face: 'glasses', bag: 'bags', shoes: 'shoes' }[c.slot]); r.choose(item(r, `cos:${id}`)); return true; },
    /** Pay for the piece you've picked (the second press; bell and buy are its older names). */
    pay: () => { get().pay(); return get().confirm; },
    bell: () => { get().pay(); return get().confirm; },
    buy: () => { get().pay(); return get().confirm; },
    /** Show everything as owned (for screenshots; nothing is saved). */
    unlockAll: (on = true) => { const r = get(); r.allOwned = on; if (r.ready) r.ui.render(); return on; },
    zoom: (name) => { get().setFocus(name); return true; },
    zoomNow: (name) => { get().setFocus(name, true); return true; },
    /** Turn to a yaw (0 = facing the camera). */
    face: (yaw = 0) => { const st = get().stage; if (st) { st.yaw = yaw; st.yawVel = 0; st.poseYaw = null; st.idleT = 0; st.restYaw = yaw; } return yaw; },
    /** Someone walks up and screams now. */
    scare: () => get().passers?.scare() ?? false,
    /** Lock someone out of a piece again (for screenshots of a locked piece). */
    lose: (id) => { const A = g.state.avatar; A.owned = A.owned.filter((x) => x !== id); for (const s of ['hat', 'outfit', 'face', 'bag', 'shoes']) if (A[s] === id) A[s] = null; if (g.state.itch && id === 'cx_duck') g.state.itch.followed = false; const r = get(); if (r.ready) r.ui.render(); return true; },
    /** Press the Duck Head (grants the duck once). */
    itch: () => { const r = get(); r.setTab('hats'); r.choose(item(r, 'cos:cx_duck')); return g.state.avatar.owned.includes('cx_duck'); },
    focus: (uid) => { const r = get(), el = r.ui?.reveal(uid); if (el) { r.ui.byKey = true; el.focus({ preventScroll: true }); } return !!el; },
    scrollTo: (uid) => !!get().ui?.reveal(uid),
    key: (key) => { dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })); return true; },
    /** Mark a cosmetic as newly arrived (owned, not seen yet). */
    makeNew: (id) => { const A = g.state.avatar; if (!A.owned.includes(id)) A.owned.push(id); const r = get(); r.S.seen = r.S.seen.filter((x) => x !== id); if (r.ready) r.ui.render(); return true; },
    state: () => {
      const r = get(), st = r.stage, P = r.passers;
      return {
        open: r.isOpen, ready: r.ready, from: r.from, tab: r.tab, sel: r.sel, confirm: r.confirm, sticky: r.sticky, hover: r.hover, focus: st?.focus, pose: st?.me?.currentGesture ?? null,
        yaw: st ? +st.yaw.toFixed(2) : null, screams: P?.count ?? 0, reacting: P ? P.active.size : 0, waiting: r.ui?.pv?.missing ?? 0, money: g.state.money,
      };
    },
    /** Run the street and the screen for `sec` seconds of game time right now, drawing only the last frame. */
    step: (sec = 1, dt = 1 / 30) => {
      const r = get();
      if (!r.ready) return 0;
      const n = Math.max(1, Math.round(sec / dt)), menu = r.from === 'menu' ? g.titleMenu : null;
      for (let i = 0; i < n && r.ready; i++) { D.noDraw = i < n - 1; if (menu) menu.update(dt); else g.update(dt); g.render(dt); }
      D.noDraw = false;
      return n;
    },
    frames: () => get().frames || 0,
    /** Hold the screen's own frame. */
    pause: (on = true) => { get().paused = !!on; return !!on; },
    self: () => get(),
  };
  // (window.dbg is made by src/debug.js, which may come after the plugins: hook in whenever it's there)
  const hook = () => { if (window.dbg && window.dbg.dressing !== D) window.dbg.dressing = D; };
  for (const ms of [0, 1000, 4000, 12000]) setTimeout(hook, ms);
  g.events.on('dressing', hook);
  g.dressingDebug = D;
  return api;
}
