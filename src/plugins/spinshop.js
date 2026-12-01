// Shop pictures turn on hover (owner: "item icon is a spinning 3D model"): point at an item's picture in a shop (the
// market sites' product photos, src/market/models.js photo(); the store pages' item thumbnails, src/ui/ShopUI.js
// img.th) and the real model turns in its place, from the shared spin-icon studio (src/ui/spinIcons.js: rendered once,
// played back by CSS, cached). Leaves the pictures themselves alone.
import { spinIcons } from '../ui/spinIcons.js';
import { photoModel } from '../market/models.js';
import { makeItemMesh } from '../game/collectibles.js';

export function install(game) {
  const spin = spinIcons(game);
  let cur = null; // { img, el }
  const off = () => { if (cur) { cur.el.remove(); cur.img.style.visibility = ''; cur = null; } };
  const modelFor = (img) => {
    if (img.dataset.th?.startsWith('i|')) {
      const [, key, , sil, finish] = img.dataset.th.split('|');
      if (sil === '1') return null; // (a secret's silhouette stays a secret)
      return { key: `item:${key}:${finish || 'normal'}`, build: () => makeItemMesh(key, finish || 'normal', { hires: true }), bg: '' };
    }
    const m = img.src && photoModel(img.src);
    return m?.build ? { key: `photo:${m.key}`, build: m.build, bg: '#f0ece4' } : null;
  };
  addEventListener('pointerover', (e) => {
    const img = e.target?.closest?.('img');
    if (!img || img === cur?.img) return;
    off();
    const m = modelFor(img);
    if (!m) return;
    const R = img.getBoundingClientRect();
    if (R.width < 24 || R.height < 24) return;
    const el = document.createElement('i');
    el.className = 'shop-spin';
    el.style.cssText = `left:${R.left}px;top:${R.top}px;width:${R.width}px;height:${R.height}px;${m.bg ? `background-color:${m.bg}` : ''}`;
    document.body.appendChild(el);
    cur = { img, el };
    // shown over the picture only once the turn has rendered (until then the picture stays as it is)
    const show = () => { if (cur?.el === el && el.classList.contains('spin')) img.style.visibility = 'hidden'; };
    if (spin.apply(el, m.key, m.build)) show();
    else { const t = setInterval(() => { if (cur?.el !== el) return clearInterval(t); if (el.classList.contains('spin')) { clearInterval(t); show(); } }, 120); }
  }, { passive: true });
  addEventListener('pointerout', (e) => { if (cur && e.target === cur.img && e.relatedTarget !== cur.el) off(); }, { passive: true });
  addEventListener('scroll', off, { capture: true, passive: true });
  addEventListener('pointerdown', off, { capture: true, passive: true });
}
