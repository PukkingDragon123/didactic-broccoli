// Random encounters and a livelier street (src/life/encounters/): installs game.areas.lane, game.encounters with its
// 40-odd encounters and their follow-ups, the ambient remarks (game.encounters.ambient), the Settings row
// "Random encounters: Off / Rare / Normal / Often" (Settings > Game), room round a conversation (clearance.js: passers-by
// keep 1.5 m off and out from between you and the speaker) and the debug hooks:
//   dbg.encounters.list()          every encounter: id, area, weight, cooldown, times seen
//   dbg.encounters.run(id, o?)     stage one now (o: { near: metres, data, force }); the outcome lands in .last
//   dbg.encounters.stats()         staged / done / aborted / errors, by id, by area, by day, people spawned / gone,
//                                  why none could start (blocked reasons), the ambient counters
//   dbg.encounters.auto(on)        answer every floating choice by itself (soak tests)
//   dbg.encounters.due()           scheduled follow-ups       dbg.encounters.log()   the last 40 outcomes
// Other areas (the river, the station) register game.areas.<id> and push their defs onto game.pendingEncounters,
// before or after this installs.
import { Game } from '../game/Game.js';
import { installLaneArea } from '../life/encounters/areas.js';
import { Encounters, RATES } from '../life/encounters/system.js';
import { Ambient } from '../life/encounters/ambient.js';
import { Clearance } from '../life/encounters/clearance.js';
import { STREET } from '../life/encounters/defs/street.js';
import { SHOP } from '../life/encounters/defs/shop.js';
import { LANE } from '../life/encounters/defs/lane.js';
import { PARK } from '../life/encounters/defs/park.js';

export const DEFS = [...STREET, ...SHOP, ...LANE, ...PARK];

export function install(game) {
  const g = game;
  if (g.encounters) return;
  installLaneArea(g);
  const sys = new Encounters(g);
  g.encounters = sys;
  for (const d of DEFS) sys.add(d);
  (g.pendingEncounters ||= []);
  sys.drain();
  sys.ambient = new Ambient(g, sys);
  sys.clearance = new Clearance(g, sys); // passers-by keep out from between you and whoever's talking to you
  Game.updaters.push((gm, dt) => {
    if (!dt) return;
    sys.update(dt);
    sys.ambient.update(dt);
    sys.clearance.update(dt);
  });

  // a slap ends whatever they wanted (and the lane remembers)
  g.events.on('slap', ({ human } = {}) => {
    const st = sys.active;
    const P = st && human && st.people.find((x) => x.h === human);
    if (!P || st.aborted) return;
    st.result = 'you slapped them';
    sys.s.flags['slapped_' + st.def.id] = g.clock?.day ?? 1;
    sys.stats.slapped = (sys.stats.slapped || 0) + 1;
    st.abort('slapped');
  });

  settingsRow(g, sys);
  // dbg (src/debug.js) is made once the whole init is done, a while after the plugins run
  const api = debugApi(g, sys);
  sys.debug = api;
  let tries = 0;
  const attach = () => {
    if (g.debug) g.debug.encounters = api;
    if (typeof window !== 'undefined' && window.dbg) { window.dbg.encounters = api; return; }
    if (++tries < 400) setTimeout(attach, 500);
  };
  attach();
}

/** Settings > Game: Random encounters (Off / Rare / Normal / Often). */
function settingsRow(game, sys) {
  const rows = document.querySelector('#pause .rows');
  if (!rows || document.getElementById('enc-rate')) return;
  const label = document.createElement('label');
  label.className = 'row';
  label.innerHTML = '<span class="lbl">Random encounters</span><select id="enc-rate"><option value="off">Off</option><option value="rare">Rare</option><option value="normal">Normal</option><option value="often">Often</option></select>';
  const hints = document.getElementById('hints')?.closest('label');
  if (hints?.parentNode === rows) hints.after(label); else rows.append(label);
  const sel = label.querySelector('select');
  sel.value = sys.rate;
  sel.addEventListener('change', () => { sys.rate = sel.value; });
}

function debugApi(g, sys) {
  const api = {
    last: null,
    list: () => sys.list().map((d) => `${d.id} [${d.area}] w=${d.weight} cd=${d.cooldown}h${d.followUp ? ' follow-up' : ''}${d.once ? ' once' : ''} seen=${d.n}`),
    defs: () => sys.list(),
    /** Stage one now; resolves later (the result goes to dbg.encounters.last). Returns at once. */
    run(id, o = {}) {
      api.last = null;
      if (sys.active) return 'busy: ' + sys.active.def.id;
      if (!sys.defs.has(id)) return 'no such encounter: ' + id;
      sys.run(id, { force: true, ...o }).then((r) => { api.last = r; }, (e) => { api.last = 'error: ' + e?.message; });
      return 'started ' + id;
    },
    stop() { if (sys.active) sys.active.abort('debug'); return !!sys.active; },
    active: () => (sys.active ? { id: sys.active.def.id, t: +sys.active.t.toFixed(1), people: sys.active.people.length } : null),
    stats() {
      const S = sys.stats;
      return { rate: sys.rate, staged: S.staged, done: S.done, aborted: S.aborted, errors: S.errors, slapped: S.slapped || 0, spawned: S.spawned, despawned: S.despawned, maxPeople: S.maxPeople, budget: Math.round(sys.s.budget), gap: Math.round(sys.gapNow(RATES[sys.rate] || 1)), byArea: S.byArea, byDay: S.byDay, byId: S.byId, why: S.why, ambient: sys.ambient?.stats, clearance: sys.clearance?.stats, outT: Math.round(S.outT), startsOut: S.startsOut.slice(), followUps: sys.s.follow.length, outcomes: S.outcomes.slice(-12) };
    },
    auto: (on = true, pick = null) => sys.autoAnswer(on, pick),
    due: () => sys.s.follow.map((f) => ({ id: f.id, inH: +((f.at - (g.clock?.stamp ?? 0)) / 60).toFixed(1) })),
    log: () => sys.s.log.slice(),
    rate: (v) => { if (v) sys.rate = v; return sys.rate; },
    blocked: () => sys.blocked(),
    areas: () => Object.keys(g.areas || {}),
  };
  return api;
}
