// The dramatic beat when a change lands in the salon (an affectionate nod to a certain bizarre manga's style, all original):
// you strike a pose, so does Haiko, menacing pixel kana rise beside you (src/jojo/kana.js, drawn on the salon's own
// overlay against the salon's camera), the camera snaps to a low dutch close-up and eases back, and the picture flashes
// into a stepped duotone that fades (src/dressing/stage.js). Quick (about a second), and lighter when changes come
// fast: a second change inside a beat skips the camera snap, so browsing never turns into a slideshow.
//   const M = new Moment(room);  M.play({ kind, big, word })  M.update(dt)  M.busy  M.dispose()
//   kind: 'go' (ゴゴゴ) | 'do' (ドドド) | 'don' (ドン!, a purchase) | 'ban'; big: rare pieces (both sides, a longer hold)
import * as THREE from 'three';
import { Kana } from '../jojo/kana.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class Moment {
  constructor(room) {
    this.room = room;
    const stage = () => room.stage;
    // Kana reads game.camera: hand it the salon's
    this.kana = new Kana({ get camera() { return stage()?.camera || new THREE.PerspectiveCamera(); } });
    const c = this.kana.canvas;
    c.id = '';
    c.className = 'sl-kana';
    room.root.querySelector('.sl-fxhost').appendChild(c);
    this.side = 1; this.last = -9; this.t = 0; this.timers = [];
  }

  get busy() { return this.t - this.last < 1.0; }

  /** Play the beat. Returns its length (s). */
  play({ kind = 'go', big = false, word = null, snap = null } = {}) {
    const st = this.room.stage;
    if (!st?.me) return 0;
    const quick = this.t - this.last < 1.4;
    this.last = this.t;
    this.clearTimers();
    const me = st.me, sty = st.stylist;
    this.side = -this.side;
    // the poses: you (seated: arms only) and Haiko
    st.react('pose');
    sty?.strike(pick(['pose_point', 'pose_cross', 'pose_lean']));
    // the lettering beside you (and on her side too for a big one)
    const K = this.kana;
    if (kind === 'don') {
      K.spawn({ kind: 'don', screen: [this.room.freeCentre(this.side > 0 ? 0.84 : 0.2), 0.2], dur: 1.5, size: 0.9, sound: true, text: word || undefined });
      K.spawn({ kind: 'go', at: me, n: 3, dur: 1.6, side: -this.side, size: 0.9, sound: false, delay: 0.1 });
    }
    else K.spawn({ kind, at: me, n: 3, dur: 1.7, side: this.side, size: big ? 1.15 : 0.95, sound: true });
    if (big && sty) K.spawn({ kind: kind === 'go' ? 'do' : 'go', at: sty.human, n: 3, dur: 1.6, side: -this.side, size: 0.9, sound: false, delay: 0.12 });
    // the duotone: a flash, a hold, a fade
    st.bizGoal = 0.9;
    this.at(0.12, () => { st.bizGoal = 0.62; });
    this.at(big ? 0.8 : 0.6, () => { st.bizGoal = 0; });
    // the snap: a low dutch close-up from the side, cut in, eased back out (not when changes come fast)
    const doSnap = snap ?? !quick;
    if (doSnap) {
      const P = st.bodyPoints(), H = st.height;
      const c = P.head.clone(); c.y -= 0.12 * H / 1.7;
      const side = this.side, dist = big ? 1.35 : 1.3;
      const pos = new THREE.Vector3(c.x + side * 0.55 * dist, c.y - 0.28, c.z + 0.85 * dist);
      st.shot({ pos, look: c, fov: 34, roll: side * 0.17 }, { cut: true });
      this.at(big ? 0.95 : 0.75, () => st.release(5.5));
    }
    return big ? 1.2 : 0.9;
  }

  at(sec, fn) { this.timers.push({ t: this.t + sec, fn }); }
  clearTimers() { for (const x of this.timers) if (x.release) x.fn(); this.timers.length = 0; }

  update(dt) {
    this.t += dt;
    for (let i = this.timers.length - 1; i >= 0; i--) if (this.timers[i].t <= this.t) { const x = this.timers.splice(i, 1)[0]; x.fn(); }
    this.kana.update(dt);
  }

  /** Cut everything short (closing, or a skip). */
  stop() {
    const st = this.room.stage;
    for (const x of this.timers) x.fn();
    this.timers.length = 0;
    this.kana.clear();
    if (st) { st.bizGoal = 0; st.release(); }
  }

  dispose() {
    this.timers.length = 0;
    this.kana.clear();
    this.kana.canvas.remove();
  }
}
