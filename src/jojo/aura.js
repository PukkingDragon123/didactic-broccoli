// A Stand's aura as a flame mantle BEHIND the figure (src/jojo/panel.js aura()): the figure's silhouette is read from
// a few hundred of its surface points (skinned, as posed) projected to the screen, row by row, filled flat and inked, with the hand-set
// flame tongues (panel.js FLAME) licking up its edges and over the head. It is painted on its own small art grid
// (about 128 art px to the figure's height, so it scales with the figure on screen, near or far) into a canvas, and
// shown on a camera-facing plane set just behind the figure in its own scene: the figure (and anything in front of
// it) hides the middle, so the flames frame the silhouette instead of floating round it as a ring.
//   const m = new AuraMantle(flame, FW, FH);  m.draw(it, W, H, camera)  (every frame)  m.dispose()
import * as THREE from 'three';

const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _b = new THREE.Box3(), _m = new THREE.Matrix4();
const ART = 128; // art px to the figure's height (a tongue is about a sixth of it: a slim outline, not a wreath)
const NB = 24;  // silhouette rows

function objOf(T) { return T?.root?.isObject3D ? T.root : T?.h?.root?.isObject3D ? T.h.root : T?.human?.root?.isObject3D ? T.human.root : T?.isObject3D ? T : null; }
function sceneOf(o) { while (o?.parent) o = o.parent; return o?.isScene ? o : null; }

export class AuraMantle {
  constructor(flame, FW, FH) {
    this.flame = flame; this.FW = FW; this.FH = FH;
    this.c = null; this.g = null; this.tex = null; this.mesh = null; this.samp = null; this.obj = null;
  }

  /** The figure on screen (device px): a few hundred of its surface points (skinned meshes posed as drawn last
   *  frame), and its depth along the view. */
  points(cam, W, H) {
    const obj = this.obj;
    if (!this.samp) {
      const meshes = [];
      obj.traverse((o) => { if (o.isMesh && o.geometry?.attributes?.position && !o.isInstancedMesh) meshes.push(o); });
      const total = meshes.reduce((n, m) => n + m.geometry.attributes.position.count, 0);
      const stride = Math.max(1, Math.floor(total / 420));
      this.samp = meshes.map((m) => { const idx = [], n = m.geometry.attributes.position.count; for (let i = (m.id * 7) % stride; i < n; i += stride) idx.push(i); return [m, idx]; });
    }
    const pts = [];
    cam.updateMatrixWorld();
    obj.updateWorldMatrix(true, true);
    let dsum = 0, n = 0, behind = 0;
    for (const [m, idx] of this.samp) {
      if (!m.visible) continue;
      let vis = true;
      for (let o = m.parent; o && o !== obj.parent; o = o.parent) if (!o.visible) { vis = false; break; }
      if (!vis) continue;
      for (const i of idx) {
        m.getVertexPosition(i, _v);
        _v.applyMatrix4(m.matrixWorld).applyMatrix4(cam.matrixWorldInverse);
        if (_v.z > -0.05) { behind++; continue; }
        dsum += -_v.z; n++;
        _v.applyMatrix4(cam.projectionMatrix);
        pts.push([(_v.x * 0.5 + 0.5) * W, (0.5 - _v.y * 0.5) * H]);
      }
    }
    // (a figure partly behind the camera has lost part of its outline: no mantle rather than a wrong one)
    if (behind > (n + behind) * 0.2) return null;
    if (n < 8) {
      _b.setFromObject(obj, false);
      if (_b.isEmpty()) return null;
      for (let i = 0; i < 8; i++) {
        _v.set(i & 1 ? _b.max.x : _b.min.x, i & 2 ? _b.max.y : _b.min.y, i & 4 ? _b.max.z : _b.min.z).applyMatrix4(cam.matrixWorldInverse);
        if (_v.z > -0.05) continue;
        dsum += -_v.z; n++;
        _v.applyMatrix4(cam.projectionMatrix);
        pts.push([(_v.x * 0.5 + 0.5) * W, (0.5 - _v.y * 0.5) * H]);
      }
    }
    return n >= 2 ? { pts, depth: dsum / n, surf: pts.length >= 8 } : null;
  }

  draw(it, W, H, cam) {
    const obj = this.obj = this.obj || objOf(it.target);
    if (!obj || !cam || !obj.visible) return this.hide();
    const scene = sceneOf(obj);
    if (!scene) return this.hide();
    const P = this.points(cam, W, H);
    if (!P) return this.hide();
    let y0 = 1e9, y1 = -1e9, x0 = 1e9, x1 = -1e9;
    for (const [x, y] of P.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const figH = y1 - y0;
    if (figH < 12 || x1 < -W * 0.5 || x0 > W * 1.5) return this.hide();
    // (a figure filling the screen, or mostly off its edge, would show the mantle as a slab down the frame: none then)
    if (figH > H * 1.25 || x0 < -W * 0.25 || x1 > W * 1.25 || y0 < -H * 0.35) return this.hide();
    const p = figH / ART; // screen px per art px
    const FW = this.FW, FH = this.FH;
    const pad = 2; // (art px round the surface)
    // the silhouette, row by row (art px, from the figure's box left / top)
    const L = new Array(NB).fill(1e9), R = new Array(NB).fill(-1e9);
    const bh = ART / NB;
    for (const [x, y] of P.pts) {
      const ax = (x - x0) / p, ay = (y - y0) / p, j = Math.min(NB - 1, Math.floor(ay / bh));
      if (j >= 0 && j < NB) { L[j] = Math.min(L[j], ax); R[j] = Math.max(R[j], ax); }
    }
    // rows with no point take their neighbour's; then the outline is widened over its neighbours (it stays
    // behind the body, never cuts into it)
    for (let k = 0; k < NB; k++) if (L[k] > R[k]) { const q = k > 0 && L[k - 1] <= R[k - 1] ? k - 1 : k + 1 < NB ? k + 1 : k; L[k] = L[q]; R[k] = R[q]; }
    for (let k = 0; k < NB; k++) if (L[k] > R[k]) { L[k] = 0; R[k] = (x1 - x0) / p; }
    const Lw = L.map((v, k) => Math.min(v, L[Math.max(0, k - 1)], L[Math.min(NB - 1, k + 1)]) - pad);
    const Rw = R.map((v, k) => Math.max(v, R[Math.max(0, k - 1)], R[Math.min(NB - 1, k + 1)]) + pad);
    // the canvas: the silhouette plus a tongue's height above and a tongue's width each side
    const mL = Math.floor(Math.min(...Lw)) - FW - 2, mR = Math.ceil(Math.max(...Rw)) + FW + 2;
    const mT = -FH - 4, mB = ART + 3;
    const cw = mR - mL, ch = mB - mT;
    const CW = Math.ceil(cw / 32) * 32, CH = Math.ceil(ch / 32) * 32;
    if (!this.c || this.c.width !== CW || this.c.height !== CH) this.alloc(CW, CH, scene);
    if (this.mesh.parent !== scene) scene.add(this.mesh);
    const g = this.g;
    g.clearRect(0, 0, CW, CH);
    // in and out in three steps: the tongues rise from behind the body, then sink back
    const left = it.dur - it.t, grow = it.t < 0.15 ? Math.floor(it.t / 0.05) + 1 : left < 0.15 ? Math.max(0, Math.floor(left / 0.05)) : 3;
    if (grow > 0) {
      const sink = Math.round((3 - grow) * FH / 3);
      const ox = -mL, oy = -mT;
      const step = Math.floor(it.t * 12);
      const tongue = (bx, by, i) => {
        const f = (step + i * 5) % 6, lift = ((step + i * 3) % 3);
        g.drawImage(this.flame(f, it.pal), Math.round(ox + bx - FW / 2), Math.round(oy + by - FH + 3 - lift + sink));
      };
      // up both sides (leaning off the body a little), then over the head
      let i = 0;
      for (let k = NB - 1; k >= 0; k -= 2) {
        const yb = (k + 1) * bh + (k % 4 === 1 ? 2 : 0);
        tongue(Lw[k] + 1 - (k % 3 === 0 ? 2 : 0), yb, i++);
        tongue(Rw[k] - 1 + (k % 3 === 1 ? 2 : 0), yb, i++);
      }
      const tl = Lw[0] + 2, tr = Rw[0] - 2, nt = Math.max(2, Math.ceil((tr - tl) / (FW * 0.7)));
      for (let t = 0; t <= nt; t++) tongue(tl + (tr - tl) * t / nt, 4 + (t % 2 ? 2 : 0), i++);
      // the mantle itself: a slim band round the silhouette in the outer flame colour, inked on its outer edge (it
      // covers the tongues' roots, so they read as one flame rising off the figure). Only a band: its inner edge
      // tucks a couple of art px behind the body, the gaps (arm and torso, between the legs) stay open, and a
      // see-through figure (a Stand fading in) never shows a filled slab behind it.
      const col = it.pal, y00 = Math.max(0, sink);
      const span = (s, e, y, out) => {
        if (e <= s) return;
        g.fillStyle = col[0]; g.fillRect(ox + s - (out <= 0 ? 1 : 0), oy + y, e - s + (out === 0 ? 2 : 1), 1);
        if (y <= y00) return;
        // (a lit inner lip a texel in from the ink, the outer flame colour across the rest)
        g.fillStyle = col[2]; g.fillRect(ox + s, oy + y, e - s, 1);
        if (y > y00 + 2) {
          const s2 = out <= 0 ? s + 2 : s, e2 = out >= 0 ? e - 2 : e;
          if (e2 > s2) { g.fillStyle = col[1]; g.fillRect(ox + s2, oy + y, e2 - s2, 1); }
        }
      };
      for (let y = y00; y < ART + 2; y++) {
        const k = Math.min(NB - 1, Math.floor(y / bh)), a = Math.round(Lw[k]), b = Math.round(Rw[k]);
        const la = Math.max(a + 4, Math.round(L[k]) + 2), rb = Math.min(b - 4, Math.round(R[k]) - 2);
        // (over the head, and a row too narrow for two bands: one span; a wide row whose silhouette came out narrow
        // keeps two slim bands, never a filled slab)
        if (y < 3 || (la >= rb && b - a <= 12)) span(a, b, y, 0);
        else if (la >= rb) { span(a, a + 4, y, -1); span(b - 4, b, y, 1); }
        else { span(a, la, y, -1); span(rb, b, y, 1); }
      }
    }
    this.tex.needsUpdate = true;
    this.tex.repeat.set(cw / CW, ch / CH); this.tex.offset.set(0, 1 - ch / CH);
    // the plane: the canvas' screen rect, set just behind the figure (so the figure stands in front of it)
    const D = P.depth + 0.45;
    const sx0 = x0 + mL * p, sy0 = y0 + mT * p, sw = cw * p, sh = ch * p;
    // (back through the camera's own projection, so an off-centre lens, like the salon's, lands it right too)
    const zN = _v.set(0, 0, -D).applyMatrix4(cam.projectionMatrix).z;
    _m.copy(cam.projectionMatrix).invert();
    _a.set(sx0 / W * 2 - 1, 1 - sy0 / H * 2, zN).applyMatrix4(_m);
    _c.set((sx0 + sw) / W * 2 - 1, 1 - (sy0 + sh) / H * 2, zN).applyMatrix4(_m);
    this.mesh.position.copy(_v.addVectors(_a, _c).multiplyScalar(0.5).applyMatrix4(cam.matrixWorld));
    this.mesh.quaternion.copy(cam.getWorldQuaternion(_q));
    this.mesh.scale.set(Math.abs(_c.x - _a.x), Math.abs(_a.y - _c.y), 1);
    this.mesh.updateMatrixWorld(true);
    this.mesh.visible = true;
  }

  alloc(CW, CH, scene) {
    this.tex?.dispose();
    const c = this.c = document.createElement('canvas'); c.width = CW; c.height = CH;
    this.g = c.getContext('2d'); this.g.imageSmoothingEnabled = false;
    const t = this.tex = new THREE.CanvasTexture(c);
    t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
    if (!this.mesh) {
      // (a hard cut-out that writes depth: the camera's focus and the post passes treat it as the solid thing it is)
      const m = new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5, toneMapped: false, fog: false, side: THREE.DoubleSide });
      this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
      this.mesh.name = 'jj-aura'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
      this.mesh.raycast = () => {}; // (never in the way of the crosshair)
      scene.add(this.mesh);
    } else { this.mesh.material.map = t; this.mesh.material.needsUpdate = true; }
  }

  hide() { if (this.mesh) this.mesh.visible = false; }

  dispose() {
    if (this.mesh) { this.mesh.parent?.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
    this.tex?.dispose();
    this.mesh = null; this.tex = null; this.c = null;
  }
}
