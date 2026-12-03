// The walkable areas random encounters are staged in (game.areas). This module owns game.areas.lane: the lane between
// the two underpasses, the A2 back passage, the park behind it and the little back street. Other areas (the riverside
// shrine beyond the west underpass, the station forecourt beyond the east one) register themselves the same way.
//
// The area contract (every field but id and contains is optional; the encounter stage copes without them):
//   game.areas[id] = {
//     id,                                   'lane' | 'river' | 'station' | ...
//     contains(pos) -> bool                 is this (x, z) point in the area (where you can stand)?
//     spots: { name: { pos: Vector3 | {x, z}, rotY? } }      named places people can head for
//     spawn(playerPos, { avoid? }) -> Vector3 | {x, z} | null     a point out of your sight where a person can appear
//            (or an array of such points: the stage picks one that isn't on screen)
//     walk(from, to) -> [Vector3 | {x, z}]   waypoints from `from` to `to` that keep off walls (default: a straight line)
//     exits?: [Vector3 | {x, z}]           where people walk off to (default: spawn points)
//     walkable?(pos) -> bool                stricter than contains: where feet may be (the soak test's wall check)
//     inside?(pos) -> bool                  looser: a centre still this side of every wall (brushing one is fine)
//     nudge?(pos)                           move a point (in place) clear of the walls round it (unsticking people)
//   }
// Layout of the lane area (world metres, see src/world/Town.js and src/world/Park.js): the lane x∈[-28.5, 28.5],
// z∈[5.55, 14.7]; the A2 passage x∈[9.8, 11.3] down to z=-4.93; the park's entrance plaza x∈[11.3, 16.6],
// z∈[-5.8, -3.5]; the park x∈[11.6, 25.6], z∈[-17.6, -5.8]; the back street z∈[-19.95, -17.75] through the gap in the
// south fence at x∈[17.6, 19]. The garage itself (x∈[-4, 4], z<5.3) is the shop, not the street: no encounters there.
import * as THREE from 'three';

const V = (x, z) => new THREE.Vector3(x, 0, z);
const P = {
  lane: { x0: -28.5, x1: 28.5, z0: 5.55, z1: 14.7 },
  passage: { x0: 9.8, x1: 11.3, z0: -4.93, z1: 5.6 },
  plaza: { x0: 11.3, x1: 16.6, z0: -5.8, z1: -3.5 },
  park: { x0: 11.6, x1: 25.6, z0: -17.6, z1: -5.8 },
  back: { x0: 11.45, x1: 26, z0: -19.95, z1: -17.75 },
};
// where feet may actually be (a little inside each region's walls)
const PAD = { lane: [0.25, 0.3], passage: [0.22, 0], plaza: [0.2, 0.2], park: [0.25, 0.25], back: [0.25, 0.25] };
const ORDER = ['lane', 'passage', 'plaza', 'park', 'back'];
// the doors between neighbouring regions: [from side, to side]
const LINKS = {
  'lane>passage': [V(10.55, 6.6), V(10.55, 4.4)],
  'passage>plaza': [V(10.55, -4.1), V(12.4, -4.5)],
  'plaza>park': [V(13.4, -5.4), V(13.8, -6.7)],
  'park>back': [V(18.3, -16.9), V(18.3, -18.7)],
};
const inR = (r, x, z, pad = 0, padZ = pad) => x > r.x0 + pad && x < r.x1 - pad && z > r.z0 + padZ && z < r.z1 - padZ;

/** Which region of the lane area (x, z) is in (null: none of them). */
export function regionOf(p) {
  for (const k of ORDER) if (inR(P[k], p.x, p.z)) return k;
  return null;
}
// the open seams between padded regions (no wall there: the passage mouth, its turn into the plaza, the plaza's open
// south side into the park, the gap in the south fence)
const SEAMS = [
  { x0: 10.02, x1: 11.08, z0: 5.4, z1: 6.0 },
  { x0: 11.0, x1: 11.6, z0: -4.73, z1: -3.7 },
  { x0: 11.85, x1: 16.4, z0: -6.15, z1: -5.5 },
  { x0: 17.8, x1: 18.8, z0: -18.1, z1: -17.25 },
];
/** Strictly walkable (feet clear of the house fronts and walls). The underpass mouths count as lane. */
export function laneWalkable(p) {
  for (const k of ORDER) { const [a, b] = PAD[k]; if (inR(P[k], p.x, p.z, a, b)) return true; }
  for (const r of SEAMS) if (inR(r, p.x, p.z)) return true;
  if (Math.abs(p.x) <= 36 && p.z > 6.6 && p.z < 12.6) return true; // in the underpasses (the spawn ends)
  return false;
}
/** The region nearest to a point that's in none of them (a seam, an underpass end, a doorway). */
export function nearestRegion(p) {
  let best = 'lane', bd = Infinity;
  for (const k of ORDER) {
    const r = P[k], dx = Math.max(r.x0 - p.x, 0, p.x - r.x1), dz = Math.max(r.z0 - p.z, 0, p.z - r.z1), d = dx * dx + dz * dz;
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}
/** Inside the lane area at all (a body brushing a wall still counts; a centre beyond a wall or fence doesn't). */
export function laneInside(p) {
  if (regionOf(p)) return true;
  for (const r of SEAMS) if (inR(r, p.x, p.z)) return true;
  return Math.abs(p.x) <= 36 && p.z > 6.6 && p.z < 12.6;
}
/** Pull a point inside a region (padded). */
export function clampTo(region, p) {
  const r = P[region], [a, b] = PAD[region] || [0.25, 0.25];
  p.x = Math.min(r.x1 - a - 0.05, Math.max(r.x0 + a + 0.05, p.x));
  p.z = Math.min(r.z1 - b - 0.05, Math.max(r.z0 + b + 0.05, p.z));
  return p;
}

/** Waypoints from a to b through the regions between them (the passage and the park are a chain off the lane). */
export function laneWalk(a, b) {
  const ra = regionOf(a) || nearestRegion(a), rb = regionOf(b) || nearestRegion(b);
  const ia = ORDER.indexOf(ra), ib = ORDER.indexOf(rb);
  const out = [];
  if (ia === ib) { out.push(V(b.x, b.z)); return out; }
  const step = ib > ia ? 1 : -1;
  for (let i = ia; i !== ib; i += step) {
    const key = step > 0 ? `${ORDER[i]}>${ORDER[i + 1]}` : `${ORDER[i - 1]}>${ORDER[i]}`;
    const [p0, p1] = LINKS[key];
    const [u, w] = step > 0 ? [p0, p1] : [p1, p0];
    // already in the doorway (past its near end): don't step back out to it first
    if (i === ia) {
      const dx = w.x - u.x, dz = w.z - u.z, L2 = dx * dx + dz * dz, t = ((a.x - u.x) * dx + (a.z - u.z) * dz) / L2;
      const off = Math.abs((a.x - u.x) * dz - (a.z - u.z) * dx) / Math.sqrt(L2); // sideways from the doorway's middle
      if (t > 0.05 && t < 1 && off < 0.45) { out.push(w.clone()); continue; }
    }
    out.push(u.clone(), w.clone());
  }
  out.push(V(b.x, b.z));
  return out;
}

/** Is a world point on screen (head or feet inside the view, a little margin)? */
export function onScreen(camera, x, z, y0 = 0.1, y1 = 1.65) {
  const v = new THREE.Vector3();
  for (const y of [y0, y1]) {
    v.set(x, y, z).project(camera);
    if (v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.12 && Math.abs(v.y) < 1.15) return true;
  }
  return false;
}

export function installLaneArea(game) {
  const areas = game.areas || (game.areas = {});
  if (areas.lane) return areas.lane;
  const town = game.garage?.town;
  const S = town?.spots || {};
  const sp = (x, z, rotY = 0) => ({ pos: V(x, z), rotY });
  const spots = {
    shopFront: sp(0.4, 6.6, Math.PI), bench: sp(2.75, 6.2, 0), gachaOut: sp(-2.55, 6.4, Math.PI), board: sp(17.45, 6.4, Math.PI),
    noticeJobs: sp(-5.05, 6.2, Math.PI), garbage: sp(-6.6, 6.6, Math.PI), vending: sp(0.0, 13.2, 0), postBox: sp(1.5, 13.3, 0),
    mikawaya: sp(-12.42, 13.4, 0), mikawayaDoor: sp(-12.42, 14.75, 0), ashtray: sp(-13.7, 13.6, 0), a2Mouth: sp(10.55, 6.6, Math.PI),
    passage: sp(10.55, 0.5, Math.PI), parkEntrance: sp(12.6, -5.0, Math.PI / 2), parkBench: sp(15.9, -16.2, 0), swings: sp(20.1, -11.4, 0),
    sandbox: sp(14.9, -10.2, 0), slide: sp(23.6, -9.6, Math.PI), backStreet: sp(18.3, -18.9, 0), westTunnel: sp(-28, 9.25, -Math.PI / 2), eastTunnel: sp(28, 9.25, Math.PI / 2),
  };
  for (const [k, s] of Object.entries(S)) if (s?.pos && !spots[k]) spots[k] = { pos: s.pos.clone(), rotY: s.rotY ?? 0 };
  const exits = [V(-31.5, 7.3), V(-31.5, 11.2), V(31.5, 7.3), V(31.5, 11.2)];
  const area = {
    id: 'lane', name: 'the lane', regions: P,
    contains(p) { return !!regionOf(p); },
    walkable: laneWalkable,
    inside: laneInside,
    /** Step a point (in place) clear of the walls of the part of the area it's in. */
    nudge(p) { return laneWalkable(p) ? p : clampTo(regionOf(p) || nearestRegion(p), p); },
    region: regionOf,
    spots,
    exits,
    /** A point out of your sight, a fair walk away (it's where somebody appears from). */
    spawn(pl, { minD = 9, maxD = 24 } = {}) {
      const cam = game.camera, reg = regionOf(pl) || 'lane';
      const cands = [];
      const add = (x, z, w = 1) => cands.push({ p: V(x, z), w });
      // the underpasses (dark, out of sight) and the doors and alley mouths along the lane
      for (const e of exits) add(e.x, e.z, 0.6);
      add(10.55, 2.0, 1); add(-12.42, 14.55, 1); add(-8.45, 14.4, 0.5);
      // any point of the area off screen, behind you or round a corner
      const R = reg === 'lane' ? ['lane'] : reg === 'passage' ? ['passage', 'lane', 'plaza'] : ['park', 'plaza', 'back', 'passage'];
      for (let i = 0; i < 18; i++) {
        const k = R[i % R.length], r = P[k], [a, b] = PAD[k];
        add(r.x0 + a + 0.2 + Math.random() * (r.x1 - r.x0 - 2 * a - 0.4), r.z0 + b + 0.2 + Math.random() * (r.z1 - r.z0 - 2 * b - 0.4), 1.2);
      }
      let best = null, bs = -Infinity;
      for (const c of cands) {
        const d = Math.hypot(c.p.x - pl.x, c.p.z - pl.z);
        if (d < minD || d > Math.max(maxD, 40)) continue;
        if (onScreen(cam, c.p.x, c.p.z)) continue;
        if (game.crowd?.blocked?.(c.p.x, c.p.z, 0.3)) continue;
        // a short walk (in path length) is best; the tunnels are the fallback
        const path = laneWalk(c.p, pl);
        let len = 0, q = c.p;
        for (const w of path) { len += Math.hypot(w.x - q.x, w.z - q.z); q = w; }
        const s = c.w * 10 - Math.abs(len - (minD + 3)) * 0.6 - (len > maxD ? (len - maxD) * 2 : 0);
        if (s > bs) { bs = s; best = c.p; }
      }
      if (best) return best;
      // everything's on screen: the far underpass
      return exits.slice().sort((a, b) => Math.hypot(b.x - pl.x, b.z - pl.z) - Math.hypot(a.x - pl.x, a.z - pl.z))[0].clone();
    },
    walk(from, to) { return laneWalk(from, to); },
    clamp(p) { const r = regionOf(p); if (r) return clampTo(r, p); let best = null, bd = Infinity; for (const k of ORDER) { const q = clampTo(k, p.clone()); const d = q.distanceTo(p); if (d < bd) { bd = d; best = q; } } return p.copy(best); },
  };
  areas.lane = area;
  return area;
}
