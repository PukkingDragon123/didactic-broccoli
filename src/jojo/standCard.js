// The Stand card, shown once the Arrow has awakened your Stand: a dark enamel plate in a riveted tin frame, the Stand's
// portrait (a render of the real model, snapped to the plate's pixel grid), its name in Alagard, its user, and the
// six-axis chart (Power, Speed, Range, Durability, Precision, Potential) with letter grades: pixel lines and a
// dithered fill, never a gradient. ゴゴゴ down the side in DotGothic16. It slides in from the right in six hard steps
// and lands with a shake.
//   showStandCard(game, { render, user, name, stats }) -> Promise (closes on a click / key after a moment); name and
//   stats default to your own Stand's (someone else's Stand: src/fishing/stand.js)
import * as THREE from 'three';
import { drawPx, textWPx } from '../gfx/pixfont.js';
import { audio } from '../core/audio.js';
import { playerName } from '../net/boot.js';

export const STATS = [['POWER', 'C'], ['SPEED', 'A'], ['RANGE', 'B'], ['DURABILITY', 'B'], ['PRECISION', 'A'], ['POTENTIAL', 'A']];
const GRADE = { A: 5, B: 4, C: 3, D: 2, E: 1 };
const W = 240, H = 140;
const C = { ink: '#120c12', plate: '#22203a', plate2: '#2c2a4a', tin: '#a8a49a', tin2: '#d8d2c4', tin3: '#6c6860', gold: '#f2c44a', gold2: '#a8781e', red: '#d8402e', cream: '#efe2c2', violet: '#9a5ad8', grid: '#4a4870', fill: '#e0483a' };

/** A pixel line (Bresenham) on the art grid. */
function line(R, x0, y0, x1, y1, col) {
  x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0;
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let e = dx + dy;
  for (;;) {
    R(x0, y0, 1, 1, col);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * e;
    if (e2 >= dy) { e += dy; x0 += sx; }
    if (e2 <= dx) { e += dx; y0 += sy; }
  }
}
const inPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };

/** A render of the Stand's pose (an offscreen still) for the portrait, or null. */
export function standPortrait(g, asset, rigOf) {
  try {
    const r = rigOf(asset);
    r.play('pose', { loop: false, fade: 0 }); r.mixer.update(1.2);
    r.root.scale.setScalar(0.01);
    const c = g.thumbs.renderObject(r.root, 256, { side: 0.35, up: 0.12, outline: false });
    r.root.removeFromParent();
    return c;
  } catch (e) { console.warn('stand portrait', e); return null; }
}

export function showStandCard(g, { render = null, user = null, name: standName = 'GACHA GARAGE', stats = STATS } = {}) {
  const el = document.createElement('div');
  el.id = 'jj-standcard';
  el.style.cssText = 'position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:rgba(8,6,12,0.7);';
  const cv = document.createElement('canvas');
  cv.style.cssText = 'image-rendering:pixelated;';
  el.appendChild(cv);
  document.body.appendChild(el);
  const k = Math.max(2, Math.floor(Math.min((innerWidth * 0.86) / W, (innerHeight * 0.8) / H)));
  const ts = Math.max(1, Math.round(k / 3));
  cv.width = W * k; cv.height = H * k;
  const x = cv.getContext('2d');
  x.imageSmoothingEnabled = false;
  const R = (ax, ay, w, h, col) => { x.fillStyle = col; x.fillRect(Math.round(ax) * k, Math.round(ay) * k, w * k, h * k); };

  // ---- the tin frame and the enamel plate (hard pixel bevels, rivets, a hard drop shadow)
  R(5, 5, W - 5, H - 5, 'rgba(0,0,0,0.55)');
  R(0, 0, W - 5, H - 5, C.ink);
  R(1, 1, W - 7, H - 7, C.tin);
  R(1, 1, W - 7, 1, C.tin2); R(1, 1, 1, H - 7, C.tin2); R(1, H - 7, W - 7, 1, C.tin3); R(W - 7, 1, 1, H - 7, C.tin3);
  R(6, 6, W - 17, H - 17, C.ink);
  R(7, 7, W - 19, H - 19, C.plate);
  for (let y = 8; y < H - 12; y += 2) for (let xx = 8 + (y % 4 ? 1 : 0); xx < W - 12; xx += 6) R(xx, y, 1, 1, C.plate2);
  for (const [rx, ry] of [[3, 3], [W - 10, 3], [3, H - 10], [W - 10, H - 10]]) { R(rx, ry, 3, 3, C.tin3); R(rx, ry, 2, 2, C.tin2); R(rx + 1, ry + 1, 1, 1, C.ink); }

  // ---- the portrait: a framed window on the left
  const PX = 12, PY = 12, PW = 82, PH = H - 30;
  R(PX - 1, PY - 1, PW + 2, PH + 2, C.gold2); R(PX, PY, PW, PH, '#151326');
  for (let i = 0; i < PW; i += 2) for (let j = (i % 4); j < PH; j += 4) R(PX + i, PY + j, 1, 1, '#1c1a34');
  if (render) {
    // snapped: the render scaled by a whole factor to the plate's grid, centred in the window
    const fit = Math.max(1, Math.floor(Math.min((PW * k) / render.width, (PH * k) / render.height)));
    const dw = render.width * fit, dh = render.height * fit;
    const s = document.createElement('canvas'); s.width = PW * k; s.height = PH * k;
    const sx = s.getContext('2d'); sx.imageSmoothingEnabled = false;
    // down to art pixels first (one sample per art pixel, nearest), then back up: it sits on the same grid as the card
    const small = document.createElement('canvas'); small.width = Math.max(1, Math.round(dw / k)); small.height = Math.max(1, Math.round(dh / k));
    const smx = small.getContext('2d'); smx.imageSmoothingEnabled = true; smx.drawImage(render, 0, 0, small.width, small.height);
    sx.drawImage(small, Math.round((PW * k - small.width * k) / 2 / k) * k, Math.round((PH * k - small.height * k) / 2 / k) * k, small.width * k, small.height * k);
    x.drawImage(s, PX * k, PY * k);
  }
  drawPx(x, 'ゴゴゴゴ', (PX + 2) * k, (PY + PH - 14) * k, { s: ts, col: C.violet });

  // ---- the name and the user
  const NX = 102;
  drawPx(x, 'STAND NAME', NX * k, 12 * k, { s: ts, col: C.tin2 });
  // (the name in Alagard on the card's own grid, inked round with a hard shadow, stepped down to fit the plate)
  const name = standName, ns = textWPx(name, k) <= (W - NX - 14) * k ? k : Math.max(1, Math.round(k * 0.75)), nw = textWPx(name, ns);
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [2, 2], [1, 2], [2, 1]]) drawPx(x, name, NX * k + dx * ns, 20 * k + dy * ns, { s: ns, col: C.ink });
  drawPx(x, name, NX * k, 20 * k, { s: ns, col: C.gold });
  R(NX, 20 + Math.ceil((11 * ns) / k) + 2, Math.ceil(nw / k), 1, C.gold2);
  drawPx(x, 'STAND USER', NX * k, 34 * k, { s: ts, col: C.tin2 });
  drawPx(x, user || playerName?.() || 'The shopkeeper', NX * k, 41 * k, { s: ts, col: C.cream });

  // ---- the chart: six axes, rings for E..A, the stats as a dithered polygon
  const cx = NX + 62, cy = 86, rr = 26; // (small enough that the bottom grade clears the frame)
  const ang = (i) => -Math.PI / 2 + (i * Math.PI * 2) / 6;
  const pt = (i, v) => [cx + Math.cos(ang(i)) * rr * v, cy + Math.sin(ang(i)) * rr * v];
  for (let ring = 1; ring <= 5; ring++) for (let i = 0; i < 6; i++) { const a = pt(i, ring / 5), b = pt((i + 1) % 6, ring / 5); line(R, a[0], a[1], b[0], b[1], ring === 5 ? C.tin : C.grid); }
  for (let i = 0; i < 6; i++) { const a = pt(i, 1); line(R, cx, cy, a[0], a[1], C.grid); }
  const poly = stats.map(([, gr], i) => pt(i, GRADE[gr] / 5));
  for (let yy = cy - rr; yy <= cy + rr; yy++) for (let xx = cx - rr; xx <= cx + rr; xx++) if (inPoly(xx + 0.5, yy + 0.5, poly) && ((xx + yy) % 2 === 0)) R(xx, yy, 1, 1, C.fill);
  for (let i = 0; i < 6; i++) { const a = poly[i], b = poly[(i + 1) % 6]; line(R, a[0], a[1], b[0], b[1], C.red); }
  stats.forEach(([lab, gr], i) => {
    const [lx, ly] = pt(i, 1.3);
    const lw = textWPx(lab, ts) / k;
    const ax = Math.cos(ang(i)) > 0.3 ? lx : Math.cos(ang(i)) < -0.3 ? lx - lw : lx - lw / 2;
    drawPx(x, lab, Math.round(ax) * k, Math.round(ly - 4) * k, { s: ts, col: C.cream });
    const gw = textWPx(gr, ts) / k;
    drawPx(x, gr, Math.round(ax + (Math.cos(ang(i)) < -0.3 ? lw - gw : Math.cos(ang(i)) > 0.3 ? 0 : (lw - gw) / 2)) * k, Math.round(ly + 3) * k, { s: ts, col: C.gold });
  });

  // in: six hard steps from off the right edge, a two-step shake as it lands (never eased)
  try {
    cv.animate([{ transform: 'translateX(110vw)' }, { transform: 'translateX(0)' }], { duration: 300, easing: 'steps(6, end)', fill: 'backwards' });
    cv.animate([{ transform: `translate(${-2 * k}px, ${k}px)` }, { transform: `translate(${2 * k}px, 0)` }, { transform: 'translate(0, 0)' }], { duration: 150, delay: 300, easing: 'steps(3, end)' });
  } catch { /* no Web Animations */ }
  const g0 = performance.now();
  return new Promise((res) => {
    const close = () => {
      if (performance.now() - g0 < 1200) return;
      el.remove();
      window.removeEventListener('keydown', onKey, true);
      el.removeEventListener('pointerdown', close);
      res();
    };
    const onKey = (e) => { e.preventDefault(); e.stopPropagation(); close(); };
    window.addEventListener('keydown', onKey, true);
    el.addEventListener('pointerdown', close);
    try { audio.play('menace', { kind: 'do', vol: 0.8 }); } catch { /* */ }
    showStandCard.close = () => { el.remove(); window.removeEventListener('keydown', onKey, true); res(); };
  });
}
void THREE;
