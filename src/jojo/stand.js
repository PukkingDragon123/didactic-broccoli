// Your Stand, GACHA GARAGE (awakened by the Arrow: src/jojo/oldman.js): a tall capsule-machine guardian modelled in
// Blender (art/blender/jojo/stand.py: a faceted human figure in the spirit of the blocky people, an angular face under
// a gloss helmet with a crest, a coin-slot plate and crank on the chest, capsule-shell pauldrons, gauntlets with a
// prize chute on the wrist, red boots; clips idle, summon, barrage, throw, pose), painted like the toys.
// It's an item in your inventory (TOOLS.jj_stand). Select it and the Stand materialises behind your right shoulder
// (it snaps in under its aura: no dither, never a glow) with ゴゴゴ; put it away and it fades out.
//   LMB            throws a real physics capsule from its chute (its arms swing in at the screen edges)
//   hold LMB       a barrage: capsules every 0.09 s and the "GACHA GACHA GACHA!" rush, up to 2.2 s, then it cools down
// A capsule that hits a troublemaker (src/jojo/enemies.js registers them) sucks them into a 1.2 m giant capsule that
// drops, wobbles and gets banged on from inside for 8 s, then pops open: they come out dazed. Anyone else just gets
// bonked ("Hey! What was that for?"), and doing that a few times a day costs you some goodwill; cats and other animals
// can't be caught (it bounces off). Never violent: nobody is hurt, the capsule is a timeout.
//   game.stand: give(), summoned, addTarget({ h, kind, onTrap(trap), alive() }) -> t, removeTarget(t), trap(h) -> Trap
// Save: game.state.stand = { awakened, given, trapped, thrown, bonks: { day, n } }.
import * as THREE from 'three';
import { loadJojo, rigOf, ditherStand } from './assets.js';
import { makeCapsule, capsuleColor } from '../game/Capsule.js';
import { SERIES } from '../data/series/index.js';
import { TOOLS } from '../data/tools.js';
import { PROPS } from '../world/props.js';
import { audio } from '../core/audio.js';
import { ensureState } from '../game/stateExt.js';
import { drawGgd, ggdWidth } from '../gfx/ggd.js';

// the first-person fists: two copies of the Stand's right arm (the left one mirrored), at 0.7 scale, shoulders low and
// out beside you, so the punches come in from the lower corners and land a third of the way in (tools: scratchpad vmsim)
const VM = { y: -1.48, z: -0.14, sc: 0.7, x: 0.24, spread: 0.3 };
const MM = 0.01; // the Stand is modelled 210 mm tall: 2.1 m in the world
const GIANT = 1.2; // the trap's height (m)
const TRAP_TIME = 8;
const BARRAGE_MAX = 2.2, BARRAGE_COOL = 3.5, TRAP_COOL = 5, THROW_GAP = 0.32, RUSH_GAP = 0.09;
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => a + Math.random() * (b - a);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3(), _q = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

const BONK = ['Hey! What was that for?', 'Ow! Was that a capsule?!', 'Who\'s throwing capsules?!', 'Do you MIND?', 'Hey! Watch it!', 'What the... a capsule?'];

// ------------------------------------------------------------------ the item
TOOLS.jj_stand = { name: 'GACHA GARAGE', icon: 'box', prop: 'jj_stand', desc: 'Your Stand. Select it to call it out. Click to throw a capsule, hold for a barrage.', keep: true, hand: 0.14 };
const figures = new Set(); // hotbar / hand figures waiting for the model
let standAsset = null;
PROPS.jj_stand = {
  id: 'jj_stand',
  mesh: () => {
    const g = new THREE.Group();
    g.name = 'jj-stand-figure';
    const fill = () => {
      const r = rigOf(standAsset);
      r.play('pose', { loop: false, fade: 0 }); r.mixer.update(0.9);
      r.root.scale.setScalar(0.001);
      g.add(r.root);
    };
    if (standAsset) fill(); else { g.userData.fill = fill; figures.add(g); }
    return g;
  },
};

// ------------------------------------------------------------------ the rush lettering (GG Display, hard ink outline)
const rushCache = new Map();
function rushImage(text, s, col = '#f6c845') {
  const k = text + '|' + s + '|' + col;
  if (rushCache.has(k)) return rushCache.get(k);
  const o = s; // the ink outline: one font pixel
  const w = ggdWidth(text, s) + o * 2 + s * 2, h = 16 * s + o * 2 + s * 2;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  drawGgd(x, text, o + s * 2, o + s * 2, { s, col: '#120c10' }); // the hard drop shadow
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) drawGgd(x, text, o + dx * o, o + dy * o, { s, col: '#120c10' });
  drawGgd(x, text, o, o, { s, col });
  const url = c.toDataURL();
  rushCache.set(k, { url, w, h });
  return rushCache.get(k);
}

class Rush {
  constructor() {
    const el = this.el = document.createElement('div');
    el.id = 'jj-rush';
    el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:40;overflow:hidden;';
    document.body.appendChild(el);
    this.items = [];
  }
  spawn(text = 'GACHA', big = false) {
    const s = big ? Math.max(3, Math.round(innerHeight / 270)) : Math.max(2, Math.round(innerHeight / 360)) + (Math.random() < 0.3 ? 1 : 0);
    const R = rushImage(text, s, big ? '#ff5a3c' : pick(['#f6c845', '#f6c845', '#ffe58a', '#ff8a3c']));
    const im = document.createElement('img');
    im.src = R.url; im.width = R.w; im.height = R.h;
    im.style.cssText = 'position:absolute;image-rendering:pixelated;';
    const x = big ? innerWidth / 2 - R.w / 2 : rnd(0.08, 0.92) * innerWidth - R.w / 2, y = big ? innerHeight * 0.2 : rnd(0.12, 0.8) * innerHeight - R.h / 2;
    im.style.left = Math.round(x) + 'px'; im.style.top = Math.round(y) + 'px';
    this.el.appendChild(im);
    this.items.push({ im, t: 0, life: big ? 1.3 : rnd(0.3, 0.5), x, y, vx: rnd(-40, 40), vy: rnd(-30, 10) });
  }
  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;
      // a jitter on the whole-pixel grid (never a smooth slide)
      it.x += it.vx * dt; it.y += it.vy * dt;
      it.im.style.left = Math.round(it.x + (Math.random() < 0.5 ? -2 : 2)) + 'px';
      it.im.style.top = Math.round(it.y) + 'px';
      if (it.t > it.life) { it.im.remove(); this.items.splice(i, 1); }
    }
  }
}

// ------------------------------------------------------------------ the giant capsule
export class Trap {
  constructor(sys, h, { series = null, onOpen = null, kind = 'enemy' } = {}) {
    const g = this.game = sys.game;
    this.sys = sys; this.h = h; this.onOpen = onOpen; this.kind = kind;
    const sid = series || pick(SERIES).id;
    const cap = makeCapsule(sid, capsuleColor(sid), { res: 'hi' });
    this.cap = cap;
    const k = GIANT / (2 * cap.r);
    cap.group.scale.setScalar(k);
    this.at = h.root.position.clone().setY(0);
    this.y = 3.4; this.vy = 0;
    this.group = new THREE.Group();
    this.group.add(cap.group);
    this.group.position.set(this.at.x, this.y + GIANT / 2, this.at.z);
    g.scene.add(this.group);
    this.t = 0; this.wob = 0; this.wobV = 0; this.wobZ = 0; this.wobZV = 0; this.bangT = 1.2;
    this.state = 'drop';
    this.shrink = 0;
    this.yaw0 = h.root.rotation.y;
    this.s0 = h.root.scale.x || 1;
    this.done = new Promise((r) => { this.resolve = r; });
    try { audio.play('whoosh', { pos: this.at.clone().setY(2), vol: 0.8 }); } catch { /* */ }
    try { g.jojo?.kana.spawn({ kind: 'ka', at: h, n: 1, dur: 1.2, size: 0.9 }); } catch { /* */ }
    h.clearGesture?.(); h.gesture?.('pose_shock');
  }

  /** Keep them in (called every frame, after the street moved everyone). */
  pin() {
    const h = this.h, r = h.root;
    if (this.state === 'free') return;
    // shrunk to fit; while the capsule falls they stand where they were hit, then on the inside of its bottom half,
    // leaning with it
    const sc = this.s0 * (1 - 0.46 * this.shrink);
    r.scale.setScalar(sc);
    const lean = this.group.rotation;
    if (this.state === 'drop') { r.position.copy(this.at); r.rotation.set(0, this.yaw0, 0); }
    else {
      _v.set(0, -GIANT / 2 + 0.05, 0).applyEuler(lean).add(this.group.position);
      r.position.copy(_v);
      r.rotation.set(lean.x, this.yaw0, lean.z);
    }
    h.hasPrev = false;
  }

  update(dt) {
    const g = this.game;
    this.t += dt;
    const G = this.group;
    if (this.state === 'drop') {
      this.shrink = Math.min(1, this.shrink + dt * 3.2);
      this.vy -= 22 * dt; this.y += this.vy * dt;
      if (this.y <= 0) {
        this.y = 0;
        if (this.vy < -3) { this.vy = -this.vy * 0.28; this.wobV += rnd(-1.6, 1.6); this.wobZV += rnd(-1.6, 1.6); try { audio.play('gachan', { pos: this.at.clone().setY(0.6), vol: 0.9 }); } catch { /* */ } g.player.shake = Math.max(g.player.shake || 0, 0.25); try { g.jojo?.kana.spawn({ kind: 'don', at: this.at.clone().setY(1.5), n: 1, dur: 1.4, size: 1.0 }); } catch { /* */ } }
        else { this.vy = 0; this.state = 'shut'; this.t = 0; this.h.gesture?.('knock'); }
      }
      G.position.y = this.y + GIANT / 2;
    } else if (this.state === 'shut') {
      // banging on the shell from inside: a jolt, a thud, バン
      if ((this.bangT -= dt) <= 0) {
        this.bangT = rnd(0.9, 1.7);
        this.wobV += rnd(-2.4, 2.4); this.wobZV += rnd(-2.4, 2.4);
        const h = this.h;
        h.clearGesture?.(); h.gesture?.(pick(['knock', 'knock', 'shout', 'stomp']));
        try { audio.play('thud', { pos: this.at.clone().setY(0.6), vol: 0.55 }); } catch { /* */ }
        if (Math.random() < 0.45) try { g.jojo?.kana.spawn({ kind: 'ban', at: this.at.clone().setY(1.35), n: 1, dur: 0.9, size: 0.7, sound: false }); } catch { /* */ }
        if (this.lines?.length && Math.random() < 0.5) g.bubbles?.say(h, this.lines.shift(), { style: 'shout' });
      }
      if (this.t >= TRAP_TIME) this.open();
    } else if (this.state === 'open') {
      this.shrink = Math.max(0, this.shrink - dt * 2.5);
      const top = this.cap.group.children[0];
      if (top) { top.position.y += dt * 0.12; top.rotation.x += dt * 4; }
      const k = Math.max(0, 1 - (this.t - 0.4) / 0.6);
      this.cap.group.scale.setScalar((GIANT / (2 * this.cap.r)) * Math.max(0.001, k));
      if (this.shrink <= 0 && this.t > 1.0) this.free();
    }
    // the wobble: a damped spring on two axes
    this.wobV += (-this.wob * 26 - this.wobV * 2.2) * dt; this.wob += this.wobV * dt;
    this.wobZV += (-this.wobZ * 26 - this.wobZV * 2.2) * dt; this.wobZ += this.wobZV * dt;
    G.rotation.set(this.wob * 0.25, 0, this.wobZ * 0.25);
  }

  open() {
    const g = this.game;
    this.state = 'open'; this.t = 0;
    try { audio.play('pop', { pos: this.at.clone().setY(1), vol: 1 }); audio.play('twist', { pos: this.at.clone().setY(1), vol: 0.6 }); } catch { /* */ }
    try { g.effects.sparks({ pos: this.at.clone().setY(1.2), count: 14, colors: [0xffffff, 0xffe070], size: 0.05 }); } catch { /* */ }
  }

  /** Gone without opening (the person was taken off the street): the shell vanishes, the person is left alone. */
  abandon() {
    this.state = 'free';
    const r = this.h.root;
    if (r.parent) { r.scale.setScalar(this.s0); r.rotation.set(0, this.yaw0, 0); r.position.y = 0; }
    this.group.removeFromParent();
    this.resolve(this);
  }

  free() {
    const g = this.game, h = this.h;
    this.state = 'free';
    h.root.scale.setScalar(this.s0);
    h.root.rotation.set(0, this.yaw0, 0);
    h.root.position.copy(this.at);
    h.clearGesture?.(); h.gesture?.('sigh');
    // dazed
    try { g.effects.mark({ sprite: 'zz', pos: h.headTop(new THREE.Vector3()), life: 3.2, size: 0.05, follow: null }); } catch { /* */ }
    this.group.removeFromParent();
    this.onOpen?.(this);
    this.resolve(this);
  }
}

// ------------------------------------------------------------------ the Stand
export class StandSys {
  constructor(game) {
    const g = this.game = game;
    this.s = ensureState(g, 'stand', { v: 1, awakened: false, given: false, trapped: 0, thrown: 0, bonks: { day: -1, n: 0 } });
    this.U = { fade: { value: 0 }, edge: { value: 0.6 }, time: { value: 0 } };
    this.fade = 0;
    this.asset = null;
    this.world = null; this.vm = null;
    this.shots = [];
    this.traps = [];
    this.targets = new Set();
    this.cool = 0; this.heat = 0; this.gap = 0; this.press = 0; this.rushing = false;
    this.vmT = 0;
    this.cats = []; this.catT = 0;
    this.showInCine = false;
    this.rush = null;
    if (this.s.awakened) this.load();
  }

  load() {
    if (this.loading) return this.loading;
    this.loading = loadJojo('stand').then((a) => {
      this.asset = standAsset = a;
      for (const f of figures) f.userData.fill?.();
      figures.clear();
      this.build();
      // the hotbar picture: render the figure now it's there
      const HB = this.game.hotbar;
      if (HB) { HB.sig = null; for (const s of HB.slots || []) { const ico = s.querySelector?.('.ico'); if (ico?.dataset.key?.includes('jj_stand')) delete ico.dataset.key; } HB.refresh?.(false); }
      return a;
    });
    return this.loading;
  }

  build() {
    const g = this.game, a = this.asset;
    // in the world: behind your shoulder
    const W = this.world = rigOf(a);
    W.root.scale.setScalar(MM);
    ditherStand(W.root, this.U);
    W.root.visible = false;
    W.root.name = 'jj-stand';
    g.scene.add(W.root);
    W.play('idle');
    // in first person: only its arms, punching in from the lower corners when it throws (the viewmodel pass draws them
    // over the scene, like your own hands); their own fade, solid when in, a quick dither out after
    this.UV = { fade: { value: 0 }, edge: { value: 0 }, time: this.U.time };
    this.vms = [1, -1].map((sx) => {
      const V = rigOf(a);
      V.root.scale.set(sx * MM * VM.sc, MM * VM.sc, MM * VM.sc);
      ditherStand(V.root, this.UV);
      V.root.traverse((o) => { if (o.isMesh) { o.visible = /^(upper|fore|flap)_r/.test(o.name); o.castShadow = false; o.receiveShadow = false; } });
      V.root.position.set(sx * VM.x, VM.y, VM.z);
      V.root.rotation.y = Math.PI - sx * VM.spread;
      V.root.visible = false;
      V.sx = sx;
      g.camera.add(V.root);
      g.renderer?.vmRoots?.add(V.root);
      V.play('idle');
      return V;
    });
    this.vm = this.vms[0];
  }

  get held() { return !!this.game.held?.holding('jj_stand'); }
  get summoned() { return this.fade > 0.5; }

  /** Into your inventory (after the awakening; dbg.stand.give()). */
  give() {
    const g = this.game, s = this.s;
    s.awakened = true;
    return this.load().then(() => {
      if (g.held.has('jj_stand')) return true;
      const ok = g.held.giveTool('jj_stand');
      if (ok) { s.given = true; g.save?.(); }
      return ok;
    });
  }

  addTarget(t) { this.targets.add(t); return t; }
  removeTarget(t) { this.targets.delete(t); }

  // ---- throwing
  canThrow() { return this.summoned && this.cool <= 0 && this.heat < BARRAGE_MAX; }

  throwOne(side = 1) {
    const g = this.game, cam = g.camera;
    const sid = pick(SERIES).id;
    const cap = makeCapsule(sid, capsuleColor(sid), { res: 'lo' });
    cam.getWorldDirection(_v);
    _u.set(1, 0, 0).applyQuaternion(cam.quaternion);
    const p = cam.getWorldPosition(new THREE.Vector3()).addScaledVector(_u, 0.3 * side).addScaledVector(UP, -0.14).addScaledVector(_v, 0.45);
    const vel = _v.clone().multiplyScalar(rnd(12.5, 14.5)).addScaledVector(UP, 1.0).addScaledVector(_u, -0.6 * side);
    g.scene.add(cap.group);
    const shot = { cap, t: 0, hit: false, prev: p.clone() };
    shot.body = g.physics.addBody({ radius: cap.r, position: p, velocity: vel, object: cap.group, restitution: 0.45, friction: 0.3, rollDamping: 1.2, onImpact: (sp) => { if (sp > 1.5 && audio.canPlay?.('jjcap', 0.04)) try { audio.play('capsuleHit', { pos: shot.cap.group.position.clone(), vol: Math.min(0.7, sp * 0.08) }); } catch { /* */ } } });
    this.shots.push(shot);
    while (this.shots.length > 48) this.drop(this.shots[0]);
    this.s.thrown++;
    try { audio.play('whoosh', { vol: 0.35, dur: 0.12 }); } catch { /* */ }
    // its arm swings in at the edge of the screen
    this.vmT = 0.55;
    const V = this.vms?.find((v) => v.sx === side);
    if (!this.rushing && V) { V.play('throw', { loop: false, fade: 0.05 }); V.thrown = true; }
    return shot;
  }

  drop(shot) {
    const g = this.game;
    this.shots = this.shots.filter((s) => s !== shot);
    if (shot.body) g.physics.removeBody(shot.body);
    shot.cap.group.removeFromParent();
  }

  /** What a capsule at p (radius r) touches: { kind: 'enemy' | 'person' | 'animal', ... } or null. */
  touch(p, r) {
    const g = this.game;
    const inHuman = (h) => {
      if (!h?.root?.visible) return false;
      const base = h.root.position, H = (h.spec?.H || 1.7) * h.root.scale.y;
      const y = Math.max(base.y + 0.15, Math.min(base.y + H - 0.1, p.y));
      return Math.hypot(p.x - base.x, p.y - y, p.z - base.z) < 0.3 + r;
    };
    for (const t of this.targets) if (t.alive?.() !== false && !t.trapped && inHuman(t.h)) return { kind: 'enemy', t };
    for (const n of g.lane?.list || []) {
      if (!n.present || !n.h) continue;
      if (n.isHuman === false) { if (Math.hypot(p.x - n.pos.x, p.y - 0.3, p.z - n.pos.z) < 0.35 + r) return { kind: 'animal', pos: n.pos.clone().setY(0.5) }; continue; }
      if (inHuman(n.h)) return { kind: 'person', h: n.h, npc: n };
    }
    for (const pd of g.pedestrians?.list || []) {
      if (pd.h && inHuman(pd.h) && ![...this.targets].some((t) => t.h === pd.h)) return { kind: 'person', h: pd.h, ped: pd };
      if (pd.dog?.pos && Math.hypot(p.x - pd.dog.pos.x, p.y - 0.25, p.z - pd.dog.pos.z) < 0.3 + r) return { kind: 'animal', pos: pd.dog.pos.clone().setY(0.4) };
    }
    for (const c of this.cats) { c.getWorldPosition(_w); if (Math.hypot(p.x - _w.x, p.y - _w.y - 0.2, p.z - _w.z) < 0.3 + r) return { kind: 'animal', pos: _w.clone().setY(_w.y + 0.35), cat: true }; }
    return null;
  }

  hitSomething(shot, T) {
    const g = this.game, B = shot.body;
    shot.hit = true;
    if (T.kind === 'enemy') { this.trap(T.t.h, T.t); this.drop(shot); return; }
    // a bonk: it bounces off them (no harm done)
    B.vel.multiplyScalar(-0.3).setY(Math.abs(B.vel.y) * 0.5 + 1.2);
    try { audio.play('capsuleHit', { pos: B.pos.clone(), vol: 0.6 }); } catch { /* */ }
    if (T.kind === 'animal') {
      try { g.effects.mark({ sprite: 'bang', pos: T.pos, life: 1, size: 0.035 }); } catch { /* */ }
      if (T.cat) try { audio.play('meow', { pos: T.pos, vol: 0.6 }); } catch { /* */ }
      return;
    }
    const h = T.h;
    try { g.effects.mark({ sprite: 'anger', pos: h.headTop(new THREE.Vector3()), color: 0xe5383b, life: 1.6, size: 0.05 }); } catch { /* */ }
    h.setExpression?.('angry', 2.5);
    const line = T.npc?.def?.lines?.bonked ? pick(T.npc.def.lines.bonked) : pick(BONK);
    if (T.npc) T.npc.say(line, { style: 'shout', dur: 2.8 });
    else g.bubbles?.say(h, line, { style: 'shout' });
    // a few of these a day and people talk
    const s = this.s, day = g.clock?.day ?? 1;
    if (s.bonks.day !== day) s.bonks = { day, n: 0 };
    s.bonks.n++;
    if (T.npc) { g.lane?.mem?.rel(T.npc.id, -1); g.lane?.mem?.gossip('bonk', { who: T.npc.name, id: T.npc.id }); }
    if (s.bonks.n === 3 || s.bonks.n === 6 || s.bonks.n % 10 === 0) {
      g.events.emit('complaint', { text: 'Somebody keeps throwing capsules at people', logged: false });
      g.news?.('People are starting to talk', 'Throwing capsules at passers-by isn\'t doing the shop any favours');
    }
  }

  /** Shut someone in a giant capsule (t: the target record, whose onTrap decides what happens next). */
  trap(h, t = null) {
    const g = this.game;
    if (t) t.trapped = true;
    const tr = new Trap(this, h, { onOpen: (x) => { if (t) t.trapped = false; t?.onOpen?.(x); } });
    if (t?.alive) tr.alive = () => t.alive() !== false;
    tr.lines = t?.lines ? [...t.lines] : ['Let me OUT!', 'Hey! HEY!', 'What IS this thing?!'];
    this.traps.push(tr);
    this.cool = TRAP_COOL;
    this.s.trapped++;
    g.save?.();
    t?.onTrap?.(tr);
    g.events.emit('jj:trapped', { kind: t?.kind || null, h });
    return tr;
  }

  // ---- the input while it's out (replaces the crosshair's usual click while you hold the Stand)
  combat(dt) {
    const g = this.game, inp = g.input, I = g.interaction;
    I.setHover?.(null);
    I.crossEl?.classList.remove('busy');
    const can = this.canThrow();
    const hint = !this.asset ? { key: '', text: 'GACHA GARAGE', sub: '...' }
      : this.cool > 0 ? { key: '', text: 'GACHA GARAGE is winding back up', sub: `${Math.ceil(this.cool)} s` }
        : this.heat >= BARRAGE_MAX ? { key: '', text: 'Overheated!', sub: 'Let go for a moment' }
          : { key: 'LMB', text: 'Throw a capsule', sub: 'Hold for a barrage · Q to put it away' };
    I.setHint?.(hint);
    I.crossEl?.classList.toggle('active', can);
    const down = inp.button(0);
    if (inp.buttonDown(0) && can) { this.throwOne(Math.random() < 0.5 ? -1 : 1); this.gap = THROW_GAP; this.press = 0; }
    if (down) {
      this.press += dt;
      if (this.press > 0.3 && can) this.rushTick(dt);
    } else {
      this.press = 0;
      if (this.rushing) this.endRush();
    }
  }

  /** One frame of the barrage (LMB held): GACHA GACHA GACHA!, a capsule from alternate hands every RUSH_GAP. */
  rushTick(dt) {
    const g = this.game;
    if (!this.rushing) {
      this.rushing = true; this.side = 1;
      // the two fists out of step: one lands while the other draws back
      for (const V of this.vms || []) { const b = V.play('barrage', { fade: 0.08, speed: 1.4 }); if (b && V.sx < 0) b.time = b.getClip().duration / 2; }
      (this.rush ||= new Rush()).spawn('GACHA GACHA GACHA!', true);
      try { g.jojo?.kana.spawn({ kind: 'do', screen: [0.86, 0.32], n: 3, dur: 2.2, side: 1 }); } catch { /* */ }
    }
    this.heat += dt;
    if ((this.gap -= dt) <= 0) { this.gap = RUSH_GAP; this.side = -this.side; this.throwOne(this.side); if (Math.random() < 0.55) this.rush.spawn('GACHA'); }
    if (this.heat >= BARRAGE_MAX) { this.cool = BARRAGE_COOL; this.endRush(); }
  }

  endRush() {
    this.rushing = false;
    this.heat = 0;
    for (const V of this.vms || []) V.play('idle', { fade: 0.2 });
  }

  update(dt) {
    const g = this.game, P = g.player;
    this.U.time.value += dt;
    if (this.cool > 0) this.cool -= dt;
    this.rush?.update(dt);
    // (dbg.stand.barrage: the rush without a mouse)
    if (this.debugRush > 0) { this.debugRush -= dt; if (this.summoned && this.cool <= 0) this.rushTick(dt); if (this.debugRush <= 0 && this.rushing) this.endRush(); }
    // the cats on the street (for "animals can't be caught"), looked up now and then
    if ((this.catT -= dt) <= 0) { this.catT = 2.5; this.cats = []; g.scene.traverse((o) => { if (o.userData?.catRig && o.visible) this.cats.push(o); }); }
    // the capsules in flight
    for (const shot of this.shots.slice()) {
      shot.t += dt;
      const B = shot.body;
      if (!shot.hit && shot.t < 2.5) {
        const T = this.touch(B.pos, shot.cap.r);
        if (T) this.hitSomething(shot, T);
      }
      if (shot.t > 4.5) {
        const k = Math.max(0.001, 1 - (shot.t - 4.5) / 0.4);
        shot.cap.group.scale.setScalar(k);
        if (shot.t > 4.9) this.drop(shot);
      }
    }
    for (const tr of this.traps.slice()) {
      // whoever was inside left the scene (their encounter was cut short): the shell just goes, nobody's touched
      if (tr.alive && !tr.alive() && tr.state !== 'free') tr.abandon();
      else tr.update(dt);
      if (tr.state === 'free') this.traps = this.traps.filter((x) => x !== tr);
    }
    if (!this.world) return;
    // summoned while it's in your hand (and you're not in a chat or a cutscene)
    const scene = (g.cutscene?.active && !this.showInCine) || g.talk?.active || g.pc?.active;
    const want = (this.held || this.showInCine) && !scene ? 1 : 0;
    const was = this.fade;
    this.fade += (want - this.fade) * Math.min(1, dt * (want ? 4 : 6));
    if (want && was < 0.05 && this.fade >= 0.05) this.onSummon();
    if (!want && this.fade < 0.02) this.fade = 0;
    this.U.fade.value = this.fade;
    const W = this.world;
    W.root.visible = this.fade > 0.01;
    if (W.root.visible) {
      // behind your right shoulder, a little above you, facing where you look, bobbing
      const yaw = P.yaw ?? 0, t = this.U.time.value;
      const bx = Math.sin(yaw), bz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
      W.root.position.set(P.pos.x + bx * 0.62 + rx * 0.5, 0.18 + Math.sin(t * 1.6) * 0.04, P.pos.z + bz * 0.62 + rz * 0.5);
      W.root.rotation.set(0, yaw + Math.PI, 0);
      if (W.cur === 'summon' && W.left() <= 0.02) W.play('idle', { fade: 0.25 });
      W.update(dt);
    }
    // the first-person arms: in while it throws
    if (this.vms) {
      if (this.vmT > 0) this.vmT -= dt;
      const want = this.fade > 0.3 && (this.vmT > 0 || this.rushing) && !scene;
      const F = this.UV.fade;
      F.value = want ? Math.min(1, F.value + dt / 0.06) : Math.max(0, F.value - dt / 0.22);
      for (const V of this.vms) {
        // a fist only while it's busy: the thrower's side for a throw, both for the barrage
        const on = F.value > 0.01 && (this.rushing || V.thrown);
        V.root.visible = on;
        if (on) { V.update(dt); V.root.position.y = VM.y + Math.sin(this.U.time.value * 30) * (this.rushing ? 0.008 : 0); }
        if (!this.rushing && V.cur === 'throw' && V.left() <= 0) { V.play('idle', { fade: 0.15 }); V.thrown = false; }
        if (F.value <= 0.01) V.thrown = false;
      }
    }
    // the item itself stays out of your hand (your hands are free; the Stand does the work)
    const it = g.held?.item;
    if (it?.kind === 'tool' && it.data.id === 'jj_stand' && it.obj) it.obj.visible = false;
  }

  onSummon() {
    const g = this.game;
    this.world?.play('summon', { loop: false, fade: 0 });
    try { audio.play('menace', { kind: 'go', vol: 0.7 }); } catch { /* */ }
    try { g.jojo?.kana.spawn({ kind: 'go', screen: [0.86, 0.36], n: 2, dur: 1.8, side: 1, size: 0.8 }); } catch { /* */ }
    g.events.emit('jj:standOut', {});
  }
}

/** The Stand, its item and the trap (call once the game exists). */
export function installStand(g) {
  const S = g.stand = new StandSys(g);
  // while the Stand is out, a click throws instead of using what's under the crosshair (select another slot to use
  // things); everything that switches the crosshair off still does
  const I = g.interaction, iu = I.update.bind(I);
  I.update = (dt) => {
    const inp = g.input;
    if (S.held && I.enabled && inp.locked && !g.pc?.active && !g.uiOpen && !g.held.reading && !g.talk?.active && !g.cutscene?.active) { I.pending = null; S.combat(dt); return; }
    iu(dt);
  };
  // after everything else moved people this frame: the trapped stay in their capsules
  const pinAll = () => { for (const tr of S.traps) tr.pin(); };
  S.pinAll = pinAll;
  return S;
}
