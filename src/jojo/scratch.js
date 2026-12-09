// The Morio Jumbo scratch card Ken-chan gives you for finding his Harvests: a pixel-art lottery card held up in front
// of you; drag across the three silver panels to scratch the latex off (it comes away in pixel flakes), three of a
// kind wins. Ken's card is a winner: 10,000 YEN x 3, the money goes straight into your cash.
//   openScratch(game, { prize, onDone }) -> Promise<prize>      (one at a time)
// Drawn at the screen's own pixels: the card's art on a whole-pixel grid (k screen px to an art pixel), the lettering in
// GG Display and Alagard at whole multiples of their grids, the stub's raffle ticket from the pixel kit.
import { drawGgd, ggdWidth } from '../gfx/ggd.js';
import { drawPx, textWPx } from '../gfx/pixfont.js';
import { loadPixelKit, pkCanvas } from '../ui/pixelkit.js';
import { audio, SOUNDS } from '../core/audio.js';

// a scratch: a few dry clicks of latex
SOUNDS.jjScratch ||= (a, t, o) => { for (let i = 0; i < 3; i++) a.burst(o, t + i * 0.025, { dur: 0.02, vol: 0.05, type: 'bandpass', f: 2600 + Math.random() * 1800, q: 2 }); };

const W = 200, H = 136; // the card in art pixels
const BAN = 92; // the strip under the panels: how to play, then the WINNER banner
const BOX = [[66, 44], [108, 44], [150, 44]], BW = 38, BH = 44; // the three panels (art px)
const C = {
  ink: '#1c1418', cream: '#f2e4c2', cream2: '#e4d0a4', red: '#c43a2c', red2: '#8e2620', gold: '#f0c04a', gold2: '#b8862c',
  silver: '#b4b8c2', silver2: '#9298a4', silver3: '#d8dce2', blue: '#2a4a8a', shadow: 'rgba(10,6,8,0.55)',
};

let open = null;

export function openScratch(game, { prize = 10000, onDone = null } = {}) {
  if (open) return open.promise;
  const g = game;
  const el = document.createElement('div');
  el.id = 'jj-scratch';
  el.style.cssText = 'position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:rgba(8,6,10,0.62);cursor:crosshair;';
  const cv = document.createElement('canvas');
  cv.style.cssText = 'image-rendering:pixelated;touch-action:none;';
  el.appendChild(cv);
  document.body.appendChild(el);
  const x = cv.getContext('2d');
  const k = Math.max(2, Math.floor(Math.min((innerWidth * 0.84) / W, (innerHeight * 0.86) / H)));
  // the lettering's grid multiples: small type and the big GG Display words (whole multiples of the 16 px grids)
  const ts = Math.max(1, Math.round(k / 3)), tb = Math.max(1, Math.round(k / 2));
  cv.width = W * k; cv.height = H * k;
  // the latex: one cell per art pixel inside the panels (1 = still covered)
  const latex = BOX.map(() => new Uint8Array(BW * BH).fill(1));
  const left = BOX.map(() => BW * BH);
  let won = false, last = 0, down = false;
  const R = (ax, ay, w, h, col) => { x.fillStyle = col; x.fillRect(ax * k, ay * k, w * k, h * k); };

  const card = () => {
    x.clearRect(0, 0, cv.width, cv.height);
    // the hard drop shadow, then the card with its corners cut a pixel
    R(4, 4, W - 4, H - 4, C.shadow);
    R(1, 0, W - 6, H - 4, C.ink); R(0, 1, W - 4, H - 6, C.ink);
    R(1, 1, W - 6, H - 6, C.cream);
    // a printed guilloche border: two inset rules, the inner one broken every few pixels
    R(4, 4, W - 12, 1, C.red); R(4, H - 9, W - 12, 1, C.red); R(4, 4, 1, H - 12, C.red); R(W - 9, 4, 1, H - 12, C.red);
    for (let i = 7; i < W - 10; i += 4) { R(i, 6, 2, 1, C.cream2); R(i, H - 11, 2, 1, C.cream2); }
    // the header band
    R(5, 5, W - 14, 26, C.red); R(5, 30, W - 14, 1, C.red2);
    for (let i = 6; i < W - 10; i += 3) R(i, 6, 1, 1, '#d4523e');
    const title = 'MORIO JUMBO', tw = ggdWidth(title, tb);
    drawGgd(x, title, (W / 2 + 22) * k - tw / 2 + tb * 2, 10 * k + tb * 2, { s: tb, col: C.red2 });
    drawGgd(x, title, (W / 2 + 22) * k - tw / 2, 10 * k, { s: tb, col: C.gold });
    // the stub on the left: the kit's raffle ticket, the serial and a perforation
    const raf = pkCanvas('raffle', 0, 1);
    if (raf.width > 1) { x.imageSmoothingEnabled = false; x.drawImage(raf, 12 * k, 40 * k, raf.width * k, raf.height * k); }
    drawPx(x, 'No.', 10 * k, 14 * k, { s: ts, col: C.cream });
    drawPx(x, '0817', 10 * k, 22 * k, { s: ts, col: C.gold });
    for (let y = 8; y < H - 10; y += 3) R(48, y, 1, 2, C.cream2);
    // the rules
    drawPx(x, 'MATCH 3 AMOUNTS TO WIN THAT PRIZE', 56 * k, 35 * k, { s: ts, col: C.blue });
    // under the panels: what they hide
    BOX.forEach(([bx, by]) => {
      R(bx - 1, by - 1, BW + 2, BH + 2, C.ink);
      R(bx, by, BW, BH, '#fbf3dc');
      for (let i = 0; i < BW; i += 4) R(bx + i, by + BH - 4, 2, 2, C.cream2);
      const s = ts * 1, amt = (prize / 1000).toLocaleString('en-US') + ',000';
      const w = ggdWidth(prize >= 10000 ? '10,000' : amt, s);
      drawGgd(x, prize >= 10000 ? '10,000' : amt, (bx + BW / 2) * k - w / 2, (by + 10) * k, { s, col: C.red });
      const yw = textWPx('YEN', ts);
      drawPx(x, 'YEN', (bx + BW / 2) * k - yw / 2, (by + 22) * k, { s: ts, col: C.ink });
      const note = pkCanvas('note10000', 0, 1);
      if (note.width > 1) { const sk = Math.max(1, Math.floor(((BW - 4) * k) / note.width)); x.imageSmoothingEnabled = false; x.drawImage(note, Math.round((bx + BW / 2) * k - (note.width * sk) / 2), (by + 30) * k, note.width * sk, note.height * sk); }
    });
    // how to play (the WINNER banner covers it once you've won)
    const how = 'SCRATCH OFF ALL THREE PANELS WITH A COIN', hw = textWPx(how, ts);
    drawPx(x, how, (W / 2 + 26) * k - hw / 2, (BAN + 9) * k, { s: ts, col: C.red2 });
    // the small print
    drawPx(x, 'MORIO CITY LOTTERY  -  DRAW CLOSES 31 AUG', 56 * k, (H - 17) * k, { s: ts, col: '#6a5a48' });
  };

  const paintLatex = () => {
    BOX.forEach(([bx, by], i) => {
      const L = latex[i];
      for (let yy = 0; yy < BH; yy++) for (let xx = 0; xx < BW; xx++) {
        if (!L[yy * BW + xx]) continue;
        // a silver latex panel: stippled, a lighter rim at the top-left, a darker one bottom-right
        const edgeHi = xx === 0 || yy === 0, edgeLo = xx === BW - 1 || yy === BH - 1;
        const col = edgeHi ? C.silver3 : edgeLo ? C.silver2 : ((xx * 7 + yy * 13) % 9 === 0 ? C.silver3 : (xx + yy) % 5 === 0 ? C.silver2 : C.silver);
        R(bx + xx, by + yy, 1, 1, col);
      }
      // the printed coin mark on each panel, only where it's still covered
      if (left[i] > BW * BH * 0.85) {
        const cx = bx + BW / 2, cy = by + BH / 2;
        for (let yy = -5; yy <= 5; yy++) for (let xx = -5; xx <= 5; xx++) { const d = Math.hypot(xx, yy); if (d > 4.4 && d < 5.6) R(cx + xx, cy + yy, 1, 1, C.silver2); }
      }
    });
  };

  const draw = () => { card(); paintLatex(); if (won) banner(); };

  const banner = () => {
    const t1 = 'WINNER!', s = tb, w = ggdWidth(t1, s), cx = (W / 2 + 26) * k, y = (BAN + 7) * k;
    R(56, BAN, W - 66, 26, C.ink); R(57, BAN + 1, W - 68, 24, C.gold); R(57, BAN + 24, W - 68, 1, C.gold2);
    drawGgd(x, t1, cx - w / 2 + tb * 2, y + tb * 2, { s, col: C.gold2 });
    drawGgd(x, t1, cx - w / 2, y, { s, col: C.red });
  };

  const scratchAt = (ev) => {
    const r = cv.getBoundingClientRect();
    const ax = ((ev.clientX - r.left) / r.width) * W, ay = ((ev.clientY - r.top) / r.height) * H;
    let hit = false;
    BOX.forEach(([bx, by], i) => {
      const lx = Math.floor(ax - bx), ly = Math.floor(ay - by);
      if (lx < -3 || ly < -3 || lx > BW + 2 || ly > BH + 2) return;
      // a coin's edge: a 5 x 5 brush with ragged corners
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        if (Math.abs(dx) + Math.abs(dy) > 3 && Math.random() < 0.7) continue;
        const X = lx + dx, Y = ly + dy;
        if (X < 0 || Y < 0 || X >= BW || Y >= BH) continue;
        const j = Y * BW + X;
        if (latex[i][j]) { latex[i][j] = 0; left[i]--; hit = true; }
      }
    });
    if (!hit) return;
    const now = performance.now();
    if (now - last > 70) { last = now; try { audio.play('jjScratch', { vol: 0.8 }); } catch { /* */ } }
    // a panel mostly scratched: the rest flakes off on its own
    BOX.forEach((_, i) => { if (left[i] > 0 && left[i] < BW * BH * 0.35) { latex[i].fill(0); left[i] = 0; try { audio.play('pop', { vol: 0.3 }); } catch { /* */ } } });
    if (!won && left.every((n) => n === 0)) win();
    draw();
  };

  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  const close = () => {
    if (!open) return;
    open = null;
    el.remove();
    window.removeEventListener('keydown', onKey, true);
    g.uiOpen = false;
    try { g.input.lock(); } catch { /* */ }
    resolve(won ? prize : 0);
    onDone?.(won ? prize : 0);
  };
  const win = () => {
    won = true;
    g.addMoney?.(prize, false, 'lottery');
    try { audio.play('revealRare', { vol: 0.8 }); audio.play('coinDrop', { vol: 0.6, delay: 0.3 }); } catch { /* */ }
    try { g.jojo?.kana.spawn({ kind: 'don', screen: [0.5, 0.2], n: 1, dur: 1.8, size: 1.2, sound: true }); } catch { /* */ }
    g.events?.emit('jj:scratchWon', { prize });
    setTimeout(() => { if (!open?.hold) close(); }, 3200);
  };
  const onKey = (e) => { if (e.code === 'Escape' || (won && (e.code === 'Space' || e.code === 'Enter'))) { e.preventDefault(); e.stopPropagation(); close(); } };
  cv.addEventListener('pointerdown', (e) => { down = true; cv.setPointerCapture?.(e.pointerId); scratchAt(e); });
  cv.addEventListener('pointermove', (e) => { if (down) scratchAt(e); });
  cv.addEventListener('pointerup', () => { down = false; });
  el.addEventListener('pointerdown', (e) => { if (e.target === el && won) close(); });
  window.addEventListener('keydown', onKey, true);
  g.uiOpen = true;
  try { g.input.unlock(); } catch { /* */ }
  loadPixelKit().then(draw);
  draw();
  // reveal(hold, part): scratch `part` panels off (2.5: two and the top half of the third, a coin's ragged line)
  open = {
    promise, close, el, hold: false,
    reveal(hold = false, part = 3) {
      open.hold = hold;
      latex.forEach((L, i) => {
        const f = Math.max(0, Math.min(1, part - i)), rows = Math.round(f * BH);
        if (f >= 1) { L.fill(0); left[i] = 0; return; }
        for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) if (y < rows + ((x * 7) % 5) - 2 && L[y * BW + x]) { L[y * BW + x] = 0; left[i]--; }
      });
      if (!won && left.every((n) => n === 0)) win();
      draw();
    },
  };
  return promise;
}

/** The card that's up (debug / shots): reveal() scratches everything at once. */
export const scratchOpen = () => open;
