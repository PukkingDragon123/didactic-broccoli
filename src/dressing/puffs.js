// The customize screen's puffs: a change lands in a burst of hand-pixelled cartoon clouds round the part that changed (the 'poof'
// sprite of src/gfx/pixfx.js: stepped frames, nearest filtering, no glow), with a few sparks for a rare piece.
//   const p = new Puffs(scene);  p.burst(point, { n, r, size, rarity, tint: ['#rrggbb'] });  p.update(dt);  p.dispose()
import * as THREE from 'three';
import { PixFX } from '../gfx/pixfx.js';
import { RARITIES } from '../data/rarity.js';

const CLOUD = [0xfff3e2, 0xfff3e2, 0xfff3e2, 0xe2eef0, 0xf4ecd4];
const _d = new THREE.Vector3();

export class Puffs {
  constructor(scene) {
    this.scene = scene;
    this.fx = new PixFX(scene, { max: 900 });
  }

  /** A burst of clouds round a point (world): n of them on a loose ring r out, size the cloud's width (m). */
  burst(at, { n = 12, r = 0.16, size = 0.22, rarity = 'common', up = 0.12, tint = null } = {}) {
    if (!at) return;
    const cols = tint ? [CLOUD[0], ...tint.map((c) => parseInt(c.slice(1), 16)), CLOUD[3]] : CLOUD; // (some of the clouds in the paint of the category)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.6;
      _d.set(Math.cos(a), (Math.random() - 0.35) * 0.9, Math.sin(a)).normalize();
      const k = 0.55 + Math.random() * 0.5;
      this.fx.emit({
        sprite: 'poof', x: at.x + _d.x * r * k, y: at.y + _d.y * r * k, z: at.z + _d.z * r * k,
        vx: _d.x * (0.32 + Math.random() * 0.3), vy: _d.y * 0.3 + up + Math.random() * 0.1, vz: _d.z * (0.32 + Math.random() * 0.3),
        life: 0.5 + Math.random() * 0.25, size: size * (0.7 + Math.random() * 0.55), color: cols[i % cols.length],
        drag: 3.2, gravity: -0.15, fade: 0.2, flip: true,
      });
    }
    const R = RARITIES[rarity];
    if (R && rarity !== 'common') {
      const m = rarity === 'secret' ? 14 : rarity === 'ultra' ? 11 : 7;
      for (let i = 0; i < m; i++) {
        const a = Math.random() * Math.PI * 2;
        this.fx.emit({
          sprite: 'spark', x: at.x + Math.cos(a) * r * 1.3, y: at.y + (Math.random() - 0.3) * r * 1.6, z: at.z + Math.sin(a) * r * 1.3,
          vx: Math.cos(a) * 0.25, vy: 0.3 + Math.random() * 0.3, vz: Math.sin(a) * 0.25,
          life: 0.7 + Math.random() * 0.4, size: 0.06 + Math.random() * 0.04, color: R.color, drag: 2, gravity: 0.2, fade: 0.3,
        });
      }
    }
  }

  update(dt) { this.fx.update(dt); }

  dispose() {
    const p = this.fx.points;
    p.removeFromParent(); p.geometry.dispose(); p.material.dispose();
  }
}
