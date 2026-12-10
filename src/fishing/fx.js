// Fishing's own pixel effects (src/plugins/fishing.js): rings spreading on the water where the float lands, bobs and
// goes under, and the bread crumbs you sprinkle for your fish. The rings lie flat on the water (a screen-facing sprite
// can't), so they are their own little meshes: one hand-pixelled frame strip (nearest filtering, opaque-or-cut texels,
// stepped frames, the late frames breaking up in an ordered-dither dissolve), never a soft gradient or a glow.
//   const R = new Ripples(scene); R.spawn(pos, { size, dur }); R.update(dt);
//   crumbs(game, at, { water, floor, n, onLand })   a pinch of crumbs: pixel 'dot' sprites that float, then sink
import * as THREE from 'three';

const FW = 32, NF = 7;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** The frame strip: a ring that widens, thins out and breaks up; a darker trough just inside the bright crest. */
function strip() {
  const W = FW * NF, d = new Uint8Array(W * FW * 4);
  const put = (f, x, y, c) => { if (x < 0 || y < 0 || x >= FW || y >= FW) return; const o = (y * W + f * FW + x) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; };
  const crest = [214, 226, 220], crest2 = [172, 190, 184], trough = [70, 92, 88];
  for (let f = 0; f < NF; f++) {
    const r = 3 + f * 2, keep = 1 - Math.max(0, f - 3) / 4; // (from the fifth frame on, fewer and fewer texels survive)
    for (let y = 0; y < FW; y++) for (let x = 0; x < FW; x++) {
      const dx = x + 0.5 - FW / 2, dy = y + 0.5 - FW / 2, rr = Math.hypot(dx, dy);
      if (BAYER[(y % 4) * 4 + (x % 4)] / 16 >= keep) continue;
      if (Math.abs(rr - r) < 0.62) put(f, x, y, f < 3 ? crest : crest2);
      else if (f < 5 && Math.abs(rr - (r - 1.3)) < 0.5) put(f, x, y, trough);
      else if (f >= 1 && f < 4 && Math.abs(rr - (r - 3.4)) < 0.45 && (x + y) % 2 === 0) put(f, x, y, crest2); // (a second, fainter ring behind)
    }
  }
  const t = new THREE.DataTexture(d, W, FW, THREE.RGBAFormat);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
}

let TEX = null;
export class Ripples {
  constructor(parent) {
    TEX ||= strip();
    this.mat = new THREE.MeshBasicMaterial({ map: TEX, transparent: true, alphaTest: 0.5, depthWrite: false, fog: true });
    this.root = new THREE.Group(); this.root.name = 'fishing-ripples';
    parent.add(this.root);
    this.list = [];
  }
  /** A ring on the water at pos (its y is the water level): size (m across at its widest), dur (s), delay (s). */
  spawn(pos, { size = 0.5, dur = 0.9, delay = 0 } = {}) {
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, this.mat);
    m.position.copy(pos).setY(pos.y + 0.004);
    m.scale.setScalar(size * (FW / (3 + (NF - 1) * 2 + 1)) / 2);
    m.renderOrder = 3; m.userData.noRim = true; m.visible = false;
    m.frustumCulled = false;
    this.root.add(m);
    this.list.push({ m, t: -delay, dur });
    return m;
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const r = this.list[i];
      r.t += dt;
      if (r.t < 0) continue;
      if (r.t >= r.dur) { r.m.removeFromParent(); r.m.geometry.dispose(); this.list.splice(i, 1); continue; }
      const f = Math.min(NF - 1, Math.floor((r.t / r.dur) * NF)), uv = r.m.geometry.attributes.uv;
      if (r.f !== f) {
        r.f = f;
        const u0 = f / NF, u1 = (f + 1) / NF;
        // (PlaneGeometry's corners: 0 top-left, 1 top-right, 2 bottom-left, 3 bottom-right)
        uv.setXY(0, u0, 1); uv.setXY(1, u1, 1); uv.setXY(2, u0, 0); uv.setXY(3, u1, 0);
        uv.needsUpdate = true;
      }
      r.m.visible = true;
    }
  }
  clear() { for (const r of this.list) { r.m.removeFromParent(); r.m.geometry.dispose(); } this.list.length = 0; }
}

const BREAD = [0xe2c07e, 0xd0a460, 0xc28c48, 0xf0d8a0];
const rnd = (a, b) => a + Math.random() * (b - a);
/**
 * A pinch of crumbs dropped over the water at `at` (world): they fall, float a moment, soak and sink slowly, drifting,
 * and lie on the floor a while. water / floor: world heights. Pixel 'dot' sprites in bread colours.
 */
export function crumbs(g, at, { water, floor, n = 16, spread = 0.07, onLand = null } = {}) {
  const fx = g.effects;
  if (!fx?.emit) return;
  for (let i = 0; i < n; i++) {
    const x0 = at.x + rnd(-spread, spread), z0 = at.z + rnd(-spread, spread), y0 = at.y + rnd(0, 0.03);
    const float = rnd(0.6, 2.2), sink = rnd(0.018, 0.04), sway = rnd(0, 6.28), vx = rnd(-0.02, 0.02), vz = rnd(-0.02, 0.02);
    let landed = false;
    fx.emit({
      sprite: 'dot', x: x0, y: y0, z: z0, color: BREAD[i % BREAD.length], life: 9 + rnd(0, 3), size: rnd(0.008, 0.013), fade: 0.12,
      data: { vy: -rnd(0.2, 0.6), t: 0 },
      update: (p, dt) => {
        const D = p.data;
        if (!landed) {
          // dropped from your fingers: a short fall to the surface
          D.vy -= 9.8 * dt; p.y += D.vy * dt;
          if (p.y <= water) { p.y = water; landed = true; D.t = 0; if (i === 0) onLand?.(); }
          return;
        }
        D.t += dt;
        p.x += (vx + Math.sin(D.t * 1.7 + sway) * 0.006) * dt; p.z += vz * dt;
        if (D.t > float) p.y = Math.max(floor, p.y - sink * dt * Math.min(1, (D.t - float) * 2));
      },
    });
  }
}
