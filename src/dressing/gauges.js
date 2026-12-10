// The build room's two instruments, real things you work with your hands: the column scale (its red needle on the
// cream dial at your right hand) and the height rule on the wall (its rosewood headpiece slides down onto your head).
// Drag the needle round the dial and you get heavier or lighter; drag the headpiece up or down and you get taller or
// shorter, live, through the look's wt and ht (src/people/avatar.js: a blend of the build's own shape parameters and
// the height; never the rig). The needle always reads your weight (it swings and settles when you change), the
// headpiece rests on your head while you stand under it.
//   const g = new Gauges(room);  g.pick(x, y) -> gauge | null;  g.valueAt(gauge, x, y) -> { key, value, kg?, cm? }
//   g.update(dt, look);  g.label(gauge, look) -> { name, tag };  g.top(gauge, out);  g.dispose()
import * as THREE from 'three';
import { HT_RANGE } from '../people/avatar.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ARC = THREE.MathUtils.degToRad(150); // (the dial: 0 to 150 kg over 300 degrees, 75 kg straight up)
// how heavy each build reads for its height (a body-mass index of about 21.5 times this)
const KG_K = { average: 1, slim: 0.88, lanky: 0.86, petite: 0.95, stocky: 1.16, buff: 1.12, bigchest: 1.08, chubby: 1.22, heavy: 1.4, pear: 1.1 };
const UP = 0.42, DOWN = 0.2; // (how far the scale reaches: +42 % heavier, -20 % lighter)

export class Gauges {
  constructor(room) {
    this.room = room;
    this.stage = room.stage;
    this.defs = this.stage.set?.extra?.gauges || {};
    this.ray = new THREE.Raycaster();
    this.t = 0;
    this.kgShown = null; this.kgVel = 0;
    this.drag = null; // { g, y } while the headpiece is held
  }
  list() { return Object.values(this.defs); }
  inRoom(id) { return this.list().filter((g) => g.room === id); }

  /** Your height (m) without the rule's setting, and with a setting. */
  baseH(look) { const me = this.stage.me, H = me?.height || 1.7; return H / (1 + (this.room.builtLook?.ht ?? look.ht ?? 0) * HT_RANGE); }
  heightOf(look) { return this.baseH(look) * (1 + (look.ht || 0) * HT_RANGE); }
  /** Your weight (kg) in a look. */
  kg(look) {
    const H = this.heightOf(look), w = look.wt || 0;
    return 21.5 * (KG_K[look.shape] || 1) * (look.body === 'f' ? 0.93 : 1) * H * H * (1 + w * (w > 0 ? UP : DOWN));
  }

  /** Which instrument is under a screen point (CSS px), and whether that's its handle (the dial and needle, the
   *  headpiece and the rule) or just the thing (its platform, its footboard: a click there walks you onto it). */
  pick(x, y, roomId) {
    this.ray.setFromCamera({ x: (x / innerWidth) * 2 - 1, y: -(y / innerHeight) * 2 + 1 }, this.stage.camera);
    let best = null;
    for (const g of this.inRoom(roomId)) {
      const h = this.ray.intersectObject(g.group, true).find((i) => i.object.isMesh && i.object.visible);
      if (h && (!best || h.distance < best.d)) {
        const p = g.group.worldToLocal(h.point.clone());
        const handle = g.kind === 'scale' ? p.distanceTo(g.centre) < 0.2 : p.y > g.y0 - 0.05;
        best = { d: h.distance, g, handle };
      }
    }
    return best ? { gauge: best.g, handle: best.handle } : null;
  }

  /** The setting under a screen point: the needle's angle round the dial, the headpiece's height on the rule. */
  valueAt(g, x, y, look) {
    const st = this.stage;
    if (g.kind === 'scale') {
      const c = st.toScreen(g.group.localToWorld(g.centre.clone()));
      const a = Math.atan2(x - c.x, -(y - c.y)); // (0 straight up, clockwise on the screen)
      const kg = clamp(75 + (a / ARC) * 75, 0, 150);
      const base = this.kg({ ...look, wt: 0 }), r = kg / base - 1;
      return { key: 'wt', value: clamp(r > 0 ? r / UP : r / DOWN, -1, 1), kg };
    }
    const p0 = st.toScreen(g.group.localToWorld(new THREE.Vector3(0, g.y0, g.faceZ))), y0 = p0.y;
    const y1 = st.toScreen(g.group.localToWorld(new THREE.Vector3(0, g.y1, g.faceZ))).y;
    const wy = g.y0 + ((y - y0) / (y1 - y0 || 1)) * (g.y1 - g.y0);
    const H = clamp(wy - g.foot - 0.01, 0.5, 2.4);
    const value = clamp((H / this.baseH(look) - 1) / HT_RANGE, -1, 1);
    return { key: 'ht', value, cm: Math.round(this.baseH(look) * (1 + value * HT_RANGE) * 100), y: wy };
  }

  /** The name and the reading over an instrument. */
  label(g, look) {
    if (g.kind === 'scale') return { name: 'The scale', tag: `${Math.round(this.kg(look))} kg`, hint: 'Drag the needle' };
    return { name: 'Height rule', tag: `${Math.round(this.heightOf(look) * 100)} cm`, hint: 'Drag the headpiece' };
  }
  /** Over an instrument (world): where its name floats. */
  top(g, out = new THREE.Vector3()) {
    if (g.kind === 'scale') return g.group.localToWorld(out.copy(g.centre).add(new THREE.Vector3(0.24, 0.16, 0))); // (over the dial's far side: clear of your head)
    return g.head.getWorldPosition(out).add(new THREE.Vector3(0, 0.12, 0));
  }

  /** Is your standing spot on this instrument? */
  onIt(g) {
    const st = this.stage, f = g.floor;
    if (!f || st.mode !== 'stand' || !st.me) return false;
    const p = st.standPivot.position;
    return Math.abs(p.x - f.x) < f.hw && Math.abs(p.z - f.z) < f.hd;
  }

  update(dt, look) {
    this.t += dt;
    const S = this.defs.scale, R = this.defs.rule;
    if (S) {
      // the needle swings to your weight (a spring: it overshoots and settles); off the scale it rests at nought
      const want = this.onIt(S) ? this.kg(look) : 0;
      if (this.kgShown == null) this.kgShown = want;
      this.kgVel += ((want - this.kgShown) * 60 - this.kgVel * 9) * dt;
      this.kgShown += this.kgVel * dt;
      S.pivot.rotation.z = -((clamp(this.kgShown, -2, 152) - 75) / 75) * ARC;
    }
    if (R) {
      // the headpiece: held, it follows your hand; otherwise it comes down onto your head (or rests high)
      let y = 1.95;
      if (this.drag?.g === R) y = this.drag.y;
      else if (this.onIt(R) && this.stage.me) y = this.stage.me.headTop(new THREE.Vector3()).y - 0.235; // (headTop is 22 cm over the crown, for speech; the arm sits on the hair)
      const local = R.group.worldToLocal(new THREE.Vector3(0, y, 0)).y; // (the rule stands upright: only y matters)
      R.head.position.y += (clamp(local, 0.82, 2.05) - R.head.position.y) * Math.min(1, dt * (this.drag ? 20 : 7));
    }
  }

  dispose() { this.drag = null; }
}
