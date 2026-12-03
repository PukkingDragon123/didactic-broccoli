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
  dcx_newspaper_stack: M('newspaper_stack', { h: 0.25 }),
  dcx_cardboard_bundle: M('cardboard_bundle', { h: 0.2 }),
  dcx_fridge_old: M('fridge_old', { h: 1.42 }),
  dcx_tv_wood: M('tv_wood', { h: 0.46 }),
  dcx_engawabench: M('engawabench'),
  dcx_ashtray_stand: M('ashtray_stand'),
  dcx_chair_folding: M('chair_folding'),
  dcx_clay_pot: M('clay_pot'),
  dcx_cactus_pot: M('cactus_pot'),
  dcx_bonsai: M('bonsai', { h: 0.6 }),
  dcx_styro_box: M('styro_box', { h: 0.6 }),
  dcx_utility_box: M('utility_box'),
  dcx_elec_meter: M('elec_meter', { h: 0.3 }),
  dcx_umbrella_stand: M('umbrella_stand'),
  dcx_umbrella_closed: M('umbrella_closed'),
  dcx_watering_can: M('watering_can'),
  dcx_junk_box: M('junk_box', { h: 0.4 }),
  dcx_ladder: M('ladder'),
  dcx_hose_reel: M('hose_reel'),
  dcx_plant_bench: M('plant_bench'),
  dcx_seed_bag: M('seed_bag'),
  dcx_drink_cans: M('drink_cans_own'),
  dcx_pot_small: M('plant_pot4', { h: 0.3 }),
  dcx_sandbag: M('rw_sandbag'),
  dcx_rice_sack: M('rice_sack'),
  // ---------------------------------------------------------------- new for this pass (Poly Haven CC0, lowpix)
  dc_drum_blue: M('dc_drum_blue'),
  dc_drum_plastic: M('dc_drum_plastic'),
  dc_bin_lidded: M('dc_bin_lidded'),
  dc_planter_wood: M('dc_planter_wood'),
  dc_tub_wood: M('dc_bucket_wood2'),
  dc_rubber_boots: M('dc_rubber_boots'),
  dc_monobloc: M('dc_monobloc'),
  dc_water_jar: M('dc_ceramic_pot'),
};
