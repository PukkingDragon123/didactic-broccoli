// The sun's path and what the sky looks like for it: pure functions of the date and time (no Three.js scene access).
//
// The lane sits at Tokyo's latitude. World axes: up = +y; the lane runs roughly east-west, turned LANE_TURN degrees so
// the late-afternoon sun hangs low over the street end of the lane (shining into the garage), like the original
// golden-hour shot. sunDir() points from the ground toward the sun.
import * as THREE from 'three';

const LAT = 35.7 * Math.PI / 180;
const SOLAR_NOON = 11.75; // JST, Tokyo is east of the 135°E meridian
const LANE_TURN = 26 * Math.PI / 180;
const D2R = Math.PI / 180;

/** Solar declination (radians) for a day of the year. */
export function declination(yday) { return 23.44 * D2R * Math.sin((2 * Math.PI * (284 + yday)) / 365); }

/** Sun altitude / azimuth (radians, azimuth from north, clockwise) at an hour of the day. */
export function sunPosition(yday, hour) {
  const dec = declination(yday);
  const H = (hour - SOLAR_NOON) * 15 * D2R;
  const sinAlt = Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(H);
  const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(LAT) - Math.tan(dec) * Math.cos(LAT)) + Math.PI;
  return { alt, az };
}

/** Unit vector toward the sun in world space. */
export function sunDir(yday, hour, out = new THREE.Vector3()) {
  const { alt, az } = sunPosition(yday, hour);
  const a = az + LANE_TURN;
  const c = Math.cos(alt);
  // north = -x, east = -z
  return out.set(-Math.cos(a) * c, Math.sin(alt), -Math.sin(a) * c);
}

/** Sunrise and sunset hours for a day of the year. */
export function sunTimes(yday) {
  const dec = declination(yday);
  const cosH = (Math.sin(-0.83 * D2R) - Math.sin(LAT) * Math.sin(dec)) / (Math.cos(LAT) * Math.cos(dec));
  const H = Math.acos(Math.max(-1, Math.min(1, cosH))) / D2R / 15;
  return { rise: SOLAR_NOON - H, set: SOLAR_NOON + H };
}

// ------------------------------------------------------------------ looks by sun altitude (degrees)
// Each key: alt, sky (zenith, upper, mid, horizon, glow toward the sun), sun colour + intensity, hemisphere sky/ground
// + intensity, fog colour, cloud tint, ambient env intensity, exposure, warmth of the grade.
// Re-keyed against real Tokyo light (owner, latest: realistic lighting that changes through the day): a deep, dark
// night with a dull warm light-pollution band at the horizon (the lamps are the real sources then), a blue hour, a
// golden low sun (orange key, lilac-blue sky fill, warm glow toward the sun only), a hazy warm morning with long raking
// shadows, and a crisp neutral noon under a deep zenith. The hemisphere fill stays modest so shade reads as shade;
// exp is the exposure for the open air at that hour (src/game/Lighting.js: interiors get their own).
const KEYS = [
  { alt: -18, zen: 0x060a14, up: 0x090e1c, mid: 0x0f1426, hor: 0x2a2228, glow: 0x2c2326, sun: 0x000000, si: 0, hs: 0x2c3a62, hg: 0x16141a, hi: 0.68, fog: 0x15161e, cloud: [0.13, 0.105, 0.1], env: 0.16, exp: 1.42, warm: 0 },
  { alt: -9, zen: 0x0c1532, up: 0x142248, mid: 0x1e2a56, hor: 0x3a3650, glow: 0x4a3648, sun: 0x000000, si: 0, hs: 0x3a4a86, hg: 0x1c1a24, hi: 0.75, fog: 0x20263c, cloud: [0.2, 0.17, 0.22], env: 0.24, exp: 1.36, warm: 0 },
  { alt: -3, zen: 0x1e3874, up: 0x30508c, mid: 0x60689c, hor: 0xb87c70, glow: 0xdc8660, sun: 0xff7038, si: 0, hs: 0x6674b6, hg: 0x2e2830, hi: 0.95, fog: 0x484866, cloud: [0.55, 0.38, 0.42], env: 0.36, exp: 1.22, warm: 0.004 },
  { alt: 2, zen: 0x3862a6, up: 0x6686be, mid: 0xaca2b8, hor: 0xf0a472, glow: 0xff9450, sun: 0xff8a40, si: 1.75, hs: 0x8890c6, hg: 0x684e40, hi: 1.0, fog: 0xbc9480, cloud: [1.0, 0.7, 0.55], env: 0.55, exp: 1.08, warm: 0.009 },
  { alt: 6, zen: 0x426eb2, up: 0x7294ca, mid: 0xb6b8ca, hor: 0xf0bc94, glow: 0xffac6c, sun: 0xffa262, si: 2.25, hs: 0x96a2d2, hg: 0x7a604c, hi: 1.12, fog: 0xccb29c, cloud: [1, 0.84, 0.7], env: 0.7, exp: 1.02, warm: 0.007 },
  { alt: 12, zen: 0x4a7cc0, up: 0x78a2d4, mid: 0xaec8dc, hor: 0xe2d8cc, glow: 0xf6d6b0, sun: 0xffcc98, si: 2.8, hs: 0xaebce2, hg: 0x867460, hi: 1.25, fog: 0xd4ccc2, cloud: [1, 0.94, 0.86], env: 0.88, exp: 0.97, warm: 0.005 },
  { alt: 25, zen: 0x4278c4, up: 0x70a4dc, mid: 0xa6cae6, hor: 0xd6e0e6, glow: 0xf0ece0, sun: 0xffe6c6, si: 3.15, hs: 0xbac8ec, hg: 0x8a7a6a, hi: 1.32, fog: 0xcfd6dc, cloud: [1, 1, 0.98], env: 1.0, exp: 0.93, warm: 0.003 },
  { alt: 50, zen: 0x3d76c8, up: 0x68a2e0, mid: 0xa0caec, hor: 0xd0e2ee, glow: 0xf4f4ee, sun: 0xfff6ec, si: 3.4, hs: 0xc2d2f2, hg: 0x928270, hi: 1.35, fog: 0xcad6e0, cloud: [1, 1, 1], env: 1.05, exp: 0.9, warm: 0.002 },
  { alt: 75, zen: 0x3a74c8, up: 0x66a0e0, mid: 0x9ec8ec, hor: 0xcee0ee, glow: 0xf6f6f0, sun: 0xfff8f0, si: 3.45, hs: 0xc4d4f4, hg: 0x948472, hi: 1.35, fog: 0xc8d4e0, cloud: [1, 1, 1], env: 1.05, exp: 0.9, warm: 0.002 },
];
const COLS = ['zen', 'up', 'mid', 'hor', 'glow', 'sun', 'hs', 'hg', 'fog'];
const NUMS = ['si', 'hi', 'env', 'exp', 'warm'];
const _a = new THREE.Color(), _b = new THREE.Color();

/** Sky look for a sun altitude (degrees); morning = true tints the low-sun colours a little pinker. Fills `out`. */
export function skyLook(altDeg, morning = false, out = null) {
  out ||= { cloud: [1, 1, 1] };
  let i = 0;
  while (i < KEYS.length - 2 && altDeg > KEYS[i + 1].alt) i++;
  const A = KEYS[i], B = KEYS[i + 1];
  const k = Math.min(1, Math.max(0, (altDeg - A.alt) / (B.alt - A.alt)));
  for (const c of COLS) { out[c] ||= new THREE.Color(); out[c].copy(_a.setHex(A[c])).lerp(_b.setHex(B[c]), k); }
  for (const n of NUMS) out[n] = A[n] + (B[n] - A[n]) * k;
  for (let j = 0; j < 3; j++) out.cloud[j] = A.cloud[j] + (B.cloud[j] - A.cloud[j]) * k;
  // dawn: a cooler, rosier low sun than the evening's amber
  // (and a hazier, softer morning: the low sun's light through the night's damp air, up to mid-morning)
  if (morning && altDeg < 32 && altDeg > -10) {
    const m = altDeg < 6 ? 1 - (6 - altDeg) / 16 : Math.max(0, 1 - (altDeg - 6) / 26);
    out.glow.lerp(_a.setHex(0xf4a8a0), 0.35 * m);
    out.hor.lerp(_a.setHex(0xeec8b8), 0.3 * m);
    out.mid.lerp(_a.setHex(0xc8c8d8), 0.2 * m);
    out.fog.lerp(_a.setHex(0xd8c8c0), 0.25 * m);
    out.sun.lerp(_a.setHex(0xffc088), 0.4 * m);
    out.hs.lerp(_a.setHex(0xb4b8e0), 0.2 * m);
  }
  // 0 by day .. 1 at full night (drives stars, city windows, street lamps)
  out.night = Math.min(1, Math.max(0, (2 - altDeg) / 10));
  out.day = Math.min(1, Math.max(0, (altDeg + 2) / 14));
  return out;
}
