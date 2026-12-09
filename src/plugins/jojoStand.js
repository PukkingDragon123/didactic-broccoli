// Your Stand, GACHA GARAGE (src/jojo/stand.js), how you get it (Mr. Pike and "The Arrow", src/jojo/oldman.js), and the
// troublemakers it's for (src/jojo/enemies.js, staged through the random-encounter system).
// dbg.arrow: quest(step) (0..3, 'reset'), awaken() (the cutscene + card + the Stand), card(), pike(dist), state()
// dbg.stand: give(), select(), spawnEnemy(kind: thief | scalpers | punks | robber), trap(), throw(n), barrage(sec), view(),
//   fp(clip, u), show(on), state()
import * as THREE from 'three';
import { Game } from '../game/Game.js';
import { installStand } from '../jojo/stand.js';
import { installOldMan } from '../jojo/oldman.js';
import { registerEnemies, ENEMIES } from '../jojo/enemies.js';
import { showStandCard, standPortrait } from '../jojo/standCard.js';
import { loadJojo, rigOf } from '../jojo/assets.js';

const AQ = 'jj_arrow';

export function install(game) {
  const g = game;
  const S = installStand(g);
  const A = installOldMan(g);
  registerEnemies(g);
  Game.updaters.push((game, dt) => { S.update(dt); A.update(dt); });
  // after every other system has moved people this frame: whoever's trapped stays in their capsule
  setTimeout(() => Game.updaters.push(() => S.pinAll()), 0);
  // dbg (src/debug.js) is made once the whole init is done, a while after the plugins run
  let tries = 0;
  const attach = () => {
    if (!g.debug) { if (++tries < 400) setTimeout(attach, 500); return; }
    const front = (dist) => { const P = g.player; return new THREE.Vector3(P.pos.x - Math.sin(P.yaw) * dist, 0, P.pos.z - Math.cos(P.yaw) * dist); };
    g.debug.arrow = {
      /** Jump "The Arrow" to a step (0: find the case, 1: ask Tetsu, 2: the film, 3: dusk at the shrine). */
      quest(step = 0) {
        const SQ = g.sideQuests;
        if (!SQ) return 'no side quests';
        if (step === 'reset') { SQ.reset(AQ); A.s.awakened = false; return 'reset'; }
        if (!SQ.isActive(AQ)) { SQ.reset(AQ); SQ.start(AQ, { quiet: true }); }
        if (step >= 3) Object.assign(SQ.data(AQ), { photos: true });
        if (step > 0) SQ.advance(AQ, step);
        return { step: SQ.stepIndex(AQ), data: SQ.data(AQ) };
      },
      /** The whole awakening: the Arrow cutscene at the riverside shrine, the Stand card, the Stand in your hands. */
      awaken() { const h = g.clock?.hours ?? 12; if (h < 17 || h > 19.6) g.debug.time?.(18.1); return A.cutscene(); },
      /** Just the card (with the real portrait). */
      async card() {
        const a = await loadJojo('stand');
        const render = standPortrait(g, a, rigOf);
        g.uiOpen = true;
        const p = showStandCard(g, { render });
        p.then(() => { g.uiOpen = false; });
        return true;
      },
      closeCard() { showStandCard.close?.(); g.uiOpen = false; },
      /** Bring Mr. Pike in front of you. */
      pike(dist = 2.4) {
        const n = A.pike; if (!n) return false;
        const P = g.player, q = front(dist);
        n.setPresent?.(true); g.lane.tasks?.delete(n); n.place?.(q, P.yaw); n.faceTo?.(P.pos); n.activity = 'debug';
        return q.toArray();
      },
      state() { return { s: { ...A.s }, step: A.step(), data: A.data(), pike: A.pike ? [A.pike.present, A.pike.pos.toArray().map((v) => +v.toFixed(2))] : null }; },
    };
    g.debug.stand = {
      /** GACHA GARAGE into your inventory (and selected). */
      async give(select = true) {
        await S.give();
        if (select) this.select();
        return S.s;
      },
      select() { const i = g.held.find('jj_stand'); if (i >= 0) g.held.select(i); return i; },
      /** Stage one of the troublemakers right here (thief, scalpers, punks, robber). */
      spawnEnemy(kind = 'thief', near = 5) {
        const id = 'jj_' + String(kind).replace(/^jj_/, '').replace(/^(scalper|punk)$/, '$1s');
        if (!g.encounters) return 'no encounters';
        if (!g.encounters.defs.has(id)) registerEnemies(g);
        if (g.encounters.active) g.encounters.active.abort('debug');
        return g.encounters.run(id, { force: true, near });
      },
      /** Shut the nearest staged person (a troublemaker if there is one, else any passer-by) in a giant capsule. */
      trap() {
        const P = g.player.pos;
        const T = [...S.targets].filter((t) => !t.trapped && t.alive?.() !== false).sort((a, b) => a.h.root.position.distanceTo(P) - b.h.root.position.distanceTo(P))[0];
        if (T) return !!S.trap(T.h, T);
        const pd = (g.pedestrians?.list || []).filter((p) => p.h?.root?.visible).sort((a, b) => a.h.root.position.distanceTo(P) - b.h.root.position.distanceTo(P))[0];
        if (!pd) return false;
        pd.path = []; pd.goSpeed = 0;
        return !!S.trap(pd.h);
      },
      /** The barrage for sec seconds (as if LMB were held). */
      barrage(sec = 1.6) { S.debugRush = sec; return sec; },
      /** A held third-person view of you with the Stand out behind your shoulder (a cutscene; dbg.stand.end() stops). */
      view({ side = 1, dist = 2.9, height = 1.45, look = 1.35, fov = 46, hold = 60 } = {}) {
        const P = g.player, p = P.pos.clone(), yaw = P.yaw;
        const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
        const cam = new THREE.Vector3(p.x + fx * dist + rx * side * 1.3, height, p.z + fz * dist + rz * side * 1.3);
        const at = new THREE.Vector3(p.x - fx * 0.3, look, p.z - fz * 0.3);
        S.showInCine = true; S.load();
        let me = null, stop = false;
        this.end = () => { stop = true; };
        g.cutscene.play(function* (c) {
          me = g.talk?.avatar?.();
          if (me) { me.root.visible = true; me.root.position.set(p.x, 0, p.z); me.root.rotation.set(0, yaw + Math.PI, 0); me.hasPrev = false; }
          c.every((dt) => { me?.update(dt, { speed: 0 }); });
          yield c.cam({ pos: cam, look: at, fov });
          let t = 0;
          yield c.until((dt) => stop || (t += dt) > hold);
        }, { skippable: false, letterbox: false }).finally(() => { if (me) me.root.visible = false; S.showInCine = false; });
        return cam.toArray();
      },
      end() { return false; },
      /** Freeze the first-person arms on a clip at u (0..1 of it) for shots; fp(null) lets them go. */
      fp(clip = 'throw', u = 0.6) {
        if (!S.vms) return 'no vm';
        if (!clip) { S.vmT = 0; for (const V of S.vms) V.play('idle', { fade: 0.1 }); return false; }
        let t = null;
        for (const V of S.vms) {
          // the throw on the right fist only; the barrage on both, out of step
          if (clip === 'throw' && V.sx < 0) { V.play('idle', { fade: 0 }); V.thrown = false; continue; }
          const a = V.play(clip, { loop: false, fade: 0 });
          if (!a) return 'no clip ' + clip;
          const d = a.getClip().duration;
          a.time = (d * (u + (V.sx < 0 ? 0.5 : 0))) % d; a.paused = true; V.mixer.update(0);
          V.thrown = true; t ??= a.time;
        }
        S.vmT = 1e6;
        return +t.toFixed(3);
      },
      throw(n = 1) { for (let i = 0; i < n; i++) setTimeout(() => S.throwOne(i % 2 ? 1 : -1), i * 90); return n; },
      /** Keep the Stand out even in cutscenes / without holding it (for shots). */
      show(on = true) { S.showInCine = !!on; if (on) S.load(); return on; },
      list() { return ENEMIES.map((d) => d.id); },
      state() { return { s: { ...S.s }, fade: +S.fade.toFixed(2), held: S.held, traps: S.traps.map((t) => t.state), targets: S.targets.size, shots: S.shots.length, cool: +S.cool.toFixed(2), heat: +S.heat.toFixed(2) }; },
    };
  };
  attach();
}
