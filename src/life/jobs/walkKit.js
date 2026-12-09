// What the dog walks share (Pochi's, src/life/jobs/dog.js; Iggy's, src/life/jobs/iggy.js): a dog with a rig on the
// lane (src/animals/dog.js) that barks, a leash (a little verlet rope drawn as a smooth tube), keeping a dog out of
// walls, and the business on the ground with its poop bag: click it with the bags in hand to scoop it (optionally with
// the first-person scoop: crouch, hand in the bag, grab, turn it inside out, tie it off; src/plugins/sidejobs.js).
//   new WalkDog(game, kind)   new Leash(game, { kind: 'nylon' | 'leather', length })   collideDog(game, p)   dropPoop(game, at, o)
//   planPath(game, from, to) -> [[x, z], ...] round the collision boxes (legs that start wherever the dog is)
import * as THREE from 'three';
import { Dog } from '../../animals/dog.js';
import { propMesh } from '../../world/props.js';
import { audio } from '../../core/audio.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const NSEG = 12, TUBE_R = 0.0055, TUBE_S = 6;
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _up = new THREE.Vector3(0, 0, 1), _upY = new THREE.Vector3(0, 1, 0);
const _t0 = new THREE.Vector3(), _nx = new THREE.Vector3(), _ny = new THREE.Vector3();

/** A dog with a rig: walk / trot, tail wag, sniffing, sitting, squatting, barking (the jaw opens). */
export class WalkDog extends Dog {
  constructor(game, kind = 'pochi') {
    super(kind);
    this.game = game;
    this.pant = 1;
    game.scene.add(this.root);
  }

  bark(pitch = 1, vol = 0.9) {
    this.barkT = 0.35;
    audio.play('bark', { pos: this.nose(_v), vol, pitch });
    this.game.effects.mark({ pos: this.nose(_v2).add(V(0, 0.12, 0)), sprite: 'bang', size: 0.05, life: 0.6 });
  }

  update(dt) {
    this.root.rotation.y = this.heading;
    super.update(dt);
  }
}

// The leads' pixel-painted strips (art/lowpix/world/made/leash_paint.py): u round the tube, v down the lead, one
// 128 px strip per 27.7 cm (~460 px/m). nylon: Pochi's red braided rope; leather: Iggy's rolled, stitched lead.
const LEASH_TEX = { nylon: { rough: 0.72 }, leather: { rough: 0.5 } }, TEX_LEN = 0.277;
function leashMap(kind) {
  const L = LEASH_TEX[kind] ?? LEASH_TEX.nylon;
  if (!L.map) {
    const t = L.map = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}img/tex/leash_${kind in LEASH_TEX ? kind : 'nylon'}.png`);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter;
  }
  return L;
}

/** The leash: verlet points from your hand to the collar, drawn as a round lead (a tube rebuilt in place). */
export class Leash {
  constructor(game, { kind = 'nylon', length = 2.3 } = {}) {
    this.game = game;
    this.len = length;
    this.p = Array.from({ length: NSEG + 1 }, () => ({ x: 0, y: 0, z: 0, ox: 0, oy: 0, oz: 0 }));
    // S + 1 vertices a ring (the first one repeated at u = 1, so the strip wraps once round without a reversed face)
    const g = new THREE.BufferGeometry(), S = TUBE_S, S1 = S + 1, rings = NSEG * 3 + 1, idx = [];
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(rings * S1 * 3), 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(rings * S1 * 3), 3));
    const uv = new Float32Array(rings * S1 * 2);
    for (let i = 0; i < rings; i++) for (let k = 0; k < S1; k++) { const j = (i * S1 + k) * 2; uv[j] = k / S; uv[j + 1] = (i / (rings - 1)) * length / TEX_LEN; }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    for (let i = 0; i < rings - 1; i++) for (let k = 0; k < S; k++) { const a = i * S1 + k, b2 = a + 1; idx.push(a, b2, a + S1, b2, b2 + S1, a + S1); }
    g.setIndex(idx);
    this.curve = new THREE.CatmullRomCurve3(Array.from({ length: NSEG + 1 }, () => new THREE.Vector3()));
    const L = leashMap(kind);
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: L.map, roughness: L.rough }));
    this.mesh.frustumCulled = false; this.rings = rings;
    this.mesh.castShadow = true;
    game.scene.add(this.mesh);
    this.init = false;
  }

  /** a: the hand end, b: the collar end. */
  update(dt, a, b) {
    const P = this.p, n = P.length, seg = this.len / NSEG;
    if (!this.init) { this.init = true; for (let i = 0; i < n; i++) { const t = i / (n - 1); const q = P[i]; q.x = q.ox = a.x + (b.x - a.x) * t; q.y = q.oy = a.y + (b.y - a.y) * t; q.z = q.oz = a.z + (b.z - a.z) * t; } }
    const g = 9.8 * dt * dt;
    for (let i = 1; i < n - 1; i++) {
      const q = P[i], vx = (q.x - q.ox) * 0.96, vy = (q.y - q.oy) * 0.96, vz = (q.z - q.oz) * 0.96;
      q.ox = q.x; q.oy = q.y; q.oz = q.z;
      q.x += vx; q.y += vy - g; q.z += vz;
    }
    for (let it = 0; it < 6; it++) {
      P[0].x = a.x; P[0].y = a.y; P[0].z = a.z;
      P[n - 1].x = b.x; P[n - 1].y = b.y; P[n - 1].z = b.z;
      for (let i = 0; i < n - 1; i++) {
        const q = P[i], r = P[i + 1];
        const dx = r.x - q.x, dy = r.y - q.y, dz = r.z - q.z, d = Math.hypot(dx, dy, dz) || 1e-6;
        if (d <= seg) continue;
        const c = (d - seg) / d * 0.5;
        const wq = i === 0 ? 0 : 1, wr = i + 1 === n - 1 ? 0 : 1, s = wq + wr || 1;
        q.x += dx * c * 2 * wq / s; q.y += dy * c * 2 * wq / s; q.z += dz * c * 2 * wq / s;
        r.x -= dx * c * 2 * wr / s; r.y -= dy * c * 2 * wr / s; r.z -= dz * c * 2 * wr / s;
      }
      for (let i = 1; i < n - 1; i++) if (P[i].y < 0.012) P[i].y = 0.012;
    }
    const C = this.curve, pos = this.mesh.geometry.attributes.position, nrm = this.mesh.geometry.attributes.normal;
    for (let i = 0; i < n; i++) C.points[i].set(P[i].x, P[i].y, P[i].z);
    for (let i = 0; i < this.rings; i++) {
      const u = i / (this.rings - 1);
      C.getPoint(u, _v); C.getTangent(u, _t0);
      _nx.crossVectors(Math.abs(_t0.y) > 0.95 ? _up : _upY, _t0).normalize(); _ny.crossVectors(_t0, _nx);
      for (let k = 0; k <= TUBE_S; k++) {
        const a2 = (k / TUBE_S) * Math.PI * 2, cx = Math.cos(a2), sy = Math.sin(a2), j = i * (TUBE_S + 1) + k;
        _v2.copy(_nx).multiplyScalar(cx).addScaledVector(_ny, sy);
        nrm.setXYZ(j, _v2.x, _v2.y, _v2.z);
        pos.setXYZ(j, _v.x + _v2.x * TUBE_R, _v.y + _v2.y * TUBE_R, _v.z + _v2.z * TUBE_R);
      }
    }
    pos.needsUpdate = true; nrm.needsUpdate = true;
    this.mesh.geometry.computeBoundingSphere();
  }

  dispose() { this.mesh.parent?.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); } // the shared map stays
}

/** Keep a dog (or anything round, radius r) out of walls (the player's collision boxes). */
export function collideDog(game, p, r = 0.18) {
  for (const o of game.player.obstacles) {
    if (!o.enabled) continue;
    const cx = Math.max(o.minX, Math.min(p.x, o.maxX)), cz = Math.max(o.minZ, Math.min(p.z, o.maxZ));
    const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x += dx / d * (r - d); p.z += dz / d * (r - d); continue; }
    // inside (dragged in): out by the nearest side
    const l = p.x - o.minX, rr = o.maxX - p.x, b = p.z - o.minZ, f = o.maxZ - p.z, m = Math.min(l, rr, b, f);
    if (m === l) p.x = o.minX - r; else if (m === rr) p.x = o.maxX + r; else if (m === b) p.z = o.minZ - r; else p.z = o.maxZ + r;
  }
}

/**
 * A dog's way from `a` to `b` ([x, z]) round the player's collision boxes: grid A* (cells of `cell` m) inside the box
 * round a and b grown by `pad`, pulled straight where the line is clear. Returns the waypoints after `a` (ending at b),
 * or null when there's no way (or the area is too big to plan in one go). Run once per leg, not per frame.
 */
export function planPath(game, a, b, { r = 0.22, pad = 3, cell = 0.1 } = {}) {
  const x0 = Math.min(a[0], b[0]) - pad, z0 = Math.min(a[1], b[1]) - pad;
  const nx = Math.ceil((Math.max(a[0], b[0]) + pad - x0) / cell), nz = Math.ceil((Math.max(a[1], b[1]) + pad - z0) / cell);
  if (nx * nz > 160000) return null;
  const O = game.player.obstacles.filter((o) => o.enabled && o.maxX > x0 - r && o.minX < x0 + nx * cell + r && o.maxZ > z0 - r && o.minZ < z0 + nz * cell + r);
  const hit = (x, z, rr) => { for (const o of O) if (x > o.minX - rr && x < o.maxX + rr && z > o.minZ - rr && z < o.maxZ + rr) return true; return false; };
  const N = nx * nz, blocked = new Uint8Array(N);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) blocked[j * nx + i] = hit(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell, r) ? 1 : 0;
  const idx = (p) => Math.min(nz - 1, Math.max(0, Math.floor((p[1] - z0) / cell))) * nx + Math.min(nx - 1, Math.max(0, Math.floor((p[0] - x0) / cell)));
  const start = idx(a), goal = idx(b), gi = goal % nx, gj = (goal / nx) | 0;
  const gs = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N);
  // a binary heap of [f, cell]
  const heap = [];
  const push = (f, k) => { heap.push([f, k]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, rr = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (rr < heap.length && heap[rr][0] < heap[m][0]) m = rr; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  gs[start] = 0; push(0, start);
  while (heap.length) {
    const [, k] = pop();
    if (k === goal) break;
    if (done[k]) continue;
    done[k] = 1;
    const ki = k % nx, kj = (k / nx) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = ki + di, nj = kj + dj;
      if (ni < 0 || nj < 0 || ni >= nx || nj >= nz) continue;
      const n = nj * nx + ni;
      if (blocked[n] && n !== goal) continue;
      if (di && dj && (blocked[kj * nx + ni] || blocked[nj * nx + ki])) continue;
      const g2 = gs[k] + (di && dj ? 1.4142 : 1);
      if (g2 < gs[n]) { gs[n] = g2; from[n] = k; push(g2 + Math.hypot(ni - gi, nj - gj), n); }
    }
  }
  if (goal !== start && from[goal] < 0) return null;
  const cells = [];
  for (let k = goal; k !== start && k >= 0; k = from[k]) cells.push([x0 + ((k % nx) + 0.5) * cell, z0 + (((k / nx) | 0) + 0.5) * cell]);
  cells.reverse();
  cells[cells.length - 1] = [b[0], b[1]];
  // pull it straight: from each point, jump to the furthest one in clear view
  const clear = (p, q) => { const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.05); for (let k = 1; k < n; k++) if (hit(p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n, r * 0.85)) return false; return true; };
  const out = [];
  let p = a, i = 0;
  while (i < cells.length) {
    let j = cells.length - 1;
    while (j > i && !clear(p, cells[j])) j--;
    out.push(cells[j]); p = cells[j]; i = j + 1;
  }
  return out;
}

/**
 * The dog's business at world point `at` (on the ground), clickable with the poop bags in hand.
 * o: { name (whose), onScoop(), anim (play the first-person scoop: game.fp.scoop, if there) } -> the mesh
 */
export function dropPoop(game, at, o = {}) {
  const g = game;
  const m = propMesh('dog_poop', { fallbackSize: [0.08, 0.06, 0.08], fallbackColor: 0x6a4422 });
  m.position.set(at.x, 0.003, at.z);
  g.scene.add(m);
  audio.play('plop', { pos: at, vol: 0.7 });
  g.effects.puff({ pos: V(at.x, 0.1, at.z), count: 3, color: 0x8a9a6a, size: 0.03, speed: 0.1, up: 0.15 });
  let busy = false;
  const done = () => {
    g.held.giveTool('poop_bag_full', { job: o.job || 'dog' });
    audio.play('bagRustle', { vol: 0.8 });
    o.onScoop?.();
  };
  g.interaction.add(m, {
    reach: 2.4,
    hint: () => (busy ? null : g.held.holding('poop_bags') ? { key: 'LMB', text: 'Scoop it up', sub: 'Hand in the bag, grab, turn it inside out' } : { key: '', text: `${o.name || 'Pochi'}'s business`, sub: 'Hold the poop bags' }),
    use: () => {
      if (busy || !g.held.holding('poop_bags')) return false;
      g.interaction.remove(m);
      if (o.anim && g.fp?.scoop) {
        busy = true;
        // the bags stay in the hand (one is torn off the roll); the full bag replaces them once it's tied
        g.fp.scoop(m, () => { m.parent?.remove(m); const i = g.held.find('poop_bags'); if (i >= 0) g.held.consume(i); done(); });
        return false;
      }
      m.parent?.remove(m);
      g.held.consume();
      done();
      return false;
    },
  });
  return m;
}
