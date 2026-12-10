// Where the fish you keep live (src/plugins/fishing.js): the Aquarium and the Koi Basin from the furniture catalogue
// (src/build/catalogue.js: feature 'fishtank'; the museum's own tank and pond models with no fish of their own,
// src/animals/fishDecor.js). Your fish swim in them: each its own blocky model at its own size, on its own loop
// (the loach, the catfish and the crayfish keep to the floor). Care is the minimum and nothing else:
//   - hold the bucket and click the tank or pond: the fish tip in (the big carp and the catfish only fit the pond);
//   - hold the bread crumbs and click it: a pinch of crumbs (pixel sprites) floats and sinks, the fish rise to it;
//     every fish in there has eaten today;
//   - a fish that goes two whole days without food dies: one quiet line, and it's gone. (In the bucket too.)
// Saved in game.state.fishing.kept: [{ uid, sp, cm, home: 'bucket' | the piece's uid, fed: day, born: day }].
import * as THREE from 'three';
import { audio } from '../core/audio.js';
import { FEATURES } from '../build/features.js';
import { school, riverFish, riverFishReady, decorDims, fishDecorReady } from '../animals/fishDecor.js';
import { SPECIES, fishScale } from './species.js';
import { crumbs, Ripples } from './fx.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sfx = (n, o) => { try { audio.play(n, o); } catch { /* audio not ready */ } };
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export const CAP = { tank: 8, pond: 10 };
const NAMES = { tank: 'tank', pond: 'basin' };

// the catalogue pieces' feature (spawned with the saved decor, before the fishing system exists: it finds them later)
FEATURES.fishtank = {
  init(p, g) { g.fishing?.homes.attach(p); fishDecorReady.then(() => { try { g.decor?.collide(p); } catch { /* */ } }); },
  hint(p, held, g, hit) { return g.fishing?.homes.hint(p, held, hit) ?? { key: '', text: p.def.name }; },
  use(p, held, g, hit) { g.fishing?.homes.use(p, held, hit); },
  dispose(p, g) { g.fishing?.homes.detach(p); },
};

export class Homes {
  constructor(F) {
    this.F = F; this.game = F.game;
    this.by = new Map(); // piece uid -> { p, kind, group, k, feedT, feedAt }
    for (const p of this.pieces()) this.attach(p);
    riverFishReady.then(() => { for (const H of this.by.values()) this.rebuild(H); });
  }
  get st() { return this.F.st; }
  pieces() { return this.game.decor?.byFeature?.('fishtank') || []; }
  count() { return this.pieces().length; }
  kind(p) { return p.def.id === 'koi_pond' ? 'pond' : 'tank'; }
  fishIn(uid) { return this.st.kept.filter((f) => f.home === uid); }
  /** The water's box in the piece's own frame: { x, z (half sizes, or r for the pond), y0 (floor), y1 (surface) }. */
  box(kind) {
    const D = decorDims();
    if (!D) return null;
    if (kind === 'tank') {
      const T = D.tank.tank, gy = D.tank.gravelY || [0.03];
      return { x: T.w / 2 - 0.07, z: T.d / 2 - 0.05, y0: T.y0 + T.trim * 0.4 + Math.max(...gy.slice(0, 2)), y1: T.water };
    }
    const P = D.pond.pond;
    return { r: (a) => P.r0 + P.a2 * Math.sin(2 * a + P.p2) + P.a3 * Math.sin(3 * a + P.p3), y0: (P.floor ?? 0.03), y1: P.water };
  }

  attach(p) {
    if (!p?.data?.uid || this.by.has(p.data.uid)) return;
    const H = { p, kind: this.kind(p), group: null, k: 0, feedT: -99, feedAt: V(0, 0, 0), ripples: null };
    this.by.set(p.data.uid, H);
    this.rebuild(H);
  }
  detach(p) {
    const H = this.by.get(p?.data?.uid);
    if (!H) return;
    H.group?.removeFromParent();
    this.by.delete(p.data.uid);
  }

  /** The kept fish of one home, swimming (rebuilt whenever who's in there changes). */
  rebuild(H) {
    H.group?.removeFromParent();
    H.group = null;
    const set = riverFish(), B = this.box(H.kind), list = this.fishIn(H.p.data.uid);
    if (!set || !B || !list.length) return;
    const paths = list.map((f, i) => ({ species: f.sp, s: fishScale(f), at: this.path(H, B, f, i, list.length) }));
    const grp = new THREE.Group(); grp.name = 'kept-fish';
    const ctr = H.kind === 'tank' ? V(0, (B.y0 + B.y1) / 2, 0) : V(0, B.y1 / 2, 0);
    for (const m of school(set, paths, new THREE.Sphere(ctr, 0.7))) { m.userData.noRim = true; grp.add(m); }
    H.p.root.add(grp);
    H.group = grp;
  }
  /** One fish's loop in its home (and up to the crumbs while the others feed). */
  path(H, B, f, i, n) {
    const r = rng(hash(f.uid || f.sp + i)), S = SPECIES[f.sp], L = f.cm / 100;
    const dir = r() < 0.5 ? -1 : 1, ph = r() * 6.283, crawl = !!S.crawl, bottom = !!S.bottom;
    let base;
    if (H.kind === 'tank') {
      const ax = Math.max(0.04, B.x - L * 0.55) * (0.55 + 0.4 * r()), az = Math.max(0.02, B.z - L * 0.3) * (0.4 + 0.5 * r());
      const w = (bottom ? 0.14 : 0.3) * (0.8 + 0.5 * r()) * dir, cx = (r() - 0.5) * 0.08;
      const yb = B.y0 + 0.005 + L * 0.06;
      const y = bottom ? yb : B.y0 + 0.06 + (B.y1 - B.y0 - 0.1) * (0.2 + 0.7 * ((i + r()) / Math.max(1, n)));
      base = crawl
        ? (t) => { const a = w * 0.5 * t + 0.7 * Math.sin(w * 1.3 * t + ph) + ph; return [cx + ax * Math.sin(a), B.y0 + 0.003, az * 0.6 * Math.sin(a * 0.7 + ph)]; }
        : (t) => { const a = w * t + ph; return [cx + ax * Math.sin(a), y + (bottom ? 0.002 : 0.012) * Math.sin(t * 0.6 + ph), az * Math.sin(2 * a)]; };
    } else {
      const k = 0.25 + 0.6 * ((i + r()) / Math.max(1, n)), w = (bottom ? 0.12 : 0.3) * (0.8 + 0.4 * r()) * dir;
      const y = bottom ? B.y0 + 0.006 + L * 0.06 : B.y1 - 0.035 - L * 0.04;
      base = (t) => {
        const a = w * t + ph, R0 = Math.max(0.05, B.r(a) - 0.1 - L * 0.4) * k;
        return [Math.cos(a) * R0 + 0.02 * Math.sin(a * 3 + ph), crawl ? B.y0 + 0.003 : y + 0.005 * Math.sin(t * 0.7 + ph), Math.sin(a) * R0 * 0.92];
      };
    }
    // feeding: up to the crumbs on the surface, nosing round where they fell (the bottom dwellers only half rise)
    const rise = crawl ? 0 : bottom ? 0.45 : 1;
    return (t) => {
      const b = base(t);
      if (H.k < 0.002 || !rise) return b;
      const a = t * (1.2 + 0.3 * (i % 3)) + ph, k = H.k * rise;
      const tx = H.feedAt.x + Math.cos(a) * (0.035 + 0.01 * (i % 4)), ty = B.y1 - 0.012 - L * 0.05, tz = H.feedAt.z + Math.sin(a) * 0.025;
      return [b[0] + (tx - b[0]) * k, b[1] + (ty - b[1]) * k, b[2] + (tz - b[2]) * k];
    };
  }

  // ---------------------------------------------------------------- the hint and the click
  hint(p, held) {
    const H = this.by.get(p.data.uid);
    if (!H) return null;
    const list = this.fishIn(p.data.uid), name = p.def.name, day = this.F.day();
    const id = held?.kind === 'tool' ? held.data.id : null;
    if (id === 'fish_bucket') {
      const b = this.F.inBucket(), fits = this.fits(H, b);
      if (!b.length) return { key: '', text: name, sub: 'Your bucket is empty' };
      if (!fits.length) return { key: '', text: name, sub: list.length >= CAP[H.kind] ? 'It\'s full' : 'Too big for the tank: carp and catfish need a pond' };
      return { key: 'LMB', text: `Tip ${fits.length === 1 ? 'the fish' : `${fits.length} fish`} into the ${NAMES[H.kind]}`, sub: `${list.length + fits.length}/${CAP[H.kind]}` };
    }
    if (id === 'crumb_bag') {
      if (!list.length) return { key: '', text: name, sub: 'No fish in it to feed' };
      if (list.every((f) => f.fed >= day)) return { key: 'LMB', text: 'Sprinkle in some crumbs', sub: 'They\'ve eaten today' };
      return { key: 'LMB', text: 'Sprinkle in a pinch of crumbs', sub: `${list.length} fish · ${held.data.uses ?? 0} pinch${held.data.uses === 1 ? '' : 'es'} left` };
    }
    if (!list.length) return { key: '', text: name, sub: 'Bring fish home from the river in a bucket' };
    const hungry = list.filter((f) => f.fed < day).length;
    return { key: '', text: `${name}: ${list.length} fish`, sub: hungry ? `${hungry === list.length ? 'They haven\'t' : `${hungry} haven't`} eaten today · bread crumbs` : 'Fed today' };
  }
  use(p, held, hit) {
    const H = this.by.get(p.data.uid), g = this.game;
    if (!H || g.held.busy) return;
    const id = held?.kind === 'tool' ? held.data.id : null;
    if (id === 'fish_bucket') this.pour(H);
    else if (id === 'crumb_bag') this.feed(H, hit);
  }
  fits(H, b = this.F.inBucket()) {
    const room = CAP[H.kind] - this.fishIn(H.p.data.uid).length;
    return b.filter((f) => H.kind === 'pond' || SPECIES[f.sp].tank).slice(0, Math.max(0, room));
  }
  /** A point on this home's water, in its frame, under the crosshair (or the middle). */
  waterPoint(H, hit) {
    const B = this.box(H.kind), w = hit?.point ? H.p.root.worldToLocal(hit.point.clone()) : V(0, 0, 0);
    if (H.kind === 'tank') return V(clamp(w.x, -B.x * 0.7, B.x * 0.7), B.y1, clamp(w.z, -B.z * 0.6, B.z * 0.6));
    const a = Math.atan2(w.z, w.x), r = Math.min(Math.hypot(w.x, w.z), B.r(a) * 0.55);
    return V(Math.cos(a) * r, B.y1, Math.sin(a) * r);
  }

  /** The bucket lifted and tipped over the water: the fish slide in. */
  pour(H) {
    const g = this.game, F = this.F, fits = this.fits(H);
    if (!fits.length) {
      g.monologue?.say(this.F.inBucket().length ? (this.fishIn(H.p.data.uid).length >= CAP[H.kind] ? 'No more room in there.' : 'The carp won\'t fit in a tank. It needs a pond.') : 'The bucket\'s empty.', { force: true });
      return;
    }
    const at = this.waterPoint(H, null);
    this.tilt(1.15, (k) => ({ lift: Math.sin(Math.min(1, k * 1.6) * Math.PI / 2) * (1 - Math.max(0, k - 0.8) / 0.2), tip: Math.sin(Math.min(1, k * 1.4) * Math.PI) }), () => {
      for (const f of fits) { f.home = H.p.data.uid; }
      this.rebuild(H);
      const w = H.p.root.localToWorld(at.clone());
      g.effects.splash({ pos: w, color: 0xdceae6, size: 0.06, count: 8, speed: 0.6 });
      (H.ripples ||= new Ripples(g.scene)).spawn(w, { size: 0.3, dur: 0.7 });
      sfx('splash', { pos: w, vol: 0.55 });
      F.events('poured', { n: fits.length, home: H.kind });
      g.save?.();
    }, 0.5);
  }

  /** A pinch of crumbs over the water; the fish come up for it. */
  feed(H, hit) {
    const g = this.game, F = this.F, list = this.fishIn(H.p.data.uid), it = g.held.item, day = F.day();
    if (!list.length) { g.monologue?.say('There\'s nothing in there to feed.', { force: true }); return; }
    const all = list.every((f) => f.fed >= day);
    const at = this.waterPoint(H, hit), B = this.box(H.kind);
    this.tilt(0.9, (k) => ({ lift: 0.4 * Math.sin(Math.min(1, k * 2) * Math.PI / 2) * (1 - Math.max(0, k - 0.75) / 0.25), tip: 0.5 + 0.25 * Math.sin(k * 30) * Math.sin(k * Math.PI), shake: true }), () => {
      const w = H.p.root.localToWorld(at.clone().setY(B.y1 + 0.06)), wy = H.p.root.localToWorld(V(0, B.y1, 0)).y, fy = H.p.root.localToWorld(V(0, B.y0 + 0.004, 0)).y;
      crumbs(g, w, { water: wy, floor: fy, n: 18, spread: 0.05, onLand: () => sfx('plop', { pos: w, vol: 0.12 }) });
      H.feedAt.copy(at); H.feedT = g.time;
      sfx('bagRustle', { vol: 0.35 });
      if (!all) {
        for (const f of list) f.fed = day;
        if (it?.data) { it.data.uses = (it.data.uses ?? 1) - 1; if (it.data.uses <= 0) { g.held.consume(); g.monologue?.say('That was the last of the crumbs.', { force: true }); } }
        F.events('fed', { n: list.length, home: H.kind });
      } else g.monologue?.say('They\'ve already eaten today. A few more won\'t hurt.', { force: true });
      g.save?.();
    }, 0.45);
  }

  /** A first-person tip of whatever's in your hand (the bucket, the crumb bag): fn(k) -> { lift, tip, shake }. */
  tilt(dur, fn, mid, at = 0.5) {
    const g = this.game, H = g.held, obj = H.item?.obj;
    if (!obj) { mid(); return; }
    H.busy = true; H.trans = null;
    const p0 = obj.position.clone(), q0 = obj.quaternion.clone(), ax = V(1, 0, 0), q = new THREE.Quaternion();
    let done = false;
    g.tweens.add({
      dur,
      ease: (k) => k,
      update: (k) => {
        const o = fn(k);
        obj.position.set(p0.x - 0.08 * o.lift, p0.y + 0.16 * o.lift, p0.z - 0.12 * o.lift);
        obj.quaternion.copy(q0).premultiply(q.setFromAxisAngle(ax, -1.25 * o.tip));
        if (!done && k >= at) { done = true; mid(); }
      },
      done: () => {
        if (!done) mid();
        H.busy = false;
        if (H.item?.obj === obj) H.startTrans(H.pose, 0.3, 0, { settle: true }); else { obj.position.copy(p0); obj.quaternion.copy(q0); }
      },
    });
  }

  // ---------------------------------------------------------------- every frame: the fish rise to the crumbs and settle back
  update(dt) {
    const t = this.game.time;
    for (const H of this.by.values()) {
      const on = t - H.feedT < 7.5 && t - H.feedT > 0.5;
      H.k += ((on ? 1 : 0) - H.k) * (1 - Math.exp(-dt * (on ? 1.4 : 0.6)));
      H.ripples?.update(dt);
    }
  }

  /** A new day: whoever went two whole days without food has died (a quiet line), the hungry are mentioned. */
  newDay(day) {
    const g = this.game, st = this.st, dead = [], hungry = [];
    for (const f of st.kept) {
      if (day - f.fed >= 3) dead.push(f);
      else if (day - f.fed === 2) hungry.push(f);
    }
    if (dead.length) {
      st.kept = st.kept.filter((f) => !dead.includes(f));
      st.died = (st.died || 0) + dead.length;
      for (const H of this.by.values()) this.rebuild(H);
      const where = (f) => (f.home === 'bucket' ? 'in the bucket' : `in the ${NAMES[this.by.get(f.home)?.kind || 'tank']}`);
      const f = dead[0], S = SPECIES[f.sp];
      const line = dead.length === 1 ? `The ${S.name.toLowerCase()} ${where(f)} didn't make it. Nobody fed it.` : `${dead.length} of the fish didn't make it. Nobody fed them.`;
      setTimeout(() => g.monologue?.say(line, { force: true }), 2500);
      this.F.events('died', { n: dead.length });
    } else if (hungry.length) {
      setTimeout(() => g.monologue?.say(hungry.some((f) => f.home === 'bucket') ? 'The fish in the bucket haven\'t eaten since the day before yesterday.' : 'The fish haven\'t eaten since the day before yesterday. Bread crumbs.', { force: true }), 2500);
    }
  }
}
