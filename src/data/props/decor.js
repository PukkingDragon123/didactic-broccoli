// Model-only props for the set dressing of the lazy spots (src/plugins/setDressing.js): real models converted to the
// game's pixel-art style with lowpix (art/lowpix/world/world.json -> tools/lowpix-world.mjs ->
// public/models/lowpix/world/<id>.glb; the `dc_*` models are Poly Haven CC0 furniture and props added for this pass;
// credits in CREDITS.md). No voxel build: src/world/props.js sizes each by `asset.h` (height, m), else the model's own
// metres. Small and medium things here (crates, buckets, bags, boxes, pots) become physical props near the player
// (src/game/PropPhysics.js picks them by name and size).
const M = (id, o = {}) => ({ asset: { id: 'lowpix/world/' + id, ...o } });

export default {
  // ---------------------------------------------------------------- the existing library, sized for the street (the lp_*
  // and gg_* props of src/data/props/lowpix.js and garage_lp.js, and the model-drawn street props of src/data/propModels.js
  // (mamachari, bicycle, scooter, recycle_cage, garbage_station, propane), are reused as they are: one instancer per model)
  dcx_trash_bag: M('trash_bag', { h: 0.5 }),
  dcx_trash_bag_b: M('trash_bag_b', { h: 0.36 }),
  dcx_wash_bucket: M('wash_bucket'),
  dcx_broom: M('broom', { h: 1.3 }),
  dcx_cone: M('cone', { h: 0.7 }),
  dcx_cardboard_bundle: M('cardboard_bundle', { h: 0.2 }),
  dcx_fridge_old: M('fridge_old', { h: 1.42 }),
  dcx_engawabench: M('engawabench'),
  dcx_ashtray_stand: M('ashtray_stand'),
  dcx_chair_folding: M('chair_folding'),
  dcx_clay_pot: M('clay_pot'),
  dcx_cactus_pot: M('cactus_pot'),
  dcx_bonsai: M('bonsai', { h: 0.6 }),
  dcx_styro_box: M('styro_box', { h: 0.6 }),
  dcx_utility_box: M('utility_box'),
  dcx_elec_meter: M('elec_meter', { h: 0.3 }),
  dcx_watering_can: M('watering_can'),
  dcx_junk_box: M('junk_box', { h: 0.4 }),
  dcx_plant_bench: M('plant_bench'),
  dcx_pot_small: M('plant_pot4', { h: 0.3 }),
  // (round 2: the underpasses, the lane ends, the plaza, the back street and the vacant lot)
  dcx_cart: M('cart_own'),
  dcx_cans: M('drink_cans_own'),
  dcx_news: M('newspaper_stack'),
  dcx_cb_flat: M('cardboard_flat'),
  dcx_conduit: M('gk_conduit'),
  dcx_barricade: M('barricade'),
  dcx_laundry_pole: M('laundry_pole_own'),
  dcx_shirt: M('laundry_shirt'),
  dcx_tee: M('laundry_tee'),
  dcx_planter: M('planter_box'),
  dcx_rubbish: M('rubbishpile'),
  dcx_tv: M('tv_wood'),
  dcx_bucket: M('bucket'),
  dcx_fluoro: M('gk_fluoro'),
  dcx_manhole: M('manhole'),
  // ---------------------------------------------------------------- new for this pass (Poly Haven CC0, lowpix)
  dc_drum_blue: M('dc_drum_blue'),
  dc_drum_plastic: M('dc_drum_plastic'),
  dc_tub_wood: M('dc_bucket_wood2'),
  dc_rubber_boots: M('dc_rubber_boots'),
  dc_monobloc: M('dc_monobloc'),
  dc_water_jar: M('dc_ceramic_pot'),
  dc_stool: M('dc_stool_painted'),
  dc_covered_car: M('dc_covered_car'),
  dc_wall_lamp: M('dc_wall_lamp'),
  dc_cctv: M('dc_cctv'),
  dc_tv2: M('dc_tv2'),
  dc_barrel: M('dc_barrel'),
  dc_can: M('dc_can'),
  dc_cement_bag: M('dc_cement_bag'),
  dc_mil_crate: M('dc_mil_crate'),
  dc_propane: M('dc_propane'),
  dc_rim: M('dc_rim'),
  dc_gallon: M('dc_gallon'),
  dc_planter2: M('dc_planter2'),
  dc_seed_tray: M('dc_seed_tray'),
  dc_metal_stool: M('dc_metal_stool'),
  dcx_tomato: M('tomato_plant'),
  dcx_tomato2: M('tomato_plant2'),
};
