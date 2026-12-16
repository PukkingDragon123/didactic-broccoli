// Kaburagi's operating chair (the dressing room's): a 1960s hydraulic operating chair (our own model, art/lowpix/world/made/salon.py
// opchair) with its operating lamp and instrument tray, rigged from the one model: its parts are kept apart by material
// tag (vinyl@back, chrome@foot...), each hung on a pivot at its real hinge. The seat turns on the column (the chair
// pivot the stage spins, you sit in it), the seat tilts back, the back reclines and the leg rest swings up together
// (recline 0..1: for close work on the face and hair), and the lamp's arm swings in over your face and aims its head at
// you as it does (its lens lights up, a warm spot from it), then swings back out of the way when you sit up.
//   const C = new OpChair();  group.add(C.root);  C.attach(model)  (the model when it's in: assetNow / 'assetloaded')
//   C.chair (spins: Y), C.cradle (tilts: you go in here), C.cradleAt (its place in the chair pivot), C.tray (things on it)
//   C.recline = 0..1 (the goal: eased in C.update)  C.update(dt, faceWorld)  C.k (where it is now)  C.dispose()
import * as THREE from 'three';

// the model's bounds as built (Blender: x across, y back, z up; printed by salon.py) and its hinges there
const BL = { minX: -0.352, maxY: 0.5738 };
const HINGE = { tilt: [0, 0.05, 0.47], back: [0, 0.27, 0.6], foot: [0, -0.19, 0.545], post: [0.66, 0.3, 0], elbow: [0.08, 0.3, 0], pin: [0.08, 0.3, 1.43] };
/** Blender (x, y back, z up) -> the chair's own space (x, y up, z toward the room), about the column's axis. */
const g = (a) => new THREE.Vector3(a[0], a[2], -a[1]);
// the reclined pose (radians): the whole seat back, the back further, the leg rest up
export const RECLINE = { tilt: -0.17, back: -0.56, foot: -0.95 };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _o = new THREE.Vector3();

export class OpChair {
  constructor() {
    const root = this.root = new THREE.Group(); root.name = 'opchair';
    const grp = (name, parent, at) => { const o = new THREE.Group(); o.name = 'opchair:' + name; o.position.copy(at); parent.add(o); return o; };
    const A = this.abs = Object.fromEntries(Object.entries(HINGE).map(([k, v]) => [k, g(v)]));
    A.post.y = 0; A.elbow.y = 0;
    this.chair = grp('pivot', root, new THREE.Vector3());
    this.cradle = grp('tilt', this.chair, A.tilt);
    this.cradleAt = A.tilt.clone();
    this.backP = grp('back', this.cradle, A.back.clone().sub(A.tilt));
    this.footP = grp('foot', this.cradle, A.foot.clone().sub(A.tilt));
    this.arm = grp('arm', root, A.post);
    this.yoke = grp('yoke', this.arm, A.elbow.clone().sub(A.post));
    this.head = grp('head', this.yoke, A.pin.clone().sub(A.elbow));
    this.tray = grp('tray', root, A.post);
    // where each part's frame sits (the column's axis space): its meshes go in at minus that
    this.frameAt = { base: new THREE.Vector3(), post: new THREE.Vector3(), seat: A.tilt, back: A.back, foot: A.foot, arm: A.post, yoke: A.elbow, head: A.pin, tray: A.post };
    this.parentOf = { base: root, post: root, seat: this.cradle, back: this.backP, foot: this.footP, arm: this.arm, yoke: this.yoke, head: this.head, tray: this.tray };
    // the lamp's light: a warm spot out of the lens, down its axis (always there, dark when it's up: no shader rebuilds)
    const spot = this.spot = new THREE.SpotLight(0xfff0dc, 0, 2.6, 0.5, 0.75, 1.3);
    spot.position.set(0, -0.06, 0); spot.target.position.set(0, -1, 0);
    this.head.add(spot, spot.target);
    this.recline = 0; this.k = 0; this.armA = null; this.yokeA = 0; this.headA = 0;
    this.own = [];
  }

  /** Hang the model's parts on their pivots (the model: one instance at the origin, unscaled). */
  attach(model) {
    if (this.model || !model) return;
    this.model = model;
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    // the column's axis in the model's own space (the conversion centred it on its bounds)
    const axis = new THREE.Vector3(box.min.x - BL.minX, 0, box.min.z + BL.maxY);
    for (const m of [...model.children]) {
      const name = (Array.isArray(m.material) ? m.material[0] : m.material)?.name || m.name || '';
      const tag = /@(\w+)/.exec(name)?.[1] || /@(\w+)/.exec(m.name)?.[1] || 'base';
      const parent = this.parentOf[tag] || this.root, at = this.frameAt[tag] || this.frameAt.base;
      m.position.copy(axis).negate().sub(at);
      m.castShadow = true; m.receiveShadow = true;
      if (/^lens@/.test(name)) { // (the lens glows a little when the lamp is on: its own copy of the material)
        const mat = m.material.clone(); mat.emissive = new THREE.Color(0xfff2dc); mat.emissiveMap = mat.map; mat.emissiveIntensity = 0;
        m.material = mat; this.lens = mat; this.own.push(mat); m.castShadow = false;
      }
      parent.add(m);
    }
    this.update(0, null, true);
  }

  /** Ease toward the goal; the lamp aims at faceWorld (your face) while it's down. */
  update(dt, faceWorld = null, snap = false) {
    const goal = clamp(this.recline, 0, 1);
    this.k = snap ? goal : this.k + clamp(goal - this.k, -dt / 1.1, dt / 1.1);
    const e = smooth(this.k);
    this.cradle.rotation.x = RECLINE.tilt * e;
    this.backP.rotation.x = RECLINE.back * e;
    this.footP.rotation.x = RECLINE.foot * e;
    // the lamp: its arm swung back out of the way (up), or over your face (down); the yoke turns its head square to
    // you and the head tips to point the lens at your face
    const R = this.root;
    R.updateWorldMatrix(true, false);
    let want = -1.33; // (up: the arm back toward the mirror, a little out)
    let yokeW = 0, headW = 0.15;
    if (faceWorld && e > 0.02) {
      const f = R.worldToLocal(_v.copy(faceWorld));
      const P = this.abs.post;
      // the elbow a little behind your face and out to the lamp's side (clear of a look at you from the room), the lens
      // tipped down at it
      const ex = f.x + 0.25, ez = f.z - 0.15;
      const down = Math.atan2(ez - P.z, -(ex - P.x));
      want = down * e + want * (1 - e);
      // (in the arm's frame, the yoke's axis: turn the head square to the face; tip it to look at it)
      const ra = this.abs.elbow.clone().sub(P), cos = Math.cos(want), sin = Math.sin(want);
      const elx = P.x + ra.x * cos + ra.z * sin, elz = P.z - ra.x * sin + ra.z * cos;
      yokeW = wrapA(Math.atan2(f.x - elx, f.z - elz) - want) * e;
      const pinY = this.abs.pin.y, d = Math.hypot(f.x - elx, f.z - elz);
      headW = clamp(Math.atan2(d, pinY - f.y) * 0.9, 0, 1.1) * e + 0.15 * (1 - e);
    }
    const r = snap || this.armA == null ? 1 : 1 - Math.exp(-dt * 5);
    this.armA = this.armA == null ? want : this.armA + wrapA(want - this.armA) * r;
    this.yokeA += (yokeW - this.yokeA) * r; this.headA += (headW - this.headA) * r;
    this.arm.rotation.y = this.armA;
    this.yoke.rotation.y = this.yokeA;
    this.head.rotation.set(-this.headA, 0, 0);
    // the light comes on as the lamp comes down
    const on = smooth((e - 0.4) / 0.6);
    this.spot.intensity = 2.6 * on;
    if (this.lens) this.lens.emissiveIntensity = 0.1 + 0.9 * on;
  }

  dispose() {
    for (const m of this.own) m.dispose();
    this.own.length = 0;
    this.root.removeFromParent();
  }
}
