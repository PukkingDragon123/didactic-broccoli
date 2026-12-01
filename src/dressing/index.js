// game.dressing: the Dressing Room (src/dressing/DressingRoom.js), opened from the main menu (click yourself, or
// Wardrobe) and from the mirror in your room.
//   game.dressing.open({ from: 'menu' | 'mirror' }) -> Promise<avatar> (resolves when it closes)
//   game.dressing.close(), game.dressing.isOpen
// While it covers the screen the game's own frame isn't drawn (its canvas is hidden under the room anyway).
// Test helpers: window.dbg.dressing (open, tab, hover, choose, equip, buy, unlockAll, zoom, spin, face, state, step).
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
  // skip drawing the world while the room covers it
  const render0 = g.render.bind(g);
  g.render = (dt) => { if (room?.covering) return; render0(dt); };

  const item = (r, uid) => { if (!uid || !r.items) return null; return r.items.get(uid) || r.items.get(`cos:${uid}`) || null; };
  const D = {
    open: (from = 'menu') => { api.open({ from }); return true; },
    close: () => { api.close(); return true; },
    /** Is the room loaded and showing? */
    ready: () => !!room?.ready,
    /** Switch category (hair, hairCol, face, skin, tops, bottoms, shoes, hats, glasses, bags, body). */
    tab: (id) => { get().setTab(id); return get().tab; },
    tabs: () => TABS.map((t) => t.id),
    /** Hover a card by uid ('cos:cx_beret', 'base:hair:bob', 'sw:hairCol:pink', 'none:hat') or cosmetic id. */
    hover: (uid) => { const r = get(); const it = item(r, uid); r.preview(it); return !!it; },
    /** Click a card (wear / try on / select). */
    choose: (uid) => { const r = get(); const it = item(r, uid); if (it) r.choose(it); return r.sel; },
    /** Put a cosmetic on (owned or not: owns it first). */
    equip: (id) => { const c = COSMETIC_BY_ID[id]; const r = get(); if (!c) return false; const A = g.state.avatar; if (!A.owned.includes(id)) A.owned.push(id); r.setTab({ hat: 'hats', outfit: 'tops', face: 'glasses', bag: 'bags', shoes: 'shoes' }[c.slot]); r.choose(item(r, `cos:${id}`)); return true; },
    buy: () => { get().buy(); return true; },
    /** Show everything as owned (for screenshots; nothing is saved). */
    unlockAll: (on = true) => { const r = get(); r.allOwned = on; if (r.isOpen) r.render(); return on; },
    zoom: (name) => { get().stage?.zoomTo(name); return true; },
    zoomNow: (name) => { const st = get().stage; if (st) { st.zoomTo(name, true); st.cam.orbit = st.goal.orbit; } return true; },
    spin: (rad = 1) => { get().stage?.spinBy(rad); return true; },
    fling: (v = 6) => { get().stage?.fling(v); return true; },
    /** Lock someone out of a piece again (for screenshots of a locked piece). */
    lose: (id) => { const A = g.state.avatar; A.owned = A.owned.filter((x) => x !== id); for (const s of ['hat', 'outfit', 'face', 'bag', 'shoes']) if (A[s] === id) A[s] = null; if (g.state.itch && id === 'cx_duck') g.state.itch.followed = false; const r = get(); if (r.isOpen) { r.lastLook = null; r.render(); r.refreshModel(); } return true; },
    /** Press the Duck Head's "Take it" button (grants the duck once). */
    itch: () => { const r = get(); r.setTab('hats'); r.choose(item(r, 'cos:cx_duck')); r.detailEl?.querySelector('[data-act="itch"]')?.click(); return g.state.avatar.owned.includes('cx_duck'); },
    /** Turn to a yaw (0 = facing you) and stop there. */
    face: (yaw = 0) => { const st = get().stage; if (st) { st.yaw = yaw; st.yawVel = 0; st.poseYaw = null; st.idleT = 0; } return true; },
    focus: (uid) => { const r = get(); const el = r.scroll?.querySelector(`[data-uid="${CSS.escape(uid)}"]`); el?.focus({ preventScroll: true }); if (el) r.reveal(el); return !!el; },
    key: (key) => { dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })); return true; },
    /** Mark a cosmetic as newly arrived (owned, not seen yet). */
    makeNew: (id) => { const A = g.state.avatar; if (!A.owned.includes(id)) A.owned.push(id); const r = get(); r.S.seen = r.S.seen.filter((x) => x !== id); if (r.isOpen) r.render(); return true; },
    /** Where you stand: the floor's top, how far your lowest point was below your root, and the gap now (m). */
    ground: () => { const st = get().stage; if (!st?.me) return null; st.spin.updateMatrixWorld(true); let low = Infinity; st.me.root.traverse((o) => { if (o.isMesh && o.visible) { if (o.isSkinnedMesh) o.computeBoundingBox(); const bb = (o.isSkinnedMesh ? o.boundingBox : o.geometry.boundingBox || (o.geometry.computeBoundingBox(), o.geometry.boundingBox)).clone().applyMatrix4(o.matrixWorld); low = Math.min(low, bb.min.y); } }); return { floor: st.floorY, lowest: st.lowest, gap: low - st.floorY }; },
    state: () => { const r = get(); return { open: r.isOpen, ready: !!r.ready, tab: r.tab, sel: r.sel, sticky: r.sticky, hover: r.hover, covering: r.covering, focus: r.stage?.focus, previews: r.previews?.entries.size ?? 0 }; },
    /** Run the room for `sec` seconds of game time right now (drawing only the last frame): headless screenshots. */
    step: (sec = 1, dt = 1 / 30) => { const r = get(); if (!r.isOpen || !r.stage) return 0; const n = Math.max(1, Math.round(sec / dt)); for (let i = 0; i < n; i++) { r.stage.noRender = i < n - 1; r.frame(dt); } r.stage.noRender = false; return r.frames; },
    frames: () => get().frames || 0,
    scrollTo: (uid) => { const r = get(), el = r.scroll?.querySelector(`[data-uid="${CSS.escape(uid)}"]`); if (el) r.reveal(el, true); return !!el; },
  };
  setTimeout(() => { if (window.dbg) window.dbg.dressing = D; }, 0);
  g.dressingDebug = D;
  return api;
}
