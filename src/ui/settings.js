// The pause menu and its Settings card (index.html #pause, styled in src/ui/pixui.css). Pause is a floating column on
// the left (Resume, Settings, Credits, Back to menu); Settings opens a card beside it with tabs. Rows come from
// index.html and from several systems that add their own later (cinema, people, tutorial, the minimal HUD...): every
// time the card opens they are sorted into the tabs by their control's id; unknown rows land under Game.
// Added here: depth of field and motion blur (state.settings.dof / .motionBlur, off until set; read every frame by src/plugins/lens.js),
// a value readout beside each slider, and rebindable keys (state.settings.keys, applied by game.input.setBinds).
//   const ui = installPauseUI(game, { onResume, onCredits });
//   ui.open(view = 'menu' | 'settings')   ui.view(v)   ui.close()
import { fillRanges } from './staticIcons.js';
import { pkReady, pkURL } from './pixelkit.js';

const TABS = [
  ['Sound', ['vol-master', 'vol-music', 'vol-amb', 'voice-tts']],
  ['Picture', ['quality', 'fov', 'dof', 'mblur', 'hands', 'cine-on']],
  ['Controls', ['sens', 'keybinds']],
  ['Game', ['hints', 'hud-min', 'skip-tut']],
];
const OTHER = 'Game';

// the keys you can rebind: [the code the game reads, label]
const BINDS = [
  ['KeyW', 'Move forward'], ['KeyS', 'Move back'], ['KeyA', 'Move left'], ['KeyD', 'Move right'],
  ['ShiftLeft', 'Run'], ['KeyQ', 'Drop item'], ['KeyR', 'Rotate'], ['KeyF', 'Place'],
];
export function keyName(code) {
  if (!code) return '-';
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  const N = { ShiftLeft: 'Shift', ShiftRight: 'R Shift', ControlLeft: 'Ctrl', ControlRight: 'R Ctrl', AltLeft: 'Alt', AltRight: 'R Alt', Space: 'Space', Tab: 'Tab', CapsLock: 'Caps', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\' };
  return N[code] || code.replace(/^Numpad/, 'Num ');
}

export function installPauseUI(game, { onResume, onCredits } = {}) {
  const $ = (id) => document.getElementById(id);
  const root = $('pause'), panel = root?.querySelector('.panel'), rows = root?.querySelector('.rows'), tabs = root?.querySelector('.st-tabs');
  if (!root || !rows) return null;
  const s = game.state.settings;
  let tab = 'Sound';
  try { tab = localStorage.getItem('gg-settings-tab') || tab; } catch { /* no storage */ }

  // ---- depth of field, motion blur (0..1; the lens plugin reads them every frame)
  const lensRow = (id, label, key) => {
    if ($(id)) return;
    const l = document.createElement('label');
    l.innerHTML = `<span class="lbl">${label}</span><input type="range" id="${id}" min="0" max="1" step="0.05" />`;
    rows.appendChild(l);
    const inp = l.querySelector('input');
    inp.value = s[key] === false ? 0 : +(s[key] ?? 0); // (never touched: off, src/plugins/lens.js)
    inp.addEventListener('input', () => { s[key] = +inp.value; game.applySettings?.(); });
    inp.addEventListener('change', () => game.save?.());
  };
  lensRow('dof', 'Depth of field', 'dof');
  lensRow('mblur', 'Motion blur', 'motionBlur');

  // ---- key binds
  s.keys ||= {};
  game.input.setBinds?.(s.keys);
  let waiting = null;
  const kb = document.createElement('div');
  kb.className = 'kb'; kb.id = 'keybinds';
  const paintBinds = () => {
    kb.innerHTML = BINDS.map(([code, label]) => {
      const phys = s.keys[code] || code;
      return `<div class="kb-row${phys !== code ? ' custom' : ''}"><span>${label}</span><button type="button" data-code="${code}">${waiting === code ? 'Press a key' : keyName(phys)}</button></div>`;
    }).join('') + '<button type="button" class="kb-reset">Reset keys</button>';
    for (const b of kb.querySelectorAll('[data-code]')) {
      if (waiting === b.dataset.code) b.classList.add('wait');
      b.addEventListener('click', (e) => { e.stopPropagation(); waiting = waiting === b.dataset.code ? null : b.dataset.code; paintBinds(); });
    }
    kb.querySelector('.kb-reset').addEventListener('click', (e) => { e.stopPropagation(); s.keys = {}; waiting = null; game.input.setBinds?.(s.keys); game.save?.(); paintBinds(); });
  };
  // (capture: the key goes to the binding, not to the menu or the game)
  addEventListener('keydown', (e) => {
    if (!waiting || root.classList.contains('hidden')) return;
    e.preventDefault(); e.stopPropagation();
    if (e.code !== 'Escape') {
      // a key already doing another action gives that action its own key back
      for (const [a, p] of Object.entries(s.keys)) if (p === e.code && a !== waiting) delete s.keys[a];
      if (e.code === waiting) delete s.keys[waiting]; else s.keys[waiting] = e.code;
      game.input.setBinds?.(s.keys);
      game.save?.();
    }
    waiting = null;
    paintBinds();
  }, true);
  paintBinds();

  // ---- value readouts beside the sliders
  const fmt = (inp) => {
    const id = inp.id, v = +inp.value;
    if (id === 'fov') return `${Math.round(v)}°`;
    if (id === 'sens') return `${v.toFixed(2)}x`;
    return `${Math.round(v * 100)}%`;
  };
  const readouts = () => {
    for (const inp of rows.querySelectorAll('input[type=range]')) {
      let v = inp.nextElementSibling;
      if (!v?.classList.contains('val')) { v = document.createElement('span'); v.className = 'val'; inp.after(v); }
      v.textContent = fmt(inp);
    }
  };
  rows.addEventListener('input', readouts);

  // ---- tabs
  const secs = TABS.map(([name]) => {
    const el = document.createElement('div');
    el.className = 'st-sec'; el.dataset.sec = name; el.setAttribute('role', 'tabpanel');
    rows.appendChild(el);
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'st-tab'; b.textContent = name; b.dataset.sec = name; b.setAttribute('role', 'tab');
    b.addEventListener('click', (e) => { e.stopPropagation(); show(name); });
    tabs.appendChild(b);
    return el;
  });
  const show = (name) => {
    if (!TABS.some(([n]) => n === name)) name = TABS[0][0];
    tab = name;
    try { localStorage.setItem('gg-settings-tab', name); } catch { /* no storage */ }
    for (const el of secs) el.classList.toggle('on', el.dataset.sec === name);
    for (const b of tabs.children) { b.classList.toggle('on', b.dataset.sec === name); b.setAttribute('aria-selected', b.dataset.sec === name); }
  };
  /** Sort every row (some arrive late) into its tab, in the tab's order. */
  const sort = () => {
    const items = [...rows.querySelectorAll(':scope > label, :scope > .st-sec > label, :scope > .hm-tip, :scope > .st-sec > .hm-tip')];
    if (!kb.parentNode || kb.parentNode === rows) items.push(kb);
    for (const el of items) {
      if (el.classList.contains('hm-tip')) continue; // (moves with the row before it)
      const id = el === kb ? 'keybinds' : el.querySelector('input, select')?.id || '';
      let k = TABS.findIndex(([, ids]) => ids.includes(id));
      if (k < 0) k = TABS.findIndex(([n]) => n === OTHER);
      const order = TABS[k][1].indexOf(id);
      el.style.order = order < 0 ? 50 : order * 2;
      const tip = el.nextElementSibling?.classList.contains('hm-tip') ? el.nextElementSibling : null;
      if (el.parentNode !== secs[k]) secs[k].appendChild(el);
      if (tip) { tip.style.order = (order < 0 ? 50 : order * 2) + 1; if (tip.parentNode !== secs[k]) secs[k].appendChild(tip); }
    }
    // Reset save: a small plate at the very end of the Game tab (never beside "Esc to resume", never looking primary)
    const reset = $('reset-btn'), game_ = secs[TABS.findIndex(([n]) => n === 'Game')];
    if (reset && game_ && reset.parentNode !== game_) { reset.style.order = 99; game_.appendChild(reset); }
    for (const b of tabs.children) b.hidden = !secs.find((x) => x.dataset.sec === b.dataset.sec)?.children.length;
    readouts();
    fillRanges();
    show(tab);
  };

  // ---- views
  const foot = $('pz-foot');
  const setView = (v) => {
    root.dataset.view = v;
    $('settings-btn')?.classList.toggle('on', v === 'settings');
    if (v === 'settings') { sort(); setTimeout(() => panel.querySelector('.st-tab.on')?.focus({ preventScroll: true }), 40); }
  };
  $('settings-btn')?.addEventListener('click', (e) => { e.stopPropagation(); setView(root.dataset.view === 'settings' ? 'menu' : 'settings'); });
  $('credits-btn')?.addEventListener('click', (e) => { e.stopPropagation(); onCredits?.(); });
  // clicks on the dim around the column / card resume
  root.addEventListener('click', (e) => { if (e.target === root) onResume?.(); });
  for (const el of [panel, root.querySelector('.pz-menu')]) el?.addEventListener('click', (e) => e.stopPropagation());
  // Esc in the settings card goes back to the column first
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || root.classList.contains('hidden') || waiting) return;
    if (root.dataset.view === 'settings') { e.preventDefault(); e.stopImmediatePropagation(); setView('menu'); $('settings-btn')?.focus({ preventScroll: true }); }
  }, true);

  // ---- the "today" sign on the right of the column: the day, the time, your money, what you're doing
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const today = () => {
    let el = root.querySelector('.pz-today');
    const c = game.clock;
    if (!c || game.titleMenu != null) { el?.remove(); return; }
    if (!el) { el = document.createElement('div'); el.className = 'pz-today'; el.setAttribute('aria-label', 'Today'); root.appendChild(el); }
    const date = game.calendar?.format?.(c.day, true) || '';
    const goal = document.querySelector('#guide .g-t')?.textContent?.trim() || '';
    const step = document.querySelector('#guide .g-s')?.textContent?.trim() || '';
    const quests = document.querySelectorAll('#sidequests .sq-q').length;
    const money = Math.max(0, Math.floor(game.state.money || 0)).toLocaleString('en-US');
    el.innerHTML = `<small>Today</small><div class="td-day">Day ${c.day} &middot; ${esc(c.time)}</div>${date ? `<div>${esc(date)}</div>` : ''}
      <div class="td-yen">${pkReady() ? `<img class="px-icon pz-purse" src="${pkURL('purse')}" width="40" height="36" alt="" draggable="false">` : ''}¥${money}</div>
      ${goal ? `<div class="td-goal"><small>Goal</small><b>${esc(goal)}</b>${step ? esc(step) : ''}</div>` : ''}
      ${quests ? `<div class="td-goal"><small>Side quests</small>${quests} on the go</div>` : ''}`;
  };

  const api = {
    open(v = 'menu') {
      root.classList.remove('hidden');
      const c = game.clock;
      foot.textContent = c && game.titleMenu == null ? `Day ${c.day} · ${c.time}` : '';
      try { today(); } catch { /* (a sign less) */ }
      setView(v);
      if (v === 'menu') setTimeout(() => $('resume-btn')?.offsetParent && $('resume-btn').focus({ preventScroll: true }), 60);
    },
    view: setView,
    close() { root.classList.add('hidden'); waiting = null; },
    sort,
  };
  sort();
  return api;
}
