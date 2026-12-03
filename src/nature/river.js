// The riverside in the nature kit (src/world/River.js calls these; its layout, outline and colliders stay its own):
//   riverGround(material, R)            the valley's lawn: Hoot Hollow's lawn over the banks, moss along the
//                                       waterlines and in the shrine's shady back corner, fallen leaves in the grove
//                                       and under the far woods, trodden earth by the floodplain path
//   riverGrass(R, POND, profile, inPond) -> Group   the instanced grass: wild bank grass with fleabane, dandelions,
//                                       clover and silver grass; reeds and tall grass on the floodplain; a mossy, shady
//                                       lawn with violets in the grove round the pond; the far bank, thinner
//   riverWater(), pondWater()           the water materials (src/nature/water.js), flowing / still
import { groundMask, natureGround, noise2 } from './ground.js';
import { makeGrass, scatterGrass, FG } from './grass.js';
import { natureWater } from './water.js';

const sat = (x) => Math.max(0, Math.min(1, x));

export function riverGround(m, R) {
  const paint = (x, z) => {
    const n = noise2(x * 0.9, z * 0.9);
    const water = Math.max(sat(1 - Math.abs(x - R.XR) / 1.0), sat(1 - Math.abs(x - R.XR2) / 1.0));
    const moss = sat(Math.max(water * (0.6 + 0.6 * n), (x > -44.8 && x < -37.2 && z > -19.4 && z < -15.6 ? 0.9 : 0) * n * 1.4, x > R.XS - 0.6 && x < R.XS + 0.5 ? 0.5 * n : 0) - 0.15);
    const grove = x > -45.2 && x < -36.6 && z > 13.4 ? 1 : 0;
    const litter = sat(Math.max(grove * (noise2(x * 0.7 + 3, z * 0.7) - 0.35) * 2.2, x < -79 ? (noise2(x * 0.5, z * 0.5 + 7) - 0.3) * 2 : 0));
    const path = Math.abs(x - (-55.0)) < 1.25 && Math.abs(x - (-55.0)) > 0.55 ? sat((noise2(x * 3, z * 1.2) - 0.35) * 3) : 0;
    return [1, litter, moss, path];
  };
  return natureGround(m, groundMask({ x0: -130, z0: -50, x1: -36, z1: 70, ppm: 2, paint }));
}

const BANK = [[FG.mid, 4], [FG.short, 2], [FG.tall, 2], [FG.clover, 0.6], [FG.dandelion, 0.5], [FG.fleabane, 0.6], [FG.foxtail, 0.7], [FG.susuki, 0.25], [FG.henbit, 0.3], [FG.plantain, 0.4], [FG.clock, 0.25], [FG.purse, 0.3], [FG.dayflower, 0.3]];
const FLOOD = [[FG.tall, 4], [FG.mid, 3], [FG.reed, 1.2], [FG.foxtail, 0.8], [FG.susuki, 0.6], [FG.dry, 0.8], [FG.fleabane, 0.5], [FG.dayflower, 0.4], [FG.horsetail, 0.5]];
const GROVE = [[FG.short, 4], [FG.shade, 3], [FG.mid, 1.5], [FG.moss, 1.2], [FG.violet, 0.4], [FG.trefoil, 0.8], [FG.litter, 0.8], [FG.fern, 0.25], [FG.speedwell, 0.3]];

export function riverGrass(R, POND, profile, inPond) {
  const Z0 = R.Z0 - 12, Z1 = R.Z1 + 12, items = [];
  const at = (f) => (x, z) => { const w = f(x, z); return w > 0 ? { w, y: profile(x) } : 0; };
  // the near bank, from the levee path down to the floodplain
  items.push(...scatterGrass({ x0: R.XS, x1: R.XDW - 0.05, z0: Z0, z1: Z1, density: 34, seed: 11, cells: BANK, size: [0.26, 0.42], at: at((x, z) => 0.85 + 0.15 * noise2(x * 3, z * 3)) }));
  // the floodplain, either side of the gravel path; reeds by the water
  items.push(...scatterGrass({
    x0: R.XR + 0.15, x1: R.XS, z0: Z0, z1: Z1, density: 30, seed: 12, cells: FLOOD, size: [0.3, 0.5],
    at: (x, z) => (Math.abs(x + 55.0) < 0.78 ? 0 : { w: 0.9, y: R.YK, cell: x < R.XR + 0.6 && noise2(x * 4, z * 4) > 0.45 ? FG.reed : undefined }),
  }));
  // the grove round the pond (not in the water, not on the bridge)
  items.push(...scatterGrass({
    x0: -45.1, x1: R.XK - 0.4, z0: 13.5, z1: R.Z1 - 0.2, density: 46, seed: 13, cells: GROVE, size: [0.2, 0.32],
    at: (x, z) => {
      if (inPond(x, z) || (x > POND.x0 - 0.3 && x < POND.x1 + 0.3 && z > POND.z0 - 0.3 && z < POND.z1 + 0.3 && near(POND.pts, x, z) < 0.3)) return 0;
      if (x > R.BX0 - 0.4 && x < R.BX1 + 0.4 && Math.abs(z - R.BZ) < R.BW + 0.3) return 0;
      return { w: 0.75 + 0.25 * noise2(x * 2, z * 2), y: 0 };
    },
  }));
  // the strip between the precinct and the apron
  items.push(...scatterGrass({ x0: -45.1, x1: R.XK - 0.4, z0: 3.35, z1: 5.9, density: 30, seed: 14, cells: BANK, size: [0.22, 0.34], at: at(() => 0.7) }));
  // the far bank (seen across the water): thinner
  items.push(...scatterGrass({ x0: R.XT2, x1: R.XR2 - 0.15, z0: Z0, z1: Z1, density: 12, seed: 15, cells: [...BANK, [FG.reed, 0.6]], size: [0.34, 0.5], at: at(() => 0.9) }));
  return makeGrass(items, { chunk: 8, name: 'nature-grass:river' });
}
function near(pts, x, z) { let d = 1e9; for (const [px, pz] of pts) d = Math.min(d, Math.hypot(px - x, pz - z)); return d; }

/** the river: a slow current along -z, brown-green over the stones, deep green mid-channel */
export const riverWater = () => natureWater({ flow: [0, -0.32], shallow: '#6e7458', deep: '#23463f', foam: '#d2dcd2', px: 64, waves: 1 });
/** the pond: still, clearer, a touch of blue from the sky */
export const pondWater = () => natureWater({ flow: [0.015, 0.01], shallow: '#6a7258', deep: '#284a48', foam: '#cfd8cc', px: 64, waves: 0.45 });
