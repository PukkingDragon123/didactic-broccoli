// The fishing gear (src/plugins/fishing.js): what Pepsi hands you and sells from his stall by the shrine bank.
//   fish_rod       a plain bamboo pole (nobezao, 3.2 m, no reel: the riverside's rv_rod model): his starter rod
//   fish_rod_reel  a spinning rod and reel (our own model, art/lowpix/world/made/fish_props.py): casts further out,
//                  where the big carp and the catfish are; he sells it once you've landed five fish
//   bait_tin       a tin of worms in soil, ten baits (data.uses): one goes on the hook with every cast
//   crumb_bag      a paper bag of bread crusts, eight pinches (data.uses): the kept fish's food, once a day
//   fish_bucket    a metal bucket with river water in it: the fish you keep ride home in it (five at most)
// Every one is a real model in your hands (Held), with its own pose; the rods are held at their real length.
import * as THREE from 'three';
import { TOOLS } from '../data/tools.js';
import { POSES } from '../game/Held.js';
import { defineIcon } from '../gfx/icons.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** The shop: price (¥), what you get. Realistic small-town tackle prices. */
export const SHOP = {
  fish_rod: { price: 1200, name: 'Bamboo rod', sub: 'A plain pole, line and float. Pepsi\'s spare' },
  fish_rod_reel: { price: 4800, name: 'Spinning rod and reel', sub: 'Casts further out, where the big ones are' },
  bait_tin: { price: 200, name: 'Tin of worms', sub: 'Ten baits' },
  crumb_bag: { price: 50, name: 'Bread crumbs', sub: 'Eight pinches. Feed your fish once a day' },
  fish_bucket: { price: 500, name: 'Bucket', sub: 'Keeps five fish alive till you get home' },
};
export const BAIT_USES = 10, CRUMB_USES = 8, BUCKET_CAP = 5;
export const RODS = new Set(['fish_rod', 'fish_rod_reel']);

Object.assign(TOOLS, {
  fish_rod: { name: 'Bamboo Rod', icon: 'fishrod', prop: 'fish_pole', desc: 'A plain bamboo pole with a line and a float. No reel: you swing the bait out.', keep: true, hand: 3.16, pose: 'rod_fish_rod' },
  fish_rod_reel: { name: 'Spinning Rod', icon: 'fishreel', prop: 'fish_rod_reel', desc: 'A two-metre spinning rod and reel. It casts a long way out.', keep: true, hand: 2.103, pose: 'rod_fish_rod_reel' },
  bait_tin: { name: 'Tin of Worms', icon: 'baittin', prop: 'bait_tin', desc: 'Red worms in damp soil. One goes on the hook every cast.', hand: 0.085 },
  crumb_bag: { name: 'Bread Crumbs', icon: 'crumbs', prop: 'crumb_bag', desc: 'Crusts from the bakery, broken small. Your fish get a pinch once a day.', hand: 0.17 },
  fish_bucket: { name: 'Fish Bucket', icon: 'fishbucket', prop: 'bucket', desc: 'River water in a metal bucket. The fish you keep go in here.', keep: true, hand: 0.33, pose: 'pail' },
});

/**
 * The rods in their holder (makeToolMesh centres the model; both run along +z, butt at -z): the butt, where your hand
 * goes on the grip, and the tip ring the line hangs from, all in holder space at the rod's real size.
 */
export const ROD = {
  fish_rod: { len: 3.16, butt: V(0, 0, -1.58), grip: 0.32, tip: V(0, 0.02, 1.575), reach: [3.5, 7], fly: 0.75 },
  fish_rod_reel: { len: 2.103, butt: V(0, 0.045, -1.05), grip: 0.31, tip: V(0, 0.05, 1.048), reach: [5, 9.5], fly: 0.9 },
};

// held in the right fist on the grip, low on the right, the rod running out forward, up and a little to the left
{
  for (const [id, R] of Object.entries(ROD)) {
    const B = V(0.19, -0.27, -0.4), d = V(-0.17, 0.46, -1).normalize();
    const y = V(0, 1, 0).addScaledVector(d, -d.y).normalize(), x = new THREE.Vector3().crossVectors(y, d);
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, d));
    const g = R.butt.clone().add(V(0, 0, R.grip)).applyQuaternion(q);
    POSES['rod_' + id] = { pos: B.clone().sub(g), rot: new THREE.Euler().setFromQuaternion(q) };
  }
}

// the bucket: carried by its bail in the right fist, swinging low on the right, the pail itself clear of the slots
POSES.pail = { pos: V(0.32, -0.25, -0.6), rot: new THREE.Euler(0.12, -0.5, 0.05) }; // (its middle: tools are centred)

// ------------------------------------------------------------------ icons (hand-pixelled, 24 x 24)
function grid() {
  const g = Array.from({ length: 24 }, () => Array(24).fill('.'));
  const px = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < 24 && y < 24) g[y][x] = c; };
  return { px, rect: (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(x + i, y + j, c); }, rows: () => g.map((r) => r.join('')), get: (x, y) => g[y]?.[x] };
}
{
  // the bamboo rod: a long slant of bamboo with its nodes, the line dropping from the tip to a red-and-white float
  const G = grid();
  for (let i = 0; i < 20; i++) { const x = 1 + i, y = 22 - i; G.px(x, y, i % 5 === 4 ? 'n' : i < 4 ? 'k' : 'B'); G.px(x + 1, y, 'K'); }
  for (let y = 3; y < 15; y++) G.px(21, y, 'l');
  G.px(21, 15, 'R'); G.px(21, 16, 'R'); G.px(21, 17, 'W'); G.px(21, 18, 'W'); G.px(20, 16, 'K'); G.px(22, 16, 'K'); G.px(21, 19, 'K');
  defineIcon('fishrod', { rows: G.rows(), legend: { K: '#2a2016', B: '#c8a860', n: '#7a6232', k: '#5a3a22', l: '#9aa4a8', R: '#d83a2a', W: '#f2ece0' } });
}
{
  // the spinning rod: a dark blank, the cork grip, the reel hanging under it with its handle out
  const G = grid();
  for (let i = 0; i < 21; i++) { const x = 1 + i, y = 22 - i; G.px(x, y, i < 5 ? 'c' : 'D'); G.px(x + 1, y + 1, 'K'); }
  for (const i of [9, 13, 17]) { G.px(1 + i, 21 - i, 'S'); }
  G.rect(6, 17, 4, 3, 'S'); G.rect(7, 18, 2, 1, 'G'); G.px(5, 18, 'K'); G.px(10, 18, 'K'); G.px(10, 16, 'S'); G.px(11, 15, 'G');
  defineIcon('fishreel', { rows: G.rows(), legend: { K: '#16181c', D: '#2e3a4a', c: '#b8885a', S: '#a8acb0', G: '#d8a83a' } });
}
{
  // the bait tin: a squat open tin, dark soil, pink worms curling over the rim
  const G = grid();
  G.rect(4, 11, 16, 10, 'T'); for (let y = 11; y < 21; y++) { G.px(4, y, 'K'); G.px(19, y, 'K'); G.px(5, y, 't'); }
  G.rect(4, 21, 16, 1, 'K'); G.rect(4, 10, 16, 1, 'S'); G.rect(5, 11, 14, 2, 's');
  for (const [x, y] of [[7, 9], [8, 8], [9, 8], [10, 9], [13, 8], [14, 7], [15, 8], [15, 9], [11, 10], [12, 10]]) G.px(x, y, 'P');
  G.px(16, 10, 'P'); G.px(17, 11, 'P'); G.px(17, 12, 'p');
  for (let x = 6; x < 18; x += 3) G.px(x, 16, 'L');
  defineIcon('baittin', { rows: G.rows(), legend: { K: '#22201e', T: '#9aa0a2', t: '#c8ccce', S: '#dcdedf', s: '#4a3626', P: '#d88a8a', p: '#a85a5a', L: '#6a7072' } });
}
{
  // the crumb bag: a brown paper bag, top rolled over, crusts showing
  const G = grid();
  G.rect(6, 8, 12, 14, 'B'); for (let y = 8; y < 22; y++) { G.px(6, y, 'K'); G.px(17, y, 'K'); G.px(7, y, 'b'); }
  G.rect(6, 22, 12, 1, 'K'); G.rect(6, 7, 12, 1, 'K');
  for (const [x, y] of [[8, 6], [9, 5], [10, 6], [12, 5], [13, 4], [14, 5], [15, 6]]) G.px(x, y, 'C');
  for (let y = 11; y < 20; y += 4) G.px(12, y, 'd');
  defineIcon('crumbs', { rows: G.rows(), legend: { K: '#2a1c10', B: '#c89a5e', b: '#a07a42', d: '#8a6636', C: '#e8c07a' } });
}
{
  // the bucket: a tapered metal pail, its wire handle up, water and a fish tail in it
  const G = grid();
  for (let y = 9; y < 22; y++) { const w = 8 - Math.floor((y - 9) / 5); for (let x = 12 - w; x < 12 + w; x++) G.px(x, y, x === 12 - w ? 'K' : x === 11 + w ? 'K' : x < 9 ? 's' : 'S'); }
  G.rect(4, 9, 16, 1, 'W'); G.rect(5, 10, 14, 1, 'A');
  for (let a = 0; a <= Math.PI; a += 0.12) G.px(12 + Math.cos(a) * 8, 9 - Math.sin(a) * 6, 'K');
  G.px(14, 8, 'O'); G.px(15, 7, 'O'); G.px(13, 7, 'O');
  defineIcon('fishbucket', { rows: G.rows(), legend: { K: '#1e2226', S: '#a8b0b4', s: '#d0d6d8', W: '#e8eef0', A: '#5a8a9a', O: '#d87a3a' } });
}
{
  // a fish (the guide's icon for the lesson and the homes): a funa side on, olive back, gold flank
  const G = grid();
  for (let x = 4; x < 19; x++) { const t = (x - 4) / 15, h = Math.round(Math.sin(t * Math.PI) * 5 + (t < 0.2 ? 1 : 0)); for (let y = 12 - h; y <= 12 + h; y++) G.px(x, y, y < 12 - h + 2 ? 'O' : y > 12 + h - 2 ? 'b' : 'G'); G.px(x, 12 - h - 1, 'K'); G.px(x, 12 + h + 1, 'K'); }
  for (let y = 7; y < 18; y++) { const k = Math.abs(y - 12); G.px(19 + Math.floor(k / 2), y, 'O'); G.px(20 + Math.floor(k / 2), y, 'K'); }
  G.px(7, 11, 'K'); G.px(7, 10, 'W'); G.px(4, 12, 'K');
  for (let x = 9; x < 17; x += 2) G.px(x, 12, 'g');
  defineIcon('fish', { rows: G.rows(), legend: { K: '#1e1a12', O: '#6a6a2e', G: '#b8a24a', b: '#e2d6a0', g: '#8a7a32', W: '#f2ece0' } });
}
