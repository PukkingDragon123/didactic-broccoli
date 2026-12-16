// The title screen's UI, as real things hanging in the lane: the 3D hand-painted GACHA GARAGE title on two chains from
// the top of the picture (a pendulum that sways, tilts toward the cursor, gets nudged when the cursor brushes it and
// swings hard when clicked, its kana plate swinging under it), and under it one strand of twine with the menu's wooden
// fuda threaded on it, in ONE column (src/menu/tags.js: each plank has its own hand-pixelled icon, never a capsule).
// Each fuda is three layers moved apart for depth: its hard shadow slides with the cursor (parallax), its thick side
// shows under it, the face leans toward the cursor. Hover (mouse, keyboard or pad focus): the plank swings on the twine
// and settles, turns toward you and its lettering warms, with a wooden tap and an 8-bit note. Press: the face sinks into
// its side, a clack, a puff of pixel dust. Pick: a 済 hanko. Never a glow or outline. One rAF loop moves everything with
// springs (src/ui/phys.js), transforms only. Everything sits at a whole-number texel scale chosen so the sign and the
// whole column fit the window (1280 x 720 up to 3440 x 1440 and portrait). There is no Settings or Wardrobe here: the
// settings live in the pause menu, and clicking your character opens the dressing room (src/menu/Menu.js).
//   const ui = new MenuUI(root, { onPick(id), onHover(id) });  ui.setItems([{ id, label, note, icon, primary }]);
//   ui.show(on)  ui.stamp(id) -> Promise  ui.leave()  ui.focus(id)  ui.setHot(i)  ui.dispose()
//   confirmSlip({ title, body, yes, no }) -> Promise<boolean>   (a tin sign that swings down: src/ui/pixui.css .ui-dialog)
import { audio } from '../core/audio.js';
import { loadTitle, pickTitle, paintChain, paintKanaPlate } from './logo.js';
import { paintTag, paintSide, paintShadow, paintHanko, tagMetrics, HOLE, DEPTH } from './tags.js';
import { Spring, dust, knock, pointer, installPhys, artURL } from '../ui/phys.js';

const NOTES = [72, 74, 76, 79, 81, 84, 86, 88]; // a pentatonic run: each fuda has its own blip
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
const sfx = (n, o = {}) => { try { audio.init(); audio.play(n, o); } catch { /* audio not ready */ } };
const WOOD = ['hinoki', 'keyaki', 'sugi'];
const q = (v, step) => Math.round(v / step) * step;
let hankoURL = '';

export class MenuUI {
  constructor(root, opts = {}) {
    installPhys();
    this.root = root;
    this.opts = opts;
    this.el = document.createElement('div');
    this.el.className = 'tm';
    this.el.innerHTML = `<div class="tm-sign" aria-hidden="true"><canvas class="tm-chain"></canvas><canvas class="tm-chain"></canvas>
      <div class="tm-kana"><canvas></canvas></div><div class="tm-title"><img class="sh" alt="" draggable="false"><img class="tt" alt="Gacha Garage" draggable="false"></div></div>
      <nav class="tm-tags" aria-label="Main menu"></nav>`;
    root.appendChild(this.el);
    this.signEl = this.el.querySelector('.tm-sign');
    this.titleEl = this.el.querySelector('.tm-title');
    this.kanaEl = this.el.querySelector('.tm-kana');
    this.chains = [...this.el.querySelectorAll('.tm-chain')];
    this.nav = this.el.querySelector('.tm-tags');
    this.kana = paintKanaPlate();
    try { document.fonts?.load('16px "DotGothic16"', 'ガチャ・ガレージ').then(() => { this.kana = paintKanaPlate(); this.kanaS = 0; this.layout(); }, () => {}); } catch { /* no font loading API */ }
    // the fuda's lettering is cut from Alagard's own pixels: repaint once the font is surely in
    try { document.fonts?.load('16px "Alagard"', 'Continue').then(() => { for (const t of this.tags) t.s = 0; this.layout(); }, () => {}); } catch { /* no font loading API */ }
    this.meta = { sizes: [] };
    loadTitle().then((m) => { this.meta = m; this.layout(); });
    this.items = [];
    this.tags = [];
    this.twines = [];
    this.hot = -1;
    this.enabled = true;
    // the sign's pendulum (degrees), its kana plate's, and the tilt toward the cursor
    this.sw = new Spring(14, 1.6); this.kw = new Spring(30, 2.4); this.tiltX = new Spring(60, 11); this.tiltY = new Spring(60, 11);
    this.t = 0; this.last = performance.now();
    this.onResize = () => this.layout();
    addEventListener('resize', this.onResize);
    this.onKey = (e) => this.key(e);
    addEventListener('keydown', this.onKey);
    // the sign answers the pointer: brushing it pushes it, a click swings it on its chains
    this.onSignDown = (e) => {
      if (!this.enabled || !this.overSign(e.clientX, e.clientY)) return;
      this.sw.v += (e.clientX < this.signMid() ? 1 : -1) * 38;
      knock('chain', 0.9);
      dust(e.clientX, e.clientY, { n: 2, chips: 2, spread: 20, s: this.tagS || 2 });
    };
    addEventListener('pointerdown', this.onSignDown);
    this.loop = () => { this.raf = requestAnimationFrame(this.loop); this.tick(); };
    this.raf = requestAnimationFrame(this.loop);
  }

  setItems(items) {
    this.items = items;
    this.nav.innerHTML = '';
    this.tags = items.map((it, i) => {
      const b = document.createElement('button');
      b.className = 'tm-tag';
      b.type = 'button';
      b.dataset.id = it.id;
      b.setAttribute('aria-label', it.note ? `${it.label}, ${it.note}` : it.label);
      b.style.setProperty('--i', i);
      const rest = [-1.2, 0.8, -0.4, 1.1, -0.9, 0.5, -0.6, 0.9][i % 8];
      b.innerHTML = '<span class="tm-swing"><span class="sh"></span><span class="sd"></span><span class="tm-face"></span><i class="tm-stamp"></i></span>';
      const t = { it, b, i, rest, rot: new Spring(70, 5.5, rest), yaw: new Spring(80, 10), press: new Spring(420, 30), swing: b.firstChild, key: '' };
      t.face = b.querySelector('.tm-face'); t.side = b.querySelector('.sd'); t.shadow = b.querySelector('.sh');
      b.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') this.setHot(i, true); });
      b.addEventListener('pointerleave', () => { if (this.hot === i && document.activeElement !== b) this.setHot(-1); });
      b.addEventListener('focus', () => this.setHot(i, true));
      b.addEventListener('blur', () => { if (this.hot === i) this.setHot(-1); });
      b.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.pressTag(t, true); });
      b.addEventListener('pointerup', (e) => { e.stopPropagation(); this.pressTag(t, false); });
      b.addEventListener('pointercancel', () => this.pressTag(t, false));
      b.addEventListener('click', (e) => { e.stopPropagation(); this.pick(i); });
      this.nav.appendChild(b);
      return t;
    });
    this.layout();
  }

  /** Whole-number pixel scales and positions for the viewport: the biggest sign and fuda that still fit one column. */
  layout() {
    const W = innerWidth, H = innerHeight, portrait = H > W * 1.15;
    const pad = Math.max(16, Math.round(Math.min(W, H) * 0.03));
    const n = this.tags.length;
    // (ultrawide: the sign and the strand stay inside a 16:9 frame)
    const frameL = portrait ? 0 : Math.max(0, Math.round((W - H * 16 / 9) / 2));
    const M = tagMetrics(this.items);
    const Mbare = tagMetrics(this.items.map((it) => ({ ...it, note: '' })));
    // candidates, best first: the fuda's texel scale (bigger on bigger screens), then the title's share of the height
    const want = Math.max(2, Math.min(4, Math.round(H / 380)));
    const plans = [];
    for (let s = want; s >= 2; s--) for (const th of portrait ? [0.22, 0.17] : [0.3, 0.25, 0.2]) plans.push({ s, th });
    plans.push({ s: 2, th: 0.14 }, { s: 1, th: 0.14 });
    let L = null;
    for (const p of plans) {
      const P = pickTitle(this.meta, portrait ? W * 0.9 : Math.min(W * 0.42, H >= 1300 ? 1100 : 760), H * p.th, H >= 1300 ? 40 : 130);
      const s = P?.s || 2, size = P?.size;
      const tw = size ? size.w * s : 300, th = size ? size.h * s : 120;
      const top = Math.round(Math.max(pad * 0.8, H * 0.03));
      const ks = Math.max(2, Math.min(4, s + 1)), kh = this.kana.art.h * ks;
      const ky = top + th - Math.round(4 * s);
      const tagS = p.s, gap = Math.round(tagS * 4);
      // notes go before the fuda get too wide for the screen
      const Mx = M.w * tagS > W * (portrait ? 0.86 : 0.6) ? Mbare : M;
      const tagH = Mx.h * tagS, stepY = tagH + DEPTH * tagS + gap;
      let top0 = ky + kh + gap * 2;
      const colH = n * stepY - gap + tagS * 6;
      if (portrait) top0 = Math.max(top0, H - pad - colH - Math.round(H * 0.02));
      L = { P, s, size, tw, th, top, ks, kh, ky, tagS, gap, Mx, tagH, stepY, top0 };
      if (top0 + colH <= H - pad * 0.6) break;
    }
    const { s, size, tw, th, top, ks, kh, ky, tagS, Mx, tagH, stepY, top0 } = L;
    const left = portrait ? Math.round((W - tw) / 2) : frameL + pad;
    this.signBox = { x: left, y: top, w: tw, h: th };
    const sg = this.signEl.style;
    sg.left = `${left}px`; sg.top = '0px'; sg.width = `${tw}px`; sg.height = `${top + th}px`;
    if (size) {
      for (const im of this.titleEl.querySelectorAll('img')) { if (im.src !== size.url) im.src = size.url; im.style.width = `${tw}px`; im.style.height = `${th}px`; }
      this.titleEl.style.cssText = `left:0;top:${top}px;width:${tw}px;height:${th}px;--ts:${s}px`;
      // the chains: from the top of the picture to the hooks in the top line (5 texels wide, at least 2 px a texel)
      const cs = Math.max(2, s);
      size.hooks.forEach(([hx, hy], k) => {
        const len = Math.ceil((top + (hy + 3) * s) / cs);
        paintChain(len).canvas(cs, this.chains[k]);
        this.chains[k].style.cssText = `left:${Math.round(hx * s - 2.5 * cs)}px;top:${top + (hy + 3) * s - len * cs}px`;
      });
    }
    // the kana plate hangs on two S-hooks from GARAGE, toward the right
    const K = this.kana, kw = K.art.w * ks;
    if (this.kanaS !== ks) { this.kanaS = ks; K.art.canvas(ks, this.kanaEl.firstChild); }
    const kx = Math.round(tw * (portrait ? 0.5 : 0.7) - kw / 2);
    this.kanaEl.style.cssText = `left:${kx}px;top:${ky}px;width:${kw}px;height:${kh}px;transform-origin:${Math.round(kw / 2)}px 0`;
    this.signEl.style.transformOrigin = `${Math.round(tw / 2)}px 0`;
    this.titleEl.style.transformOrigin = `${Math.round(tw / 2)}px ${Math.round(th * 0.3)}px`;

    // the strand of fuda: one column, from an eyelet under the title's left
    const tagW = Mx.w * tagS;
    for (const t of this.tags) {
      const note = Mx === M ? t.it.note : '';
      if (t.s !== tagS || t.w !== Mx.w || t.note !== note) {
        t.s = tagS; t.w = Mx.w; t.note = note;
        const o = { label: t.it.label, note, icon: t.it.icon, w: Mx.w, h: Mx.h, seed: 31 + t.i * 17, primary: !!t.it.primary, wood: WOOD[t.i % 3] };
        t.face.innerHTML = '';
        // the icon: the real 3D thing turning on the plank (opts.icon3d), or the hand-pixelled one painted on it
        const ico3 = !!(o.icon && this.opts.icon3d);
        const po = ico3 ? { ...o, iconSpace: true } : o;
        t.face.appendChild(paintTag(po).canvas(tagS)).className = 'a';
        t.face.appendChild(paintTag({ ...po, hot: true }).canvas(tagS)).className = 'b';
        if (ico3) {
          const ic = document.createElement('i');
          ic.className = 'tm-ico';
          ic.style.cssText = `left:${15 * tagS}px;top:${3 * tagS}px;width:${24 * tagS}px;height:${24 * tagS}px`;
          t.face.appendChild(ic);
          try { this.opts.icon3d(ic, o.icon); } catch { /* (an empty plank corner: the label still reads) */ }
        }
        t.side.innerHTML = ''; t.side.appendChild(paintSide(o).canvas(tagS));
        t.shadow.innerHTML = ''; t.shadow.appendChild(paintShadow(o).canvas(tagS));
        t.key = '';
      }
    }
    for (const tw2 of this.twines) tw2.remove();
    this.twines = [];
    const holeY = Math.floor(Mx.h / 2) * tagS + tagS / 2;
    const x = portrait ? Math.round((W - tagW) / 2) + Math.round((HOLE.x + 0.5) * tagS) : left + Math.round(tw * 0.1);
    if (this.tags.length) {
      const twine = document.createElement('i');
      twine.className = 'tm-twine';
      const yEnd = top0 + (this.tags.length - 1) * stepY + holeY + tagS * 9;
      const yTop = top + Math.round(th * 0.82);
      twine.style.cssText = `left:${x - tagS}px;top:${yTop}px;height:${yEnd - yTop}px;width:${tagS * 2}px`;
      this.el.insertBefore(twine, this.nav);
      this.twines.push(twine);
    }
    this.tags.forEach((t, k) => {
      const tx = x - Math.round((HOLE.x + 0.5) * tagS), ty = top0 + k * stepY;
      const st = t.b.style;
      st.left = `${tx}px`; st.top = `${ty}px`; st.width = `${tagW}px`; st.height = `${tagH}px`;
      st.setProperty('--ox', `${Math.round((HOLE.x + 0.5) * tagS)}px`);
      st.setProperty('--oy', `${holeY}px`);
      st.setProperty('--s', `${tagS}px`);
      t.cx = tx + tagW / 2; t.cy = ty + tagH / 2; t.px = tx + (HOLE.x + 0.5) * tagS; t.tw = tagW;
      t.swing.style.transformOrigin = `${Math.round((HOLE.x + 0.5) * tagS)}px ${holeY}px`;
      t.key = '';
    });
    this.el.style.setProperty('--tag-s', `${tagS}px`);
    this.el.classList.toggle('portrait', portrait);
    this.tagS = tagS;
  }

  overSign(x, y) { const S = this.signBox; return !!S && x >= S.x && x <= S.x + S.w && y >= S.y && y <= S.y + S.h; }
  signMid() { const S = this.signBox; return S ? S.x + S.w / 2 : 0; }

  /** One frame: springs for the sign, its plate and every fuda; transforms written only when they change. */
  tick() {
    const now = performance.now(), dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000)); this.last = now; this.t += dt;
    if (this.el.classList.contains('off') && !this.el.classList.contains('leaving')) return;
    const S = this.signBox, px = pointer.x, py = pointer.y;
    // the sign: a slow idle sway, a push from a cursor that brushes past, a tilt toward the cursor
    if (S) {
      this.sw.to = Math.sin(this.t * 0.55) * 0.5;
      if (this.enabled && this.overSign(px, py) && performance.now() - pointer.t < 80) this.sw.v += Math.max(-60, Math.min(60, pointer.vx * 0.004));
      this.sw.step(dt);
      const near = this.enabled ? Math.max(0, 1 - Math.hypot(px - (S.x + S.w / 2), py - (S.y + S.h / 2)) / (Math.max(innerWidth, innerHeight) * 0.6)) : 0;
      this.tiltY.to = ((px - (S.x + S.w / 2)) / innerWidth) * 16 * near;
      this.tiltX.to = -((py - (S.y + S.h / 2)) / innerHeight) * 10 * near;
      this.tiltX.step(dt); this.tiltY.step(dt);
      this.kw.to = -this.sw.v * 0.05; this.kw.step(dt);
      const a = q(this.sw.x, 0.1), ry = q(this.tiltY.x, 0.25), rx = q(this.tiltX.x, 0.25), k = q(this.kw.x, 0.25);
      const key = `${a}|${ry}|${rx}|${k}`;
      if (key !== this.signKey) {
        this.signKey = key;
        this.signEl.style.transform = `rotate(${a}deg)`;
        this.titleEl.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg)`;
        // the hard shadow falls away from the cursor (the light is where you are)
        const ts = parseFloat(this.titleEl.style.getPropertyValue('--ts')) || 1;
        const sx = Math.round(5 * ts - ((px / innerWidth) * 2 - 1) * 4 * ts), sy = Math.round(7 * ts - ((py / innerHeight) * 2 - 1) * 3 * ts);
        this.titleEl.style.setProperty('--sx', `${sx}px`); this.titleEl.style.setProperty('--sy', `${sy}px`);
        this.kanaEl.style.transform = `rotate(${k}deg)`;
      }
    }
    // the fuda
    const s = this.tagS || 2;
    for (const t of this.tags) {
      const hot = this.hot === t.i && this.enabled;
      const dx = px - t.px, dy = py - t.cy;
      t.rot.to = t.rest + (hot ? Math.max(-4, Math.min(4, -dy / (s * 30) * 2)) : 0);
      t.yaw.to = hot ? Math.max(-14, Math.min(14, (dx - t.tw / 2) / t.tw * 18)) : 0;
      t.rot.step(dt); t.yaw.step(dt); t.press.step(dt);
      const r = q(t.rot.x, 0.25), y = q(t.yaw.x, 0.5), p = Math.round(t.press.x * DEPTH * 0.75) * s;
      // shadow parallax: away from the cursor, a texel per step, longer when the plank is lifted (hot) and short when pressed
      const lift = hot ? 1.5 : 1;
      const sx = Math.round((3 - Math.max(-2, Math.min(2, dx / 300))) * lift - t.press.x * 2) * s;
      const sy = Math.round((4 - Math.max(-2, Math.min(2, dy / 200))) * lift - t.press.x * 3) * s;
      const key = `${r}|${y}|${p}|${sx}|${sy}|${hot ? 1 : 0}`;
      if (key === t.key) continue;
      t.key = key;
      t.swing.style.transform = `perspective(700px) rotate(${r}deg) rotateY(${y}deg) translateY(${hot ? -s : 0}px)`;
      t.face.style.transform = p ? `translateY(${p}px)` : '';
      t.shadow.style.transform = `translate(${sx}px, ${sy}px)`;
    }
  }

  pressTag(t, down) {
    if (!this.enabled) return;
    t.press.to = down ? 1 : 0;
    if (down) {
      knock('press', 0.9);
      const R = t.b.getBoundingClientRect();
      dust(R.left + R.width * (0.3 + Math.random() * 0.5), R.bottom + 2, { n: 3, chips: 2, spread: R.width * 0.2, s: this.tagS || 2 });
    }
  }

  setHot(i, sound = false) {
    if (i === this.hot) return;
    const prev = this.tags[this.hot];
    if (prev) prev.b.classList.remove('hot');
    this.hot = i;
    const t = this.tags[i];
    if (!t) { this.opts.onHover?.(null); return; }
    t.b.classList.add('hot');
    // a knock on the plank: it swings on the twine and settles (keyboard and pad too)
    t.rot.v += (pointer.vx > 0 ? -1 : 1) * (40 + Math.min(80, Math.abs(pointer.vx) * 0.04));
    if (sound && this.enabled) {
      sfx('uiBeep', { f: midi(NOTES[i % NOTES.length]), vol: 0.4 });
      knock('wood', 0.7);
    }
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
    } else if ((k === 'Enter' || k === ' ') && this.hot >= 0) {
      // the keyboard presses the plank in too (the click follows from the focused button, or from here)
      const t = this.tags[this.hot];
      this.pressTag(t, true); setTimeout(() => this.pressTag(t, false), 110);
      if (document.activeElement !== t.b) { e.preventDefault(); this.pick(this.hot); }
    }
  }

  pick(i) {
    const t = this.tags[i];
    if (!t || !this.enabled) return;
    this.opts.onPick?.(t.it.id, t);
  }

  /** The 済 hanko comes down on a fuda. */
  stamp(id) {
    const t = this.tags.find((x) => x.it.id === id);
    if (!t) return Promise.resolve();
    if (!hankoURL) hankoURL = artURL(paintHanko());
    t.b.querySelector('.tm-stamp').style.backgroundImage = hankoURL;
    t.b.classList.add('stamped');
    sfx('thud', { v: 0.18 });
    return new Promise((res) => setTimeout(res, 260));
  }

  unstamp() { for (const t of this.tags) t.b.classList.remove('stamped'); }

  /** Shown (the idle menu), or tucked away (a panel, the dressing room, the transition into the game). */
  show(on) {
    this.enabled = on;
    this.el.classList.toggle('off', !on);
    if (on) { this.el.classList.remove('leaving'); this.unstamp(); for (const t of this.tags) t.key = ''; this.signKey = ''; }
    if (!on) this.setHot(-1);
  }

  /** Off the top: the sign is hauled up on its chains and the fuda drop away. */
  leave() { this.enabled = false; this.setHot(-1); this.el.classList.add('leaving'); knock('chain', 1); }

  dispose() {
    cancelAnimationFrame(this.raf);
    removeEventListener('resize', this.onResize);
    removeEventListener('keydown', this.onKey);
    removeEventListener('pointerdown', this.onSignDown);
    this.el.remove();
  }
}

/** A question on a tin sign that swings down on its hook, with two enamel plates (Esc / a click outside is no).
 *  Resolves true for yes. */
export function confirmSlip({ title, body, yes = 'Yes', no = 'No', danger = true } = {}) {
  installPhys();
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
    knock('tin', 1);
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
