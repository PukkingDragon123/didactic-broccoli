// 理容 カブラギ, Kaburagi barbershop: the Shōwa tokoya on the far side of the lane (x 15.6..20.8, z 14.9..20.8, where the
// empty house for rent stood), a real shop you walk into. A copper-clad 看板建築 front under a stepped cornice, the
// striped awning, the navy enamel fascia, the barber pole turning on the pier, a noren over the sliding pattern-glass
// doors, the price board in the window; inside, the green-and-cream tiled floor, the pale-blue tiled dado, two
// stations along the back wall (forward-wash basins in a white-tiled counter, chrome-framed mirrors under their light
// boxes), the operating chair and an old barber's chair, hood dryers, the towel steamer, the trolley, the waiting bench
// with its magazine rack, the pendulum clock. Everything small on the counters is a physics prop (src/game/PropPhysics.js).
// Sit in the operating chair (click it) and Haiko does you over: the dressing room opens in this same shop
// (game.dressing.open({ from: 'walkin' })) and you're back on your feet beside the chair when you're done.
// Layout and models: src/world/tokoyaSet.js (shared with the dressing room's set). Portal culling and the room light:
// src/plugins/portalCull.js, src/plugins/roomLight.js ('tokoya').
//   buildTokoya(town) sets town.tokoya = { group, inner: Box3 (world), lamps: [[x, y, z]...], chair: Vector3 (world) }
import * as THREE from 'three';
import { TK, TK_DECOR, TK_LOOSE, toWorld, loadTokoya, tokoyaShell, tokoyaPiece, tokoyaSpin } from './tokoyaSet.js';
import { assetNow } from '../kit/assets.js';
import { lpAsset } from '../kit/lowpixWorld.js';
import { printRegionTexture } from '../gfx/printAtlas.js';
import { Human } from '../people/Human.js';
import { talk } from '../people/voice.js';
import { stylistSpec } from '../dressing/stylist.js';
import { SPOTS } from '../dressing/salon.js';

try { await loadTokoya(); } catch (e) { console.warn('tokoya: models failed to load', e); }

/** The column's axis of the operating chair model (the conversion centred it on its bounds; src/dressing/opchair.js). */
function opchairAt(model, x, z) {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model); // (at the origin, unturned)
  model.position.set(x - (box.min.x + 0.352), 0, z - (box.min.z + 0.5738)); // BL.minX, BL.maxY
}

export function buildTokoya(t) {
  const g = t.game;
  const G = new THREE.Group();
  G.name = 'tokoya';
  G.position.set(TK.x, 0, TK.z); G.rotation.y = TK.ry;
  t.add(G);
  const ext = tokoyaShell('ext'), int = tokoyaShell('int');
  if (ext) { ext.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); G.add(ext); }
  if (int) {
    // the inside is lit by its own lamps and the room light (no low sun through the walls: the town's indoor shading)
    int.traverse((m) => { if (m.isMesh && m.material?.isMeshStandardMaterial && !m.material.transparent && m.material.metalness < 0.9) m.material = t.indoor(m.material); });
    G.add(int);
  }
  // the operating chair, turned to the room for the next customer
  const oc = assetNow(lpAsset('salon_opchair'));
  if (oc) { opchairAt(oc, 0, TK.chairZ); G.add(oc); }
  for (const [id, x, y, z, o] of TK_DECOR) { const p = tokoyaPiece(id, x, y, z, o); if (p) G.add(p); }

  // the loose things: town props (instanced, physical up close)
  for (const [id, , x, y, z, ry] of TK_LOOSE) { const [wx, wz] = toWorld(x, z); t.prop(id, wx, y, wz, ry + TK.ry); }

  // ---- printed faces: the fascia, the price board in the window, the noren over the door
  const print = (key, w, h, x, y, z, o = {}) => {
    const map = printRegionTexture('signs', key);
    const mat = new THREE.MeshStandardMaterial({ map, roughness: o.rough ?? 0.45, metalness: 0, side: o.side ?? THREE.FrontSide });
    if (o.glow) { mat.emissive = new THREE.Color(0xffffff); mat.emissiveMap = map; mat.emissiveIntensity = o.glow; }
    const geo = new THREE.PlaneGeometry(w, h);
    if (o.uv) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, o.uv[0] + uv.getX(i) * (o.uv[1] - o.uv[0])); }
    const p = new THREE.Mesh(geo, mat);
    p.position.set(x, y, z); if (o.rx) p.rotation.x = o.rx;
    p.receiveShadow = true; p.userData.noRim = true;
    G.add(p);
    return p;
  };
  print('sign:tokoya', 4.64, 0.58, 0, 3.06, 3.462, { glow: 0.18 });
  // the price card in the window, in its easel-back walnut frame on the sill (art/lowpix/world/made/tokoya.py easel(): its
  // front bottom edge at the frame's origin, leaning back EASEL.lean, the card EASEL.lip behind the lip's face)
  {
    const E = { lean: 0.1, up: 0.26, lip: 0.0105, lift: 0.0025, at: [-1.62, 0.59, 3.14] }; // (tokoya.py EASEL_*: rail + half the opening)
    const f = tokoyaPiece('tokoya_easel', 0, 0, 0);
    if (f) {
      const bb = new THREE.Box3().setFromObject(f); // (its own front bottom edge: the lip's face is 1.5 mm behind the bottom)
      f.position.set(E.at[0] - (bb.min.x + bb.max.x) / 2, E.at[1] - bb.min.y, E.at[2] - (bb.max.z + 0.0015));
      f.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      G.add(f);
    }
    const c = Math.cos(E.lean), sn = Math.sin(E.lean);
    print('sign:tokoya_price', 0.36, 0.48, E.at[0], E.at[1] + E.lift + c * E.up - sn * E.lip, E.at[2] - sn * E.up - c * E.lip, { rx: -E.lean });
  }
  // the noren: three panels on a rod over the door, a hand's breadth apart, swaying a little in the breeze
  const noren = [];
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.86, 8), t.m.wood);
  rod.rotation.z = Math.PI / 2; rod.position.set(1.42, 2.3, 3.29); G.add(rod);
  for (let i = 0; i < 3; i++) {
    const x = 0.85 + i * 0.585;
    const p = print('sign:tokoya_noren', 0.56, 0.5, x, 2.05, 3.3, { uv: [i / 3 + 0.004, (i + 1) / 3 - 0.004], rough: 0.95, side: THREE.DoubleSide });
    p.geometry.translate(0, -0.25, 0); p.position.y = 2.3; // (hinged at the rod)
    noren.push(p);
  }

  // ---- colliders (shop frame boxes -> the lane)
  const block = (x0, x1, z0, z1) => { const [a, c] = toWorld(x1, z1), [b, d] = toWorld(x0, z0); g.player.addObstacle(a, b, c, d); };
  block(-TK.XO, -TK.XI, TK.ZBO, TK.ZO); block(TK.XI, TK.XO, TK.ZBO, TK.ZO); block(-TK.XO, TK.XO, TK.ZBO, TK.ZB);  // side and back walls
  block(-2.62, TK.door[0], TK.ZF, TK.ZO); block(TK.door[1], 2.62, TK.ZF, TK.ZO + 0.3);                              // the window wall; the doors, pier and pole
  block(-2.45, 0.82, -2.45, -1.84); block(0.84, 2.45, -2.45, -1.88);                                                 // counter, towel cabinet
  block(-2.45, -1.94, 0.65, 2.3); block(-2.45, -2.28, 2.42, 2.95);                                                   // bench, rack
  block(-0.3, 0.3, -1.4, -0.62); block(0.48, 0.84, -1.5, -1.14);                                                     // the operating chair, its lamp
  block(-1.98, -1.22, -1.68, -0.36); block(1.36, 2.45, -0.84, -0.16); block(1.36, 2.45, 0.28, 0.96);               // the barber's chair, the dryers
  block(1.01, 1.49, -1.52, -1.08);                                                                                   // the trolley
  // the physics bodies' world: walls, the counter, the cabinet and steamer, the bench seat, the trolley's top shelf
  // ([x0, x1, y0, y1, z0, z1] in the shop frame; the small things on them are physical props)
  const ph = g.physics;
  if (ph?.addBox) {
    for (const [x0, x1, y0, y1, z0, z1, mat] of [
      [-TK.XO, -TK.XI, 0, TK.H, TK.ZBO, TK.ZO, 'concrete'], [TK.XI, TK.XO, 0, TK.H, TK.ZBO, TK.ZO, 'concrete'], [-TK.XO, TK.XO, 0, TK.H, TK.ZBO, TK.ZB, 'concrete'],
      [-TK.XO, TK.door[0], 0, TK.H, TK.ZF, TK.ZO, 'concrete'], [TK.door[1], TK.XO, 0, TK.H, TK.ZF, TK.ZO, 'concrete'],
      [-2.45, 0.82, 0, TK.counterY, -2.45, -1.86, 'wood'], [0.84, 2.45, 0, 0.9, -2.45, -1.88, 'wood'], [1.02, 1.62, 0.9, 1.36, -2.42, -1.98, 'metal'],
      [-2.45, -1.94, 0, 0.5, 0.65, 2.3, 'wood'], [1.03, 1.47, 0, 0.652, -1.5, -1.1, 'metal'],
    ]) {
      const [cx, cz] = toWorld((x0 + x1) / 2, (z0 + z1) / 2);
      ph.addBox({ center: new THREE.Vector3(cx, (y0 + y1) / 2, cz), half: new THREE.Vector3((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2), material: mat });
    }
  }

  // ---- sit in the operating chair: the dressing room, in this shop
  const hit = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.0, 0.9), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.set(0, 0.6, TK.chairZ); hit.name = 'tokoya-chair'; G.add(hit);
  g.interaction?.add(hit, {
    reach: 2.2,
    hint: () => (g.dressing ? { key: 'LMB', text: 'Sit in the chair', sub: 'Haiko does you over: hair, face, clothes' } : null),
    use: () => { if (!g.uiOpen && g.dressing) g.dressing.open({ from: 'walkin' }); return false; },
  });
  // ---- Haiko herself, waiting by her chair (the dressing room's 'greet' mark): hands folded, an eye on the door; she
  // watches you once you're in, says hello the first time you step in each visit and a word when you click her
  const HELLO = ['Come in. Chair\'s free.', 'Mind the step. Sit when you\'re ready.', 'You again. Good. Sit.'];
  const CHAT = ['Hair, face, clothes. Sit down and I\'ll see to all of it.', 'Your fringe is in your eyes. Sit.', 'Quiet today. The chair\'s all yours.', 'I read faces. Yours says you need a trim.'];
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const hk = new Human(stylistSpec(), { lazy: true });
  hk.tts = { gender: 'f', pitch: 1.08, rate: 1.0, seed: 58 };
  hk.root.position.set(SPOTS.greet.x, TK.floor, SPOTS.greet.z); hk.root.rotation.y = SPOTS.greet.ry;
  hk.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  G.add(hk.root);
  const hkSay = (text) => { if (g.bubbles && !g.bubbles.isTalking(hk)) g.bubbles.say(hk, text, { dur: Math.max(2.4, 1.2 + text.length * 0.055), onChar: talk(hk) }); };
  const hkHit = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.65, 0.45), new THREE.MeshBasicMaterial({ visible: false }));
  hkHit.position.y = 0.82; hk.root.add(hkHit);
  g.interaction?.add(hkHit, {
    reach: 2.6,
    hint: () => (g.talk?.active ? null : { key: 'LMB', text: 'Haiko Kaburagi', sub: 'The barber. Sit in the chair and she does you over' }),
    use: () => { hkSay(pick(CHAT)); return false; },
  });
  block(SPOTS.greet.x - 0.22, SPOTS.greet.x + 0.22, SPOTS.greet.z - 0.2, SPOTS.greet.z + 0.2);
  let hkIn = false, hkHello = -1e9;

  // back on your feet beside the chair, facing the mirror, when she's done
  g.events?.on('dressing', (e) => {
    if (e?.open || e?.from !== 'walkin' || !g.player) return;
    const [x, z] = toWorld(0.62, -0.5);
    g.player.pos.set(x, 0, z);
    const [mx, mz] = toWorld(0, TK.ZB);
    g.player.yaw = Math.atan2(-(mx - x), -(mz - z));
    g.player.pitch = -0.08;
  });

  // ---- the pole turns, the noren sways (only while you're near)
  let time = 0;
  const near = new THREE.Vector3(TK.x, 1.5, TK.z - 2);
  const [ax, az] = toWorld(TK.XI, TK.ZF), [bx, bz] = toWorld(-TK.XI, TK.ZB);
  const inner = new THREE.Box3(new THREE.Vector3(Math.min(ax, bx), 0, Math.min(az, bz)), new THREE.Vector3(Math.max(ax, bx), TK.H, Math.max(az, bz)));
  t.game.constructor.updaters?.push((game, dt) => {
    if (!game.player || game.player.pos.distanceToSquared(near) > 40 * 40) return;
    time += dt;
    tokoyaSpin(dt);
    noren.forEach((p, i) => { p.rotation.x = 0.05 * Math.sin(time * 1.3 + i * 0.9) + 0.03 * Math.sin(time * 3.1 + i); });
    // Haiko (only while you're close enough to see her)
    if (game.player.pos.distanceToSquared(near) > 18 * 18 || game.dressing?.isOpen) return;
    const inside = inner.containsPoint(game.player.pos);
    if (inside && !hkIn && !game.talk?.active && time - hkHello > 90) { hkHello = time; hkSay(pick(HELLO)); }
    hkIn = inside;
    hk.update(dt, { speed: 0, lookAt: inside ? game.camera.position : null, talking: !!game.bubbles?.isTalking(hk) });
  });

  t.tokoya = {
    group: G,
    inner,
    lamps: [1.5, -0.6].map((z) => { const [x, wz] = toWorld(0, z); return [x, TK.H - 0.12, wz]; }),
    chair: new THREE.Vector3(...(() => { const [x, z] = toWorld(0, TK.chairZ); return [x, 0, z]; })()),
  };
  return t.tokoya;
}
