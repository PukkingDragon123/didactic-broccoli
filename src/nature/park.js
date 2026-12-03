// The children's park, the villa's front garden and the vacant lot in the nature kit (src/world/Park.js calls these):
// the park's masa-do keeps its worn paths and play areas, and the quiet edges turn to lawn with the lane's weeds in
// flower (korai-shiba, clover, dandelions, fleabane, speedwell, henbit, violets), fallen leaves and moss gathering in
// the shady corner under the keyaki, ferns at the wall's foot, azalea and boxwood shrubs in the corners and the back
// gardens, tall weeds along the fences. The vacant lot goes to seed: foxtail, silver grass, fleabane over bare earth.
//
//   parkGround(material)          the park's dirt with the lawn / litter / moss mask (src/nature/ground.js)
//   lawnGround(material)          lawn everywhere (the villa's garden, the vacant lot's weeds)
//   dressPark(town, P, mats)      grass fields, shrubs, ferns, fallen leaves; adds colliders only for the shrubs
import * as THREE from 'three';
import { groundMask, natureGround, noise2 } from './ground.js';
import { makeGrass, scatterGrass, FG } from './grass.js';
import { canopyBuilder, buildLeafGeo, leafMaterial, LEAF } from './foliage.js';
import { MeshBuilder } from './bushed/geom.js';
import { swordFern, flats } from './bushed/protos.js';
import { vegMaterial } from './bushed/materials.js';

const sat = (x) => Math.max(0, Math.min(1, x));
/** inside a rect with a ragged, noise-warped edge (soft over `f` metres) */
function rect(x, z, x0, x1, z0, z1, f = 0.35, seed = 0) {
  const n = (noise2(x * 1.7 + seed, z * 1.7 - seed) - 0.5) * 0.7;
  const d = Math.min(x - x0, x1 - x, z - z0, z1 - z);
  return sat((d + n * f * 1.4) / f + 0.5);
}
function disc(x, z, cx, cz, r, f = 0.35, seed = 0) {
  const n = (noise2(x * 1.9 + seed, z * 1.9 + seed) - 0.5) * 0.7;
  return sat((r - Math.hypot(x - cx, z - cz) + n * f * 1.4) / f + 0.5);
}
/** a rotated rect (the worn paths: centre, w, d, ry as Park.js lays them) */
function orect(x, z, cx, cz, w, d, ry, f = 0.3) {
  const c = Math.cos(ry), s = Math.sin(ry), dx = x - cx, dz = z - cz;
  const u = dx * c - dz * s, v = dx * s + dz * c;
  return rect(u, v, -w / 2, w / 2, -d / 2, d / 2, f, cx);
}

// ------------------------------------------------------------------ the park's ground
const WORN = [[14.2, -6.9, 1.1, 3.6, 0.9], [17.3, -9.6, 1.0, 5.2, 0.45], [18.3, -15.6, 1.1, 3.8, 0.05]];
function keepOut(x, z) {
  let k = 0;
  for (const [cx, cz, w, d, r] of WORN) k = Math.max(k, orect(x, z, cx, cz, w + 0.9, d + 0.6, r));
  k = Math.max(k,
    rect(x, z, 13.2, 16.6, -10.8, -7.5, 0.3), // sandbox
    rect(x, z, 18.6, 23.0, -14.9, -9.5, 0.3), // swings
    rect(x, z, 15.2, 17.6, -14.5, -12.1, 0.3), // jungle gym
    rect(x, z, 19.8, 23.5, -17.4, -16.1, 0.3), // horizontal bars
    rect(x, z, 23.6, 24.95, -13.4, -9.2, 0.25), // slide
    rect(x, z, 12.45, 13.6, -13.4, -8.7, 0.25), // in front of the west benches
    rect(x, z, 15.0, 16.8, -16.7, -15.7, 0.25), // in front of the south bench
    disc(x, z, 14.6, -6.8, 0.9), disc(x, z, 21.6, -6.45, 0.8), disc(x, z, 22.35, -9.25, 0.6),
    rect(x, z, 22.6, 26, -9.0, -5.8, 0.2), // the toilet block
    rect(x, z, 17.6, 19.0, -18.0, -16.8, 0.3), // the exit gap
  );
  return k;
}
function lawnAt(x, z) {
  // the park's lawns: the strips along the warehouse, the south fence and the railway wall, the corner by the bars,
  // the planting strip under the north fence, the back gardens behind it
  let l = Math.max(
    rect(x, z, 11.4, 13.7, -17.8, -6.3, 0.45, 1),
    rect(x, z, 11.4, 20.3, -17.8, -16.15, 0.4, 2),
    rect(x, z, 24.2, 25.8, -17.8, -8.9, 0.35, 3),
    rect(x, z, 22.9, 25.8, -17.8, -15.3, 0.4, 4),
    rect(x, z, 16.5, 22.9, -6.85, -5.75, 0.3, 5),
    rect(x, z, 16.6, 26.2, -5.75, -3.1, 0.3, 6) * (0.75 + 0.25 * noise2(x * 0.9, z * 0.9)),
  );
  // threadbare where children cut the corners
  l *= 1 - 0.85 * keepOut(x, z);
  l *= 0.82 + 0.3 * noise2(x * 2.3 + 7, z * 2.3);
  return sat(l);
}
const KEYAKI = [12.75, -15.9];
function parkPaint(x, z) {
  const lawn = lawnAt(x, z);
  // fallen leaves: under the keyaki and blown into the corners and along the fence feet
  const tree = disc(x, z, KEYAKI[0], KEYAKI[1], 2.4, 0.9, 11) * (0.6 + 0.6 * noise2(x * 1.4, z * 1.4 + 3));
  const corners = Math.max(rect(x, z, 11.4, 12.4, -17.8, -16.6, 0.4, 12), rect(x, z, 24.9, 25.8, -17.8, -16.9, 0.4, 13), rect(x, z, 11.4, 11.95, -17.8, -6.2, 0.25, 14) * 0.8);
  const litter = sat(Math.max(tree * 0.85, corners) - 0.15);
  // moss in the damp shade at the warehouse's foot and round the keyaki's roots
  const moss = sat(Math.max(rect(x, z, 11.4, 11.85, -17.8, -7.5, 0.25, 15), disc(x, z, KEYAKI[0], KEYAKI[1], 0.75, 0.3, 16), rect(x, z, 11.4, 12.2, -17.8, -17.0, 0.3, 17)) * (0.5 + 0.7 * noise2(x * 3.1, z * 3.1)));
  // the back gardens' bare patches
  const earth = rect(x, z, 16.6, 26.2, -5.7, -3.2, 0.3, 18) * sat((noise2(x * 0.8 + 4, z * 0.8) - 0.55) * 4);
  return [lawn, litter, moss, earth];
}
let PARK_MASK = null;
const parkMask = () => (PARK_MASK ||= groundMask({ x0: 11.3, z0: -18.2, x1: 26.3, z1: -3.0, ppm: 8, paint: parkPaint }));
export function parkGround(m) { return natureGround(m, parkMask()); }
export function lawnGround(m) { return natureGround(m, null); }

// ------------------------------------------------------------------ dressing
const LAWN_CELLS = [[FG.short, 7], [FG.mid, 2.2], [FG.trefoil, 1.4], [FG.clover, 0.7], [FG.dandelion, 0.45], [FG.speedwell, 0.6], [FG.henbit, 0.4], [FG.sorrel, 0.35], [FG.plantain, 0.35], [FG.fleabane, 0.2], [FG.violet, 0.18], [FG.purse, 0.15]];
const EDGE_CELLS = [[FG.mid, 4], [FG.tall, 1.5], [FG.plantain, 1], [FG.dandelion, 0.8], [FG.foxtail, 0.6], [FG.fleabane, 0.5], [FG.purse, 0.5], [FG.horsetail, 0.4], [FG.clock, 0.3]];
const LOT_CELLS = [[FG.mid, 3], [FG.tall, 2.5], [FG.dry, 1.6], [FG.foxtail, 1.6], [FG.fleabane, 1.1], [FG.susuki, 0.5], [FG.purse, 0.6], [FG.dandelion, 0.5], [FG.clock, 0.4], [FG.horsetail, 0.4], [FG.plantain, 0.6]];

export function dressPark(t, P, mats) {
  const group = new THREE.Group();
  group.name = 'nature-park';
  const pl = t.game.player;
  // ---- grass: the lawns, the weeds along the fences and walls, the villa's garden, the vacant lot
  const items = scatterGrass({
    x0: 11.45, x1: 26.1, z0: -17.75, z1: -3.1, density: 64, seed: 3, cells: LAWN_CELLS, size: [0.2, 0.32],
    at: (x, z) => {
      const l = lawnAt(x, z);
      if (l > 0.35) return l;
      // fence feet, wall feet and posts: taller weeds where the mower never goes
      const edge = Math.max(rect(x, z, 11.45, 11.8, -17.7, -6.0, 0.15), rect(x, z, 11.5, 25.7, -17.7, -17.35, 0.15), rect(x, z, 25.35, 25.7, -17.7, -8.8, 0.15), rect(x, z, 16.6, 22.9, -6.0, -5.75, 0.12));
      return edge > 0.3 && keepOut(x, z) < 0.4 ? { w: edge * 0.7, cell: pickEdge(x, z), size: 0.28 + 0.14 * noise2(x * 5, z * 5) } : 0;
    },
  });
  // under the keyaki: shade grass and leaves, thinner
  for (const it of items) {
    const d = Math.hypot(it.x - KEYAKI[0], it.z - KEYAKI[1]);
    if (d < 2.4 && it.cell === FG.short && noise2(it.x * 4, it.z * 4) > 0.45) it.cell = noise2(it.x * 3 + 5, it.z * 3) > 0.5 ? FG.litter : FG.shade;
    if (d < 0.45) it.size = 0; // (the trunk)
  }
  // the villa's front garden: a kept lawn, edged
  items.push(...scatterGrass({
    x0: 12.3, x1: 20.1, z0: -22.15, z1: -20.15, density: 56, seed: 5, cells: [[FG.short, 8], [FG.trefoil, 1], [FG.clover, 0.4], [FG.violet, 0.2]], size: [0.18, 0.26],
    at: (x, z) => rect(x, z, 12.35, 20.05, -22.15, -20.75, 0.2, 21) * (1 - Math.max(disc(x, z, 15.25, -21.35, 0.4, 0.1), disc(x, z, 17.75, -21.35, 0.4, 0.1), disc(x, z, 12.95, -21.4, 0.3, 0.1), rect(x, z, P.gateX - 0.7, P.gateX + 0.7, -22.3, -20.0, 0.1))),
  }));
  // the vacant lot: run to seed round bare, trodden earth; nothing inside the pipes
  items.push(...scatterGrass({
    x0: 20.4, x1: 25.95, z0: -27.9, z1: -20.1, density: 46, seed: 7, cells: LOT_CELLS, size: [0.3, 0.52],
    at: (x, z) => lotPaint(x, z)[0] * (1 - rect(x, z, 22.2, 24.6, -24.9, -22.5, 0.15)) * (1 - disc(x, z, 21.3, -24.8, 0.5, 0.1)) * (1 - disc(x, z, 25.2, -22.4, 0.45, 0.1)),
  }));
  group.add(makeGrass(items.filter((i) => i.size > 0), { name: 'nature-grass:park' }));

  // ---- shrubs: azaleas in flower and boxwood, in the corners and the back gardens (one mesh)
  const mb = new MeshBuilder();
  const shrub = (x, z, r, h, seed, flower = 0.35, block = true) => {
    const puffs = [];
    const n = 2 + Math.round(r * 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + seed, rr = r * 0.45;
      puffs.push({ x: x + Math.cos(a) * rr, y: h * 0.55, z: z + Math.sin(a) * rr, r: r * 0.62, sy: h / r * 0.62 });
    }
    puffs.push({ x, y: h * 0.7, z, r: r * 0.6, sy: h / r * 0.55 });
    const cells = flower > 0 ? [LEAF.hedge, LEAF.hedge, LEAF.blossom] : [LEAF.hedge];
    canopyBuilder(puffs, { seed, cells: flower > 0.5 ? [LEAF.hedge, LEAF.blossom, LEAF.blossom] : cells, size: 0.3, cover: 2.6, floor: 0.04, height: h, sway: 0.01, core: false, depthDark: 0.5, tint: [0.95, 1, 0.95] }, mb);
    if (block) pl.addObstacle(x - r * 0.8, x + r * 0.8, z - r * 0.8, z + r * 0.8);
  };
  shrub(11.95, -7.55, 0.45, 0.75, 1, 0.6);
  shrub(12.0, -17.05, 0.5, 0.8, 2, 0.3);
  shrub(25.15, -17.0, 0.5, 0.85, 3, 0.6);
  shrub(25.2, -13.75, 0.42, 0.7, 4, 0.3);
  shrub(11.9, -14.15, 0.4, 0.62, 5, 0.6);
  for (const [x, z, r, s] of [[17.6, -4.3, 0.55, 6], [20.2, -3.8, 0.45, 7], [22.9, -4.5, 0.6, 8], [25.1, -3.9, 0.5, 9]]) shrub(x, z, r, 0.9, s, s % 2 ? 0.5 : 0, false);
  const set = leafMaterial('evergreen');
  const shrubs = new THREE.Mesh(buildLeafGeo(mb), set.mat);
  shrubs.customDepthMaterial = set.depth;
  shrubs.castShadow = true; shrubs.receiveShadow = true;
  shrubs.matrixAutoUpdate = false; shrubs.userData.noRim = true; shrubs.name = 'nature-shrubs:park';
  group.add(shrubs);

  // ---- ferns at the warehouse wall's foot and in the keyaki's corner, fallen leaves on the ground (veg atlas)
  const veg = vegMaterial();
  const vb = new MeshBuilder();
  const put = (b, x, z, ry, s = 1) => {
    const m4 = new THREE.Matrix4().makeRotationY(ry).scale(new THREE.Vector3(s, s, s)).setPosition(x, 0, z);
    const p = new THREE.Vector3(), n3 = new THREE.Matrix3().setFromMatrix4(m4), nn = new THREE.Vector3();
    for (let i = 0; i < b.pos.length; i += 3) { p.set(b.pos[i], b.pos[i + 1], b.pos[i + 2]).applyMatrix4(m4); b.pos[i] = p.x; b.pos[i + 1] = p.y; b.pos[i + 2] = p.z; nn.set(b.nrm[i], b.nrm[i + 1], b.nrm[i + 2]).applyMatrix3(n3).normalize(); b.nrm[i] = nn.x; b.nrm[i + 1] = nn.y; b.nrm[i + 2] = nn.z; }
    vb.append(b);
  };
  const ferns = [[11.75, -16.5, 0.8], [11.72, -15.4, 0.65], [12.4, -17.35, 0.75], [11.7, -8.4, 0.6], [25.45, -16.4, 0.6], [11.7, -11.9, 0.5]];
  ferns.forEach(([x, z, s], i) => put(swordFern(40 + i, i % 2 ? 'fern_a' : 'fern_b', 9, 0.7), x, z, i * 1.7, s));
  const leaves = [[12.9, -16.6, 1.3], [11.9, -15.0, 0.8], [13.7, -15.3, 0.9], [11.9, -17.2, 0.6], [25.3, -17.2, 0.6], [24.9, -15.0, 0.9]];
  leaves.forEach(([x, z, sp], i) => put(flats(60 + i, ['litter', 'litter_mixed'], Math.round(sp * 9), [0.22, 0.4], sp, [0.004, 0.01], 0.06, [0.95, 0.92, 0.86], 2), x, z, i * 2.1));
  const vm = new THREE.Mesh(vb.build({ moss: false }), veg.mat);
  vm.customDepthMaterial = veg.depth;
  vm.castShadow = false; vm.receiveShadow = true;
  vm.matrixAutoUpdate = false; vm.userData.noRim = true; vm.name = 'nature-ferns:park';
  group.add(vm);

  t.group.add(group);
  void mats;
  return group;
}
function pickEdge(x, z) {
  const k = noise2(x * 7.3, z * 7.3) * 10.6;
  let acc = 0;
  for (const [c, w] of EDGE_CELLS) if ((acc += w) >= k) return c;
  return FG.mid;
}
/** the vacant lot: weeds everywhere but a trodden path from the rope fence to the pipes, and bare patches */
function lotPaint(x, z) {
  const path = Math.max(orect(x, z, 22.6, -21.4, 0.9, 3.2, 0.5, 0.35), disc(x, z, 23.4, -21.9, 0.9, 0.4, 2));
  const bare = sat((noise2(x * 0.7 + 9, z * 0.7) - 0.6) * 5);
  const weeds = sat(1 - path - bare * 0.8);
  return [weeds, 0, 0, Math.max(path, bare)];
}
let LOT_MASK = null;
export function lotGround(m) { return natureGround(m, (LOT_MASK ||= groundMask({ x0: 20.3, z0: -28.1, x1: 26.1, z1: -19.9, ppm: 8, paint: lotPaint }))); }
