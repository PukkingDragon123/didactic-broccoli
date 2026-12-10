// game.dressing: the Wardrobe, played out in the Glass Slipper salon (src/dressing/DressingRoom.js), opened from the main
// menu (click yourself) and from the mirror in your room.
//   game.dressing.open({ from: 'menu' | 'mirror' }) -> Promise<avatar> (resolves when it closes)
//   game.dressing.close(), game.dressing.isOpen
// While it covers the screen the game's own frame isn't drawn (its canvas is hidden under the salon anyway).
// Test helpers: window.dbg.dressing (open, tab, hover, choose, equip, buy, pay, unlockAll, zoom, shot, spin, moment, skip,
// stand, sit, face, state, step, room, view, page, displays, build, where, hoverAt, tapAt...).
import { DressingRoom } from './DressingRoom.js';
import { TABS } from './catalog.js';
import { ROOMS } from './rooms.js';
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
  // skip drawing the world while the salon covers it
  const render0 = g.render.bind(g);
  g.render = (dt) => { if (room?.covering) return; render0(dt); };

  const item = (r, uid) => { if (!uid || !r.items) return null; return r.items.get(uid) || r.items.get(`cos:${uid}`) || null; };
  const D = {
    self: () => get(),
    open: (from = 'menu') => { api.open({ from }); return true; },
    close: () => { api.close(); return true; },
    /** Is the salon loaded and showing? */
    ready: () => !!room?.ready,
    /** Skip the way in (Haiko's greeting and the chair turning round). */
    skip: () => { const r = get(); if (r.ready) r.endIntro(); return r.introDone; },
    /** Switch category (hair, hairCol, face, skin, body, hats, glasses, tops, bottoms, shoes, bags). */
    tab: (id) => { get().setTab(id); return get().tab; },
    tabs: () => TABS.map((t) => t.id),
    /** Hover a card by uid ('cos:cx_beret', 'base:hair:bob', 'sw:hairCol:pink', 'none:hat') or cosmetic id. */
    hover: (uid) => { const r = get(); const it = item(r, uid); r.preview(it); return !!it; },
    /** Click a card (wear / try on / select). */
    choose: (uid) => { const r = get(); const it = item(r, uid); if (it) r.choose(it); return r.sel; },
    /** Put a cosmetic on (owned or not: owns it first). */
    equip: (id) => { const c = COSMETIC_BY_ID[id]; const r = get(); if (!c) return false; const A = g.state.avatar; if (!A.owned.includes(id)) A.owned.push(id); r.setTab({ hat: 'hats', outfit: 'tops', face: 'glasses', bag: 'bags', shoes: 'shoes' }[c.slot]); r.choose(item(r, `cos:${id}`)); return true; },
    /** The Buy button (first press asks), then Pay. */
    buy: () => { get().buy(); return get().confirm; },
    pay: () => { get().pay(); return true; },
    /** Show everything as owned (for screenshots; nothing is saved). */
    unlockAll: (on = true) => { const r = get(); r.allOwned = on; if (r.isOpen) r.render(); return on; },
    zoom: (name) => { get().stage?.zoomTo(name); return true; },
    zoomNow: (name) => { get().stage?.zoomTo(name, true); return true; },
    /** A fixed shot: 'wide' | 'mirror' | 'dryers' | { pos, look, fov, roll, free } (null: back to framing you). */
    shot: (s, cut = true) => { const st = get().stage; if (!st) return false; if (s) st.shot(s, { cut }); else st.release(); return true; },
    /** The dramatic beat right now. */
    moment: (o = {}) => get().moment?.play(o) ?? 0,
    /** A stylist move: snip | comb | brush | spray | place | present | push. */
    move: (kind = 'snip') => get().stage?.stylist?.move(kind) ?? 0,
    say: (text) => { get().say(text); return true; },
    stand: () => { get().stage?.standUp(); return true; },
    sit: () => { get().stage?.sit(); return true; },
    spin: (turns = 1) => { get().stage?.spinChair(turns); return true; },
    /** Lock someone out of a piece again (for screenshots of a locked piece). */
    lose: (id) => { const A = g.state.avatar; A.owned = A.owned.filter((x) => x !== id); for (const s of ['hat', 'outfit', 'face', 'bag', 'shoes']) if (A[s] === id) A[s] = null; if (g.state.itch && id === 'cx_duck') g.state.itch.followed = false; const r = get(); if (r.isOpen) { r.lastLook = null; r.render(); r.refreshModel(); } return true; },
    /** Press the Duck Head's "Take it" button (grants the duck once). */
    itch: () => { const r = get(); r.setTab('hats'); r.choose(item(r, 'cos:cx_duck')); r.detailEl?.querySelector('[data-act="itch"]')?.click(); return g.state.avatar.owned.includes('cx_duck'); },
    /** Turn to a yaw (0 = facing you): standing you turn, seated the chair turns. */
    face: (yaw = 0) => { const st = get().stage; if (st) { if (st.mode === 'stand') { st.yaw = yaw; st.yawVel = 0; } else if (st.chair) { st.chair.rotation.y = yaw; st.chairGoal = yaw; st.chairVel = 0; } st.poseYaw = null; st.idleT = 0; } return true; },
    focus: (uid) => { const r = get(); const el = r.scroll?.querySelector(`[data-uid="${CSS.escape(uid)}"]`); el?.focus({ preventScroll: true }); if (el) r.reveal(el); return !!el; },
    key: (key) => { dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })); return true; },
    /** Mark a cosmetic as newly arrived (owned, not seen yet). */
    makeNew: (id) => { const A = g.state.avatar; if (!A.owned.includes(id)) A.owned.push(id); const r = get(); r.S.seen = r.S.seen.filter((x) => x !== id); if (r.isOpen) r.render(); return true; },
    /** Where you are: the mode, the seat, your lowest point and the floor. */
    ground: () => { const st = get().stage; if (!st?.me) return null; const P = st.bodyPoints(); return { mode: st.mode, feet: +P.feet.y.toFixed(3), hips: +P.hips.y.toFixed(3), head: +P.head.y.toFixed(3) }; },
    state: () => { const r = get(); const st = r.stage; return { open: r.isOpen, ready: !!r.ready, intro: !r.introDone, room: r.roomId, view: r.viewId, tab: r.tab, sel: r.sel, confirm: r.confirm, sticky: r.sticky, hover: r.hover, covering: r.covering, mode: st?.mode, focus: st?.focus, previews: r.previews?.entries.size ?? 0 }; },
    /** Run the salon for `sec` seconds of game time right now (drawing only the last frame): headless screenshots. */
    step: (sec = 1, dt = 1 / 30) => { const r = get(); if (!r.isOpen || !r.stage) return 0; const n = Math.max(1, Math.round(sec / dt)); for (let i = 0; i < n; i++) { r.stage.noRender = i < n - 1; r.frame(dt); } r.stage.noRender = false; return r.frames; },
    frames: () => get().frames || 0,
    /** Hold the salon's own loop (nothing redraws until step() or pause(false)): big headless screenshots. */
    pause: (on = true) => { get().paused = !!on; return !!on; },
    /** Go to a room ('hair' | 'chair' | 'hats' | 'clothes' | 'build'); now = no walk, a cut. */
    room: (id, now = false) => { const r = get(); r.goRoom(id, { instant: now }); return r.roomId; },
    rooms: () => ROOMS.map((x) => x.id),
    /** A 3D room's view ('room' or a display: hats, glasses, tops, bottoms, shoes). */
    view: (id, now = false) => { const r = get(); r.setView(id, { instant: now }); return r.viewId; },
    /** Turn a display's page (dir +1 / -1). */
    page: (id, dir = 1) => { const r = get(); const p = r.displays?.page(id, dir); r.renderViews(); return p; },
    /** What's out on the room's displays: [{ id, page, pages, spots: [{ uid, built, away }] }]. */
    displays: () => { const D = get().displays; if (!D) return null; return D.inRoom().map((d) => ({ id: d.id, page: d.page, pages: D.pages(d), spots: d.spots.map((s) => ({ uid: s.item?.uid || null, built: !!s.entry, away: !!s.away, flying: !!s.flying })) })); },
    /** Build every piece out on the room's displays now (headless shots). */
    build: () => { const D = get().displays; if (!D) return 0; let n = 0; while (D.buildOne() && n < 64) n++; return n; },
    /** The screen point (CSS px) of a piece on a display (by uid), or of a part of you ('head', 'top', 'legs', 'feet'). */
    where: (what) => { const r = get(), st = r.stage, D = r.displays; if (!st) return null; const P = st.bodyPoints(); const part = { head: P.top.clone().setY(P.top.y - 0.04), face: P.head, top: P.chest, legs: P.hips.clone().lerp(P.feet, 0.4), feet: P.feet.clone().setY(P.feet.y + 0.04) }[what]; if (part) { const p = st.toScreen(part); return { x: Math.round(p.x), y: Math.round(p.y) }; } for (const d of D?.inRoom() || []) for (const s of d.spots) if (s.item?.uid === what || s.item?.value === what) { const t = D.spotTop(s).clone(); t.y -= s.item.key === 'hat' || s.item.key === 'face' ? 0.07 : s.item.key === 'shoes' ? 0.03 : s.item.key === 'bag' ? 0.12 : 0.16; const p = st.toScreen(t); return { x: Math.round(p.x), y: Math.round(p.y) }; } return null; },
    /** Hover / tap a screen point as the pointer would. */
    hoverAt: (x, y) => { const r = get(); r.hoverAt(x, y); return { piece: r.l3Spot?.item?.uid || null, part: r.phEl?.classList.contains('on') ? r.phEl.textContent : null }; },
    tapAt: (x, y) => { const r = get(); r.tapAt(x, y); return { room: r.roomId, view: r.viewId, sel: r.sel }; },
    /** Keyboard focus in a 3D room: step it (+1 / -1 Tab order, or [dx, dy]); what's focused. */
    focus3d: (dir = 1) => { const r = get(); r.focusStep(dir); const f = r.focus3d; return f ? (f.gauge ? f.gauge.id : f.spot.item?.uid) : null; },
    /** Press Enter on the focus. */
    activate: () => { const r = get(); r.activateFocus(); return r.sel; },
    /** An instrument's handle on the screen ('scale' | 'rule'). */
    gauge: (id) => { const r = get(), G = r.gauges, g = G?.defs[id]; if (!g) return null; const p = r.stage.toScreen(g.kind === 'scale' ? g.group.localToWorld(g.centre.clone()) : g.head.getWorldPosition(new r.stage.camera.position.constructor()).setY(g.head.getWorldPosition(new r.stage.camera.position.constructor()).y + 0.02)); return { x: Math.round(p.x), y: Math.round(p.y) }; },
    /** Drag an instrument's handle to a screen point (end: let go, saved). */
    drag: (id, x, y, end = true) => { const r = get(), g = r.gauges?.defs[id]; if (!g) return null; if (!r.gdrag) r.startGauge(g, x, y); else r.moveGauge(x, y); if (end) r.endGauge(); return { wt: r.shown.wt, ht: r.shown.ht }; },
    scrollTo: (uid) => { const r = get(), el = r.scroll?.querySelector(`[data-uid="${CSS.escape(uid)}"]`); if (el) r.reveal(el, true); return !!el; },
  };
  // (window.dbg is made by src/debug.js, which may come after the plugins: hook in whenever it's there)
  const hook = () => { if (window.dbg && window.dbg.dressing !== D) window.dbg.dressing = D; };
  for (const ms of [0, 1000, 4000, 12000]) setTimeout(hook, ms);
  g.events.on('dressing', hook);
  g.dressingDebug = D;
  return api;
}
