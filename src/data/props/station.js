// The roadworks' hand props you carry (src/world/Roadworks.js, tools rw_tube / rw_flag in src/plugins/station.js):
// Okubo's drawing tube and the flagman's red flag, lowpix models (art/lowpix/world, credits in CREDITS.md).
const M = (id, o = {}) => ({ asset: { id: 'lowpix/world/' + id, ...o } });

export default {
  lp_rw_tube: M('rw_tube'),
  lp_rw_flag: M('rw_flag'),
};
