// Decor survey: boots the game once (q=medium by default) and snaps the 3D canvas (no HUD) of every place the player
// can go, lane to Kaikan, with the render time, draw calls and triangles of each view (headless SwiftShader: compare
// runs, not absolute FPS). Used for the set-dressing pass (before / after pairs, shots/decor/).
//   node tools/decor-views.mjs [--tag before] [--q medium] [--size 1280x720] [--views lane_w,garage_front,...] [--frames 6]
//   -> shots/decor/<tag>/<view>.png and shots/decor/<tag>/times.json          (wrap it in tools/slot.sh)
//   --extra '&nodecor': appended to the page URL (the set dressing left out, for before shots and perf A/B)
//   --eval file.js: also evaluates that script (an expression) once after boot and writes its result to <tag>/eval.txt
//   --wait ms: how long each view waits for its lazily loaded models before the light probes (default 2500)
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const flag = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const Q = flag('q', 'medium'), TAG = flag('tag', 'now'), EXTRA = flag('extra', ''), FRAMES = +flag('frames', 6), HOUR = +flag('hour', 13), WAIT = +flag('wait', 2500);
const [W, H] = flag('size', '1280x720').split('x').map(Number);
const P = Math.PI;

// view: setup code (game, dbg in scope). Exteriors: places.setWhere(null) first. Interiors: zone-local via dbg.growth.go.
const OUT = 'game.places.setWhere(null);';
const VIEWS = {
  lane_w: OUT + `dbg.view(-15, 9.2, P / 2 - 0.12, 0.0);`,
  lane_e: OUT + `dbg.view(15, 9.6, -P / 2 + 0.1, 0.0);`,
  lane_mid: OUT + `dbg.view(-4, 12.6, -P / 2 - 0.55, -0.02);`,
  underpass_w: OUT + `dbg.view(-23.0, 9.4, P / 2 + 0.12, 0.02);`,
  underpass_e: OUT + `dbg.view(23.0, 9.4, -P / 2 - 0.12, 0.02);`,
  underpass_w2: OUT + `dbg.view(-25.0, 8.0, 2.62, -0.06);`,
  underpass_e2: OUT + `dbg.view(25.0, 8.0, -2.62, -0.06);`,
  tun_w_in: OUT + `dbg.view(-26.6, 8.4, P / 2 + 0.35, 0.02);`,
  tun_e_in: OUT + `dbg.view(26.6, 8.4, -P / 2 - 0.35, 0.02);`,
  clk_garage: OUT + `dbg.view(0.0, -2.6, 0.0, 0.24);`,
  clk_station: OUT + `dbg.view(39.8, 10.5, P, 0.2);`,
  passage: OUT + `dbg.view(10.55, 4.6, 0.0, -0.05);`,
  passage_turn: OUT + `dbg.view(10.45, 1.6, -0.12, -0.08);`,
  plaza: OUT + `dbg.view(11.6, -4.3, -P / 2 + 0.15, -0.06);`,
  backstreet: OUT + `dbg.view(12.4, -18.8, -P / 2 + 0.05, -0.04);`,
  backstreet_e: OUT + `dbg.view(20.6, -18.75, -P / 2 + 0.06, -0.06);`,
  vacant_lot: OUT + `dbg.view(23.2, -18.4, -0.15, -0.1);`,
  park: OUT + `dbg.view(18.3, -5.0, 0.2, -0.05);`,
  mikawaya: OUT + `dbg.view(-12.4, 15.55, P, -0.06);`,
  garage_front: OUT + `dbg.shopOpen?.(); dbg.view(0.6, 3.4, 0.35, -0.12);`,
  garage_back: OUT + `dbg.shopOpen?.(); dbg.view(-0.4, -3.6, P - 0.3, -0.1);`,
  museum: OUT + `dbg.museum(false); dbg.view(0, -6.0, 0, -0.06);`,
  ramen: `dbg.needs.enter("ramen"); game.player.pitch = -0.08;`,
  ramen_b: `dbg.needs.enter("ramen"); game.player.pos.set(121.0, 0, -79.25); game.player.yaw = 2.5; game.player.pitch = -0.1;`,
  room: `dbg.growth.go("room"); game.player.pos.set(80.75, 0, -79.6); game.player.yaw = 0.45; game.player.pitch = -0.12;`,
  room_b: `dbg.growth.go("room"); game.player.pos.set(79.4, 0, -78.9); game.player.yaw = -0.9; game.player.pitch = -0.12;`,
  back103: `dbg.growth.own("home103", "hobby"); dbg.growth.go("home103", 1.6, -0.5, 0.8, -0.12);`,
  kitchen: `dbg.growth.own("home103"); dbg.growth.go("home103", -0.4, 0.85, P + 0.25, -0.22);`,
  bath: `dbg.growth.own("home103"); dbg.growth.go("home103", 1.3, 2.3, -0.35, -0.4);`,
  clk_kitchen: `dbg.growth.own("home103"); dbg.growth.go("home103", -0.45, 2.0, -P / 2, 0.02);`,
  clk_back: `dbg.growth.own("home103"); dbg.growth.go("home103", 1.75, -1.3, 0.0, 0.1);`,
  annex: `dbg.growth.own("annex"); dbg.growth.annex(5); dbg.growth.go("annex");`,
  annex_b: `dbg.growth.own("annex"); dbg.growth.annex(5); dbg.growth.go("annex"); game.player.yaw += P;`,
  mall1: `dbg.growth.own("annex", "mall"); dbg.growth.go("mall1");`,
  mall1_b: `dbg.growth.own("annex", "mall"); dbg.growth.go("mall1"); game.player.yaw += P * 0.75;`,
  mall1_c: `dbg.growth.own("annex", "mall"); dbg.growth.go("mall1", -4.6, 6.0, 2.34, -0.12);`,
  mall1_d: `dbg.growth.own("annex", "mall"); dbg.growth.go("mall1", -2.6, 1.8, P / 2 + 0.12, -0.1);`,
  mall1_e: `dbg.growth.own("annex", "mall"); dbg.growth.go("mall1", 6.4, 2.4, -0.75, -0.12);`,
  mall2: `dbg.growth.own("annex", "mall", "mall2"); dbg.growth.go("mall2");`,
  mall3: `dbg.growth.own("annex", "mall", "mall2", "mall3"); dbg.growth.go("mall3");`,
  mall4: `dbg.growth.own("annex", "mall", "mall2", "mall3", "mall4"); dbg.growth.go("mall4");`,
};
const list = flag('views', Object.keys(VIEWS).join(',')).split(',');

let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }
const root = resolve(import.meta.dirname, '..');
const server = await createServer({ root, configFile: resolve(root, 'vite.config.js'), server: { port: 0, host: '127.0.0.1', hmr: false, watch: { ignored: ['**/*'] }, fs: { strict: false } }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
try {
  const ctx = await browser.newContext({ viewport: { width: W, height: H } });
  await ctx.addInitScript((qq) => { try { localStorage.setItem('gacha-garage-save-v2', JSON.stringify({ settings: { quality: qq } })); } catch { /* */ } }, Q);
  const pg = await ctx.newPage();
  pg.on('console', (m) => { const t = m.text(); if ((m.type() === 'error' || /GL_INVALID|WebGL: /.test(t)) && !/GPU stall|willReadFrequently/.test(t)) errors.push(`[${m.type()}] ${t}`); });
  pg.on('pageerror', (e) => errors.push(`[pageerror] ${e.stack || e.message}`));
  await pg.goto(`http://127.0.0.1:${server.httpServer.address().port}/index.html?autotest&q=${Q}${EXTRA}`, { waitUntil: 'load', timeout: 240000 });
  await pg.waitForFunction(() => window.__ready === true, null, { timeout: 300000 });
  await pg.evaluate(() => { window.dbg.growth?.level?.(30); window.dbg.growth?.bank?.(1e9); });
  const dir = resolve(root, 'shots/decor', TAG);
  mkdirSync(dir, { recursive: true });
  if (flag('eval')) {
    try { const r = await pg.evaluate(readFileSync(flag('eval'), 'utf8')); writeFileSync(resolve(dir, 'eval.txt'), String(r)); console.log('eval written'); } catch (e) { console.log('eval failed', e.message.slice(0, 300)); }
  }
  const tf = resolve(dir, 'times.json'), times = existsSync(tf) ? JSON.parse(readFileSync(tf, 'utf8')) : {}; // (runs add to it)
  for (const name of list) {
    if (!VIEWS[name]) { console.log('unknown view', name); continue; }
    const setup = 'const P = Math.PI;' + VIEWS[name];
    try {
      await pg.evaluate(({ setup, hour }) => {
        const g = window.__game, dbg = window.dbg, R = g.renderer;
        dbg.time(hour);
        // eslint-disable-next-line no-new-func
        const run = () => new Function('game', 'dbg', setup)(g, dbg);
        run();
        for (let k = 0; k < 3 && g.cutscene?.active; k++) { g.cutscene.finish(); dbg.step(0.2); run(); }
        dbg.time(hour);
        dbg.step(1.5);
        if (g.cutscene?.active) { g.cutscene.finish(); run(); }
        run(); // (stepping lets the player drift: place the camera again)
        for (let i = 0; i < 2; i++) { g.update(1 / 30); R.render(1 / 30, g.time); }
      }, { setup, hour: HOUR });
      // models load lazily: give them a moment, then the room light probes in fenced chunks
      await pg.waitForTimeout(WAIT);
      for (let k = 0; k < 400; k++) {
        const more = await pg.evaluate(() => { const R = window.__game.renderer, gl = R.renderer.getContext(); const m = R.gi?.finish?.(6); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); return !!m; });
        if (!more) break;
      }
      const res = await pg.evaluate(async ({ setup, frames }) => {
        const g = window.__game, R = g.renderer, dbg = window.dbg;
        new Function('game', 'dbg', setup)(g, dbg);
        for (let i = 0; i < 4; i++) { g.update(1 / 30); R.render(1 / 30, g.time); }
        new Function('game', 'dbg', setup)(g, dbg);
        for (let i = 0; i < 2; i++) { g.update(1 / 60); R.render(1 / 60, g.time); }
        const gl = R.renderer.getContext(), px = new Uint8Array(4);
        const info = R.renderer.info, all = [];
        info.autoReset = false;
        let calls = 0, tris = 0;
        for (let i = 0; i < frames; i++) {
          info.reset();
          const t0 = performance.now();
          g.update(1 / 60); R.render(1 / 60, g.time);
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          all.push(performance.now() - t0);
          calls = info.render.calls; tris = info.render.triangles;
        }
        all.sort((a, b) => a - b);
        info.autoReset = true;
        R.render(1 / 60, g.time);
        const p = g.player.pos;
        return { ms: all[all.length >> 1], calls, tris, url: R.renderer.domElement.toDataURL('image/png'), where: g.places?.where || 'lane', at: [+p.x.toFixed(2), +p.z.toFixed(2), +g.player.yaw.toFixed(2)] };
      }, { setup, frames: FRAMES });
      writeFileSync(resolve(dir, name + '.png'), Buffer.from(res.url.split(',')[1], 'base64'));
      times[name] = { ms: +res.ms.toFixed(1), calls: res.calls, tris: res.tris, where: res.where, at: res.at };
      console.log(name, JSON.stringify(times[name]));
    } catch (e) { console.log('view failed', name, e.message.slice(0, 300)); }
  }
  writeFileSync(tf, JSON.stringify(times, null, 1));
} catch (e) { console.error('ERROR', e.stack || e.message); }
finally {
  if (errors.length) console.log('console errors:\n' + [...new Set(errors)].slice(0, 30).join('\n'));
  else console.log('no console errors');
  await browser.close();
  await server.close();
}
