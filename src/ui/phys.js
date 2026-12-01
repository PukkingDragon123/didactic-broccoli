// The UI's interaction kit: the pointer and the parallax it drives (--mx / --my on <html>, -1..1, read by the panels and
// the HUD in src/ui/modern.css to tilt toward the cursor), a damped spring for eased motion, soft UI sounds on press and
// hover, keyboard / gamepad focus for open panels, and panels that ease shut instead of vanishing. No textures: the UI
// is drawn by CSS (src/ui/modern.css).
//   installPhys()            parallax, press feedback, keyboard / gamepad focus for open panels (once)
//   new Spring(k, c)         .x .v .to   step(dt) -> x            (a damped spring for swings and tilts)
//   dust(x, y, { n, s, spread, up })   pixel-art dust puffs at a screen point (kept for world-ish moments)
//   knock(kind, vol)         'wood' | 'press' | 'tin' | 'chain' | 'hover'
//   pointer                  { x, y, vx, vy } (screen px, px/s)
import './phys.css';
import './modern.css';
import { audio } from '../core/audio.js';
import { art, hex } from '../menu/pixel.js';

const play = (n, o = {}) => { try { audio.init(); audio.play(n, o); } catch { /* audio not ready */ } };

/** The kit's sounds: hollow wood, a pressed plate (click + knock), tin, a chain's rattle, a soft hover tap. */
export function knock(kind = 'wood', vol = 1) {
  if (kind === 'press') { play('uiClick', { vol: 0.55 * vol }); play('capsuleHit', { mat: 'wood', speed: 2.2, vol: 0.55 * vol }); }
  else if (kind === 'wood') play('capsuleHit', { mat: 'wood', speed: 1.2, vol: 0.32 * vol });
  else if (kind === 'tin') play('capsuleHit', { mat: 'metal', speed: 1.1, vol: 0.28 * vol });
  else if (kind === 'chain') { play('coinClink', { v: 0.7 * vol }); setTimeout(() => play('coinClink', { v: 0.45 * vol }), 70); }
  else if (kind === 'hover') play('uiHover', { vol: 0.8 * vol });
}

/** A damped spring (semi-implicit Euler, stable at any frame rate up to 1/20 s). */
export class Spring {
  constructor(k = 90, c = 10, x = 0) { this.k = k; this.c = c; this.x = x; this.v = 0; this.to = x; }
  step(dt) {
    if (!(dt > 0)) return this.x;
    dt = Math.min(dt, 0.05);
    for (let i = 0; i < 2; i++) { this.v += (-(this.x - this.to) * this.k - this.v * this.c) * dt / 2; this.x += this.v * dt / 2; }
    if (!Number.isFinite(this.x) || Math.abs(this.x - this.to) > 400) { this.x = this.to; this.v = 0; }
    return this.x;
  }
  get still() { return Math.abs(this.v) < 0.002 && Math.abs(this.x - this.to) < 0.002; }
}

// ------------------------------------------------------------------ the pointer, and the parallax it drives
export const pointer = { x: innerWidth / 2, y: innerHeight / 2, vx: 0, vy: 0, t: 0 };
let paraQueued = false;
function onPointer(e) {
  const t = performance.now(), dt = Math.max(8, t - pointer.t) / 1000;
  pointer.vx = pointer.vx * 0.5 + ((e.clientX - pointer.x) / dt) * 0.5;
  pointer.vy = pointer.vy * 0.5 + ((e.clientY - pointer.y) / dt) * 0.5;
  pointer.x = e.clientX; pointer.y = e.clientY; pointer.t = t;
  if (paraQueued) return;
  paraQueued = true;
  requestAnimationFrame(() => {
    paraQueued = false;
    const r = document.documentElement.style;
    r.setProperty('--mx', (Math.round((pointer.x / innerWidth * 2 - 1) * 20) / 20).toFixed(2));
    r.setProperty('--my', (Math.round((pointer.y / innerHeight * 2 - 1) * 20) / 20).toFixed(2));
  });
}

// ------------------------------------------------------------------ pixel dust
// 4 frames of 8 x 8 texels, hand-placed: a puff that opens, thins and breaks up ('a' light dust, 'b' its shade)
const PUFF = [
  ['........', '........', '...ab...', '..aaab..', '..aabb..', '...bb...', '........', '........'],
  ['........', '..a.ab..', '.aaa.ab.', '.a....b.', '.ab...b.', '..bb.b..', '...b....', '........'],
  ['.a....b.', '........', 'a......b', '........', '........', 'b......b', '........', '..b..b..'],
  ['a.......', '.......b', '........', '........', '........', '........', 'b.......', '.....b..'],
];
const CHIP = [['........', '........', '...ab...', '...bb...', '........', '........', '........', '........']];
let dustURL = null;
function dustSheet() {
  if (dustURL) return dustURL;
  const a = art(40, 8), C = { a: hex(0xc8b490), b: hex(0x8a7454) };
  [...PUFF, CHIP[0]].forEach((f, k) => f.forEach((row, y) => [...row].forEach((ch, x) => { if (C[ch]) a.px(k * 8 + x, y, C[ch]); })));
  const c = document.createElement('canvas'); c.width = 40; c.height = 8;
  c.getContext('2d').putImageData(new ImageData(a.data, 40, 8), 0, 0);
  dustURL = c.toDataURL();
  return dustURL;
}
let fxLayer = null;
/** A few dust puffs (and wood chips that drop) around a screen point. */
export function dust(x, y, { n = 4, s = 2, spread = 30, up = 1, chips = 2 } = {}) {
  if (!fxLayer) { fxLayer = document.createElement('div'); fxLayer.id = 'ph-fx'; document.body.appendChild(fxLayer); }
  const url = dustSheet();
  for (let i = 0; i < n + chips; i++) {
    const chip = i >= n, el = document.createElement('i');
    el.className = chip ? 'ph-dust chip' : 'ph-dust';
    const dx = (Math.random() * 2 - 1) * spread, dy = chip ? 20 + Math.random() * 30 : -(6 + Math.random() * 14) * up;
    el.style.cssText = `left:${Math.round(x + (Math.random() * 2 - 1) * spread * 0.4)}px;top:${Math.round(y)}px;--u:${s}px;--dx:${Math.round(dx)}px;--dy:${Math.round(dy)}px;background-image:url(${url});animation-delay:${Math.round(Math.random() * 60)}ms`;
    el.addEventListener('animationend', () => el.remove(), { once: true });
    fxLayer.appendChild(el);
  }
}

// ------------------------------------------------------------------ press feedback (delegated)
const PRESS = '.ph-press, #pause button, #share .panel button, .ui-btn, .tm-item, #hotbar .slot';
function onDown(e) {
  const b = e.target.closest?.(PRESS);
  if (!b || b.disabled) return;
  b.classList.add('ph-down');
  if (!b.matches('#hotbar .slot')) play('uiClick', { vol: 0.45 });
  const up = () => { b.classList.remove('ph-down'); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); };
  addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
}
let lastHover = null;
function onOver(e) {
  const b = e.target.closest?.('#pause button, #share .panel button, .ui-btn, .tm-item, .ph-press');
  if (b === lastHover) return;
  lastHover = b;
  if (b && e.pointerType !== 'touch') knock('hover', 0.45);
}

// ------------------------------------------------------------------ keyboard / gamepad focus inside open panels
const openPanel = () => ['pause', 'share'].map((id) => document.getElementById(id)).find((el) => el && !el.classList.contains('hidden'))
  || document.querySelector('.ui-modal') || document.querySelector('.tm-credits');
const focusables = (root) => [...root.querySelectorAll('button, input, select, textarea, [tabindex="0"]')].filter((el) => !el.disabled && el.offsetParent !== null && !el.closest('.hidden'));
function moveFocus(d) {
  const P = openPanel();
  if (!P) return false;
  const F = focusables(P);
  if (!F.length) return false;
  const i = F.indexOf(document.activeElement);
  const n = F[i < 0 ? (d > 0 ? 0 : F.length - 1) : (i + d + F.length) % F.length];
  n.focus({ preventScroll: false });
  return true;
}
function onKey(e) {
  if (!openPanel()) return;
  const a = document.activeElement, k = e.key;
  if (k !== 'ArrowDown' && k !== 'ArrowUp') return;
  if (a?.tagName === 'SELECT' || a?.tagName === 'TEXTAREA') return;
  if (moveFocus(k === 'ArrowDown' ? 1 : -1)) e.preventDefault();
}
// a pad: d-pad / left stick = arrow keys, A = Enter (click), B = Escape; only while a menu or panel is up
const pad = { held: {}, t: 0 };
const keyTo = (key) => {
  const t = document.activeElement && document.activeElement !== document.body ? document.activeElement : window;
  const ev = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  t.dispatchEvent(ev);
  if (key === 'Enter' && !ev.defaultPrevented && document.activeElement?.matches?.('button')) document.activeElement.click();
  if ((key === 'ArrowLeft' || key === 'ArrowRight') && document.activeElement?.type === 'range') {
    const r = document.activeElement; r.value = +r.value + (key === 'ArrowRight' ? 1 : -1) * (+r.step || 0.05) * 4; r.dispatchEvent(new Event('input', { bubbles: true }));
  }
};
function pollPad(t) {
  requestAnimationFrame(pollPad);
  const P = navigator.getGamepads?.() || [];
  const g = [...P].find((p) => p && p.connected);
  if (!g) return;
  const title = document.querySelector('#title .tm:not(.off):not(.leaving)') && !document.querySelector('.dr-root, #dressing:not(.hidden)');
  if (!openPanel() && !title) return;
  const ax = g.axes[0] || 0, ay = g.axes[1] || 0, B = (i) => !!g.buttons[i]?.pressed;
  const want = { ArrowUp: B(12) || ay < -0.55, ArrowDown: B(13) || ay > 0.55, ArrowLeft: B(14) || ax < -0.55, ArrowRight: B(15) || ax > 0.55, Enter: B(0), Escape: B(1) };
  for (const [k, on] of Object.entries(want)) {
    const h = pad.held[k];
    if (on && (!h || (k.startsWith('Arrow') && t - h > 340))) {
      pad.held[k] = h ? t - 240 : t; // auto-repeat for the arrows
      if (k.startsWith('Arrow') && openPanel() && (k === 'ArrowUp' || k === 'ArrowDown') && document.activeElement?.tagName !== 'SELECT') moveFocus(k === 'ArrowDown' ? 1 : -1);
      else keyTo(k);
    } else if (!on) delete pad.held[k];
  }
}

// ------------------------------------------------------------------ panels swing shut instead of vanishing
// (#pause / #share are hidden by a class from many places: when it goes on, it's held off for the closing swing)
function closeSwing(id) {
  const el = document.getElementById(id);
  if (!el) return;
  let busy = false;
  new MutationObserver(() => {
    if (busy || !el.classList.contains('hidden') || el.dataset.phWas !== '1') { el.dataset.phWas = el.classList.contains('hidden') ? '0' : '1'; return; }
    busy = true;
    el.classList.remove('hidden'); el.classList.add('ph-closing');
    setTimeout(() => { el.classList.remove('ph-closing'); el.classList.add('hidden'); el.dataset.phWas = '0'; busy = false; }, 220);
  }).observe(el, { attributes: true, attributeFilter: ['class'] });
  el.dataset.phWas = el.classList.contains('hidden') ? '0' : '1';
}


/** Once: the parallax, the press feedback and the focus helpers. */
let installed = false;
export function installPhys() {
  if (installed) return;
  installed = true;
  addEventListener('pointermove', onPointer, { passive: true });
  addEventListener('pointerdown', onDown, true);
  addEventListener('pointerover', onOver, { passive: true });
  addEventListener('keydown', onKey);
  document.body.classList.add('ui-modern');
  closeSwing('pause'); closeSwing('share');
  requestAnimationFrame(pollPad);
}
