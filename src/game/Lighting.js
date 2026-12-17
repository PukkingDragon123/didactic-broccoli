// Drives the light rig: the time of day (sun / moon, sky, fog, ambient, the town's lamps and windows) from game.clock,
// plus the dramatic moments: flicker, blackout, glow-in-the-dark showcases.
//
// Cheap by design: the time-of-day look is recomputed 4 times a second (the clock moves about a minute a second), and
// only intensities, colours and uniforms change. No light is ever added, removed or hidden at runtime, so switching
// lamps never recompiles a shader. The per-frame part is just the dim / flicker multipliers.
//
// The natural look: outdoors the sky itself is the ambient light and what glossy things reflect (src/gfx/skyEnv.js,
// re-rendered as the sky changes), with the hemisphere fill turned down (OUT_HEMI) so shade reads as shade; indoors (the
// garage, the museum, every off-map room) the baked room probe stays the environment. The sun's shadow box follows you
// (fitSunShadow): crisp shadows across the whole lane near you, not just around the garage.
//
// It also brings up the shop simulation (src/sim/: game.clock, calendar, bills, progress, sim) as soon as the world
// exists, so every later system can rely on it.
import * as THREE from 'three';
import { glowUniform } from '../voxel/materials.js';
import { skyLook } from '../sim/sky.js';
import { createSim } from '../sim/index.js';
import { GARAGE } from '../world/Garage.js';
import { SkyEnv } from '../gfx/skyEnv.js';
import { GI } from '../gfx/giShader.js';

const GOLDEN = new THREE.Vector3(-5.5, 5.2, 14).sub(new THREE.Vector3(0.5, 0, 0)).normalize(); // the original low sun
const _v = new THREE.Vector3(), _c = new THREE.Color(), _c2 = new THREE.Color();
const MOON = new THREE.Color(0x8ea8e8);
const ROOM_KEY = new THREE.Vector3(0.35, 1, 0.5).normalize(); // inside a room: the lamp's light on people and hands
// outdoors: the share of the sky look's hemisphere fill that stays (the sky environment carries the rest of the sky's
// light, from the right directions), and the sky environment's strength
const OUT_HEMI = 0.42, OUT_ENV = 0.55;
// indoors the room's own light carries the room (src/gfx/roomGI.js: its lamps, the daylight through its openings and
// their bounce); the sky fill only keeps a small share, for whatever the room's light volume doesn't cover
const IN_HEMI = 0.34;
// exposure (owner, latest: interiors exposed for interiors, never fixed by turning the room light off): outdoors the sky
// look's own (src/sim/sky.js exp), in a room the room's (roomGI room.exp, else IN_EXP), eased like an eye adapting
const IN_EXP = 1.2, EXP_RATE = 2.2;
// a room after dark: its lamps are the light (warmer, src/plugins/roomLight.js), the windows show the night, and it is
// exposed a little lower so the lamp pools and their falloff read (still bright enough to read every shelf)
const NIGHT_IN_EXP = 0.12, NIGHT_IN_WARM = 0.06, NIGHT_IN_BOUNCE = 0.3;
const SUN_DIST = 60, SUN_SNAP = 2.5; // the sun's distance from its shadow box's centre; how far you walk before the box moves
const _f = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

export class Lighting {
  constructor(game) {
    this.game = game;
    this.dimLevel = 0; // 0 = normal, 1 = blackout
    this.dimTarget = 0;
    this.flickerT = 0;
    this.glowBoost = 0;
    this.base = null;
    this.skyT = 0;
    this.look = null;
    this.state = { sunI: 3, moonI: 0, hemiI: 0.75, night: 0, day: 1, sunIn: 1, env: 0.85, exp: 1 };
    this.sunDir = GOLDEN.clone();
    this.moonDir = new THREE.Vector3(0.5, 0.6, -0.6).normalize();
    this.twinkle = 0;
    this.shaftK = 1; // god rays: 1 under the open sky, 0 in the van or an interior (update)
    this.skyEnv = null; this.indoorEnv = null; this.forceEnv = true; // the sky's light (src/gfx/skyEnv.js), the room probe
    this.outK = 1; // 1 out under the sky, 0 inside (eased)
    this.box = new THREE.Vector3(NaN, 0, NaN); // the sun's shadow box centre (fitSunShadow)
    this.expK = 1; this.expSnap = true; // the eased exposure (update)
    createSim(game);
  }

  capture() {
    const L = this.game.garage.lights;
    this.base = { sun: L.sun.intensity, hemi: L.hemi.intensity, desk: L.desk.intensity, bounce: 2.0 };
    this.target0 = L.sun.target.position.clone();
    // the garage's frosted side window glows with the sun behind it: find its (shared, baked) material once
    this.winGlass = null;
    this.game.garage.group.traverse((o) => {
      const m = o.material;
      if (!this.winGlass && m && !Array.isArray(m) && m.emissiveMap && m.emissive?.getHex() === 0xffc890) this.winGlass = { m, k: m.emissiveIntensity, col: m.emissive.clone(), c0: m.color.clone() };
    });
  }

  flicker(dur = 0.6) { this.flickerT = Math.max(this.flickerT, dur); }
  dim(on, speed = 4) { this.dimTarget = on ? 1 : 0; this.dimSpeed = speed; }
  /** Recompute the time-of-day look on the next frame (after a time skip). */
  refresh() { this.skyT = 0; this.forceEnv = true; this.expSnap = true; }

  /** The time-of-day look (4 Hz). */
  updateSky() {
    const g = this.game, c = g.clock;
    if (!c) return;
    const sun = c.sun();
    this.sunDir.copy(sun.dir);
    const morning = c.hours < 12;
    this.look = skyLook(sun.alt, morning, this.look);
    const L = this.look, S = this.state;
    // the moon rides opposite the sun, never too low
    this.moonDir.set(-sun.dir.x, Math.max(0.42, -sun.dir.y * 0.8 + 0.3), -sun.dir.z).normalize();
    S.night = L.night; S.day = L.day;
    // (the sun's disc is gone about 0.8 degrees under the horizon: no direct key, no hard shadows after sunset, only the
    // sky's soft light, brightest toward where it set; src/gfx/skyEnv.js)
    S.sunI = L.si * THREE.MathUtils.smoothstep(sun.alt, -0.8, 1.2);
    S.moonI = 0.75 * Math.min(1, Math.max(0, (-sun.alt - 3) / 8));
    // how much the sun is shining in through the shutter (the lane side) and how close it is to the original golden shot
    S.sunIn = Math.max(0, sun.dir.z) * Math.min(1, Math.max(0, sun.alt / 6));
    S.golden = Math.pow(Math.max(0, this.sunDir.dot(GOLDEN)), 6) * Math.min(1, Math.max(0, sun.alt / 6));
    S.env = L.env; S.exp = L.exp;
    // the light that still reaches into the sun's shadow (src/gfx/sunMask.js): the sunlit street and walls bouncing into
    // the shade, in the sky's colour (as a share of the sun's), near nothing at night
    {
      const t = GI.ggShadowTint.value, k = 0.03 + 0.06 * L.day, sc = L.sun;
      t.set(Math.min(0.25, k * L.hs.r / Math.max(0.08, sc.r)), Math.min(0.25, k * L.hs.g / Math.max(0.08, sc.g)), Math.min(0.25, k * L.hs.b / Math.max(0.08, sc.b)));
      if (L.day <= 0) t.set(0.03, 0.032, 0.04);
    }
    this.twinkle = Math.floor(g.time * 1.5);
    // garage tubes and lanterns have no power after a cut-off
    const power = g.bills?.powerOn !== false;
    // the town's practical lights (lit windows, lanterns, the street lamp and its pools) come on as the sky dims, from
    // the sun 8 degrees up to well into twilight (night itself still drives the stars and the skyline)
    const lamps = Math.max(L.night, Math.min(1, Math.max(0, (8 - sun.alt) / 14)));
    g.garage.town?.applySky?.({ ...L, lamps, sunDir: this.sunDir, moonDir: this.moonDir, sunK: Math.min(1, S.sunI / 2.6), moonK: Math.min(1, L.night * 1.2), twinkle: this.twinkle, power });
    // fog, sky behind everything
    const fog = g.scene.fog;
    // (aerial perspective, not a milky haze: distance fades a little toward the sky's own colour, closing in at night)
    if (fog) { fog.color.copy(L.fog); fog.near = 32 - 10 * L.night; fog.far = 175 - 55 * L.night; }
    if (g.scene.background?.isColor) g.scene.background.copy(L.fog);
    // god rays from the sun only, in its colour
    const r = g.renderer;
    if (r.outline) {
      r.outline.uniforms.uShaftCol.value.copy(L.sun).lerp(_c.setRGB(1, 0.72, 0.42), 0.5);
      this.shaftBase = 0.4 * Math.min(1, S.sunI / 2.6) * (S.sunI >= S.moonI * 4 ? 1 : 0); // (faded per frame in update; light, so they never haze the frame)
    }
    if (r.grade) r.grade.uniforms.uWarm.value = L.warm;
    // the sky's light for the environment (a time skip re-renders it at once)
    try {
      this.skyEnv ||= new SkyEnv(r.renderer);
      this.skyEnv.update(L, this.sunDir, { force: this.forceEnv, sunK: Math.min(1, S.sunI / 2.6) });
    } catch (e) { console.warn('sky light off:', e); this.skyEnv = { update() {}, texture: null }; }
    this.forceEnv = false;
    // bloom: only what is brighter than a sunlit white wall by day; lamps and signs against the dark at night
    r.bloomThreshold = 1.6 - 0.4 * L.night;
    // garage window shafts and the warm pool under the shutter only exist while the low sun shines in
    const G = g.garage;
    if (G.shaftMat) G.shaftMat.uniforms.uStrength.value = 0.13 * S.golden;
    // the frosted window: warm daylight behind it by day, a faint moonlit blue at night
    const W = this.winGlass;
    if (W) {
      W.m.emissiveIntensity = W.k * (0.08 + 0.66 * S.day); W.m.emissive.copy(W.col).lerp(_c.setHex(0x2c3a5e), S.night);
      // (after dark the frosted glass is a pane of night: it reflects a little of the tubes, it no longer glows white)
      W.m.color.copy(W.c0).lerp(_c.setHex(0x1e2638), S.night);
    }
    if (G.pool) G.pool.material.uniforms.uColor.value.setHex(0xffcf98).multiplyScalar(Math.max(0, G.shutterOpen) * Math.min(1, S.sunIn * 1.3 + 0.15 * S.day));
  }

  update(dt, t) {
    if (!this.base) this.capture();
    const g = this.game;
    const L = g.garage.lights;
    this.skyT -= dt;
    if (this.skyT <= 0) { this.skyT = 0.25; this.updateSky(); }
    const S = this.state, look = this.look;
    const power = g.bills?.powerOn !== false;
    this.dimLevel += (this.dimTarget - this.dimLevel) * Math.min(1, dt * (this.dimSpeed || 4));
    let tubeK = g.garage.lightsOn && power ? 1 : 0;
    if (this.flickerT > 0) {
      this.flickerT -= dt;
      tubeK *= Math.random() < 0.45 ? 0.08 : 1;
    }
    const d = 1 - this.dimLevel * 0.93;
    // (in and around the garage the renderer's room light carries most of the tubes' light as one shadowed key, see
    // src/plugins/roomLight.js: the tubes' point lights keep a share as soft fill)
    const gi = g.renderer?.gi, keyed = gi?.cur?.id === 'garage' ? gi.rigK : 0;
    let live = 0;
    for (const tb of L.tubes) {
      const k = tb.dead ? 0 : tubeK; // a dead tube stays dark until it's replaced
      tb.light.intensity = tb.base * k * d * (1 - 0.4 * keyed) * (1 - 0.3 * (S.night || 0)); // (after dark the shadowed key carries more of it: pools, falloff)
      tb.light.color.setHex(0xf0f2ff).lerp(_c2.setHex(0xffe0b8), 0.6 * (S.night || 0)); // (warmer after dark, like the key: src/plugins/roomLight.js)
      tb.mat.color.setScalar(0.15 + 2.05 * k * d);
      live += k;
    }
    this.tubeLight = d * live / Math.max(1, L.tubes.length); // (the key's share: src/plugins/roomLight.js)
    const lightsK = g.garage.lightsOn && power ? 1 : 0;
    // the sun by day, the moon by night (one shadow-casting light, so the renderer's god rays keep finding it)
    const sun = L.sun, useMoon = S.moonI > S.sunI;
    const dir = useMoon ? this.moonDir : this.sunDir;
    const P = g.player.pos, G = GARAGE;
    const inG = Math.min(1, Math.max(0, Math.min(P.x - G.minX, G.maxX - P.x, P.z - G.minZ, G.maxZ + 0.6 - P.z) / 0.8));
    const room = g.places?.current?.(), away = !!(room || g.places?.where);
    // an on-lane room you stand in (Mikawa-ya; the garage is inG): the room light's box, with a short soft edge
    const gr = gi?.cur, gb = gr && !gr.active && gr.id !== 'garage' ? gr.box : null;
    const inR = gb ? Math.min(1, Math.max(0, Math.min(P.x - gb.min.x, gb.max.x - P.x, P.z - gb.min.z, gb.max.z - P.z) / 0.3 + 0.6)) : 0;
    this.inRoomK = Math.max(inG, inR);
    // out under the sky (eased; at once through a door to an off-map room): not in the garage, the museum or a room
    const out = away ? 0 : (1 - this.inRoomK) * (1 - (this.museumBlend || 0));
    this.outK = away ? 0 : this.outK + (out - this.outK) * Math.min(1, dt * 4);
    // the first-person hands' own small fill (src/game/FPBody.js): all of it indoors and by day, none out under a dark
    // sky, where they take only the world's light like everything else
    this.fpFill = 1 + (Math.min(1, (S.sunI || 0) / 2.6) - 1) * this.outK;
    // (sunR 0, the cheapest presets: the old fixed box round the garage, no shadow pass over the lane)
    this.fitSunShadow(sun, dir, !away && (g.renderer.quality?.sunR ?? 20) > 0);
    if (look) sun.color.copy(useMoon ? MOON : look.sun);
    const sunI = look ? (useMoon ? S.moonI : S.sunI) : this.base.sun;
    // the riverside is open sky (no house walls hemming it in like the lane): after dark more of the moon and the sky's
    // glow reaches its paths and the water (eased in through the underpass)
    const rivK = away ? 0 : THREE.MathUtils.smoothstep(-P.x, 34.5, 38.5) * (S.night || 0);
    sun.intensity = sunI * (1 - this.dimLevel * 0.85) * (1 - (this.museumBlend || 0)) * (1 + (useMoon ? 0.35 : 0) * rivK);
    if (look) { L.hemi.color.copy(look.hs); L.hemi.groundColor.copy(look.hg); }
    // the sky's fill light (the cartoon look leans on it: the shade side of everything stays light); the garage's own
    // light switch only takes a little of it away
    const hemiI = look ? look.hi : this.base.hemi;
    L.hemi.intensity = hemiI * (1 - this.dimLevel * 0.8) * (IN_HEMI + (OUT_HEMI - IN_HEMI) * this.outK) * (1 + 0.3 * rivK);
    L.desk.intensity = this.base.desk * (power ? 1 : 0) * (1 - this.dimLevel * 0.9) * (1 + 0.8 * S.night); // (the desk lamp's pool is the cosy one after dark)
    // daylight bouncing in under the shutter only when it's rolled up (warm when the sun shines in, cool skylight else)
    const bounceK = look ? Math.min(1, S.sunIn * 1.2 + 0.3 * S.day) : 1;
    L.bounce.intensity = this.base.bounce * bounceK * (1 - this.dimLevel * 0.8) * Math.max(0, g.garage.shutterOpen);
    if (look) L.bounce.color.copy(look.sun).lerp(look.hs, 1 - Math.min(1, S.sunIn * 1.5));
    // ambient reflections (the baked garage probe): dimmer at night, a little help from the room lights
    // (outdoors the sky environment already carries the time of day: a fixed share of it)
    const envIn = look ? S.env + lightsK * 0.12 * S.night : 0.85;
    g.scene.environmentIntensity = (envIn + (OUT_ENV - envIn) * this.outK) * (1 - this.dimLevel * 0.6);
    // the environment: the sky out in the open, the room probe (the garage's, baked at boot) indoors
    const skyTex = this.skyEnv?.texture || null;
    this.indoorEnv ||= g.indoorEnv || null;
    const env = this.outK > 0.5 && skyTex ? skyTex : this.indoorEnv;
    if (env) { if (gi) gi.baseEnv = env; if (g.scene.environment !== env) g.scene.environment = env; }
    // exposure for where you are: the open air's for the hour, a room's own inside it (eased: stepping from the noon lane
    // into the garage opens up over a second; a door to an off-map room or a time skip sets it at once)
    {
      // (the riverside after dark has no lit shop fronts, only its lamps, lanterns and the moon: the eye opens up more)
      const outE = (look ? S.exp : 1) * (1 + 0.25 * rivK), inE = ((gi?.enabled !== false && gi?.cur?.exp) || IN_EXP) * (1 - NIGHT_IN_EXP * S.night);
      const want = inE + (outE - inE) * (away ? 0 : out);
      const snap = this.expSnap || away !== this.wasAway;
      this.expK = snap ? want : this.expK + (want - this.expK) * Math.min(1, dt * EXP_RATE);
      this.expSnap = false; this.wasAway = away;
      if (g.renderer.grade) g.renderer.grade.uniforms.uExposure.value = this.expK * (1 - this.dimLevel * 0.25);
      // (and the lamp-lit warmth of a room at night, in the highlights; Arrival.js adds its own on top after this)
      this.nightIn = (S.night || 0) * (1 - this.outK);
      if (gi) gi.K = 1 - NIGHT_IN_BOUNCE * (S.night || 0); // (less of the room's bounce after dark: the corners away from the lamps fall off)
      if (g.renderer.grade && look) g.renderer.grade.uniforms.uWarm.value = look.warm + NIGHT_IN_WARM * this.nightIn;
    }
    // standing in the garage with its lights on: the sky fill takes the tubes' colour (what's left of it in there)
    const warm = inG * lightsK * (0.2 + 0.8 * S.night) * (1 - this.dimLevel);
    if (warm > 0.001) {
      L.hemi.color.lerp(_c.setHex(0xeef2f4).lerp(_c2.setHex(0xf6e4cc), 0.6 * S.night), warm * 0.6);
      L.hemi.groundColor.lerp(_c.setHex(0x7c7268), warm * 0.6);
    }
    if (room) this.roomLight(room, sun, L.hemi, sunI);
    // god rays only under the open sky: they fade out while the camera sits in the van's cab (src/life/van.js inCab) or
    // you stand in an interior, where the window glass and frames have nothing to do with the sky behind them
    const open = g.life?.van?.inCab || g.places?.where ? 0 : 1;
    this.shaftK += (open - this.shaftK) * Math.min(1, dt * 3);
    if (g.renderer.outline) g.renderer.outline.uniforms.uShaft.value = (this.shaftBase ?? 0.75) * this.shaftK;
    // glow-in-the-dark finish responds to darkness
    const darkness = Math.max(this.dimLevel, lightsK ? 0 : 0.45 + 0.25 * (S.night || 0));
    this.glowBoost = Math.max(0, this.glowBoost - dt * 0.3);
    glowUniform.value = 0.6 + darkness * 2.4 + this.glowBoost + Math.sin(t * 2) * 0.05;
    g.museum?.updateLighting?.(this.dimLevel);
  }

  /** The sun's shadow box. Out in the world it follows you: a box sunR metres each way (the preset's), its centre a
   *  little ahead of where you look, moved only once you have gone SUN_SNAP metres (each move redraws the shadow map)
   *  and snapped to whole shadow-map texels in the light's own frame, so shadow edges never crawl or shimmer as it
   *  moves. Biases scale with the texel size (no acne, no shadows floating off their casters). In an off-map room the
   *  sun is the room's key light from overhead and keeps its old box round the garage (the room is far from it), and so
   *  does every scene on the presets with sunR 0 (Very Low, Low: within their old frame budget). */
  fitSunShadow(sun, dir, follow) {
    const sh = sun.shadow, sc = sh.camera, R = this.game.renderer;
    const half = follow ? (R.quality?.sunR || 20) : 9;
    if (sc.right !== half) {
      sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half;
      sc.near = 1; sc.far = follow ? SUN_DIST * 2 : 40;
      sc.updateProjectionMatrix();
      this.box.set(NaN, 0, NaN);
    }
    const texel = (2 * half) / Math.max(256, sh.mapSize.x || 2048);
    sh.normalBias = Math.max(0.02, texel * 1.4);
    sh.bias = follow ? -0.00012 : -0.0004;
    if (!follow) {
      sun.target.position.copy(this.target0);
      sun.position.copy(this.target0).addScaledVector(dir, 16);
      return;
    }
    // where the box wants to be: round you, shifted a third of the way toward what you look at
    this.game.camera.getWorldDirection(_f);
    _f.y = 0;
    if (_f.lengthSq() > 1e-6) _f.normalize();
    const p = this.game.player.pos;
    const wx = p.x + _f.x * half * 0.35, wz = p.z + _f.z * half * 0.35;
    if (!(Math.hypot(wx - this.box.x, wz - this.box.z) < SUN_SNAP)) this.box.set(wx, 0, wz);
    // snap the centre to the texel grid of the light's view (its right / up axes)
    _x.crossVectors(_up, dir); if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0); _x.normalize();
    _y.crossVectors(dir, _x).normalize();
    const c = this.box, cx = Math.round(c.dot(_x) / texel) * texel, cy = Math.round(c.dot(_y) / texel) * texel, cz = c.dot(dir);
    sun.target.position.copy(_x).multiplyScalar(cx).addScaledVector(_y, cy).addScaledVector(dir, cz);
    sun.position.copy(sun.target.position).addScaledVector(dir, SUN_DIST);
  }

  /** Inside an off-map room (src/places, src/growth) its own surfaces ignore the sun and are lit by the room's lamp (a
   *  term in their materials), but people and your hands use the scene lights, and the moon turned them a cold grey.
   *  Light them like the room: the key light (the sun light, which those room surfaces never see) comes from overhead in
   *  the lamp's colour, and the sky fill becomes a soft warm indoor fill (it also lifts the corners the lamp misses).
   *  With the room's lamp switched off it falls back to the sky outside, dimmed. */
  roomLight(room, sun, hemi, sunI) {
    const lamp = room.lamp, on = lamp ? Math.min(1, Math.max(0, lamp.k ?? 1)) : 1, off = 1 - on, look = this.look;
    const dim = 1 - this.dimLevel * 0.85;
    sun.position.copy(this.target0).addScaledVector(ROOM_KEY, 16);
    sun.color.lerp(_c.set(lamp?.color ?? 0xfff2e0), on);
    sun.intensity = (1.5 * on + 0.35 * sunI * off) * dim;
    // (the renderer's room lighting lights this room with real lamps and its bounce: no overhead stand-in)
    if (this.game.renderer?.gi?.lampOff) sun.intensity = 0;
    _c.set(lamp?.color ?? 0xfff2e0).lerp(_c2.setHex(0xe6e2f2), 0.55);
    hemi.color.lerp(_c, on);
    hemi.groundColor.lerp(_c.setHex(0x8c7868), on);
    hemi.intensity = (1.05 * on + 0.55 * (look ? look.hi : 1) * off) * dim; // (a softer fill: the lamp's falloff shapes the room)
    // (with the room light on, its bounce volume lights the room: the fill is only what it misses)
    if (this.game.renderer?.gi?.lampOff) hemi.intensity = (0.3 * on + 0.3 * (look ? look.hi : 1) * off) * dim;
  }
}
