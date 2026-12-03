// Headless soak test for the random encounters (src/life/encounters/): a fresh game, the shop open, the clock at 4x,
// every floating choice answered at random, the player moved round the lane, the passage, the park and the back street
// every ~50 game seconds, for N in-game days (dbg.step: no rendering needed). Checks every staged person and every
// kid tagging along: never off walkable ground (through a wall), never inside you, never stuck with a path for 14 s;
// and the console stays clean. Writes shots/encounters/SOAK.txt (counts per day by area, outcomes, ambient counters).
//   tools/slot.sh node tools/encounters-soak.mjs [days=3] [timeoutMinutes=40]
// Or stage every encounter once, in turn (follow-ups too, at a fitting hour, random answers after 7 s) and list the
// outcomes in shots/encounters/ALL.txt; every open choice (quick or in a chat) is checked for the asker's line still up, and
// passers-by for keeping clear (1.5 m, never between you and the speaker):
//   tools/slot.sh node tools/encounters-soak.mjs all [fromIndex=0] [timeoutMinutes=40]
// Or measure the pace in REAL time at clock speed 1 (rate: off / rare / normal / often): encounters per real minute
// outside, ambient interactions per minute with people near, greetings; appends to shots/encounters/RATES.txt:
//   tools/slot.sh node tools/encounters-soak.mjs rates [realMinutes=60] [rate=normal] [timeoutMinutes=40]
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ALL = process.argv[2] === 'all', RATES = process.argv[2] === 'rates';
const days = ALL || RATES ? 0 : +(process.argv[2] || 3), from = ALL ? +(process.argv[3] || 0) : 0, timeoutMin = +(process.argv[ALL || RATES ? 4 : 3] || 40);
const rateMin = RATES ? +(process.argv[3] || 60) : 0, rateName = RATES ? process.argv[4] || 'normal' : null;
const timeoutR = RATES ? +(process.argv[5] || 40) : 0;
let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }
const root = resolve(import.meta.dirname, '..');
const server = await createServer({ root, configFile: resolve(root, 'vite.config.js'), server: { port: 0, host: '127.0.0.1', hmr: false, watch: { ignored: ['**/*'] } }, logLevel: 'error' });
await server.listen();
const url = `http://127.0.0.1:${server.httpServer.address().port}/index.html?autotest&q=verylow`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const pg = await (await browser.newContext({ viewport: { width: 640, height: 360 } })).newPage();
const logs = [];
pg.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/Clock|GPU stall/.test(m.text())) logs.push(`[${m.type()}] ${m.text()}`); });
pg.on('pageerror', (e) => logs.push(`[pageerror] ${e.stack || e.message}`));

const driver = (DAYS) => {
  const g = window.__game, E = g.encounters, A = g.areas.lane;
  dbg.shopOpen(); dbg.time(7); dbg.view(0, 9.5, -1.5, 0);
  E.autoAnswer(true);
  g.clock.speed = 4;
  g.render = () => { g.camera.updateMatrixWorld(); }; // nothing to look at: no drawing (less memory and CPU on a shared machine)
  const pts = [[0, 9.5], [-12, 10.5], [14, 8.5], [22, 7.5], [-22, 11], [6, 12.5], [-6, 8], [10.55, 0.5], [16, -10], [20, -14], [13.5, -7], [18.3, -18.8], [24, -9]];
  const S = window.__soak = { t: 0, walls: 0, wallList: [], overlap: 0, overlapList: [], stuck: 0, stuckList: [], moves: 0, err: null, start: g.clock.day, peopleMax: 0, encPeopleMax: 0, followMax: 0 };
  const last = new Map();
  let moveT = 0;
  const tick = () => {
    try {
      dbg.step(2, 1 / 30); S.t += 2; moveT += 2;
      // a cutscene that waits for a click (headless nobody clicks): let it finish after a while
      // the closing-time card waits for a choice: call it a day, like a player would (sleeps till 8)
      const sum = document.querySelector('#daysum.on button[data-v="sleep"]');
      if (sum && g.cutscene.active) { sum.click(); S.nights = (S.nights || 0) + 1; }
      else if (g.cutscene.active) { S.cutT = (S.cutT || 0) + 2; if (S.cutT > 30) { g.cutscene.finish(); S.cuts = (S.cuts || 0) + 1; S.cutT = 0; } } else S.cutT = 0;
      if (!g.cutscene.active && g.uiOpen && !document.querySelector('#daysum.on')) { S.uiT = (S.uiT || 0) + 2; if (S.uiT > 20) { g.uiOpen = false; S.uiFix = (S.uiFix || 0) + 1; S.uiT = 0; } } else S.uiT = 0;
      if (moveT > 50) { moveT = 0; const [x, z] = pts[Math.floor(Math.random() * pts.length)]; dbg.view(x + Math.random() - 0.5, z + Math.random() - 0.5, Math.random() * 6.28, 0); S.moves++; last.clear(); }
      const pl = g.player.pos;
      S.peopleMax = Math.max(S.peopleMax, g.pedestrians.list.length);
      let n = 0, f = 0;
      for (const p of g.pedestrians.list) {
        if (!p.encounter && p.state !== 'enc_follow') continue;
        if (p.encounter) n++; else f++;
        const r = p.h.root.position, id = p.encounter?.def?.id || 'follow';
        if (!A.walkable(r)) {
          // brushing a wall (centre within the 0.25 m feet margin) vs. through it (centre beyond the wall line)
          if (A.inside?.(r)) { S.brush = (S.brush || 0) + 1; if ((S.brushList ||= []).length < 12) S.brushList.push([id, +r.x.toFixed(2), +r.z.toFixed(2)]); }
          else { S.walls++; if (S.wallList.length < 25) S.wallList.push([id, +r.x.toFixed(2), +r.z.toFixed(2), p.state]); }
        }
        const d = Math.hypot(pl.x - r.x, pl.z - r.z);
        if (d < 0.32) { S.overlap++; if (S.overlapList.length < 10) S.overlapList.push([id, +d.toFixed(2)]); }
        const Lp = last.get(p) || { x: r.x, z: r.z, t: 0 };
        if (p.path.length && !p.talking && !p.wait && Math.hypot(Lp.x - r.x, Lp.z - r.z) < 0.05) { Lp.t += 2; if (Lp.t >= 14) { S.stuck++; if (S.stuckList.length < 25) S.stuckList.push([id, +r.x.toFixed(1), +r.z.toFixed(1), p.path.length, p.state]); Lp.t = -1e9; } }
        else { Lp.x = r.x; Lp.z = r.z; Lp.t = Math.min(Lp.t, 0); }
        last.set(p, Lp);
      }
      S.encPeopleMax = Math.max(S.encPeopleMax, n); S.followMax = Math.max(S.followMax, f);
      S.day = g.clock.day; S.hour = +g.clock.hours.toFixed(2);
      if (g.clock.day - S.start >= DAYS) { clearInterval(S.iv); S.done = true; }
    } catch (e) { S.err = String(e.stack || e).slice(0, 800); clearInterval(S.iv); }
  };
  S.iv = setInterval(tick, 15);
};

// every encounter once, in turn
const driverAll = (FROM) => {
  const g = window.__game, E = g.encounters;
  dbg.shopOpen();
  E.autoAnswer(true, null, 7); // (slow answers: the asker's line has to stay up the whole time)
  g.render = () => { g.camera.updateMatrixWorld(); };
  const ids = E.list().map((d) => d.id).slice(FROM);
  const HOURS = { drunk_salaryman: 22, fortune_teller: 20.5, fire_watch: 21, paper_boy: 6, radio_exercise: 6.6, takuhatsu: 8, kamishibai: 15.5, got_a_light: 19, pickpocket: 17.5 };
  const R = window.__all = { i: 0, ids, res: [], err: null, t: 0, cur: null, done: false, cuts: 0, q: 0, qMiss: 0, qMissList: [], qObj: 0 };
  // a choice open for a while: is the asker's last line still up over them?
  const checkLine = () => {
    const st = E.active, S = g.talk.session, ch = S?.choice;
    // the cinematic chat: whoever spoke last (them, or one of the cast) still has a line up
    if (ch && ch.result === null && ch.t >= 2) {
      R.q++;
      const T = [S.spk.target, ...Object.values(S.cast || {}).map((c) => c.target)];
      if (!g.bubbles.list.some((b) => T.includes(b.target) && !b.closing && !b.dead && b.t < b.life)) { R.qMiss++; if (R.qMissList.length < 20) R.qMissList.push([R.cur, 'chat', +ch.t.toFixed(1)]); }
    }
    for (const q of g.talk.quickList) {
      if (q.list.result !== null || q.list.t < 2) continue;
      const P = st?.people.find((x) => x.p === q.who);
      if (!P) { R.qObj++; continue; }
      R.q++;
      if (!g.bubbles.list.some((b) => b.target === P.h && !b.closing && !b.dead && b.t < b.life)) {
        R.qMiss++;
        const b = P.line?.line;
        if (R.qMissList.length < 20) R.qMissList.push([R.cur, (P.lineText || '(never spoke)').slice(0, 24), b ? [b.life === Infinity ? 'held' : +(b.life - b.t).toFixed(1), b.closing, !!b.dead] : null, +q.list.t.toFixed(1)]);
      }
    }
  };
  let running = false, t0 = 0;
  const next = () => {
    if (R.i >= ids.length) { R.done = true; clearInterval(R.iv); return; }
    const id = ids[R.i++];
    R.cur = id; running = true; t0 = R.t;
    if (g.cutscene.active) g.cutscene.finish();
    dbg.time(HOURS[id] ?? 12);
    dbg.view(-6 + Math.random() * 12, 9.5, Math.random() * 6.28, 0);
    E.run(id, { force: true, near: 6 }).then((r) => { R.res.push([id, r, Math.round(R.t - t0)]); running = false; }, (e) => { R.res.push([id, 'REJECTED ' + e, 0]); running = false; });
  };
  R.iv = setInterval(() => {
    try {
      if (!running) next();
      if (g.cutscene.active) { R.cuts++; g.cutscene.finish(); }
      for (let k = 0; k < 3; k++) { dbg.step(0.5, 1 / 30); checkLine(); }
      R.t += 1.5;
      if (running && R.t - t0 > 400) { R.res.push([R.cur, 'STUCK (still running after 400 s)', 400]); E.active?.abort('test timeout'); }
    } catch (e) { R.err = String(e.stack || e).slice(0, 600); clearInterval(R.iv); }
  }, 15);
};

// the pace in real time: clock speed 1, a player strolling the lane and the park (a new spot every ~45 s, looking along
// the street, staying put while an encounter runs), answers after 2.5 s
const driverRates = ([MIN, RATE]) => {
  const g = window.__game, E = g.encounters, A0 = g.aware?.stats || {};
  dbg.shopOpen(); dbg.time(9); dbg.view(0, 9.5, Math.PI / 2, 0);
  E.rate = RATE;
  E.autoAnswer(true, null, 2.5);
  g.clock.speed = 1;
  g.render = () => { g.camera.updateMatrixWorld(); };
  const pts = [[0, 9.5, 1], [-12, 10.5, 1], [14, 8.5, 1], [22, 7.5, 1], [-22, 11, 1], [6, 12.5, 1], [-6, 8, 1], [10.55, 0.5, 0], [16, -10, 0], [20, -14, 0], [13.5, -7, 0], [24, -9, 0]];
  const R = window.__rates = { t: 0, done: false, err: null, nights: 0, moves: 0, a0: { greetLines: A0.greetLines || 0, greetings: A0.greetings || 0, nods: A0.nods || 0 } };
  let moveT = 0;
  const tick = () => {
    try {
      dbg.step(2, 1 / 30); R.t += 2; moveT += 2;
      const sum = document.querySelector('#daysum.on button[data-v="sleep"]');
      if (sum) { sum.click(); R.nights++; }
      else if (g.cutscene.active) { R.cutT = (R.cutT || 0) + 2; if (R.cutT > 30) { g.cutscene.finish(); R.cutT = 0; } } else R.cutT = 0;
      if (!g.cutscene.active && g.uiOpen && !document.querySelector('#daysum.on')) { R.uiT = (R.uiT || 0) + 2; if (R.uiT > 20) { g.uiOpen = false; R.uiT = 0; } } else R.uiT = 0;
      if (moveT > 45 && !E.active) {
        moveT = 0;
        const [x, z, lane] = pts[Math.floor(Math.random() * pts.length)];
        const yaw = lane ? (Math.random() < 0.5 ? Math.PI / 2 : -Math.PI / 2) + (Math.random() - 0.5) * 0.6 : Math.random() * 6.28;
        dbg.view(x + Math.random() - 0.5, z + Math.random() - 0.5, yaw, 0); R.moves++;
      }
      R.day = g.clock.day; R.hour = +g.clock.hours.toFixed(2);
      if (R.t >= MIN * 60) { R.done = true; clearInterval(R.iv); }
    } catch (e) { R.err = String(e.stack || e).slice(0, 800); clearInterval(R.iv); }
  };
  R.iv = setInterval(tick, 15);
};

let out = null, crash = null;
if (RATES) {
  let r = null;
  try {
    await pg.goto(url, { waitUntil: 'load', timeout: 120000 });
    await pg.waitForFunction(() => window.__ready === true && window.dbg?.encounters, null, { timeout: 240000 });
    await pg.evaluate(driverRates, [rateMin, rateName]);
    const t0 = Date.now();
    const grab = () => pg.evaluate(() => { const R = window.__rates, A = window.__game.aware?.stats || {}; return { heap: Math.round((performance.memory?.usedJSHeapSize || 0) / 1e6), R: (({ iv, ...x }) => x)(R), st: dbg.encounters.stats(), greet: { lines: (A.greetLines || 0) - R.a0.greetLines, all: (A.greetings || 0) - R.a0.greetings, nods: (A.nods || 0) - R.a0.nods } }; });
    for (;;) {
      await pg.waitForTimeout(30000);
      r = await grab();
      console.log(`[${Math.round((Date.now() - t0) / 1000)}s]`, JSON.stringify({ t: r.R.t, day: r.R.day, hour: r.R.hour, staged: r.st.staged, outT: r.st.outT, err: r.R.err, heapMB: r.heap }));
      if (r.R.done || r.R.err || Date.now() - t0 > timeoutR * 60000) break;
    }
  } catch (e) { console.error('ERROR', e.message); crash = e.message; }
  if (r) {
    const st = r.st, am = st.ambient || {}, C = st.clearance || {}, so = st.startsOut || [];
    const gaps = so.slice(1).map((v, i) => v - so[i]).sort((a, b) => a - b);
    const mean = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 0;
    const kinds = ['remarks', 'asides', 'weather', 'shop', 'favours', 'follows', 'events', 'stares', 'blocks'];
    const amb = kinds.reduce((a, k) => a + (am[k] || 0), 0), all = amb + r.greet.lines;
    const m = (sec) => (sec / 60).toFixed(2);
    const L = [
      `== rate "${rateName}": ${m(r.R.t)} real minutes simulated at clock speed 1 (day ${r.R.day} ${r.R.hour}h, ${r.R.nights} nights slept${r.R.err ? ', DRIVER ERROR ' + r.R.err : ''}${crash ? ', browser: ' + crash : ''})`,
      `outside (an encounter could happen): ${m(st.outT)} min; encounters started by the pacing: ${so.length} -> one every ${so.length ? m(st.outT / so.length) : '-'} real min outside`,
      `  start-to-start (outside time): mean ${m(mean)} min, median ${gaps.length ? m(gaps[gaps.length >> 1]) : '-'}, shortest ${gaps.length ? m(gaps[0]) : '-'}, longest ${gaps.length ? m(gaps[gaps.length - 1]) : '-'}; finished ${st.done}, aborted ${st.aborted}, errors ${st.errors}`,
      `ambient: out on the lane ${m(am.outT || 0)} min, with somebody within 8 m ${m(am.nearT || 0)} min; interactions ${amb} (${kinds.map((k) => `${k} ${am[k] || 0}`).join(', ')}) + greeting lines ${r.greet.lines} (aware.js; ${r.greet.all} greetings incl. silent nods)`,
      `  -> one every ${all ? ((am.nearT || 0) / all).toFixed(0) : '-'} s with people near (${amb ? ((am.nearT || 0) / amb).toFixed(0) : '-'} s counting ours only); lines said ${am.lines}, none twice in a game day`,
      `passers-by during scenes (${Math.round(C.activeT || 0)} s): closest ${(C.minD ?? 0).toFixed(2)} m; seconds with someone < 1.5 m ${(C.nearT || 0).toFixed(1)} (${(C.nearLateT || 0).toFixed(1)} after a scene's first 3 s), between you and the speaker ${(C.betweenT || 0).toFixed(1)} (${(C.betweenLateT || 0).toFixed(1)}); detours ${C.detours}, stopped to watch ${C.watchers}, eased aside ${C.eased}`,
      `  too close [encounter, who, state, m, s into the scene, path, wait, detouring, anchored]: ${JSON.stringify(C.nearList || [])}`, `  in between: ${JSON.stringify(C.betweenList || [])}`,
      `by encounter: ${Object.entries(st.byId).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ')}`,
      `console errors / warnings: ${logs.length}`, ...logs.slice(0, 12), '',
    ];
    mkdirSync(resolve(root, 'shots/encounters'), { recursive: true });
    appendFileSync(resolve(root, 'shots/encounters/RATES.txt'), L.join('\n') + '\n');
    console.log(L.join('\n'));
    // raw numbers for adding several (crash-cut) runs together: RATES_RAW=file.jsonl
    if (process.env.RATES_RAW) {
      const pickC = (({ activeT, minD, nearT, nearLateT, betweenT, betweenLateT, detours, watchers, eased }) => ({ activeT, minD, nearT, nearLateT, betweenT, betweenLateT, detours, watchers, eased }))(C);
      appendFileSync(process.env.RATES_RAW, JSON.stringify({ rate: rateName, t: r.R.t, outT: st.outT, so, done: st.done, aborted: st.aborted, errors: st.errors, am, greet: r.greet, C: pickC, byId: st.byId, logs: logs.length, crash }) + '\n');
    }
  }
  await browser.close();
  await server.close();
  process.exit(0);
}
if (ALL) {
  try {
    await pg.goto(url, { waitUntil: 'load', timeout: 120000 });
    await pg.waitForFunction(() => window.__ready === true && window.dbg?.encounters, null, { timeout: 240000 });
    await pg.evaluate(driverAll, from);
    const t0 = Date.now();
    for (;;) {
      await pg.waitForTimeout(20000);
      const s = await pg.evaluate(() => { const R = window.__all; return { i: R.i, n: R.ids.length, cur: R.cur, done: R.done, err: R.err }; });
      console.log(`[${Math.round((Date.now() - t0) / 1000)}s]`, JSON.stringify(s));
      if (s.done || s.err || Date.now() - t0 > timeoutMin * 60000) break;
    }
    const r = await pg.evaluate(() => { const R = window.__all; return { res: R.res, cuts: R.cuts, err: R.err, q: R.q, qMiss: R.qMiss, qMissList: R.qMissList, qObj: R.qObj, stats: dbg.encounters.stats() }; });
    const C = r.stats.clearance || {};
    const L = [`EVERY ENCOUNTER ONCE (from #${from}), random answers (after 7 s)`, `script errors ${r.stats.errors}, aborted ${r.stats.aborted}, spawned ${r.stats.spawned}, despawned ${r.stats.despawned}, console errors ${logs.length}${r.err ? ', DRIVER ERROR ' + r.err : ''}`,
      `open choices checked (every 0.5 s, 2 s+ open): ${r.q}; the asker's line NOT up over them: ${r.qMiss} ${JSON.stringify(r.qMissList)}; choices over a thing (no speaker): ${r.qObj}`,
      `passers-by while a scene ran (${Math.round(C.activeT || 0)} s): closest ${(C.minD ?? 0).toFixed(2)} m; seconds with someone < 1.5 m ${(C.nearT || 0).toFixed(1)} (${(C.nearLateT || 0).toFixed(1)} after a scene's first 3 s), between you and the speaker ${(C.betweenT || 0).toFixed(1)} (${(C.betweenLateT || 0).toFixed(1)}); (anyone at all incl. shop queue < 1.5 m ${(C.nearAnyT || 0).toFixed(1)} s); detours ${C.detours}, stopped to watch ${C.watchers}, eased aside ${C.eased}`,
      `  too close [encounter, who, state, m, s into the scene, path, wait, detouring, anchored]: ${JSON.stringify(C.nearList || [])}`, `  in between: ${JSON.stringify(C.betweenList || [])}`,
      '', ...r.res.map(([id, o, t]) => `${id.padEnd(20)} ${String(t).padStart(4)} s  ${o}`), '', ...logs.slice(0, 30)];
    mkdirSync(resolve(root, 'shots/encounters'), { recursive: true });
    writeFileSync(resolve(root, `shots/encounters/ALL${from ? '_' + from : ''}.txt`), L.join('\n') + '\n');
    console.log(L.join('\n'));
  } catch (e) { console.error('ERROR', e.message); }
  if (logs.length) console.log(logs.slice(0, 40).join('\n'));
  await browser.close();
  await server.close();
  process.exit(0);
}
try {
  await pg.goto(url, { waitUntil: 'load', timeout: 120000 });
  await pg.waitForFunction(() => window.__ready === true && window.dbg?.encounters, null, { timeout: 240000 });
  await pg.evaluate(driver, days);
  const t0 = Date.now();
  for (;;) {
    await pg.waitForTimeout(30000);
    const s = await pg.evaluate(() => { const S = window.__soak, st = dbg.encounters.stats(); return { day: S.day, hour: S.hour, why: window.__game.clock.pauseReason(), nights: S.nights || 0, done: !!S.done, err: S.err, walls: S.walls, overlap: S.overlap, stuck: S.stuck, staged: st.staged, ok: st.done, aborted: st.aborted, errors: st.errors, people: window.__game.pedestrians.list.length, heapMB: Math.round((performance.memory?.usedJSHeapSize || 0) / 1e6) }; });
    console.log(`[${Math.round((Date.now() - t0) / 1000)}s]`, JSON.stringify(s));
    // keep the latest full picture, so a crash still leaves a report
    out = await pg.evaluate(() => ({ soak: (({ iv, ...r }) => r)(window.__soak), stats: dbg.encounters.stats(), log: dbg.encounters.log(), list: dbg.encounters.defs().map((d) => [d.id, d.n]) }));
    if (s.done || s.err || Date.now() - t0 > timeoutMin * 60000) break;
  }
} catch (e) { console.error('ERROR', e.message); crash = e.message; }
finally {
  if (out) {
    const S = out.soak, st = out.stats;
    const L = [
      `ENCOUNTER SOAK: ${days} in-game days at 4x clock (the closing card answered "Call it a day"), random answers, player moved every ~50 game s (lane / passage / park / back street)`,
      `result: ${S.done ? 'completed' : 'stopped early'}${S.err ? ' ERROR ' + S.err : ''}${crash ? ' (browser: ' + crash + ')' : ''}; reached day ${S.day} ${S.hour}h`,
      `staged ${st.staged}, finished ${st.done}, aborted ${st.aborted}, script errors ${st.errors}, slapped ${st.slapped}`,
      `people spawned ${st.spawned}, despawned ${st.despawned}, handed to the street (customers) ${st.spawned - st.despawned}; most at once in one encounter ${S.encPeopleMax}; most kids tagging along ${S.followMax}; whole street max ${S.peopleMax}`,
      `through a wall or fence (centre beyond it), checks every 2 s: ${S.walls} ${JSON.stringify(S.wallList)}`,
      `brushing a wall (centre inside the 0.25 m feet margin): ${S.brush || 0} ${JSON.stringify(S.brushList || [])}`,
      `inside the player (< 0.32 m): ${S.overlap} ${JSON.stringify(S.overlapList)}`,
      `stuck (a path, no movement for 14 s): ${S.stuck} ${JSON.stringify(S.stuckList)}`,
      `console errors / warnings: ${logs.length}`,
      '', 'encounters per day, by area / part of it:', ...Object.entries(st.byDay).map(([d, a]) => `  day ${d}: ${Object.entries(a).map(([k, v]) => `${k} ${v}`).join(', ')}`),
      '', 'by encounter:', '  ' + Object.entries(st.byId).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '),
      '', 'why none could start (1.25 s checks):', '  ' + JSON.stringify(st.why),
      '', 'ambient:', '  ' + JSON.stringify(st.ambient),
      '', 'last outcomes:', ...out.log.map((l) => `  day ${l.day} ${String(l.h).padStart(5)}h [${l.area}] ${l.id}: ${l.out}`),
      '', ...logs.slice(0, 30),
    ];
    mkdirSync(resolve(root, 'shots/encounters'), { recursive: true });
    writeFileSync(resolve(root, 'shots/encounters/SOAK.txt'), L.join('\n') + '\n');
    console.log(L.slice(0, 12).join('\n'));
  }
  if (logs.length) console.log(logs.slice(0, 40).join('\n'));
  await browser.close();
  await server.close();
}
