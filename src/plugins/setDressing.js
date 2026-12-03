// Set dressing for the spots that looked lazy (the owner: "some parts look too lazy, deco them with a lot more furniture
// and deco from Poly Haven etc."): lived-in clutter, furniture and wall things round the edges of the places you walk
// through, all real models: Poly Haven CC0 furniture and props converted with lowpix (art/lowpix/world/world.json, the
// `dc_*` items) and the existing library (Poly Haven CC0 / Sketchfab CC BY conversions and our own); credits in
// CREDITS.md. Survey, ranking and before / after shots: shots/decor/ (tools/decor-views.mjs).
//   outside   model-only props (src/data/props/decor.js) through the town's prop instancer (as in worldDressing.js):
//             one InstancedMesh per model, culled to the view (src/world/propCull.js), the small things physical
//             (src/game/PropPhysics.js); behind the near-side houses they go in the town's 'park' zone (hidden from
//             the lane). Big things block the player. Never on a walking line, a door, a gate or a machine slot.
//   inside    instanced (src/kit/place.js LpInstances) into the place's group the first time you walk in (never at
//             boot), with that room's interior materials; big furniture blocks the player and, in the annex and the
//             Kaikan, the customers' walk grid (src/growth/crowd.js NavGrid).
// `?nodecor` in the URL leaves all of it out (before / after shots and perf).
import * as THREE from 'three';
import { LpInstances } from '../kit/place.js';
import { LP_WORLD, lpAsset } from '../kit/lowpixWorld.js';
import { preloadAssets } from '../kit/assets.js';
import { hasProp, maskPropMaterials, propSize } from '../world/props.js';

const PI = Math.PI, H = PI / 2;
export const DECOR_OFF = typeof location !== 'undefined' && /[?&]nodecor\b/.test(location.search);

// ------------------------------------------------------------------ outside: [prop id, x, y, z, ry, opts?]
// opts: block (the player bumps into it), zone ('park': only drawn round the passage, the park and the back street),
// scale, shadow (casts)
const P_ = { zone: 'park' }, PB = { zone: 'park', block: true };
const OUTSIDE = [
  // ---- 1, 2. the railway underpasses (x 26..36 each side, mirrored): their mouths are lit for a few metres, then pitch
  // black. Two old bicycles parked end to end against the back of the raised walkway behind the rail (z 11.65..12.6,
  // y 0.2; the westbound walkers keep to z <= 11.4), a cable cabinet further in, a meter box high on the south wall (the
  // eastbound walkers brush that wall: nothing on its floor)
  ...[-1, 1].flatMap((sx) => [
    ['bicycle', sx * 27.4, 0.2, 12.375, sx > 0 ? PI : 0, { scale: 0.97 }],
    ['bicycle', sx * 29.5, 0.2, 12.375, sx > 0 ? 0 : PI, { scale: 0.95 }],
    ['dcx_utility_box', sx * 30.95, 0.2, 12.37, PI],
    ['dcx_elec_meter', sx * 27.9, 1.95, 6.64, 0],
  ]),
  // ---- 11. the west end of the lane: an ashtray stand by the tobacco shop, a bicycle against the block wall short of
  // the underpass (clear of the mailbox), a cone at its mouth; across the road a vegetable box by the house
  ['dcx_ashtray_stand', -21.3, 0, 5.62, 0.2, { block: true }],
  ['mamachari', -23.95, 0, 5.78, H + 0.05, { block: true }],
  ['dcx_cone', -25.5, 0, 5.85, 0.3],
  ['dcx_styro_box', -22.95, 0, 14.66, PI, { block: true }],
  // ---- 12. the east end: a pot plant and a plant bench of pots in front of the bamboo fence, a cone at the underpass
  // mouth
  ['lp_plant_pot1', 23.35, 0, 5.62, 0.4, { scale: 0.85, block: true }],
  ['dcx_plant_bench', 24.45, 0, 5.48, 0, { block: true }],
  ['dcx_pot_small', 23.95, 0.66, 5.49, 0.6],
  ['dcx_clay_pot', 24.42, 0.66, 5.48, -0.4, { scale: 0.9 }],
  ['dcx_cactus_pot', 24.88, 0.66, 5.47, 0.3, { scale: 0.85 }],
  ['dcx_cone', 25.42, 0, 5.85, 0],
  // ---- 6. the passage (alley A2, x 9.8..11.3): a 0.9 m walk kept clear down the middle. West side (NE1, on the drain
  // lids, y 0.012): pots, a cactus bowl, the bucket set and a broom by the twin-tub, bottle crates at the turn; east
  // side (NE2): two styrofoam vegetable boxes under the cat's window, a bucket by the AC; pot plants on the low walls
  ['lp_plant_pot2', 10.04, 0.012, 1.0, 0, { ...PB, scale: 0.68 }],
  ['dcx_clay_pot', 9.98, 0.012, 0.42, 0.3, P_],
  ['dcx_cactus_pot', 10.0, 0.012, 0.08, 1.1, P_],
  ['dc_rubber_boots', 10.0, 0.012, -0.62, H, { ...P_, scale: 0.8 }],
  ['dcx_wash_bucket', 9.95, 0.012, -2.64, H, PB],
  ['dcx_broom', 9.87, 0.012, -3.42, H + 0.08, P_],
  ['lp_crate_plastic', 10.0, 0.012, -3.95, 0.06, PB],
  ['lp_crate_plastic', 10.0, 0.276, -3.96, -0.08, P_],
  ['dcx_styro_box', 11.07, 0, 3.0, -H, PB],
  ['dcx_styro_box', 11.07, 0, 2.48, -H + 0.03, PB],
  ['gg_bucket', 11.03, 0, -2.4, 0, PB],
  ['dcx_pot_small', 9.725, 1.37, 4.72, 0.2, P_],
  ['dcx_cactus_pot', 9.725, 1.37, 4.28, 0.9, { ...P_, scale: 0.7 }],
  ['dcx_clay_pot', 9.725, 1.37, 3.86, -0.3, { ...P_, scale: 0.8 }],
  ['dcx_bonsai', 9.725, 1.37, 2.0, H, { ...P_, scale: 0.55 }],
  ['dcx_pot_small', 11.375, 1.37, 4.6, 1.3, P_],
  ['dcx_clay_pot', 11.375, 1.37, 4.2, 0.4, { ...P_, scale: 0.8 }],
  // ---- 7. the plaza by the vending machines: a bench against NE2's back-garden wall, an ashtray stand by the can
  // bin, a pot plant in the corner of the turn, the can recycling cage beside the machines
  ['dcx_engawabench', 14.3, 0, -3.79, PI, PB],
  ['dcx_ashtray_stand', 12.75, 0, -3.73, 0.3, PB],
  ['lp_plant_pot1', 11.78, 0, -3.8, 0.9, { ...PB, scale: 0.95 }],
  ['recycle_cage', 16.12, 0, -6.35, -H, PB],
  // ---- 4, 5. the back street (z -19.95..-17.75): its middle stays clear (the villa's gate, Rohan's walk). Along the
  // villa's wall: a plant bench with pots, its watering can and stool, two styrofoam vegetable boxes, the bin, a tied
  // bundle of cardboard and the bags out for collection by the pole; along the park fence: bicycles at the park exit, a
  // chair; at the dead end, cones, dumped tyres, a tub and a box of junk by the barricade
  ['dcx_plant_bench', 13.05, 0.012, -19.79, 0, PB],
  ['dcx_pot_small', 12.55, 0.672, -19.8, 0.4, P_],
  ['dcx_clay_pot', 12.98, 0.672, -19.79, 1.2, { ...P_, scale: 0.9 }],
  ['dcx_cactus_pot', 13.45, 0.672, -19.8, 0.2, { ...P_, scale: 0.85 }],
  ['dc_water_jar', 11.92, 0.012, -19.66, 0.1, PB],
  ['dcx_watering_can', 12.55, 0.012, -19.47, H + 0.1, P_],
  ['dc_stool', 14.22, 0.012, -19.62, 0.3, PB],
  ['dcx_styro_box', 14.95, 0.012, -19.72, 0.04, PB],
  ['dcx_styro_box', 15.42, 0.012, -19.72, -0.05, PB],
  ['lp_bin_metal', 18.3, 0, -19.66, 0.1, PB],
  ['dcx_cardboard_bundle', 18.85, 0.012, -19.7, 0.05, P_],
  ['dcx_trash_bag', 19.3, 0.012, -19.68, 0, P_],
  ['dcx_trash_bag_b', 19.8, 0.012, -19.69, 0, P_],
  ['mamachari', 20.15, 0, -18.12, -H + 0.02, PB],
  ['bicycle', 22.2, 0, -18.04, PI + 0.02, PB],
  ['dc_monobloc', 23.62, 0, -18.15, PI + 0.25, PB],
  ['gg_tyres', 24.5, 0, -18.25, 0, PB],
  ['dcx_cone', 25.1, 0, -18.2, 0, P_],
  ['dcx_cone', 25.1, 0, -19.6, 0, P_],
  ['dc_tub_wood', 22.55, 0, -19.55, 0.4, { ...PB, scale: 0.8 }],
  ['dcx_junk_box', 24.42, 0, -19.5, 0.15, PB],
  // ---- 3. the vacant lot (not walkable): oil drums against the railway wall, crates, a worker's chair facing the pipes,
  // an old car under a cover parked across the back and a dumped fridge beside it
  ['dc_drum_blue', 25.5, 0.01, -21.2, 0.4, P_],
  ['dc_drum_plastic', 24.75, 0.01, -21.38, -0.6, P_],
  ['lp_crate_plastic', 20.78, 0.01, -22.4, 0.1, P_],
  ['lp_crate_plastic', 20.78, 0.274, -22.42, -0.06, P_],
  ['lp_crate_plastic2', 21.3, 0.01, -22.5, 0.25, P_],
  ['dcx_chair_folding', 22.05, 0.01, -21.35, PI - 0.5, P_],
  ['dc_covered_car', 23.7, 0.01, -26.2, H, { ...P_, shadow: true }],
  ['dcx_fridge_old', 20.85, 0.01, -26.6, 0.2, P_],
];

// ------------------------------------------------------------------ inside
// per place: origin (the place's world origin), items [model id, x, y, z (local), ry, opts?]
// opts: h (height in m: scaled to it) | s (scale), block (the player and the customers walk round it), pad (m)
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const B_ = { block: true };
const INSIDE = {
  // ---- 10. Ramen Yamada (src/places/ramen/Ramen.js; room x -3..3, z -2.5..2.5, the customers' side z > -0.2, the door
  // x 1.45..2.35 in the front wall): a red waiting bench (magazines under it) and a shelf of comics along the bare front
  // wall (a radio on top), the kitchen benches stocked (rice cooker, flask, stock pot, kettle, jars and teapot on top;
  // crates and noodle boxes on the low shelves), a wall shelf of pickle jars over the washing-up table
  ramen: {
    origin: V3(120, 0, -80),
    items: [
      ['dc_bench_red', -1.3, 0, 2.27, PI, { s: 0.75, block: true }], ['books_old', -1.55, 0.158, 2.27, PI + 0.1], ['books_stack', -1.1, 0.158, 2.28, PI - 0.15],
      ['shelf_open', -0.05, 0, 2.27, PI, B_],
      ['books_stack', -0.33, 0.06, 2.27, PI + 0.05], ['books_old', 0.17, 0.06, 2.27, PI - 0.1],
      ['books_old', -0.27, 0.46, 2.27, PI + 0.08], ['books_old', -0.27, 0.58, 2.27, PI - 0.06], ['books_stack', 0.25, 0.46, 2.27, PI],
      ['books_stack', -0.36, 0.86, 2.27, PI - 0.12], ['books_stack', -0.13, 0.86, 2.27, PI + 0.1], ['books_old', 0.22, 0.86, 2.27, PI],
      ['books_old', -0.2, 1.26, 2.27, PI + 0.04], ['books_stack', 0.3, 1.26, 2.27, PI - 0.08],
      ['radio_old', 0.12, 1.57, 2.3, PI + 0.15],
      ['ricecooker_old', -0.5, 0.86, -2.24, 0.2], ['thermos', -0.15, 0.86, -2.3, 0.5], ['stock_pot', 0.42, 0.86, -2.22, -0.3],
      ['kettle', -1.45, 0.86, -2.24, 0.4], ['mk_jar_pickle', 1.22, 0.86, -2.3, 0], ['mk_jar_pickle', 1.38, 0.86, -2.32, 0.6], ['teapot_jp', 1.62, 0.86, -2.26, -0.5],
      ['crate_plastic', -0.55, 0.18, -2.2, H + 0.05], ['box_cardboard', 0.35, 0.18, -2.22, H - 0.04, { s: 0.85 }],
      ['crate_plastic', -1.6, 0.18, -2.2, H - 0.08], ['box_cardboard', 1.75, 0.18, -2.2, H + 0.06, { s: 0.85 }],
      ['shelf_wall', -2.85, 1.55, -1.0, H],
      ['mk_jar_pickle', -2.85, 1.7, -1.38, 0.3], ['mk_jar_pickle', -2.84, 1.7, -1.18, -0.4], ['mk_jar_ramen', -2.86, 1.7, -0.98, 0], ['mk_jar_ramen', -2.85, 1.7, -0.86, 0.5], ['teapot_jp', -2.84, 1.7, -0.62, 1.2],
    ],
  },
  // ---- 9. the annex, once it's renovated (src/growth/annex/Annex.js; x -2.45..2.45, z -2.9..2.9, six machine spots on
  // the left and back walls, the old counter at the front right): a plant in the back corner under an old painting, a
  // broom and a dustpan by the back door, a pot plant and the fire extinguisher box by the shutter, a clock over the back
  // spots, a radio on the counter
  annex: {
    origin: V3(175, 0, -70),
    when: (g) => !!g.growth?.annex?.open,
    items: [
      ['plant_monstera', -2.02, 0, -2.48, 0.4, { s: 0.82, block: true }],
      ['broom', 2.37, 0, -2.42, -H, { h: 1.3 }],
      ['dustpan', 2.2, 0, -1.95, -H + 0.3],
      ['plant_pot2', -2.2, 0, 2.55, 0.5, { h: 0.55, block: true }],
      ['fire_box', -2.22, 0.95, 2.77, PI],
      ['pendulum_clock', 0.05, 1.86, -2.84, 0],
      ['dc_frame_painting', -1.55, 1.45, -2.875, 0], // (the painted wall strips stand 1 cm off the wall: z -2.89)
      ['radio_old', 1.32, 0.881, 2.62, PI + 0.2],
    ],
  },
};
// ---- 8. the Kaikan floors (src/growth/mall/; zone-local x -13..13, z -9..9; machines line the walls and the player's
// spots, the islands, escalators, lift and centrepiece keep their room): pot plants in the gaps between the machine
// runs and either side of the window benches, a bin and an ashtray stand by the escalator foot, and on 1F a rest corner
// under the display window (a bench between two plants, a bin) and plants by the info counter
const mallFloor = (n) => {
  const plant = (x, z, ry) => ['plant_pot1', x, 0, z, ry, { h: 1.05, block: true }];
  const items = [
    plant(-10.33, -8.52, 0.3), plant(-5.6, -8.52, 1.9), plant(-12.52, -5.02, 2.6),
    ['trash_basket', -12.62, 0, -6.95, 0, B_],
  ];
  if (n === 1) {
    items.push(
      ['bench_station', -7.0, 0, 8.42, PI, B_], plant(-8.42, 8.55, 0.8), plant(-5.58, 8.55, -0.6),
      ['trash_basket', -4.55, 0, 8.62, 0, B_], ['ashtray_stand', -9.15, 0, 8.66, 0.4, B_],
      ['plant_monstera', 10.65, 0, 8.4, -0.5, { s: 0.9, block: true }], ['plant_monstera', 4.05, 0, 8.42, 0.7, { s: 0.85, block: true }],
      ['trash_basket', 6.5, 0, 5.05, 0, B_], ['ashtray_stand', 6.92, 0, 5.05, -0.3, B_],
    );
  } else {
    items.push(plant(-8.62, 8.5, 0.5), plant(-5.38, 8.5, 2.2), plant(5.38, 8.5, -1.1), plant(8.62, 8.5, 1.4));
  }
  return { origin: null, zone: 'mall' + n, items };
};
for (const n of [1, 2, 3, 4]) INSIDE['mall' + n] = mallFloor(n);

/** Model scale for an item: opts.s, or opts.h over the model's own height. */
function scaleOf(id, o) {
  if (o.s) return o.s;
  const sz = LP_WORLD[id]?.size;
  return o.h && sz ? o.h / sz[1] : 1;
}
/** The rotated footprint of a model (half extents in x, z), padded. */
function footprint(id, s, ry, pad = 0.03) {
  const sz = LP_WORLD[id]?.size || [0.5, 0.5, 0.5];
  const hx = sz[0] * s / 2, hz = sz[2] * s / 2, c = Math.abs(Math.cos(ry)), sn = Math.abs(Math.sin(ry));
  return [hx * c + hz * sn + pad, hx * sn + hz * c + pad];
}

const mine = new Set(); // the player obstacles this pass added (the audit skips them)
const meshes = []; // the instanced meshes this pass made (the perf A/B: dbg.decor.toggle)
const placed = []; // every piece placed, in world space (the float check)

function dressOutside(game) {
  const town = game.garage?.town;
  if (!town?.prop) return 0;
  const obs = game.player.obstacles, n0 = obs.length;
  const doors = (town.doors || []).flatMap((d) => [d.pos, d.gate]).filter(Boolean);
  const shadowed = new Set();
  let n = 0;
  for (const [id, x, y, z, ry, o = {}] of OUTSIDE) {
    if (!hasProp(id)) continue;
    if (doors.some((p) => Math.abs(p.x - x) < 0.75 && Math.abs(p.z - z) < 0.9)) { console.warn('setDressing: spot by a door skipped', id, x, z); continue; }
    town.prop(id, x, y, z, ry, { block: o.block, scale: o.scale, zone: o.zone ?? null, pad: o.pad });
    const sz = propSize(id), sc = o.scale || 1;
    placed.push({ where: 'outside', id, x, y, z, ry, hx: sz.x * sc / 2, hz: sz.z * sc / 2, name: 'props:' + id });
    if (o.shadow) shadowed.add('props:' + id);
    n++;
  }
  for (let i = n0; i < obs.length; i++) { obs[i].tag ||= 'decor:outside'; mine.add(obs[i]); }
  const c0 = town.cull?.list.length || 0;
  town.flushProps();
  meshes.push(...(town.cull?.list.slice(c0) || []).map((e) => e.im));
  if (shadowed.size) town.group.traverse((m) => { if (m.isInstancedMesh && shadowed.has(m.name)) m.castShadow = true; });
  maskPropMaterials(town.group);
  return n;
}

/** The interior: its group, material variant and (annex, Kaikan floors) the customers' walk grid. */
function placeKit(game, where) {
  const P = game.places, d = P?.list[where];
  if (!d?.group) return null;
  const G = game.growth;
  const zone = { home103: G?.home?.zone, annex: G?.annex?.zone, mall1: G?.mall?.zones?.[1], mall2: G?.mall?.zones?.[2], mall3: G?.mall?.zones?.[3], mall4: G?.mall?.zones?.[4] }[where] || null;
  const nav = where === 'annex' ? G?.annex?.nav : /^mall\d$/.test(where) ? G?.mall?.navs?.[+where.slice(4)] : null;
  return { group: d.group, mat: zone ? (m) => zone.mat(m) : (m) => P.mat(m), nav, origin: zone?.o || null };
}

function dressInside(game, where, spec) {
  const kit = placeKit(game, where);
  if (!kit) return false;
  const O = spec.origin || kit.origin, pl = game.player, L = new LpInstances();
  if (!O) return false;
  for (const [id, x, y, z, ry = 0, o = {}] of spec.items) {
    if (!LP_WORLD[id]) continue;
    const s = scaleOf(id, o);
    L.add(id, O.x + x, O.y + y, O.z + z, { ry, s });
    const sz = LP_WORLD[id].size;
    placed.push({ where, id, x: O.x + x, y: O.y + y, z: O.z + z, ry, hx: sz[0] * s / 2, hz: sz[2] * s / 2, name: 'lp:lowpix/world/' + id });
    if (o.block) {
      const [ex, ez] = footprint(id, s, ry, o.pad ?? 0.03);
      mine.add(pl.addObstacle(O.x + x - ex, O.x + x + ex, O.z + z - ez, O.z + z + ez, 'decor:' + where));
      kit.nav?.block(x - ex, x + ex, z - ez, z + ez, 0.15);
    }
  }
  const before = new Set(kit.group.children);
  L.build(kit.group, { cast: false, receive: true, mat: kit.mat });
  // (the instanced meshes are added as each model loads: name them for the audits)
  const tag = () => kit.group.children.forEach((c) => { if (!before.has(c) && c.name?.startsWith('lp:') && !c.userData.decor) { c.userData.decor = where; meshes.push(c); } });
  setTimeout(tag, 3000); setTimeout(tag, 15000);
  return true;
}

export function install(game) {
  if (DECOR_OFF) return;
  dressOutside(game);
  // the rooms' models fetched a little after boot (most are shared with other rooms and already in memory), so a room's
  // dressing is complete the moment you walk in
  setTimeout(() => preloadAssets([...new Set(Object.values(INSIDE).flatMap((s) => s.items.map(([id]) => id)))].filter((id) => LP_WORLD[id]).map(lpAsset)), 4000);
  const done = new Set();
  const dress = (where) => {
    if (!where || done.has(where) || !INSIDE[where] || INSIDE[where].when?.(game) === false) return;
    if (dressInside(game, where, INSIDE[where])) done.add(where);
  };
  game.events.on('place', ({ where }) => dress(where));
  dress(game.places?.where);
  // debug: what was dressed, and an overlap audit (window.dbg.decor.audit())
  const attach = (k = 0) => { if (window.dbg) window.dbg.decor = { outside: OUTSIDE.length, inside: Object.fromEntries(Object.entries(INSIDE).map(([w, s]) => [w, s.items.length])), done, audit: () => audit(game), float: (w) => floatCheck(game, w), placed, toggle: (on) => toggle(on) }; else if (k < 50) setTimeout(() => attach(k + 1), 200); };
  if (typeof window !== 'undefined') attach();
}

/** Shows or hides everything this pass added (taken out of and put back into its parent), for a perf A/B in one scene. */
const parked = new Map();
function toggle(on) {
  for (const m of meshes) {
    if (!on && m.parent) { parked.set(m, m.parent); m.removeFromParent(); } else if (on && parked.has(m)) { parked.get(m).add(m); parked.delete(m); }
  }
  return meshes.length;
}

/** Overlap audit of the outside pieces: each one's rotated footprint (and height) against the player obstacles this pass
 *  did not add (walls, machines, furniture), every other prop instance near it, the walkers' lines and the doors.
 *  Returns one line per clash (touching within 2 cm is fine). */
function audit(game) {
  const town = game.garage?.town, out = [], tol = 0.02;
  if (!town) return out;
  const items = OUTSIDE.filter(([id]) => hasProp(id)).map(([id, x, y, z, ry, o = {}]) => {
    const sz = propSize(id), s = o.scale || 1, c = Math.abs(Math.cos(ry)), sn = Math.abs(Math.sin(ry));
    const ex = (sz.x * c + sz.z * sn) * s / 2, ez = (sz.x * sn + sz.z * c) * s / 2;
    return { id, x, y, z, x0: x - ex, x1: x + ex, z0: z - ez, z1: z + ez, y1: y + sz.y * s };
  });
  const hit = (a, b) => a.x0 < b.x1 - tol && a.x1 > b.x0 + tol && a.z0 < b.z1 - tol && a.z1 > b.z0 + tol;
  // the lane walkers (src/world/Pedestrians.js spawn): eastbound z 6.75..7.55 (a partner 0.62 further out), westbound
  // z 10.75..11.4 (a partner 0.62 further in), tunnel to tunnel; 0.25 m for the body
  const bands = [[6.75 - 0.25, 7.55 + 0.62 + 0.25], [10.75 - 0.62 - 0.25, 11.4 + 0.25]], LX = 35;
  for (const a of items) {
    for (const o of game.player.obstacles) {
      if (a.y >= 1.0) break; // (on a wall top, hung on a wall: above the walls' and machines' footprints)
      if (mine.has(o) || !o.enabled || o.maxX - o.minX > 30 || o.maxZ - o.minZ > 30) continue;
      if (hit(a, { x0: o.minX, x1: o.maxX, z0: o.minZ, z1: o.maxZ })) out.push(`${a.id} @${a.x},${a.z} in obstacle ${o.tag || ''} [${o.minX.toFixed(2)},${o.maxX.toFixed(2)}]x[${o.minZ.toFixed(2)},${o.maxZ.toFixed(2)}]`);
    }
    for (const b of items) if (b !== a && b.id + b.x + b.z > a.id + a.x + a.z && hit(a, b) && a.y < b.y1 - tol && b.y < a.y1 - tol) out.push(`${a.id} @${a.x},${a.z} overlaps ${b.id} @${b.x},${b.z}`);
    if (a.y < 1.9) for (const [z0, z1] of bands) if (a.x1 > -LX && a.x0 < LX && a.z0 < z1 && a.z1 > z0) out.push(`${a.id} @${a.x},${a.z} in the walkers' band z ${z0.toFixed(2)}..${z1.toFixed(2)}`);
  }
  // the NPC walks (town.paths) and standing spots: 0.3 m of room round each
  const segs = Object.entries(town.paths || {}).flatMap(([k, P]) => P.slice(1).map((b, i) => [k, P[i], b]));
  const dRect = (a, x, z) => Math.hypot(Math.max(a.x0 - x, 0, x - a.x1), Math.max(a.z0 - z, 0, z - a.z1));
  for (const a of items) {
    for (const [k, p, q] of segs) {
      let d = Infinity;
      for (let t = 0; t <= 1.0001; t += 0.05) d = Math.min(d, dRect(a, p.x + (q.x - p.x) * t, p.z + (q.z - p.z) * t));
      if (d < 0.3) { out.push(`${a.id} @${a.x},${a.z} ${d.toFixed(2)} m from the ${k} walk`); break; }
    }
    for (const [k, sp] of Object.entries(town.spots || {})) { const d = dRect(a, sp.pos.x, sp.pos.z); if (d < 0.35) out.push(`${a.id} @${a.x},${a.z} ${d.toFixed(2)} m from spot ${k}`); }
  }
  // other props: instance bounds of every instancer (the culled ones from their full list)
  const m4 = new THREE.Matrix4(), bb = new THREE.Box3(), bases = new Map((town.cull?.list || []).map((e) => [e.im, e.base]));
  const ids = new Set(OUTSIDE.map(([id]) => id));
  game.scene.updateMatrixWorld(true);
  const ims = [];
  game.scene.traverse((o) => { if (o.isInstancedMesh && o.geometry) ims.push(o); });
  for (const im of ims) {
    if (/tree|sakura|foliage|grass|bush|hedge|utility_pole/i.test(im.name)) continue; // (a canopy's or a crossarm's box overhangs what is under it)
    const pid = im.name.replace(/^props:/, '').replace(/[@:].*$/, ''), own = ids.has(pid) ? items.filter((a) => a.id === pid) : null;
    if (!im.geometry.boundingBox) im.geometry.computeBoundingBox();
    const base = bases.get(im), n = base ? base.length / 16 : im.count;
    for (let i = 0; i < n; i++) {
      if (base) m4.fromArray(base, i * 16); else im.getMatrixAt(i, m4);
      m4.premultiply(im.matrixWorld);
      const tx = m4.elements[12], tz = m4.elements[14];
      if (own?.some((a) => Math.abs(a.x - tx) < 0.03 && Math.abs(a.z - tz) < 0.03)) continue; // one of ours (checked above)
      bb.copy(im.geometry.boundingBox).applyMatrix4(m4);
      const b = { x0: bb.min.x, x1: bb.max.x, z0: bb.min.z, z1: bb.max.z };
      for (const a of items) {
        if (!hit(a, b) || a.y >= bb.max.y - tol || bb.min.y >= a.y1 - tol) continue;
        out.push(`${a.id} @${a.x},${a.z} overlaps ${im.name} at ${((bb.min.x + bb.max.x) / 2).toFixed(2)},${((bb.min.z + bb.max.z) / 2).toFixed(2)}`);
      }
    }
  }
  return out;
}

/** Float check: a short ray down from just above each piece's base (its centre, four points round it, its corners) must meet
 *  something within 4 cm (the ground, a shelf, a wall top), or a ray sideways must meet a wall within 6 cm (things hung
 *  on walls). Pieces at ground level (y 0) stand on the ground. Returns one line per piece that hangs in the air. */
function floatCheck(game, where = null) {
  const out = [], ray = new THREE.Raycaster(), V = THREE.Vector3, hits = [];
  // every culled instance back in its buffer for the check (the culler rewrites them on the next frame)
  // (and the bounding sphere round all of them again, as the town's flush left it: the renderer's own frustum test uses it)
  for (const e of game.garage?.town?.cull?.list || []) { e.im.instanceMatrix.array.set(e.base); e.im.count = e.base.length / 16; e.im.visible = true; e.im.instanceMatrix.needsUpdate = true; e.im.computeBoundingSphere(); e.shown = null; }
  const roots = [];
  game.scene.traverseVisible((o) => { if ((o.isMesh || o.isInstancedMesh) && !o.isSkinnedMesh && o.geometry) roots.push(o); });
  const self = (h, p) => {
    if (!h.object.isInstancedMesh || h.instanceId == null || h.object.name !== p.name) return false;
    const m = new THREE.Matrix4(); h.object.getMatrixAt(h.instanceId, m); m.premultiply(h.object.matrixWorld);
    return Math.abs(m.elements[12] - p.x) < 0.03 && Math.abs(m.elements[14] - p.z) < 0.03 && Math.abs(m.elements[13] - p.y) < 0.03;
  };
  const cast = (o, d, far, p) => { ray.set(o, d); ray.far = far; hits.length = 0; ray.intersectObjects(roots, false, hits); return hits.find((h) => !self(h, p)); };
  game.scene.updateMatrixWorld(true);
  for (const p of placed) {
    if (where && p.where !== where) continue;
    if (p.y < 0.001) continue;
    const r = 0.06, down = new V(0, -1, 0), c = Math.cos(p.ry || 0), sn = Math.sin(p.ry || 0);
    const ax = Math.max(0, (p.hx || 0) - 0.03), az = Math.max(0, (p.hz || 0) - 0.03); // (the base's corners: a crate stacked on a crate rests on its rim)
    const pts = [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [ax, az], [-ax, az], [ax, -az], [-ax, -az]]
      .map(([dx, dz]) => new V(p.x + dx * c + dz * sn, p.y + 0.03, p.z - dx * sn + dz * c));
    if (pts.some((o) => cast(o, down, 0.07, p))) continue;
    const side = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => cast(new V(p.x, p.y + 0.1, p.z), new V(dx, 0, dz), 0.45, p));
    if (side) continue;
    out.push(`${p.where}: ${p.id} at ${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)} floats`);
  }
  return out;
}

// (exported for the audits)
export { OUTSIDE, INSIDE, footprint, scaleOf };
