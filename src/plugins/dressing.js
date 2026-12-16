// The Wardrobe (src/dressing/): Kaburagi, the Shōwa barbershop on the lane (src/world/Tokoya.js; an homage to a certain
// bizarre manga's little salon of fortunes; names, models and lines are original). You sit in the operating chair before
// the big mirrors; Haiko, the barber, works on you (snips, brushes, sets a hat straight, spins the chair) and her Stand
// makes every change live, each landing with a dramatic beat. The UI is the shop's own things in pixel art: the trolley's
// drawers, baize compartments with the real models turning in them, the hand mirror, hairspray-can buttons.
// game.dressing.open({ from: 'menu' | 'mirror' | 'walkin' }) -> Promise (resolves on close). Debug: window.dbg.dressing.
import { installDressing } from '../dressing/index.js';

export function install(game) {
  try { installDressing(game); } catch (e) { console.warn('dressing room', e); }
}
