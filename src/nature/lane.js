// The lane's verges in the nature kit: every roadside weed tuft the lane plants (Town.weeds: along the walls, the kerbs,
// under the embankment, round the poles) also gets a few clumps of the pixel grass (crabgrass, plantain, foxtail, a
// dandelion or fleabane), so the lane's edges read as green as the park's. One field, big chunks (a few draws).
//
//   laneWeeds(points: [[x, y, z, s]...]) -> Group
import { makeGrass, FG } from './grass.js';
import { noise2 } from './ground.js';

const CELLS = [FG.mid, FG.mid, FG.short, FG.plantain, FG.foxtail, FG.tall, FG.dandelion, FG.purse, FG.fleabane, FG.clover, FG.horsetail];
export function laneWeeds(points) {
  const items = [];
  points.forEach(([x, y, z, s], i) => {
    const n = 4 + Math.floor(noise2(x * 3.1, z * 3.1) * 5);
    for (let k = 0; k < n; k++) {
      const a = noise2(i * 1.7 + k, 3.3) * Math.PI * 4, r = (0.05 + 0.22 * noise2(k * 2.1, i * 0.9)) * Math.max(0.6, s);
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      items.push({ x: px, y, z: pz, rot: a * 3.1, size: (0.2 + 0.24 * noise2(px * 7, pz * 7)) * Math.max(0.7, s), cell: CELLS[Math.floor(noise2(px * 11, pz * 11) * CELLS.length) % CELLS.length], tint: 0.88 + 0.2 * noise2(pz * 5, px * 5) });
    }
  });
  return makeGrass(items, { chunk: 24, name: 'nature-grass:lane' });
}
