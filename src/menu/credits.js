// Credits: film-style rolling credits, floating pixel text on a darkened screen, from CREDITS.md (every song, sound, photo
// and font, with its author and licence), headed with the 3D title (at a whole-number scale), each section under a red
// enamel plate, ending on a thank you.
// It scrolls by itself; the wheel, a drag or the arrow keys take over for a moment. Esc / the close cross / a click
// beside it closes it.   openCredits() -> Promise (resolves on close)
import raw from '../../CREDITS.md?raw';
import { audio } from '../core/audio.js';
import { loadTitle, pickTitle } from './logo.js';
import { installPhys } from '../ui/phys.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ESC[c]);
const sfx = (n, o = {}) => { try { audio.init(); audio.play(n, o); } catch { /* audio not ready */ } };

/** CREDITS.md -> [{ head, items: [{ title, author, lic }] }] */
function parse(md) {
  const out = [];
  let sec = null, item = null;
  for (const line of md.split('\n')) {
    const l = line.trim();
    if (l.startsWith('## ')) {
      const head = l.slice(3).replace(/\s*\(.*\)\s*$/, '');
      if (/^licen[cs]es$/i.test(head)) { sec = null; continue; }
      sec = { head, items: [] }; out.push(sec); item = null;
    } else if (l.startsWith('### ') && sec) {
      item = { title: l.slice(4), author: '', lic: '' }; sec.items.push(item);
    } else if (item && l.startsWith('- Author:')) item.author = l.slice(9).trim();
    else if (item && l.startsWith('- Licence:')) item.lic = l.slice(10).replace(/\s*\(.*$/, '').replace(/^listed by the author as /, '').trim();
  }
  return out.filter((s) => s.items.length);
}

const short = (lic) => (/free to use/i.test(lic) ? 'Free to use' : lic.replace(/ 1\.0$/, ''));

export function openCredits() {
  installPhys();
  return new Promise((resolve) => {
    const secs = parse(raw);
    const wrap = document.createElement('div');
    wrap.className = 'tm-credits';
    const rows = secs.map((s) => `<div class="rc-h">${esc(s.head)}</div>` + s.items.map((it) =>
      `<div class="rc-row"><b>${esc(it.title)}</b>${it.author ? `<small>${esc(it.author)}</small>` : ''}<i>${esc(short(it.lic))}</i></div>`).join('')).join('');
    wrap.innerHTML = `<div class="tm-roll"><div class="tm-receipt">
      <div class="rc-logo"></div>
      <div class="rc-jp">ガチャ・ガレージ</div>
      <div class="rc-c">With thanks to the people who made the sounds, songs, photos and letters in this game</div>
      ${rows}
      <div class="rc-h">Made with</div>
      <div class="rc-row"><b>three.js</b><i>MIT</i></div>
      <div class="rc-row"><b>Vite</b><i>MIT</i></div>
      <div class="rc-row"><b>DotGothic16</b><small>Fontworks</small><i>OFL</i></div>
      <div class="rc-total">Thank you for playing</div>
    </div></div>
    <button class="tm-x" aria-label="Close"></button>`;
    document.body.appendChild(wrap);
    loadTitle().then((m) => {
      const box = wrap.querySelector('.rc-logo');
      const P = pickTitle(m, Math.min(box?.offsetWidth || 400, innerWidth * 0.8), innerHeight * 0.26);
      if (!P || !box) return;
      const im = new Image(); im.src = P.size.url; im.alt = 'Gacha Garage';
      im.style.cssText = `display:block;margin:0 auto;image-rendering:pixelated;width:${P.size.w * P.s}px;height:${P.size.h * P.s}px`;
      box.appendChild(im);
    });
    const roll = wrap.querySelector('.tm-roll'), rec = wrap.querySelector('.tm-receipt');
    sfx('uiClick', { vol: 0.4 });
    let y = innerHeight * 0.55, hold = 0.8, drag = null, last = performance.now(), raf = 0, closed = false;
    const maxY = () => -(rec.offsetHeight - innerHeight * 0.6);
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (hold > 0) hold -= dt; else if (!drag) y -= dt * 38;
      y = Math.max(maxY(), Math.min(innerHeight * 0.55, y));
      rec.style.transform = `translateY(${Math.round(y / 2) * 2}px)`;
    };
    raf = requestAnimationFrame(frame);
    const close = () => {
      if (closed) return; closed = true;
      cancelAnimationFrame(raf);
      removeEventListener('keydown', onKey, true);
      wrap.classList.add('out');
      sfx('uiClick', { vol: 0.3 });
      setTimeout(() => { wrap.remove(); resolve(); }, 220);
    };
    const onKey = (e) => {
      if (e.key === 'Escape' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'PageDown' || e.key === 'PageUp' || e.key === ' ') {
        e.preventDefault(); e.stopPropagation();
        y += (e.key === 'ArrowUp' || e.key === 'PageUp' ? 1 : -1) * (e.key.startsWith('Page') || e.key === ' ' ? innerHeight * 0.6 : 60); hold = 2;
      }
    };
    addEventListener('keydown', onKey, true);
    wrap.addEventListener('wheel', (e) => { e.preventDefault(); y -= e.deltaY; hold = 2; }, { passive: false });
    wrap.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (e.target.closest('.tm-receipt')) { drag = { y0: e.clientY, from: y }; roll.setPointerCapture?.(e.pointerId); } });
    wrap.addEventListener('pointermove', (e) => { if (drag) { y = drag.from + (e.clientY - drag.y0); hold = 2; } });
    wrap.addEventListener('pointerup', (e) => { e.stopPropagation(); const moved = drag && Math.abs(e.clientY - drag.y0) > 6; drag = null; if (!moved && !e.target.closest('.tm-receipt')) close(); });
    wrap.querySelector('.tm-x').addEventListener('click', (e) => { e.stopPropagation(); close(); });
    setTimeout(() => wrap.querySelector('.tm-x').focus({ preventScroll: true }), 50);
  });
}
