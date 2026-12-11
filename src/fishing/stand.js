// River Deep: Pepsi's Stand (src/fishing/pepsi.js), a fishing rod in the spirit of a certain manga's Beach Boy, shown
// once: on his first cast for you, the lesson's demonstration. The pole in his hands doubles into a second rod laid
// over it, flat teal and gold (a Stand: pixel sparks off it, no glow), ゴゴゴ climbs the air beside him, a pixel-flame
// aura licks up round him and the Stand's name slams in on an enamel plate, the cast lands in an impact frame, the line goes taut, and a funa comes up out of the water on it and into his bucket before
// the float has even settled. Then the Stand card: his name, its name, its chart.
//   playStandScene(F, n) -> Promise (the cutscene, then the card)
import * as THREE from 'three';
import { audio } from '../core/audio.js';
import { R } from '../world/River.js';
import { propMesh } from '../world/props.js';
import { fishModel } from '../animals/fishDecor.js';
import { line } from '../jojo/cast.js';
import { showStandCard } from '../jojo/standCard.js';
import { PEPSI_SPOT } from './pepsi.js';
import { Ripples } from './fx.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const sfx = (n, o) => { try { audio.play(n, o); } catch { /* audio not ready */ } };
export const STAND_NAME = 'RIVER DEEP';
export const STAND_STATS = [['POWER', 'C'], ['SPEED', 'B'], ['RANGE', 'A'], ['DURABILITY', 'B'], ['PRECISION', 'A'], ['POTENTIAL', 'C']];
const TEAL = 0x6ad8c4, GOLD = 0xf2c44a;

/** The Stand's rod: the reel rod's own model, flat-tinted (its texture under a teal wash, the reel and rings gold). */
function standRod() {
  const g = new THREE.Group();
  const m = propMesh('fish_rod_reel', { fallbackSize: [0.09, 0.12, 2.1] });
  m.traverse((o) => {
    if (!o.isMesh) return;
    const src = Array.isArray(o.material) ? o.material[0] : o.material;
    o.material = new THREE.MeshBasicMaterial({ map: src?.map || null, color: TEAL, fog: true });
    o.castShadow = o.receiveShadow = false;
    o.userData.noRim = true;
  });
  // centred on its butt, along +z
  const box = new THREE.Box3().setFromObject(m);
  m.position.set(-(box.min.x + box.max.x) / 2, -(box.min.y + box.max.y) / 2, -box.min.z);
  m.scale.setScalar(1.25);
  m.position.multiplyScalar(1.25);
  g.add(m);
  return g;
}

/** His own pole for the scene: the bamboo rod (rv_rod), butt at the origin along +z. */
function pole() {
  const g = new THREE.Group(), m = propMesh('fish_pole', { fallbackSize: [0.08, 0.12, 3.16] });
  m.position.set(0, -0.06, 1.58);
  g.add(m);
  return g;
}

/** The Stand card's portrait (82 x 110 art px, the card's window: src/jojo/standCard.js): the rod close, the grip and
 *  reel low on the left, the blank running up out of the top; its line coming back down into the frame to a big barbed
 *  gold hook on the right. Rendered at 4x, cropped to the window and box-filtered down to the card's own pixels. */
export function standPortrait(g, PW = 82, PH = 110) {
  try {
    const pr = new THREE.Group(), pose = new THREE.Group(), r2 = standRod();
    r2.rotation.z = Math.PI / 2 + 0.25; // (rolled: the reel out to the side of the blank, turned a little to you)
    pose.add(r2);
    pose.rotation.set(-Math.PI / 2, 0.35, -0.45, 'ZYX'); // (the blank up and to the right, the butt low on the left)
    pose.position.set(-0.2, -0.47, 0);
    pr.add(pose);
    pose.updateMatrixWorld(true);
    // (close up the flat Stand tint would read as a cut-out: here it takes the light, still teal and gold)
    r2.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshStandardMaterial({ map: o.material.map, color: TEAL, emissive: 0x1d5a50, roughness: 0.5, metalness: 0.1 }); });
    const tube = (pts, r, mat, n = 40) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 6), mat);
    const lineM = new THREE.MeshBasicMaterial({ color: 0xe8f4ee });
    const gold = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.55, roughness: 0.32, emissive: 0x3a2a08 });
    // the line: down from the tip (out of frame, up to the right) to the hook
    const eye = V(0.15, -0.05, 0.02);
    pr.add(tube([V(0.27, 0.48, 0), V(0.21, 0.2, 0.01), eye.clone().add(V(0, 0.012, 0))], 0.0032, lineM, 16));
    // the hook: an eye, the shank down, the bend, the point back up with its barb
    const hook = new THREE.Group();
    hook.add(new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0042, 6, 14), gold));
    const sh = [V(0, -0.011, 0), V(0, -0.06, 0), V(0, -0.11, 0.004), V(-0.012, -0.142, 0.008), V(-0.042, -0.15, 0.01), V(-0.064, -0.13, 0.008), V(-0.07, -0.096, 0.004), V(-0.066, -0.075, 0)];
    hook.add(tube(sh, 0.0052, gold, 36));
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0052, 0.024, 6), gold);
    tip.position.set(-0.064, -0.064, 0); tip.rotation.z = -0.18; hook.add(tip);
    const barb = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.022, 5), gold);
    barb.position.set(-0.055, -0.085, 0); barb.rotation.z = -2.6; hook.add(barb);
    hook.position.copy(eye); hook.rotation.set(0.25, -0.5, 0.12);
    pr.add(hook);
    // framed on the window: a square shot round the window's box, then cropped to it and filtered down
    const hw = 0.25, hh = hw * PH / PW, N = 512;
    const box = new THREE.Box3(V(-hw, -hh, -0.004), V(hw, hh, 0.004));
    const sq = g.thumbs.renderObject(pr, N, { box, side: 0, up: 0, outline: false });
    const full = 2 * Math.hypot(hw, hh, 0.004) * 0.98 * Math.tan(THREE.MathUtils.degToRad(14)) / Math.sin(THREE.MathUtils.degToRad(14)); // (the view's height, m: thumbs.shoot)
    const cw = N * (2 * hw) / full, ch = N * (2 * hh) / full;
    const mid = document.createElement('canvas'); mid.width = PW * 4; mid.height = PH * 4;
    const mx = mid.getContext('2d'); mx.imageSmoothingEnabled = true; mx.imageSmoothingQuality = 'high';
    mx.drawImage(sq, (N - cw) / 2, (N - ch) / 2, cw, ch, 0, 0, mid.width, mid.height);
    const out = document.createElement('canvas'); out.width = PW; out.height = PH;
    const ox = out.getContext('2d'); ox.imageSmoothingEnabled = true; ox.imageSmoothingQuality = 'high';
    ox.drawImage(mid, 0, 0, PW, PH);
    // (hard alpha: the pixels are either the picture or the window behind it)
    const im = ox.getImageData(0, 0, PW, PH);
    for (let i = 3; i < im.data.length; i += 4) im.data[i] = im.data[i] > 90 ? 255 : 0;
    ox.putImageData(im, 0, 0);
    pr.traverse((o) => { if (o.isMesh && !r2.getObjectById(o.id)) o.geometry.dispose(); });
    return out;
  } catch (e) { console.warn('stand portrait', e); return null; }
}

export async function playStandScene(F, n) {
  const g = F.game, J = g.jojo, C = g.cutscene;
  if (!C || !n?.present) return;
  F.st.standSeen = true;
  const who = { h: n.h, name: 'Pepsi', short: 'Pepsi', color: n.def.color, voice: n.def.voice };
  const me = g.player.pos.clone();
  const S = PEPSI_SPOT, base = V(S[0], R.YK, S[1]);
  // the props of the scene: his pole in his hands, the Stand, the line and float, the fish, the rings
  const root = new THREE.Group(); root.name = 'pepsi-stand-scene';
  g.scene.add(root);
  const rod = pole(), sr = standRod(), ripples = new Ripples(root);
  root.add(rod, sr);
  sr.visible = false;
  const lg = new THREE.BufferGeometry().setFromPoints([V(0, 0, 0), V(0, 0, 0)]);
  const ln = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xe8f4ee, transparent: true, opacity: 0.8 }));
  ln.frustumCulled = false; ln.visible = false;
  root.add(ln);
  const uki = propMesh('uki', { fallbackSize: [0.015, 0.079, 0.015] }); uki.scale.setScalar(2.2); uki.visible = false; root.add(uki);
  const fish = new THREE.Group(), fm = fishModel('funa'); fm.scale.setScalar(1.15); fm.rotation.x = -Math.PI / 2; fish.add(fm); fish.visible = false; root.add(fish);
  // the hide-away of his resting rod while he casts this one
  const gear = n.gear?.userData;
  const restRod = gear?.rod, restLine = gear?.line, restFloat = gear?.float;
  for (const o of [restRod, restLine, restFloat]) if (o) o.visible = false;
  // his pole's swing (rad: + up and back), and where its tip is
  let ang = 0.35, standOn = 0, cast = null, catchK = -1;
  const hand = V(0, 0, 0), dir = V(0, 0, 0), tip = V(0, 0, 0), land = V(-63.2, R.YW, S[1] - 0.8);
  const place = (dt) => {
    n.h.b?.handR?.getWorldPosition(hand);
    if (!hand.lengthSq()) hand.set(base.x - 0.25, base.y + 1.0, base.z + 0.2);
    // out over the water (-x), pitched by the swing
    rod.position.copy(hand);
    rod.rotation.set(-ang, -Math.PI / 2 + 0.08, 0, 'YXZ');
    dir.set(0, 0, 1).applyEuler(rod.rotation);
    tip.copy(hand).addScaledVector(dir, 3.12);
    if (standOn > 0) {
      // the Stand rides over his rod, a hand's width off it, and pulses a touch in and out of step
      sr.visible = true;
      sr.position.copy(hand).add(V(0.02, 0.06 + Math.sin(g.time * 3) * 0.01, 0.07));
      sr.rotation.copy(rod.rotation);
      const s = Math.min(1, standOn) * (1 + Math.sin(g.time * 7) * 0.015);
      sr.scale.setScalar(s);
      if (Math.random() < dt * 22) {
        const u = Math.random() * 2.4, p = sr.position.clone().addScaledVector(dir, u);
        g.effects.emit({ sprite: 'spark', x: p.x, y: p.y, z: p.z, vy: 0.15, color: Math.random() < 0.6 ? TEAL : GOLD, life: 0.6, size: 0.05, fade: 0.3 });
      }
    }
    // the line, the float, the fish coming up on it
    if (cast) {
      cast.t += dt;
      const u = smooth(cast.t / 0.55);
      if (catchK < 0) {
        uki.position.lerpVectors(cast.from, land, u); uki.position.y += 2.2 * 4 * u * (1 - u);
        if (u >= 1 && !cast.landed) {
          cast.landed = true; uki.position.copy(land).setY(R.YW - 0.06);
          ripples.spawn(land, { size: 0.7, dur: 1 }); sfx('plop', { pos: land, vol: 0.7 });
          g.effects.splash({ pos: land.clone().setY(R.YW + 0.01), color: 0xdce6dc, size: 0.06, count: 6, speed: 0.7 });
        }
      } else {
        // the fish up out of the water on the taut line, in a long arc to his bucket
        const k = Math.min(1, catchK), b = gear ? n.gear.children.find((c) => c.name?.includes('bucket'))?.getWorldPosition(V(0, 0, 0)) : null;
        const to = b ? b.setY(b.y + 0.25) : base.clone().add(V(0.5, 0.25, -0.55));
        fish.position.lerpVectors(land, to, smooth(k)); fish.position.y += Math.sin(k * Math.PI) * 2.4;
        fish.rotation.set(0, Math.atan2(to.x - land.x, to.z - land.z), Math.sin(k * 30) * 0.4);
        uki.position.copy(fish.position).add(V(0, 0.45, 0));
      }
      const end = catchK >= 0 ? fish.position : uki.position;
      lg.attributes.position.setXYZ(0, tip.x, tip.y, tip.z); lg.attributes.position.setXYZ(1, end.x, end.y + (catchK >= 0 ? 0.03 : 0.17), end.z);
      lg.attributes.position.needsUpdate = true;
    }
    ripples.update(dt);
  };
  const ticker = (dt) => place(dt);

  await C.play(function* (c) {
    c.every(ticker); // (cleared when the scene finishes)
    n.script = true; n.clearGesture(); n.look = null; n.faceYaw = S[2];
    n.place(base.clone(), S[2]);
    // 1. from behind his shoulder: the river, his pole up
    yield c.fade(1, 0.01);
    yield c.cam({ pos: V(base.x + 1.45, base.y + 1.7, base.z - 0.9), look: V(base.x - 3.95, R.YW + 0.35, base.z + 0.1), fov: 50 });
    yield c.fade(0, 0.6);
    yield line(c, g, who, 'Watch the float. Not me. The float.');
    // 2. the wind-up: ゴゴゴ climbs the air, and the rod doubles
    let t = 0;
    yield c.cam({ pos: V(base.x - 2.25, base.y + 1.0, base.z - 1.3), look: V(base.x - 0.05, base.y + 1.45, base.z), fov: 44, dur: 0 });
    J?.kana.spawn({ kind: 'go', at: n.h, n: 4, dur: 4.2, side: 1, size: 1.1 });
    J?.kana.spawn({ kind: 'go', screen: [0.16, 0.34], n: 3, dur: 3.8, side: -1, size: 1.0, delay: 0.4 });
    sfx('menace', { kind: 'go', vol: 0.9 });
    // his Stand's aura licks up round him, teal and lime, and its name slams in on a plate
    const rv = J?.standReveal({ target: n.h, name: STAND_NAME, sub: 'Stand of Pepsi', pal: 'teal', aura: ['#04161a', '#14807e', '#56e8c8', '#f2ffd8'], dur: 3.2, plateDelay: 0.5, at: [0.5, 0.18] });
    yield c.until((dt) => { t += dt; ang = 0.35 + 0.75 * smooth(t / 0.9); standOn = Math.max(0, (t - 0.4) * 1.8); return t > 1.6; });
    // 3. the cast: an impact frame on the whip, the float out to the middle of the river
    t = 0;
    try { J?.impact.frame({ at: [0.42, 0.4], palette: ['acid', 'acid'], dur: 0.55, lines: 'radial' }); } catch { /* */ }
    sfx('whoosh', { vol: 1 });
    cast = { t: 0, from: tip.clone(), landed: false };
    uki.visible = true; ln.visible = true;
    yield c.until((dt) => { t += dt; ang = 1.1 - 1.5 * smooth(t / 0.22); return t > 0.25; });
    yield c.cam({ pos: V(base.x + 1.05, base.y + 2.0, base.z - 0.6), look: V(land.x, R.YW + 0.2, land.z), fov: 40, dur: 0 });
    yield c.until(() => cast.landed);
    yield c.wait(0.5);
    // 4. it bites at once; he lifts, the line goes taut, and the fish comes up out of the river to him
    J?.kana.spawn({ kind: 'don', screen: [0.7, 0.36], n: 1, dur: 1.4, size: 1.3 });
    sfx('fishBite', { pos: land, vol: 1 });
    try { J?.impact.frame({ at: [0.62, 0.5], palette: ['acid', 'ice'], dur: 0.45, lines: 'side' }); } catch { /* */ }
    t = 0; catchK = 0; fish.visible = true;
    g.effects.splash({ pos: land.clone().setY(R.YW + 0.01), color: 0xe2ece2, size: 0.12, count: 10, speed: 1.3 });
    yield c.cam({ pos: V(base.x - 0.75, base.y + 1.5, base.z - 5.2), look: V(base.x - 3.15, R.YW + 1.3, base.z - 0.3), fov: 50, dur: 0 });
    yield c.until((dt) => { t += dt; catchK = t / 1.3; ang = -0.4 + 1.2 * smooth(t / 0.5); return t > 1.35; });
    fish.visible = false; uki.visible = false; ln.visible = false;
    sfx('splash', { vol: 0.6 });
    standOn = 0; sr.visible = false;
    // 5. what was that
    yield c.cam({ pos: V(base.x - 1.25, base.y + 1.6, base.z + 0.8), look: V(base.x, base.y + 1.62, base.z), fov: 34, dur: 0 });
    rv?.stop();
    n.gesture('scratch');
    yield line(c, g, who, F.game.state.arrow?.awakened ? 'You... you saw that, didn\'t you. The rod. You can see it.' : 'Did you... no. Forget it. It\'s just a trick I do.');
    yield line(c, g, who, F.game.state.arrow?.awakened ? 'Okay. Okay. Don\'t tell anyone. Please.' : 'Anyway! That\'s a funa. That\'s what you\'re after.');
    yield c.fade(1, 0.5);
    rod.visible = false;
    n.script = false; n.clearGesture();
    for (const o of [restRod, restLine, restFloat]) if (o) o.visible = true;
    yield c.toPlayer(0.01);
    g.player.pos.copy(me);
    yield c.fade(0, 0.5);
  });
  root.removeFromParent();
  // the card: a still of the Stand rod, its line and its hook, filling the portrait
  const render = standPortrait(g);
  g.uiOpen = true;
  try { g.input.unlock(); } catch { /* */ }
  await showStandCard(g, { render, user: 'Pepsi', name: STAND_NAME, stats: STAND_STATS });
  g.uiOpen = false;
  try { g.input.lock(); } catch { /* */ }
}
