// The Dressing Room (src/dressing/): character customisation in your own room (#102). Your character stands by the
// mirror (drag to turn them); a small floating panel beside them has every category, each piece a spinning 3D preview of
// the real thing (locked ones as silhouettes, with how to get them), try-on, buy and wear.
// game.dressing.open({ from: 'menu' | 'mirror' }) -> Promise (resolves on close). Debug: window.dbg.dressing.
import { installDressing } from '../dressing/index.js';

export function install(game) {
  try { installDressing(game); } catch (e) { console.warn('dressing room', e); }
}
