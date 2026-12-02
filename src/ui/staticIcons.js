// The static HTML's labels (index.html). The pixel-art pieces of the UI are painted by src/ui/phys.js and drawn by CSS
// (src/ui/pixui.css), so the old data-icon hooks stay in the markup as harmless names and these helpers keep their old
// signatures, so every caller works. Also: range inputs in panels get --fill (the red fill on the tuning scale runs up to
// the brass knob).

/** (No icons any more.) Kept for callers: records the name only. */
export function setIcon(el, name = el?.dataset?.icon) {
  if (!el || !name) return;
  if (el.dataset.icon !== name) el.dataset.icon = name;
}

/** Set a button's text (the icon argument is ignored). */
export function setLabel(el, text) {
  if (typeof el === 'string') el = document.getElementById(el);
  if (!el) return;
  el.textContent = text;
}

export function applyIcons() {}

export function fillRanges(root = document) {
  for (const el of root.querySelectorAll('.panel input[type=range]')) {
    const k = (el.value - el.min) / ((el.max - el.min) || 1);
    el.style.setProperty('--fill', `${Math.round(k * 1000) / 10}%`);
  }
}

let installed = false;
export function installStaticIcons() {
  if (installed) return;
  installed = true;
  // slider tracks fill up to the thumb
  document.addEventListener('input', (e) => { if (e.target.matches?.('.panel input[type=range]')) fillRanges(); });
  const pause = document.getElementById('pause');
  if (pause) new MutationObserver(() => fillRanges()).observe(pause, { attributes: true, attributeFilter: ['class', 'data-view'] });
  fillRanges();
}
