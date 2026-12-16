// Per-instance culling for the town's instanced voxel props (performance). Each prop type is one InstancedMesh whose
// instances are spread along the whole lane, so the renderer's frustum test (one sphere around all of them) always
// passes and every bicycle, crate and vending machine was drawn even when it stood behind you; a single bicycle is
// ~27k triangles. Each frame this keeps, per InstancedMesh, only the instances whose own bounding sphere is in the
// view and within a draw distance that grows with the prop's size (big things such as trees and poles always stay;
// the quality preset's `view` scales it). The instance buffer is rewritten only when the visible set changes.
//   const c = new InstanceCuller();  c.add(instancedMesh)   after its matrices are set
//   c.update(camera, viewScale)       every frame (Town.update)
// Options (Mikawa-ya's stock, src/world/mikawayaGoods.js): attrs [{ attr, base, k }] per-instance attributes compacted
// with the matrices; lod { im, dist, bias, attrs } a low-detail twin sharing the instances: an instance further than
// dist * bias[i] from the camera is drawn by lod.im instead.
import * as THREE from 'three';

const _f = new THREE.Frustum(), _pm = new THREE.Matrix4(), _m = new THREE.Matrix4(), _cam = new THREE.Vector3();

export class InstanceCuller {
  constructor() { this.list = []; }

  add(im, o = {}) {
    const geo = im.geometry;
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const n = im.count, base = im.instanceMatrix.array.slice(0, n * 16);
    const spheres = [];
    let r = 0;
    for (let i = 0; i < n; i++) {
      _m.fromArray(base, i * 16);
      const s = geo.boundingSphere.clone().applyMatrix4(_m);
      r = Math.max(r, s.radius);
      s.radius += 0.3; // margin: the camera may still turn a little before this frame is drawn
      spheres.push(s);
    }
    // draw distance: small props go first, anything taller than a person always stays
    const far = r > 1.6 ? Infinity : THREE.MathUtils.clamp(r * 60, 25, 90);
    const e = { im, base, spheres, far, shown: null, idx: new Int32Array(n) };
    if (o.attrs) e.attrs = o.attrs;
    if (o.lod) { e.lod = o.lod; e.idx1 = new Int32Array(n); e.shown1 = null; }
    this.list.push(e);
  }

  /** Write the visible instances idx[0..n) of e into im (matrices and per-instance attributes). */
  static fill(im, base, idx, n, attrs) {
    const arr = im.instanceMatrix.array;
    for (let k = 0; k < n; k++) arr.set(base.subarray(idx[k] * 16, idx[k] * 16 + 16), k * 16);
    im.count = n;
    im.visible = n > 0; // an empty instanced draw still costs a draw call
    im.instanceMatrix.clearUpdateRanges();
    im.instanceMatrix.addUpdateRange(0, Math.max(16, n * 16));
    im.instanceMatrix.needsUpdate = true;
    for (const a of attrs || []) {
      const K = a.k, A = a.attr.array;
      for (let k = 0; k < n; k++) A.set(a.base.subarray(idx[k] * K, idx[k] * K + K), k * K);
      a.attr.clearUpdateRanges();
      a.attr.addUpdateRange(0, Math.max(K, n * K));
      a.attr.needsUpdate = true;
    }
  }
  static same(prev, idx, n) {
    if (!prev || prev.length !== n) return false;
    for (let k = 0; k < n; k++) if (prev[k] !== idx[k]) return false;
    return true;
  }

  update(camera, viewScale = 1) {
    _pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _f.setFromProjectionMatrix(_pm);
    camera.getWorldPosition(_cam);
    for (const e of this.list) {
      const im = e.im;
      let vis = true;
      for (let a = im.parent; vis && a; a = a.parent) vis = a.visible; // (a zone hidden by Town.updateZones)
      if (!vis) continue;
      const far = e.far * viewScale, idx = e.idx;
      let n = 0;
      if (e.lod) { // near ones in full detail, the rest in the twin
        const L = e.lod, idx1 = e.idx1, bias = L.bias;
        let n1 = 0;
        for (let i = 0; i < e.spheres.length; i++) {
          const s = e.spheres[i], d = _cam.distanceTo(s.center);
          if (d - s.radius > far || !_f.intersectsSphere(s)) continue;
          if (d < L.dist * (bias ? bias[i] : 1)) idx[n++] = i; else idx1[n1++] = i;
        }
        const dirty = e.shown === null; // (an instance moved: PropPhysics.writeBase)
        if (dirty || !InstanceCuller.same(e.shown, idx, n)) { e.shown = idx.slice(0, n); InstanceCuller.fill(im, e.base, idx, n, e.attrs); }
        if (dirty || !InstanceCuller.same(e.shown1, idx1, n1)) { e.shown1 = idx1.slice(0, n1); InstanceCuller.fill(L.im, e.base, idx1, n1, L.attrs); }
        continue;
      }
      for (let i = 0; i < e.spheres.length; i++) {
        const s = e.spheres[i];
        if (_cam.distanceTo(s.center) - s.radius > far || !_f.intersectsSphere(s)) continue;
        idx[n++] = i;
      }
      // unchanged since last frame?
      const prev = e.shown;
      if (prev && prev.length === n) {
        let same = true;
        for (let k = 0; k < n; k++) if (prev[k] !== idx[k]) { same = false; break; }
        if (same) continue;
      }
      e.shown = idx.slice(0, n);
      InstanceCuller.fill(im, e.base, idx, n, e.attrs);
    }
  }
}
