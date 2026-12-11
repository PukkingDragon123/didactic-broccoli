// Pixel bloom (owner rule: no soft round glow blobs). Replaces the mip-chain gaussian bloom: only real highlights (lamp
// bulbs, lit tubes, a sun glint) get a tight, stepped halo, made the pixel-art way:
//   1. bright pass at a quarter of the resolution, each low-res texel the brightest of its block (a max, not a blur),
//      capped a little over the threshold so a glint can't swamp it
//   2. a small cross kernel at that size: the texel itself, its four neighbours at about half, the corners less
//   3. the grade (src/core/renderer.js) adds it back with nearest-neighbour sampling: hard-edged steps, 4 px a step at
//      1080p, never a smooth gradient
// Runs on the HDR frame before the grade, writes only its own two small targets (the frame passes through untouched).
// The renderer sets .threshold (scene-linear, after exposure) and .exposure every frame; .texture is the result.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VS = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const BrightShader = {
  uniforms: { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 1.6 }, uExposure: { value: 1 } },
  vertexShader: VS,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform vec2 uTexel; uniform float uThreshold, uExposure; varying vec2 vUv;
    vec3 tap(vec2 o) {
      vec3 c = texture2D(tDiffuse, vUv + o * uTexel).rgb * uExposure;
      if (any(isnan(c)) || any(isinf(c))) return vec3(0.0); // (the black-frame guard)
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float k = max(0.0, l - uThreshold);
      // (capped: a sun glint on chrome blooms like a lit sign, no more)
      return c * (min(k, 1.2) / max(l, 1e-4));
    }
    void main() {
      // the brightest of the 4x4 block (four bilinear taps, each the mean of a 2x2)
      vec3 a = tap(vec2(-1.0, -1.0)), b = tap(vec2(1.0, -1.0)), c = tap(vec2(-1.0, 1.0)), d = tap(vec2(1.0, 1.0));
      vec3 m = a;
      float lm = dot(m, vec3(1.0));
      if (dot(b, vec3(1.0)) > lm) { m = b; lm = dot(b, vec3(1.0)); }
      if (dot(c, vec3(1.0)) > lm) { m = c; lm = dot(c, vec3(1.0)); }
      if (dot(d, vec3(1.0)) > lm) { m = d; }
      gl_FragColor = vec4(m, 1.0);
    }`,
};

const CrossShader = {
  uniforms: { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2() } },
  vertexShader: VS,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform vec2 uTexel; varying vec2 vUv;
    vec3 t(float x, float y) { return texture2D(tDiffuse, vUv + vec2(x, y) * uTexel).rgb; }
    void main() {
      vec3 c = t(0.0, 0.0);
      // (stepped: the texel itself, the brightest neighbour at half, the brightest corner at a quarter; a max, so the
      // rings never pile up into a smooth falloff)
      vec3 nb = max(max(t(1.0, 0.0), t(-1.0, 0.0)), max(t(0.0, 1.0), t(0.0, -1.0)));
      vec3 dg = max(max(t(1.0, 1.0), t(-1.0, 1.0)), max(t(1.0, -1.0), t(-1.0, -1.0)));
      gl_FragColor = vec4(max(c, max(nb * 0.5, dg * 0.25)), 1.0);
    }`,
};

export class PixelBloomPass extends Pass {
  constructor(w, h) {
    super();
    this.needsSwap = false;
    this.threshold = 1.6;
    this.exposure = 1;
    const mk = () => {
      const t = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
      t.texture.minFilter = t.texture.magFilter = THREE.NearestFilter;
      t.texture.generateMipmaps = false;
      return t;
    };
    this.rtA = mk(); this.rtB = mk();
    this.bright = new THREE.ShaderMaterial({ ...BrightShader, uniforms: THREE.UniformsUtils.clone(BrightShader.uniforms), depthTest: false, depthWrite: false, toneMapped: false });
    this.cross = new THREE.ShaderMaterial({ ...CrossShader, uniforms: THREE.UniformsUtils.clone(CrossShader.uniforms), depthTest: false, depthWrite: false, toneMapped: false });
    this.quad = new FullScreenQuad(this.bright);
    this.setSize(w, h);
  }

  get texture() { return this.rtB.texture; }

  setSize(w, h) {
    const bw = Math.max(1, Math.ceil(w / 4)), bh = Math.max(1, Math.ceil(h / 4));
    this.rtA.setSize(bw, bh); this.rtB.setSize(bw, bh);
    this.bright.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.cross.uniforms.uTexel.value.set(1 / bw, 1 / bh);
  }

  render(renderer, writeBuffer, readBuffer) {
    const u = this.bright.uniforms;
    u.tDiffuse.value = readBuffer.texture; u.uThreshold.value = this.threshold; u.uExposure.value = this.exposure;
    // (the frame's size may differ from setSize's when a tool set its own pixel ratio)
    u.uTexel.value.set(1 / readBuffer.width, 1 / readBuffer.height);
    if (this.rtA.width !== Math.ceil(readBuffer.width / 4) || this.rtA.height !== Math.ceil(readBuffer.height / 4)) this.setSize(readBuffer.width, readBuffer.height);
    this.quad.material = this.bright;
    renderer.setRenderTarget(this.rtA);
    this.quad.render(renderer);
    this.cross.uniforms.tDiffuse.value = this.rtA.texture;
    this.quad.material = this.cross;
    renderer.setRenderTarget(this.rtB);
    this.quad.render(renderer);
  }

  dispose() { this.rtA.dispose(); this.rtB.dispose(); this.bright.dispose(); this.cross.dispose(); this.quad.dispose(); }
}
