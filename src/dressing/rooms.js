// The Glass Slipper's rooms: the five bays of the hall (src/dressing/hall.js) as rooms you walk between, and what's in
// them. Each room has its name, the categories it holds, where you stand and where Haiko waits, its views (the whole
// room, and a closer look at each display) and, for the hat room and the clothes room, its displays: the real pieces on
// head forms on rosewood shelves, on wooden hangers on brass rails, on a stepped shoe shelf and on a peg rail, which you
// point at and click to put on (src/dressing/displays.js).
//   ROOMS [{ id, name, kicker, tabs, panel, sit, you, her, views: { room, <display>: { box, you, her, dir } }, tabView }]
//   furnishBays({ put, bays, room, hall, bayX }) -> { posterSpots, displays: { id: { room, slot, kind, spots, ... } } }
// All coordinates are bay-local here (x across the bay from its centre, z from the back wall at -2.4 to the windows at
// 3.0); ROOM_AT(id) gives a room with them made world.
import * as THREE from 'three';
import { ROOM, BAY_X, BAYS } from './hall.js';

/** The models the rooms put out (preloaded with the set). */
export const ROOM_MODELS = ['salon_headform', 'salon_hatshelf', 'salon_rail', 'salon_pegrail', 'salon_shoeshelf', 'hanger_wood', 'mirror',
  'screen_folding', 'bench_jp'];

const Z0 = ROOM.z0;
// the rooms, left to right along the hall
export const ROOMS = [
  {
    id: 'hair', name: 'Hair & colour', kicker: 'Cuts, sets and dye', tabs: ['hair', 'hairCol'], panel: true,
    you: { x: 1.05, z: -1.05, ry: 0.15 }, her: { x: 0.4, z: -1.3, ry: 0.95 },
  },
  {
    id: 'chair', name: 'The chair', kicker: 'Face, eyes and skin', tabs: ['face', 'skin'], panel: true, sit: true,
  },
  {
    id: 'hats', name: 'Hats & glasses', kicker: 'Try anything on', tabs: ['hats', 'glasses'],
    you: { x: 1.85, z: -0.3, ry: -0.5 }, her: { x: -1.85, z: 0.45, ry: 0.75 },
    views: {
      room: { box: [-2.45, 0.0, -2.4, 2.4, 2.35, -0.25], dir: [0, 0.08, 1] },
      hats: { box: [-2.15, 0.8, -2.4, 2.05, 2.42, -1.0], you: { x: 1.78, z: -1.3, ry: -0.7 }, her: { x: -2.3, z: 0.9, ry: 0.8 }, dir: [0, 0.2, 1] },
      glasses: { box: [-0.4, 0.62, -2.4, 2.05, 1.75, -1.0], you: { x: 1.78, z: -1.25, ry: -0.75 }, dir: [0.1, 0.12, 1] },
    },
    tabView: { hats: 'hats', glasses: 'glasses' },
  },
  {
    id: 'clothes', name: 'Clothes', kicker: 'Tops, bottoms, shoes, bags', tabs: ['tops', 'bottoms', 'shoes', 'bags'],
    you: { x: -1.5, z: -0.2, ry: 0.5 }, her: { x: 1.5, z: -0.42, ry: -0.6 },
    views: {
      room: { box: [-2.45, 0.0, -2.4, 2.5, 2.05, -0.1], dir: [0, 0.12, 1] },
      tops: { box: [-2.1, 0.0, -2.35, 0.3, 1.78, -1.0], you: { x: 0.05, z: -1.2, ry: -0.7 }, dir: [0.12, 0.16, 1] },
      bottoms: { box: [-0.25, 0.25, -2.35, 1.95, 1.78, -1.0], you: { x: -0.2, z: -1.2, ry: 0.7 }, dir: [-0.12, 0.16, 1] },
      shoes: { box: [0.4, 0.0, -2.1, 2.62, 1.95, -0.6], you: { x: 0.6, z: -1.4, ry: 0.9 }, her: { x: 0.95, z: 0.25, ry: -0.4 }, dir: [-1, 0.25, 0.6] },
    },
    tabView: { tops: 'tops', bottoms: 'bottoms', shoes: 'shoes', bags: 'shoes' },
  },
  {
    id: 'build', name: 'Build', kicker: 'Height and frame', tabs: ['body'], panel: true,
    you: { x: 0.35, z: -1.0, ry: 0.12 }, her: { x: -0.35, z: -1.25, ry: 0.85 },
  },
];
export const ROOM_BY_ID = Object.fromEntries(ROOMS.map((r) => [r.id, r]));
/** Which room holds a category. */
export const ROOM_OF_TAB = Object.fromEntries(ROOMS.flatMap((r) => r.tabs.map((t) => [t, r.id])));
/** Bay-local -> world (x only: the bays sit side by side along x). */
export const wx = (id, x) => BAY_X[id] + x;
/** A spot in world coordinates. */
export const spotAt = (id, s) => (s ? { x: wx(id, s.x), z: s.z, ry: s.ry } : null);
/** A view's box in world coordinates (Box3). */
export function viewBox(id, v) {
  const b = v.box;
  return new THREE.Box3(new THREE.Vector3(wx(id, b[0]), b[1], b[2]), new THREE.Vector3(wx(id, b[3]), b[4], b[5]));
}
export { BAYS };

// the head forms on a hat shelf (shelf-local x), the hangers along a rail, the shoes along a tier, the bags on pegs
const FORM_X = [-0.6, -0.2, 0.2, 0.6];
const HANG_X = Array.from({ length: 8 }, (_, i) => -0.66 + i * (1.32 / 7));
const SHOE_X = [-0.54, -0.18, 0.18, 0.54];
// the shoe shelf's tiers (shelf-local, its front +z): a shoe's middle on the board and the board's slope
const TIERS = [[0.17, 0.224, 0.4], [0.43, 0.124, 0.3], [0.69, 0.024, 0.2]].map(([y, front, d]) => ({ y: y + 0.004, z: front - 0.15, slope: Math.atan2(0.06, d + 0.06) }));
const PEG_X = [-0.7875, -0.3375, 0.1125, 0.5625].map((x) => x + 0.1125); // (every other peg: pegs 1, 3, 5, 7)

/**
 * Furnish the hair, hats, clothes and build bays. put(id, x, y, z, { ry, s, parent }) is the set's: it places a model
 * (or a slot it drops into when it lands) in a bay's group.
 */
export function furnishBays({ put, bays }) {
  const out = { posterSpots: [], displays: {} };
  const group = (bay, x, y, z, ry = 0, name = '') => {
    const g = new THREE.Group(); g.name = name; g.position.set(wx(bay, x), y, z); g.rotation.y = ry; bays[bay].add(g); return g;
  };
  const P = (bay, id, x, y, z, o = {}) => put(id, wx(bay, x), y, z, { parent: bays[bay], ...o });

  // ---------------------------------------------------------------- the hair bay: the waiting lounge
  P('hair', 'sofa_02', -1.2, 0, Z0 + 0.41, { s: 0.88 });
  P('hair', 'table_side', 0.05, 0, Z0 + 0.42, { ry: 0.15, s: 0.82 });
  P('hair', 'books_stack', 0.05, 0.452, Z0 + 0.42, { ry: 0.7, s: 0.8 });
  P('hair', 'plant_monstera', -2.2, 0, Z0 + 0.5, { ry: 0.6 });
  P('hair', 'umbrella_stand', -2.32, 0, -0.25, { s: 0.75 });
  P('hair', 'mirror', 1.1, 1.02, Z0 + 0.016);
  P('hair', 'salon_dryer', 2.2, 0, -1.65, { ry: -Math.PI / 2 });
  P('hair', 'chair_green', 1.86, 0, -1.65, { ry: -Math.PI / 2 });
  P('hair', 'lamp_pendant', 0, ROOM.h - 0.5, -1.0);
  out.posterSpots.push({ x: wx('hair', -1.2), y: 1.62, z: Z0 + 0.012, ry: 0, parent: bays.hair });

  // ---------------------------------------------------------------- the hat room: the hat wall and the glasses shelf
  // (two columns of rosewood shelves on the back wall, four head forms on each; a long mirror, the hat boxes)
  const shelf = (x, top, name) => {
    const g = group('hats', x, top - 0.282, Z0 + 0.157, 0, name);
    put('salon_hatshelf', 0, 0, 0, { parent: g });
    const spots = FORM_X.map((fx) => {
      const s = new THREE.Group(); s.position.set(fx, 0.282, 0.012); s.rotation.y = -0.08 * Math.sign(x + fx * 0.2) * Math.min(1, Math.abs(x) * 0.6);
      g.add(s);
      const base = put('salon_headform', 0, 0, 0, { parent: s });
      const anchor = new THREE.Group(); anchor.position.set(0, 0.15, -0.026); s.add(anchor); // the head's middle (the hat's place)
      return { holder: s, base, anchor };
    });
    return { g, spots };
  };
  const A1 = shelf(-1.3, 1.72, 'hat-shelf-a-high'), B1 = shelf(0.7, 1.72, 'hat-shelf-b-high');
  const A0 = shelf(-1.3, 0.95, 'hat-shelf-a-low'), B0 = shelf(0.7, 0.95, 'hat-shelf-b-low');
  out.displays.hats = {
    id: 'hats', room: 'hats', tab: 'hats', slot: 'hat', kind: 'form', title: 'Hat wall',
    spots: [...A1.spots, ...B1.spots, ...A0.spots], pager: new THREE.Vector3(wx('hats', -1.3), 0.5, Z0 + 0.3),
    groups: [A1.g, B1.g, A0.g],
  };
  out.displays.glasses = {
    id: 'glasses', room: 'hats', tab: 'glasses', slot: 'face', kind: 'form', title: 'Glasses & masks',
    spots: B0.spots, pager: new THREE.Vector3(wx('hats', 0.7), 0.5, Z0 + 0.3), groups: [B0.g],
  };
  P('hats', 'mirror', 2.12, 1.0, Z0 + 0.016);
  P('hats', 'hatbox_own', -2.22, 0, -1.3, { ry: 0.3 });
  P('hats', 'hatbox_own', -2.24, 0.221, -1.28, { ry: -0.25, s: 0.86 });
  P('hats', 'hatbox_own', -2.2, 0.411, -1.3, { ry: 0.5, s: 0.72 });
  P('hats', 'plant_pot2', -2.22, 0, -0.32, { ry: 0.4, s: 0.9 });
  P('hats', 'lamp_pendant', -0.3, ROOM.h - 0.3, -0.9); // over the gap between the shelves, clear of the forms

  // ---------------------------------------------------------------- the clothes room: two rails, shoes and bags, the counter
  const rail = (x, name, fan, drop) => {
    const g = group('clothes', x, 0, Z0 + 0.36, 0, name);
    put('salon_rail', 0, 0, 0, { parent: g });
    const spots = HANG_X.map((hx) => {
      // a wooden hanger on the bar (its hook over it), turned a little toward the room's middle like a fanned rail
      const s = new THREE.Group(); s.position.set(hx, 1.432, 0); s.rotation.y = fan; g.add(s);
      const base = put('hanger_wood', 0, 0, 0, { parent: s });
      const anchor = new THREE.Group(); anchor.position.set(0, drop, 0.004); s.add(anchor);
      return { holder: s, base, anchor };
    });
    return { g, spots };
  };
  const RA = rail(-1.1, 'rail-tops', 0.62, 0.035), RB = rail(0.95, 'rail-bottoms', -0.62, 0.0);
  out.displays.tops = { id: 'tops', room: 'clothes', tab: 'tops', slot: 'top', kind: 'hanger', title: 'Tops & outfits', spots: RA.spots, pager: new THREE.Vector3(wx('clothes', -1.1), 0.12, Z0 + 0.75), groups: [RA.g] };
  out.displays.bottoms = { id: 'bottoms', room: 'clothes', tab: 'bottoms', slot: 'bottom', kind: 'hanger', title: 'Bottoms', spots: RB.spots, pager: new THREE.Vector3(wx('clothes', 0.95), 0.12, Z0 + 0.75), groups: [RB.g] };
  // the shoe shelf against the right-hand partition, facing into the room, the peg rail for the bags over it
  const XR = ROOM.x1 - 0.07; // (the partition's face)
  const sh = group('clothes', XR - 0.24, 0, -1.25, -Math.PI / 2, 'shoe-shelf');
  put('salon_shoeshelf', 0, 0, 0, { parent: sh });
  const shoeSpots = [];
  for (const T of TIERS) for (const sx of SHOE_X) {
    const s = new THREE.Group(); s.position.set(sx, T.y, T.z); s.rotation.x = T.slope; sh.add(s);
    const anchor = new THREE.Group(); s.add(anchor);
    shoeSpots.push({ holder: s, base: null, anchor });
  }
  // (top tier first: the eye goes there)
  out.displays.shoes = { id: 'shoes', room: 'clothes', tab: 'shoes', slot: 'shoes', kind: 'tier', title: 'Shoes', spots: [...shoeSpots.slice(8), ...shoeSpots.slice(4, 8), ...shoeSpots.slice(0, 4)], pager: new THREE.Vector3(wx('clothes', XR - 0.3), 0.05, -0.38), groups: [sh] };
  const pg = group('clothes', XR - 0.0625, 1.72, -1.25, -Math.PI / 2, 'peg-rail');
  put('salon_pegrail', 0, 0, 0, { parent: pg });
  out.displays.bags = {
    id: 'bags', room: 'clothes', tab: 'bags', slot: 'bag', kind: 'peg', title: 'Bags',
    spots: PEG_X.map((px) => { const s = new THREE.Group(); s.position.set(px, 0.064, 0.018); pg.add(s); const anchor = new THREE.Group(); s.add(anchor); return { holder: s, base: null, anchor }; }),
    pager: new THREE.Vector3(wx('clothes', XR - 0.12), 2.02, -1.25), groups: [pg],
  };
  // the counter along the left-hand partition: the glass showcase, the till, the bell
  const XL = ROOM.x0 + 0.07;
  P('clothes', 'showcase', XL + 0.28, 0, -1.0, { ry: Math.PI / 2, s: 0.95 });
  P('clothes', 'cash_register', XL + 0.3, 0.912, -0.62, { ry: Math.PI / 2 - 0.15, s: 0.62 });
  P('clothes', 'call_bell_p', XL + 0.42, 0.912, -1.3, { ry: 0.3 });
  P('clothes', 'plant_pot2', 2.28, 0, -0.18, { ry: 1.2, s: 0.9 });
  P('clothes', 'lamp_pendant', 0, ROOM.h - 0.5, -1.0);

  // ---------------------------------------------------------------- the build bay (the scale and the height rule come later)
  P('build', 'screen_folding', -1.65, 0, Z0 + 0.6, { ry: 0.35 });
  P('build', 'mirror', 1.2, 1.0, Z0 + 0.016);
  P('build', 'plant_monstera', 2.15, 0, Z0 + 0.45, { ry: 1.0 });
  P('build', 'bench_jp', -2.2, 0, -0.75, { ry: Math.PI / 2 });
  P('build', 'lamp_pendant', 0, ROOM.h - 0.5, -1.0);
  return out;
}
