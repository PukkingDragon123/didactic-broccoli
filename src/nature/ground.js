// Ground blending for the nature kit (ported from Hoot Hollow's terrain ground, src/world/terrain.ts there): a patch
// for any lit ground material that lays lawn, fallen leaves, moss and bare earth over its own map, following a mask
// painted in world space. The lawn is the moss scan worn as close-cropped grass and clover (Hoot Hollow's look), read
// twice at different scales and angles and picked texel by texel by a coarse noise, so it never shows a repeat; drier
// and lusher patches are stepped in. Every edge is decided per world texel (64 px/m) with an ordered dither, so the
// borders are crisp pixel steps, never a soft blend. Rain (NATURE.uWet) darkens it all.
//
//   groundMask({ x0, z0, x1, z1, ppm, paint(x, z) -> [lawn, litter, moss, earth] })  -> mask { tex, at(x, z), rect }
//   natureGround(material, mask | null, o)  patch a MeshStandardMaterial (mask null: lawn everywhere); o: { lawn: tint
//                                           [r,g,b], litter: 0..1 under-tree leaf colour, key }
import * as THREE from 'three';
import { tex } from './bushed/textures.js';
import { NATURE } from './env.js';

const NOISE = /* glsl */ `
float ngHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ngNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(ngHash(i), ngHash(i + vec2(1.0, 0.0)), f.x), mix(ngHash(i + vec2(0.0, 1.0)), ngHash(i + vec2(1.0, 1.0)), f.x), f.y); }
float ngB2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float ngBayer(vec2 p) { return ngB2(0.5 * p) * 0.25 + ngB2(p); }
float ngLum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
`;

// ------------------------------------------------------------------ masks
/** A world-space mask: rect x0..x1, z0..z1 at ppm texels a metre; paint(x, z) -> [lawn, litter, moss, earth] 0..1. */
export function groundMask({ x0, z0, x1, z1, ppm = 8, paint }) {
  const w = Math.max(2, Math.round((x1 - x0) * ppm)), h = Math.max(2, Math.round((z1 - z0) * ppm));
  const d = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = x0 + (i + 0.5) / ppm, z = z0 + (j + 0.5) / ppm;
    const v = paint(x, z), k = (j * w + i) * 4;
    for (let c = 0; c < 4; c++) d[k + c] = Math.round(Math.max(0, Math.min(1, v[c] ?? 0)) * 255);
  }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return { tex: t, rect: new THREE.Vector4(x0, z0, x1, z1), at: (x, z) => paint(x, z) };
}

/** Smooth value noise in JS (same family as the shader's), for painting masks with ragged edges. */
export function noise2(x, z) {
  const h = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = h(xi, zi), b = h(xi + 1, zi), c = h(xi, zi + 1), e = h(xi + 1, zi + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + e) * sx * sz;
}

// ------------------------------------------------------------------ the material patch
const EMPTY = (() => { const t = new THREE.DataTexture(new Uint8Array([255, 0, 0, 0]), 1, 1); t.needsUpdate = true; return t; })();
let TEX = null;
function textures() {
  if (TEX) return TEX;
  TEX = { moss: tex('moss', { repeat: true }), floor: tex('forest_floor', { repeat: true }), earth: tex('earth', { repeat: true }) };
  return TEX;
}

export function natureGround(m, mask = null, o = {}) {
  const T = textures();
  const lawn = new THREE.Color(...(o.lawn ?? [1.02, 1.16, 0.74]));
  const u = {
    uNgMask: { value: mask?.tex ?? EMPTY }, uNgRect: { value: mask?.rect ?? new THREE.Vector4(-1e5, -1e5, 1e5, 1e5) },
    uNgMoss: { value: T.moss }, uNgFloor: { value: T.floor }, uNgEarth: { value: T.earth },
    uNgLawn: { value: lawn }, uNgWet: NATURE.uWet, uNgTint: NATURE.uGTint,
  };
  m.userData.natureGround = u;
  const base = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => {
    base?.call(m, sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vNgW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvNgW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vNgW;
        uniform sampler2D uNgMask, uNgMoss, uNgFloor, uNgEarth;
        uniform vec4 uNgRect; uniform vec3 uNgLawn, uNgTint; uniform float uNgWet;
        ${NOISE}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec2 wp = vNgW.xz;
          float dth = ngBayer(floor(wp * 64.0)) - 0.5;
          vec2 mu = (wp - uNgRect.xy) / (uNgRect.zw - uNgRect.xy);
          vec4 mk = (mu.x < 0.0 || mu.y < 0.0 || mu.x > 1.0 || mu.y > 1.0) ? vec4(0.0) : texture2D(uNgMask, mu);
          if (mk.r + mk.g + mk.b + mk.a > 0.004) {
            vec3 c = diffuseColor.rgb;
            // the lawn: two readings of the moss scan turned against each other, chosen texel by texel by a noise
            vec3 gA = texture2D(uNgMoss, wp / 2.6).rgb;
            vec3 gB = texture2D(uNgMoss, mat2(0.8, -0.6, 0.6, 0.8) * wp / 3.3 + vec2(0.37, 0.71)).rgb;
            vec3 g = (ngNoise(wp * 0.55 + 3.1) + dth * 0.12 < 0.5 ? gA : gB) * uNgLawn * uNgTint;
            float dry = floor(clamp((ngNoise(wp * 0.17 + 41.0) - 0.45) * 3.0, 0.0, 1.0) * 3.0 + dth * 0.9 + 0.5) / 3.0;
            g = mix(g, g * vec3(1.16, 1.04, 0.72), dry * 0.45);
            float lush = floor(clamp((ngNoise(wp * 0.8 + 5.0) - 0.55) * 4.0, 0.0, 1.0) * 2.0 + dth * 0.9 + 0.5) / 2.0;
            g *= 1.0 - 0.16 * lush;
            vec3 m2 = texture2D(uNgMoss, wp / 4.3 + 0.37).rgb;
            vec3 lit = texture2D(uNgFloor, wp / 2.4).rgb * vec3(1.05, 0.98, 0.9);
            vec3 e = texture2D(uNgEarth, wp / 2.0).rgb * vec3(0.92, 0.88, 0.82);
            vec3 ms = m2 * vec3(0.92, 1.28, 1.02);
            // hard, dithered edges (the brighter texture wins where the weights are close)
            c = mix(c, e, step(0.5, mk.a + dth * 0.4));
            c = mix(c, g, step(0.5, mk.r + (ngLum(g) - ngLum(c)) * 0.3 + dth * 0.45));
            c = mix(c, lit, step(0.5, mk.g + (ngLum(lit) - ngLum(c)) * 0.3 + dth * 0.45));
            c = mix(c, ms, step(0.5, mk.b + dth * 0.45));
            diffuseColor.rgb = c;
          }
          diffuseColor.rgb *= 1.0 - uNgWet * 0.22;
        }`);
  };
  m.customProgramCacheKey = () => (key ? key.call(m) : '') + '|nature-ground';
  m.needsUpdate = true;
  return m;
}
