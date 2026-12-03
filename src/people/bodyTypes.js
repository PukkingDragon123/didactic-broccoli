// Body types for the people (the owner: "more body types for the NPCs, like buff, short, chest, fat"). Every person has
// one archetype, spec.body (an id below; makeSpec picks a seeded one per preset in src/people/presets.js, a caller may set
// it after makeSpec: spec.body = 'chubby'). A type is a set of shape parameters that proportions() (body.js) applies to
// the landmark widths and depths, so the mesh builders (blocky.js, head.js, the skirt / apron / coat / collar) and
// everything that reads P (hats, bags, worn parts, gestures) follow. The skeleton never changes: same bones, names, bind
// pose, clips and attach points; only the widths, the height (a range, applied by makeSpec) and the gait (Human.js
// STYLE, blended over the preset's own walk) differ.
//   BODY_TYPES / BODY_IDS          the table (per-sex overrides in .m / .f)
//   resolveBody(spec)              the parameters for this person (sex / age aware; milder on kids)
//   shapeBody(P, spec)             apply them to proportions (called at the end of proportions())
//   torsoRows(P) / torsoAt(P)      the torso's authored sections: rows [y, hx, hz, cz, tag]; (y) -> [hx, hz, cz]
//   torsoFront(P, y) / keepClear(..) the torso's front at y / a garment kept as clear of the body as on the average
//   pickBody(presetId, r)          a seeded body for a street preset (the 1970s-80s mix; null: the preset has none)
//   bodyHeight(spec, r)            the type's height factor (seeded inside its range)

// Shape parameters (all optional; multipliers default to 1, the others to 0):
//   sh shoulders (arm joints + the torso's top) · chest / chestD chest width / depth · waist / waistD · hips / hipsD
//   arm upper-arm girth (whole arm) · fore / wrist forearm and wrist relative to it · delt deltoid caps · bicep a bulge
//   leg thigh girth · calf / ankle relative to it · neck neck girth at its base · trap the slope to the neck
//   pec chest muscle (x the base pecs) · pecUp how much carries up the chest · bust (x spec.bust) · shelf a crisp lower
//   edge under the bust / pecs · belly (added, belly units as spec.belly) · bellyK (x the spec's own belly) · bellyW the
//   belly's sides (x H) · bellyLow / bellyHi / bellyChest how far the belly reaches down / up · shRound rounded shoulders
//   jowl a double chin in the jaw facets (0..1) · hump a rounded upper back (x H) · stoop walking hunch · foot foot width
//   ht heads-per-height (< 1: a relatively bigger head) · H [min, max] height factor · gait a Human.js STYLE · pace walk speed
export const BODY_TYPES = {
  average: { name: 'Average' },
  slim: {
    name: 'Slim', sh: 0.97, chest: 0.91, chestD: 0.92, waist: 0.88, waistD: 0.9, hips: 0.93, hipsD: 0.92, arm: 0.86, fore: 1.05, wrist: 1.08,
    leg: 0.88, calf: 1.04, ankle: 1.08, neck: 0.94, trap: 0.96, bust: 0.78, bellyK: 0.25, H: [1.0, 1.03],
  },
  lanky: {
    name: 'Lanky', sh: 0.98, chest: 0.88, chestD: 0.88, waist: 0.86, waistD: 0.88, hips: 0.9, hipsD: 0.9, arm: 0.82, fore: 1.06, wrist: 1.1,
    leg: 0.84, calf: 1.06, ankle: 1.1, neck: 0.9, trap: 0.92, bust: 0.75, bellyK: 0.2, hump: 0.004, ht: 1.035, H: [1.06, 1.1], gait: 'lanky', foot: 1.04,
  },
  petite: {
    name: 'Petite', sh: 0.95, chest: 0.96, waist: 0.95, hips: 0.97, arm: 0.94, leg: 0.95, neck: 0.96, ht: 0.95, H: [0.89, 0.93], gait: 'quick', foot: 0.94,
  },
  stocky: {
    name: 'Stocky', sh: 1.12, chest: 1.15, chestD: 1.14, waist: 1.17, waistD: 1.16, hips: 1.08, hipsD: 1.1, arm: 1.24, fore: 0.95, wrist: 0.9,
    leg: 1.2, calf: 0.96, ankle: 0.9, neck: 1.2, trap: 1.16, pec: 1.6, pecUp: 0.3, belly: 0.25, shRound: 0.5, ht: 0.97, H: [0.92, 0.96], gait: 'stocky', foot: 1.06,
    f: { pec: 1, pecUp: 0, bust: 1.1 },
  },
  buff: {
    name: 'Buff', sh: 1.17, chest: 1.15, chestD: 1.06, waist: 0.94, waistD: 1.02, hips: 0.98, arm: 1.4, fore: 0.92, wrist: 0.8, delt: 1.1, bicep: 1,
    leg: 1.16, calf: 1.0, ankle: 0.9, neck: 1.26, trap: 1.32, pec: 2.6, pecUp: 0.62, shelf: 0.8, bellyK: 0.1, H: [1.0, 1.03], gait: 'swagger', foot: 1.04,
    f: { sh: 1.1, chest: 1.06, arm: 1.26, neck: 1.12, trap: 1.15, pec: 1, pecUp: 0, shelf: 0, bust: 0.9, leg: 1.12 },
  },
  bigchest: {
    name: 'Big chest', // a barrel chest on men, busty on women
    m: { sh: 1.06, chest: 1.12, chestD: 1.22, waist: 1.04, waistD: 1.12, arm: 1.1, neck: 1.08, trap: 1.1, pec: 2.2, pecUp: 0.4, belly: 0.25, shRound: 0.6 },
    f: { chest: 1.02, chestD: 1.04, waist: 0.97, hips: 1.04, bust: 1.95, shelf: 1 },
  },
  chubby: {
    name: 'Chubby', sh: 1.05, chest: 1.1, chestD: 1.12, waist: 1.1, waistD: 1.16, hips: 1.1, hipsD: 1.1, arm: 1.24, fore: 0.9, wrist: 0.86,
    leg: 1.18, calf: 0.94, ankle: 0.88, neck: 1.14, trap: 1.14, pec: 1.6, belly: 0.85, bellyW: 0.003, bellyHi: 0.78, bellyChest: 0.12, shRound: 1,
    bust: 1.22, jowl: 0.45, gait: 'plod', foot: 1.04,
  },
  heavy: {
    name: 'Heavy', sh: 1.12, chest: 1.18, chestD: 1.26, waist: 1.19, waistD: 1.3, hips: 1.12, hipsD: 1.2, arm: 1.44, fore: 0.86, wrist: 0.76,
    leg: 1.34, calf: 0.88, ankle: 0.8, neck: 1.3, trap: 1.26, pec: 2, belly: 1.6, bellyW: 0.006, bellyLow: 0.24, bellyHi: 0.84, bellyChest: 0.28,
    shRound: 1.6, bust: 1.4, jowl: 1, H: [0.98, 1.02], gait: 'waddle', pace: 0.86, foot: 1.08,
  },
  pear: {
    name: 'Pear',
    f: { sh: 0.94, chest: 0.95, chestD: 0.96, waist: 1.0, hips: 1.2, hipsD: 1.15, leg: 1.16, calf: 0.94, ankle: 0.9, arm: 1.03, bust: 0.9 },
    m: { sh: 0.95, chest: 0.98, waist: 1.08, waistD: 1.06, hips: 1.15, hipsD: 1.1, leg: 1.1, calf: 0.95, belly: 0.3, bellyHi: 0.6 },
  },
  stooped: {
    name: 'Stooped', sh: 0.95, chest: 0.94, chestD: 0.96, waist: 1.02, arm: 0.9, fore: 1.04, leg: 0.9, calf: 1.04, neck: 0.95, trap: 0.94,
    hump: 0.013, stoop: 0.9, H: [0.95, 0.98], gait: 'elder',
  },
};
export const BODY_IDS = Object.keys(BODY_TYPES);

// which types make sense on whom (anything else falls back to the nearest that does)
const KID = { lanky: 'slim', buff: 'stocky', bigchest: 'stocky', pear: 'chubby', stooped: 'average' };
const TEEN = { stooped: 'average' };
const TEEN_F = { stooped: 'average', bigchest: 'average' };
const YOUNG = { stooped: 'average' }; // (adults: a stoop is an old person's)

const MULT = ['sh', 'chest', 'chestD', 'waist', 'waistD', 'hips', 'hipsD', 'arm', 'fore', 'wrist', 'delt', 'leg', 'calf', 'ankle', 'neck', 'trap', 'pec', 'bust', 'bellyK', 'ht', 'foot', 'pace'];
const ADD = ['pecUp', 'shelf', 'belly', 'bellyW', 'bellyLow', 'bellyChest', 'shRound', 'jowl', 'hump', 'stoop', 'bicep'];

/** The body type id this person really gets (sex / age fallbacks). */
export function bodyIdOf(spec) {
  let id = spec.body && BODY_TYPES[spec.body] ? spec.body : 'average';
  const map = spec.age === 'kid' ? KID : spec.age === 'teen' ? (spec.sex === 'f' ? TEEN_F : TEEN) : spec.age === 'elder' ? null : YOUNG;
  if (map && map[id]) id = map[id];
  return id;
}

/** The shape parameters for this person (milder on children and teens; spec.bodyMod overrides single values). */
export function resolveBody(spec) {
  const id = bodyIdOf(spec), T = BODY_TYPES[id];
  const raw = { ...T, ...(spec.sex === 'f' ? T.f : T.m), ...(spec.bodyMod || {}) };
  const k = spec.age === 'kid' ? 0.82 : spec.age === 'teen' ? (id === 'buff' ? 0.72 : 0.9) : 1;
  const B = { id, gait: raw.gait || null, H: raw.H || [1, 1], bellyHi: raw.bellyHi ?? 0.67 };
  for (const m of MULT) B[m] = 1 + ((raw[m] ?? 1) - 1) * k;
  for (const a of ADD) B[a] = (raw[a] ?? 0) * k;
  B.pace = raw.pace ?? 1; // (walking speed: not eased)
  return B;
}

/** The type's height factor for this person, seeded inside its range (r: a 0..1 random). */
export function bodyHeight(spec, r = 0.5) {
  const B = resolveBody(spec), [a, b] = B.H;
  const k = spec.age === 'kid' ? 0.6 : 1; // (children: milder)
  return 1 + (a + (b - a) * r - 1) * k;
}

// ------------------------------------------------------------------ the torso's sections (shared by every builder)
/**
 * Rows [y, hx, hz, cz, tag] bottom to top (the blocky torso's authored sections before clothing ease and the pec / back
 * mods). The belly pushes the front only (the back stays put), its sides widen the waist; a crisp shelf under the bust /
 * pecs where the type asks for one.
 */
export function torsoRows(P) {
  const h = P.H, hu = P.hu, B = P.belly, b = P.bust, bw = P.bellyW || 0, S = P.shape || {};
  const lo = S.bellyLow || 0, hi = P.bellyHi ?? 0.67, bc = S.bellyChest || 0, sr = S.shRound || 0;
  const rows = [
    [P.crotchY - 0.012 * h, P.hipsX * 0.9, P.hipsZ * 0.92, -0.004 * h, 'crotch'],
    [P.hipY + 0.012 * h, P.hipsX + bw * 0.25, P.hipsZ + B * lo / 2, -0.003 * h + B * lo / 2, 'hip'],
    [P.pelvisY, (P.hipsX + P.waistX) / 2 + bw * 0.8, P.waistZ + B / 2, 0.002 * h + B / 2, 'pelvis'],
  ];
  // a belly's fullest line, a little above the belt (only when there is a belly: everyone else keeps their sections)
  if (B > 0.002 * h || bw > 0) {
    const t = 0.45, ap = 1.04;
    rows.push([P.pelvisY + (P.waistY + 0.003 * h - P.pelvisY) * t, lerp((P.hipsX + P.waistX) / 2, P.waistX, t) + bw, P.waistZ + B * ap / 2, 0.002 * h + B * ap / 2, 'apex']);
  }
  rows.push([P.waistY + 0.003 * h, P.waistX + bw * 0.7, P.waistZ + B * hi / 2, 0.002 * h + B * hi / 2, 'waist']);
  if (S.shelf > 0) {
    // the ribcage just under the bust / pecs: the bust (or the pec) then stands off it as a shelf
    const t = 1 - 0.22 * Math.min(1, S.shelf), y = P.bustY - 0.022 * h;
    const front = lerp(P.waistZ + B * hi + 0.002 * h, P.chestZ + 0.006 * h + B * bc, t), back = lerp(0.002 * h - P.waistZ, 0.006 * h - P.chestZ, t);
    rows.push([y, lerp(P.waistX + bw * 0.7, P.bustX, t), (front - back) / 2, (front + back) / 2, 'under']);
  }
  rows.push(
    [P.bustY, P.bustX, P.chestZ + b / 2 + B * bc / 2, 0.006 * h + b / 2 + B * bc / 2, 'bust'],
    [P.bustY + (P.shoulderY - P.bustY) * 0.6, (P.bustX + P.chestTopX * 1.04) / 2 * 1.02, P.chestZ * (0.92 + 0.03 * sr), 0.001 * h, 'upper'],
    [P.shoulderY, P.chestTopX * 1.04, P.chestZ * (0.8 + 0.06 * sr), -0.004 * h, 'shoulder'],
    [P.neckBase + 0.006 * h, hu * 0.3 * (P.trapK || 1), P.chestZ * (0.55 + 0.05 * sr), -0.009 * h, 'neck'],
  );
  return rows;
}
const lerp = (a, b, t) => a + (b - a) * t;

/** The torso's section at height y (linear between the rows, like the blocky prisms): [hx, hz, cz]. */
export function torsoAt(P) {
  const rows = P._torso || (P._torso = torsoRows(P));
  return (y) => {
    if (y <= rows[0][0]) return rows[0].slice(1, 4);
    for (let i = 0; i < rows.length - 1; i++) {
      const a = rows[i], b = rows[i + 1];
      if (y <= b[0]) { const t = (y - a[0]) / (b[0] - a[0] || 1); return [lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)]; }
    }
    return rows[rows.length - 1].slice(1, 4);
  };
}
/** The front of the torso (z) at height y, before clothing. */
export const torsoFront = (P, y) => { const [, hz, cz] = torsoAt(P)(y); return cz + hz; };

/**
 * A garment section round the torso at height y, kept as far outside the body as it sits on the same person's average
 * body (or as far inside, where it tucks under another layer): s = [hx, hzF, hzB] about centre cz for this body, sAvg
 * the same garment's section on the average (P.avg). A bigger belly, chest or hips push the garment out with them.
 */
export function keepClear(P, y, s, cz, sAvg) {
  const A = P.avg;
  if (!A) return s;
  const [ax, az, acz] = torsoAt(A)(y), [nx, nz, ncz] = torsoAt(P)(y);
  const mx = sAvg[0] - ax, mf = sAvg[1] - (acz + az - cz), mb = sAvg[2] - (cz - (acz - az));
  return [Math.max(s[0], nx + mx), Math.max(s[1], ncz + nz - cz + mf), Math.max(s[2], cz - (ncz - nz) + mb)];
}

// ------------------------------------------------------------------ applying a type to the proportions
const W_KEYS = ['shX', 'chestTopX', 'bustX', 'waistX', 'hipsX', 'hipsZ', 'chestZ', 'waistZ', 'thighX', 'armX', 'hipX', 'footX', 'bust', 'belly'];

/**
 * Apply this person's body type to proportions P (in place). Adds P.body (the type id), P.shape (its parameters),
 * P.neckK / neckTopK (neck girth at its base / top), P.trapK, P.pec (pec depth, m), P.bellyW, P.bellyHi, P.hump,
 * P.foreK / wristK / deltK / bicep / calfK / ankleK (limb profile), P.jowl, P.armOut (extra arm abduction the wider body
 * needs, rad), P.fwd (how much further forward the chest / belly stands than the same person's average body: gestures
 * clear it), P.girth (body width / the average's: the crowd's personal space).
 */
export function shapeBody(P, spec) {
  const S = resolveBody(spec), H = P.H, base = {};
  for (const k of W_KEYS) base[k] = P[k];
  // the same person's average body (garments keep the clearance they have on it: keepClear)
  const A = P.avg = { ...P, shape: {}, bellyW: 0, bellyHi: 0.67, trapK: 1, body: 'average', pec: !P.f && !P.kid ? 0.003 * H : 0, hump: 0 };
  const baseRows = A._torso = torsoRows(A);
  P.body = S.id; P.shape = S;
  P.shX *= S.sh; P.chestTopX *= S.sh;
  P.bustX *= S.chest; P.chestZ *= S.chestD;
  P.waistX *= S.waist; P.waistZ *= S.waistD;
  P.hipsX *= S.hips; P.hipsZ *= S.hipsD;
  P.armX *= S.arm; P.thighX *= S.leg; P.footX *= S.foot;
  P.shX += (P.armX - base.armX) * 0.6; // (a thicker upper arm sets the shoulder joint further out, beside the chest)
  P.bust *= S.bust;
  P.belly = Math.max(0, (spec.belly || 0) * S.bellyK + S.belly) * 0.035 * H;
  P.bellyW = S.bellyW * H; P.bellyHi = S.bellyHi;
  P.neckK = S.neck; P.neckTopK = Math.min(S.neck, 1 + (S.neck - 1) * 0.35); P.trapK = S.trap;
  P.pec = !P.f && !P.kid ? 0.003 * H * S.pec : 0;
  P.hump = S.hump * H; P.jowl = S.jowl;
  P.foreK = S.fore; P.wristK = S.wrist; P.deltK = S.delt; P.bicep = S.bicep; P.calfK = S.calf; P.ankleK = S.ankle;
  // the legs keep their gap at the crotch (thicker thighs stand further apart) and the hips still cover the thigh tops
  const gap0 = base.hipX - base.thighX * 0.96, cover0 = base.hipsX / (base.hipX + base.thighX);
  P.hipX = Math.max(base.hipX * Math.sqrt(S.hips), P.thighX * 0.96 + gap0);
  P.hipsX = Math.max(P.hipsX, cover0 * (P.hipX + P.thighX));
  // a type's own shape (not a seeded belly the average would have too): how far the front moves, how far the arms must
  // swing out to clear the wider torso (relative to the same person's average body, which the base pose is tuned on)
  P._torso = null;
  const rows = torsoRows(P), at = (R, y) => sample(R, y);
  let fwd = 0;
  for (const y of [P.bustY, (P.bustY + P.waistY) / 2, P.waistY, P.pelvisY]) {
    const a = at(baseRows, y), b = at(rows, y);
    fwd = Math.max(fwd, b[2] + b[1] + (y === P.bustY ? P.pec - 0.003 * H * (P.f || P.kid ? 0 : 1) : 0) - (a[2] + a[1]));
  }
  P.fwd = Math.max(0, fwd);
  const need = (R, shX, armX, hipX, thighX, fore, wrist) => {
    let s = 0;
    const lv = [[P.bustY, armX * 0.98], [P.waistY, armX * 0.76], [P.pelvisY, armX * 0.66 * fore], [P.hipY, armX * 0.5 * wrist]];
    for (const [y, aw] of lv) s = Math.max(s, (at(R, y)[0] + aw - shX) / (P.shoulderY - y));
    s = Math.max(s, (hipX + 0.004 * H + thighX * 0.92 + 0.0095 * H - shX) / (P.shoulderY - P.tipY)); // the hand past the thigh
    return Math.asin(Math.max(-1, Math.min(1, s)));
  };
  P.armOut = Math.max(0, need(rows, P.shX, P.armX, P.hipX, P.thighX, S.fore, S.wrist) - need(baseRows, base.shX, base.armX, base.hipX, base.thighX, 1, 1));
  const wid = (R) => Math.max(...[P.bustY, P.waistY, P.pelvisY, P.hipY].map((y) => at(R, y)[0]));
  const dep = (R) => Math.max(...[P.bustY, P.waistY, P.pelvisY].map((y) => at(R, y)[1] * 2));
  P.girth = Math.max(1, Math.min(1.6, Math.max((P.shX + P.armX) / (base.shX + base.armX), wid(rows) / wid(baseRows), dep(rows) / dep(baseRows))));
  P._torso = rows;
  return P;
}
function sample(rows, y) {
  if (y <= rows[0][0]) return rows[0].slice(1, 4);
  for (let i = 0; i < rows.length - 1; i++) {
    const a = rows[i], b = rows[i + 1];
    if (y <= b[0]) { const t = (y - a[0]) / (b[0] - a[0] || 1); return [lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)]; }
  }
  return rows[rows.length - 1].slice(1, 4);
}

// ------------------------------------------------------------------ who gets which body on the street
// A 1970s-80s Japanese back-lane mix: mostly average and slim, some chubby or heavy, a few stocky and buff, an
// occasional lanky one; the old more often stooped, labourers stockier, students skinnier.
const MIX = {
  salaryman: { average: 40, slim: 22, chubby: 13, heavy: 5, stocky: 7, buff: 2, lanky: 6, bigchest: 3, pear: 2 },
  office_lady: { average: 42, slim: 26, petite: 12, chubby: 7, pear: 6, bigchest: 4, lanky: 3 },
  schoolgirl: { average: 46, slim: 24, petite: 15, chubby: 7, pear: 3, lanky: 5 },
  schoolboy: { average: 40, slim: 24, lanky: 10, chubby: 9, stocky: 6, buff: 5, heavy: 3, petite: 3 },
  grandma: { average: 34, slim: 14, stooped: 22, chubby: 16, pear: 7, heavy: 4, petite: 3 },
  grandpa: { average: 30, slim: 18, stooped: 24, chubby: 11, heavy: 5, stocky: 6, bigchest: 6 },
  kid: { average: 54, slim: 18, chubby: 16, petite: 6, stocky: 4, heavy: 2 },
  tourist: { average: 30, slim: 12, chubby: 15, heavy: 11, buff: 8, lanky: 10, bigchest: 8, stocky: 6 },
  otaku: { average: 30, chubby: 24, heavy: 14, slim: 16, lanky: 11, petite: 5 },
  gyaru: { slim: 40, average: 34, petite: 11, bigchest: 10, lanky: 5 },
  mom: { average: 44, chubby: 18, pear: 15, slim: 12, petite: 6, bigchest: 5 },
  delivery: { average: 40, slim: 24, stocky: 15, buff: 10, lanky: 6, chubby: 5 },
  construction: { stocky: 30, buff: 18, average: 22, heavy: 10, chubby: 10, bigchest: 10 },
  shopkeeper: { average: 34, chubby: 24, stooped: 20, heavy: 10, slim: 12 },
  heavy_kid: { chubby: 55, heavy: 45 },
};
/** A seeded body type for a preset (null when the preset has no mix: its body is part of its fixed look). */
export function pickBody(id, r) {
  const M = MIX[id];
  if (!M) return null;
  const ids = Object.keys(M), tot = ids.reduce((a, k) => a + M[k], 0);
  let x = r() * tot;
  for (const k of ids) { if (x < M[k]) return k; x -= M[k]; }
  return ids[0];
}
