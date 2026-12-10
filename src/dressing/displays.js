// The real pieces out on the salon's displays (the spots src/dressing/rooms.js lays out): hats and glasses on head
// forms (their own models, src/people/cosmetics.js cosmeticPreview), tops and outfits and bottoms on wooden hangers,
// shoes on the stepped shelf, bags on the pegs (cut from a real person wearing them, src/dressing/garments.js). Pages of
// them (a display holds a few at a time), built a piece per frame as they come into view, kept a while once made.
// Point at one: Displays.pick(x, y) says which. A piece you put on flies off its spot to you (the spot stays empty while
// you wear it); one you take off flies back. Nothing glows or outlines: a hovered piece just sways on its hook.
//   const d = new Displays(room);  d.setRoom(id);  d.pick(x, y) -> { disp, spot, item } | null;  d.page(id, +1)
//   d.sync(look, { instant })  (the pieces you wear leave their spots)  d.update(dt);  d.dispose()
// The stations are displays too: a look book (kind 'book': its two open pages are its spots, a page a style rendered on
// you, src/dressing/lookbook.js; paging turns a real leaf) and a row of bottles (kind 'bottle': the dye bottles, the
// eye-colour vials, the powder compacts, their glass or powder tinted the colour they hold). Neither flies: a bottle
// lifts and tips as Haiko uses it (d.poke), and the one you have stands pulled forward on its shelf.
import * as THREE from 'three';
import { cosmeticPreview } from '../people/cosmetics.js';
import { normalizeAvatar } from '../people/avatar.js';
import { hasPrint, printOf, loadPrint } from '../cosmetics/prints.js';
import { assetReady, preloadAssets } from '../kit/assets.js';
import { buildGarment } from './garments.js';
import { sections, itemsOf } from './catalog.js';
import { loadPhotos, photoFor, drawPage, loadingPage, pagePortrait, pageLook, pageTex, pageMesh, Leaf } from './lookbook.js';

const STILL = { book: true, bottle: true }; // (the stations: nothing on them flies to you)
const KICK = { hair: 'Hairstyle', eyes: 'Eyes', brows: 'Brows', cheeks: 'Cheeks', body: 'Build', shape: 'Body' };

const painted = (c) => typeof c.spec === 'function' && !c.preview && !c.wear;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _b = new THREE.Box3();
const _bb = new THREE.Box3();
/** The box of what's drawn of a piece (its hidden parts left out; the piece itself may be hidden: it's away). */
function visBox(o, box) {
  box.makeEmpty();
  o.updateMatrixWorld(true);
  const walk = (x) => {
    if (!x.visible) return;
    if (x.isMesh && x.geometry) { if (!x.geometry.boundingBox) x.geometry.computeBoundingBox(); box.union(_bb.copy(x.geometry.boundingBox).applyMatrix4(x.matrixWorld)); }
    for (const c of x.children) walk(c);
  };
  for (const c of o.children) walk(c);
  return box;
}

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
    this.turns = [];
    this.pokes = [];
    loadPhotos();
    this.loadTex = pageTex(loadingPage(0));
    for (const d of Object.values(this.defs)) {
      d.page = 0; d.items = [];
      for (const s of d.spots) {
        s.item = null; s.entry = null; s.away = false; s.key = null; s.pop = 1; s.sway = 0;
        if (d.kind === 'book') { s.ph = pageMesh(this.loadTex); s.anchor.add(s.ph); }
      }
    }
  }

  get look() { return normalizeAvatar(this.room.saved); }
  list() { return Object.values(this.defs); }
  inRoom(id = this.roomId) { return this.list().filter((d) => d.room === id); }

  /** What a display holds (the catalogue's order: in the closet first, then mail order, prizes, thrift finds). */
  itemsFor(d) {
    const r = this.room, secs = sections(d.tab, r.saved, r.game, r.owned);
    const keep = d.filter || (d.kind === 'book' ? (it) => it.kind === 'base' : d.kind === 'bottle' ? (it) => it.kind === 'swatch' : (it) => it.kind === 'cos' || it.kind === 'base');
    return itemsOf(secs).filter(keep);
  }
  /** Does a piece fly to you from where it is out (a hanger, a head form), or is it used where it stands (a page, a bottle)? */
  flies(it) { return !!it && this.inRoom().some((d) => !STILL[d.kind] && d.spots.some((s) => s.item?.uid === it.uid)); }
  /** The display and spot an item is out on, in this room. */
  where(it) {
    for (const d of this.inRoom()) for (const s of d.spots) if (s.item && s.item.uid === it?.uid) return { disp: d, spot: s };
    return null;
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
    if (d.kind === 'bottle') {
      d.page = 0;
      d.spots.forEach((s, i) => { s.item = d.items[i] || null; s.holder.visible = !!s.item; s.tinted = null; });
      this.tint(d);
      return;
    }
    if (d.kind === 'book') anim = false; // (a book's pages change under a turning leaf instead)
    d.page = Math.max(0, Math.min(this.pages(d) - 1, d.page));
    const look = this.room.shown;
    d.spots.forEach((s, i) => {
      const it = d.items[d.page * d.spots.length + i] || null;
      if (s.item?.uid === it?.uid && s.entry && (!it || s.key === this.keyOf(d, it))) { s.item = it; return; }
      if (s.entry) {
        if (anim && s.entry.obj.visible && !s.away) this.room.puffs?.burst(this.spotPoint(s), { n: 5, r: 0.06, size: 0.14 });
        s.entry.obj.removeFromParent(); s.entry = null;
      }
      s.item = it; s.key = null; s.away = !STILL[d.kind] && isWorn(it, look); s.pop = anim ? 0 : 1;
      if (s.ph) { s.ph.visible = true; s.holder.visible = !!it; }
    });
  }

  /** Tint a row of bottles their colours (each bottle its own copy of the glass / powder). */
  tint(d) {
    for (const s of d.spots) {
      if (!s.item || s.tinted === s.item.uid || !s.base) continue;
      if (!s.mats) {
        const mats = [];
        s.base.traverse((o) => { if (o.isMesh && o.material?.name === s.tint) { o.material = o.material.clone(); mats.push(o.material); } });
        if (!mats.length) continue; // (its model is still on its way)
        s.mats = mats;
      }
      const c = new THREE.Color(s.item.col ?? 0xffffff);
      for (const m of s.mats) { m.color.copy(c); if (s.tint === 'dyeglass') { m.color.multiplyScalar(1.15); m.roughness = 0.18; } }
      s.tinted = s.item.uid;
    }
  }
  /** A bottle in use: it lifts and tips (Haiko's taking from it). */
  poke(it) {
    const w = this.where(it);
    if (w && w.disp.kind === 'bottle') { w.spot.poke = 0; this.room.puffs?.burst(this.spotPoint(w.spot), { n: 5, r: 0.05, size: 0.1 }); }
  }

  /** Rebuild what changed (your build, your everyday colours) in place. */
  restock() { for (const d of this.inRoom()) this.fill(d, false); }

  page(id, dir) {
    const d = this.defs[id];
    if (!d) return 0;
    const n = this.pages(d);
    const p = (d.page + dir + n) % n;
    if (p === d.page) return d.page;
    if (d.kind === 'book') return this.turn(d, dir, p);
    d.page = p;
    this.fill(d, true);
    return d.page;
  }

  /** Turn a book's page: the leaf lifts from one side carrying its print over; the page under it shows the new spread
   *  at once, the other side keeps its print until the leaf lands on it. */
  turn(d, dir, p) {
    for (const T of this.turns.filter((x) => x.d === d)) this.endTurn(T);
    const [L, R] = d.spots, from = dir > 0 ? R : L, to = dir > 0 ? L : R;
    const texOf = (s) => (s.entry?.tex && s.entry.obj.visible !== false ? s.entry.tex : this.loadTex);
    const front = texOf(from), held = to.entry?.obj || null, heldPh = !to.entry;
    d.page = p;
    this.fill(d, false);
    // (the side the leaf lands on keeps its old print until then)
    if (held) { to.anchor.add(held); held.visible = true; }
    to.hold = held; to.ph.visible = heldPh;
    const leaf = new Leaf(d.book, dir > 0 ? 1 : -1, front, this.loadTex);
    this.turns.push({ d, leaf, to, t: 0, dur: 0.62 });
    return d.page;
  }
  endTurn(T) {
    T.leaf.dispose();
    const s = T.to;
    if (s.hold) { if (s.hold !== s.entry?.obj) s.hold.removeFromParent(); s.hold = null; }
    if (s.entry) s.entry.obj.visible = true;
    s.ph.visible = !s.entry;
    this.turns.splice(this.turns.indexOf(T), 1);
  }

  /** The look a piece is cut from (your body, the piece itself; your everyday colours for the everyday ones). */
  keyOf(d, it) {
    const L = this.look, who = `${L.body},${L.shape},${L.wt},${L.ht}`;
    if (d.kind === 'book') { const P = pageLook(it, L); delete P.owned; return `${it.uid}|${JSON.stringify(P)}|${isWorn(it, L)}`; }
    if (it.kind === 'base') return `${it.uid}|${who}|${it.key === 'top' ? L.topCol : L.botCol}`;
    return d.kind === 'form' && !painted(it.c) ? it.uid : `${it.uid}|${who}`;
  }

  /** Make a piece's object (null: not yet: its model or print is still on its way). */
  make(d, it) {
    const L = this.look;
    if (d.kind === 'book') {
      const n = d.items.indexOf(it), ph = photoFor(n + (d.id === 'facebook' ? 4 : d.id === 'buildbook' ? 8 : 0));
      if (ph === null || this.t - (this.lastPerson || -1) < 0.05) return null; // (its photo's still loading; a person a frame or two)
      this.lastPerson = this.t;
      let portrait = null;
      try { portrait = this.room.previews ? pagePortrait(this.room.previews, it, L) : null; } catch (e) { console.warn('look book page', it.uid, e); }
      const sec = sections(d.tab, this.room.saved, this.room.game, this.room.owned).find((x) => x.items.some((y) => y.uid === it.uid));
      const canvas = drawPage(it, { photo: ph || null, portrait, worn: isWorn(it, L), kicker: KICK[it.key] || sec?.title || '', no: n + 1, of: d.items.length });
      const tex = pageTex(canvas), obj = pageMesh(tex);
      return { obj, tex, dispose: () => { tex.dispose(); obj.geometry.dispose(); obj.material.dispose(); } };
    }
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
      if (!s.item || s.entry || d.kind === 'bottle') continue;
      const key = this.keyOf(d, s.item);
      let e = this.cache.get(key);
      if (!e) {
        if (s.waitT > this.t) continue;
        let made = null;
        try { made = this.make(d, s.item); } catch (err) { console.warn('salon display', s.item.uid, err); s.waitT = this.t + 30; continue; }
        if (!made) { s.waitT = this.t + (d.kind === 'book' ? 0.05 : 0.5); continue; }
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
    e.obj.visible = !s.away && !s.hold;
    s.entry = e; s.key = key;
    s.box = null;
    if (s.ph) s.ph.visible = !!s.hold && s.ph.visible;
    if (e.k == null) this.fitSmall(s, e);
    e.obj.scale.setScalar(e.k);
  }
  /** A piece on a head form sits ON the form: the wear models are placed for a person's head, and the form's head is
   *  its own shape, so a bow over the crown comes down onto it, a clip beside the head comes in to touch it, and the
   *  one painted hat (cut from a person's scalp) is sized up to fit over the form instead of sinking into it. Then a
   *  small piece, a hair clip, is shown bigger (scaled about its own middle, eased out by the extra thickness) so it
   *  reads at shelf distance; keyboard focus also leans the camera in on it (DressingRoom.setFocus3d). Only the
   *  piece's children move (the piece itself keeps its place for the flights). A wear model still loading has no
   *  size yet: measured again next frame (update). */
  fitSmall(s, e) {
    e.k = 1; e.kPending = false;
    if (!e.obj || this.defOf(s)?.kind !== 'form') return;
    const o = e.obj;
    o.updateMatrixWorld(true);
    visBox(o, _b);
    if (_b.isEmpty() || Math.max(..._b.getSize(_w).toArray()) <= 0.005) { e.kPending = (e.kTries = (e.kTries || 0) + 1) < 1500; return; }
    const moveBy = (d) => { // (a world offset, applied to the children in the piece's own space)
      const inv = new THREE.Matrix4().copy(o.matrixWorld).invert(), a = new THREE.Vector3().applyMatrix4(inv), b = d.clone().applyMatrix4(inv).sub(a);
      for (const ch of o.children) ch.position.add(b);
      o.updateMatrixWorld(true); visBox(o, _b);
    };
    if (s.base) {
      s.base.updateMatrixWorld(true);
      const fb = new THREE.Box3().setFromObject(s.base), top = fb.max.y, ax = fb.getCenter(new THREE.Vector3());
      const ray = this._seatRay || (this._seatRay = new THREE.Raycaster());
      const hitOn = (from, dir) => { ray.set(from, dir); ray.far = 2; return ray.intersectObject(s.base, true).find((h) => h.object.isMesh) || null; };
      const c = _b.getCenter(new THREE.Vector3());
      if (o.userData.garment) {
        // (the painted hat: grown about the form's middle until its crown clears the form's)
        const ay = o.getWorldPosition(new THREE.Vector3()).y;
        if (_b.max.y < top + 0.004 && _b.max.y - ay > 0.02) {
          const k = Math.min(1.6, (top + 0.006 - ay) / (_b.max.y - ay));
          for (const ch of o.children) { ch.scale.multiplyScalar(k); ch.position.multiplyScalar(k); }
          o.updateMatrixWorld(true); visBox(o, _b);
        }
      } else {
        const hit = hitOn(new THREE.Vector3(c.x, top + 0.3, c.z), new THREE.Vector3(0, -1, 0)), down = hit && hit.point.y > top - 0.07 ? hit : null;
        const m0 = Math.max(..._b.getSize(_w).toArray());
        if (down && _b.min.y > down.point.y + 0.003) moveBy(new THREE.Vector3(0, down.point.y + 0.003 - _b.min.y, 0));
        else if (!down && m0 < 0.11) {
          // (beside the head: in along the line from the form's axis until it touches)
          const dir = new THREE.Vector3(c.x - ax.x, 0, c.z - ax.z);
          if (dir.lengthSq() > 1e-6) {
            dir.normalize();
            const h = hitOn(new THREE.Vector3(ax.x, c.y, ax.z).addScaledVector(dir, 0.5), dir.clone().negate());
            const sz = _b.getSize(_w), half = (Math.abs(dir.x) * sz.x + Math.abs(dir.z) * sz.z) / 2;
            const gap = h ? c.clone().sub(h.point).dot(dir) - half : 0;
            if (h && gap > 0.002) moveBy(dir.clone().multiplyScalar(-(gap + 0.002)));
          }
        }
      }
    }
    if (o.userData.garment) { s.box = null; return; }
    const sz = _b.getSize(_w), m = Math.max(sz.x, sz.y, sz.z);
    if (m < 0.11) {
      const k = Math.min(2.2, 0.13 / m), c = o.worldToLocal(_b.getCenter(new THREE.Vector3()));
      const t = Math.min(sz.x, sz.y, sz.z), c2 = c.clone().addScaledVector(c.clone().normalize(), ((k - 1) * t) / 2);
      for (const ch of o.children) { ch.scale.multiplyScalar(k); ch.position.sub(c).multiplyScalar(k).add(c2); }
      e.small = k;
    }
    s.box = null;
  }
  defOf(s) { return this.list().find((d) => d.spots.includes(s)); }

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
      const o = s.entry?.obj || s.base || s.ph;
      if (o) { visBox(o, s.box); if (s.box.isEmpty() && o.isMesh) s.box.setFromObject(o); } // (what's drawn of it: a hidden stand-in head is not the piece)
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
      if (!s.item || s.flying || STILL[d.kind]) continue;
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
    for (const d of this.inRoom()) for (const sp of d.spots) {
      const e = sp.entry;
      if (e?.kPending && !sp.flying) { this.fitSmall(sp, e); if (e.obj) e.obj.scale.setScalar(e.k); }
    }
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
        o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.setScalar(s.entry?.k || 1);
        s.away = F.out; o.visible = !F.out;
        if (!F.out) this.room.puffs?.burst(this.spotPoint(s), { n: 5, r: 0.06, size: 0.13 });
        else this.room.puffs?.burst(F.to, { n: 6, r: 0.07, size: 0.14 }); // (the land's own burst comes with the change)
        // anything worn or taken off while it was in the air: catch up
        this.sync(this.room.shown);
      }
    }
    // the books' turning leaves; the page still printing (its dots step)
    for (const T of [...this.turns]) {
      T.t += dt;
      const k = Math.min(1, T.t / T.dur);
      T.leaf.mb.map = T.to.entry?.tex || this.loadTex; // (its back: the new page, once it's printed)
      T.leaf.set(k);
      if (k >= 1) this.endTurn(T);
    }
    const lc = loadingPage(this.t);
    if (lc.dataset.v !== String(Math.floor(this.t * 3) % 4)) { lc.dataset.v = String(Math.floor(this.t * 3) % 4); this.loadTex.needsUpdate = true; }
    // pop-ins and the hovered piece's sway (on its hook, about its own middle); a bottle lifts, tips when it's used and
    // stands pulled forward while it's the one you have
    const hov = this.hover, look = this.room.saved;
    for (const d of this.inRoom()) for (const s of d.spots) {
      const want = hov === s ? 1 : 0;
      s.sway += (want - s.sway) * Math.min(1, dt * 8);
      if (d.kind === 'bottle') {
        if (!s.item) continue;
        if (s.tinted !== s.item.uid) this.tint(d);
        const h = s.holder, worn = isWorn(s.item, look);
        s.out = (s.out || 0) + ((worn ? 1 : 0) - (s.out || 0)) * Math.min(1, dt * 6);
        let lift = 0.014 * s.sway, tip = Math.sin(this.t * 6) * 0.06 * s.sway;
        if (s.poke != null) {
          s.poke += dt / 0.7;
          const q = Math.min(1, s.poke), b = Math.sin(q * Math.PI);
          lift += 0.07 * b; tip += 0.55 * Math.sin(q * Math.PI * 2) * b;
          if (q >= 1) s.poke = null;
        }
        h.position.set(s.home.x, s.home.y + lift, s.home.z + 0.03 * s.out);
        h.rotation.z = tip;
        continue;
      }
      const o = s.entry?.obj;
      if (!o || s.flying) continue;
      const k = s.entry.k || 1;
      if (s.pop < 1) { s.pop = Math.min(1, s.pop + dt / 0.28); const p = s.pop; o.scale.setScalar(k * Math.max(0.01, p < 0.7 ? (p / 0.7) * 1.12 : 1.12 - ((p - 0.7) / 0.3) * 0.12)); }
      const h = s.holder;
      if (d.kind === 'hanger') h.rotation.z = Math.sin(this.t * 5) * 0.05 * s.sway;
      else if (d.kind === 'form') o.rotation.y = Math.sin(this.t * 3) * 0.25 * s.sway;
      else if (d.kind === 'book') o.position.y = 0.003 * s.sway;
      else o.position.y = 0.012 * s.sway;
    }
  }

  dispose() {
    for (const T of [...this.turns]) this.endTurn(T);
    for (const d of this.list()) for (const s of d.spots) {
      if (s.ph) { s.ph.removeFromParent(); s.ph.geometry.dispose(); s.ph.material.dispose(); s.ph = null; }
      for (const m of s.mats || []) m.dispose();
      s.mats = null;
    }
    this.loadTex?.dispose();
    for (const F of this.flights) F.obj.removeFromParent();
    this.flights.length = 0;
    for (const d of this.list()) for (const s of d.spots) { s.entry?.obj.removeFromParent(); s.entry = null; s.item = null; }
    for (const e of this.cache.values()) { e.obj.removeFromParent(); e.dispose(); }
    this.cache.clear();
  }
}

/** Is an object shown (it and everything above it)? */
function visibleUp(o) { for (let x = o; x; x = x.parent) if (x.visible === false) return false; return true; }
