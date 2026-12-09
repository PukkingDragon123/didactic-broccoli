// The looks of the bizarre homage's people (fixed presets for makeSpec, never on the street): the Harvest boy, the old
// tourist in the disguise, the troublemakers the Stand deals with and the officer from the koban. All original.
//   jj_ken       Ken'ichi Ōba ("Ken-chan"), 14: a big, heavyset, cheerful lad, striped tee, spiky tufted hair
//   jj_tourist   Harlan Pike: tall, broad, white beard, a fedora, a long khaki trench over a tweed waistcoat, a cane
//   jj_thief     the snatch thief: dark windbreaker, a surgical mask, a black cap pulled low
//   jj_scalper   the scalpers: caps, short-sleeved shirts and big packed rucksacks (seed picks the colours)
//   jj_punk      the Kurogane gang (not Tetsu's lot): punch perms, long white or green gakuran, sunglasses
//   jj_robber    the night robber: dark hood up, a mask, work jacket
//   jj_officer   the koban's officer: light blue shirt, navy cap and trousers
import { registerPreset } from '../people/presets.js';

const hexc = (n) => [(n >> 16) & 255, (n >> 8) & 255, n & 255];

registerPreset('jj_ken', () => ({
  // a big, heavyset lad: round belly over the belt, thick arms and neck, broad; spiky tufts of black hair, small eyes in
  // full cheeks, a little mouth, a striped tee (summer uniform's off: it's after school)
  sex: 'm', age: 'teen', H: 1.63, body: 'heavy', bodyMod: { belly: 2.5, waistD: 1.46, arm: 1.5, jowl: 1.4 }, build: 1.2, belly: 1.55,
  skin: [234, 198, 166],
  hair: { style: 'spiky', col: [30, 26, 30], part: 0, volume: 0.62 },
  face: { iris: hexc(0x3a2418), lid: 'single', eyeShape: 'round', browShape: 'soft', nose: 'button', mouthShape: 'small', jaw: 'wide',
    chinW: 1.18, cheekK: 1.14, eyeW: 0.74, eyeH: 0.86, browW: 1.15, browArch: 0.7, lipFull: 0.9, blush: 0.7, cheekLine: 0.7, ink: 1.15 },
  top: { kind: 'tee', col: [236, 226, 196], col2: [58, 112, 92], print: 'stripes' },
  bottom: { kind: 'slacks', col: [26, 28, 40], belt: [24, 22, 20], noCrease: true, wide: true },
  shoes: { kind: 'sneaker', col: [238, 236, 228], col2: [214, 150, 40] }, socks: { col: [238, 238, 238] },
  acc: [{ kind: 'shoulderbag', col: [120, 98, 62], side: -1, school: true }],
  walk: { style: 'young' },
}));

registerPreset('jj_tourist', () => ({
  sex: 'm', age: 'elder', H: 1.93, body: 'bigchest', build: 1.14, belly: 0.3,
  skin: [238, 206, 184],
  hair: { style: 'short', col: [236, 234, 228], grey: 1 },
  face: { iris: hexc(0x4a6c94), lid: 'double', tilt: 0, eyeH: 1.0, wrinkles: 1, spots: 0.6, browW: 1.6, browArch: 0.4, lipFull: 0.8, stubble: 0 },
  hat: { kind: 'fedora', col: [92, 70, 50], col2: [40, 30, 26] },
  top: { kind: 'jacket', col: [156, 132, 92], shirt: [232, 226, 210] },
  bottom: { kind: 'slacks', col: [70, 62, 54], belt: [50, 34, 24], noCrease: false },
  shoes: { kind: 'oxford', col: [84, 52, 34] }, socks: { col: [60, 50, 44] },
  garb: { coat: { len: 1.0 } },
  acc: [{ kind: 'beard', col: [238, 236, 230] }, { kind: 'cane', col: [70, 44, 26] }],
  walk: { style: 'elder', hunch: 0.15 },
}));

registerPreset('jj_thief', ({ rr }) => ({
  sex: 'm', age: 'adult', H: rr(1.68, 1.76), body: 'slim', build: 0.94,
  skin: [222, 184, 148],
  hair: { style: 'short', col: [30, 28, 30] },
  face: { lid: 'mono', tilt: 0.9, eyeH: 0.8, browW: 1.3, browArch: 1.6 },
  hat: { kind: 'cap', col: [30, 30, 34], col2: [40, 40, 44] },
  top: { kind: 'workjacket', col: [40, 46, 56] },
  bottom: { kind: 'jeans', col: [36, 40, 56], belt: [30, 24, 20] },
  shoes: { kind: 'sneaker', col: [60, 60, 64], col2: [30, 30, 34] }, socks: { col: [40, 40, 44] },
  acc: [{ kind: 'mask', col: [236, 236, 232] }],
  walk: { style: 'brisk' },
}));

registerPreset('jj_scalper', ({ pick, rr, jit }) => ({
  sex: 'm', age: 'adult', H: rr(1.66, 1.78), build: rr(0.96, 1.08),
  skin: pick([[236, 204, 176], [224, 186, 152], [214, 172, 136]]),
  hair: { style: pick(['short', 'messy', 'mushroom']), col: [32, 28, 30] },
  face: { lid: 'mono', tilt: 0.6, browW: 1.1, stubble: rr(0.1, 0.4) },
  glasses: pick([null, { kind: 'horn', col: [24, 22, 24], thick: 1.4 }]),
  hat: { kind: 'cap', col: jit(pick([0xa02a2a, 0x2a3a6a, 0x3a5a3a]), 0.04), col2: [238, 236, 228] },
  top: { kind: 'shirt', col: jit(pick([0xc8d0c8, 0xd8c8a8, 0x9aa8b8]), 0.04), sleeve: 'short', tuck: true },
  bottom: { kind: 'cargo', col: jit(pick([0x8a8466, 0x5a5c50]), 0.05) },
  shoes: { kind: 'sneaker', col: [228, 224, 214], col2: [60, 60, 70] }, socks: { col: [230, 230, 230] },
  acc: [{ kind: 'backpack', col: jit(pick([0x3a4a6a, 0x5a4a32, 0x3a3a3e]), 0.05) }],
  walk: { style: 'brisk' },
}));

registerPreset('jj_punk', ({ pick, rr }) => {
  const white = pick([true, false]);
  const gaku = white ? [226, 222, 210] : [38, 70, 52];
  return {
    sex: 'm', age: 'teen', H: rr(1.72, 1.82), build: rr(1.0, 1.08),
    skin: pick([[226, 188, 152], [214, 172, 136]]),
    hair: pick([{ style: 'perm', col: [40, 30, 28] }, { style: 'pompadour', regent: true, col: [150, 100, 56] }, { style: 'buzz', col: [30, 28, 30] }]),
    face: { lid: 'mono', tilt: 0.2, eyeW: 0.9, eyeH: 0.72, browW: 0.55, browArch: 1.0 },
    glasses: { kind: 'sun', col: [30, 28, 30], thick: 1 },
    top: { kind: 'gakuran', col: gaku },
    bottom: { kind: 'slacks', col: [26, 24, 30], belt: [20, 18, 18], noCrease: true, wide: true },
    shoes: { kind: 'oxford', col: [24, 22, 26], point: 1.6 }, socks: { col: [28, 26, 32] },
    garb: { coat: { len: 0.95 } },
    acc: [],
    walk: { style: 'slouch' },
  };
});

registerPreset('jj_robber', () => ({
  sex: 'm', age: 'adult', H: 1.75, body: 'stocky', build: 1.04,
  skin: [218, 180, 146],
  hair: { style: 'buzz', col: [30, 28, 30] },
  face: { lid: 'mono', tilt: 1.1, eyeH: 0.74, browW: 1.4 },
  hat: { kind: 'hood', col: [36, 36, 42] },
  top: { kind: 'workjacket', col: [44, 44, 50] },
  bottom: { kind: 'slacks', col: [30, 30, 36], noCrease: true },
  shoes: { kind: 'boots', col: [26, 22, 22] }, socks: { col: [30, 30, 36] },
  acc: [{ kind: 'mask', col: [40, 40, 44] }],
  walk: { style: 'brisk' },
}));

registerPreset('jj_officer', () => ({
  sex: 'm', age: 'adult', H: 1.74, build: 1.04,
  skin: [226, 190, 156],
  hair: { style: 'short', col: [30, 28, 30] },
  face: { lid: 'mono', tilt: 0.4, browW: 1.2 },
  hat: { kind: 'cap', col: [34, 44, 82], col2: [222, 190, 92] },
  top: { kind: 'polo', col: [168, 198, 228], band: [34, 44, 82], sleeve: 'short', uniform: true },
  bottom: { kind: 'slacks', col: [32, 38, 66], noCrease: true },
  shoes: { kind: 'boots', col: [22, 20, 22] }, socks: { col: [30, 30, 36] },
  acc: [{ kind: 'pouch', col: [26, 24, 26] }],
  walk: { style: 'brisk' },
}));

export const JJ_PRESETS = ['jj_ken', 'jj_tourist', 'jj_thief', 'jj_scalper', 'jj_punk', 'jj_robber', 'jj_officer'];
