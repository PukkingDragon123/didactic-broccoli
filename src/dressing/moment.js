// The dramatic beat when a change lands in the salon (an affectionate nod to a certain bizarre manga's style, all original):
// you strike a pose, so does Haiko, menacing pixel kana rise beside you (src/jojo/kana.js, drawn on the salon's own
// overlay against the salon's camera), the camera snaps to a low dutch close-up and eases back, and the picture wipes
// into the anime's colour-shifted frame (three flat bands and hard ink, src/dressing/stage.js) with pixel focus lines
// bursting from your head and a stepped shake (src/jojo/panel.js), then wipes back. Quick (about a second), and lighter
// when changes come fast: a second change inside a beat skips the camera snap and the lines, so browsing never turns
// into a slideshow. Haiko's own entrance (M.reveal) is a Stand-style reveal: a pixel-flame aura round her and her
// name slammed in on an enamel plate.
//   const M = new Moment(room);  M.play({ kind, big, word })  M.update(dt)  M.busy  M.dispose()
//   kind: 'go' (ゴゴゴ) | 'do' (ドドド) | 'don' (ドン!, a purchase) | 'ban'; big: rare pieces (both sides, a longer hold)
import * as THREE from 'three';
import { Kana } from '../jojo/kana.js';
import { Panel } from '../jojo/panel.js';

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
    const host = room.root.querySelector('.sl-fxhost');
    host.appendChild(c);
    // the focus lines, Haiko's aura and plate: under the lettering, on the same host
    this.panel = new Panel({ camera: () => stage()?.camera, host, z: 1, before: c, cls: 'sl-kana' });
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
    // the colour-shifted frame: wiped in, held, wiped out; focus lines from your head and a shake with it
    st.bizGoal = 1;
    this.at(big ? 0.8 : 0.6, () => { st.bizGoal = 0; });
    if (!quick) {
      this.panel.lines({ at: st.bodyPoints().head.clone(), kind: big ? 'radial' : 'diag', dur: big ? 0.8 : 0.6, ink: '#1c0616', light: '#ffe6a8', clear: 0.2, dir: this.side });
      this.panel.shake(2, 0.2);
    }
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

  /** Haiko's entrance: her aura flares up round her and her name slams in on a plum enamel plate. at: [x, y] (0..1). */
  reveal({ at = [0.24, 0.78], dur = 2.2 } = {}) {
    const sty = this.room.stage?.stylist;
    this.unreveal();
    this.rv = [
      sty ? this.panel.aura({ target: sty.human, pal: ['#200818', '#b82a66', '#ff86bc', '#fff0e4'], dur }) : null,
      this.panel.plate({ name: 'Haiko Kaburagi', sub: 'Stylist, Salon Glass Slipper', kicker: 'STYLIST', pal: 'plum', at, dur: dur - 0.15, delay: 0.15 }),
    ];
  }
  unreveal() { for (const h of this.rv || []) h?.stop(); this.rv = null; }

  at(sec, fn) { this.timers.push({ t: this.t + sec, fn }); }
  clearTimers() { for (const x of this.timers) if (x.release) x.fn(); this.timers.length = 0; }

  update(dt) {
    this.t += dt;
    for (let i = this.timers.length - 1; i >= 0; i--) if (this.timers[i].t <= this.t) { const x = this.timers.splice(i, 1)[0]; x.fn(); }
    this.kana.update(dt);
    this.panel.update(dt);
  }

  /** Cut everything short (closing, or a skip). */
  stop() {
    const st = this.room.stage;
    for (const x of this.timers) x.fn();
    this.timers.length = 0;
    this.kana.clear();
    this.panel.clear();
    if (st) { st.bizGoal = 0; st.release(); }
  }

  dispose() {
    this.timers.length = 0;
    this.kana.clear();
    this.kana.canvas.remove();
    this.panel.clear(); this.panel.canvas.remove();
  }
}
