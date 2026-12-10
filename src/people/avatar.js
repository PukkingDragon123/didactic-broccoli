// The player's own character (saved in state.avatar): a base look (body, skin, hair, clothes) plus cosmetics
// (hats, outfits, glasses... see cosmetics.js), bought with yen and equipped per slot.
//   const h = createAvatarHuman(game.state.avatar);  // a Human (see Human.js) wearing the equipped cosmetics
//   game.events.emit('avatar') whenever the saved look changes (the menu / first-person body rebuild then).
// Used by the menu (third person) and the first-person body, so both always match.
import { Human } from './Human.js';
import { makeSpec } from './presets.js';
import { bodyHeight, resolveBody, SHAPE_KEYS } from './bodyTypes.js';
import { hex, mixc } from './paintlib.js';
import { applyCosmeticSpec, dressHuman, COSMETICS, COSMETIC_BY_ID, SLOTS } from './cosmetics.js';
import '../cosmetics/catalog.js'; // the bigger wardrobe: more hats, glasses, outfits, bags, shoes, photo-print tees
import './poses.js';

export { COSMETICS, COSMETIC_BY_ID };

// ------------------------------------------------------------------ base look options (free)
export const LOOK = {
  body: [{ id: 'm', name: 'Type A' }, { id: 'f', name: 'Type B' }],
  // body type (bodyTypes.js): the same rig, a different build and height
  shape: [
    { id: 'average', name: 'Regular' }, { id: 'slim', name: 'Slim' }, { id: 'lanky', name: 'Tall and thin' }, { id: 'petite', name: 'Short' },
    { id: 'stocky', name: 'Stocky' }, { id: 'buff', name: 'Buff' }, { id: 'bigchest', name: 'Big chest' }, { id: 'chubby', name: 'Chubby' },
    { id: 'heavy', name: 'Heavy' }, { id: 'pear', name: 'Pear' },
  ],
  skin: [
    { id: 'fair', col: 0xf3d6c0 }, { id: 'light', col: 0xecc8aa }, { id: 'medium', col: 0xe0b48e }, { id: 'warm', col: 0xd6a37a },
    { id: 'tan', col: 0xc08a60 }, { id: 'brown', col: 0x8c5a3c }, { id: 'deep', col: 0x5e3a28 },
  ],
  hair: [
    { id: 'messy', name: 'Messy' }, { id: 'short', name: 'Short' }, { id: 'sidepart', name: 'Side part' }, { id: 'buzz', name: 'Buzz' },
    { id: 'mushroom', name: 'Mushroom' }, { id: 'bob', name: 'Bob' }, { id: 'ponytail', name: 'Ponytail' }, { id: 'long', name: 'Long' },
    { id: 'twintails', name: 'Twin tails' }, { id: 'bun', name: 'Bun' },
    // (1999's other heads)
    { id: 'perm', name: 'Perm' }, { id: 'spiky', name: 'Spiky' },
  ],
  hairCol: [
    { id: 'black', col: 0x2a2428 }, { id: 'brown', col: 0x5a3626 }, { id: 'chestnut', col: 0x8a5632 }, { id: 'blonde', col: 0xd8b878 },
    { id: 'ginger', col: 0xb05a2a }, { id: 'silver', col: 0xc4c0ba }, { id: 'pink', col: 0xe88aaa }, { id: 'blue', col: 0x3a5cb0 },
    { id: 'chapatsu', col: 0xa0663a }, { id: 'bleach', col: 0xe6cc8c }, { id: 'lilac', col: 0x9a8cc0 },
  ],
  top: [{ id: 'tee', name: 'T-shirt' }, { id: 'knit', name: 'Sweater' }, { id: 'flannel', name: 'Flannel' }, { id: 'aloha', name: 'Aloha' }],
  topCol: [
    { id: 'tomato', col: 0xd8553a }, { id: 'mustard', col: 0xe0a830 }, { id: 'mint', col: 0x7cc8a4 }, { id: 'sky', col: 0x6aa6dc },
    { id: 'navy', col: 0x2a3658 }, { id: 'plum', col: 0x7a4a82 }, { id: 'white', col: 0xf2f0ea }, { id: 'charcoal', col: 0x3a3a3e },
  ],
  bottom: [
    { id: 'jeans', name: 'Jeans' }, { id: 'cargo', name: 'Cargo' }, { id: 'shorts', name: 'Shorts' }, { id: 'slacks', name: 'Black pants' }, { id: 'skirt', name: 'Skirt' },
    { id: 'tobi', name: 'Tobi pants' }, { id: 'longskirt', name: 'Long skirt' }, { id: 'plaidskirt', name: 'Plaid skirt' },
  ],
  // bottoms colour: 'auto' keeps each cut's own cloth (denim jeans, khaki cargo...)
  botCol: [
    { id: 'auto', name: 'As made', col: null }, { id: 'denim', col: 0x3a4c70 }, { id: 'khaki', col: 0x8a8466 }, { id: 'olive', col: 0x55603a },
    { id: 'black', col: 0x24242a }, { id: 'navy', col: 0x2c3048 }, { id: 'brick', col: 0x8a3a30 }, { id: 'cream', col: 0xd6caa8 }, { id: 'grey', col: 0x6a6a70 },
  ],
  // the face (spec.face in src/people/face.js): eye shape, brows, cheeks, eye colour
  eyes: [
    { id: 'classic', name: 'Classic', f: {} }, { id: 'round', name: 'Round', f: { eyeW: 1.06, eyeH: 1.28, tilt: 0.15 } },
    { id: 'almond', name: 'Almond', f: { eyeW: 1.1, eyeH: 0.86, tilt: 1.05 } }, { id: 'sleepy', name: 'Sleepy', f: { eyeH: 0.68, tilt: -0.25, lid: 'mono' } },
    { id: 'sharp', name: 'Sharp', f: { eyeW: 1.04, eyeH: 0.74, tilt: 1.45, lid: 'mono' } }, { id: 'sparkly', name: 'Sparkly', f: { eyeW: 1.14, eyeH: 1.4, tilt: 0.35 } },
  ],
  brows: [
    { id: 'soft', name: 'Soft', f: {} }, { id: 'thick', name: 'Thick', f: { browW: 1.65 } }, { id: 'thin', name: 'Thin', f: { browW: 0.6 } },
    { id: 'arched', name: 'Arched', f: { browArch: 2.5 } }, { id: 'straight', name: 'Straight', f: { browArch: 0.2, browW: 1.2 } },
  ],
  cheeks: [
    { id: 'none', name: 'Plain', f: {} }, { id: 'blush', name: 'Rosy', f: { blush: 0.95 } }, { id: 'freckles', name: 'Freckles', f: { freckles: 1 } },
    { id: 'both', name: 'Rosy freckles', f: { blush: 0.85, freckles: 0.9 } },
  ],
  eyeCol: [
    { id: 'brown', col: 0x482c1e }, { id: 'dark', col: 0x281c18 }, { id: 'hazel', col: 0x6e5028 }, { id: 'grey', col: 0x646e78 },
    { id: 'green', col: 0x3c6e46 }, { id: 'blue', col: 0x3c5a96 }, { id: 'violet', col: 0x6a4a8a },
  ],
};
/** How far the height rule reaches either way (a fraction of the build's height). */
export const HT_RANGE = 0.08;
const col = (list, id) => (list.find((o) => o.id === id) || list[0]).col;
const opt = (list, id) => list.find((o) => o.id === id) || list[0];

/** A brand-new save's character: Grandpa's grandkid in a tee and jeans. hat / outfit / face / bag / shoes: equipped cosmetic ids. */
export const AVATAR_DEFAULT = {
  v: 1, seed: 7,
  body: 'm', shape: 'average', skin: 'light', hair: 'messy', hairCol: 'black', top: 'tee', topCol: 'tomato', bottom: 'jeans',
  botCol: 'auto', eyes: 'classic', brows: 'soft', cheeks: 'none', eyeCol: 'brown',
  wt: 0, ht: 0, // (the salon's scale and height rule: -1..1, lighter..heavier and shorter..taller than the build)
  hat: null, outfit: null, face: null, bag: null, shoes: null,
  owned: [],
};

/** A complete avatar record (fills missing fields; old saves and the first stub's { preset, seed } still work). */
export function normalizeAvatar(a) {
  const r = { ...AVATAR_DEFAULT, ...(a || {}) };
  r.owned = Array.isArray(r.owned) ? r.owned.filter((id) => COSMETIC_BY_ID[id]) : [];
  for (const { id: s } of SLOTS) if (r[s] && COSMETIC_BY_ID[r[s]]?.slot !== s) r[s] = null;
  for (const k of ['wt', 'ht']) r[k] = Math.max(-1, Math.min(1, Number.isFinite(+r[k]) ? +r[k] : 0));
  return r;
}

/** The human spec for an avatar look (also used for the menu crew's friends). */
export function avatarSpec(a) {
  a = normalizeAvatar(a);
  const f = a.body === 'f';
  const spec = makeSpec(f ? 'office_lady' : 'salaryman', a.seed || 7);
  const tc = hex(col(LOOK.topCol, a.topCol)), dark = tc[0] + tc[1] + tc[2] < 260;
  Object.assign(spec, {
    name: 'You', sex: f ? 'f' : 'm', age: 'adult', H: f ? 1.64 : 1.72, build: f ? 0.95 : 1, belly: 0, bust: 0.8,
    glasses: null, hat: null, legs: 'skin', socks: { col: [240, 240, 238] },
    walk: { style: 'young' },
    acc: [],
    body: opt(LOOK.shape, a.shape).id, bodyMod: null,
  });
  // the scale: the build blended toward slim (lighter) or heavy (heavier); the height rule: a little shorter or taller
  // (the same rig: only the shape parameters and the height, as every body type does)
  if (a.wt) {
    const B0 = resolveBody(spec), Bt = resolveBody({ ...spec, body: a.wt < 0 ? 'slim' : 'heavy' }), k = Math.abs(a.wt) * 0.8;
    spec.bodyMod = Object.fromEntries(SHAPE_KEYS.map((key) => [key, B0[key] + (Bt[key] - B0[key]) * k]));
  }
  spec.H *= bodyHeight(spec, 0.5) * (1 + a.ht * HT_RANGE);
  spec.skin = hex(col(LOOK.skin, a.skin));
  const hc = hex(col(LOOK.hairCol, a.hairCol));
  spec.hair = { style: a.hair, col: hc, part: 1, volume: 1 };
  spec.hair.hi = hc[0] < 80 ? mixc(hc, [176, 180, 214], 0.75) : mixc(hc, [255, 244, 222], 0.55);
  // (the player's face: a clean, even face type, not a seeded passer-by's moles and bags; the LOOK options shape it)
  spec.face = { ...spec.face, eyeShape: 'almond', browShape: f ? 'arched' : 'straight', nose: f ? 'small' : 'straight', mouthShape: 'even', jaw: f ? 'round' : 'square', chinW: 1, chinZ: 0, earK: 1, noseK: 1, bags: 0, moles: [], freckles: 0, cheekLine: 0, ink: 1,
    stubble: 0, wrinkles: 0, spots: 0, mustache: false, makeup: f ? { liner: 0.25, lash: 0.6, blush: [236, 140, 140] } : null, lipstick: null, blush: f ? 0.4 : 0.28, browW: f ? 1 : 1.1, lid: 'double', tilt: 0.5 };
  // face features (eye shape, brows, cheeks multiply / replace the defaults above), eye colour
  const br = opt(LOOK.brows, a.brows).f;
  Object.assign(spec.face, opt(LOOK.eyes, a.eyes).f, opt(LOOK.cheeks, a.cheeks).f, br.browW ? { ...br, browW: br.browW * spec.face.browW } : br);
  spec.face.iris = hex(col(LOOK.eyeCol, a.eyeCol));
  const tops = {
    tee: { kind: 'tee', col: tc, print: 'none', col2: [244, 242, 236], sleeve: 'short' },
    knit: { kind: 'knit', col: tc, sleeve: 'long' },
    flannel: { kind: 'flannel', col: tc, col2: dark ? [220, 214, 200] : [40, 34, 36], tuck: false },
    aloha: { kind: 'aloha', col: tc, col2: dark ? [240, 200, 90] : [244, 240, 228] },
  };
  spec.top = tops[a.top] || tops.tee;
  const bots = {
    jeans: { kind: 'jeans', col: hex(0x3a4c70), belt: [40, 30, 24] },
    cargo: { kind: 'cargo', col: hex(0x8a8466) },
    shorts: { kind: 'shorts', col: hex(0x6a6a58) },
    slacks: { kind: 'slacks', col: hex(0x24242a), noCrease: true },
    skirt: { kind: 'skirt', cut: 'pleated', col: hex(0x2c3048) },
    tobi: { kind: 'tobi', col: hex(0x5a5c50) },
    longskirt: { kind: 'skirt', cut: 'long', col: hex(0x6a5a48) },
    plaidskirt: { kind: 'skirt', cut: 'pleated', col: hex(0x3a4a6a), plaid: hex(0x9a3a3a) },
  };
  spec.bottom = { ...(bots[a.bottom] || bots.jeans) };
  const bc = col(LOOK.botCol, a.botCol);
  if (bc != null) spec.bottom.col = hex(bc);
  if (['skirt', 'shorts', 'longskirt', 'plaidskirt'].includes(a.bottom)) { spec.legs = 'socks'; spec.socks = { col: [246, 246, 244] }; }
  spec.shoes = { kind: 'sneaker', col: [242, 240, 234], col2: hex(0xd03a30) };
  return applyCosmeticSpec(spec, a);
}

/**
 * Build the avatar as a Human wearing the equipped cosmetics. opts: { lazy (default false: painted right away) }.
 * The Human gets h.avatar (the normalised record) and h.cosmetics (the voxel rig; see dressHuman).
 */
export function createAvatarHuman(avatar = AVATAR_DEFAULT, opts = {}) {
  const a = normalizeAvatar(avatar);
  const h = new Human(avatarSpec(a), { lazy: opts.lazy ?? false });
  h.avatar = a;
  dressHuman(h, a);
  return h;
}

/** A random look for a friend in the menu (seeded), wearing some of the cosmetics. */
export function randomAvatar(seed, extra = {}) {
  let s = (seed * 2654435761) >>> 0;
  const r = () => ((s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 4294967296);
  const pick = (list) => list[Math.floor(r() * list.length)].id;
  const f = r() < 0.5;
  const fHair = ['bob', 'ponytail', 'long', 'twintails', 'bun', 'messy'], mHair = ['messy', 'short', 'sidepart', 'buzz', 'mushroom'];
  return normalizeAvatar({
    seed: 11 + seed * 13, body: f ? 'f' : 'm', skin: pick(LOOK.skin.slice(0, 6)), hair: (f ? fHair : mHair)[Math.floor(r() * 5.99)],
    hairCol: r() < 0.55 ? 'black' : pick(LOOK.hairCol), top: pick(LOOK.top), topCol: pick(LOOK.topCol),
    bottom: f && r() < 0.4 ? 'skirt' : pick(LOOK.bottom.slice(0, 4)), ...extra,
  });
}
