// Room round a conversation: while an encounter runs, a chat is on or a question floats beside somebody, the
// passers-by (the street's pedestrians and the lane's own people) keep at least 1.5 m from you and never walk or
// stand between you (in a chat: the camera over your shoulder) and whoever's talking to you. Walkers step round (behind you, past the far side of the
// speaker, or out to the side); people standing about move off to one side and watch for a moment. The
// encounter's own people (and whoever you're talking to) are left alone.
//   const C = new Clearance(game, encounters); C.update(dt) every frame; C.stats (soak tests: how close anyone came,
//   seconds anybody spent too close / in between, detours, watchers)
import * as THREE from 'three';

const MIN = 1.9; // planning: 1.5 m, and room for a walker cutting a corner
const LANE = 0.9; // planning: half the width of the strip kept free between you and a speaker
const RAD = 2.5; // how wide a walker goes round you
const AHEAD = 3.2; // how far along a walker's route to look
const SPK = 1.05; // planning: room left round each speaker (so the street's steering never squeezes a walker in)
const M_LANE = 0.6; // measuring: a body this close to the line between you and the speaker is in the way
const NEAR = 8; // nobody further off than this matters
const TURNS = [0, 0.5, -0.5, 1, -1, 1.45, -1.45]; // ways out from you to try (radians off straight back), in turn
const V = (x, z) => new THREE.Vector3(x, 0, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const _v = new THREE.Vector3();

export class Clearance {
  constructor(game, sys) {
    this.game = game;
    this.sys = sys;
    this.chkT = 0;
    this.on = false;
    // per speaker: ux, uz, L (the way to them from you, how far), sx, sz (where they stand) and the strip kept free
    // between the view and them: from ox, oz (your eyes, or the chat camera over your shoulder) along cux, cuz for cL
    this.spk = [];
    this.push = new Map(); // mover -> { x, z } (a spot they're being eased towards)
    this.stats = { activeT: 0, minD: Infinity, nearT: 0, betweenT: 0, nearAnyT: 0, detours: 0, watchers: 0, eased: 0 };
  }

  /** Who's talking to you right now (feet positions), and who must be left alone; null: nothing's on. */
  scene() {
    const g = this.game, st = this.sys.active, T = g.talk, pts = [], skip = new Set();
    let on = false;
    if (st && !st.aborted) {
      on = true;
      // (whoever's walking off, or walking with somebody who is, isn't talking to you any more)
      for (const P of st.people) { skip.add(P.p); if (P.alive && !P.away && !P.buddy?.other?.away && !(P.moving && P.dist > 2.5) && P.dist < NEAR) pts.push(P.pos.clone()); }
    }
    if (T?.session) {
      on = true;
      const s = T.session.spk;
      if (s?.ref) skip.add(s.ref);
      for (const c of Object.values(T.session.cast || {})) if (c?.ref) skip.add(c.ref);
      try { if (s?.feet) pts.push(s.feet(new THREE.Vector3())); } catch { /* a speaker without feet */ }
    }
    for (const q of T?.quickList || []) {
      if (q.list.result !== null) continue;
      on = true;
      if (q.who) skip.add(q.who);
      try { if (q.spk?.feet) pts.push(q.spk.feet(new THREE.Vector3())); } catch { /* */ }
    }
    return on ? { pts, skip } : null;
  }

  /** The ground they may stand on (the area's own walkable test). */
  walkable(q) {
    const A = this.area;
    if (!A) return true;
    try { return A.walkable ? A.walkable(q) : A.contains ? A.contains(q) : true; } catch { return true; }
  }

  /** 'near' (too close to you), 'between' (between you and a speaker), 'crowding' (right by a speaker) or null. */
  bad(x, z, min = MIN, lane = LANE, spkR = SPK) {
    const pl = this.game.player.pos, dx = x - pl.x, dz = z - pl.z;
    if (dx * dx + dz * dz < min * min) return 'near';
    for (const s of this.spk) {
      const ex = x - s.ox, ez = z - s.oz, t = ex * s.cux + ez * s.cuz;
      if (t > 0 && t < s.cL - 0.2 && Math.abs(ex * s.cuz - ez * s.cux) < lane) return 'between';
      if (spkR && Math.hypot(x - s.sx, z - s.sz) < spkR) return 'crowding';
    }
    return null;
  }
  /** Does a straight walk from a toward b (its first `max` metres) cross the space round you? things: or run into
   *  a thing (a parked van, a planter: the street's steering would push them off the line, maybe into you). */
  segBad(a, b, max = 7, things = false) {
    let L = Math.hypot(b.x - a.x, b.z - a.z);
    const k = L > max ? max / L : 1;
    L *= k;
    const n = Math.max(1, Math.ceil(L / 0.25)), bx = a.x + (b.x - a.x) * k, bz = a.z + (b.z - a.z) * k, C = this.game.crowd, pl = this.game.player.pos;
    for (let i = 1; i <= n; i++) {
      const x = a.x + (bx - a.x) * i / n, z = a.z + (bz - a.z) * i / n;
      if (this.bad(x, z)) return true;
      // (a thing far from you is their own business)
      if (things && Math.abs(x - pl.x) < 4.5 && Math.abs(z - pl.z) < 4.5 && C?.blocked?.(x, z, 0.6)) return true;
    }
    return false;
  }
  /** A spot a person can stand on: walkable, not in a thing. */
  free(q, r = 0.35) { return this.walkable(q) && !this.game.crowd?.blocked?.(q.x, q.z, r); }
  /** Does the next stretch of their route cross the space round you? Returns the point it's headed for. */
  routeBad(r, path) {
    let a = r, left = AHEAD;
    for (let i = 0; i < path.length && left > 0; i++) {
      const b = path[i], L = Math.hypot(b.x - a.x, b.z - a.z);
      const e = L > left ? V(a.x + (b.x - a.x) * left / L, a.z + (b.z - a.z) * left / L) : b;
      if (this.segBad(a, e)) return true;
      left -= L; a = b;
    }
    return false;
  }

  /** Ways round (one or two waypoints): behind you, past the far side of the speaker, out to either side; both legs
   *  and the way on to `goal` clear of the space round you. null: there's none. */
  around(r, goal) {
    const pl = this.game.player.pos, C = [];
    const s = this.spk[0];
    if (s) {
      const { ux, uz } = s, nx = -uz, nz = ux, sx = pl.x + ux * s.L, sz = pl.z + uz * s.L;
      for (const k of [0, 1, -1]) C.push(V(pl.x - ux * RAD + nx * k, pl.z - uz * RAD + nz * k));
      for (const k of [0, 1.1, -1.1]) C.push(V(sx + ux * 1.8 + nx * k, sz + uz * 1.8 + nz * k));
      for (const sd of [1, -1]) {
        C.push(V(pl.x + nx * sd * RAD - ux * 0.6, pl.z + nz * sd * RAD - uz * 0.6), V(pl.x + nx * sd * RAD + ux * s.L * 0.6, pl.z + nz * sd * RAD + uz * s.L * 0.6));
        C.push(V(sx + nx * sd * 1.8 + ux * 0.6, sz + nz * sd * 1.8 + uz * 0.6), V(pl.x - ux * RAD + nx * sd * 1.8, pl.z - uz * RAD + nz * sd * 1.8));
      }
    } else {
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; C.push(V(pl.x + Math.cos(a) * RAD, pl.z + Math.sin(a) * RAD)); }
    }
    const ok = C.filter((q) => this.free(q) && !this.bad(q.x, q.z));
    const d = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
    const end = (q) => !goal || !this.segBad(q, goal, 7, true);
    let best = null, bc = Infinity;
    const first = ok.filter((q) => !this.segBad(r, q, 7, true));
    for (const q of first) {
      if (!end(q)) continue;
      const c = d(r, q) + (goal ? d(q, goal) : 0);
      if (c < bc) { bc = c; best = [q]; }
    }
    if (best) return best;
    for (const q of first) for (const q2 of ok) {
      if (q2 === q || this.segBad(q, q2, 7, true) || !end(q2)) continue;
      const c = d(r, q) + d(q, q2) + (goal ? d(q2, goal) : 0);
      if (c < bc) { bc = c; best = [q, q2]; }
    }
    return best;
  }
  /** A spot to one side of the conversation to stand and watch from (nearest to where they are). */
  aside(r) {
    const pl = this.game.player.pos, s = this.spk[0], C = [];
    if (s) {
      const { ux, uz } = s, nx = -uz, nz = ux, m = Math.min(s.L * 0.5, 0.9);
      for (const sd of [1, -1]) for (const k of [2.4, 2.9]) C.push(V(pl.x + ux * m + nx * sd * k, pl.z + uz * m + nz * sd * k), V(pl.x + nx * sd * k - ux * 0.5, pl.z + nz * sd * k - uz * 0.5));
    }
    const dx = r.x - pl.x, dz = r.z - pl.z, d = Math.hypot(dx, dz) || 1;
    C.push(V(pl.x + dx / d * 2.4, pl.z + dz / d * 2.4));
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; C.push(V(pl.x + Math.cos(a) * 2.5, pl.z + Math.sin(a) * 2.5)); }
    // the way there: clear of you and of things; from inside the space round you, at least never closer to you
    const inside = !!this.bad(r.x, r.z), d0 = Math.min(1.5, Math.hypot(r.x - pl.x, r.z - pl.z)) - 0.05;
    const leg = (q) => {
      if (!inside) return !this.segBad(r, q, 7, true);
      const L = Math.hypot(q.x - r.x, q.z - r.z), n = Math.max(1, Math.ceil(L / 0.25)), Cr = this.game.crowd;
      for (let i = 1; i <= n; i++) {
        const x = r.x + (q.x - r.x) * i / n, z = r.z + (q.z - r.z) * i / n;
        if (Math.hypot(x - pl.x, z - pl.z) < d0 || this.bad(x, z, 0, M_LANE, 0) || Cr?.blocked?.(x, z, 0.6)) return false;
      }
      return true;
    };
    let best = null, bc = Infinity;
    for (const q of C) {
      if (!this.free(q) || this.bad(q.x, q.z)) continue;
      if (this.game.crowd?.occupied?.(q.x, q.z, 0.45)) continue;
      const c = Math.hypot(q.x - r.x, q.z - r.z);
      if (c < bc && leg(q)) { bc = c; best = q; }
    }
    return best;
  }

  /** Everyone who might be in the way: [{ m, r, path, kind }] (not people off the street: in a front garden behind
   *  its fence, indoors). */
  movers(skip) {
    const g = this.game, pl = g.player.pos, out = [], A = this.area;
    const off = (r) => { try { return !!A?.inside && !A.inside(r); } catch { return false; } };
    for (const p of g.pedestrians?.list || []) {
      if (p.encounter || skip.has(p) || !p.h.root.visible || p.talking) continue;
      if (p.sit || p.sliding || p.state === 'queue' || p.state === 'play' || p.state === 'goIn' || p.bike) continue;
      const r = p.h.root.position;
      if (Math.abs(r.x - pl.x) > NEAR || Math.abs(r.z - pl.z) > NEAR || off(r)) continue;
      out.push({ m: p, r, kind: 'ped' });
    }
    for (const n of g.lane?.list || []) {
      if (!n.present || n.busy || skip.has(n) || n.h.seated || n.knocking || n.machine || n.staff || n.inBush) continue;
      const r = n.pos;
      if (Math.abs(r.x - pl.x) > NEAR || Math.abs(r.z - pl.z) > NEAR || off(r)) continue;
      out.push({ m: n, r, kind: 'npc' });
    }
    return out;
  }

  update(dt) {
    const g = this.game, pl = g.player.pos;
    // easing people out of the way (every frame, a walking pace)
    if (this.push.size) {
      for (const [m, q] of this.push) {
        const r = m.h.root.position, dx = q.x - r.x, dz = q.z - r.z, d = Math.hypot(dx, dz);
        if (d < 0.05 || !this.on) { this.push.delete(m); continue; }
        const k = Math.min(1, (1.1 * dt) / d), nx = r.x + dx * k, nz = r.z + dz * k;
        if (!this.walkable(_v.set(nx, 0, nz))) { this.push.delete(m); continue; }
        r.x = nx; r.z = nz;
      }
    }
    if (this.on) this.ring(dt);
    if ((this.chkT -= dt) > 0) { if (this.on) this.measure(dt); return; }
    this.chkT = 0.15;
    const inShop = Math.abs(pl.x) < 4 && pl.z < 5.1 && pl.z > -5;
    const sc = !inShop && !g.places?.where && !g.cutscene?.active ? this.scene() : null;
    if (!sc) { this.on = false; this.onT = 0; this.push.clear(); return; }
    this.on = true;
    this.area = this.sys.areaAt(pl) || g.areas?.lane || null;
    this.spk = [];
    // in a chat the view is the camera over your shoulder (src/talk/Talk.js): nobody between it and them either
    const eye = g.talk?.session ? g.camera.position : pl;
    for (const q of sc.pts) {
      const dx = q.x - pl.x, dz = q.z - pl.z, L = Math.hypot(dx, dz);
      const ex = q.x - eye.x, ez = q.z - eye.z, cL = Math.hypot(ex, ez) || 1;
      if (L > 0.4 && L < NEAR) this.spk.push({ ux: dx / L, uz: dz / L, L, sx: q.x, sz: q.z, ox: eye.x, oz: eye.z, cux: ex / cL, cuz: ez / cL, cL });
    }
    this.spk.sort((a, b) => a.L - b.L);
    this.list = this.movers(sc.skip);
    for (const o of this.list) this.steer(o);
    this.measure(dt);
  }

  steer({ m, r, kind }) {
    const path = m.path;
    const why = this.bad(r.x, r.z);
    const c = m.encClear;
    if (c) {
      if (c.pts.includes(path[0])) {
        // you moved and their way round is in the way now: think again
        if (c.pts.some((q) => path.includes(q) && this.bad(q.x, q.z))) { for (const q of c.pts) { const i = path.indexOf(q); if (i >= 0) path.splice(i, 1); } m.encClear = null; }
        else {
          // on the way round / to the side: leave them to it unless they've stopped getting anywhere
          if (Math.hypot(r.x - c.lx, r.z - c.lz) > 0.12) { c.lx = r.x; c.lz = r.z; c.stuck = 0; } else c.stuck += 0.15;
          if (why && m.wait > 0) m.wait = 0;
          if (why && c.stuck >= 0.9) this.push.set(m, path[0]);
          return;
        }
      } else {
        m.encClear = null;
        if (c.watch && !why) { this.watch(m, r, kind); return; }
      }
    }
    const walking = path.length > 0 && !(m.wait > 0);
    if (walking && !why) {
      if (!this.routeBad(r, path)) return;
      // where they're going is right by you / in between: stop at the side and watch instead
      const fin = path[path.length - 1], into = path.length === 1 && this.bad(fin.x, fin.z);
      // a way round (a curious grown-up sometimes stops to watch from the side instead)
      const goal = path.find((q) => !this.bad(q.x, q.z)) || null;
      const qs = into || (Math.random() < 0.2 && kind === 'ped' && m.kind !== 'kid') ? null : this.around(r, goal);
      if (qs) { path.unshift(...qs); m.encClear = { pts: qs, lx: r.x, lz: r.z, stuck: 0 }; this.stats.detours++; return; }
      const w = this.aside(r);
      if (w) { path.unshift(w); m.encClear = { pts: [w], watch: true, lx: r.x, lz: r.z, stuck: 0 }; this.stats.watchers++; return; }
      // nowhere to go round: wait where they are (they're not in the way yet)
      m.wait = Math.max(m.wait || 0, 0.6);
      return;
    }
    if (!why) return;
    // standing (or waiting) too close or in between: off to the side (no way there: eased straight back from you)
    const w = this.aside(r);
    if (!w) {
      // straight back from you, or turned off that line when a fence or a planter is behind them
      const pl = this.game.player.pos, dx = r.x - pl.x, dz = r.z - pl.z, d = Math.hypot(dx, dz) || 1;
      for (const a of TURNS) {
        const c = Math.cos(a), s = Math.sin(a), ux = (dx * c - dz * s) / d, uz = (dx * s + dz * c) / d;
        const q = V(pl.x + ux * 2, pl.z + uz * 2);
        if (this.free(q, 0.25) && !this.bad(q.x, q.z, 1.6, LANE, 0)) { this.push.set(m, q); this.stats.eased++; break; }
      }
      return;
    }
    if (kind === 'ped' && (m.state === 'stand' || m.state === 'meet' || m.a?.anchor)) { this.push.set(m, w); this.stats.eased++; return; }
    path.unshift(w);
    m.encClear = { pts: [w], watch: true, lx: r.x, lz: r.z, stuck: 0 };
    m.wait = 0;
    this.stats.watchers++;
  }
  /** At the side: stand a moment facing the conversation, then carry on their way. */
  watch(m, r, kind) {
    const g = this.game, pl = g.player.pos, s = this.spk[0];
    const tx = s ? pl.x + s.ux * s.L * 0.5 : pl.x, tz = s ? pl.z + s.uz * s.L * 0.5 : pl.z;
    const yaw = Math.atan2(tx - r.x, tz - r.z), t = rnd(2.5, 4.5);
    m.wait = Math.max(m.wait || 0, t);
    if (kind === 'npc') { m.faceTo(yaw); return; }
    m.face = yaw; m.lookAt = g.camera.position;
    setTimeout(() => { if (m.face === yaw) m.face = null; if (m.lookAt === g.camera.position) m.lookAt = null; }, t * 1000 + 200);
  }

  /** The last word: anyone the steering didn't keep out (a companion following their friend's line, somebody you
   *  walked up to) is eased off at a slow walking pace: out to 1.6 m from you, out of the strip in front of a speaker. */
  ring(dt) {
    const pl = this.game.player.pos, k = 1.0 * dt;
    for (const o of this.list || []) {
      const r = o.r;
      let dx = r.x - pl.x, dz = r.z - pl.z;
      const d = Math.hypot(dx, dz);
      let mx = 0, mz = 0;
      if (d < 1.6) {
        if (d < 1e-3) { dx = 1; dz = 0; } else { dx /= d; dz /= d; }
        const m = Math.min(1.6 - d, k);
        // straight out from you; with a wall or a thing that way, the first turn off it that's clear
        for (const a of TURNS) {
          const c = Math.cos(a), s = Math.sin(a), ux = dx * c - dz * s, uz = dx * s + dz * c;
          if (this.walkable(_v.set(r.x + ux * m, 0, r.z + uz * m)) && !this.game.crowd?.blocked?.(r.x + ux * m, r.z + uz * m, 0.2)) { r.x += ux * m; r.z += uz * m; break; }
        }
        continue;
      } else {
        for (const s of this.spk) {
          const ex = r.x - s.ox, ez = r.z - s.oz, t = ex * s.cux + ez * s.cuz, lat = ex * s.cuz - ez * s.cux;
          if (t > 0 && t < s.cL - 0.2 && Math.abs(lat) < M_LANE + 0.1) {
            const sd = lat >= 0 ? 1 : -1, m = Math.min(M_LANE + 0.1 - Math.abs(lat), k);
            mx = s.cuz * sd * m; mz = -s.cux * sd * m;
            break;
          }
        }
      }
      if (!mx && !mz) continue;
      if (this.walkable(_v.set(r.x + mx, 0, r.z + mz)) && !this.game.crowd?.blocked?.(r.x + mx, r.z + mz, 0.2)) { r.x += mx; r.z += mz; }
    }
  }

  /** Soak numbers: how close anyone not in the scene came, and for how long somebody was too close / in between. */
  measure(dt) {
    const S = this.stats, pl = this.game.player.pos;
    S.activeT += dt;
    this.onT = (this.onT || 0) + dt;
    const late = this.onT > 3; // (a scene that starts with somebody right beside you: a few seconds to step off)
    let near = false, betw = false;
    const note = (key, o, d) => {
      const m = o.m, L = (S[key] ||= []), who = m.id || m.kind, enc = this.sys.active?.def?.id || (this.game.talk?.session ? 'chat' : 'question');
      if (L.length < 16 && !L.some((x) => x[0] === enc && x[1] === who)) L.push([enc, who, m.state || m.activity || '', +d.toFixed(2), +this.onT.toFixed(1), m.path.length, +(m.wait || 0).toFixed(1), !!m.encClear, !!m.a?.anchor]);
    };
    for (const o of this.list || []) {
      const d = Math.hypot(o.r.x - pl.x, o.r.z - pl.z);
      if (d < S.minD) S.minD = d;
      if (d < 1.5) { near = true; note('nearList', o, d); } else if (this.bad(o.r.x, o.r.z, 1.5, M_LANE, 0) === 'between') { betw = true; note('betweenList', o, d); }
    }
    if (near) { S.nearT += dt; if (late) S.nearLateT = (S.nearLateT || 0) + dt; }
    if (betw) { S.betweenT += dt; if (late) S.betweenLateT = (S.betweenLateT || 0) + dt; }
    // (anyone at all, the shop's queue included, closer than 1.5 m)
    for (const p of this.game.pedestrians?.list || []) {
      if (p.encounter || !p.h.root.visible || p.talking) continue;
      const r = p.h.root.position;
      if (Math.hypot(r.x - pl.x, r.z - pl.z) < 1.5) { S.nearAnyT += dt; break; }
    }
  }
}
