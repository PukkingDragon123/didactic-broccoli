// Clothes as real things to hang up: every top, outfit, pair of bottoms, pair of shoes, bag (and the one painted hat)
// in the salon's rooms is cut from a real person wearing it, so the piece on the hanger is exactly the piece you put on:
// the same mesh, the same hand-painted atlas. A person is built in the look (src/people/avatar.js), everything that is
// not the piece painted a key colour (skin, hair, the other clothes), then only the triangles riding the piece's bones
// whose texels are not the key are kept, in the rest pose (arms down), as a plain static mesh. Models worn on those
// bones (wear models, the voxel-era parts) come along at their rest-pose place. Clothes hang flatter than a body fills
// them (depth squashed about the body's axis). The person is thrown away; its atlas stays as the piece's texture.
//   const g = buildGarment(look, kind)   kind: 'top' | 'outfit' | 'bottom' | 'shoes' | 'bag' | 'hat'
//   g.obj (Group, origin = the hanging point: shoulders / waist / sole / bag top / a hat's head middle), g.size (Vector3), g.dispose()
import * as THREE from 'three';
import { Human } from '../people/Human.js';
import { avatarSpec, normalizeAvatar } from '../people/avatar.js';
import { applyCosmeticSpec, dressHuman } from '../people/cosmetics.js';
import { BONE_INDEX } from '../people/body.js';

const K = [255, 0, 255]; // the key: never a cloth colour
const isKey = (r, g, b) => g < 70 && r > 110 && b > 110 && Math.abs(r - b) < 70 && g < Math.min(r, b) * 0.45;
const COS = ['hat', 'outfit', 'face', 'bag', 'shoes'];
// the bones a piece rides on, how flat it hangs (z kept) and where it hangs from
const KIND = {
  top: { bones: ['chest', 'spine', 'armL', 'armR', 'foreL', 'foreR', 'hips'], flat: 0.5, hang: 'shoulders' },
  outfit: { bones: ['chest', 'spine', 'armL', 'armR', 'foreL', 'foreR', 'hips', 'thighL', 'thighR', 'shinL', 'shinR', 'skirt', 'bag'], flat: 0.5, hang: 'shoulders' },
  bottom: { bones: ['hips', 'thighL', 'thighR', 'shinL', 'shinR', 'skirt', 'spine'], flat: 0.55, hang: 'waist' },
  shoes: { bones: ['footL', 'footR', 'shinL', 'shinR'], flat: 1, hang: 'sole' },
  // (bags ride the chest, a hand or their own strap bone: everything else on the body is keyed out)
  bag: { bones: ['bag', 'chest', 'spine', 'hips', 'handL', 'handR', 'armL', 'armR', 'foreL', 'foreR'], flat: 1, hang: 'top' },
  hat: { bones: ['head', 'tailL', 'tailR'], flat: 1, hang: 'head' },
};

/** The spec for one piece: the look with everything but the piece keyed out. */
function keyedSpec(look, kind) {
  const a = normalizeAvatar(look);
  const bare = { ...a };
  for (const s of COS) bare[s] = null;
  const spec = avatarSpec(bare);
  spec.skin = K;
  spec.hair = { ...spec.hair, col: K, hi: K };
  spec.face = { ...spec.face, iris: K, makeup: null, lipstick: null };
  // (an outfit brings its own clothes: whatever it doesn't replace stays keyed)
  if (kind !== 'top') spec.top = { kind: 'tee', col: K, print: 'none', col2: K, sleeve: 'short' };
  if (kind !== 'bottom') spec.bottom = { kind: 'slacks', col: K, noCrease: true };
  if (kind !== 'shoes') spec.shoes = { kind: 'sneaker', col: K, col2: K };
  spec.socks = { col: K };
  if (spec.legs === 'skin' || kind !== 'bottom') spec.legs = 'socks';
  spec.acc = [];
  spec.glasses = null;
  const only = {};
  if (kind === 'outfit') only.outfit = a.outfit;
  if (kind === 'shoes') only.shoes = a.shoes;
  if (kind === 'bag') only.bag = a.bag;
  if (kind === 'hat') only.hat = a.hat;
  applyCosmeticSpec(spec, only);
  if (kind === 'outfit') { spec.hat = null; }
  return { spec, only, a };
}

/** Sample the atlas at a uv (the canvas texture is flipped: v = 0 at the bottom). */
function keyAt(img, W, H, u, v) {
  const x = Math.min(W - 1, Math.max(0, Math.floor(u * W))), y = Math.min(H - 1, Math.max(0, Math.floor((1 - v) * H)));
  const o = (y * W + x) * 4, d = img.data;
  return isKey(d[o], d[o + 1], d[o + 2]);
}

/** Grow the cloth's own colours over the key (so no key shows where a kept triangle straddles an edge, nor in the
 *  texture's mip levels), then darken what's left (the inside, never seen) and hand the atlas to the GPU again. */
function bleed(pix) {
  const W = pix.W, H = pix.H, d = pix.img.data;
  let key = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) key[i] = isKey(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) ? 1 : 0;
  for (let pass = 0; pass < 8; pass++) {
    const next = key.slice();
    let n = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!key[i]) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const j = Y * W + X;
        if (key[j]) continue;
        d[i * 4] = d[j * 4]; d[i * 4 + 1] = d[j * 4 + 1]; d[i * 4 + 2] = d[j * 4 + 2];
        next[i] = 0; n++;
        break;
      }
    }
    key = next;
    if (!n) break;
  }
  for (let i = 0; i < W * H; i++) if (key[i]) { d[i * 4] = 34; d[i * 4 + 1] = 28; d[i * 4 + 2] = 32; }
  pix.ctx.putImageData(pix.img, 0, 0);
  pix.dirty = false;
}

const _m = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _box = new THREE.Box3();

export function buildGarment(look, kind) {
  const D = KIND[kind];
  if (!D) throw new Error('garment kind ' + kind);
  const { spec, only, a } = keyedSpec(look, kind);
  const h = new Human(spec, { lazy: false });
  h.avatar = a;
  dressHuman(h, only);
  h.root.updateMatrixWorld(true);
  const src = h.geoNear, P = h.P;
  const pos = src.attributes.position, nor = src.attributes.normal, uv = src.attributes.uv, si = src.attributes.skinIndex, sw = src.attributes.skinWeight;
  const idx = src.index ? src.index.array : null, nTri = idx ? idx.length / 3 : pos.count / 3;
  const want = new Set(D.bones.map((b) => BONE_INDEX[b])), hands = new Set([BONE_INDEX.handL, BONE_INDEX.handR]);
  const dom = (i) => { let best = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = si.getComponent(i, k); } } return best; };
  h.pix.flush(); h.pix.pull();
  const img = h.pix.img, W = h.pix.W, Hh = h.pix.H;
  const P3 = [], N3 = [], U2 = [];
  for (let t = 0; t < nTri; t++) {
    const v = idx ? [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]] : [t * 3, t * 3 + 1, t * 3 + 2];
    let inSet = 0;
    for (const i of v) if (want.has(dom(i))) inSet++;
    if (inSet < 2) continue;
    // (a painted hat is what's above the brow: the hair shaded under its brim, down the cheeks, stays on the person)
    if (kind === 'hat' && (pos.getY(v[0]) + pos.getY(v[1]) + pos.getY(v[2])) / 3 < P.eyeY + 0.015 * (P.H / 1.7)) continue;
    // the key test over seven points of the triangle (corners pulled in, the edge middles, the centre)
    const u0 = uv.getX(v[0]), w0 = uv.getY(v[0]), u1 = uv.getX(v[1]), w1 = uv.getY(v[1]), u2 = uv.getX(v[2]), w2 = uv.getY(v[2]);
    let keyed = 0;
    for (const [a0, a1, a2] of [[0.7, 0.15, 0.15], [0.15, 0.7, 0.15], [0.15, 0.15, 0.7], [0.45, 0.45, 0.1], [0.1, 0.45, 0.45], [0.45, 0.1, 0.45], [1 / 3, 1 / 3, 1 / 3]]) {
      if (keyAt(img, W, Hh, u0 * a0 + u1 * a1 + u2 * a2, w0 * a0 + w1 * a1 + w2 * a2)) keyed++;
    }
    if (keyed >= (hands.has(dom(v[0])) ? 1 : 3)) continue; // (hands: fingers and knuckle lines are not cloth)
    for (const i of v) { P3.push(pos.getX(i), pos.getY(i), pos.getZ(i)); N3.push(nor.getX(i), nor.getY(i), nor.getZ(i)); U2.push(uv.getX(i), uv.getY(i)); }
  }
  bleed(h.pix);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P3, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N3, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(U2, 2));
  const tex = h.tex;
  tex.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88, metalness: 0, side: THREE.DoubleSide });
  const body = new THREE.Mesh(geo, mat);
  body.name = 'garment:' + kind;
  body.castShadow = true; body.receiveShadow = true;
  const inner = new THREE.Group();
  inner.add(body);
  // models worn on the piece's bones (rest pose), brought along
  _inv.copy(h.root.matrixWorld).invert();
  const bonesOf = new Set(D.bones);
  const extra = [];
  h.root.traverse((o) => {
    if (!o.isMesh || o === h.mesh || o.isSkinnedMesh) return;
    let p = o.parent, bone = null;
    while (p && p !== h.root) { if (p.isBone) { bone = p.name; break; } p = p.parent; }
    if (!bone || !bonesOf.has(bone)) return;
    extra.push(o);
  });
  for (const o of extra) {
    const c = o.clone(false);
    c.matrixAutoUpdate = false;
    c.matrix.multiplyMatrices(_inv, o.matrixWorld);
    c.castShadow = true; c.receiveShadow = true;
    inner.add(c);
  }
  // hang it flatter than a body fills it, about the body's own axis
  const zc = kind === 'bottom' ? (P.hipsZ ? 0 : 0) : 0;
  if (D.flat !== 1) {
    const S = new THREE.Matrix4().makeTranslation(0, 0, zc).multiply(new THREE.Matrix4().makeScale(1, 1, D.flat)).multiply(new THREE.Matrix4().makeTranslation(0, 0, -zc));
    geo.applyMatrix4(S);
    for (const c of inner.children) if (c !== body) c.matrix.premultiply(S);
  }
  geo.computeBoundingBox();
  inner.updateMatrixWorld(true);
  _box.makeEmpty();
  if (!geo.boundingBox.isEmpty()) _box.union(geo.boundingBox);
  for (const c of inner.children) if (c !== body) { const b = new THREE.Box3().setFromObject(c); if (!b.isEmpty()) _box.union(b); }
  const size = _box.isEmpty() ? new THREE.Vector3(0.3, 0.3, 0.1) : _box.getSize(new THREE.Vector3());
  const ctr = _box.isEmpty() ? new THREE.Vector3() : _box.getCenter(new THREE.Vector3());
  // the hanging point: the shoulders' line, the waistband, the soles (standing), the top of a bag
  let hx = ctr.x, hy = _box.max.y, hz = ctr.z;
  if (D.hang === 'shoulders') hy = Math.min(_box.max.y, P.shoulderY + 0.02 * P.H);
  else if (D.hang === 'waist') hy = _box.max.y;
  else if (D.hang === 'sole') hy = _box.min.y;
  else if (D.hang === 'head') {
    // (a hat: held by the head's middle, at eye level over the head bone, the way a head form holds it)
    const hb = h.bones[BONE_INDEX.head].getWorldPosition(new THREE.Vector3()).applyMatrix4(_inv);
    hx = hb.x; hy = P.eyeY; hz = hb.z + (P.hcz || 0);
  }
  inner.position.set(-hx, -hy, -hz);
  const obj = new THREE.Group();
  const turn = new THREE.Group();
  turn.add(inner);
  if (kind === 'bag' && ctr.z < -0.02) turn.rotation.y = Math.PI; // (worn on the back: its outside to the room)
  obj.add(turn);
  obj.userData.garment = kind;
  // the person goes (its atlas stays: it's the piece's texture now)
  h.geoNear.dispose(); h.geoFar?.dispose(); h.mat.dispose(); h.mesh.skeleton.dispose();
  h.root.removeFromParent();
  const tris = P3.length / 9;
  return {
    obj, size, kind, tris, height: h.height, hangDrop: _box.max.y - hy,
    dispose() {
      geo.dispose(); mat.dispose(); tex.dispose();
      obj.removeFromParent();
    },
  };
}
