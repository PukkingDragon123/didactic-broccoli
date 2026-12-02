// The Glass Slipper, a beauty salon on a Shōwa back lane (an affectionate homage to a certain bizarre manga's little
// salon of fortunes; every name, model and line here is original): the dressing room's set. A pink-and-cream checked
// floor, a dark board dado under cream wallpaper, and against the back wall the styling station: a rosewood dresser
// under a big Hollywood mirror ringed with twelve milk-glass bulbs (its glass reflects the room live, src/dressing/stage.js),
// the signboard over it and a poster either side. A barber chair on a round wool rug in front of it, hood dryers and a
// velvet sofa down the left wall, the reception counter with its till, bell and radio on the right, a pendulum clock,
// plants, a floor lamp, pendant lamps, a window onto the lane at the front.
// Every piece is a real model: our own (art/lowpix/world/made/salon.py: the mirror, dresser, dryers, rug, sign, the tools
// and bottles) or hand-made CC0 / CC BY ones converted by tools/lowpix-world.mjs (the barber chair, sofa, counter, till,
// clock, plants, lamps...). Walls and floor are the house HD pixel textures (src/gfx/hdtex.js).
// Light: bright and warm, a touch of the game's soft cel steps (src/gfx/sunMask.js patches every lit material): a warm sky
// fill, a soft key with shadows from the front right, the mirror's bulbs and the pendants as warm point lights.
//   const set = await buildSalon(game, { cheap });  scene.add(set.group)
//   set.chair (the pivot that spins, you sit in it), set.seat { y, z } (chair-local), set.stand (where you stand, world),
//   set.mirror { group, glass: { w, h, r, y, z } }, set.spots (the stylist's marks), set.sun, set.update(dt), set.dispose()
import * as THREE from 'three';
import { preloadAssets, assetNow, assetSlot } from '../kit/assets.js';
import { lpAsset } from '../kit/lowpixWorld.js';
import { hdMap, inHD } from '../gfx/hdtex.js';

// the room: x across (the left wall at -X), z from the back wall (the mirror) to the front (the window), y up
export const ROOM = { x0: -2.7, x1: 2.7, z0: -2.4, z1: 3.0, h: 2.65, dado: 0.9 };
export const CHAIR = { x: 0, z: -1.02, scale: 0.86 };
/** Where you stand for the clothes (in front of the chair, on the rug, facing the room). */
export const STAND = new THREE.Vector3(0, 0.012, -0.12); // (y: the rug's top)
/** The stylist's marks: beside the chair at your right hand (screen left), behind it, and by you when you stand. */
export const SPOTS = {
  work: { x: -0.58, z: -1.3, ry: Math.PI / 2 - 0.15 },
  behind: { x: -0.3, z: -1.78, ry: 0.25 },
  stand: { x: -0.74, z: -0.36, ry: Math.PI / 2 - 0.45 },
  greet: { x: -0.95, z: -0.55, ry: 0.5 },
};

// the models the set uses (preloaded together before the room shows)
const MODELS = ['chair_barber', 'salon_mirror', 'salon_dresser', 'salon_dryer', 'salon_rug', 'salon_sign', 'salon_bottles', 'salon_comb', 'salon_brush', 'salon_scissors',
  'sofa_02', 'table_side', 'books_stack', 'showcase', 'cash_register', 'call_bell_p', 'radio_old', 'pendulum_clock', 'floor_lamp', 'plant_monstera', 'plant_pot2',
  'plant_pothos', 'lamp_pendant', 'wear_towel', 'spray_bottle', 'hair_dryer', 'cabinet_drawer', 'chair_green', 'clothes_folded', 'hatbox_own', 'umbrella_stand', 'wall_shelf_jars',
  'clock_wall', 'pot_small2', 'hanger_wood', 'kokeshi'];
export const SALON_MODELS = MODELS;

export async function buildSalon(game, { cheap = false } = {}) {
  const group = new THREE.Group();
  group.name = 'salon';
  const own = { geo: new Set(), mat: new Set(), tex: new Set() }; // made here: freed on close (the models' are shared)
  const keep = (o) => { o.traverse?.((m) => { if (m.isMesh) { if (m.geometry) own.geo.add(m.geometry); } }); return o; };
  // (the set waits for its models, up to a point: one still on its way later drops into its place when it arrives)
  await Promise.race([preloadAssets(MODELS.map(lpAsset)), new Promise((r) => setTimeout(r, 12000))]);

  // ------------------------------------------------------------------ the shell
  const tex = (key, w, h, rot = 0) => {
    if (!inHD(key)) return null;
    const t = hdMap(key, true);
    t.repeat.set(w, h); t.rotation = rot;
    own.tex.add(t); return t;
  };
  const surf = (key, w, h, { color = 0xffffff, rough = 0.85, rep = [1, 1], emissive = 0 } = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, map: tex(key, rep[0], rep[1]) });
    if (emissive) { m.emissive = new THREE.Color(0xffffff); m.emissiveMap = m.map; m.emissiveIntensity = emissive; }
    own.mat.add(m);
    return m;
  };
  const plane = (w, h, mat, pos, rot) => {
    const g = new THREE.PlaneGeometry(w, h); own.geo.add(g);
    const p = new THREE.Mesh(g, mat); p.position.set(...pos); p.rotation.set(...rot);
    p.receiveShadow = true; group.add(p); return p;
  };
  const R = ROOM, W = R.x1 - R.x0, D = R.z1 - R.z0, cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2;
  // floor: the checked tiles at 0.5 m (the HD sheet is 2 m with 1 m tiles: half size)
  plane(W, D, surf('mallTile1', 0, 0, { rep: [W, D], rough: 0.5 }), [cx, 0, cz], [-Math.PI / 2, 0, 0]);
  // ceiling
  plane(W, D, surf('mallCeil', 0, 0, { rep: [W / 2, D / 2], color: 0xfff6ee }), [cx, R.h, cz], [Math.PI / 2, 0, 0]);
  // walls: the dado (dark boards) below, wallpaper above, a rosewood rail, skirting and cornice
  const walls = [
    { len: W, pos: [cx, 0, R.z0], ry: 0 }, // back
    { len: W, pos: [cx, 0, R.z1], ry: Math.PI }, // front
    { len: D, pos: [R.x0, 0, cz], ry: Math.PI / 2 }, // left
    { len: D, pos: [R.x1, 0, cz], ry: -Math.PI / 2 }, // right
  ];
  for (const w of walls) {
    const g = new THREE.Group(); g.position.set(...w.pos); g.rotation.y = w.ry; group.add(g);
    const pm = surf('wallpaper', 0, 0, { color: 0xffe6e4, rep: [w.len / 2, (R.h - R.dado) / 2] });
    const dm = surf('koshiita', 0, 0, { color: 0xd8a8a0, rep: [w.len / 2, R.dado] });
    const up = new THREE.Mesh(new THREE.PlaneGeometry(w.len, R.h - R.dado), pm); up.position.y = R.dado + (R.h - R.dado) / 2; up.receiveShadow = true;
    const lo = new THREE.Mesh(new THREE.PlaneGeometry(w.len, R.dado), dm); lo.position.y = R.dado / 2; lo.receiveShadow = true;
    own.geo.add(up.geometry); own.geo.add(lo.geometry);
    g.add(up, lo);
    // the rail on the dado's top, the skirting, the cornice (wood strips, a little proud of the wall)
    for (const [y, hh, dd] of [[R.dado, 0.05, 0.03], [0.05, 0.1, 0.018], [R.h - 0.05, 0.1, 0.03]]) {
      const bg = new THREE.BoxGeometry(w.len, hh, dd); own.geo.add(bg);
      const tm = surf('woodDark', 0, 0, { rep: [w.len / 2, Math.max(0.04, hh / 2)], rough: 0.55 });
      const b = new THREE.Mesh(bg, tm); b.position.set(0, y, dd / 2); b.castShadow = false; b.receiveShadow = true; g.add(b);
    }
  }
  // the front window onto the lane: an opening with a wooden frame and mullions, the lane beyond it lit by the day
  {
    const g = new THREE.Group(); g.position.set(0.2, 0, R.z1 - 0.005); g.rotation.y = Math.PI; group.add(g);
    const ww = 2.4, wh = 1.25, wy = 1.0;
    const view = surf('view_lane', 0, 0, { rep: [1, 1], emissive: 0.85, color: 0xffffff });
    view.color.setScalar(0.25);
    const vp = new THREE.Mesh(new THREE.PlaneGeometry(ww - 0.04, wh - 0.04), view); own.geo.add(vp.geometry);
    vp.position.set(0, wy + wh / 2, 0.004); g.add(vp);
    const fm = surf('woodDark', 0, 0, { rep: [1, 0.1], rough: 0.5, color: 0xc8a090 });
    const bar = (w, h, x, y, d = 0.06) => { const bg = new THREE.BoxGeometry(w, h, d); own.geo.add(bg); const b = new THREE.Mesh(bg, fm); b.position.set(x, y, d / 2); b.receiveShadow = true; g.add(b); };
    bar(ww + 0.1, 0.07, 0, wy - 0.035, 0.12); bar(ww + 0.1, 0.07, 0, wy + wh + 0.035);
    bar(0.07, wh + 0.14, -ww / 2 - 0.035, wy + wh / 2); bar(0.07, wh + 0.14, ww / 2 + 0.035, wy + wh / 2);
    for (const x of [-ww / 6, ww / 6]) bar(0.04, wh, x, wy + wh / 2, 0.04);
    bar(ww, 0.035, 0, wy + wh * 0.62, 0.04);
  }

  // ------------------------------------------------------------------ the pieces
  const put = (id, x, y, z, { ry = 0, s = 1, rx = 0, rz = 0, parent = group, name = null } = {}) => {
    let o = assetNow(lpAsset(id));
    const shade = (x) => x.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    if (!o) { // (late: a slot now, the model when it lands)
      o = assetSlot(lpAsset(id));
      o.addEventListener('assetloaded', () => { if (s !== 1) o.children.forEach((c) => c.scale.multiplyScalar(s)); shade(o); o.dispatchEvent({ type: 'ready' }); });
    } else if (s !== 1) o.scale.multiplyScalar(s);
    o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
    shade(o);
    if (name) o.name = name;
    parent.add(o);
    return o;
  };
  const Z0 = R.z0;
  // the styling station: the dresser against the back wall, the mirror over it, the sign over that
  put('salon_dresser', 0, 0, Z0 + 0.27);
  const mirror = put('salon_mirror', 0, 0.98, Z0 + 0.002, { name: 'salon-mirror' });
  const sign = put('salon_sign', 0, 2.12, Z0 + 0.002, { name: 'salon-sign' });
  // on the dresser: bottles, the hand dryer, a comb, a brush, a folded towel, the spray
  const top = 0.8;
  put('salon_bottles', 0.46, top, Z0 + 0.2, { ry: -0.12 });
  put('hair_dryer', -0.5, top, Z0 + 0.2, { ry: 0.5 });
  put('salon_comb', -0.12, top + 0.0015, Z0 + 0.36, { rx: -Math.PI / 2, ry: 0, rz: 0.2 });
  put('salon_brush', 0.12, top + 0.0195, Z0 + 0.34, { rz: Math.PI / 2, ry: 0.4 });
  put('wear_towel', -0.25, top, Z0 + 0.2, { ry: 0.1, s: 0.8 });
  put('spray_bottle', 0.66, top, Z0 + 0.36, { ry: -0.4 });
  // the chair on its rug: a pivot that spins (you sit in it)
  put('salon_rug', 0, 0, CHAIR.z + 0.15);
  const chair = new THREE.Group(); chair.name = 'salon-chair'; chair.position.set(CHAIR.x, 0, CHAIR.z); group.add(chair);
  const chairModel = put('chair_barber', 0, 0, 0, { parent: chair, s: CHAIR.scale });
  // the left wall: two hood dryers over their seats, a little shelf of jars between, the sofa with a side table of
  // magazines, a monstera by the window
  const L = R.x0;
  for (const z of [-1.62, -0.5]) {
    put('salon_dryer', L + 0.4, 0, z, { ry: Math.PI / 2 });
    put('chair_green', L + 0.76, 0, z, { ry: Math.PI / 2 });
  }
  put('wall_shelf_jars', L + 0.1, 1.5, -1.06, { ry: Math.PI / 2, s: 0.85 });
  put('sofa_02', L + 0.46, 0, 1.6, { ry: Math.PI / 2, s: 0.88 });
  put('table_side', L + 1.2, 0, 0.62, { ry: 0.2, s: 0.82 });
  put('books_stack', L + 1.2, 0.452, 0.62, { ry: 0.7, s: 0.8 });
  put('pot_small2', L + 1.12, 0.452, 0.48, { s: 0.9 });
  put('plant_monstera', L + 0.4, 0, 2.62, { ry: 0.6 });
  put('umbrella_stand', L + 0.35, 0, 0.42, { s: 0.75 });
  // the back wall's corners: the shelf of towels, hat boxes and products (right), a pothos and the lamp (left)
  const cab = R.x1 - 0.62;
  put('cabinet_drawer', cab, 0, Z0 + 0.24, { s: 0.92 });
  put('clothes_folded', cab - 0.26, 1.316, Z0 + 0.24, { s: 0.8, ry: 0.1 });
  put('salon_bottles', cab + 0.2, 1.316, Z0 + 0.2, { ry: 0.2, s: 0.95 });
  put('hatbox_own', cab - 0.18, 1.6, Z0 + 0.24, { s: 0.6 });
  put('kokeshi', cab + 0.26, 1.6, Z0 + 0.22, { ry: -0.3 });
  put('pot_small2', cab + 0.02, 1.73, Z0 + 0.22);
  put('plant_pothos', L + 0.55, 0, Z0 + 0.42, { ry: 0.3, s: 0.75 });
  put('floor_lamp', -1.95, 0, Z0 + 0.3);
  put('clock_wall', 1.32, 2.12, Z0 + 0.002);
  // the right wall: the counter with the till, the bell, the radio and a little plant; the pendulum clock; a plant by the window
  const X1 = R.x1;
  put('showcase', X1 - 0.4, 0, 1.2, { ry: -Math.PI / 2, s: 0.95 });
  put('cash_register', X1 - 0.38, 0.912, 1.58, { ry: -Math.PI / 2 + 0.15, s: 0.62 });
  put('call_bell_p', X1 - 0.5, 0.912, 1.0, { ry: -0.3 });
  put('radio_old', X1 - 0.34, 0.912, 0.66, { ry: -Math.PI / 2 - 0.2, s: 0.9 });
  put('pot_small2', X1 - 0.36, 0.912, 0.42, { s: 0.9, ry: 0.4 });
  put('pendulum_clock', X1 - 0.002, 1.3, -0.7, { ry: -Math.PI / 2 });
  put('hanger_wood', X1 - 0.01, 1.62, -1.55, { ry: -Math.PI / 2 });
  put('plant_pot2', X1 - 0.42, 0, 2.62, { ry: 1.2 });
  // the pendants over the chair and the waiting area
  for (const [x, z] of [[0, -0.75], [-1.7, 0.7], [1.7, 0.7]]) put('lamp_pendant', x, R.h - 0.5, z);

  // the bulbs glow (their material lit from inside)
  const glowMats = [];
  const glow = () => mirror?.traverse((m) => {
    if (!m.isMesh || !/bulb/.test(m.name) || m.userData.glow) return;
    const g = m.material.clone();
    g.emissive = new THREE.Color(0xfff0d8); g.emissiveMap = g.map; g.emissiveIntensity = 1.4;
    own.mat.add(g); glowMats.push(g); m.material = g; m.castShadow = false; m.userData.glow = true;
  });
  glow();
  mirror?.addEventListener('ready', glow);
  // the pendants' shades glow a little too (their bulbs are inside)
  // ------------------------------------------------------------------ light
  const hemi = new THREE.HemisphereLight(0xfff0f2, 0xd8b4a4, 1.35);
  const sun = new THREE.DirectionalLight(0xfff0de, 1.7);
  sun.position.set(2.4, 4.2, 3.0);
  sun.target.position.set(0, 0.6, -1.2);
  sun.castShadow = true;
  const sc = sun.shadow.camera;
  sc.left = -3.6; sc.right = 3.6; sc.top = 3.2; sc.bottom = -2.6; sc.near = 0.5; sc.far = 12;
  sun.shadow.mapSize.setScalar(cheap ? 1024 : 2048);
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.025; sun.shadow.radius = 3;
  sc.updateProjectionMatrix();
  const fill = new THREE.DirectionalLight(0xe2dcff, 0.55); // the window's cool fill, from the front
  fill.position.set(-1, 2.2, 6); fill.target.position.set(0, 0.8, -1);
  const bulbs = new THREE.PointLight(0xffd8a8, 2.2, 4.6, 1.2); bulbs.position.set(0, 1.55, Z0 + 0.55);
  const pend = new THREE.PointLight(0xffe4c0, 1.3, 5.5, 1.3); pend.position.set(0, R.h - 0.62, -0.8);
  group.add(hemi, sun, sun.target, fill, fill.target, bulbs, pend);

  // the glass in the mirror (mirror-local, glTF axes): the frame's opening, for the live reflection
  const glass = { w: 1.02, h: 0.78, r: 0.06, y: 0.52, z: 0.0375 };
  let t = 0;
  return {
    group, chair, chairModel, sign, room: ROOM, mirror: { group: mirror, glass }, sun, hemi, fill, bulbs, pend, floorY: 0,
    /** Chair-local seat: the cushion's top (y) and where your hips go (z, toward the back), at the chair's scale. */
    seat: { y: 0.66 * CHAIR.scale / 0.86, z: -0.16, foot: 0.13 * CHAIR.scale / 0.86 },
    update(dt) {
      t += dt;
      void keep;
      // the bulbs breathe very slightly (a filament's flicker, stepped)
      const k = 1.4 + (Math.floor(t * 6) % 7 === 0 ? -0.05 : 0);
      for (const g of glowMats) g.emissiveIntensity = k;
    },
    dispose() {
      for (const g of own.geo) g.dispose();
      for (const m of own.mat) m.dispose();
      for (const x of own.tex) x.dispose();
      own.geo.clear(); own.mat.clear(); own.tex.clear();
      group.clear();
      void keep;
    },
  };
}
