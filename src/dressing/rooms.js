// The Glass Slipper's rooms: the five bays of the hall (src/dressing/hall.js) as rooms you walk between, and what's in
// them. Each room has its name, the categories it holds, where you stand and where Haiko waits, its views (the whole
// room, and a closer look at each display or station) and its displays: the real pieces on head forms on rosewood
// shelves, on wooden hangers on brass rails, on a stepped shoe shelf and on a peg rail; the look books open on their
// lecterns (a page a style, rendered on you); the dye bottles, eye-colour vials and powder compacts, tinted their
// colour; and in the build room the weighing scale and the height rule (src/dressing/gauges.js). You point at a
// piece and click it (src/dressing/displays.js).
//   ROOMS [{ id, name, kicker, tabs, sit, you, her, views: { room, <view>: { box, you, her, dir } }, tabView }]
//   furnishBays({ put, bays, room, hall, bayX }) -> { posterSpots, displays: { id: { room, slot, kind, spots, ... } },
//                                                    gauges: { scale, rule }, floors: [{ x, z, hw, hd, y }] }
// All coordinates are bay-local here (x across the bay from its centre, z from the back wall at -2.4 to the windows at
// 3.0); ROOM_AT(id) gives a room with them made world.
import * as THREE from 'three';
import { ROOM, BAY_X, BAYS } from './hall.js';

/** The models the rooms put out (preloaded with the set). */
export const ROOM_MODELS = ['salon_headform', 'salon_hatshelf', 'salon_rail', 'salon_pegrail', 'salon_shoeshelf', 'hanger_wood', 'mirror',
  'screen_folding', 'bench_jp', 'salon_lectern', 'salon_book', 'salon_dyerack', 'salon_dye', 'salon_vial', 'salon_compact', 'salon_scale',
  'salon_needle', 'salon_stadiometer', 'salon_stadhead', 'salon_coatstand', 'salon_garmentbag', 'salon_shoebox', 'salon_cheval', 'salon_sconce',
  'frame_fancy2', 'dc_frame_painting', 'dc_frame3', 'table_side_tall', 'drawer_vintage', 'stool_bar_round', 'stool_wood2', 'dc_stool_painted',
  'wagon_trolley', 'vase_brass', 'vase_ceramic', 'bust_marble', 'clock_mantel', 'plant_pot4', 'plant_pot1', 'gramophone', 'salon_rug'];

const Z0 = ROOM.z0;
// the rooms, left to right along the hall
export const ROOMS = [
  {
    id: 'hair', name: 'Hair & colour', kicker: 'Cuts, sets and dye', tabs: ['hair', 'hairCol'],
    you: { x: 0.55, z: -0.95, ry: -0.3 }, her: { x: -1.25, z: -0.7, ry: 0.6 },
    views: {
      room: { box: [-2.05, 0.4, -2.4, 2.05, 2.2, -1.3], you: { x: 0.5, z: -1.45, ry: -0.3 }, her: { x: -1.15, z: -1.3, ry: 0.5 }, dir: [0, 0.08, 1] },
      book: { box: [-0.62, 0.82, -1.45, 0.95, 1.92, -0.75], you: { x: 0.55, z: -0.95, ry: -0.3 }, dir: [0.05, 0.62, 1] },
      dye: { box: [0.2, 0.85, -2.4, 1.85, 1.95, -1.15], you: { x: 1.55, z: -1.45, ry: -0.45 }, her: { x: -0.6, z: -1.2, ry: 0.5 }, dir: [-0.1, 0.12, 1] },
    },
    tabView: { hair: 'book', hairCol: 'dye' },
  },
  {
    id: 'chair', name: 'The chair', kicker: 'Face, eyes and skin', tabs: ['face', 'skin'], sit: true,
    views: {
      room: { box: [-1.05, 0.3, -2.4, 2.0, 2.05, -0.2], dir: [0, 0.14, 1] },
      face: { box: [-0.32, 0.86, -1.55, 1.3, 1.45, -0.75], dir: [-0.12, 0.5, 1] },
      tones: { box: [-0.3, 0.62, -1.3, 1.95, 1.4, 0.0], dir: [-0.3, 0.55, 1] },
    },
    tabView: { face: 'face', skin: 'tones' },
  },
  {
    id: 'hats', name: 'Hats & glasses', kicker: 'Try anything on', tabs: ['hats', 'glasses'],
    you: { x: 1.85, z: -0.3, ry: -0.5 }, her: { x: -1.85, z: 0.45, ry: 0.75 },
    views: {
      room: { box: [-2.1, 0.4, -2.4, 2.05, 2.25, -1.3], you: { x: 1.62, z: -1.2, ry: -0.5 }, her: { x: -1.75, z: -1.0, ry: 0.6 }, dir: [0, 0.08, 1] },
      hats: { box: [-1.45, 0.95, -2.4, 1.85, 2.2, -1.45], you: { x: 1.82, z: -1.35, ry: -0.6 }, her: { x: -2.3, z: 0.9, ry: 0.8 }, dir: [0, 0.16, 1] },
      glasses: { box: [-0.4, 0.62, -2.4, 2.05, 1.75, -1.0], you: { x: 1.78, z: -1.25, ry: -0.75 }, dir: [0.1, 0.12, 1] },
    },
    tabView: { hats: 'hats', glasses: 'glasses' },
  },
  {
    id: 'clothes', name: 'Clothes', kicker: 'Tops, bottoms, shoes, bags', tabs: ['tops', 'bottoms', 'shoes', 'bags'],
    you: { x: -1.5, z: -0.2, ry: 0.5 }, her: { x: 1.5, z: -0.42, ry: -0.6 },
    views: {
      room: { box: [-2.1, 0.35, -2.4, 2.15, 2.1, -1.2], you: { x: -1.0, z: -1.35, ry: 0.5 }, her: { x: 1.2, z: -1.25, ry: -0.6 }, dir: [0, 0.08, 1] },
      tops: { box: [-2.1, 0.0, -2.35, 0.3, 1.78, -1.0], you: { x: 0.05, z: -1.2, ry: -0.7 }, dir: [0.12, 0.16, 1] },
      bottoms: { box: [-0.25, 0.25, -2.35, 1.95, 1.78, -1.0], you: { x: -0.2, z: -1.2, ry: 0.7 }, dir: [-0.12, 0.16, 1] },
      shoes: { box: [0.4, 0.0, -2.1, 2.62, 1.95, -0.6], you: { x: 0.6, z: -1.4, ry: 0.9 }, her: { x: 0.95, z: 0.25, ry: -0.4 }, dir: [-1, 0.25, 0.6] },
    },
    tabView: { tops: 'tops', bottoms: 'bottoms', shoes: 'shoes', bags: 'shoes' },
  },
  {
    id: 'build', name: 'Build', kicker: 'Height and frame', tabs: ['body'],
    you: { x: 1.0, z: -0.95, ry: 0.3 }, her: { x: -1.5, z: -0.6, ry: 0.6 },
    views: {
      room: { box: [-2.05, 0.4, -2.4, 2.05, 2.25, -1.3], you: { x: 0.95, z: -1.5, ry: 0.2 }, her: { x: -1.3, z: -1.25, ry: 0.6 }, dir: [0, 0.08, 1] },
      book: { box: [0.85, 0.82, -1.55, 2.35, 1.92, -0.75], you: { x: 1.0, z: -0.95, ry: 0.3 }, dir: [-0.05, 0.62, 1] },
      weight: { box: [-0.12, 0.05, -2.3, 1.0, 2.0, -1.6], you: { x: 0.297, z: -1.95, ry: 0 }, her: { x: -1.5, z: -1.0, ry: 0.9 }, dir: [-0.2, 0.18, 1] },
      height: { box: [-1.1, 0.05, -2.4, -0.05, 2.15, -1.9], you: { x: -0.55, z: -2.2, ry: 0 }, her: { x: 1.0, z: -0.3, ry: -0.9 }, dir: [0.2, 0.12, 1] },
    },
    tabView: { body: 'book' },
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
  const out = { posterSpots: [], displays: {}, gauges: {}, floors: [] };
  const group = (bay, x, y, z, ry = 0, name = '') => {
    const g = new THREE.Group(); g.name = name; g.position.set(wx(bay, x), y, z); g.rotation.y = ry; bays[bay].add(g); return g;
  };
  const P = (bay, id, x, y, z, o = {}) => put(id, wx(bay, x), y, z, { parent: bays[bay], ...o });
  // a wall sconce (y: its plate's middle), a frame on the back wall (y: its middle)
  const sconce = (bay, x, y, z = Z0, ry = 0) => P(bay, 'salon_sconce', x + Math.sin(ry) * 0.1275, y - 0.056, z + Math.cos(ry) * 0.1275, { ry });
  const FR = { frame_fancy2: [0.771, 0.088], dc_frame_painting: [0.464, 0.02], dc_frame3: [0.502, 0.03] }; // (height, depth)
  const frame = (bay, id, x, y, z = Z0, ry = 0, s = 1) => { const [h, d] = FR[id], o = (d * s) / 2 + 0.004; return P(bay, id, x + Math.sin(ry) * o, y - (h * s) / 2, z + Math.cos(ry) * o, { ry, s }); };

  // a look book open on its lectern (a page a style, both pages a pick), its pager at the lectern's foot
  const book = (bay, id, x, z, ry, tab, title, filter = null) => {
    const g = group(bay, x, 0, z, ry, id + '-lectern');
    put('salon_lectern', 0, 0, 0, { parent: g });
    const T = THREE.MathUtils.degToRad(22);
    const b = new THREE.Group(); b.name = id + '-book'; b.position.set(0, 1.002, -0.0115); b.rotation.x = T; g.add(b);
    put('salon_book', 0, 0, 0, { parent: b });
    const spots = [-1, 1].map((side) => {
      const holder = new THREE.Group(); holder.position.set(side * 0.14, 0.0322, 0); b.add(holder);
      return { holder, base: null, anchor: holder, side };
    });
    const pager = new THREE.Vector3(0, 0.62, 0.2).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry).add(g.position);
    out.displays[id] = { id, room: bay, tab, slot: null, kind: 'book', title, filter, book: b, spots, pager, groups: [g], page: 0, perPage: 2 };
  };
  // tinted bottles in a row (a shelf of the dye rack, the trolley's tray): their glass (or powder) takes the colour
  const bottles = (parent, model, xs, y, z, tint, scale = 1) => xs.map((bx) => {
    const holder = new THREE.Group(); holder.position.set(bx, y, z); parent.add(holder);
    const base = put(model, 0, 0, 0, { parent: holder, s: scale });
    return { holder, base, anchor: holder, tint, home: holder.position.clone() };
  });

  // ---------------------------------------------------------------- the hair bay: the look book, the dye shelf, the lounge
  // the back wall: the sofa under the poster (two sconces either side), the chest of drawers under the dye rack and a
  // framed print over that, the oval mirror over the dryer
  P('hair', 'sofa_02', -1.35, 0, Z0 + 0.41, { s: 0.88 });
  out.posterSpots.push({ x: wx('hair', -1.35), y: 1.62, z: Z0 + 0.012, ry: 0, parent: bays.hair });
  sconce('hair', -2.0, 1.62); sconce('hair', -0.7, 1.62);
  P('hair', 'stool_wood2', -0.3, 0, Z0 + 0.36, { ry: 0.3, s: 1.1 });
  P('hair', 'plant_pot4', -0.3, 0.2, Z0 + 0.36, { ry: 0.6 });
  P('hair', 'drawer_vintage', 0.78, 0, Z0 + 0.28, { s: 0.52 });
  P('hair', 'vase_ceramic', 0.48, 0.567, Z0 + 0.25, { s: 0.6, ry: 0.4 });
  P('hair', 'clock_mantel', 1.08, 0.567, Z0 + 0.22, { ry: -0.1 });
  const rack = group('hair', 0.78, 0.9, Z0 + 0.065, 0, 'dye-rack');
  put('salon_dyerack', 0, 0, 0, { parent: rack });
  const DX6 = [-0.375, -0.225, -0.075, 0.075, 0.225, 0.375], DX5 = [-0.3, -0.15, 0, 0.15, 0.3];
  out.displays.dye = {
    id: 'dye', room: 'hair', tab: 'hairCol', slot: null, kind: 'bottle', title: 'Hair dye', tintMat: 'dyeglass',
    spots: [...bottles(rack, 'salon_dye', DX6, 0.3, -0.005, 'dyeglass'), ...bottles(rack, 'salon_dye', DX5, 0.04, -0.005, 'dyeglass')], groups: [rack],
  };
  frame('hair', 'frame_fancy2', 0.78, 1.98, Z0, 0, 0.8);
  P('hair', 'mirror', 1.95, 1.08, Z0 + 0.016);
  P('hair', 'salon_dryer', 2.2, 0, -1.65, { ry: -Math.PI / 2 });
  P('hair', 'chair_green', 1.86, 0, -1.65, { ry: -Math.PI / 2 });
  P('hair', 'plant_monstera', -2.2, 0, -0.45, { ry: 0.6 });
  P('hair', 'salon_rug', 0.1, 0, -1.1, { s: 0.85 });
  book('hair', 'hairbook', -0.22, -1.25, 0.22, 'hair', 'Hairstyles');
  P('hair', 'lamp_pendant', 0, ROOM.h - 0.5, -1.0);

  // ---------------------------------------------------------------- the chair: the face book and the colour trolley
  // (the chair, the dresser and the rest of its bay are the set's: src/dressing/salon.js)
  book('chair', 'facebook', 0.98, -1.28, -0.5, 'face', 'Eyes, brows, cheeks', (it) => it.kind === 'base');
  const trolley = group('chair', 1.38, 0, -0.32, -0.45, 'trolley');
  put('wagon_trolley', 0, 0, 0, { parent: trolley });
  const TY = 0.8; // (the trolley's top tray)
  const VX = [-0.33, -0.22, -0.11, 0, 0.11, 0.22, 0.33];
  out.displays.vials = {
    id: 'vials', room: 'chair', tab: 'face', view: 'tones', slot: null, kind: 'bottle', title: 'Eye colour', filter: (it) => it.key === 'eyeCol', tintMat: 'dyeglass',
    spots: bottles(trolley, 'salon_vial', VX, TY, -0.12, 'dyeglass', 1.25), groups: [trolley],
  };
  out.displays.compacts = {
    id: 'compacts', room: 'chair', tab: 'skin', slot: null, kind: 'bottle', title: 'Skin tone', tintMat: 'powder',
    spots: bottles(trolley, 'salon_compact', VX, TY, 0.09, 'powder', 1.15), groups: [trolley],
  };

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
  // under the long mirror: a little chest with a bust (wearing nothing yet), a vase; the coat stand by the door, a
  // stool, the rug, a framed print and a sconce on the left-hand partition
  P('hats', 'drawer_vintage', 2.12, 0, Z0 + 0.27, { s: 0.48 });
  P('hats', 'bust_marble', 1.98, 0.524, Z0 + 0.2, { ry: -0.35, s: 0.82 });
  P('hats', 'vase_brass', 2.38, 0.524, Z0 + 0.18, { s: 0.55 });
  P('hats', 'salon_coatstand', 2.25, 0, -0.35, { ry: -0.6 });
  P('hats', 'dc_stool_painted', -1.6, 0, -0.75, { ry: 0.5 });
  P('hats', 'salon_rug', 0.1, 0, -1.05, { s: 0.9 });
  const XLp = ROOM.x0 + 0.07;
  frame('hats', 'dc_frame_painting', XLp, 1.62, -1.1, Math.PI / 2);
  sconce('hats', XLp, 1.66, -0.5, Math.PI / 2);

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
  // garment bags on the left-hand partition in the back corner, shoe boxes stacked by the shoe shelf, a stool at the
  // counter, the rug, sconces over the rails and a framed print between them
  for (const [gz, gy, rot] of [[-2.12, 2.2, 0.08], [-1.92, 2.17, -0.05]]) P('clothes', 'salon_garmentbag', XL + 0.06, gy - 1.0476, gz, { ry: Math.PI / 2 + rot });
  for (const [bx, by, bz, r] of [[1.98, 0, -2.2, 0.04], [1.97, 0.122, -2.21, -0.1], [1.99, 0.244, -2.19, 0.14], [XL + 0.3, 0.912, -1.62, 0.2]]) P('clothes', 'salon_shoebox', bx, by, bz, { ry: Math.PI / 2 + r });
  P('clothes', 'stool_bar_round', -1.55, 0, -1.3, { ry: 0.4 });
  P('clothes', 'salon_rug', 0.0, 0, -0.95, { s: 0.95 });
  sconce('clothes', -1.1, 2.06); sconce('clothes', 0.95, 2.06);
  frame('clothes', 'dc_frame3', -0.08, 2.02, Z0, 0, 0.7);

  // ---------------------------------------------------------------- the build bay: the scale, the height rule, the book
  // the height rule against the back wall (you stand on its footboard, the headpiece comes down onto your head), the
  // column scale beside it (you stand on its platform, the dial on its column at your right hand); the build book by
  // the cheval glass; the folding screen, a bench, sconces, a framed print, a plant
  const RX = -0.55, SX = 0.45, SZ = Z0 + 0.45;
  const rule = group('build', RX, 0, Z0 + 0.174, 0, 'height-rule');
  put('salon_stadiometer', 0, 0, 0, { parent: rule });
  const head = put('salon_stadhead', 0, 1.8, 0, { parent: rule });
  const ruleFloor = { x: wx('build', RX), z: Z0 + 0.178, hw: 0.21, hd: 0.14, y: 0.036 };
  out.floors.push(ruleFloor);
  out.gauges.rule = { id: 'rule', room: 'build', view: 'height', kind: 'rule', group: rule, head, foot: 0.036, y0: 0.8, y1: 2.0, faceZ: -0.1455, title: 'Height rule', floor: ruleFloor };
  const sc = group('build', SX, 0, SZ, 0, 'scale');
  put('salon_scale', 0, 0, 0, { parent: sc });
  const pivot = new THREE.Group(); pivot.position.set(0.207, 1.3, 0.002); sc.add(pivot);
  put('salon_needle', 0, -0.03, 0.004, { parent: pivot });
  const scaleFloor = { x: wx('build', SX - 0.153), z: SZ, hw: 0.2, hd: 0.18, y: 0.072 };
  out.floors.push(scaleFloor);
  out.gauges.scale = { id: 'scale', room: 'build', view: 'weight', kind: 'scale', group: sc, pivot, centre: new THREE.Vector3(0.207, 1.3, 0.0), title: 'The scale', floor: scaleFloor };
  sconce('build', -1.25, 1.7); sconce('build', 1.25, 1.7);
  frame('build', 'frame_fancy2', 1.25, 1.22, Z0, 0, 0.62);
  P('build', 'screen_folding', -1.9, 0, Z0 + 0.62, { ry: 0.4 });
  P('build', 'bench_jp', -2.2, 0, -0.75, { ry: Math.PI / 2 });
  P('build', 'salon_cheval', 2.05, 0, -1.75, { ry: -0.75 });
  P('build', 'plant_monstera', 2.2, 0, -0.35, { ry: 1.0 });
  P('build', 'table_side_tall', -1.75, 0, -1.15, { ry: 0.3 });
  P('build', 'gramophone', -1.75, 0.761, -1.15, { ry: 0.9, s: 0.9 });
  P('build', 'salon_rug', 0.3, 0, -1.15, { s: 0.85 });
  book('build', 'buildbook', 1.45, -1.25, -0.25, 'body', 'Builds');
  P('build', 'lamp_pendant', 0, ROOM.h - 0.5, -1.0);
  return out;
}
