// The customize screen's own particles (src/dressing/closet.js): hand-pixelled sprites on one canvas over the panel, at the
// UI's texel size (--u), stepped 15 times a second, no blur, no glow: curls of planed wood, chips of paint, leaves, and
// yen coins when you pay. They fly up from a card, turn over and drop away; the canvas sleeps when nothing is flying.
//   const c = new Chips(root);  c.layout(u);  c.burst(x, y, { n, paint, kind: 'wear' | 'buy' | 'tab' });  c.frame(dt);  c.dispose()
import { RAMP } from './woodwork.js';

// frames of each sprite; the digits are steps of its ramp
const SPRITE = {
  shaving: [['..665.', '.6..45', '.5..34', '..3...', '...43.'], ['.665..', '6...4.', '5.54..', '.3..3.', '..33..'], ['.33...', '4..45.', '4...56', '.5..6.', '..66..'], ['..33..', '.4..3.', '..45.5', '.6...5', '..566.']],
  chip: [['.66.', '6555', '5443', '.33.'], ['..6.', '.654', '6543', '.33.'], ['6655', '4433'], ['.6..', '665.', '4553', '..43']],
  leaf: [['....66', '..6655', '.65545', '655443', '.4433.', '3.....'], ['..66..', '.6554.', '65544.', '.5443.', '..43..', '...3..'], ['6.....', '.6655.', '655444', '.54433', '...33.'], ['.3....', '.44...', '45566.', '.45566', '...556']],
  coin: [['..666..', '.65554.', '6545543', '6555543', '6545543', '.55443.', '..333..'], ['..66.', '.6554', '.6543', '.6543', '.6543', '.5443', '..33.'], ['.6.', '.5.', '.5.', '.4.', '.4.', '.3.', '.3.'], ['.66..', '6554.', '6543.', '6543.', '6543.', '5443.', '.33..']],
};
const FPS = 15;

export class Chips {
  constructor(root) {
    const c = this.canvas = document.createElement('canvas');
    c.className = 'cz-chips'; c.setAttribute('aria-hidden', 'true'); c.hidden = true;
    root.appendChild(c);
    this.g = c.getContext('2d');
    this.list = []; this.t = 0; this.u = 2;
  }
  layout(u) {
    this.u = u;
    this.canvas.width = Math.ceil(innerWidth / u); this.canvas.height = Math.ceil(innerHeight / u);
    this.canvas.style.width = `${this.canvas.width * u}px`; this.canvas.style.height = `${this.canvas.height * u}px`;
  }
  /** Fly n sprites out of a w x h box round (x, y) (CSS pixels). */
  burst(x, y, { n = 12, w = 60, h = 60, paint = 'teal', kind = 'wear' } = {}) {
    const u = this.u, mix = kind === 'buy' ? ['coin', 'coin', 'chip'] : kind === 'tab' ? ['chip', 'shaving'] : ['shaving', 'chip', 'leaf'];
    for (let i = 0; i < n && this.list.length < 90; i++) {
      const s = mix[i % mix.length], a = (i / n) * Math.PI * 2 + Math.random() * 0.7, k = 0.6 + Math.random() * 0.6;
      this.list.push({
        s, R: s === 'coin' ? RAMP.yellow : s === 'shaving' ? RAMP.wood : s === 'leaf' ? RAMP.green : RAMP[paint] || RAMP.teal,
        x: (x + Math.cos(a) * w * 0.42) / u, y: (y + Math.sin(a) * h * 0.42) / u, vx: Math.cos(a) * 46 * k, vy: Math.sin(a) * 34 * k - 62,
        g: s === 'coin' ? 260 : s === 'leaf' ? 95 : 170, life: 0.65 + Math.random() * 0.45, f: Math.floor(Math.random() * 4), sway: s === 'leaf' ? 26 : 0,
      });
    }
    this.canvas.hidden = false;
  }
  frame(dt) {
    if (!this.list.length) return;
    this.t += Math.min(0.1, dt);
    const step = 1 / FPS;
    if (this.t < step) return;
    const g = this.g;
    while (this.t >= step) {
      this.t -= step;
      for (const p of this.list) { p.life -= step; p.f++; p.vy += p.g * step; p.x += (p.vx + Math.sin(p.f * 0.9) * p.sway) * step; p.y += p.vy * step; p.vx *= 0.94; }
      this.list = this.list.filter((p) => p.life > 0);
    }
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (const p of this.list) {
      const F = SPRITE[p.s], rows = F[(p.f >> 1) % F.length], x0 = Math.round(p.x - rows[0].length / 2), y0 = Math.round(p.y - rows.length / 2);
      // (an ink keyline first, one texel all round; in the last few steps every other one is skipped)
      if (p.life < 0.2 && p.f % 2) continue;
      g.fillStyle = '#0c0e12';
      rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] !== '.') { g.fillRect(x0 + i - 1, y0 + j, 3, 1); g.fillRect(x0 + i, y0 + j - 1, 1, 3); } });
      rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] !== '.') { g.fillStyle = p.R[+r[i]]; g.fillRect(x0 + i, y0 + j, 1, 1); } });
    }
    if (!this.list.length) this.canvas.hidden = true;
  }
  dispose() { this.canvas.remove(); this.list = []; }
}
