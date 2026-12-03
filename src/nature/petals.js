// Petals and leaves drifting on the water (the nature kit): hand-pixelled 8 x 8 sprites (two cherry petals, a willow
// leaf, a brown zelkova leaf), nearest-filtered, lying flat on the surface and carried by the current (or circling
// slowly on a still pond), turning as they go. Cherry petals only while the sakura blooms and just after (NATURE.uPetal),
// more leaves in autumn (NATURE.uLitter), a few all year. One instanced draw per stretch of water.
//
//   driftOnWater({ x0, x1, z0, z1, y, flow: [x, z], n, seed, ellipse?: [cx, cz, rx, rz] }) -> Mesh
import * as THREE from 'three';
import { NATURE } from './env.js';

// 8 x 8 sprites, rows top-down: . clear, a..e the sprite's own ramp (dark .. light)
const SPRITES = [
  // a cherry petal: a notched oval, pink deepening to the base
  ['...cd...', '..cdee..', '.bcdeed.', '.bcddee.', '.bccdde.', '..bccd..', '...bc...', '...a....'],
  // a second petal, turned, a little curled
  ['........', '.cd..de.', 'bcdeedd.', 'bccdeed.', '.bccdd..', '..bcc...', '...ab...', '........'],
  // a narrow willow leaf
  ['......c.', '.....cd.', '....cdc.', '...cdc..', '..cdc...', '.bcc....', 'bab.....', 'a.......'],
  // a brown zelkova leaf, serrated
  ['...c....', '..cdc...', '.ccddc..', 'bcddedc.', '.bcdddc.', '..bccb..', '...bb...', '...a....'],
];
const RAMPS = [
  ['#9c5c74', '#d48aa4', '#eab4c6', '#f6d4de', '#fff0f4'],
  ['#9c5c74', '#d48aa4', '#eab4c6', '#f6d4de', '#fff0f4'],
  ['#2e4a1c', '#4a6e26', '#6a9234', '#90b448', '#b6d070'],
  ['#4a2a14', '#7a4a1e', '#a06a2c', '#c08c42', '#dcb06a'],
];
let TEX = null;
function spriteTexture() {
  if (TEX) return TEX;
  const W = 32, H = 8, d = new Uint8Array(W * H * 4);
  SPRITES.forEach((rows, k) => rows.forEach((row, y) => [...row].forEach((ch, x) => {
    const i = 'abcde'.indexOf(ch);
    if (i < 0) return;
    const c = new THREE.Color(RAMPS[k][i]);
    const o = ((H - 1 - y) * W + k * 8 + x) * 4; // (v up)
    d[o] = Math.round(c.r * 255); d[o + 1] = Math.round(c.g * 255); d[o + 2] = Math.round(c.b * 255); d[o + 3] = 255;
  })));
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  t.needsUpdate = true;
  return (TEX = t);
}

export function driftOnWater({ x0, x1, z0, z1, y, flow = [0, 0], n = 200, seed = 1, ellipse = null, size = 0.085 }) {
  let s = (seed * 2654435761) >>> 0 || 1;
  const r = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setIndex([0, 2, 1, 0, 3, 2]);
  const a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    // sprite: mostly petals (0, 1), some willow and zelkova leaves (2, 3)
    const k = r() < 0.72 ? (r() < 0.5 ? 0 : 1) : r() < 0.5 ? 2 : 3;
    a.set([x0 + r() * (x1 - x0), z0 + r() * (z1 - z0), r() * 100, k + r() * 0.9], i * 4);
  }
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4));
  g.instanceCount = n;
  g.boundingBox = new THREE.Box3(new THREE.Vector3(x0, -0.1, z0), new THREE.Vector3(x1, 0.1, z1)); // (local: the mesh sits at y)
  g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  const m = new THREE.MeshLambertMaterial({ map: spriteTexture(), alphaTest: 0.5, side: THREE.DoubleSide });
  m.name = 'nature-drift';
  const u = {
    uTime: NATURE.uTime, uBloom: NATURE.uPetal, uLitter: NATURE.uLitter, uDf: { value: new THREE.Vector2(flow[0], flow[1]) },
    uDb: { value: new THREE.Vector4(x0, z0, x1, z1) }, uDe: { value: new THREE.Vector4(...(ellipse ?? [0, 0, 0, 0])) }, uDs: { value: size },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 iA;
        uniform float uTime, uBloom, uLitter, uDs;
        uniform vec2 uDf;
        uniform vec4 uDb, uDe;`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vMapUv = vec2((floor(iA.w) + vMapUv.x) / 4.0, vMapUv.y);`)
      .replace('#include <begin_vertex>', `
        float dk = floor(iA.w), dr = fract(iA.w);
        // petals in the bloom (and just after), leaves more in autumn, a few always
        float dOn = dk < 1.5 ? step(dr, uBloom * 1.1) : step(dr, 0.18 + uLitter * 0.7);
        float dt = uTime + iA.z;
        vec2 dp;
        if (uDe.z > 0.0) {
          // a still pond: slow circles inside its outline
          float da = iA.x * 6.2831 + dt * 0.02 * (fract(iA.z) < 0.5 ? 1.0 : -1.0), dd = 0.25 + 0.6 * fract(iA.y * 0.37 + 0.11);
          dp = uDe.xy + vec2(cos(da) * uDe.z, sin(da) * uDe.w) * dd + vec2(sin(dt * 0.13), cos(dt * 0.11)) * 0.08;
        } else {
          // carried by the current, wrapping round the stretch; a slow sideways wander
          vec2 span = uDb.zw - uDb.xy;
          dp = iA.xy + uDf * dt;
          dp = uDb.xy + mod(dp - uDb.xy, span);
          dp.x += sin(dt * 0.21 + iA.z) * 0.25;
          dp.x = clamp(dp.x, uDb.x, uDb.z);
        }
        float dSp = iA.z * 1.7 + dt * 0.15 * (fract(iA.z * 3.1) - 0.5);
        vec3 transformed = position * uDs * dOn;
        transformed.xz = mat2(cos(dSp), -sin(dSp), sin(dSp), cos(dSp)) * transformed.xz;
        transformed.xz += dp;
        transformed.y += 0.004 + 0.003 * sin(dt * 1.3);`);
  };
  m.customProgramCacheKey = () => 'nature-drift';
  const mesh = new THREE.Mesh(g, m);
  mesh.position.y = y;
  mesh.updateMatrix(); mesh.matrixAutoUpdate = false;
  mesh.receiveShadow = true;
  mesh.name = 'nature-drift';
  mesh.userData.noRim = true;
  return mesh;
}
