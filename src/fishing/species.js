// What bites in the river by the shrine (src/plugins/fishing.js): eight species, each its own blocky low-poly model with
// painted scales (art/lowpix/animals/blocky_fish.py, set 'river'; src/animals/fishDecor.js loads them). When they bite
// depends on the hour (the clock, src/sim/calendar.js), how rare they are and the rod: the reel rod casts further out,
// where the big carp and the catfish are.
//   SPECIES[id] = { name, jp, rare: 'common' | 'uncommon' | 'rare', cm: [min, max], model (the model's length, m),
//                   window (s to strike once the float goes under), tank (fits the aquarium), bottom (keeps to the
//                   floor: the loach, the catfish, the crayfish), w(hour) (how often it bites now) }
//   rollSpecies(hour, { reel, lesson }) -> id     rollSize(id) -> cm     fishLabel(f) -> 'Crucian carp (funa) · 16 cm'

const dawn = (h) => (h >= 4.5 && h < 8.5) || (h >= 16 && h < 19.5);
const day = (h) => h >= 7 && h < 17;
const night = (h) => h >= 19 || h < 4.5;

export const SPECIES = {
  funa: { name: 'Crucian carp', jp: 'funa', rare: 'common', cm: [11, 24], model: 0.158, window: 0.85, tank: true, w: (h) => (dawn(h) ? 34 : 26) },
  oikawa: { name: 'Pale chub', jp: 'oikawa', rare: 'common', cm: [9, 15], model: 0.141, window: 0.75, tank: true, w: (h) => (day(h) ? 26 : 4) },
  ugui: { name: 'Japanese dace', jp: 'ugui', rare: 'common', cm: [11, 22], model: 0.198, window: 0.75, tank: true, w: (h) => (dawn(h) ? 24 : 9) },
  zarigani: { name: 'Crayfish', jp: 'zarigani', rare: 'common', cm: [8, 12], model: 0.11, window: 1.0, tank: true, bottom: true, crawl: true, w: () => 12 },
  kuromedaka: { name: 'Medaka', jp: 'medaka', rare: 'uncommon', cm: [2.6, 3.8], model: 0.033, window: 0.65, tank: true, w: (h) => (day(h) ? 9 : 2) },
  dojo: { name: 'Pond loach', jp: 'dojo', rare: 'uncommon', cm: [8, 14], model: 0.129, window: 0.7, tank: true, bottom: true, w: (h) => (night(h) || h >= 16.5 ? 12 : 3) },
  magoi: { name: 'Wild carp', jp: 'magoi', rare: 'rare', cm: [30, 58], model: 0.323, window: 0.55, tank: false, w: (h) => (dawn(h) ? 6 : 2.2) },
  namazu: { name: 'Catfish', jp: 'namazu', rare: 'rare', cm: [32, 56], model: 0.389, window: 0.5, tank: false, bottom: true, w: (h) => (night(h) ? 7 : h >= 17 ? 4 : 0.6) },
};
export const SPECIES_IDS = Object.keys(SPECIES);
export const RARE_NAME = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare' };

/** What takes the bait now. The first fish of the lesson is always a funa (Pepsi's sure thing). */
export function rollSpecies(hour, { reel = false, lesson = false, rnd = Math.random } = {}) {
  if (lesson) return 'funa';
  const W = SPECIES_IDS.map((id) => {
    const s = SPECIES[id];
    let w = s.w(hour);
    if (reel && s.rare === 'rare') w *= 2.2; // (further out, deeper water)
    if (reel && id === 'kuromedaka') w *= 0.4; // (a medaka won't take a big hook)
    return w;
  });
  let r = rnd() * W.reduce((a, b) => a + b, 0);
  for (let i = 0; i < W.length; i++) if ((r -= W[i]) <= 0) return SPECIES_IDS[i];
  return 'funa';
}

/** A size within the species' range, the middle the most likely. */
export function rollSize(id, rnd = Math.random) {
  const [a, b] = SPECIES[id].cm, u = (rnd() + rnd() + rnd()) / 3;
  return Math.round((a + (b - a) * u) * 10) / 10;
}

const cmText = (cm) => (cm < 10 ? cm.toFixed(1) : Math.round(cm)) + ' cm';
export function fishLabel(f) {
  const s = SPECIES[f.sp];
  return `${s.name} (${s.jp}) · ${cmText(f.cm)}`;
}
/** The model's scale for a fish this size. */
export const fishScale = (f) => f.cm / 100 / SPECIES[f.sp].model;
