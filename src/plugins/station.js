// The station square past the east underpass, and the roadworks that keep it shut at first (owner: "a construction
// crew you can pay or do a quest to unlock the mall and a new part of the map"). Builds the square (src/world/Station.js)
// and the site (src/world/Roadworks.js), then wires them into the game:
//   - the mall waits on the road: growth.blocks.mall says why ("The road to the station is still dug up") until the
//     works are done; the GACHA KAIKAN's front door on the square is the mall's way in (src/growth/mall/Mall.js);
//   - an encounter area of its own (game.areas.station) and four encounters there;
//   - passers-by in and out of the lane's east end through the station (game.pedGates.east): out of the ticket hall,
//     round the corner of the far portal, and (once it's open) from the side street and the shops at the end of the road;
//   - two working drink machines by the bicycle shed; the crew's two hand tools (the drawing tube, the flag).
// Saved: game.state.roadworks (Roadworks.js).
// Debug: dbg.station.go(where, { wait }) / .ready() / .time(h) / .spots; dbg.roadworks.quest(step) / .pay() / .open() /
//   .state() / .crew() / .truck() / .chat(id)
import * as THREE from 'three';
import { Game } from '../game/Game.js';
import { ensureState } from '../game/stateExt.js';
import { TOOLS } from '../data/tools.js';
import { buildStation, GATE, routeOn } from '../world/Station.js';
import { buildRoadworks, QUEST } from '../world/Roadworks.js';
import { ST, inStationArea } from '../world/stationLayout.js';

const V = (x, z) => new THREE.Vector3(x, 0, z);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

Object.assign(TOOLS, {
  rw_tube: { name: 'Drawing Tube', icon: 'map', prop: 'lp_rw_tube', desc: 'Okubo Construction\'s plans for the water main. Take it back to Okubo.', hand: 0.5, pose: 'long' },
  rw_flag: { name: 'Red Flag', icon: 'flag', prop: 'lp_rw_flag', desc: 'Hold the button to raise it: the pipe truck backs up while it can see it.', hand: 0.45, pose: 'long' },
});

export function install(game) {
  const g = game;
  if (!g.garage?.town) return;
  const st = ensureState(g, 'roadworks', { v: 1, open: false, paid: false, paidDay: 0, paidAmt: 0, haggle: 0, met: false, regular: false, regularLine: 0, regularDay: -1, kentaGift: '' });
  // game.growth is built two late steps after the plugins (src/plugins/growth.js), so read its save here
  const owned = !!(g.growth?.has?.('mall') ?? g.state?.growth?.done?.mall);
  if (owned) st.open = true;
  const station = buildStation(g, { owned, open: !!st.open });
  if (!station) return;
  const rw = buildRoadworks(g, station);
  g.station = station; g.roadworks = rw;
  const P = g.player, S = station.anchors;

  // ---------------------------------------------------------------- the mall waits on the road
  const syncMall = () => {
    const has = !!g.growth?.has('mall');
    station.setOwned(has);
    if (has && !rw.isOpen) rw.open('owned');
  };
  g.events.on('growth', (e) => { if (e?.id === 'mall') syncMall(); });
  // growth installs twice deferred (src/plugins/growth.js); hook in after it
  const hookGrowth = () => {
    if (!g.growth) return;
    (g.growth.blocks ||= {}).mall = () => rw?.blocks() || null;
    syncMall();
  };
  if (g.growth) hookGrowth(); else Game.late.push(() => { Game.late.push(hookGrowth); });

  // ---------------------------------------------------------------- two working drink machines by the bicycle shed
  const vend = g.places?.vending;
  if (vend?.build && S.vending) {
    const defs = [
      { id: 'stn1', menu: 'coffee', name: 'Coffee & Tea', jp: 'コーヒー・お茶' },
      { id: 'stn2', menu: 'soda', name: 'Soda & Sports', jp: 'ジュース' },
    ];
    S.vending.forEach((p, i) => {
      if (vend.list.some((m) => m.id === defs[i].id)) return;
      vend.build({ ...defs[i], x: p.x, z: p.z, rot: Math.PI });
      const m = vend.list[vend.list.length - 1];
      if (m?.root) station.deep.attach(m.root); // (drawn only near the east end, like the rest of the square's things)
    });
  }

  // ---------------------------------------------------------------- the encounter area
  const open = () => !!rw?.isOpen;
  const SP = station.spots;
  g.areas ||= {};
  g.areas.station = {
    id: 'station', name: 'the station square',
    contains: (p) => inStationArea(p) && (open() || p.x < ST.BARRIER - 0.2),
    walkable: (p) => station.area.walkable(p),
    spots: SP,
    get spawn() { return open() ? [GATE.inside.clone(), V(63.3, 8.0), V(63.3, 21.7), V(62.0, -9.2)] : [GATE.inside.clone(), V(38.6, 15.6)]; },
    get exits() { return open() ? [GATE.inside.clone(), V(63.3, 8.0), V(63.3, 21.7), V(62.0, -9.2), V(37.2, 9.6)] : [GATE.inside.clone(), V(37.2, 9.6)]; },
    walk: (a, b) => routeOn(a, b, open()),
  };
  (g.pendingEncounters ||= []).push(...ENCOUNTERS);
  if (g.encounters?.add) for (const d of ENCOUNTERS) { try { g.encounters.add(d); } catch { /* */ } }

  // ---------------------------------------------------------------- passers-by in and out at the east end
  const cam = g.camera, _p = new THREE.Vector3();
  const onScreen = (v) => { _p.set(v.x, 1.2, v.z).project(cam); return _p.z < 1 && Math.abs(_p.x) < 1.1 && Math.abs(_p.y) < 1.1; };
  // from the lane or the tunnel you only see the square through the far mouth (x 36, z 6.6 - 12.6)
  const visible = (v) => {
    const pl = P.pos;
    if (pl.x < 35.5 && v.x > pl.x + 0.5) { const zAt = pl.z + (v.z - pl.z) * ((36 - pl.x) / (v.x - pl.x)); if (zAt < 6.3 || zAt > 12.9) return false; }
    return onScreen(v);
  };
  const CORNER = V(38.6, 15.6); // round the far portal's north abutment, on the plaza
  const starts = () => (open() ? [GATE.inside, V(63.3, 8.0), V(63.3, 21.7), V(62.0, -9.2)] : [GATE.inside]);
  const viaTo = (from, laneZ) => {
    if (from === GATE.inside) return [GATE.inside.clone(), GATE.hall.clone(), GATE.front.clone(), V(37.6, laneZ)];
    return [from.clone(), ...routeOn(from.clone(), V(37.6, laneZ), open())];
  };
  g.pedGates ||= {};
  g.pedGates.east = {
    in(laneZ) {
      if (g.places?.where) return null;
      const pl = P.pos;
      if (pl.x < 30 && !visible(CORNER)) return [CORNER.clone(), V(37.6, laneZ)];
      const ok = starts().filter((s) => Math.hypot(s.x - pl.x, s.z - pl.z) > 12 && !visible(s));
      if (ok.length) return viaTo(pick(ok), laneZ);
      if (!visible(CORNER)) return [CORNER.clone(), V(37.6, laneZ)];
      return null;
    },
    out(laneZ) {
      if (g.places?.where) return null;
      const pl = P.pos, head = V(37.6, laneZ);
      if (pl.x < 30 && !visible(CORNER)) return [head, CORNER.clone()];
      const far = starts().slice().sort((a, b) => Math.hypot(b.x - pl.x, b.z - pl.z) - Math.hypot(a.x - pl.x, a.z - pl.z));
      const to = far.find((s) => Math.hypot(s.x - pl.x, s.z - pl.z) > 6) || far[0];
      return [head, ...viaTo(to, laneZ).reverse().slice(1)]; // (removed at the end of it: into the hall, a shop, round the corner)
    },
  };

  // ---------------------------------------------------------------- every frame
  let firstVisit = false;
  // up the lane, the whole square (and what stands above the embankment) is drawn only while it is in view: off
  // screen it would still cost its shadow and probe passes
  const SQUARE = new THREE.Box3(new THREE.Vector3(35.4, -2, -14), new THREE.Vector3(67, 24, 29));
  const _fr = new THREE.Frustum(), _pm = new THREE.Matrix4();
  const inView = () => {
    if (cam.position.x > 30) return true;
    cam.updateMatrixWorld();
    _fr.setFromProjectionMatrix(_pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    return _fr.intersectsBox(SQUARE);
  };
  Game.updaters.push((game, dt) => {
    const inPlace = !!g.places?.where;
    station.root.visible = !inPlace && inView();
    if (inPlace) return;
    station.update(dt, g.camera);
    rw?.update(dt);
    if (!firstVisit && rw?.isOpen && P.pos.x > 44.5) {
      firstVisit = true;
      if (!st.visited) { st.visited = true; setTimeout(() => g.monologue?.say(pick(['So that\'s what the station looks like without a trench in front of it.', 'The Kaikan. Four floors, and nobody in them.']), { force: true }), 700); }
    }
  });

  // ---------------------------------------------------------------- debug (window.dbg.station / dbg.roadworks)
  // [x, z, the way you face (0: +z, π/2: +x)]
  const PLACES = {
    tunnel: [36.6, 9.6, Math.PI / 2], barrier: [42.6, 9.3, Math.PI / 2 + 0.08], pit: [43.15, 8.4, Math.PI / 2 + 0.25], yard: [41.6, 8.2, Math.PI - 0.25],
    wide: [41.4, 14.2, 2.45], plaza: [42.5, 16.4, Math.PI / 2 + 0.3], gate: [40.2, 15.2, -0.15], kaikan: [54.5, 10.9, Math.PI + 0.3], door: [52.0, 4.6, Math.PI],
    end: [62.0, 11.0, -Math.PI / 2], shed: [55.0, 15.0, 0.3], truck: [14.5, 9.4, Math.PI / 2], tube: [-14.55, 13.25, -0.56], lane: [24.0, 9.6, Math.PI / 2],
  };
  const slotsLoading = () => {
    let n = 0;
    station.root.traverse((o) => { if (o.name?.startsWith?.('slot:') && (!o.children.length || o.children.every((c) => c.isMesh && c.visible === false))) n++; });
    return n;
  };
  const api = {
    station, rw,
    go(where = 'wide', o = {}) {
      const p = PLACES[where] || where;
      P.pos.set(p[0], 0, p[1]); P.vel?.set(0, 0, 0);
      P.yaw = o.yaw ?? (p[2] !== undefined ? p[2] + Math.PI : P.yaw); P.pitch = o.pitch ?? -0.06;
      g.camera.position.set(p[0], P.eye ?? 1.6, p[1]);
      station.update(0, g.camera);
      return o.wait ? api.ready().then(() => where) : where;
    },
    /** Resolves once the square's lazy models are in (or after 20 s). */
    ready(timeout = 20) {
      const t0 = performance.now();
      return new Promise((res) => { const tick = () => (slotsLoading() === 0 || performance.now() - t0 > timeout * 1000 ? res(slotsLoading()) : setTimeout(tick, 200)); tick(); });
    },
    loading: () => slotsLoading(),
    time(h, day) { g.clock?.set(day ?? g.clock.day, h); g.lighting?.refresh?.(); g.lighting?.update?.(0, g.time); return g.clock?.format?.(); },
    spots: PLACES,
  };
  const qs = () => g.sideQuests;
  const road = {
    state: () => JSON.parse(JSON.stringify(st)),
    open: (why = 'debug') => rw.open(why),
    pay: () => { rw.pay(); return rw.state.paid; },
    /** Jump the crew's quest to a step (0..3); 4 = done (the pack-up cutscene). */
    quest(step = 0) {
      const q = qs();
      if (!q) return null;
      if (!q.isActive(QUEST) && !q.isDone(QUEST)) q.start(QUEST, { quiet: true });
      if (step >= 4) { if (q.isActive(QUEST)) q.complete(QUEST); return 'done'; }
      if (q.isActive(QUEST) && step !== q.stepIndex(QUEST)) q.advance(QUEST, step);
      return q.stepIndex(QUEST);
    },
    phase: () => rw.phase(),
    crew: () => rw.crew.map((c) => ({ id: c.id, present: c.n.present, x: +c.n.pos.x.toFixed(2), z: +c.n.pos.z.toFixed(2), y: +c.n.pos.y.toFixed(2), gest: c.gest, where: c.where, phase: c.phase })),
    truck: () => ({ state: rw.truck.state, x: rw.truck.x }),
    spawnTruck: () => { rw.spawnTruck(); return rw.truck.state; },
    /** Walk the truck in for the test (you, flag up, behind it). */
    flagTruck: (on = true) => { rw.truck.auto = on; return rw.truck.state; },
    takeTube: () => rw.takeTube(),
    chat: (id = 'rw_okubo') => rw.chat(id),
    callOver: (id = 'rw_okubo') => rw.callOver(id),
    barrier: () => rw.barrierStop(),
    packUp: () => rw.packUp(),
  };
  g.stationDebug = api; g.roadworksDebug = road;
  let tries = 0;
  const attach = () => {
    if (g.debug) { g.debug.station = api; g.debug.roadworks = road; }
    if (typeof window !== 'undefined' && window.dbg) { window.dbg.station = api; window.dbg.roadworks = road; return; }
    if (++tries < 400) setTimeout(attach, 500);
  };
  attach();
}

// ------------------------------------------------------------------ station square encounters (src/life/encounters)
const ENCOUNTERS = [
  {
    id: 'stn_missed_train', area: 'station', weight: 3, cooldown: 60,
    info: { who: 'A salaryman who just missed his train', when: 'Mornings and evenings at the station', choices: ['Ten minutes, I think.', 'No idea, sorry.'], result: 'gossip' },
    when: (g, E) => (E.hour >= 7 && E.hour < 10) || (E.hour >= 17 && E.hour < 21),
    run: async (E) => {
      const p = await E.person({ preset: 'salaryman', at: 'gate' });
      if (!p) return;
      p.gesture('sigh');
      if (!(await p.approach({ dist: 1.5, call: 'Excuse me.' }))) { await p.leave(); return; }
      const i = await E.hail(p, 'Do you know when the next one into town is? I saw the doors close from the stairs.', ['Ten minutes, I think.', 'No idea, sorry.'], { time: 9 });
      if (i === 0) {
        await p.say('Ten minutes. Fine. That\'s a coffee.', { gesture: 'scratch' });
        await p.say('Is that gacha place on the lane still going? My son keeps asking.');
        E.me('It is. Down the underpass, on the left.');
        E.rep(1, 'told a commuter about the shop');
        E.outcome('told him about the shop');
        await p.walkTo('vending');
        await E.wait(2.5);
      } else { await p.say('Right. Thanks anyway.'); E.outcome(i < 0 ? 'ignored' : 'no idea'); }
      await p.leave();
    },
  },
  {
    id: 'stn_tourist_way', area: 'station', weight: 3, cooldown: 72,
    info: { who: 'A tourist with a printed map, looking for capsule toys', when: 'Daytime, once the road is open', choices: ['Follow me.', 'Through the underpass, on the left.', 'Never heard of it.'], result: 'a customer for the shop' },
    when: (g, E) => !E.night && !!g.roadworks?.isOpen,
    run: async (E) => {
      const p = await E.person({ preset: 'tourist', at: 'lineMap' });
      if (!p) return;
      p.gesture('think');
      if (!(await p.approach({ dist: 1.6, call: 'Sorry! Excuse me!' }))) { await p.leave(); return; }
      const i = await E.hail(p, 'We\'re looking for a capsule toy shop. A blog said it\'s in an old garage near the station? This map is from 1988.', ['Follow me.', 'Through the underpass, on the left.', 'Never heard of it.'], { time: 11 });
      if (i === 0) {
        await p.say('Really? You work there? Lucky!', { gesture: 'cheer' });
        const ok = await p.lead(E.spot('tunnel'), { callBack: 'Wait for us!' });
        if (ok) { await p.say('Oh, it\'s just through here. Thank you!'); p.toShop(); E.rep(1, 'walked tourists to the shop'); E.outcome('led them to the shop'); return; }
        E.outcome('lost them on the way');
      } else if (i === 1) {
        await p.say('Underpass, on the left. Got it. Thank you!', { gesture: 'bow' });
        p.toShop(); E.outcome('gave directions');
        return;
      } else await p.say(i < 0 ? 'Hello? ...Oh.' : 'Oh. Maybe it closed.', { expr: 'sad' });
      E.outcome(i < 0 ? 'ignored' : 'sent them away');
      await p.leave();
    },
  },
  {
    id: 'stn_last_train', area: 'station', weight: 2, cooldown: 96,
    info: { who: 'A man who missed the last train, on the bus stop bench', when: 'Late at night', choices: ['Buy him a coffee. (¥120)', 'The taxis come back at one.', 'Good luck.'], result: '-¥120, +1 reputation' },
    when: (g, E) => E.hour >= 23 || E.hour < 1,
    run: async (E) => {
      const p = await E.person({ preset: 'salaryman', arch: 'tipsy', at: 'busStop' });
      if (!p) return;
      if (!(await p.approach({ dist: 1.6 }))) { await p.leave(); return; }
      const i = await E.hail(p, 'Last train went at 11:52. I was at 11:53. The taxis have all gone home too.', ['Buy him a coffee. (¥120)', 'The taxis come back at one.', 'Good luck.'], { time: 10 });
      if (i === 0 && E.pay(120)) {
        p.can('vd_aulait');
        await p.say('Hot. That\'s... that\'s kind of you. Really.', { gesture: 'bow' });
        E.rep(1, 'bought a stranded man a coffee'); E.outcome('bought him a coffee');
      } else if (i === 1) { await p.say('One o\'clock. I can do one o\'clock.'); E.outcome('told him about the taxis'); }
      else { await p.say(i < 0 ? '...' : 'Thanks. I\'ll need it.'); E.outcome(i < 0 ? 'ignored' : 'wished him luck'); }
      await p.leave();
    },
  },
  {
    id: 'stn_works_grumble', area: 'station', weight: 3, cooldown: 48,
    info: { who: 'A grandma who wants to get to the station', when: 'While the road is dug up', choices: ['They say three weeks.', 'I\'m working on it.'], result: 'gossip' },
    when: (g, E) => !E.night && !g.roadworks?.isOpen,
    run: async (E) => {
      const p = await E.person({ preset: 'grandma', at: 'tunnel' });
      if (!p) return;
      if (!(await p.approach({ dist: 1.6, call: 'You there.' }))) { await p.leave(); return; }
      const i = await E.hail(p, 'They\'ve fenced off the whole road. I have to go round by the footbridge to get my prescription. Do you know how long?', ['They say three weeks.', 'I\'m working on it.'], { time: 10 });
      if (i === 0) await p.say('Three weeks! They said that in April.');
      else if (i === 1) await p.say('You? Well. Somebody ought to.', { gesture: 'yep' });
      E.outcome(i < 0 ? 'ignored' : i === 0 ? 'three weeks' : 'working on it');
      await p.leave();
    },
  },
];
