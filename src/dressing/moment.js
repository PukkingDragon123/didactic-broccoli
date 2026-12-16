// The dramatic beat when a change lands in the salon (an affectionate nod to a certain bizarre manga's style, all original):
// you strike a pose, so does Haiko, and a few small menacing pixel kana rise beside you (src/jojo/kana.js, drawn on the
// salon's own overlay against the salon's camera) while the camera snaps to a low dutch close-up and eases back. Kept
// light (owner): a swap is an ordinary moment, so no colour-shifted freeze and no focus lines, just the kana accent;
// a second change inside a beat also skips the camera snap, so browsing never turns into a slideshow. Her Stand's
// entrance (M.reveal, src/dressing/midnight.js): a slim pixel-flame aura behind it, its name on an enamel plate and a
// couple of small kana; no freeze, no duotone.
//   const M = new Moment(room);  M.play({ kind, big, word })  M.update(dt)  M.busy  M.dispose()
//   kind: 'go' (ゴゴゴ) | 'do' (ドドド) | 'don' (ドン!, a purchase) | 'ban'; big: rare pieces (both sides, a longer hold)
import * as THREE from 'three';
import { Kana } from '../jojo/kana.js';
import { Panel, plateArt } from '../jojo/panel.js';

// the tokoya has no pink or purple anywhere (owner): its kana take the shop's teal and brass, not the default
// purple / magenta (the global JoJo look elsewhere is untouched)
const SALON_PAL = { go: 'zun', gom: 'zun', do: 'don', don: 'don', ban: 'ban' };
import { MIDNIGHT } from './midnight.js';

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
    st.stand?.strike();
    // the lettering beside you (and on her side too for a big one)
    const K = this.kana;
    if (kind === 'don') K.spawn({ kind: 'don', screen: [this.room.freeCentre(this.side > 0 ? 0.84 : 0.2), 0.2], dur: 1.2, size: 0.8, sound: true, text: word || undefined });
    else K.spawn({ kind, pal: SALON_PAL[kind] || 'zun', at: me, n: big ? 3 : 2, dur: 1.4, side: this.side, size: 0.8, sound: true });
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

  /** Her Stand's entrance: its aura flares up round it, a couple of small kana and its name on a teal enamel plate.
   *  at: [x, y] (0..1 of the screen). */
  reveal({ at = [0.3, 0.2], dur = 2.2 } = {}) {
    const sd = this.room.stage?.stand;
    this.unreveal();
    // (the whole plate on the screen: it's wide at the size the plates are drawn)
    const host = this.panel.canvas.parentNode, cw = host?.clientWidth || innerWidth;
    const half = this.plateSize(cw ? host.clientHeight || innerHeight : innerHeight).w / 2 / cw;
    at = [Math.min(Math.max(at[0], half + 0.01), Math.max(half + 0.01, 1 - half - 0.01)), at[1]];
    if (sd) this.kana.spawn({ kind: 'go', pal: 'zun', at: sd.human, n: 2, dur: 1.5, side: 1, size: 0.7, sound: true });
    this.rv = [
      sd ? this.panel.aura({ target: sd.human, pal: ['#0a1426', '#1e4a7a', '#4ac0c8', '#fff0dc'], dur: 1.5, delay: 0.1 }) : null,
      this.panel.plate({ name: MIDNIGHT.name, sub: MIDNIGHT.title, kicker: 'STAND', pal: 'teal', at, dur: dur - 0.15, delay: 0.25 }),
    ];
  }
  unreveal() { for (const h of this.rv || []) h?.stop(); this.rv = null; }
  /** The Stand's plate as drawn (CSS px), for a host height. */
  plateSize(ch) {
    const A = plateArt(MIDNIGHT.name, MIDNIGHT.title, 'teal', 'STAND'), dpr = Math.min(2, devicePixelRatio || 1), s = Math.max(1, Math.round((ch * dpr) / 300));
    return { w: (A.w * s) / dpr, h: (A.h * s) / dpr };
  }
  /** Where the Stand's plate is on the screen now (CSS px), or null: the floating text keeps clear of it. */
  plateRect() {
    const it = this.rv?.[1]?.item;
    if (!it || it.t < 0 || !this.panel.items.includes(it)) return null;
    const host = this.panel.canvas.parentNode;
    if (!host) return null;
    const r = host.getBoundingClientRect(), S = this.plateSize(host.clientHeight), x = r.left + it.at[0] * host.clientWidth, y = r.top + it.at[1] * host.clientHeight;
    return { left: x - S.w / 2, right: x + S.w / 2, top: y - S.h / 2, bottom: y + S.h / 2, width: S.w };
  }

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
