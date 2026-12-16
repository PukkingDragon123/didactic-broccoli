// game.dressing: the Wardrobe, played out in Kaburagi, the barbershop on the lane (src/dressing/DressingRoom.js), opened
// from the main menu (click yourself), from the mirror in your room, and by sitting in its chair on the lane.
//   game.dressing.open({ from: 'menu' | 'mirror' | 'walkin' }) -> Promise<avatar> (resolves when it closes)
//   game.dressing.close(), game.dressing.isOpen
// While it covers the screen the game's own frame isn't drawn (its canvas is hidden under the salon anyway).
// Test helpers: window.dbg.dressing (open, tab, hover, choose, equip, buy, pay, unlockAll, zoom, shot, spin, moment, skip,
// stand, sit, face, recline, work, reveal, state, step...).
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
  // skip drawing the world while the salon covers it
  const render0 = g.render.bind(g);
  g.render = (dt) => { if (room?.covering) return; render0(dt); };

  const item = (r, uid) => { if (!uid || !r.items) return null; return r.items.get(uid) || r.items.get(`cos:${uid}`) || null; };
  const D = {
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
    /** A fixed shot: 'wide' | 'door' | 'mirror' | 'dryers' | { pos, look, fov, roll, free } (null: back to framing you). */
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
    state: () => { const r = get(); const st = r.stage; return { open: r.isOpen, ready: !!r.ready, intro: !r.introDone, tab: r.tab, sel: r.sel, confirm: r.confirm, sticky: r.sticky, hover: r.hover, covering: r.covering, mode: st?.mode, focus: st?.focus, recline: +(st?.reclineK ?? 0).toFixed(2), stand: st?.stand ? { fade: +st.stand.fade.toFixed(2), act: st.stand.act?.kind || null } : null, previews: r.previews?.entries.size ?? 0 }; },
    /** Run the salon for `sec` seconds of game time right now (drawing only the last frame): headless screenshots. */
    step: (sec = 1, dt = 1 / 30) => { const r = get(); if (!r.isOpen || !r.stage) return 0; const n = Math.max(1, Math.round(sec / dt)); for (let i = 0; i < n; i++) { r.stage.noRender = i < n - 1; r.frame(dt); } r.stage.noRender = false; return r.frames; },
    frames: () => get().frames || 0,
    /** Hold the salon's own loop (nothing redraws until step() or pause(false)): big headless screenshots. */
    pause: (on = true) => { get().paused = !!on; return !!on; },
    /** The room itself (for tests). */
    self: () => get(),
    /** Lie back in the chair (true) or sit up. */
    recline: (on = true) => { get().stage?.lieBack(on); return true; },
    /** The Stand's work on you, without a change: hat | glasses | swap | comb | dab (part: torso | legs | feet | full). */
    work: (kind = 'swap', part = 'torso') => get().stage?.stand?.work(kind, { part }) ?? null,
    /** Its entrance again (the aura, the plate, the kana). */
    reveal: () => { const r = get(); r.stage?.stand?.show(true); r.moment?.reveal({ at: [r.freeCentre(0.5), 0.17] }); return true; },
    scrollTo: (uid) => { const r = get(), el = r.scroll?.querySelector(`[data-uid="${CSS.escape(uid)}"]`); if (el) r.reveal(el, true); return !!el; },
  };
  // (window.dbg is made by src/debug.js, which may come after the plugins: hook in whenever it's there)
  const hook = () => { if (window.dbg && window.dbg.dressing !== D) window.dbg.dressing = D; };
  for (const ms of [0, 1000, 4000, 12000]) setTimeout(hook, ms);
  g.events.on('dressing', hook);
  g.dressingDebug = D;
  return api;
}
