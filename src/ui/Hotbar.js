// The 6-slot inventory bar: a wooden tool tray with six sunken compartments in pixel art (src/ui/phys.js paints them,
// src/ui/pixui.css lays them out). Each compartment shows the real 3D model of what you carry, turning slowly
// (src/ui/spinIcons.js: the model rendered once all the way round, played back by CSS), with a still picture while that
// renders. The selected one gets a brass rim and lifts; the item's name flips up on a navy enamel nameplate on change.
// I opens the inventory: the compartments grow, bigger turning models with their names under them.
import './hud.css';
import { iconURL } from '../gfx/icons.js';
import { TOOLS } from '../data/tools.js';
import { getItem } from '../data/series/index.js';
import { bannerCanvas, BANNER_W, BANNER_H } from '../gfx/banner.js';
import { SLOTS } from '../game/Held.js';
import { boxLabel } from '../game/Delivery.js';
import { CatRig } from '../world/CatRig.js';
import { spinIcons } from './spinIcons.js';
import { SERIES_BY_ID } from '../data/series/index.js';
import { RARITIES } from '../data/rarity.js';

/** A stable key for an item's look (its uses count left out: the model doesn't change with it). */
function lookKey(it) {
  if (!it) return '';
  const d = { ...(it.data || {}) };
  delete d.uses;
  return `${it.kind}:${JSON.stringify(d)}`;
}

export class Hotbar {
  constructor(game) {
    this.game = game;
    const el = document.createElement('div');
    el.id = 'hotbar';
    el.innerHTML = `<div class="inv-h">Inventory</div><div class="inv-detail"></div><div class="label"></div><div class="slots">${Array.from({ length: SLOTS }, (_, i) => `<div class="slot" data-i="${i}"><span class="key">${i + 1}</span><i class="ico"></i><span class="count"></span><span class="nm"></span></div>`).join('')}</div>`;
    document.getElementById('hud').appendChild(el);
    this.el = el;
    this.slots = [...el.querySelectorAll('.slot')];
    this.label = el.querySelector('.label');
    this.capCache = new Map();
    this.sig = '';
    this.spin = spinIcons(game);
    // tap / click a slot to select it (touch devices have no number keys)
    for (const s of this.slots) {
      s.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); game.held.select(+s.dataset.i); });
    }
    game.events.on('slot', () => this.refresh(true));
    game.events.on('held', () => this.refresh(false));
    game.events.on('figureReady', () => { this.sig = ''; this.refresh(false); }); // a figure's model arrived
    // I: the inventory spreads out (again, or Esc, to put it away)
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.code === 'KeyI' && game.input.locked && !game.uiOpen && !game.cutscene?.active && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) this.setOpen(!this.open);
      else if (e.code === 'Escape' && this.open) this.setOpen(false);
    });
    this.refresh(false);
  }

  setOpen(on) {
    this.open = !!on;
    this.el.classList.toggle('open', this.open);
    this.detail();
    if (this.open) this.game.hudCtl?.peek?.('hotbar', 1e6); else this.game.hudCtl?.peek?.('hotbar', 1.5);
  }

  /** A still picture for the slot while the turning model renders (plugins override this for their own things). */
  iconFor(it) {
    const g = this.game;
    if (!it) return null;
    if (it.kind === 'tool') return iconURL(TOOLS[it.data.id]?.icon || 'box', 2);
    if (it.kind === 'toy') return g.thumbs.item(it.data.key, { size: 64, finish: it.data.finish, variant: it.data.variant }).toDataURL();
    if (it.kind === 'capsule') {
      // the series' display card in miniature until the capsule's own model has turned once
      const k = it.data.series;
      if (!this.capCache.has(k)) {
        try {
          const src = bannerCanvas(k, g.thumbs);
          const c = document.createElement('canvas');
          c.width = c.height = 64;
          const x = c.getContext('2d');
          x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
          const w = 60, h = Math.round(w * BANNER_H / BANNER_W), x0 = 2, y0 = Math.round((64 - h) / 2);
          x.drawImage(src, x0, y0, w, h);
          this.capCache.set(k, c.toDataURL());
        } catch { return ''; }
      }
      return this.capCache.get(k);
    }
    if (it.kind === 'cat') {
      if (!this.catURL) {
        const rig = new CatRig();
        rig.setPose('sit');
        for (let i = 0; i < 40; i++) rig.update(0.05, 0);
        this.catURL = g.thumbs.renderObject(rig.root, 96, { side: 0.8, up: 0.25, outline: false }).toDataURL();
      }
      return this.catURL;
    }
    return '';
  }

  nameFor(it) {
    if (!it) return '';
    if (it.kind === 'tool') {
      const T = TOOLS[it.data.id];
      return (T?.name || it.data.id) + (it.data.uses ? ` (${it.data.uses})` : '');
    }
    if (it.kind === 'toy') return getItem(it.data.key)?.name || 'Figure';
    if (it.kind === 'capsule') return 'Capsule';
    if (it.kind === 'cat') return 'Mikan';
    return boxLabel(it.data) || 'Box';
  }

  refresh(announce) {
    const h = this.game.held;
    const sig = h.slots.map((it) => (it ? `${lookKey(it)}:${it.data?.uses ?? ''}` : '-')).join('|') + '#' + h.sel;
    if (sig === this.sig && !announce) return;
    this.sig = sig;
    h.slots.forEach((it, i) => {
      const s = this.slots[i];
      s.classList.toggle('sel', i === h.sel);
      s.classList.toggle('full', !!it);
      const ico = s.querySelector('.ico');
      const key = lookKey(it);
      if (ico.dataset.key !== key) {
        ico.dataset.key = key;
        if (!it) { ico.classList.remove('spin'); ico.style.backgroundImage = ''; delete ico.dataset.spin; }
        else {
          let still = '';
          try { still = this.iconFor(it) || ''; } catch { /* no still: the model will do */ }
          // the live object in that slot, borrowed for its turn in the studio
          this.spin.apply(ico, key, () => this.game.held.slots.find((x) => x && lookKey(x) === key)?.obj, { fallback: still });
        }
      }
      s.querySelector('.count').textContent = it?.data?.uses ? it.data.uses : '';
      s.querySelector('.nm').textContent = it ? this.nameFor(it).replace(/ \(\d+\)$/, '') : '';
    });
    const it = h.item;
    if (announce || it) this.say(this.nameFor(it));
    this.detail();
  }

  /** The inventory's details sign: the picked item turning in a brass-rimmed box, its name, what it is. */
  detail() {
    const box = this.el.querySelector('.inv-detail');
    if (!box) return;
    const it = this.open ? this.game.held.item : null;
    const key = lookKey(it);
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    if (!it) { box.innerHTML = ''; return; }
    const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    let sub = '', more = '';
    if (it.kind === 'toy') {
      const I = getItem(it.data.key), S = I && SERIES_BY_ID[I.series], R = I && RARITIES[I.rarity];
      sub = [S?.name, R?.name].filter(Boolean).join(' · ');
      if (it.data.finish && it.data.finish !== 'normal') more = it.data.finish[0].toUpperCase() + it.data.finish.slice(1) + ' finish';
    } else if (it.kind === 'tool') sub = TOOLS[it.data.id]?.desc || '';
    else if (it.kind === 'capsule') { sub = SERIES_BY_ID[it.data.series]?.name || ''; more = 'Hold click to twist it open'; }
    else if (it.kind === 'box') sub = 'A delivery box';
    box.innerHTML = `<span class="inv-win"><i class="inv-spin"></i></span><div><b>${esc(this.nameFor(it))}</b>${sub ? `<div>${esc(sub)}</div>` : ''}${more ? `<em>${esc(more)}</em>` : ''}</div>`;
    let still = '';
    try { still = this.iconFor(it) || ''; } catch { /* the model will do */ }
    this.spin.apply(box.querySelector('.inv-spin'), key, () => this.game.held.slots.find((x) => x && lookKey(x) === key)?.obj, { fallback: still });
  }

  say(text) {
    if (!text) { this.label.classList.remove('show'); return; }
    this.label.textContent = text;
    this.label.classList.remove('show'); void this.label.offsetWidth; this.label.classList.add('show');
    clearTimeout(this._t);
    this._t = setTimeout(() => this.label.classList.remove('show'), 1800);
  }
}
