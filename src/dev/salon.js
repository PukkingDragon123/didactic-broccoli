// Dev page for the Wardrobe salon (src/dressing): the Glass Slipper alone, without the game world, for fast headless
// shots and checks. A small stand-in game (state, events, wallet, save) is enough for the salon; window.dbg.dressing is
// the same debug API as in the game.
//   salon.html?q=medium&money=6000&level=6&own=cx_beret,cx_aviator&tab=hats&from=menu
import '@fontsource/dotgothic16/400.css';
import '@fontsource/pixelify-sans/400.css';
import '../ui/fonts.css';
import '../gfx/sunMask.js';
import { Emitter } from '../core/util.js';
import { normalizeAvatar } from '../people/avatar.js';
import { installDressing } from '../dressing/index.js';

const errBox = document.getElementById('err');
addEventListener('error', (e) => { errBox.textContent += (e.message || e) + '\n'; });
addEventListener('unhandledrejection', (e) => { errBox.textContent += String(e.reason?.stack || e.reason) + '\n'; });

const P = new URLSearchParams(location.search);
const game = {
  state: { money: +(P.get('money') || 5000), avatar: normalizeAvatar({ owned: (P.get('own') || '').split(',').filter(Boolean) }), dressing: { v: 1, seen: null, tab: P.get('tab') || 'hair' } },
  events: new Emitter(),
  renderer: { qualityName: P.get('q') || 'medium' },
  progress: { level: +(P.get('level') || 4) },
  save() {},
  news(a, b) { console.log('news', a, b); },
  render() {},
  spend(v) { if (this.state.money < v) return false; this.state.money -= v; this.events.emit('wallet'); return true; },
};
window.__game = game;
window.dbg = {};
installDressing(game);
await document.fonts.load('16px "Alagard"').catch(() => {});
setTimeout(() => { window.__ready = true; }, 50);
if (P.has('open')) game.dressing.open({ from: P.get('from') || 'menu' });
