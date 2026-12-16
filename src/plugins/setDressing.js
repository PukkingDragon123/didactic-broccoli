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
import { TUNNEL_LAMP_MODELS } from '../world/tunnelLamps.js';
import { LP_WORLD, lpAsset } from '../kit/lowpixWorld.js';
import { preloadAssets } from '../kit/assets.js';
import { hasProp, maskPropMaterials, propSize } from '../world/props.js';
import { printTexture, printUV, printRegions, printKeys } from '../gfx/printAtlas.js';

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
  // (round 2: a shopping cart, cans and a flattened box by the mouth, newspapers tied up further in, conduit along both
  // walls under the deck, a camera at the mouth; the bulkhead lamps: below)
  ...[-1, 1].flatMap((sx) => [
    ['dcx_cart', sx * 26.62, 0.2, 12.42, PI],
    ['dcx_cans', sx * 27.12, 0.2, 12.36, 0.4],
    ['dcx_cb_flat', sx * 27.2, 0.2, 11.95, 0.2],
    ['bicycle', sx * 28.45, 0.2, 12.375, sx > 0 ? PI : 0, { scale: 0.97 }],
    ['bicycle', sx * 30.5, 0.2, 12.375, sx > 0 ? 0 : PI, { scale: 0.95 }],
    ['dcx_utility_box', sx * 31.95, 0.2, 12.37, PI],
    ['dcx_news', sx * 32.95, 0.2, 12.27, H],
    ['dcx_elec_meter', sx * 27.9, 1.95, 6.64, 0],
    ...[0, 1, 2, 3, 4].map((k) => ['dcx_conduit', sx * (26.85 + k), 2.42, 6.62, 0]),
    ...[0, 1, 2, 3, 4, 5, 6].map((k) => ['dcx_conduit', sx * (26.85 + k), 2.38, 12.58, 0]), // (on to the deep lamp)
    ['dc_cctv', sx * 26.55, 2.85, 6.88, 0],
    // (a road drain stained round its lid)
    ['dcx_manhole', sx * 28.3, 0.002, 9.3, 0.2],
  ]),
  // (round 3) the bulkhead lamps, three in each underpass, lit day and night (src/world/tunnelLamps.js)
  ...TUNNEL_LAMP_MODELS,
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
  ['dcx_wash_bucket', 9.95, 0.012, -2.75, H, PB],
  ['dcx_broom', 9.87, 0.012, -3.42, H + 0.08, P_],
  ['lp_crate_plastic', 10.0, 0.012, -3.95, 0.06, PB],
  ['lp_crate_plastic', 10.0, 0.276, -3.96, -0.08, P_],
  ['dcx_styro_box', 11.07, 0, 3.08, -H, PB],
  ['dcx_styro_box', 11.07, 0, 2.42, -H + 0.03, PB],
  ['gg_bucket', 11.03, 0, -2.9, 0, PB], // (south of the twin tub's end: 0.6 m left to walk past it)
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
  ['lp_plant_pot1', 11.84, 0, -3.84, 0.9, { ...PB, scale: 0.95 }],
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
  ['dcx_styro_box', 14.9, 0.012, -19.72, 0.04, PB],
  ['dcx_styro_box', 15.56, 0.012, -19.72, -0.05, PB],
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
  // (round 2: two more dumped televisions, more drums, cement bags by the gate, a rusty bike against the
  // fence, cans and a rubbish heap)
  ['dc_tv2', 21.95, 0.01, -23.3, 0.7, P_],
  ['dc_tv2', 20.6, 0.01, -23.6, -0.4, P_],
  ['dc_barrel', 25.55, 0.01, -24.7, 0.2, P_],
  ['dc_cement_bag', 20.55, 0.01, -21.25, 0.15, P_],
  ['dc_cement_bag', 20.57, 0.19, -21.27, 0.3, P_],
  ['lp_bicycle_old', 23.9, 0.01, -20.55, 0.03, P_],
  ['dc_can', 21.95, 0.01, -22.35, 0.3, P_],
  ['dc_can', 21.4, 0.01, -21.9, 1.2, P_],
  ['dcx_rubbish', 20.7, 0.01, -25.6, 0.4, P_],
  // ---- round 2, the lane ends. West: on the north edge of the road (the westbound walkers keep to z <= 11.4) a bicycle
  // and a mamachari, a road-works barrier with its cones; on the south side bottle crates and a can by the ashtray
  ['bicycle', -24.6, 0, 13.25, 0.04, { block: true }],
  ['mamachari', -22.55, 0, 13.3, H - 0.03, { block: true }],
  ['dcx_barricade', -19.7, 0, 12.95, 0, { block: true }],
  ['dcx_cone', -20.6, 0, 12.6, 0.3],
  ['dcx_cone', -18.8, 0, 12.6, -0.2],
  ['lp_crate_plastic', -22.05, 0, 5.56, 0.04, { block: true }],
  ['lp_crate_plastic', -22.05, 0.264, 5.57, -0.1],
  ['lp_crate_plastic', -21.72, 0, 5.56, -0.06, { block: true }],
  ['dc_can', -21.9, 0, 6.2, 0.5],
  // east: an oil drum by the bamboo fence
  ['dc_barrel', 21.3, 0, 5.75, 0.3, { block: true }],
  // ---- round 2, the passage: more pots along the low walls
  ['dcx_cactus_pot', 9.725, 1.37, 3.45, 0.5, { ...P_, scale: 0.75 }],
  ['dcx_pot_small', 9.725, 1.37, 2.45, 0.9, P_],
  // ---- round 2, the plaza (Josuke's and Okuyasu's spots by the machines kept clear): a can dropped by the can bin, a pot
  // by the ashtray
  ['dcx_pot_small', 12.25, 0, -3.72, 0.4, P_],
  ['dc_can', 13.62, 0, -3.75, 0.8, P_],
  // ---- round 2, the back street: a row of planter boxes along the park fence; laundry out on a pole in the villa's
  // garden (its ground is 0.17 up)
  ['dcx_planter', 12.2, 0, -18.12, 0, { ...PB, rack: true }],
  ['dcx_planter', 15.1, 0, -18.12, 0, { ...PB, rack: true }],
  ['dcx_planter', 16.05, 0, -18.12, 0, { ...PB, rack: true }],
  ['dcx_planter', 17.0, 0, -18.12, 0, { ...PB, rack: true }],
  // (tomato plants in them: the box's floor is 6 cm up)
  ...[12.2, 15.1, 16.05, 17.0].flatMap((x, i) => [['dcx_tomato', x - 0.21, 0.06, -18.12, i * 0.9, P_], ['dcx_tomato', x + 0.22, 0.06, -18.12, 1.3 + i, { ...P_, scale: i % 2 ? 1 : 0.85 }]]),
  ['dcx_laundry_pole', 16.5, 0.17, -20.95, 0, { ...P_, scale: 0.85 }],
  ['dcx_shirt', 15.95, 1.04, -20.95, 0, { ...P_, scale: 0.85, hang: true }],
  ['dcx_shirt', 16.5, 1.04, -20.95, 0.05, { ...P_, scale: 0.85, hang: true }],
  ['dcx_shirt', 17.05, 1.04, -20.95, -0.05, { ...P_, scale: 0.85, hang: true }],
  // ---- round 2b. The vacant lot: an army-surplus crate and a gas bottle by the railway wall, another cement bag, a can
  // by the chair
  ['dc_mil_crate', 24.9, 0.01, -23.6, H + 0.08, P_],
  ['dc_propane', 25.6, 0.01, -23.55, 0.5, P_],
  ['dc_cement_bag', 21.3, 0.01, -21.2, 1.4, P_],
  ['dc_can', 22.6, 0.01, -21.15, 0.3, P_],
  // the west lane end: rubbish bags out on the south side
  ['dcx_trash_bag', -20.65, 0, 5.62, 0.3],
  ['dcx_trash_bag_b', -20.05, 0, 5.6, -0.4],
  // the east lane end: rubbish bags and a planter on the south side
  ['dcx_trash_bag', 19.75, 0, 5.62, 0.2],
  ['dcx_trash_bag_b', 20.35, 0, 5.6, 0.6],
  ['dc_planter2', 18.6, 0, 5.6, 0, { block: true, rack: true }],
  ['dcx_tomato', 18.18, 0.06, 5.6, 0, { scale: 0.85 }], ['dcx_tomato', 18.6, 0.06, 5.6, 1.6, { scale: 0.8 }], ['dcx_tomato', 19.02, 0.06, 5.6, 0, { scale: 0.85 }],
  // ---- the map pass: loose things where the walks were bare (all physics: kick them, pick them up). An empty can and a
  // bottle left by each pair of vending machines, empty bottle crates stacked out back of the shops, pots on the steps,
  // a watering can by the planter, a bucket by the east end
  ['litter_can', 0.95, 0, 13.82, 0.7], ['pet_bottle', -1.12, 0, 13.82, 2.6],
  ['litter_can', -15.35, 0, 14.0, 2.1], ['litter_paper', -17.0, 0, 13.98, 0.3],
  ['litter_can', -15.3, 0, 6.22, 0.4], ['pet_bottle', -16.82, 0, 6.2, 1.0],
  ['pet_bottle', 15.35, 0, -3.68, 2.0, P_], ['litter_paper', 15.75, 0, -4.58, 0.9, P_],
  ['lp_crate_plastic', 2.03, 0, 14.62, PI + 0.1], ['pet_bottle', 2.28, 0, 14.72, 1.3],
  ['lp_crate_plastic', 7.2, 0, 5.55, 0.15], ['lp_crate_plastic', 7.21, 0.266, 5.56, 0.04], ['lp_crate_plastic2', 7.75, 0, 5.6, -0.08],
  ['dcx_clay_pot', -12.9, 0, 5.55, 0.3], ['dcx_pot_small', -12.55, 0, 5.5, 1.1],
  ['dcx_watering_can', 17.6, 0, 5.84, 2.3],
  ['bucket', 20.75, 0, 14.55, 0.4],
  // ---- map pass 2: the shrine and the riverside (src/world/River.js; its floor colliders carry them: the precinct at 0,
  // the floodplain at -2). The keeper's pail, tub and crate along the hall's west side; a sake flask and a sake set left
  // at the foot of the grove's hokora and of the jizo, a watering can for their flowers; down on the floodplain a spare
  // crate and a pail by Pepsi's stall and a crate by old Sasaki's spot (his and Pepsi's own gear comes and goes with them)
  ['lp_bucket_wood', -44.32, 0, -9.55, 0.4], ['dc_tub_wood', -44.28, 0, -10.38, 1.2], ['lp_crate_plastic', -44.3, 0, -11.28, -H + 0.1],
  ['hm_sake', -43.2, 0, 33.42, 0.3], ['hm_sake_set', -43.18, 0, 33.84, -0.2], ['dcx_watering_can', -42.95, 0, 34.6, 2.0],
  ['hm_sake', -39.06, 0, 34.36, 0.5], ['hm_sake_set', -39.1, 0, 34.86, 0.1],
  ['lp_crate_wood', -54.35, -2, -16.95, 0.35], ['lp_bucket_wood', -54.15, -2, -12.75, 1.0], ['lp_crate_plastic', -55.05, -2, -7.45, 0.3],
];

// ------------------------------------------------------------------ prints on the walls
// [sheet, key (or a key prefix: one of its baked variants), width m, x, y (bottom), z, ry (the way it faces), tilt]: the
// game's baked real-photo prints (src/gfx/print/*.json -> public/img/print/*.webp, credited): posters, notices, tin
// signs, stickers, a calendar. Merged per sheet (one draw call each), 5-12 mm off the wall.
const PRINTS_TOWN = [
  // the underpasses: the piers facing the lane (x +-25.6) and the inner walls by the mouth (south z 6.6, back z 12.6)
  ...[-1, 1].flatMap((sx) => {
    const px = sx * 25.594, pr = -sx * H, w = (k) => sx * (25.6 - 0.004 * k);
    return [
      ['lane', 'lane:travel:', 0.42, px, 1.02, 13.95, pr, 0.02], ['misc', 'shop:tin_', 0.22, px, 1.22, 14.45, pr, -0.01],
      ['lane', 'lane:lost:cat', 0.24, w(1), 0.55, 13.55, pr, 0.03], ['shop', 'mk:card', 0.12, w(2), 1.75, 13.2, pr, 0.2],
      ['shop', 'mk:tag', 0.1, w(2), 1.62, 13.7, pr, -0.15], ['shop', 'mk:strip', 0.3, w(1), 0.42, 14.15, pr, 0.05],
      ['shop', 'mk:tag', 0.09, w(3), 0.95, 13.1, pr, 0.3], ['misc', 'room:kaiju', 0.36, w(1), 1.5, 14.35, pr, -0.03],
      ['lane', 'lane:zoo:', 0.34, px, 1.2, 5.85, pr, -0.02], ['misc', 'shop:tin_', 0.2, px, 0.62, 6.15, pr, 0.01],
      ['shop', 'mk:card', 0.11, w(2), 1.0, 5.55, pr, -0.25], ['shop', 'mk:tag', 0.1, w(2), 1.72, 6.05, pr, 0.12],
      ['lane', 'lane:event:', 0.36, sx * 26.75, 1.25, 6.612, 0, 0.02], ['misc', 'shop:tin_', 0.2, sx * 27.25, 1.35, 6.613, 0, -0.01],
      ['lane', 'lane:travel:', 0.36, sx * 28.7, 1.15, 6.612, 0, -0.02], ['shop', 'mk:tag', 0.1, sx * 26.4, 0.95, 6.616, 0, 0.2],
      ['lane', 'lane:festival:', 0.34, sx * 26.95, 1.25, 12.588, PI, -0.02], ['misc', 'room:kaiju', 0.4, sx * 27.75, 1.2, 12.588, PI, 0.01],
      ['lane', 'lane:print', 0.36, sx * 28.55, 1.35, 12.589, PI, 0.03], ['shop', 'mk:strip', 0.3, sx * 27.4, 0.75, 12.586, PI, -0.04],
    ];
  }),
  // the lane ends: south walls (z 5.31) and north walls (z 14.89)
  ['lane', 'lane:rent', 0.26, -25.25, 1.05, 5.318, 0, 0.02], ['misc', 'shop:tin_', 0.22, -22.15, 1.15, 5.318, 0, -0.01],
  ['lane', 'lane:festival:', 0.3, -21.55, 1.0, 5.32, 0, 0.02], ['lane', 'lane:travel:', 0.36, -24.0, 1.2, 14.882, PI, -0.02],
  ['misc', 'shop:tin_', 0.2, -21.2, 1.25, 14.882, PI, 0.01],
  ['lane', 'lane:zoo:', 0.34, 21.3, 1.1, 5.318, 0, 0.02], ['misc', 'shop:tin_', 0.2, 20.6, 1.0, 5.318, 0, -0.01],
  ['lane', 'lane:event:', 0.36, 21.5, 1.6, 14.882, PI, 0.01], ['misc', 'shop:tin_', 0.2, 24.6, 1.3, 14.882, PI, 0.02],
];
const PRINTS_PARK = [
  // the passage walls (west face x 9.66, east face x 11.34)
  ['misc', 'shop:tin_', 0.22, 9.662, 1.2, -1.4, H, 0.01], ['lane', 'lane:lost:cat', 0.24, 9.662, 1.15, 0.3, H, -0.02],
  ['lane', 'lane:travel:', 0.34, 11.338, 1.15, -0.8, -H, 0.02], ['misc', 'shop:tin_', 0.2, 11.338, 1.25, 1.2, -H, -0.01],
  ['lane', 'lane:print', 0.36, 11.338, 1.2, -3.3, -H, 0.01],
  // the plaza's block wall (z -3.5, over the bench and the can bin)
  ['misc', 'shop:tin_', 0.22, 12.85, 1.25, -3.508, PI, 0.02], ['lane', 'lane:lost:dog', 0.26, 13.35, 1.1, -3.508, PI, -0.02],
  ['lane', 'lane:travel:', 0.4, 14.3, 1.05, -3.508, PI, 0.01], ['misc', 'shop:tin_', 0.2, 14.95, 1.3, -3.509, PI, -0.03],
  ['lane', 'lane:festival:', 0.34, 15.5, 1.05, -3.508, PI, 0.02], ['shop', 'mk:tag', 0.1, 13.8, 0.75, -3.51, PI, 0.25],
];

// ------------------------------------------------------------------ inside
// per place: origin (the place's world origin), items [model id, x, y, z (local), ry, opts?]
// opts: h (height in m: scaled to it) | s (scale), block (the player and the customers walk round it), pad (m)
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const B_ = { block: true };
// a stock shelf against a wall (its front faces ry), each level filled with boxes, cartons and crates (a few gaps):
// [shelf, x, 0, z, ry, block+rack] + the stock in the shelf's own frame
const LEVELS = {
  shelf_steel: [0.13, 0.64, 1.15, 1.65, 2.13], shelf_steel2: [0.13, 0.64, 1.15, 1.65, 2.13], rack_worn: [0.43, 0.92, 1.41, 1.9],
  mk_shelf: [0.06, 0.46, 0.84, 1.22, 1.6, 2.0], dc_shelf01: [0.14, 0.38, 0.66, 0.94, 1.22, 1.51, 1.79],
};
const STOCK = [['mk_snack_carton', 0.68], ['toy_box2', 0.78], ['mk_snack_carton', 0.55], ['toy_box2', 0.62], ['mk_snack_carton', 0.62]];
function stocked(id, x, z, ry, seed = 0, o = {}) {
  const [W, , D] = LP_WORLD[id]?.size || [1, 2, 0.5], lv = LEVELS[id] || [], c = Math.cos(ry), sn = Math.sin(ry);
  const out = [[id, x, 0, z, ry, { block: true, rack: true, ...o }]];
  const k = Math.max(1, Math.round((W - 0.08) / 0.36)), cell = (W - 0.08) / k, top = o.top ?? true;
  lv.forEach((y, i) => {
    const clear = (lv[i + 1] ?? 9) - y - 0.03;
    if (i === lv.length - 1 && !top) return;
    for (let j = 0; j < k; j++) {
      const r = (seed * 7 + i * 5 + j * 3) % STOCK.length;
      if ((seed + i * 5 + j * 3) % 6 === 0) continue; // (a gap)
      const [sid, s0] = STOCK[r], sz = LP_WORLD[sid]?.size;
      if (!sz) continue;
      const s = Math.min(s0, (cell - 0.03) / sz[0], (D - 0.06) / sz[2], clear / sz[1]);
      const lx = -(W - 0.08) / 2 + (j + 0.5) * cell, lz = 0.01, jit = (((seed + i * 3 + j) % 5) - 2) * 0.04;
      out.push([sid, x + lx * c + lz * sn, y, z - lx * sn + lz * c, ry + jit, { s }]);
    }
  });
  return out;
}
const INSIDE = {
  // ---- 10. Ramen Yamada (src/places/ramen/Ramen.js; room x -3..3, z -2.5..2.5, the customers' side z > -0.2, the door
  // x 1.45..2.35 in the front wall): a red waiting bench (magazines under it) and a shelf of comics along the bare front
  // wall (a radio on top), the kitchen benches stocked (rice cooker, flask, stock pot, kettle, jars and teapot on top;
  // crates and noodle boxes on the low shelves), a wall shelf of pickle jars over the washing-up table
  ramen: {
    origin: V3(120, 0, -80),
    items: [
      ['dc_bench_red', -1.3, 0, 2.27, PI, { s: 0.75, block: true, rack: true }], ['books_old', -1.55, 0.158, 2.27, PI + 0.1], ['books_stack', -1.1, 0.158, 2.28, PI - 0.15],
      ['shelf_open', -0.05, 0, 2.27, PI, { block: true, rack: true }],
      ['books_stack', -0.33, 0.06, 2.27, PI + 0.05], ['books_old', 0.17, 0.06, 2.27, PI - 0.1],
      ['books_old', -0.27, 0.46, 2.27, PI + 0.08], ['books_old', -0.27, 0.58, 2.27, PI - 0.06], ['books_stack', 0.25, 0.46, 2.27, PI],
      ['books_stack', -0.36, 0.86, 2.27, PI - 0.12], ['books_stack', -0.13, 0.86, 2.27, PI + 0.1], ['books_old', 0.22, 0.86, 2.27, PI],
      ['books_old', -0.2, 1.26, 2.27, PI + 0.04], ['books_stack', 0.3, 1.26, 2.27, PI - 0.08],
      ['radio_old', 0.12, 1.57, 2.3, PI + 0.15],
      ['ricecooker_old', -0.5, 0.86, -2.24, 0.2], ['thermos', -0.15, 0.86, -2.3, 0.5], ['stock_pot', 0.42, 0.86, -2.22, -0.3],
      ['kettle', -1.45, 0.86, -2.24, 0.4], ['mk_jar_pickle', 1.22, 0.86, -2.3, 0], ['mk_jar_pickle', 1.38, 0.86, -2.32, 0.6], ['teapot_jp', 1.62, 0.86, -2.26, -0.5],
      ['crate_plastic', -0.55, 0.18, -2.2, H + 0.05, { in: true }], ['box_cardboard', 0.35, 0.18, -2.22, H - 0.04, { s: 0.85, in: true }],
      ['crate_plastic', -1.6, 0.18, -2.2, H - 0.08, { in: true }], ['box_cardboard', 1.75, 0.18, -2.2, H + 0.06, { s: 0.85, in: true }],
      ['shelf_wall', -2.85, 1.55, -1.0, H],
      ['mk_jar_pickle', -2.85, 1.7, -1.38, 0.3], ['mk_jar_pickle', -2.84, 1.7, -1.18, -0.4], ['mk_jar_ramen', -2.86, 1.7, -0.98, 0], ['mk_jar_ramen', -2.85, 1.7, -0.86, 0.5], ['teapot_jp', -2.84, 1.7, -0.62, 1.2],
      // (round 2) a ceiling fan over the stools, the corner television on its wall shelf, a glass-door drinks fridge in
      // the kitchen corner, a kamidana up on the left wall, the clock
      // over the menu, an umbrella stand inside the door, bowls stacked on the benches
      ['dc_ceiling_fan', 0.0, 2.084, 1.3, 0.3, { hang: true }],
      ['shelf_wall', 2.9, 1.85, 2.1, -H, { s: 0.6 }], ['tv_wood', 2.72, 1.94, 2.1, -H + 0.35],
      ['dairycase', 2.68, 0, -1.42, -H, B_],
      ['kamidana_own', -2.85, 2.0, 0.4, H],
      ['dc_clock_tel', 2.95, 2.0, 0.45, -H],
      ['umbrella_stand', 0.95, 0, 2.2, 0.3, B_],
      ['rice_bowl2', 2.6, 0.86, -2.28, 0.2], ['rice_bowl2', 2.6, 0.94, -2.28, 0.6], ['rice_bowl2', 2.6, 1.02, -2.28, -0.3],
      ['pots_pans', -0.05, 1.98, -2.36, 0, { s: 0.55 }],
    ],
    prints: [
      ['misc', 'room:kaiju', 0.4, -2.958, 1.25, -0.35, H, 0.01], ['lane', 'lane:kakigori', 0.3, -2.6, 1.45, 2.458, PI, -0.02],
      ['misc', 'shop:calendar', 0.3, 0.95, 1.45, 2.458, PI, 0.0], ['misc', 'shop:poster_showa', 0.42, -1.3, 1.35, 2.458, PI, 0.01],
      ['misc', 'room:idol', 0.3, 2.958, 1.3, -0.55, -H, -0.02],
    ],
  },
  // ---- 9. the annex, once it's renovated (src/growth/annex/Annex.js; x -2.45..2.45, z -2.9..2.9, six machine spots on
  // the left and back walls, the old counter at the front right): a plant in the back corner under an old painting, a
  // broom by the back door, a pot plant and the fire extinguisher box by the shutter, a clock over the back
  // spots, a radio on the counter
  annex: {
    origin: V3(175, 0, -70),
    when: (g) => !!g.growth?.annex?.open,
    items: [
      ['plant_monstera', -2.02, 0, -2.52, 0, { s: 0.7, block: true }],
      ['broom', 2.37, 0, -2.42, -H, { h: 1.3 }],
      ['plant_pot2', -2.17, 0, 2.55, 0.5, { h: 0.5, block: true }],
      ['fire_box', -2.22, 0.95, 2.77, PI],
      ['pendulum_clock', 0.05, 1.86, -2.84, 0],
      ['dc_frame_painting', -1.55, 1.45, -2.875, 0], // (the painted wall strips stand 1 cm off the wall: z -2.89)
      ['radio_old', 1.15, 0.881, 2.55, H + 0.2],
      // (round 2, the six yellow slots and the walk in front of them kept clear) a change machine between the shelf and
      // the counter, stock boxes by the back door, a wet-floor sign by the counter, a ceiling fan, the AC over the shelf,
      // a long shelf of stock over the left-wall slots and more on top of the old shelf unit, conduit round the walls
      ['coinchanger', 2.2, 0, 1.8, -H, B_],
      ['room_boxes', 2.15, 0, -1.5, -H + 0.1, B_],
      ['dc_wet_sign', 1.05, 0, 1.9, 0.3],
      ['dc_ceiling_fan', 0.55, 2.184, 0.05, 0, { hang: true }],
      ['room_ac', 2.33, 2.25, 0.1, -H],
      ['shelf_long', -2.3, 2.05, 0.0, H, { s: 0.9 }],
      ['toy_box2', -2.3, 2.185, -0.6, H + 0.1, { s: 0.8 }], ['toy_box2', -2.3, 2.185, -0.15, H], ['mk_snack_carton', -2.3, 2.185, 0.35, H, { s: 0.6 }], ['mk_snack_carton', -2.3, 2.185, 0.75, H + 0.1, { s: 0.5 }],
      ...[-1.6, -0.6, 0.4].map((x) => ['gk_conduit', x, 2.55, -2.86, 0]),
      ...[-2.0, -1.0, 0.0, 1.0].map((z) => ['gk_conduit', -2.415, 2.55, z, H]),
      ['mk_snack_carton', 2.27, 2.04, -0.95, -H + 0.08, { s: 0.5 }], ['toy_box2', 2.27, 2.04, -0.6, -H - 0.1, { s: 0.6 }], ['mk_snack_carton', 2.27, 2.04, 0.95, -H - 0.05, { s: 0.45 }],
    ],
    prints: [
      ['promo', 'promo:reopen', 0.36, -0.15, 1.5, -2.876, 0, 0.01], ['promo', 'promo:secret', 0.3, 1.0, 1.25, -2.876, 0, -0.02],
      ['promo', 'promo:glow', 0.3, -2.432, 1.35, -1.08, H, 0.02], ['promo', 'promo:space', 0.3, -2.432, 1.35, 1.05, H, -0.01],
      ['promo', 'promo:sakura', 0.3, -2.432, 1.3, 0.0, H, 0.0], ['misc', 'shop:calendar', 0.3, 2.432, 1.35, 1.75, -H, 0.0],
      ['misc', 'life:board', 0.5, 0.95, 1.15, 2.876, PI, 0.0], ['promo', 'promo:much', 0.3, -2.2, 1.62, 2.876, PI, 0.02],
    ],
    keep: [[-2.15, -0.75, -2.05, 2.05], [-1.15, 1.0, -2.9, -1.3], [1.05, 2.1, -2.9, -2.1], [-1.9, 0.62, 2.0, 2.9]],
  },
};
// ---- 8. the Kaikan floors (src/growth/mall/; zone-local x -13..13, z -9..9; machines line the walls and the player's
// spots, the islands, escalators, lift and centrepiece keep their room): pot plants in the gaps between the machine
// runs and either side of the window benches, a bin and an ashtray stand by the escalator foot, and on 1F a rest corner
// under the display window (a bench between two plants, a bin) and plants by the info counter
const mallFloor = (n) => {
  const plant = (x, z, ry) => ['plant_pot1', x, 0, z, ry, { h: 1.05, block: true }];
  const items = [
    plant(-12.45, -5.75, 2.6),
    ['trash_jp', -12.55, 0, -6.9, 0, B_],
  ];
  if (n === 1) {
    items.push(
      ['bench_station', -7.0, 0, 8.42, PI, B_], plant(-8.42, 8.55, 0.8), plant(-5.58, 8.55, -0.6),
      ['trash_jp', -4.55, 0, 8.62, PI, B_], ['ashtray_stand', -9.15, 0, 8.66, 0.4, B_],
      ['plant_monstera', 10.65, 0, 8.4, -0.5, { s: 0.9, block: true }], ['plant_monstera', 4.05, 0, 8.42, 0.7, { s: 0.85, block: true }],
      ['trash_jp', 6.5, 0, 5.05, 0, B_], ['ashtray_stand', 6.92, 0, 5.05, -0.3, B_],
    );
  } else {
    items.push(plant(-8.62, 8.5, 0.5), plant(-5.38, 8.5, 2.2), plant(5.38, 8.5, -1.1), plant(8.62, 8.5, 1.4));
  }
  // (round 2) more route machines: a back-to-back island west of the promenade (clear of the lift doors) and one east
  // (clear of the east-wall spots), a third mid-left on 1F and 4F (where no escalator lands), capsule return bins at
  // their ends; a change machine by the east island; the staff counter at the front right (1F: behind the info counter)
  // with its stool, till, a stock shelf full of boxes, stock boxes and a hand truck; seats, an ice-cream freezer
  // and a sweets rack against the front wall upstairs, change machines by the 1F doors, gumball machines in the front
  // corner; air conditioners over the back wall's machines
  const ROUTE = ['route_red', 'route_blue', 'route_yellow', 'route_red', 'route_blue', 'route_yellow'];
  const island = (cx, cz, k, c0) => Array.from({ length: k }, (_, i) => cx + (i - (k - 1) / 2) * 0.9).flatMap((x, i) => [
    [ROUTE[(c0 + i) % 6], x, 0, cz - 0.245, PI, B_], [ROUTE[(c0 + i + 3) % 6], x, 0, cz + 0.245, 0, B_]]);
  items.push(
    ...island(-7.4, 0, 3, n), ['capsulereturn', -8.94, 0, 0, H, B_],
    ...island(8.55, -0.9, 3, n + 2), ['capsulereturn', 10.12, 0, -0.9, -H, B_],
    ['coinchanger', 6.95, 0, -0.9, -H, B_],
    ...[-3, 6.6, 9.6].map((x) => ['room_ac', x, 2.6, -8.88, 0]),
  );
  if (n === 1 || n === 4) items.push(...island(-4.1, -1.6, 3, n + 4), ['capsulereturn', -2.48, 0, -1.6, -H, B_]);
  const sx = n === 1 ? 7.5 : 10.3;
  items.push(['stool_retro', sx, 0, 7.85, 0.2, B_], ...stocked('mk_shelf', sx, 8.72, PI, n + 3));
  // gumball machines and a capsule bin in the front-left corner
  items.push(...[-12.1, -11.65, -11.2].map((x, i) => ['gumball_own', x, 0, 8.62, PI + (i - 1) * 0.12, B_]), ['capsulereturn', -10.7, 0, 8.66, PI, B_]);
  if (n === 1) {
    items.push(['coinchanger', -2.75, 0, 8.6, PI, B_], ['coinchanger', 2.75, 0, 8.6, PI, B_], ['gumball_own', 3.3, 0, 8.65, PI, B_],
      ['mk_ice_freezer', -3.65, 0, 8.55, PI, B_],
      ['room_boxes', 8.75, 0, 8.65, 0.1, B_], ['hand_truck', 9.75, 0, 8.45, 0.2, B_]);
  } else {
    items.push(['showcase', 10.3, 0, 7.15, PI, B_], ['cash_register', 10.65, 0.96, 7.15, PI, { s: 0.55 }],
      ['room_boxes', 11.55, 0, 8.65, -0.1, B_],
      ['bench_station', -1.0, 0, 8.6, PI, B_], ['bench_station', 1.0, 0, 8.6, PI, B_], ['trash_jp', 0, 0, 8.65, PI, B_],
      ['mk_ice_freezer', -3.3, 0, 8.55, PI, B_],
      ['dagashirack', 3.0, 0, 8.7, PI, B_], ['gumball_own', 4.1, 0, 8.65, PI + 0.1, B_], ['gumball_own', 4.55, 0, 8.65, PI - 0.15, B_]);
  }
  // the escalators (bottom landings and their run-up, wells and top landings), the lift doors, the 1F entrance, the
  // player's spots and the walks to them: nothing there
  const keep = [[-10.6, -9.1, -1.2, 1.2], [-9.8, -6.1, -8.45, -6.9], [10.9, 12.45, -6.5, -2.2]];
  if (n === 1) keep.push([3.1, 5.9, -5.6, 6.3], [-2.1, 2.1, 7.0, 9.0]);
  if (n === 2) keep.push([3.1, 5.9, -6.3, 1.1], [-5.9, -3.1, -6.3, 4.8]);
  if (n === 3) keep.push([-5.9, -3.1, -1.1, 6.3], [3.1, 5.9, -5.6, 6.3]);
  if (n === 4) keep.push([3.1, 5.9, -6.3, 1.1]);
  const prints = [
    ['promo', 'promo:', 0.4, -12.985, 1.5, -1.45, H, 0.01], ['promo', 'promo:', 0.36, -12.985, 1.3, 1.22, H, -0.01],
    ...[-4.5, -1.5, 1.5, 4.5, 7.5, 10.5].map((x, i) => ['promo', 'promo:', 0.3, x, 2.04, -8.985, 0, (i % 2 ? 0.02 : -0.02)]),
    ['misc', 'shop:calendar', 0.32, n === 1 ? 6.3 : 9.2, 1.3, 8.985, PI, 0.0],
  ];
  return { origin: null, zone: 'mall' + n, items, keep, prints };
};
for (const n of [1, 2, 3, 4]) INSIDE['mall' + n] = mallFloor(n);
// ---- flat 103's kitchen and bath (src/growth/home; zone-local: the kitchen x -2.45..0.75, z 0.25..2.79, its counter
// from z 2.19 to the wall, the cupboards from 2.1 up; the bath x 0.85..2.48, z 0.27..2.78, the tub's front at z 1.33):
// a spice and jar shelf on the splashback, soy sauce on the counter, wooden ladles hung by the stove, a box and a basket
// on the cupboard, a mat at the sink, a calendar on the bath wall, the clock and a print on the tatami room's partition;
// in the bath a shelf of bottles over the tub, another by the door, a laundry basket and a basin on the floor
INSIDE.home103 = {
  origin: null,
  items: [
    ['wall_shelf_jars', -0.76, 1.1, 2.69, PI, { s: 0.75 }], ['condiments', -0.08, 0.86, 2.72, PI + 0.2, { in: true }],
    ['box_cardboard', -1.05, 2.1, 2.6, PI + 0.1, { s: 0.45 }], ['basket', -0.5, 2.1, 2.6, PI - 0.1],
    ['rag', -0.4, 0.0, 1.9, H + 0.05],
    ['ladles_wood', 0.3, 1.2, 2.74, PI],
    ['clock_wall', 0.726, 1.62, 2.0, -H],
    ['shelf_wall', 0.92, 1.2, 2.3, H, { s: 0.5 }], ['salon_bottles', 0.92, 1.275, 2.2, H], ['sponge', 0.93, 1.275, 2.45, H + 0.3],
    ['shelf_wall', 1.95, 1.05, 0.37, 0, { s: 0.45 }], ['salon_bottles', 1.82, 1.118, 0.37, 0.1], ['spray_bottle', 2.12, 1.118, 0.37, -0.3],
    ['laundry_basket', 1.15, 0, 0.55, 0.3],
    ['bucket', 1.2, 0, 1.65, 0.4],
  ],
  prints: [['misc', 'shop:calendar', 0.28, 0.748, 1.15, 1.98, -H, 0.0], ['misc', 'room:mikan', 0.3, -1.25, 1.2, 0.262, 0, 0.01]],
};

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

/** The prints as merged quads, one mesh per sheet. A key that isn't one of the sheet's regions is a prefix: a variant is
 *  picked (stable: by the running count from `seed`). mat: the place's material variant (interiors). */
function printMeshes(list, mat = (m) => m, seed = 1) {
  const by = new Map();
  let k = seed;
  for (const [sheet, key0, w, x, y, z, ry = 0, tilt = 0] of list) {
    const R = printRegions(sheet);
    let key = key0;
    if (!R[key]) { const ks = printKeys(sheet, key0); if (!ks.length) continue; key = ks[(k * 7 + 3) % ks.length]; }
    k++;
    const r = R[key];
    if (!r) continue;
    const age = 0.82 + ((k * 37) % 19) / 100; // (sun and damp: some a little greyer)
    if (!by.has(sheet)) by.set(sheet, []);
    by.get(sheet).push({ w, h: w * r[3] / r[2], x, y, z, ry, tilt, uv: printUV(sheet, key), age });
  }
  const out = [];
  for (const [sheet, qs] of by) {
    const n = qs.length, pos = new Float32Array(n * 12), nor = new Float32Array(n * 12), col = new Float32Array(n * 12), uv = new Float32Array(n * 8), idx = [];
    qs.forEach((q, i) => {
      const c = Math.cos(q.ry), s = Math.sin(q.ry), ct = Math.cos(q.tilt), st = Math.sin(q.tilt), [u0, v0, u1, v1] = q.uv;
      [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, u0, v1]].forEach(([a, b, u, v], j) => {
        const lx = a * q.w / 2 * ct - b * q.h / 2 * st, ly = a * q.w / 2 * st + b * q.h / 2 * ct; // (tilted in its own plane)
        pos.set([q.x + lx * c, q.y + q.h / 2 + ly, q.z - lx * s], i * 12 + j * 3);
        nor.set([s, 0, c], i * 12 + j * 3);
        col.set([q.age, q.age, q.age * 0.97], i * 12 + j * 3);
        uv.set([u, v], i * 8 + j * 2);
      });
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const m = new THREE.MeshStandardMaterial({ map: printTexture(sheet), vertexColors: true, roughness: 0.92, alphaTest: 0.5 });
    m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4;
    const mesh = new THREE.Mesh(g, mat(m));
    mesh.name = 'decor:prints:' + sheet;
    mesh.receiveShadow = true;
    out.push(mesh);
  }
  return out;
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
    placed.push({ where: 'outside', id, x, y, z, ry, hx: sz.x * sc / 2, hz: sz.z * sc / 2, h: sz.y * sc, hang: !!o.hang, name: 'props:' + id });
    if (o.shadow) shadowed.add('props:' + id);
    n++;
  }
  for (let i = n0; i < obs.length; i++) { obs[i].tag ||= 'decor:outside'; mine.add(obs[i]); }
  const c0 = town.cull?.list.length || 0;
  town.flushProps();
  meshes.push(...(town.cull?.list.slice(c0) || []).map((e) => e.im));
  if (shadowed.size) town.group.traverse((m) => { if (m.isInstancedMesh && shadowed.has(m.name)) m.castShadow = true; });
  maskPropMaterials(town.group);
  // the prints: on the town (the underpasses, the lane ends) and in the 'park' zone (the passage)
  const park = town.group.getObjectByName('zone:park') || game.scene.getObjectByName('zone:park') || town.group;
  for (const [list, parent] of [[PRINTS_TOWN, town.group], [PRINTS_PARK, park]]) {
    for (const m of printMeshes(list)) { parent.add(m); meshes.push(m); }
  }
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
    placed.push({ where, id, x: O.x + x, y: O.y + y, z: O.z + z, ry, hx: sz[0] * s / 2, hz: sz[2] * s / 2, h: sz[1] * s, hang: !!o.hang, rack: !!o.rack, in: !!o.in, name: 'lp:lowpix/world/' + id });
    if (o.block) {
      const [ex, ez] = footprint(id, s, ry, o.pad ?? 0.03);
      mine.add(pl.addObstacle(O.x + x - ex, O.x + x + ex, O.z + z - ez, O.z + z + ez, 'decor:' + where));
      kit.nav?.block(x - ex, x + ex, z - ez, z + ez, 0.15);
    }
  }
  const before = new Set(kit.group.children);
  L.build(kit.group, { cast: false, receive: true, mat: kit.mat });
  const pr = (spec.prints || []).map(([sh, k, w, x, y, z, ry, t]) => [sh, k, w, O.x + x, O.y + y, O.z + z, ry, t]);
  for (const m of printMeshes(pr, kit.mat, where.length)) { m.userData.decor = where; kit.group.add(m); meshes.push(m); }
  // (the instanced meshes are added as each model loads: name them for the audits)
  const tag = () => kit.group.children.forEach((c) => { if (!before.has(c) && c.name?.startsWith('lp:') && !c.userData.decor) { c.userData.decor = where; meshes.push(c); } });
  taggers.push(tag); setTimeout(tag, 3000); setTimeout(tag, 15000);
  return true;
}
const taggers = []; // (each room's: the audits and the A/B toggle run them first, for models that loaded late)
const tagAll = () => taggers.forEach((t) => t());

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
  const attach = (k = 0) => { if (window.dbg) window.dbg.decor = { outside: OUTSIDE.length, inside: Object.fromEntries(Object.entries(INSIDE).map(([w, s]) => [w, s.items.length])), done, audit: () => audit(game), float: (w) => floatCheck(game, w), auditIn: (w) => auditIn(game, w), placed, toggle: (on) => toggle(on) }; else if (k < 50) setTimeout(() => attach(k + 1), 200); };
  if (typeof window !== 'undefined') attach();
}

/** Shows or hides everything this pass added (taken out of and put back into its parent), for a perf A/B in one scene. */
const parked = new Map();
function toggle(on) {
  if (!on) tagAll();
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
    return { id, x, y, z, x0: x - ex, x1: x + ex, z0: z - ez, z1: z + ez, y1: y + sz.y * s, hang: !!o.hang, rack: !!o.rack };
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
    for (const b of items) if (b !== a && !a.hang && !b.hang && !(b.rack && a.y > b.y + 0.03) && !(a.rack && b.y > a.y + 0.03) && b.id + b.x + b.z > a.id + a.x + a.z && hit(a, b) && a.y < b.y1 - tol && b.y < a.y1 - tol) out.push(`${a.id} @${a.x},${a.z} overlaps ${b.id} @${b.x},${b.z}`);
    if (a.y < 1.8) for (const [z0, z1] of bands) if (a.x1 > -LX && a.x0 < LX && a.z0 < z1 && a.z1 > z0) out.push(`${a.id} @${a.x},${a.z} in the walkers' band z ${z0.toFixed(2)}..${z1.toFixed(2)}`);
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
    if (/tree|sakura|foliage|grass|bush|hedge|leaves|utility_pole/i.test(im.name)) continue; // (a canopy's or a crossarm's box overhangs what is under it)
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

/** Overlap audit of a dressed room: each piece's rotated footprint (and height) against the room's own furniture (its
 *  meshes' instance boxes; walls, slabs and the people left out), the player obstacles this pass did not add (floor
 *  pieces), the other pieces and the spec's keep-clear rects (floor pieces). One line per clash. */
function auditIn(game, where) {
  tagAll();
  const spec = INSIDE[where], kit = placeKit(game, where), out = [], tol = 0.02;
  if (!spec || !kit) return [`${where}: not here`];
  const O = spec.origin || kit.origin;
  const items = placed.filter((p) => p.where === where).map((p) => {
    const c = Math.abs(Math.cos(p.ry || 0)), s = Math.abs(Math.sin(p.ry || 0)), ex = p.hx * c + p.hz * s, ez = p.hx * s + p.hz * c;
    return { ...p, x0: p.x - ex, x1: p.x + ex, z0: p.z - ez, z1: p.z + ez, y1: p.y + (p.h || 0.3) };
  });
  const hit = (a, b) => a.x0 < b.x1 - tol && a.x1 > b.x0 + tol && a.z0 < b.z1 - tol && a.z1 > b.z0 + tol;
  const L = (a) => `${a.id} @${(a.x - O.x).toFixed(2)},${(a.z - O.z).toFixed(2)}`;
  kit.group.updateMatrixWorld(true);
  const boxes = [], m4 = new THREE.Matrix4(), bb = new THREE.Box3();
  kit.group.traverseVisible((o) => {
    if (!(o.isMesh || o.isInstancedMesh) || !o.geometry || o.isSkinnedMesh || o.userData.decor || /^(human|crowd|npc|decor:)/i.test(o.name)) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const n = o.isInstancedMesh ? o.count : 1;
    for (let i = 0; i < n; i++) {
      if (o.isInstancedMesh) { o.getMatrixAt(i, m4); m4.premultiply(o.matrixWorld); } else m4.copy(o.matrixWorld);
      bb.copy(o.geometry.boundingBox).applyMatrix4(m4);
      const dx = bb.max.x - bb.min.x, dz = bb.max.z - bb.min.z, dy = bb.max.y - bb.min.y;
      if (dy < 0.06 || (dx > 3 && dz > 3) || (Math.min(dx, dz) < 0.4 && Math.max(dx, dz) > 2.0 && dy > 2.0)) continue;
      const nm = o.name || o.parent?.name || '?';
      if (dx * dz > 1.5 && (nm === where || nm === 'zone:' + where)) continue; // (the room's merged fittings)
      boxes.push({ x0: bb.min.x, x1: bb.max.x, z0: bb.min.z, z1: bb.max.z, y0: bb.min.y, y1: bb.max.y, name: nm });
    }
  });
  for (const a of items) {
    for (const b of boxes) if (!a.in && !(a.y - b.y0 > 0.25 && a.y >= b.y1 - 0.15) && hit(a, b) && a.y < b.y1 - tol && b.y0 < a.y1 - tol) out.push(`${where}: ${L(a)} overlaps ${b.name.slice(0, 30)} [${(b.x0 - O.x).toFixed(2)},${(b.x1 - O.x).toFixed(2)}]x[${(b.z0 - O.z).toFixed(2)},${(b.z1 - O.z).toFixed(2)}] y${(b.y0 - O.y).toFixed(2)}-${(b.y1 - O.y).toFixed(2)}`);
    for (const b of items) if (b !== a && !(b.rack && a.y > b.y + 0.05) && !(a.rack && b.y > a.y + 0.05) && b.id + b.x + b.z > a.id + a.x + a.z && hit(a, b) && a.y < b.y1 - tol && b.y < a.y1 - tol) out.push(`${where}: ${L(a)} overlaps ${L(b)}`);
    if (a.y - O.y < 0.05) {
      for (const o of game.player.obstacles) {
        if (mine.has(o) || !o.enabled || Math.abs((o.minX + o.maxX) / 2 - O.x) > 15 || Math.abs((o.minZ + o.maxZ) / 2 - O.z) > 15) continue;
        const dx = o.maxX - o.minX, dz = o.maxZ - o.minZ;
        if (Math.min(dx, dz) < 0.6 && Math.max(dx, dz) > 2.0) continue; // (a wall)
        if (hit(a, { x0: o.minX, x1: o.maxX, z0: o.minZ, z1: o.maxZ })) out.push(`${where}: ${L(a)} in obstacle ${o.tag || ''} [${(o.minX - O.x).toFixed(2)},${(o.maxX - O.x).toFixed(2)}]x[${(o.minZ - O.z).toFixed(2)},${(o.maxZ - O.z).toFixed(2)}]`);
      }
    }
    if (a.y - O.y < 0.3) for (const [x0, x1, z0, z1] of spec.keep || []) if (hit(a, { x0: O.x + x0, x1: O.x + x1, z0: O.z + z0, z1: O.z + z1 })) out.push(`${where}: ${L(a)} in the keep-clear rect ${x0},${x1} x ${z0},${z1}`);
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
    if (p.hang) { // (hung from a bar or the ceiling: something just above its top)
      if (cast(new V(p.x, p.y + (p.h || 0.3) - 0.04, p.z), new V(0, 1, 0), 0.14, p)) continue;
      out.push(`${p.where}: ${p.id} at ${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)} hangs from nothing`);
      continue;
    }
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
