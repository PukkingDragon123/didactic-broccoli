// The nature kit (src/nature/, ported from Hoot Hollow): feeds its wind, sun, sky, season and the player's push into
// the shared uniforms every frame (src/nature/env.js natureTick), turns the trees' leaf rows with the calendar when
// the day changes, and runs the kit's per-frame helpers (tree detail by distance, grass culling by quality).
// Debug: dbg.nature.season(doy) shows any day of the year's trees; dbg.nature.state() -> { doy, quality }.
import { Game } from '../game/Game.js';
import { natureTick, state } from '../nature/env.js';
import { updateLeafSeasons } from '../nature/foliage.js';

export function install(game) {
  let day = -1, forced = null;
  let dbgOn = false;
  Game.updaters.push((g, dt) => {
    if (!dbgOn && typeof window !== 'undefined' && window.dbg) { dbgOn = true; addDebug(); }
    natureTick(g, dt);
    if (forced != null) state.doy = forced;
    if (state.doy !== day) { day = state.doy; updateLeafSeasons(); }
  });
  function addDebug() {
    window.dbg.nature = {
      season(doy = null) { forced = doy; if (doy != null) state.doy = doy; day = -1; return state.doy; },
      state: () => ({ ...state }),
    };
  }
  void game;
}
