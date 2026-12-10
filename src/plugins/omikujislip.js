// The fortune slip (owner: "drawing an omikuji shows a slip in the first-person hand ... you can then tie it to the
// rope or rack near the box"). Every fortune drawn at the riverside shrine (src/plugins/river.js omikuji) comes out as
// a slip in both hands: thin washi (the real paper scan, public/img/tex/shoji_paper.jpg) printed in the sign faces
// (src/world/stationSigns.js: PixelSans, kana and kanji in DotGothic16), 大吉 to 凶 with its reading and English, the
// lines of the fortune under their headings. It's a tool like any other (Q puts it down, a physics prop; it keeps in
// the inventory). Click the tying rack (musubi) with it: you step up, fold it long, reach out and knot it on a rope
// (art/lowpix/world/made/r7_props.py mikuji_knot), where it stays (the last 12, saved; a little bigger than the other
// people's knots round it, all one instanced draw). A curse tied there is left behind (river.js tie()).
// Saved: game.state.mikuji = { knots: [{ s: rope slot, id: fortune, side, day }] }.
// Debug: dbg.mikuji.give(fortune) / .tie() / .state()
import * as THREE from 'three';
import { Game } from '../game/Game.js';
import { ensureState } from '../game/stateExt.js';
import { audio } from '../core/audio.js';
import { TOOLS } from '../data/tools.js';
import { POSES } from '../game/Held.js';
import { PROPS } from '../world/props.js';
import { defineIcon } from '../gfx/icons.js';
import { signPlane, drawSignText } from '../world/stationSigns.js';
import { loadAsset } from '../kit/assets.js';
import { lpAsset } from '../kit/lowpixWorld.js';
import { FORTUNES } from './river.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const sfx = (n, o) => { try { audio.play(n, o); } catch { /* audio not ready */ } };

// ------------------------------------------------------------------ the slip
const SW = 0.085, SH = 0.26, PPM = 2400, NU = 8, NV = 12, FW = 0.0115; // (FW: folded long, as tied)
const RED = '#ac3024', INK = '#2a2220';
/** The six ranks: the kanji, its reading, the English. */
const RANK = {
  daikichi: ['大吉', 'だいきち', 'GREAT BLESSING'],
  chukichi: ['中吉', 'ちゅうきち', 'MIDDLE BLESSING'],
  shokichi: ['小吉', 'しょうきち', 'SMALL BLESSING'],
  kichi: ['吉', 'きち', 'BLESSING'],
  suekichi: ['末吉', 'すえきち', 'FUTURE BLESSING'],
  kyo: ['凶', 'きょう', 'CURSE'],
};
const CAT = { Today: '運勢', Business: '商売', Wishes: '願望', 'Lost things': '失物', Travel: '旅行', 'Waiting for someone': '待人' };
const toolId = (f) => 'mikuji_' + f;
/** The fortune a tool id is the slip of (or null). */
const slipOf = (id) => (typeof id === 'string' && id.startsWith('mikuji_') && RANK[id.slice(7)] ? id.slice(7) : null);

let PAPER = null, MC = null;
const REDRAW = [];
function paperImage() {
  if (PAPER || typeof Image === 'undefined') return PAPER;
  PAPER = new Image();
  PAPER.onload = () => { for (const r of REDRAW) r(); };
  PAPER.src = `${import.meta.env?.BASE_URL ?? '/'}img/tex/shoji_paper.jpg`;
  return PAPER;
}
/** Washi: the scan at one texel a pixel, lightened to thin white paper. */
function paper(g, W, H) {
  const im = paperImage();
  if (im?.complete && im.naturalWidth) { for (let y = 0; y < H; y += 256) for (let x = 0; x < W; x += 256) g.drawImage(im, x - 30, y); }
  else { g.fillStyle = '#e6e0d0'; g.fillRect(0, 0, W, H); }
  g.fillStyle = 'rgba(252, 250, 243, 0.45)'; g.fillRect(0, 0, W, H);
}
const textW = (str) => { MC ||= document.createElement('canvas').getContext('2d'); return drawSignText(MC, str, 0, -40).w; };
function wrap(str, max) {
  const out = []; let line = '';
  for (const w of str.split(' ')) { const t = line ? line + ' ' + w : w; if (line && textW(t) > max) { out.push(line); line = w; } else line = t; }
  if (line) out.push(line);
  return out;
}
/** The printed face: a double red rule, おみくじ, the rank big, its reading and English, the fortune's lines. */
function drawSlip(g, W, H, id) {
  paper(g, W, H);
  const r = RANK[id], f = FORTUNES[id], ink = id === 'kyo' ? INK : RED;
  g.fillStyle = RED;
  for (const [i, t] of [[5, 2], [10, 1]]) { g.fillRect(i, i, W - 2 * i, t); g.fillRect(i, H - i - t, W - 2 * i, t); g.fillRect(i, i, t, H - 2 * i); g.fillRect(W - i - t, i, t, H - 2 * i); }
  drawSignText(g, 'おみくじ', W / 2, 19, { col: RED, align: 'center' });
  g.fillStyle = RED; g.fillRect(18, 40, W - 36, 1);
  drawSignText(g, r[0], W / 2, 58, { s: 3, col: ink, align: 'center' });
  drawSignText(g, r[1], W / 2, 112, { col: ink, align: 'center' });
  drawSignText(g, r[2], W / 2, 134, { s: 2, col: INK, align: 'center', max: W - 30 });
  g.fillStyle = RED; g.fillRect(18, 160, W - 36, 1);
  let y = 172;
  for (const ln of [`Today: ${f.today}.`, ...f.lines]) {
    const i = ln.indexOf(': '), cat = ln.slice(0, i);
    drawSignText(g, CAT[cat] || '', 17, y, { col: RED });
    drawSignText(g, cat, 53, y, { col: RED });
    y += 18;
    for (const l of wrap(ln.slice(i + 2), W - 36)) { drawSignText(g, l, 18, y, { col: INK }); y += 15; }
    y += 10;
  }
  g.fillStyle = RED; g.fillRect(18, H - 46, W - 36, 1);
  drawSignText(g, '川辺神社', W / 2, H - 36, { col: RED, align: 'center' });
}
/** Its two materials (one set per fortune, shared): the print, and the back with the print showing through. */
const MATS = new Map();
function slipMats(id) {
  let m = MATS.get(id);
  if (m) return m;
  const W = Math.round(SW * PPM), H = Math.round(SH * PPM);
  const bc = document.createElement('canvas'); bc.width = W; bc.height = H;
  const bg = bc.getContext('2d'), back = new THREE.CanvasTexture(bc);
  back.colorSpace = THREE.SRGBColorSpace; back.magFilter = THREE.NearestFilter; back.minFilter = THREE.LinearMipmapLinearFilter; back.anisotropy = 4;
  const sp = signPlane(SW, SH, PPM, (g, w, h) => {
    drawSlip(g, w, h, id);
    paper(bg, w, h); bg.globalAlpha = 0.1; bg.drawImage(g.canvas, 0, 0); bg.globalAlpha = 1; // (seen from behind, mirrored)
    back.needsUpdate = true;
  }, { rough: 0.92, name: 'mikuji-slip' });
  sp.geometry.dispose();
  REDRAW.push(sp.userData.redraw);
  m = { front: sp.material, back: new THREE.MeshStandardMaterial({ map: back, roughness: 0.92, side: THREE.BackSide, name: 'mikuji-slip-back' }) };
  MATS.set(id, m);
  return m;
}
/** The slip as it comes out of the box: folded in three across (a ridge and a valley), curling a little. */
function slipMesh(id) {
  const geo = new THREE.PlaneGeometry(SW, SH, NU, NV), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / SW + 0.5, v = p.getY(i) / SH + 0.5;
    p.setZ(i, 0.0028 * (1 - Math.abs(((v * 3) % 2) - 1)) - 0.0024 * (2 * u - 1) ** 2);
  }
  geo.computeVertexNormals();
  geo.userData.base = Float32Array.from(p.array);
  const M = slipMats(id), grp = new THREE.Group();
  for (const mat of [M.front, M.back]) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true; m.receiveShadow = true; m.userData.noRim = true;
    grp.add(m);
  }
  grp.userData.slipGeo = geo;
  return grp;
}
/** Fold it long, k 0..1: the columns pleat like a fan and close up to the right edge into a strip FW wide. */
function foldSlip(holder, k) {
  let geo = null;
  holder.traverse((o) => { if (!geo && o.isMesh) geo = o.geometry; });
  if (!geo?.userData.base) return;
  const p = geo.attributes.position, b = geo.userData.base, a = SW / NU, e = smooth(k);
  const sx = a + (FW / NU - a) * e, depth = 0.5 * Math.sqrt(Math.max(0, a * a - sx * sx)) * (1 - smooth((k - 0.7) / 0.3)) + 0.0005 * e;
  for (let i = 0; i < p.count; i++) {
    const u = Math.round((b[i * 3] / SW + 0.5) * NU);
    p.setXYZ(i, SW / 2 - (NU - u) * sx, b[i * 3 + 1], b[i * 3 + 2] * (1 - e) + (u % 2 ? depth : -depth)); // (in to the right edge, where the right hand holds it)
  }
  p.needsUpdate = true;
  geo.computeVertexNormals(); geo.computeBoundingBox(); geo.computeBoundingSphere();
}

// ------------------------------------------------------------------ tools, pose, icon (at import: the save restores them)
for (const f of Object.keys(RANK)) {
  const id = toolId(f);
  PROPS[id] = { id, name: `Fortune slip (${RANK[f][0]})`, mesh: () => slipMesh(f) };
  TOOLS[id] = { name: `Fortune: ${FORTUNES[f]?.name || RANK[f][2]}`, icon: 'mikuji_slip', prop: id, desc: `${RANK[f][0]} (${RANK[f][1]}). Tie it on the rope by the fortune stand, or keep it.`, hand: SH, pose: 'slip', lie: [-Math.PI / 2, 0] };
}
// held up in both hands to read, in the middle of the view (the hands under it clear of the hotbar)
POSES.slip = { pos: V(0.005, -0.02, -0.36), rot: new THREE.Euler(0.12, 0, 0) };
{
  // a slip of white paper on the slant, its red printed frame, a red rank in the middle
  const g = Array.from({ length: 24 }, () => Array(24).fill('.'));
  const px = (x, y, c) => { if (x >= 0 && y >= 0 && x < 24 && y < 24) g[y][x] = c; };
  for (let y = 1; y < 23; y++) for (let x = 7; x < 17; x++) px(x + Math.round((12 - y) * 0.12), y, x === 7 || x === 16 || y === 1 || y === 22 ? 'K' : x === 8 || x === 15 || y === 2 || y === 21 ? 'R' : 'W');
  for (const [x, y] of [[10, 6], [11, 6], [12, 6], [13, 6], [11, 5], [11, 7], [11, 8], [10, 9], [11, 9], [12, 9], [13, 9], [10, 10], [13, 10], [10, 11], [11, 11], [12, 11], [13, 11]]) px(x + Math.round((12 - y) * 0.12), y, 'R');
  for (const y of [14, 16, 18]) for (let x = 9; x < 15; x++) if ((x + y) % 3) px(x + Math.round((12 - y) * 0.12), y, 's');
  defineIcon('mikuji_slip', { rows: g.map((r) => r.join('')), legend: { K: '#2a2420', W: '#f4f0e4', R: '#b8342a', s: '#8a8278' } });
}

// ------------------------------------------------------------------ the rack's ropes
// The rack's three hemp ropes (art/lowpix/world/made/river_props.py musubi_rack: MU_PX, MU_SAG): their heights at the
// posts, the post centres (rack-local x, along the rope) and the sag, so a knot sits on the rope wherever it is.
const ROPES = [0.78, 0.98, 1.18], POST = 0.85, SAG = 0.012;
const ropeY = (h, x) => h - SAG * (1 - (x / POST) ** 2);
// your places on the ropes (rack-local [height, x]), the middle of the top rope first; other people's knots keep clear
const SLOTS = [[1.18, -0.05], [1.18, 0.06], [0.98, -0.045], [1.18, -0.14], [1.18, 0.14], [0.98, 0.325], [0.78, -0.02], [0.78, 0.07],
  [0.98, 0.57], [0.78, -0.25], [0.98, -0.6], [0.78, 0.485]];
const KNOT_AT = [0.00419, -0.04924, 0.0038]; // (where lpModel would put the knot model in its group: the rope through the origin)
const KS = 1.35; // other people's: folded 1.6 cm wide
const KS_ME = 1.75; // yours, a little bigger: the print reads at arm's length
const MAX = SLOTS.length;

/** Other people's knots, the same on every visit: 16-22 a rope, clear of your places and of each other, each turned,
 *  tipped round the rope, folded and weathered a little differently. */
function othersOnRopes() {
  let seed = 1957;
  const r = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const out = [];
  for (const h of ROPES) {
    const xs = [], n = 16 + Math.floor(r() * 7);
    for (let tries = 0; xs.length < n && tries < 600; tries++) {
      const x = -0.77 + r() * 1.54;
      if (SLOTS.some(([sh, sx]) => sh === h && Math.abs(sx - x) < 0.045) || xs.some((o) => Math.abs(o - x) < 0.028)) continue;
      xs.push(x);
    }
    for (const x of xs) {
      const age = r(), k = 0.84 + r() * 0.1; // (weeks out in the weather: greyed, a few gone a little yellow)
      out.push({ h, x, side: r() < 0.5 ? -1 : 1, yaw: (r() - 0.5) * 0.3, tilt: (r() - 0.5) * 0.7, lean: (r() - 0.5) * 0.1,
        sx: KS * (0.9 + r() * 0.25), sy: KS * (0.92 + r() * 0.23), sz: KS * (0.85 + r() * 0.35),
        tint: [k, k * (1 - 0.03 * age), k * (1 - 0.1 * age)] });
    }
  }
  return out;
}

export function install(game) {
  if (game.visiting) return;
  ensureState(game, 'mikuji', { knots: [] });
  Game.late.push(late);
}

function late(game) {
  const g = game, river = g.river;
  if (g.visiting || !river || g.omikujiSlip) return;
  const st = ensureState(g, 'mikuji', { knots: [] });
  const S = river.anchors, P = g.player, H = g.held;
  const day = () => g.clock?.day ?? 1;
  const group = new THREE.Group(); group.name = 'mikuji-knots'; river.deep.add(group);
  const ropeAt = (s, out) => out.set(S.musubi.x, ropeY(SLOTS[s][0], SLOTS[s][1]), S.musubi.z + SLOTS[s][1]);
  // every knot on the rack is one instance of the knot model (one draw call): other people's first, then a place for
  // each of yours (an empty place is a speck on the rope)
  const others = othersOnRopes(), N0 = others.length, mine = new Array(MAX).fill(null), anims = [];
  let ims = [];
  const OFF = new THREE.Matrix4().makeTranslation(KNOT_AT[0], KNOT_AT[1], KNOT_AT[2]);
  const _M = new THREE.Matrix4(), _P = new THREE.Vector3(), _Q = new THREE.Quaternion(), _Sc = new THREE.Vector3(), _E = new THREE.Euler();
  const knotM = (x, h, side, rx, ry, rz, sx, sy, sz) => {
    _P.set(S.musubi.x, ropeY(h, x), S.musubi.z + x);
    _Q.setFromEuler(_E.set(rx, (side < 0 ? -Math.PI / 2 : Math.PI / 2) + ry, rz, 'YXZ'));
    return _M.compose(_P, _Q, _Sc.set(sx, sy, sz)).multiply(OFF);
  };
  const setAt = (i, m) => { for (const im of ims) { im.setMatrixAt(i, m); im.instanceMatrix.needsUpdate = true; } };
  /** Your knot on place s as it is now (swinging, pulled tight), or the empty place. */
  const showMine = (s, full = 0) => {
    const k = mine[s], [h, x] = SLOTS[s], sc = KS_ME * (full || (k ? k.sc : 1e-4));
    setAt(N0 + s, knotM(x, h, k?.side ?? 1, k ? k.rx : 0, 0, 0, sc, sc, sc));
  };
  loadAsset(lpAsset('mikuji_knot')).then((t) => {
    ims = t.children.map((c) => {
      const im = new THREE.InstancedMesh(c.geometry, c.material, N0 + MAX);
      im.name = 'mikuji-knots'; im.castShadow = false; im.receiveShadow = true;
      im.raycast = () => {}; // (the rack's own hit box takes the clicks)
      group.add(im);
      return im;
    });
    const col = new THREE.Color();
    others.forEach((o, i) => { setAt(i, knotM(o.x, o.h, o.side, o.tilt, o.yaw, o.lean, o.sx, o.sy, o.sz)); for (const im of ims) im.setColorAt(i, col.setRGB(...o.tint)); });
    for (let s = 0; s < MAX; s++) for (const im of ims) im.setColorAt(N0 + s, col.setRGB(0.97, 0.97, 0.96)); // (yours: fresh paper)
    for (let s = 0; s < MAX; s++) showMine(s, 1.3); // (bounds with every place full, then as they are)
    for (const im of ims) im.computeBoundingSphere();
    for (let s = 0; s < MAX; s++) showMine(s);
  }).catch(() => {});
  /** A knot of yours on rope place k.s, its face toward k.side (-1: west, the approach), a little twist of its own. */
  function addKnot(k, fresh = false) {
    const rest = (((k.s * 7919 + k.day * 31) % 7) - 3) * 0.035;
    mine[k.s] = { side: k.side, rest, rx: rest, sc: 1 };
    if (fresh) anims.push({ s: k.s, t: 0 });
    showMine(k.s);
  }
  for (const k of st.knots) addKnot(k);
  // the fresh knot pulled tight (a little shrink) and its tails swinging back and forth under the rope, settling
  Game.updaters.push((_g, dt) => {
    for (let i = anims.length - 1; i >= 0; i--) {
      const a = anims[i], k = mine[a.s];
      if (!k) { anims.splice(i, 1); continue; }
      const t = (a.t += dt);
      k.rx = k.rest + 0.55 * Math.exp(-2.6 * t) * Math.sin(8.5 * t);
      k.sc = 1 + 0.22 * Math.exp(-14 * t);
      if (t > 2.2) { k.rx = k.rest; k.sc = 1; anims.splice(i, 1); }
      showMine(a.s);
    }
  });

  let busy = false;
  const tween = (dur, update) => new Promise((res) => g.tweens.add({ dur, update, done: res, ease: (k) => k }));
  const say = (t) => g.monologue?.say(t, { force: true });
  const pocketed = () => H.slots.findIndex((x) => x?.kind === 'tool' && slipOf(x.data.id));
  const _R = new THREE.Vector3(), _A = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();

  async function tieSlip(aim, curseTie) {
    const it = H.item, f = slipOf(it?.data?.id), obj = it?.obj;
    if (!f || !obj) return;
    busy = true; P.frozen = true;
    try {
      // where: the free place on the ropes nearest to where you aimed (the oldest knot comes down when they're full)
      if (st.knots.length >= MAX) { const old = st.knots.shift(); mine[old.s] = null; showMine(old.s); }
      const used = new Set(st.knots.map((k) => k.s));
      let s = -1, best = Infinity;
      for (let i = 0; i < MAX; i++) {
        if (used.has(i)) continue;
        const d = aim ? (SLOTS[i][0] - aim.y) ** 2 + (S.musubi.z + SLOTS[i][1] - aim.z) ** 2 : i;
        if (d < best) { best = d; s = i; }
      }
      const R = ropeAt(s, _R), side = P.pos.x < S.musubi.x ? -1 : 1;
      // step up to the rope and look at it
      const sx = S.musubi.x + side * 0.52, sz = R.z, x0 = P.pos.x, z0 = P.pos.z, y0 = P.yaw, p0 = P.pitch;
      const face = side < 0 ? -Math.PI / 2 : Math.PI / 2, dy = Math.atan2(Math.sin(face - y0), Math.cos(face - y0));
      const eye = (P.groundAt?.(sx, sz) ?? 0) + (P.eye ?? 1.6), pit = Math.atan2(R.y - 0.04 - eye, 0.52);
      await tween(clamp(Math.hypot(sx - x0, sz - z0) * 0.5, 0.35, 0.9), (k) => {
        const e = smooth(k);
        P.pos.x = x0 + (sx - x0) * e; P.pos.z = z0 + (sz - z0) * e; P.yaw = y0 + dy * e; P.pitch = p0 + (pit - p0) * e;
      });
      // fold it long in both hands
      sfx('paper', { pos: P.pos, vol: 0.4 });
      await tween(0.6, (k) => { foldSlip(obj, k); g.fp?.bounds?.delete(obj); });
      // reach out and knot it on: the strip goes to the rope, the free hand meets it there
      g.fp?.play('tap', 0.8, { at: g.fp.toAnchor(R, new THREE.Vector3()), hand: 0 });
      const q = _q.setFromEuler(_e.set(0, face, 0));
      const to = _A.set(-(SW - FW) / 2 * 0.4, 0, 0).applyQuaternion(q).add(R); // (the strip, at the right edge, just under the rope)
      to.x += side * 0.012; to.y -= 0.045;
      await new Promise((res) => H.putTo(to.clone(), q.clone(), res, { dur: 0.42, arc: 0.03, scale: 0.4 }));
      obj.removeFromParent();
      obj.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      const k = { s, id: f, side, day: day() };
      st.knots.push(k);
      addKnot(k, true);
      sfx('paper', { pos: R.clone(), vol: 0.6 });
      if (f === 'kyo') { if (!curseTie?.()) say('There. It stays here.'); }
      else say(pick(['Up with all the others.', 'Most people keep the good ones. Oh well.', 'Tied on. It can stay with the shrine.']));
      g.events.emit('omikujiTied', { fortune: f });
      g.save?.();
    } finally { busy = false; P.frozen = false; }
  }

  g.omikujiSlip = {
    /** The rack's hint while you have a slip (undefined: river.js has its own). */
    hint() {
      const j = slipOf(H.item?.data?.id) ? -1 : pocketed();
      const f = j < 0 ? slipOf(H.item?.data?.id) : slipOf(H.slots[j].data.id);
      if (!f) return undefined;
      if (busy) return false;
      return f === 'kyo'
        ? { key: 'LMB', text: 'Tie up your bad fortune', sub: 'Fold it long and knot it on the rope: the curse stays here' }
        : { key: 'LMB', text: 'Tie your fortune on the rope', sub: 'Fold it long and knot it on, or keep it (Q puts it down)' };
    },
    /** Click on the rack: true when a slip is (or is being) tied. curseTie: river.js tie(), for a curse. */
    tie(aim, curseTie) {
      if (busy) return true;
      if (slipOf(H.item?.data?.id)) { tieSlip(aim?.clone?.(), curseTie); return true; }
      const j = pocketed();
      if (j < 0) return false;
      H.select(j); // (out of your pocket first)
      busy = true;
      g.tweens.wait(0.42, () => { busy = false; tieSlip(aim?.clone?.(), curseTie); });
      return true;
    },
  };
  // a fortune drawn comes out into your hands (Mika's goes straight into your pocket, folded, for her)
  g.events.on('omikuji', (e) => {
    if (!e || e.forMika || !RANK[e.fortune]) return;
    const id = toolId(e.fortune);
    if (!H.giveTool(id)) { const p = P.pos; g.items.spawnTool({ id }, V(p.x + 0.3, (P.groundAt?.(p.x + 0.3, p.z) ?? 0) + 0.02, p.z), 0); }
  });
  hookHands(g);

  const api = {
    give: (f = 'daikichi') => (RANK[f] ? H.giveTool(toolId(f)) : 'no such fortune'),
    tie: () => g.omikujiSlip.tie(null, null),
    state: () => JSON.parse(JSON.stringify(st)),
    fold: (k) => { if (H.item) foldSlip(H.item.obj, k); },
  };
  let tries = 0;
  const attach = () => { // (window.dbg comes once the game is up: src/debug.js)
    if (typeof window !== 'undefined' && window.dbg) { window.dbg.mikuji = api; return; }
    if (++tries < 400) setTimeout(attach, 500);
  };
  attach();
}

// ------------------------------------------------------------------ the hands on it
// held up to read by its bottom corners: each hand just under the paper, fingers up behind it, the thumb up the front
// of the margin (nothing pokes through the print). Folding, the left hand follows the pleats in and lets go; the right
// keeps the strip and carries it out to the rope
const _c = new THREE.Vector3(), _n = new THREE.Vector3(), _d = new THREE.Vector3();
const F_SLIP = [0, 0.1, 0.5, 0.2, 0, 0.3], AT_SLIP = [-0.012, -0.072, 0.024];
function hookHands(g) {
  const fp = g.fp;
  if (!fp || fp._slipHooked) return;
  fp._slipHooked = true;
  const grip = fp.gripPose.bind(fp);
  fp.gripPose = (obj, kind, data, pose, Hd, W) => {
    if (kind !== 'tool' || !slipOf(data?.id)) return grip(obj, kind, data, pose, Hd, W);
    const R = Hd.h === 1, sd = R ? 1 : -1;
    fp.frame(obj);
    if (!R && fp.size(0) < 0.04) return null; // (folded long: one hand is enough)
    fp.ip(R ? 0.88 : 0.12, -0.04, 0.5, _c).addScaledVector(fp.idir(0, 0, 1, _n), -0.006);
    fp.setGrip(Hd, W, _c, fp.idir(-sd * 0.3, 0, 1, _n), fp.idir(-sd * 0.2, 1, -0.3, _d), F_SLIP, { at: AT_SLIP });
    return 'slip';
  };
}
