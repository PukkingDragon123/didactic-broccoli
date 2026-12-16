// Model-only props: real models (Poly Haven CC0, Sketchfab CC BY) converted to the game's pixel-art style with lowpix
// (art/lowpix/world/world.json -> tools/lowpix-world.mjs -> public/models/lowpix/world/<id>.glb, credits in CREDITS.md).
// No voxel build: src/world/props.js sizes each by `asset.h` (height, m) or `asset.size`, else the model's own metres.
// These are the ones the lane and the shop are dressed with at boot (src/plugins/worldDressing.js), so they load with
// the prop library; the furniture catalogue and the interiors load theirs on demand (src/build/models.js, the plugin).
const M = (id, o = {}) => ({ asset: { id: 'lowpix/world/' + id, ...o } });

export default {
  // ---------------------------------------------------------------- the lane
  lp_bicycle_old: M('bicycle_old', { h: 1.0 }),
  lp_scooter: { asset: { id: 'lowpix/world_arch/scooter', h: 1.05 } }, // hand-made (art/lowpix/world_arch), the AI source is gone
  lp_gas_cylinder: M('gas_cylinder', { h: 1.2 }),
  lp_trash_jp: M('trash_jp', { h: 0.85 }),
  lp_plant_pot1: M('plant_pot1', { h: 1.0 }), // (a rubber plant's real metre: at 0.7 its leaves came out half size)
  lp_plant_pot2: M('plant_pot2', { h: 0.7 }),
  lp_plant_pot4: M('plant_pot4', { h: 0.32 }), // (a small potted plant at its own size: blown up to 0.9 m it was a giant)
  lp_planter_clay: M('planter_clay', { h: 0.26 }),
  lp_planter_box: M('planter_box', { h: 0.35 }),
  lp_tyre: M('tyre'),
  lp_beer_crates: M('beer_crates', { h: 0.62 }),
  lp_bucket_wood: M('bucket_wood', { h: 0.45 }), // (a real oke pail, the rope handle up)
  lp_crate_plastic: M('crate_plastic'),
  lp_crate_plastic2: M('crate_plastic2'),
  lp_crate_wood: M('crate_wood'),
  lp_crate_wood2: M('crate_wood2'),
  lp_utility_box2: M('utility_box2'),
  lp_lpg_small: M('lpg_small'),
  // ---------------------------------------------------------------- the shop
  lp_mk_basket: M('mk_shop_basket', { h: 0.22 }), // Mikawa-ya's shopping baskets by the door (loose: PropPhysics)
  lp_mk_basket_b: M('mk_shop_basket_b', { h: 0.22 }),
  lp_mk_umbrella_a: M('mk_umbrella_a', { h: 0.778 }), // the furled umbrellas in the stand by the door (loose: PropPhysics)
  lp_mk_umbrella_b: M('mk_umbrella_b', { h: 0.778 }),
  lp_tool_chest: M('tool_chest'),
  lp_dustpan: M('dustpan'),
  lp_bin_metal: M('bin_metal', { h: 0.8 }), // (a street bin's real 0.8 m)
  lp_box_cardboard: M('box_cardboard'),
  lp_shelf_steel: M('shelf_steel', { h: 1.8 }),
  lp_rack_worn: M('rack_worn'),
  lp_fire_alarm: M('fire_alarm'),
  lp_hand_truck: M('hand_truck'),
  lp_jerrycan_metal: M('jerrycan_metal'),
  lp_jerrycan_plastic: M('jerrycan_plastic'),
  lp_clock_wall: M('clock_wall', { h: 0.3 }),
  lp_lamp_caged: M('lamp_caged'),
  lp_chalkboard: M('chalkboard', { h: 0.9 }),
  // ---------------------------------------------------------------- side jobs (src/plugins/sidejobs.js; our own models)
  okamochi: M('okamochi_own'), // Ramen Yamada's delivery box
  okamochi_lid: M('okamochi_lid_own'), // its sliding front
  coffee_gum_pack: M('coffee_gum_own'), // Iggy's coffee gum (Mikawa-ya, by the till)
  // ---------------------------------------------------------------- side quests, round 2 (our own models, art/lowpix/world/made/r7_props.py)
  take_houki: M('take_houki'), // Mr. Mizuno's bamboo broom (src/plugins/shrinechores.js)
  leaf_basket: M('basket'), // his wicker basket for the swept leaves
  mikuji_slips: M('mikuji_slips'), // a bundle of fortune slips, banded
  mikuji_bako: M('mikuji_bako'), // the slip box on the fortune stand
  mikuji_bako_lid: M('mikuji_bako_lid'), // its hinged lid
  mikuji_fill: M('mikuji_fill'), // the slips loose inside it
  sanbo: M('sanbo'), // the offering stand
  maru_mochi: M('maru_mochi'), // a round rice cake on it
  tamo_net: M('tamo_net'), // Old Sasaki's landing net (src/plugins/rivercleanup.js)
  pet_bottle: M('pet_bottle'),
  bike_wheel: M('bike_wheel'),
  magazine_soggy: M('magazine_soggy'),
  gomu_boot: M('gomu_boot'),
  gomi_bin_round: M('gomi_bin_round'), // the sorting bins: round mouth (cans, PET)
  gomi_bin_slot: M('gomi_bin_slot'), // slot mouth (burnable, non-burnable)
  furoshiki_bento: M('furoshiki_bento'), // Mr. Suzuki's lunch (src/plugins/lostfound.js)
  school_cap: M('school_cap'), // Gonta's yellow school hat
  lf_house_key: M('keychain_m'), // Mrs. Kimura's house key on its ring, at the model's own 8 cm (mk_trinket_keychain is a 3 cm charm)
  // ---------------------------------------------------------------- the tokoya (src/world/Tokoya.js, src/world/tokoyaSet.js TK_LOOSE): loose things
  lp_tonic_bottle: M('tokoya_tonic'),
  lp_oil_bottle: M('tokoya_oil'),
  lp_talc_tin: M('tokoya_talc'),
  lp_steri_jar: M('tokoya_jar'),
  lp_towel_roll: M('tokoya_towel'),
  lp_spray_bottle: M('spray_bottle'),
  lp_salon_comb: M('salon_comb'),
  lp_salon_brush: M('salon_brush'),
  lp_magazine_0: M('tokoya_mag0'),
  lp_magazine_2: M('tokoya_mag2'),
  // ---------------------------------------------------------------- fishing (src/plugins/fishing.js; held tools and the float)
  fish_pole: M('rv_rod'), // the bamboo pole (nobezao)
  fish_rod_reel: M('fish_rod_reel'), // the spinning rod and reel (our own model, art/lowpix/world/made/fish_props.py)
  uki: M('uki'), // the painted float
  bait_tin: M('bait_tin'),
  crumb_bag: M('crumb_bag'),
};
