// Physical props and drag-and-drop: the world's loose things become rigid bodies (src/game/PropPhysics.js) you can
// grab, carry, turn and throw (src/game/Drag.js). dbg.props.stats() gives the physics cost (ms per frame) and counts.
import { installPropPhysics } from '../game/PropPhysics.js';
import { Drag } from '../game/Drag.js';

export function install(game) {
  game.drag = new Drag(game);
  const pp = installPropPhysics(game);
  // (the debug helpers are installed after the plugins)
  const hook = () => { if (window.dbg && !window.dbg.props) window.dbg.props = { stats: () => pp.stats(), pp, drag: game.drag }; };
  hook();
  game.constructor.updaters.push(hook);
}
