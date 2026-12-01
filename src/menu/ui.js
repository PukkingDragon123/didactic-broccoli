// The title screen's UI: one column on the left, floating over the dusk lane: the 3D hand-painted GACHA GARAGE title on
// top and the menu under it as floating text (no panels, no icons). The column sits in perspective and leans a little
// toward the cursor; the title floats and tilts with it, its hard shadow sliding away from the cursor. Hover (mouse,
// keyboard or pad focus): the line slides out, turns toward you and warms, with a soft tick. Press: it sinks. Pick: it
// flashes in the accent. The items fly in one by one with depth and fly out on the way into the game. Clicking your
// character (src/menu/Menu.js) opens the dressing room; there is no Settings here (they live in the pause menu).
//   const ui = new MenuUI(root, { onPick(id), onHover(id) });  ui.setItems([{ id, label, note, primary }]);
//   ui.show(on)  ui.stamp(id) -> Promise  ui.leave()  ui.focus(id)  ui.setHot(i)  ui.dispose()
//   confirmSlip({ title, body, yes, no }) -> Promise<boolean>   (a small modern dialog)
import { audio } from '../core/audio.js';
import { loadTitle, pickTitle } from './logo.js';
import { Spring, pointer, installPhys } from '../ui/phys.js';

const NOTES = [72, 74, 76, 79, 81, 84, 86, 88]; // a pentatonic run: each line has its own soft blip
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
const sfx = (n, o = {}) => { try { audio.init(); audio.play(n, o); } catch { /* audio not ready */ } };

export class MenuUI {
  constructor(root, opts = {}) {
    installPhys();
    this.root = root;
    this.opts = opts;
    this.el = document.createElement('div');
    this.el.className = 'tm';
    this.el.innerHTML = `<div class="tm-col"><div class="tm-title" aria-hidden="true"><img class="sh" alt="" draggable="false"><img class="tt" alt="Gacha Garage" draggable="false"></div>
      <nav class="tm-nav" aria-label="Main menu"></nav></div>`;
    root.appendChild(this.el);
    this.col = this.el.querySelector('.tm-col');
    this.titleEl = this.el.querySelector('.tm-title');
    this.nav = this.el.querySelector('.tm-nav');
    this.meta = { sizes: [] };
    loadTitle().then((m) => { this.meta = m; this.layout(); });
    this.items = [];
    this.tags = [];
    this.hot = -1;
    this.enabled = true;
    this.tiltX = new Spring(40, 9); this.tiltY = new Spring(40, 9);
    this.t = 0; this.last = performance.now();
    this.onResize = () => this.layout();
    addEventListener('resize', this.onResize);
    this.onKey = (e) => this.key(e);
    addEventListener('keydown', this.onKey);
    this.loop = () => { this.raf = requestAnimationFrame(this.loop); this.tick(); };
    this.raf = requestAnimationFrame(this.loop);
  }

  setItems(items) {
    this.items = items;
    this.nav.innerHTML = '';
    this.tags = items.map((it, i) => {
      const b = document.createElement('button');
      b.className = 'tm-item' + (it.primary ? ' primary' : '');
      b.type = 'button';
      b.dataset.id = it.id;
      b.style.setProperty('--i', i);
      b.innerHTML = `<span class="tm-l"></span>${it.note ? '<span class="tm-n"></span>' : ''}`;
      b.querySelector('.tm-l').textContent = it.label;
      if (it.note) b.querySelector('.tm-n').textContent = it.note;
      const t = { it, b, i };
      b.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') this.setHot(i, true); });
      b.addEventListener('pointerleave', () => { if (this.hot === i && document.activeElement !== b) this.setHot(-1); });
      b.addEventListener('focus', () => this.setHot(i, true));
      b.addEventListener('blur', () => { if (this.hot === i) this.setHot(-1); });
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      b.addEventListener('pointerup', (e) => e.stopPropagation());
      b.addEventListener('click', (e) => { e.stopPropagation(); this.pick(i); });
      this.nav.appendChild(b);
      return t;
    });
    this.layout();
  }

  /** The column's place and the title's size for the viewport (the title at a whole-number scale of its pixel art). */
  layout() {
    const W = innerWidth, H = innerHeight, portrait = H > W * 1.15;
    const pad = Math.round(Math.max(24, Math.min(W, H) * 0.06));
    const left = portrait ? pad : Math.round(Math.max(pad, (W - H * 16 / 9) / 2 + pad)); // (ultrawide: inside a 16:9 frame)
    const maxW = portrait ? W - pad * 2 : Math.min(W * 0.34, H >= 1300 ? 1000 : 700);
    const maxH = portrait ? H * 0.22 : H * (H >= 1300 ? 0.3 : 0.28);
    const P = pickTitle(this.meta, maxW, maxH, 60);
    const s = P?.s || 1, size = P?.size;
    const tw = size ? size.w * s : 300, th = size ? size.h * s : 130;
    if (size) {
      for (const im of this.titleEl.querySelectorAll('img')) { if (im.src !== size.url) im.src = size.url; im.style.width = `${tw}px`; im.style.height = `${th}px`; }
      this.titleEl.style.width = `${tw}px`; this.titleEl.style.height = `${th}px`;
      this.titleEl.style.setProperty('--ts', `${s}px`);
    }
    this.col.style.left = `${left}px`;
    this.col.style.width = `${Math.max(tw, Math.round(280 * Math.max(0.8, Math.min(2, H / 1080))))}px`;
    this.el.classList.toggle('portrait', portrait);
    // the column sits a little above the middle; it never runs off the bottom
    const k = Math.max(0.8, Math.min(2, H / 1080)); // (the UI scale, src/ui/scale.js)
    const navH = this.nav.offsetHeight || this.tags.length * 44 * k;
    const total = th + 28 * k + navH;
    const top = portrait ? Math.max(pad, H - pad - total) : Math.max(pad * 0.8, Math.min(H * 0.12, H - pad - total));
    this.col.style.top = `${Math.round(top)}px`;
    this.titleBox = { x: left, y: top, w: tw, h: th };
  }

  /** One frame: the column and the title lean toward the cursor (springs), the title floats. */
  tick() {
    const now = performance.now(), dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000)); this.last = now; this.t += dt;
    if (this.el.classList.contains('off') && !this.el.classList.contains('leaving')) return;
    const px = pointer.x / innerWidth * 2 - 1, py = pointer.y / innerHeight * 2 - 1;
    this.tiltY.to = this.enabled ? 8 + px * 5 : 8;
    this.tiltX.to = this.enabled ? -py * 3 : 0;
    this.tiltX.step(dt); this.tiltY.step(dt);
    const ry = Math.round(this.tiltY.x * 20) / 20, rx = Math.round(this.tiltX.x * 20) / 20;
    const fy = Math.round(Math.sin(this.t * 0.9) * 4 * 10) / 10, fr = Math.round(Math.sin(this.t * 0.55) * 0.6 * 100) / 100;
    const key = `${ry}|${rx}|${fy}|${fr}`;
    if (key === this.key0) return;
    this.key0 = key;
    this.col.style.transform = `perspective(1100px) rotateY(${ry}deg) rotateX(${rx}deg)`;
    this.titleEl.style.transform = `translate3d(0, ${fy}px, 40px) rotate(${fr}deg)`;
    const ts = parseFloat(this.titleEl.style.getPropertyValue('--ts')) || 1;
    this.titleEl.style.setProperty('--sx', `${Math.round((4 - px * 3) * ts)}px`);
    this.titleEl.style.setProperty('--sy', `${Math.round((6 - py * 2) * ts - fy * 0.5)}px`);
  }

  setHot(i, sound = false) {
    if (i === this.hot) return;
    const prev = this.tags[this.hot];
    if (prev) prev.b.classList.remove('hot');
    this.hot = i;
    const t = this.tags[i];
    if (!t) { this.opts.onHover?.(null); return; }
    t.b.classList.add('hot');
    if (sound && this.enabled) sfx('uiBeep', { f: midi(NOTES[i % NOTES.length]), vol: 0.22 });
    this.opts.onHover?.(t.it.id);
  }

  focus(id) { const t = this.tags.find((x) => x.it.id === id); t?.b.focus({ preventScroll: true }); }

  key(e) {
    if (!this.enabled || this.el.classList.contains('off')) return;
    if (document.querySelector('.overlay:not(.hidden):not(.menu)') || document.querySelector('.ui-modal, .tm-credits')) return;
    const k = e.key, n = this.tags.length;
    if (!n) return;
    if (['ArrowDown', 'ArrowUp', 's', 'w', 'S', 'W'].includes(k)) {
      e.preventDefault();
      const d = k === 'ArrowDown' || k.toLowerCase() === 's' ? 1 : -1;
      const i = this.hot < 0 ? (d > 0 ? 0 : n - 1) : (this.hot + d + n) % n;
      this.tags[i].b.focus({ preventScroll: true });
    } else if ((k === 'Enter' || k === ' ') && this.hot >= 0 && document.activeElement !== this.tags[this.hot].b) {
      e.preventDefault(); this.pick(this.hot);
    }
  }

  pick(i) {
    const t = this.tags[i];
    if (!t || !this.enabled) return;
    sfx('uiClick', { vol: 0.5 });
    this.opts.onPick?.(t.it.id, t);
  }

  /** The picked line flashes in the accent. */
  stamp(id) {
    const t = this.tags.find((x) => x.it.id === id);
    if (!t) return Promise.resolve();
    t.b.classList.add('stamped');
    return new Promise((res) => setTimeout(res, 260));
  }

  unstamp() { for (const t of this.tags) t.b.classList.remove('stamped'); }

  /** Shown (the idle menu), or tucked away (a panel, the dressing room, the way into the game). */
  show(on) {
    this.enabled = on;
    this.el.classList.toggle('off', !on);
    if (on) { this.el.classList.remove('leaving'); this.unstamp(); this.key0 = ''; }
    if (!on) this.setHot(-1);
  }

  /** On the way into the game: the lines fly out one by one, the title lifts away. */
  leave() { this.enabled = false; this.setHot(-1); this.el.classList.add('leaving'); }

  dispose() {
    cancelAnimationFrame(this.raf);
    removeEventListener('resize', this.onResize);
    removeEventListener('keydown', this.onKey);
    this.el.remove();
  }
}

/** A small dialog with two answers (Esc / a click outside is no). Resolves true for yes. */
export function confirmSlip({ title, body, yes = 'Yes', no = 'No', danger = true } = {}) {
  return new Promise((res) => {
    const wrap = document.createElement('div');
    wrap.className = 'ui-modal';
    wrap.innerHTML = `<div class="ui-dialog" role="dialog" aria-modal="true"><h2></h2><p></p>
      <div class="btns"><button class="ui-btn no"></button><button class="ui-btn yes${danger ? ' danger' : ''}"></button></div></div>`;
    wrap.querySelector('h2').textContent = title;
    wrap.querySelector('p').textContent = body;
    wrap.querySelector('.no').textContent = no;
    wrap.querySelector('.yes').textContent = yes;
    document.body.appendChild(wrap);
    sfx('uiClick', { vol: 0.4 });
    const done = (v) => {
      removeEventListener('keydown', onKey, true);
      wrap.classList.add('out');
      setTimeout(() => wrap.remove(), 200);
      sfx('uiClick', { vol: 0.5 });
      res(v);
    };
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); } };
    addEventListener('keydown', onKey, true);
    for (const ev of ['pointerdown', 'pointerup']) wrap.addEventListener(ev, (e) => e.stopPropagation());
    wrap.addEventListener('click', (e) => { if (e.target === wrap) done(false); });
    wrap.querySelector('.no').addEventListener('click', () => done(false));
    wrap.querySelector('.yes').addEventListener('click', () => done(true));
    setTimeout(() => wrap.querySelector('.no').focus({ preventScroll: true }), 60);
  });
}
