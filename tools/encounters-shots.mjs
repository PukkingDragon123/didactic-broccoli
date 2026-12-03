// Contact sheet of the random encounters: stages each one in a fresh game at 1920x1080, fast-forwards it (rendering
// off) until its floating choice is up, turns you to face whoever is asking, renders and saves
// shots/encounters/tiles/NN_<id>.png, then composes shots/encounters/sheet.png (tools/encounters-sheet.py).
//   tools/slot.sh node tools/encounters-shots.mjs [id,id,...]
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

// id, hour, player x, z, yaw, how near they appear (m)
const SHOTS = [
  ['lost_tourist', 11, -3.0, 9.4, -1.3, 4.5],
  ['rice_grandma', 10.5, -9.5, 10.6, -1.9, 4.5],
  ['tv_interview', 14, 3.0, 9.2, -1.5, 4.8],
  ['red_feather', 13, -6.0, 9.8, 1.6, 4.5],
  ['coin_break', 15, -1.0, 8.6, -2.2, 4.0],
  ['got_a_light', 19.2, -12.0, 11.8, 1.4, 4.0],
  ['kamishibai', 15.5, 8.0, 9.6, -1.6, 5.2],
  ['fortune_teller', 20.5, 6.0, 10.4, 1.5, 4.2],
  ['drunk_salaryman', 21.5, -16.0, 10.0, -1.5, 4.2],
  ['secret_hunter', 16, 1.0, 9.6, -1.7, 4.5],
  ['paper_boy', 6.2, -4.0, 11.0, 1.7, 4.2],
  ['grandpa_friend', 12, 4.0, 10.0, 1.5, 4.5],
  ['tsume_shogi', 15, 17.0, -10.5, 2.5, 4.2],
  ['radio_exercise', 6.6, 18.0, -12.5, 0.8, 4.8],
  ['dropped_wallet', 17.5, -2.0, 10.2, -1.5, 9.0],
  ['festival_stall', 16, 10.0, 9.4, 1.6, 4.5],
];
const only = process.argv[2] ? process.argv[2].split(',') : null;

let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }
const root = resolve(import.meta.dirname, '..');
const server = await createServer({ root, configFile: resolve(root, 'vite.config.js'), server: { port: 0, host: '127.0.0.1', hmr: false, watch: { ignored: ['**/*'] } }, logLevel: 'error' });
await server.listen();
const url = `http://127.0.0.1:${server.httpServer.address().port}/index.html?autotest&q=${process.env.ENC_Q || 'medium'}`; // ENC_Q=low: lighter, for a busy shared machine
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const pg = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
const logs = [];
pg.on('console', (m) => { if (m.type() === 'error' && !/GPU stall/.test(m.text())) logs.push(`[${m.type()}] ${m.text()}`); });
pg.on('pageerror', (e) => logs.push(`[pageerror] ${e.stack || e.message}`));

const setup = ([id, h, x, z, yaw, near]) => {
  const g = window.__game, E = g.encounters;
  g.render = () => {}; // fast-forward without drawing
  for (const q of g.talk.quickList) q.list.pick(-1);
  if (g.cutscene.active) g.cutscene.finish();
  if (E.active) { E.active.abort('next shot'); for (const P of E.active.people) P.remove(); }
  g.uiOpen = false;
  E.autoAnswer(true); // whatever's still open from the last shot gets answered and walks off
  dbg.time(h); dbg.view(x, z, yaw, -0.06);
  window.__shot = { id, h, x, z, yaw, near, started: false, t: 0, result: null };
};
const advance = (sec) => {
  const g = window.__game, E = g.encounters, S = window.__shot;
  if (!S.started) {
    if (E.active || g.talk.session) { dbg.step(0.5, 1 / 30); if (g.cutscene.active) g.cutscene.finish(); return 'clearing'; }
    E.autoAnswer(false);
    dbg.time(S.h); dbg.view(S.x, S.z, S.yaw, -0.06);
    dbg.step(0.5, 1 / 30);
    S.started = true;
    E.run(S.id, { force: true, near: S.near }).then((r) => { S.result = r; }, (e) => { S.result = 'error ' + e; });
    return 'started';
  }
  dbg.step(sec, 1 / 30); S.t += sec;
  if (g.cutscene.active) g.cutscene.finish();
  const ready = g.talk.quickList.some((q) => q.list.result === null && q.list.t > 0.6) || (g.talk.session?.choice && g.talk.session.choice.result === null && g.talk.session.choice.t > 0.6);
  if (ready) return 'ready';
  if (!E.active && S.result !== null) return 'ended';
  return S.t > 120 ? 'timeout' : 'run';
};
const frame = () => {
  const g = window.__game, E = g.encounters;
  const pl = g.player.pos, v = new dbg.THREE.Vector3();
  const q = g.talk.quickList.find((q) => q.list.result === null && q.spk);
  let tx = 0, tz = 0, ty = 1.5, n = 0;
  if (q) { q.spk.headPos(v); tx = v.x; tz = v.z; ty = v.y; n = 1; if (q.list.time) { q.list.left = 999; q.list.time = 999; } }
  else for (const P of (E.active?.people || [])) { const r = P.h.root.position; if (Math.hypot(r.x - pl.x, r.z - pl.z) < 9) { tx += r.x; tz += r.z; n++; } }
  if (n) {
    tx /= n; tz /= n;
    const dx = tx - pl.x, dz = tz - pl.z, d = Math.hypot(dx, dz);
    g.player.yaw = Math.atan2(-dx, -dz) + (q ? 0.12 : 0); // a little left of them: the choices float on their right
    g.player.pitch = Math.max(-0.3, Math.min(0.08, Math.atan2(ty - 0.2 - g.player.eye, Math.max(d, 0.6))));
  }
  delete g.render;
  return new Promise((res) => { let k = 0; const f = () => (++k > 3 ? res(true) : requestAnimationFrame(f)); requestAnimationFrame(f); });
};

const out = [];
try {
  await pg.goto(url, { waitUntil: 'load', timeout: 120000 });
  await pg.waitForFunction(() => window.__ready === true && window.dbg?.encounters, null, { timeout: 240000 });
  await pg.evaluate(() => { dbg.shopOpen(); dbg.encounters.auto(false); });
  mkdirSync(resolve(root, 'shots/encounters/tiles'), { recursive: true });
  for (let i = 0; i < SHOTS.length; i++) {
    const s = SHOTS[i];
    if (only && !only.includes(s[0])) continue;
    await pg.evaluate(setup, s);
    let st = 'run';
    const t0 = Date.now();
    for (let k = 0; k < 2000; k++) {
      st = await pg.evaluate(advance, 1);
      if (st === 'ready' || st === 'ended' || st === 'timeout') break;
    }
    await pg.evaluate(frame);
    await pg.waitForTimeout(400);
    const path = `shots/encounters/tiles/${String(i).padStart(2, '0')}_${s[0]}.png`;
    await pg.screenshot({ path: resolve(root, path), timeout: 180000 });
    const t = await pg.evaluate(() => window.__shot.t);
    out.push(`${s[0].padEnd(18)} ${st.padEnd(8)} ${t} game s, ${Math.round((Date.now() - t0) / 1000)} s`);
    console.log(out.at(-1));
  }
  await pg.evaluate(() => window.__game.encounters.active?.abort('done'));
  console.log('script errors', await pg.evaluate(() => dbg.encounters.stats().errors));
} catch (e) { console.error('ERROR', e.message); }
console.log('console errors', logs.length, logs.slice(0, 20).join('\n'));
await browser.close();
await server.close();
try { console.log(execFileSync('python3', [resolve(root, 'tools/encounters-sheet.py')], { cwd: root }).toString().trim()); } catch (e) { console.error('sheet', e.message); }
