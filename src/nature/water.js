// Water for the nature kit (ported from Hoot Hollow's pond shader, src/world/terrain.ts there): pixel-snapped to a
// world grid (64 px/m, so it reads as crisp pixel art at any distance, never a soft blur), wave bands from crossing
// wave trains and a drifting noise carried along the flow, ripple crests in light streaks, a stepped depth tint (aDepth
// 0 at the shore: clear and brown over the stones; 1: deep green), a foam line lapping at the shore, the real sky
// mirrored at glancing angles (the dome's colours, src/nature/env.js) with the banks and their trees darkening it near
// the edges, and single-pixel sun glints where the sun would be reflected. Lit like everything else (a patched
// MeshStandardMaterial: sun, shadows, fog), so it goes gold at dusk and dark blue at night by itself.
//
//   natureWater({ flow: [x, z] m/s, shallow, deep, foam, px, waves }) -> material (the mesh needs an aDepth attribute)
//   naturePuddle(material)   the same sky in a rain puddle (alpha-cut decal), with rain rings while it rains
import * as THREE from 'three';
import { NATURE } from './env.js';

const GLSL = /* glsl */ `
float wHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float wNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y); }
float wB2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float wBayer(vec2 p) { return wB2(0.5 * p) * 0.25 + wB2(p); }
`;

export function natureWater({ flow = [0, 0], shallow = '#6a7a5c', deep = '#244a46', foam = '#d6e0d8', px = 64, waves = 1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0, envMapIntensity: 0.2 });
  m.name = 'nature-water';
  const u = {
    uTime: NATURE.uTime, uSkyUp: NATURE.uSkyUp, uSkyHor: NATURE.uSkyHor, uNight: NATURE.uNight, uSunDir: NATURE.uSunDir, uSunCol: NATURE.uSunCol, uWet: NATURE.uWet,
    uFlow: { value: new THREE.Vector2(flow[0], flow[1]) }, uShallow: { value: new THREE.Color(shallow) }, uDeepC: { value: new THREE.Color(deep) },
    uFoam: { value: new THREE.Color(foam) }, uPx: { value: px }, uWaves: { value: waves },
  };
  m.userData.water = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aDepth;\nvarying float vWd;\nvarying vec3 vWw;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWd = aDepth;\nvWw = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vWd; varying vec3 vWw;
        uniform float uTime, uNight, uPx, uWaves, uWet;
        uniform vec2 uFlow;
        uniform vec3 uShallow, uDeepC, uFoam, uSkyUp, uSkyHor, uSunDir, uSunCol;
        ${GLSL}`)
      .replace('#include <map_fragment>', `
        vec2 wTx = floor(vWw.xz * uPx);
        vec2 wq = (wTx + 0.5) / uPx;
        float wD = wBayer(wTx) - 0.5;
        vec2 wf = wq - uFlow * uTime;
        // wave bands: two trains crossing and a drifting noise, carried along the flow
        float wn = sin(wf.x * 3.1 + uTime * 0.7 * uWaves) * sin(wf.y * 4.3 - uTime * 0.5 * uWaves) * 0.6
          + 0.4 * sin((wf.x + wf.y) * 6.0 + uTime * 1.1 * uWaves) + (wNoise(wf * 1.6) - 0.5) * 0.9;
        float wBand = floor((wn * 0.3 + 0.5) * 4.0 + wD * 0.6) / 4.0;
        float wDp = floor(clamp(vWd, 0.0, 1.0) * 4.0 + wD + 0.5) / 4.0;
        vec3 wc = mix(uShallow, uDeepC, wDp) * (0.91 + wBand * 0.14);
        // ripple crests: short light streaks across the flow
        float wCr = step(0.9, fract(dot(wf, vec2(0.45, 1.7)) * 1.4 + wNoise(wf * vec2(2.2, 0.8)) * 1.8))
          * step(0.52, wNoise(wf * 0.7 + vec2(uTime * 0.05, 3.0)) + wD * 0.1); // (in broken patches, never a regular grid)
        wc = mix(wc, wc * 1.25 + 0.02, wCr * 0.4 * clamp(vWd * 3.0, 0.0, 1.0));
        // rain: rings opening on the surface
        if (uWet > 0.01) { vec2 rc = floor(wq * 3.0); float rt = fract(uTime * 0.8 + wHash(rc) * 7.0); float rr = length(fract(wq * 3.0) - 0.5 - (wHash(rc + 3.1) - 0.5) * 0.4);
          wc = mix(wc, wc * 1.35, step(abs(rr - rt * 0.45), 0.025) * (1.0 - rt) * uWet); }
        // foam lapping at the shore
        float wFm = step(vWd, 0.035 + 0.03 * sin(uTime * 1.3 + wq.x * 2.7 + wq.y * 1.9) + wD * 0.02);
        wc = mix(wc, uFoam, wFm * 0.55);
        diffuseColor.rgb = wc;
      `)
      .replace('#include <opaque_fragment>', `
        {
          vec3 wV = normalize(vWw - cameraPosition);
          float wCv = clamp(-wV.y, 0.0, 1.0);
          float wFr = 0.06 + 0.62 * pow(1.0 - wCv, 3.0) + wBand * 0.06;
          wFr = floor(wFr * 6.0 + wD + 0.5) / 6.0;
          vec3 wSky = mix(uSkyHor, uSkyUp, clamp(wCv * 2.2, 0.0, 1.0));
          float wBank = floor(clamp(1.0 - vWd * 2.2, 0.0, 1.0) * 3.0 + wD + 0.5) / 3.0; // the banks mirrored dark
          wSky = mix(wSky, wSky * vec3(0.32, 0.38, 0.3), wBank * 0.85);
          outgoingLight = mix(outgoingLight, wSky * (1.0 - 0.45 * uNight), wFr * (1.0 - wFm * 0.6));
          // sun glints: single texels where the sun would be mirrored
          vec3 wR = reflect(wV, vec3(0.0, 1.0, 0.0));
          float wSa = pow(max(dot(wR, uSunDir), 0.0), 40.0);
          float wSp = step(0.996 - wSa * 0.03, wHash(wTx * 0.731 + floor(uTime * 2.5) * 7.13)) * step(0.08, wSa) * max(wCr, step(0.5, wSa));
          outgoingLight += wSp * uSunCol * (0.35 + 1.1 * wSa) * (1.0 - uNight);
        }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'nature-water';
  return m;
}

/** Rain puddles (an alpha-cut decal material with a map): the sky mirrored in them (stepped Fresnel, pixel-snapped),
 *  and rain rings while it rains. */
export function naturePuddle(m) {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => {
    base?.call(m, sh, r);
    Object.assign(sh.uniforms, { uTime: NATURE.uTime, uSkyUp: NATURE.uSkyUp, uSkyHor: NATURE.uSkyHor, uNight: NATURE.uNight, uWet: NATURE.uWet });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPwW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvPwW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vPwW; uniform float uTime, uNight, uWet; uniform vec3 uSkyUp, uSkyHor;
        ${GLSL}`)
      .replace('#include <opaque_fragment>', `
        {
          vec2 pTx = floor(vPwW.xz * 64.0);
          float pD = wBayer(pTx) - 0.5;
          vec3 pV = normalize(vPwW - cameraPosition);
          float pCv = clamp(-pV.y, 0.0, 1.0);
          float pFr = floor((0.12 + 0.6 * pow(1.0 - pCv, 3.0)) * 5.0 + pD + 0.5) / 5.0;
          vec3 pSky = mix(uSkyHor, uSkyUp, clamp(pCv * 2.2, 0.0, 1.0)) * (1.0 - 0.5 * uNight);
          // only the water in the decal (blue-ish texels) mirrors; the damp rim stays matt
          float pW = step(diffuseColor.r, diffuseColor.b + 0.02);
          vec2 pq = (pTx + 0.5) / 64.0; vec2 rc = floor(pq * 4.0); float rt = fract(uTime * 0.9 + wHash(rc) * 5.0);
          float rr = length(fract(pq * 4.0) - 0.5);
          pSky *= 1.0 + step(abs(rr - rt * 0.45), 0.02) * (1.0 - rt) * uWet * 0.6;
          outgoingLight = mix(outgoingLight, pSky, pFr * pW);
        }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => (key ? key.call(m) : '') + '|nature-puddle';
  m.needsUpdate = true;
  return m;
}
