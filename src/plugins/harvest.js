// Ken-chan and his Stand Harvest (src/jojo/harvestBoy.js): the boy on the lane with his swarm, the side quest
// "Lost Harvest" (five strays hidden round town), the lottery ticket and its scratch card, then a regular who brings
// you the coins his swarm digs up.
// dbg.harvest: quest(step) (0: just started, 1: all five found, 'done'), spawnAll(), ken(dist), goto(id), ticket(),
//              scratch(), reveal(), state()
import * as THREE from 'three';
import { Game } from '../game/Game.js';
import { installHarvest, HIDES } from '../jojo/harvestBoy.js';
import { scratchOpen } from '../jojo/scratch.js';

const ID = 'jj_harvest';

export function install(game) {
  const g = game;
  const H = installHarvest(g);
  Game.updaters.push((game, dt) => H.update(dt));
  // dbg (src/debug.js) is made once the whole init is done, a while after the plugins run
  let tries = 0;
  const attach = () => {
    if (!g.debug) { if (++tries < 400) setTimeout(attach, 500); return; }
    g.debug.harvest = {
      /** Jump the quest: 0 = started (strays out), 1 = all five found (go tell Ken), 'done' = finished. */
      quest(step = 0) {
        const SQ = g.sideQuests;
        if (!SQ) return 'no side quests';
        if (step === 'reset') { SQ.reset(ID); Object.assign(H.s, { found: [], spots: [], dodged: {}, ticket: false, won: false, told: false }); for (const h of H.heroes) h.dispose(); H.heroes = []; return H.s; }
        if (!SQ.isActive(ID) && !SQ.isDone(ID)) SQ.start(ID, { quiet: true });
        if (step === 0) { H.placeAll(); return H.s; }
        if (!H.s.spots.length) H.s.spots = H.plan();
        H.s.found = [...H.s.spots];
        for (const h of H.heroes) h.dispose();
        H.heroes = [];
        SQ.poll(ID);
        if (step === 'done' && SQ.isActive(ID)) { H.giveTicket(); SQ.complete(ID); }
        return { step: SQ.stepIndex(ID), done: SQ.isDone(ID), s: H.s };
      },
      /** All five strays out at their spots right now (starts the quest if needed). */
      spawnAll() {
        const SQ = g.sideQuests;
        if (SQ && !SQ.isActive(ID) && !SQ.isDone(ID)) SQ.start(ID, { quiet: true });
        H.placeAll();
        return H.heroes.map((h) => [h.id, h.root?.position.toArray().map((v) => +v.toFixed(2))]);
      },
      /** Bring Ken (and his swarm) in front of you. */
      ken(dist = 2.6) {
        const n = H.ken; if (!n) return false;
        const P = g.player, x = P.pos.x - Math.sin(P.yaw) * dist, z = P.pos.z - Math.cos(P.yaw) * dist;
        n.setPresent?.(true); g.lane.tasks?.delete(n); n.place?.(new THREE.Vector3(x, 0, z), P.yaw); n.faceTo?.(P.pos); n.activity = 'debug';
        H.wall = null;
        return [x, z];
      },
      /** Stand a little way from one of the hiding spots, looking at it. */
      goto(id = 'vending', dist = 1.6) {
        const S = HIDES[id]; if (!S) return Object.keys(HIDES);
        const [x, y, z] = S.pos, P = g.player;
        const yaw = S.yaw ?? 0, px = x + Math.sin(yaw) * dist, pz = z + Math.cos(yaw) * dist;
        P.pos.set(px, 0, pz); P.yaw = Math.atan2(px - x, pz - z); P.pitch = Math.max(-0.6, Math.min(0.2, Math.atan2(y + 0.02 - 1.55, dist)));
        return [px, pz];
      },
      ticket() { H.giveTicket(); return H.s.ticket; },
      scratch() { return H.scratch(); },
      /** Scratch the whole card at once (hold: keep it up until close()). */
      reveal(hold = false, part = 3) { scratchOpen()?.reveal(hold, part); return !!scratchOpen(); },
      close() { scratchOpen()?.close(); },
      state() { return JSON.parse(JSON.stringify({ s: H.s, heroes: H.heroes.map((h) => h.id), ken: H.ken ? [H.ken.present, H.ken.pos.toArray().map((v) => +v.toFixed(2))] : null })); },
    };
  };
  attach();
}
