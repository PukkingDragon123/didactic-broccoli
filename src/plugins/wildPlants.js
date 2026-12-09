// Picking the wild plants (src/nature/plants.js): look at a cattail, reed, foxtail or a wildflower in reach and click
// to pick it. One stem snaps off into your hand as a real prop (a carried tool: carry it, Q puts it down, a click
// throws it, it sits in the inventory like anything small); the clump keeps a stub until the next day. Dropped and
// thrown stems are physics props (src/game/Items.js spawnTool), carried ones ride the inventory's save; the stubs live
// in game.state.wildPlants (ensureState).
// Debug: dbg.wild.info() / .on(bool) (3D plants on or off) / .pick() (the plant under the crosshair) / .toss()
import * as THREE from 'three';
import { TOOLS } from '../data/tools.js';
import { POSES, makeToolMesh } from '../game/Held.js';
import { PROPS } from '../world/props.js';
import { defineIcon } from '../gfx/icons.js';
import { audio } from '../core/audio.js';
import { ensureState } from '../game/stateExt.js';
import { Game } from '../game/Game.js';
import { SPECIES, bunchGeometry, plantTexture, pickRay, pickPlant, regrow, usePicked, setPlants3D, plantStats, speciesOf, shudder, plantsNear, plantGallery } from '../nature/plants.js';

// ------------------------------------------------------------------ the carried stems (registered at import time, so saves restore)
const INFO = {
  cattail: ['Cattail', 'A velvet cattail from the water’s edge.', 0.36],
  reed: ['Reed', 'A reed stalk with its feathery plume.', 0.38],
  foxtail: ['Foxtail', 'Foxtail grass. Cats can’t resist it.', 0.27],
  fleabane: ['Fleabane', 'Little white daisies from the verge.', 0.26],
  dandelion: ['Dandelion', 'A dandelion, picked with its stalk.', 0.22],
  dayflower: ['Dayflower', 'A dayflower. Picked, it fades by the evening.', 0.2],
  clover: ['White Clover', 'A clover head. Bees like them.', 0.18],
  henbit: ['Henbit', 'Henbit: pink hooded flowers on a square stem.', 0.17],
  speedwell: ['Speedwell', 'A tiny sky-blue speedwell.', 0.13],
  mockberry: ['Mock Strawberry', 'Mock strawberry. Pretty, but it tastes of nothing.', 0.14],
  sorrel: ['Wood Sorrel', 'Wood sorrel, with its heart-shaped leaves.', 0.14],
  purse: ['Shepherd’s Purse', 'Shepherd’s purse. Rattle the pods by your ear.', 0.28],
  violet: ['Violet', 'A wild violet from the bank.', 0.14],
};
let mat = null;
function bunchMaterial() {
  if (mat) return mat;
  mat = new THREE.MeshLambertMaterial({ map: plantTexture(), alphaTest: 0.5, side: THREE.DoubleSide });
  mat.name = 'nature-plant-bunch';
  // like the plants in the ground: both sides of a leaf lit alike, leaning toward the sky so a stalk lying on its
  // side doesn't go black
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(normal * faceDirection + 0.7 * normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));');
  };
  mat.customProgramCacheKey = () => 'nature-plant-bunch';
  return mat;
}
// held upright in the right fist, leaning a little forward: the stalk passes through the fist a fifth of the way up
// from its snapped end (GRIP_U), which sits at GRIP (anchor space, lower right); the flowers stand above it
const UPRIGHT = new THREE.Vector3(-0.1, 1, -0.3).normalize(), GRIP = new THREE.Vector3(0.115, -0.165, -0.37), GRIP_U = 0.2;
const HOLD_Q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), UPRIGHT);
for (const sp of SPECIES) {
  const id = 'wild_' + sp, [name, desc, hand] = INFO[sp];
  TOOLS[id] = { name, icon: id, prop: id, desc, hand, pose: id };
  PROPS[id] = { id, mesh: () => { const m = new THREE.Mesh(bunchGeometry(sp), bunchMaterial()); m.castShadow = true; m.receiveShadow = true; return m; } };
  // the carried mesh is centred on its bounding box (makeToolMesh) and scaled to `hand`: place it so the stalk's grip
  // point lands on GRIP
  const g = bunchGeometry(sp);
  if (!g.boundingBox) g.computeBoundingBox();
  const bb = g.boundingBox, sz = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
  const k = hand / Math.max(sz.x, sz.y, sz.z, 0.01);
  const at = new THREE.Vector3(bb.min.x + GRIP_U * sz.x - c.x, -c.y, -c.z).multiplyScalar(k).applyQuaternion(HOLD_Q);
  POSES[id] = { pos: GRIP.clone().sub(at), rot: new THREE.Euler().setFromQuaternion(HOLD_Q) };
}

// ------------------------------------------------------------------ icons (stills while the turning model renders)
const LEG = {
  g: '#4e7634', G: '#5a8e38', h: '#2e5a22', B: '#6c4424', b: '#3e2414', y: '#c8b064', W: '#f6f4f0', w: '#c8c4cc', Y: '#f8cc34',
  O: '#dc9010', U: '#3a66d8', u: '#7aa2ec', P: '#d47ab0', p: '#9a4a7a', R: '#e04040', r: '#a81a1a', V: '#7442b2', v: '#4c2884',
  M: '#98766a', m: '#5a3a46', F: '#b8c06a', f: '#7c9a42',
};
function icon(name, draw) {
  const g = Array.from({ length: 24 }, () => Array(24).fill('.'));
  const px = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < 24 && y < 24) g[y][x] = c; };
  const line = (x0, y0, x1, y1, c) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) px(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, c); };
  const disc = (cx, cy, r, c) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.5) px(cx + x, cy + y, c); };
  const leaf = (x0, y0, x1, y1, c, d = 'h') => { line(x0, y0, x1, y1, c); line(x0 + 1, y0, x1 + 1, y1 + 1, d); };
  draw({ px, line, disc, leaf });
  defineIcon(name, { rows: g.map((r) => r.join('')), legend: LEG });
}
icon('wild_cattail', ({ line, px, leaf }) => {
  leaf(10, 22, 5, 9, 'G'); leaf(12, 22, 17, 11, 'G');
  line(11, 23, 12, 12, 'g');
  for (let y = 4; y < 12; y++) for (let x = 10; x <= 13; x++) px(x, y, x === 10 || y === 11 ? 'b' : (x + y) % 3 ? 'B' : 'b');
  line(12, 1, 12, 3, 'y');
});
icon('wild_reed', ({ line, px, leaf }) => {
  line(10, 23, 12, 8, 'g'); leaf(11, 17, 5, 12, 'G'); leaf(11, 14, 18, 11, 'G');
  for (let k = 0; k < 7; k++) { line(12, 8 - k * 0.6, 14 + k, 2 + k, k % 2 ? 'M' : 'm'); px(15 + k, 2 + k, 'w'); }
});
icon('wild_foxtail', ({ line, px }) => {
  line(7, 23, 10, 12, 'g'); line(10, 12, 13, 6, 'g'); line(6, 22, 3, 14, 'G');
  for (let k = 0; k < 9; k++) { const x = 13 + k * 0.7, y = 5 + k * 0.8; px(x, y, 'f'); px(x + 1, y, 'F'); px(x - 1, y + 1, 'F'); if (k % 2) px(x + 2, y - 1, 'F'); }
});
icon('wild_fleabane', ({ line, disc, px }) => {
  line(12, 23, 12, 11, 'g'); line(12, 11, 7, 7, 'g'); line(12, 11, 17, 6, 'g'); line(12, 18, 8, 15, 'G');
  for (const [x, y] of [[7, 7], [17, 6]]) { disc(x, y, 3, 'W'); px(x - 3, y, 'w'); px(x + 3, y, 'w'); disc(x, y, 1, 'Y'); }
});
icon('wild_dandelion', ({ line, disc, leaf }) => {
  leaf(11, 22, 4, 17, 'G'); leaf(12, 22, 19, 18, 'G');
  line(12, 23, 12, 11, 'g');
  disc(12, 8, 5, 'O'); disc(12, 8, 4, 'Y'); disc(12, 8, 1, 'O');
});
icon('wild_dayflower', ({ line, disc, px, leaf }) => {
  line(12, 23, 12, 11, 'g'); leaf(12, 17, 6, 13, 'G'); leaf(12, 15, 18, 12, 'G');
  disc(9, 7, 3, 'U'); disc(15, 7, 3, 'U'); px(8, 6, 'u'); px(14, 6, 'u'); disc(12, 11, 1, 'W'); px(12, 9, 'Y'); px(11, 9, 'Y');
});
icon('wild_clover', ({ line, disc, px }) => {
  line(12, 23, 12, 11, 'g');
  for (const [x, y] of [[6, 17], [9, 15], [6, 13]]) disc(x, y, 2, 'G');
  line(7, 20, 7, 16, 'g');
  disc(12, 8, 4, 'w'); disc(12, 7, 3, 'W'); px(10, 11, 'M');
});
icon('wild_henbit', ({ line, disc, px }) => {
  line(12, 23, 12, 7, 'g');
  for (const y of [18, 13]) { disc(9, y, 2, 'G'); disc(15, y, 2, 'G'); }
  for (const [x, y] of [[9, 5], [12, 3], [15, 5]]) { px(x, y, 'P'); px(x, y + 1, 'P'); px(x + (x < 12 ? -1 : 1), y, 'P'); px(x, y + 2, 'p'); }
  disc(12, 8, 1, 'G');
});
icon('wild_speedwell', ({ line, px, disc }) => {
  line(12, 23, 12, 13, 'g'); disc(8, 20, 2, 'G'); disc(16, 19, 2, 'G');
  for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) disc(12 + dx, 10 + dy, 1, 'U');
  px(12, 10, 'W');
});
icon('wild_mockberry', ({ line, disc, px }) => {
  line(10, 23, 9, 14, 'g'); line(14, 23, 15, 12, 'g');
  for (const [x, y] of [[5, 16], [8, 13], [11, 16]]) disc(x, y, 2, 'G');
  disc(15, 9, 3, 'R'); px(14, 8, 'Y'); px(16, 10, 'Y'); px(15, 11, 'r'); px(15, 5, 'G'); px(14, 6, 'G'); px(16, 6, 'G');
});
icon('wild_sorrel', ({ line, disc, px }) => {
  line(12, 23, 12, 10, 'g');
  for (const [x, y] of [[6, 18], [9, 16], [6, 14]]) disc(x, y, 2, 'G');
  for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * 1.2566; disc(12 + Math.cos(a) * 3, 8 + Math.sin(a) * 3, 1, 'Y'); }
  px(12, 8, 'O');
});
icon('wild_purse', ({ line, px, leaf }) => {
  line(12, 23, 12, 4, 'g'); leaf(12, 22, 5, 20, 'G'); leaf(12, 22, 19, 20, 'G');
  for (let k = 0; k < 4; k++) { const y = 16 - k * 3, d = k % 2 ? 1 : -1; px(12 + d, y, 'g'); px(12 + d * 2, y - 1, 'G'); px(12 + d * 3, y - 1, 'G'); px(12 + d * 2, y - 2, 'G'); }
  for (const [x, y] of [[11, 3], [13, 3], [12, 2], [11, 5], [13, 5]]) px(x, y, 'W');
});
icon('wild_violet', ({ line, disc, px }) => {
  line(11, 23, 12, 12, 'g'); line(12, 12, 14, 10, 'g');
  disc(6, 18, 3, 'G'); disc(17, 19, 2, 'G');
  disc(12, 6, 2, 'V'); disc(17, 6, 2, 'V'); disc(11, 10, 2, 'v'); disc(18, 10, 2, 'v'); disc(14, 12, 2, 'V'); px(14, 9, 'W'); px(14, 10, 'Y');
});

const isWild = (it) => it?.kind === 'tool' && typeof it.data?.id === 'string' && it.data.id.startsWith('wild_');

export function install(game) {
  const st = ensureState(game, 'wildPlants', { v: 1, picked: {}, total: 0 });
  usePicked(st.picked);
  const today = () => game.state.day || 1;
  regrow(today());
  game.events.on('newDay', () => regrow(today()));

  // ---------------------------------------------------------------- picking
  const picker = new THREE.Object3D();
  picker.name = 'nature-plant-picker';
  picker.raycast = (raycaster, out) => {
    const hit = pickRay(raycaster.ray, raycaster.far);
    if (hit) out.push({ distance: hit.distance, point: hit.point, object: picker, rec: hit.rec });
  };
  game.interaction.add(picker, {
    reach: 2.2,
    hint: (held, hit) => {
      if (!hit?.rec) return null;
      if (!game.held.canTake()) return { key: '', text: 'Your hands are full', sub: 'Q puts the selected item down' };
      return { key: 'LMB', text: `Pick the ${INFO[speciesOf(hit.rec)][0].toLowerCase()}` };
    },
    use: (held, hit) => pick(hit?.rec),
  });
  function pick(rec) {
    if (!rec || rec.picked || !game.held.canTake()) return false;
    const sp = speciesOf(rec), id = 'wild_' + sp;
    pickPlant(rec, today());
    st.total = (st.total || 0) + 1;
    // the stem as it stood (upright), so the hand reaches out and takes it
    const obj = makeToolMesh(id);
    obj.position.set(rec.wx, rec.wy + rec.H * 0.55, rec.wz);
    obj.rotation.set(0, rec.rot, Math.PI / 2);
    game.scene.add(obj);
    obj.updateMatrixWorld(true);
    game.held.take('tool', { id }, obj);
    audio.play('footstep', { surface: 'grass', vol: 0.5 });
    audio.play('pickup', { vol: 0.5 });
    game.events.emit('plantPicked', { species: sp, id: rec.id });
    return true;
  }


  // ---------------------------------------------------------------- in hand: a click throws it
  const H = game.held, primary = H.primary.bind(H), hint = H.hint.bind(H);
  H.primary = () => { if (isWild(H.item) && !H.busy) return toss(); return primary(); };
  H.hint = () => (isWild(H.item) && !H.busy ? { key: 'LMB', text: 'Throw', sub: 'Q puts it down' } : hint());
  function toss() {
    const it = H.item;
    if (!it) return false;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(game.camera.quaternion);
    const rel = H.release();
    const p = rel.obj.getWorldPosition(new THREE.Vector3());
    rel.obj.parent?.remove(rel.obj);
    const ent = game.items.spawnTool(rel.data, p.add(new THREE.Vector3(0, -0.06, 0)), Math.atan2(-fwd.z, fwd.x));
    const b = ent?.pbody;
    if (b) {
      b.wake();
      b.vel.copy(fwd).multiplyScalar(6.5).add(new THREE.Vector3(0, 1.6, 0));
      b.angVel.set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 6);
      game.events.emit('throw', { body: b, speed: b.vel.length() });
    }
    H.tossed = game.time;
    audio.play('whoosh', { vol: 0.5, v: 0.2 });
    return true;
  }

  // ---------------------------------------------------------------- the hand round the stalk
  let gripHooked = false;
  const _c = new THREE.Vector3(), _ax = new THREE.Vector3(), _pn = new THREE.Vector3();
  function hookGrip() {
    const fp = game.fp;
    if (!fp?.gripPose || gripHooked) return;
    gripHooked = true;
    const grip = fp.gripPose.bind(fp);
    fp.gripPose = (obj, kind, data, pose, Hd, W) => {
      if (kind === 'tool' && typeof data?.id === 'string' && data.id.startsWith('wild_')) {
        if (Hd.h !== 1) return null;
        // a closed fist round the stalk itself (its axis, not the leaves' bounding box), GRIP_U up from the snapped
        // end, the stalk running through it
        fp.frame(obj);
        const m = obj.children?.[0], B = fp.B;
        _c.set(B.min.x + GRIP_U * (B.max.x - B.min.x), m ? m.position.y : 0, m ? m.position.z : 0).multiplyScalar(fp.IS).applyQuaternion(fp.IQ).add(fp.IP);
        // like holding a torch: palm toward your middle, thumb up along the stalk, so the fingers come round the far
        // side and close over the near side, the stalk hidden in the fist and standing out above and below it
        const bar = fp.idir(1, 0, 0, _ax);
        _pn.set(-0.55, 0, -0.85).addScaledVector(bar, -_pn.dot(bar)).normalize();
        fp.setGrip(Hd, W, _c, _pn, bar, [0.93, 0, 0.75, 0.55, 0, 0.1], { axis: true, at: fp.FIST });
        return 'stalk';
      }
      return grip(obj, kind, data, pose, Hd, W);
    };
    // the other hand rests at your side, out of the way, while you carry a stalk or a posy
    const free = fp.freePose.bind(fp);
    fp.freePose = (Hd, W) => {
      const r = free(Hd, W), it = game.held.item;
      if (Hd.h === 0 && it?.obj?.visible && isWild(it) && Hd.natural) {
        W.p.lerp(Hd.natural.p, 0.9); W.q.slerp(Hd.natural.q, 0.9); W.f[0] = 0.32; W.f[2] = 0.3;
        return r + ':rest';
      }
      return r;
    };
  }
  hookGrip();
  if (!gripHooked) Game.updaters.push(() => { if (!gripHooked) hookGrip(); });

  // ---------------------------------------------------------------- debug
  const addDebug = () => {
    if (typeof window === 'undefined' || !window.dbg || window.dbg.wild) return !!window.dbg?.wild;
    window.dbg.wild = {
      info: () => ({ ...plantStats(), stubs: Object.keys(st.picked).length, total: st.total }),
      on: (on = true) => { setPlants3D(on); return on; },
      pick: () => { game.interaction.ray.setFromCamera(new THREE.Vector2(0, 0), game.camera); const h = pickRay(game.interaction.ray.ray, 2.3); return h ? pick(h.rec) && speciesOf(h.rec) : null; },
      toss: () => toss(),
      gallery: () => plantGallery(),
      // the plants of a species near a point, nearest first: [{ sp, x, y, z, h, drawn }]
      find: (sp, x, z, r = 6) => plantsNear(x, z, r).filter((p) => !sp || speciesOf(p) === sp).sort((a, b) => Math.hypot(a.wx - x, a.wz - z) - Math.hypot(b.wx - x, b.wz - z)).slice(0, 12).map((p) => ({ sp: speciesOf(p), x: +p.wx.toFixed(2), y: +p.wy.toFixed(2), z: +p.wz.toFixed(2), h: +p.H.toFixed(2), drawn: p.slot >= 0, picked: p.picked })),
      take: (sp, x, z) => { const p = plantsNear(x, z, 3).filter((q) => (!sp || speciesOf(q) === sp) && !q.picked).sort((a, b) => Math.hypot(a.wx - x, a.wz - z) - Math.hypot(b.wx - x, b.wz - z))[0]; return p ? pick(p) && speciesOf(p) : null; },
      shudder: (x, z, r, a) => shudder(x, z, r, a),
    };
    return true;
  };
  let dbgOn = addDebug();
  if (!dbgOn) Game.updaters.push(() => { if (!dbgOn) dbgOn = addDebug(); });
}
