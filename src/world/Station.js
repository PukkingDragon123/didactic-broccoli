// The station forecourt past the east underpass (owner: "unlock the mall and a new part of the map"): part of the same
// sunlit world (one sky, clock and weather), reached on foot through the east underpass, which now comes out into the
// light (src/world/tunnelDark.js lets the dark fall off from both mouths; src/world/Town.js skips the black panel). A
// compact Shōwa station square: Morio Station (its ticket hall and wickets, the line map, the platform up on the
// embankment), the kiosk, the bus stop and the taxi rank, the bicycle shed with two vending machines, street trees and
// lamps, the shophouse row closing the road (a kissa, a pharmacy), and across the road the GACHA KAIKAN: four empty
// floors for sale (Ota Real Estate) until you buy it, then the mall (src/growth/mall/Mall.js: its way in is the front
// door here). The roadworks that keep it shut at first are src/world/Roadworks.js.
//
// Layout (world metres; src/world/stationLayout.js has the numbers): the road z ∈ [6.1, 13.35] from the tunnel's far
// mouth (x = 36, its portal face at 37.05) to the row at x = 64; the plaza north of it up to the station front at
// z = 19; the Kaikan's pavement south of it (z ∈ [2.4, 6.1]); a side street x ∈ [60, 64] down to z = -10; the site
// yard (later a little car park) x ∈ [36.95, 44], z ∈ [0, 6.1]. Buildings: lowpix architecture authored in these
// coordinates (art/lowpix/world_arch/_src/station.py: stn_station, stn_wall, stn_kaikan, stn_kiosk, stn_shed, stn_row),
// loaded lazily (not at boot). Props are converted real models (src/kit/lowpixWorld.js) and the town's own surfaces.
//
// Cost: `view` (what the lane can see through the tunnel: the ground, the buildings, their signs) is always there; the
// rest (`deep`: props, trees, people) only once you are near the east end (camera x > 22).
//   buildStation(game, { owned, open }) -> { root, view, deep, spots, area, update(dt), setOwned(b), setOpen(b), ... }
import * as THREE from 'three';
import { ST, KAIKAN_EXIT, inStationArea, stationWalkable } from './stationLayout.js';
import { lpModel, LpInstances } from '../kit/place.js';
import { archSlot, archPlace, archReady } from './archModels.js';
import { treeInstances } from './foliage.js';
import { parkedCar } from './carModels.js';
import { propSize } from './props.js';
import { Npc } from '../npc/Npc.js';
import * as SG from './stationSigns.js';
import { hdMap } from '../gfx/hdtex.js';
import { dressStation } from './stationDress.js';
import { buildStationFront, fareMachine, stationBench, litTubes, tubeMat } from './stationFront.js';

const XE = 36, TZ0 = 6.6, TZ1 = 12.6, TH = 3.4, YE = 4.25, WALK = 11.65;
const V = (x, z, y = 0) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

/** Where people come out of the station and go back in (deep in the hall, at the foot of the stairs up to the platform). */
export const GATE = { inside: V(39.8, 25.35), hall: V(39.8, 21.4), front: V(39.8, 18.1), mouth: (z) => V(37.4, z) };

/** UVs in metres from the faces' dominant axis (box projection), on the index ranges of the groups `use` picks (all
 *  when no groups): for an HD map whose repeat is set in metres (hdMap). */
function metreUVs(geo, use = () => true, scale = new THREE.Vector3(1, 1, 1)) {
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  if (!pos || !nor) return false;
  if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
  const uv = geo.attributes.uv, idx = geo.index;
  const groups = geo.groups.length ? geo.groups.filter(use) : [{ start: 0, count: idx ? idx.count : pos.count }];
  for (const gr of groups) {
    for (let i = gr.start; i < gr.start + gr.count; i++) {
      const v = idx ? idx.getX(i) : i;
      const ax = Math.abs(nor.getX(v)), ay = Math.abs(nor.getY(v)), az = Math.abs(nor.getZ(v));
      const [a, b] = ax >= ay && ax >= az ? [2, 1] : ay >= az ? [0, 2] : [0, 1];
      uv.setXY(v, pos.getComponent(v, a) * scale.getComponent(a), pos.getComponent(v, b) * scale.getComponent(b));
    }
  }
  uv.needsUpdate = true;
  return true;
}
/** The taxi model's bare parts (trim, bumpers, tyre walls came with no texture): the HD worn metal at their own colour,
 *  UVs in metres. Runs as the lazy model fills in; returns the number of meshes it dressed. */
const BARE = new Map();
function dressBare(root) {
  let n = 0;
  root?.traverse((o) => {
    if (!o.isMesh || o.userData.bareDone) return;
    o.userData.bareDone = true;
    const mats = [].concat(o.material);
    const flat = (m) => { // (a small part whose UVs all sit on one texel: its map reads as one flat colour)
      const w = m?.map?.image?.width, uv = o.geometry.attributes.uv;
      if (!w || !uv) return false;
      let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
      for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); a = Math.min(a, u); b = Math.max(b, u); c = Math.min(c, v); d = Math.max(d, v); }
      return Math.max(b - a, d - c) * w < 3;
    };
    const bare = (m) => m && ((!m.map && !m.transparent && m.isMeshStandardMaterial && !m.onBeforeCompile?.toString().includes('diffuseColor')) || flat(m));
    if (!mats.some(bare) || mats.some((m) => m?.map && !flat(m))) return; // (a mesh that already has painted parts keeps its UVs)
    const sc = new THREE.Vector3(); o.getWorldScale(sc);
    o.geometry = o.geometry.clone();
    if (!metreUVs(o.geometry, () => true, sc)) return;
    const out = mats.map((m) => {
      if (!bare(m)) return m;
      if (!BARE.has(m)) {
        const c = m.map ? new THREE.Color(0xb8b6b0) : m.color.clone(), l = c.getHSL({}).l; // (a flat-mapped bit: worn light metal)
        if (l < 0.12) c.setHSL(c.getHSL({}).h, c.getHSL({}).s, 0.12); // (pure black: a dark rubber / plastic, still textured)
        const d = m.clone(); d.map = hdMap('sf_detail_metal'); d.color = c; d.name = (m.name || 'bare') + '_hd';
        BARE.set(m, d);
      }
      return BARE.get(m);
    });
    o.material = out.length === 1 ? out[0] : out;
    n++;
  });
  return n;
}

export function buildStation(game, { owned = false, open = false } = {}) {
  const t = game.garage?.town;
  if (!t) return null;
  const root = new THREE.Group(); root.name = 'station';
  const view = new THREE.Group(); view.name = 'station-view';
  const deep = new THREE.Group(); deep.name = 'station-deep';
  root.add(view, deep);
  game.scene.add(root);
  const m = t.m, I = (k) => t.indoor(k);
  const st = { owned, open };
  const nightGlow = (t.nightGlow ||= []);

  // ---------------- surfaces (the town's own: world-metre UVs at 256 px/m)
  const paving = t.S('paving', 4, { roughness: 0.95, name: 'stn_paving', color: 0xc8c4ba });
  const sand = t.S('sand', 4, { roughness: 1, name: 'stn_sand', color: 0xb4a892 });
  const yardAsphalt = t.S('asphalt', 4, { roughness: 0.95, name: 'stn_asphalt2', color: 0xb8b8b4 });
  const road = m.road, strip = m.strip;

  const B = t.batch();
  // a plane with world UVs (u = x, v = -z) so neighbouring pieces line up
  const flat = (BB, mat, x0, x1, z0, z1, y = 0, o = {}) => BB.plane(mat, x1 - x0, z1 - z0, (x0 + x1) / 2, y, (z0 + z1) / 2, { uv: [x0, -z1], ...o });
  // the road (the trench's rectangle is Roadworks': its pit while dug, then its patch)
  const TR = ST.TRENCH, R0 = ST.ROAD[0], R1 = ST.ROAD[1];
  flat(B, road, XE, TR.x0, R0, R1); flat(B, road, TR.x1, ST.END, R0, R1);
  flat(B, road, TR.x0, TR.x1, R0, TR.z0); flat(B, road, TR.x0, TR.x1, TR.z1, R1);
  flat(B, road, ST.SIDE[0], ST.SIDE[1], ST.KAIKAN.z0, ST.ROAD[0]); // the side street
  // kerbs along both sides of the road (low granite edging)
  for (const [z, x0] of [[R0 - 0.08, ST.KAIKAN.x0], [R1 + 0.08, ST.WALL + 0.1]]) B.box(m.found, ST.END - x0, 0.12, 0.16, (x0 + ST.END) / 2, -0.06, z, { tint: 0xc8c4b8, uv: [x0, 0] });
  B.box(m.found, 0.16, 0.12, ST.ROAD[0] - ST.KAIKAN.z0, ST.SIDE[0] - 0.08, -0.06, (ST.ROAD[0] + ST.KAIKAN.z0) / 2, { tint: 0xc8c4b8 });
  // the plaza, the Kaikan's pavement, under the shed
  flat(B, paving, ST.WALL, ST.END, R1, ST.PLAZA[1], 0.004);
  flat(B, paving, ST.STATION.x1, ST.END, ST.PLAZA[1], ST.SHED.z0 + 0.1, 0.004);
  flat(B, strip, ST.STATION.x1, ST.SHED.x0, ST.SHED.z0, ST.SHED.z1, 0.004);
  flat(B, paving, ST.KAIKAN.x0, ST.SIDE[0], ST.KAIKAN.z1, R0, 0.004);
  // a catch-all under everything east of the town's own (no void under the buildings' edges)
  flat(B, m.ground, 54, 72, -24, 40, -0.02, { k: 0.8 });
  // road paint: the edge lines on from the tunnel, a dashed centre line, the zebra over to the Kaikan
  const paint = (x0, x1, z, w = 0.15) => B.box(m.paint, x1 - x0, 0.006, w, (x0 + x1) / 2, 0, z);
  paint(XE + 3, TR.x0 - 0.2, 6.95); paint(TR.x1 + 0.2, ST.END - 0.3, 6.45); paint(37.2, ST.END - 0.3, 13.0); // (the town's own line runs on to XE + 3)
  for (let x = TR.x1 + 1.0; x < ST.END - 1.5; x += 3.0) if (x < 50.6 || x > 53.6) paint(x, x + 1.5, 9.72, 0.12);
  for (let z = 6.55; z < 12.9; z += 0.9) B.box(m.paint, 2.4, 0.006, 0.45, 52.1, 0, z + 0.22);

  // ---------------- the embankment's station-side face, the far portal and the bit of tunnel between
  for (const [za, zb] of [[-48, -2], [30, 68]]) {
    B.box(m.kenchi, 1.0, YE - 0.25, zb - za, 36.1, 0, (za + zb) / 2, { uv: [za * 0.37, 0], ao: 0.15 });
    B.box(m.found, 1.1, 0.25, zb - za, 36.15, YE - 0.25, (za + zb) / 2, { uv: [za, 0] });
  }
  // the fence along its top: precast concrete posts every 2.4 m with three painted pipe rails, one bay model per post
  // (art/lowpix/world/made/sweep_fixtures.py; the bay's post sits at its -x end, 1.149 m from the model's centre)
  const fence = new LpInstances();
  for (const [za, zb] of [[-48, 14.4], [48.2, 68]]) {
    for (let z = za; z < zb; z += 2.4) {
      if (z + 2.4 <= zb + 0.01) fence.add('stn_fence_bay', 36.35, YE, z + 1.149, { ry: -Math.PI / 2 });
      else fence.add('stn_fence_post', 36.35, YE, z);
    }
  }
  fence.build(view, { cast: false });
  flat(B, road, XE, 37.05, TZ0 - 0.2, TZ1 + 0.2, 0.001);
  for (const z of [TZ0 - 0.3, TZ1 + 0.3]) B.box(I(m.brick), 0.6, TH, 0.6, 36.2, 0, z, { uv: [0.3, 0], ao: 0.25 });
  B.box(I(m.girder), 0.62, YE - TH - 0.3, TZ1 - TZ0 + 1.2, 36.3, TH, (TZ0 + TZ1) / 2, { k: 0.8 });
  B.box(I(m.found), 1.1, 0.2, TZ1 - WALK, 36.55, 0, (WALK + TZ1) / 2, { uv: [0, 0] });
  view.add(lpModel('stn_kerb', 36.55, 0, WALK + 0.04, { cast: false })); // (the walk's kerbstone)
  // the site yard's back wall (concrete block, a neighbour's garden behind it)
  B.box(m.block, ST.YARD.x1 - ST.WALL, 1.6, 0.15, (ST.WALL + ST.YARD.x1) / 2, 0, ST.YARD.z0 - 0.08, { uv: [ST.WALL, 0], ao: 0.12 });
  B.box(m.found, ST.YARD.x1 - ST.WALL + 0.04, 0.06, 0.2, (ST.WALL + ST.YARD.x1) / 2, 1.6, ST.YARD.z0 - 0.08, { tint: 0xc0bcb2 });
  flat(B, m.ground, ST.WALL, ST.YARD.x1, -12, ST.YARD.z0 - 0.16, 0.002, { k: 0.85 });
  // tree pits round the plaza's two zelkovas: granite edging
  for (const [x, z] of [[54.0, 16.1], [60.2, 16.1]]) {
    for (const [w, d, dx, dz] of [[1.5, 0.12, 0, -0.69], [1.5, 0.12, 0, 0.69], [0.12, 1.26, -0.69, 0], [0.12, 1.26, 0.69, 0]]) B.box(m.found, w, 0.1, d, x + dx, 0, z + dz, { tint: 0xb8b4aa });
    flat(B, t.S('park_ground', 4, { roughness: 1, name: 'stn_pit', color: 0x8a7a64 }), x - 0.63, x + 0.63, z - 0.63, z + 0.63, 0.006);
  }
  B.build(view);
  let portal = null;
  if (archReady('underpass_portal')) {
    const g = new THREE.Group();
    g.position.x = 62.6; g.scale.x = -1; // the lane-side model (x 25.55..26.16, facing -x) turned round: face at 37.05
    portal = archPlace('underpass_portal', g, { cast: false });
    g.updateMatrixWorld(true); g.matrixAutoUpdate = false;
    view.add(g);
  }
  if (!portal) {
    const PB = t.batch();
    for (const [za, zb] of [[TZ0 - 1.45, TZ0], [TZ1, TZ1 + 1.45]]) {
      PB.box(m.brick, 0.6, TH + 0.6, zb - za, 36.75, 0, (za + zb) / 2, { uv: [za, 0], ao: 0.2 });
      PB.box(m.found, 0.66, 0.22, zb - za + 0.12, 36.75, TH + 0.6, (za + zb) / 2, { tint: 0xd0c8b8 });
    }
    PB.build(view);
  }

  // the yard: sand while it's the site, a little car park after (Roadworks.setOpen swaps them)
  const yard = { sand: new THREE.Group(), park: new THREE.Group() };
  {
    const YB = t.batch(), PB = t.batch();
    flat(YB, sand, ST.WALL, ST.YARD.x1, ST.YARD.z0, ST.ROAD[0] - 0.16, 0.004);
    flat(PB, yardAsphalt, ST.WALL, ST.YARD.x1, ST.YARD.z0, ST.ROAD[0] - 0.16, 0.004);
    for (let x = 37.4; x < 44; x += 2.5) PB.box(m.paint, 0.1, 0.006, 4.4, x, 0.004, 2.6);
    PB.box(m.paint, 6.6, 0.006, 0.1, 40.65, 0.004, 0.4);
    YB.build(yard.sand); PB.build(yard.park);
    view.add(yard.sand, yard.park);
  }

  // ---------------- the buildings (lazy: they load once the game is up, not at boot)
  const arch = (id, parent) => archSlot(id, parent, { cast: false });
  arch('stn_wall', view); arch('stn_station', view); arch('stn_kaikan', view); arch('stn_row', view);
  arch('stn_kiosk', deep); arch('stn_shed', deep);
  const front = buildStationFront(game, { view, deep, nightGlow }); // (the HD front, hall and stairs, the wickets: src/world/stationFront.js)

  // ---------------- signs
  const place = (mesh, x, y, z, ry, parent = view) => { mesh.position.set(x, y, z); mesh.rotation.y = ry; mesh.updateMatrix(); mesh.matrixAutoUpdate = false; parent.add(mesh); return mesh; };
  place(SG.stationName(9, 0.66, { nightGlow }), 42.4, 4.39, 18.83, Math.PI);
  place(SG.lineMap({ nightGlow }), 42.8, 2.22, 18.945, Math.PI); // (over the ticket machines: src/world/stationDress.js)
  place(SG.kissaSign({ nightGlow }), 63.865, 3.15, 8.0, -Math.PI / 2);
  place(SG.pharmacySign({ nightGlow }), 63.865, 3.3, 18.5, -Math.PI / 2);
  place(SG.kioskSign({ nightGlow }), 46.2, 2.38, 15.155, Math.PI, deep);
  // the platform's station sign on two posts, facing the tracks (and the lane, over the embankment)
  {
    const PB = t.batch(), PY = 5.3;
    for (const z of [21.15, 23.25]) PB.box(m.metal, 0.07, 2.45, 0.07, 35.75, PY, z, { tint: 0x5d6a62 });
    PB.box(m.metal, 0.06, 0.06, 2.5, 35.75, PY + 2.42, 22.2, { tint: 0x5d6a62 });
    PB.build(view);
    place(SG.platformName({ nightGlow }), 35.7, PY + 1.98, 22.2, -Math.PI / 2);
  }
  // the Kaikan's faces (for sale / yours): fascia, the blade sign (two faces), the billboard, papers, the door
  const kaikanSigns = new THREE.Group(); kaikanSigns.name = 'kaikan-signs'; view.add(kaikanSigns);
  function buildKaikanSigns() {
    for (const c of kaikanSigns.children.slice()) { kaikanSigns.remove(c); c.dispose?.(); }
    nightGlow.splice(0, nightGlow.length, ...nightGlow.filter(([mt]) => !/^kaikan_/.test(mt.name)));
    const s = { owned: st.owned };
    place(SG.kaikanFascia(s, { nightGlow }), 52.0, 3.1, 2.615, 0, kaikanSigns);
    const a = SG.kaikanBlade(s, { nightGlow }), b = SG.kaikanBlade(s, { nightGlow });
    // the blade sign: its steel case (a folded rim round both faces, a rain cap, bolts; sweep_fixtures.py) in the
    // building's iron frame, the two sign faces set 7 mm behind the rims
    const blade = new THREE.Group(); blade.name = 'kaikan_blade'; blade.userData.noRim = true;
    blade.add(lpModel('stn_blade_case', 45.2, 5.02, 3.0, { cast: false }));
    const faces = [[a, 0.058, Math.PI / 2], [b, -0.058, -Math.PI / 2]].map(([sg, dx, ry]) => {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 8.3), sg.material);
      f.position.set(45.2 + dx, 9.17, 3.0); f.rotation.y = ry; f.userData.noRim = true; blade.add(f); return f;
    });
    blade.dispose = () => { a.dispose(); b.dispose(); for (const f of faces) f.geometry.dispose(); };
    kaikanSigns.add(blade);
    place(SG.kaikanBillboard(s, { nightGlow }), 52.0, 15.2, 1.17, 0, kaikanSigns);
    let k = 0;
    for (const x of [45.6, 48.9, 55.0, 58.3]) place(SG.windowPaper(s, k++ % 2), x, 1.55, 2.268, 0, kaikanSigns);
    place(SG.doorPaper(s), 52.45, 1.35, 1.826, 0, kaikanSigns);
    if (t._lastSky) t.applySky(t._lastSky);
  }
  buildKaikanSigns();

  // ---------------- props (deep: only drawn near the east end)
  const S = {}; // anchors for people and encounters
  const add = (o) => { deep.add(o); return o; };
  S.busStop = V(51.2, 13.72); add(lpModel('busstop', S.busStop.x, 0, S.busStop.z, { ry: Math.PI, cast: false }));
  S.bench = V(49.3, 14.27); add(stationBench(lpModel('bench_station', S.bench.x, 0, S.bench.z, { ry: Math.PI, cast: false })));
  S.bench2 = V(44.9, 18.55); add(stationBench(lpModel('bench_station', S.bench2.x, 0, S.bench2.z, { ry: Math.PI, cast: false })));
  S.clock = V(42.7, 16.2); add(lpModel('park_clock_own', S.clock.x, 0, S.clock.z, { ry: Math.PI, cast: false }));
  for (const [x, z] of [[37.45, 18.45], [50.5, 18.5]]) add(lpModel('flower_bed', x, 0, z, { ry: Math.PI, cast: false }));
  add(lpModel('trash_jp', 47.95, 0, 18.62, { ry: Math.PI, cast: false }));
  add(lpModel('post_box', 52.55, 0, 18.6, { ry: Math.PI, cast: false }));
  // the ticket hall: two ticket machines on the west wall, the fluorescent fittings
  for (const z of [20.35, 21.15]) add(fareMachine(lpModel('ticket_machine', 37.56, 0, z, { ry: Math.PI / 2, cast: false })));
  for (const [x, z] of [[39.2, 20.4], [41.6, 20.4], [40.15, 23.6], [44.4, 21.6]]) add(litTubes(lpModel('lamp_fluoro', x, 3.07, z, { ry: 0, cast: false }), -0.015, 0.13, 0.84));
  // the kiosk's goods on and behind the counter
  for (const [id, x, y, z, ry] of [['newspaper_stack', 45.55, 0.98, 15.42, Math.PI / 2], ['mk_snack_carton', 46.35, 0.98, 15.36, Math.PI],
    ['books_stack', 45.7, 1.38, 16.52, Math.PI], ['puffbox', 46.3, 1.38, 16.52, Math.PI], ['goodsnoodle', 46.8, 1.38, 16.52, Math.PI], ['milkcarton', 45.6, 1.78, 16.52, Math.PI], ['cup_noodle2', 46.2, 1.78, 16.52, Math.PI], ['goodspuff', 46.78, 1.78, 16.52, Math.PI]]) add(lpModel(id, x, y, z, { ry, cast: false }));
  // the bicycle shed: a row of mamachari in the racks, two old ones at the end
  const bikes = new LpInstances();
  for (let k = 0; k < 9; k++) bikes.add('mamachari', ST.SHED.x0 + 0.7 + k * 1.05, 0.08, 21.05, { ry: (k % 2 ? 0.04 : -0.05) });
  bikes.add('bicycle_old', 63.05, 0.08, 21.3, { ry: Math.PI / 2 + 0.05 });
  bikes.build(deep, { cast: false });
  // two vending machines against the shed's front (working ones: src/places/vending/Vending.js)
  const vsz = propSize('vending', [0.98, 1.85, 0.75]);
  const vz = ST.SHED.z0 - vsz.z / 2 - 0.02;
  S.vending = [V(54.15, vz), V(55.17, vz)];
  for (const p of S.vending) t.single('vending', p.x, 0, p.z, Math.PI, { block: true }, deep);
  { // their lit drinks panels, prints and click boxes: the lane's vending system builds them once it's up
    let done = false;
    const MENU = [{ menu: 'coffee', name: 'Coffee & Tea', jp: 'コーヒー・お茶' }, { menu: 'soda', name: 'Soda & Sports', jp: 'ジュース' }];
    game.constructor.updaters?.push((gm) => {
      const vd = gm.places?.vending;
      if (done || !vd?.build) return;
      done = true;
      S.vending.forEach((p, i) => vd.build({ id: 'stn' + i, x: p.x, z: p.z, rot: Math.PI, ...MENU[i % 2] }));
    });
  }
  // the taxi on the rank by the kerb, waiting
  S.taxi = V(55.9, 12.42); // (first in the queue: the second is in src/world/stationDress.js)
  const taxi = parkedCar('taxi_sedan', deep, { x: S.taxi.x, z: S.taxi.z, ry: -Math.PI / 2, plate: { town: '杜王', cls: '500', kana: 'あ', num: '24-61', bg: '#1d5a35', ink: '#f2f0e6', rim: '#0f3a20', hi: '#3a7a52' }, cast: false });
  // street lights: two by the plaza kerb, two on the Kaikan's side (heads over the road)
  const lamps = [];
  for (const [x, z, ry] of [[43.3, 13.62, Math.PI / 2], [56.8, 13.62, Math.PI / 2], [47.6, 5.86, -Math.PI / 2], [61.2, 5.86, -Math.PI / 2]]) {
    add(lpModel('streetlight', x, 0, z, { ry, cast: false }));
    const hz = z + (z > 10 ? -0.62 : 0.62);
    t.pool(x, hz, 3.4, 0xffc880, 0.6);
    const L = new THREE.PointLight(0xffc880, 0, 11, 1.5); L.position.set(x, 3.9, hz); add(L); lamps.push(L);
  }
  t.flushPools();
  // the station hall and the kiosk are lit inside, day and night
  const hall = new THREE.PointLight(0xe8f0ff, 2.2, 10, 1.4); hall.position.set(40.4, 2.85, 21.6); add(hall);
  const kioskL = new THREE.PointLight(0xffe2b0, 0.9, 4.5, 1.5); kioskL.position.set(46.2, 2.0, 16.1); add(kioskL);
  const kaikanL = new THREE.PointLight(0xfff0d8, 0, 9, 1.4); kaikanL.position.set(52.0, 3.4, 3.4); view.add(kaikanL);
  // trees: two zelkovas in the plaza, more in the neighbour's garden behind the yard wall and along the side street
  const trees = { keyaki: [], pine: [] };
  trees.keyaki.push({ x: 54.0, y: 0, z: 16.1, ry: 0.6, s: 0.82 }, { x: 60.2, y: 0, z: 16.1, ry: 2.1, s: 0.78 }, { x: 39.4, y: 0, z: -3.2, ry: 1.2, s: 0.9 });
  trees.pine.push({ x: 42.6, y: 0, z: -2.4, ry: 0.3, s: 0.8 });
  for (const k of Object.keys(trees)) treeInstances(k, deep, trees[k], { cast: false });
  // a few things on the side street and the Kaikan's pavement
  add(lpModel('utility_box2', 60.4, 0, -6.2, { ry: Math.PI / 2, cast: false }));
  add(lpModel('garbagestation', 63.0, 0, -4.0, { ry: -Math.PI / 2, cast: false }));
  add(lpModel('manhole', 49.0, 0.004, 9.2, { cast: false })); add(lpModel('manhole', 58.5, 0.004, 9.9, { cast: false }));
  add(lpModel('bollard_u', 44.9, 0, 5.5, { ry: 0, cast: false }));

  // ---------------- kiosk shutter (down while the works shut the square), Kaikan display lights
  const kioskShut = new THREE.Group();
  { const KB = t.batch(); KB.box(m.shutterM, 2.36, 1.05, 0.03, 46.2, 0.95, 15.17); KB.build(kioskShut); deep.add(kioskShut); }

  // ---------------- people on the square (once the road is open): the kiosk lady, and a few comings and goings
  const folk = makeFolk(game, deep, S, st);

  // ---------------- bounds
  const P = game.player, obs = [];
  const ob = (a, b, c, d) => { const o = P.addObstacle(Math.min(a, b), Math.max(a, b), Math.min(c, d), Math.max(c, d), 'station'); obs.push(o); return o; };
  for (const o of P.obstacles.slice()) if (o.maxX >= 89 && Math.abs(o.minX - 28.5) < 0.01) P.removeObstacle(o); // (the lane's east end wall)
  ob(29.5, 36.6, -60, TZ0); ob(29.5, 36.6, TZ1, 60); // the underpass walls, all the way through
  ob(36.0, 37.6, 5.0, TZ0); ob(36.0, 37.6, TZ1, 14.4); // the far portal's abutments
  ob(29.5, 37.1, WALK, WALK + 0.12); // the walkway rail
  ob(36.6, ST.WALL + 0.05, -60, TZ0 - 1.5); ob(36.6, ST.WALL + 0.05, TZ1 + 1.5, 60); // the retaining wall
  ob(ST.WALL, ST.YARD.x1, -12, ST.YARD.z0 + 0.02); // the yard's back wall
  // the station: its front round the entrance, the hall's walls and the wickets (you can step in to the gates)
  const SX = ST.STATION;
  ob(SX.x0, SX.gate[0], SX.z0, SX.z1); ob(SX.gate[1], SX.x1, SX.z0, SX.z1);
  ob(SX.gate[0], SX.gate[1], 21.5, SX.z1); // (the wickets: src/world/stationFront.js)
  ob(SX.x1, ST.SHED.x0, SX.z0, 32); // between the station and the shed
  ob(ST.SHED.x0, ST.END, ST.SHED.z0 + 0.3, 32); // the shed (its bikes) and the block behind
  ob(ST.END - 0.3, 70, -16, 40); // the row
  ob(ST.KAIKAN.x0, ST.SIDE[0], -16, ST.KAIKAN.z1 - 0.02); // the Kaikan (its door is a click, not a walk-in)
  ob(ST.KAIKAN.x0 - 0.02, ST.KAIKAN.x0 + 0.3, ST.KAIKAN.z1 - 0.1, ST.ROAD[0] - 0.4).enabled = false; // (spare)
  ob(ST.SIDE[0] - 0.2, 70, -40, ST.KAIKAN.z0 + 0.3); // the end of the side street
  const K = ST.KIOSK; ob(K.x0 - 0.1, K.x1 + 0.1, K.z0 - 0.05, K.z1 + 0.1);
  // props
  ob(S.bench.x - 0.78, S.bench.x + 0.78, S.bench.z - 0.24, S.bench.z + 0.24);
  ob(S.bench2.x - 0.78, S.bench2.x + 0.78, S.bench2.z - 0.24, S.bench2.z + 0.24);
  ob(S.busStop.x - 0.22, S.busStop.x + 0.22, S.busStop.z - 0.22, S.busStop.z + 0.22);
  ob(S.clock.x - 0.32, S.clock.x + 0.32, S.clock.z - 0.15, S.clock.z + 0.15);
  for (const [x, z] of [[37.45, 18.45], [50.5, 18.5]]) ob(x - 0.4, x + 0.4, z - 0.38, z + 0.38);
  ob(47.7, 48.2, 18.4, 18.85); ob(52.25, 52.85, 18.3, 18.9);
  for (const [x, z] of [[54.0, 16.1], [60.2, 16.1]]) ob(x - 0.75, x + 0.75, z - 0.75, z + 0.75);
  for (const [x, z] of [[43.3, 13.62], [56.8, 13.62], [47.6, 5.86], [61.2, 5.86]]) ob(x - 0.12, x + 0.12, z - 0.12, z + 0.12);
  ob(S.taxi.x - 2.3, S.taxi.x + 2.3, S.taxi.z - 0.85, S.taxi.z + 0.85);
  ob(60.1, 60.75, -6.45, -5.75); ob(62.4, 63.8, -4.9, -3.1); ob(44.75, 45.05, 5.35, 5.65);
  for (const [x, z] of [[37.56, 20.35], [37.56, 21.15]]) ob(x - 0.28, x + 0.3, z - 0.34, z + 0.34);
  // the square's dressing (ticket machines, phone box, the kiosk's papers, the taxi rank, the Kaikan's windows...)
  const dress = dressStation(game, { view, deep, S, st, nightGlow, obstacle: ob });
  // thrown things: the lane's end wall goes, a floor for the square, its buildings
  const ph = game.physics, cols = [];
  if (ph) {
    for (const c of ph.colliders.slice()) if (Math.abs(c.center?.x - 28.8) < 0.05 && Math.abs(c.center?.z - 9.6) < 0.05) ph.removeCollider(c);
    const box = (x0, x1, y0, y1, z0, z1, material = 'concrete') => cols.push(ph.addBox({ center: V((x0 + x1) / 2, (z0 + z1) / 2, (y0 + y1) / 2), half: new THREE.Vector3((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2), material }));
    // (the floor leaves the trench's pit open while it's dug: src/world/Roadworks.js floors the pit and fills it in)
    const TQ = ST.TRENCH;
    box(TQ.x1, 72, -1, 0, -20, 40, 'asphalt'); box(44.5, TQ.x1, -1, 0, -20, TQ.z0); box(44.5, TQ.x1, -1, 0, TQ.z1, 40);
    box(ST.WALL - 0.4, ST.WALL, 0, 4.3, -20, TZ0 - 1.5); box(ST.WALL - 0.4, ST.WALL, 0, 4.3, TZ1 + 1.5, 40);
    box(SX.x0, SX.x1, 0, 4.0, SX.z0, SX.z1); box(ST.KAIKAN.x0, ST.KAIKAN.x1, 0, 14.4, ST.KAIKAN.z0, ST.KAIKAN.z1);
    box(ST.END, 72, 0, 7, -16, 32); box(ST.SHED.x0, ST.SHED.x1, 0, 2.5, ST.SHED.z0 + 0.3, ST.SHED.z1);
    box(ST.WALL, ST.YARD.x1, 0, 1.6, ST.YARD.z0 - 0.16, ST.YARD.z0); box(K.x0, K.x1, 0, 2.6, K.z0, K.z1);
  }

  // ---------------- the area (encounters stage people here: src/life/encounters/areas.js contract)
  const spot = (x, z, rotY = 0, note = '') => ({ pos: V(x, z), rotY, note });
  const spots = {
    gate: spot(GATE.front.x, GATE.front.z, Math.PI, 'in front of the station entrance, facing the square'),
    hall: spot(GATE.hall.x, GATE.hall.z, Math.PI, 'in the ticket hall by the wickets'),
    lineMap: spot(42.8, 18.2, 0, 'reading the line map on the station front'),
    clock: spot(42.7, 15.5, Math.PI, 'under the station clock'),
    busStop: spot(50.6, 13.9, 0, 'at the bus stop, looking down the road'),
    bench: spot(S.bench.x, S.bench.z - 0.05, Math.PI, 'on the bus stop bench (seat 0.44)'),
    kiosk: spot(46.2, 14.75, 0, 'at the kiosk counter'),
    vending: spot(54.15, 18.6, 0, 'at the vending machines by the bicycle shed'),
    taxi: spot(56.0, 13.75, Math.PI / 2, 'at the taxi rank'),
    kaikanDoor: spot(KAIKAN_EXIT.x, KAIKAN_EXIT.z - 0.4, 0, 'at the GACHA KAIKAN front door'),
    kissa: spot(63.2, 8.0, -Math.PI / 2, 'at the kissa door at the end of the road'),
    pharmacy: spot(63.2, 21.7, -Math.PI / 2, 'at the pharmacy door'),
    tunnel: spot(38.0, 9.7, -Math.PI / 2, 'at the mouth of the underpass, looking back to the lane'),
    barrier: spot(42.6, 9.6, Math.PI / 2, 'at the roadworks barrier, facing it'),
  };
  const isOpen = () => st.open;
  const area = {
    id: 'station',
    contains: (p) => inStationArea(p),
    walkable: (p) => stationWalkable(p, st.open),
    spots,
    spawn: () => (st.open ? [GATE.inside.clone(), V(63.3, 8.0), V(63.3, 21.7), V(62.0, -9.2)] : [GATE.inside.clone()]),
    exits: () => (st.open ? [GATE.inside.clone(), V(63.3, 8.0), V(63.3, 21.7), V(37.2, 9.6)] : [GATE.inside.clone(), V(37.2, 9.6)]),
    walk: (a, b) => routeOn(a, b, isOpen()),
    get open() { return st.open; },
  };

  // ---------------- state
  function setOwned(v) { if (st.owned === !!v) return; st.owned = !!v; buildKaikanSigns(); dress.setOwned(st.owned); }
  function setOpen(v) {
    st.open = !!v;
    yard.sand.visible = !st.open; yard.park.visible = st.open;
    kioskShut.visible = !st.open; dress.setOpen(st.open);
    folk.setOpen(st.open);
  }
  setOpen(open);

  // ---------------- per frame: lamps by the time of day, and only what you can see
  let lt = 0, bareN = 0, bareT = 0;
  const update = (dt, cam) => {
    const x = cam?.position.x ?? 0;
    deep.visible = x > 22;
    if ((lt -= dt) <= 0) {
      lt = 0.5;
      if (deep.visible && bareT < 20) { bareN += dressBare(taxi) + dressBare(dress.taxi2); if (bareN) bareT++; } // (the lazy taxis: dress them as they fill in)
      const night = t._lastSky?.night ?? 0, lampsK = t._lastSky?.lamps ?? night;
      // (the street lamps come on with the lane's, through dusk: src/game/Lighting.js lamps)
      const on = lampsK > 0.3 ? Math.min(1, (lampsK - 0.3) / 0.25) : 0;
      for (const L of lamps) L.intensity = 3.6 * on;
      for (const L of front.canopyLights) L.intensity = 2.6 * on; // (the canopy's tubes: from dusk, with the lamps)
      hall.intensity = 2.2 + 2.4 * night;
      tubeMat.color.setHex(0xeef4ff).multiplyScalar(1.5 + 0.8 * night); // (the tubes: lit all day, brighter against the dark)
      kioskL.intensity = st.open ? 0.9 + 1.6 * night : 0;
      kaikanL.intensity = st.owned ? 1.2 + 3.0 * night : 0;
    }
    if (deep.visible) folk.update(dt);
  };
  update(0, game.camera);
  return { root, view, deep, spots, area, anchors: S, update, setOwned, setOpen, state: st, obstacles: obs, colliders: cols, folk, lamps };
}

// ------------------------------------------------------------------ walking about the square
/** Waypoints from a to b that keep off the buildings, the kiosk and the barrier (the square's own little graph). */
export function routeOn(a, b, open = true) {
  const pts = [];
  const zone = (p) => (p.z > ST.STATION.z0 - 0.1 && p.x < ST.STATION.x1 ? 'hall' : p.z < ST.ROAD[0] - 0.1 ? (p.x < ST.KAIKAN.x0 ? 'yard' : 'south') : p.z > ST.ROAD[1] + 0.2 ? 'plaza' : 'road');
  const za = zone(a), zb = zone(b);
  const out = (z, p) => {
    if (z === 'hall') return [V(GATE.hall.x, Math.min(p.z, GATE.hall.z)), GATE.front.clone()];
    if (z === 'south') return [V(Math.max(ST.KAIKAN.x0 + 0.5, Math.min(ST.SIDE[1] - 0.5, p.x)), 4.6)];
    if (z === 'yard') return [V(Math.min(43.2, Math.max(37.5, p.x)), 4.8)];
    return [];
  };
  const A = out(za, a), Bp = out(zb, b).reverse();
  const from = A.length ? A[A.length - 1] : a, to = Bp.length ? Bp[0] : b;
  pts.push(...A);
  // across the road between the plaza / road and the Kaikan side: by the zebra (x ≈ 52) when it's open
  const south = (z) => z === 'south' || z === 'yard';
  if (south(za) !== south(zb)) {
    const cx = open ? 52.1 : Math.min(41.0, Math.max(37.6, (from.x + to.x) / 2));
    pts.push(V(cx, south(za) ? 5.4 : 14.0), V(cx, south(za) ? 14.0 : 5.4));
  } else if (!south(za) && (za === 'plaza' || zb === 'plaza' || za === 'hall' || zb === 'hall')) {
    // along the plaza: keep in front of the station (z ≈ 17.9) past the kiosk and the clock
    const lo = Math.min(from.x, to.x), hi = Math.max(from.x, to.x);
    if (hi > ST.KIOSK.x0 - 0.6 && lo < ST.KIOSK.x1 + 0.6) { pts.push(V(from.x, 17.9)); pts.push(V(to.x, 17.9)); }
  }
  pts.push(...Bp, b.clone ? b.clone().setY(0) : V(b.x, b.z));
  return pts;
}

/** The square's own people: the kiosk lady behind her counter, and a few people coming and going between the station,
 *  the shops at the end of the road, the bus stop and the Kaikan (only once the road is open). */
function makeFolk(game, parent, S, st) {
  const list = [];
  const LOOKS = [['salaryman', 3], ['office_lady', 5], ['grandma', 7], ['schoolgirl', 11], ['grandpa', 13], ['mom', 17]];
  let built = false, lady = null;
  const build = () => {
    if (built) return;
    built = true;
    lady = new Npc(game, parent, { id: 'stn_kiosk_lady', name: 'Kiosk lady', look: 'grandma', seed: 29, base: '_clasp' });
    lady.place(V(46.2, 16.2), Math.PI);
    lady.noBase = false;
    LOOKS.forEach(([look, seed], i) => {
      const n = new Npc(game, parent, { id: 'stn_walker' + i, name: '', look, seed: seed + 40, speed: rnd(1.0, 1.25) });
      n.setPresent(false);
      n.walkerT = 1 + i * 2.6;
      list.push(n);
    });
  };
  const dests = () => [S.busStop.clone().add(V(-0.6, 0.3)), V(63.2, 8.0), V(63.2, 21.7), V(53.0, 3.1), V(46.2, 14.7), V(54.15, 18.55), V(62.0, -9.2)];
  const begin = (n) => {
    const from = Math.random() < 0.6 ? GATE.inside.clone() : pick([V(63.3, 8.0), V(63.3, 21.7), V(62.0, -9.2)]);
    const to = from.z > 25 ? pick(dests()) : GATE.inside.clone();
    n.place(from, Math.PI);
    n.setPresent(true);
    n.walk(routeOn(from, to, true), { then: () => { n.restT = rnd(3, 9); n.leg = (n.leg || 0) + 1; n.dest = to; } });
    n.leg = 0; n.dest = null; n.restT = 0;
  };
  const update = (dt) => {
    if (!built || !st.open) return;
    lady?.update(dt);
    for (const n of list) {
      if (!n.present) { if ((n.walkerT -= dt) <= 0) begin(n); continue; }
      if (n.walking) { n.update(dt); continue; }
      n.update(dt);
      if (n.dest && (n.restT -= dt) <= 0) {
        // there: into the station or a shop (gone), or back to the station from the bus stop / the kiosk
        const gone = n.dest.z > 25 || n.dest.x > 62.5 || n.dest.z < -8;
        if (gone || n.leg > 1) { n.setPresent(false); n.walkerT = rnd(6, 16); n.dest = null; continue; }
        const to = GATE.inside.clone(); n.dest = null;
        n.walk(routeOn(n.pos.clone(), to, true), { then: () => { n.restT = 0.2; n.leg = 9; n.dest = to; } });
      }
    }
  };
  return {
    list, get lady() { return lady; },
    setOpen(open) { if (open) build(); if (lady) lady.setPresent(open); for (const n of list) if (!open) n.setPresent(false); },
    update,
  };
}
