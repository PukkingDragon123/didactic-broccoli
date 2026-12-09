// The riverside in the nature kit (src/world/River.js calls these; its layout, outline and colliders stay its own):
//   riverGround(material, R)            the valley's lawn: Hoot Hollow's lawn over the banks, moss along the
//                                       waterlines and in the shrine's shady back corner, fallen leaves in the grove
//                                       and under the far woods, trodden earth by the floodplain path
//   riverGrass(R, POND, profile, inPond) -> Group   the instanced grass, layered like Hoot Hollow's meadow: thick bank
//                                       grass with tall patches, fleabane, dandelions, clover, foxtail and silver grass;
//                                       tall grass, reeds and cattails on the floodplain and at both waterlines; weeds
//                                       along the levee path and the shrine's kerbs; a shady lawn with ferns round the
//                                       pond, cattails at its shore; the far bank. Plus petals and leaves drifting on
//                                       the river and the pond (src/nature/petals.js)
//   riverWater(), pondWater()           the water materials (src/nature/water.js), flowing / still, mirrored
import { groundMask, natureGround, noise2 } from './ground.js';
import { makeGrass, scatterGrass, clearBare, clearKerb, FG } from './grass.js';
import * as THREE from 'three';
import { natureWater } from './water.js';
import { driftOnWater } from './petals.js';

export { wetBank } from './water.js';

const sat = (x) => Math.max(0, Math.min(1, x));
/** the trodden earth either side of the floodplain's gravel path (the ground's earth layer) */
const trodden = (x, z) => (Math.abs(x - (-55.0)) < 1.25 && Math.abs(x - (-55.0)) > 0.55 ? sat((noise2(x * 3, z * 1.2) - 0.35) * 3) : 0);
/** the levee path's dirt ('rv_dirt', src/world/River.js: planes 3.55 m wide at x -46.78, the valley's whole length):
 *  0 on the lawn, 1 on the dirt, the plants' threshold 0.1 m out on the grass */
const LEVEE = [-46.78 - 1.775, -46.78 + 1.775];
const bareAt = (x, z) => Math.max(sat(0.7 + Math.min(x - LEVEE[0], LEVEE[1] - x) * 4), trodden(x, z));

export function riverGround(m, R) {
  const paint = (x, z) => {
    const n = noise2(x * 0.9, z * 0.9);
    const water = Math.max(sat(1 - Math.abs(x - R.XR) / 1.0), sat(1 - Math.abs(x - R.XR2) / 1.0));
    const moss = sat(Math.max(water * (0.6 + 0.6 * n), (x > -44.8 && x < -37.2 && z > -19.4 && z < -15.6 ? 0.9 : 0) * n * 1.4, x > R.XS - 0.6 && x < R.XS + 0.5 ? 0.5 * n : 0) - 0.15);
    const grove = x > -45.2 && x < -36.6 && z > 13.4 ? 1 : 0;
    const litter = sat(Math.max(grove * (noise2(x * 0.7 + 3, z * 0.7) - 0.35) * 2.2, x < -79 ? (noise2(x * 0.5, z * 0.5 + 7) - 0.3) * 2 : 0));
    return [1, litter, moss, trodden(x, z)];
  };
  return natureGround(m, groundMask({ x0: -130, z0: -50, x1: -36, z1: 70, ppm: 2, paint }));
}

const BANK = [[FG.mid, 4], [FG.tall, 2.6], [FG.short, 1.2], [FG.clover, 0.6], [FG.dandelion, 0.5], [FG.fleabane, 0.7], [FG.foxtail, 0.9], [FG.susuki, 0.35], [FG.henbit, 0.3], [FG.plantain, 0.4], [FG.clock, 0.25], [FG.purse, 0.3], [FG.dayflower, 0.35], [FG.sorrel, 0.3]];
const FLOOD = [[FG.tall, 4], [FG.mid, 2.5], [FG.reed, 1.2], [FG.foxtail, 0.9], [FG.susuki, 0.8], [FG.dry, 0.7], [FG.fleabane, 0.6], [FG.dayflower, 0.4], [FG.horsetail, 0.5], [FG.dandelion, 0.25]];
const GROVE = [[FG.short, 3], [FG.mid, 2], [FG.shade, 2.6], [FG.moss, 1.0], [FG.violet, 0.45], [FG.trefoil, 0.8], [FG.litter, 0.6], [FG.fern, 0.5], [FG.speedwell, 0.3], [FG.dayflower, 0.25], [FG.tall, 0.5]];
const WATERSIDE = [[FG.cattail, 3], [FG.reed, 2.5], [FG.tall, 1.2], [FG.horsetail, 0.5], [FG.susuki, 0.4]];
const EDGE = [[FG.mid, 3], [FG.tall, 2], [FG.foxtail, 1.4], [FG.plantain, 0.9], [FG.dandelion, 0.6], [FG.fleabane, 0.6], [FG.purse, 0.5], [FG.clover, 0.4], [FG.horsetail, 0.3]];
const CRACK = [[FG.short, 3], [FG.plantain, 1.5], [FG.purse, 1], [FG.clover, 0.8], [FG.dandelion, 0.5], [FG.mid, 1]];

export function riverGrass(R, POND, profile, inPond) {
  const Z0 = R.Z0 - 12, Z1 = R.Z1 + 12, items = [];
  const at = (f) => (x, z) => { const w = f(x, z); return w > 0 ? { w, y: profile(x) } : 0; };
  // tall patches drifting through the shorter grass (the meadow's layers)
  const tallK = (x, z) => noise2(x * 0.45 + 3, z * 0.45);
  // the near bank, from the levee path down to the floodplain: thick meadow grass, flowers, foxtails and silver grass
  items.push(...scatterGrass({
    x0: R.XS, x1: R.XDW - 0.05, z0: Z0, z1: Z1, density: 62, seed: 11, cells: BANK, size: [0.3, 0.52],
    at: (x, z) => { const t = tallK(x, z); return { w: 0.88 + 0.12 * noise2(x * 3, z * 3), y: profile(x), size: t > 0.62 ? 0.5 + 0.25 * noise2(x * 6, z * 6) : undefined, cell: t > 0.66 && noise2(x * 5, z * 5) > 0.5 ? FG.tall : undefined }; },
  }));
  // the floodplain, either side of the gravel path (weeds in its edges); reeds and cattails by the water
  items.push(...scatterGrass({
    x0: R.XR + 0.05, x1: R.XS, z0: Z0, z1: Z1, density: 56, seed: 12, cells: FLOOD, size: [0.34, 0.62],
    at: (x, z) => {
      const dp = Math.abs(x + 55.0);
      if (dp < 0.62) return noise2(x * 7, z * 7) > 0.78 ? { w: 0.8, y: R.YK, cell: FG.purse, size: 0.16 } : 0; // (a few in the gravel)
      if (x < R.XR + 0.42) return 0; // (nothing roots on the revetment's coping: the soil starts behind it)
      if (x < R.XR + 1.05) return { w: 0.95, y: R.YK, cell: noise2(x * 4, z * 2) > 0.42 ? FG.cattail : FG.reed, size: 0.62 + 0.3 * noise2(x * 9, z * 9) };
      return { w: 0.92, y: R.YK, size: dp < 0.95 ? 0.26 : undefined }; // (shorter right by the path)
    },
  }));
  // the levee path's bank-side edge: the weeds the mower misses, on the grass beside the dirt (the precinct kerb, the
  // strip and the grove's tall edge grass line its other side)
  items.push(...scatterGrass({ x0: LEVEE[0] - 0.42, x1: LEVEE[0] + 0.02, z0: Z0, z1: Z1, density: 46, seed: 21, cells: EDGE, size: [0.26, 0.5], at: (x, z) => ({ w: 0.55 + 0.45 * noise2(x * 4, z * 1.5), y: profile(x) }) }));
  // the grove round the pond (not in the water, not on the bridge): a shady lawn, ferns and tall grass at its edges,
  // cattails and reeds round the pond's shore
  items.push(...scatterGrass({
    x0: -45.1, x1: R.XK - 0.4, z0: 13.5, z1: R.Z1 - 0.2, density: 72, seed: 13, cells: GROVE, size: [0.24, 0.42],
    at: (x, z) => {
      if (inPond(x, z)) return 0;
      if (x > R.BX0 - 0.4 && x < R.BX1 + 0.4 && Math.abs(z - R.BZ) < R.BW + 0.3) return 0;
      const dPond = x > POND.x0 - 1 && x < POND.x1 + 1 && z > POND.z0 - 1 && z < POND.z1 + 1 ? near(POND.pts, x, z) : 9;
      if (dPond < 0.28) return 0;
      // the shore's stands come in clumps with open water's edge (stones, moss) between them
      if (dPond < 0.6) {
        const cl = noise2(x * 1.6 + 3, z * 1.6);
        if (cl > 0.56) return { w: 0.85, y: 0, cell: noise2(x * 5, z * 5) > 0.5 ? FG.cattail : FG.reed, size: 0.46 + 0.28 * noise2(x * 8, z * 8) };
        if (cl > 0.4) return { w: 0.4, y: 0, cell: noise2(x * 7, z * 7) > 0.5 ? FG.horsetail : FG.mid };
        return 0.12;
      }
      const edge = Math.min(x + 45.1, R.XK - 0.4 - x, R.Z1 - 0.2 - z);
      return { w: 0.8 + 0.2 * noise2(x * 2, z * 2), y: 0, size: edge < 0.7 ? 0.42 + 0.2 * noise2(x * 5, z * 5) : undefined, cell: edge < 0.7 && noise2(x * 3, z * 3) > 0.4 ? FG.tall : undefined };
    },
  }));
  // the strip between the precinct and the apron
  items.push(...scatterGrass({ x0: -45.1, x1: R.XK - 0.4, z0: 3.35, z1: 5.9, density: 54, seed: 14, cells: BANK, size: [0.26, 0.44], at: at(() => 0.8) }));
  // the shrine precinct's gravel: weeds along its kerbs, the wall foot and the back fence, a few in the cracks
  items.push(...scatterGrass({
    x0: R.XDE + 0.05, x1: R.XK - 0.15, z0: -19.4, z1: 3.3, density: 30, seed: 16, cells: CRACK, size: [0.18, 0.32],
    at: (x, z) => {
      if (Math.abs(x - R.SX) < 1.0 && z > R.HALLF) return 0; // (the sandō)
      if (x > -44.3 && x < -37.7 && z > -19.0 && z < R.HALLF) return 0; // (the hall)
      const e = Math.min(x - R.XDE, R.XK - x, z + 19.4, 3.3 - z);
      if (e < 0.45) return { w: 0.85, y: 0, cell: noise2(x * 3, z * 3) > 0.55 ? EDGE[Math.floor(noise2(x * 9, z * 9) * EDGE.length) % EDGE.length][0] : undefined, size: 0.24 + 0.2 * noise2(x * 5, z * 5) };
      return noise2(x * 2.2, z * 2.2) > 0.7 ? 0.25 : 0.03;
    },
  }));
  // the far bank (seen across the water): the meadow, thinner; cattails and reeds at its waterline
  items.push(...scatterGrass({
    x0: R.XT2, x1: R.XR2 - 0.05, z0: Z0, z1: Z1, density: 26, seed: 15, cells: [...BANK, [FG.reed, 0.6]], size: [0.4, 0.62],
    at: (x, z) => (x > R.XR2 - 0.42 ? 0 : { w: 0.92, y: profile(x), cell: x > R.XR2 - 1.05 ? (noise2(x * 4, z * 2) > 0.45 ? FG.cattail : FG.reed) : undefined, size: x > R.XR2 - 1.05 ? 0.7 : undefined }),
  }));
  const g = new THREE.Group();
  g.name = 'nature-river';
  // nothing on the levee path or the trodden earth; every clump behind the revetments' coping (0.36 m of concrete
  // along the top of each bank, src/world/River.js), none leaning through the stone
  const grow = clearKerb(clearKerb(clearBare(items, bareAt), R.XR + 0.38, 1), R.XR2 - 0.38, -1);
  g.add(makeGrass(grow, { chunk: 8, name: 'nature-grass:river' }));
  // petals and leaves drifting on the river and circling on the pond
  const yW = R.YW;
  g.add(driftOnWater({ x0: R.XR2 + 0.7, x1: R.XR - 0.7, z0: R.Z0 - 28, z1: R.Z1 + 30, y: yW, flow: [0, -0.32], n: 420, seed: 5 }));
  g.add(driftOnWater({ x0: POND.x0, x1: POND.x1, z0: POND.z0, z1: POND.z1, y: -0.12, n: 60, seed: 9, ellipse: [POND.c[0], POND.c[1], (POND.x1 - POND.x0) * 0.42, (POND.z1 - POND.z0) * 0.42] }));
  return g;
}
function near(pts, x, z) { let d = 1e9; for (const [px, pz] of pts) d = Math.min(d, Math.hypot(px - x, pz - z)); return d; }

/** the river: a slow current along -z, brown-green over the stones, dark green down the middle; mirrored banks */
export const riverWater = () => natureWater({ flow: [0, -0.32], shallow: '#6a6e52', deep: '#173a34', foam: '#d2dcd2', px: 24, waves: 1, current: 1, reach: 48 });
/** the pond: still, clearer, a touch of blue from the sky */
export const pondWater = () => natureWater({ flow: [0.015, 0.01], shallow: '#62704e', deep: '#1e403e', foam: '#cfd8cc', px: 24, waves: 0.45, current: 0, reach: 30 });
