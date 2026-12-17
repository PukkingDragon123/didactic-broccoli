// The station's front, ticket hall and the stairs up to the platform in the HD surface set (src/gfx/hdtex.js, 256 px/m,
// photo-based), laid as thin skins just proud of the lowpix arch model's own faces (art/lowpix/world_arch/_src/
// station.py, whose atlas is 72 px/m): calm plaster render, the mosaic skirt, a painted board canopy soffit with its
// fittings, blinds behind the windows, a tiled dado in the hall. Behind the hall's back opening: real
// stairs (tiled treads with steel nosings, handrails, a lit sloping ceiling) up to a landing that turns towards the
// platform. The automatic wickets (stn_gates, a converted CC BY model) and the staffed booth's glass and band; the
// station's own fare machines and benches restyled in clean enamel, painted steel and moulded plastic.
//   buildStationFront(game, { view, deep, nightGlow }) -> { gates, canopyLights }
//   fareMachine(slot)   a ticket_machine slot as the station's fare machine (enamel body, its lit button panel)
//   stationBench(slot)  a bench_station slot with moulded seats on a painted steel frame
import * as THREE from 'three';
import { hdMap } from '../gfx/hdtex.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lpModel } from '../kit/place.js';
import * as SG from './stationSigns.js';
import { propGeometry, hasProp } from './props.js';
import { propMap } from './garageMess.js';

const PI = Math.PI;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const PX = V3(1, 0, 0), NX = V3(-1, 0, 0), PY = V3(0, 1, 0), PZ = V3(0, 0, 1), NZ = V3(0, 0, -1);

/** Quads in world space with UVs in metres along their own axes (u = p.U + du, v = p.V), merged per material. */
class Skin {
  constructor() { this.by = new Map(); }
  q(mat, o, U, V, w, h, du = 0) {
    let b = this.by.get(mat);
    if (!b) this.by.set(mat, b = { p: [], n: [], uv: [], i: [] });
    const N = new THREE.Vector3().crossVectors(U, V), base = b.p.length / 3;
    for (const [a, c] of [[0, 0], [w, 0], [w, h], [0, h]]) {
      const x = o.x + U.x * a + V.x * c, y = o.y + U.y * a + V.y * c, z = o.z + U.z * a + V.z * c;
      b.p.push(x, y, z); b.n.push(N.x, N.y, N.z);
      b.uv.push(x * U.x + y * U.y + z * U.z + du, x * V.x + y * V.y + z * V.z);
    }
    b.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  /** a face across x at depth z, facing -z (d < 0) or +z */
  fz(m, x0, x1, y0, y1, z, d, du) { if (d < 0) this.q(m, V3(x1, y0, z), NX, PY, x1 - x0, y1 - y0, du); else this.q(m, V3(x0, y0, z), PX, PY, x1 - x0, y1 - y0, du); }
  /** a face across z at x, facing +x (d > 0) or -x */
  fx(m, z0, z1, y0, y1, x, d, du) { if (d > 0) this.q(m, V3(x, y0, z1), NZ, PY, z1 - z0, y1 - y0, du); else this.q(m, V3(x, y0, z0), PZ, PY, z1 - z0, y1 - y0, du); }
  /** a level face at y, facing down (d < 0) or up */
  fy(m, x0, x1, z0, z1, y, d) { if (d < 0) this.q(m, V3(x0, y, z0), PX, PZ, x1 - x0, z1 - z0); else this.q(m, V3(x0, y, z1), PX, NZ, x1 - x0, z1 - z0); }
  /** a box's faces, less those in skip ('b'ottom 't'op 'n'(-z) 's'(+z) 'w'(-x) 'e'(+x)) */
  box(m, x0, x1, y0, y1, z0, z1, skip = '') {
    if (!skip.includes('b')) this.fy(m, x0, x1, z0, z1, y0, -1);
    if (!skip.includes('t')) this.fy(m, x0, x1, z0, z1, y1, 1);
    if (!skip.includes('n')) this.fz(m, x0, x1, y0, y1, z0, -1);
    if (!skip.includes('s')) this.fz(m, x0, x1, y0, y1, z1, 1);
    if (!skip.includes('w')) this.fx(m, z0, z1, y0, y1, x0, -1);
    if (!skip.includes('e')) this.fx(m, z0, z1, y0, y1, x1, 1);
  }
  build(parent, name) {
    for (const [mat, b] of this.by) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      geo.setIndex(b.i); geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, mat);
      m.name = name + ':' + mat.name; m.receiveShadow = true; m.castShadow = false;
      m.matrixAutoUpdate = false; m.updateMatrix();
      if (mat.transparent) m.renderOrder = 1;
      parent.add(m);
    }
  }
}

const mat = (name, key, color, o = {}) => new THREE.MeshStandardMaterial({ name: 'stn_' + name, map: hdMap(key), color, roughness: 0.88, ...o });
/** a skin over the model's own face: drawn in front of it (polygon offset) */
const over = (m) => { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -4; return m; };

/** The station's fluorescent tubes (lit day and night; Station.js brightens them after dark): emissive only, the hall's
 *  own lights carry their light. litTubes(fitting, y, gap, len) hangs a fitting's two tubes in its own frame (along x). */
export const tubeMat = new THREE.MeshBasicMaterial({ name: 'stn_tube', color: new THREE.Color(0xeef4ff).multiplyScalar(1.8) });
export function litTubes(s, y, gap, len) {
  if (!hasProp('gk_tube')) return s;
  tubeMat.map ||= propMap('gk_tube');
  for (const dz of [-gap, gap]) {
    const m = new THREE.Mesh(propGeometry('gk_tube'), tubeMat);
    m.scale.x = len / 1.236; m.position.set(0, y, dz); m.name = 'stn_tube';
    s.add(m);
  }
  return s;
}

export function buildStationFront(game, { view, deep, nightGlow }) {
  const M = {
    render: over(mat('render', 'shikkui', 0xeee4cf)),
    skirt: over(mat('skirt', 'tileSkirt', 0xffffff, { roughness: 0.6 })),
    kerb: over(mat('kerb', 'concreteHD', 0xc8c4bc)),
    trim: over(mat('trim', 'concreteHD', 0xdcd8d0)),
    soffit: over(mat('soffit', 'houseWall', 0xf2eee4)),
    fascia: over(mat('fascia', 'sf_detail_paint', 0xece4d0, { roughness: 0.7 })),
    band: over(mat('band', 'steelGreen', 0xffffff, { roughness: 0.6 })),
    ceil: over(mat('ceil', 'mallCeil', 0xf4f0e6)),
    floor: over(mat('floor', 'genkanTile', 0xe0dcd4, { roughness: 0.7 })),
    dado: over(mat('dado', 'tile', 0xcfe0d6, { roughness: 0.5 })),
    wall: over(mat('wall', 'shikkui', 0xf2ece0)),
    blind: over(mat('blind', 'curtain', 0xf4f2ea, { roughness: 0.9 })),
    sheen: over(new THREE.MeshStandardMaterial({ name: 'stn_window_glass', color: 0xa8bcc4, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.4, depthWrite: false })),
    tread: mat('tread', 'genkanTile', 0xd8d4cc, { roughness: 0.7 }),
    riser: mat('riser', 'concreteHD', 0xc4c0b8),
    nosing: mat('nosing', 'steel', 0x9a9c9e, { roughness: 0.45, metalness: 0.5 }),
    stairWall: mat('stair_wall', 'shikkui', 0xf2ece0),
    stairCeil: mat('stair_ceil', 'mallCeil', 0xf4f0e6),
    roof: mat('stair_roof', 'concreteHD', 0xa8a49c),
    rail: mat('rail', 'steel', 0xb8bcc0, { roughness: 0.4, metalness: 0.6 }),
  };
  const S = new Skin(), SH = new Skin(); // (the front is drawn from afar; the hall and the stairs only close to)

  // ---------------- the front (faces -z at 19.0): render above the tiled skirt, round the openings
  const ZF = 18.997, TOP = 3.92;
  [[36.95, 38.0, 1.2], [38.0, 41.6, 2.75], [41.6, 44.15, 1.2], [44.15, 47.65, 2.5], [47.65, 48.35, 1.2], [48.35, 50.05, 2.3],
    [50.05, 50.88, 1.2], [50.88, 51.92, 2.17], [51.92, 53.0, 1.2]].forEach(([a, b, y0]) => S.fz(M.render, a, b, y0, TOP, ZF, -1));
  for (const [a, b] of [[36.95, 38.0], [41.6, 50.95], [51.85, 53.0]]) {
    S.fz(M.skirt, a, b, 0.12, 1.17, 18.957, -1);
    S.fz(M.kerb, a, b, 0, 0.12, 18.937, -1);
  }
  // the cornice, the parapet and its coping
  S.fz(M.trim, 36.8, 53.15, 3.92, 4.0, 18.807, -1); S.fy(M.trim, 36.8, 53.15, 18.81, 19.0, 3.917, -1);
  S.fz(M.render, 36.83, 53.12, 4.0, 4.63, 18.857, -1); S.fz(M.trim, 36.83, 53.12, 4.63, 4.75, 18.857, -1);
  S.fy(M.trim, 36.83, 53.12, 18.86, 19.1, 4.753, 1);
  S.fx(M.render, 18.86, 19.1, 4.0, 4.75, 36.827, -1); S.fx(M.render, 18.86, 19.1, 4.0, 4.75, 53.123, 1);
  // the east flank (seen from the square past the shed)
  S.fx(M.render, 19.0, 26.0, 0, 4.0, 53.003, 1);
  // the waiting room's and the ticket window's glass: pale blinds drawn behind it, the glass's sheen in front
  for (const [a, b, y1] of [[44.2, 47.6, 2.45], [48.4, 50.0, 2.25]]) { S.fz(M.blind, a, b, 1.17, y1, 18.972, -1); S.fz(M.sheen, a, b, 1.17, y1, 18.969, -1); }
  // the canopy: a boarded soffit, its ends, the fascia (cream, the line's green stripe)
  S.fy(M.soffit, 37.2, 52.95, 16.92, 19.0, 2.947, -1);
  S.fx(M.render, 16.9, 19.0, 2.95, 3.15, 37.197, -1); S.fx(M.render, 16.9, 19.0, 2.95, 3.15, 52.953, 1);
  S.fz(M.fascia, 37.18, 52.97, 2.88, 3.07, 16.837, -1); S.fz(M.band, 37.18, 52.97, 3.07, 3.13, 16.837, -1); S.fz(M.fascia, 37.18, 52.97, 3.13, 3.2, 16.837, -1);
  S.fy(M.fascia, 37.18, 52.97, 16.84, 16.92, 2.877, -1);
  S.fx(M.fascia, 16.84, 16.92, 2.88, 3.2, 37.177, -1); S.fx(M.fascia, 16.84, 16.92, 2.88, 3.2, 52.973, 1);

  // ---------------- the hall: terrazzo-grey tiled floor, a tiled dado, plaster above, the panelled ceiling
  const HX0 = 37.25, HX1 = 46.9, HZ0 = 19.3, HZ1 = 25.7, HC = 3.1, DADO = 1.15;
  SH.fy(M.floor, HX0, HX1, HZ0, HZ1, 0.032, 1); SH.fy(M.floor, 38.0, 41.6, 18.4, HZ0, 0.032, 1); SH.fy(M.floor, 38.3, 41.5, HZ1, 26.3, 0.032, 1);
  SH.fy(M.ceil, HX0, HX1, HZ0, HZ1, HC - 0.003, -1);
  SH.fy(M.render, 38.0, 41.6, 19.0, HZ0, 2.747, -1);
  SH.fx(M.render, 19.0, HZ0, 0.03, 2.75, 38.003, 1); SH.fx(M.render, 19.0, HZ0, 0.03, 2.75, 41.597, -1);
  const wall = (f, a, b, y0, y1, at, d) => { // a wall stretch: dado below DADO, plaster above
    if (y0 < DADO) f(M.dado, a, b, y0, Math.min(DADO, y1), at, d);
    if (y1 > DADO) f(M.wall, a, b, Math.max(DADO, y0), y1, at, d);
  };
  const wz = (a, b, y0, y1, z, d) => wall(SH.fz.bind(SH), a, b, y0, y1, z, d);
  const wx = (a, b, y0, y1, x, d) => wall(SH.fx.bind(SH), a, b, y0, y1, x, d);
  wx(HZ0, HZ1, 0.03, HC, HX0 + 0.003, 1); // the west wall (the hall's fare machines stand on it)
  wz(HX0, 38.0, 0.03, HC, HZ0 + 0.003, 1); wz(41.6, HX1, 0.03, HC, HZ0 + 0.003, 1); wz(38.0, 41.6, 2.75, HC, HZ0 + 0.003, 1); // the front, inside
  wz(HX0, 38.3, 0.03, HC, HZ1 - 0.003, -1); wz(41.5, HX1, 0.03, HC, HZ1 - 0.003, -1); wz(38.3, 41.5, 2.6, HC, HZ1 - 0.003, -1); // the back
  // the ticket office partition, round its two windows
  for (const [a, b, cut] of [[HZ0, 19.95, 0], [19.95, 20.95, 1], [20.95, 21.35, 0], [21.35, 22.35, 1], [22.35, HZ1, 0]]) {
    if (cut) { wx(a, b, 0.03, 0.89, HX1 - 0.003, -1); wx(a, b, 1.8, HC, HX1 - 0.003, -1); } else wx(a, b, 0.03, HC, HX1 - 0.003, -1);
  }
  // the opening up to the stairs: its jambs and head
  wx(HZ1, 26.0, 0.03, 2.6, 38.303, 1); wx(HZ1, 26.0, 0.03, 2.6, 41.497, -1); SH.fy(M.wall, 38.3, 41.5, HZ1, 26.0, 2.597, -1);

  // ---------------- the stairs: 14 risers of 17 cm, 30 cm treads, from z 26.3 to the landing at 30.2, then a turn west
  const SX0 = 38.3, SX1 = 41.5, Z0 = 26.3, R = 0.17, T = 0.3, N = 14, Y0 = 0.03;
  const ZL = Z0 + (N - 1) * T, YL = Y0 + N * R, ZB = 31.4, CL = 4.98; // landing front edge, its level, the back wall, its ceiling
  for (let i = 1; i <= N; i++) {
    const z = Z0 + (i - 1) * T, y = Y0 + i * R, z1 = i < N ? z + T : ZB;
    SH.fz(M.riser, SX0, SX1, y - R, y, z, -1);
    SH.fy(M.tread, SX0, SX1, z, z1, y, 1);
    SH.box(M.nosing, SX0, SX1, y - 0.03, y + 0.004, z - 0.006, z + 0.045, 'bs');
  }
  // the walls (boxes: plastered both sides), the opening west off the landing, the corridor's end
  const sw = (x0, x1, y0, y1, z0, z1, skip) => { SH.box(M.stairWall, x0, x1, y0, y1, z0, z1, skip); };
  const CZ0 = 30.3, CZ1 = ZB, CY = 4.4, CX = 36.9; // the corridor towards the platform
  sw(38.1, SX0, 0, 5.3, 26.0, CZ0, 'b'); sw(38.1, SX0, CY, 5.3, CZ0, CZ1, ''); sw(38.1, SX0, 0, YL, CZ0, CZ1, 'bt');
  sw(SX1, 41.7, 0, 5.3, 26.0, ZB + 0.2, 'b');
  sw(CX - 0.2, 41.7, 0, 5.3, ZB, ZB + 0.2, 'b'); // the back wall (the landing's, the corridor's)
  sw(CX - 0.2, 38.1, YL, 5.3, CZ0 - 0.2, CZ0, 'b'); sw(CX - 0.2, CX, YL, 5.3, CZ0, ZB, 'b');
  SH.fy(M.tread, CX, SX0, CZ0, ZB, YL, 1); SH.fy(M.stairCeil, CX, SX0, CZ0, ZB, CY, -1);
  SH.fy(M.roof, CX - 0.2, 41.7, 26.0, ZB + 0.2, 5.3, 1);
  // the ceiling: up the flight's slope from the opening's head, level over the landing
  {
    const L = Math.hypot(ZL - 26.0, CL - 2.6), Vs = V3(0, (CL - 2.6) / L, (ZL - 26.0) / L);
    SH.q(M.stairCeil, V3(SX0, 2.6, 26.0), PX, Vs, SX1 - SX0, L);
    SH.fy(M.stairCeil, SX0, SX1, ZL, ZB, CL, -1);
  }
  S.build(view, 'stn_front'); SH.build(deep, 'stn_hall');

  // handrails on both walls (steel tube on brackets), up the flight and along the landing
  {
    const parts = [], tube = (a, b, r = 0.022) => {
      const d = new THREE.Vector3().subVectors(b, a), g = new THREE.CylinderGeometry(r, r, d.length(), 8, 1);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(PY, d.clone().normalize())).setPosition(a.clone().add(b).multiplyScalar(0.5)));
      parts.push(g);
    };
    const H = 0.85, yAt = (z) => (z <= Z0 ? Y0 : z >= ZL ? YL : Y0 + ((z - Z0) / (ZL - Z0)) * (YL - Y0 - R) + R);
    for (const [x, xw, z1] of [[SX0 + 0.07, SX0 + 0.003, CZ0 - 0.1], [SX1 - 0.07, SX1 - 0.003, ZB - 0.1]]) {
      const a = V3(x, yAt(26.1) + H, 26.1), b = V3(x, yAt(ZL) + H, ZL), c = V3(x, YL + H, z1);
      tube(a, b); if (z1 - ZL > 0.05) tube(b, c);
      for (const z of [26.4, 27.6, 28.8, 30.0, z1 - 0.1]) { const y = (z <= ZL ? yAt(z) : YL) + H; tube(V3(xw, y - 0.06, z), V3(x, y - 0.01, z), 0.01); }
    }
    const m = new THREE.Mesh(mergeGeometries(parts), M.rail); m.name = 'stn_handrail'; m.matrixAutoUpdate = false; m.updateMatrix(); deep.add(m);
  }

  // fittings: inverted-Fuji battens under the canopy, panel lights up the stairs and over the landing
  const lp = (id, x, y, z, ry = 0, parent = view) => { const s = lpModel(id, x, y, z, { ry, cast: false }); parent.add(s); return s; };
  // (their two tubes clipped under the batten, bare as on a station canopy, and a real light under each: the pavement,
  // the soffit and the people under it lit after dark; Station.js switches them with the street lamps)
  const canopyLights = [];
  for (const x of [39.8, 43.6, 47.4, 50.9]) {
    litTubes(lp('gk_fluoro', x, 2.95 - 0.2, 17.95, 0), -0.017, 0.062, 1.236);
    const L = new THREE.PointLight(0xeaf2ff, 0, 7.5, 2); L.position.set(x, 2.62, 17.95); view.add(L); canopyLights.push(L);
  }
  {
    const k = (CL - 2.6) / (ZL - 26.0), tilt = Math.atan(k);
    for (const z of [27.0, 29.0]) { const s = litTubes(lp('lamp_fluoro', 39.9, 2.6 + (z - 26.0) * k - 0.04, z, 0, deep), -0.015, 0.13, 0.84); s.rotation.x = -tilt; s.updateMatrix(); }
    litTubes(lp('lamp_fluoro', 39.9, CL - 0.036, 30.8, 0, deep), -0.015, 0.13, 0.84);
    litTubes(lp('lamp_fluoro', 37.6, CY - 0.036, 30.85, PI / 2, deep), -0.015, 0.13, 0.84);
  }
  // the sign at the head of the stairs, and the platform's way along the corridor
  const place = (m, x, y, z, ry, parent = deep) => { m.position.set(x, y, z); m.rotation.y = ry; m.updateMatrix(); m.matrixAutoUpdate = false; parent.add(m); return m; };
  place(SG.platformWay({ nightGlow }), 39.9, YL + 1.75, ZB - 0.012, PI);

  // ---------------- the wickets: four gate cabinets, three lanes (lane 1 on the people's route at x 39.8)
  const gates = restyle(lpModel('stn_gates', 41.3, 0.03, 22.7, { ry: PI, cast: false }), GATE_STYLE);
  deep.add(gates);
  // the staffed booth's glass (the model has its posts and rails) and its band's sign
  const glass = new THREE.MeshStandardMaterial({ name: 'stn_booth_glass', color: 0xa8bcc4, transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.3, depthWrite: false, side: THREE.DoubleSide });
  const pane = (w, h, x, y, z, ry) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glass); p.renderOrder = 2; p.userData.noRim = true; p.name = 'stn_booth_pane'; return place(p, x, y + h / 2, z, ry); };
  const BX0 = 37.3, BX1 = 38.8, BZ0 = 22.05, BZ1 = 23.35, GY0 = 1.04, GY1 = 2.16;
  pane(BZ1 - BZ0 - 0.06, GY1 - GY0, BX1 - 0.025, GY0, (BZ0 + BZ1) / 2, PI / 2);
  pane(BX1 - BX0 - 0.06, GY1 - GY0, (BX0 + BX1) / 2, GY0, BZ0 + 0.025, 0);
  pane(BX1 - BX0 - 0.06, GY1 - GY0, (BX0 + BX1) / 2, GY0, BZ1 - 0.025, 0);
  place(SG.boothSign({ nightGlow }), (BX0 + BX1) / 2, 2.38, BZ0 - 0.06 - 0.004, PI);
  return { gates, canopyLights };
}

// ------------------------------------------------------------------ restyling a converted model's faces
// Each triangle's colour is read back from the model's own atlas (an average over the triangle): saturated parts (lamps,
// labels, the red lever) keep their painted texels; the dark, mid and light parts get an HD surface with UVs in metres.
const PIX = new Map(), DONE = new Map();
function pixels(tex) {
  const im = tex?.image, w = im?.width, h = im?.height;
  if (!w || !h || typeof document === 'undefined') return null;
  let s = PIX.get(im);
  if (s) return s;
  try {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
    s = { w, h, d: g.getImageData(0, 0, w, h).data, flip: !!tex.flipY };
  } catch { s = null; }
  PIX.set(im, s);
  return s;
}
function texel(s, u, v) {
  u -= Math.floor(u); v -= Math.floor(v);
  const x = Math.min(s.w - 1, Math.floor(u * s.w)), y = Math.min(s.h - 1, Math.floor((s.flip ? 1 - v : v) * s.h)), i = (y * s.w + x) * 4;
  return [s.d[i] / 255, s.d[i + 1] / 255, s.d[i + 2] / 255];
}
const tone = ([r, g, b]) => {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = 0.299 * r + 0.587 * g + 0.114 * b, sat = mx > 0 ? (mx - mn) / mx : 0;
  if (sat > 0.42 && mx > 0.3) return 'keep';
  return l < 0.2 ? 'dark' : l > 0.55 ? 'light' : 'mid';
};
const BAR = [[1 / 3, 1 / 3], [0.6, 0.2], [0.2, 0.6], [0.2, 0.2], [0.45, 0.45], [0.1, 0.45], [0.45, 0.1]];
function restyleGeo(o, style) {
  if (Array.isArray(o.material)) return null;
  const px = pixels(o.material.map);
  if (!px && style.byColour !== false) return null;
  const src = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
  const pos = src.attributes.position, uv = src.attributes.uv, n = Math.floor(pos.count / 3);
  if (!uv) return null;
  const sc = new THREE.Vector3(); o.getWorldScale(sc);
  const keys = ['keep', ...Object.keys(style.mats)], cls = new Array(n), planes = new Map();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nn = new THREE.Vector3();
  for (let t = 0; t < n; t++) {
    a.fromBufferAttribute(pos, 3 * t); b.fromBufferAttribute(pos, 3 * t + 1); c.fromBufferAttribute(pos, 3 * t + 2);
    nn.subVectors(b, a).cross(c.clone().sub(a)).normalize();
    let col = null;
    if (px) {
      col = [0, 0, 0];
      for (const [p, q] of BAR) {
        const u = uv.getX(3 * t) * (1 - p - q) + uv.getX(3 * t + 1) * p + uv.getX(3 * t + 2) * q;
        const v = uv.getY(3 * t) * (1 - p - q) + uv.getY(3 * t + 1) * p + uv.getY(3 * t + 2) * q;
        const k = texel(px, u, v); col[0] += k[0] / BAR.length; col[1] += k[1] / BAR.length; col[2] += k[2] / BAR.length;
      }
    }
    const k = style.pick({ col, tone: col ? tone(col) : 'light', a, b, c, n: nn });
    cls[t] = keys.includes(k) ? k : 'keep';
    if (style.flat) { // (vote per plane: the class with the most area wins the whole face)
      const key = [nn.x, nn.y, nn.z, nn.dot(a) * 4].map((x) => Math.round(x * 20)).join(','), area = b.clone().sub(a).cross(c.clone().sub(a)).length();
      let f = planes.get(key); if (!f) planes.set(key, f = { tris: [], votes: {} });
      f.tris.push(t); f.votes[cls[t]] = (f.votes[cls[t]] || 0) + area;
    }
  }
  for (const f of planes.values()) { // (the painted bits, lamps and labels, stay as they are)
    const win = Object.entries(f.votes).filter(([k]) => k !== 'keep').sort((x, y) => y[1] - x[1])[0]?.[0];
    if (win) for (const t of f.tris) if (cls[t] !== 'keep') cls[t] = win;
  }
  // the triangles regrouped by class (one draw group each), every attribute carried over
  const order = [], groups = [];
  for (const k of keys) { const s0 = order.length; for (let t = 0; t < n; t++) if (cls[t] === k) order.push(t); if (order.length > s0) groups.push([s0 * 3, (order.length - s0) * 3, keys.indexOf(k)]); }
  const geo = new THREE.BufferGeometry();
  for (const [name, at] of Object.entries(src.attributes)) {
    const sz = at.itemSize, out = new Float32Array(order.length * 3 * sz);
    order.forEach((t, j) => { for (let v = 0; v < 3; v++) for (let e = 0; e < sz; e++) out[(j * 3 + v) * sz + e] = at.getComponent(3 * t + v, e); });
    geo.setAttribute(name, new THREE.BufferAttribute(out, sz, at.normalized));
  }
  // UVs in metres (box projection on each triangle's own axis) for the restyled ones
  const P = geo.attributes.position, U = geo.attributes.uv;
  order.forEach((t, j) => {
    if (cls[t] === 'keep') return;
    a.fromBufferAttribute(P, 3 * j); b.fromBufferAttribute(P, 3 * j + 1); c.fromBufferAttribute(P, 3 * j + 2);
    nn.subVectors(b, a).cross(c.clone().sub(a));
    const ax = Math.abs(nn.x), ay = Math.abs(nn.y), az = Math.abs(nn.z);
    const [i0, i1] = ax >= ay && ax >= az ? [2, 1] : ay >= az ? [0, 2] : [0, 1];
    for (let v = 0; v < 3; v++) U.setXY(3 * j + v, P.getComponent(3 * j + v, i0) * sc.getComponent(i0), P.getComponent(3 * j + v, i1) * sc.getComponent(i1));
  });
  for (const [s0, cnt, mi] of groups) geo.addGroup(s0, cnt, mi);
  geo.computeBoundingBox(); geo.computeBoundingSphere();
  style.made ||= Object.fromEntries(Object.entries(style.mats).map(([k, f]) => [k, f()]));
  return { geo, mats: keys.map((k) => (k === 'keep' ? o.material : style.made[k])) };
}
/** Restyle a model slot's meshes (now if it has loaded, else when it does); returns the slot. */
function restyle(slot, style) {
  const run = () => slot.traverse((o) => {
    if (!o.isMesh || o.userData.restyled) return;
    o.userData.restyled = true;
    const key = o.geometry.uuid + '|' + style.id;
    if (!DONE.has(key)) DONE.set(key, restyleGeo(o, style));
    const r = DONE.get(key);
    if (r) { o.geometry = r.geo; o.material = r.mats; }
  });
  run();
  slot.addEventListener('assetloaded', run);
  return slot;
}
const enamel = (name, color) => () => new THREE.MeshStandardMaterial({ name: 'stn_' + name, map: hdMap('sf_detail_paint'), color, roughness: 0.5, metalness: 0.05 });
const steel = (name, color) => () => new THREE.MeshStandardMaterial({ name: 'stn_' + name, map: hdMap('steel'), color, roughness: 0.42, metalness: 0.45 });

const GATE_STYLE = {
  id: 'gates',
  flat: true,
  mats: { light: enamel('gate_enamel', 0xe4dfd0), mid: steel('gate_steel', 0xc4c8cc), dark: enamel('gate_top', 0x34363a) },
  pick: ({ tone: t }) => t,
};
const MACHINE_STYLE = {
  id: 'fare_machine',
  mats: { light: enamel('machine_enamel', 0xe8dfc6), mid: steel('machine_steel', 0xc8ccd0), dark: enamel('machine_black', 0x2a2a2c) },
  pick: ({ tone: t }) => t,
};
/** The station's fare machine: the meal-ticket machine model in clean cream enamel and steel, its panel the fare buttons. */
export function fareMachine(slot) {
  restyle(slot, MACHINE_STYLE);
  const p = SG.farePanel();
  p.userData.restyled = true;
  p.position.set(0, 1.2, 0.191); p.updateMatrix(); p.matrixAutoUpdate = false;
  slot.add(p);
  return slot;
}
const BENCH_STYLE = {
  id: 'bench',
  byColour: false,
  mats: { seat: enamel('bench_seat', 0x5f8ea4), frame: steel('bench_frame', 0x8e9498) },
  // the moulded seat shells: the broad faces at seat height; everything else (legs, the back rail and its posts) is frame
  pick: ({ a, b, c }) => {
    const y = (a.y + b.y + c.y) / 3, hy = Math.max(a.y, b.y, c.y) - Math.min(a.y, b.y, c.y);
    const span = Math.max(Math.max(a.x, b.x, c.x) - Math.min(a.x, b.x, c.x), Math.max(a.z, b.z, c.z) - Math.min(a.z, b.z, c.z));
    return y > 0.3 && y < 0.6 && hy < 0.16 && span > 0.04 ? 'seat' : 'frame';
  },
};
/** The station's bench: moulded plastic seats (a faded blue) on a painted steel frame, both worn. */
export const stationBench = (slot) => restyle(slot, BENCH_STYLE);
