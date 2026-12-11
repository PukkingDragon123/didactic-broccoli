// UI tour: boots the game headless and photographs every UI screen (HUD, toasts, inventory, chat choices, pause,
// settings, Mikawa-ya, closing time, gacha reveal, cutscene skip, PC, salon, title) at one resolution.
// Usage: tools/slot.sh node tools/ui-tour.mjs <outDir> [width] [height] [only,ids]
//   then: python3 tools/ui-sheet.py <outDir> <sheet.png>   (contact sheet)
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';

const [outDir = 'shots/ui2/after', width = '1920', height = '1080', onlyArg = ''] = process.argv.slice(2);
const only = onlyArg ? new Set(onlyArg.split(',')) : null;
let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }
const root = resolve(import.meta.dirname, '..');
const out = resolve(root, outDir);
mkdirSync(out, { recursive: true });

// each scene: setup (page JS), wait (ms), then the shot, then teardown (page JS)
const GAME = [
  { id: 'hud', setup: `document.getElementById('hud').classList.remove('hidden'); game.state.cinema && (game.state.cinema.on = false); game.state.flags && (game.state.flags.firstVisitScene = true); game.cutscene.active && game.cutscene.finish(); game.places?.setWhere?.(null); dbg.shopOpen(); dbg.view(0.6, 2.2, 0, -0.08); dbg.time(15.5); dbg.money(24000); dbg.capsule('teruteru'); setTimeout(() => game.news('Series complete: Rain Charms!', '+¥4,000 bonus', 30000), 1500);`, wait: 3000 },
  { id: 'inventory', setup: `(async ()=>{ __ui.inventory(true); const S = (await import('/src/ui/spinIcons.js')).spinIcons(game); const t0 = performance.now(); while ((S.queue.length || S.busy) && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 500)); })()`, wait: 1500, teardown: `__ui.inventory(false)` },
  { id: 'pause', setup: `__ui.pause('menu')`, wait: 1500 },
  { id: 'settings', setup: `__ui.pause('settings')`, wait: 1200, teardown: `__ui.closePause()` },
  { id: 'talk', setup: `(()=>{ dbg.view(-12.4, 15.2, Math.PI, -0.06); const k = game.places?.mikawaya; const who = k?.who || game.pedestrians?.keeper; window.__tk = game.talk.start(who, async (t) => { game.talk.session.lastSaid = { name: 'Mikawa-san', color: '#e8c070', text: 'Hm? What is it, kid?' }; await t.choose(['What\\'s good today?', 'You look... very familiar.', 'Need a hand at the register?', 'See you, Mikawa-san.']); }, { name: 'Mikawa-san', id: 'mikawa', color: '#e8c070' }); })()`, wait: 9000 },
  { id: 'pause_over_talk', setup: `__ui.pause('menu')`, wait: 1200, teardown: `__ui.closePause(); game.talk.session?.choice?.pick(3);` },
  { id: 'mikawaya', setup: `dbg.view(-12.4, 15.55, Math.PI, -0.06); game.shopUI.open('corner')`, wait: 3500 },
  { id: 'spin_wait', setup: `(async ()=>{ const S = (await import('/src/ui/spinIcons.js')).spinIcons(game); const t0 = performance.now(); while ((S.queue.length || S.busy) && performance.now() - t0 < 90000) await new Promise((r) => setTimeout(r, 500)); return Math.round(performance.now() - t0); })()`, wait: 600, noshot: true, log: true },
  { id: 'mikawaya_spun', setup: ``, wait: 300 },
  { id: 'spin_dbg', setup: `(async ()=>{ const S = (await import('/src/ui/spinIcons.js')).spinIcons(game); return { cache: [...S.cache].map(([k, v]) => k + '=' + (typeof v === 'object' ? 'ok' : v)), q: S.queue.map((j) => j.key), busy: S.busy, last: Math.round(performance.now() - (S.lastTick || 0)) }; })()`, wait: 100, noshot: true, log: true },
  { id: 'mikawaya_scroll', setup: `(()=>{ const b = document.querySelector('.sui .sui-body, .sui [data-scroll], .sui-frame'); const s = [...document.querySelectorAll('.sui *')].find((e) => e.scrollHeight > e.clientHeight + 20 && getComputedStyle(e).overflowY !== 'visible'); if (s) s.scrollTop = 9999; })()`, wait: 1200, teardown: `game.shopUI.close()` },
  { id: 'daysum_pre', setup: `dbg.view(0.6, 2.2, 0, -0.08)`, wait: 300, noshot: true },
  { id: 'daysum', setup: `(async()=>{ const m = await import('/src/sim/summary.js'); const d = game.sim.daySummary(); d.customers = 14; d.plays = 23; d.coins = 4600; d.sold = 3; d.earned = 5200; d.spent = 1800; d.complaints = 1; const el = document.getElementById('daysum') || Object.assign(document.createElement('div'), { id: 'daysum' }); document.body.appendChild(el); el.innerHTML = m.summaryHTML(game, d); el.classList.add('on'); requestAnimationFrame(() => el.classList.add('show')); })()`, wait: 1500, teardown: `(()=>{ const el = document.getElementById('daysum'); el.classList.remove('show', 'on'); })()` },
  { id: 'reveal', setup: `dbg.capsule('teruteru', 'rare'); dbg.open();`, wait: 2600 },
  { id: 'reveal_late', setup: ``, wait: 2500 },
  { id: 'cutscene', setup: `game.cutscene.play(function* (c) { yield c.say('Grandpa... the garage is open again.', 6); yield c.wait(6); }, { skippable: true }); const I = game.input; window.__key = I.key; I.key = function (c) { return c === 'Space' ? game.cutscene.skipT < 0.45 : window.__key.call(this, c); };`, wait: 4000, teardown: `game.input.key = window.__key;` },
  { id: 'pc', setup: `game.cutscene.finish(); setTimeout(() => dbg.pc(), 1200); setTimeout(() => { try { game.os.power = 'on'; game.os.open('messenger'); } catch (e) { console.log(e); } }, 2700)`, wait: 6200, teardown: `try { game.pc.exit?.(); } catch {}` },
  { id: 'salon', setup: `dbg.dressing.open(); window.__slt = setInterval(() => { if (dbg.dressing.skip()) { clearInterval(window.__slt); dbg.dressing.room('hats', true); } }, 400)`, wait: 14000 },
  { id: 'salon_look', setup: `(async ()=>{ const S = (await import('/src/ui/spinIcons.js')).spinIcons(game); const r = dbg.dressing.self(), el = r.lookPic; const c = S.cache.get(el?.dataset.spin); return { cache: typeof c === 'object' ? 'ok' : c, q: S.queue.map((j) => j.key), busy: S.busy, b: JSON.stringify(r.builtLook), sv: JSON.stringify(r.saved), spin: el?.dataset.spin, cls: el?.className, bg: (el?.style.backgroundImage || '').slice(0, 30), mode: r.stage?.mode, built: !!r.builtLook, state: dbg.dressing.state() }; })()`, wait: 200, noshot: true, log: true },
  { id: 'salon_hover', setup: `(()=>{ const r = dbg.dressing.self(); dbg.dressing.build(); const D = r.displays, sp = D?.inRoom(r.roomId).flatMap((d) => d.spots).filter((s) => s.item && s.entry); const s = sp?.[2] || sp?.[0]; if (s) r.hover3d({ spot: s }); return { n: sp?.length || 0, on: r.l3El?.className, html: r.l3El?.innerHTML.slice(0, 200) }; })()`, wait: 2500, log: true },
  { id: 'salon_clothes', setup: `dbg.dressing.room('clothes', true)`, wait: 3500 },
  { id: 'salon_detail', setup: `(()=>{ const r = dbg.dressing.self(); r.choose(r.items.get('base:top:tee')); return !!r.plateEl && r.plateEl.className; })()`, wait: 2500, log: true },
  { id: 'salon_hair', setup: `dbg.dressing.room('hair', true)`, wait: 3500 },
];
const TITLE = [{ id: 'title', setup: ``, wait: 6000 }];

// (its own dependency cache: two tours from two checkouts sharing node_modules would invalidate each other's)
const server = await createServer({ root, configFile: resolve(root, 'vite.config.js'), cacheDir: resolve(tmpdir(), `vite-uitour-${root.replace(/[^a-z0-9]+/gi, '_').slice(-60)}`), server: { port: 0, host: '127.0.0.1', hmr: false, fs: { strict: false }, watch: { ignored: ['**/*'] } }, logLevel: 'error' });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
// (headless SwiftShader at full HD: the page screenshot can catch the WebGL canvas half drawn, so the world is drawn
// once more, read back and laid under the HUD as a picture for the shot)
const SNAP = `(async () => { const g = window.__game; if (!g || g.dressing?.room?.covering) return; let img = document.getElementById('__snapbg');
  if (!img) { img = document.createElement('img'); img.id = '__snapbg'; img.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0;pointer-events:none'; document.getElementById('app').after(img); }
  g.renderer.render(0, g.time); img.src = g.renderer.renderer.domElement.toDataURL('image/png'); img.style.display = 'block'; await img.decode(); })()`;
const UNSNAP = `(() => { const i = document.getElementById('__snapbg'); if (i) i.style.display = 'none'; })()`;
async function tour(page, scenes, ready) {
  scenes = scenes.filter((s) => !only || only.has(s.id));
  if (!scenes.length) return;
  const pg = await (await browser.newContext({ viewport: { width: +width, height: +height } })).newPage();
  pg.on('console', (m) => { if (m.type() === 'error' && !/Clock|GPU stall/.test(m.text())) errors.push(`[${m.type()}] ${m.text()}`); });
  pg.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  await pg.goto(base + page, { waitUntil: 'load', timeout: 180000 });
  await pg.waitForFunction(ready, null, { timeout: 240000 });
  await pg.evaluate(() => { window.game = window.__game; });
  await pg.waitForTimeout(1500);
  for (const s of scenes) {
    try {
      if (s.setup) { const r = await pg.evaluate(s.setup); if (s.log) console.log('log', s.id, JSON.stringify(r)); }
      await pg.waitForTimeout(s.wait || 1000);
      if (!s.noshot) { await pg.evaluate(SNAP).catch(() => {}); await pg.screenshot({ path: `${out}/${s.id}.png`, timeout: 120000 }); console.log('shot', s.id); await pg.evaluate(UNSNAP).catch(() => {}); }
      if (s.teardown) await pg.evaluate(s.teardown);
    } catch (e) { console.log('FAIL', s.id, e.message.split('\n')[0]); }
  }
  await pg.context().close();
}
try {
  await tour('index.html?autotest&q=low', GAME, () => window.__ready === true);
  await tour('index.html?q=low', TITLE, () => window.__ready === true || !!document.querySelector('#title .tm'));
} finally {
  if (errors.length) console.log(errors.slice(0, 30).join('\n'));
  await browser.close();
  await server.close();
}
