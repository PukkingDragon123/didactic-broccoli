// game.encounters: random encounters. Every so often, while you're out and about on the lane (or in another area that
// registers itself in game.areas), somebody comes up to you: a lost tourist, a kid with a ¥1,000 note, a collector,
// a salesman, a TV crew... Each encounter is a def with a weight, a cooldown (game hours), conditions and an async
// run(E, ctx) that stages it with the helper API below. The lane remembers: some come back days later (the man whose
// wallet you handed in, the tourist you sent the wrong way), and nobody repeats too soon.
//
// Pacing, in real time out and about (Settings > Game > Random encounters): normal, one every 3-4 minutes outside;
// rare about every 8; often about every 2 (a bit more on a busy street, fewer late at night; each def's own
// cooldown still holds, so nothing repeats the same day). The wait counts only while one could start. Never during Grandpa's tutorial and scenes, cutscenes,
// a chat, the PC, the salon, interiors (game.places.where), the shop itself, while you carry a box or drag something,
// mid-chore or on an odd job. At most one encounter is staged at a time; an idle system costs one timer per frame.
// One cut short by the game (a cutscene, going inside) isn't used up: a one-off can happen again, a follow-up is put
// back a few hours. Staged people keep this side of walls (area.inside) and find their way again when wedged.
//
//   game.encounters.add(def)             register an encounter (other areas push theirs; see below)
//   game.encounters.run(id, { force, data, near })   stage one now (debug / tests)  -> Promise<outcome>
//   game.encounters.active               the running stage (or null)       .stats   .list()   .rate ('normal'...)
//   game.encounters.later(id, { days, data })        schedule a follow-up
// Defs from other modules: push onto (game.pendingEncounters ||= []) before this installs (drained at install), or call
// game.encounters.add(def) after (pushes onto game.pendingEncounters later are picked up too).
//
// ---------------------------------------------------------------- the def
//   { id, area: 'lane' | 'river' | 'station' | 'any', weight: n | (game) => n, cooldown: game hours (default 48),
//     when?(game, E) -> bool, once?: true (only ever once), followUp?: true (only when scheduled with later()),
//     info?: { who, when, choices: [...], result } (shots/encounters/LIST.txt), run: async (E, ctx) => {} }
//   ctx: { def, area, data (a follow-up's data), day, hour }
//
// ---------------------------------------------------------------- the helper API (E)
// People (passers-by built with the street's own machinery: src/world/Pedestrians.js, src/people/presets.js):
//   const p = await E.person({ preset: 'tourist', arch?: 'visitor', seed?, name?, at?: Vector3 | spot name, near?: m })
//       appears out of your sight (area.spawn), or at `at`. presets: salaryman office_lady schoolgirl schoolboy grandma
//       grandpa kid tourist otaku gyaru mom delivery construction shopkeeper; arch 'tipsy' sways, 'dogwalker' has a dog.
//   await p.approach({ dist: 1.5, call: 'Excuse me!' })   walks up to you, stops at a polite distance, faces you
//       (false: you walked off / it took too long)
//   await p.say(text, { style: 'say' | 'shout' | 'think', gesture, expr })   a floating line (waits until read)
//   p.gesture(name)   p.expr(name)   p.nod()   p.look('player' | Vector3 | null)   p.face('player' | Vector3)
//   await p.walkTo(Vector3 | spot name, { speed })   p.stayBy(other, side) (a pair walking together; null: stop)
//   p.hold(lowpixModelId, { hand, at, scale })   p.cig() (lit: smoke puffs)   p.can(drinkId)   p.bag()   p.cart()
//   await p.lead(to, { callBack })   walks you somewhere, waits when you fall behind (false: you went off)
//   await p.leave({ run })       walks off and despawns out of sight      p.toShop()  becomes a customer of your shop
//   p.alive   p.pos   p.h (the Human)   p.p (the pedestrian record)   p.dist (to you)   p.clicked (you clicked them)
// Talking:
//   const i = await E.hail(p, 'Excuse me...', ['What is it?', 'Sorry, not now.'], { time: 9 })   -1: ignored
//   const i = await E.ask(p, ['A', 'B', 'C'], { time: 7 })  a quick floating reply (no camera move)
//   const i = await E.choose(objectOrPerson, ['A', 'B'], { time, prompt })   the same, floating over a thing
//   const r = await E.talk(p, async (t) => { await t.say('...'); const i = await t.choose(['A', 'B']); }, { cast })
//       the cinematic chat (src/talk/Talk.js; the step-list script format works too); t.as(castKey, text) for
//       somebody else in it
//   While any choice waits, the asker's last line stays up over them (E.holdLine, E.keepLines).
//   E.me(text)   your own floating line
// Consequences:
//   E.cash   E.pay(yen) -> bool   E.give(yen)   E.capsule(series?) -> data   E.food(id)   E.cosmetic(id, from)
//   E.rel(npcId, d)   E.rep(n, why)  (shop reputation: + footfall for a day or two, - a complaint)   E.xp(n)
//   E.flag(key[, value])   E.mem (this encounter's own memory object)   E.later(id, { days, data })   E.emit(name, d)
//   E.gossip(kind, data)   E.news(text, sub)   E.outcome(text)  (the log / stats line)   E.sfx(name, pos?)
//   E.propAt(lowpixModelId, pos, { rotY })   a thing set down in the world   E.mark(p, 'heart' | 'note' | 'bang'...)
// World & time: E.hour  E.day  E.weekday  E.weekend  E.night  E.season  E.weather ('clear' | 'hot' | 'drizzle' |
//   'sunny' | 'cloudy' | 'windy' | 'muggy')  E.shopOpen  E.level  E.held -> { kind, id, key, name } | null
//   E.series() (series in your machines, else licensed)  E.seriesName(id)  E.itemName(key)  E.owns(key)  E.met(id)
//   E.spares(seriesId?) -> your spare figures [{ k, key, finish, n, name, rarity, series, value }]  E.takeSpare(k)
//   E.value(key, finish) (what a figure is worth)  E.turnPrice(seriesId)
//   E.spot(name) -> Vector3   E.area   E.player (pos)   await E.wait(sec)   await E.until(fn, timeout)
// Everything a stage spawns is cleaned up when it ends (walked off and despawned; props removed).
import * as THREE from 'three';
import { ensureState } from '../../game/stateExt.js';
import { prebuildHuman, humanReady } from '../../people/index.js';
import { talk as voiceOf } from '../../people/voice.js';
import { hash2 } from '../../core/util.js';
import { formatYen } from '../../core/util.js';
import { SERIES_BY_ID, getItem } from '../../data/series/index.js';
import { rollCapsule, itemValue } from '../../game/economy.js';
import { assetSlot } from '../../kit/assets.js';
import { lpAsset } from '../../kit/lowpixWorld.js';
import { holdIn, free } from '../../npc/streetProps.js';
import { onScreen } from './areas.js';
import { audio, SOUNDS } from '../../core/audio.js';
import { Cart, cigMesh, canMesh, bagMesh } from '../../npc/streetProps.js';

const V = (x, z) => new THREE.Vector3(x, 0, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const ABORT = { abort: true };
export const RATES = { off: 0, rare: 0.41, normal: 1, often: 2.3 };
const SFX_ALIAS = { bump: 'thud', crunch: 'capsuleHit', coin: 'coinClink', rustle: 'paper', gulp: 'pour' };
const BASE_GAP = 195; // real seconds out and about between one encounter's end and the next (normal, an afternoon)
// the forecast the morning mail reads out (src/room/mail.js), as a kind
const WEATHER = ['clear', 'hot', 'drizzle', 'sunny', 'cloudy', 'windy', 'muggy'];

export class Encounters {
  constructor(game) {
    this.game = game;
    this.defs = new Map();
    this.s = ensureState(game, 'encounters', { v: 2, last: {}, n: {}, flags: {}, mem: {}, follow: [], log: [], budget: 60, gap: BASE_GAP, recent: [] });
    if ((this.s.v || 1) < 2) { this.s.v = 2; this.s.gap = BASE_GAP; this.s.budget = Math.min(this.s.budget || 0, 60); } // (v1 paced in game minutes)
    if (!Array.isArray(this.s.follow)) this.s.follow = [];
    if (!Array.isArray(this.s.log)) this.s.log = [];
    if (!Array.isArray(this.s.recent)) this.s.recent = [];
    this.active = null;
    this.checkT = 3;
    this.acc = 0; // real seconds since the last check
    this.rtT = 0;
    this.auto = null; // tests: { on, pick(n) }
    // outT: real seconds spent outside (an encounter running counts), startsOut: outT at each start (soak rates)
    this.stats = { staged: 0, done: 0, aborted: 0, failed: 0, ignored: 0, errors: 0, byId: {}, byArea: {}, byDay: {}, outcomes: [], why: {}, maxPeople: 0, spawned: 0, despawned: 0, outT: 0, startsOut: [] };
  }

  get rate() { const r = this.game.state.settings?.encounters; return r in RATES ? r : 'normal'; }
  set rate(v) { if (v in RATES) { this.game.state.settings.encounters = v; this.game.save?.(); } }

  /** Register an encounter def (replaces one with the same id). */
  add(def) {
    if (!def || !def.id || typeof def.run !== 'function') { console.warn('encounter def needs an id and run()', def?.id); return false; }
    this.defs.set(def.id, { area: 'lane', weight: 1, cooldown: 48, ...def });
    return true;
  }
  drain() {
    const q = this.game.pendingEncounters;
    if (!Array.isArray(q) || !q.length) return;
    for (const d of q.splice(0)) this.add(d);
  }
  list() {
    return [...this.defs.values()].map((d) => ({ id: d.id, area: d.area, weight: typeof d.weight === 'function' ? 'fn' : d.weight, cooldown: d.cooldown, followUp: !!d.followUp, once: !!d.once, n: this.s.n[d.id] || 0, last: this.s.last[d.id] ?? null, info: d.info || null }));
  }

  // ------------------------------------------------------------------ where you are, and whether now's a good time
  /** The area you're standing in (game.areas), or null. */
  areaAt(pos = this.game.player.pos) {
    const A = this.game.areas || {};
    if (A.lane?.contains(pos)) return A.lane;
    for (const a of Object.values(A)) { try { if (a && a !== A.lane && a.contains?.(pos)) return a; } catch { /* a broken area */ } }
    return null;
  }
  /** Why no encounter may start right now (null: free). */
  blocked() {
    const g = this.game;
    if (g.state.__visit || g.visiting) return 'visit';
    if (!g.story?.done) return 'tutorial';
    const gp = g.grandpa;
    if (gp && gp.mode !== 'gone' && gp.mode !== 'off' && (gp.mode === 'scene' || gp.mode === 'guide' || gp.leaving || gp.hidden)) return 'grandpa';
    if (g.cutscene?.active) return 'cutscene';
    if (g.talk?.active || g.talk?.quickList?.length) return 'talk';
    if (g.pc?.active) return 'pc';
    if (g.dressing?.isOpen) return 'salon';
    if (g.uiOpen) return 'ui';
    if (g.places?.where || g.places?.busy) return 'inside';
    if (g.cinema?.photo?.active || g.jojo?.rival?.active) return 'scene';
    const H = g.held;
    if (H?.item?.kind === 'box' || H?.busy || H?.has?.('enc_rice')) return 'carrying';
    if (g.drag?.active) return 'dragging';
    if (g.interaction?.holding || g.fp?.act) return 'chore';
    if (g.life?.jobs?.active) return 'job';
    if (g.timeStop?.frozen) return 'timestop';
    if (g.player?.frozen) return 'frozen';
    return null;
  }

  // ------------------------------------------------------------------ the clock of it all
  update(dt) {
    this.outTick(dt);
    if (this.active) { this.active.tick(dt); this.acc = 0; return; }
    this.acc += dt;
    if ((this.checkT -= dt) > 0) return;
    this.checkT = 1.25;
    if (this.game.pendingEncounters?.length) this.drain();
    const g = this.game, c = g.clock;
    if (!c) return;
    const now = c.stamp;
    // real seconds (a debug clock speed-up speeds this up too; a long hitch counts for a few seconds at most)
    const run = Math.min(this.acc, 5) * Math.max(1, Math.min(8, c.speed || 1));
    this.acc = 0;
    const mult = RATES[this.rate];
    if (!mult) return;
    const why = this.blocked();
    const area = why ? null : this.areaAt();
    if (why || !area) { this.stats.why[why || 'indoors'] = (this.stats.why[why || 'indoors'] || 0) + 1; return; }
    this.s.budget += run;
    this.expireFollowUps(now);
    const gap = this.gapNow(mult);
    const due = this.dueFollowUp(area);
    if (this.s.budget < (due ? gap * 0.45 : gap)) return;
    const def = due ? this.defs.get(due.id) : this.choose(area);
    if (!def) { this.s.budget = gap * 0.75; return; }
    if (due) this.s.follow.splice(this.s.follow.indexOf(due), 1);
    this.s.budget = 0;
    this.s.gap = BASE_GAP * rnd(0.7, 1.3);
    const SO = this.stats.startsOut; SO.push(Math.round(this.stats.outT)); if (SO.length > 300) SO.shift();
    this.start(def, { data: due?.data || null, area });
  }

  /** Real seconds outside between encounters right now. */
  gapNow(mult) {
    const g = this.game, h = (g.clock?.hours ?? 12) % 24;
    let k = 1 / mult;
    if (h >= 22 || h < 6) k *= 1.6; else if (h >= 20) k *= 1.15;
    // a busy street: more people about, more chances somebody wants something
    const n = g.pedestrians?.list?.length || 0;
    k /= 1 + Math.min(0.25, n * 0.025);
    k /= Math.min(1.15, Math.max(0.9, g.calendar?.busy?.() ?? 1));
    return (this.s.gap || BASE_GAP) * k;
  }
  /** Soak numbers: real seconds spent outside (in an area, not in a scene, a menu or a building). */
  outTick(dt) {
    this.rtA = (this.rtA || 0) + dt;
    if ((this.rtT -= dt) > 0) return;
    this.rtT = 1;
    const a = this.rtA; this.rtA = 0;
    if (!this.areaAt()) return;
    const why = this.active ? null : this.blocked();
    if (!why || why === 'talk' || why === 'carrying' || why === 'chore' || why === 'dragging') this.stats.outT += a;
  }

  /** A weighted pick among the encounters that fit this area and moment. */
  choose(area, { exclude = [] } = {}) {
    const g = this.game, now = g.clock?.stamp ?? 0, E = this.probe(area);
    const L = [];
    let tot = 0;
    for (const d of this.defs.values()) {
      if (d.followUp || exclude.includes(d.id)) continue;
      if (d.area !== 'any' && d.area !== area.id) continue;
      if (d.once && this.s.n[d.id]) continue;
      if (this.s.recent.includes(d.id)) continue;
      const last = this.s.last[d.id];
      if (last !== undefined && now - last < (d.cooldown ?? 48) * 60) continue;
      let ok = true;
      try { ok = !d.when || !!d.when(g, E); } catch (e) { console.warn('encounter when()', d.id, e); ok = false; }
      if (!ok) continue;
      let w = typeof d.weight === 'function' ? d.weight(g, E) : d.weight;
      w = +w || 0;
      if (w <= 0) continue;
      L.push([d, w]); tot += w;
    }
    if (!L.length) return null;
    let x = Math.random() * tot;
    for (const [d, w] of L) { x -= w; if (x <= 0) return d; }
    return L[L.length - 1][0];
  }
  /** A stage-less E for when() checks (the read-only helpers). */
  probe(area) { return new Stage(this, { id: '_probe' }, area, null, true); }

  // ------------------------------------------------------------------ follow-ups ("the one you helped comes back")
  later(id, { days = 2, data = null, window = 4 } = {}) {
    const g = this.game, now = g.clock?.stamp ?? 0;
    const at = now + Math.max(0.05, days) * 1440 * rnd(0.85, 1.15);
    this.s.follow.push({ id, at: Math.round(at), until: Math.round(at + window * 1440), data });
    if (this.s.follow.length > 24) this.s.follow.shift();
  }
  dueFollowUp(area) {
    const now = this.game.clock?.stamp ?? 0, E = this.probe(area);
    for (const f of this.s.follow) {
      if (f.at > now) continue;
      const d = this.defs.get(f.id);
      if (!d || (d.area !== 'any' && d.area !== area.id)) continue;
      try { if (d.when && !d.when(this.game, E, f.data)) continue; } catch { continue; }
      return f;
    }
    return null;
  }
  expireFollowUps(now) { if (this.s.follow.some((f) => f.until < now)) this.s.follow = this.s.follow.filter((f) => f.until >= now); }

  // ------------------------------------------------------------------ staging one
  /** Stage an encounter now. Resolves with its outcome text. */
  run(id, { force = true, data = null, near = null } = {}) {
    const def = this.defs.get(id);
    if (!def) return Promise.resolve('no such encounter: ' + id);
    if (this.active) return Promise.resolve('busy: ' + this.active.def.id);
    const area = (def.area !== 'any' ? this.game.areas?.[def.area] : null) || this.areaAt() || this.game.areas?.lane;
    if (!area) return Promise.resolve('no area');
    if (!force) { const why = this.blocked(); if (why) return Promise.resolve('blocked: ' + why); }
    return this.start(def, { data, area, near });
  }

  start(def, { data = null, area, near = null } = {}) {
    const g = this.game, st = new Stage(this, def, area, data);
    st.near = near;
    this.active = st;
    const S = this.stats, day = g.clock?.day ?? 1;
    S.staged++;
    S.byId[def.id] = (S.byId[def.id] || 0) + 1;
    S.byArea[area.id] = (S.byArea[area.id] || 0) + 1;
    // per day, by area and the part of it you were in (lane / passage / park / back street...)
    const reg = area.region?.(g.player.pos), where = reg && reg !== area.id ? `${area.id}/${reg}` : area.id;
    (S.byDay[day] ||= {})[where] = (S.byDay[day][where] || 0) + 1;
    this.s.last[def.id] = g.clock?.stamp ?? 0;
    this.s.n[def.id] = (this.s.n[def.id] || 0) + 1;
    this.s.recent.push(def.id); if (this.s.recent.length > 4) this.s.recent.shift();
    g.events.emit('encounter', { id: def.id, area: area.id, phase: 'start' });
    const ctx = { def, area, data, day, hour: g.clock?.hours ?? 12 };
    st.promise = (async () => {
      try { await def.run(st, ctx); if (!st.result) st.result = 'done'; S.done++; } catch (e) {
        if (e === ABORT) {
          st.result = st.result || 'aborted: ' + (st.abortWhy || '?'); S.aborted++;
          // cut short by the game (a cutscene, going inside...), not by you: a one-off isn't used up, a follow-up comes back
          if (!['slapped', 'debug', 'timeout'].includes(st.abortWhy)) {
            if (def.once) this.s.n[def.id] = Math.max(0, (this.s.n[def.id] || 1) - 1);
            if (def.followUp) this.later(def.id, { days: 0.25, data, window: 3 });
          }
        } else { console.error('encounter', def.id, e); st.result = 'error: ' + (e?.message || e); S.errors++; }
      }
      await st.cleanup();
      if (this.active === st) this.active = null;
      this.s.log.push({ id: def.id, day, h: +(g.clock?.hours ?? 0).toFixed(1), area: area.id, out: String(st.result).slice(0, 80) });
      if (this.s.log.length > 40) this.s.log.shift();
      S.outcomes.push(`${def.id}: ${st.result}`); if (S.outcomes.length > 80) S.outcomes.shift();
      g.events.emit('encounter', { id: def.id, area: area.id, phase: 'end', result: st.result });
      g.save?.();
      return st.result;
    })();
    return st.promise;
  }

  /** Weather for the day (the morning mail's forecast) and the hour: 'drizzle' only in the morning. */
  weather() {
    const g = this.game, day = g.clock?.day ?? 1, h = g.clock?.hours ?? 12;
    let w = WEATHER[Math.floor(hash2(day, 17) * WEATHER.length)];
    if (w === 'drizzle' && h >= 12) w = 'clear';
    const season = g.calendar?.season?.() || 'spring';
    if (w === 'hot' && (season === 'winter' || season === 'autumn')) w = 'clear';
    if (w === 'muggy' && season === 'winter') w = 'cloudy';
    return w;
  }

  /** Tests: answer every floating choice by itself (pick(n) -> index; default a random one). */
  autoAnswer(on = true, pickFn = null, delay = 0.8) { this.auto = on ? { on: true, pick: pickFn || ((n) => Math.floor(Math.random() * n)), t: 0, delay } : null; return on; }
  autoTick(dt) {
    const A = this.auto, g = this.game;
    if (!A?.on) return;
    A.t += dt;
    if (A.t < 0.9) return;
    for (const q of g.talk?.quickList || []) if (q.list.result === null && q.list.t > A.delay) { q.list.pick(A.pick(q.list.options.length, q.list.options)); A.t = 0; return; }
    const ch = g.talk?.session?.choice;
    if (ch && ch.result === null && ch.t > A.delay) { ch.pick(A.pick(ch.options.length, ch.options)); A.t = 0; }
  }
}

// ------------------------------------------------------------------ one staged encounter: the E handed to run()
export class Stage {
  constructor(sys, def, area, data, probe = false) {
    this.sys = sys;
    this.game = sys.game;
    this.def = def;
    this.area = area;
    this.data = data;
    this.people = [];
    this.props = [];
    this.waits = [];
    this.t = 0;
    this.aborted = false;
    this.result = null;
    this.probeOnly = probe;
    this.chkT = 0;
  }

  // ---- the frame
  tick(dt) {
    this.t += dt;
    this.sys.autoTick(dt);
    for (let i = this.waits.length - 1; i >= 0; i--) {
      const w = this.waits[i];
      let done = false;
      try { done = w.fn(dt); } catch (e) { this.waits.splice(i, 1); w.rej(e); continue; }
      if (done) { this.waits.splice(i, 1); w.res(done); }
    }
    for (const P of this.people) P.tick(dt);
    if ((this.chkT -= dt) > 0) return;
    this.chkT = 0.5;
    const S = this.sys.stats, n = this.game.pedestrians?.list?.filter((p) => p.encounter).length || 0;
    if (n > S.maxPeople) S.maxPeople = n;
    if (this.aborted) return;
    // things that end an encounter early (a chat with one of them keeps it going)
    const g = this.game;
    const why = g.places?.where ? 'went inside' : g.cutscene?.active ? 'cutscene' : g.pc?.active ? 'pc' : g.dressing?.isOpen ? 'salon' : this.t > (this.def.timeout || 240) ? 'timeout' : null;
    // (a stage can hold on through a cutscene: someone shut in a giant capsule stays shut in; src/jojo/enemies.js)
    if (why === 'cutscene' && this.holdCutscene?.()) return;
    if (why && !(g.talk?.active && this.people.some((P) => g.talk.with === P.p))) this.abort(why);
  }
  abort(why) {
    if (this.aborted) return;
    this.aborted = true; this.abortWhy = why;
    const W = this.waits.filter((w) => !w.raw);
    this.waits = this.waits.filter((w) => w.raw);
    for (const w of W) w.rej(ABORT);
  }
  /** Resolves with fn(dt)'s first truthy value (false after `timeout` seconds). Rejects when the stage aborts. */
  until(fn, timeout = Infinity, raw = false) {
    if (this.aborted && !raw) return Promise.reject(ABORT);
    let t = 0;
    const TO = {};
    return new Promise((res, rej) => this.waits.push({ raw, fn: (dt) => { t += dt; if (t >= timeout) return TO; return fn(dt); }, res: (v) => res(v === TO ? false : v), rej }));
  }
  wait(sec) { let t = 0; return this.until((dt) => (t += dt) >= sec); }
  check() { if (this.aborted) throw ABORT; }

  async cleanup() {
    for (const W of this.waits.splice(0)) W.rej(ABORT);
    this.aborted = true;
    // a question still floating beside one of them goes unanswered
    for (const q of this.game.talk?.quickList || []) if (q.list.result === null && this.people.some((P) => P.p === q.who)) q.list.pick(-1);
    for (const pr of this.props.splice(0)) pr.removeFromParent();
    const g = this.game;
    // whoever's still about walks off (out of sight, then they're gone); frame-driven, so it keeps pace with the game
    for (const P of this.people) if (P.alive && !P.away) P.goAway();
    let acc = 0;
    await this.until((dt) => {
      acc += dt;
      if (acc >= 0.25) { acc = 0; for (const P of this.people) P.awayTick(); }
      return this.people.every((P) => !P.alive || P.p.encounter === null);
    }, 90, true);
    for (const P of this.people) P.remove();
    // a rice sack still in your hands (somebody's shopping) goes back with them
    const H = g.held;
    for (let i = 0; i < (H?.slots?.length || 0); i++) if (H.slots[i]?.kind === 'tool' && /^enc_/.test(H.slots[i].data.id)) H.consume(i);
  }

  // ---- read-only helpers (also on the probe used by when())
  get player() { return this.game.player.pos; }
  get hour() { return (this.game.clock?.hours ?? 12) % 24; }
  get day() { return this.game.clock?.day ?? 1; }
  get weekday() { return this.game.clock?.weekday ?? 3; }
  get weekend() { const g = this.game; try { const d = g.calendar.dateOf(g.clock.day); return d.weekday === 0 || d.weekday === 6 || (d.specials || []).some((s) => s.kind === 'holiday'); } catch { return false; } }
  get special() { const g = this.game; try { return g.calendar.dateOf(g.clock.day).specials || []; } catch { return []; } }
  get night() { const h = this.hour; return h >= 20 || h < 5; }
  get season() { return this.game.calendar?.season?.() || 'spring'; }
  get month() { try { return this.game.calendar.dateOf(this.game.clock.day).month; } catch { return 4; } }
  get weather() { return this.sys.weather(); }
  get shopOpen() { return !!this.game.sim?.isOpen?.(); }
  get level() { return this.game.progress?.level ?? 1; }
  get cash() { return Math.floor(this.game.wallet?.cash ?? this.game.state.money ?? 0); }
  get name() { return this.game.state.avatar?.name || 'kiddo'; }
  get mem() { const m = this.sys.s.mem; return m[this.def.id] || (m[this.def.id] = {}); }
  get held() {
    const it = this.game.held?.item;
    if (!it) return null;
    if (it.kind === 'tool') return { kind: 'tool', id: it.data.id };
    if (it.kind === 'toy') return { kind: 'toy', key: it.data.key, name: getItem(it.data.key)?.name || 'figure', series: getItem(it.data.key)?.series };
    if (it.kind === 'capsule') return { kind: 'capsule', series: it.data.series };
    return { kind: it.kind };
  }
  machines() { return (this.game.machines || []).filter((m) => !m.data.broken && !m.data.fallen); }
  stocked() { return this.machines().filter((m) => m.data.stock?.length > 0); }
  /** Series in your machines (else the ones you're licensed for). */
  series() {
    const s = [...new Set(this.stocked().map((m) => m.data.series))].filter((id) => SERIES_BY_ID[id]);
    return s.length ? s : (this.game.state.licenses || []).filter((id) => SERIES_BY_ID[id]);
  }
  seriesName(id) { return SERIES_BY_ID[id]?.name || 'the rain charms'; }
  secretOf(id) { return SERIES_BY_ID[id]?.items?.find((i) => i.rarity === 'secret') || null; }
  itemName(key) { return getItem(key)?.name || 'figure'; }
  owns(key) { const d = this.game.state.discovered?.[key]; return !!d && (d.n || 0) > 0; }
  /** Your spare figures in storage (of one series, or all): [{ k, key, finish, n, name, rarity, value }]. */
  spares(seriesId = null) {
    const out = [];
    for (const [k, n] of Object.entries(this.game.state.storage || {})) {
      const [key, finish] = k.split('|');
      const it = getItem(key);
      if (n > 0 && it && (!seriesId || it.series === seriesId)) out.push({ k, key, finish: finish || 'normal', n, name: it.name, rarity: it.rarity, series: it.series, value: itemValue(key, finish || 'normal') });
    }
    return out;
  }
  /** Take one spare figure (a storage key) out of storage: given away or sold to somebody. */
  takeSpare(k) {
    const S = this.game.state.storage || {};
    if (!(S[k] > 0)) return false;
    if (--S[k] <= 0) delete S[k];
    this.game.save?.();
    return true;
  }
  value(key, finish = 'normal') { return itemValue(key, finish); }
  turnPrice(seriesId) { return SERIES_BY_ID[seriesId]?.price || 200; }
  met(id) { return !!this.game.state.npcs?.met?.[id]; }
  relOf(id) { return this.game.state.npcs?.people?.[id]?.rel || 0; }
  flag(k, v) { const f = this.sys.s.flags; if (v !== undefined) f[k] = v; return f[k]; }
  spot(name) { const s = this.area?.spots?.[name]; const p = s?.pos || s; return p ? V(p.x, p.z) : null; }
  yen(n) { return formatYen(n); }
  pick(a) { return pick(a); }
  rnd(a, b) { return rnd(a, b); }
  chance(p) { return Math.random() < p; }

  // ---- consequences
  pay(n) { if (this.cash < n) return false; return this.game.spend(n, 'encounter'); }
  give(n) { if (n > 0) this.game.addMoney(n, false, 'encounter'); }
  xp(n, why = 'encounter') { this.game.progress?.addXP?.(n, why); }
  news(text, sub = '') { this.game.news?.(text, sub); }
  emit(name, data = {}) { this.game.events.emit('encounter:' + name, { id: this.def.id, ...data }); }
  gossip(kind, data = {}) { this.game.laneMemory?.gossip(kind, { by: 'encounter', id: this.def.id, ...data }); }
  rel(id, d) { return this.game.laneMemory?.rel(id, d); }
  later(id, o) { this.sys.later(id, o); }
  outcome(text) { this.result = text; }
  /** Shop reputation: word of mouth brings people in for a day or two; a bad turn is a complaint. */
  rep(n, why = '') {
    const g = this.game;
    if (n > 0) {
      const sim = g.sim, now = g.clock?.stamp ?? 0;
      if (sim?.s?.ads) sim.s.ads.push({ reach: Math.min(0.5, 0.07 * n), until: now + 1440 * (0.6 + 0.35 * n) });
      this.gossip('kind', { what: why || this.def.id });
    } else if (n < 0) {
      g.events.emit('complaint', { text: why || this.def.id, logged: false });
      this.gossip('rude', { what: why || this.def.id });
    }
  }
  /** A capsule into your hands (or at your feet when they're full). */
  capsule(series = null) {
    const g = this.game, list = series ? [series] : this.series();
    const sid = list.length ? pick(list) : 'teruteru';
    if (!SERIES_BY_ID[sid]) return null;
    const roll = rollCapsule(sid, Math.random);
    const data = { series: sid, key: roll.key, finish: roll.finish, rarity: roll.rarity, ...(roll.variant ? { variant: roll.variant } : {}) };
    const p = g.camera.getWorldPosition(new THREE.Vector3());
    const dir = g.camera.getWorldDirection(new THREE.Vector3());
    const ent = g.items.spawnCapsule(data, p.addScaledVector(dir, 0.35).add(new THREE.Vector3(0, -0.25, 0)));
    if (!g.items.pickUp(ent)) ent.body?.vel?.set?.(0, 0, 0);
    return data;
  }
  /** Something to eat or drink (a FOODS id) into your hands, or at your feet. */
  food(id) {
    const g = this.game;
    if (g.held.canTake()) return g.held.giveTool(id);
    const p = g.player.pos;
    g.items.spawnTool({ id }, new THREE.Vector3(p.x, 0.02, p.z).add(g.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize().multiplyScalar(0.5)));
    return true;
  }
  cosmetic(id, from) { return !!this.game.cosmetics?.grant?.(id, { from, kind: 'gift' }); }
  /** A sound (the shared audio engine's names, plus a few aliases), at a point or at you. */
  sfx(name, pos = null, vol = 0.6) {
    const n = SFX_ALIAS[name] || name;
    if (!SOUNDS[n]) return;
    const at = pos ? (pos.isVector3 ? pos.clone() : new THREE.Vector3(pos.x, pos.y ?? 1, pos.z)) : this.game.player.pos.clone().setY(1.2);
    try { audio.play(n, { pos: at, vol }); } catch { /* audio not ready */ }
  }
  ownsCosmetic(id) { return !!this.game.cosmetics?.owns?.(id); }

  // ---- talking
  /** Your own line, floating just below your view (and spoken in your voice). */
  me(text) {
    const g = this.game, v = new THREE.Vector3();
    const at = () => { g.camera.getWorldDirection(v); return g.camera.position.clone().addScaledVector(v, 0.9).add(new THREE.Vector3(0, -0.3, 0)); };
    g.bubbles?.say(at, text, { style: 'me', dur: Math.max(2.2, 1 + text.length * 0.05) });
    try { if (g.monologue) g.talk.speech?.speak(text, g.monologue.profile, { priority: 'self' }); } catch { /* no speech */ }
    return this.wait(Math.min(2.6, 0.8 + text.length * 0.035));
  }
  /** A quick floating reply beside them (no camera move); their last line stays up above them while it waits.
   *  time 0: no time limit (until you walk off). -1: ignored or you walked off. Clicking them = the first. */
  async ask(P, options, { time = 8, prompt = '' } = {}) {
    const g = this.game;
    this.check();
    if (!g.talk || !P.alive) return -1;
    if (g.talk.active) await this.until(() => !g.talk.active, 30);
    P.clicked = false;
    const pr = g.talk.quick(P.p, options, { time, prompt });
    let done = false, res = -1;
    pr.then((i) => { done = true; res = i; });
    const held = this.holdLine(P);
    try {
      await this.until(() => {
        if (done) return true;
        held.tick();
        if (P.clicked) { const q = g.talk.quickList.find((x) => x.who === P.p); q?.list.pick(0); P.clicked = false; }
        if (!P.alive) { for (const q of g.talk.quickList) if (q.who === P.p) q.list.pick(-1); }
        return false;
      }, time ? time + 6 : 150);
    } finally {
      held.release();
      if (!done) { for (const q of g.talk.quickList) if (q.who === P.p && q.list.result === null) q.list.pick(-1); }
    }
    if (res >= 0) await this.me(options[res]);
    return res;
  }
  /** Keep P's last line up over them, typed out in full, while a question waits on you (brought back if it had
   *  already faded or something else pushed it off; not spoken twice). Returns { tick() (every frame while it
   *  waits), release() (the line then fades as usual) }. */
  holdLine(P) {
    const B = this.game.bubbles;
    if (!B || !P?.alive || !P.lineText) return { tick() {}, release() {} };
    const show = () => {
      let b = P.line?.line;
      if (!b || b.closing || b.dead) {
        const hook = B.onSay;
        B.onSay = null;
        try { P.line = B.say(P.h, P.lineText, { style: P.lineStyle, hold: true }); } finally { B.onSay = hook; }
        b = P.line?.line;
      }
      if (b) { b.life = Infinity; P.line.finish(); }
      return b;
    };
    let b = show();
    return {
      tick: () => { if (P.alive && (!b || b.closing || b.dead || b.life !== Infinity)) b = show(); },
      release: () => { if (b && !b.closing && !b.dead && b.life === Infinity) b.life = b.t + 1.6; },
    };
  }
  /** A quick floating choice over a person or a thing (a wallet on the ground...). -1: ignored / walked off. */
  async choose(target, options, { time = 8, prompt = '' } = {}) {
    const g = this.game;
    this.check();
    if (!g.talk) return -1;
    if (target instanceof Person) return this.ask(target, options, { time, prompt });
    if (g.talk.active) await this.until(() => !g.talk.active, 30);
    const obj = target, who = { name: '', color: '#ffd23f', isObject3D: false, pos: obj.position, headPos: (out) => obj.getWorldPosition(out).add(new THREE.Vector3(0, 1.25, 0)) };
    const pr = g.talk.quick(who, options, { time, prompt });
    let done = false, res = -1;
    pr.then((i) => { done = true; res = i; });
    try { await this.until(() => done, time + 6); } finally {
      if (!done) { for (const q of g.talk.quickList) if (q.who === who && q.list.result === null) q.list.pick(-1); }
    }
    if (res >= 0) await this.me(options[res]);
    return res;
  }
  /** They say something, then a quick reply. */
  async hail(P, line, options = ['Yes? What is it?', 'Sorry, not now.'], o = {}) {
    if (line) await P.say(line, { gesture: o.gesture, expr: o.expr, style: o.style });
    return this.ask(P, options, o);
  }
  /** The cinematic chat with them (talk.start: the over-the-shoulder two-shot); resolves with the script's result
   *  (null if it couldn't start). In a script function, the speaker's last line stays up over them (instead of
   *  closing once read) until the next line, so it's still there while your choices wait (keepLines). */
  async talk(P, script, opts = {}) {
    const g = this.game;
    this.check();
    if (!g.talk || !P.alive) return null;
    if (g.talk.active) await this.until(() => !g.talk.active, 30);
    const p = P.p;
    p.talking = true; p.wait = 999; p.path = [];
    let res = null;
    const sc = typeof script === 'function' ? (api) => script(this.keepLines(api)) : script;
    try {
      res = await g.talk.start(p, sc, { name: P.name, color: P.color, ...opts, cast: Object.fromEntries(Object.entries(opts.cast || {}).map(([k, w]) => [k, w?.p || w])) });
    } finally { if (P.alive) { p.talking = false; p.wait = 0; } for (const w of Object.values(opts.cast || {})) if (w?.p) { w.p.talking = false; w.p.wait = 0; } }
    this.check();
    return res;
  }
  /** A chat script's api (src/talk/Talk.js) whose lines stay up until the next one (or your answer): the session
   *  closes each line once it's read; here that close is put off, so a question is still floating over whoever
   *  asked it while the choices are up. Closed for real on the next line, on your pick, and when the script ends. */
  keepLines(api) {
    const s = api.session;
    let kept = null;
    const drop = () => { const k = kept; kept = null; k?.(); };
    // (the session's say() makes its line synchronously, before its first wait: s.line is that line right after)
    const keep = () => { const h = s.line; if (h) h.close = ((real) => () => { kept = real; })(h.close); };
    const line = async (who, text, o = {}, fx = null) => {
      drop();
      if (fx) await s.effects(fx);
      const pr = s.say(who, text, o);
      if (who !== s.me) keep();
      await pr;
    };
    const out = {
      ...api,
      say: (text, o = {}) => line(s.spk, text, o, { gesture: o.gesture, expr: o.expr, sound: o.sound }),
      as: (key, text, o) => line(s.who(key), text, o),
      me: (text, o) => line(s.me, text, o),
      choose: (opts, o) => {
        const pr = api.choose(opts, o), L = s.choice;
        // your pick (or the time running out) is the end of their question
        if (L) s.talk.until(() => { if (L.result === null && s.choice === L) return false; drop(); return true; });
        else drop();
        return pr;
      },
    };
    const run = out.run;
    out.run = (steps) => { drop(); return run(steps); };
    s.talk.until(() => { if (!s.ended && s.talk.session === s) return false; drop(); return true; }); // (the chat's over)
    return out;
  }

  // ---- people
  /** Somebody (a Human preset) who appears out of your sight (or at `at`). */
  async person({ preset = 'salaryman', arch = 'visitor', seed = null, name = null, color = '#e8d8b8', at = null, near = null, minD, maxD } = {}) {
    this.check();
    const g = this.game, Pd = g.pedestrians;
    if (!Pd) throw new Error('no pedestrians');
    const member = { preset, seed: seed ?? (1 + Math.floor(Math.random() * 1e6)) };
    prebuildHuman(member, g.renderer?.renderer);
    await this.until(() => humanReady(member), 3);
    this.check();
    // spawned by the street's own machinery (prebuilt person, archetype props: a dog, a sway), then handed to us
    const keep = Pd.next;
    Pd.next = { arch, members: [member], dir: 1 };
    Pd.prebuildNext = () => {};
    let p;
    try { p = Pd.spawn('ambient'); } finally { delete Pd.prebuildNext; Pd.next = keep; }
    if (p.mate) Pd.remove(p.mate);
    const pl = g.player.pos;
    let where = typeof at === 'string' ? this.spot(at) : at;
    if (!where && this.near) where = this.nearPoint(this.near);
    if (!where && near) where = this.nearPoint(near);
    if (!where) {
      const sp = this.area?.spawn;
      const pt = typeof sp === 'function' ? sp.call(this.area, pl, { minD, maxD }) : Array.isArray(sp) ? this.offScreen(sp) : null;
      where = pt ? V(pt.x ?? pt.pos?.x, pt.z ?? pt.pos?.z) : V(pl.x > 0 ? -31 : 31, 9.2);
    }
    // a point given beside somebody else (a companion) that's in a wall: the nearest free spot round it
    const W = this.area?.walkable;
    if (W && !W.call(this.area, where)) {
      search: for (const rr of [0.4, 0.8, 1.2]) for (let i = 0; i < 8; i++) {
        const q = V(where.x + Math.cos(i * Math.PI / 4) * rr, where.z + Math.sin(i * Math.PI / 4) * rr);
        if (W.call(this.area, q)) { where = q; break search; }
      }
    }
    const r = p.h.root;
    r.position.set(where.x, 0, where.z);
    r.rotation.y = Math.atan2(pl.x - where.x, pl.z - where.z);
    p.h.hasPrev = false;
    if (p.dog) { p.dog.pos.set(where.x + 0.6, 0, where.z + 0.3); }
    if (p.cart) { p.cart.dispose?.(); p.cart = null; p.h.clearGesture?.(); } // (no shopping cart unless asked for)
    if (preset === 'grandma' || preset === 'grandpa') p.speed = Math.min(p.speed, 0.85);
    if (preset === 'kid') p.speed = Math.max(p.speed, 1.05);
    Object.assign(p, { state: 'encounter', gate: false, path: [], plan: [], wantsIn: false, collector: false, ambient: true, visited: true, asked: true, job: null, jobW: null, encounter: this, face: null, lookAt: null, met: true });
    const P = new Person(this, p, { name: name || `the ${(p.h.spec.name || 'stranger').toLowerCase()}`, color });
    this.people.push(P);
    this.sys.stats.spawned++;
    return P;
  }
  /** A point near you (for staging people right beside you: tests, the contact sheet). */
  nearPoint(d = 5) {
    const g = this.game, pl = g.player.pos, dir = g.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
    const ok = (q) => (this.area?.walkable ? this.area.walkable(q) : this.area?.contains?.(q) ?? true) && !g.crowd?.blocked?.(q.x, q.z, 0.3);
    // in front of you, then to the sides, then closer, then behind: never inside a wall (null: the usual spawn)
    for (const k of [1, 0.7, 0.45]) {
      for (const a of [0.35, -0.35, 0.7, -0.7, 0, 1.1, -1.1, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
        const c = Math.cos(a), s = Math.sin(a);
        const q = V(pl.x + (dir.x * c - dir.z * s) * d * k, pl.z + (dir.x * s + dir.z * c) * d * k);
        if (ok(q)) return q;
      }
    }
    return null;
  }
  offScreen(list) {
    const g = this.game, pl = g.player.pos;
    const L = list.map((q) => q.pos || q).filter((q) => !onScreen(g.camera, q.x, q.z));
    const A = (L.length ? L : list.map((q) => q.pos || q));
    return A.sort((a, b) => Math.abs(Math.hypot(a.x - pl.x, a.z - pl.z) - 14) - Math.abs(Math.hypot(b.x - pl.x, b.z - pl.z) - 14))[0];
  }
  /** Waypoints from a to b in this area. */
  route(a, b) {
    const w = this.area?.walk;
    const pts = typeof w === 'function' ? w.call(this.area, a, b) : [b];
    return (pts && pts.length ? pts : [b]).map((q) => V(q.x ?? q.pos?.x, q.z ?? q.pos?.z));
  }
  /** A small world model (lowpix id) set down at a point (removed when the encounter ends). */
  propAt(id, pos, { rotY = 0, cast = true, keep = false } = {}) {
    const s = assetSlot(lpAsset(id), { cast });
    s.position.set(pos.x, pos.y || 0, pos.z);
    s.rotation.y = rotY;
    this.game.scene.add(s);
    if (!keep) this.props.push(s);
    return s;
  }
  /** A floating sprite over someone (heart, note, bang, anger, drop, zz...). */
  mark(P, sprite, o = {}) { try { this.game.effects.mark({ sprite, pos: P.h.headTop(new THREE.Vector3()), life: 1.6, size: 0.045, ...o }); } catch { /* */ } }
}

// ------------------------------------------------------------------ a staged person
export class Person {
  constructor(stage, p, { name, color }) {
    this.stage = stage;
    this.game = stage.game;
    this.p = p;
    this.h = p.h;
    this.name = name;
    this.color = color;
    this.clicked = false;
    this.props = [];
    this.lookMode = 'player';
    this.away = false;
    this.voice = voiceOf(p.h);
    // a click talks to them (or answers their call); RMB still slaps
    const orig = p.hit.userData.handler;
    this.origHandler = orig;
    const self = this, g = this.game;
    p.hit.userData.handler = {
      ...orig,
      reach: 2.8,
      hint: (held, hit) => {
        if (g.talk?.active) return null;
        if (self.away || !self.wantsClick) return orig?.hint?.(held, hit) ?? null;
        return { key: 'LMB', text: `Talk to ${self.name}`, sub: 'RMB: slap' };
      },
      use: (...a) => { if (!self.away && self.wantsClick) { self.clicked = true; return false; } return orig?.use?.(...a); },
    };
    this.wantsClick = true;
  }
  get alive() { return !!this.game.pedestrians?.list?.includes(this.p); }
  get pos() { return this.h.root.position; }
  get dist() { const pl = this.game.player.pos; return Math.hypot(pl.x - this.pos.x, pl.z - this.pos.z); }
  get moving() { return this.p.path.length > 0; }

  tick(dt) {
    const p = this.p;
    if (!this.alive) return;
    // the street's steering can shove somebody sideways in a tight gap: never let a centre cross a wall or fence
    const In = this.stage.area?.inside, r0 = this.h.root.position;
    if (In) {
      if (In.call(this.stage.area, r0)) (this.lastIn ||= new THREE.Vector3()).set(r0.x, 0, r0.z);
      else if (this.lastIn && Math.hypot(r0.x - this.lastIn.x, r0.z - this.lastIn.z) < 1.5) { r0.x = this.lastIn.x; r0.z = this.lastIn.z; }
    }
    // wedged against a corner with somewhere to go: find the way again, then step clear of the wall
    if (p.path.length && !p.talking && !(p.wait > 0)) {
      if ((this.stT = (this.stT || 0) + dt) > 4) {
        const L = this.stLast || (this.stLast = r0.clone());
        if (Math.hypot(r0.x - L.x, r0.z - L.z) < 0.15) {
          this.stN = (this.stN || 0) + 1;
          const dest = p.path[p.path.length - 1];
          p.path = this.stage.route(r0.clone(), V(dest.x, dest.z));
          if (this.stN >= 2) this.stage.area?.nudge?.(r0);
        } else this.stN = 0;
        L.set(r0.x, 0, r0.z); this.stT = 0;
      }
    } else this.stT = 0;
    // a companion keeps to their side while they walk
    const B = this.buddy;
    if (B && !this.away && !p.talking && B.other.alive && (B.t -= dt) <= 0) {
      B.t = 0.3;
      const o = B.other, r = o.pos, yaw = o.h.root.rotation.y;
      const tx = r.x - Math.cos(yaw) * B.side - Math.sin(yaw) * 0.2, tz = r.z + Math.sin(yaw) * B.side - Math.cos(yaw) * 0.2;
      const q = V(tx, tz), A = this.stage.area, reg = A?.region?.(r);
      // their side, else a step behind them, else just toward them: never over a wall or fence from where they are
      const good = (v) => (!A?.walkable || A.walkable(v)) && (!A?.region || A.region(v) === reg);
      if (!good(q)) { q.x = r.x - Math.sin(yaw) * 0.8; q.z = r.z - Math.cos(yaw) * 0.8; }
      if (!good(q)) { const dx = this.pos.x - r.x, dz = this.pos.z - r.z, l = Math.hypot(dx, dz) || 1; q.x = r.x + dx / l * 0.7; q.z = r.z + dz / l * 0.7; }
      if (!good(q)) { q.x = r.x; q.z = r.z; }
      const d = Math.hypot(q.x - this.pos.x, q.z - this.pos.z);
      if (o.moving || d > 0.9) { p.path = d > 0.35 ? this.stage.route(this.pos.clone(), q) : []; p.goSpeed = Math.max(0.7, (o.p.goSpeed || o.p.speed) * (d > 1.2 ? 1.25 : 1)); }
      if (!o.moving && d < 0.9) { p.path = []; this.faceAt = this.faceAt || 'player'; }
    }
    // a slap (or anything) sent them off the street's way: walk off our way instead (never through walls)
    if (p.state === 'leave') this.goAway(!!p.slapped);
    if (this.lookMode === 'player' && !p.talking) p.lookAt = this.game.camera.position;
    if (!p.path.length && !p.talking && this.faceAt) { const r = this.pos, at = this.faceAt === 'player' ? this.game.player.pos : this.faceAt; p.face = Math.atan2(at.x - r.x, at.z - r.z); }
  }

  // ---- lines and body language
  say(text, { style = 'say', gesture, expr, dur, wait = true } = {}) {
    if (!this.alive) return this.stage.wait(0.1);
    if (gesture === 'nod') this.nod(); else if (gesture) this.gesture(gesture);
    if (expr) this.expr(expr);
    const d = dur ?? Math.max(2.4, 1.2 + String(text).length * 0.055);
    const ln = this.game.bubbles?.say(this.h, text, { dur: d, style, onChar: this.voice });
    if (ln) { this.line = ln; this.lineText = String(text); this.lineStyle = style; } // (held up while a question waits)
    return wait ? this.stage.wait(Math.min(d, 0.7 + String(text).length * 0.042)) : Promise.resolve();
  }
  shout(text, o = {}) { return this.say(text, { ...o, style: 'shout' }); }
  think(text, o = {}) { return this.say(text, { ...o, style: 'think' }); }
  gesture(name) { if (this.alive) { this.h.clearGesture?.(); this.h.gesture?.(name); } }
  clearGesture() { this.h.clearGesture?.(); }
  expr(name, hold = 3) { this.h.setExpression?.(name, hold); }
  nod(k = 0.8) { this.h.nod?.(k); }
  look(at = 'player') { this.lookMode = at === 'player' ? 'player' : null; this.p.lookAt = at === 'player' ? this.game.camera.position : at; }
  face(at = 'player') { this.faceAt = at; }

  // ---- moving
  /** Walk somewhere in the area (a spot name or a point); resolves true on arrival. */
  async walkTo(to, { speed = null, timeout = 60, near = 0.3 } = {}) {
    const st = this.stage, p = this.p;
    if (!this.alive) return false;
    const dest = typeof to === 'string' ? st.spot(to) : V(to.x, to.z);
    if (!dest) return false;
    p.path = st.route(this.pos.clone(), dest);
    p.goSpeed = speed;
    this.faceAt = null;
    const ok = await st.until(() => !this.alive || !p.path.length || Math.hypot(this.pos.x - dest.x, this.pos.z - dest.z) < near, timeout);
    if (this.alive && p.path.length && Math.hypot(this.pos.x - dest.x, this.pos.z - dest.z) < near) p.path = [];
    return !!ok && this.alive;
  }
  /** Where to stand to talk to you: dist m from you, toward them, on free walkable ground. */
  /** Is q in the same part of the area as you (no fence or wall between)? */
  sameSide(q) {
    const A = this.stage.area, rp = A?.region?.(this.game.player.pos);
    return !rp || A.region(q) === rp;
  }
  standPoint(dist) {
    const st = this.stage, g = this.game, pl = g.player.pos, A = st.area;
    let dx = this.pos.x - pl.x, dz = this.pos.z - pl.z;
    const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    for (const a of [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, 2.2, -2.2, Math.PI]) {
      const c = Math.cos(a), s = Math.sin(a);
      const q = V(pl.x + (dx * c - dz * s) * dist, pl.z + (dx * s + dz * c) * dist);
      if (A?.walkable ? !A.walkable(q) : A?.contains && !A.contains(q)) continue;
      if (!this.sameSide(q)) continue; // not across a fence from you
      if (g.crowd?.blocked?.(q.x, q.z, 0.26)) continue;
      const o = g.crowd?.occupied?.(q.x, q.z, 0.4, this.p.a);
      if (o && o !== g.crowd.playerAgent && !(this.buddy && o === this.buddy.other.p.a)) continue;
      return q;
    }
    return null;
  }
  /** Walk up to you and stop at a polite distance, facing you. false: you walked off, or it took too long. */
  async approach({ dist = 1.5, call = null, timeout = 55, speed = null, giveUp = 32 } = {}) {
    const st = this.stage, p = this.p, g = this.game;
    let called = false, reT = 0, t = 0;
    this.faceAt = null;
    return st.until((dt) => {
      if (!this.alive) return 'gone';
      t += dt;
      const d = this.dist;
      if (d > giveUp && t > 6) return 'timeout';
      if (call && !called && d < 8 && onScreen(g.camera, this.pos.x, this.pos.z)) { called = true; this.say(call, { wait: false, gesture: 'wave' }); }
      if (d < dist + 0.4 && this.sameSide(this.pos)) {
        p.path = []; this.faceAt = 'player'; this.look('player');
        return true;
      }
      if ((reT -= dt) <= 0) {
        reT = d > 6 ? 0.8 : 0.35;
        const q = this.standPoint(dist) || g.player.pos.clone();
        p.path = st.route(this.pos.clone(), q);
        p.goSpeed = speed || (d > 10 ? Math.max(p.speed, 1.3) : null);
      }
      return false;
    }, timeout).then((ok) => ok === true || (ok === false && this.alive && this.dist < dist + 0.6));
  }
  /** Walk with you to somewhere: they lead, wait for you when you fall behind. false: you went off. */
  async lead(to, { wait = 4.5, timeout = 120, callBack = null } = {}) {
    const st = this.stage, p = this.p, g = this.game;
    const dest = typeof to === 'string' ? st.spot(to) : V(to.x, to.z);
    if (!dest || !this.alive) return false;
    const route = st.route(this.pos.clone(), dest);
    let paused = false, calledT = 0, far = 0;
    p.path = route.slice();
    return st.until((dt) => {
      if (!this.alive) return 'gone';
      const d = this.dist;
      const left = Math.hypot(this.pos.x - dest.x, this.pos.z - dest.z);
      if (left < 0.4 || (!p.path.length && left < 1.2)) { p.path = []; return true; }
      if (d > wait && !paused) { paused = true; p.wait = 999; this.faceAt = 'player'; }
      if (paused && d < wait - 1.2) { paused = false; p.wait = 0; this.faceAt = null; }
      if (paused) {
        far += dt;
        if ((calledT -= dt) <= 0 && callBack) { calledT = 7; this.say(pick(callBack), { wait: false, gesture: 'beckon' }); }
        if (d > 26 || far > 40) return 'lost';
      } else far = 0;
      return false;
    }, timeout).then((ok) => { p.wait = 0; return ok === true; });
  }
  /** Keep beside another person (a pair: the TV crew, a mother and child) while they walk; null to stop. */
  stayBy(other, side = 0.7) { this.buddy = other ? { other, side, t: 0 } : null; }
  /** A lowpix world model in their hand. */
  hold(id, { hand = 'R', at = [0, -0.07, 0.02], rot = [0, 0, 0], scale = 1 } = {}) {
    const gr = new THREE.Group(), s = assetSlot(lpAsset(id), { cast: true });
    s.rotation.set(...rot); s.scale.setScalar(scale);
    gr.add(s);
    holdIn(this.h, gr, hand, at);
    this.props.push(gr);
    return gr;
  }
  drop(gr) { gr?.removeFromParent(); this.props = this.props.filter((x) => x !== gr); if (this.p.smoking === gr) this.p.smoking = null; }
  /** A cigarette in hand; lit (smoke puffs, the street's own) unless lit: false. */
  cig({ lit = true } = {}) {
    const c = holdIn(this.h, cigMesh(), 'R', [0.0, -0.075, 0.025]);
    c.rotation.x = 0.3;
    this.props.push(c);
    if (lit) this.light(c);
    return c;
  }
  light(c) { this.p.smoking = c; this.gesture('smoke'); this.stage.sfx('lighter', this.pos.clone().setY(1.5), 0.4); }
  /** A drink can / bottle (a FOODS id) in hand. */
  can(id = 'vd_morning', hand = 'R') { const m = holdIn(this.h, canMesh(id), hand, [0, -0.075, 0.035]); this.props.push(m); return m; }
  /** A corner-shop carrier bag, held by its handles. */
  bag(hand = 'L') { const m = holdIn(this.h, bagMesh(), hand, [0, -0.02, 0]); this.props.push(m); return m; }
  /** A granny shopping cart pulled behind (the street's own). */
  cart() {
    if (this.p.cart) return this.p.cart;
    this.p.cart = new Cart(this.game.scene);
    this.h.gesture?.('pull_cart');
    return this.p.cart;
  }
  /** Becomes a customer of your shop: walks on along the lane and turns in when passing (if it's open). */
  toShop() {
    const Pd = this.game.pedestrians, p = this.p;
    if (!this.alive || !Pd) return;
    this.away = true;
    this.restore();
    p.encounter = null; p.ambient = false; p.wantsIn = true; p.visited = false; p.asked = false;
    const r = this.pos;
    if (this.stage.area?.region?.(r) && this.stage.area.region(r) !== 'lane') {
      // back to the lane first, the street's own walk does the rest
      p.state = 'encounter'; p.path = this.stage.route(r.clone(), V(10.55, 7.3)); this.toShopPending = true; return;
    }
    p.dir = r.x < 0.4 ? 1 : -1; p.laneZ = p.dir > 0 ? 7.2 : 11.0;
    Pd.walkOn(p);
    p.path = [V(r.x + p.dir * 1, p.laneZ), V(p.dir * 35, p.laneZ)];
  }
  /** Leave: walk away, then gone once out of your sight. */
  async leave({ run = false } = {}) {
    if (!this.alive) return;
    this.goAway(run);
    await this.stage.until(() => { this.awayTick(); return !this.alive; }, 40).catch(() => {});
  }
  goAway(run = false) {
    const p = this.p, st = this.stage, g = this.game;
    if (!this.alive) return;
    this.away = true;
    p.talking = false; p.wait = 0; p.lookAt = null; p.face = null;
    // hands back on the lead / the cart / the handlebars
    const hold = p.dog ? 'leash' : p.cart ? 'pull_cart' : p.bike ? 'handlebar' : null;
    if (hold) { this.h.clearGesture?.(); this.h.gesture?.(hold); }
    this.lookMode = null; this.faceAt = null;
    // the nearest way out that isn't toward you
    const pl = g.player.pos, r = this.pos;
    const ex = (st.area?.exits || [V(-31.5, 9), V(31.5, 9)]).map((q) => V(q.x ?? q.pos?.x, q.z ?? q.pos?.z));
    let best = ex[0], bs = Infinity;
    for (const q of ex) {
      const path = st.route(r.clone(), q);
      let len = 0, a = r; for (const w of path) { len += Math.hypot(w.x - a.x, w.z - a.z); a = w; }
      // (walking past you is fine, but not straight back through you)
      const towardYou = (q.x - r.x) * (pl.x - r.x) + (q.z - r.z) * (pl.z - r.z) > 0 && Math.hypot(pl.x - r.x, pl.z - r.z) < 3 ? 6 : 0;
      if (len + towardYou < bs) { bs = len + towardYou; best = q; }
    }
    p.path = st.route(r.clone(), best);
    p.state = 'encounter';
    p.encRouted = true;
    p.goSpeed = run ? 2.6 : null;
    this.awayT = 0;
  }
  /** Out of sight and a fair way off (or at the exit): gone. */
  awayTick() {
    if (!this.alive) return;
    const p = this.p, g = this.game;
    if (this.toShopPending && !p.path.length) { this.toShopPending = false; this.toShop(); return; }
    if (!this.away || p.encounter === null) return;
    this.awayT = (this.awayT || 0) + 0.25;
    const d = this.dist;
    if (!p.path.length || (d > 13 && !onScreen(g.camera, this.pos.x, this.pos.z)) || this.awayT > 75) this.remove();
  }
  restore() {
    if (this.origHandler && this.p.hit) this.p.hit.userData.handler = this.origHandler;
    if (this.p.smoking && this.props.includes(this.p.smoking)) this.p.smoking = null;
    for (const gr of this.props.splice(0)) free(gr);
  }
  remove() {
    const Pd = this.game.pedestrians;
    if (this.p.encounter === null) return; // handed over to the street (a customer now)
    this.restore();
    if (this.alive) { Pd.remove(this.p); this.stage.sys.stats.despawned++; }
  }
}

export { ABORT };
