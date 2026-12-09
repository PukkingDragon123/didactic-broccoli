// The station forecourt's dressing (src/world/Station.js calls it once): what makes the square read as a small Shōwa
// commuter station's front rather than an empty car park.
//   the station front: three ticket machines under the fare chart, the station clock over the canopy, travel posters
//     in aluminium frames (real photographs: the lane's baked print sheet), 改札口 over the wickets inside
//   the kiosk: the day's papers on the stepped rack, magazines clipped to both flanks (covers built from real photos,
//     titles in pixel type), an ice-cream chest beside it, a delivery scooter
//   the phone box (stn_phonebox, glazed here, its phone on the shelf and its lit band), the taxi rank sign and the
//     second taxi in the queue, the bus stop's timetable, planters along the kerb, bikes overflowing the shed
//   the shophouse row: fascias with the shops' names, air-con units on the balconies
//   the GACHA KAIKAN: see-through display windows with gacha machine banks behind the glass, posters in the windows
//     (the shop's promo posters once it's yours), the floor guide in the lobby
// Everything is static and mostly in `deep` (drawn only near the east end); the Kaikan's window dressing follows its
// state (setOwned).
//   dressStation(game, { view, deep, S, st, nightGlow, obstacle }) -> { setOwned(v), glass }
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lpModel, LpInstances } from '../kit/place.js';
import { archSlot } from './archModels.js';
import { parkedCar } from './carModels.js';
import { printRegionTexture, printImage, printRegions, whenPrint, printKeys } from '../gfx/printAtlas.js';
import { hdMap } from '../gfx/hdtex.js';
import * as SG from './stationSigns.js';
import { fareMachine } from './stationFront.js';

const PI = Math.PI;

// ------------------------------------------------------------------ the kiosk's papers and magazines
// one canvas: 12 magazine covers (64 x 86 px) along the top, 6 folded newspapers (112 x 76 px) below
const MAGS = [
  ['週刊ドン', '#c8302a', 'lane:travel:0'], ['TRAIN FAN', '#2a5aa8', 'lane:travel:1'], ['KAIJU', '#1a1a1a', 'promo:kaiju'],
  ['少年ダッシュ', '#e8a020', 'lane:event:0'], ['TV WEEK', '#2f7a54', 'lane:zoo:0'], ['NEKO', '#d86a8a', 'lane:lost:cat0'],
  ['旅と宿', '#7a2a1e', 'lane:travel:2'], ['GOLF', '#3a6a3a', 'lane:print:0'], ['女性ライフ', '#c85a8a', 'promo:sakura'],
  ['AUTO', '#1a2a4a', 'lane:print:1'], ['釣り日和', '#2a6a8a', 'lane:travel:3'], ['SUMMER', '#d8402a', 'lane:kakigori:0'],
];
const PAPERS = [['杜王新聞', 'lane:festival:0'], ['日刊スポーツ杜王', 'lane:event:1'], ['夕刊ミナト', 'lane:zoo:1'], ['杜王新聞', 'lane:print:2'],
  ['経済タイムズ', 'lane:travel:1'], ['スポーツ報知星', 'lane:festival:1']];
const MW = 64, MH = 86, NW = 112, NH = 76, AW = 768, AH = 168;
function sheetOf(key) { return key.startsWith('promo:') ? 'promo' : 'lane'; }
/** The photo part of a baked poster (its upper middle) into (x, y, w, h). */
function photo(g, key, x, y, w, h) {
  const name = sheetOf(key), img = printImage(name), r = printRegions(name)[key];
  if (!img || !r) { g.fillStyle = '#8a8478'; g.fillRect(x, y, w, h); return; }
  const sw = r[2] * 0.8, sh = Math.min(r[3] * 0.5, sw * h / w);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(img, r[0] + r[2] * 0.1, r[1] + r[3] * 0.06, sw, sh, x, y, w, h);
  g.imageSmoothingEnabled = false;
}
function goodsCanvas() {
  const c = document.createElement('canvas'); c.width = AW; c.height = AH;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 4;
  const draw = () => {
    const g = c.getContext('2d');
    g.clearRect(0, 0, AW, AH);
    MAGS.forEach(([title, col, key], i) => {
      const x = i * MW;
      g.fillStyle = '#f2ece0'; g.fillRect(x, 0, MW, MH);
      photo(g, key, x + 2, 17, MW - 4, MH - 30);
      g.fillStyle = col; g.fillRect(x, 0, MW, 16); g.fillRect(x, MH - 12, MW, 12);
      SG.drawSignText(g, title, x + MW / 2, 3, { col: '#ffffff', align: 'center', max: MW - 4 });
      SG.drawSignText(g, '¥' + (220 + (i * 37) % 260), x + MW - 4, MH - 11, { col: '#ffe8b0', align: 'right' });
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + MW - 1, 0, 1, MH);
    });
    PAPERS.forEach(([title, key], i) => {
      const x = i * NW, y = MH + 6;
      g.fillStyle = '#e8e2d2'; g.fillRect(x, y, NW - 2, NH);
      SG.drawSignText(g, title, x + 4, y + 4, { col: i % 3 === 1 ? '#c8302a' : '#1a1a1a', max: NW - 8 });
      g.fillStyle = '#1a1a1a'; g.fillRect(x + 3, y + 19, NW - 8, 1);
      photo(g, key, x + 4, y + 23, 50, 38);
      // the columns of small type, at the scale of the print: rows of grey dashes
      g.fillStyle = '#8a8680';
      for (let row = 0; row < 12; row++) for (let col = 0; col < 2; col++) {
        const yy = y + 23 + row * 4, xx = x + 58 + col * 25;
        if (row % 5 !== 4) g.fillRect(xx, yy, 21 - ((row * 7 + col * 3) % 6), 2);
      }
      for (let row = 0; row < 3; row++) g.fillRect(x + 4, y + 64 + row * 4, NW - 10 - row * 9, 2);
      g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x, y + NH / 2, NW - 2, 1); // (the fold)
    });
    tex.needsUpdate = true;
  };
  draw();
  Promise.all(['lane', 'promo'].map((n) => whenPrint(n).catch(() => null))).then(draw);
  return tex;
}
/** A quad of the goods atlas (region in px), centred at its local origin, facing +z. */
function goodsQuad(w, h, [x, y, rw, rh]) {
  const q = new THREE.PlaneGeometry(w, h), uv = q.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * rw) / AW, 1 - (y + (1 - uv.getY(i)) * rh) / AH);
  return q;
}

export function dressStation(game, { view, deep, S, st, nightGlow, obstacle }) {
  const t = game.garage.town, m = t.m;
  const add = (o, parent = deep) => { parent.add(o); return o; };
  const lp = (id, x, y, z, ry = 0, o = {}, parent = deep) => add(lpModel(id, x, y, z, { ry, cast: false, ...o }), parent);
  const place = (mesh, x, y, z, ry, parent = deep) => { mesh.position.set(x, y, z); mesh.rotation.y = ry; mesh.updateMatrix(); mesh.matrixAutoUpdate = false; parent.add(mesh); return mesh; };
  const glass = new THREE.MeshStandardMaterial({ name: 'stn_glass', color: 0xa8bcc4, transparent: true, opacity: 0.2, roughness: 0.06, metalness: 0.3, depthWrite: false, side: THREE.DoubleSide });
  const frameMat = new THREE.MeshStandardMaterial({ name: 'stn_poster_frame', color: 0xb8bcc0, roughness: 0.45, metalness: 0.5, map: hdMap('steel') });
  const shopGoods = []; // (the kiosk's papers, magazines and drinks: put away while its shutter is down)
  const pane = (w, h, x, y, z, ry = 0, parent = deep) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glass); p.renderOrder = 2; p.userData.noRim = true; p.name = 'stn_pane'; return place(p, x, y + h / 2, z, ry, parent); };

  // ---------------- the station front
  for (const x of [42.07, 42.77, 43.47]) fareMachine(lp('ticket_machine', x, 0, 18.715, PI));
  obstacle(41.72, 43.82, 18.44, 19.0);
  { const c = lp('clock_wall', 39.8, 3.3, 18.952, PI, {}, view); c.scale.setScalar(1.9); }
  // travel posters in aluminium frames (each a real-photo print from the lane's sheet)
  const posterKeys = printKeys('lane', 'lane:travel:').concat(printKeys('lane', 'lane:event:'));
  [[37.47, 1.32], [48.0, 1.32], [50.47, 1.32]].forEach(([x, y], i) => {
    const key = posterKeys[(i * 2 + 1) % posterKeys.length], w = 0.46, h = w * 338 / 239;
    const fr = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, h + 0.05, 0.02), frameMat); fr.name = 'stn_poster_frame';
    place(fr, x, y + h / 2, 18.99, 0, view);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ name: 'stn_poster', map: printRegionTexture('lane', key), roughness: 0.85 }));
    p.userData.noRim = true; place(p, x, y + h / 2, 18.978, PI, view);
  });
  place(SG.kaisatsuSign({ nightGlow }), 41.3, 2.6, 21.45, PI, view); // (over the wickets' entry: src/world/stationFront.js)
  for (const dx of [-0.7, 0.7]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.33, 5), frameMat); r.name = 'stn_hanger'; place(r, 41.3 + dx, 2.935, 21.45, 0, view); } // (its hangers from the ceiling)

  // ---------------- the kiosk: papers on the stepped rack, magazines on the flanks, the ice-cream chest, a scooter
  {
    const K = { x0: 45.0, x1: 47.4, z0: 15.2, z1: 16.8 }, parts = [];
    const put = (geo, x, y, z, rx, ry) => { const e = new THREE.Euler(rx, ry, 0, 'YXZ'); geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(e).setPosition(x, y, z)); parts.push(geo); };
    // the papers lie on the three steps (leaning back), four across each
    for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) {
      const i = (k * 4 + j * 3) % PAPERS.length;
      put(goodsQuad(0.42, 0.285, [i * NW, MH + 6, NW - 2, NH]), 45.5 + j * 0.47, 0.33 + k * 0.22 + 0.06, K.z0 - 0.4 + k * 0.12, -1.05, PI);
    }
    // magazines clipped to the rails on both flanks: three rows of three each side
    for (const [x, ry] of [[K.x0 - 0.05, -PI / 2], [K.x1 + 0.05, PI / 2]]) {
      for (let r = 0; r < 3; r++) for (let j = 0; j < 3; j++) {
        const i = (r * 3 + j + (ry > 0 ? 5 : 0)) % MAGS.length;
        put(goodsQuad(0.2, 0.27, [i * MW, 0, MW, MH]), x, 0.5 + r * 0.4 + 0.14, K.z0 + 0.35 + j * 0.45, 0.06, ry);
      }
    }
    const mat = new THREE.MeshStandardMaterial({ name: 'stn_kiosk_goods', map: goodsCanvas(), roughness: 0.8, side: THREE.DoubleSide });
    const goods = new THREE.Mesh(mergeGeometries(parts), mat);
    goods.name = 'stn_kiosk_goods'; goods.userData.noRim = true; add(goods); shopGoods.push(goods);
    lp('mk_ice_freezer', 44.32, 0, 16.0, PI / 2);
    place(SG.freezerLabel(), 43.925, 0.56, 16.0, -PI / 2); place(SG.freezerLabel(true), 44.32, 0.56, 15.411, PI); // (its tin plates)
    obstacle(43.9, 44.75, 15.4, 16.6);
    shopGoods.push(lp('drink_cans_own', 46.95, 1.0, 15.38, PI));
    const sc = t.single('scooter', 48.35, 0, 15.95, 0.06, {}, deep); if (sc) obstacle(47.95, 48.75, 15.0, 16.9);
  }

  // ---------------- the phone box: glazed, its phone on the shelf, the lit band on two faces
  {
    archSlot('stn_phonebox', deep, { cast: false });
    const X = 56.4, Z = 18.95, W = 0.9, D = 0.9;
    pane(W - 0.05, 1.83, X, 0.12, Z - D / 2, PI); // (the door)
    pane(D - 0.05, 1.83, X - W / 2, 0.12, Z, -PI / 2); pane(D - 0.05, 1.83, X + W / 2, 0.12, Z, PI / 2);
    pane(W - 0.05, 1.0, X, 0.97, Z + D / 2, 0);
    lp('payphone_red', X, 1.0, Z + 0.27, PI);
    place(SG.phoneSign({ nightGlow }), X, 2.2, Z - D / 2 - 0.056, PI);
    place(SG.phoneSign({ nightGlow }), X - W / 2 - 0.056, 2.2, Z, -PI / 2);
    obstacle(X - 0.5, X + 0.5, Z - 0.5, Z + 0.5);
  }

  // ---------------- the taxi rank: its sign on a pole at the kerb, the second car in the queue
  let taxi2 = null;
  {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.1, 8), frameMat); pole.name = 'stn_taxi_pole';
    place(pole, 53.95, 1.05, 13.62, 0);
    place(SG.taxiSign({ nightGlow }), 53.95, 2.3, 13.62 - 0.012, PI); place(SG.taxiSign({ nightGlow }), 53.95, 2.3, 13.62 + 0.012, 0);
    obstacle(53.85, 54.05, 13.52, 13.72);
    taxi2 = parkedCar('taxi_sedan', deep, { x: 60.6, z: 12.42, ry: -PI / 2, plate: { town: '杜王', cls: '500', kana: 'あ', num: '31-07', bg: '#1d5a35', ink: '#f2f0e6', rim: '#0f3a20', hi: '#3a7a52' }, cast: false });
    obstacle(58.3, 62.9, 11.57, 13.27);
  }
  // the bus stop's timetable on its pole, planters along the kerb
  place(SG.busTimetable(), S.busStop.x, 1.32, S.busStop.z + 0.035, 0);
  // hydrangeas in wooden planter boxes along the kerb (squeezed in, standing on the box's floor)
  for (const x of [39.6, 45.55, 46.85]) {
    lp('planter_box', x, 0, 13.88, 0); lp('flower_bed', x, 0.064, 13.88, x > 46 ? PI : 0, { size: [0.84, 0.72, 0.36], fit: 'stretch' });
    obstacle(x - 0.47, x + 0.47, 13.66, 14.1);
  }
  // bikes overflowing the shed onto the square
  {
    const bk = new LpInstances();
    [[57.55, 0.06], [58.25, -0.04], [58.95, 0.1], [61.55, -0.08], [62.25, 0.05]].forEach(([x, ry], i) => bk.add(i === 3 ? 'bicycle_old' : 'mamachari', x, 0, 18.55, { ry: i === 3 ? PI / 2 + ry : ry }));
    bk.build(deep, { cast: false });
    obstacle(57.2, 59.3, 17.6, 19.5); obstacle(61.2, 62.6, 17.6, 19.5);
  }

  // ---------------- the shophouse row: names on the shuttered shops, air-con units on the balconies
  place(SG.shopFascia(8.0, '山田酒店', 'YAMADA SAKE', 'rice ・ sake ・ soy sauce', { bg: '#e6dcc4', band: '#2a4a7a', seed: 162 }), 63.865, 3.15, -4.0, -PI / 2, view);
  place(SG.shopFascia(6.6, 'クリーニング', 'SUNNY CLEANERS', 'shirts back the same day', { bg: '#dfe8ec', band: '#2a7a8a', ink: '#1a2a34', seed: 163 }), 63.865, 3.15, 27.5, -PI / 2, view);
  for (const z of [0.2, 5.4, 8.6, 21.0, 26.4]) lp('ac_unit', 63.78, 3.87, z, -PI / 2, {}, view); // (in the gaps between the windows)

  // ---------------- the Kaikan: glass in the display windows, gacha banks behind it, posters, the floor guide
  const kaikan = new THREE.Group(); kaikan.name = 'kaikan-windows'; view.add(kaikan);
  for (const [a, b] of [[44.6, 50.2], [53.8, 59.4]]) pane(b - a, 2.5, (a + b) / 2, 0.5, 2.275, 0, kaikan); // (in front of the papers taped inside)
  const banks = new LpInstances(), cols = ['red', 'blue', 'yellow', 'green', 'pink', 'black'];
  let n = 0;
  for (const a of [44.6, 53.8]) for (let k = 0; k < 5; k++) banks.add('route_' + cols[n++ % cols.length], a + 0.55 + k * 1.1, 0.53, 1.3, { ry: 0 });
  banks.build(kaikan, { cast: false });
  const kaikanDyn = new THREE.Group(); kaikanDyn.name = 'kaikan-window-papers'; kaikan.add(kaikanDyn);
  function setOwned(owned) {
    for (const c of kaikanDyn.children.slice()) { kaikanDyn.remove(c); c.dispose?.(); }
    // owned: the shop's own promo posters inside the glass; for sale: nothing more than the agent's papers (Station.js)
    if (owned) {
      ['promo:space', 'promo:kaiju', 'promo:secret'].forEach((key, i) => {
        const w = 0.44, h = w * 412 / 291;
        const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ name: 'kaikan_promo', map: printRegionTexture('promo', key), roughness: 0.85 }));
        p.userData.noRim = true; p.dispose = () => { p.material.map.dispose(); p.material.dispose(); p.geometry.dispose(); };
        place(p, [47.25, 54.25, 56.65][i], 1.45, 2.24, 0, kaikanDyn);
      });
    }
    place(SG.floorGuide({ owned }), 53.345, 1.43, 2.1, -PI / 2, kaikanDyn);
  }
  setOwned(!!st.owned);
  const setOpen = (open) => { for (const o of shopGoods) o.visible = !!open; };
  return { setOwned, setOpen, glass, taxi2 };
}
