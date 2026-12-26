// The customize screen's pieces for everything that isn't a hat or a pair of glasses with a model of its own
// (src/dressing/previews.js asks for them): the garment alone, cut out of a person built wearing it.
//   tops, outfits, bottoms, shoes, bags    the garment itself, floating: you are built wearing it (in the rest pose,
//                                          arms down), only its own faces are painted, and every texel of skin (and of
//                                          the other garments) comes out clear (src/people/paint.js spec.cut), so it
//                                          hangs in the air as a shell of cloth, collar and sleeves open; the real
//                                          models that go with it (a rucksack, a hood) come along where they sit on you
//   hairstyles                             the hair alone, like a wig
//   skin tones, faces                      a bust: your head and neck, in that style or tone, with the face painted
//   builds                                 a small figure of you in that build, standing on the bathroom scale
//   hair dye                               a dye bottle, its liquid that colour
// A person takes a few hundred milliseconds of painting, so the work is spread over frames (a few ms a frame, the piece
// nearest the front first) and kept: each finished piece is cached by what it shows, and shared by the cards'
// instances (dropped once nothing uses it and the cache is full).
//   const P = pieceFor(item, look, prio)   -> { obj } (a fresh instance; null while it's still being made)
//   releasePiece(obj)                      its card is gone
//   stepPieces(ms)                         per frame: paint for up to ms
import * as THREE from 'three';
import { avatarSpec, normalizeAvatar } from '../people/avatar.js';
import { Human, HUMANS } from '../people/Human.js';
import { BONE_INDEX } from '../people/body.js';
import { dressHuman } from '../people/cosmetics.js';
import { paintAtlasJob } from '../people/paint.js';
import { assetReady, assetNow, preloadAssets } from '../kit/assets.js';
import { lpAsset } from '../kit/lowpixWorld.js';
import { hasPrint, printOf, loadPrint } from '../cosmetics/prints.js';

const KEEP = 12; // finished pieces kept that no card shows
let tick = 0; // stepPieces() calls: a piece asked for in the last dozen of them is still wanted (frames, not wall time,
// so a slow frame doesn't drop the work)
const cache = new Map(); // key -> { key, state: 'wait' | 'run' | 'done', job, want, prio, geo, mat, extra, users, used }
const PEOPLE_MARK = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a = 0.5;'); };

// what each kind of piece keeps of you: the materials painted (src/people/paint.js makePainters), what's cut clear, and
// which of your slots stay on (the rest come off, so nothing else rides along)
const CUT = {
  top: { mats: ['body', 'collar'], cut: { skin: true, bottom: true, legs: true }, keep: ['outfit'] },
  outfit: { mats: ['body', 'collar', 'hat', 'hat2', 'acc'], cut: { skin: true, legs: true }, keep: ['outfit'] },
  bottom: { mats: ['body'], cut: { skin: true, top: true, legs: true }, keep: [], tuck: true },
  shoes: { mats: ['shoe'], cut: { skin: true }, keep: ['shoes'] },
  bag: { mats: ['acc'], cut: { skin: true }, keep: ['bag'], models: true },
  bust: { mats: ['head', 'ear', 'nose', 'hair', 'skin'], cut: { top: true }, face: true, keep: [] },
  wig: { mats: ['hair'], keep: [] },
  figure: { mats: null, face: true, keep: ['outfit', 'shoes'], stand: 'tokoya_scale' },
};
const SLOT_KEYS = ['hat', 'face', 'outfit', 'bag', 'shoes'];

/** Which kind of piece an item is shown as (null: not one of ours). */
export function pieceKind(it) {
  if (it.kind === 'cos') return { outfit: 'outfit', shoes: 'shoes', bag: 'bag' }[it.c.slot] || null;
  if (it.kind === 'none') return it.key === 'shoes' ? 'shoes' : null;
  if (it.key === 'hairCol') return 'dye';
  return { top: 'top', topCol: 'top', bottom: 'bottom', botCol: 'bottom', hair: 'wig', skin: 'bust', eyes: 'bust', eyeCol: 'bust', brows: 'bust', cheeks: 'bust', body: 'figure', shape: 'figure' }[it.key] || null;
}

/** The look a piece shows: yours with the item on (and the slots it doesn't need off). */
function lookFor(it, look, kind) {
  const a = { ...normalizeAvatar(look), [it.key]: it.value };
  // (a colour shown on a garment: the outfit off so the everyday top or bottoms show; the garment's own colour chip
  // on a style keeps the style you wear)
  if (kind === 'top' && it.kind !== 'cos') a.outfit = null;
  const keep = CUT[kind]?.keep || [];
  for (const s of SLOT_KEYS) if (!keep.includes(s) && s !== it.key) a[s] = null;
  return a;
}

/** A piece for item it (seen on you with look): an instance ready to show, or null while it's being made. prio: how
 *  far it is from the front (the nearest is made first). */
export function pieceFor(it, look, prio = 0) {
  const kind = pieceKind(it);
  if (!kind) return null;
  if (kind === 'dye') return dyeBottle(it.col);
  if (it.kind === 'cos' && hasPrint(it.c.id) && !printOf(it.c.id)) { loadPrint(it.c.id); return null; }
  if (it.kind === 'cos' && it.c.wear && !it.c.wear.every(assetReady)) { preloadAssets(it.c.wear); return null; }
  const C = CUT[kind];
  if (C.stand && !assetReady(lpAsset(C.stand))) { preloadAssets([lpAsset(C.stand)]); return null; }
  const a = lookFor(it, look, kind), key = `${kind}|${JSON.stringify(a)}`;
  let E = cache.get(key);
  if (!E) { E = { key, kind, a, state: 'wait', users: 0, used: 0 }; cache.set(key, E); }
  E.want = tick; E.prio = prio;
  if (E.state !== 'done') return null;
  E.users++; E.used = performance.now();
  return instance(E);
}

/** A card let go of an instance. */
export function releasePiece(obj) {
  const E = obj?.userData?.piece;
  if (!E) return;
  obj.userData.piece = null;
  E.users = Math.max(0, E.users - 1);
}

/** Paint for up to ms: the wanted piece nearest the front first (a piece no longer wanted waits, half made). */
export function stepPieces(ms = 4) {
  const t0 = performance.now();
  tick++;
  for (;;) {
    let E = null;
    for (const e of cache.values()) if (e.state !== 'done' && tick - e.want <= 14 && (!E || e.prio < E.prio)) E = e;
    if (!E) break;
    if (E.state === 'wait') { start(E); if (performance.now() - t0 > ms) break; }
    while (performance.now() - t0 < ms) if (E.job.next().done) { finish(E); break; }
    if (performance.now() - t0 >= ms) break;
  }
  trim();
}

// ------------------------------------------------------------------------------------------ making one
function start(E) {
  const C = CUT[E.kind], spec = avatarSpec(E.a);
  if (C.cut) spec.cut = C.cut;
  if (E.kind === 'bust') spec.top = { ...spec.top, kind: 'tank' }; // (no collar on the neck)
  if (C.tuck) spec.top = { ...spec.top, tuck: true };
  const h = new Human(spec, { prebuild: true });
  h.avatar = E.a;
  dressHuman(h, E.a);
  HUMANS.delete(h.ref);
  // the faces it keeps (by what paints them), and the face block for a head
  // (never the phone or the parcel the rig keeps shrunk away on its hand and chest bones: they're unskinned here)
  const hidden = (f) => !f.tube && ['prop', 'box', BONE_INDEX.prop, BONE_INDEX.box].includes(f.seg.bone);
  const faces = h.faces.filter((f) => !hidden(f) && (!C.mats || C.mats.includes(f.tube ? f.mat : f.seg.mat)));
  E.h = h; E.faces = faces;
  E.job = paint(h, faces, !!C.face);
  E.state = 'run';
}

function* paint(h, faces, face) {
  for (const st of paintAtlasJob(h.spec, h.P, faces, h.pix)) yield st;
  if (face) {
    yield* h.face.bakeJob();
    const B = h.face.B;
    for (let y = 0; y < B.h; y += 8) { h.face.paint(h.E, [0, y, B.w, Math.min(B.h, y + 8)]); yield; }
  }
  const pix = h.pix;
  for (let y = 0; y < pix.h; y += 128) { pix.ctx.putImageData(pix.img, 0, 0, 0, y, pix.w, 128); yield; }
  pix.dirty = false;
}

/** Painted: keep only the kept faces' triangles (by where they sit in the atlas), unskinned, in the rest pose. */
function finish(E) {
  const h = E.h, C = CUT[E.kind], N = h.atlas;
  const mask = new Uint8Array(N * N);
  const mark = (R) => { for (let y = Math.max(0, R.y); y < Math.min(N, R.y + R.h); y++) mask.fill(1, Math.max(0, R.x) + y * N, Math.min(N, R.x + R.w) + y * N); };
  for (const f of E.faces) mark(f.rect);
  if (C.face && h.face.B) mark(h.face.B.rect || h.face.B);
  // (a geometry of its own with only the kept triangles' vertices: its bounds are the piece's, not the whole person's)
  const g = h.geoNear, uv = g.attributes.uv.array, idx = g.index.array, pos = g.attributes.position.array, nrm = g.attributes.normal.array;
  // (a triangle stays if it's one of the kept faces' and something on it is painted: the cut-away parts go)
  const remap = new Int32Array(pos.length / 3).fill(-1), P = [], Nn = [], UV = [], I = [], A = h.pix.d;
  const texel = (u, v) => { const x = Math.floor(u * N), y = Math.floor((1 - v) * N); return x >= 0 && y >= 0 && x < N && y < N ? y * N + x : -1; };
  const solid = (a, b, c, u, v) => {
    for (const k of [-1, a, b, c]) {
      const q = k < 0 ? texel(u, v) : texel(u + (uv[k * 2] - u) * 0.7, v + (uv[k * 2 + 1] - v) * 0.7);
      if (q >= 0 && A[q * 4 + 3] > 127) return true;
    }
    return false;
  };
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const u = (uv[a * 2] + uv[b * 2] + uv[c * 2]) / 3, v = (uv[a * 2 + 1] + uv[b * 2 + 1] + uv[c * 2 + 1]) / 3;
    const q = texel(u, v);
    if (q < 0 || !mask[q] || !solid(a, b, c, u, v)) continue;
    for (const k of [a, b, c]) {
      if (remap[k] < 0) { remap[k] = P.length / 3; P.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]); Nn.push(nrm[k * 3], nrm[k * 3 + 1], nrm[k * 3 + 2]); UV.push(uv[k * 2], uv[k * 2 + 1]); }
      I.push(remap[k]);
    }
  }
  // (a shaved head has no hair of its own to show: it's painted on the scalp, so that one shows on a head)
  if (!I.length && E.kind === 'wig') { h.job = null; h.dispose(); E.kind = 'bust'; E.h = E.faces = E.job = null; E.state = 'wait'; return; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  geo.setIndex(I);
  geo.computeBoundingBox(); geo.computeBoundingSphere();
  const tex = h.tex;
  tex.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0, alphaTest: 0.5, side: THREE.DoubleSide });
  mat.onBeforeCompile = PEOPLE_MARK; mat.customProgramCacheKey = () => 'people-mark';
  // the real models that go with it (where they sit on you, in the rest pose)
  const extra = [];
  if (C.models || E.kind === 'outfit' || E.kind === 'figure') {
    h.root.updateMatrixWorld(true);
    const shown = (o) => { for (let q = o; q && q !== h.root; q = q.parent) if (!q.visible) return false; return true; };
    h.root.traverse((o) => { if (o.isMesh && o !== h.mesh && o.geometry && o.material?.colorWrite !== false && shown(o)) extra.push({ geo: o.geometry, mat: o.material, m: o.matrixWorld.clone() }); });
  }
  if (C.stand) { const s = assetNow(lpAsset(C.stand), { cast: false, receive: false }); if (s) extra.push({ obj: s }); }
  // (the person itself goes: its far mesh, its material, its skeleton; its near mesh's arrays live on in geo)
  h.geoNear.dispose(); h.geoFar?.dispose(); h.mat.dispose(); h.mesh.skeleton.dispose();
  h.job = null; E.h = null; E.faces = null; E.job = null;
  Object.assign(E, { geo, mat, tex, extra, state: 'done' });
}

function instance(E) {
  const root = new THREE.Group();
  const m = new THREE.Mesh(E.geo, E.mat);
  root.add(m);
  for (const x of E.extra) {
    if (x.obj) { root.add(x.obj.clone()); continue; }
    const o = new THREE.Mesh(x.geo, x.mat);
    o.matrixAutoUpdate = false; o.matrix.copy(x.m);
    root.add(o);
  }
  if (E.kind === 'figure') {
    // the figure on the scale: its feet on the scale's top (the scale a little bigger than life, so it reads)
    const s = root.children[root.children.length - 1];
    if (s && !s.isMesh) {
      s.scale.setScalar(1.6);
      s.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(s);
      s.position.y -= b.max.y;
    }
  }
  root.userData.piece = E;
  return root;
}

/** Drop finished pieces nothing uses beyond KEEP (the least recently used first), and abandoned half-made ones. */
function trim() {
  for (const E of cache.values()) if (E.state !== 'done' && tick - E.want > 600) drop(E);
  // (one only just finished still has its card to come: it isn't up for dropping yet)
  const done = [...cache.values()].filter((e) => e.state === 'done' && !e.users && tick - e.want > 60);
  if (done.length <= KEEP) return;
  done.sort((a, b) => a.used - b.used).slice(0, done.length - KEEP).forEach(drop);
}
function drop(E) {
  cache.delete(E.key);
  if (E.h) { E.h.job = null; E.h.dispose(); E.h = null; }
  E.geo?.dispose(); E.mat?.dispose(); E.tex?.dispose();
}
/** Everything (the screen closed). */
export function clearPieces() { for (const E of [...cache.values()]) if (!E.users) drop(E); }

// ------------------------------------------------------------------------------------------ the dye bottle
const dyeMats = new Map();
function dyeBottle(col) {
  const id = lpAsset('tokoya_dye');
  if (!assetReady(id)) { preloadAssets([id]); return null; }
  const o = assetNow(id, { cast: false, receive: false });
  if (!o) return null;
  const hex = col ?? 0xd8cfc0;
  o.traverse((m) => {
    if (!m.isMesh || m.name.split(':').pop() !== 'liquid') return;
    let mat = dyeMats.get(hex);
    if (!mat) { mat = m.material.clone(); mat.color.setHex(hex); dyeMats.set(hex, mat); }
    m.material = mat;
  });
  return o;
}
/** (debug) What the cache holds. */
export function pieceStats() { return { tick, n: cache.size, list: [...cache.values()].map((e) => `${e.kind}:${e.state}:${tick - e.want}:${e.prio?.toFixed?.(1)}:${e.users}`) }; }
