// The small things in your room (Room 102, src/room/build.js) as physics props: mugs, the cup noodles, the phone, the
// zabuton, the fan, the bin, the shoes and sandals, the manga stack, the daruma... (src/game/PropPhysics.js: push them,
// knock them over, pick them up, throw them). The room had no physics: this gives it a floor (the genkan a step down),
// its four walls and each piece of furniture as a static box (its bounds), and moves the loose things into one
// instancer per kind ('room:<id>', culled with the town's props, src/world/propCull.js), where PropPhysics finds them.
// The named pieces the room drives itself (the plush, the desk lamp, the TV, the fridge...) stay where they are.
import * as THREE from 'three';
import { Game } from '../game/Game.js';
import { loosePropId, heavyPropId } from '../game/PropPhysics.js';
import { ROOM } from '../room/build.js';

const _b = new THREE.Box3(), _v = new THREE.Vector3(), _c = new THREE.Vector3(), _ray = new THREE.Raycaster(), DOWN = new THREE.Vector3(0, -1, 0);

function setup(game, room) {
  const G = room.group, town = game.garage?.town, ph = game.physics;
  if (!G || !town?.cull || !ph) return;
  G.updateMatrixWorld(true);
  const O = G.position, { x0, x1, z0, z1, H } = ROOM, dy = ROOM.door.y, gx = -0.8, gz = 1.38; // (the genkan: build.js gk)
  const box = (xa, xb, ya, yb, za, zb, material = 'wood') => ph.addBox({
    center: new THREE.Vector3(O.x + (xa + xb) / 2, (ya + yb) / 2, O.z + (za + zb) / 2),
    half: new THREE.Vector3((xb - xa) / 2, (yb - ya) / 2, (zb - za) / 2), material, tag: 'room',
  });
  // the floor: tatami and the kitchen strip at 0, the genkan's concrete a step down; the walls (a hand's width thick)
  box(x0, x1, -0.2, 0, z0, gz);
  box(gx, x1, -0.2, 0, gz, z1);
  box(x0, gx, -0.3, dy, gz, z1, 'stone');
  box(gx - 0.02, gx, dy, 0, gz, z1); // (the step's riser)
  box(x0 - 0.1, x0, -0.3, H, z0 - 0.1, z1 + 0.1); box(x1, x1 + 0.1, -0.3, H, z0 - 0.1, z1 + 0.1);
  box(x0, x1, -0.3, H, z0 - 0.1, z0); box(x0, x1, -0.3, H, z1, z1 + 0.1);
  // the named pieces stay where the room put them; the furniture among them (desk, bookshelf, table, sofa, kitchen...)
  // is still a box and a surface for the things on it, but not the plush or the desk lamp the room drives
  const P = room.R?.props || {}, named = new Set(Object.values(P)), driven = new Set([P.plush, P.deskLamp]);
  const loose = new Map(), fixed = [];
  for (const m of [...G.children]) {
    if (!m.isMesh || !m.name?.startsWith('prop:') || driven.has(m)) continue;
    const id = m.name.slice(5);
    _b.setFromObject(m);
    if (_b.isEmpty()) continue;
    if (named.has(m)) { if (_b.getSize(_v).y > 0.04 && _b.min.y < 1.9) fixed.push([m, _b.clone()]); continue; }
    const s = _b.getSize(_v), mx = Math.max(s.x, s.y, s.z), vol = s.x * s.y * s.z;
    const small = heavyPropId(id) ? mx < 2.2 : mx <= 0.8 && vol <= 0.14;
    if (loosePropId(id) && small) { if (!loose.has(id)) loose.set(id, []); loose.get(id).push(m); }
    else if (s.y > 0.04 && _b.min.y < 1.9) fixed.push([m, _b.clone()]); // (not the clock or the aircon up on the wall)
  }
  // the furniture: its bounds a little below its top as a box (a kicked thing stops at it; one on a lower shelf sits sunk
  // in it and stays put), and its own surface for PropPhysics' support probe (a mug on the table rests on the real top)
  const pp = game.props, I16 = new THREE.Matrix4().toArray(new Float32Array(16));
  for (const [m, b] of fixed) {
    // its top is what a ray straight down through the middle meets (the counter under the tap, the sofa's seat, a
    // shelf's top board), then a little lower; a piece under 10 cm (the shogi board, slippers) is only a surface
    b.getCenter(_c);
    _ray.set(_c.setY(b.max.y + 0.01), DOWN); _ray.far = b.max.y - b.min.y + 0.02;
    const hit = _ray.intersectObject(m, false)[0];
    if (hit && hit.point.y > b.min.y + 0.1 * (b.max.y - b.min.y)) b.max.y = Math.min(b.max.y, hit.point.y);
    const h = b.max.y - b.min.y;
    if (h > 0.1) b.max.y -= Math.min(0.04, h * 0.3);
    if (h >= 0.1) { b.getCenter(_c); b.getSize(_v).multiplyScalar(0.5); ph.addBox({ center: _c.clone(), half: _v.clone(), material: 'wood', tag: 'room' }); }
    if (pp?.statics) { _b.setFromObject(m); pp.statics.push({ im: m, base: I16, aabbs: new Float32Array([_b.min.x, _b.min.y, _b.min.z, _b.max.x, _b.max.y, _b.max.z]) }); }
  }
  // the instancer sits in the room's group (it hides with the room) but undoes the group's offset, so its instance
  // matrices are world ones like the town's: the culler (src/world/propCull.js) tests them against the camera as they are
  const unG = G.matrixWorld.clone().invert();
  for (const [id, list] of loose) {
    const im = new THREE.InstancedMesh(list[0].geometry, list[0].material, list.length);
    list.forEach((m, i) => { im.setMatrixAt(i, m.matrixWorld); G.remove(m); });
    im.castShadow = false; im.receiveShadow = true;
    im.name = 'room:' + id;
    im.matrixAutoUpdate = false;
    im.matrix.copy(unG);
    G.add(im);
    im.updateMatrixWorld(true);
    im.computeBoundingSphere();
    town.cull.add(im);
  }
  game.events?.emit?.('roomLoose', { n: [...loose.values()].reduce((a, l) => a + l.length, 0), fixed: fixed.length });
}

export function install(game) {
  let done = false;
  Game.updaters.push((g) => {
    if (done) return;
    const room = g.places?.room;
    if (!room?.group || !g.garage?.town?.cull) return;
    done = true;
    setup(g, room);
  });
}
