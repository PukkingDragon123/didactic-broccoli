// The nature kit's shared state (ported from Hoot Hollow): one set of live uniforms every plant, grass field and
// water surface reads, fed once a frame by natureTick() (src/plugins/nature.js) from the game's own clock, calendar,
// sun, sky dome and player instead of Hoot Hollow's sky module.
//
//   wind          { uTime, uWind (xy direction, z strength), uPush[6] }: BUSHED's wind for leaves and ground cover
//   NATURE        uniforms for the grass and the water: time, wind, things pushing the grass, sun and sky colours,
//                 wet (rain), the day of the year
//   natureTick(game, dt)   advance everything (called from the plugin's updater)
//   seasonRows(kind, doy)  -> [rowA, rowB, t]: which season rows of the leaf atlas a tree kind wears today
//   onNature(fn)           per-tick hooks for the kit's own modules (tree LOD, grass distance culling)
import * as THREE from 'three';

export const wind = {
  uTime: { value: 0 },
  uWind: { value: new THREE.Vector3(0.82, 0.57, 0.08) },
  uPush: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },
};

export const NATURE = {
  uTime: wind.uTime,
  /** grass sway: wind direction x strength */
  uGWind: { value: new THREE.Vector2(0.82, 0.57) },
  /** things pressing the grass down: x, z, radius, strength */
  uPush: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },
  /** 0..1 rain-soaked (darker, glossier ground, grass and water) */
  uWet: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.3, 0.8, 0.4).normalize() },
  uSunCol: { value: new THREE.Color(1, 0.95, 0.85) },
  uSkyUp: { value: new THREE.Color(0x8fb4d8) },
  uSkyHor: { value: new THREE.Color(0xdcdccc) },
  uNight: { value: 0 },
  /** 0..1 how many wildflowers are in bloom; 0..1 fallen leaves in the short grass */
  uBloom: { value: 1 },
  uLitter: { value: 0 },
  uPetal: { value: 0 }, // (cherry petals falling: the end of the sakura's bloom)
  /** grass colour for the season (fresh in spring, straw in winter) */
  uGTint: { value: new THREE.Color(1, 1, 1) },
};

// ------------------------------------------------------------------ seasons (Tokyo-ish phenology, day of the year)
// rows of the leaf atlas under the species' summer row: 0 summer, 1 autumn, 2 spring, 3 winter, 4 none (bare wood).
// Each key is [day of year, row]; between two keys with different rows the trees turn, card by card.
const PHENO = {
  keyaki: [[64, 3], [86, 2], [124, 2], [140, 0], [296, 0], [318, 1], [334, 1], [350, 3]],
  sakura: [[76, 3], [86, 2], [101, 2], [113, 0], [280, 0], [300, 1], [318, 1], [333, 3]],
  // the persimmons hang on into the new year, then the birds have them: bare until the leaves come in April
  kaki: [[20, 3], [40, 4], [78, 4], [96, 2], [128, 2], [145, 0], [285, 0], [304, 1], [334, 1], [348, 3]],
  pine: [[45, 3], [62, 0], [96, 0], [106, 2], [134, 2], [150, 0], [292, 0], [306, 1], [330, 1], [346, 3]],
  // the willow is the first green of the year by the river (lime with catkins in March) and the last to yellow
  yanagi: [[44, 3], [62, 2], [112, 2], [130, 0], [304, 0], [322, 1], [342, 1], [356, 3]],
};
export function seasonRows(kind, doy) {
  const K = PHENO[kind];
  if (!K) return [0, 0, 0];
  const n = K.length;
  for (let i = 0; i < n; i++) {
    const [d0, r0] = K[i], [d1raw, r1] = K[(i + 1) % n];
    const d1 = i + 1 < n ? d1raw : d1raw + 365;
    let d = doy;
    if (i + 1 >= n && d < d0) d += 365;
    if (d >= d0 && d < d1) {
      if (r0 === r1) return [r0, r0, 0];
      return [r0, r1, (d - d0) / (d1 - d0)];
    }
  }
  // before the first key: the last key's row, held over from last year
  const last = K[n - 1][1];
  return [last, last, 0];
}

// ------------------------------------------------------------------ the tick
const hooks = [];
/** Run fn(game, dt, cam) every nature tick (tree LOD, grass culling...). */
export function onNature(fn) { hooks.push(fn); }

const _v = new THREE.Vector3(), _c = new THREE.Color();
let skyT = 0;
export const state = { doy: 100, quality: 'medium', t: 0 };

export function natureTick(game, dt) {
  const t = (state.t += dt);
  wind.uTime.value = t;
  // a calm town breeze with slow gusts (no weather system yet: game.weather?.wind would scale it)
  const windK = 0.6 + (game.weather?.wind ?? 0.25) * 1.6;
  const gust = (0.06 + 0.035 * Math.sin(t * 0.21) + 0.02 * Math.sin(t * 0.53 + 1.3)) * windK;
  wind.uWind.value.z = gust;
  NATURE.uGWind.value.set(0.82, 0.57).multiplyScalar(0.45 + gust * 4.5);
  NATURE.uWet.value = Math.max(0, Math.min(1, game.weather?.rain ?? game.weather?.wet ?? 0));
  // the player (and a couple of the nearest people) push the grass aside
  const pl = game.player, P = NATURE.uPush.value, W = wind.uPush.value;
  if (pl?.pos) { P[0].set(pl.pos.x, pl.pos.z, 0.55, 1); W[0].set(pl.pos.x, pl.pos.z, 0.55, 1); }
  // the sky, sun and season (4 Hz is plenty)
  if ((skyT -= dt) <= 0) {
    skyT = 0.25;
    const su = game.garage?.town?.skyMat?.uniforms;
    if (su) {
      NATURE.uSkyUp.value.copy(su.uUp.value);
      NATURE.uSkyHor.value.copy(su.uHor.value).lerp(su.uMid.value, 0.4);
      NATURE.uNight.value = su.uNight?.value ?? 0;
    }
    const sun = game.garage?.lights?.sun;
    if (sun) {
      NATURE.uSunDir.value.copy(_v.copy(sun.position).sub(sun.target?.position ?? _v.set(0, 0, 0)).normalize());
      NATURE.uSunCol.value.copy(sun.color).multiplyScalar(Math.min(1.5, sun.intensity / 2.6));
    }
    const cal = game.calendar;
    if (cal?.yearDay) state.doy = cal.yearDay();
    state.quality = game.renderer?.qualityName ?? state.quality;
    // the meadow through the year: flowers from March to October, leaves in the grass in late autumn
    const d = state.doy;
    NATURE.uBloom.value = d < 70 ? 0.1 : d < 100 ? 0.1 + (d - 70) / 30 * 0.9 : d < 280 ? 1 : d < 320 ? 1 - (d - 280) / 40 * 0.8 : 0.2;
    NATURE.uLitter.value = d > 300 && d < 350 ? Math.sin((d - 300) / 50 * Math.PI) : d >= 350 || d < 40 ? 0.25 : 0;
    NATURE.uPetal.value = d > 86 && d < 122 ? Math.sin((d - 86) / 36 * Math.PI) : 0;
    _c.setRGB(1, 1, 1);
    if (d >= 330 || d < 60) _c.setRGB(1.12, 1.0, 0.7); // winter: korai-shiba goes straw
    else if (d < 100) _c.lerpColors(new THREE.Color(1.12, 1.0, 0.7), new THREE.Color(1, 1.04, 0.9), (d - 60) / 40);
    else if (d > 290) _c.lerpColors(new THREE.Color(1, 1, 1), new THREE.Color(1.12, 1.0, 0.7), (d - 290) / 40);
    NATURE.uGTint.value.copy(_c);
  }
  for (const fn of hooks) fn(game, dt, game.camera);
}
