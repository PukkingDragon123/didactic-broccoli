// Water for the nature kit (ported from Hoot Hollow's pond shader, src/world/terrain.ts there): pixel-snapped to a
// world grid (24 px/m: chunky, crisp pixel art at any distance, never a soft blur), wave bands from crossing wave
// trains and a drifting noise carried along the flow, the current drawn out in long streaks, ripple crests in broken
// patches, ripple lines running along the shore, a stepped depth tint (aDepth 0 at the shore: clear and brown over the
// stones; 1: dark green down the middle), a foam line lapping at the shore, and single-texel sun glints on the crests.
// At q >= medium the real riverside is mirrored in it (src/nature/mirror.js: a low-res pixel mirror pass, shifted by
// the ripples); below that, the sky's own colours with the banks darkening it near the edges. Lit like everything else
// (a patched MeshStandardMaterial: sun, shadows, fog), so it goes gold at dusk and dark blue at night by itself.
//
//   natureWater({ flow: [x, z] m/s, shallow, deep, foam, px, waves, current, reach }) -> material (mesh: aDepth)
//   wetBank(material, y, band)  the revetment darkening toward the waterline (world-space, ragged, lapping)
//   naturePuddle(material)   the same sky in a rain puddle (alpha-cut decal), with rain rings while it rains
import * as THREE from 'three';
import { NATURE } from './env.js';
import { mirrorFor } from './mirror.js';

const GLSL = /* glsl */ `
float wHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float wNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y); }
float wB2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float wBayer(vec2 p) { return wB2(0.5 * p) * 0.25 + wB2(p); }
float wIgn(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;

export function natureWater({ flow = [0, 0], shallow = '#6a7a5c', deep = '#244a46', foam = '#d6e0d8', px = 24, waves = 1, current = 0, reach = 45 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0, envMapIntensity: 0.2 });
  m.name = 'nature-water';
  const mir = mirrorFor(m, { reach });
  const u = {
    uTime: NATURE.uTime, uSkyUp: NATURE.uSkyUp, uSkyHor: NATURE.uSkyHor, uNight: NATURE.uNight, uSunDir: NATURE.uSunDir, uSunCol: NATURE.uSunCol, uWet: NATURE.uWet,
    uFlow: { value: new THREE.Vector2(flow[0], flow[1]) }, uShallow: { value: new THREE.Color(shallow) }, uDeepC: { value: new THREE.Color(deep) },
    uFoam: { value: new THREE.Color(foam) }, uPx: { value: px }, uWaves: { value: waves }, uCurrent: { value: current },
    ...mir.uniforms,
  };
  m.userData.water = u; m.userData.mirrorRT = mir.target;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aDepth;\nuniform mat4 uReflMat;\nvarying float vWd;\nvarying vec3 vWw;\nvarying vec4 vWr;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWd = aDepth;\nvWw = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWr = uReflMat * vec4(vWw, 1.0);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vWd; varying vec3 vWw; varying vec4 vWr;
        uniform float uTime, uNight, uPx, uWaves, uWet, uCurrent, uReflOn;
        uniform vec2 uFlow;
        uniform sampler2D uRefl;
        uniform vec3 uShallow, uDeepC, uFoam, uSkyUp, uSkyHor, uSunDir, uSunCol;
        ${GLSL}`)
      .replace('#include <map_fragment>', `
        // the texel grid coarsens by powers of two with distance, so a water texel is never finer than the screen's
        // pixels (no moire stripes far off), and the dither mixes an ordered and a scattered pattern (no regular grid)
        vec2 wFw = fwidth(vWw.xz);
        float wLod = exp2(clamp(ceil(log2(max(max(wFw.x, wFw.y) * uPx * 1.25, 1.0))), 0.0, 4.0));
        float wPx = uPx / wLod;
        vec2 wTx = floor(vWw.xz * wPx);
        vec2 wq = (wTx + 0.5) / wPx;
        float wD = (wIgn(wTx) - 0.5) * 0.5 + (wHash(wTx * 0.37 + wLod) - 0.5) * 0.4;
        vec2 wf = wq - uFlow * uTime;
        float wFl = length(uFlow);
        vec2 wDir = wFl > 0.001 ? uFlow / wFl : vec2(0.0, 1.0);
        float wAl = dot(wf, wDir), wAc = dot(wf, vec2(-wDir.y, wDir.x));
        // wave bands: two trains crossing and a drifting noise, carried along the flow
        float wn = sin(wf.x * 2.2 + uTime * 0.7 * uWaves) * sin(wf.y * 3.0 - uTime * 0.5 * uWaves) * 0.55
          + 0.35 * sin((wf.x + wf.y) * 4.4 + uTime * 1.1 * uWaves) + (wNoise(wf * 1.2) - 0.5) * 0.9;
        float wBand = floor((wn * 0.3 + 0.5) * 4.0 + wD * 0.6) / 4.0;
        // depth: stepped, clear and brown over the stones at the edge, dark green-black down the middle
        float wDp = floor(clamp(vWd, 0.0, 1.0) * 5.0 + wD * 0.9 + 0.5) / 5.0;
        vec3 wc = mix(uShallow, uDeepC, wDp * wDp * (3.0 - 2.0 * wDp)) * (0.9 + wBand * 0.16);
        // the current: long streaks drawn out along the flow and carried by it (only in running water)
        float wSt = step(0.66, wNoise(vec2(wAc * 2.4, wAl * 0.32)) + wD * 0.14) * uCurrent * clamp(vWd * 4.0, 0.0, 1.0);
        wc = mix(wc, wc * 1.2 + 0.012, wSt);
        // ripple crests in broken patches
        float wCr = step(0.9, fract(dot(wf, vec2(0.45, 1.7)) * 1.1 + wNoise(wf * vec2(1.8, 0.7)) * 1.8))
          * step(0.52, wNoise(wf * 0.6 + vec2(uTime * 0.05, 3.0)) + wD * 0.1);
        wc = mix(wc, wc * 1.25 + 0.02, wCr * 0.4 * clamp(vWd * 3.0, 0.0, 1.0));
        // ripple lines running along the shore and out from it
        float wSh = clamp(1.0 - vWd * 5.0, 0.0, 1.0);
        float wRl = step(0.84, fract(vWd * 16.0 - uTime * 0.5 + wNoise(wq * 1.3) * 0.8)) * wSh * step(0.06, vWd);
        wc = mix(wc, wc * 1.3 + 0.03, wRl * 0.55);
        // rain: rings opening on the surface
        if (uWet > 0.01) { vec2 rc = floor(wq * 3.0); float rt = fract(uTime * 0.8 + wHash(rc) * 7.0); float rr = length(fract(wq * 3.0) - 0.5 - (wHash(rc + 3.1) - 0.5) * 0.4);
          wc = mix(wc, wc * 1.35, step(abs(rr - rt * 0.45), 0.025) * (1.0 - rt) * uWet); }
        // foam lapping at the shore
        float wFm = step(vWd, 0.03 + 0.025 * sin(uTime * 1.3 + wq.x * 2.7 + wq.y * 1.9) + wD * 0.02);
        wc = mix(wc, uFoam, wFm * 0.55);
        diffuseColor.rgb = wc;
      `)
      .replace('#include <opaque_fragment>', `
        {
          vec3 wV = normalize(vWw - cameraPosition);
          float wCv = clamp(-wV.y, 0.0, 1.0);
          // the body: water lets little light back (most of what you see is the mirror), darkest down the middle
          outgoingLight *= mix(0.85, 0.5, wDp);
          float wFr = 0.08 + 0.7 * pow(1.0 - wCv, 2.8) + wBand * 0.06;
          wFr = floor(wFr * 7.0 + wD + 0.5) / 7.0;
          vec3 wSky = mix(uSkyHor, uSkyUp, clamp(wCv * 2.2, 0.0, 1.0)) * (0.85 - 0.4 * uNight);
          if (uReflOn > 0.5) {
            // the real riverside mirrored (a low-res pixel mirror pass), its texels shifted by the ripples
            // (broken up more on the current's streaks and the crests: the mirror shivers where the water moves)
            vec2 wRu = vWr.xy / vWr.w + vec2((wBand - 0.5) * 0.014 + (wSt + wCr) * 0.008, (wn * 0.5) * 0.007);
            vec4 wRc = texture2D(uRefl, wRu);
            // posterised with the water's dither in a perceptual ramp (pixel art, never a smooth mirror; no crushed
            // darks), the sky where the mirror is empty
            vec3 wRs = floor(sqrt(max(wRc.rgb, 0.0)) * 18.0 + wD * 0.8 + 0.5) / 18.0;
            wSky = mix(wSky, wRs * wRs, step(0.02, wRc.a));
          } else {
            float wBank = floor(clamp(1.0 - vWd * 2.2, 0.0, 1.0) * 3.0 + wD + 0.5) / 3.0; // (the banks mirrored dark)
            wSky = mix(wSky, wSky * vec3(0.32, 0.38, 0.3), wBank * 0.85);
          }
          outgoingLight = mix(outgoingLight, wSky, wFr * (1.0 - wFm * 0.6) * (1.0 - wRl * 0.3));
          // sun glints: single texels flashing on the crests and streaks on the sun's side
          vec3 wR = reflect(wV, vec3(0.0, 1.0, 0.0));
          float wSa = pow(max(dot(wR, uSunDir), 0.0), 10.0);
          float wSp = step(0.985 - wSa * 0.08, wHash(wTx * 0.731 + floor(uTime * 3.0) * 7.13)) * step(0.04, wSa) * max(max(wCr, wSt), step(0.6, wSa));
          outgoingLight += wSp * uSunCol * (0.5 + 1.4 * wSa) * (1.0 + 1.5 * uNight);
          // after dark the sun light is the moon (src/game/Lighting.js): its path on the water, stepped and dithered (no
          // smooth gradient), broken up by the ripples, with the glints above on its crests
          float wMs = floor(pow(wSa, 3.0) * 4.0 * (0.7 + 0.6 * max(wCr, wSt)) + wD * 1.2) / 4.0;
          outgoingLight += clamp(wMs, 0.0, 1.0) * uSunCol * 1.6 * uNight;
        }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'nature-water4';
  return m;
}

/** The revetment's wet band: the stones darken and green toward the waterline with a ragged, dithered edge that
 *  rises and falls a little as the water laps (world-space; only below y + band, so the lane's walls are untouched). */
export function wetBank(m, y, band = 0.5) {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => {
    base?.call(m, sh, r);
    Object.assign(sh.uniforms, { uTime: NATURE.uTime, uWbY: { value: y }, uWbB: { value: band } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWbW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWbW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWbW; uniform float uTime, uWbY, uWbB;
        ${GLSL}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        if (vWbW.y < uWbY + uWbB) {
          vec2 wbT = floor(vec2(vWbW.x + vWbW.z, vWbW.y) * 64.0);
          float wbD = wBayer(wbT) - 0.5;
          float wbL = uWbY + 0.06 + 0.035 * sin(uTime * 1.1 + vWbW.z * 0.9) + (wNoise(vec2(vWbW.z * 3.0, 0.0)) - 0.5) * 0.08;
          float wbK = clamp(1.0 - (vWbW.y - wbL) / uWbB, 0.0, 1.0);
          float wbS = floor(wbK * 3.0 + wbD * 0.9 + 0.5) / 3.0;
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.68, 0.6), wbS);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.8, 0.95, 0.75), step(vWbW.y, wbL) * 0.6);
        }`);
  };
  m.customProgramCacheKey = () => (key ? key.call(m) : '') + '|nature-wetbank';
  m.needsUpdate = true;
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
      // a rain puddle: there while the ground is wet (rain, and a while after), dried up on a dry day (sunlit, a puddle
      // with nothing in it to mirror read as a flat blob on the road)
      .replace('#include <alphatest_fragment>', 'diffuseColor.a *= step(0.08, uWet);\n#include <alphatest_fragment>')
      .replace('#include <opaque_fragment>', `
        {
          vec2 pTx = floor(vPwW.xz * 64.0);
          vec3 pV = normalize(vPwW - cameraPosition);
          float pCv = clamp(-pV.y, 0.0, 1.0);
          // stepped by view angle, no ordered dither: on a flat puddle the 64 px/m Bayer grid read as a checkerboard.
          // Water's Fresnel: looked down into from eye height it shows the dark wet ground under it (a sunlit water body
          // read as a flat pale-blue blob), the sky only toward grazing angles, more while it rains
          float pFr = floor(min(1.0, 0.03 + 0.75 * pow(1.0 - pCv, 4.0) + 0.2 * uWet) * 5.0 + 0.5) / 5.0;
          vec3 pSky = mix(uSkyHor, uSkyUp, clamp(pCv * 2.2, 0.0, 1.0)) * (1.0 - 0.5 * uNight);
          // only the water in the decal (blue-ish texels) mirrors; the damp rim stays matt
          float pW = step(diffuseColor.r, diffuseColor.b + 0.02);
          vec2 pq = (pTx + 0.5) / 64.0; vec2 rc = floor(pq * 4.0); float rt = fract(uTime * 0.9 + wHash(rc) * 5.0);
          float rr = length(fract(pq * 4.0) - 0.5);
          pSky *= 1.0 + step(abs(rr - rt * 0.45), 0.02) * (1.0 - rt) * uWet * 0.6;
          outgoingLight = mix(outgoingLight * mix(1.0, 0.5, pW), pSky, pFr * pW);
        }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => (key ? key.call(m) : '') + '|nature-puddle';
  m.needsUpdate = true;
  return m;
}
