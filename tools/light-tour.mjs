// Lighting tour: every area at four times of day (07:15, 12:30, 17:48, 21:30), canvas-only snaps (no HUD), plus a
// contact sheet (rows = places, columns = times).
// Usage: node tools/light-tour.mjs [--tag after] [--q high] [--size 960x540] [--views lane,garage,...] [--hours 7.25,12.5]
//   [--root shots/light2] -> <root>/<tag>/<view>_<hh>.png and <root>/<tag>.png (the sheet)
// Wrap it in tools/slot.sh on a shared machine.
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const flag = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const TAG = flag('tag', 'now'), Q = flag('q', 'high'), EXTRA = flag('extra', ''), ROOT = flag('root', 'shots/light2');
const [W, H] = flag('size', '960x540').split('x').map(Number);
const EXPS = flag('exps', '') ? flag('exps', '').split(',').map(Number) : null; // (tuning: --exps 1,1.3,1.6)
const HOURS = flag('hours', '7.25,12.5,17.8,21.5').split(',').map(Number);
const P = Math.PI;
// setup (game, dbg in scope); exteriors leave any room first
const OUT = 'game.places.setWhere?.(null);';
const VIEWS = {
  lane: OUT + `dbg.view(12, 10.6, ${-P / 2 - 0.12}, 0.02);`,
  garage: OUT + 'dbg.shopOpen?.(); game.gachaDebug.setup(); dbg.view(0.6, 3.4, 0.35, -0.12);',
  // (the shutter rolled down, seen from the back of the garage: what shows past its edges and the window)
  garageShut: OUT + 'game.gachaDebug.setup(); game.garage.setShutter(0, true); dbg.view(-0.9, -2.6, Math.PI + 0.32, 0.06);',
  mikawaya: OUT + `dbg.view(-12.4, 15.55, ${P}, -0.06);`,
  station: OUT + 'dbg.roadworks.open(); dbg.station.go("gate"); await dbg.station.ready(15);',
  // (the station front from the plaza: the canopy's underside, its tubes and the pavement under it)
  canopy: OUT + 'dbg.roadworks.open(); dbg.station.go([44.6, 14.4, -0.45], { pitch: 0.14 }); await dbg.station.ready(15);',
  riverside: OUT + 'dbg.fishing?.pepsi?.(); dbg.river.go("wide");',
  // (down on the floodplain, the river on the left: the bank lamps, the willows and the lamps on the water)
  riverBank: OUT + 'dbg.fishing?.pepsi?.(); dbg.river.go([-55.0, 16.0], 0.25, -0.04);',
  room: 'dbg.growth.go("room"); game.player.pos.set(80.75, 0, -79.6); game.player.yaw = 0.45; game.player.pitch = -0.12;',
  salon: 'SALON',
};
const list = flag('views', Object.keys(VIEWS).join(',')).split(',');

let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }
const root = resolve(import.meta.dirname, '..');
const server = await createServer({ root, configFile: resolve(root, 'vite.config.js'), server: { port: 0, host: '127.0.0.1', hmr: false, watch: { ignored: ['**/*'] }, fs: { strict: false } }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
const dir = resolve(root, ROOT, TAG);
mkdirSync(dir, { recursive: true });
const files = [];
try {
  const ctx = await browser.newContext({ viewport: { width: W, height: H } });
  await ctx.addInitScript((qq) => { try { localStorage.setItem('gacha-garage-save-v2', JSON.stringify({ settings: { quality: qq }, perfRun: true })); } catch { /* */ } }, Q);
  const pg = await ctx.newPage();
  pg.on('console', (m) => { const t = m.text(); if (t.startsWith('tour ')) console.log(t); if (m.type() === 'error' && !/GPU stall|willReadFrequently/.test(t)) errors.push(`[${m.type()}] ${t}`); });
  pg.on('pageerror', (e) => errors.push(`[pageerror] ${e.stack || e.message}`));
  await pg.goto(`http://127.0.0.1:${server.httpServer.address().port}/index.html?autotest&q=${Q}${EXTRA}`, { waitUntil: 'load', timeout: 240000 });
  await pg.waitForFunction(() => window.__ready === true, null, { timeout: 300000 });
  if (EXPS) await pg.evaluate((e) => { window.__exps = e; }, EXPS);
  if (args.includes('--log')) await pg.evaluate(() => { window.__tourLog = true; });
  for (const view of list) {
    const row = [];
    for (const h of HOURS) {
      const name = `${view}_${String(Math.floor(h)).padStart(2, '0')}${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
      let url;
      if (VIEWS[view] === 'SALON') {
        url = await pg.evaluate(async (hh) => {
          const game = window.__game, dbg = window.dbg;
          dbg.time(hh); dbg.step(0.5);
          if (!dbg.dressing.ready()) {
            dbg.dressing.open('menu');
            const t0 = performance.now();
            while (!dbg.dressing.ready() && performance.now() - t0 < 120000) await new Promise((r) => setTimeout(r, 500));
            dbg.dressing.skip();
          }
          dbg.dressing.pause(true);
          dbg.dressing.shot('wide');
          dbg.dressing.step(1.5);
          return game.dressing.room.stage.canvas.toDataURL('image/png');
        }, h);
      } else {
        url = await pg.evaluate(async ([code, hh]) => {
          const game = window.__game, dbg = window.dbg;
          if (game.dressing?.isOpen) { game.dressing.close(); await new Promise((r) => setTimeout(r, 1500)); }
          await (new Function('game', 'dbg', `return (async () => { ${code} })();`))(game, dbg);
          dbg.time(hh); dbg.step(1.2);
          dbg.time(hh);
          const R = game.renderer;
          R.render(1 / 30, game.time);
          // (the room light baked in small batches with a fence between: SwiftShader drops the context when handed
          // thousands of draws at once)
          const gl = R.renderer.getContext(), px = new Uint8Array(4);
          for (let i = 0; i < 400 && R.gi.finish(6); i++) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          R.render(1 / 30, game.time);
          for (let i = 0; i < 400 && R.gi.finish(6); i++) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          for (let i = 0; i < 4; i++) { game.update(1 / 30); R.render(1 / 30, game.time); }
          R.render(0, game.time);
          if (gl.isContextLost()) throw new Error('context lost');
          if (window.__exps) { // (tuning: the same baked frame at several exposures)
            window.__expShots = window.__exps.map((e) => { R.grade.uniforms.uExposure.value = e; R.render(0, game.time); return R.renderer.domElement.toDataURL('image/png'); });
          }
          if (window.__tourLog) console.log('tour', hh, JSON.stringify([R.grade.uniforms.uExposure.value, R.gi.on, R.gi.cur?.id, R.gi.cur?.vol?.has, game.lighting.outK, game.scene.environmentIntensity, game.garage.lightsOn]));
          return R.renderer.domElement.toDataURL('image/png');
        }, [VIEWS[view], h]);
      }
      const ex = await pg.evaluate(() => { const x = window.__expShots; window.__expShots = null; return x; });
      if (ex) ex.forEach((u, i) => writeFileSync(resolve(dir, `${name}_e${EXPS[i]}.png`), Buffer.from(u.split(',')[1], 'base64')));
      const f = resolve(dir, name + '.png');
      writeFileSync(f, Buffer.from(url.split(',')[1], 'base64'));
      row.push(f);
      console.log('saved', name);
    }
    files.push(row);
  }
} catch (e) { console.error('ERROR', e.stack || e.message); }
finally {
  if (errors.length) console.log(errors.slice(0, 30).join('\n'));
  await browser.close();
  await server.close();
}
// the sheet: one row per place, one column per time, labelled
const py = `
import sys, json
from PIL import Image, ImageDraw
rows = json.loads(sys.argv[1]); out = sys.argv[2]; hours = json.loads(sys.argv[3])
ims = [[Image.open(f).convert('RGB') for f in r] for r in rows if r]
w, h = ims[0][0].size
s = min(1.0, 7800 / (w * len(hours) + 120), 7800 / (h * len(ims) + 40))
tw, th = int(w * s), int(h * s)
sheet = Image.new('RGB', (120 + tw * len(hours), 40 + th * len(ims)), (24, 24, 28))
d = ImageDraw.Draw(sheet)
for j, hh in enumerate(hours): d.text((120 + j * tw + 8, 12), '%02d:%02d' % (int(hh), round((hh % 1) * 60)), fill=(240, 240, 240))
for i, r in enumerate(ims):
  d.text((8, 40 + i * th + th // 2), rows[i][0].split('/')[-1].rsplit('_', 1)[0], fill=(240, 240, 240))
  for j, im in enumerate(r): sheet.paste(im.resize((tw, th)), (120 + j * tw, 40 + i * th))
sheet.save(out)
print('sheet', out, sheet.size)
`;
if (files.length) execFileSync('python3', ['-c', py, JSON.stringify(files), resolve(root, ROOT, TAG + '.png'), JSON.stringify(HOURS)], { stdio: 'inherit' });
