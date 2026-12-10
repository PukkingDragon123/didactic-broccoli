// The riverside past the west underpass (owner: "a riverside shrine, have more trees and nature"; "add a punk blocking
// the way to the other side of town"). Builds the place (src/world/River.js), puts its people on the Lane (Mr. Mizuno,
// Old Sasaki, Haruka: src/npc/riverside.js; Tetsu, the punk in the underpass: src/npc/punk.js) and wires up what you
// can do there:
//   - pray at the offering box: ¥5 (go-en), the bell, two bows, two claps, a bow. Once a day: a touch more luck with
//     special finishes;
//   - draw a fortune (omikuji): ¥100; the first of the day counts: a blessing (more passers-by, better finishes or
//     rarer pulls, for the day) or a curse (fewer passers-by) you can leave behind by tying it on the rack;
//   - hang an ema: ¥500, once a day; your wish stays on the rack (saved) and helps for three days.
// Also: the riverside as an encounter area (game.areas.river, three encounters of its own), passers-by in and out
// through the thickets at both ends of the levee path (game.pedGates.west), the player's footing on the bank (Player
// .groundAt) and the culling (the far part only while you're at the west end; the near part only while you could see
// it through the tunnel).
// Saved: game.state.river = { punk: {...} (src/npc/punk.js), prayDay, prayed, fortune: { day, id, tied }, draws,
//   ema: [{ day, wish, hook }], visits, visitDay }.
// Debug: dbg.river.go(where) / .pray() / .omikuji() / .ema(i) / .time(h); dbg.punk.quest(step) / .pay() / .here() / .state()
import * as THREE from 'three';
import { Game } from '../game/Game.js';
import { ensureState } from '../game/stateExt.js';
import { audio, SOUNDS } from '../core/audio.js';
import { formatYen } from '../core/util.js';
import { ROSTER } from '../npc/roster.js';
import { buildRiver, groundAt, R } from '../world/River.js';
import { RIVER_PEOPLE, setRiverNav, riverGround, joggerPass, riverPath, GATE_N, GATE_S, GAP_N, GAP_S } from '../npc/riverside.js';
import { TETSU, punkInstall, punkTick, punkState, payToll, GATE } from '../npc/punk.js';
import { lpModel } from '../kit/place.js';

// the riverside's people join the lane's cast (read when the Lane is built, in the people plugin's install)
for (const d of [TETSU, ...RIVER_PEOPLE]) if (!ROSTER.some((x) => x.id === d.id)) ROSTER.push(d);

const V = (x, z) => new THREE.Vector3(x, 0, z);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const sfx = (name, o) => { try { audio.play(name, o); } catch { /* audio not ready */ } };

// two sounds of its own (8-bit synth voices like the rest): the shrine bell shaken on its rope, two hand claps
if (!SOUNDS.suzu) SOUNDS.suzu = (a, t, o) => {
  a.burst(o, t, { dur: 0.35, vol: 0.06, type: 'bandpass', f: 900, q: 1.2 }); // the rope
  for (let i = 0; i < 9; i++) a.bell(o, t + 0.05 + i * 0.07 + Math.random() * 0.03, 1900 + Math.random() * 700, { dur: 0.6, vol: 0.035, partials: [1, 2.6, 4.9], decays: [1, 0.5, 0.3] });
};
if (!SOUNDS.clap) SOUNDS.clap = (a, t, o) => { for (const k of [0, 0.42]) { a.burst(o, t + k, { dur: 0.06, vol: 0.5, type: 'bandpass', f: 1300, q: 0.9 }); a.burst(o, t + k, { dur: 0.03, vol: 0.2, type: 'highpass', f: 3000 }); } };

// ------------------------------------------------------------------ fortunes, wishes
export const FORTUNES = {
  daikichi: { name: 'Great blessing', w: 10, rare: 0.03, foot: 0.1, today: 'More customers today, and a better shot at a rare pull',
    lines: ['Business: customers come of their own accord.', 'Wishes: granted, sooner than you think.', 'Lost things: close by. Look low.'] },
  chukichi: { name: 'Middle blessing', w: 20, finish: 0.04, today: 'Special finishes come up more often today',
    lines: ['Business: steady. Do not raise your prices.', 'Wishes: granted, with help from others.', 'Travel: good, to the west.'] },
  shokichi: { name: 'Small blessing', w: 20, foot: 0.05, today: 'A few more passers-by today',
    lines: ['Business: small gains. Keep the shop tidy.', 'Wishes: granted a little at a time.', 'Lost things: ask a neighbour.'] },
  kichi: { name: 'Blessing', w: 25, finish: 0.02, today: 'Special finishes a little more often today',
    lines: ['Business: good, if you are patient.', 'Wishes: granted, if you do not boast.', 'Waiting for someone: they will come.'] },
  suekichi: { name: 'Future blessing', w: 15, foot: 0.03, today: 'A few more passers-by today',
    lines: ['Business: slow now, better later.', 'Wishes: wait for the season to turn.', 'Lost things: turn up later.'] },
  kyo: { name: 'Curse', w: 10, foot: -0.06, today: 'Fewer passers-by today. Tie it on the rack to leave it behind',
    lines: ['Business: hold back today.', 'Wishes: not now.', 'Lost things: hard to find.'] },
};
const WISHES = [
  { id: 'busy', text: 'Let the shop be busy', foot: 0.04 },
  { id: 'secret', text: 'Let someone pull a secret', rare: 0.01 },
  { id: 'lane', text: 'Let everyone on the lane stay well', finish: 0.01 },
];
const HOOKS = []; // the ema rack's 30 hooks, rack-local [x, bar height]
for (const h of [1.02, 1.38]) for (let i = 0; i < 15; i++) HOOKS.push([-0.84 + i * 0.12, h]);
// other people's wishes (the same every game) and the hooks left for yours, middle first
const THEIRS = HOOKS.map((_, i) => i).filter((i) => (i * 37) % 7 < 4 && i % 15 !== 7);
const FREE = HOOKS.map((_, i) => i).filter((i) => !THEIRS.includes(i)).sort((a, b) => Math.abs((a % 15) - 7) - Math.abs((b % 15) - 7));

function drawFortune() {
  let r = Math.random() * Object.values(FORTUNES).reduce((s, f) => s + f.w, 0);
  for (const [id, f] of Object.entries(FORTUNES)) if ((r -= f.w) <= 0) return id;
  return 'kichi';
}

export function install(game) {
  const g = game;
  const st = ensureState(g, 'river', { punk: punkState(g), prayDay: -1, prayed: 0, fortune: null, draws: 0, ema: [], visits: 0, visitDay: -1 });
  const river = buildRiver(g);
  if (!river) return;
  g.river = river;
  const S = river.anchors, day = () => g.clock?.day ?? 1;
  setRiverNav(river.obstacles);
  punkInstall(g);

  // ---------------------------------------------------------------- footing and footsteps
  const P = g.player;
  P.groundAt = (x, z) => (g.places?.where || x > R.XK + 0.2 ? 0 : groundAt(x, z));
  const surf0 = P.surfaceAt;
  P.surfaceAt = (p) => {
    if (p.x > R.XP || g.places?.where) return surf0(p);
    if (p.x >= R.BX0 && p.x <= R.BX1 && Math.abs(p.z - R.BZ) < R.BW + 0.1) return 'wood';
    if (p.x > R.XDE && p.z > 5.9 && p.z < 13.3) return 'concrete';
    return 'grass';
  };

  // ---------------------------------------------------------------- the luck of the day (blessings, curses, wishes)
  const bonus = () => {
    const d = day(), b = { finish: 0, rare: 0, foot: 0 };
    if (st.prayDay === d) b.finish += 0.01;
    const f = st.fortune && st.fortune.day === d && !(st.fortune.id === 'kyo' && st.fortune.tied) ? FORTUNES[st.fortune.id] : null;
    if (f) { b.finish += f.finish || 0; b.rare += f.rare || 0; b.foot += f.foot || 0; }
    for (const e of st.ema) if (d >= e.day && d - e.day < 3) { const w = WISHES.find((x) => x.id === e.wish); if (w) { b.finish += w.finish || 0; b.rare += w.rare || 0; b.foot += w.foot || 0; } }
    return b;
  };
  const luck0 = g.luck.bind(g);
  g.luck = () => { const b = luck0(), m = bonus(); return { ...b, finish: b.finish + m.finish, rare: b.rare + m.rare }; };
  if (g.sim?.footfall) { const ff = g.sim.footfall.bind(g.sim); g.sim.footfall = () => ff() * (1 + bonus().foot); }

  // ---------------------------------------------------------------- the shrine's things you can use
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hits = new THREE.Group(); hits.name = 'river-hits'; river.deep.add(hits);
  const hitBox = (w, h, d, x, y, z, ry, handler) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hitMat);
    m.position.set(x, y + h / 2, z); m.rotation.y = ry; m.name = 'river-hit';
    hits.add(m);
    g.interaction.add(m, { reach: 2.3, noHighlight: true, ...handler });
    return m;
  };
  let busy = false;
  const free = () => !busy && !g.talk?.active && !g.cutscene?.active;
  const tween = (dur, update) => new Promise((res) => g.tweens.add({ dur, update, done: res, ease: (k) => k * k * (3 - 2 * k) }));
  const pause = (s) => new Promise((res) => g.tweens.wait(s, res));
  const say = (t) => g.monologue?.say(t, { force: true });

  /** Pray: the coin, the bell, two bows, two claps, the wish, one bow (your view bows with you). */
  async function pray() {
    if (!free()) return false;
    if (!g.spend(5)) return false;
    busy = true; P.frozen = true;
    const at = new THREE.Vector3(S.saisen.x, 0.7, S.saisen.z);
    const held = g.held?.item?.obj?.visible ? g.held.item.obj : null; // (both hands are busy: whatever you hold is put away a moment)
    if (held) held.visible = false;
    try {
      const p0 = P.pitch, y0 = P.yaw, face = Math.atan2(-(S.saisen.x - P.pos.x), -(S.saisen.z - P.pos.z));
      await tween(0.5, (k) => { P.yaw = y0 + Math.atan2(Math.sin(face - y0), Math.cos(face - y0)) * k; P.pitch = p0 + (-0.25 - p0) * k; });
      g.fp?.play('toss', 0.6); await pause(0.25); // (the coin flicked into the box)
      sfx('coinDrop', { pos: at, vol: 0.6 }); await pause(0.45);
      P.pitch = -0.25;
      await tween(0.35, (k) => { P.pitch = -0.25 + 0.55 * k; }); // (up at the bell)
      g.fp?.play('bell', 1.5); await pause(0.45); // (the rope: reach, grab, shake)
      sfx('suzu', { pos: at.clone().setY(2.4), vol: 0.7 }); await pause(1.1);
      for (let i = 0; i < 2; i++) { await tween(0.45, (k) => { P.pitch = 0.3 - 1.0 * k; }); await tween(0.45, (k) => { P.pitch = -0.7 + 0.7 * k; }); }
      // the hands: up together, two claps (on the sound's two beats), then joined for the wish and the last bow
      g.fp?.play('pray', 0.55 + 0.92 + 0.6 + 1.6 + 1.1 + 0.45, { c1: 0.55, c2: 0.97, down: 0.45 });
      await pause(0.55);
      sfx('clap', { pos: P.pos.clone().setY(1.2), vol: 0.8 }); await pause(0.92);
      await tween(0.6, (k) => { P.pitch = -0.15 * k; });
      await pause(1.6); // (the wish)
      await tween(0.5, (k) => { P.pitch = -0.15 - 0.6 * k; }); await tween(0.6, (k) => { P.pitch = -0.75 + 0.67 * k; });
      await pause(0.45);
      const first = st.prayDay !== day();
      st.prayDay = day(); st.prayed = (st.prayed || 0) + 1;
      say(first ? pick(['Keep the shop going. And Grandpa\'s knees.', 'A good week, please. That\'s all.', 'Let the machines stay full.']) : pick(['Twice in a day. Greedy.', 'Just checking they heard.']));
      if (first) g.news('You prayed at the riverside shrine', 'Special finishes a little more often today');
      g.events.emit('pray', { first });
      g.save?.();
    } finally { P.frozen = false; busy = false; if (held) held.visible = true; }
    return true;
  }
  /** Draw a fortune: shake the box, a stick, a slip. The first one of the day counts. */
  async function omikuji() {
    if (!free()) return false;
    const empty = g.omikujiHook?.blocked?.(); // (the slip box: src/plugins/shrinechores.js)
    if (empty) { if (typeof empty === 'string') say(empty); return false; } // (true: it took over, the refill)
    if (!g.spend(100)) return false;
    busy = true;
    try {
      const at = new THREE.Vector3(S.omikuji.x, 1.0, S.omikuji.z);
      g.events.emit('omikujiDraw', { at });
      sfx('omikujiShake', { pos: at }); await pause(0.7);
      sfx('omikujiDraw', { pos: at }); await pause(0.6);
      const id = drawFortune(), f = FORTUNES[id], first = !st.fortune || st.fortune.day !== day();
      const q = g.sideQuests, mika = q?.isActive('tetsu_mika') && q.stepIndex('tetsu_mika') === 0;
      st.draws = (st.draws || 0) + 1;
      if (first && !mika) st.fortune = { day: day(), id, tied: false };
      sfx(id === 'kyo' ? 'fortuneBad' : 'fortuneGood', { vol: 0.6 });
      g.news(`Fortune: ${f.name}`, mika ? 'For Mika' : first ? f.today : 'Only the first fortune of the day counts');
      await pause(0.4);
      say(pick(f.lines));
      const forMika = mika && id !== 'kyo';
      if (mika) setTimeout(() => say(forMika ? 'This one\'s for Mika. Folded, so it doesn\'t crease.' : 'A curse. I\'m not giving her that. Tie it up and try again.'), 2600);
      g.events.emit('omikuji', { fortune: id, first, forMika });
      g.save?.();
    } finally { busy = false; }
    return true;
  }
  /** Tie a bad fortune on the rack. */
  function tie() {
    const f = st.fortune;
    if (!f || f.day !== day() || f.id !== 'kyo' || f.tied) return false;
    f.tied = true;
    sfx('paper', { pos: new THREE.Vector3(S.musubi.x, 1.1, S.musubi.z), vol: 0.5 });
    say('There. It stays here.');
    g.news('You tied up your bad fortune', 'The curse stays at the shrine');
    g.save?.();
    return true;
  }
  /** Hang an ema with a wish: once a day, ¥500. */
  const emaGroup = new THREE.Group(); emaGroup.name = 'river-ema'; river.deep.add(emaGroup);
  // (hung by their cords over the bar: each plaque's back against the bar's front face, its middle at the bar)
  const hookPos = (i) => { const [xl, h] = HOOKS[i]; return { x: S.ema.x + 0.062, y: h - 0.076, z: S.ema.z - xl }; };
  const hangEma = (i, seed = i, mine = true) => {
    const p = hookPos(i), m = lpModel('mk_ema', p.x, p.y, p.z, { ry: Math.PI / 2 + ((seed * 7919) % 7 - 3) * 0.008, size: [0.146, 0.1525, 0.07], cast: false });
    m.userData.ema = mine ? 'mine' : 'theirs';
    emaGroup.add(m);
  };
  {
    // other people's wishes already up (the same every game), then yours
    const taken = new Set(st.ema.map((e) => e.hook));
    for (const i of THEIRS) if (!taken.has(i)) hangEma(i, i * 31, false);
    for (const e of st.ema) hangEma(e.hook, e.day);
  }
  async function ema(choice = null) {
    if (!free()) return false;
    if (st.ema.some((e) => e.day === day())) { say('One wish a day. Don\'t push it.'); return false; }
    busy = true;
    try {
      let i = choice;
      if (i === null) i = await g.talk.quick({ name: 'Ema', id: 'river_ema', anchor: emaHit, color: '#c8a070' }, WISHES.map((w) => w.text).concat('Never mind'), { time: 12, prompt: 'What do you write?' });
      if (i < 0 || i >= WISHES.length) return false;
      if (!g.spend(500)) return false;
      const used = new Set(st.ema.map((e) => e.hook));
      let hook = FREE.find((h) => !used.has(h));
      if (hook === undefined) { hook = st.ema.shift().hook; emaGroup.children.find((o) => o.userData.ema === 'mine')?.removeFromParent(); }
      st.ema.push({ day: day(), wish: WISHES[i].id, hook });
      sfx('paper', { pos: new THREE.Vector3(S.ema.x, 1.2, S.ema.z), vol: 0.5 });
      hangEma(hook, day());
      say(pick(['Written plainly. Like he said.', 'There. Hung up with everyone else\'s.']));
      g.news('You hung an ema', `"${WISHES[i].text}" · it helps for three days`);
      g.events.emit('ema', { wish: WISHES[i].id });
      g.save?.();
    } finally { busy = false; }
    return true;
  }
  hitBox(1.0, 0.75, 0.6, S.saisen.x, 0, S.saisen.z, 0, {
    hint: () => (busy ? null : { key: 'LMB', text: 'Pray', sub: st.prayDay === day() ? `${formatYen(5)} · you've already prayed today` : `${formatYen(5)} in the box · the bell, two bows, two claps, a bow` }),
    use: () => { pray(); return false; },
  });
  hitBox(0.3, 1.4, 0.3, S.bell.x, 0.85, S.bell.z, 0, { hint: () => (busy ? null : { key: 'LMB', text: 'Pray', sub: `${formatYen(5)} in the box first, then the bell` }), use: () => { pray(); return false; } });
  hitBox(0.7, 1.1, 0.5, S.omikuji.x, 0, S.omikuji.z, -Math.PI / 2, {
    hint: () => {
      if (busy) return null;
      const hk = g.omikujiHook?.hint?.();
      if (hk !== undefined) return hk;
      const q = g.sideQuests, mika = q?.isActive('tetsu_mika') && q.stepIndex('tetsu_mika') === 0;
      return { key: 'LMB', text: mika ? 'Draw a fortune for Mika' : 'Draw a fortune', sub: `${formatYen(100)} · ${st.fortune?.day === day() && !mika ? 'only the first of the day counts' : 'shake the box, take the slip'}` };
    },
    use: () => { omikuji(); return false; },
  });
  // (a slip in your hands is tied on a rope there: src/plugins/omikujislip.js, which calls tie() for a curse)
  hitBox(1.9, 1.3, 0.3, S.musubi.x, 0, S.musubi.z, -Math.PI / 2, {
    hint: () => g.omikujiSlip?.hint?.() ?? (st.fortune?.day === day() && st.fortune.id === 'kyo' && !st.fortune.tied ? { key: 'LMB', text: 'Tie up your bad fortune', sub: 'Leave the curse at the shrine' } : null),
    use: (_h, hit) => { if (!g.omikujiSlip?.tie?.(hit?.point, tie)) tie(); return false; },
  });
  const emaHit = hitBox(2.1, 1.8, 0.4, S.ema.x, 0, S.ema.z, Math.PI / 2, {
    hint: () => (busy ? null : { key: 'LMB', text: 'Hang an ema', sub: st.ema.some((e) => e.day === day()) ? 'One wish a day' : `${formatYen(500)} · write a wish` }),
    use: () => { ema(); return false; },
  });

  // ---------------------------------------------------------------- passers-by in and out at the west end
  const cam = g.camera, _p = new THREE.Vector3();
  const seen = (x, z) => { _p.set(x, 1.2, z).project(cam); return _p.z < 1 && Math.abs(_p.x) < 1.1 && Math.abs(_p.y) < 1.1; };
  // through the tunnel from the lane you see a cone of the riverside: start round the corner, out of it
  const throughTunnel = (x, z) => { const pl = P.pos; if (pl.x < R.XP) return true; const zAt = pl.z + (z - pl.z) * ((R.XP - pl.x) / (x - pl.x)); return zAt > R.TZ0 - 0.4 && zAt < R.TZ1 + 0.4; };
  const GATES = [
    { start: GATE_N, via: [[GAP_N[0], R.Z1 + 1.2], GAP_N, [-46.2, 33], [-46.2, 15.5]] },
    { start: GATE_S, via: [[GAP_S[0], R.Z0 - 1.2], GAP_S, [-46.3, -15], [-46.3, 4.2]] },
  ];
  const CORNERS = [[-43.4, 4.3], [-43.6, 15.2]];
  g.pedGates ||= {};
  g.pedGates.west = {
    in(laneZ) {
      if (g.places?.where) return null;
      const pl = P.pos, tail = [V(-44.0, laneZ), V(-37.6, laneZ)];
      if (pl.x > -30) { const c = CORNERS.filter(([x, z]) => !throughTunnel(x, z)); if (c.length) { const [x, z] = pick(c); return [V(x, z), ...tail]; } }
      const ok = GATES.filter((G) => Math.hypot(G.start[0] - pl.x, G.start[1] - pl.z) > 14 && !seen(G.start[0], G.start[1]));
      if (!ok.length) return null;
      const G = pick(ok);
      return [V(G.start[0], G.start[1]), ...G.via.map(([x, z]) => V(x, z)), ...tail];
    },
    out(laneZ) {
      const pl = P.pos, head = [V(-37.6, laneZ), V(-44.0, laneZ)];
      if (pl.x > -30) { const c = CORNERS.filter(([x, z]) => !throughTunnel(x, z)); if (c.length) { const [x, z] = pick(c); return [...head, V(x, z)]; } }
      const G = GATES.slice().sort((a, b) => Math.hypot(b.start[0] - pl.x, b.start[1] - pl.z) - Math.hypot(a.start[0] - pl.x, a.start[1] - pl.z))[0];
      return [...head, ...G.via.slice().reverse().map(([x, z]) => V(x, z)), V(G.start[0], G.start[1])];
    },
  };

  // ---------------------------------------------------------------- an encounter area of its own
  const SP = (x, z, rotY = 0) => ({ pos: V(x, z), rotY });
  const inUpper = (p) => p.x < R.XK && p.x >= R.XDW + 0.2 && p.z > R.Z0 + 0.3 && p.z < R.Z1 - 0.3;
  g.areas ||= {};
  g.areas.river = {
    id: 'river', name: 'the riverside shrine',
    contains: (p) => inUpper(p),
    walkable: (p) => inUpper(p) && !river.obstacles.some((o) => o.enabled && o.tag === 'river' && o.maxX - o.minX < 8 && o.maxZ - o.minZ < 12 && p.x > o.minX - 0.25 && p.x < o.maxX + 0.25 && p.z > o.minZ - 0.25 && p.z < o.maxZ + 0.25),
    spots: {
      torii: SP(-41.0, 4.4, Math.PI), saisen: SP(S.saisen.x, S.saisen.z + 1.2, Math.PI), omikuji: SP(S.omikuji.x - 1.0, S.omikuji.z, Math.PI / 2),
      ema: SP(S.ema.x + 1.1, S.ema.z, -Math.PI / 2), bench: SP(-45.3, 18.6, -Math.PI / 2), bridge: SP(R.BX1 + 0.6, R.BZ, -Math.PI / 2),
      levee: SP(-46.9, 9.6, -Math.PI / 2), apron: SP(-40.5, 9.6, -Math.PI / 2), hokora: SP(-42.6, 33.6, -Math.PI / 2),
    },
    spawn: [V(GATE_N[0], GATE_N[1]), V(GATE_S[0], GATE_S[1]), V(-43.4, 4.3), V(-43.6, 15.2)],
    exits: [V(GATE_N[0], GATE_N[1]), V(GATE_S[0], GATE_S[1])],
    walk: (from, to) => riverPath(from, to),
    spawnPoint: GATE, // (where you come in: the underpass)
  };
  (g.pendingEncounters ||= []).push(...ENCOUNTERS);
  if (g.encounters?.add) for (const d of ENCOUNTERS) { try { if (!g.encounters.list().some((x) => x.id === d.id)) g.encounters.add(d); } catch { /* */ } }

  // ---------------------------------------------------------------- the people, every frame
  const L = g.lane;
  if (L) {
    L.extras.push(riverGround(L, [TETSU, ...RIVER_PEOPLE].map((d) => d.id)), joggerPass(L));
    // the regulars' gear and the riverside's people go with the riverside's visibility
  }
  // first time down here: a word to yourself
  const firstVisit = () => {
    if (st.visitDay === day()) return;
    st.visitDay = day(); st.visits = (st.visits || 0) + 1;
    if (st.visits === 1) setTimeout(() => say(pick(['So this is what\'s past the tunnel.', 'A shrine. Right behind the lane. Who knew.'])), 600);
  };
  const _f = new THREE.Vector3();
  Game.updaters.push((game, dt) => {
    const inPlace = !!g.places?.where;
    river.group.visible = !inPlace;
    if (inPlace) return;
    const c = g.camera.position;
    river.update(dt, g.camera);
    // the near part only while it could be seen through the tunnel (or you're out there)
    g.camera.getWorldDirection(_f);
    river.view.visible = c.x < -24 || (c.z > 5.2 && c.z < 14.8 && _f.x < -0.2);
    punkTick(g, dt);
    if (P.pos.x < R.XK - 1.5) firstVisit();
  });

  // ---------------------------------------------------------------- debug (window.dbg.river / dbg.punk)
  // [x, z, the way you face (0: +z, π/2: +x, toward the lane)]
  const PLACES = { apron: [-39.5, 9.6, -Math.PI / 2], shrine: [-41.0, -3.4, Math.PI], torii: [-41.0, 7.2, Math.PI], saisen: [S.saisen.x, S.saisen.z + 1.3, Math.PI], bridge: [-38.6, 22.1, -Math.PI / 2], river: [-55.6, 2, -Math.PI / 2], levee: [-46.9, 12, Math.PI], wide: [-47.4, 17.5, Math.PI + 0.42], gate: [-21.0, 9.6, -Math.PI / 2], tunnel: [-31.5, 9.4, -Math.PI / 2], bench: [-44.6, -0.6, -Math.PI / 2] };
  const api = {
    river,
    go(where = 'apron', yaw = null, pitch = -0.05) {
      const p = PLACES[where] || where;
      P.pos.set(p[0], groundAt(p[0], p[1]), p[1]); P.vel.set(0, 0, 0);
      P.yaw = yaw ?? (p[2] !== undefined ? p[2] + Math.PI : P.yaw); P.pitch = pitch;
      river.update(0, g.camera);
      return where;
    },
    pray: () => { pray(); return true; },
    omikuji: () => { omikuji(); return true; },
    ema: (i = 0) => { ema(i); return true; },
    tie: () => tie(),
    luck: () => bonus(),
    state: () => JSON.parse(JSON.stringify(st)),
    time(h) { g.clock?.set(g.clock.day, h); g.lighting?.refresh?.(); g.lighting?.update?.(0, g.time); return g.clock?.format?.(); },
    spots: PLACES,
  };
  /** Build someone from the lane's queue now (they spawn a few a second; tests can't wait). */
  const ensure = (id) => {
    if (!L) return null;
    if (!L.npc(id)) { const i = L.pending.findIndex((d) => d.id === id); if (i >= 0) { const [d] = L.pending.splice(i, 1); L.pending.unshift(d); L.spawnNext(); } }
    return L.npc(id);
  };
  api.people = () => [TETSU, ...RIVER_PEOPLE].map((d) => !!ensure(d.id));
  /** Make someone do one of their acts now ('spot', 'sweep', 'tend', 'jog', 'mouth', 'home'...). */
  api.act = (id, act) => {
    const n = ensure(id), fn = n?.def.acts?.[act];
    if (!fn) return false;
    L.cancel(n); n.activity = act; n.today = { override: act, until: L.time + 600 };
    L.run(n, fn.call(L, n));
    return true;
  };
  const punk = {
    state: () => JSON.parse(JSON.stringify(punkState(g))),
    pay: () => payToll(g),
    /** Jump his quest to a step (0..2), 3 = done. */
    quest(step = 0) {
      const q = g.sideQuests;
      if (!q) return null;
      if (!q.isActive('tetsu_mika') && !q.isDone('tetsu_mika')) q.start('tetsu_mika');
      if (step >= 3) { if (q.isActive('tetsu_mika')) q.complete('tetsu_mika'); return 'done'; }
      if (q.isActive('tetsu_mika') && step > 0) q.advance('tetsu_mika', step);
      return q.stepIndex('tetsu_mika');
    },
    /** Put him at his place in the underpass now (screenshots / tests). */
    here(where = null) {
      const n = ensure('tetsu');
      if (!n) return false;
      L.cancel(n);
      const s = where || GATE;
      n.place(V(s[0], s[1]).setY(groundAt(s[0], s[1])), s[2]);
      n.setPresent(true);
      n.activity = punkState(g).done ? 'spot' : 'block';
      if (n.activity === 'block') n.h.sit(0.3);
      return true;
    },
    npc: () => ensure('tetsu'),
  };
  g.riverDebug = api; g.punkDebug = punk;
  let tries = 0;
  const attach = () => {
    if (g.debug) { g.debug.river = api; g.debug.punk = punk; }
    if (typeof window !== 'undefined' && window.dbg) { window.dbg.river = api; window.dbg.punk = punk; return; }
    if (++tries < 400) setTimeout(attach, 500);
  };
  attach();
}

// ------------------------------------------------------------------ riverside encounters (src/life/encounters)
const ENCOUNTERS = [
  {
    id: 'river_photo', area: 'river', weight: 3, cooldown: 60,
    info: { who: 'A tourist couple at the torii', when: 'Daytime at the riverside', choices: ['Sure.', 'Sorry, I\'m busy.'], result: '+1 reputation' },
    when: (g, E) => !E.night,
    run: async (E) => {
      const p = await E.person({ preset: 'tourist', at: 'torii' });
      if (!p) return;
      p.face('player');
      const i = await E.hail(p, 'Excuse me! Could you take our picture? With the gate behind us?', ['Sure.', 'Sorry, I\'m busy.'], { time: 10 });
      if (i === 0) {
        await p.say('Thank you! Just press the button on top.', { gesture: 'peace' });
        E.sfx('shutter'); await E.wait(0.6);
        await p.say('Perfect! Is this shrine famous? It isn\'t in our guidebook.');
        E.me('It should be.');
        E.rep(1, 'took a tourist\'s photo at the shrine');
        E.outcome('took their picture');
      } else if (i === 1) { await p.say('Oh. Sorry to bother you.'); E.outcome('busy'); }
      await p.leave();
    },
  },
  {
    id: 'river_goen', area: 'river', weight: 3, cooldown: 72,
    info: { who: 'A kid at the offering box', when: 'Afternoons', choices: ['Here you go. (¥5)', 'Use the hundred.', 'No.'], result: '-¥5, +1 reputation' },
    when: (g, E) => E.hour > 9 && E.hour < 18,
    run: async (E) => {
      const p = await E.person({ preset: 'kid', at: 'saisen' });
      if (!p) return;
      if (!(await p.approach({ dist: 1.4 }))) { await p.leave(); return; }
      const i = await E.hail(p, 'Have you got a five-yen coin? I\'ve only got a hundred. The shrine man says five is the lucky one.', ['Here you go. (¥5)', 'Use the hundred.', 'No.'], { time: 10 });
      if (i === 0 && E.pay(5)) {
        await p.say('Thanks! I\'m wishing for a dog. Don\'t tell my mum.', { gesture: 'cheer' });
        E.rep(1, 'gave a kid a lucky coin'); E.outcome('gave ¥5');
      } else if (i === 1) { await p.say('A hundred?! That\'s my whole week.'); E.outcome('told them to use the hundred'); }
      else { await p.say('Okay...'); E.outcome('no'); }
      await p.leave();
    },
  },
  {
    id: 'river_walkers', area: 'river', weight: 2, cooldown: 96,
    info: { who: 'A retired couple out for a walk on the levee', when: 'Daytime', choices: ['He\'s harmless.', 'He charges a toll.'], result: 'gossip' },
    when: (g, E) => !E.night,
    run: async (E) => {
      const p = await E.person({ preset: 'grandma' });
      if (!p) return;
      if (!(await p.approach({ dist: 1.6, call: 'Excuse me, dear.' }))) { await p.leave(); return; }
      const done = !!E.game?.sideQuests?.isDone?.('tetsu_mika');
      const i = await E.hail(p, done ? 'The Kurosawa boy said good morning to me on the bench just now. Whatever did you do to him?' : 'Is that boy still sitting in the tunnel? We came all the way round by the bridge. Twenty minutes!', done ? ['Nothing much.', 'He just needed a favour.'] : ['He\'s harmless.', 'He charges a toll.'], { time: 10 });
      if (!done && i === 1) await p.say('A toll! In my day we called that robbery.');
      else if (i >= 0) await p.say(done ? 'Well. It suits him.' : 'Harmless. Hmph. He has his grandfather\'s eyebrows, that one.');
      E.outcome(i < 0 ? 'ignored' : 'chatted');
      await p.leave();
    },
  },
];
