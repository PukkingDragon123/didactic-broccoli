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
// The salon is one long hall of five bays side by side along x (src/dressing/rooms.js: hair, the chair, hats, clothes,
// build), each a room of its own (its back wall, its own wallpaper tint, partition walls between) opening onto a shared
// front aisle by the windows, where the camera moves from bay to bay. This file builds the hall's shell and the chair
// bay (the styling station); rooms.js furnishes the other bays. Each bay's furniture sits in its own group so the
// bays out of sight are hidden; the lights move with the bay in view (set.lightAt(x)).
//   const set = await buildSalon(game, { cheap });  scene.add(set.group)
//   set.chair (the pivot that spins, you sit in it), set.seat { y, z } (chair-local), set.stand (where you stand, world),
//   set.mirror { group, glass: { w, h, r, y, z } }, set.spots (the stylist's marks), set.sun, set.bays { id: Group },
//   set.put(id, x, y, z, opts), set.lightAt(x), set.update(dt), set.dispose()
import * as THREE from 'three';
import { preloadAssets, assetNow, assetSlot } from '../kit/assets.js';
import { lpAsset } from '../kit/lowpixWorld.js';
import { hdMap, inHD } from '../gfx/hdtex.js';
import { ROOM, BAY_W, BAYS, BAY_X, HALL } from './hall.js';
import { ROOM_MODELS, furnishBays } from './rooms.js';

// the room: x across (the left wall at -X), z from the back wall (the mirror) to the front (the window), y up
export { ROOM };
/** Each bay's wallpaper and dado tints (the house HD wallpaper and boards, tinted). */
const TINT = { hair: [0xffe4d6, 0xd0a090], chair: [0xffe6e4, 0xd8a8a0], hats: [0xe4f2e6, 0x9cc4b2], clothes: [0xf0e2f4, 0xb8a0c8], build: [0xfff0d4, 0xc8ac84] };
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
  'clock_wall', 'pot_small2', 'hanger_wood', 'kokeshi', ...ROOM_MODELS];
export const SALON_MODELS = MODELS;

export async function buildSalon(game, { cheap = false } = {}) {
  const group = new THREE.Group();
  group.name = 'salon';
  // each bay's furniture in a group of its own (hidden while the bay is out of sight)
  const bays = Object.fromEntries(BAYS.map((id) => { const g = new THREE.Group(); g.name = 'bay:' + id; group.add(g); return [id, g]; }));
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
  const R = ROOM, D = R.z1 - R.z0, cz = (R.z0 + R.z1) / 2, HW = HALL.x1 - HALL.x0, hx = (HALL.x0 + HALL.x1) / 2;
  // floor: the salon's own worn checker (src/gfx/hdtex.js 'salonFloor': 50 cm tiles over a 4 m sheet), the whole hall
  plane(HW, D, surf('salonFloor', 0, 0, { rep: [HW / 4, D / 4], rough: 0.45 }), [hx, 0, cz], [-Math.PI / 2, 0, 0]);
  // ceiling: lime plaster, a little warm
  plane(HW, D, surf('shikkui', 0, 0, { rep: [HW / 2, D / 2], color: 0xfff2e6 }), [hx, R.h, cz], [Math.PI / 2, 0, 0]);
  // walls: the dado (dark boards) below, wallpaper above, a rosewood rail, skirting and cornice; each bay in its tint
  const mats = {};
  const tinted = (bay) => mats[bay] || (mats[bay] = {
    paper: surf('salonPaper', 0, 0, { color: TINT[bay][0], rep: [1, 1] }), dado: surf('koshiita', 0, 0, { color: TINT[bay][1], rep: [1, 1] }),
  });
  const trimM = surf('woodDark', 0, 0, { rep: [1, 1], rough: 0.55 });
  const crownM = surf('shikkui', 0, 0, { rep: [1, 1], color: 0xf6e8d8, rough: 0.7 });
  // the crown moulding's profile (out from the wall x, down from the ceiling y, metres), extruded along a wall
  const CROWN = [[0, 0], [0.135, 0], [0.135, -0.012], [0.122, -0.016], [0.118, -0.028], [0.1, -0.034], [0.082, -0.05], [0.066, -0.074], [0.055, -0.1],
    [0.048, -0.112], [0.04, -0.116], [0.036, -0.124], [0.04, -0.132], [0.026, -0.138], [0.022, -0.15], [0.012, -0.152], [0.012, -0.164], [0, -0.164]];
  const crown = (len) => {
    const sh = new THREE.Shape(CROWN.map(([x, y]) => new THREE.Vector2(x, y)));
    const geo = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false, steps: 1 });
    geo.rotateY(-Math.PI / 2); geo.translate(len / 2, 0, 0); // (the extrusion along the wall, the profile out of it)
    const uv = geo.attributes.uv, pos = geo.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) * 0.5 + pos.getZ(i) * 0.5, pos.getY(i) * 0.5 + pos.getZ(i) * 0.5);
    geo.computeVertexNormals();
    return geo;
  };
  const unitUV = (geo, w, h, su, sv) => { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * su, uv.getY(i) * h * sv); };
  const wall = (len, pos, ry, bay, { trim = true } = {}) => {
    const g = new THREE.Group(); g.position.set(...pos); g.rotation.y = ry; group.add(g);
    const T = tinted(bay);
    const ug = new THREE.PlaneGeometry(len, R.h - R.dado); unitUV(ug, len, R.h - R.dado, 1 / 2.12, 0.5); // (the striped paper's 2.12 m sheet)
    const lg = new THREE.PlaneGeometry(len, R.dado); unitUV(lg, len, R.dado, 0.5, 1);
    const up = new THREE.Mesh(ug, T.paper); up.position.y = R.dado + (R.h - R.dado) / 2; up.receiveShadow = true;
    const lo = new THREE.Mesh(lg, T.dado); lo.position.y = R.dado / 2; lo.receiveShadow = true;
    own.geo.add(ug); own.geo.add(lg);
    g.add(up, lo);
    // the rail on the dado's top, the skirting (wood strips, a little proud of the wall), and the crown moulding: a
    // profiled cornice (a fillet, a cove, a bead, a stepped crown) run along the wall's top
    if (trim) {
      for (const [y, hh, dd] of [[R.dado, 0.05, 0.03], [0.05, 0.1, 0.018]]) {
        const bg = new THREE.BoxGeometry(len, hh, dd); unitUV(bg, len, hh, 0.5, 0.5); own.geo.add(bg);
        const b = new THREE.Mesh(bg, trimM); b.position.set(0, y, dd / 2); b.receiveShadow = true; g.add(b);
      }
      const cg = crown(len); own.geo.add(cg);
      const c = new THREE.Mesh(cg, crownM); c.position.y = R.h; c.receiveShadow = true; g.add(c);
    }
    return g;
  };
  const PT = HALL.part, PL = HALL.zP - R.z0;
  for (const id of BAYS) {
    const x = BAY_X[id];
    wall(BAY_W, [x, 0, R.z0], 0, id); // back
    wall(BAY_W, [x, 0, R.z1], Math.PI, id); // front
  }
  wall(D, [HALL.x0, 0, cz], Math.PI / 2, 'hair'); // the hall's two ends
  wall(D, [HALL.x1, 0, cz], -Math.PI / 2, 'build');
  // the partitions between the bays: a wall face to each side, a rosewood pilaster capping the end, a beam across the
  // aisle above (the bays read as rooms; the camera passes under it)
  const pilM = surf('woodDark', 0, 0, { rep: [1, 1], rough: 0.5, color: 0xc89c88 });
  for (let i = 0; i < BAYS.length - 1; i++) {
    const x = BAY_X[BAYS[i]] + BAY_W / 2, zc = R.z0 + PL / 2;
    wall(PL, [x - PT / 2, 0, zc], -Math.PI / 2, BAYS[i]);
    wall(PL, [x + PT / 2, 0, zc], Math.PI / 2, BAYS[i + 1]);
    const pg = new THREE.BoxGeometry(PT + 0.06, R.h, 0.1); unitUV(pg, PT + 0.06, R.h, 0.5, 0.5); own.geo.add(pg);
    const pil = new THREE.Mesh(pg, pilM); pil.position.set(x, R.h / 2, HALL.zP + 0.05); pil.castShadow = true; pil.receiveShadow = true; group.add(pil);
    const bmg = new THREE.BoxGeometry(PT + 0.06, 0.26, R.z1 - HALL.zP); unitUV(bmg, PT + 0.06, R.z1 - HALL.zP, 0.5, 0.5); own.geo.add(bmg);
    const beam = new THREE.Mesh(bmg, pilM); beam.position.set(x, R.h - 0.13, (HALL.zP + R.z1) / 2); beam.receiveShadow = true; group.add(beam);
  }
  // a front window onto the lane in every bay: an opening with a wooden frame and mullions, the lane beyond lit by the day
  const view = surf('view_lane', 0, 0, { rep: [1, 1], emissive: 0.85, color: 0xffffff });
  view.color.setScalar(0.25);
  const fm = surf('woodDark', 0, 0, { rep: [1, 0.1], rough: 0.5, color: 0xc8a090 });
  for (const id of BAYS) {
    const g = new THREE.Group(); g.position.set(BAY_X[id] + 0.2, 0, R.z1 - 0.005); g.rotation.y = Math.PI; group.add(g);
    const ww = 2.4, wh = 1.25, wy = 1.0;
    const vp = new THREE.Mesh(new THREE.PlaneGeometry(ww - 0.04, wh - 0.04), view); own.geo.add(vp.geometry);
    vp.position.set(0, wy + wh / 2, 0.004); g.add(vp);
    const bar = (w, h, x, y, d = 0.06) => { const bg = new THREE.BoxGeometry(w, h, d); own.geo.add(bg); const b = new THREE.Mesh(bg, fm); b.position.set(x, y, d / 2); b.receiveShadow = true; g.add(b); };
    bar(ww + 0.1, 0.07, 0, wy - 0.035, 0.12); bar(ww + 0.1, 0.07, 0, wy + wh + 0.035);
    bar(0.07, wh + 0.14, -ww / 2 - 0.035, wy + wh / 2); bar(0.07, wh + 0.14, ww / 2 + 0.035, wy + wh / 2);
    for (const x of [-ww / 6, ww / 6]) bar(0.04, wh, x, wy + wh / 2, 0.04);
    bar(ww, 0.035, 0, wy + wh * 0.62, 0.04);
  }

  // ------------------------------------------------------------------ the pieces
  const put = (id, x, y, z, { ry = 0, s = 1, rx = 0, rz = 0, parent = bays.chair, name = null } = {}) => {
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
  const chair = new THREE.Group(); chair.name = 'salon-chair'; chair.position.set(CHAIR.x, 0, CHAIR.z); bays.chair.add(chair);
  const chairModel = put('chair_barber', 0, 0, 0, { parent: chair, s: CHAIR.scale });
  // the left partition: two hood dryers over their seats, a little shelf of jars between (the sofa, the magazines and
  // the monstera are in the hair bay next door now)
  const L = R.x0 + HALL.part / 2;
  for (const z of [-1.62, -0.5]) {
    put('salon_dryer', L + 0.4, 0, z, { ry: Math.PI / 2 });
    put('chair_green', L + 0.76, 0, z, { ry: Math.PI / 2 });
  }
  put('wall_shelf_jars', L + 0.1, 1.5, -1.06, { ry: Math.PI / 2, s: 0.85 });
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
  // the right partition: the pendulum clock and a hanger on a nail (the counter is in the clothes bay now)
  const X1 = R.x1 - HALL.part / 2;
  put('pendulum_clock', X1 - 0.002, 1.3, -0.7, { ry: -Math.PI / 2 });
  put('hanger_wood', X1 - 0.01, 1.62, -1.55, { ry: -Math.PI / 2 });
  // the pendants over the chair and the aisle
  for (const [x, z] of [[0, -0.75], [-1.7, 0.9], [1.7, 0.9]]) put('lamp_pendant', x, R.h - 0.5, z);
  // a plaster ceiling rose over each bay's middle (turned beads and a leaf ring, the pendant's cord drops from it)
  const roseG = new THREE.LatheGeometry([[0.0, 0.0], [0.3, 0.0], [0.3, -0.008], [0.285, -0.014], [0.27, -0.012], [0.24, -0.02], [0.215, -0.018], [0.2, -0.03],
    [0.16, -0.036], [0.15, -0.03], [0.12, -0.034], [0.09, -0.046], [0.06, -0.05], [0.045, -0.062], [0.03, -0.066], [0.0, -0.068]].map(([r, y]) => new THREE.Vector2(r, y)), 32);
  roseG.rotateY(Math.PI / 32); own.geo.add(roseG);
  for (const [x, z] of [[BAY_X.hair, -1.0], [0, -0.75], [BAY_X.hats - 0.3, -0.9], [BAY_X.clothes, -1.0], [BAY_X.build, -1.0]]) { const rr = new THREE.Mesh(roseG, crownM); rr.position.set(x, R.h - 0.001, z); rr.receiveShadow = true; group.add(rr); }
  // the other bays' furniture (src/dressing/rooms.js)
  const extra = furnishBays({ put, bays, room: R, hall: HALL, bayX: BAY_X });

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
  // (one rig for the whole hall, moved with the bay in view: lightAt(x); the counts never change, so no shader rebuilds)
  const hemi = new THREE.HemisphereLight(0xfff0f2, 0xd8b4a4, 1.35);
  const sun = new THREE.DirectionalLight(0xfff0de, 1.7);
  sun.castShadow = true;
  const sc = sun.shadow.camera;
  sc.left = -3.6; sc.right = 3.6; sc.top = 3.2; sc.bottom = -2.6; sc.near = 0.5; sc.far = 12;
  sun.shadow.mapSize.setScalar(cheap ? 1024 : 2048);
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.025; sun.shadow.radius = 3;
  sc.updateProjectionMatrix();
  const fill = new THREE.DirectionalLight(0xe2dcff, 0.55); // the window's cool fill, from the front
  const bulbs = new THREE.PointLight(0xffd8a8, 2.2, 4.6, 1.2);
  const pend = new THREE.PointLight(0xffe4c0, 1.3, 5.5, 1.3);
  group.add(hemi, sun, sun.target, fill, fill.target, bulbs, pend);
  const lightAt = (x) => {
    sun.position.set(x + 2.4, 4.2, 3.0); sun.target.position.set(x, 0.6, -1.2);
    fill.position.set(x - 1, 2.2, 6); fill.target.position.set(x, 0.8, -1);
    bulbs.position.set(x, 1.55, Z0 + 0.55); pend.position.set(x, R.h - 0.62, -0.8);
    sun.target.updateMatrixWorld(); fill.target.updateMatrixWorld();
  };
  lightAt(0);
  // the time of day through the front window (owner, latest: real light at every hour): by day the window is the key (the
  // sky's colour, warm when the sun is low) and the cool fill; after dark they fade and the room's own lamps carry it,
  // the mirror bulbs and the pendants brighter, the fill a warm low bounce
  const _wc = new THREE.Color(), _wk = new THREE.Color(0xfff0de), _nk = new THREE.Color(0xffd6a6), _fc = new THREE.Color(0xe2dcff), _vc = new THREE.Color(), _vn = new THREE.Color(0x24345c);
  const daylight = () => {
    const Lg = game?.lighting, look = Lg?.look, S = Lg?.state;
    if (!look || !S) return;
    const day = Math.min(1, Math.max(0, S.day)), low = Math.min(1, Math.max(0, 1 - (S.sunI || 0) / 2.6)) * day;
    _wc.copy(look.sun).lerp(_wk, 0.55);
    sun.color.copy(_nk).lerp(_wc, day);
    sun.intensity = 0.95 + 0.85 * day;
    fill.color.copy(_fc).lerp(look.hs, 0.4).lerp(_nk, 1 - day);
    fill.intensity = 0.12 + 0.43 * day;
    hemi.intensity = 0.62 + 0.48 * day - 0.1 * low; // (lower at night: the lamps' falloff shapes the room)
    bulbs.intensity = 2.2 + 1.6 * (1 - day);
    pend.intensity = 1.3 + 1.8 * (1 - day);
    // the lane through the front windows: the sky's own light by day (golden when the sun is low), a deep blue night
    _vc.copy(look.hor).lerp(_wk, 0.5).lerp(_vn, 1 - day);
    view.emissive.copy(_vc); view.emissiveIntensity = 0.35 + 0.6 * day; view.color.setScalar(0.06 + 0.19 * day);
  };
  daylight();

  // the glass in the mirror (mirror-local, glTF axes): the frame's opening, for the live reflection
  const glass = { w: 1.02, h: 0.78, r: 0.06, y: 0.52, z: 0.0375 };
  let t = 0;
  return {
    group, chair, chairModel, sign, room: ROOM, mirror: { group: mirror, glass }, sun, hemi, fill, bulbs, pend, floorY: 0,
    bays, put, lightAt, extra, posterSpots: extra.posterSpots,
    /** Chair-local seat: the cushion's top (y) and where your hips go (z, toward the back), at the chair's scale. */
    seat: { y: 0.66 * CHAIR.scale / 0.86, z: -0.16, foot: 0.13 * CHAIR.scale / 0.86 },
    update(dt) {
      t += dt;
      void keep;
      // the bulbs breathe very slightly (a filament's flicker, stepped)
      const k = 1.4 + (Math.floor(t * 6) % 7 === 0 ? -0.05 : 0);
      for (const g of glowMats) g.emissiveIntensity = k;
      daylight();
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
