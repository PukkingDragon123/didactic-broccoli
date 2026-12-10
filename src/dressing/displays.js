// The real pieces out on the salon's displays (the spots src/dressing/rooms.js lays out): hats and glasses on head
// forms (their own models, src/people/cosmetics.js cosmeticPreview), tops and outfits and bottoms on wooden hangers,
// shoes on the stepped shelf, bags on the pegs (cut from a real person wearing them, src/dressing/garments.js). Pages of
// them (a display holds a few at a time), built a piece per frame as they come into view, kept a while once made.
// Point at one: Displays.pick(x, y) says which. A piece you put on flies off its spot to you (the spot stays empty while
// you wear it); one you take off flies back. Nothing glows or outlines: a hovered piece just sways on its hook.
//   const d = new Displays(room);  d.setRoom(id);  d.pick(x, y) -> { disp, spot, item } | null;  d.page(id, +1)
//   d.sync(look, { instant })  (the pieces you wear leave their spots)  d.update(dt);  d.dispose()
import * as THREE from 'three';
import { cosmeticPreview } from '../people/cosmetics.js';
import { normalizeAvatar } from '../people/avatar.js';
import { hasPrint, printOf, loadPrint } from '../cosmetics/prints.js';
import { assetReady, preloadAssets } from '../kit/assets.js';
import { buildGarment } from './garments.js';
import { sections, itemsOf } from './catalog.js';

const painted = (c) => typeof c.spec === 'function' && !c.preview && !c.wear;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _b = new THREE.Box3();

/** Is this piece on you in this look? (an everyday top under an outfit isn't: it goes back on the rail) */
export function isWorn(it, look) {
  if (!it) return false;
  if (it.kind === 'base' && it.key === 'top') return look.top === it.value && !look.outfit;
  return (look[it.key] ?? null) === it.value;
}

export class Displays {
  constructor(room) {
    this.room = room;
    this.stage = room.stage;
    this.defs = this.stage.set?.extra?.displays || {};
    this.cache = new Map(); // key -> { obj, dispose, used }
    this.flights = [];
    this.roomId = null;
    this.t = 0;
    for (const d of Object.values(this.defs)) { d.page = 0; d.items = []; for (const s of d.spots) { s.item = null; s.entry = null; s.away = false; s.key = null; s.pop = 1; s.sway = 0; } }
  }

  get look() { return normalizeAvatar(this.room.saved); }
  list() { return Object.values(this.defs); }
  inRoom(id = this.roomId) { return this.list().filter((d) => d.room === id); }

  /** What a display holds (the catalogue's order: in the closet first, then mail order, prizes, thrift finds). */
  itemsFor(d) {
    const r = this.room, secs = sections(d.tab, r.saved, r.game, r.owned);
    return itemsOf(secs).filter((it) => it.kind === 'cos' || it.kind === 'base');
  }
  pages(d) { return Math.max(1, Math.ceil(d.items.length / d.spots.length)); }

  /** The room you're in: its displays fill (their pages from where they were). */
  setRoom(id) {
    this.roomId = id;
    for (const d of this.inRoom()) this.fill(d, false);
  }

  /** Refill a display's spots from its page (anim: the old pieces vanish in a puff, the new ones pop in). */
  fill(d, anim = true) {
    d.items = this.itemsFor(d);
    d.page = Math.max(0, Math.min(this.pages(d) - 1, d.page));
    const look = this.room.shown;
    d.spots.forEach((s, i) => {
      const it = d.items[d.page * d.spots.length + i] || null;
      if (s.item?.uid === it?.uid && s.entry && (!it || s.key === this.keyOf(d, it))) { s.item = it; return; }
      if (s.entry) {
        if (anim && s.entry.obj.visible && !s.away) this.room.puffs?.burst(this.spotPoint(s), { n: 5, r: 0.06, size: 0.14 });
        s.entry.obj.removeFromParent(); s.entry = null;
      }
      s.item = it; s.key = null; s.away = isWorn(it, look); s.pop = anim ? 0 : 1;
    });
  }

  /** Rebuild what changed (your build, your everyday colours) in place. */
  restock() { for (const d of this.inRoom()) this.fill(d, false); }

  page(id, dir) {
    const d = this.defs[id];
    if (!d) return 0;
    const n = this.pages(d);
    const p = (d.page + dir + n) % n;
    if (p === d.page) return d.page;
    d.page = p;
    this.fill(d, true);
    return d.page;
  }

  /** The look a piece is cut from (your body, the piece itself; your everyday colours for the everyday ones). */
  keyOf(d, it) {
    const L = this.look, who = `${L.body},${L.shape}`;
    if (it.kind === 'base') return `${it.uid}|${who}|${it.key === 'top' ? L.topCol : L.botCol}`;
    return d.kind === 'form' && !painted(it.c) ? it.uid : `${it.uid}|${who}`;
  }

  /** Make a piece's object (null: not yet: its model or print is still on its way). */
  make(d, it) {
    const L = this.look;
    const gar = (look, kind) => { const g = buildGarment(look, kind); return { obj: g.obj, dispose: () => g.dispose(), tris: g.tris }; };
    if (it.kind === 'base') {
      if (it.key === 'top') return gar({ ...L, top: it.value, outfit: null }, 'top');
      return gar({ ...L, bottom: it.value, outfit: null }, 'bottom');
    }
    const c = it.c;
    if (hasPrint(c.id) && !printOf(c.id)) { loadPrint(c.id); return null; }
    if (c.wear && !c.wear.every(assetReady)) { if (!this.loading?.has(c.id)) { (this.loading ||= new Set()).add(c.id); preloadAssets(c.wear).finally(() => this.loading.delete(c.id)); } return null; }
    if (d.kind === 'form') {
      if (painted(c) && c.slot === 'hat') return gar({ ...L, hat: c.id }, 'hat');
      const root = cosmeticPreview(c.id), g = root.children[0];
      if (g?.children[0]?.isMesh && !c.wear) g.children[0].visible = false; // (the voxel display head: our head form holds it instead)
      root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      return { obj: root, dispose: () => {} }; // (its meshes are the cosmetics' shared ones)
    }
    if (d.kind === 'hanger') return gar({ ...L, outfit: c.id }, 'outfit');
    if (d.kind === 'tier') return gar({ ...L, shoes: c.id }, 'shoes');
    return gar({ ...L, bag: c.id }, 'bag');
  }

  /** Build the next piece that's missing (one a frame: a garment is a person made and cut). */
  buildOne() {
    const order = [...this.inRoom(), ...this.list().filter((d) => d.room !== this.roomId && this.stage.set?.bays?.[d.room]?.visible)];
    for (const d of order) for (const s of d.spots) {
      if (!s.item || s.entry) continue;
      const key = this.keyOf(d, s.item);
      let e = this.cache.get(key);
      if (!e) {
        if (s.waitT > this.t) continue;
        let made = null;
        try { made = this.make(d, s.item); } catch (err) { console.warn('salon display', s.item.uid, err); s.waitT = this.t + 30; continue; }
        if (!made) { s.waitT = this.t + 0.5; continue; }
        e = { ...made, used: this.t };
        this.cache.set(key, e);
        this.trim();
        this.place(s, e, key);
        s.pop = 0; // (it pops onto its spot)
        return true;
      }
      this.place(s, e, key);
    }
    return false;
  }

  place(s, e, key) {
    e.used = this.t;
    e.obj.removeFromParent();
    e.obj.position.set(0, 0, 0); e.obj.quaternion.identity(); e.obj.scale.setScalar(1);
    s.anchor.add(e.obj);
    e.obj.visible = !s.away;
    s.entry = e; s.key = key;
    s.box = null;
  }

  /** Keep the cache to a few dozen pieces (the ones not out on a spot, least recently used first). */
  trim(max = 56) {
    if (this.cache.size <= max) return;
    const out = new Set(this.list().flatMap((d) => d.spots.map((s) => s.key)));
    const old = [...this.cache.entries()].filter(([k]) => !out.has(k)).sort((a, b) => a[1].used - b[1].used);
    for (const [k, e] of old.slice(0, this.cache.size - max)) { e.obj.removeFromParent(); e.dispose(); this.cache.delete(k); }
  }

  /** A spot's middle (world): where its puff goes. */
  spotPoint(s, out = new THREE.Vector3()) {
    if (s.entry?.obj && !s.away) { _b.setFromObject(s.entry.obj); if (!_b.isEmpty()) return _b.getCenter(out); }
    return s.anchor.getWorldPosition(out);
  }
  /** The top of a spot's piece (world): where its name floats. */
  spotTop(s, out = new THREE.Vector3()) {
    if (!s.box) {
      s.box = new THREE.Box3();
      if (s.entry?.obj) { const v = s.entry.obj.visible; s.entry.obj.visible = true; s.box.setFromObject(s.entry.obj); s.entry.obj.visible = v; }
      if (s.box.isEmpty()) { s.anchor.getWorldPosition(_v); s.box.setFromCenterAndSize(_v, _w.set(0.2, 0.2, 0.2)); }
    }
    return out.set((s.box.min.x + s.box.max.x) / 2, s.box.max.y, (s.box.min.z + s.box.max.z) / 2);
  }

  /** Which piece is under a screen point (CSS px), its spot (empty while you wear it) and its display. */
  pick(clientX, clientY) {
    const ray = this._ray || (this._ray = new THREE.Raycaster());
    ray.setFromCamera({ x: (clientX / innerWidth) * 2 - 1, y: -(clientY / innerHeight) * 2 + 1 }, this.stage.camera);
    let best = null;
    for (const d of this.inRoom()) for (const s of d.spots) {
      if (!s.item) continue;
      const hits = ray.intersectObject(s.holder, true);
      const h = hits.find((x) => x.object.visible !== false && (x.object.isMesh || x.object.isSkinnedMesh) && visibleUp(x.object));
      if (h && (!best || h.distance < best.distance)) best = { distance: h.distance, disp: d, spot: s, item: s.item };
    }
    return best;
  }

  /** The pieces you have on leave their spots, the ones you took off come back (instant: no flying). */
  sync(look, { instant = false } = {}) {
    for (const d of this.inRoom()) for (const s of d.spots) {
      if (!s.item || s.flying) continue;
      const worn = isWorn(s.item, look);
      if (worn && !s.away) {
        if (instant || !s.entry || !s.entry.obj.visible) { s.away = true; if (s.entry) s.entry.obj.visible = false; continue; }
        this.fly(s, true);
      } else if (!worn && s.away) {
        if (instant || !s.entry) { s.away = false; if (s.entry) s.entry.obj.visible = true; continue; }
        this.fly(s, false);
      }
    }
  }

  /** Where on you a piece goes (world). */
  partPoint(it, out = new THREE.Vector3()) {
    const P = this.stage.bodyPoints(), key = it?.key;
    if (key === 'hat') return out.copy(P.top);
    if (key === 'face') return out.copy(P.head).add(_v.set(0, -0.02, 0.06));
    if (key === 'bottom') return out.copy(P.hips).lerp(P.feet, 0.3);
    if (key === 'shoes') return out.copy(P.feet).setY(P.feet.y + 0.06);
    if (key === 'bag') return out.copy(P.chest).lerp(P.hips, 0.3);
    return out.copy(P.chest).lerp(P.hips, 0.15);
  }

  /** A piece flies from its spot to you (out) or from you back to its spot, turning over on the way. */
  fly(s, out, dur = 0.42) {
    const obj = s.entry.obj;
    const scene = this.stage.scene;
    s.flying = true;
    obj.visible = true;
    const you = this.partPoint(s.item);
    if (out) {
      scene.attach(obj);
      this.flights.push({ s, obj, out, t: 0, dur, from: obj.position.clone(), to: you, q0: obj.quaternion.clone(), s0: obj.scale.x });
    } else {
      // (it leaves you in a little puff and lands back on its spot)
      this.room.puffs?.burst(you, { n: 6, r: 0.08, size: 0.16 });
      s.anchor.updateWorldMatrix(true, false);
      const to = s.anchor.getWorldPosition(new THREE.Vector3()), q = s.anchor.getWorldQuaternion(new THREE.Quaternion());
      scene.add(obj);
      obj.position.copy(you); obj.quaternion.copy(q); obj.scale.setScalar(0.5);
      this.flights.push({ s, obj, out, t: 0, dur, from: you.clone(), to, q0: q, s0: 0.5 });
    }
    return dur;
  }

  update(dt) {
    this.t += dt;
    if (this.roomId) this.buildOne();
    // the flights: an arc (up and over), a turn, shrinking toward you / growing back
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const F = this.flights[i];
      F.t += dt;
      const k = Math.min(1, F.t / F.dur), e = ease(k);
      const o = F.obj;
      o.position.lerpVectors(F.from, F.to, e);
      o.position.y += Math.sin(k * Math.PI) * 0.32;
      o.quaternion.copy(F.q0);
      o.rotateY((F.out ? 1 : -1) * e * Math.PI * 1.5);
      o.scale.setScalar(F.out ? F.s0 + (0.55 - F.s0) * e : F.s0 + (1 - F.s0) * e);
      if (k >= 1) {
        this.flights.splice(i, 1);
        const s = F.s;
        s.flying = false;
        s.anchor.add(o);
        o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.setScalar(1);
        s.away = F.out; o.visible = !F.out;
        if (!F.out) this.room.puffs?.burst(this.spotPoint(s), { n: 5, r: 0.06, size: 0.13 });
        else this.room.puffs?.burst(F.to, { n: 6, r: 0.07, size: 0.14 }); // (the land's own burst comes with the change)
        // anything worn or taken off while it was in the air: catch up
        this.sync(this.room.shown);
      }
    }
    // pop-ins and the hovered piece's sway (on its hook, about its own middle)
    const hov = this.hover;
    for (const d of this.inRoom()) for (const s of d.spots) {
      const o = s.entry?.obj;
      if (!o || s.flying) continue;
      if (s.pop < 1) { s.pop = Math.min(1, s.pop + dt / 0.28); const p = s.pop; o.scale.setScalar(Math.max(0.01, p < 0.7 ? (p / 0.7) * 1.12 : 1.12 - ((p - 0.7) / 0.3) * 0.12)); }
      const want = hov === s ? 1 : 0;
      s.sway += (want - s.sway) * Math.min(1, dt * 8);
      const h = s.holder;
      if (d.kind === 'hanger') h.rotation.z = Math.sin(this.t * 5) * 0.05 * s.sway;
      else if (d.kind === 'form') o.rotation.y = Math.sin(this.t * 3) * 0.25 * s.sway;
      else o.position.y = 0.012 * s.sway;
    }
  }

  dispose() {
    for (const F of this.flights) F.obj.removeFromParent();
    this.flights.length = 0;
    for (const d of this.list()) for (const s of d.spots) { s.entry?.obj.removeFromParent(); s.entry = null; s.item = null; }
    for (const e of this.cache.values()) { e.obj.removeFromParent(); e.dispose(); }
    this.cache.clear();
  }
}

/** Is an object shown (it and everything above it)? */
function visibleUp(o) { for (let x = o; x; x = x.parent) if (x.visible === false) return false; return true; }
