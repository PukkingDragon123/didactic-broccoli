// The Wardrobe (src/dressing/): the Glass Slipper, a beauty salon on the lane (an homage to a certain bizarre manga's
// little salon of fortunes; names, models and lines are original). You sit in the barber chair before the big bulb
// mirror; Haiko, the stylist, works on you (snips, brushes, sets a hat straight, spins the chair) and every change lands
// with a dramatic beat. The full collection is a pixel-art panel of gilt-framed cards, each a spinning 3D render of the
// real model, with owned, locked and price states: try on, buy, wear.
// game.dressing.open({ from: 'menu' | 'mirror' }) -> Promise (resolves on close). Debug: window.dbg.dressing.
import { installDressing } from '../dressing/index.js';

export function install(game) {
  try { installDressing(game); } catch (e) { console.warn('dressing room', e); }
}
