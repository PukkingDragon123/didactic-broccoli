// The sky as image-based light: the time of day's sky (src/sim/sky.js skyLook colours: zenith to horizon, the glow
// toward the sun, the sun's own halo) over a ground lit by it, rendered into a cube and prefiltered (PMREM). Outdoors it
// is the scene environment (src/game/Lighting.js), so every standard material gets the sky's ambient and its
// reflections: glass and chrome mirror the real sky, wet or waxed things pick up its light, paint and tiles get a
// plausible sheen, and all of it follows dawn, noon, dusk and night. Indoors the baked room probe takes over.
// Cheap: a trivial scene (a gradient sphere and a ground disc) and one prefilter, redone only when the look has moved
// on (the sun a degree further, night falling) and at most every couple of seconds.
//   const env = new SkyEnv(renderer)   env.update(look, sunDir, { force })   env.texture (null until the first update)
import * as THREE from 'three';

// (the same cube size as the garage probe, src/game/Game.js bakeEnvironment: switching between the two never changes the
// PMREM layout, so no lit material recompiles at a doorway)
const SIZE = 256;
const MIN_GAP = 2; // s of real time between two re-renders (unless forced)

const SkyShader = {
  uniforms: {
    uZen: { value: new THREE.Color() }, uUp: { value: new THREE.Color() }, uMid: { value: new THREE.Color() },
    uHor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() },
    uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunK: { value: 1 }, uGround: { value: new THREE.Color() }, uK: { value: 1 }, uDusk: { value: 0 },
  },
  vertexShader: /* glsl */`varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform vec3 uZen, uUp, uMid, uHor, uGlow, uSunCol, uSun, uGround; uniform float uSunK, uK, uDusk;
    varying vec3 vD;
    void main() {
      vec3 d = normalize(vD);
      float h = d.y;
      // (at dusk the warm horizon band widens and the low sky pales toward it: the golden hour's warm fill)
      vec3 col = mix(uHor, uMid, smoothstep(0.0, 0.14 + 0.3 * uDusk, h));
      col = mix(col, uUp, smoothstep(0.12, 0.4, h));
      col = mix(col, uZen, smoothstep(0.35, 0.95, h));
      col = mix(col, uHor, uDusk * 0.3 * (1.0 - smoothstep(0.1, 0.7, h)));
      col = mix(col, uGlow * 0.8, uDusk * 0.12);
      float hl = max(length(d.xz), 1e-4);
      float sunK = max(0.0, dot(d.xz / hl, normalize(uSun.xz + vec2(1e-5))));
      col = mix(col, uGlow, pow(sunK, 4.0) * (1.0 - smoothstep(0.0, 0.3, h)) * 0.9);
      float sd = max(0.0, dot(d, uSun));
      col += uSunCol * (pow(sd, 24.0) * 0.5 + pow(sd, 300.0) * 3.0) * uSunK;
      // below the horizon: the ground and the street's walls, lit by the sun and the sky (a soft step at the horizon)
      col = mix(col, uGround, smoothstep(0.02, -0.06, h));
      // (the painted sky is bluer than the light a real sky sheds: a little less saturated as light, so shade under it
      // reads cool, not dyed blue)
      col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, 0.72 + 0.2 * uDusk);
      gl_FragColor = vec4(col * uK, 1.0);
    }`,
};

const _c = new THREE.Color();

export class SkyEnv {
  constructor(renderer) {
    this.gl = renderer;
    this.texture = null;
    this.scene = null;
    this.last = { alt: NaN, night: NaN, t: -1e9 };
  }

  build() {
    this.scene = new THREE.Scene();
    this.mat = new THREE.ShaderMaterial({ ...SkyShader, uniforms: THREE.UniformsUtils.clone(SkyShader.uniforms), side: THREE.BackSide, depthTest: false, depthWrite: false, toneMapped: false });
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), this.mat));
    this.cubeRT = new THREE.WebGLCubeRenderTarget(SIZE, { type: THREE.HalfFloatType, generateMipmaps: false });
    this.cam = new THREE.CubeCamera(0.1, 100, this.cubeRT);
    this.pmrem = new THREE.PMREMGenerator(this.gl);
  }

  /**
   * Re-render the sky light for a look (skyLook output) and the sun direction, if it has moved on enough.
   * sunK: how much the sun's disc and halo show (0 at night). Returns true when it re-rendered.
   */
  update(L, sunDir, { force = false, sunK = 1, dusk = 0, now = performance.now() / 1000 } = {}) {
    if (!L) return false;
    const alt = Math.asin(THREE.MathUtils.clamp(sunDir.y, -1, 1)) * 180 / Math.PI;
    const S = this.last;
    const moved = !(Math.abs(alt - S.alt) < 0.6) || !(Math.abs(L.night - S.night) < 0.04);
    if (!force && (!moved || now - S.t < MIN_GAP)) return false;
    if (!this.scene) this.build();
    const u = this.mat.uniforms;
    u.uZen.value.copy(L.zen); u.uUp.value.copy(L.up); u.uMid.value.copy(L.mid); u.uHor.value.copy(L.hor); u.uGlow.value.copy(L.glow);
    u.uSun.value.copy(sunDir);
    u.uSunCol.value.copy(L.sun);
    u.uSunK.value = sunK;
    // the ground: the hemisphere's ground colour (already the time of day's), lit by the sun when it is up
    u.uGround.value.copy(L.hg).multiplyScalar(0.35 + 0.45 * sunK).lerp(_c.copy(L.fog).multiplyScalar(0.3), 0.25);
    // (at dusk: the sunlit facades and roofs bounce the low sun's glow back down)
    u.uGround.value.lerp(_c.copy(L.glow).multiplyScalar(0.5), 0.45 * dusk);
    u.uDusk.value = dusk;
    const r = this.gl, prevRT = r.getRenderTarget(), prevXR = r.xr.enabled;
    r.xr.enabled = false;
    if (this.cam.coordinateSystem !== r.coordinateSystem) { this.cam.coordinateSystem = r.coordinateSystem; this.cam.updateCoordinateSystem(); }
    try {
      this.cam.update(r, this.scene);
      this.envRT = this.pmrem.fromCubemap(this.cubeRT.texture, this.envRT || null);
      this.texture = this.envRT.texture;
    } finally {
      r.xr.enabled = prevXR;
      r.setRenderTarget(prevRT);
    }
    S.alt = alt; S.night = L.night; S.t = now;
    return true;
  }

  dispose() {
    this.cubeRT?.dispose(); this.envRT?.dispose(); this.pmrem?.dispose(); this.mat?.dispose();
    this.texture = null;
  }
}
