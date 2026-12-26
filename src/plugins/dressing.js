// The customize screen (src/dressing/): you out on the lane in front of the shop, in a T-pose, passers-by screaming at
// you, and a wooden panel of clothes, hair and faces beside you.
// game.dressing.open({ from: 'menu' | 'mirror' | 'walkin' }) -> Promise (resolves on close). Debug: window.dbg.dressing.
import { installDressing } from '../dressing/index.js';

export function install(game) {
  try { installDressing(game); } catch (e) { console.warn('dressing room', e); }
}
