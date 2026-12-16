// Kaburagi (理容 かぶらぎ), the Shōwa barbershop on the far side of the lane: the dressing room's set. The very shop you
// walk into on the lane (src/world/Tokoya.js), built from the same models and the same layout (src/world/tokoyaSet.js):
// the green-and-cream tiled floor, a pale-blue tiled dado under plaster, the long counter against the back wall with its
// two basins, chrome taps and hand showers, a big mirror over each station with its light box, the towel cabinet and the
// steamer in the back corner, two hood dryers down the right wall, the waiting bench, the magazine rack and the pendulum
// clock down the left, the fluorescent tubes overhead, the frosted sliding door and the display window onto the lane.
// You sit in the first station's chair: a 1960s hydraulic operating chair with its lamp and instrument tray (rigged:
// src/dressing/opchair.js); the mirrors reflect the shop live (src/dressing/stage.js), except on the cheapest presets.
// The light follows the time of day through the front window (game.lighting); after dark the tubes and the mirror lights
// carry the room.
//   const set = await buildSalon(game, { cheap });  scene.add(set.group)
//   set.chair (the pivot that spins), set.cradle (in it: tilts as the chair reclines, you sit in this; set.cradleAt: its
//   place in the pivot), set.opchair (the rig: recline, the lamp), set.seat { y, z } (chair-local),
//   set.mirror { group, glass: { w, h, r, y, z } } (the one behind you), set.mirrors (both), set.spots (the stylist's
//   marks), set.sun, set.update(dt), set.dispose()
import * as THREE from 'three';
import { assetNow } from '../kit/assets.js';
import { lpAsset } from '../kit/lowpixWorld.js';
import { hdMap, inHD } from '../gfx/hdtex.js';
import { OpChair } from './opchair.js';
import { TK, TK_DECOR, TK_LOOSE, TK_MODELS, loadTokoya, tokoyaShell, tokoyaPiece, tokoyaSpin } from '../world/tokoyaSet.js';

// the room (the shop's own frame): x across (the left wall at -X), z from the back wall (the mirrors) to the front
export const ROOM = { x0: -TK.XI, x1: TK.XI, z0: TK.ZB, z1: TK.ZF, h: TK.H, dado: 1.2 };
export const CHAIR = { x: TK.chairs[0], z: TK.chairZ };
/** Where you stand for the clothes (in front of the chair, facing the room). */
export const STAND = new THREE.Vector3(0, TK.floor, -0.12);
/** The barber's marks: beside the chair at your right hand (screen left), behind it, and by you when you stand. */
export const SPOTS = {
  work: { x: -0.6, z: -1.02, ry: Math.PI / 2 - 0.2 },
  behind: { x: -0.32, z: -1.64, ry: 0.25 },
  stand: { x: -0.74, z: -0.36, ry: Math.PI / 2 - 0.45 },
  greet: { x: -0.95, z: -0.55, ry: 0.5 },
};
export const SALON_MODELS = TK_MODELS;

export async function buildSalon(game, { cheap = false } = {}) {
  const group = new THREE.Group();
  group.name = 'salon';
  const own = { geo: new Set(), mat: new Set(), tex: new Set() }; // made here: freed on close (the models' are shared)
  // (the set waits for its models, up to a point: one still on its way is simply left out)
  await Promise.race([loadTokoya(), new Promise((r) => setTimeout(r, 12000))]);
  const shade = (o) => o.traverse((m) => { if (m.isMesh) { m.castShadow = m.material?.name !== 'tk-glass' && m.material?.name !== 'frost'; m.receiveShadow = true; } });

  // ------------------------------------------------------------------ the shop (inside and its front)
  const int = tokoyaShell('int'), ext = tokoyaShell('ext');
  for (const s of [int, ext]) if (s) { shade(s); group.add(s); }
  // on the cheap presets the mirrors have no live reflection: a painted glass, the room's tones in it
  if (cheap) {
    const pg = new THREE.MeshStandardMaterial({ name: 'tk-mirror-painted', color: 0x8fa2a8, roughness: 0.22, metalness: 0, emissive: new THREE.Color(0x26343a) });
    own.mat.add(pg);
    int?.traverse((m) => { if (m.isMesh && m.material?.name === 'tk-mirror') m.material = pg; });
  }
  for (const [id, x, y, z, o] of TK_DECOR) { const p = tokoyaPiece(id, x, y, z, o); if (p) { shade(p); group.add(p); } }
  for (const [, id, x, y, z, ry] of TK_LOOSE) { const p = tokoyaPiece(id, x, y, z, { ry }); if (p) { shade(p); group.add(p); } }

  // the lane through the window and the door: a real photo of a back lane, lit by the day (src/gfx/hdtex.js 'view_lane')
  const view = new THREE.MeshStandardMaterial({ color: 0x404040, roughness: 1, metalness: 0 });
  if (inHD('view_lane')) { const t = hdMap('view_lane', true); own.tex.add(t); view.map = t; view.emissiveMap = t; }
  view.emissive = new THREE.Color(0xffffff); view.emissiveIntensity = 0.8;
  own.mat.add(view);
  {
    const g = new THREE.PlaneGeometry(9, 3.4); own.geo.add(g);
    const p = new THREE.Mesh(g, view); p.position.set(0, 1.5, TK.ZO + 3.2); p.rotation.y = Math.PI; group.add(p);
    // the lane's own ground in front of the shop (the paving the light falls on)
    const gm = new THREE.MeshStandardMaterial({ color: 0xb8b0a4, roughness: 0.95 });
    if (inHD('mortar')) { const t = hdMap('mortar', true); t.repeat.set(4, 1.5); own.tex.add(t); gm.map = t; }
    own.mat.add(gm);
    const fg = new THREE.PlaneGeometry(9, 3.2); own.geo.add(fg);
    const f = new THREE.Mesh(fg, gm); f.rotation.x = -Math.PI / 2; f.position.set(0, -0.02, TK.ZO + 1.6); f.receiveShadow = true; group.add(f);
  }

  // ------------------------------------------------------------------ the chair (station one: the rig)
  const oc = new OpChair();
  oc.root.position.set(CHAIR.x, TK.floor, CHAIR.z); oc.root.name = 'salon-chair'; group.add(oc.root);
  const chair = oc.chair;
  const chairModel = assetNow(lpAsset('salon_opchair'));
  if (chairModel) { shade(chairModel); oc.attach(chairModel); }
  // her tools laid out on the tray (tray space: its floor at y 0.982, centred 4 cm in and 40 cm out from the post)
  const onTray = (id, x, y, z, o) => { const p = tokoyaPiece(id, x, y, z, o); if (p) { shade(p); oc.tray.add(p); } };
  onTray('salon_comb', -0.1, 0.9835, 0.34, { rx: -Math.PI / 2, rz: 0.15 });
  onTray('salon_brush', 0.04, 0.982 + 0.0195, 0.43, { rz: Math.PI / 2, ry: 0.5 });

  // ------------------------------------------------------------------ light
  // the day comes in through the display window and the door (the key, from the lane, low under the awning), the sky's
  // bounce fills the room; the two tube fittings overhead and each mirror's light box are real lamps
  const hemi = new THREE.HemisphereLight(0xf2f6f8, 0xb4a48c, 1.2);
  const sun = new THREE.DirectionalLight(0xfff2de, 1.8);
  sun.position.set(1.6, 2.6, 8.5);
  sun.target.position.set(-0.2, 0.2, -1.4);
  sun.castShadow = true;
  const sc = sun.shadow.camera;
  sc.left = -3.4; sc.right = 3.4; sc.top = 2.4; sc.bottom = -2.4; sc.near = 1; sc.far = 16;
  sun.shadow.mapSize.setScalar(cheap ? 1024 : 2048);
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.025; sun.shadow.radius = 3;
  sc.updateProjectionMatrix();
  const fill = new THREE.DirectionalLight(0xdfe8f2, 0.5); // the window's cool sky, straight in from the lane
  fill.position.set(-0.8, 1.6, 7); fill.target.position.set(0, 0.9, -1);
  const bulbs = new THREE.PointLight(0xf0f6ff, 1.5, 4.2, 1.3); bulbs.position.set(CHAIR.x, 2.22, TK.ZB + 0.62); // (station one's light box)
  const bulbs2 = new THREE.PointLight(0xf0f6ff, 1.0, 3.6, 1.3); bulbs2.position.set(TK.chairs[1], 2.22, TK.ZB + 0.62);
  const pend = new THREE.PointLight(0xf4f8ff, 1.6, 6, 1.2); pend.position.set(0, TK.H - 0.2, -0.6); // (the tubes over the chairs)
  const pend2 = new THREE.PointLight(0xf4f8ff, 1.2, 6, 1.2); pend2.position.set(0, TK.H - 0.2, 1.5); // (and over the waiting bench)
  group.add(hemi, sun, sun.target, fill, fill.target, bulbs, bulbs2, pend, pend2);
  // the time of day through the front (owner, latest: real light at every hour): by day the window is the key (the
  // sky's colour, warm when the sun is low) and the cool fill; after dark they fade and the tubes carry the room
  const _wc = new THREE.Color(), _wk = new THREE.Color(0xfff2de), _nk = new THREE.Color(0xd8e2f0), _fc = new THREE.Color(0xdfe8f2), _vc = new THREE.Color(), _vn = new THREE.Color(0x1e2c48);
  const daylight = () => {
    const Lg = game?.lighting, look = Lg?.look, S = Lg?.state;
    if (!look || !S) return;
    const day = Math.min(1, Math.max(0, S.day)), low = Math.min(1, Math.max(0, 1 - (S.sunI || 0) / 2.6)) * day;
    _wc.copy(look.sun).lerp(_wk, 0.55);
    sun.color.copy(_nk).lerp(_wc, day);
    sun.intensity = 0.25 + 1.55 * day;
    fill.color.copy(_fc).lerp(look.hs, 0.4).lerp(_nk, 1 - day);
    fill.intensity = 0.1 + 0.4 * day;
    hemi.intensity = 0.7 + 0.45 * day - 0.1 * low;
    bulbs.intensity = 1.5 + 1.2 * (1 - day); bulbs2.intensity = 1.0 + 0.9 * (1 - day);
    pend.intensity = 1.6 + 1.4 * (1 - day); pend2.intensity = 1.2 + 1.1 * (1 - day);
    // the lane beyond the glass: the sky's own light by day (golden when the sun is low), a deep blue night
    _vc.copy(look.hor).lerp(_wk, 0.5).lerp(_vn, 1 - day);
    view.emissive.copy(_vc); view.emissiveIntensity = 0.3 + 0.6 * day; view.color.setScalar(0.05 + 0.2 * day);
  };
  daylight();

  // the mirrors' glass (each mirror group sits on the back wall under its glass; glass: mirror-local)
  const mirrorAt = (x) => { const g = new THREE.Group(); g.name = 'salon-mirror'; g.position.set(x, 0, TK.mirror.z); group.add(g); return g; };
  const glass = { w: TK.mirror.w, h: TK.mirror.h, r: 0.012, y: TK.mirror.y, z: 0 };
  const mirrors = [{ group: mirrorAt(TK.chairs[0]), glass }, { group: mirrorAt(TK.chairs[1]), glass, minor: true }];
  return {
    group, chair, cradle: oc.cradle, cradleAt: oc.cradleAt, opchair: oc, chairModel, sign: null, room: ROOM,
    mirror: mirrors[0], mirrors, sun, hemi, fill, bulbs, pend, floorY: TK.floor,
    /** Chair-local seat: the cushion's top (y) and where your hips go (z, toward the back), at the chair's scale. */
    seat: { y: 0.632, z: -0.16, foot: 0.11 },
    update(dt) { tokoyaSpin(dt); daylight(); },
    dispose() {
      oc.dispose();
      for (const g of own.geo) g.dispose();
      for (const m of own.mat) m.dispose();
      for (const x of own.tex) x.dispose();
      own.geo.clear(); own.mat.clear(); own.tex.clear();
      group.clear();
    },
  };
}
